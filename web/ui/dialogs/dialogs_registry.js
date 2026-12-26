/*
 * Data-driven Antigravity Overlay Registry & Controller.
 * Adding a new dialog, popover, sheet, drawer, toast, or tooltip is a pure
 * data entry in OVERLAY_REGISTRY.
 *
 * Grounded in parity/reverse/bundles/main.js, parity/dom/menus/diffs/*.json,
 * parity/dom/geometry.json, and parity/css/computed_styles.json.
 */

export const OVERLAY_LAYERS = Object.freeze({
  SIDEBAR_BACKDROP: 40,
  SIDEBAR_DRAWER: 50,
  SHEET_BACKDROP: 4000,
  SHEET_VIEWPORT: 4001,
  MODAL: 5000,
  QUICK_INPUT: 5050,
  POPOVER: 6000,
  WEBVIEW_CARD: 6000,
  TOAST: 7000,
  TOOLTIP: 8000,
});

export const SETTINGS_MODAL_REF = Object.freeze({
  id: "settings-modal",
  owner: "@ui-settings",
  zIndex: OVERLAY_LAYERS.MODAL,
  backdropRect: { x: 0, y: 0, w: 1829, h: 983 },
  dialogRect: { x: 403, y: 98, w: 1024, h: 786 },
  closeRect: { x: 1382, y: 115, w: 28, h: 28 },
  searchRect: { x: 413, y: 112, w: 206, h: 30 },
  route: "/settings",
  source: "parity/dom/menus/diffs/08_settings_modal.json",
});

export const VERBATIM_DROPDOWN_CLASSES = Object.freeze({
  menu: "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] scrollbar-none flex flex-col animate-slideIn origin-[var(--transform-origin)] overflow-y-auto max-h-[min(var(--available-height,calc(100dvh-16px)),calc(100dvh-16px))] p-1 gap-px",
  group: "flex flex-col gap-px",
  heading: "text-sm px-2 pb-1 text-muted-foreground font-medium select-none",
  item: "agy-overlay-item group w-full pr-2 pl-2 text-left text-compact cursor-pointer data-[disabled]:cursor-not-allowed outline-none no-focus-ring transition-colors select-none flex items-center rounded-md pointer-coarse:min-h-11 data-[disabled]:opacity-50 py-1 gap-1.5 focus:bg-secondary focus:text-foreground data-[highlighted]:bg-secondary data-[highlighted]:text-foreground text-secondary-foreground justify-between data-[checked]:text-foreground",
  label: "min-w-0 truncate",
  settingsSearchResults: "m-0 p-0 list-none flex flex-col gap-0.5",
});

export function buildVerbatimDropdownMenu({ ariaLabel, heading, items = [], extraMenuClasses = "" }) {
  const menu = document.createElement("div");
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-orientation", "vertical");
  if (ariaLabel) menu.setAttribute("aria-label", ariaLabel);
  menu.setAttribute("tabindex", "-1");
  menu.className = extraMenuClasses
    ? `${VERBATIM_DROPDOWN_CLASSES.menu} ${extraMenuClasses}`
    : VERBATIM_DROPDOWN_CLASSES.menu;

  const group = document.createElement("div");
  group.setAttribute("role", "group");
  group.className = VERBATIM_DROPDOWN_CLASSES.group;

  if (heading) {
    const hdr = document.createElement("div");
    hdr.setAttribute("role", "presentation");
    hdr.className = VERBATIM_DROPDOWN_CLASSES.heading;
    hdr.textContent = heading;
    group.appendChild(hdr);
  }

  const listGroup = document.createElement("div");
  listGroup.setAttribute("role", "group");
  listGroup.className = VERBATIM_DROPDOWN_CLASSES.group;

  for (const item of items) {
    const row = document.createElement("div");
    row.setAttribute("role", item.role || "menuitem");
    row.setAttribute("tabindex", item.active ? "0" : "-1");
    if (item.checked !== undefined) {
      row.setAttribute("aria-checked", item.checked ? "true" : "false");
      row.setAttribute(item.checked ? "data-checked" : "data-unchecked", "");
    }
    if (item.testid) row.setAttribute("data-testid", item.testid);
    row.className = VERBATIM_DROPDOWN_CLASSES.item;

    const span = document.createElement("span");
    span.className = VERBATIM_DROPDOWN_CLASSES.label;
    span.textContent = item.label || "";
    row.appendChild(span);

    if (typeof item.onSelect === "function") {
      row.addEventListener("click", () => item.onSelect(item));
    }
    listGroup.appendChild(row);
  }

  group.appendChild(listGroup);
  menu.appendChild(group);
  return menu;
}

