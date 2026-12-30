/*
 * Data-driven Antigravity Overlay Registry & Controller.
 * Adding a new dialog, popover, sheet, drawer, toast, or tooltip is a pure
 * data entry in OVERLAY_REGISTRY.
 *
 * Grounded in parity/reverse/bundles/main.js, parity/dom/menus/diffs/*.json,
 * parity/dom/geometry.json, and parity/css/computed_styles.json.
 */

export const OVERLAY_LAYERS = Object.freeze({
  BASE: 10,
  SIDEBAR_BACKDROP: 40,
  SIDEBAR_DRAWER: 50,
  SHEET_BACKDROP: 4000,
  SHEET_VIEWPORT: 4001,
  MODAL: 5000,
  QUICK_INPUT: 5050,
  POPOVER: 6000,
  WEBVIEW_CARD: 6000,
  DEVICE_CHOOSER: 6000,
  HOTBOX: 6000,
  TOAST: 7000,
  NUX_TOAST: 7000,
  TOOLTIP: 8000,
});

export const OVERLAY_MAX_TOASTS = 5;
export const TOOLTIP_SIDE_OFFSET = 6;

export function shouldUseCustomDialogs() {
  try {
    return Boolean(
      typeof window !== "undefined" &&
        window.CSGVdomApplier &&
        typeof window.CSGVdomApplier.shouldUseCustom === "function" &&
        window.CSGVdomApplier.shouldUseCustom("dialogs")
    );
  } catch {
    return false;
  }
}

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
  item: "agy-overlay-item group w-full pr-2 pl-2 [&:has(>svg:first-child)]:pl-1.5 [&:has(>[data-icon]:first-child)]:pl-1.5 [&:has(>.material-symbols-outlined:first-child)]:pl-1.5 text-left text-compact cursor-pointer data-[disabled]:cursor-not-allowed outline-none no-focus-ring transition-colors select-none flex items-center rounded-md pointer-coarse:min-h-11 data-[disabled]:opacity-50 py-1 gap-1.5 focus:bg-secondary focus:text-foreground data-[highlighted]:bg-secondary data-[highlighted]:text-foreground [&:has(>span:first-child>svg:first-child)]:pl-1.5 [&:has(>span:first-child>[data-icon]:first-child)]:pl-1.5 [&:has(>span:first-child>.material-symbols-outlined:first-child)]:pl-1.5",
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
    group.appendChild(row);
  }

  menu.appendChild(group);
  return menu;
}

