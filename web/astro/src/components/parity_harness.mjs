import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../../..");
const DEFAULT_LIVE_RIP_DIR = path.join(REPO_ROOT, "parity", "dom", "live_rip");

const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "param", "source", "track", "wbr",
]);

const SVG_SELF_CLOSING_TAGS = new Set([
  "path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "use", "stop",
]);

const INVENTED_CLASS_PREFIXES = ["csg-", "custom-", "fake-", "mock-"];

const surfaceCache = new Map();

export function resolveLiveRipDir(overrideDir) {
  return overrideDir ? path.resolve(overrideDir) : DEFAULT_LIVE_RIP_DIR;
}

export function decodeHtmlEntities(str) {
  return String(str ?? "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function parseAttributes(attrStr) {
  const attrs = {};
  const attrRe = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = attrRe.exec(attrStr)) !== null) {
    const key = m[1].toLowerCase();
    const val = m[2] !== undefined ? m[2] : (m[3] !== undefined ? m[3] : (m[4] !== undefined ? m[4] : ""));
    attrs[key] = decodeHtmlEntities(val);
  }
  return attrs;
}

export function parseHtmlTree(html) {
  const src = String(html ?? "");
  const root = { tag: "#fragment", attrs: {}, classes: [], testid: null, children: [], text: "" };
  const stack = [root];
  const tokenRe = /<!--[\s\S]*?-->|<\/([a-zA-Z][a-zA-Z0-9:-]*)\s*>|<([a-zA-Z][a-zA-Z0-9:-]*)((?:\s+[^<>]*?)?)\s*(\/?)>|([^<]+)/g;
  let m;
  while ((m = tokenRe.exec(src)) !== null) {
    if (m[0].startsWith("<!--")) {
      continue;
    }
    if (m[1]) {
      const closeTag = m[1].toLowerCase();
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].tag === closeTag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    if (m[2]) {
      const tag = m[2].toLowerCase();
      const attrs = parseAttributes(m[3] || "");
      const selfClosing = m[4] === "/" || VOID_TAGS.has(tag);
      const classes = attrs.class
        ? attrs.class.split(/\s+/).filter(Boolean)
        : [];
      const node = {
        tag,
        attrs,
        classes,
        testid: attrs["data-testid"] || null,
        children: [],
        text: "",
      };
      stack[stack.length - 1].children.push(node);
      if (!selfClosing && !(SVG_SELF_CLOSING_TAGS.has(tag) && m[4] === "/")) {
        stack.push(node);
      }
      continue;
    }
    if (m[5]) {
      const parent = stack[stack.length - 1];
      parent.text += decodeHtmlEntities(m[5]);
    }
  }
  return root;
}

export function collectElements(tree) {
  const out = [];
  function walk(node, pathPrefix, depth) {
    for (const child of node.children) {
      const tagPath = pathPrefix ? `${pathPrefix}>${child.tag}` : child.tag;
      out.push({ node: child, path: tagPath, depth });
      walk(child, tagPath, depth + 1);
    }
  }
  walk(tree, "", 0);
  return out;
}

export function extractTextContent(node) {
  let text = node.text || "";
  for (const child of node.children || []) {
    text += extractTextContent(child);
  }
  return text;
}