export const OVERLAY_REGISTRY = Object.freeze([
  Object.freeze({
    id: "modal-dialog-standard",
    kind: "dialog",
    title: "Modal Dialog",
    triggerId: "trigger-modal-standard",
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 658, y: 311, w: 512, h: 360 }), // DESIGN centered max-w-lg
    routeOrAction: "dialog:standard:open",
    source: "parity/reverse/bundles/main.js@4082600 (ZI)",
  }),
  Object.freeze({
    id: "confirm-alert-dialog",
    kind: "alertdialog",
    title: "Delete Voice Recordings",
    triggerId: "trigger-confirm-alert",
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 690, y: 391, w: 448, h: 200 }), // DESIGN centered max-w-md
    routeOrAction: "dialog:confirm:delete",
    source: "parity/reverse/bundles/main.js@7173961 (voice-delete-recordings-modal)",
  }),
  Object.freeze({
    id: "confirm-delete-conversation",
    kind: "alertdialog",
    title: "Delete Conversation",
    triggerId: "trigger-delete-conversation",
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 690, y: 391, w: 448, h: 200 }), // DESIGN centered max-w-md
    routeOrAction: "conversation:delete",
    source: "parity/reverse/bundles/main.js@10157425 (confirm-delete-conversation)",
  }),
  Object.freeze({
    id: "confirm-archive-conversation",
    kind: "alertdialog",
    title: "Archive Conversation",
    triggerId: "trigger-archive-conversation",
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 690, y: 391, w: 448, h: 200 }), // DESIGN centered max-w-md
    routeOrAction: "conversation:archive",
    source: "parity/reverse/bundles/main.js@10156585 (confirm-archive-conversation)",
  }),
  Object.freeze({
    id: "rename-conversation-dialog",
    kind: "dialog",
    title: "Rename Conversation",
    triggerId: "trigger-rename-conversation",
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 690, y: 391, w: 448, h: 200 }), // DESIGN centered max-w-md
    routeOrAction: "conversation:rename",
    source: "parity/reverse/bundles/main.js@10225225 (rename-conversation-input)",
  }),
  Object.freeze({
    id: "ssh-connect-dialog",
    kind: "dialog",
    title: "Connect via SSH",
    triggerId: "trigger-ssh-connect",
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 658, y: 311, w: 512, h: 320 }), // DESIGN centered max-w-lg
    routeOrAction: "ssh:connect",
    source: "parity/reverse/bundles/main.js@9923334 (ssh-connect-dialog)",
  }),
  Object.freeze({
    id: "permissions-form-dialog",
    kind: "dialog",
    title: "Declared Permissions",
    triggerId: "trigger-permissions-dialog",
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 594, y: 271, w: 640, h: 440 }), // DESIGN centered max-w-[640px]
    routeOrAction: "/plugins",
    source: "parity/reverse/bundles/main.js@9150658 (declared-permissions-dialog)",
  }),
  Object.freeze({
    id: "media-lightbox-modal",
    kind: "dialog",
    title: "Media Preview",
    triggerId: "trigger-media-lightbox",
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 214, y: 98, w: 1400, h: 786 }), // DESIGN lightbox
    routeOrAction: "dialog:media:preview",
    source: "parity/reverse/bundles/main.js@4095997 (media-modal)",
  }),
  Object.freeze({
    id: "search-quick-input-modal",
    kind: "dialog",
    title: "Search Conversations",
    triggerId: "trigger-search-modal",
    layer: "QUICK_INPUT",
    zIndex: OVERLAY_LAYERS.QUICK_INPUT,
    backdropZ: OVERLAY_LAYERS.QUICK_INPUT,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: false }),
    rect: Object.freeze({ x: 594, y: 246, w: 640, h: 520 }), // w-[40rem] at 25vh (07_search_modal.png)
    routeOrAction: "dialog:search:conversations",
    source: "parity/reverse/bundles/main.js@10070368; parity/screenshots/07_search_modal.png",
  }),
  Object.freeze({
    id: "popover-dropdown-panel",
    kind: "popover",
    title: "Add Context",
    triggerId: "trigger-popover-panel",
    layer: "POPOVER",
    zIndex: OVERLAY_LAYERS.POPOVER,
    backdropZ: 0,
    modal: false,
    focusTrap: false,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: false }),
    rect: Object.freeze({ x: 662, y: 717, w: 160, h: 195 }), // 09_composer_plus_menu.json
    routeOrAction: "popover:add_context",
    source: "parity/reverse/bundles/main.js@6658461; parity/dom/menus/diffs/09_composer_plus_menu.json",
  }),
  Object.freeze({
    id: "bottom-sheet-aux-drawer",
    kind: "sheet",
    title: "Aux Bottom Sheet",
    triggerId: "trigger-bottom-sheet",
    layer: "SHEET_VIEWPORT",
    zIndex: OVERLAY_LAYERS.SHEET_VIEWPORT,
    backdropZ: OVERLAY_LAYERS.SHEET_BACKDROP,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true, swipeDown: true }),
    rect: Object.freeze({ x: 574, y: 540, w: 680, h: 443 }), // max-h 90dvh bottom sheet
    routeOrAction: "sheet:aux:open",
    source: "parity/reverse/bundles/main.js@4588497 (bottom-sheet)",
  }),
  Object.freeze({
    id: "mobile-sidebar-drawer",
    kind: "drawer",
    title: "Navigation Sidebar",
    triggerId: "trigger-sidebar-drawer",
    layer: "SIDEBAR_DRAWER",
    zIndex: OVERLAY_LAYERS.SIDEBAR_DRAWER,
    backdropZ: OVERLAY_LAYERS.SIDEBAR_BACKDROP,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 0, y: 0, w: 256, h: 983 }), // sidebar width 256px
    routeOrAction: "drawer:sidebar:toggle",
    source: "parity/reverse/bundles/main.js@12076030 (sidebar-popover-backdrop)",
  }),
  Object.freeze({
    id: "webview-prompt-card",
    kind: "dialog",
    title: "Embedded Browser Prompt",
    triggerId: "trigger-webview-prompt",
    layer: "WEBVIEW_CARD",
    zIndex: OVERLAY_LAYERS.WEBVIEW_CARD,
    backdropZ: 0,
    modal: false,
    focusTrap: false,
    dismiss: Object.freeze({ escape: true, outsidePress: false, closeButton: true }),
    rect: Object.freeze({ x: 704, y: 72, w: 420, h: 176 }), // w-[420px] fixed top-centered
    routeOrAction: "browser:text",
    source: "parity/reverse/bundles/main.js@6878018 (webview-prompt-card)",
  }),
  Object.freeze({
    id: "toast-notification-stack",
    kind: "toast",
    title: "Notifications",
    triggerId: "trigger-toast-push",
    layer: "TOAST",
    zIndex: OVERLAY_LAYERS.TOAST,
    backdropZ: 0,
    modal: false,
    focusTrap: false,
    dismiss: Object.freeze({ escape: false, outsidePress: false, closeButton: true, swipeDown: true, timeoutMs: 5000 }),
    rect: Object.freeze({ x: 1433, y: 895, w: 384, h: 76 }), // fixed bottom-3 right-3 max-w-sm
    routeOrAction: "toast:push",
    source: "parity/reverse/bundles/main.js@10123406, @10133586 (limit: 5)",
  }),
  Object.freeze({
    id: "agent-input-banner",
    kind: "banner",
    title: "A holiday reset, on us",
    triggerId: "trigger-input-banner",
    layer: "BASE",
    zIndex: 10,
    backdropZ: 0,
    modal: false,
    focusTrap: false,
    dismiss: Object.freeze({ escape: false, outsidePress: false, closeButton: true }),
    rect: Object.freeze({ x: 669, y: 833, w: 740, h: 104 }), // parity/dom/geometry.json [804]
    routeOrAction: "banner:holiday_reset:dismiss",
    source: "parity/dom/geometry.json [804..816]; parity/css/computed_styles.json [804]",
  }),
  Object.freeze({
    id: "compact-tooltip",
    kind: "tooltip",
    title: "Compact Tooltip",
    triggerId: null,
    layer: "TOOLTIP",
    zIndex: OVERLAY_LAYERS.TOOLTIP,
    backdropZ: 0,
    modal: false,
    focusTrap: false,
    dismiss: Object.freeze({ escape: true, outsidePress: false, closeButton: false, pointerOut: true, scroll: true }),
    rect: Object.freeze({ x: 0, y: 0, w: 180, h: 28 }), // dynamic anchor, sideOffset: 6px, max-w-[320px]
    routeOrAction: "tooltip:show",
    source: "parity/reverse/bundles/main.js@4061853 (OEb zIndex: 8000), @4066500",
  }),
]);

