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
import { MENU_REGISTRY, SUBMENU_REGISTRY, renderMenu } from "./menu_registry.js";
import {
  ALL_MENUS,
  CONTEXT_MENU_REGISTRY,
  CONVERSATION_CONTEXT_MENU,
  TITLEBAR_MORE_MENU,
  bindContextMenus,
  clampContextMenuToViewport,
  computeRootMenuPlacement,
  executeMenuAction,
  renderContextMenu
} from "./context_menus.js";

const TRIGGER_MAP = Object.freeze([
  { selector: "[aria-label='Darkmatter menu'], [aria-label='Antigravity menu']", menuId: "app_logo_menu", side: "bottom", align: "start", verbatimCtx: true },
  { selector: "[aria-label='More actions']", menuId: "titlebar_more_menu", side: "bottom", align: "end", verbatimCtx: true },
  { selector: "[aria-label^='Select project']", menuId: "workspace_picker", side: "top", align: "start" },
  { selector: "[aria-label='Select branch'], [aria-label='Select Environment']", menuId: "jj_worktree_menu", side: "top", align: "start", verbatimCtx: true },
  { selector: "[aria-label='Add Context']", menuId: "composer_plus_menu", side: "top", align: "start" },
  { selector: "[aria-label^='Select model']", menuId: "model_picker", side: "top", align: "start" },
  { selector: "[aria-label^='Agent permissions']", menuId: "execution_mode_menu", side: "top", align: "end" },
  { selector: "[aria-label='Customize Sidebar']", menuId: "customize_sidebar", side: "bottom", align: "start" },
  { selector: "[aria-label='Pinned Actions']", menuId: "pinned_actions", side: "bottom", align: "start" },
  { selector: "[aria-label='More options']:not([data-action='project-kebab']):not([data-testid='conversation-kebab']), [aria-label='Conversation options']", menuId: "conversation_context_menu", side: "bottom", align: "start", verbatimCtx: true },
  { selector: "[aria-label='Search Conversations']", menuId: "search_modal", side: "center", align: "center" }
]);

const LINK_ID = "csg-menus-append-link";

const J2W_MENU_NODE = Object.freeze({
  menuOpen: 601,
  submenuOpen: 602,
  itemSelect: 603
});
const J2W_EV_CLICK = 1 << 1;

function dispatchMenuJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

function ensureMenuStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(LINK_ID) || document.querySelector('link[href*="menus_append.css"]')) return;
  const link = document.createElement("link");
  link.id = LINK_ID;
  link.rel = "stylesheet";
  link.href = "/ui/menus/menus_append.css";
  document.head.appendChild(link);
}

export function shouldUseCustomMenus() {
  try {
    return !!(
      typeof window !== "undefined" &&
      window.CSGVdomApplier?.shouldUseCustom?.("menus")
    );
  } catch {
    return false;
  }
}

let activeMenuEl = null;
let activeMenuId = null;
let activeTriggerEl = null;
let activeMenuSide = "bottom";
let activeMenuAlign = "start";
let lastSubmenuKey = "";

export function closeActiveMenu(opts = {}) {
  const prevTrigger = activeTriggerEl;
  if (activeMenuEl) {
    if (typeof activeMenuEl.__csgCleanup === "function") {
      activeMenuEl.__csgCleanup();
    }
    activeMenuEl.remove();
    activeMenuEl = null;
  }
  if (prevTrigger) {
    prevTrigger.setAttribute("aria-expanded", "false");
    prevTrigger.removeAttribute("data-popup-open");
    activeTriggerEl = null;
    if (opts && opts.restoreFocus && prevTrigger.isConnected && typeof prevTrigger.focus === "function") {
      try { prevTrigger.focus({ preventScroll: true }); } catch {}
    }
  }
  activeMenuId = null;
  lastSubmenuKey = "";
  if (typeof window !== "undefined") {
    try { window.CSGOverlayCoordinator?.release?.("menus-runtime"); } catch {}
  }
}

function positionMenu(panel, triggerEl, side, align) {
  const vw = window.visualViewport?.width || window.innerWidth || 1440;
  const vh = window.visualViewport?.height || window.innerHeight || 900;
  const maxW = Math.max(120, vw - 16);
  const maxH = Math.max(80, vh - 16);
  panel.style.maxWidth = `${maxW}px`;
  panel.style.maxHeight = `${maxH}px`;
  if (panel.scrollHeight > maxH) {
    panel.style.overflowY = "auto";
  }
  const tr = triggerEl ? triggerEl.getBoundingClientRect() : { left: 8, top: 8, right: 8, bottom: 8, width: 0, height: 0 };
  const pr = panel.getBoundingClientRect();
  const placed = computeRootMenuPlacement(
    tr,
    pr.width,
    pr.height,
    vw,
    vh,
    side || "bottom",
    align || "start",
    4,
    8
  );
  panel.style.position = "fixed";
  panel.style.left = `${placed.left}px`;
  panel.style.top = `${placed.top}px`;
  panel.setAttribute("data-side", placed.side);
  panel.setAttribute("data-align", placed.align);
  if (placed.scrollable) {
    panel.style.overflowY = "auto";
  }
}

const STORAGE_KEY = "csg_menus_state_v1";

