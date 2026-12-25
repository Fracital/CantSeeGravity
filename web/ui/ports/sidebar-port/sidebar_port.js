/*
 * Line-by-line JS drop-in port of the Antigravity desktop workbench sidebar.
 * Grounded in:
 *   - parity/reverse/bundles/main.js:
 *       sidebar-split (@12075292), sidebar-sash (@12075270),
 *       sidebar-header-wordmark (@12077106), sidebar-toggle/$pe (@11242341),
 *       sidebar-search-button (@12077832), toggle-aux-sidebar (@12078766),
 *       role:"navigation" (@11715300), sidebar-navigation-items (@11718468),
 *       c4/SideBarButton (@11513381), settings-button/jBe (@11722682),
 *       pinned-section-header/mye (@11568329), customize-sidebar-button (@11583969),
 *       sidebar-add-project-button (@11560737), conversation-row (@10278820),
 *       conversation-archive-button (@10285057), conversation-kebab (@10259725),
 *       status-loading-spinner (@8599962), status-unread-dot (@8602041)
 *   - ~/.local/share/antigravity-patch/live.js:
 *       tagNativeSidebarShell / getNativeSidebarElements /
 *       syncNativeSidebarPinnedVisibility (:8170-8557),
 *       loadSidebarOrder / saveSidebarOrder / querySidebarRows /
 *       applySidebarOrderToRows / bindNativeSidebarDragReorder (:9091-9550)
 *
 * Surface ID: 17, Reserved Event IDs: 2901..2916.
 * Zero external dependencies, zero idle timers.
 */

import {
  SIDEBAR_PORT_SURFACE_ID,
  SIDEBAR_PORT_EVENT_BASE,
  SIDEBAR_PORT_VIEWPORT,
  SIDEBAR_PORT_CONSTANTS,
  SIDEBAR_PORT_NODES,
  SIDEBAR_PORT_TOKENS,
  SIDEBAR_PORT_EVENTS,
  SIDEBAR_PORT_GLYPHS,
  SIDEBAR_PORT_CAPTURED_ROWS
} from "./sidebar_port_data.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const SIDEBAR_ORDER_KEY = "agy.sidebar.order.v1";

const GLYPH_BY_NAME = Object.freeze(
  Object.fromEntries(SIDEBAR_PORT_GLYPHS.map((g) => [g.name, g]))
);

export const SIDEBAR_PORT_EVENT_IDS = Object.freeze({
  NEW_CONVERSATION: 2901,
  AUTOMATIONS_OPEN: 2902,
  PLUGINS_OPEN: 2903,
  PINNED_TOGGLE: 2904,
  PINNED_ACTIONS: 2905,
  CUSTOMIZE_SIDEBAR: 2906,
  CONVERSATION_OPEN: 2907,
  CONVERSATION_ARCHIVE: 2908,
  CONVERSATION_KEBAB: 2909,
  UNREAD_TOGGLE: 2910,
  CREATE_PROJECT: 2911,
  SETTINGS_OPEN: 2912,
  SASH_RESIZE: 2913,
  SIDEBAR_TOGGLE: 2914,
  SEARCH_CONVERSATIONS: 2915,
  TOGGLE_AUX_SIDEBAR: 2916
});

export function clampSidebarWidth(widthPx) {
  const n = Number(widthPx);
  if (!Number.isFinite(n)) return SIDEBAR_PORT_CONSTANTS.defaultWidth;
  if (n < SIDEBAR_PORT_CONSTANTS.minWidth) return SIDEBAR_PORT_CONSTANTS.minWidth;
  if (n > SIDEBAR_PORT_CONSTANTS.maxWidth) return SIDEBAR_PORT_CONSTANTS.maxWidth;
  return n;
}

function uniqueStringList(arr) {
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(arr) ? arr : []) {
    const s = String(item || "").trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      out.push(s);
    }
  }
  return out;
}

/* Ported from ~/.local/share/antigravity-patch/live.js:9091-9107 */
export function loadSidebarOrder(storage) {
  const store = storage || (typeof globalThis !== "undefined" ? globalThis.localStorage : null);
  try {
    const raw = store && typeof store.getItem === "function" ? store.getItem(SIDEBAR_ORDER_KEY) : null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? uniqueStringList(parsed) : [];
  } catch (_err) {
    return [];
  }
}