const AGY_CLOSE_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const STORAGE_KEY = "csg:dialogs:state:v1";

export class OverlayController {
  constructor(registry = OVERLAY_REGISTRY) {
    this.registry = new Map(registry.map((def) => [def.id, def]));
    this.stack = [];
    this.returnFocusMap = new Map();
    this.toasts = [];
    this.toastSeq = 0;
    this.toastExpanded = false;
    this.tooltipTimer = null;
    this.activeTooltipEl = null;
    this.persisted = this._loadState();

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    if (typeof document !== "undefined") {
      document.addEventListener("keydown", this._onKeyDown, true);
      document.addEventListener("pointerdown", this._onPointerDown, true);
    }
  }

  _loadState() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      return raw ? JSON.parse(raw) : { dismissedBanners: [], sshConfigFile: "~/.ssh/config", sshLastHost: "" };
    } catch {
      return { dismissedBanners: [], sshConfigFile: "~/.ssh/config", sshLastHost: "" };
    }
  }

  _saveState() {
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.persisted));
      }
    } catch {}
  }

  restorePersistedState() {
    if (typeof document === "undefined") return;
    if (Array.isArray(this.persisted.dismissedBanners)) {
      for (const bid of this.persisted.dismissedBanners) {
        document.getElementById(bid)?.classList.add("agy-overlay-hidden");
      }
    }
    const cfgName = document.getElementById("ssh-config-file-name");
    if (cfgName && this.persisted.sshConfigFile) cfgName.textContent = this.persisted.sshConfigFile;
    const hostInput = document.getElementById("ssh-connect-host-input");
    if (hostInput && this.persisted.sshLastHost) hostInput.value = this.persisted.sshLastHost;
  }

  open(id, openerEl = document.activeElement) {
    const def = this.registry.get(id);
    const el = document.getElementById(id);
    if (!def || !el) return false;

    if (!this.stack.includes(id)) {
      this.stack.push(id);
      this.returnFocusMap.set(id, openerEl instanceof HTMLElement ? openerEl : null);
    }

    el.classList.remove("agy-overlay-hidden");
    el.removeAttribute("data-closed");
    el.setAttribute("data-open", "");
    const dialogEl = el.querySelector('[role="dialog"], [role="alertdialog"], [data-popover-popup]');
    if (dialogEl) dialogEl.setAttribute("aria-hidden", "false");

    if (def.kind === "popover" && openerEl instanceof HTMLElement) {
      this._positionPopover(el, openerEl);
    }

    if (def.focusTrap || def.kind === "dialog" || def.kind === "alertdialog") {
      const target =
        el.querySelector('[data-autofocus="true"]') ||
        el.querySelector(FOCUSABLE_SELECTOR) ||
        dialogEl;
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    }
    return true;
  }

  close(id) {
    const def = this.registry.get(id);
    const el = document.getElementById(id);
    if (!def || !el) return false;

    el.setAttribute("data-closed", "");
    el.removeAttribute("data-open");
    el.classList.add("agy-overlay-hidden");
    const dialogEl = el.querySelector('[role="dialog"], [role="alertdialog"], [data-popover-popup]');
    if (dialogEl) dialogEl.setAttribute("aria-hidden", "true");

    this.stack = this.stack.filter((x) => x !== id);
    const opener = this.returnFocusMap.get(id);
    this.returnFocusMap.delete(id);
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    return true;
  }

  toggle(id, openerEl) {
    return this.stack.includes(id) ? this.close(id) : this.open(id, openerEl);
  }

  _positionPopover(containerEl, triggerEl) {
    const r = triggerEl.getBoundingClientRect();
    const sideOffset = 6;
    const panelW = containerEl.offsetWidth || 224;
    const panelH = containerEl.offsetHeight || 200;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1829;
    const vh = typeof window !== "undefined" ? window.innerHeight : 983;
    const left = Math.max(8, Math.min(r.left, vw - panelW - 8));
    let top = r.bottom + sideOffset;
    let side = "bottom";
    if (top + panelH > vh - 8 && r.top - sideOffset - panelH >= 8) {
      top = r.top - panelH - sideOffset;
      side = "top";
    } else {
      top = Math.max(8, Math.min(top, vh - panelH - 8));
    }
    containerEl.style.left = `${left}px`;
    containerEl.style.top = `${top}px`;
    const popup = containerEl.querySelector("[data-popover-popup]");
    if (popup) popup.setAttribute("data-side", side);
  }

  _onKeyDown(ev) {
    if (ev.key === "Escape") {
      this.hideTooltip();
      for (let i = this.stack.length - 1; i >= 0; i--) {
        const id = this.stack[i];
        const def = this.registry.get(id);
        if (def && def.dismiss.escape) {
          ev.preventDefault();
          ev.stopPropagation();
          this.close(id);
          return;
        }
      }
      return;
    }

    if (ev.key === "Tab" && this.stack.length > 0) {
      const topId = this.stack[this.stack.length - 1];
      const def = this.registry.get(topId);
      if (!def || !def.focusTrap) return;
      const root = document.getElementById(topId);
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (n) =>
          n.getClientRects().length > 0 &&
          !n.closest("[hidden]") &&
          (typeof getComputedStyle !== "function" ||
            (getComputedStyle(n).visibility !== "hidden" && getComputedStyle(n).display !== "none"))
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
  }

  _onPointerDown(ev) {
    if (this.stack.length === 0) return;
    const topId = this.stack[this.stack.length - 1];
    const def = this.registry.get(topId);
    if (!def || !def.dismiss.outsidePress) return;
    const root = document.getElementById(topId);
    if (!root) return;
    const panel =
      root.querySelector('[role="dialog"], [role="alertdialog"], [data-popover-popup], .aux-drawer-popup, .agy-sidebar-drawer, .quick-input-widget') ||
      root;
    const trigger = def.triggerId ? document.getElementById(def.triggerId) : null;
    if (!panel.contains(ev.target) && (!trigger || !trigger.contains(ev.target))) {
      this.close(topId);
    }
  }

  /* --- Toast Stack (max 4 visible, click-to-dismiss, 3500ms default, duration: 0 sticky) --- */
  pushToast({ title = "", description = "", message = "", actionLabel, duration, timeoutMs } = {}) {
    const viewport = typeof document !== "undefined" ? document.getElementById("toast-notification-stack") : null;
    const effectiveMs =
      duration !== undefined ? Number(duration) : timeoutMs !== undefined ? Number(timeoutMs) : 3500;
    const id = `toast-${++this.toastSeq}`;
    const entry = {
      id,
      title: String(title),
      description: String(description || message || ""),
      actionLabel,
      timeoutMs: Number.isFinite(effectiveMs) ? effectiveMs : 3500,
      timer: 0,
    };
    this.toasts.unshift(entry);
    while (this.toasts.length > 4) {
      const dropped = this.toasts.pop();
      if (dropped && dropped.timer) clearTimeout(dropped.timer);
    }
    if (viewport) this._renderToasts(viewport);
    if (entry.timeoutMs > 0) {
      entry.timer = setTimeout(() => this.dismissToast(id), entry.timeoutMs);
    }
    return id;
  }

  dismissToast(id) {
    const viewport = typeof document !== "undefined" ? document.getElementById("toast-notification-stack") : null;
    for (const t of this.toasts) {
      if (t.id === id && t.timer) clearTimeout(t.timer);
    }
    this.toasts = this.toasts.filter((t) => t.id !== id);
    if (viewport) this._renderToasts(viewport);
  }

  _renderToasts(viewport) {
    viewport.innerHTML = "";
    this.toasts.forEach((t, idx) => {
      const root = document.createElement("div");
      root.className = "toast-root agy-toast surface-glass";
      root.style.setProperty("--toast-index", String(idx));
      root.style.setProperty("--toast-offset-y", `${idx * 78}px`);
      root.setAttribute("data-toast-id", t.id);
      if (this.toastExpanded) root.setAttribute("data-expanded", "");
      root.addEventListener("click", () => this.dismissToast(t.id));

      const content = document.createElement("div");
      content.className = "toast-content";
      const header = document.createElement("div");
      header.className = "toast-header flex items-start justify-between gap-2";
      const titleEl = document.createElement("div");
      titleEl.className = "toast-title";
      titleEl.textContent = t.title;
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "agy-dialog-close";
      closeBtn.setAttribute("aria-label", "Dismiss notification");
      closeBtn.setAttribute("data-toast-dismiss", t.id);
      closeBtn.innerHTML = AGY_CLOSE_ICON_SVG;
      closeBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this.dismissToast(t.id);
      });
      header.append(titleEl, closeBtn);
      content.append(header);

      if (t.description) {
        const desc = document.createElement("div");
        desc.className = "toast-description";
        desc.textContent = t.description;
        content.append(desc);
      }
      root.append(content);
      viewport.append(root);
    });
  }

  /* --- CompactTooltip (UI / REb, z-index 8000, sideOffset 6px, delayShow 300ms) --- */
  bindTooltips() {
    const tip = document.getElementById("compact-tooltip");
    if (!tip) return;
    this.activeTooltipEl = tip;

    document.addEventListener("pointerover", (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest("[data-tooltip-text]") : null;
      if (!target) return;
      clearTimeout(this.tooltipTimer);
      this.tooltipTimer = setTimeout(() => {
        if (!target.isConnected) return;
        const text = target.getAttribute("data-tooltip-text");
        if (!text) return;
        const r = target.getBoundingClientRect();
        tip.textContent = text;
        tip.classList.remove("agy-overlay-hidden");
        const tw = tip.offsetWidth || 120;
        const th = tip.offsetHeight || 28;
        const vw = typeof window !== "undefined" ? window.innerWidth : 1829;
        const vh = typeof window !== "undefined" ? window.innerHeight : 983;
        const left = Math.max(8, Math.min(r.left + r.width / 2 - tw / 2, vw - tw - 8));
        const top = r.top - th - 6 >= 8 ? r.top - th - 6 : Math.min(r.bottom + 6, vh - th - 8);
        tip.style.left = `${left}px`;
        tip.style.top = `${top}px`;
      }, 300);
    }, true);

    document.addEventListener("pointerout", (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest("[data-tooltip-text]") : null;
      if (target) this.hideTooltip();
    }, true);

    document.addEventListener("scroll", () => this.hideTooltip(), { capture: true, passive: true });
  }

  hideTooltip() {
    clearTimeout(this.tooltipTimer);
    if (this.activeTooltipEl) this.activeTooltipEl.classList.add("agy-overlay-hidden");
  }
}