function loadPersistedState() {
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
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
    closeActiveMenu({ restoreFocus: true });
    return null;
  }
  closeActiveMenu();
  const def = ALL_MENUS.find((m) => m.id === menuId);
  if (!def) return null;
  if (typeof window !== "undefined") {
    try { window.CSGOverlayCoordinator?.claim?.("menus-runtime", () => closeActiveMenu()); } catch {}
    try { window.CsgContextMenus?.close?.(); } catch {}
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

  const resolvedSide = side || def.anchorSide || "bottom";
  const resolvedAlign = align || def.anchorAlign || "start";
  let panel = null;

  if (shouldUseCustomMenus() && typeof window.CSGVdomApplier?.mountSurface === "function") {
    const slot = document.createElement("div");
    slot.className = "csg-menu-surface agy-overlay surface-glass bg-card text-foreground rounded-[12px] border border-border shadow-md";
    slot.setAttribute("role", def.role || "menu");
    slot.setAttribute("data-menu-id", def.id);
    slot.setAttribute("data-ab-mode", "custom");
    document.body.appendChild(slot);
    try {
      window.CSGVdomApplier.mountSurface("menus", slot, { menuId: def.id });
      panel = slot;
      positionMenu(panel, triggerEl, resolvedSide, resolvedAlign);
    } catch {
      slot.remove();
      panel = null;
    }
  }

  if (!panel) {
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
      const x = resolvedAlign === "end" ? tr.right - menuW : tr.left;
      const y = resolvedSide === "top" ? tr.top - menuH - 4 : tr.bottom + 4;
      panel = renderContextMenu(def, {
        x,
        y,
        side: resolvedSide,
        align: resolvedAlign,
        onClose: () => closeActiveMenu({ restoreFocus: true })
      });
      document.body.appendChild(panel);
      clampContextMenuToViewport(panel);
    } else {
      panel = renderMenu(def, {
        open: true,
        autofocus: true,
        onClose: () => closeActiveMenu({ restoreFocus: true })
      });
      document.body.appendChild(panel);
      positionMenu(panel, triggerEl, resolvedSide, resolvedAlign);
    }
  }

  activeMenuEl = panel;
  activeMenuId = menuId;
  activeTriggerEl = triggerEl;
  activeMenuSide = resolvedSide;
  activeMenuAlign = resolvedAlign;
  if (triggerEl) {
    triggerEl.setAttribute("aria-expanded", "true");
    triggerEl.setAttribute("data-popup-open", "");
  }
  dispatchMenuJs2Wasm(J2W_MENU_NODE.menuOpen, J2W_EV_CLICK, {
    menuId: String(menuId || ""),
    side: String(resolvedSide),
    align: String(resolvedAlign)
  });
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
  "customize_sidebar",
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
    const def = ALL_MENUS.find((m) => m.id === ev.menuId) || SUBMENU_REGISTRY[ev.menuId];
    const item = def?.items?.find((i) => i.id === ev.itemId);
    if (ev.type === "hover" && item && item.hasSubmenu && ev.menuId !== "model_picker") {
      const subKey = `${ev.menuId || ""}:${ev.itemId || ""}`;
      if (subKey !== lastSubmenuKey) {
        lastSubmenuKey = subKey;
        dispatchMenuJs2Wasm(J2W_MENU_NODE.submenuOpen, J2W_EV_CLICK, {
          menuId: String(ev.menuId || ""),
          itemId: String(ev.itemId || ""),
          submenuId: String(item.submenuId || "")
        });
      }
    } else if (ev.type === "click" && item) {
      if (item.hasSubmenu && ev.menuId !== "model_picker") {
        dispatchMenuJs2Wasm(J2W_MENU_NODE.submenuOpen, J2W_EV_CLICK, {
          menuId: String(ev.menuId || ""),
          itemId: String(ev.itemId || ""),
          submenuId: String(item.submenuId || "")
        });
      }
      dispatchMenuJs2Wasm(J2W_MENU_NODE.itemSelect, J2W_EV_CLICK, {
        menuId: String(ev.menuId || ""),
        itemId: String(ev.itemId || ""),
        action: String(item.action || ""),
        label: String(item.label || "")
      });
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
    if (activeMenuEl && (activeMenuEl.contains(target) || target.closest("[data-nested], .csg-menu-submenu-panel"))) return;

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
      if (activeMenuEl.__csgCloseInnermostSubmenu?.()) return;
      closeActiveMenu({ restoreFocus: true });
    }
  }, true);

  const reclampOpenMenu = () => {
    if (!activeMenuEl) return;
    if (activeMenuEl.classList.contains("csg-menu-surface")) {
      positionMenu(activeMenuEl, activeTriggerEl, activeMenuSide, activeMenuAlign);
    } else {
      clampContextMenuToViewport(activeMenuEl);
    }
  };
  window.addEventListener("resize", reclampOpenMenu);
  window.visualViewport?.addEventListener?.("resize", reclampOpenMenu);
  window.addEventListener("csg:close-all-popovers", (ev) => {
    if (ev?.detail?.except !== "menus-runtime") closeActiveMenu();
  });

  bindContextMenus(document.body);
  window.CsgMenusRuntime = { openMenuForTrigger, closeActiveMenu, shouldUseCustomMenus, loadPersistedState, restorePersistedState, TRIGGER_MAP, MENU_REGISTRY, CONTEXT_MENU_REGISTRY };
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => installMenusRuntime(document), { once: true });
  } else {
    installMenusRuntime(document);
  }
}
