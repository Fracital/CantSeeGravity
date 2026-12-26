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

const EXTRA_GLYPHS = [
  {
    name: "dock_to_right",
    viewBox: "0 -960 960 960",
    width: 18,
    height: 18,
    d: "M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM320-200V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H320Zm60,0H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H380v560Zm-60,0H212.31q-4.62,0-8.46,0T200-200t3.85,0t8.46,0H320Z"
  },
  {
    name: "dock_to_left_fill",
    viewBox: "0 -960 960 960",
    width: 18,
    height: 18,
    d: "M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM580-200V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Z"
  }
];

const GLYPH_BY_NAME = Object.freeze(
  Object.fromEntries([...SIDEBAR_PORT_GLYPHS, ...EXTRA_GLYPHS].map((g) => [g.name, g]))
);

const SECTION_CHEVRON_CLS =
  "shrink-0 transition-[opacity,transform] duration-150 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100";

const ICON_BTN_SM_CLS =
  "agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary";

const ICON_BTN_LG_CLS =
  "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary";

const ROW_ACTION_BTN_CLS =
  "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md";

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
  svg.setAttribute("fill", first.viewBox === "0 0 24 24" ? "none" : "currentColor");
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

function wrapIcon18(doc, svg) {
  const outer = createEl(doc, "span", {
    class: "relative flex items-center justify-center",
    style: "width: 18px; height: 18px;"
  });
  const inner = createEl(doc, "span", {
    class: "absolute inset-0 flex items-center justify-center"
  });
  inner.appendChild(svg);
  outer.appendChild(inner);
  return { outer, inner };
}

function replaceChildIcon(doc, innerSpan, glyphName) {
  while (innerSpan.firstChild && typeof innerSpan.removeChild === "function") {
    innerSpan.removeChild(innerSpan.firstChild);
  }
  if (!innerSpan.firstChild && Array.isArray(innerSpan.children)) {
    innerSpan.children.length = 0;
  }
  innerSpan.appendChild(createSvg(doc, glyphName, "pointer-events-none outline-none"));
}