export const OVERLAY_REGISTRY = Object.freeze([
  Object.freeze({
    id: "agy-dialog",
    kind: "dialog",
    title: "Modal Dialog",
    triggerId: null,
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
    id: "voice-delete-recordings-modal",
    kind: "alertdialog",
    title: "Delete Voice Recordings",
    triggerId: null,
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
    triggerId: null,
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
    triggerId: null,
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
    id: "rename-conversation-input",
    kind: "dialog",
    title: "Rename Conversation",
    triggerId: null,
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
    triggerId: null,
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
    id: "declared-permissions-dialog",
    kind: "dialog",
    title: "Declared Permissions",
    triggerId: null,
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
    id: "media-modal",
    kind: "dialog",
    title: "Media Preview",
    triggerId: null,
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
    id: "quick-input-widget",
    kind: "dialog",
    title: "Search Conversations",
    triggerId: null,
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
    id: "data-popover-popup",
    kind: "popover",
    title: "Add Context",
    triggerId: null,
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
    id: "bottom-sheet",
    kind: "sheet",
    title: "Aux Bottom Sheet",
    triggerId: null,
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
    id: "sidebar-popover-backdrop",
    kind: "drawer",
    title: "Navigation Sidebar",
    triggerId: null,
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
    triggerId: null,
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
    id: "toast-viewport",
    kind: "toast",
    title: "Notifications",
    triggerId: null,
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
    id: "holiday-reset-banner",
    kind: "banner",
    title: "A holiday reset, on us",
    triggerId: null,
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
  Object.freeze({
    id: "qr-sync-modal",
    kind: "dialog",
    title: "Link Device with Sync Chain",
    triggerId: "trigger-qr-sync-modal",
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 634.5, y: 161.5, w: 560, h: 660 }),
    routeOrAction: "/v1/trust/qr-code",
    source: "docs/sync/qr-enrollment-spec.md",
  }),
  Object.freeze({
    id: "sidecar-logs-dialog",
    kind: "dialog",
    title: "Sidecar Logs",
    triggerId: null,
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 626, y: 231, w: 576, h: 520 }), // max-w-xl h-[520px]
    routeOrAction: "dialog:sidecar:logs",
    source: "parity/reverse/bundles/main.js@9287715, @9293494",
  }),
  Object.freeze({
    id: "markdown-table-modal",
    kind: "dialog",
    title: "Table Preview",
    triggerId: null,
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 214, y: 140, w: 1400, h: 700 }),
    routeOrAction: "dialog:markdown:table",
    source: "parity/reverse/bundles/main.js@5534693",
  }),
  Object.freeze({
    id: "raw-text-lightbox-modal",
    kind: "dialog",
    title: "Raw Text Preview",
    triggerId: null,
    layer: "MODAL",
    zIndex: OVERLAY_LAYERS.MODAL,
    backdropZ: OVERLAY_LAYERS.MODAL,
    modal: true,
    focusTrap: true,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 183, y: 147, w: 1463, h: 688 }), // w-[80vw] max-w-[90vw] max-h-[70vh]
    routeOrAction: "dialog:raw_text:lightbox",
    source: "parity/reverse/bundles/main.js@9707879",
  }),
  Object.freeze({
    id: "webview-device-chooser",
    kind: "dialog",
    title: "Select Device",
    triggerId: null,
    layer: "DEVICE_CHOOSER",
    zIndex: OVERLAY_LAYERS.DEVICE_CHOOSER,
    backdropZ: 0,
    modal: false,
    focusTrap: false,
    dismiss: Object.freeze({ escape: true, outsidePress: false, closeButton: true }),
    rect: Object.freeze({ x: 704, y: 72, w: 360, h: 260 }),
    routeOrAction: "browser:device_chooser",
    source: "parity/reverse/bundles/main.js@6873549 (webview-device-chooser-bubble)",
  }),
  Object.freeze({
    id: "nux-toast",
    kind: "toast",
    title: "Announcement",
    triggerId: null,
    layer: "NUX_TOAST",
    zIndex: OVERLAY_LAYERS.NUX_TOAST,
    backdropZ: 0,
    modal: false,
    focusTrap: false,
    dismiss: Object.freeze({ escape: false, outsidePress: false, closeButton: true }),
    rect: Object.freeze({ x: 1433, y: 820, w: 384, h: 96 }),
    routeOrAction: "nux:toast:show",
    source: "parity/reverse/bundles/main.js@10096300 (B1d)",
  }),
  Object.freeze({
    id: "hotbox-popup",
    kind: "popover",
    title: "Hotbox",
    triggerId: "titlebar-extension-shortcut",
    layer: "HOTBOX",
    zIndex: OVERLAY_LAYERS.HOTBOX,
    backdropZ: 0,
    modal: false,
    focusTrap: false,
    dismiss: Object.freeze({ escape: true, outsidePress: true, closeButton: true }),
    rect: Object.freeze({ x: 1041, y: 40, w: 788, h: 943 }), // 17_hotbox.png right pane
    routeOrAction: "grid_a.open_hotbox",
    source: "web/ui/menus/captures/17_hotbox.json, 17_hotbox.png",
  }),
]);

const AGY_CLOSE_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const STORAGE_KEY = "csg:dialogs:state:v1";

const J2W_DIALOGS_NODE = Object.freeze({
  modalOpen: 601,
  modalConfirm: 602,
  modalDismiss: 603,
});
const J2W_EV_CLICK = 1 << 1;

function dispatchDialogsJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

export class OverlayController {
  constructor(registry = OVERLAY_REGISTRY) {
    this.registry = new Map(registry.map((def) => [def.id, def]));
    this.stack = [];
    this.returnFocusMap = new Map();
    this.pendingLocks = new Set();
    this.destructiveIds = new Set();
    this.useCustomVdom = shouldUseCustomDialogs();
    this.toasts = [];
    this.toastSeq = 0;
    this.toastExpanded = false;
    this._closeTimers = new Map();
    this._toastExitTimers = new Map();
    this.tooltipTimer = null;
    this.activeTooltipEl = null;
    this._activeTooltipAnchor = null;
    this.persisted = this._loadState();

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    if (typeof document !== "undefined") {
      document.addEventListener("keydown", this._onKeyDown, true);
      document.addEventListener("pointerdown", this._onPointerDown, true);
    }
  }

  setPending(id, pending) {
    if (!id) return;
    if (pending) this.pendingLocks.add(id);
    else this.pendingLocks.delete(id);
    const el = this._resolveOverlayElement(id);
    if (el) {
      if (pending) el.setAttribute("data-pending", "true");
      else el.removeAttribute("data-pending");
    }
  }

  setDestructive(id, destructive) {
    if (!id) return;
    if (destructive) this.destructiveIds.add(id);
    else this.destructiveIds.delete(id);
  }

