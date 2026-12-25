#!/usr/bin/env node
/*
 * Deterministic CSS dash sanitizer for shipped web bundles (dist/web/).
 * - Always reads pristine upstream stylesheets from parity/css/stylesheets/
 * - Copies pristine upstream files byte-for-byte into <distDir>/pristine/
 * - Deterministically replaces U+2014 (em dash) and U+2013 (en dash) with a single
 *   ASCII hyphen '-' (option a: 3-byte UTF-8 -> 1-byte ASCII, byte_delta = -2 per dash)
 * - Writes sanitized canonical copies to <distDir>/css/ and sanitizes any remaining CSS
 * - Records upstream_sha256, shipped_sha256, upstream_bytes, shipped_bytes, byte_delta,
 *   and dashes_replaced in <distDir>/css_integrity.json
 * - Scans all shipped .html/.css/.js/.mjs/.svg files in <distDir>/ (excluding pristine/,
 *   upstream/, woff2/) and fails the build if any external Google Fonts CDN URL appears.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve(process.argv[2] || "dist/web");
const parityCssDir = path.resolve("parity/css/stylesheets");
const pristineDir = path.join(distDir, "pristine");
const shippedCssDir = path.join(distDir, "css");

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function walkCss(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "pristine" || ent.name === "upstream") continue;
      walkCss(full, out);
    } else if (ent.isFile() && ent.name.endsWith(".css")) {
      out.push(full);
    }
  }
  return out;
}

function walkText(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "pristine" || ent.name === "upstream" || ent.name === "woff2") continue;
      walkText(full, out);
    } else if (ent.isFile() && /\.(html|css|js|mjs|svg)$/i.test(ent.name)) {
      out.push(full);
    }
  }
  return out;
}

fs.mkdirSync(pristineDir, { recursive: true });
fs.mkdirSync(shippedCssDir, { recursive: true });

const upstreamSummary = {};
let upstreamReplacedTotal = 0;

if (fs.existsSync(parityCssDir)) {
  for (const name of fs.readdirSync(parityCssDir).sort()) {
    if (!name.endsWith(".css")) continue;
    const src = path.join(parityCssDir, name);
    const pristineDst = path.join(pristineDir, name);
    const shippedDst = path.join(shippedCssDir, name);

    const rawBuf = fs.readFileSync(src);
    fs.writeFileSync(pristineDst, rawBuf);

    const rawText = rawBuf.toString("utf8");
    const matches = rawText.match(/[\u2014\u2013]/g);
    const replaced = matches ? matches.length : 0;
    const sanitizedText = replaced > 0 ? rawText.replace(/[\u2014\u2013]/g, "-") : rawText;
    const shippedBuf = Buffer.from(sanitizedText, "utf8");
    if (/[\u2014\u2013]/.test(sanitizedText)) {
      throw new Error(`Sanitizer left dash in ${shippedDst}`);
    }
    fs.writeFileSync(shippedDst, shippedBuf);
    upstreamReplacedTotal += replaced;

    upstreamSummary[name] = {
      upstream_sha256: sha256(rawBuf),
      shipped_sha256: sha256(shippedBuf),
      upstream_bytes: rawBuf.byteLength,
      shipped_bytes: shippedBuf.byteLength,
      byte_delta: shippedBuf.byteLength - rawBuf.byteLength,
      dashes_replaced: replaced
    };
  }
}

const entries = [];
let secondaryReplaced = 0;

for (const file of walkCss(distDir)) {
  const rel = path.relative(distDir, file);
  const raw = fs.readFileSync(file, "utf8");
  const rawBuf = Buffer.from(raw, "utf8");
  const rawSha = sha256(rawBuf);
  const matches = raw.match(/[\u2014\u2013]/g);
  const replaced = matches ? matches.length : 0;
  const sanitized = replaced > 0 ? raw.replace(/[\u2014\u2013]/g, "-") : raw;
  if (replaced > 0) {
    fs.writeFileSync(file, sanitized, "utf8");
    secondaryReplaced += replaced;
  }
  const shippedBuf = Buffer.from(sanitized, "utf8");
  if (/[\u2014\u2013]/.test(sanitized)) {
    throw new Error(`Sanitizer left dash in ${file}`);
  }
  const base = path.basename(file);
  const up = upstreamSummary[base];
  entries.push({
    path: rel,
    upstream_sha256: up ? up.upstream_sha256 : rawSha,
    shipped_sha256: sha256(shippedBuf),
    upstream_bytes: up ? up.upstream_bytes : rawBuf.byteLength,
    shipped_bytes: shippedBuf.byteLength,
    byte_delta: shippedBuf.byteLength - (up ? up.upstream_bytes : rawBuf.byteLength),
    dashes_replaced: up && rel === path.join("css", base) ? up.dashes_replaced : replaced
  });
}

const scannedTextFiles = walkText(distDir);
let externalFontRefs = 0;
for (const file of scannedTextFiles) {
  const txt = fs.readFileSync(file, "utf8");
  const fontHits = txt.match(/fonts\.googleapis\.com|fonts\.gstatic\.com/g);
  if (fontHits && fontHits.length > 0) {
    externalFontRefs += fontHits.length;
    throw new Error(`External Google Fonts CDN reference found in ${file}`);
  }
}

/* Verify every local asset href/src in dist/web/index.html exists on disk (zero 404s) */
const indexFile = path.join(distDir, "index.html");
let verifiedAssetLinks = 0;
if (fs.existsSync(indexFile)) {
  const html = fs.readFileSync(indexFile, "utf8");
  const linkRe = /(?:href|src)="([^"]+)"/g;
  let m;
  while ((m = linkRe.exec(html)) !== null) {
    const ref = m[1];
    if (!ref || ref.startsWith("#") || ref.startsWith("http://") || ref.startsWith("https://") || ref.startsWith("data:")) {
      continue;
    }
    const clean = ref.split("?")[0].split("#")[0];
    if (clean === "/" || clean === "" || !path.extname(clean)) continue;
    const rel = clean.startsWith("/") ? clean.slice(1) : clean;
    const target = path.join(distDir, rel);
    if (!fs.existsSync(target)) {
      throw new Error(`Broken asset link in ${indexFile}: ${ref} (missing ${target})`);
    }
    verifiedAssetLinks++;
  }
}

const report = {
  mode: "option-a-single-ascii-hyphen",
  pristine_upstream: upstreamSummary,
  shipped_css: entries,
  upstream_dashes_replaced: upstreamReplacedTotal,
  secondary_dashes_replaced: secondaryReplaced,
  external_font_refs: externalFontRefs,
  external_font_scanned_files: scannedTextFiles.length,
  verified_index_asset_links: verifiedAssetLinks
};
fs.writeFileSync(path.join(distDir, "css_integrity.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
console.log(
  `[sanitize-css] files=${entries.length} upstream_replaced=${upstreamReplacedTotal} secondary_replaced=${secondaryReplaced} external_font_refs=${externalFontRefs} scanned=${scannedTextFiles.length} links_ok=${verifiedAssetLinks} pristine=${Object.keys(upstreamSummary).length}`
);
