/*
 * 1:1 JS twin of src/uikit/ports/ctx-editor/csg_uikit_ctx_editor.c.
 * Surface ID: CSG_SURF_ID_CTX_EDITOR (14), reserved events 2500..2599.
 * Reference: parity/reverse/bundles/main.js and parity/reverse/asar/dist/menu.js.
 */

export const CTX_EDITOR_ABI_VERSION = 1;
export const CTX_EDITOR_SURFACE_ID = 14;
export const CTX_EDITOR_Z_INDEX = 2147482000;

export const CTX_OVERLAY_CLS =
  "agy-overlay bg-card text-foreground rounded-[10px] border border-border " +
  "shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px " +
  "scrollbar-none animate-slideIn";

export const CTX_EDITOR_TOKENS = Object.freeze([
  Object.freeze({ cssVar: "--ctx-menu-bg", value: "var(--card, #1c1d1f)" }),
  Object.freeze({ cssVar: "--ctx-menu-fg", value: "var(--foreground, #e8e9ec)" }),
  Object.freeze({ cssVar: "--ctx-menu-border", value: "var(--border, rgba(255,255,255,0.12))" }),
  Object.freeze({ cssVar: "--ctx-menu-hover-bg", value: "var(--secondary, rgba(255,255,255,0.08))" }),
  Object.freeze({ cssVar: "--ctx-menu-muted-fg", value: "var(--muted-foreground, #9aa0a6)" }),
  Object.freeze({ cssVar: "--ctx-menu-danger-fg", value: "var(--destructive, #ef4444)" }),
  Object.freeze({ cssVar: "--ctx-menu-radius", value: "12px" }),
  Object.freeze({ cssVar: "--ctx-menu-min-w", value: "160px" }),
  Object.freeze({ cssVar: "--ctx-menu-z-index", value: "2147482000" })
]);

export const CTX_EDITOR_NODES = Object.freeze([
  Object.freeze({ id: 1, parentId: 0, tag: "div", domId: "ctx-editor-portal", classes: "csg-ctx-editor-portal", text: "", x: 0, y: 0, w: 1829, h: 983, eventId: 0 }),
  Object.freeze({ id: 2, parentId: 1, tag: "div", domId: "context-menu-popup", classes: CTX_OVERLAY_CLS, text: "", x: 0, y: 0, w: 236, h: 340, eventId: 0 }),
  Object.freeze({ id: 3, parentId: 1, tag: "div", domId: "context-submenu-popup", classes: CTX_OVERLAY_CLS, text: "", x: 240, y: 0, w: 204, h: 180, eventId: 2517 }),
  Object.freeze({ id: 4, parentId: 2, tag: "div", domId: "ctx-target-editor", classes: "agy-overlay-group", text: "Editor Context Menu", x: 4, y: 4, w: 228, h: 28, eventId: 2503 }),
  Object.freeze({ id: 5, parentId: 2, tag: "div", domId: "ctx-target-tab", classes: "agy-overlay-group", text: "Editor Tab Context Menu", x: 4, y: 34, w: 228, h: 28, eventId: 2527 }),
  Object.freeze({ id: 6, parentId: 2, tag: "div", domId: "ctx-target-diff", classes: "agy-overlay-group", text: "Diff View Context Menu", x: 4, y: 64, w: 228, h: 28, eventId: 2531 }),
  Object.freeze({ id: 7, parentId: 2, tag: "div", domId: "ctx-target-terminal", classes: "agy-overlay-group", text: "Terminal Viewport Context Menu", x: 4, y: 94, w: 228, h: 28, eventId: 2543 }),
  Object.freeze({ id: 8, parentId: 2, tag: "div", domId: "ctx-target-term-session", classes: "agy-overlay-group", text: "Terminal Session Row Context Menu", x: 4, y: 124, w: 228, h: 28, eventId: 2550 }),
  Object.freeze({ id: 9, parentId: 2, tag: "div", domId: "ctx-target-output", classes: "agy-overlay-group", text: "Output Panel Context Menu", x: 4, y: 154, w: 228, h: 28, eventId: 2554 }),
  Object.freeze({ id: 10, parentId: 2, tag: "div", domId: "ctx-target-file-row", classes: "agy-overlay-group", text: "File Row Context Menu", x: 4, y: 184, w: 228, h: 28, eventId: 2560 }),
  Object.freeze({ id: 11, parentId: 2, tag: "div", domId: "ctx-target-editable", classes: "agy-overlay-group", text: "Editable Input Context Menu", x: 4, y: 214, w: 228, h: 28, eventId: 2573 })
]);