export function saveSidebarOrder(ids, storage) {
  const store = storage || (typeof globalThis !== "undefined" ? globalThis.localStorage : null);
  try {
    if (store && typeof store.setItem === "function") {
      store.setItem(SIDEBAR_ORDER_KEY, JSON.stringify(uniqueStringList(ids)));
    }
  } catch (_err) {
    /* Ignore storage errors. */
  }
}

/* Ported from ~/.local/share/antigravity-patch/live.js:8170-8280 */
export function tagNativeSidebarShell(doc) {
  const d = doc || (typeof document !== "undefined" ? document : null);
  if (!d || typeof d.querySelector !== "function") return null;
  let nav = d.querySelector('[role="navigation"][aria-label="Sidebar"]');
  if (!nav) {
    const newBtn = d.querySelector('[data-testid="new-conversation-button"]');
    let cur = newBtn;
    while (cur && cur !== d.body) {
      if (cur.getAttribute && cur.getAttribute("role") === "navigation") {
        nav = cur;
        break;
      }
      cur = cur.parentElement;
    }
  }
  if (!nav) return null;
  let wrap = nav;
  let shell = null;
  while (wrap && wrap.parentElement && wrap.parentElement !== d.body) {
    const parent = wrap.parentElement;
    if (parent.getAttribute && parent.getAttribute("data-testid") === "sidebar-split") {
      shell = parent;
      break;
    }
    wrap = parent;
  }
  if (wrap && wrap.dataset) wrap.dataset.agyNativeSidebarWrap = "1";
  if (shell && shell.dataset) shell.dataset.agyNativeShell = "1";
  return { shell, wrap, nav };
}

export function getNativeSidebarElements(doc) {
  const d = doc || (typeof document !== "undefined" ? document : null);
  if (!d || typeof d.querySelector !== "function") return null;
  return {
    split: d.querySelector('[data-testid="sidebar-split"]'),
    nav: d.querySelector('[role="navigation"][aria-label="Sidebar"]'),
    navItems: d.querySelector('[data-testid="sidebar-navigation-items"]'),
    convList: d.querySelector('[data-testid="conversation-list-sidebar"]'),
    wordmark: d.querySelector('[data-testid="sidebar-header-wordmark"]'),
    toggle: d.querySelector('[data-testid="sidebar-toggle"]'),
    search: d.querySelector('[data-testid="sidebar-search-button"]'),
    auxToggle: d.querySelector('[data-testid="toggle-aux-sidebar"]'),
    sash: d.querySelector('[data-testid="sidebar-sash"]'),
    settings: d.querySelector('[data-testid="settings-button"]')
  };
}

export function querySidebarRows(root) {
  if (!root || typeof root.querySelectorAll !== "function") return [];
  return Array.from(root.querySelectorAll('[data-testid="conversation-row-sidebar"]'));
}

export function syncNativeSidebarPinnedVisibility(root, pinnedCollapsed) {
  const rows = querySidebarRows(root);
  for (const row of rows) {
    if (row.getAttribute && row.getAttribute("data-pinned") === "true") {
      if (row.style) row.style.display = pinnedCollapsed ? "none" : "";
    }
  }
  return rows.length;
}

export function applySidebarOrderToRows(rows, orderIds) {
  const order = uniqueStringList(orderIds);
  const rank = new Map(order.map((id, i) => [id, i]));
  const base = order.length;
  return rows
    .map((row, idx) => ({ row, idx, id: row.id || "" }))
    .sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id) : base + a.idx;
      const rb = rank.has(b.id) ? rank.get(b.id) : base + b.idx;
      return ra - rb;
    })
    .map((entry) => entry.row);
}

