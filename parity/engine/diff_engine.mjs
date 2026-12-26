#!/usr/bin/env node
/**
 * parity/engine/diff_engine.mjs
 *
 * Automated DOM + computed-style + geometry parity diff engine comparing
 * captured Antigravity (ref) and CantSeeGravity (live) state snapshots.
 *
 * Exports:
 *   - diffStateSnapshots(refSnap, liveSnap, opts?)
 *   - diffAllStates(opts?)
 *   - formatSummaryMarkdown(report)
 *   - inferOwner(stateName, el)
 *
 * CLI:
 *   node parity/engine/diff_engine.mjs --run [--states s1,s2] [--ref-url ...] [--live-url ...] [--chat ...]
 *   node parity/engine/diff_engine.mjs --diff-only [--states s1,s2] [--snapshots-dir ...]
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_SNAPSHOTS_DIR = path.join(__dirname, "snapshots");
export const DEFAULT_REPORT_JSON = path.join(__dirname, "latest_report.json");
export const DEFAULT_SUMMARY_MD = path.join(__dirname, "latest_summary.md");
export const DEFAULT_REF_URL = "http://127.0.0.1:36279";
export const DEFAULT_LIVE_URL = "https://cantseegravity.int.eli.gift/";
export const DEFAULT_CHAT_ID = "c83b9aa3-e36d-495d-989c-24b829f94229";
export const MIN_CAPTURE_ELEMENTS = 20;

export const ALL_VIEW_STATES = Object.freeze([
  "home",
  "chat_thread",
  "chat_narrow",
  "sidebar",
  "browser_tabstrip",
  "plugins_marketplace",
  "plugins_installed",
  "automations",
  "settings_general",
  "settings_appearance",
  "settings_usage",
  "aux_panel_launcher",
  "aux_panel_files",
  "aux_panel_review",
  "aux_panel_terminal",
  "overview_card",
  "search_palette",
  "profile_dropdown",
  "logo_dropdown",
  "titlebar_more_menu",
  "tabstrip_context_menu",
  "dot_hover_preview",
]);

export const SEVERITY_ORDER = Object.freeze({
  P0_MISSING: 0,
  P0_INVENTED: 1,
  P1_GEOMETRY: 2,
  P1_COLOR: 3,
  P1_TYPOGRAPHY: 4,
  P2_SPACING: 5,
  P2_BORDER: 6,
  P2_INTERACTION: 7,
});

export const SEVERITY_WEIGHT = Object.freeze({
  P0_MISSING: 12,
  P0_INVENTED: 10,
  P1_GEOMETRY: 5,
  P1_COLOR: 4,
  P1_TYPOGRAPHY: 4,
  P2_SPACING: 2,
  P2_BORDER: 2,
  P2_INTERACTION: 3,
});

const COLOR_PROPS = [
  "color",
  "backgroundColor",
  "backgroundImage",
  "borderTopColor",
  "borderRightColor",
  "borderBottomColor",
  "borderLeftColor",
  "outlineColor",
];

const TYPOGRAPHY_PROPS = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
];

const SPACING_PROPS = [
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "marginTop",
  "marginRight",
  "marginBottom",
  "marginLeft",
  "gap",
  "rowGap",
  "columnGap",
];

const BORDER_PROPS = [
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "borderTopStyle",
  "borderRightStyle",
  "borderBottomStyle",
  "borderLeftStyle",
  "borderRadius",
  "boxShadow",
  "outlineWidth",
  "outlineStyle",
  "backdropFilter",
];

const INTERACTION_PROPS = [
  "display",
  "flexDirection",
  "alignItems",
  "justifyContent",
  "position",
  "zIndex",
  "opacity",
  "visibility",
  "pointerEvents",
  "overflowX",
  "overflowY",
];

const ALL_STYLE_GROUPS = [
  { kind: "P1_COLOR", props: COLOR_PROPS },
  { kind: "P1_TYPOGRAPHY", props: TYPOGRAPHY_PROPS },
  { kind: "P2_SPACING", props: SPACING_PROPS },
  { kind: "P2_BORDER", props: BORDER_PROPS },
  { kind: "P2_INTERACTION", props: INTERACTION_PROPS },
];

/**
 * Normalize an element record from dom_probe.mjs (handles slight schema variations).
 */