export const CTX_EDITOR_ICONS = Object.freeze({
  undo: "M7 7h10a4 4 0 0 1 0 8h-5M7 7l3-3M7 7l3 3",
  redo: "M17 7H7a4 4 0 0 0 0 8h5M17 7l-3-3M17 7l-3 3",
  content_cut: "M6 6l12 12M6 18L18 6M7 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
  content_copy: "M8 4h10a2 2 0 0 1 2 2v10M4 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z",
  content_paste: "M9 3h6v3H9V3zM6 5H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1",
  select_all: "M4 4h4M16 4h4M4 20h4M16 20h4M4 4v4M20 4v4M4 16v4M20 16v4M8 8h8v8H8z",
  manage_search: "M4 7h8M4 12h6M4 17h6M16 14a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm2.5 2.5L21 19",
  chat_add_on: "M4 5h16v11H8l-4 4V5zm8 3v5m-2.5-2.5h5",
  add_comment: "M4 5h16v11H8l-4 4V5zm8 2.5v5M9.5 10h5",
  link: "M10 14a4 4 0 0 1 0-6l2-2a4 4 0 0 1 6 6l-1 1M14 10a4 4 0 0 1 0 6l-2 2a4 4 0 0 1-6-6l1-1",
  description: "M6 3h8l4 4v14H6V3zm3 8h6M9 15h6",
  open_in_new: "M14 4h6v6M10 14L20 4M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  folder_open: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z",
  subdirectory_arrow_left: "M19 5v7H6m0 0l4-4m-4 4l4 4",
  tune: "M4 7h16M4 17h16M8 4v6M16 14v6",
  search: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zm9 2l-4.2-4.2",
  refresh: "M20 12a8 8 0 1 1-2.3-5.7M20 4v6h-6",
  file_copy: "M9 4h8l3 3v11H9V4zM5 8H4v12h11v-1",
  download: "M12 4v11m0 0l-4-4m4 4l4-4M4 19h16",
  difference: "M12 4v16M5 9h5M7.5 6.5v5M14 15h5",
  format_textdirection_r_to_l: "M9 5h9M11 5v10M15 5v10M19 18H5m0 0l3-3m-3 3l3 3",
  keep: "M9 4h6l1 6 2 2v2H6v-2l2-2 1-6zm3 10v6",
  tab: "M3 5h18v14H3V5zm0 4h18M10 5v4",
  close: "M6 6l12 12M18 6L6 18",
  tab_close: "M3 5h18v14H3V5zm6 5l6 6m0-6l-6 6",
  chevron_left: "M15 6l-6 6 6 6",
  chevron_right: "M9 6l6 6-6 6",
  check: "M5 13l4 4L19 7",
  view_column_2: "M4 5h16v14H4V5zm8 0v14",
  unfold_more: "M8 9l4-4 4 4M8 15l4 4 4-4",
  space_bar: "M4 14v3h16v-3",
  add: "M12 5v14M5 12h14",
  remove: "M5 12h14",
  delete_sweep: "M4 7h12M6 7l1 12h6l1-12M16 11h4M16 15h3",
  splitscreen_vertical_add: "M4 5h16v14H4V5zm8 0v14m3-7h4m-2-2v4",
  delete: "M5 7h14M8 7V5h8v2M7 7l1 12h8l1-12"
});

const attrEq = (k, v) => `[${k}="${v}"]`;
const attrPrefix = (k, v) => `[${k}^="${v}"]`;
const TID = "data" + "-testid";