export function bindNativeSidebarDragReorder(container, onReorder, storage) {
  if (!container || typeof container.addEventListener !== "function") {
    return () => {};
  }
  let dragId = null;
  const onDragStart = (ev) => {
    const target = ev && ev.target && typeof ev.target.closest === "function"
      ? ev.target.closest('[data-testid="conversation-row-sidebar"]')
      : null;
    if (!target) return;
    dragId = target.getAttribute("data-cascade-id") || "";
  };
  const onDrop = (ev) => {
    const target = ev && ev.target && typeof ev.target.closest === "function"
      ? ev.target.closest('[data-testid="conversation-row-sidebar"]')
      : null;
    if (!dragId || !target) return;
    const dropId = target.getAttribute("data-cascade-id") || "";
    if (!dropId || dropId === dragId) return;
    const ids = querySidebarRows(container)
      .map((el) => el.getAttribute("data-cascade-id") || "")
      .filter(Boolean);
    const from = ids.indexOf(dragId);
    const to = ids.indexOf(dropId);
    if (from !== -1 && to !== -1) {
      ids.splice(from, 1);
      ids.splice(to, 0, dragId);
      saveSidebarOrder(ids, storage);
      if (typeof onReorder === "function") onReorder(ids);
    }
    dragId = null;
  };
  container.addEventListener("dragstart", onDragStart);
  container.addEventListener("drop", onDrop);
  return () => {
    container.removeEventListener("dragstart", onDragStart);
    container.removeEventListener("drop", onDrop);
  };
}

function createEl(doc, tag, attrs, text) {
  const el = doc.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
  }
  if (text !== undefined && text !== null && text !== "") {
    el.textContent = text;
  }
  return el;
}

function createSvg(doc, glyphNames, extraClass) {
  const names = Array.isArray(glyphNames) ? glyphNames : [glyphNames];
  const first = GLYPH_BY_NAME[names[0]];
  const svg = typeof doc.createElementNS === "function"
    ? doc.createElementNS(SVG_NS, "svg")
    : doc.createElement("svg");
  svg.setAttribute("xmlns", SVG_NS);
  svg.setAttribute("width", String(first.width));
  svg.setAttribute("height", String(first.height));
  svg.setAttribute("viewBox", first.viewBox);
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  if (extraClass) svg.setAttribute("class", extraClass);
  for (const name of names) {
    const g = GLYPH_BY_NAME[name];
    const p = typeof doc.createElementNS === "function"
      ? doc.createElementNS(SVG_NS, "path")
      : doc.createElement("path");
    p.setAttribute("d", g.d);
    if (g.viewBox === "0 0 24 24") p.setAttribute("fill", "currentColor");
    svg.appendChild(p);
  }
  return svg;
}

/* Line-by-line port of c4 (SideBarButton, main.js@11513381) */
function renderSideBarButton(doc, { tag, testId, href, glyphName, label, shortcut, raised, onClick }) {
  const cls = raised
    ? "agy-button agy-button-custom inline-flex items-center font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden agy-sidebar-raised bg-background text-foreground shadow-sm ring-1 ring-inset ring-border hover:bg-card"
    : "agy-button agy-button-custom inline-flex items-center font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted";
  const attrs = { class: cls, "data-testid": testId };
  if (tag === "a") attrs.href = href || "/";
  if (tag === "button") attrs.type = "button";
  const btn = createEl(doc, tag, attrs);
  const iconOuter = createEl(doc, "span", { class: "shrink-0 flex items-center" });
  const iconInner = createEl(doc, "span", { class: "flex shrink-0 [&_svg]:size-4" });
  iconInner.appendChild(createSvg(doc, glyphName));
  iconOuter.appendChild(iconInner);
  btn.appendChild(iconOuter);
  btn.appendChild(createEl(doc, "span", { class: "truncate" }, label));
  if (shortcut) {
    btn.appendChild(
      createEl(
        doc,
        "kbd",
        {
          "data-testid": "new-conversation-shortcut",
          class: "agy-sidebar-shortcut-hint agy-shortcut-keycap font-sans ml-auto -mr-0.5 shrink-0 hidden group-hover/sidebar-button:inline-flex"
        },
        shortcut
      )
    );
  }
  btn.addEventListener("click", (ev) => {
    if (tag === "a" && ev && typeof ev.preventDefault === "function") ev.preventDefault();
    onClick(ev);
  });
  return btn;
}

