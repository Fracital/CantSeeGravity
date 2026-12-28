/*
 * Verbatim Antigravity 2.43.1 extracted components:
 *   1. Right-sidepane tab strip (#aux-side-panel / [data-side-panel-strip="true"])
 *      Source: parity/dom/live_rip/aux_panel.html and main.js (pGb, yGe, AGe).
 *   2. Review Changes pane (Uncommitted header, collapsible groups, file rows,
 *      basename + RTL dirname, +N/-N diff stats, file diff accordions).
 *      Source: parity/reverse/bundles/main.js (NOd, MOd, SOd, IOd, FOd, Dzd, nGb, gOd, vOd, KKd).
 *
 * Pure state-driven renderers: plain JS, zero frameworks, zero innerHTML.
 * Plain ASCII punctuation only.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

const ICON_PATHS = Object.freeze({
  close: "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z",
  file: "M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z",
  chevron_right: "M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z",
  keep: "M640-760v280l68 68q6 6 9 13.5t3 15.5v23q0 17-11.5 28.5T680-320H520v234q0 17-11.5 28.5T480-46q-17 0-28.5-11.5T440-86v-234H280q-17 0-28.5-11.5T240-360v-23q0-8 3-15.5t9-13.5l68-68v-280h-40q-17 0-28.5-11.5T240-800q0-17 11.5-28.5T280-840h400q17 0 28.5 11.5T720-800q0 17-11.5 28.5T680-760h-40Z",
  review: "M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM200-212.31q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38ZM310-330h340v-60H310v60Zm0-120h340v-60H310v60Zm0-120h200v-60H310v60Z",
  terminal: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-640H160v387.69q0,5.39 3.46,8.85t8.85,3.46ZM277.69-310l120-120-120-120-42.15,42.15L313.38-430l-77.84,77.85L277.69-310ZM480-310h200v-60H480v60Z",
  tab: "M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Z"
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
  const pathD = ICON_PATHS[name] || ICON_PATHS.tab;
  const attrs = {
    xmlns: SVG_NS,
    width: String(size),
    height: String(size),
    viewBox: "0 -960 960 960",
    fill: "currentColor",
    "aria-hidden": "true"
  };
  if (className) attrs.class = className;
  return vnode("svg", attrs, [vnode("path", { d: pathD }, [], true)], true);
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
  if (icon === "file" || icon === "fileview") return "file";
  return "tab";
}

/**
 * Build verbatim Antigravity 2.43.1 right-sidepane tab strip virtual tree.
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
 * Build verbatim Antigravity 2.43.1 Review pane virtual tree.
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
