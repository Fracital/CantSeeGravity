/*
 * Verbatim Darkmatter extracted components (based on captured 2.43.1 DOM):
 *   1. Right-sidepane tab strip (#aux-side-panel / [data-side-panel-strip="true"])
 *      Source: parity/dom/live_rip/aux_panel.html and main.js (pGb, yGe, AGe).
 *   2. Review Changes pane (Uncommitted header, collapsible groups, file rows,
 *      basename + RTL dirname, +N/-N diff stats, file diff accordions).
 *      Source: parity/reverse/bundles/main.js (NOd, MOd, SOd, IOd, FOd, Dzd, nGb, gOd, vOd, KKd).
 *   3. Thin A/B switching via window.CSGVdomApplier?.shouldUseCustom?.("aux"),
 *      preserving mobile sticky #csg-mobile-aux-header and tab-switch/close events.
 *
 * Pure state-driven renderers: plain JS, zero frameworks, zero innerHTML.
 * Plain ASCII punctuation only.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

const ICON_SPECS = Object.freeze({
  close: Object.freeze({
    viewBox: "0 -960 960 960",
    fill: "currentColor",
    paths: Object.freeze([
      "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"
    ])
  }),
  file: Object.freeze({
    viewBox: "0 -960 960 960",
    fill: "currentColor",
    paths: Object.freeze([
      "M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z"
    ])
  }),
  chevron_right: Object.freeze({
    viewBox: "0 -960 960 960",
    fill: "currentColor",
    paths: Object.freeze([
      "M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"
    ])
  }),
  keep: Object.freeze({
    viewBox: "0 -960 960 960",
    fill: "currentColor",
    paths: Object.freeze([
      "M640-760v280l68 68q6 6 9 13.5t3 15.5v23q0 17-11.5 28.5T680-320H520v234q0 17-11.5 28.5T480-46q-17 0-28.5-11.5T440-86v-234H280q-17 0-28.5-11.5T240-360v-23q0-8 3-15.5t9-13.5l68-68v-280h-40q-17 0-28.5-11.5T240-800q0-17 11.5-28.5T280-840h400q17 0 28.5 11.5T720-800q0 17-11.5 28.5T680-760h-40Z"
    ])
  }),
  review: Object.freeze({
    viewBox: "0 -960 960 960",
    fill: "currentColor",
    paths: Object.freeze([
      "M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-280q0,0 0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85v180v367.69q0,4.62 0,8.46t0,3.85Z"
    ])
  }),
  terminal: Object.freeze({
    viewBox: "0 0 24 24",
    fill: "none",
    pathFill: "currentColor",
    evenOddFirst: true,
    paths: Object.freeze([
      "M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z",
      "M11.25 15.8122C11.0375 15.8122 10.8594 15.7403 10.7158 15.5965C10.5719 15.4526 10.5 15.2745 10.5 15.062C10.5 14.8493 10.5719 14.6712 10.7158 14.5277C10.8594 14.384 11.0375 14.3122 11.25 14.3122H15.25C15.4625 14.3122 15.6406 14.3841 15.7842 14.528C15.9281 14.6718 16 14.85 16 15.0625C16 15.2751 15.9281 15.4532 15.7842 15.5967C15.6406 15.7404 15.4625 15.8122 15.25 15.8122H11.25Z",
      "M7.223 8.49222L8.72689 9.99995L7.22795 11.4915C7.07928 11.6401 7.00495 11.8167 7.00495 12.0212C7.00495 12.2257 7.07928 12.4023 7.22795 12.551C7.37661 12.6996 7.5517 12.774 7.7532 12.774C7.95453 12.774 8.1307 12.6996 8.2817 12.551L10.2076 10.6327C10.3883 10.4519 10.4786 10.2409 10.4786 9.99995C10.4786 9.75895 10.3883 9.54803 10.2076 9.3672L8.27675 7.43272C8.12575 7.28405 7.94959 7.20972 7.74825 7.20972C7.54675 7.20972 7.37166 7.28405 7.223 7.43272C7.07433 7.58138 7 7.75797 7 7.96247C7 8.16697 7.07433 8.34355 7.223 8.49222Z"
    ])
  }),
  browser: Object.freeze({
    viewBox: "0 -960 960 960",
    fill: "currentColor",
    paths: Object.freeze([
      "M332.5-129.96q-69.35-29.96-120.96-81.58T129.96-332.5T100-480.31t29.96-147.5t81.58-120.65T332.5-830.04T480.31-860t147.5,29.96t120.65,81.58t81.58,120.65T860-480.31T830.04-332.5T748.46-211.54T627.81-129.96T480.31-100T332.5-129.96ZM480-160.85q30.62-40.62 51.54-81.92t34.08-90.31H394.38q13.92,50.54 34.46,91.85T480-160.85Zm-77.46-11q-23-33-41.31-75.04t-28.46-86.19H197.08q31.69,62.31 85,104.69t120.46,56.54Zm154.92,0Q624.61-186 677.92-228.38t85-104.69H627.23q-12.08,44.54-30.39,86.58t-39.39,74.65ZM171.92-393.08H320.62q-3.77-22.31-5.46-43.73T313.46-480t1.69-43.19t5.46-43.73H171.92q-5.77,20.38-8.85,42.38T160-480t3.08,44.54t8.85,42.38Zm208.69,0H579.39q3.77-22.31 5.46-43.35T586.54-480t-1.69-43.58t-5.46-43.35H380.61q-3.77,22.31-5.46,43.35T373.46-480t1.69,43.58t5.46,43.35Zm258.77,0H788.08q5.77-20.38 8.85-42.38T800-480t-3.08-44.54t-8.85-42.38H639.38q3.77,22.31 5.46,43.73T646.54-480t-1.69,43.19t-5.46,43.73ZM627.23-626.92H762.92Q730.85-690 678.5-731.62T557.46-788.54q23,34.92 40.92,76.39t28.85,85.23Zm-232.85,0H565.62q-13.92-50.15-35.04-92.42T480-799.15q-29.46,37.54-50.58,79.81t-35.04,92.42Zm-197.31,0H332.77q10.92-43.77 28.85-85.23t40.92-76.39q-69.08,15.31-121.23,57.12t-84.23,104.5Z"
    ])
  }),
  overview: Object.freeze({
    viewBox: "0 -960 960 960",
    fill: "currentColor",
    paths: Object.freeze([
      "M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z"
    ])
  }),
  tab: Object.freeze({
    viewBox: "0 -960 960 960",
    fill: "currentColor",
    paths: Object.freeze([
      "M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Zm60,0H747.69q4.62,0 8.46,0t3.85,0t-3.85,0t-8.46,0H640Z"
    ])
  })
});

export const VERBATIM_CLASSES = Object.freeze({
  strip: "agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5",
  scroller: "flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1",
  auxTabBase: "agy-aux-tab group relative flex shrink-0 max-w-full items-center overflow-hidden rounded-lg",
  auxTabActive: "bg-secondary text-foreground",
  auxTabInactive: "bg-transparent text-secondary-foreground hover:bg-muted hover:text-foreground",
  auxTabButtonBase: "flex min-w-0 cursor-pointer items-center border-none bg-transparent py-1 text-left text-inherit outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary",
  auxTabTitleBase: "agy-aux-tab-title min-w-0 whitespace-nowrap max-w-[200px] truncate grow",
  auxHoverActions: "can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100 agy-hover-actions pointer-events-none absolute top-0 bottom-0 right-0 flex items-center gap-0.5 pr-[4.5px] pl-4 rounded-r-lg z-10",
  auxCloseButtonBase: "flex items-center justify-center w-[19px] h-[19px] rounded-full text-muted-foreground hover:text-foreground hover:bg-border cursor-pointer border-none bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-primary",
  reviewLoading: "flex items-center justify-center h-full w-full bg-background",
  reviewSidebar: "flex flex-col gap-3 overflow-y-auto h-full w-full bg-background py-2",
  reviewSection: "w-full flex flex-col gap-2",
  reviewSectionHeader: "flex w-full items-center justify-between gap-1.5 select-none pl-4 pr-3",
  reviewSectionToggle: "flex items-center gap-1.5 border-none bg-transparent p-0 text-left outline-none cursor-pointer group",
  reviewSectionCount: "text-[10px] bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 leading-none",
  reviewFileList: "flex flex-col gap-px",
  reviewEmpty: "text-muted-foreground text-sm px-2",
  fileTitleRow: "flex w-full items-center justify-between gap-1.5 px-2 py-1 min-w-0 cursor-pointer group/file-title",
  fileTitleName: "truncate min-w-0 text-secondary-foreground group-hover/file-title:text-foreground",
  fileTitleDir: "overflow-hidden whitespace-nowrap max-w-full min-w-0 text-sm text-muted-foreground flex-1",
  fileTitleStats: "flex items-center gap-1 text-sm font-medium shrink-0",
  fileTitleStatusWrap: "flex items-center justify-center w-4 h-4 text-sm font-medium select-none shrink-0",
  diffAccordionSticky: "bg-background sticky top-0 z-20 w-full",
  diffAccordionBar: "flex cursor-pointer select-none items-center justify-between p-0.5 pr-1.5 hover:bg-muted transition-colors bg-background border-b",
  diffAccordionToggle: "flex items-center justify-center shrink-0 p-1.5 text-secondary-foreground hover:text-foreground"
});

function cx(...parts) {
  return parts.filter((p) => typeof p === "string" && p.length > 0).join(" ");
}

function escapeHtmlAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeHtmlText(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function styleObjectToString(styleObj) {
  if (!styleObj || typeof styleObj !== "object") return "";
  const pairs = [];
  for (const [k, v] of Object.entries(styleObj)) {
    if (v === undefined || v === null || v === "") continue;
    const prop = k.startsWith("--") ? k : k.replace(/[A-Z]/g, (m) => "-" + m.toLowerCase());
    pairs.push(`${prop}: ${String(v)}`);
  }
  return pairs.join("; ");
}

function vnode(tag, attrs = null, children = [], isSvg = false) {
  const flatChildren = [];
  const pushChild = (c) => {
    if (c === null || c === undefined || c === false || c === true) return;
    if (Array.isArray(c)) {
      for (const item of c) pushChild(item);
      return;
    }
    flatChildren.push(c);
  };
  pushChild(children);
  return { tag, attrs: attrs || {}, children: flatChildren, isSvg };
}

function svgIconNode(name, size = 16, className = "") {
  const spec = ICON_SPECS[name] || ICON_SPECS.tab;
  const attrs = {
    xmlns: SVG_NS,
    width: String(size),
    height: String(size),
    viewBox: spec.viewBox,
    fill: spec.fill,
    "aria-hidden": "true"
  };
  if (className) attrs.class = className;
  const pathNodes = spec.paths.map((d, idx) => {
    const pAttrs = { d };
    if (spec.evenOddFirst && idx === 0) {
      pAttrs["fill-rule"] = "evenodd";
      pAttrs["clip-rule"] = "evenodd";
    }
    if (spec.pathFill) pAttrs.fill = spec.pathFill;
    return vnode("path", pAttrs, [], true);
  });
  return vnode("svg", attrs, pathNodes, true);
}

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);

export function serializeVNode(node) {
  if (node === null || node === undefined || node === false || node === true) return "";
  if (typeof node === "string" || typeof node === "number") return escapeHtmlText(node);
  const { tag, attrs, children } = node;
  let open = `<${tag}`;
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "style" && typeof v === "object") {
      const cssText = styleObjectToString(v);
      if (cssText) open += ` style="${escapeHtmlAttr(cssText)}"`;
      continue;
    }
    if (v === true) {
      open += ` ${k}=""`;
      continue;
    }
    open += ` ${k}="${escapeHtmlAttr(v)}"`;
  }
  open += ">";
  if (VOID_TAGS.has(tag)) return open;
  let inner = "";
  for (const child of children || []) {
    inner += serializeVNode(child);
  }
  return `${open}${inner}</${tag}>`;
}

export function renderVNodeToDom(node, doc) {
  const targetDoc = doc || (typeof document !== "undefined" ? document : null);
  if (!targetDoc) {
    throw new Error("renderVNodeToDom requires a DOM document");
  }
  if (node === null || node === undefined || node === false || node === true) {
    return targetDoc.createTextNode("");
  }
  if (typeof node === "string" || typeof node === "number") {
    return targetDoc.createTextNode(String(node));
  }
  const el = node.isSvg
    ? targetDoc.createElementNS(SVG_NS, node.tag)
    : targetDoc.createElement(node.tag);
  for (const [k, v] of Object.entries(node.attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "style" && typeof v === "object") {
      const cssText = styleObjectToString(v);
      if (cssText) el.setAttribute("style", cssText);
      continue;
    }
    if (v === true) {
      el.setAttribute(k, "");
      continue;
    }
    el.setAttribute(k, String(v));
  }
  for (const child of node.children || []) {
    el.appendChild(renderVNodeToDom(child, targetDoc));
  }
  return el;
}

export function splitFilePath(filePath) {
  const raw = String(filePath || "").replace(/^(staged|unstaged):/, "");
  const normalized = raw.replace(/\\/g, "/");
  const idx = normalized.lastIndexOf("/");
  if (idx < 0) {
    return { base: normalized, dir: "", full: raw };
  }
  return {
    base: normalized.slice(idx + 1) || normalized,
    dir: normalized.slice(0, idx),
    full: raw
  };
}

export function statusMeta(status) {
  const s = String(status || "M").trim().toUpperCase();
  if (s === "UNTRACKED" || s === "?" || s === "U") {
    return { ch: "U", title: "Untracked", cls: "text-green-500 font-bold" };
  }
  if (s.startsWith("A") || s === "ADDED") {
    return { ch: "A", title: "Added", cls: "text-green-500 font-bold" };
  }
  if (s.startsWith("D") || s === "DELETED") {
    return { ch: "D", title: "Deleted", cls: "text-red-500 font-bold" };
  }
  if (s.startsWith("R") || s === "RENAMED") {
    return { ch: "R", title: "Renamed", cls: "text-blue-500 font-bold" };
  }
  if (s.startsWith("C") || s === "COPIED") {
    return { ch: "C", title: "Copied", cls: "text-blue-500 font-bold" };
  }
  return { ch: "M", title: "Modified", cls: "text-yellow-500 font-bold" };
}

export function normalizeHunkLines(file) {
  const raw = file?.hunks ?? file?.diff ?? file?.patch ?? "";
  if (typeof raw === "string") {
    return raw ? raw.split(/\r?\n/) : [];
  }
  if (Array.isArray(raw)) {
    const out = [];
    for (const h of raw) {
      if (typeof h === "string") {
        out.push(...h.split(/\r?\n/));
      } else if (h && typeof h === "object") {
        if (h.header) out.push(String(h.header));
        if (Array.isArray(h.lines)) {
          for (const ln of h.lines) {
            if (typeof ln === "string") {
              out.push(ln);
            } else if (ln && typeof ln === "object") {
              const pfx = ln.type === "add" ? "+" : ln.type === "del" ? "-" : " ";
              out.push(pfx + String(ln.text ?? ln.content ?? ""));
            }
          }
        } else if (typeof h.content === "string") {
          out.push(...h.content.split(/\r?\n/));
        }
      }
    }
    return out;
  }
  return [];
}

function resolveTabIconName(tab) {
  const icon = String(tab?.icon || tab?.type || tab?.kind || "").toLowerCase();
  if (icon === "review" || icon === "reviewchanges" || icon === "diff") return "review";
  if (icon === "terminal" || icon === "pty") return "terminal";
  if (icon === "browser" || icon === "web" || icon === "globe") return "browser";
  if (icon === "overview") return "overview";
  if (icon === "file" || icon === "fileview") return "file";
  return "tab";
}

/**
 * Build verbatim Darkmatter right-sidepane tab strip virtual tree.
 * Enforces compact tab widths (shrink-0, min-w-12, max-w-[200px] truncate)
 * instead of stretched/too-wide tabs.
 */
