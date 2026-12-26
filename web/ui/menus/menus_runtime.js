/*
 * Self-contained live dropdown & context-menu binder for web/ui/shell/index.html
 * and dist/web/index.html. Wires every captured dropdown trigger in the live
 * Antigravity shell to real open/select/close behavior with exact captured
 * padding, icon-to-label gap, row height, border, radius, and z-index.
 *
 * Trigger bindings (all present in web/ui/shell/index.html):
 *   - #app-logo-menu-trigger             -> app_logo_menu (menu.js + main.js@12056265)
 *   - #titlebar-more-actions             -> header_more_menu (13_header_more_menu.json)
 *   - #csg-workspace-picker              -> workspace_picker (11_workspace_picker.json)
 *   - #csg-branch-picker                 -> jj_worktree_menu (main.js@10516142)
 *   - [aria-label="Add Context"]         -> composer_plus_menu (09_composer_plus_menu.json)
 *   - [aria-label^="Select model"]       -> model_picker (05_model_picker.json)
 *   - [aria-label^="Agent permissions"]  -> execution_mode_menu (10_execution_mode_menu.json)
 *   - [aria-label="Customize Sidebar"]   -> customize_sidebar (14_customize_sidebar.json)
 *   - [aria-label="Pinned Actions"]      -> pinned_actions (15_pinned_actions.json)
 *   - [aria-label="More options"]        -> conversation_more (16_conversation_more.json)
 *   - #sidebar-search-button             -> search_modal (07_search_modal.json)
 */
import { MENU_REGISTRY, renderMenu } from "./menu_registry.js";
import {
  ALL_MENUS,
  CONTEXT_MENU_REGISTRY,
  CONVERSATION_CONTEXT_MENU,
  TITLEBAR_MORE_MENU,
  bindContextMenus,
  clampContextMenuToViewport,
  executeMenuAction,
  renderContextMenu
} from "./context_menus.js";

const TRIGGER_MAP = Object.freeze([
  { selector: "[aria-label='Antigravity menu']", menuId: "app_logo_menu", side: "bottom", align: "start", verbatimCtx: true },
  { selector: "[aria-label='More actions']", menuId: "titlebar_more_menu", side: "bottom", align: "end", verbatimCtx: true },
  { selector: "[aria-label^='Select project']", menuId: "workspace_picker", side: "top", align: "start" },
  { selector: "[aria-label='Select branch'], [aria-label='Select Environment']", menuId: "jj_worktree_menu", side: "top", align: "start", verbatimCtx: true },
  { selector: "[aria-label='Add Context']", menuId: "composer_plus_menu", side: "top", align: "start" },
  { selector: "[aria-label^='Select model']", menuId: "model_picker", side: "top", align: "start" },
  { selector: "[aria-label^='Agent permissions']", menuId: "execution_mode_menu", side: "top", align: "end" },
  { selector: "[aria-label='Customize Sidebar']", menuId: "customize_sidebar", side: "bottom", align: "start" },
  { selector: "[aria-label='Pinned Actions']", menuId: "pinned_actions", side: "bottom", align: "start" },
  { selector: "[aria-label='More options'], [aria-label='Conversation options'], .conversation-kebab", menuId: "conversation_context_menu", side: "bottom", align: "start", verbatimCtx: true },
  { selector: "[aria-label='Search Conversations']", menuId: "search_modal", side: "center", align: "center" }
]);

const STYLE_ID = "csg-menus-runtime-style";