export function loadLiveRipSurface(surface, opts = {}) {
  const dir = resolveLiveRipDir(opts.liveRipDir);
  const cacheKey = `${dir}::${surface}`;
  if (!opts.noCache && surfaceCache.has(cacheKey)) {
    return surfaceCache.get(cacheKey);
  }

  const jsonPath = path.join(dir, `${surface}.json`);
  const htmlPath = path.join(dir, `${surface}.html`);
  if (!fs.existsSync(jsonPath)) {
    throw new Error(`Missing live_rip JSON reference: ${jsonPath}`);
  }
  if (!fs.existsSync(htmlPath)) {
    throw new Error(`Missing live_rip HTML reference: ${htmlPath}`);
  }

  const json = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
  const html = fs.readFileSync(htmlPath, "utf8");

  const classSet = new Set();
  const testidSet = new Set();
  const tagSet = new Set();

  if (json && json.testids && typeof json.testids === "object") {
    for (const tid of Object.keys(json.testids)) {
      testidSet.add(tid);
    }
  }
  if (json && Array.isArray(json.items)) {
    for (const item of json.items) {
      const nodes = [];
      if (item && item.root) nodes.push(item.root);
      if (item && Array.isArray(item.nodes)) nodes.push(...item.nodes);
      for (const n of nodes) {
        if (!n || typeof n !== "object") continue;
        if (n.tag) tagSet.add(String(n.tag).toLowerCase());
        if (n.testid) testidSet.add(String(n.testid));
        if (Array.isArray(n.classList)) {
          for (const cls of n.classList) {
            if (cls) classSet.add(String(cls));
          }
        }
      }
    }
  }

  for (const m of html.matchAll(/data-testid="([^"]+)"/g)) {
    testidSet.add(m[1]);
  }
  for (const m of html.matchAll(/\bclass="([^"]+)"/g)) {
    for (const cls of m[1].split(/\s+/)) {
      if (cls) classSet.add(cls);
    }
  }
  for (const m of html.matchAll(/<([a-zA-Z][a-zA-Z0-9:-]*)\b/g)) {
    tagSet.add(m[1].toLowerCase());
  }

  const record = { surface, jsonPath, htmlPath, json, html, classSet, testidSet, tagSet };
  surfaceCache.set(cacheKey, record);
  return record;
}

export function inspectXssSafety(html, rawPayloads = []) {
  const issues = [];
  const tree = parseHtmlTree(html);
  const elements = collectElements(tree);

  for (const { node, path: tagPath } of elements) {
    if (node.tag === "script" || node.tag === "iframe" || node.tag === "object" || node.tag === "embed") {
      issues.push(`Forbidden active tag <${node.tag}> at ${tagPath}`);
    }
    for (const [k, v] of Object.entries(node.attrs)) {
      if (k.startsWith("on")) {
        issues.push(`Forbidden inline event handler ${k} at ${tagPath}`);
      }
      if ((k === "href" || k === "src" || k === "xlink:href") && /^\s*javascript:/i.test(v)) {
        issues.push(`Forbidden javascript: URL in ${k} at ${tagPath}`);
      }
    }
  }

  for (const raw of rawPayloads) {
    if (raw && String(html).includes(raw)) {
      issues.push(`Unescaped XSS payload found verbatim in HTML: ${raw}`);
    }
  }

  return issues;
}