export function buildAuxTabStripTree(state = {}) {
  const tabs = Array.isArray(state?.tabs) ? state.tabs : [];
  const activeTabId = state?.activeTabId ? String(state.activeTabId) : "";
  const rightClusterWidth = Number.isFinite(Number(state?.rightClusterWidth))
    ? Number(state.rightClusterWidth)
    : 76;

  const tabNodes = tabs.map((tab, idx) => {
    const id = String(tab?.id ?? `tab-${idx}`);
    const title = String(tab?.title ?? tab?.label ?? id);
    const description = typeof tab?.description === "string" && tab.description.trim()
      ? `${tab.description.trim()} - ${title}`
      : title;
    const isActive = activeTabId ? id === activeTabId : Boolean(tab?.isActive);
    const isPinned = Boolean(tab?.isPinned || tab?.pinned);
    const isPersistent = Boolean(tab?.isPersistent || tab?.persistent);
    const iconOnly = Boolean(tab?.iconOnly) || isPersistent;
    const isClosable = (tab?.isClosable ?? tab?.closable ?? true) && !isPersistent && !isPinned && !iconOnly;
    const isPreview = Boolean(tab?.isPreview);
    const badgeCount = Number(tab?.badgeCount ?? 0);
    const showShortPad = isClosable && title.length <= 5;
    const iconName = resolveTabIconName(tab);

    const tabButtonChildren = [];
    if (badgeCount > 0) {
      tabButtonChildren.push(
        vnode(
          "span",
          {
            "aria-label": String(tab?.badgeAriaLabel || `${badgeCount}`),
            class: "inline-flex items-center justify-center shrink-0 min-w-4 h-4 px-1 rounded-full text-[10px] font-medium bg-muted text-muted-foreground leading-none"
          },
          [String(badgeCount)]
        )
      );
    } else {
      tabButtonChildren.push(
        vnode("div", { class: "relative flex shrink-0 items-center justify-center w-4 h-4" }, [
          svgIconNode(iconName, 16)
        ])
      );
    }

    if (!iconOnly) {
      tabButtonChildren.push(
        vnode(
          "div",
          {
            title: description,
            class: cx(
              VERBATIM_CLASSES.auxTabTitleBase,
              showShortPad ? "agy-aux-tab-title-short pr-[18px]" : "",
              isPreview ? "italic" : ""
            )
          },
          [title]
        )
      );
    }

    if (isPinned && !iconOnly) {
      tabButtonChildren.push(
        vnode(
          "span",
          {
            "data-testid": "fixed-pin-icon",
            "aria-hidden": "true",
            class: "flex items-center justify-center shrink-0 w-4 h-4 ml-0.5 text-muted-foreground"
          },
          [svgIconNode("keep", 16)]
        )
      );
    }

    const tabChildren = [
      vnode(
        "button",
        {
          type: "button",
          "data-tab-id": id,
          title: iconOnly ? undefined : description,
          "aria-current": isActive ? "page" : undefined,
          "aria-label": iconOnly ? title : undefined,
          class: cx(
            VERBATIM_CLASSES.auxTabButtonBase,
            !iconOnly ? "grow" : "",
            iconOnly ? "px-1.5" : "gap-1 pl-1.5 pr-2"
          )
        },
        tabButtonChildren
      )
    ];

    if (isClosable) {
      const hoverStyle = showShortPad
        ? undefined
        : {
            background: isActive
              ? "linear-gradient(to right, transparent 0%, var(--secondary) 25%)"
              : "linear-gradient(to right, transparent 0%, var(--muted) 25%)"
          };
      tabChildren.push(
        vnode(
          "div",
          {
            class: VERBATIM_CLASSES.auxHoverActions,
            style: hoverStyle
          },
          [
            vnode(
              "button",
              {
                type: "button",
                "aria-label": `Close ${title}`,
                "data-tab-close-id": id,
                class: cx(
                  isActive
                    ? "pointer-events-auto"
                    : "can-hover:pointer-events-none can-hover:group-hover:pointer-events-auto can-hover:group-focus-visible:pointer-events-auto can-hover:group-has-[:focus-visible]:pointer-events-auto focus-visible:pointer-events-auto",
                  VERBATIM_CLASSES.auxCloseButtonBase
                )
              },
              [svgIconNode("close", 13)]
            )
          ]
        )
      );
    }

    return vnode(
      "div",
      {
        class: cx(
          VERBATIM_CLASSES.auxTabBase,
          iconOnly ? "min-w-0" : "min-w-12",
          isActive ? VERBATIM_CLASSES.auxTabActive : VERBATIM_CLASSES.auxTabInactive
        )
      },
      tabChildren
    );
  });

  return vnode(
    "div",
    {
      "data-side-panel-strip": "true",
      class: VERBATIM_CLASSES.strip,
      "data-active-tab-id": activeTabId || "newTab__empty",
      style: {
        height: "40px",
        paddingTop: "0px",
        "--strip-top-padding": "0px",
        "--strip-row-height": "40px",
        paddingRight: `max(8px, var(--right-cluster-width, ${rightClusterWidth}px))`
      }
    },
    [
      vnode(
        "div",
        {
          "data-testid": "side-panel-tab-strip-scroller",
          class: VERBATIM_CLASSES.scroller,
          style: {
            scrollbarWidth: "none",
            overscrollBehaviorY: "none"
          }
        },
        tabNodes
      )
    ]
  );
}