/* Line-by-line port of c4 (SideBarButton, main.js@11513381) */
function renderSideBarButton(doc, { tag, testId, href, glyphName, label, shortcut, raised, onClick }) {
  const baseCls =
    "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden";
  const cls = raised
    ? `${baseCls} agy-sidebar-raised bg-background text-foreground shadow-sm ring-1 ring-inset ring-border hover:bg-card`
    : `${baseCls} bg-transparent text-foreground hover:bg-sidebar-muted`;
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
          "aria-hidden": "true",
          class: "agy-sidebar-shortcut-hint agy-shortcut-keycap font-sans ml-auto -mr-0.5 shrink-0 items-center justify-center hidden group-hover/sidebar-button:inline-flex group-focus-visible/sidebar-button:inline-flex"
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
    "data-subtext": row.subtext || "",
    "data-selected": row.selected ? "true" : "false",
    class: "relative w-full select-none [-webkit-touch-callout:none] cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group rounded-[7px] px-2 py-1.5 items-center hover:bg-sidebar-muted hover:![--row-bg:var(--sidebar-muted)]",
    style: "--row-bg: var(--sidebar);"
  });

  const link = createEl(doc, "a", {
    href: row.href,
    "aria-label": row.title,
    draggable: "false",
    class: "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 no-underline focus-visible:![--tw-ring-inset:inset] rounded-lg"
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
  const titleCol = createEl(doc, "div", {
    class: "flex flex-col items-start min-w-0 transition-opacity w-full text-secondary-foreground group-hover:text-foreground"
  });
  const titleInner = createEl(doc, "div", {
    class: "flex items-center gap-1.5 min-w-0 w-full"
  });
  titleInner.appendChild(
    createEl(doc, "span", { class: "truncate inline-block truncate text-left w-full" }, row.title)
  );
  titleCol.appendChild(titleInner);
  titleWrap.appendChild(titleCol);
  rowEl.appendChild(titleWrap);

  const rightWrap = createEl(doc, "div", {
    class: "relative flex items-center shrink-0 ml-2 pointer-events-none"
  });
  const rightInner = createEl(doc, "div", {
    class: "relative flex items-center min-h-[1lh]"
  });

  const actions = createEl(doc, "div", {
    class: "agy-row-actions flex items-center justify-end gap-0.5 z-10 absolute top-0 bottom-0 -right-1 pl-6 [&>*]:pointer-events-auto can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100",
    style: "background: linear-gradient(to right, transparent 0%, var(--row-bg) 25%);"
  });

  const archiveBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "conversation-archive-button",
    "aria-label": "Archive conversation",
    class: ROW_ACTION_BTN_CLS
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
    class: ROW_ACTION_BTN_CLS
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
  rightInner.appendChild(actions);

  const statusWrap = createEl(doc, "div", {
    class: "agy-row-status items-center gap-1.5 flex group-hover:opacity-0 group-has-[:focus-visible]:opacity-0 has-[:focus-visible]:opacity-0"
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
      "data-tone": row.tone || "primary",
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
  rightInner.appendChild(statusWrap);
  rightWrap.appendChild(rightInner);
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
      pinnedSectionWrap.setAttribute("data-collapsed", state.pinnedCollapsed ? "true" : "false");
      pinnedToggle.setAttribute("aria-expanded", state.pinnedCollapsed ? "false" : "true");
      pinnedChevron.setAttribute(
        "class",
        state.pinnedCollapsed ? `${SECTION_CHEVRON_CLS} -rotate-90` : SECTION_CHEVRON_CLS
      );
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
      unreadSectionWrap.setAttribute("data-collapsed", state.unreadCollapsed ? "true" : "false");
      unreadToggle.setAttribute("aria-expanded", state.unreadCollapsed ? "false" : "true");
      unreadChevron.setAttribute(
        "class",
        state.unreadCollapsed ? `${SECTION_CHEVRON_CLS} -rotate-90` : SECTION_CHEVRON_CLS
      );
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.CREATE_PROJECT) {
      state.createProjectOpen = !state.createProjectOpen;
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.SETTINGS_OPEN) {
      state.activeRoute = "/settings";
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.SASH_RESIZE) {
      state.sidebarWidth = clampSidebarWidth(detail.width);
      if (state.sidebarOpen) {
        pane.style.width = `${state.sidebarWidth}px`;
      }
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.SIDEBAR_TOGGLE) {
      state.sidebarOpen = !state.sidebarOpen;
      split.setAttribute("data-sidebar-closed", state.sidebarOpen ? "false" : "true");
      toggleBtn.setAttribute("aria-expanded", state.sidebarOpen ? "true" : "false");
      pane.style.width = state.sidebarOpen ? `${state.sidebarWidth}px` : "0px";
      pane.style.display = state.sidebarOpen ? "" : "none";
      replaceChildIcon(
        doc,
        toggleIconInner,
        state.sidebarOpen ? "dock_to_right_fill" : "dock_to_right"
      );
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.SEARCH_CONVERSATIONS) {
      state.searchOpen = !state.searchOpen;
    } else if (eventId === SIDEBAR_PORT_EVENT_IDS.TOGGLE_AUX_SIDEBAR) {
      state.auxSidebarOpen = !state.auxSidebarOpen;
      auxBtn.setAttribute("aria-expanded", state.auxSidebarOpen ? "true" : "false");
      replaceChildIcon(
        doc,
        auxIconInner,
        state.auxSidebarOpen ? "dock_to_left_fill" : "dock_to_left"
      );
    }
    onEvent({ surfaceId: SIDEBAR_PORT_SURFACE_ID, eventId, detail, state: { ...state } });
  };

  /* 1. Sidebar Pane (main.js@11715300) */
  if (!state.sidebarOpen) {
    split.setAttribute("data-sidebar-closed", "true");
  }
  const pane = createEl(doc, "div", {
    class: "flex",
    style: state.sidebarOpen
      ? `position: relative; width: ${state.sidebarWidth}px;`
      : "position: relative; width: 0px; display: none;"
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
    tabindex: "-1",
    class: "relative flex-1 min-h-0 overflow-y-auto outline-none flex flex-col py-3",
    style: "gap: 14px;"
  });
  const convList = createEl(doc, "div", {
    tabindex: "-1",
    "data-testid": "conversation-list-sidebar",
    "data-sidebar-scroll-container": "true",
    class: "relative w-full h-full overflow-y-auto overscroll-none outline-none px-2"
  });

  /* Pinned section header (main.js@11568329) */
  const pinnedSectionWrap = createEl(doc, "div", {
    "data-testid": "section-header",
    "data-title": "Pinned",
    "data-collapsed": "false"
  });
  const pinnedHeader = createEl(doc, "div", {
    "data-testid": "pinned-section-header",
    class: "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar"
  });
  const pinnedTitleWrap = createEl(doc, "div", {
    class: "flex min-w-0 flex-1 items-center gap-1.5"
  });
  const pinnedH2 = createEl(doc, "h2", {
    class: "text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium"
  });
  const pinnedToggle = createEl(doc, "button", {
    type: "button",
    "aria-expanded": "true",
    class: "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5"
  });
  pinnedToggle.appendChild(createEl(doc, "span", { class: "truncate" }, "Pinned"));
  const pinnedChevron = createSvg(doc, "keyboard_arrow_down", SECTION_CHEVRON_CLS);
  pinnedToggle.appendChild(pinnedChevron);
  pinnedToggle.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.PINNED_TOGGLE, { action: "sidebar:section.toggle.pinned" })
  );
  pinnedH2.appendChild(pinnedToggle);
  pinnedTitleWrap.appendChild(pinnedH2);
  pinnedHeader.appendChild(pinnedTitleWrap);

  const pinnedActionsWrap = createEl(doc, "div", {
    class: "flex items-center justify-end shrink-0 gap-1 -my-1"
  });
  const pinnedActionsHover = createEl(doc, "span", {
    class: "flex items-center gap-1 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100"
  });
  const pinnedActionsBtn = createEl(doc, "button", {
    type: "button",
    "aria-label": "Pinned Actions",
    class: ICON_BTN_SM_CLS
  });
  pinnedActionsBtn.appendChild(createSvg(doc, "more_vert"));
  pinnedActionsBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.PINNED_ACTIONS, { action: "sidebar:pinned.actions" })
  );
  pinnedActionsHover.appendChild(pinnedActionsBtn);
  pinnedActionsWrap.appendChild(pinnedActionsHover);

  const customizeBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "customize-sidebar-button",
    "aria-label": "Customize Sidebar",
    class: ICON_BTN_SM_CLS
  });
  customizeBtn.appendChild(createSvg(doc, "tune"));
  customizeBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.CUSTOMIZE_SIDEBAR, { action: "sidebar:customize.open" })
  );
  pinnedActionsWrap.appendChild(customizeBtn);
  pinnedHeader.appendChild(pinnedActionsWrap);
  pinnedSectionWrap.appendChild(pinnedHeader);
  convList.appendChild(pinnedSectionWrap);

  const savedOrder = loadSidebarOrder(options.storage);
  const pinnedRows = applySidebarOrderToRows(
    initialRows.filter((r) => r.section === "pinned"),
    savedOrder
  );
  for (const row of pinnedRows) {
    convList.appendChild(renderConversationRow(doc, row, dispatch));
  }

  /* Unread section header (main.js@11560737) */
  const unreadSectionWrap = createEl(doc, "div", {
    "data-testid": "section-header",
    "data-section-id": "status-unread",
    "data-title": "Unread",
    "data-collapsed": "false"
  });
  const unreadHeader = createEl(doc, "div", {
    class: "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar"
  });
  const unreadTitleWrap = createEl(doc, "div", {
    class: "flex min-w-0 flex-1 items-center gap-1.5"
  });
  const unreadH2 = createEl(doc, "h2", {
    class: "text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium"
  });
  const unreadToggle = createEl(doc, "button", {
    type: "button",
    "aria-expanded": "true",
    class: "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5"
  });
  unreadToggle.appendChild(createEl(doc, "span", { class: "truncate" }, "Unread"));
  const unreadChevron = createSvg(doc, "keyboard_arrow_down", SECTION_CHEVRON_CLS);
  unreadToggle.appendChild(unreadChevron);
  unreadToggle.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.UNREAD_TOGGLE, { action: "sidebar:section.toggle.unread" })
  );
  unreadH2.appendChild(unreadToggle);
  unreadTitleWrap.appendChild(unreadH2);
  unreadHeader.appendChild(unreadTitleWrap);

  const unreadActionsWrap = createEl(doc, "div", {
    class: "flex items-center justify-end shrink-0 gap-1 -my-1"
  });
  const unreadActionsOuter = createEl(doc, "span", { class: "flex items-center gap-1" });
  const unreadHoverReveal = createEl(doc, "span", {
    "data-testid": "section-hover-reveal",
    "data-section-active": "false",
    class: "flex items-center gap-1 transition-opacity duration-100 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100"
  });
  const addProjectBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "sidebar-add-project-button",
    "aria-label": "Create New Project",
    class: ICON_BTN_SM_CLS
  });
  addProjectBtn.appendChild(createSvg(doc, ["create_new_folder_base", "create_new_folder_plus"]));
  addProjectBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.CREATE_PROJECT, { action: "action:project.create" })
  );
  unreadHoverReveal.appendChild(addProjectBtn);
  unreadActionsOuter.appendChild(unreadHoverReveal);
  unreadActionsWrap.appendChild(unreadActionsOuter);
  unreadHeader.appendChild(unreadActionsWrap);
  unreadSectionWrap.appendChild(unreadHeader);
  convList.appendChild(unreadSectionWrap);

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

  /* 2. Resize Sash (main.js@12075270, dOd @9562000) */
  const sashWrap = createEl(doc, "div", {
    class: "flex-shrink-0 relative z-30 bg-transparent w-[1px] h-full"
  });
  const sash = createEl(doc, "div", {
    "data-testid": "sidebar-sash",
    class: "absolute z-10 bg-transparent flex items-center justify-center cursor-col-resize",
    style: "left: calc(50% - 4px); width: 8px; top: 0px; bottom: 0px;"
  });
  let cleanupSashDrag = () => {};
  const dragTarget =
    doc && typeof doc.addEventListener === "function"
      ? doc
      : typeof window !== "undefined"
        ? window
        : null;
  sash.addEventListener("mousedown", (ev) => {
    if (ev && ev.button !== 0) return;
    if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
    cleanupSashDrag();
    if (!dragTarget || typeof dragTarget.addEventListener !== "function") return;
    const onMouseMove = (moveEv) => {
      if (moveEv && typeof moveEv.clientX === "number") {
        dispatch(SIDEBAR_PORT_EVENT_IDS.SASH_RESIZE, {
          action: "sidebar:resize",
          width: moveEv.clientX
        });
      }
    };
    const onMouseUp = () => {
      cleanupSashDrag();
    };
    dragTarget.addEventListener("mousemove", onMouseMove);
    dragTarget.addEventListener("mouseup", onMouseUp);
    cleanupSashDrag = () => {
      dragTarget.removeEventListener("mousemove", onMouseMove);
      dragTarget.removeEventListener("mouseup", onMouseUp);
      cleanupSashDrag = () => {};
    };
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
    class: ICON_BTN_LG_CLS
  });
  const { outer: toggleIconOuter, inner: toggleIconInner } = wrapIcon18(
    doc,
    createSvg(
      doc,
      state.sidebarOpen ? "dock_to_right_fill" : "dock_to_right",
      "pointer-events-none outline-none"
    )
  );
  toggleBtn.appendChild(toggleIconOuter);
  toggleBtn.addEventListener("click", () =>
    dispatch(SIDEBAR_PORT_EVENT_IDS.SIDEBAR_TOGGLE, { action: "action:sidebar.toggleSidebar" })
  );
  btnGroup.appendChild(toggleBtn);

  const searchBtn = createEl(doc, "button", {
    type: "button",
    "data-testid": "sidebar-search-button",
    "aria-label": "Search Conversations",
    style: "app-region: no-drag;",
    class: ICON_BTN_LG_CLS
  });
  const { outer: searchIconOuter } = wrapIcon18(
    doc,
    createSvg(doc, "search", "pointer-events-none outline-none")
  );
  searchBtn.appendChild(searchIconOuter);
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
    class: ICON_BTN_LG_CLS
  });
  const { outer: auxIconOuter, inner: auxIconInner } = wrapIcon18(
    doc,
    createSvg(
      doc,
      state.auxSidebarOpen ? "dock_to_left_fill" : "dock_to_left",
      "pointer-events-none outline-none"
    )
  );
  auxBtn.appendChild(auxIconOuter);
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
      cleanupSashDrag();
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