function ensureMenuStyles() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = `
.agy-overlay[role="menu"] {
  border-color: var(--border, rgba(255, 255, 255, 0.06));
  border-radius: var(--nux-radius-md, 12px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.36);
  font-size: 14px;
  font-weight: 350;
  line-height: 20px;
}
.agy-overlay[data-menu-id] {
  border-radius: 10px;
}
.agy-overlay .csg-ctx-shortcut {
  margin-left: auto;
  padding-left: 16px;
  font-family: inherit;
  font-size: 11px;
  font-weight: 400;
  line-height: 16px;
  color: var(--muted-foreground, #87888f);
  opacity: 0.85;
  white-space: nowrap;
  flex-shrink: 0;
}
.agy-overlay [role="separator"],
#agy-account-menu .agy-m3-divider {
  background-color: var(--border, rgba(255, 255, 255, 0.06));
  border-color: var(--border, rgba(255, 255, 255, 0.06));
}
.agy-overlay .agy-overlay-item {
  border-color: var(--border, rgba(255, 255, 255, 0.06));
  font-weight: 350;
  font-size: 13px;
  line-height: 18.5714px;
}
.agy-overlay .agy-overlay-item * {
  border-color: var(--border, rgba(255, 255, 255, 0.06));
}
[role="dialog"] [role="listbox"] {
  padding: 4px;
  gap: 2px;
  border-color: var(--border, rgba(255, 255, 255, 0.06));
}
[role="dialog"] [role="option"] {
  min-height: 32px;
  height: 32px;
  padding: 4px 10px;
  border-radius: 6px;
  border-color: var(--border, rgba(255, 255, 255, 0.06));
  font-size: 14px;
  font-weight: 350;
  line-height: 20px;
}
.agy-overlay .agy-overlay-item.group:has(> svg:first-child),
.agy-overlay .agy-overlay-item.group:has(> span:first-child > svg:first-child) {
  padding-left: 6px;
}
.agy-overlay .agy-overlay-item:hover:not([aria-disabled="true"]),
.agy-overlay .agy-overlay-item[data-highlighted]:not([aria-disabled="true"]) {
  background-color: var(--secondary, rgba(255, 255, 255, 0.06));
  color: var(--foreground, #ffffff);
}
.agy-overlay-item[data-destructive="true"],
.agy-overlay-item[data-destructive="true"]:hover,
.agy-overlay-item[data-destructive="true"][data-highlighted],
.agy-overlay-item[data-destructive="true"] svg {
  color: #f87171 !important;
}
@media (pointer: coarse) {
  .agy-overlay .agy-overlay-item {
    min-height: 40px;
    padding-top: 8px;
    padding-bottom: 8px;
    font-size: 16px;
  }
}
.csg-menu-surface.agy-overlay {
  position: fixed;
  background-color: color-mix(in srgb, var(--agy-theme-card, var(--card, #131317)) 84%, transparent) !important;
  border: 1px solid var(--glass-border, rgba(255, 255, 255, 0.086));
  border-radius: var(--nux-radius-md, 12px);
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 1px;
  box-shadow: inset 0 1px 0 var(--glass-highlight, rgba(255, 255, 255, 0.086)), var(--glass-shadow, 0 20px 44px -12px rgba(0, 0, 0, 0.375), 0 3px 10px -2px rgba(0, 0, 0, 0.275));
  backdrop-filter: blur(20px) saturate(1.6);
  -webkit-backdrop-filter: blur(20px) saturate(1.6);
  isolation: isolate;
  color: var(--foreground, #ffffff);
  z-index: 2147482000;
  box-sizing: border-box;
  font-family: "Google Sans Flex", "Google Sans", system-ui, -apple-system, sans-serif;
  font-size: 13px;
}
.csg-menu-surface.agy-overlay[role="dialog"] {
  background-color: color-mix(in srgb, var(--agy-theme-bg, #0a0a0c) 74%, transparent);
  backdrop-filter: blur(min(var(--agy-panel-blur, 12px), 12px));
  -webkit-backdrop-filter: blur(min(var(--agy-panel-blur, 12px), 12px));
  border: 1px solid var(--border, rgba(255, 255, 255, 0.086));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 0 0 4px rgba(255, 255, 255, 0.03), 0 20px 44px -12px rgba(0, 0, 0, 0.376), 0 3px 10px -2px rgba(0, 0, 0, 0.275);
}
.csg-menu-surface.agy-overlay[role="dialog"] [role="option"] {
  min-height: 32px;
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 14px;
  font-weight: 350;
  line-height: 20px;
}
.csg-menu-surface .agy-overlay-item {
  border-radius: 7px;
  color: rgb(188, 189, 198);
  font-size: 13px;
  font-weight: 350;
  line-height: 18.5714px;
  min-height: 26.5625px;
  padding: 4px 8px;
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  user-select: none;
  transition: background-color 100ms ease, color 100ms ease;
  box-sizing: border-box;
}
.csg-menu-surface .agy-overlay-item:has(> span:first-child > svg) { padding-left: 6px; }
.csg-menu-surface .agy-overlay-item:has(.csg-menu-item-body > .csg-menu-item-sub) { min-height: 46.5625px; padding: 6px 8px; align-items: flex-start; }
.csg-menu-surface .agy-overlay-item:hover:not([aria-disabled="true"]),
.csg-menu-surface .agy-overlay-item[data-highlighted]:not([aria-disabled="true"]) {
  background-color: var(--secondary, rgba(255, 255, 255, 0.06)) !important;
  color: var(--foreground, #ffffff) !important;
}
.csg-menu-surface .agy-overlay-item[aria-disabled="true"] { opacity: 0.45; cursor: not-allowed; }
.csg-menu-surface .csg-menu-header {
  font-size: 12px; font-weight: 450; line-height: 16px; color: rgb(135, 136, 143);
  padding: 2px 8px 4px 8px; display: flex; align-items: center; justify-content: space-between; user-select: none;
}
.csg-menu-surface .csg-menu-sep { height: 1px; background-color: rgba(255, 255, 255, 0.06); margin: 4px -4px; }
.csg-menu-surface .csg-menu-item-body { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.csg-menu-surface .csg-menu-item-row { display: flex; align-items: center; gap: 6px; min-width: 0; }
.csg-menu-surface .csg-menu-item-sub { font-size: 12px; line-height: 16px; color: rgb(135, 136, 143); }
.csg-menu-surface .csg-menu-trailing { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; padding-left: 4px; color: rgb(135, 136, 143); }
.csg-menu-surface .csg-menu-shortcut { font-size: 12px; color: rgb(135, 136, 143); padding-left: 16px; white-space: nowrap; }
.csg-menu-surface .csg-menu-badge-amber { font-size: 12px; color: #f59e0b; }
.csg-menu-surface .csg-menu-badge-pill { font-size: 11px; padding: 0 5px; border-radius: 4px; background: rgba(255, 255, 255, 0.08); color: rgb(188, 189, 198); }
.csg-menu-surface .csg-menu-search-wrap { display: flex; align-items: center; gap: 6px; padding: 4px 8px; margin-bottom: 4px; border-bottom: 1px solid rgba(255, 255, 255, 0.06); }
.csg-menu-surface .csg-menu-search-wrap input { background: transparent; border: 0; outline: none; color: #ffffff; font-size: 13px; width: 100%; }
.csg-menu-surface .csg-menu-scroll-list { max-height: 252px; overflow-y: auto; display: flex; flex-direction: column; gap: 1px; scrollbar-width: none; }
.csg-menu-surface .csg-menu-icon-btn { border-radius: 9999px; border: 0; background: transparent; color: rgb(135, 136, 143); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
.csg-menu-surface .csg-menu-icon-btn:focus-visible { outline: none; box-shadow: 0 0 0 1px var(--focus-ring-offset-color, rgb(255 255 255 / 0.25)), 0 0 0 3px var(--focus-ring-color, rgb(255 255 255 / 0.10)); }
`;
  document.head.appendChild(st);
}