export function renderAuxTabStripHtml(state = {}) {
  return serializeVNode(buildAuxTabStripTree(state));
}

export function renderAuxTabStripDom(state = {}, doc) {
  return renderVNodeToDom(buildAuxTabStripTree(state), doc);
}

export function renderAuxTabStrip(state = {}, options = {}) {
  const tree = buildAuxTabStripTree(state);
  if (options?.asHtml) return serializeVNode(tree);
  const targetDoc = options?.doc || (typeof document !== "undefined" ? document : null);
  if (targetDoc && !options?.asTree) return renderVNodeToDom(tree, targetDoc);
  return {
    tree,
    html: serializeVNode(tree),
    toDom: (d) => renderVNodeToDom(tree, d)
  };
}

/**
 * Build verbatim unified diff lines (pure virtual tree, zero innerHTML).
 */
export function buildUnifiedDiffTree(file) {
  const lines = normalizeHunkLines(file);
  if (!lines.length) {
    return vnode("div", { class: "px-3 py-2 text-xs text-muted-foreground font-mono" }, [
      "No diff hunks available for this file."
    ]);
  }
  return vnode(
    "div",
    { class: "w-full font-mono text-sm" },
    lines.map((line) => {
      if (line.startsWith("@@")) {
        return vnode(
          "div",
          { class: "px-3 py-0.5 bg-secondary/50 text-muted-foreground font-mono text-xs whitespace-pre overflow-x-auto" },
          [line]
        );
      }
      if (line.startsWith("+") && !line.startsWith("+++")) {
        return vnode(
          "div",
          {
            class: "px-3 text-foreground font-mono text-xs leading-5 whitespace-pre overflow-x-auto",
            style: {
              background: "var(--diffEditor-insertedLineBackground, var(--editor-diff-inserted-line-background, rgba(46,160,67,0.16)))"
            }
          },
          [line]
        );
      }
      if (line.startsWith("-") && !line.startsWith("---")) {
        return vnode(
          "div",
          {
            class: "px-3 text-foreground font-mono text-xs leading-5 whitespace-pre overflow-x-auto",
            style: {
              background: "var(--diffEditor-removedLineBackground, var(--editor-diff-removed-line-background, rgba(248,81,73,0.16)))"
            }
          },
          [line]
        );
      }
      if (line.startsWith("diff --git") || line.startsWith("index ") || line.startsWith("---") || line.startsWith("+++")) {
        return vnode(
          "div",
          { class: "px-3 text-muted-foreground font-mono text-xs leading-5 whitespace-pre overflow-x-auto opacity-75" },
          [line]
        );
      }
      return vnode(
        "div",
        { class: "px-3 text-secondary-foreground font-mono text-xs leading-5 whitespace-pre overflow-x-auto" },
        [line || " "]
      );
    })
  );
}

