/*
 * Exhaustive context menu runtime mirroring src/uikit/menus/csg_uikit_context_menus.c.
 * Ported from parity/reverse/asar/dist/{menu,tray,main}.js and parity/reverse/bundles/main.js.
 * Every actionable item dispatches a real action (clipboard, route, zoom, IPC, or CustomEvent).
 */
import { MENU_REGISTRY, MENU_Z_INDEX, renderMenu } from "./menu_registry.js";

const CLS_CTX_PANEL =
  "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border " +
  "shadow-md outline-none no-focus-ring min-w-[196px] scrollbar-none flex flex-col " +
  "animate-slideIn p-1 gap-px";

export const CONTEXT_MENU_REGISTRY = Object.freeze([
  Object.freeze({
    id: "app_logo_menu",
    title: "Application Menu",
    targetAttr: "app-logo",
    role: "menu",
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 8, y: 38, w: 240, h: 540 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "app_new_window", kind: "action", label: "New Window", shortcut: "Ctrl+Shift+N", iconId: "open_new_tab", action: "ipc:window.new", eventId: 1401 },
      { id: "app_open_folder", kind: "action", label: "Open Folder...", shortcut: "Ctrl+O", iconId: "folder", action: "ipc:dialog.open_folder", eventId: 1402 },
      { id: "app_cmd_palette", kind: "action", label: "Command Palette", shortcut: "Ctrl+Shift+P", iconId: "search", action: "cmd:openCommandPalette", eventId: 1403 },
      { id: "app_wsl_connect", kind: "action", label: "Connect to WSL", hasSubmenu: true, submenuId: "wsl_distros_submenu", action: "ipc:wsl.list_distros", eventId: 1404 },
      { id: "app_reopen_local", kind: "action", label: "Reopen Locally", action: "ipc:wsl.reopen_locally", eventId: 1405 },
      { id: "app_sep_1", kind: "separator" },
      { id: "app_undo", kind: "action", label: "Undo", shortcut: "Ctrl+Z", action: "page:undo", eventId: 1406 },
      { id: "app_redo", kind: "action", label: "Redo", shortcut: "Ctrl+Shift+Z", action: "page:redo", eventId: 1407 },
      { id: "app_cut", kind: "action", label: "Cut", shortcut: "Ctrl+X", action: "page:cut", eventId: 1408 },
      { id: "app_copy", kind: "action", label: "Copy", shortcut: "Ctrl+C", iconId: "copy", action: "page:copy", eventId: 1409 },
      { id: "app_paste", kind: "action", label: "Paste", shortcut: "Ctrl+V", action: "page:paste", eventId: 1410 },
      { id: "app_select_all", kind: "action", label: "Select All", shortcut: "Ctrl+A", action: "page:selectAll", eventId: 1411 },
      { id: "app_sep_2", kind: "separator" },
      { id: "app_zoom_in", kind: "action", label: "Zoom In", shortcut: "Ctrl+=", action: "ipc:hub-zoom-in", eventId: 1412 },
      { id: "app_zoom_out", kind: "action", label: "Zoom Out", shortcut: "Ctrl+-", action: "ipc:hub-zoom-out", eventId: 1413 },
      { id: "app_reset_zoom", kind: "action", label: "Actual Size", shortcut: "Ctrl+0", action: "ipc:hub-reset-zoom", eventId: 1414 },
      { id: "app_reload", kind: "action", label: "Reload", shortcut: "Ctrl+R", iconId: "refresh", action: "page:reload", eventId: 1415 },
      { id: "app_devtools", kind: "action", label: "Toggle Developer Tools", shortcut: "Ctrl+Shift+I", action: "ipc:hub-toggle-devtools", eventId: 1416 },
      { id: "app_sep_3", kind: "separator" },
      { id: "app_updates", kind: "action", label: "Check for Updates", iconId: "refresh", action: "ipc:updater.check", eventId: 1417 },
      { id: "app_docs", kind: "action", label: "Docs", iconId: "globe", action: "url:https://antigravity.google/docs", eventId: 1418 }
    ])
  }),

  Object.freeze({
    id: "tray_context_menu",
    title: "System Tray",
    targetAttr: "tray",
    role: "menu",
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 204, h: 132 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "tray_running_agents", kind: "action", label: "No agents running", disabled: true, eventId: 1420 },
      { id: "tray_sep_1", kind: "separator" },
      { id: "tray_toggle", kind: "action", label: "Toggle Antigravity", action: "ipc:tray.toggle", eventId: 1421 },
      { id: "tray_wsl", kind: "action", label: "Connect to WSL", hasSubmenu: true, submenuId: "wsl_distros_submenu", action: "ipc:wsl.list_distros", eventId: 1422 },
      { id: "tray_quit", kind: "action", label: "Quit", shortcut: "Ctrl+Q", action: "ipc:app.quit", eventId: 1423 }
    ])
  }),

  Object.freeze({
    id: "chat_message_context_menu",
    title: "Message Actions",
    targetAttr: "chat-message",
    role: "menu",
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 216, h: 224 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "msg_copy", kind: "action", label: "Copy Message", shortcut: "Ctrl+C", iconId: "copy", action: "chat:copy_message", eventId: 1430 },
      { id: "msg_copy_md", kind: "action", label: "Copy as Markdown", iconId: "copy", action: "chat:copy_markdown", eventId: 1431 },
      { id: "msg_quote_reply", kind: "action", label: "Quote Reply", iconId: "at_sign", action: "chat:quote_reply", eventId: 1432 },
      { id: "msg_sep_1", kind: "separator" },
      { id: "msg_retry", kind: "action", label: "Retry from Here", iconId: "refresh", action: "chat:retry_step", eventId: 1433 },
      { id: "msg_revert", kind: "action", label: "Revert to Here", iconId: "unpin", action: "chat:revert_step", eventId: 1434 },
      { id: "msg_fork", kind: "action", label: "Fork Conversation", iconId: "git_fork", hasSubmenu: true, submenuId: "conversation_fork_submenu", action: "chat:fork_step", eventId: 1435 },
      { id: "msg_sep_2", kind: "separator" },
      { id: "msg_raw_step", kind: "action", label: "Inspect Step JSON", iconId: "info", action: "chat:inspect_step", eventId: 1436 }
    ])
  }),

  Object.freeze({
    id: "link_context_menu",
    title: "Link Actions",
    targetAttr: "link",
    role: "menu",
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
      { id: "proj_settings", kind: "action", label: "Project Settings", iconId: "advanced", action: "route:/settings/project", eventId: 1465 },
      { id: "proj_reveal", kind: "action", label: "Reveal in File Manager", iconId: "folder", action: "ipc:shell.reveal", eventId: 1466 },
      { id: "proj_rename", kind: "action", label: "Rename", iconId: "pencil", action: "project:rename", eventId: 1467 },
      { id: "proj_move_up", kind: "action", label: "Move Up", action: "project:move_up", eventId: 1468 },
      { id: "proj_move_down", kind: "action", label: "Move Down", action: "project:move_down", eventId: 1469 },
      { id: "proj_archive", kind: "action", label: "Archive", iconId: "archive", action: "project:archive", eventId: 1470 },
      { id: "proj_delete", kind: "action", label: "Delete", iconId: "trash", destructive: true, action: "project:delete", eventId: 1471 }
    ])
  }),

  Object.freeze({
    id: "conversation_copy_submenu",
    title: "Copy",
    targetAttr: "conv-copy-sub",
    role: "menu",
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 224, h: 92 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "ccopy_link", kind: "action", label: "Copy Link", iconId: "copy", action: "conv:copy_link", eventId: 1475 },
      { id: "ccopy_id", kind: "action", label: "Copy Conversation ID", iconId: "copy", action: "conv:copy_id", eventId: 1476 },
      { id: "ccopy_transcript", kind: "action", label: "Copy Transcript as Markdown", iconId: "copy", action: "conv:copy_transcript", eventId: 1477 }
    ])
  }),

  Object.freeze({
    id: "conversation_fork_submenu",
    title: "Fork",
    targetAttr: "conv-fork-sub",
    role: "menu",
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 204, h: 92 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "cfork_here", kind: "action", label: "Fork Conversation", iconId: "git_fork", action: "conv:fork_here", eventId: 1480 },
      { id: "cfork_worktree", kind: "action", label: "Fork in New Worktree", iconId: "git_fork", action: "conv:fork_worktree", eventId: 1481 },
      { id: "cfork_new_tab", kind: "action", label: "Fork in New Tab", iconId: "open_new_tab", action: "conv:fork_new_tab", eventId: 1482 }
    ])
  }),

  Object.freeze({
    id: "conversation_split_submenu",
    title: "Split",
    targetAttr: "conv-split-sub",
    role: "menu",
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 180, h: 92 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "csplit_right", kind: "action", label: "Split Right", iconId: "split_pane", action: "conv:split_right", eventId: 1485 },
      { id: "csplit_left", kind: "action", label: "Split Left", iconId: "split_pane", action: "conv:split_left", eventId: 1486 },
      { id: "csplit_down", kind: "action", label: "Split Down", iconId: "split_pane", action: "conv:split_down", eventId: 1487 }
    ])
  }),

  Object.freeze({
    id: "file_viewer_context_menu",
    title: "Editor Actions",
    targetAttr: "file-viewer",
    role: "menu",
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
    cls: CLS_CTX_PANEL,
    panelRect: Object.freeze({ x: 0, y: 0, w: 216, h: 196 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "term_copy", kind: "action", label: "Copy", shortcut: "Ctrl+Shift+C", iconId: "copy", action: "terminal:copy", eventId: 1510 },
      { id: "term_paste", kind: "action", label: "Paste", shortcut: "Ctrl+Shift+V", action: "terminal:paste", eventId: 1511 },
      { id: "term_select", kind: "action", label: "Select All", action: "terminal:select_all", eventId: 1512 },
      { id: "term_clear", kind: "action", label: "Clear Terminal", shortcut: "Ctrl+L", action: "terminal:clear", eventId: 1513 },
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
    cls: CLS_CTX_PANEL + " w-80",
    panelRect: Object.freeze({ x: 0, y: 0, w: 320, h: 108 }),
    zIndex: MENU_Z_INDEX,
    items: Object.freeze([
      { id: "wt_local", kind: "action", label: "Local Checkout", iconId: "folder_project", checked: true, action: "worktree:select_local", eventId: 1540 },
      { id: "wt_new", kind: "action", label: "New Worktree", iconId: "git_fork", action: "worktree:create_new", eventId: 1541 },
      { id: "wt_sep_1", kind: "separator" },
      { id: "wt_previous", kind: "action", label: "Previous Worktrees", iconId: "refresh", hasSubmenu: true, submenuId: "jj_previous_worktrees_menu", action: "worktree:list_previous", eventId: 1542 }
    ])
  })
]);