let activeMenuEl = null;
let activeMenuId = null;
let activeTriggerEl = null;

export function closeActiveMenu() {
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

function positionMenu(panel, triggerEl, side, align) {
  const tr = triggerEl.getBoundingClientRect();
  const vw = window.visualViewport?.width || window.innerWidth;
  const vh = window.visualViewport?.height || window.innerHeight;
  const maxW = Math.max(120, vw - 16);
  const maxH = Math.max(80, vh - 16);
  panel.style.maxWidth = `${maxW}px`;
  panel.style.maxHeight = `${maxH}px`;
  if (panel.scrollHeight > maxH) {
    panel.style.overflowY = "auto";
  }
  const pr = panel.getBoundingClientRect();
  let left = tr.left;
  let top = tr.bottom + 4;

  if (side === "center") {
    left = Math.round((vw - pr.width) / 2);
    top = Math.round((vh - pr.height) / 2);
  } else {
    if (side === "top") top = tr.top - pr.height - 4;
    if (align === "end") left = tr.right - pr.width;
    else if (align === "center") left = tr.left + (tr.width - pr.width) / 2;
  }

  left = Math.max(8, Math.min(vw - pr.width - 8, left));
  top = Math.max(8, Math.min(vh - pr.height - 8, top));
  panel.style.position = "fixed";
  panel.style.left = `${Math.round(left)}px`;
  panel.style.top = `${Math.round(top)}px`;
}

const STORAGE_KEY = "csg_menus_state_v1";

function loadPersistedState() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePersistedState(patch) {
  try {
    const next = { ...loadPersistedState(), ...patch };
    window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next));
    return next;
  } catch {
    return patch;
  }
}