  isDismissLocked(id, reason) {
    if (!id) return false;
    if (this.pendingLocks.has(id) && (reason === "outsidePress" || reason === "escape")) {
      return true;
    }
    if (this.destructiveIds.has(id) && reason === "outsidePress") {
      return true;
    }
    return false;
  }

  _loadState() {
    const defaults = { dismissedBanners: [], sshConfigFile: "~/.ssh/config", sshLastHost: "" };
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORAGE_KEY) : null;
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return defaults;
      return {
        dismissedBanners: Array.isArray(parsed.dismissedBanners) ? parsed.dismissedBanners : [],
        sshConfigFile: typeof parsed.sshConfigFile === "string" ? parsed.sshConfigFile : "~/.ssh/config",
        sshLastHost: typeof parsed.sshLastHost === "string" ? parsed.sshLastHost : "",
      };
    } catch {
      return defaults;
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
        const bEl = document.getElementById(bid);
        if (bEl) {
          bEl.setAttribute("data-closed", "");
          bEl.hidden = true;
        }
      }
    }
    const cfgName = document.getElementById("ssh-config-file-name");
    if (cfgName && this.persisted.sshConfigFile) cfgName.textContent = this.persisted.sshConfigFile;
    const hostInput = document.getElementById("ssh-connect-host-input");
    if (hostInput && this.persisted.sshLastHost) hostInput.value = this.persisted.sshLastHost;
  }

  _resolveOverlayElement(id) {
    if (typeof document === "undefined") return null;
    return document.getElementById(id) || document.querySelector(`[data-testid="${id}"]`);
  }

  open(id, openerEl = typeof document !== "undefined" ? document.activeElement : null, opts = {}) {
    const def = this.registry.get(id);
    const el = this._resolveOverlayElement(id);
    if (!def || !el) return false;

    const finalFocus =
      opts && opts.finalFocus instanceof HTMLElement
        ? opts.finalFocus
        : openerEl instanceof HTMLElement
          ? openerEl
          : null;

    const existingIdx = this.stack.indexOf(id);
    if (existingIdx !== -1) {
      this.stack.splice(existingIdx, 1);
    }
    this.stack.push(id);
    if (finalFocus || !this.returnFocusMap.has(id)) {
      this.returnFocusMap.set(id, finalFocus);
    }

    if (opts && opts.pending !== undefined) this.setPending(id, Boolean(opts.pending));
    if (opts && opts.destructive !== undefined) this.setDestructive(id, Boolean(opts.destructive));

    if (this.useCustomVdom || shouldUseCustomDialogs()) {
      el.setAttribute("data-csg-dialogs-mode", "custom");
    }

    const pendingCloseTimer = this._closeTimers.get(id);
    if (pendingCloseTimer) {
      clearTimeout(pendingCloseTimer);
      this._closeTimers.delete(id);
    }
    el.classList.remove("is-closing");
    el.removeAttribute("data-closing");
    for (const child of el.querySelectorAll(".agy-modal-backdrop, .agy-dialog, .quick-input-widget, .animate-backdropFadeIn, .animate-modalFadeIn, .animate-modalScaleIn")) {
      child.classList.remove("is-closing");
      child.removeAttribute("data-closing");
    }

    el.hidden = false;
    el.removeAttribute("hidden");
    el.removeAttribute("data-closed");
    el.setAttribute("data-open", "");
    const dialogEl = el.querySelector('[role="dialog"], [role="alertdialog"], [data-popover-popup]');
    if (dialogEl) dialogEl.setAttribute("aria-hidden", "false");

    if (def.kind === "popover" && openerEl instanceof HTMLElement && id !== "hotbox-popup") {
      this._positionPopover(el, openerEl);
    }

    if (def.focusTrap || def.kind === "dialog" || def.kind === "alertdialog") {
      const target =
        el.querySelector('[data-autofocus="true"]') ||
        el.querySelector(FOCUSABLE_SELECTOR) ||
        dialogEl;
      if (target instanceof HTMLElement) target.focus({ preventScroll: true });
    }
    dispatchDialogsJs2Wasm(J2W_DIALOGS_NODE.modalOpen, J2W_EV_CLICK, {
      id: String(id || ""),
      kind: def.kind || "",
    });
    return true;
  }

  close(id, opts = {}) {
    const def = this.registry.get(id);
    const el = this._resolveOverlayElement(id);
    if (!def || !el) return false;

    const reason = (opts && opts.reason) || "programmatic";
    if (!(opts && opts.force) && this.isDismissLocked(id, reason)) {
      return false;
    }

    const prevCloseTimer = this._closeTimers.get(id);
    if (prevCloseTimer) {
      clearTimeout(prevCloseTimer);
      this._closeTimers.delete(id);
    }

    el.removeAttribute("data-open");
    const dialogEl = el.querySelector('[role="dialog"], [role="alertdialog"], [data-popover-popup]');
    if (dialogEl) dialogEl.setAttribute("aria-hidden", "true");

    this.stack = this.stack.filter((x) => x !== id);
    this.pendingLocks.delete(id);
    this.destructiveIds.delete(id);
    const opener = this.returnFocusMap.get(id);
    this.returnFocusMap.delete(id);
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    dispatchDialogsJs2Wasm(J2W_DIALOGS_NODE.modalDismiss, J2W_EV_CLICK, {
      id: String(id || ""),
      kind: def.kind || "",
      reason,
    });

    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const animTargets = Array.from(
      el.querySelectorAll(".agy-modal-backdrop, .agy-dialog, .quick-input-widget, .animate-backdropFadeIn, .animate-modalFadeIn, .animate-modalScaleIn")
    );
    const isAnimatable =
      !opts.immediate &&
      !reduceMotion &&
      !el.hidden &&
      (def.kind === "dialog" ||
        def.kind === "alertdialog" ||
        id === "quick-input-widget" ||
        animTargets.length > 0 ||
        el.classList.contains("agy-dialog") ||
        el.classList.contains("quick-input-widget"));

    const finishHide = () => {
      this._closeTimers.delete(id);
      el.classList.remove("is-closing");
      el.removeAttribute("data-closing");
      for (const node of animTargets) {
        node.classList.remove("is-closing");
        node.removeAttribute("data-closing");
      }
      el.setAttribute("data-closed", "");
      el.hidden = true;
    };

    if (isAnimatable) {
      el.classList.add("is-closing");
      el.setAttribute("data-closing", "");
      for (const node of animTargets) {
        node.classList.add("is-closing");
        node.setAttribute("data-closing", "");
      }
      this._closeTimers.set(id, setTimeout(finishHide, 140));
    } else {
      finishHide();
    }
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
      if (this.stack.length === 0) return;
      const topId = this.stack[this.stack.length - 1];
      const def = this.registry.get(topId);
      /* Strict LIFO: Escape acts ONLY on the topmost active overlay. */
      if (def && def.dismiss.escape && !this.isDismissLocked(topId, "escape")) {
        ev.preventDefault();
        ev.stopPropagation();
        this.close(topId, { reason: "escape" });
      } else if (def && def.modal) {
        ev.preventDefault();
        ev.stopPropagation();
      }
      return;
    }

    if (this.stack.length === 0) return;
    const topId = this.stack[this.stack.length - 1];
    const def = this.registry.get(topId);

    if (
      topId === "webview-device-chooser" &&
      (ev.key === "ArrowDown" || ev.key === "ArrowUp" || ev.key === "Home" || ev.key === "End")
    ) {
      const root = this._resolveOverlayElement(topId);
      if (root) {
        const opts = Array.from(root.querySelectorAll('[role="option"]:not([aria-disabled="true"])'));
        if (opts.length > 0) {
          ev.preventDefault();
          const curIdx = opts.indexOf(document.activeElement);
          let nextIdx = 0;
          if (ev.key === "Home") nextIdx = 0;
          else if (ev.key === "End") nextIdx = opts.length - 1;
          else if (ev.key === "ArrowDown") nextIdx = curIdx < 0 ? 0 : (curIdx + 1) % opts.length;
          else nextIdx = curIdx <= 0 ? opts.length - 1 : curIdx - 1;
          opts[nextIdx].focus({ preventScroll: true });
        }
      }
      return;
    }

    if (ev.key === "Tab") {
      if (!def || !def.focusTrap) return;
      const root = this._resolveOverlayElement(topId);
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
        (n) =>
          n.getClientRects().length > 0 &&
          !n.closest("[hidden]") &&
          !n.closest('[aria-hidden="true"]') &&
          (typeof getComputedStyle !== "function" ||
            (getComputedStyle(n).visibility !== "hidden" && getComputedStyle(n).display !== "none"))
      );
      if (focusables.length === 0) {
        ev.preventDefault();
        root.focus({ preventScroll: true });
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      const inside = active && root.contains(active);
      if (ev.shiftKey && (!inside || active === first || active === root)) {
        ev.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!ev.shiftKey && (!inside || active === last)) {
        ev.preventDefault();
        first.focus({ preventScroll: true });
      }
    }
  }

  _onPointerDown(ev) {
    if (this.stack.length === 0) return;
    const topId = this.stack[this.stack.length - 1];
    const def = this.registry.get(topId);
    if (!def || !def.dismiss.outsidePress || this.isDismissLocked(topId, "outsidePress")) return;
    const root = this._resolveOverlayElement(topId);
    if (!root) return;
    const panel =
      root.querySelector('[role="dialog"].surface-opaque, [data-testid="sidebar-popover-backdrop"] + [role="dialog"], [role="dialog"], [role="alertdialog"], [data-popover-popup], .aux-drawer-popup, .quick-input-widget, [data-testid="hotbox-popup"]') ||
      root;
    const trigger = def.triggerId ? document.getElementById(def.triggerId) : null;
    if (!panel.contains(ev.target) && (!trigger || !trigger.contains(ev.target))) {
      this.close(topId, { reason: "outsidePress" });
    }
  }

  _getToastViewport() {
    if (typeof document === "undefined") return null;
    return document.getElementById("toast-viewport") || document.querySelector(".toast-viewport");
  }

  /* --- Toast Stack (max 5 visible, close-button/swipe dismiss, 5000ms default, duration: 0 sticky) --- */
  pushToast({ title = "", description = "", message = "", actionLabel, duration, timeoutMs } = {}) {
    const viewport = this._getToastViewport();
    const effectiveMs =
      duration !== undefined ? Number(duration) : timeoutMs !== undefined ? Number(timeoutMs) : 5000;
    const id = `toast-${++this.toastSeq}`;
    const entry = {
      id,
      title: String(title),
      description: String(description || message || ""),
      actionLabel,
      timeoutMs: Number.isFinite(effectiveMs) ? effectiveMs : 5000,
      remainingMs: Number.isFinite(effectiveMs) ? effectiveMs : 5000,
      startedAt: Date.now(),
      paused: false,
      timer: 0,
    };
    this.toasts.unshift(entry);
    while (this.toasts.length > OVERLAY_MAX_TOASTS) {
      const dropped = this.toasts.pop();
      if (dropped && dropped.timer) clearTimeout(dropped.timer);
    }
    if (viewport) this._renderToasts(viewport);
    if (entry.timeoutMs > 0) {
      entry.timer = setTimeout(() => this.dismissToast(id), entry.timeoutMs);
    }
    return id;
  }

  _pauseToastTimers() {
    const now = Date.now();
    for (const t of this.toasts) {
      if (t.timeoutMs > 0 && t.timer && !t.paused) {
        clearTimeout(t.timer);
        t.timer = 0;
        t.remainingMs = Math.max(0, t.remainingMs - (now - t.startedAt));
        t.paused = true;
      }
    }
  }

  _resumeToastTimers() {
    const now = Date.now();
    for (const t of this.toasts) {
      if (t.timeoutMs > 0 && t.paused) {
        t.paused = false;
        t.startedAt = now;
        const delay = Math.max(250, t.remainingMs);
        t.timer = setTimeout(() => this.dismissToast(t.id), delay);
      }
    }
  }

  dismissToast(id) {
    const viewport = this._getToastViewport();
    for (const t of this.toasts) {
      if (t.id === id && t.timer) clearTimeout(t.timer);
    }
    this.toasts = this.toasts.filter((t) => t.id !== id);
    if (viewport) this._renderToasts(viewport);
  }

  _renderToasts(viewport) {
    if (!viewport._csgToastHoverBound) {
      viewport._csgToastHoverBound = true;
      viewport.addEventListener("pointerenter", () => this._pauseToastTimers());
      viewport.addEventListener("pointerleave", () => this._resumeToastTimers());
      viewport.addEventListener("focusin", () => this._pauseToastTimers());
      viewport.addEventListener("focusout", (ev) => {
        if (!viewport.contains(ev.relatedTarget)) this._resumeToastTimers();
      });
    }
    const reduceMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    const activeIds = new Set(this.toasts.map((t) => t.id));
    const existingById = new Map();
    for (const child of Array.from(viewport.querySelectorAll("[data-toast-id]"))) {
      const tid = child.getAttribute("data-toast-id");
      if (!tid) continue;
      if (activeIds.has(tid)) {
        existingById.set(tid, child);
      } else if (!child.hasAttribute("data-ending-style")) {
        if (reduceMotion) {
          const prevT = this._toastExitTimers.get(tid);
          if (prevT) {
            clearTimeout(prevT);
            this._toastExitTimers.delete(tid);
          }
          child.remove();
        } else {
          child.setAttribute("data-ending-style", "");
          const exitTimer = setTimeout(() => {
            this._toastExitTimers.delete(tid);
            child.remove();
          }, 300);
          this._toastExitTimers.set(tid, exitTimer);
        }
      }
    }

    const scheduleEnter = (node) => {
      if (reduceMotion) {
        node.removeAttribute("data-starting-style");
        return;
      }
      const clearStart = () => {
        if (node.isConnected) node.removeAttribute("data-starting-style");
      };
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => requestAnimationFrame(clearStart));
      } else {
        setTimeout(clearStart, 0);
      }
    };

    this.toasts.forEach((t, idx) => {
      const existing = existingById.get(t.id);
      if (existing) {
        const exitTimer = this._toastExitTimers.get(t.id);
        if (exitTimer) {
          clearTimeout(exitTimer);
          this._toastExitTimers.delete(t.id);
        }
        existing.removeAttribute("data-ending-style");
        existing.style.setProperty("--toast-index", String(idx));
        existing.style.setProperty("--toast-offset-y", `${idx * 78}px`);
        if (this.toastExpanded) existing.setAttribute("data-expanded", "");
        else existing.removeAttribute("data-expanded");
        return;
      }

      const root = document.createElement("div");
      root.className =
        "toast-root agy-toast surface-glass bg-card text-foreground rounded-xl border border-border shadow-lg w-full box-border select-none touch-none pointer-events-auto data-[ending-style]:pointer-events-none focus:outline-none focus-visible:outline-[1.5px] focus-visible:outline-offset-[-1px] focus-visible:outline-[var(--focus-ring-color)]";
      root.style.setProperty("--toast-index", String(idx));
      root.style.setProperty("--toast-offset-y", `${idx * 78}px`);
      root.setAttribute("data-toast-id", t.id);
      if (!reduceMotion) root.setAttribute("data-starting-style", "");
      if (this.toastExpanded) root.setAttribute("data-expanded", "");

      const content = document.createElement("div");
      content.className =
        "p-3 flex flex-col gap-2 overflow-hidden transition-opacity duration-[250ms] data-behind:opacity-0 data-behind:data-expanded:opacity-100";
      const header = document.createElement("div");
      header.className = "flex items-start justify-between gap-2";
      const titleEl = document.createElement("div");
      titleEl.className = "font-medium leading-normal select-text flex-1 min-w-0";
      titleEl.textContent = t.title;
      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className =
        "text-secondary-foreground hover:text-foreground p-0.5 leading-none shrink-0 cursor-pointer transition-colors rounded-sm focus:outline-none focus-visible:outline-[1.5px] focus-visible:outline-[var(--focus-ring-color)]";
      closeBtn.setAttribute("aria-label", "Dismiss notification");
      closeBtn.setAttribute("data-testid", "toast-notification-dismiss");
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
        desc.className = "text-secondary-foreground leading-snug select-text flex flex-col gap-1";
        desc.textContent = t.description;
        content.append(desc);
      }
      root.append(content);
      viewport.append(root);
      if (!reduceMotion) scheduleEnter(root);
    });
  }

  /* --- CompactTooltip (UI / REb, z-index 8000, sideOffset 6px, delayShow 300ms) --- */
  bindTooltips() {
    const tip = document.getElementById("compact-tooltip");
    if (!tip) return;
    if (!tip.id) tip.id = "compact-tooltip";
    tip.setAttribute("role", "tooltip");
    tip.className =
      "compact-tooltip surface-glass bg-card text-secondary-foreground border border-border rounded-md px-2 py-1 text-sm leading-[1.4] select-none max-w-[320px] break-words [overflow-wrap:anywhere] pointer-events-none";
    this.activeTooltipEl = tip;

    const showFor = (target) => {
      if (!target || !target.isConnected) return;
      const text =
        target.getAttribute("data-tooltip-content") ||
        target.getAttribute("data-tooltip-text") ||
        target.getAttribute("aria-label") ||
        target.getAttribute("data-tooltip-id");
      if (!text) return;
      const r = target.getBoundingClientRect();
      tip.textContent = text;
      tip.hidden = false;
      tip.removeAttribute("hidden");
      tip.removeAttribute("data-closed");
      tip.setAttribute("data-open", "");
      const prevDescribed = (target.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
      if (!prevDescribed.includes(tip.id)) {
        target.setAttribute("aria-describedby", [...prevDescribed, tip.id].join(" "));
      }
      this._activeTooltipAnchor = target;
      const tw = tip.offsetWidth || 120;
      const th = tip.offsetHeight || 28;
      const vw = typeof window !== "undefined" ? window.innerWidth : 1829;
      const vh = typeof window !== "undefined" ? window.innerHeight : 983;
      const left = Math.max(8, Math.min(r.left + r.width / 2 - tw / 2, vw - tw - 8));
      const top =
        r.top - th - TOOLTIP_SIDE_OFFSET >= 8
          ? r.top - th - TOOLTIP_SIDE_OFFSET
          : Math.min(r.bottom + TOOLTIP_SIDE_OFFSET, vh - th - 8);
      tip.style.left = `${left}px`;
      tip.style.top = `${top}px`;
    };

    document.addEventListener("pointerover", (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest("[data-tooltip-id]") : null;
      if (!target) return;
      clearTimeout(this.tooltipTimer);
      this.tooltipTimer = setTimeout(() => showFor(target), 300);
    }, true);

    document.addEventListener("pointerout", (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest("[data-tooltip-id]") : null;
      if (target) this.hideTooltip();
    }, true);

    document.addEventListener("focusin", (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest("[data-tooltip-id]") : null;
      if (!target) return;
      if (typeof target.matches === "function") {
        try {
          if (!target.matches(":focus-visible")) return;
        } catch {}
      }
      clearTimeout(this.tooltipTimer);
      showFor(target);
    }, true);

    document.addEventListener("focusout", (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest("[data-tooltip-id]") : null;
      if (target) this.hideTooltip();
    }, true);

    document.addEventListener("dragstart", () => this.hideTooltip(), true);
    document.addEventListener("scroll", () => this.hideTooltip(), { capture: true, passive: true });
  }

  hideTooltip() {
    clearTimeout(this.tooltipTimer);
    if (this._activeTooltipAnchor && this.activeTooltipEl?.id) {
      const ids = (this._activeTooltipAnchor.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter((x) => x && x !== this.activeTooltipEl.id);
      if (ids.length > 0) this._activeTooltipAnchor.setAttribute("aria-describedby", ids.join(" "));
      else this._activeTooltipAnchor.removeAttribute("aria-describedby");
      this._activeTooltipAnchor = null;
    }
    if (this.activeTooltipEl) {
      this.activeTooltipEl.setAttribute("data-closed", "");
      this.activeTooltipEl.removeAttribute("data-open");
      this.activeTooltipEl.hidden = true;
    }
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
        if (actionName === "overlay.modal.confirm") {
          dispatchDialogsJs2Wasm(J2W_DIALOGS_NODE.modalConfirm, J2W_EV_CLICK, {
            id: "agy-dialog",
            action: actionName,
          });
        }
        controller.close("agy-dialog");
      } else if (actionName === "overlay.sheet.dismiss") {
        controller.close("bottom-sheet");
      } else if (actionName === "overlay.drawer.dismiss") {
        controller.close("sidebar-popover-backdrop");
      } else if (actionName === "overlay.banner.dismiss") {
        const bannerEl = document.getElementById("holiday-reset-banner");
        if (bannerEl) {
          bannerEl.setAttribute("data-closed", "");
          bannerEl.hidden = true;
        }
        if (!controller.persisted.dismissedBanners.includes("holiday-reset-banner")) {
          controller.persisted.dismissedBanners.push("holiday-reset-banner");
          controller._saveState();
        }
      } else if (actionName === "overlay.toast.dismiss") {
        const toastEl = document.getElementById("toast-item-0");
        if (toastEl) {
          toastEl.setAttribute("data-closed", "");
          toastEl.hidden = true;
        }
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
        const host = (el.getAttribute("data-ssh-host") || "").trim();
        if (!host) return;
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
      if (typeof document !== "undefined" && !controller._getToastViewport() && document.body) {
        const vp = document.createElement("div");
        vp.id = "toast-viewport";
        vp.className =
          "z-[7000] toast-viewport fixed bottom-3 right-3 left-3 sm:left-auto sm:w-full max-w-sm ml-auto pointer-events-none";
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
      const pending = Boolean(cfg.pending);
      const lockOutside = pending || (cfg.dismissOnOutsidePress === false);
      if (typeof document === "undefined" || !document.body) {
        return Promise.resolve(false);
      }
      return new Promise((resolve) => {
        const prevFocus =
          cfg.finalFocus instanceof HTMLElement
            ? cfg.finalFocus
            : typeof HTMLElement !== "undefined" && document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
        const existing = document.querySelector('[data-role="csg-confirm-modal-host"]');
        if (existing) existing.remove();
        const host = document.createElement("div");
        host.dataset.role = "csg-confirm-modal-host";
        host.setAttribute("data-modal-shell", "");
        if (controller.useCustomVdom || shouldUseCustomDialogs()) {
          host.setAttribute("data-csg-dialogs-mode", "custom");
        }
        const backdrop = document.createElement("div");
        backdrop.setAttribute("data-modal-shell", "");
        backdrop.setAttribute("data-testid", "modal-backdrop");
        backdrop.className = "fixed inset-0 animate-backdropFadeIn bg-black/55 backdrop-blur-[2px] z-[2147482600]";
        backdrop.style.zIndex = "2147482600";
        backdrop.style.background = "rgba(0, 0, 0, 0.55)";
        backdrop.style.backdropFilter = "blur(2px)";
        backdrop.style.webkitBackdropFilter = "blur(2px)";
        const pos = document.createElement("div");
        pos.className = "agy-modal-positioner flex items-center justify-center p-4 animate-modalFadeIn z-[2147482601] fixed inset-0";
        pos.style.zIndex = "2147482601";
        const dlg = document.createElement("div");
        dlg.setAttribute("data-modal-shell", "");
        dlg.className =
          "agy-dialog relative shadow-2xl max-h-[calc(100dvh-2rem)] bg-card border border-card-border rounded-2xl flex flex-col outline-none w-full p-5 max-w-md animate-modalScaleIn";
        dlg.setAttribute("role", "alertdialog");
        dlg.setAttribute("aria-modal", "true");
        dlg.setAttribute("aria-label", title);
        dlg.tabIndex = -1;
        const hdr = document.createElement("div");
        hdr.className = "flex items-center mb-3 justify-between gap-2";
        const h2 = document.createElement("h2");
        h2.className = "text-lg font-medium text-foreground";
        h2.textContent = title;
        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className =
          "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-7 w-7 shrink-0 flex items-center justify-center rounded-md";
        closeBtn.setAttribute("aria-label", "Close");
        closeBtn.innerHTML = AGY_CLOSE_ICON_SVG;
        hdr.append(h2, closeBtn);
        const body = document.createElement("div");
        body.className = "overflow-y-auto flex-1 min-h-0 mb-5 text-sm leading-relaxed text-secondary-foreground";
        body.textContent = message;
        const footer = document.createElement("div");
        footer.className = "flex items-center justify-end gap-2.5";
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className =
          "agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg gap-1.5 px-3.5";
        cancelBtn.textContent = cancelLabel;
        const okBtn = document.createElement("button");
        okBtn.type = "button";
        okBtn.setAttribute("data-autofocus", "true");
        okBtn.className = destructive
          ? "agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-red-500 hover:bg-red-600 text-white border-none h-8 text-base rounded-lg gap-1.5 px-3.5"
          : "agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-8 text-base rounded-lg gap-1.5 px-3.5";
        okBtn.textContent = confirmLabel;
        footer.append(cancelBtn, okBtn);
        dlg.append(hdr, body, footer);
        pos.append(dlg);
        host.append(backdrop, pos);
        document.body.appendChild(host);
        dispatchDialogsJs2Wasm(J2W_DIALOGS_NODE.modalOpen, J2W_EV_CLICK, {
          id: "csg-confirm",
          destructive,
        });

        let settled = false;
        const finish = (val) => {
          if (settled) return;
          settled = true;
          document.removeEventListener("keydown", onKey, true);
          try { window.CSGOverlayCoordinator?.release?.("csg-confirm"); } catch (_) {}
          const reduceMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
          const cleanup = () => {
            host.remove();
            if (prevFocus && prevFocus.isConnected) {
              prevFocus.focus({ preventScroll: true });
            }
            dispatchDialogsJs2Wasm(
              val ? J2W_DIALOGS_NODE.modalConfirm : J2W_DIALOGS_NODE.modalDismiss,
              J2W_EV_CLICK,
              {
                id: "csg-confirm",
                confirmed: Boolean(val),
              }
            );
            resolve(val);
          };
          if (!reduceMotion && host.isConnected) {
            backdrop.classList.add("is-closing");
            dlg.classList.add("is-closing");
            setTimeout(cleanup, 140);
          } else {
            cleanup();
          }
        };
        try { window.CSGOverlayCoordinator?.push?.("csg-confirm", () => finish(false)); } catch (_) {}
        const onKey = (ev) => {
          if (ev.key === "Escape") {
            const topId = window.CSGOverlayCoordinator?.peek?.();
            if (topId && topId !== "csg-confirm") return;
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
            if (!pending) finish(false);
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
        backdrop.addEventListener("click", () => {
          if (!lockOutside) finish(false);
        });
        pos.addEventListener("click", (ev) => {
          if (ev.target === pos && !lockOutside) finish(false);
        });
        closeBtn.addEventListener("click", () => finish(false));
        cancelBtn.addEventListener("click", () => finish(false));
        okBtn.addEventListener("click", () => finish(true));
        document.addEventListener("keydown", onKey, true);
        okBtn.focus({ preventScroll: true });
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
