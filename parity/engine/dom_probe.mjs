/**
 * Parity Engine 1/4: Live DOM + Computed CSS Tree Probe.
 *
 * Exports `extractDomTree(cdp, opts)` and `COMPUTED_CSS_PROPS` (46 concrete
 * camelCase properties covering all 38 requested CSS property groups).
 *
 * Accepts any CDP client implementing either:
 *   - `cdp.evalJson(fnBody)` (as in parity/scripts/dump_live_ag_dom.mjs), OR
 *   - `cdp.send("Runtime.evaluate", { expression, returnByValue, awaitPromise })`.
 *
 * Pure Node.js ESM, plain ASCII, zero npm/npx dependencies.
 */

export const COMPUTED_CSS_PROPS = [
  "color",
  "backgroundColor",
  "backgroundImage",
  "borderTopColor",
  "borderTopWidth",
  "borderTopStyle",
  "borderRightColor",
  "borderRightWidth",
  "borderRightStyle",
  "borderBottomColor",
  "borderBottomWidth",
  "borderBottomStyle",
  "borderLeftColor",
  "borderLeftWidth",
  "borderLeftStyle",
  "borderRadius",
  "boxShadow",
  "outlineColor",
  "outlineWidth",
  "outlineStyle",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "lineHeight",
  "letterSpacing",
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
  "backdropFilter",
];