export function renderUnifiedDiffHtml(file) {
  return serializeVNode(buildUnifiedDiffTree(file));
}

export function renderUnifiedDiffDom(file, doc) {
  return renderVNodeToDom(buildUnifiedDiffTree(file), doc);
}

/**
 * Verbatim FileTitle row (Dzd + nGb + KKd) shared between sidebar file list
 * and sticky diff accordion headers.
 */
function buildFileTitleNode(file, options = {}) {
  const pathStr = String(file?.path ?? file?.fileUri ?? "");
  const { base, dir } = splitFilePath(pathStr);
  const add = Number(file?.additions ?? file?.added ?? 0);
  const del = Number(file?.deletions ?? file?.removed ?? 0);
  const st = statusMeta(file?.status);
  const isActive = Boolean(options.isActive);
  const forHeader = Boolean(options.forHeader);
  const showDiffStats = options.showDiffStats ?? (add > 0 || del > 0);
  const showStatus = options.showStatus ?? !forHeader;

  const children = [
    svgIconNode("file", 14, "shrink-0 opacity-70"),
    vnode(
      "span",
      {
        "data-testid": "file-title-name",
        class: cx(
          VERBATIM_CLASSES.fileTitleName,
          forHeader ? "!text-foreground" : ""
        )
      },
      [base || pathStr]
    ),
    vnode(
      "div",
      {
        class: VERBATIM_CLASSES.fileTitleDir,
        style: {
          direction: "rtl",
          textAlign: "left",
          textOverflow: "ellipsis"
        }
      },
      [
        vnode(
          "span",
          {
            style: {
              direction: "ltr",
              unicodeBidi: "embed"
            }
          },
          [dir]
        )
      ]
    )
  ];

  if (showDiffStats) {
    children.push(
      vnode(
        "div",
        { class: VERBATIM_CLASSES.fileTitleStats },
        [
          vnode("span", { class: "text-green-500" }, [`+${add}`]),
          vnode("span", { class: "text-red-500" }, [`-${del}`])
        ]
      )
    );
  }

  if (showStatus) {
    children.push(
      vnode(
        "div",
        { class: VERBATIM_CLASSES.fileTitleStatusWrap },
        [vnode("span", { class: st.cls, title: st.title }, [st.ch])]
      )
    );
  }

  const attrs = {
    "data-testid": forHeader ? "file-diff-header-title" : "changed-file-row",
    "data-file-uri": pathStr,
    title: pathStr,
    class: cx(
      VERBATIM_CLASSES.fileTitleRow,
      forHeader
        ? ""
        : isActive
          ? "rounded-lg bg-secondary text-foreground"
          : "rounded-lg hover:bg-secondary"
    )
  };
  if (!forHeader) {
    attrs["data-diff-jump"] = pathStr;
    attrs.role = "button";
    attrs.tabindex = "0";
  }

  return vnode("div", attrs, children);
}