export function installGlobalDialogBridge(controller) {
  if (typeof window !== "undefined") {
    window.csgDialogs = controller;
  }
  const bindings = [
    ["modal-close", "click", "overlay.modal.close"],
    ["modal-cancel", "click", "overlay.modal.close"],
    ["modal-backdrop", "click", "overlay.modal.outside_press"],
    ["modal-confirm", "click", "overlay.modal.confirm"],
    ["modal-dialog-standard", "keydown", "overlay.modal.keydown"],
    ["quick-input-field", "input", "overlay.quick_input.filter"],
    ["quick-input-list", "click", "overlay.quick_input.select"],
    ["popover-panel", "keydown", "overlay.popover.dismiss"],
    ["bottom-sheet-backdrop", "click", "overlay.sheet.dismiss"],
    ["bottom-sheet-aux-drawer", "keydown", "overlay.sheet.dismiss"],
    ["sidebar-popover-backdrop", "click", "overlay.drawer.dismiss"],
    ["mobile-sidebar-drawer", "keydown", "overlay.drawer.dismiss"],
    ["webview-prompt-input", "submit", "browser:text"],
    ["webview-prompt-ok", "click", "browser:text"],
    ["banner-cta", "click", "overlay.banner.dismiss"],
    ["banner-close", "click", "overlay.banner.dismiss"],
    ["toast-dismiss-0", "click", "overlay.toast.dismiss"],
    ["ssh-connect-host-input", "input", "ssh:validate-host"],
    ["ssh-connect-button", "click", "ssh:connect"],
    ["ssh-config-file-choose", "click", "ssh:choose-config-file"],
    ["ssh-config-file-use-default", "click", "ssh:use-default-config"],
    ["ssh-connect-host-option", "click", "ssh:select-host"],
    ["ssh-connect-host-action", "click", "ssh:host-row-action"],
    ["ssh-connect-hidden-hosts-toggle", "click", "ssh:toggle-hidden-hosts"],
    ["ssh-host-project-item", "click", "ssh:open-host-project"],
    ["qr-sync-close", "click", "qr.modal.close"],
    ["qr-sync-backdrop", "click", "qr.modal.close"],
    ["qr-tab-present", "click", "qr.mode.present"],
    ["qr-tab-scan", "click", "qr.mode.scan"],
    ["qr-copy-all-words", "click", "qr.words.copy_all"],
    ["qr-sync-regenerate", "click", "qr.enroll.regenerate"],
    ["qr-scan-manual-submit", "click", "qr.enroll.approve"],
  ];
  for (const [domId, evType, actionName] of bindings) {
    const el = typeof document !== "undefined" ? document.getElementById(domId) : null;
    if (!el) continue;
    el.setAttribute("data-action", actionName);
    el.addEventListener(evType, (ev) => {
      if (actionName === "overlay.modal.close" || actionName === "overlay.modal.outside_press" || actionName === "overlay.modal.confirm") {
        controller.close("modal-dialog-standard");
      } else if (actionName === "overlay.sheet.dismiss") {
        controller.close("bottom-sheet-aux-drawer");
      } else if (actionName === "overlay.drawer.dismiss") {
        controller.close("mobile-sidebar-drawer");
      } else if (actionName === "overlay.banner.dismiss") {
        document.getElementById("agent-input-banner")?.classList.add("agy-overlay-hidden");
        if (!controller.persisted.dismissedBanners.includes("agent-input-banner")) {
          controller.persisted.dismissedBanners.push("agent-input-banner");
          controller._saveState();
        }
      } else if (actionName === "overlay.toast.dismiss") {
        document.getElementById("toast-item-0")?.classList.add("agy-overlay-hidden");
      } else if (actionName === "browser:text") {
        ev.preventDefault();
        controller.close("webview-prompt-card");
      } else if (actionName === "ssh:validate-host") {
        const val = (el.value || "").trim();
        controller.persisted.sshLastHost = val;
        controller._saveState();
        const err = document.getElementById("ssh-connect-validation");
        if (err) err.textContent = val && /\s/.test(val) ? "Host must not contain whitespace" : "";
      } else if (actionName === "ssh:use-default-config") {
        controller.persisted.sshConfigFile = "~/.ssh/config";
        controller._saveState();
        const cfgName = document.getElementById("ssh-config-file-name");
        if (cfgName) cfgName.textContent = "~/.ssh/config";
      } else if (actionName === "ssh:toggle-hidden-hosts") {
        const expanded = el.getAttribute("aria-expanded") === "true";
        el.setAttribute("aria-expanded", expanded ? "false" : "true");
      } else if (actionName === "ssh:select-host" || actionName === "ssh:open-host-project") {
        const host = el.getAttribute("data-ssh-host") || "devbox";
        controller.persisted.sshLastHost = host;
        controller._saveState();
        const hostInput = document.getElementById("ssh-connect-host-input");
        if (hostInput) hostInput.value = host;
      }
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:overlay-action", { detail: { domId, evType, actionName } }));
      }
    });
  }
  controller.restorePersistedState();
  if (typeof window !== "undefined") {
    window.csgToast = (opts) => {
      const payload = typeof opts === "string" ? { title: opts } : opts || {};
      if (typeof document !== "undefined" && !document.getElementById("toast-notification-stack") && document.body) {
        const vp = document.createElement("div");
        vp.id = "toast-notification-stack";
        vp.className = "toast-viewport";
        vp.setAttribute("role", "region");
        vp.setAttribute("aria-live", "polite");
        vp.setAttribute("aria-label", "Notifications");
        document.body.appendChild(vp);
      }
      return controller.pushToast(payload);
    };
    window.csgConfirm = (opts = {}) => {
      const cfg = typeof opts === "string" ? { message: opts } : opts || {};
      const title = cfg.title || "Confirm";
      const message = cfg.message || "";
      const confirmLabel = cfg.confirmLabel || "Confirm";
      const cancelLabel = cfg.cancelLabel || "Cancel";
      const destructive = Boolean(cfg.destructive);
      if (typeof document === "undefined" || !document.body) {
        return Promise.resolve(false);
      }
      return new Promise((resolve) => {
        const prevFocus =
          typeof HTMLElement !== "undefined" && document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        const existing = document.querySelector('[data-role="csg-confirm-modal-host"]');
        if (existing) existing.remove();
        const host = document.createElement("div");
        host.dataset.role = "csg-confirm-modal-host";
        host.setAttribute("data-modal-shell", "");
        const backdrop = document.createElement("div");
        backdrop.className = "agy-modal-backdrop animate-backdropFadeIn";
        const pos = document.createElement("div");
        pos.className = "agy-modal-positioner animate-modalFadeIn";
        const dlg = document.createElement("div");
        dlg.className = "agy-dialog agy-dialog--md animate-modalScaleIn";
        dlg.setAttribute("role", "alertdialog");
        dlg.setAttribute("aria-modal", "true");
        dlg.setAttribute("aria-label", title);
        dlg.tabIndex = -1;
        const hdr = document.createElement("div");
        hdr.className = "agy-dialog-header";
        const h2 = document.createElement("h2");
        h2.className = "agy-dialog-title";
        h2.textContent = title;
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "agy-dialog-close";
        closeBtn.setAttribute("aria-label", "Close");
        closeBtn.innerHTML = AGY_CLOSE_ICON_SVG;
        hdr.append(h2, closeBtn);
        const body = document.createElement("div");
        body.className = "agy-dialog-body";
        body.textContent = message;
        const footer = document.createElement("div");
        footer.className = "agy-dialog-footer";
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "agy-btn agy-btn--secondary";
        cancelBtn.textContent = cancelLabel;
        const okBtn = document.createElement("button");
        okBtn.type = "button";
        okBtn.className = destructive ? "agy-btn agy-btn--destructive" : "agy-btn agy-btn--primary";
        okBtn.textContent = confirmLabel;
        footer.append(cancelBtn, okBtn);
        dlg.append(hdr, body, footer);
        pos.append(dlg);
        host.append(backdrop, pos);
        document.body.appendChild(host);

        const finish = (val) => {
          document.removeEventListener("keydown", onKey, true);
          host.remove();
          if (prevFocus && prevFocus.isConnected) {
            prevFocus.focus({ preventScroll: true });
          }
          resolve(val);
        };
        const onKey = (ev) => {
          if (ev.key === "Escape") {
            ev.preventDefault();
            ev.stopPropagation();
            finish(false);
            return;
          }
          if (ev.key === "Tab") {
            const focusables = [closeBtn, cancelBtn, okBtn].filter((el) => !el.disabled);
            if (focusables.length === 0) return;
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (ev.shiftKey && (document.activeElement === first || !dlg.contains(document.activeElement))) {
              ev.preventDefault();
              last.focus({ preventScroll: true });
            } else if (!ev.shiftKey && (document.activeElement === last || !dlg.contains(document.activeElement))) {
              ev.preventDefault();
              first.focus({ preventScroll: true });
            }
          }
        };
        backdrop.addEventListener("click", () => finish(false));
        closeBtn.addEventListener("click", () => finish(false));
        cancelBtn.addEventListener("click", () => finish(false));
        okBtn.addEventListener("click", () => finish(true));
        document.addEventListener("keydown", onKey, true);
        cancelBtn.focus({ preventScroll: true });
      });
    };
  }
  return controller;
}

if (typeof window !== "undefined" && typeof document !== "undefined" && !window.__csgDialogsBooted) {
  window.__csgDialogsBooted = true;
  const boot = () => {
    if (!window.csgDialogs) {
      const ctrl = installGlobalDialogBridge(new OverlayController(OVERLAY_REGISTRY));
      ctrl.bindTooltips();
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
}