function buildProbeExpression(opts = {}) {
  const rootSelector = typeof opts.rootSelector === "string" && opts.rootSelector ? opts.rootSelector : "body";
  const maxElements = Number.isFinite(opts.maxElements) && opts.maxElements > 0 ? Math.floor(opts.maxElements) : 2500;
  const maxSnippetLen = Number.isFinite(opts.maxSnippetLen) && opts.maxSnippetLen > 0 ? Math.floor(opts.maxSnippetLen) : 320;
  const maxTextLen = Number.isFinite(opts.maxTextLen) && opts.maxTextLen > 0 ? Math.floor(opts.maxTextLen) : 200;
  const includeHidden = Boolean(opts.includeHidden);

  return `(() => {
    const props = ${JSON.stringify(COMPUTED_CSS_PROPS)};
    const rootSel = ${JSON.stringify(rootSelector)};
    const maxElements = ${maxElements};
    const maxSnippetLen = ${maxSnippetLen};
    const maxTextLen = ${maxTextLen};
    const includeHidden = ${includeHidden};

    const rootEl = document.querySelector(rootSel) || document.body || document.documentElement;
    if (!rootEl) {
      return {
        url: location.href,
        viewport: { width: window.innerWidth, height: window.innerHeight, scrollX: window.scrollX, scrollY: window.scrollY, dpr: window.devicePixelRatio || 1 },
        totalScanned: 0,
        capturedCount: 0,
        truncated: false,
        elements: [],
      };
    }

    function round2(v) {
      return Math.round((Number(v) || 0) * 100) / 100;
    }

    /* Fast deterministic 64-bit FNV-1a hex hash in browser JS (no async crypto needed) */
    function fnv1a64Hex(str) {
      let h1 = 0x811c9dc5;
      let h2 = 0x01000193;
      for (let i = 0; i < str.length; i++) {
        const c = str.charCodeAt(i);
        h1 ^= c;
        h1 = Math.imul(h1, 0x01000193) >>> 0;
        h2 ^= (c + i) & 0xffff;
        h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
      }
      return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
    }

    function cssEscapeSafe(val) {
      if (typeof CSS !== "undefined" && typeof CSS.escape === "function") return CSS.escape(val);
      return String(val).replace(/[^a-zA-Z0-9_-]/g, "\\\\$&");
    }

    function canonicalSelector(el) {
      const parts = [];
      let cur = el;
      let depth = 0;
      while (cur && cur.nodeType === 1 && depth < 16) {
        const tag = cur.tagName.toLowerCase();
        if (cur.id) {
          parts.unshift(tag + "#" + cssEscapeSafe(cur.id));
          break;
        }
        const tid = cur.getAttribute("data-testid");
        if (tid) {
          parts.unshift(tag + '[data-testid="' + tid.replace(/"/g, '\\\\"') + '"]');
          if (depth > 0) break;
        } else {
          let nth = 1;
          let sib = cur.previousElementSibling;
          while (sib) {
            if (sib.tagName === cur.tagName) nth++;
            sib = sib.previousElementSibling;
          }
          let hasSameNext = false;
          let nxt = cur.nextElementSibling;
          while (nxt) {
            if (nxt.tagName === cur.tagName) {
              hasSameNext = true;
              break;
            }
            nxt = nxt.nextElementSibling;
          }
          parts.unshift(nth > 1 || hasSameNext ? tag + ":nth-of-type(" + nth + ")" : tag);
        }
        if (cur === document.body || cur === document.documentElement) break;
        cur = cur.parentElement;
        depth++;
      }
      return parts.join(" > ");
    }

    function isVisible(el, rect, cs) {
      if (cs.display === "none" || cs.visibility === "hidden" || cs.visibility === "collapse") return false;
      if (parseFloat(cs.opacity || "1") === 0) return false;
      if (rect.width <= 0 && rect.height <= 0) return false;
      return true;
    }

    function getOwnOrCompactText(el) {
      let own = "";
      for (let n = el.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3 && n.nodeValue) own += n.nodeValue;
      }
      own = own.replace(/\\s+/g, " ").trim();
      if (own) return own.slice(0, maxTextLen);
      const inner = (el.innerText || "").replace(/\\s+/g, " ").trim();
      return inner.slice(0, maxTextLen);
    }

    const sx = window.scrollX || window.pageXOffset || 0;
    const sy = window.scrollY || window.pageYOffset || 0;
    const all = [rootEl, ...rootEl.querySelectorAll("*")];
    const elements = [];
    let truncated = false;

    for (let i = 0; i < all.length; i++) {
      const el = all[i];
      if (!el || el.nodeType !== 1) continue;
      const tag = el.tagName.toLowerCase();
      if (tag === "script" || tag === "style" || tag === "noscript" || tag === "meta" || tag === "link") continue;

      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const vis = isVisible(el, r, cs);
      if (!includeHidden && !vis) continue;

      if (elements.length >= maxElements) {
        truncated = true;
        break;
      }

      const styles = {};
      for (let p = 0; p < props.length; p++) {
        const k = props[p];
        let val = cs[k];
        if (k === "backdropFilter" && (!val || val === "none") && cs.webkitBackdropFilter) {
          val = cs.webkitBackdropFilter;
        }
        styles[k] = val ?? "";
      }

      const rawOuter = typeof el.outerHTML === "string" ? el.outerHTML : "";
      const classes = typeof el.className === "string"
        ? el.className.trim().split(/\\s+/).filter(Boolean)
        : (el.classList ? [...el.classList] : []);

      elements.push({
        tag,
        id: el.id || null,
        dataTestId: el.getAttribute("data-testid") || null,
        role: el.getAttribute("role") || null,
        ariaLabel: el.getAttribute("aria-label") || null,
        classes,
        selector: canonicalSelector(el),
        text: getOwnOrCompactText(el),
        outerHtmlHash: fnv1a64Hex(rawOuter),
        outerHtmlSnippet: rawOuter.slice(0, maxSnippetLen),
        visible: vis,
        rect: {
          x: round2(r.x),
          y: round2(r.y),
          w: round2(r.width),
          h: round2(r.height),
          right: round2(r.right),
          bottom: round2(r.bottom),
        },
        pageRect: {
          pageX: round2(r.x + sx),
          pageY: round2(r.y + sy),
        },
        scrollMetrics: {
          scrollWidth: Math.round(el.scrollWidth || 0),
          scrollHeight: Math.round(el.scrollHeight || 0),
          scrollTop: round2(el.scrollTop || 0),
          scrollLeft: round2(el.scrollLeft || 0),
          clientWidth: Math.round(el.clientWidth || 0),
          clientHeight: Math.round(el.clientHeight || 0),
        },
        styles,
      });
    }

    return {
      url: location.href,
      title: document.title || "",
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        scrollX: round2(sx),
        scrollY: round2(sy),
        dpr: window.devicePixelRatio || 1,
      },
      totalScanned: all.length,
      capturedCount: elements.length,
      truncated,
      stylePropCount: props.length,
      elements,
    };
  })()`;
}

/**
 * Extract the live visible DOM tree and computed styles from a CDP target.
 * @param {object} cdp - CDP client with `send(method, params)` or `evalJson(body)`
 * @param {object} [opts] - { rootSelector, maxElements, maxSnippetLen, maxTextLen, includeHidden }
 * @returns {Promise<object>}
 */
export async function extractDomTree(cdp, opts = {}) {
  if (!cdp) throw new Error("extractDomTree requires a CDP client");
  const expression = buildProbeExpression(opts);
  if (typeof cdp.send === "function") {
    const res = await cdp.send("Runtime.evaluate", {
      expression,
      awaitPromise: false,
      returnByValue: true,
    });
    if (res && res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || JSON.stringify(res.exceptionDetails));
    }
    return res && res.result ? res.result.value : null;
  }
  if (typeof cdp.evalJson === "function") {
    return cdp.evalJson(`return ${expression};`);
  }
  throw new Error("CDP client must expose send() or evalJson()");
}

export default { extractDomTree, COMPUTED_CSS_PROPS };