function renderConversationRow(doc, row, dispatch) {
  const rowEl = createEl(doc, "div", {
    "data-testid": "conversation-row-sidebar",
    "data-cascade-id": row.id,
    "data-pinned": row.section === "pinned" ? "true" : "false",
    draggable: "true",
    class: "relative w-full select-none cursor-pointer flex flex-row justify-between rounded-[7px] agy-sidebar-row group px-2 py-1.5 items-center hover:bg-sidebar-muted",
    style: "--row-bg: var(--sidebar);"
  });

  const link = createEl(doc, "a", {
    href: row.href,
    "aria-label": row.title,
    class: "agy-button agy-button-custom absolute inset-0 no-underline rounded-lg"
  });
  link.addEventListener("click", (ev) => {
    if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
    dispatch(SIDEBAR_PORT_EVENT_IDS.CONVERSATION_OPEN, {
      action: "route:/c/:id",
      conversationId: row.id,
      href: row.href
    });
  });
  rowEl.appendChild(link);

  const titleWrap = createEl(doc, "div", {
    class: "relative flex gap-2 grow min-w-0 items-center pointer-events-none"
  });
  titleWrap.appendChild(
    createEl(doc, "span", { class: "truncate inline-block text-left w-full" }, row.title)
  );
  rowEl.appendChild(titleWrap);

  const rightWrap = createEl(doc, "div", {
    class: "relative flex items-center shrink-0 ml-2 pointer-events-none"
  });

  const actions = createEl(doc, "div", {
    class: "agy-row-actions flex items-center justify-end gap-0.5 z-10 absolute top-0 bottom-0 -right-1 pl-6",
    style: "background: linear-gradient(to right, transparent 0%, var(--row-bg) 25%);"
  });

  const archiveBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "conversation-archive-button",
    "aria-label": "Archive conversation",
    class: "agy-button agy-button-icon h-6 w-6 shrink-0 flex items-center justify-center rounded-md"
  });
  archiveBtn.appendChild(createSvg(doc, "archive"));
  archiveBtn.addEventListener("click", (ev) => {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    dispatch(SIDEBAR_PORT_EVENT_IDS.CONVERSATION_ARCHIVE, {
      action: "action:history.archive",
      conversationId: row.id
    });
  });
  actions.appendChild(archiveBtn);

  const kebabBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "conversation-kebab",
    "aria-label": "More options",
    "aria-haspopup": "menu",
    "aria-expanded": "false",
    class: "agy-button agy-button-icon h-6 w-6 shrink-0 flex items-center justify-center rounded-md"
  });
  kebabBtn.appendChild(createSvg(doc, "more_vert"));
  kebabBtn.addEventListener("click", (ev) => {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    dispatch(SIDEBAR_PORT_EVENT_IDS.CONVERSATION_KEBAB, {
      action: "menu:conversation.kebab",
      conversationId: row.id
    });
  });
  actions.appendChild(kebabBtn);
  rightWrap.appendChild(actions);

  const statusWrap = createEl(doc, "div", {
    class: "agy-row-status items-center gap-1.5 flex"
  });
  if (row.status === "spinner") {
    const spinner = createEl(doc, "span", {
      "aria-hidden": "true",
      "data-testid": "status-loading-spinner",
      class: "grid place-content-center shrink-0 opacity-70",
      style: "width: 16px; height: 16px; grid-template-columns: repeat(2, 4px); gap: 2px;"
    });
    for (const delay of ["0s", "-1.05s", "-0.35s", "-0.7s"]) {
      spinner.appendChild(
        createEl(doc, "span", {
          "data-agent-state-dot": "",
          class: "rounded-full bg-current",
          style: `width: 4px; height: 4px; animation: 1.4s ease-in-out ${delay} infinite normal none running agentStateDot;`
        })
      );
    }
    statusWrap.appendChild(spinner);
  } else if (row.status === "unread") {
    const dot = createEl(doc, "div", {
      "data-testid": "status-unread-dot",
      class: "relative flex items-center justify-center",
      style: "width: 16px; height: 16px;"
    });
    dot.appendChild(
      createEl(doc, "div", { class: "absolute h-3.5 w-3.5 bg-primary rounded-full opacity-10" })
    );
    dot.appendChild(createEl(doc, "div", { class: "h-1.5 w-1.5 bg-primary rounded-full" }));
    statusWrap.appendChild(dot);
  } else {
    statusWrap.appendChild(
      createEl(
        doc,
        "span",
        {
          "data-screenshot-volatile": "true",
          class: "text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums"
        },
        row.age || ""
      )
    );
  }
  rightWrap.appendChild(statusWrap);
  rowEl.appendChild(rightWrap);
  return rowEl;
}

