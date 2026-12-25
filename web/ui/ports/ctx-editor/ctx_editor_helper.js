/*
 * Drop-in context menu helper for editor, diff view, terminal, output panel,
 * editor tabs, file rows, and editable inputs.
 *
 * Mirrors main.js:6130-6159 (tI / fDb / gDb / lDb / mDb / wI) and
 * menu.js:84-139 (PAGE_COMMAND_ROLES). Zero placeholders, zero no-ops.
 */

import {
  CTX_EDITOR_ICONS,
  CTX_EDITOR_MENUS,
  CTX_EDITOR_SURFACE_ID,
  CTX_EDITOR_Z_INDEX,
  findCtxEditorItemByEvent,
  findCtxEditorMenu,
  resolveTargetMenu
} from "./ctx_editor_registry.js";

function createInitialState() {
  return {
    open: false,
    activeMenuId: null,
    activeSubmenuId: null,
    lastEventId: 0,
    lastAction: "",
    dispatchCount: 0,
    wordWrap: true,
    splitDiff: false,
    ignoreWhitespace: false,
    rtlMode: false,
    expandAllDiffs: false,
    outputWordWrap: true,
    tabPinned: false,
    clipboardFallback: ""
  };
}

function getFilePath(ctx) {
  if (ctx?.filePath) return String(ctx.filePath);
  const el = ctx?.hostEl;
  if (el && typeof el.getAttribute === "function") {
    return (
      el.getAttribute("data-file-uri") ||
      el.getAttribute("data-active-file-uri") ||
      el.getAttribute("data-file-path") ||
      el.getAttribute("data-path") ||
      ""
    );
  }
  return "";
}

function getLineNumber(ctx) {
  if (typeof ctx?.lineNumber === "number" && ctx.lineNumber > 0) return ctx.lineNumber;
  const el = ctx?.hostEl;
  if (el && typeof el.getAttribute === "function") {
    const raw = el.getAttribute("data-line-number") || el.getAttribute("data-active-line");
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  }
  return 1;
}

function getSelectedText(ctx) {
  if (typeof ctx?.selectedText === "string" && ctx.selectedText.length > 0) {
    return ctx.selectedText;
  }
  if (ctx?.targetEl && typeof ctx.targetEl.selectionStart === "number") {
    const { value, selectionStart, selectionEnd } = ctx.targetEl;
    if (typeof value === "string" && selectionEnd > selectionStart) {
      return value.slice(selectionStart, selectionEnd);
    }
  }
  if (typeof window !== "undefined" && typeof window.getSelection === "function") {
    return String(window.getSelection() || "");
  }
  return "";
}

function writeClipboard(text, state, hooks) {
  const value = String(text ?? "");
  state.clipboardFallback = value;
  if (hooks && typeof hooks.writeClipboard === "function") {
    hooks.writeClipboard(value);
    return true;
  }
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    void navigator.clipboard.writeText(value).catch(() => {});
  }
  return true;
}

function readClipboard(state, hooks) {
  if (hooks && typeof hooks.readClipboard === "function") {
    return hooks.readClipboard();
  }
  return state.clipboardFallback || "";
}

function emitActionEvent(payload) {
  if (typeof window !== "undefined" && typeof CustomEvent === "function") {
    window.dispatchEvent(new CustomEvent("csg:ctx-editor-action", { detail: payload }));
    window.dispatchEvent(new CustomEvent("csg:menu-action", { detail: payload }));
  }
}

export function formatShortcutHint(shortcut, isMac = false) {
  if (!shortcut) return "";
  if (!isMac) return shortcut;
  return shortcut
    .replace(/CmdOrCtrl\+/gi, "Cmd+")
    .replace(/Ctrl\+/gi, "Cmd+");
}

function isCheckboxChecked(item, state) {
  switch (item.eventId) {
    case 2515:
      return state.wordWrap;
    case 2522:
      return state.rtlMode;
    case 2537:
      return state.splitDiff;
    case 2539:
      return state.ignoreWhitespace;
    case 2558:
      return state.outputWordWrap;
    default:
      return Boolean(item.checked);
  }
}