function normalizeReviewState(input = {}) {
  const rawReview = input?.review && typeof input.review === "object" ? input.review : null;
  const rawDiff = input?.diff && typeof input.diff === "object" ? input.diff : null;
  const src = rawReview || rawDiff || input || {};

  const files = Array.isArray(src.files) ? src.files : [];
  const computedAdd = files.reduce((acc, f) => acc + Number(f?.additions ?? f?.added ?? 0), 0);
  const computedDel = files.reduce((acc, f) => acc + Number(f?.deletions ?? f?.removed ?? 0), 0);

  const uncommittedCount = Number(
    src.uncommittedCount ?? src.file_count ?? src.fileCount ?? files.length
  );
  const added = Number(src.added ?? src.total_additions ?? src.additions ?? computedAdd);
  const removed = Number(src.removed ?? src.total_deletions ?? src.deletions ?? computedDel);

  const defaultGroupKey = String(src.groupKey || "agentEdits");
  const defaultGroupTitle = String(src.groupTitle || src.title || "Uncommitted");
  const collapsedGroups = input?.collapsedGroups && typeof input.collapsedGroups === "object"
    ? input.collapsedGroups
    : {};
  const collapsedFiles = input?.collapsedFiles && typeof input.collapsedFiles === "object"
    ? input.collapsedFiles
    : {};

  let groups;
  if (Array.isArray(src.groups) && src.groups.length > 0) {
    groups = src.groups.map((g, idx) => ({
      key: String(g?.key ?? `group-${idx}`),
      title: String(g?.title ?? "Uncommitted"),
      files: Array.isArray(g?.files) ? g.files : [],
      error: g?.error ? String(g.error) : "",
      collapsed: typeof g?.collapsed === "boolean" ? g.collapsed : Boolean(collapsedGroups[String(g?.key ?? `group-${idx}`)])
    }));
  } else {
    groups = [
      {
        key: defaultGroupKey,
        title: defaultGroupTitle,
        files,
        error: "",
        collapsed: Boolean(collapsedGroups[defaultGroupKey])
      }
    ];
  }

  const allFiles = [];
  for (const g of groups) {
    for (const f of g.files) {
      allFiles.push({ ...f, _groupKey: g.key });
    }
  }

  return {
    loading: Boolean(input?.loading),
    error: String(input?.error || ""),
    activeFile: String(input?.activeFile || ""),
    showCloseButton: input?.showCloseButton !== false,
    title: String(src.title || "Uncommitted"),
    uncommittedCount,
    added,
    removed,
    groups,
    allFiles,
    collapsedFiles
  };
}

