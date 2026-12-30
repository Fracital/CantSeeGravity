#!/usr/bin/env node
/**
 * Standing CI glyph path-hash verifier for web/ui/menus/menu_icons.js.
 * Exits non-zero if any menu glyph path data diverges from the captured
 * reference DOMs (web/ui/menus/captures/*.json) or verbatim brand family SVGs.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CAP_DIR = path.join(ROOT, "web/ui/menus/captures");
const ICONS_FILE = path.join(ROOT, "web/ui/menus/menu_icons.js");
const BRAND_FILE = path.join(ROOT, "web/ui/modelpop/brand_family_svgs.js");
const LIVE_RIP_HTML_REFS = [
  path.join(ROOT, "parity/dom/live_rip/context_menus.html"),
  path.join(ROOT, "parity/dom/live_rip/aux_panel.html"),
  path.join(ROOT, "parity/dom/live_rip/composer.html")
];
const MAIN_JS_GLYPHS = path.join(CAP_DIR, "main_js_glyphs.json");
const MAIN_JS = path.join(ROOT, "parity/assets/fetched/main.js");

function pathHash(svgHtml) {
  const paths = [...svgHtml.matchAll(/<path[^>]*\bd="([^"]+)"/g)].map((m) => m[1]);
  return crypto.createHash("sha256").update(paths.join("|")).digest("hex").slice(0, 12);
}

function hashPaths(paths) {
  return crypto.createHash("sha256").update(paths.join("|")).digest("hex").slice(0, 12);
}

const refHashes = new Set();
for (const f of fs.readdirSync(CAP_DIR)) {
  if (!f.endsWith(".json") || f === "summary.json" || f === "main_js_glyphs.json") continue;
  const j = JSON.parse(fs.readFileSync(path.join(CAP_DIR, f), "utf8"));
  (function walk(n) {
    if (!n) return;
    if (n.tag === "svg" && n.svgHtml) refHashes.add(pathHash(n.svgHtml));
    for (const c of n.children || []) walk(c);
  })(j.overlays?.[0]);
}

const mainJsGlyphs = JSON.parse(fs.readFileSync(MAIN_JS_GLYPHS, "utf8"));
for (const entry of Object.values(mainJsGlyphs.glyphs || {})) {
  if (Array.isArray(entry?.paths) && entry.paths.length > 0) {
    refHashes.add(hashPaths(entry.paths));
  }
}

for (const refPath of LIVE_RIP_HTML_REFS) {
  if (!fs.existsSync(refPath)) continue;
  const refHtml = fs.readFileSync(refPath, "utf8");
  for (const m of refHtml.matchAll(/<svg[\s\S]*?<\/svg>/g)) {
    refHashes.add(pathHash(m[0]));
  }
}

if (fs.existsSync(MAIN_JS)) {
  const mainJs = fs.readFileSync(MAIN_JS, "utf8");
  for (const m of mainJs.matchAll(/createElement\("path",\{d:"([^"]+)"/g)) {
    refHashes.add(hashPaths([m[1]]));
  }
}

const globalObj = {};
new Function("globalThis", "window", fs.readFileSync(BRAND_FILE, "utf8"))(globalObj, globalObj);
const brandMap = globalObj.CSGBrandFamilySvgs || {};
for (const v of Object.values(brandMap)) {
  const svg = typeof v === "string" ? v : (v?.svg || v?.html || "");
  if (svg) refHashes.add(pathHash(svg));
}

const src = fs.readFileSync(ICONS_FILE, "utf8");
const icons = JSON.parse(src.slice(src.indexOf("{"), src.lastIndexOf("}") + 1));

let checked = 0;
let mismatches = 0;
for (const [name, svg] of Object.entries(icons)) {
  checked++;
  const h = pathHash(svg);
  if (!refHashes.has(h)) {
    mismatches++;
    console.error(`[FAIL] menu glyph mismatch: ${name} hash=${h}`);
  }
}

if (mismatches > 0 || checked < 33) {
  console.error(`[FAIL] verify_menu_glyphs.mjs: checked=${checked} mismatches=${mismatches}`);
  process.exit(1);
}
console.log(`[PASS] verify_menu_glyphs.mjs: checked=${checked} mismatches=0 refHashes=${refHashes.size}`);