function restorePersistedState(root = document) {
  const st = loadPersistedState();
  if (st.workspace) {
    const el = root.querySelector("[aria-label^='Select project']");
    if (el) {
      const lbl = el.querySelector("span") || el;
      lbl.textContent = st.workspace;
      el.setAttribute("aria-label", `Select project, current: ${st.workspace}`);
    }
  }
  if (st.executionMode) {
    const el = root.querySelector("[aria-label^='Agent permissions']");
    if (el) {
      const lbl = el.querySelector("span") || el;
      lbl.textContent = st.executionMode;
      el.setAttribute("aria-label", `Agent permissions preset selector, current: ${st.executionMode}`);
    }
  }
  if (st.model) {
    const el = root.querySelector("[aria-label^='Select model']");
    if (el) {
      const lbl = el.querySelector("span") || el;
      lbl.textContent = st.model;
      el.setAttribute("aria-label", `Select model, current: ${st.model}`);
    }
  }
  return st;
}

function applySelectionToTrigger(menuId, item, triggerEl) {
  if (!triggerEl || !item || !item.label) return;
  if (menuId === "workspace_picker" && item.id !== "ws_new_project" && item.id !== "ws_no_project") {
    const lbl = triggerEl.querySelector("span") || triggerEl;
    lbl.textContent = item.label;
    triggerEl.setAttribute("aria-label", `Select project, current: ${item.label}`);
    savePersistedState({ workspace: item.label });
  } else if (menuId === "execution_mode_menu") {
    const lbl = triggerEl.querySelector("span") || triggerEl;
    lbl.textContent = item.label;
    triggerEl.setAttribute("aria-label", `Agent permissions preset selector, current: ${item.label}`);
    savePersistedState({ executionMode: item.label });
  } else if (menuId === "model_picker" && item.id.startsWith("model_") && item.id !== "model_view_usage") {
    const full = item.inlineSub ? `${item.label} ${item.inlineSub}` : item.label;
    const lbl = triggerEl.querySelector("span") || triggerEl;
    lbl.textContent = full;
    triggerEl.setAttribute("aria-label", `Select model, current: ${full}`);
    savePersistedState({ model: full });
  } else if (menuId === "jj_worktree_menu" && item.id === "wt_local") {
    const lbl = triggerEl.querySelector("span") || triggerEl;
    lbl.textContent = "main";
    savePersistedState({ worktree: "main" });
  } else if (menuId === "pinned_actions") {
    savePersistedState({ pinnedSort: item.id });
  } else if (menuId === "customize_sidebar" && item.id === "sb_archived") {
    const prev = loadPersistedState();
    savePersistedState({ archivedOnly: !prev.archivedOnly });
  }
}

export function openMenuForTrigger(menuId, triggerEl, side, align) {
  ensureMenuStyles();
  if (activeMenuId === menuId && activeTriggerEl === triggerEl) {
    closeActiveMenu();
    return null;
  }
  closeActiveMenu();
  const def = ALL_MENUS.find((m) => m.id === menuId);
  if (!def) return null;

  let panel = null;
  if (
    menuId === "app_logo_menu" ||
    menuId === "jj_worktree_menu" ||
    menuId === "conversation_context_menu" ||
    menuId === "titlebar_more_menu" ||
    def === CONVERSATION_CONTEXT_MENU ||
    def === TITLEBAR_MORE_MENU
  ) {
    const tr = triggerEl ? triggerEl.getBoundingClientRect() : { left: 22, right: 202, top: 837, bottom: 205 };
    const menuW = def.panelRect?.w || 180;
    const menuH = def.panelRect?.h || 180;
    const x = align === "end" ? tr.right - menuW : tr.left;
    const y = side === "top" ? tr.top - menuH - 4 : tr.bottom + 4;
    panel = renderContextMenu(def, {
      x,
      y,
      side: side || "bottom",
      align: align || "start",
      onClose: closeActiveMenu
    });
    document.body.appendChild(panel);
    clampContextMenuToViewport(panel);
  } else {
    panel = renderMenu(def, { open: true, autofocus: true });
    document.body.appendChild(panel);
    clampContextMenuToViewport(panel);
    positionMenu(panel, triggerEl, side || def.anchorSide, align || def.anchorAlign);
  }

  activeMenuEl = panel;
  activeMenuId = menuId;
  activeTriggerEl = triggerEl;
  if (triggerEl) {
    triggerEl.setAttribute("aria-expanded", "true");
    triggerEl.setAttribute("data-popup-open", "");
  }
  return panel;
}