export function assertParity(name, html, spec = {}) {
  const errors = [];
  const src = String(html ?? "");
  if (!src.trim()) {
    throw new Error(`[parity:${name}] Rendered HTML is empty`);
  }

  let refSurface = null;
  const refClassPool = new Set();
  const refTestidPool = new Set();

  if (spec.surface) {
    refSurface = loadLiveRipSurface(spec.surface, { liveRipDir: spec.liveRipDir });
    for (const c of refSurface.classSet) refClassPool.add(c);
    for (const t of refSurface.testidSet) refTestidPool.add(t);
  }
  if (Array.isArray(spec.extraSurfaces)) {
    for (const extra of spec.extraSurfaces) {
      const s = loadLiveRipSurface(extra, { liveRipDir: spec.liveRipDir });
      for (const c of s.classSet) refClassPool.add(c);
      for (const t of s.testidSet) refTestidPool.add(t);
    }
  }
  if (Array.isArray(spec.allowedClasses)) {
    for (const c of spec.allowedClasses) refClassPool.add(c);
  }

  const tree = parseHtmlTree(src);
  const elements = collectElements(tree);
  if (elements.length === 0) {
    throw new Error(`[parity:${name}] No HTML elements parsed`);
  }

  const rootNode = tree.children[0];
  if (tree.children.length !== 1 && spec.allowMultipleRoots !== true) {
    errors.push(`Expected single root element, found ${tree.children.length}`);
  }
  if (spec.expectedRootTag && rootNode.tag !== spec.expectedRootTag.toLowerCase()) {
    errors.push(`Expected root tag <${spec.expectedRootTag}>, got <${rootNode.tag}>`);
  }

  const actualPaths = elements.map((e) => e.path);
  if (Array.isArray(spec.exactTagHierarchy)) {
    if (actualPaths.length !== spec.exactTagHierarchy.length) {
      errors.push(
        `Tag hierarchy length mismatch: expected ${spec.exactTagHierarchy.length} (${spec.exactTagHierarchy.join(", ")}), got ${actualPaths.length} (${actualPaths.join(", ")})`
      );
    } else {
      for (let i = 0; i < spec.exactTagHierarchy.length; i++) {
        if (actualPaths[i] !== spec.exactTagHierarchy[i]) {
          errors.push(`Tag hierarchy mismatch at index ${i}: expected "${spec.exactTagHierarchy[i]}", got "${actualPaths[i]}"`);
        }
      }
    }
  } else if (Array.isArray(spec.expectedTagHierarchy)) {
    for (const expectedPath of spec.expectedTagHierarchy) {
      if (!actualPaths.includes(expectedPath)) {
        errors.push(`Missing expected tag hierarchy path: "${expectedPath}"`);
      }
    }
  }

  const actualTestids = new Set(elements.map((e) => e.node.testid).filter(Boolean));
  if (Array.isArray(spec.requiredTestids)) {
    for (const tid of spec.requiredTestids) {
      if (!actualTestids.has(tid)) {
        errors.push(`Missing required data-testid="${tid}"`);
      }
    }
  }
  if (Array.isArray(spec.referenceTestids) && refSurface) {
    for (const tid of spec.referenceTestids) {
      if (!refTestidPool.has(tid)) {
        errors.push(`Reference surface "${spec.surface}" does not contain data-testid="${tid}"`);
      }
      if (!actualTestids.has(tid)) {
        errors.push(`Rendered HTML missing reference data-testid="${tid}"`);
      }
    }
  }

  const actualClasses = new Set();
  for (const { node } of elements) {
    for (const cls of node.classes) {
      actualClasses.add(cls);
    }
  }

  if (Array.isArray(spec.rootRequiredClasses)) {
    const rootClassSet = new Set(rootNode.classes);
    for (const cls of spec.rootRequiredClasses) {
      if (!rootClassSet.has(cls)) {
        errors.push(`Root <${rootNode.tag}> missing required class "${cls}"`);
      }
    }
  }

  if (Array.isArray(spec.requiredClasses)) {
    for (const cls of spec.requiredClasses) {
      if (!actualClasses.has(cls)) {
        errors.push(`Rendered HTML missing required Tailwind class "${cls}"`);
      }
    }
  }

  const forbidInvented = spec.forbidInventedClasses !== false;
  if (forbidInvented) {
    for (const cls of actualClasses) {
      for (const prefix of INVENTED_CLASS_PREFIXES) {
        if (cls.startsWith(prefix)) {
          errors.push(`Invented class "${cls}" is forbidden`);
        }
      }
      if (refClassPool.size > 0 && !refClassPool.has(cls)) {
        errors.push(`Class "${cls}" not found in live_rip reference or allowedClasses`);
      }
    }
  }

  if (spec.forbidInventedAttrs !== false) {
    for (const { node, path: tagPath } of elements) {
      for (const attr of Object.keys(node.attrs)) {
        if (attr.startsWith("data-csg-")) {
          errors.push(`Invented attribute "${attr}" on ${tagPath} is forbidden`);
        }
      }
    }
  }

  if (Array.isArray(spec.referenceHtmlContains) && refSurface) {
    for (const needle of spec.referenceHtmlContains) {
      if (!refSurface.html.includes(needle)) {
        errors.push(`Reference ${spec.surface}.html missing expected marker "${needle}"`);
      }
    }
  }

  const xssIssues = inspectXssSafety(src, spec.xssPayloads || []);
  for (const issue of xssIssues) {
    errors.push(`XSS check failed: ${issue}`);
  }

  if (errors.length > 0) {
    throw new Error(`[parity:${name}] Failed with ${errors.length} error(s):\n  - ${errors.join("\n  - ")}`);
  }

  return {
    ok: true,
    name,
    rootTag: rootNode.tag,
    nodeCount: elements.length,
    tagHierarchy: actualPaths,
    testids: [...actualTestids],
    classes: [...actualClasses],
    textContent: extractTextContent(tree),
  };
}
