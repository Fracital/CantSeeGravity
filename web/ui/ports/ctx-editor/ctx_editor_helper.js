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

function normalizeAccelerator(accelerator) {
  if (!accelerator) return "";
  return String(accelerator)
    .replace(/\u2303/g, "Control+")
    .replace(/\u2325/g, "Alt+")
    .replace(/\u21e7/g, "Shift+")
    .replace(/\u2318/g, "CmdOrCtrl+")
    .replace(/\u23ce/g, "Enter");
}

export function formatShortcutHint(shortcut, isMac = false) {
  if (!shortcut) return "";
  const str = String(shortcut);
  if (isMac) {
    return str
      .replace(/CmdOrCtrl\+/i, "\u2318")
      .replace(/Command\+/i, "\u2318")
      .replace(/Control\+/i, "\u2303")
      .replace(/Alt\+/i, "\u2325")
      .replace(/Shift\+/i, "\u21e7")
      .replace(/\bEnter\b/i, "\u23ce")
      .replace(/\bReturn\b/i, "\u23ce");
  }
  return normalizeAccelerator(str)
    .replace(/CmdOrCtrl\+/gi, "Ctrl+")
    .replace(/Control\+/gi, "Ctrl+");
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
      if (ctx?.hostEl && typeof ctx.hostEl.setAttribute === "function") {
        ctx.hostEl.setAttribute("data-word-wrap", st.wordWrap ? "true" : "false");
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
      if (ctx?.hostEl && typeof ctx.hostEl.setAttribute === "function") {
        ctx.hostEl.setAttribute("data-output-word-wrap", st.outputWordWrap ? "true" : "false");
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

const MENU_POPUP_CLASS =
  "agy-overlay bg-card text-foreground rounded-[12px] border border-border " +
  "shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px " +
  "scrollbar-none animate-slideIn origin-[var(--transform-origin)]";

const MENU_ITEM_BASE_CLASS =
  "agy-overlay-item w-full px-2 py-1 text-left text-compact " +
  "pointer-coarse:min-h-10 pointer-coarse:py-2 pointer-coarse:text-base " +
  "cursor-pointer data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 " +
  "outline-none no-focus-ring transition-colors select-none " +
  "flex items-center gap-1.5 rounded-md ";

const MATERIAL_ICON_PATHS = Object.freeze({
  undo: "M288.08-220v-60H575.15q62.62,0 107.77-41.35t45.15-102.12T682.92-525.39T575.15-566.54H294.31L405.61-455.23l-42.15,42.15L180-596.54L363.46-780l42.15,42.15L294.31-626.54H575.15q87.77,0 150.34,58.58t62.58,144.5T725.5-278.77T575.15-220H288.08Z",
  redo: "M671.92-220H384.85q-87.77,0-150.34-58.58t-62.58-144.5T234.5-567.96T384.85-626.54H665.69L554.39-737.85l42.15-42.15L780-596.54L596.54-413.08l-42.15-42.15L665.69-566.54H384.85q-62.62,0-107.77,41.35t-45.15,102.12T277.08-321.15T384.85-280h287.07v60Z",
  content_cut: "M760-140 480-420 340-280q10 21 15 43t5 47q0 58-41 99t-99 41q-58 0-99-41t-41-99q0-58 41-99t99-41q25 0 47 5t43 15l104-104-104-104q-21 10-43 15t-47 5q-58 0-99-41t-41-99q0-58 41-99t99-41q58 0 99 41t41 99q0 25-5 47t-15 43l420 420v140h-140Zm-100-440-80-80 180-180h140v140L660-580ZM220-660q33 0 56.5-23.5T300-740q0-33-23.5-56.5T220-820q-33 0-56.5 23.5T140-740q0 33 23.5 56.5T220-660Zm0 480q33 0 56.5-23.5T300-260q0-33-23.5-56.5T220-340q-33 0-56.5 23.5T140-260q0 33 23.5 56.5T220-180Z",
  content_copy: "M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
  content_paste: "M747.69-220H332.31Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21ZM580-660V-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-660H580ZM172.31-60Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-840v180V-840v180v367.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85Z",
  select_all: "M172.31-240H787.69q4.62,0 8.46-3.85t3.85-8.46V-560H520V-720H172.31q-4.62,0-8.46,3.85T160-707.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm0,60Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31ZM160-240q0,0 0-3.85t0-8.46V-707.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
  manage_search: "M100-220.77v-60H491.15v60H100Zm0-195.77v-60H289.23v60H100Zm0-195.77v-60H289.23v60H100ZM817.85-220L663.08-373.62Q640.23-357 613.27-348.31t-54.81,8.69q-75.18,0-128.17-52.54T377.31-519.81t53.01-127.65T558.55-700t128.14,52.54T739.61-520q0,27.85-8.69,54.81t-25.69,49.42L860-262.15L817.85-220ZM558.46-399.62q50.48,0 85.82-35t35.34-85.19T644.28-605t-85.82-35t-85.82,35t-35.34,85.19t35.34,85.19t85.82,35Z",
  chat_add_on: "M130-184.23V-757.69q0-29.83 21.24-51.07T202.31-830H677.69q29.83,0 51.07,21.24T750-757.69v199.54q-7.5-1.23-15-1.54T720-560t-15,0.31t-15,1.54V-757.69q0-5.39-3.46-8.85T677.69-770H202.31q-5.39,0-8.85,3.46T190-757.69V-350H481.85q-1.23,7.5-1.54,15T480-320t0.31,15t1.54,15H235.77L130-184.23ZM282.31-610H597.69v-60H282.31v60Zm0,160H477.69v-60H282.31v60ZM690-170V-290H570v-60H690V-470h60v120H870v60H750v120H690ZM190-350V-757.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v199.54q0,30.77 0,86T190-350Z",
  add_comment: "M450-410h60V-530H630v-60H510V-710H450v120H330v60H450v120ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
  link: "M432.31-298.46H281.54q-75.34,0-128.44-53.09T100-479.98t53.1-128.44t128.44-53.11H432.31v60H281.54q-50.38,0-85.96,35.58T160-480t35.58,85.96t85.96,35.58H432.31v60ZM330-450v-60H630v60H330ZM527.69-298.46v-60H678.46q50.38,0 85.96-35.58T800-480t-35.58-85.96t-85.96-35.58H527.69v-60H678.46q75.34,0 128.44,53.09T860-480.02T806.9-351.58T678.46-298.46H527.69Z",
  description: "M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z",
  open_in_new: "M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H464.61v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-464.61h60v252.31Q820-182 799-161t-51.31,21H212.31ZM388.77-346.62l-42.15-42.15L717.85-760H560v-60H820v260H760V-717.85L388.77-346.62Z",
  folder_open: "M170-180q-29.15,0-49.58-20.42T100-250V-707.69q0-29.15 21.58-50.73T172.31-780H391.92l80,80H787.69q26.85,0 46.31,17.35T856.54-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,4.23 2.12,6.92t5.58,4.62L261-552.31H927.31L830.46-229.69q-6.85,22.54-25.65,36.11T763.08-180H170Zm60.54-60H770.77l75.46-252.31H306L230.54-240Zm0,0L306-492.31L230.54-240ZM160-640v-67.69q0-5.39 0-8.85t0-3.46v80Z",
  subdirectory_arrow_left: "M400-140L180-360L400.62-580.61l42.15,42.77L294.92-390H680V-780h60v450H294.92L442.77-182.77L400-140Z",
  tune: "M450-130V-350h60v80H830v60H510v80H450ZM130-210v-60H350v60H130ZM290-370v-80H130v-60H290v-80h60v220H290Zm160-80v-60H830v60H450ZM610-610V-830h60v80H830v60H670v80H610ZM130-690v-60H510v60H130Z",
  search: "M781.69-136.92L530.46-388.16q-30,24.77-69,38.77t-80.69,14q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L823.84-179.08l-42.15,42.15ZM380.77-395.38q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z",
  refresh: "M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z",
  file_copy: "M747.69-220H332.31Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21ZM580-660V-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-660H580ZM172.31-60Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-840v180V-840v180v367.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85Z",
  download: "M480-343.54q-6.23,0-13.46-2.31t-11.85-7.92L310.77-497.69l42.15-43.38L450-444V-780h60v336l97.08-97.08l42.15,43.38L505.31-353.77q-5.62,5.62-11.85,7.92T480-343.54ZM252.31-180Q222-180 201-201t-21-51.31v-78.46q0-12.77 8.62-21.38T210-360.77t21.38,8.62T240-330.77v78.46q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46v-78.46q0-12.77 8.62-21.38T750-360.77t21.38,8.62T780-330.77v78.46Q780-222 759-201t-51.31,21H252.31Z",
  difference: "M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-280q0,0 0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85v180v367.69q0,4.62 0,8.46t0,3.85Z",
  format_textdirection_r_to_l: "M382.69-370V-565.39h-8.85q-61,0-103.96-43.15T226.93-712.69t42.96-104.15T373.85-860H658.46v60H580.77v430h-60V-800H442.69v430h-60ZM253.92-213.46l71.69,71.31L283.46-100L140-243.85L283.46-387.31L326-344.77l-71.69,71.31H820v60H253.92ZM382.69-625.38V-800h-8.85q-36.08,0-61.5,25.66t-25.42,61.69T312.35-651t61.5,25.62h8.85Zm0-87.31Z",
  keep: "M620-471.54L691.54-400v60H510v220L480-90l-30-30V-340H268.46v-60L340-471.54V-760H300v-60H660v60H620v288.46ZM354-400H606l-46-46V-760H400v314l-46,46Zm126,0Z",
  tab: "M172.31-240H787.69q4.62,0 8.46-3.85t3.85-8.46V-560H520V-720H172.31q-4.62,0-8.46,3.85T160-707.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm0,60Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31ZM160-240q0,0 0-3.85t0-8.46V-707.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
  close: "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z",
  tab_close: "M356-308 480-432l124 124 44-44-124-124 124-124-44-44-124 124-124-124-44 44 124 124-124 124 44 44ZM172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-707.69q0-4.62-3.85-8.46T787.69-720H172.31q-4.62,0-8.46,3.85T160-707.69v455.38q0,4.62 3.85,8.46t8.46,3.85Z",
  chevron_left: "M560-253.85L333.85-480L560-706.15L602.15-664l-184,184l184,184L560-253.85Z",
  chevron_right: "M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z",
  check: "M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z",
  view_column_2: "M600-140q-30.31,0-51.31-21t-21-51.31V-747.69q0-30.31 21-51.31T600-820H735.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H600ZM587.69-747.69v535.38q0,4.62 3.85,8.46T600-200H735.38q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T735.38-760H600q-4.62,0-8.46,3.85t-3.85,8.46ZM224.62-140q-30.31,0-51.31-21t-21-51.31V-747.69q0-30.31 21-51.31t51.31-21H360q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31T360-140H224.62ZM212.31-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H360q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T360-760H224.62q-4.62,0-8.46,3.85t-3.85,8.46ZM747.69-760q0,0-3.46,0t-8.85,0H600q-5.39,0-8.85,0t-3.46,0t3.46,0t8.85,0H735.38q5.39,0 8.85,0t3.46,0Zm-375.38,0q0,0-3.46,0T360-760H224.62q-5.39,0-8.85,0t-3.46,0t3.46,0t8.85,0H360q5.39,0 8.85,0t3.46,0Z",
  unfold_more: "M480-134.62L313.08-301.54l43.38-43.38L480-221.38L603.54-344.92l43.38,43.38L480-134.62Zm-123.54-478L313.08-656L480-822.92L646.92-656l-43.38,43.38L480-736.16L356.46-612.62Z",
  space_bar: "M180-380V-600h60v160H720V-600h60v220H180Z",
  add: "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z",
  remove: "M250-450q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H250Z",
  delete_sweep: "M600-240v-80h160v80H600Zm0-320v-80h280v80H600Zm0 160v-80h240v80H600ZM120-640H80v-80h160v-60h160v60h160v80h-40v360q0 33-23.5 56.5T440-200H200q-33 0-56.5-23.5T120-280v-360Zm80 0v360h240v-360H200Z",
  splitscreen_vertical_add: "M760-760h-0.62q-73.62,0-122.96,0t-49.35,0t0.92,0t2.15,0h-2.46q0,0 3.46,0t8.85,0H747.69q5.39,0 8.85,0t3.46,0ZM527.69-747.69q0-30.31 21-51.31T600-820H747.69Q778-820 799-799t21,51.31v375.38q-8.08,0-16.15,0t-16.15,0q-7.54,0-14.46,0t-13.23,0V-747.69q0-5.39-3.46-8.85T747.69-760H600q-5.39,0-8.85,3.46t-3.46,8.85v604.61q-25.69-3.08-42.85-22.73t-17.15-46.5V-747.69ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H360.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H212.31ZM372.69-747.69q0-5.39-3.46-8.85T360.38-760H212.31q-5.39,0-8.85,3.46T200-747.69v535.38q0,5.39 3.46,8.85t8.85,3.46H360.38q5.39,0 8.85-3.46t3.46-8.85V-747.69Zm0-12.31q0,0-3.46,0t-8.85,0H212.31q-5.39,0-8.85,0T200-760t3.46,0t8.85,0H360.38q5.39,0 8.85,0t3.46,0ZM760-55.39V-140H675.38v-60H760v-84.62h60V-200h84.62v60H820v84.62H760Z",
  delete: "M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z"
});

function buildSvgIcon(iconId, opts = {}) {
  const d = MATERIAL_ICON_PATHS[iconId] || CTX_EDITOR_ICONS[iconId];
  if (!d || typeof document === "undefined") return null;
  const ns = "http://www.w3.org/2000/svg";
  const size = String(opts.size || 16);
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("xmlns", ns);
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", opts.className || "text-secondary-foreground shrink-0");
  if (opts.testId) svg.setAttribute("data-testid", opts.testId);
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
  let activeSubTrigger = null;
  let priorFocus = null;

  function close(restoreFocus = true) {
    if (activeSubPopup) {
      activeSubPopup.remove();
      activeSubPopup = null;
    }
    if (activeSubTrigger) {
      activeSubTrigger.setAttribute("aria-expanded", "false");
      activeSubTrigger = null;
    }
    if (activePopup) {
      activePopup.remove();
      activePopup = null;
    }
    state.open = false;
    state.activeMenuId = null;
    state.activeSubmenuId = null;

    if (restoreFocus && priorFocus && priorFocus.isConnected && typeof document !== "undefined") {
      const cur = document.activeElement;
      if (!cur || cur === document.body || (cur instanceof HTMLElement && cur.closest('[role="menu"]') !== null)) {
        priorFocus.focus({ preventScroll: true });
      }
    }
    priorFocus = null;
  }

  function renderPanel(menu, x, y, ctx, isSubmenu = false) {
    const positioner = document.createElement("div");
    positioner.setAttribute("role", "presentation");
    positioner.className = "z-[8000]";
    positioner.style.position = "fixed";

    const panel = document.createElement("div");
    const side = isSubmenu ? "right" : "bottom";
    const origin = isSubmenu ? "left top" : "top left";
    panel.className = MENU_POPUP_CLASS;
    panel.setAttribute("role", menu.role || "menu");
    panel.setAttribute("aria-orientation", "vertical");
    panel.setAttribute("data-side", side);
    panel.setAttribute("data-align", "start");
    panel.setAttribute("data-open", "");
    if (isSubmenu) panel.setAttribute("data-nested", "");
    panel.setAttribute("data-testid", isSubmenu ? "context-menu-submenu-popup" : "context-menu-popup");
    panel.style.setProperty("--transform-origin", origin);
    panel.style.transformOrigin = origin;
    panel.tabIndex = -1;

    for (const item of menu.items) {
      if (item.kind === "separator") {
        const sep = document.createElement("div");
        sep.setAttribute("data-orientation", "horizontal");
        sep.setAttribute("role", "separator");
        sep.setAttribute("aria-orientation", "horizontal");
        sep.className = "h-px my-1 bg-border -mx-1";
        panel.appendChild(sep);
        continue;
      }

      if (item.kind === "label") {
        const lbl = document.createElement("div");
        lbl.className = "px-2 py-1 text-sm text-muted-foreground select-none pointer-events-none";
        if (item.testId) lbl.setAttribute("data-testid", item.testId);
        lbl.textContent = item.label || "";
        panel.appendChild(lbl);
        continue;
      }

      const isSub = item.kind === "submenu";
      const isChk = item.kind === "checkbox";
      const itemEl = document.createElement("div");
      itemEl.tabIndex = -1;
      itemEl.setAttribute("role", isChk ? "menuitemcheckbox" : item.role || "menuitem");
      itemEl.className =
        MENU_ITEM_BASE_CLASS +
        (item.destructive
          ? "text-destructive focus:bg-destructive/10 focus:text-destructive"
          : "focus:bg-secondary focus:text-foreground") +
        (isSub ? " justify-between" : "");
      if (item.testId) itemEl.setAttribute("data-testid", item.testId);
      if (item.disabled) {
        itemEl.setAttribute("aria-disabled", "true");
        itemEl.setAttribute("data-disabled", "");
      }
      if (isChk) {
        itemEl.setAttribute("aria-checked", isCheckboxChecked(item, state) ? "true" : "false");
      }
      if (isSub) {
        itemEl.setAttribute("aria-haspopup", "menu");
        itemEl.setAttribute("aria-expanded", "false");
      }

      const iconEl = buildSvgIcon(item.iconId, { size: 16, className: "text-secondary-foreground shrink-0" });
      const labelEl = document.createElement("span");
      labelEl.className = "truncate";
      labelEl.textContent = item.label;

      if (isSub) {
        const leftGroup = document.createElement("div");
        leftGroup.className = "flex items-center gap-1.5 min-w-0";
        if (iconEl) {
          const iconWrap = document.createElement("span");
          iconWrap.className = "shrink-0 flex items-center";
          iconWrap.appendChild(iconEl);
          leftGroup.appendChild(iconWrap);
        }
        leftGroup.appendChild(labelEl);
        itemEl.appendChild(leftGroup);

        const chev = buildSvgIcon("chevron_right", {
          size: 16,
          className: "shrink-0 text-muted-foreground ml-auto"
        });
        if (chev) itemEl.appendChild(chev);
      } else {
        if (iconEl) {
          const iconWrap = document.createElement("span");
          iconWrap.className = "shrink-0 flex items-center";
          iconWrap.appendChild(iconEl);
          itemEl.appendChild(iconWrap);
        }
        itemEl.appendChild(labelEl);

        const isChecked = isChk && isCheckboxChecked(item, state);
        if (item.trailing || item.shortcut || isChecked) {
          const trailing = document.createElement("span");
          trailing.className = "ml-auto flex shrink-0 items-center gap-2 pl-4";
          if (item.trailing) {
            if (typeof item.trailing === "string") {
              const tr = document.createElement("span");
              tr.className = "text-sm text-muted-foreground tabular-nums";
              tr.textContent = item.trailing;
              trailing.appendChild(tr);
            } else if (typeof Node !== "undefined" && item.trailing instanceof Node) {
              trailing.appendChild(item.trailing);
            }
          }
          if (item.shortcut) {
            const kbd = document.createElement("span");
            kbd.className = "text-sm text-muted-foreground";
            kbd.textContent = formatShortcutHint(item.shortcut);
            trailing.appendChild(kbd);
          }
          if (isChecked) {
            const chk = buildSvgIcon("check", {
              size: 14,
              className: "shrink-0",
              testId: "menu-item-check"
            });
            if (chk) trailing.appendChild(chk);
          }
          if (trailing.childNodes.length > 0) itemEl.appendChild(trailing);
        }
      }

      const openSubmenu = () => {
        if (item.disabled || !isSub || !item.submenuId) return;
        const subDef = findCtxEditorMenu(item.submenuId);
        if (!subDef) return;
        if (activeSubPopup) activeSubPopup.remove();
        if (activeSubTrigger && activeSubTrigger !== itemEl) {
          activeSubTrigger.setAttribute("aria-expanded", "false");
        }
        const rect = itemEl.getBoundingClientRect();
        itemEl.setAttribute("aria-expanded", "true");
        activeSubTrigger = itemEl;
        activeSubPopup = renderPanel(subDef, rect.right - 4, rect.top, ctx, true);
        state.activeSubmenuId = subDef.id;
      };

      if (isSub) {
        itemEl.addEventListener("pointerenter", openSubmenu);
      } else {
        itemEl.addEventListener("pointerenter", () => {
          if (activeSubPopup && !isSubmenu) {
            activeSubPopup.remove();
            activeSubPopup = null;
            if (activeSubTrigger) {
              activeSubTrigger.setAttribute("aria-expanded", "false");
              activeSubTrigger = null;
            }
            state.activeSubmenuId = null;
          }
        });
      }

      itemEl.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        if (item.disabled) return;
        if (isSub) {
          openSubmenu();
          dispatchCtxEditorAction(item.eventId, ctx, hooks, state);
          return;
        }
        const prevActive = typeof document !== "undefined" ? document.activeElement : null;
        dispatchCtxEditorAction(item.eventId, ctx, hooks, state);
        const nextActive = typeof document !== "undefined" ? document.activeElement : null;
        const movedOutsideMenu =
          nextActive !== prevActive &&
          nextActive instanceof HTMLElement &&
          nextActive.closest('[role="menu"]') === null;
        close(!movedOutsideMenu);
      });

      panel.appendChild(itemEl);
    }

    positioner.appendChild(panel);
    document.body.appendChild(positioner);
    const rect = panel.getBoundingClientRect();
    const docEl = document.documentElement;
    const vw = window.innerWidth || (docEl && docEl.clientWidth) || 1024;
    const vh = window.innerHeight || (docEl && docEl.clientHeight) || 768;
    const clampedX = Math.max(8, Math.min(x, vw - Math.max(rect.width, 180) - 8));
    const clampedY = Math.max(8, Math.min(y, vh - Math.max(rect.height, 120) - 8));
    const finalSide = isSubmenu
      ? (clampedX < x - 8 ? "left" : "right")
      : (clampedY < y - 8 ? "top" : "bottom");
    const finalOrigin = isSubmenu
      ? ((finalSide === "left" ? "right " : "left ") + (clampedY < y - 8 ? "bottom" : "top"))
      : ((finalSide === "top" ? "bottom " : "top ") + (clampedX < x - 8 ? "right" : "left"));
    panel.setAttribute("data-side", finalSide);
    panel.setAttribute("data-align", isSubmenu ? (clampedY < y - 8 ? "end" : "start") : (clampedX < x - 8 ? "end" : "start"));
    panel.style.setProperty("--transform-origin", finalOrigin);
    panel.style.transformOrigin = finalOrigin;
    positioner.style.left = `${clampedX}px`;
    positioner.style.top = `${clampedY}px`;
    panel.focus({ preventScroll: true });
    return positioner;
  }

  function buildNativeItems(items, eventById, prefix = "cmi") {
    return items.map((it, idx) => {
      const id = it.id || `${prefix}-${idx}`;
      if (it.eventId > 0) eventById.set(id, it.eventId);
      const entry = {
        id,
        label: it.label || "",
        type: it.kind === "separator" ? "separator" : it.kind === "checkbox" ? "checkbox" : "normal",
        checked: it.kind === "checkbox" ? isCheckboxChecked(it, state) : undefined,
        disabled: it.kind === "label" ? true : Boolean(it.disabled),
        accelerator: it.shortcut ? normalizeAccelerator(it.shortcut) : undefined
      };
      if (it.kind === "submenu" && it.submenuId) {
        const subDef = findCtxEditorMenu(it.submenuId);
        if (subDef && Array.isArray(subDef.items) && subDef.items.length > 0) {
          entry.submenu = buildNativeItems(subDef.items, eventById, `${id}-sub`);
        }
      }
      return entry;
    });
  }

  function openMenu(menuId, x, y, ctx = {}) {
    const menu = findCtxEditorMenu(menuId);
    if (!menu) return false;
    close(false);
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      priorFocus = document.activeElement;
    }
    state.activeMenuId = menu.id;
    state.open = true;

    /* Native Electron menu bridge matching main.js:6131-6133 (eDb / fDb / gDb) */
    if (
      typeof window !== "undefined" &&
      window.electronNative &&
      typeof window.electronNative.showContextMenu === "function"
    ) {
      const eventById = new Map();
      const nativeItems = buildNativeItems(menu.items, eventById);
      void window.electronNative.showContextMenu(nativeItems).then((chosenId) => {
        const eventId = eventById.get(chosenId);
        if (eventId > 0) {
          dispatchCtxEditorAction(eventId, ctx, hooks, state);
        }
        close(true);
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