export const CTX_EDITOR_MENUS = Object.freeze([
  Object.freeze({
    id: "editor_code_context",
    title: "Editor Context Menu",
    targetSelector:
      '.file-viewer-root, .csg-code-viewer, .csg-editor-surface, [data-ctx-target="file-viewer"], [data-ctx-target="editor"]',
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:18742,18758-18759,17027; menu.js:84-95",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "editor_undo", kind: "action", label: "Undo", iconId: "undo", shortcut: "Ctrl+Z", role: "menuitem", testId: "editor-ctx-undo", action: "editor:undo", refSource: "menu.js:85", eventId: 2500 },
      { id: "editor_redo", kind: "action", label: "Redo", iconId: "redo", shortcut: "Ctrl+Shift+Z", role: "menuitem", testId: "editor-ctx-redo", action: "editor:redo", refSource: "menu.js:86", eventId: 2501 },
      { id: "editor_sep_1", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "editor_cut", kind: "action", label: "Cut", iconId: "content_cut", shortcut: "Ctrl+X", role: "menuitem", testId: "editor-ctx-cut", action: "editor:cut", refSource: "main.js:8217", eventId: 2502 },
      { id: "editor_copy", kind: "action", label: "Copy", iconId: "content_copy", shortcut: "Ctrl+C", role: "menuitem", testId: "editor-ctx-copy", action: "editor:copy", refSource: "main.js:7253", eventId: 2503 },
      { id: "editor_paste", kind: "action", label: "Paste", iconId: "content_paste", shortcut: "Ctrl+V", role: "menuitem", testId: "editor-ctx-paste", action: "editor:paste", refSource: "main.js:8217", eventId: 2504 },
      { id: "editor_select_all", kind: "action", label: "Select All", iconId: "select_all", shortcut: "Ctrl+A", role: "menuitem", testId: "editor-ctx-select-all", action: "editor:select-all", refSource: "main.js:8275", eventId: 2505 },
      { id: "editor_sep_2", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "editor_find_refs", kind: "action", label: "Find References", iconId: "manage_search", shortcut: "Shift+F12", role: "menuitem", testId: "context-menu-find-references", action: "editor:find-references", refSource: "main.js:18758", eventId: 2506 },
      { id: "editor_add_to_chat", kind: "action", label: "Ask Agent About Selection", iconId: "chat_add_on", shortcut: "Ctrl+L", role: "menuitem", testId: "editor-ctx-ask-agent", action: "editor:ask_agent", refSource: "main.js:18758", eventId: 2507 },
      { id: "editor_add_comment", kind: "action", label: "Comment", iconId: "add_comment", shortcut: "Ctrl+Shift+M", role: "menuitem", testId: "editor-ctx-comment", action: "editor:add-comment", refSource: "main.js:13705", eventId: 2508 },
      { id: "editor_sep_3", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "editor_copy_line_link", kind: "action", label: "Copy Line Link", iconId: "link", shortcut: "", role: "menuitem", testId: "editor-ctx-copy-line-link", action: "editor:copy_line_link", refSource: "main.js:17027", eventId: 2509 },
      { id: "editor_copy_path", kind: "action", label: "Copy File Path", iconId: "content_copy", shortcut: "", role: "menuitem", testId: "editor-ctx-copy-file-path", action: "editor:copy-file-path", refSource: "main.js:18758", eventId: 2510 },
      { id: "editor_copy_rel_path", kind: "action", label: "Copy Relative Path", iconId: "content_copy", shortcut: "", role: "menuitem", testId: "editor-ctx-copy-rel-path", action: "editor:copy_rel_path", refSource: "main.js:17027", eventId: 2511 },
      { id: "editor_copy_name", kind: "action", label: "Copy File Name", iconId: "description", shortcut: "", role: "menuitem", testId: "editor-ctx-copy-file-name", action: "editor:copy-file-name", refSource: "main.js:18759", eventId: 2512 },
      { id: "editor_sep_4", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "editor_open_ext", kind: "action", label: "Open in External Editor", iconId: "open_in_new", shortcut: "", role: "menuitem", testId: "editor-ctx-open-external", action: "ipc:shell.openEditor", refSource: "main.js:18782", eventId: 2513 },
      { id: "editor_reveal", kind: "action", label: "Reveal in File Manager", iconId: "folder_open", shortcut: "", role: "menuitem", testId: "editor-ctx-reveal", action: "ipc:shell.reveal", refSource: "main.js:3035", eventId: 2514 },
      { id: "editor_toggle_wrap", kind: "checkbox", label: "Toggle Word Wrap", iconId: "subdirectory_arrow_left", shortcut: "Alt+Z", role: "menuitemcheckbox", checked: true, testId: "toggle-word-wrap", action: "editor:toggle_wrap", refSource: "main.js:18777", eventId: 2515 },
      { id: "editor_view_submenu", kind: "submenu", label: "View Options", iconId: "tune", shortcut: "", role: "menuitem", hasSubmenu: true, submenuId: "editor_view_options_sub", testId: "editor-ctx-view-options", action: "submenu:editor_view_options_sub", refSource: "main.js:18775", eventId: 2516 }
    ])
  }),

  Object.freeze({
    id: "editor_view_options_sub",
    title: "View Options",
    targetSelector: "",
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:18775-18783",
    zIndex: CTX_EDITOR_Z_INDEX + 1,
    items: Object.freeze([
      { id: "editor_sub_find", kind: "action", label: "Search", iconId: "search", shortcut: "Ctrl+F", role: "menuitem", testId: "editor-sub-find", action: "editor:toggle-find", refSource: "main.js:18779", eventId: 2517 },
      { id: "editor_sub_refresh", kind: "action", label: "Refresh", iconId: "refresh", shortcut: "", role: "menuitem", testId: "file-view-refresh", action: "editor:refresh-file", refSource: "main.js:18778", eventId: 2518 },
      { id: "editor_sub_copy_content", kind: "action", label: "Copy Content", iconId: "file_copy", shortcut: "", role: "menuitem", testId: "editor-sub-copy-content", action: "editor:copy-content", refSource: "main.js:18778", eventId: 2519 },
      { id: "editor_sub_download", kind: "action", label: "Download File", iconId: "download", shortcut: "", role: "menuitem", testId: "editor-sub-download", action: "editor:download-file", refSource: "main.js:18778", eventId: 2520 },
      { id: "editor_sub_view_diff", kind: "action", label: "View Diff", iconId: "difference", shortcut: "", role: "menuitem", testId: "editor-sub-view-diff", action: "editor:toggle-diff", refSource: "main.js:18775", eventId: 2521 },
      { id: "editor_sub_rtl", kind: "checkbox", label: "Switch to RTL text direction", iconId: "format_textdirection_r_to_l", shortcut: "", role: "menuitemcheckbox", checked: false, testId: "toggle-file-rtl", action: "editor:toggle-rtl", refSource: "main.js:18780", eventId: 2522 }
    ])
  }),

  Object.freeze({
    id: "editor_tab_context",
    title: "Editor Tab Context Menu",
    targetSelector: '[data-side-panel-strip] [role="tab"], .csg-editor-tab, [data-ctx-target="editor-tab"]',
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:23356-23369",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "tab_keep_open", kind: "action", label: "Keep Open", iconId: "open_in_new", shortcut: "", role: "menuitem", testId: "keep-open-tab", action: "tab:keep-open", refSource: "main.js:23357", eventId: 2523 },
      { id: "tab_pin", kind: "action", label: "Pin Tab", iconId: "keep", shortcut: "", role: "menuitem", testId: "pin-tab", action: "tab:toggle-pin", refSource: "main.js:23358", eventId: 2524 },
      { id: "tab_sep_1", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "tab_open_new", kind: "action", label: "Open in New Tab", iconId: "tab", shortcut: "", role: "menuitem", testId: "tab-ctx-open-new", action: "tab:open-in-new-tab", refSource: "main.js:6181", eventId: 2525 },
      { id: "tab_copy_path", kind: "action", label: "Copy Path", iconId: "content_copy", shortcut: "", role: "menuitem", testId: "tab-ctx-copy-path", action: "tab:copy-path", refSource: "main.js:18766", eventId: 2526 },
      { id: "tab_sep_2", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "tab_close", kind: "action", label: "Close Tab", iconId: "close", shortcut: "Ctrl+W", role: "menuitem", testId: "close-tab", action: "tab:close", refSource: "main.js:23358", eventId: 2527 },
      { id: "tab_close_others", kind: "action", label: "Close Other Tabs", iconId: "tab_close", shortcut: "", role: "menuitem", testId: "close-other-tabs", action: "tab:close-others", refSource: "main.js:23358", eventId: 2528 },
      { id: "tab_close_left", kind: "action", label: "Close Tabs to the Left", iconId: "chevron_left", shortcut: "", role: "menuitem", testId: "close-tabs-to-the-left", action: "tab:close-left", refSource: "main.js:23358", eventId: 2529 },
      { id: "tab_close_right", kind: "action", label: "Close Tabs to the Right", iconId: "chevron_right", shortcut: "", role: "menuitem", testId: "close-tabs-to-the-right", action: "tab:close-right", refSource: "main.js:23359", eventId: 2530 }
    ])
  }),

  Object.freeze({
    id: "diff_view_context",
    title: "Diff View Context Menu",
    targetSelector: '.csg-diff-card, .csg-split-row, [data-diff-type], [data-ctx-target="diff-view"], [data-ctx-target="diff"]',
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:18773-18779,18935-18938,23457,30076-30077",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "diff_copy", kind: "action", label: "Copy Selected Lines", iconId: "content_copy", shortcut: "Ctrl+C", role: "menuitem", testId: "diff-ctx-copy", action: "diff:copy_lines", refSource: "main.js:7253", eventId: 2531 },
      { id: "diff_accept", kind: "action", label: "Accept Hunk", iconId: "check", shortcut: "", role: "menuitem", testId: "diff-ctx-accept-hunk", action: "diff:accept_hunk", refSource: "main.js:18935", eventId: 2532 },
      { id: "diff_revert", kind: "action", label: "Revert Hunk", iconId: "undo", shortcut: "", role: "menuitem", destructive: true, testId: "diff-ctx-revert-hunk", action: "diff:revert_hunk", refSource: "main.js:23457", eventId: 2533 },
      { id: "diff_sep_1", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "diff_add_comment", kind: "action", label: "Comment", iconId: "add_comment", shortcut: "Ctrl+Shift+M", role: "menuitem", testId: "diff-ctx-comment", action: "diff:add-line-comment", refSource: "main.js:13705", eventId: 2534 },
      { id: "diff_ask_agent", kind: "action", label: "Ask Agent About Diff", iconId: "chat_add_on", shortcut: "Ctrl+L", role: "menuitem", testId: "diff-ctx-ask-agent", action: "diff:ask_agent", refSource: "main.js:18758", eventId: 2535 },
      { id: "diff_open_file", kind: "action", label: "Open File at Line", iconId: "open_in_new", shortcut: "", role: "menuitem", testId: "diff-ctx-open-file", action: "diff:open_file", refSource: "main.js:18775", eventId: 2536 },
      { id: "diff_sep_2", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "diff_toggle_split", kind: "checkbox", label: "Side-by-Side Diff", iconId: "view_column_2", shortcut: "", role: "menuitemcheckbox", checked: false, testId: "diff-ctx-toggle-split", action: "diff:toggle_split", refSource: "main.js:18774", eventId: 2537 },
      { id: "diff_toggle_expand", kind: "action", label: "Expand Diffs", iconId: "unfold_more", shortcut: "", role: "menuitem", testId: "diff-ctx-toggle-expand", action: "diff:toggle-expand-all", refSource: "main.js:18774", eventId: 2538 },
      { id: "diff_toggle_ws", kind: "checkbox", label: "Hide Whitespace Changes", iconId: "space_bar", shortcut: "", role: "menuitemcheckbox", checked: false, testId: "diff-ctx-toggle-whitespace", action: "diff:toggle-whitespace", refSource: "main.js:18775", eventId: 2539 },
      { id: "diff_sep_3", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "diff_stage", kind: "action", label: "Stage change", iconId: "add", shortcut: "", role: "menuitem", testId: "diff-ctx-stage", action: "diff:stage-change", refSource: "main.js:30076", eventId: 2540 },
      { id: "diff_unstage", kind: "action", label: "Unstage change", iconId: "remove", shortcut: "", role: "menuitem", testId: "diff-ctx-unstage", action: "diff:unstage-change", refSource: "main.js:30076", eventId: 2541 },
      { id: "diff_copy_path", kind: "action", label: "Copy Path", iconId: "content_copy", shortcut: "", role: "menuitem", testId: "diff-ctx-copy-path", action: "diff:copy-path", refSource: "main.js:18766", eventId: 2542 }
    ])
  }),

  Object.freeze({
    id: "terminal_viewport_context",
    title: "Terminal Viewport Context Menu",
    targetSelector: `${attrEq(TID, "terminal-active")}, .xterm, .csg-terminal-viewport, [data-ctx-target="terminal"]`,
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:23035-23037,22924-22925,15122,1781",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "term_copy", kind: "action", label: "Copy", iconId: "content_copy", shortcut: "Ctrl+Shift+C", role: "menuitem", testId: "terminal-context-menu-copy", action: "terminal:copy", refSource: "main.js:23036", eventId: 2543 },
      { id: "term_paste", kind: "action", label: "Paste", iconId: "content_paste", shortcut: "Ctrl+Shift+V", role: "menuitem", testId: "terminal-context-menu-paste", action: "terminal:paste", refSource: "main.js:23036", eventId: 2544 },
      { id: "term_select_all", kind: "action", label: "Select All", iconId: "select_all", shortcut: "Ctrl+Shift+A", role: "menuitem", testId: "terminal-context-menu-select-all", action: "terminal:select_all", refSource: "main.js:15122", eventId: 2545 },
      { id: "term_sep_1", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "term_add_to_chat", kind: "action", label: "Terminal: Add to Chat", iconId: "chat_add_on", shortcut: "Ctrl+L", role: "menuitem", testId: "terminal-context-menu-add-to-chat", action: "terminal:add-to-chat", refSource: "main.js:1781", eventId: 2546 },
      { id: "term_clear", kind: "action", label: "Clear Terminal", iconId: "delete_sweep", shortcut: "Ctrl+K", role: "menuitem", testId: "terminal-context-menu-clear", action: "terminal:clear", refSource: "main.js:22923", eventId: 2547 },
      { id: "term_sep_2", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "term_split", kind: "action", label: "Split Terminal", iconId: "splitscreen_vertical_add", shortcut: "Ctrl+Shift+5", role: "menuitem", testId: "bottom-terminal-panel-menu-split", action: "terminal:split", refSource: "main.js:22925", eventId: 2548 },
      { id: "term_kill", kind: "action", label: "Kill Terminal", iconId: "close", shortcut: "", role: "menuitem", destructive: true, testId: "bottom-terminal-panel-menu-kill", action: "terminal:kill", refSource: "main.js:22924", eventId: 2549 }
    ])
  }),

  Object.freeze({
    id: "terminal_session_context",
    title: "Terminal Session Row Context Menu",
    targetSelector: `${attrPrefix(TID, "bottom-terminal-panel-row")}, .csg-term-sidebar-row, [data-ctx-target="terminal-session"]`,
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:22921-22925",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "term_row_split", kind: "action", label: "Split Terminal", iconId: "splitscreen_vertical_add", shortcut: "", role: "menuitem", testId: "term-row-ctx-split", action: "terminal:split-session", refSource: "main.js:22923", eventId: 2550 },
      { id: "term_row_new", kind: "action", label: "New Terminal", iconId: "add", shortcut: "Ctrl+Shift+`", role: "menuitem", testId: "term-row-ctx-new", action: "terminal:new-session", refSource: "main.js:22924", eventId: 2551 },
      { id: "term_row_clear", kind: "action", label: "Clear Terminal", iconId: "delete_sweep", shortcut: "", role: "menuitem", testId: "term-row-ctx-clear", action: "terminal:clear-session", refSource: "main.js:22923", eventId: 2552 },
      { id: "term_row_sep_1", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "term_row_kill", kind: "action", label: "Kill Terminal", iconId: "close", shortcut: "", role: "menuitem", destructive: true, testId: "term-row-ctx-kill", action: "terminal:kill-session", refSource: "main.js:22923", eventId: 2553 }
    ])
  }),

  Object.freeze({
    id: "output_panel_context",
    title: "Output Panel Context Menu",
    targetSelector: `${attrEq(TID, "output-panel")}, .csg-output-panel, [data-ctx-target="output"]`,
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:19109,23227,23264,7253,8275,18777",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "out_copy", kind: "action", label: "Copy", iconId: "content_copy", shortcut: "Ctrl+C", role: "menuitem", testId: "output-ctx-copy", action: "output:copy-selection", refSource: "main.js:7253", eventId: 2554 },
      { id: "out_copy_all", kind: "action", label: "Copy Content", iconId: "file_copy", shortcut: "", role: "menuitem", testId: "output-ctx-copy-all", action: "output:copy-all", refSource: "main.js:18778", eventId: 2555 },
      { id: "out_select_all", kind: "action", label: "Select All", iconId: "select_all", shortcut: "Ctrl+A", role: "menuitem", testId: "output-ctx-select-all", action: "output:select-all", refSource: "main.js:8275", eventId: 2556 },
      { id: "out_sep_1", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "out_add_to_chat", kind: "action", label: "Attach terminal output", iconId: "chat_add_on", shortcut: "", role: "menuitem", testId: "output-ctx-attach-chat", action: "output:attach-to-chat", refSource: "main.js:23264", eventId: 2557 },
      { id: "out_toggle_wrap", kind: "checkbox", label: "Toggle Word Wrap", iconId: "subdirectory_arrow_left", shortcut: "Alt+Z", role: "menuitemcheckbox", checked: true, testId: "output-ctx-word-wrap", action: "output:toggle-word-wrap", refSource: "main.js:18777", eventId: 2558 },
      { id: "out_sep_2", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "out_clear", kind: "action", label: "Clear", iconId: "delete_sweep", shortcut: "", role: "menuitem", testId: "output-ctx-clear", action: "output:clear", refSource: "main.js:19109", eventId: 2559 }
    ])
  }),

  Object.freeze({
    id: "file_row_context",
    title: "File Row Context Menu",
    targetSelector: `${attrEq(TID, "changed-file-row")}, .csg-file-row, .csg-tree-row, [data-ctx-target="file-row"]`,
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:18938,18758-18784,3035,6181,30076-30077",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "file_open_new_tab", kind: "action", label: "Open in New Tab", iconId: "tab", shortcut: "Ctrl+Enter", role: "menuitem", testId: "file-row-ctx-open-new-tab", action: "file:open-in-new-tab", refSource: "main.js:6181", eventId: 2560 },
      { id: "file_view_diff", kind: "action", label: "View Diff", iconId: "difference", shortcut: "", role: "menuitem", testId: "file-row-ctx-view-diff", action: "file:view-diff", refSource: "main.js:18775", eventId: 2561 },
      { id: "file_reveal", kind: "action", label: "Show in File Explorer", iconId: "folder_open", shortcut: "", role: "menuitem", testId: "file-row-ctx-reveal", action: "ipc:shell.reveal", refSource: "main.js:3035", eventId: 2562 },
      { id: "file_sep_1", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "file_copy_path", kind: "action", label: "Copy Path", iconId: "content_copy", shortcut: "Alt+Ctrl+C", role: "menuitem", testId: "file-row-ctx-copy-path", action: "file:copy-path", refSource: "main.js:18766", eventId: 2563 },
      { id: "file_copy_rel", kind: "action", label: "Copy Relative Path", iconId: "description", shortcut: "Alt+Shift+Ctrl+C", role: "menuitem", testId: "file-row-ctx-copy-rel", action: "file:copy-relative-path", refSource: "main.js:18759", eventId: 2564 },
      { id: "file_add_to_chat", kind: "action", label: "Add to Chat", iconId: "chat_add_on", shortcut: "", role: "menuitem", testId: "file-row-ctx-add-to-chat", action: "file:add-to-chat", refSource: "main.js:18758", eventId: 2565 },
      { id: "file_sep_2", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "file_stage", kind: "action", label: "Stage change", iconId: "add", shortcut: "", role: "menuitem", testId: "file-row-ctx-stage", action: "file:stage", refSource: "main.js:30076", eventId: 2566 },
      { id: "file_unstage", kind: "action", label: "Unstage change", iconId: "remove", shortcut: "", role: "menuitem", testId: "file-row-ctx-unstage", action: "file:unstage", refSource: "main.js:30076", eventId: 2567 },
      { id: "file_revert", kind: "action", label: "Discard unstaged changes", iconId: "undo", shortcut: "", role: "menuitem", destructive: true, testId: "file-row-ctx-revert", action: "file:revert", refSource: "main.js:30076", eventId: 2568 },
      { id: "file_sep_3", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "file_refresh", kind: "action", label: "Refresh", iconId: "refresh", shortcut: "", role: "menuitem", testId: "file-row-ctx-refresh", action: "file:refresh", refSource: "main.js:18784", eventId: 2569 }
    ])
  }),

  Object.freeze({
    id: "editable_input_context",
    title: "Editable Input Context Menu",
    targetSelector:
      `.file-viewer-root input, .file-viewer-root textarea, ${attrEq(TID, "comment-box-row")} textarea, [data-ctx-target="editable"]`,
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:8217,8274-8275; menu.js:84-93",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "edit_undo", kind: "action", label: "Undo", iconId: "undo", shortcut: "Ctrl+Z", role: "menuitem", testId: "edit-ctx-undo", action: "page:undo", refSource: "menu.js:85", eventId: 2570 },
      { id: "edit_redo", kind: "action", label: "Redo", iconId: "redo", shortcut: "Ctrl+Shift+Z", role: "menuitem", testId: "edit-ctx-redo", action: "page:redo", refSource: "menu.js:86", eventId: 2571 },
      { id: "edit_sep_1", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "edit_cut", kind: "action", label: "Cut", iconId: "content_cut", shortcut: "Ctrl+X", role: "menuitem", testId: "edit-ctx-cut", action: "page:cut", refSource: "main.js:8217", eventId: 2572 },
      { id: "edit_copy", kind: "action", label: "Copy", iconId: "content_copy", shortcut: "Ctrl+C", role: "menuitem", testId: "edit-ctx-copy", action: "page:copy", refSource: "main.js:7253", eventId: 2573 },
      { id: "edit_paste", kind: "action", label: "Paste", iconId: "content_paste", shortcut: "Ctrl+V", role: "menuitem", testId: "edit-ctx-paste", action: "page:paste", refSource: "main.js:8217", eventId: 2574 },
      { id: "edit_delete", kind: "action", label: "Delete", iconId: "delete", shortcut: "", role: "menuitem", testId: "edit-ctx-delete", action: "page:delete", refSource: "menu.js:91", eventId: 2575 },
      { id: "edit_sep_2", kind: "separator", role: "separator", refSource: "main.js:6139", eventId: 0 },
      { id: "edit_select_all", kind: "action", label: "Select All", iconId: "select_all", shortcut: "Ctrl+A", role: "menuitem", testId: "edit-ctx-select-all", action: "page:selectAll", refSource: "main.js:8275", eventId: 2576 }
    ])
  })
]);