const LIVE_SHELL_OWNED_MENUS = new Set([
  "app_logo_menu",
  "header_more_menu",
  "titlebar_more_menu",
  "workspace_picker",
  "jj_worktree_menu",
  "composer_plus_menu",
  "model_picker",
  "execution_mode_menu",
  "search_modal"
]);

function isLiveShellDocument(root = document) {
  if (!root || typeof root.querySelector !== "function") return false;
  return !!(
    root.querySelector("#agy-shell") ||
    root.querySelector("#csg-shell-prompt") ||
    (typeof window !== "undefined" && (window.csgRemoteHub || window.csgComposerPalette))
  );
}

export function installMenusRuntime(root = document) {
  if (typeof window === "undefined" || window.__csgMenusRuntimeInstalled) return;
  window.__csgMenusRuntimeInstalled = true;
  ensureMenuStyles();
  const liveShell = isLiveShellDocument(root);
  if (!liveShell) {
    restorePersistedState(root);
  }

  const prevDispatch = window.CsgMenuDispatch;
  window.CsgMenuDispatch = (ev) => {
    const def = ALL_MENUS.find((m) => m.id === ev.menuId);
    const item = def?.items?.find((i) => i.id === ev.itemId);
    if (ev.type === "click" && item) {
      applySelectionToTrigger(ev.menuId, item, activeTriggerEl);
      if (item.action) executeMenuAction(item.action, ev);
      window.dispatchEvent(new CustomEvent("csg:menu-select", { detail: { menuId: ev.menuId, itemId: ev.itemId, label: item.label || "", action: item.action || "" } }));
      if (item.kind !== "checkbox" && item.kind !== "search" && (!item.hasSubmenu || ev.menuId === "model_picker")) {
        closeActiveMenu();
      }
    } else if (ev.type === "close") {
      closeActiveMenu();
    }
    if (typeof prevDispatch === "function") prevDispatch(ev);
  };

  root.addEventListener("click", (ev) => {
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    if (activeMenuEl && activeMenuEl.contains(target)) return;

    const isLive = isLiveShellDocument(root);
    for (const entry of TRIGGER_MAP) {
      if (isLive && LIVE_SHELL_OWNED_MENUS.has(entry.menuId)) continue;
      const btn = target.closest(entry.selector);
      if (btn) {
        ev.preventDefault();
        ev.stopPropagation();
        openMenuForTrigger(entry.menuId, btn, entry.side, entry.align);
        return;
      }
    }
    if (activeMenuEl) closeActiveMenu();
  }, true);

  root.addEventListener("keydown", (ev) => {
    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey) {
      const kl = String(ev.key || "").toLowerCase();
      if (kl === "k" || kl === "p" || ev.code === "KeyK" || ev.code === "KeyP") {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        closeActiveMenu();
        if (typeof window !== "undefined") {
          try { window.CsgContextMenus?.close?.(); } catch {}
          try { window.CSGProfileDropdown?.close?.(); } catch {}
          window.dispatchEvent(new CustomEvent("csg:open-command-palette", { detail: { mode: "Conversations" } }));
        }
        let inp = root.querySelector('[role="dialog"]:not([hidden]) input[type="text"], [role="dialog"]:not([hidden]) input');
        if (!inp) {
          const searchBtn = root.querySelector("[aria-label='Search Conversations']");
          openMenuForTrigger("search_modal", searchBtn || document.body, "center", "center");
          inp = root.querySelector('.csg-menu-surface[role="dialog"] input, [role="dialog"]:not([hidden]) input');
        }
        if (inp && typeof inp.focus === "function") {
          try { inp.focus({ preventScroll: true }); } catch { inp.focus(); }
          if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
            window.requestAnimationFrame(() => {
              if (inp && inp.isConnected) {
                try { inp.focus({ preventScroll: true }); } catch { inp.focus(); }
              }
            });
          }
        }
        return;
      }
    }
    if (ev.key === "Escape" && activeMenuEl) {
      ev.preventDefault();
      closeActiveMenu();
    }
  }, true);

  bindContextMenus(document.body);
  window.CsgMenusRuntime = { openMenuForTrigger, closeActiveMenu, loadPersistedState, restorePersistedState, TRIGGER_MAP, MENU_REGISTRY, CONTEXT_MENU_REGISTRY };
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => installMenusRuntime(document), { once: true });
  } else {
    installMenusRuntime(document);
  }
}
