/*
 * 1:1 JS twin of src/uikit/ports/ctx-editor/csg_uikit_ctx_editor.c.
 * Surface ID: CSG_SURF_ID_CTX_EDITOR (14), reserved events 2500..2599.
 * Reference: parity/reverse/bundles/main.js and parity/dom/live_rip/context_menus.html.
 */

export const CTX_EDITOR_ABI_VERSION = 1;
export const CTX_EDITOR_SURFACE_ID = 14;
export const CTX_EDITOR_Z_INDEX = 8000;

export const CTX_OVERLAY_CLS =
  "agy-overlay bg-card text-foreground rounded-[10px] border border-border " +
  "shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px " +
  "scrollbar-none animate-slideIn origin-[var(--transform-origin)]";

/* ULd, POb, QDb, AGe, and NCe context menu items pass no icons upstream. */
export const CTX_EDITOR_ICONS = Object.freeze({});

const attrEq = (k, v) => `[${k}="${v}"]`;
const TID = "data" + "-testid";

export const CTX_EDITOR_MENUS = Object.freeze([
  Object.freeze({
    id: "editor_code_context",
    title: "Editor Context Menu",
    targetSelector: ".file-viewer-root",
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:18742,18758-18759,7253,6180-6181",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "editor_find_refs", kind: "action", label: "Find References", role: "menuitem", testId: "context-menu-find-references", action: "editor:find-references", refSource: "main.js:18758", eventId: 2506 },
      { id: "editor_copy", kind: "action", label: "Copy", role: "menuitem", action: "editor:copy", refSource: "main.js:7253", eventId: 2503 },
      { id: "editor_open_in_tab", kind: "action", label: "Open in Tab", role: "menuitem", action: "editor:open-in-tab", refSource: "main.js:6181", eventId: 2501 },
      { id: "editor_open_in_new_tab", kind: "action", label: "Open in New Tab", role: "menuitem", action: "editor:open-in-new-tab", refSource: "main.js:6181", eventId: 2502 },
      { id: "editor_copy_image", kind: "action", label: "Copy Image", role: "menuitem", action: "editor:copy-image", refSource: "main.js:6180", eventId: 2504 },
      { id: "editor_save_media", kind: "action", label: "Save Image", role: "menuitem", action: "editor:save-media", refSource: "main.js:6180", eventId: 2505 },
      { id: "editor_copy_path", kind: "action", label: "Copy File Path", role: "menuitem", action: "editor:copy-file-path", refSource: "main.js:18758", eventId: 2510 },
      { id: "editor_copy_name", kind: "action", label: "Copy File Name", role: "menuitem", action: "editor:copy-file-name", refSource: "main.js:18759", eventId: 2512 },
      { id: "editor_add_to_chat", kind: "action", label: "Add to Chat", role: "menuitem", action: "editor:ask_agent", refSource: "main.js:18758", eventId: 2507 }
    ])
  }),

  Object.freeze({
    id: "editor_tab_context",
    title: "Editor Tab Context Menu",
    targetSelector: '[data-side-panel-strip] [role="tab"]',
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:23357-23359",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "tab_keep_open", kind: "action", label: "Keep Open", role: "menuitem", testId: "keep-open-tab", action: "tab:keep-open", refSource: "main.js:23357", eventId: 2523 },
      { id: "tab_pin", kind: "action", label: "Pin Tab", role: "menuitem", testId: "pin-tab", action: "tab:toggle-pin", refSource: "main.js:23358", eventId: 2524 },
      { id: "tab_unpin", kind: "action", label: "Unpin Tab", role: "menuitem", testId: "unpin-tab", action: "tab:toggle-pin", refSource: "main.js:23358", eventId: 2525 },
      { id: "tab_toggle_mute", kind: "action", label: "Mute Tab", role: "menuitem", testId: "toggle-mute-tab", action: "tab:toggle-mute", refSource: "main.js:23358", eventId: 2526 },
      { id: "tab_close", kind: "action", label: "Close Tab", role: "menuitem", testId: "close-tab", action: "tab:close", refSource: "main.js:23358", eventId: 2527 },
      { id: "tab_close_others", kind: "action", label: "Close Other Tabs", role: "menuitem", testId: "close-other-tabs", action: "tab:close-others", refSource: "main.js:23358", eventId: 2528 },
      { id: "tab_close_left", kind: "action", label: "Close Tabs to the Left", role: "menuitem", testId: "close-tabs-to-the-left", action: "tab:close-left", refSource: "main.js:23358", eventId: 2529 },
      { id: "tab_close_right", kind: "action", label: "Close Tabs to the Right", role: "menuitem", testId: "close-tabs-to-the-right", action: "tab:close-right", refSource: "main.js:23359", eventId: 2530 }
    ])
  }),

  Object.freeze({
    id: "terminal_viewport_context",
    title: "Terminal Viewport Context Menu",
    targetSelector: attrEq(TID, "terminal-active"),
    role: "menu",
    cls: CTX_OVERLAY_CLS,
    refSource: "main.js:23035-23037",
    zIndex: CTX_EDITOR_Z_INDEX,
    items: Object.freeze([
      { id: "term_copy", kind: "action", label: "Copy", role: "menuitem", testId: "terminal-context-menu-copy", action: "terminal:copy", refSource: "main.js:23036", eventId: 2543 },
      { id: "term_paste", kind: "action", label: "Paste", role: "menuitem", testId: "terminal-context-menu-paste", action: "terminal:paste", refSource: "main.js:23036", eventId: 2544 }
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
  "editor_tab_context",
  "terminal_viewport_context",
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