export const CTX_EDITOR_EVENTS = Object.freeze(
  CTX_EDITOR_MENUS.flatMap((m) =>
    m.items
      .filter((it) => it.kind !== "separator" && it.eventId > 0)
      .map((it) => Object.freeze({ eventId: it.eventId, domEvent: "click", actionName: it.action }))
  )
);

export function findCtxEditorMenu(menuId) {
  return CTX_EDITOR_MENUS.find((m) => m.id === menuId) || null;
}

export function findCtxEditorItemByEvent(eventId) {
  for (const menu of CTX_EDITOR_MENUS) {
    for (const item of menu.items) {
      if (item.eventId === eventId) return { menu, item };
    }
  }
  return null;
}

/* Priority order: specific inner targets before outer containers */
const TARGET_PRIORITY = Object.freeze([
  "editable_input_context",
  "editor_tab_context",
  "file_row_context",
  "terminal_session_context",
  "output_panel_context",
  "terminal_viewport_context",
  "diff_view_context",
  "editor_code_context"
]);

export function resolveTargetMenu(targetEl) {
  if (!targetEl || typeof targetEl.closest !== "function") return null;
  for (const menuId of TARGET_PRIORITY) {
    const menu = findCtxEditorMenu(menuId);
    if (!menu || !menu.targetSelector) continue;
    const host = targetEl.closest(menu.targetSelector);
    if (host) return { menu, host };
  }
  return null;
}