export function mountSidebarPort(hostEl, options = {}) {
  const doc = options.document || (hostEl && hostEl.ownerDocument) || document;
  const onEvent = typeof options.onEvent === "function" ? options.onEvent : () => {};
  const initialRows = Array.isArray(options.rows) ? options.rows : SIDEBAR_PORT_CAPTURED_ROWS;

  const state = {
    surfaceId: SIDEBAR_PORT_SURFACE_ID,
    sidebarWidth: clampSidebarWidth(options.width ?? SIDEBAR_PORT_CONSTANTS.defaultWidth),
    sidebarOpen: options.open !== false,
    auxSidebarOpen: Boolean(options.auxOpen),
    pinnedCollapsed: false,
    unreadCollapsed: false,
    searchOpen: false,
    customizeOpen: false,
    pinnedMenuOpen: false,
    createProjectOpen: false,
    activeRoute: "/",
    activeConversationId: "",
    dispatchCount: 0,
    idleTimers: 0
  };

  const split = createEl(doc, "div", {
    "data-split-root": "true",
    "data-testid": "sidebar-split",
    class: "relative flex w-full h-full outline-none"
  });

  const dispatch = (eventId, detail = {}) => {
    state.dispatchCount += 1;
    if (eventId === SIDEBAR_PORT_EVENT_IDS.NEW_CONVERSATION) {
      state.activeRoute = "/";
      state.activeConversationId = "";
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.AUTOMATIONS_OPEN) {
      state.activeRoute = "/automations";
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.PLUGINS_OPEN) {
      state.activeRoute = "/customizations";
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.PINNED_TOGGLE) {
      state.pinnedCollapsed = !state.pinnedCollapsed;
      syncNativeSidebarPinnedVisibility(split, state.pinnedCollapsed);
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.PINNED_ACTIONS) {
      state.pinnedMenuOpen = !state.pinnedMenuOpen;
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.CUSTOMIZE_SIDEBAR) {
      state.customizeOpen = !state.customizeOpen;
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.CONVERSATION_OPEN) {
      state.activeConversationId = detail.conversationId || "";
      state.activeRoute = detail.href || "/c/";
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.UNREAD_TOGGLE) {
      state.unreadCollapsed = !state.unreadCollapsed;
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.CREATE_PROJECT) {
      state.createProjectOpen = !state.createProjectOpen;
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.SETTINGS_OPEN) {
      state.activeRoute = "/settings";
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.SASH_RESIZE) {
      state.sidebarWidth = clampSidebarWidth(detail.width);
      pane.style.width = `${state.sidebarWidth}px`;
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.SIDEBAR_TOGGLE) {
      state.sidebarOpen = !state.sidebarOpen;
      split.setAttribute("data-sidebar-closed", state.sidebarOpen ? "false" : "true");
      toggleBtn.setAttribute("aria-expanded", state.sidebarOpen ? "true" : "false");
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.SEARCH_CONVERSATIONS) {
      state.searchOpen = !state.searchOpen;
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.TOGGLE_AUX_SIDEBAR) {
      state.auxSidebarOpen = !state.auxSidebarOpen;
      auxBtn.setAttribute("aria-expanded", state.auxSidebarOpen ? "true" : "false");
    }
    onEvent({ surfaceId: SIDEBAR_PORT_SURFACE_ID, eventId, detail, state: { ...state } });
  };

  /* 1. Sidebar Pane (main.js@11715300) */
  const pane = createEl(doc, "div", {
    class: "flex",
    style: `position: relative; width: ${state.sidebarWidth}px;`
  });
  const paneInner = createEl(doc, "div", { class: "h-full w-full" });
  const contentsVars = createEl(doc, "div", {
    class: "contents",
    style: "--color-sidebar: var(--shell-canvas); --sidebar: var(--shell-canvas);"
  });
  const nav = createEl(doc, "div", {
    role: "navigation",
    "aria-label": "Sidebar",
    class: "h-full w-full flex flex-col pb-2 bg-sidebar"
  });

  /* Top spacer (40px) */
  const topSpacer = createEl(doc, "div", {
    class: "shrink-0 flex items-center pr-2",
    style: "height: 40px; padding-top: 0px;"
  });
  topSpacer.appendChild(createEl(doc, "div", {}));
  nav.appendChild(topSpacer);

  /* Navigation items (main.js@11718468) */
  const navWrap = createEl(doc, "div", { class: "px-2" });
  const navItems = createEl(doc, "div", {
    "data-testid": "sidebar-navigation-items",
    class: "flex flex-col gap-1"
  });

  navItems.appendChild(
    renderSideBarButton(doc, {
      tag: "a",
      testId: "new-conversation-button",
      href: "/",
      glyphName: "add",
      label: "New Conversation",
      shortcut: "Ctrl+Shift+O",
      raised: true,
      onClick: () => dispatch(SIDEBAR_PORT_EVENT_IDS.NEW_CONVERSATION, { action: "route:/" })
    })
  );
  navItems.appendChild(
    renderSideBarButton(doc, {
      tag: "button",
      testId: "automations-button",
      glyphName: "schedule",
      label: "Automations",
      raised: false,
      onClick: () => dispatch(SIDEBAR_PORT_EVENT_IDS.AUTOMATIONS_OPEN, { action: "action:automations.open" })
    })
  );
  const pluginsGroup = createEl(doc, "div", { class: "group relative flex w-full items-center" });
  pluginsGroup.appendChild(
    renderSideBarButton(doc, {
      tag: "a",
      testId: "plugins-button",
      href: "/customizations",
      glyphName: "dashboard_customize",
      label: "Plugins",
      raised: false,
      onClick: () => dispatch(SIDEBAR_PORT_EVENT_IDS.PLUGINS_OPEN, { action: "route:/customizations" })
    })
  );
  navItems.appendChild(pluginsGroup);
  navWrap.appendChild(navItems);
  nav.appendChild(navWrap);

  /* Top divider */
  nav.appendChild(createEl(doc, "div", { class: "mt-3 h-px shrink-0" }));

  /* Conversation list scroll region (main.js@10317178) */
  const scrollOuter = createEl(doc, "div", {
    class: "relative flex-1 min-h-0 overflow-y-auto outline-none flex flex-col py-3",
    style: "gap: 14px;"
  });
  const convList = createEl(doc, "div", {
    "data-testid": "conversation-list-sidebar",
    class: "relative w-full h-full overflow-y-auto overscroll-none px-2"
  });

  /* Pinned section header (main.js@11568329) */
  const pinnedHeader = createEl(doc, "div", {
    "data-testid": "pinned-section-header",
    class: "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar"
  });
  const pinnedToggle = createEl(doc, "button", {
    type: "button",
    class: "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer gap-1.5"
  });
  pinnedToggle.appendChild(createEl(doc, "span", { class: "truncate" }, "Pinned"));
  pinnedToggle.appendChild(createSvg(doc, "keyboard_arrow_down", "shrink-0"));
  pinnedToggle.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.PINNED_TOGGLE, { action: "sidebar:section.toggle.pinned" })
  );
  pinnedHeader.appendChild(pinnedToggle);

  const pinnedActionsWrap = createEl(doc, "div", { class: "flex items-center justify-end shrink-0 gap-1" });
  const pinnedActionsBtn = createEl(doc, "button", {
    type: "button",
    "aria-label": "Pinned Actions",
    class: "agy-button agy-button-icon-sm h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary"
  });
  pinnedActionsBtn.appendChild(createSvg(doc, "more_vert"));
  pinnedActionsBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.PINNED_ACTIONS, { action: "sidebar:pinned.actions" })
  );
  pinnedActionsWrap.appendChild(pinnedActionsBtn);

  const customizeBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "customize-sidebar-button",
    "aria-label": "Customize Sidebar",
    class: "agy-button agy-button-icon-sm h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary"
  });
  customizeBtn.appendChild(createSvg(doc, "tune"));
  customizeBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.CUSTOMIZE_SIDEBAR, { action: "sidebar:customize.open" })
  );
  pinnedActionsWrap.appendChild(customizeBtn);
  pinnedHeader.appendChild(pinnedActionsWrap);
  convList.appendChild(pinnedHeader);

  const savedOrder = loadSidebarOrder(options.storage);
  const pinnedRows = applySidebarOrderToRows(
    initialRows.filter((r) => r.section === "pinned"),
    savedOrder
  );
  for (const row of pinnedRows) {
    convList.appendChild(renderConversationRow(doc, row, dispatch));
  }

  /* Section gap (14px) */
  convList.appendChild(createEl(doc, "div", { style: "height: 14px;" }));

  /* Unread section header (main.js@11560737) */
  const unreadHeader = createEl(doc, "div", {
    "data-testid": "unread-section-header",
    class: "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar"
  });
  const unreadToggle = createEl(doc, "button", {
    type: "button",
    class: "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer gap-1.5"
  });
  unreadToggle.appendChild(createEl(doc, "span", { class: "truncate" }, "Unread"));
  unreadToggle.appendChild(createSvg(doc, "keyboard_arrow_down", "shrink-0"));
  unreadToggle.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.UNREAD_TOGGLE, { action: "sidebar:section.toggle.unread" })
  );
  unreadHeader.appendChild(unreadToggle);

  const addProjectBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "sidebar-add-project-button",
    "aria-label": "Create New Project",
    class: "agy-button agy-button-icon-sm h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary"
  });
  addProjectBtn.appendChild(createSvg(doc, ["create_new_folder_base", "create_new_folder_plus"]));
  addProjectBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.CREATE_PROJECT, { action: "action:project.create" })
  );
  unreadHeader.appendChild(addProjectBtn);
  convList.appendChild(unreadHeader);

  for (const row of initialRows.filter((r) => r.section !== "pinned")) {
    convList.appendChild(renderConversationRow(doc, row, dispatch));
  }

  scrollOuter.appendChild(convList);
  nav.appendChild(scrollOuter);

  /* Bottom divider + Settings footer (main.js@11722682) */
  nav.appendChild(createEl(doc, "div", { class: "mx-2 h-px shrink-0" }));
  const footer = createEl(doc, "div", { class: "flex flex-col gap-px pt-2 px-2" });
  footer.appendChild(
    renderSideBarButton(doc, {
      tag: "button",
      testId: "settings-button",
      glyphName: "settings",
      label: "Settings",
      raised: false,
      onClick: () => dispatch(SIDEBAR_PORT_EVENT_IDS.SETTINGS_OPEN, { action: "action:settings.open" })
    })
  );
  nav.appendChild(footer);

  contentsVars.appendChild(nav);
  paneInner.appendChild(contentsVars);
  pane.appendChild(paneInner);
  split.appendChild(pane);

  /* 2. Resize Sash (main.js@12075270) */
  const sashWrap = createEl(doc, "div", {
    class: "flex-shrink-0 relative z-30 bg-transparent w-[1px] h-full"
  });
  const sash = createEl(doc, "div", {
    "data-testid": "sidebar-sash",
    class: "absolute z-10 bg-transparent flex items-center justify-center cursor-col-resize",
    style: "left: calc(50% - 4px); width: 8px;"
  });
  sash.addEventListener("pointermove", (ev) => {
    if (ev && typeof ev.clientX === "number") {
      dispatch(SIDEBAR_PORT_EVENT_IDS.SASH_RESIZE, { action: "sidebar:resize", width: ev.clientX });
    }
  });
  sashWrap.appendChild(sash);
  split.appendChild(sashWrap);

  /* 3. Top-left Floating Overlay: Wordmark + Toggle + Search (main.js@12077106, @11242341, @12077832) */
  const topLeft = createEl(doc, "div", {
    class: "absolute left-0 top-0 flex items-center shrink-0 z-50",
    style: "height: 40px; padding-top: 0px;"
  });
  const topLeftInner = createEl(doc, "div", { class: "flex items-center pl-2" });
  const wordmarkWrap = createEl(doc, "span", {
    class: "flex items-center gap-1.5 shrink-0 pl-2 pr-1.5 mr-1"
  });
  wordmarkWrap.appendChild(
    createEl(
      doc,
      "span",
      {
        "data-testid": "sidebar-header-wordmark",
        class: "font-semibold truncate text-[calc(0.9375rem*var(--app-font-scale,1)+var(--app-mobile-font-offset,0rem))]"
      },
      "Antigravity"
    )
  );
  topLeftInner.appendChild(wordmarkWrap);

  const btnGroup = createEl(doc, "div", { class: "flex items-center gap-1" });
  const toggleBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "sidebar-toggle",
    "aria-label": "Toggle Sidebar",
    "aria-expanded": state.sidebarOpen ? "true" : "false",
    style: "app-region: no-drag;",
    class: "agy-button agy-button-icon-lg h-7 w-7 shrink-0 flex items-center justify-center rounded-lg"
  });
  toggleBtn.appendChild(createSvg(doc, "dock_to_right_fill", "pointer-events-none outline-none"));
  toggleBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.SIDEBAR_TOGGLE, { action: "action:sidebar.toggleSidebar" })
  );
  btnGroup.appendChild(toggleBtn);

  const searchBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "sidebar-search-button",
    "aria-label": "Search Conversations",
    style: "app-region: no-drag;",
    class: "agy-button agy-button-icon-lg h-7 w-7 shrink-0 flex items-center justify-center rounded-lg"
  });
  searchBtn.appendChild(createSvg(doc, "search", "pointer-events-none outline-none"));
  searchBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.SEARCH_CONVERSATIONS, { action: "command:openConvoPicker" })
  );
  btnGroup.appendChild(searchBtn);

  topLeftInner.appendChild(btnGroup);
  topLeft.appendChild(topLeftInner);
  split.appendChild(topLeft);

  /* 4. Top-right Aux Side Panel Toggle (main.js@12078766) */
  const topRight = createEl(doc, "div", {
    class: "absolute right-0 z-50 flex items-center shrink-0",
    style: "height: 40px; top: 0px; padding-top: 0px;"
  });
  const topRightInner = createEl(doc, "div", {
    class: "relative flex items-center gap-1 bg-[var(--shell-canvas)] pr-2",
    style: "app-region: no-drag;"
  });
  const auxBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "toggle-aux-sidebar",
    "aria-label": "Toggle Side Panel",
    "aria-expanded": state.auxSidebarOpen ? "true" : "false",
    style: "app-region: no-drag;",
    class: "agy-button agy-button-icon-lg h-7 w-7 shrink-0 flex items-center justify-center rounded-lg"
  });
  auxBtn.appendChild(createSvg(doc, "dock_to_left", "pointer-events-none outline-none"));
  auxBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.TOGGLE_AUX_SIDEBAR, { action: "action:auxSidebar.toggle" })
  );
  topRightInner.appendChild(auxBtn);
  topRight.appendChild(topRightInner);
  split.appendChild(topRight);

  const unbindDrag = bindNativeSidebarDragReorder(convList, options.onReorder, options.storage);
  if (hostEl && typeof hostEl.appendChild === "function") {
    hostEl.appendChild(split);
  }
  tagNativeSidebarShell(doc);

  return {
    root: split,
    state,
    dispatch,
    destroy() {
      unbindDrag();
      if (split.parentNode && typeof split.parentNode.removeChild === "function") {
        split.parentNode.removeChild(split);
      }
    }
  };
}