/**
 * Build verbatim Darkmatter Review pane virtual tree.
 * Includes Uncommitted header, +N/-N diff counters, collapsible groups (MOd),
 * changed file rows (FOd/Dzd/nGb/KKd), and collapsible file diff cards (gOd/vOd).
 */
export function buildReviewPaneTree(state = {}) {
  const norm = normalizeReviewState(state);

  if (norm.loading) {
    return vnode(
      "div",
      {
        "data-testid": "review-changes-loading",
        class: VERBATIM_CLASSES.reviewLoading
      },
      [vnode("span", { class: "text-sm text-muted-foreground" }, ["Loading review changes..."])]
    );
  }

  const headerLeftChildren = [
    vnode("span", { class: "text-sm font-medium text-foreground truncate" }, [norm.title]),
    vnode("span", { class: VERBATIM_CLASSES.reviewSectionCount }, [String(norm.uncommittedCount)])
  ];

  if (norm.added > 0 || norm.removed > 0) {
    headerLeftChildren.push(
      vnode(
        "div",
        { class: "flex items-center gap-1 text-sm font-medium shrink-0 tabular-nums" },
        [
          vnode("span", { class: "text-green-500" }, [`+${norm.added}`]),
          vnode("span", { class: "text-red-500" }, [`-${norm.removed}`])
        ]
      )
    );
  }

  const headerChildren = [
    vnode("div", { class: "flex items-center gap-2 min-w-0" }, headerLeftChildren)
  ];

  if (norm.showCloseButton) {
    headerChildren.push(
      vnode(
        "button",
        {
          type: "button",
          "data-review-close": "true",
          "aria-label": "Close Review Changes",
          class: "flex items-center justify-center h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer transition-colors border-none bg-transparent outline-none"
        },
        [svgIconNode("close", 16)]
      )
    );
  }

  let mainContentNodes;
  if (norm.error) {
    mainContentNodes = [
      vnode(
        "div",
        { class: "flex flex-col gap-1 p-3 text-secondary-foreground rounded-md border border-border select-text break-words m-3" },
        [
          vnode("span", { class: "font-medium text-foreground" }, ["Failed to fetch diffs"]),
          vnode("span", { class: "text-sm font-mono" }, [norm.error])
        ]
      )
    ];
  } else if (norm.allFiles.length === 0) {
    mainContentNodes = [
      vnode(
        "div",
        { class: "w-full h-full flex flex-col items-center justify-center p-4 text-secondary-foreground text-sm" },
        ["No file changes"]
      )
    ];
  } else {
    mainContentNodes = norm.allFiles.map((file) => {
      const pathStr = String(file?.path ?? file?.fileUri ?? "");
      const isOpen = !norm.collapsedFiles[pathStr];
      return vnode(
        "section",
        {
          "data-diff-file": pathStr,
          "data-file-uri": pathStr,
          "data-group-key": file._groupKey,
          class: "w-full bg-background border-b pb-1"
        },
        [
          vnode(
            "div",
            { class: VERBATIM_CLASSES.diffAccordionSticky },
            [
              vnode(
                "div",
                {
                  "data-diff-accordion-header": pathStr,
                  class: VERBATIM_CLASSES.diffAccordionBar
                },
                [
                  vnode("div", { class: "overflow-hidden w-full" }, [
                    buildFileTitleNode(file, { forHeader: true, showDiffStats: true, showStatus: false })
                  ]),
                  vnode(
                    "button",
                    {
                      type: "button",
                      "data-testid": "file-diff-accordion-toggle",
                      "data-diff-accordion-toggle": pathStr,
                      "aria-label": `Toggle diff for ${pathStr}`,
                      "aria-expanded": isOpen ? "true" : "false",
                      class: VERBATIM_CLASSES.diffAccordionToggle
                    },
                    [
                      svgIconNode(
                        "chevron_right",
                        16,
                        cx(
                          "w-4 h-4 origin-center transition-all duration-100 ease-in-out",
                          isOpen ? "rotate-90" : ""
                        )
                      )
                    ]
                  )
                ]
              )
            ]
          ),
          isOpen
            ? vnode("div", { class: "py-1 overflow-x-auto" }, [buildUnifiedDiffTree(file)])
            : null
        ]
      );
    });
  }

  const sidebarSections = norm.groups.map((group) => {
    const isOpen = !group.collapsed;
    const count = group.files.length;
    const toggleBtn = vnode(
      "button",
      {
        type: "button",
        "data-review-group-toggle": group.key,
        "aria-expanded": isOpen ? "true" : "false",
        class: VERBATIM_CLASSES.reviewSectionToggle
      },
      [
        vnode(
          "span",
          { class: "text-sm text-muted-foreground group-hover:text-secondary-foreground transition-opacity" },
          [group.title]
        ),
        vnode("span", { class: VERBATIM_CLASSES.reviewSectionCount }, [String(count)]),
        svgIconNode(
          "chevron_right",
          16,
          cx(
            "text-muted-foreground group-hover:text-secondary-foreground transition-all duration-150",
            isOpen ? "rotate-90" : ""
          )
        )
      ]
    );

    let bodyNode = null;
    if (isOpen) {
      if (group.error) {
        bodyNode = vnode("div", { class: "px-2" }, [
          vnode(
            "div",
            { class: "flex flex-col gap-1 p-2 text-secondary-foreground rounded-md border border-border select-text break-words" },
            [
              vnode("span", { class: "font-medium text-foreground" }, ["Failed to fetch diffs"]),
              vnode("span", { class: "text-sm font-mono" }, [group.error])
            ]
          )
        ]);
      } else if (group.files.length === 0) {
        bodyNode = vnode("div", { class: "px-2" }, [
          vnode("div", { class: VERBATIM_CLASSES.reviewEmpty }, ["No file changes"])
        ]);
      } else {
        bodyNode = vnode("div", { class: "px-2" }, [
          vnode(
            "div",
            { class: VERBATIM_CLASSES.reviewFileList },
            group.files.map((file) => {
              const pathStr = String(file?.path ?? file?.fileUri ?? "");
              return buildFileTitleNode(file, {
                isActive: Boolean(norm.activeFile) && pathStr === norm.activeFile,
                forHeader: false
              });
            })
          )
        ]);
      }
    }

    return vnode(
      "div",
      {
        "data-testid": `review-changes-section-${group.key}`,
        class: VERBATIM_CLASSES.reviewSection
      },
      [
        vnode("div", { class: VERBATIM_CLASSES.reviewSectionHeader }, [
          vnode("div", { class: "flex items-center gap-1.5 min-w-0" }, [toggleBtn])
        ]),
        bodyNode
      ]
    );
  });

  return vnode(
    "div",
    { class: "w-full h-full flex flex-col min-h-0 bg-background text-foreground overflow-hidden" },
    [
      vnode(
        "div",
        {
          "data-testid": "review-changes-header",
          class: "flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 h-10 select-none"
        },
        headerChildren
      ),
      vnode("div", { class: "flex flex-1 min-h-0 w-full overflow-hidden" }, [
        vnode(
          "div",
          {
            "data-review-main-scroll": "true",
            tabindex: "-1",
            class: "h-full overflow-y-auto outline-none flex-1 min-w-0 bg-background"
          },
          mainContentNodes
        ),
        vnode(
          "aside",
          { class: "w-72 max-w-[40%] shrink-0 border-l border-border h-full bg-background" },
          [
            vnode("div", { class: VERBATIM_CLASSES.reviewSidebar }, sidebarSections)
          ]
        )
      ])
    ]
  );
}