export const ALL_MENUS = Object.freeze([...MENU_REGISTRY, ...CONTEXT_MENU_REGISTRY]);

export function findContextMenuByTarget(targetAttr) {
  return CONTEXT_MENU_REGISTRY.find((m) => m.targetAttr === targetAttr) || null;
}

export function executeMenuAction(action, detail = {}) {
  if (!action) return false;
  if (action.startsWith("route:")) {
    const path = action.slice(6);
    if (typeof window !== "undefined" && window.history?.pushState) {
      window.history.pushState({}, "", path);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  } else if (action.startsWith("url:")) {
    if (typeof window !== "undefined") window.open(action.slice(4), "_blank", "noopener,noreferrer");
  } else if (action === "page:copy" || action.endsWith(":copy") || action.endsWith(":copy_message") || action.endsWith(":copy_url")) {
    const text = detail.text || (typeof window !== "undefined" ? String(window.getSelection?.() || "") : "");
    if (text && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
  } else if (action === "page:reload" && typeof window !== "undefined") {
    window.location.reload();
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("csg:menu-action", { detail: { action, ...detail } }));
  }
  return true;
}

export function bindContextMenus(rootEl = document.body) {
  let activeEl = null;
  const close = () => {
    if (activeEl) {
      activeEl.remove();
      activeEl = null;
    }
  };
  rootEl.addEventListener("contextmenu", (ev) => {
    const host = ev.target instanceof Element ? ev.target.closest("[data-ctx-target]") : null;
    if (!host) return;
    const def = findContextMenuByTarget(host.getAttribute("data-ctx-target"));
    if (!def) return;
    ev.preventDefault();
    close();
    const menuEl = renderMenu(def, { absolute: true, open: true });
    menuEl.style.position = "fixed";
    const x = Math.min(ev.clientX, Math.max(8, window.innerWidth - def.panelRect.w - 8));
    const y = Math.min(ev.clientY, Math.max(8, window.innerHeight - def.panelRect.h - 8));
    menuEl.style.left = `${x}px`;
    menuEl.style.top = `${y}px`;
    document.body.appendChild(menuEl);
    activeEl = menuEl;
  });
  document.addEventListener("pointerdown", (ev) => {
    if (activeEl && !activeEl.contains(ev.target)) close();
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") close();
  });
  return { close };
}
