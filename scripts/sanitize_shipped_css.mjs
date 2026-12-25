#!/usr/bin/env node
/*
 * Deterministic CSS dash sanitizer for shipped web bundles (dist/web/).
 * - Copies pristine upstream stylesheets from parity/css/stylesheets/ into <distDir>/pristine/
 * - Replaces U+2014 (em dash) and U+2013 (en dash) with ASCII '-' across shipped CSS under <distDir>/
 * - Records both upstream_sha256 and shipped_sha256 in <distDir>/css_integrity.json
 * - Verifies zero remaining U+2014/U+2013 in shipped CSS and zero fonts.googleapis.com refs in index.html
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve(process.argv[2] || "dist/web");
const parityCssDir = path.resolve("parity/css/stylesheets");
const pristineDir = path.join(distDir, "pristine");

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

fs.mkdirSync(pristineDir, { recursive: true });
const upstreamHashes = {};
if (fs.existsSync(parityCssDir)) {
  for (const name of fs.readdirSync(parityCssDir)) {
    if (!name.endsWith(".css")) continue;
    const src = path.join(parityCssDir, name);
    const dst = path.join(pristineDir, name);
    const buf = fs.readFileSync(src);
    fs.writeFileSync(dst, buf);
    upstreamHashes[name] = { sha256: sha256(buf), bytes: buf.byteLength };
  }
}

const entries = [];
let totalReplaced = 0;

for (const file of walkCss(distDir)) {
  const raw = fs.readFileSync(file, "utf8");
  const rawBuf = Buffer.from(raw, "utf8");
  const rawSha = sha256(rawBuf);
  const matches = raw.match(/[\u2014\u2013]/g);
  const replaced = matches ? matches.length : 0;
  const sanitized = replaced > 0 ? raw.replace(/[\u2014\u2013]/g, "-") : raw;
  if (replaced > 0) {
    fs.writeFileSync(file, sanitized, "utf8");
    totalReplaced += replaced;
  }
  const shippedBuf = Buffer.from(sanitized, "utf8");
  if (/[\u2014\u2013]/.test(sanitized)) {
    throw new Error(`Sanitizer left dash in ${file}`);
  }
  entries.push({
    path: path.relative(distDir, file),
    upstream_sha256: rawSha,
    shipped_sha256: sha256(shippedBuf),
    upstream_bytes: rawBuf.byteLength,
    shipped_bytes: shippedBuf.byteLength,
    byte_delta: shippedBuf.byteLength - rawBuf.byteLength,
    dashes_replaced: replaced
  });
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

const report = {
  pristine_upstream: upstreamHashes,
  shipped_css: entries,
  total_dashes_replaced: totalReplaced,
  external_font_refs: externalFontRefs,
  external_font_scanned_files: scannedTextFiles.length
};
fs.writeFileSync(path.join(distDir, "css_integrity.json"), JSON.stringify(report, null, 2) + "\n", "utf8");
console.log(
  `[sanitize-css] files=${entries.length} replaced=${totalReplaced} external_font_refs=${externalFontRefs} scanned=${scannedTextFiles.length} pristine=${Object.keys(upstreamHashes).length}`
);