export function renderReviewPaneHtml(state = {}) {
  return serializeVNode(buildReviewPaneTree(state));
}

export function renderReviewPaneDom(state = {}, doc) {
  return renderVNodeToDom(buildReviewPaneTree(state), doc);
}

export function renderReviewPane(state = {}, options = {}) {
  const tree = buildReviewPaneTree(state);
  if (options?.asHtml) return serializeVNode(tree);
  const targetDoc = options?.doc || (typeof document !== "undefined" ? document : null);
  if (targetDoc && !options?.asTree) return renderVNodeToDom(tree, targetDoc);
  return {
    tree,
    html: serializeVNode(tree),
    toDom: (d) => renderVNodeToDom(tree, d)
  };
}

/**
 * Combined pure renderer accepting the canonical Wave 162 JSON state:
 * { tabs, activeTabId, review: { uncommittedCount, added, removed, files } }
 */
export function renderExtractedAuxAndReview(state = {}, options = {}) {
  return {
    tabStrip: renderAuxTabStrip(
      {
        tabs: state?.tabs,
        activeTabId: state?.activeTabId,
        rightClusterWidth: state?.rightClusterWidth
      },
      options
    ),
    reviewPane: renderReviewPane(
      {
        loading: state?.loading,
        error: state?.error,
        activeFile: state?.activeFile,
        showCloseButton: state?.showCloseButton,
        collapsedGroups: state?.collapsedGroups,
        collapsedFiles: state?.collapsedFiles,
        review: state?.review
      },
      options
    )
  };
}

export const AUX_SURFACE_ID = 24; /* CSG_SURF_ID_AUX in src/web/csg_uikit.h */

const _auxDelegatedContainers = new WeakSet();
const _auxHandlerMap = new WeakMap();

export function shouldUseCustomAux() {
  try {
    return typeof window !== "undefined" && Boolean(window.CSGVdomApplier?.shouldUseCustom?.("aux"));
  } catch {
    return false;
  }
}

export function resolveAuxMode() {
  try {
    if (typeof window !== "undefined" && typeof window.CSGVdomApplier?.getMode === "function") {
      const m = window.CSGVdomApplier.getMode("aux");
      if (m === "custom" || m === "js") return m;
    }
  } catch {}
  return shouldUseCustomAux() ? "custom" : "js";
}

function getMobileAuxHeaderNode(containerEl) {
  if (!containerEl || typeof containerEl.querySelector !== "function") return null;
  const chrome = containerEl.querySelector("#csg-mobile-aux-chrome");
  if (chrome && chrome.parentNode === containerEl) return chrome;
  const header = containerEl.querySelector("#csg-mobile-aux-header");
  if (header && header.parentNode === containerEl) return header;
  return null;
}

function ensureAuxContentSlot(containerEl, doc) {
  const existing = typeof containerEl.querySelector === "function"
    ? containerEl.querySelector('[data-csg-aux-content="true"]')
    : null;
  if (existing) return existing;
  const mobileHeader = getMobileAuxHeaderNode(containerEl);
  if (!mobileHeader) return containerEl;
  const slot = doc.createElement("div");
  slot.setAttribute("data-csg-aux-content", "true");
  slot.className = "flex flex-col flex-1 min-h-0 min-w-0";
  if (mobileHeader.nextSibling && typeof containerEl.insertBefore === "function") {
    containerEl.insertBefore(slot, mobileHeader.nextSibling);
  } else {
    containerEl.appendChild(slot);
  }
  return slot;
}