function normalizeElement(raw, idx) {
  if (!raw || typeof raw !== "object") return null;
  const tag = String(raw.tag || raw.tagName || "").toLowerCase();
  const id = raw.id ? String(raw.id) : "";
  const dataTestId = String(raw.dataTestId ?? raw.data_testid ?? raw.testid ?? "");
  const role = raw.role ? String(raw.role) : "";
  const ariaLabel = String(raw.ariaLabel ?? raw.aria_label ?? "");
  const classes = Array.isArray(raw.classes)
    ? raw.classes.map(String)
    : typeof raw.className === "string"
      ? raw.className.trim().split(/\s+/).filter(Boolean)
      : [];
  const selector = String(raw.selector || raw.cssPath || raw.path || `${tag}:nth-of-type(${idx + 1})`);
  const text = raw.text != null ? String(raw.text).trim() : "";
  const r = raw.rect || raw.viewportRect || {};
  const x = numOrNull(r.x ?? r.left);
  const y = numOrNull(r.y ?? r.top);
  const w = numOrNull(r.w ?? r.width);
  const h = numOrNull(r.h ?? r.height);
  const styles = raw.styles || raw.computedStyles || raw.computed || {};
  return {
    idx,
    tag,
    id,
    dataTestId,
    role,
    ariaLabel,
    classes,
    selector,
    text,
    outerHtmlHash: raw.outerHtmlHash || "",
    outerHtmlSnippet: raw.outerHtmlSnippet || "",
    rect: { x, y, w, h },
    pageRect: raw.pageRect || null,
    styles,
  };
}

function numOrNull(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/**
 * Extract elements array from a snapshot object.
 */
function getSnapshotElements(snap) {
  if (!snap || typeof snap !== "object") return [];
  const list = snap.elements || snap.nodes || snap.tree || (Array.isArray(snap) ? snap : []);
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const norm = normalizeElement(list[i], i);
    if (norm && norm.tag) out.push(norm);
  }
  return out;
}

/**
 * Infer owning swarm worker for a given state and element.
 */
export function inferOwner(stateName, el) {
  const s = String(stateName || "").toLowerCase();
  const hay = [
    el?.dataTestId || "",
    el?.id || "",
    el?.ariaLabel || "",
    el?.selector || "",
    (el?.classes || []).join(" "),
  ]
    .join(" ")
    .toLowerCase();

  if (
    s.startsWith("settings") ||
    hay.includes("settings") ||
    hay.includes("theme-preset") ||
    hay.includes("usage-") ||
    hay.includes("sync-modal")
  ) {
    return "@ui-settings";
  }
  if (
    s.includes("menu") ||
    s.includes("dropdown") ||
    s === "search_palette" ||
    hay.includes("menu") ||
    hay.includes("popover") ||
    hay.includes("dropdown") ||
    hay.includes("context-menu") ||
    hay.includes("command-palette") ||
    (el?.role && (el.role === "menu" || el.role === "menuitem"))
  ) {
    return "@ui-menus";
  }
  if (
    s === "browser_tabstrip" ||
    hay.includes("tabstrip") ||
    hay.includes("agy-tab") ||
    hay.includes("titlebar") ||
    hay.includes("window-control") ||
    hay.includes("open-editor") ||
    hay.includes("app-logo")
  ) {
    return "@ui-chrome";
  }
  if (
    s === "sidebar" ||
    hay.includes("sidebar") ||
    hay.includes("project-row") ||
    hay.includes("conversation-row") ||
    hay.includes("new-conversation") ||
    hay.includes("account-footer")
  ) {
    return "@ui-sidebar";
  }
  if (
    s === "chat_thread" ||
    s === "chat_narrow" ||
    s === "dot_hover_preview" ||
    hay.includes("chat") ||
    hay.includes("message") ||
    hay.includes("worked-for") ||
    hay.includes("user-input-step") ||
    hay.includes("conversation-navigator") ||
    hay.includes("sticker") ||
    hay.includes("tool-call") ||
    hay.includes("markdown")
  ) {
    return "@chat-runtime";
  }
  return "@ui-shell";
}

/**
 * Normalize CSS values for semantic comparison (avoiding false positives on
 * whitespace, quote style, 0px vs 0, rgba alpha formatting, etc.).
 */