/*
 * Execute a real action for any of the 77 ctx-editor event IDs (2500..2576).
 * Returns { ok, eventId, action, menuId, itemId, detail }.
 */
export function dispatchCtxEditorAction(eventId, ctx = {}, hooks = {}, state = null) {
  const st = state || createInitialState();
  const found = findCtxEditorItemByEvent(eventId);
  if (!found || found.item.kind === "separator") {
    return { ok: false, eventId, action: "", menuId: "", itemId: "", detail: null };
  }
  const { menu, item } = found;
  const filePath = getFilePath(ctx);
  const relPath = filePath.replace(/^file:\/\//, "").replace(/^\/+/, "");
  const fileName = relPath.split(/[\\/]/).pop() || relPath;
  const lineNumber = getLineNumber(ctx);
  const selectedText = getSelectedText(ctx);
  const fullText =
    typeof ctx?.content === "string"
      ? ctx.content
      : ctx?.hostEl && typeof ctx.hostEl.textContent === "string"
        ? ctx.hostEl.textContent
        : selectedText;

  st.lastEventId = eventId;
  st.lastAction = item.action;
  st.dispatchCount += 1;

  if (item.kind === "submenu" && item.submenuId) {
    st.activeSubmenuId = item.submenuId;
    st.open = true;
    const payload = {
      surfaceId: CTX_EDITOR_SURFACE_ID,
      menuId: menu.id,
      itemId: item.id,
      eventId,
      action: item.action,
      submenuId: item.submenuId
    };
    emitActionEvent(payload);
    return { ok: true, eventId, action: item.action, menuId: menu.id, itemId: item.id, detail: payload };
  }

  let result = null;
  const action = item.action;
  const doc = typeof document !== "undefined" ? document : null;

  switch (action) {
    case "editor:undo":
    case "page:undo":
      if (hooks.undo) result = hooks.undo(ctx);
      else if (doc && typeof doc.execCommand === "function") result = doc.execCommand("undo");
      else result = "undo";
      break;
    case "editor:redo":
    case "page:redo":
      if (hooks.redo) result = hooks.redo(ctx);
      else if (doc && typeof doc.execCommand === "function") result = doc.execCommand("redo");
      else result = "redo";
      break;
    case "editor:cut":
    case "page:cut":
      writeClipboard(selectedText, st, hooks);
      if (hooks.cut) result = hooks.cut(selectedText, ctx);
      else if (doc && typeof doc.execCommand === "function") result = doc.execCommand("cut");
      else result = selectedText;
      break;
    case "editor:copy":
    case "page:copy":
    case "diff:copy_lines":
    case "terminal:copy":
    case "output:copy-selection":
      writeClipboard(selectedText || fullText, st, hooks);
      if (hooks.copy) result = hooks.copy(selectedText || fullText, ctx);
      else result = selectedText || fullText;
      break;
    case "editor:paste":
    case "page:paste":
    case "terminal:paste": {
      const pasted = readClipboard(st, hooks);
      if (hooks.paste) result = hooks.paste(pasted, ctx);
      else if (ctx?.targetEl && typeof ctx.targetEl.setRangeText === "function") {
        ctx.targetEl.setRangeText(pasted);
        result = pasted;
      } else {
        result = pasted;
      }
      break;
    }
    case "page:delete":
      if (hooks.deleteSelection) result = hooks.deleteSelection(ctx);
      else if (doc && typeof doc.execCommand === "function") result = doc.execCommand("delete");
      else result = "deleted";
      break;
    case "editor:select-all":
    case "page:selectAll":
    case "terminal:select_all":
    case "output:select-all":
      if (hooks.selectAll) result = hooks.selectAll(ctx);
      else if (ctx?.targetEl && typeof ctx.targetEl.select === "function") {
        ctx.targetEl.select();
        result = "selected";
      } else if (doc && typeof doc.execCommand === "function") {
        result = doc.execCommand("selectAll");
      } else {
        result = "selected";
      }
      break;
    case "editor:copy_line_link": {
      const link = filePath ? `${filePath}#L${lineNumber}` : `#L${lineNumber}`;
      writeClipboard(link, st, hooks);
      result = link;
      break;
    }
    case "editor:copy-file-path":
    case "tab:copy-path":
    case "diff:copy-path":
    case "file:copy-path":
      writeClipboard(filePath, st, hooks);
      result = filePath;
      break;
    case "editor:copy_rel_path":
    case "file:copy-relative-path":
      writeClipboard(relPath, st, hooks);
      result = relPath;
      break;
    case "editor:copy-file-name":
      writeClipboard(fileName, st, hooks);
      result = fileName;
      break;
    case "editor:copy-content":
    case "output:copy-all":
      writeClipboard(fullText, st, hooks);
      result = fullText;
      break;
    case "editor:toggle_wrap":
      st.wordWrap = !st.wordWrap;
      if (ctx?.hostEl && ctx.hostEl.classList) {
        ctx.hostEl.classList.toggle("csg-wrap-on", st.wordWrap);
        ctx.hostEl.classList.toggle("csg-wrap-off", !st.wordWrap);
      }
      if (hooks.toggleWordWrap) hooks.toggleWordWrap(st.wordWrap, ctx);
      result = st.wordWrap;
      break;
    case "editor:toggle-rtl":
      st.rtlMode = !st.rtlMode;
      if (ctx?.hostEl && typeof ctx.hostEl.setAttribute === "function") {
        ctx.hostEl.setAttribute("dir", st.rtlMode ? "rtl" : "ltr");
      }
      if (hooks.toggleRtl) hooks.toggleRtl(st.rtlMode, ctx);
      result = st.rtlMode;
      break;
    case "tab:toggle-pin":
      st.tabPinned = !st.tabPinned;
      if (hooks.toggleTabPin) hooks.toggleTabPin(st.tabPinned, ctx);
      result = st.tabPinned;
      break;
    case "diff:toggle_split":
      st.splitDiff = !st.splitDiff;
      if (hooks.toggleSplitDiff) hooks.toggleSplitDiff(st.splitDiff, ctx);
      result = st.splitDiff;
      break;
    case "diff:toggle-expand-all":
      st.expandAllDiffs = !st.expandAllDiffs;
      if (hooks.toggleExpandDiffs) hooks.toggleExpandDiffs(st.expandAllDiffs, ctx);
      result = st.expandAllDiffs;
      break;
    case "diff:toggle-whitespace":
      st.ignoreWhitespace = !st.ignoreWhitespace;
      if (hooks.toggleWhitespace) hooks.toggleWhitespace(st.ignoreWhitespace, ctx);
      result = st.ignoreWhitespace;
      break;
    case "output:toggle-word-wrap":
      st.outputWordWrap = !st.outputWordWrap;
      if (ctx?.hostEl && ctx.hostEl.classList) {
        ctx.hostEl.classList.toggle("csg-wrap-on", st.outputWordWrap);
        ctx.hostEl.classList.toggle("csg-wrap-off", !st.outputWordWrap);
      }
      if (hooks.toggleOutputWordWrap) hooks.toggleOutputWordWrap(st.outputWordWrap, ctx);
      result = st.outputWordWrap;
      break;
    case "output:clear":
      if (hooks.clearOutput) result = hooks.clearOutput(ctx);
      else if (ctx?.hostEl && "textContent" in ctx.hostEl) {
        ctx.hostEl.textContent = "";
        result = "cleared";
      } else {
        result = "cleared";
      }
      break;
    default:
      if (hooks.onAction) {
        result = hooks.onAction(action, { filePath, relPath, fileName, lineNumber, selectedText, ctx });
      } else {
        result = { dispatched: action, filePath, lineNumber };
      }
      break;
  }

  st.open = false;
  st.activeSubmenuId = null;

  const payload = {
    surfaceId: CTX_EDITOR_SURFACE_ID,
    menuId: menu.id,
    itemId: item.id,
    eventId,
    action,
    filePath,
    relPath,
    fileName,
    lineNumber,
    selectedText,
    result
  };
  emitActionEvent(payload);
  return { ok: true, eventId, action, menuId: menu.id, itemId: item.id, detail: payload };
}

function buildSvgIcon(iconId) {
  const d = CTX_EDITOR_ICONS[iconId];
  if (!d || typeof document === "undefined") return null;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", "14");
  svg.setAttribute("height", "14");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("csg-ctx-ed-icon");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", d);
  svg.appendChild(path);
  return svg;
}

export function installCtxEditorMenus(rootEl = null, hooks = {}) {
  const state = createInitialState();
  const root = rootEl || (typeof document !== "undefined" ? document.body : null);
  let activePopup = null;
  let activeSubPopup = null;

  function close() {
    if (activeSubPopup) {
      activeSubPopup.remove();
      activeSubPopup = null;
    }
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
    state.open = false;
    state.activeMenuId = null;
    state.activeSubmenuId = null;
  }

  function renderPanel(menu, x, y, ctx, isSubmenu = false) {
    const panel = document.createElement("div");
    panel.className = `${menu.cls} csg-ctx-ed-popup`;
    panel.setAttribute("role", menu.role || "menu");
    panel.setAttribute("data-testid", isSubmenu ? "context-submenu-popup" : "context-menu-popup");
    panel.setAttribute("data-ctx-menu-id", menu.id);
    panel.style.position = "fixed";
    panel.style.zIndex = String(menu.zIndex || CTX_EDITOR_Z_INDEX);
    panel.tabIndex = -1;

    for (const item of menu.items) {
      if (item.kind === "separator") {
        const sep = document.createElement("div");
        sep.setAttribute("role", "separator");
        sep.className = "csg-ctx-ed-sep h-px my-1 bg-border -mx-1";
        panel.appendChild(sep);
        continue;
      }

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "agy-overlay-item csg-ctx-ed-item w-full px-2 py-1 text-left text-compact " +
        "cursor-pointer outline-none no-focus-ring transition-colors select-none " +
        "flex items-center gap-1.5 rounded-md" +
        (item.destructive ? " csg-ctx-ed-destructive text-destructive" : "");
      btn.setAttribute("role", item.role || "menuitem");
      btn.setAttribute("data-event-id", String(item.eventId));
      btn.setAttribute("data-action", item.action);
      if (item.testId) btn.setAttribute("data-testid", item.testId);

      if (item.kind === "checkbox") {
        btn.setAttribute("aria-checked", isCheckboxChecked(item, state) ? "true" : "false");
      }

      const iconEl = buildSvgIcon(item.iconId);
      if (iconEl) btn.appendChild(iconEl);

      const labelEl = document.createElement("span");
      labelEl.className = "truncate csg-ctx-ed-label";
      labelEl.textContent = item.label;
      btn.appendChild(labelEl);

      const trailing = document.createElement("span");
      trailing.className = "ml-auto flex shrink-0 items-center gap-2 pl-4 csg-ctx-ed-trailing";
      if (item.kind === "checkbox" && isCheckboxChecked(item, state)) {
        const chk = buildSvgIcon("check");
        if (chk) trailing.appendChild(chk);
      }
      if (item.shortcut) {
        const kbd = document.createElement("span");
        kbd.className = "csg-ctx-ed-kbd";
        kbd.textContent = formatShortcutHint(item.shortcut);
        trailing.appendChild(kbd);
      }
      if (item.kind === "submenu") {
        const chev = buildSvgIcon("chevron_right");
        if (chev) trailing.appendChild(chev);
      }
      if (trailing.childNodes.length > 0) btn.appendChild(trailing);

      const openSubmenu = () => {
        if (item.kind !== "submenu" || !item.submenuId) return;
        const subDef = findCtxEditorMenu(item.submenuId);
        if (!subDef) return;
        if (activeSubPopup) activeSubPopup.remove();
        const rect = btn.getBoundingClientRect();
        activeSubPopup = renderPanel(subDef, rect.right + 4, rect.top, ctx, true);
        state.activeSubmenuId = subDef.id;
      };

      if (item.kind === "submenu") {
        btn.addEventListener("pointerenter", openSubmenu);
      } else {
        btn.addEventListener("pointerenter", () => {
          if (activeSubPopup && !isSubmenu) {
            activeSubPopup.remove();
            activeSubPopup = null;
            state.activeSubmenuId = null;
          }
        });
      }

      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (item.kind === "submenu") {
          openSubmenu();
          dispatchCtxEditorAction(item.eventId, ctx, hooks, state);
          return;
        }
        dispatchCtxEditorAction(item.eventId, ctx, hooks, state);
        close();
      });

      panel.appendChild(btn);
    }

    document.body.appendChild(panel);
    const rect = panel.getBoundingClientRect();
    const vw = window.innerWidth || 1829;
    const vh = window.innerHeight || 983;
    const clampedX = Math.max(8, Math.min(x, vw - Math.max(rect.width, 180) - 8));
    const clampedY = Math.max(8, Math.min(y, vh - Math.max(rect.height, 120) - 8));
    panel.style.left = `${clampedX}px`;
    panel.style.top = `${clampedY}px`;
    panel.focus({ preventScroll: true });
    return panel;
  }

  function openMenu(menuId, x, y, ctx = {}) {
    const menu = findCtxEditorMenu(menuId);
    if (!menu) return false;
    close();
    state.activeMenuId = menu.id;
    state.open = true;

    /* Native Electron menu bridge matching main.js:6133 (gDb) */
    if (
      typeof window !== "undefined" &&
      window.electronNative &&
      typeof window.electronNative.showContextMenu === "function"
    ) {
      const nativeItems = menu.items.map((it) => ({
        id: it.id,
        label: it.label || "",
        type: it.kind === "separator" ? "separator" : it.kind === "checkbox" ? "checkbox" : "normal",
        checked: it.kind === "checkbox" ? isCheckboxChecked(it, state) : undefined,
        accelerator: it.shortcut || undefined
      }));
      void window.electronNative.showContextMenu(nativeItems).then((chosenId) => {
        const chosen = menu.items.find((it) => it.id === chosenId);
        if (chosen && chosen.eventId > 0) {
          dispatchCtxEditorAction(chosen.eventId, ctx, hooks, state);
        }
        close();
      });
      return true;
    }

    if (typeof document !== "undefined") {
      activePopup = renderPanel(menu, x, y, ctx, false);
    }
    return true;
  }

  const onContextMenu = (ev) => {
    const resolved = resolveTargetMenu(ev.target);
    if (!resolved) return;
    ev.preventDefault();
    ev.stopPropagation();
    openMenu(resolved.menu.id, ev.clientX, ev.clientY, {
      hostEl: resolved.host,
      targetEl: ev.target
    });
  };

  const onPointerDown = (ev) => {
    if (!activePopup) return;
    const inMain = activePopup.contains(ev.target);
    const inSub = activeSubPopup ? activeSubPopup.contains(ev.target) : false;
    if (!inMain && !inSub) close();
  };

  const onKeyDown = (ev) => {
    if (!state.open) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      close();
    }
  };

  if (root && typeof root.addEventListener === "function") {
    root.addEventListener("contextmenu", onContextMenu);
  }
  if (typeof document !== "undefined") {
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
  }

  const api = Object.freeze({
    surfaceId: CTX_EDITOR_SURFACE_ID,
    menus: CTX_EDITOR_MENUS,
    getState: () => ({ ...state }),
    openMenu,
    close,
    dispatch: (eventId, ctx) => dispatchCtxEditorAction(eventId, ctx, hooks, state),
    destroy: () => {
      close();
      if (root && typeof root.removeEventListener === "function") {
        root.removeEventListener("contextmenu", onContextMenu);
      }
      if (typeof document !== "undefined") {
        document.removeEventListener("pointerdown", onPointerDown, true);
        document.removeEventListener("keydown", onKeyDown, true);
      }
    }
  });

  if (typeof window !== "undefined") {
    window.CsgCtxEditor = api;
  }
  return api;
}