function clearElement(el) {
  if (!el) return;
  if (typeof el.replaceChildren === "function") {
    el.replaceChildren();
    return;
  }
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

function bindAuxDelegatedEvents(containerEl, handlers) {
  if (!containerEl || typeof containerEl.addEventListener !== "function") return;
  _auxHandlerMap.set(containerEl, handlers || {});
  if (_auxDelegatedContainers.has(containerEl)) return;
  _auxDelegatedContainers.add(containerEl);

  containerEl.addEventListener("click", (ev) => {
    const target = ev && ev.target;
    if (!target || typeof target.closest !== "function") return;
    if (target.closest("#csg-mobile-aux-header")) return;
    const h = _auxHandlerMap.get(containerEl) || {};

    const closeTabBtn = target.closest("[data-tab-close-id]");
    if (closeTabBtn) {
      if (typeof ev.stopPropagation === "function") ev.stopPropagation();
      const tabId = closeTabBtn.getAttribute("data-tab-close-id") || "";
      if (typeof h.onTabClose === "function") h.onTabClose(tabId, ev);
      return;
    }

    const tabBtn = target.closest("[data-tab-id]");
    if (tabBtn) {
      const tabId = tabBtn.getAttribute("data-tab-id") || "";
      if (typeof h.onTabSelect === "function") h.onTabSelect(tabId, ev);
      return;
    }

    const reviewCloseBtn = target.closest('[data-review-close="true"]');
    if (reviewCloseBtn) {
      if (typeof h.onReviewClose === "function") h.onReviewClose(ev);
      return;
    }

    const groupToggleBtn = target.closest("[data-review-group-toggle]");
    if (groupToggleBtn) {
      const key = groupToggleBtn.getAttribute("data-review-group-toggle") || "";
      if (typeof h.onGroupToggle === "function") h.onGroupToggle(key, ev);
      return;
    }

    const fileToggleBtn = target.closest("[data-diff-accordion-toggle]");
    if (fileToggleBtn) {
      const pathStr = fileToggleBtn.getAttribute("data-diff-accordion-toggle") || "";
      if (typeof h.onFileToggle === "function") h.onFileToggle(pathStr, ev);
      return;
    }

    const jumpBtn = target.closest("[data-diff-jump]");
    if (jumpBtn) {
      const pathStr = jumpBtn.getAttribute("data-diff-jump") || "";
      if (typeof h.onFileJump === "function") h.onFileJump(pathStr, ev);
    }
  });
}

/**
 * Mount the Aux tab strip (and optional Review pane) with thin A/B switching.
 * Always keeps mobile sticky #csg-mobile-aux-header intact and preserves
 * delegated tab-switch and close handlers in both "js" and "custom" modes.
 */
export function mountAuxSurface(containerEl, state = {}, options = {}) {
  const doc = options?.doc || (typeof document !== "undefined" ? document : null);
  if (!containerEl || !doc) return { mode: "js", mounted: false, reason: "no-container" };

  const mobileHeader = getMobileAuxHeaderNode(containerEl);
  const targetEl = ensureAuxContentSlot(containerEl, doc);

  bindAuxDelegatedEvents(containerEl, {
    onTabSelect: options.onTabSelect,
    onTabClose: options.onTabClose,
    onReviewClose: options.onReviewClose,
    onGroupToggle: options.onGroupToggle,
    onFileToggle: options.onFileToggle,
    onFileJump: options.onFileJump
  });

  const useCustom = shouldUseCustomAux();
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  const surfaceId = Number(
    options.surfaceId ?? (typeof window !== "undefined" ? window.CSG_AUX_SURFACE_ID : undefined) ?? AUX_SURFACE_ID
  );

  if (useCustom && applier && typeof applier.mountSurface === "function" && surfaceId > 0) {
    const promise = Promise.resolve(
      applier.mountSurface(surfaceId, targetEl, {
        bindEvents: options.bindEvents !== false,
        instance: options.instance,
        wasmUrl: options.wasmUrl
      })
    )
      .then((res) => {
        if (res && res.patchLen === 0) {
          clearElement(targetEl);
          targetEl.appendChild(renderAuxTabStripDom(state, doc));
          if (options.includeReview) {
            targetEl.appendChild(renderReviewPaneDom(state, doc));
          }
          return { surfaceId, fallback: true };
        }
        return res;
      })
      .catch(() => {
        clearElement(targetEl);
        targetEl.appendChild(renderAuxTabStripDom(state, doc));
        if (options.includeReview) {
          targetEl.appendChild(renderReviewPaneDom(state, doc));
        }
        return { surfaceId, fallback: true };
      });
    return {
      mode: "custom",
      mounted: true,
      surfaceId,
      preservedMobileHeader: Boolean(mobileHeader),
      targetEl,
      promise
    };
  }

  clearElement(targetEl);
  targetEl.appendChild(renderAuxTabStripDom(state, doc));
  if (options.includeReview) {
    targetEl.appendChild(renderReviewPaneDom(state, doc));
  }
  return {
    mode: useCustom ? "custom-fallback" : "js",
    mounted: true,
    preservedMobileHeader: Boolean(mobileHeader),
    targetEl
  };
}

if (typeof window !== "undefined") {
  window.CSGAuxTabs = Object.freeze({
    AUX_SURFACE_ID,
    VERBATIM_CLASSES,
    shouldUseCustomAux,
    resolveAuxMode,
    buildAuxTabStripTree,
    renderAuxTabStripHtml,
    renderAuxTabStripDom,
    renderAuxTabStrip,
    buildReviewPaneTree,
    renderReviewPaneHtml,
    renderReviewPaneDom,
    renderReviewPane,
    renderExtractedAuxAndReview,
    mountAuxSurface
  });
}