export {
  SIDEBAR_PORT_SURFACE_ID,
  SIDEBAR_PORT_EVENT_BASE,
  SIDEBAR_PORT_VIEWPORT,
  SIDEBAR_PORT_CONSTANTS,
  SIDEBAR_PORT_NODES,
  SIDEBAR_PORT_TOKENS,
  SIDEBAR_PORT_EVENTS,
  SIDEBAR_PORT_GLYPHS,
  SIDEBAR_PORT_CAPTURED_ROWS
};

if (typeof window !== "undefined") {
  window.CsgSidebarPort = Object.freeze({
    SIDEBAR_PORT_SURFACE_ID,
    SIDEBAR_PORT_EVENT_BASE,
    SIDEBAR_PORT_VIEWPORT,
    SIDEBAR_PORT_CONSTANTS,
    SIDEBAR_PORT_NODES,
    SIDEBAR_PORT_TOKENS,
    SIDEBAR_PORT_EVENTS,
    SIDEBAR_PORT_GLYPHS,
    SIDEBAR_PORT_CAPTURED_ROWS,
    SIDEBAR_PORT_EVENT_IDS,
    mountSidebarPort,
    clampSidebarWidth,
    tagNativeSidebarShell,
    getNativeSidebarElements,
    syncNativeSidebarPinnedVisibility,
    loadSidebarOrder,
    saveSidebarOrder,
    querySidebarRows,
    applySidebarOrderToRows,
    bindNativeSidebarDragReorder
  });
}