function normalizeCssValue(prop, rawVal) {
  if (rawVal == null) return "";
  let v = String(rawVal).trim();
  if (!v) return "";

  if (prop === "fontFamily") {
    return v
      .split(",")
      .map((f) => f.trim().replace(/^["']|["']$/g, "").toLowerCase())
      .filter(Boolean)
      .join(", ");
  }

  if (COLOR_PROPS.includes(prop)) {
    return normalizeColor(v);
  }

  if (prop === "fontWeight") {
    if (v === "normal") return "400";
    if (v === "bold") return "700";
    return v;
  }

  if (prop === "zIndex" && v === "auto") return "auto";
  if (prop === "opacity") {
    const n = Number(v);
    return Number.isFinite(n) ? String(Math.round(n * 1000) / 1000) : v;
  }

  // Normalize numeric px values like 0px -> 0px, 12.00px -> 12px
  v = v.replace(/\b(-?\d+(?:\.\d+)?)px\b/g, (_, num) => {
    const n = Math.round(Number(num) * 100) / 100;
    return `${n}px`;
  });
  return v.replace(/\s+/g, " ");
}

function normalizeColor(v) {
  const s = v.trim().toLowerCase();
  if (s === "transparent" || s === "rgba(0, 0, 0, 0)" || s === "rgba(0,0,0,0)") {
    return "rgba(0, 0, 0, 0)";
  }
  const rgba = s.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/);
  if (rgba) {
    const r = Math.round(Number(rgba[1]));
    const g = Math.round(Number(rgba[2]));
    const b = Math.round(Number(rgba[3]));
    const a = rgba[4] !== undefined ? Math.round(Number(rgba[4]) * 1000) / 1000 : 1;
    if (a === 0) return "rgba(0, 0, 0, 0)";
    return a === 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`;
  }
  const hex = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgb(${r}, ${g}, ${b})`;
  }
  return s.replace(/\s+/g, " ");
}

function parsePxNumber(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const m = String(v || "").trim().match(/^(-?\d+(?:\.\d+)?)px$/);
  return m ? Number(m[1]) : null;
}

function isZeroPx(v) {
  const n = parsePxNumber(v);
  return n !== null && Math.abs(n) < 0.01;
}

function styleValuesEqual(prop, refRaw, liveRaw, pxTol = 0.5) {
  const refV = normalizeCssValue(prop, refRaw);
  const liveV = normalizeCssValue(prop, liveRaw);
  if (refV === liveV) return true;

  // Treat "none" and "0px" border/outline widths or box-shadow "none" cleanly
  if (prop.endsWith("Color")) {
    // Ignore color diffs when border/outline style is none or width is 0px on both sides
    return false;
  }

  const refPx = parsePxNumber(refV);
  const livePx = parsePxNumber(liveV);
  if (refPx !== null && livePx !== null) {
    return Math.abs(refPx - livePx) <= pxTol;
  }

  if (prop === "opacity") {
    const a = Number(refV);
    const b = Number(liveV);
    if (Number.isFinite(a) && Number.isFinite(b)) {
      return Math.abs(a - b) <= 0.02;
    }
  }

  return false;
}

export const EPHEMERAL_REACT_ID_RE = /^(:r[0-9a-z]+:|base-ui-:r[0-9a-z]+:)$/i;

export function isEphemeralReactId(id) {
  return typeof id === "string" && EPHEMERAL_REACT_ID_RE.test(id.trim());
}

function stableId(el) {
  if (!el || !el.id) return "";
  return isEphemeralReactId(el.id) ? "" : el.id;
}

/**
 * Strip nth-of-type / dynamic hash classes and ephemeral React IDs to form a
 * structural fallback key.
 */
function structuralKey(el) {
  const normPath = el.selector
    .replace(/\[data-testid="[^"]+"\]/g, "")
    .replace(/#(?:base-ui-)?:r[0-9a-z]+:/gi, "")
    .replace(/#(?:base-ui-)?\\:r[0-9a-z]+\\:/gi, "")
    .replace(/\s+/g, " ")
    .trim();
  return `${el.tag}|${normPath}`;
}

/**
 * Multi-tier deterministic element matcher:
 *   Tier 1: data-testid (exact, disambiguated by occurrence index)
 *   Tier 2: id (exact)
 *   Tier 3: role + ariaLabel (both non-empty, disambiguated by occurrence index)
 *   Tier 4: structural selector path + tag
 */
function matchElements(refEls, liveEls) {
  const matched = [];
  const usedRef = new Set();
  const usedLive = new Set();

  function runTier(tierName, keyFn) {
    const refBuckets = new Map();
    const liveBuckets = new Map();

    for (let i = 0; i < refEls.length; i++) {
      if (usedRef.has(i)) continue;
      const k = keyFn(refEls[i]);
      if (!k) continue;
      if (!refBuckets.has(k)) refBuckets.set(k, []);
      refBuckets.get(k).push(i);
    }
    for (let j = 0; j < liveEls.length; j++) {
      if (usedLive.has(j)) continue;
      const k = keyFn(liveEls[j]);
      if (!k) continue;
      if (!liveBuckets.has(k)) liveBuckets.set(k, []);
      liveBuckets.get(k).push(j);
    }

    for (const [k, rIndices] of refBuckets.entries()) {
      const lIndices = liveBuckets.get(k);
      if (!lIndices || lIndices.length === 0) continue;
      const count = Math.min(rIndices.length, lIndices.length);
      for (let m = 0; m < count; m++) {
        const ri = rIndices[m];
        const li = lIndices[m];
        usedRef.add(ri);
        usedLive.add(li);
        matched.push({
          matchTier: tierName,
          matchKey: k,
          ref: refEls[ri],
          live: liveEls[li],
        });
      }
    }
  }

  runTier("data-testid", (el) => (el.dataTestId ? `testid:${el.dataTestId}` : ""));
  runTier("id", (el) => {
    const sid = stableId(el);
    return sid ? `id:${sid}` : "";
  });
  runTier("role+ariaLabel", (el) =>
    el.role && el.ariaLabel ? `role:${el.role}|aria:${el.ariaLabel}` : ""
  );
  runTier("ariaLabel+tag", (el) =>
    el.ariaLabel ? `tag:${el.tag}|aria:${el.ariaLabel}` : ""
  );
  runTier("structural", (el) => structuralKey(el));

  const missing = [];
  for (let i = 0; i < refEls.length; i++) {
    if (!usedRef.has(i)) missing.push(refEls[i]);
  }
  const invented = [];
  for (let j = 0; j < liveEls.length; j++) {
    if (!usedLive.has(j)) invented.push(liveEls[j]);
  }

  return { matched, missing, invented };
}

function elementDescriptor(el) {
  if (!el) return "";
  if (el.dataTestId) return `[data-testid="${el.dataTestId}"]`;
  const sid = stableId(el);
  if (sid) return `#${sid}`;
  if (el.role && el.ariaLabel) return `${el.tag}[role="${el.role}"][aria-label="${el.ariaLabel}"]`;
  if (el.ariaLabel) return `${el.tag}[aria-label="${el.ariaLabel}"]`;
  return el.selector
    .replace(/#(?:base-ui-)?:r[0-9a-z]+:/gi, "")
    .replace(/#(?:base-ui-)?\\:r[0-9a-z]+\\:/gi, "");
}

/**
 * Check whether a snapshot pair represents an incomplete capture.
 * Returns null if complete, or a structured reason object if incomplete.
 */
export function checkIncompleteCapture(refSnap, liveSnap, minElements = MIN_CAPTURE_ELEMENTS) {
  const refEls = getSnapshotElements(refSnap);
  const liveEls = getSnapshotElements(liveSnap);
  const reasons = [];
  if (refSnap?.captureComplete === false) {
    reasons.push("ref.captureComplete===false");
  }
  if (liveSnap?.captureComplete === false) {
    reasons.push("live.captureComplete===false");
  }
  if (refEls.length < minElements) {
    reasons.push(`ref.elements(${refEls.length})<${minElements}`);
  }
  if (liveEls.length < minElements) {
    reasons.push(`live.elements(${liveEls.length})<${minElements}`);
  }
  if (reasons.length === 0) return null;
  return {
    refCount: refEls.length,
    liveCount: liveEls.length,
    refCaptureComplete: refSnap?.captureComplete ?? null,
    liveCaptureComplete: liveSnap?.captureComplete ?? null,
    reasons,
  };
}

/**
 * Diff a single state's ref snapshot against its live snapshot.
 */
export function diffStateSnapshots(refSnap, liveSnap, opts = {}) {
  const stateName = opts.state || refSnap?.state || liveSnap?.state || "unknown";
  const geomTol = typeof opts.geometryTolerancePx === "number" ? opts.geometryTolerancePx : 1;
  const stylePxTol = typeof opts.stylePxTolerance === "number" ? opts.stylePxTolerance : 0.5;
  const minElements = typeof opts.minElements === "number" ? opts.minElements : MIN_CAPTURE_ELEMENTS;

  const refEls = getSnapshotElements(refSnap);
  const liveEls = getSnapshotElements(liveSnap);

  if (opts.allowIncomplete !== true) {
    const incomplete = checkIncompleteCapture(refSnap, liveSnap, minElements);
    if (incomplete) {
      const zeroCounts = {};
      for (const k of Object.keys(SEVERITY_ORDER)) zeroCounts[k] = 0;
      return {
        state: stateName,
        status: "INCOMPLETE_CAPTURE",
        incompleteReason: incomplete.reasons.join("; "),
        refCount: refEls.length,
        liveCount: liveEls.length,
        matchedCount: 0,
        missingCount: 0,
        inventedCount: 0,
        discrepancyCount: 0,
        score: null,
        countsBySeverity: zeroCounts,
        countsByOwner: {},
        discrepancies: [],
        matchedElements: [],
      };
    }
  }

  const { matched, missing, invented } = matchElements(refEls, liveEls);

  const discrepancies = [];

  for (const el of missing) {
    discrepancies.push({
      state: stateName,
      severity: "P0_MISSING",
      owner: inferOwner(stateName, el),
      element: elementDescriptor(el),
      selector: el.selector,
      dataTestId: el.dataTestId || null,
      id: el.id || null,
      tag: el.tag,
      property: "element",
      ref: {
        tag: el.tag,
        text: el.text.slice(0, 80),
        rect: el.rect,
      },
      live: null,
      delta: null,
    });
  }

  for (const el of invented) {
    discrepancies.push({
      state: stateName,
      severity: "P0_INVENTED",
      owner: inferOwner(stateName, el),
      element: elementDescriptor(el),
      selector: el.selector,
      dataTestId: el.dataTestId || null,
      id: el.id || null,
      tag: el.tag,
      property: "element",
      ref: null,
      live: {
        tag: el.tag,
        text: el.text.slice(0, 80),
        rect: el.rect,
      },
      delta: null,
    });
  }

  const matchedSummaries = [];

  for (const pair of matched) {
    const { ref, live, matchTier, matchKey } = pair;
    const owner = inferOwner(stateName, ref);
    const elemLabel = elementDescriptor(ref);
    let pairIssues = 0;

    // 1. Geometry check (>1px on x, y, w, h)
    for (const axis of ["x", "y", "w", "h"]) {
      const rv = ref.rect[axis];
      const lv = live.rect[axis];
      if (rv === null || lv === null) continue;
      const delta = Math.round((lv - rv) * 100) / 100;
      if (Math.abs(delta) > geomTol) {
        pairIssues++;
        discrepancies.push({
          state: stateName,
          severity: "P1_GEOMETRY",
          owner,
          element: elemLabel,
          selector: ref.selector,
          liveSelector: live.selector,
          matchTier,
          dataTestId: ref.dataTestId || null,
          id: ref.id || null,
          tag: ref.tag,
          property: `rect.${axis}`,
          ref: rv,
          live: lv,
          delta,
        });
      }
    }

    // 2. Computed style checks across all 38 properties
    const rStyles = ref.styles || {};
    const lStyles = live.styles || {};

    for (const group of ALL_STYLE_GROUPS) {
      for (const prop of group.props) {
        const hasR = Object.prototype.hasOwnProperty.call(rStyles, prop);
        const hasL = Object.prototype.hasOwnProperty.call(lStyles, prop);
        if (!hasR && !hasL) continue;

        // Skip border/outline color diff if both sides have 0px width or style "none"
        if (prop.startsWith("border") && prop.endsWith("Color")) {
          const side = prop.slice(0, -5); // e.g., borderTop
          const rw = rStyles[`${side}Width`];
          const lw = lStyles[`${side}Width`];
          const rs = rStyles[`${side}Style`];
          const ls = lStyles[`${side}Style`];
          if ((isZeroPx(rw) || rs === "none") && (isZeroPx(lw) || ls === "none")) {
            continue;
          }
        }
        if (prop === "outlineColor") {
          if (
            (isZeroPx(rStyles.outlineWidth) || rStyles.outlineStyle === "none") &&
            (isZeroPx(lStyles.outlineWidth) || lStyles.outlineStyle === "none")
          ) {
            continue;
          }
        }

        const rVal = rStyles[prop];
        const lVal = lStyles[prop];
        if (!styleValuesEqual(prop, rVal, lVal, stylePxTol)) {
          pairIssues++;
          const rPx = parsePxNumber(rVal);
          const lPx = parsePxNumber(lVal);
          discrepancies.push({
            state: stateName,
            severity: group.kind,
            owner,
            element: elemLabel,
            selector: ref.selector,
            liveSelector: live.selector,
            matchTier,
            dataTestId: ref.dataTestId || null,
            id: ref.id || null,
            tag: ref.tag,
            property: prop,
            ref: rVal ?? null,
            live: lVal ?? null,
            delta:
              rPx !== null && lPx !== null
                ? Math.round((lPx - rPx) * 100) / 100
                : null,
          });
        }
      }
    }

    matchedSummaries.push({
      element: elemLabel,
      selector: ref.selector,
      liveSelector: live.selector,
      matchTier,
      matchKey,
      owner,
      issueCount: pairIssues,
      refRect: ref.rect,
      liveRect: live.rect,
      refOuterHtmlHash: ref.outerHtmlHash,
      liveOuterHtmlHash: live.outerHtmlHash,
      refOuterHtmlSnippet: ref.outerHtmlSnippet,
      liveOuterHtmlSnippet: live.outerHtmlSnippet,
    });
  }

  discrepancies.sort((a, b) => {
    const sDiff = (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99);
    if (sDiff !== 0) return sDiff;
    if (a.owner !== b.owner) return a.owner.localeCompare(b.owner);
    if (a.element !== b.element) return a.element.localeCompare(b.element);
    return a.property.localeCompare(b.property);
  });

  const countsBySeverity = {};
  for (const k of Object.keys(SEVERITY_ORDER)) countsBySeverity[k] = 0;
  const countsByOwner = {};
  let weightedPenalty = 0;
  for (const d of discrepancies) {
    countsBySeverity[d.severity] = (countsBySeverity[d.severity] || 0) + 1;
    countsByOwner[d.owner] = (countsByOwner[d.owner] || 0) + 1;
    weightedPenalty += SEVERITY_WEIGHT[d.severity] || 1;
  }

  const totalUnits = Math.max(1, refEls.length * 10);
  const score = Math.max(0, Math.round((100 - (weightedPenalty / totalUnits) * 100) * 10) / 10);

  return {
    state: stateName,
    status: "OK",
    refCount: refEls.length,
    liveCount: liveEls.length,
    matchedCount: matched.length,
    missingCount: missing.length,
    inventedCount: invented.length,
    discrepancyCount: discrepancies.length,
    score,
    countsBySeverity,
    countsByOwner,
    discrepancies,
    matchedElements: matchedSummaries,
  };
}

function readJsonIfExists(p) {
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

/**
 * Diff all available (or requested) state snapshots under snapshotsDir/{ref,live}/<state>.json.
 */
export function diffAllStates(opts = {}) {
  const snapshotsDir = opts.snapshotsDir || DEFAULT_SNAPSHOTS_DIR;
  const refDir = path.join(snapshotsDir, "ref");
  const liveDir = path.join(snapshotsDir, "live");

  let states = Array.isArray(opts.states) && opts.states.length > 0 ? opts.states : null;
  if (!states) {
    const discovered = new Set();
    for (const dir of [refDir, liveDir]) {
      if (fs.existsSync(dir)) {
        for (const f of fs.readdirSync(dir)) {
          if (f.endsWith(".json")) discovered.add(f.slice(0, -5));
        }
      }
    }
    states = discovered.size > 0
      ? ALL_VIEW_STATES.filter((s) => discovered.has(s)).concat(
          [...discovered].filter((s) => !ALL_VIEW_STATES.includes(s)).sort()
        )
      : [...ALL_VIEW_STATES];
  }

  const stateReports = [];
  const incompleteStates = [];
  const totalBySeverity = {};
  for (const k of Object.keys(SEVERITY_ORDER)) totalBySeverity[k] = 0;
  const totalByOwner = {};
  let totalDiscrepancies = 0;
  let scoreSum = 0;
  let scoredStates = 0;

  for (const state of states) {
    const refPath = path.join(refDir, `${state}.json`);
    const livePath = path.join(liveDir, `${state}.json`);
    const refSnap = readJsonIfExists(refPath);
    const liveSnap = readJsonIfExists(livePath);

    if (!refSnap && !liveSnap) {
      const zeroSev = {};
      for (const k of Object.keys(SEVERITY_ORDER)) zeroSev[k] = 0;
      stateReports.push({
        state,
        status: "NO_SNAPSHOT",
        refCount: 0,
        liveCount: 0,
        matchedCount: 0,
        missingCount: 0,
        inventedCount: 0,
        discrepancyCount: 0,
        score: null,
        countsBySeverity: zeroSev,
        countsByOwner: {},
        discrepancies: [],
        matchedElements: [],
      });
      continue;
    }

    if (!refSnap || !liveSnap) {
      const zeroSev = {};
      for (const k of Object.keys(SEVERITY_ORDER)) zeroSev[k] = 0;
      const status = !refSnap ? "MISSING_REF" : "MISSING_LIVE";
      const refCount = getSnapshotElements(refSnap).length;
      const liveCount = getSnapshotElements(liveSnap).length;
      incompleteStates.push({
        state,
        status,
        reason: !refSnap ? "missing ref snapshot" : "missing live snapshot",
        refCount,
        liveCount,
      });
      stateReports.push({
        state,
        status,
        incompleteReason: !refSnap ? "missing ref snapshot" : "missing live snapshot",
        refCount,
        liveCount,
        matchedCount: 0,
        missingCount: 0,
        inventedCount: 0,
        discrepancyCount: 0,
        score: null,
        countsBySeverity: zeroSev,
        countsByOwner: {},
        discrepancies: [],
        matchedElements: [],
      });
      continue;
    }

    const res = diffStateSnapshots(refSnap, liveSnap, {
      state,
      geometryTolerancePx: opts.geometryTolerancePx,
      stylePxTolerance: opts.stylePxTolerance,
      minElements: opts.minElements,
      allowIncomplete: opts.allowIncomplete,
    });
    stateReports.push(res);

    if (res.status === "INCOMPLETE_CAPTURE") {
      incompleteStates.push({
        state,
        status: res.status,
        reason: res.incompleteReason || "incomplete capture",
        refCount: res.refCount,
        liveCount: res.liveCount,
      });
      continue;
    }

    totalDiscrepancies += res.discrepancyCount;
    for (const [k, v] of Object.entries(res.countsBySeverity)) {
      totalBySeverity[k] = (totalBySeverity[k] || 0) + v;
    }
    for (const [k, v] of Object.entries(res.countsByOwner)) {
      totalByOwner[k] = (totalByOwner[k] || 0) + v;
    }
    if (typeof res.score === "number") {
      scoreSum += res.score;
      scoredStates++;
    }
  }

  const overallScore =
    scoredStates > 0 ? Math.round((scoreSum / scoredStates) * 10) / 10 : null;
  const totalStates = stateReports.length;
  const evaluatedCount = scoredStates;
  const coverageRatio =
    totalStates > 0 ? Math.round((evaluatedCount / totalStates) * 1000) / 1000 : 0;

  const report = {
    generatedAt: new Date().toISOString(),
    snapshotsDir,
    stateCount: totalStates,
    totalStates,
    scoredStates,
    evaluatedCount,
    coverageRatio,
    incompleteCount: incompleteStates.length,
    incompleteStates,
    allIncomplete: evaluatedCount === 0,
    overallScore,
    totalDiscrepancies,
    countsBySeverity: totalBySeverity,
    countsByOwner: totalByOwner,
    states: stateReports,
  };

  if (opts.writeReport !== false) {
    const reportPath = opts.reportPath || DEFAULT_REPORT_JSON;
    const summaryPath = opts.summaryPath || DEFAULT_SUMMARY_MD;
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8");
    fs.writeFileSync(summaryPath, formatSummaryMarkdown(report), "utf8");
  }

  return report;
}

/**
 * Render a concise, plain-ASCII markdown summary from a diffAllStates() report.
 */
export function formatSummaryMarkdown(report) {
  const lines = [];
  lines.push("# Parity Engine Diff Summary");
  lines.push("");
  lines.push(`- Generated: ${report.generatedAt}`);
  lines.push(`- States evaluated: ${report.evaluatedCount ?? report.scoredStates}/${report.totalStates ?? report.stateCount} (coverageRatio: ${report.coverageRatio ?? 0})`);
  lines.push(`- Incomplete captures: ${report.incompleteCount || 0}`);
  lines.push(`- Overall score: ${report.overallScore !== null ? `${report.overallScore}%` : "N/A"}`);
  lines.push(`- Total discrepancies: ${report.totalDiscrepancies}`);
  lines.push("");

  if (Array.isArray(report.incompleteStates) && report.incompleteStates.length > 0) {
    lines.push("## Incomplete Captures (Excluded from Score)");
    lines.push("");
    lines.push("| State | Status | Ref | Live | Reason |");
    lines.push("| --- | --- | ---: | ---: | --- |");
    for (const inc of report.incompleteStates) {
      lines.push(
        `| ${inc.state} | ${inc.status} | ${inc.refCount} | ${inc.liveCount} | \`${escapeMd(inc.reason || "")}\` |`
      );
    }
    lines.push("");
  }

  lines.push("## Discrepancies by Severity");
  lines.push("");
  lines.push("| Severity | Count |");
  lines.push("| --- | ---: |");
  for (const sev of Object.keys(SEVERITY_ORDER)) {
    lines.push(`| ${sev} | ${report.countsBySeverity[sev] || 0} |`);
  }
  lines.push("");

  lines.push("## Discrepancies by Owner");
  lines.push("");
  lines.push("| Owner | Count |");
  lines.push("| --- | ---: |");
  const owners = Object.entries(report.countsByOwner || {}).sort((a, b) => b[1] - a[1]);
  if (owners.length === 0) {
    lines.push("| (none) | 0 |");
  } else {
    for (const [owner, cnt] of owners) {
      lines.push(`| ${owner} | ${cnt} |`);
    }
  }
  lines.push("");

  lines.push("## Per-State Breakdown");
  lines.push("");
  lines.push("| State | Status | Score | Ref | Live | Matched | Missing | Invented | Issues |");
  lines.push("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
  for (const s of report.states) {
    const sc = s.score !== null ? `${s.score}%` : "-";
    lines.push(
      `| ${s.state} | ${s.status} | ${sc} | ${s.refCount} | ${s.liveCount} | ${s.matchedCount} | ${s.missingCount} | ${s.inventedCount} | ${s.discrepancyCount} |`
    );
  }
  lines.push("");

  const top = [];
  for (const s of report.states) {
    for (const d of s.discrepancies) {
      top.push(d);
    }
  }
  top.sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 99) - (SEVERITY_ORDER[b.severity] ?? 99));

  if (top.length > 0) {
    lines.push("## Top Discrepancies (first 50)");
    lines.push("");
    lines.push("| Severity | Owner | State | Element | Property | Ref | Live | Delta |");
    lines.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
    for (const d of top.slice(0, 50)) {
      const refStr = formatCell(d.ref);
      const liveStr = formatCell(d.live);
      const deltaStr = d.delta !== null && d.delta !== undefined ? String(d.delta) : "-";
      lines.push(
        `| ${d.severity} | ${d.owner} | ${d.state} | \`${escapeMd(d.element)}\` | \`${d.property}\` | ${refStr} | ${liveStr} | ${deltaStr} |`
      );
    }
    lines.push("");
  }

  return lines.join("\n");
}

function formatCell(v) {
  if (v === null || v === undefined) return "-";
  if (typeof v === "object") return `\`${escapeMd(JSON.stringify(v)).slice(0, 60)}\``;
  return `\`${escapeMd(String(v)).slice(0, 60)}\``;
}

function escapeMd(s) {
  return String(s).replace(/\|/g, "\\|").replace(/\n/g, " ");
}

function parseCliArgs(argv) {
  const args = {
    run: false,
    diffOnly: false,
    states: null,
    refUrl: DEFAULT_REF_URL,
    liveUrl: DEFAULT_LIVE_URL,
    chatId: DEFAULT_CHAT_ID,
    snapshotsDir: DEFAULT_SNAPSHOTS_DIR,
    reportPath: DEFAULT_REPORT_JSON,
    summaryPath: DEFAULT_SUMMARY_MD,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--run") args.run = true;
    else if (a === "--diff-only") args.diffOnly = true;
    else if (a === "--states" && argv[i + 1]) {
      args.states = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
    } else if (a === "--ref-url" && argv[i + 1]) args.refUrl = argv[++i];
    else if (a === "--live-url" && argv[i + 1]) args.liveUrl = argv[++i];
    else if (a === "--chat" && argv[i + 1]) args.chatId = argv[++i];
    else if (a === "--snapshots-dir" && argv[i + 1]) args.snapshotsDir = argv[++i];
    else if (a === "--report" && argv[i + 1]) args.reportPath = argv[++i];
    else if (a === "--summary" && argv[i + 1]) args.summaryPath = argv[++i];
  }
  return args;
}

async function main() {
  const args = parseCliArgs(process.argv.slice(2));
  if (!args.run && !args.diffOnly) {
    console.log(
      "Usage: node parity/engine/diff_engine.mjs --run [--states s1,s2] [--ref-url URL] [--live-url URL] [--chat ID]\n" +
      "       node parity/engine/diff_engine.mjs --diff-only [--states s1,s2] [--snapshots-dir DIR]"
    );
    process.exit(0);
  }

  if (args.run) {
    const viewStatesPath = path.join(__dirname, "view_states.mjs");
    if (!fs.existsSync(viewStatesPath)) {
      console.error(`[diff_engine] Missing ${viewStatesPath}; cannot capture live snapshots. Use --diff-only for existing snapshots.`);
      process.exit(1);
    }
    const mod = await import(pathToFileURL(viewStatesPath).href);
    const captureAllStates = mod.captureAllStates;
    if (typeof captureAllStates !== "function") {
      console.error("[diff_engine] view_states.mjs does not export captureAllStates()");
      process.exit(1);
    }
    const statesToRun = args.states || ALL_VIEW_STATES;
    await captureAllStates({
      target: "ref",
      url: args.refUrl,
      chatId: args.chatId,
      states: statesToRun,
      snapshotsDir: args.snapshotsDir,
    });
    await captureAllStates({
      target: "live",
      url: args.liveUrl,
      chatId: args.chatId,
      states: statesToRun,
      snapshotsDir: args.snapshotsDir,
    });
  }

  const report = diffAllStates({
    states: args.states,
    snapshotsDir: args.snapshotsDir,
    reportPath: args.reportPath,
    summaryPath: args.summaryPath,
    writeReport: true,
  });

  console.log(
    `[diff_engine] states=${report.evaluatedCount}/${report.totalStates} coverage=${report.coverageRatio} incomplete=${report.incompleteCount} score=${report.overallScore ?? "N/A"}% discrepancies=${report.totalDiscrepancies} ` +
    `P0_MISSING=${report.countsBySeverity.P0_MISSING} P0_INVENTED=${report.countsBySeverity.P0_INVENTED} ` +
    `P1_GEOMETRY=${report.countsBySeverity.P1_GEOMETRY} P1_COLOR=${report.countsBySeverity.P1_COLOR} P1_TYPOGRAPHY=${report.countsBySeverity.P1_TYPOGRAPHY} ` +
    `P2_SPACING=${report.countsBySeverity.P2_SPACING} P2_BORDER=${report.countsBySeverity.P2_BORDER} P2_INTERACTION=${report.countsBySeverity.P2_INTERACTION}`
  );
  console.log(`[diff_engine] wrote ${args.reportPath} and ${args.summaryPath}`);

  if (report.allIncomplete || report.evaluatedCount === 0) {
    console.error(
      `[diff_engine] FAIL-CLOSED: evaluatedCount=0/${report.totalStates} (coverageRatio=${report.coverageRatio}, incomplete=${report.incompleteCount}; ref/live missing or < ${MIN_CAPTURE_ELEMENTS} elements or captureComplete=false).`
    );
    process.exit(2);
  }
}

const isCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isCli) {
  main().catch((err) => {
    console.error("[diff_engine] fatal:", err);
    process.exit(1);
  });
}
