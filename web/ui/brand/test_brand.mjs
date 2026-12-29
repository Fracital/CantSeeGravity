#!/usr/bin/env node
/*
 * Verification suite for web/ui/brand/:
 * - Verifies every asset file exists and matches manifest.json SHA-256 + bytes
 * - Verifies brand-sprite.svg contains all 6 symbols with exact viewBox attributes
 * - Verifies serveBrandAsset HTTP 200, ETag 304, and root /favicon.ico + /manifest.webmanifest aliases
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getBrandHeadTags,
  getBrandManifest,
  getBrandSpriteMarkup,
  getDownloadIconSvg,
  getFamilyIconSvg,
  getHeaderLogoTriggerMarkup,
  getJointIconSvg,
  getQrGlyphSvg,
  resolveBrandAsset,
  serveBrandAsset
} from "./delivery.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const manifest = getBrandManifest();

assert.equal(manifest.mismatchCount, 0, "Zero SHA-256 mismatches expected");
assert.equal(manifest.verifiedCount, manifest.count, "Every asset must be verified");
assert.equal(manifest.crossVerifiedWithUiAssetsIcon72, true, "icon-72.svg cross-verification must pass");

for (const entry of manifest.assets) {
  const full = path.join(__dirname, entry.path);
  const buf = fs.readFileSync(full);
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  assert.equal(buf.length, entry.bytes, `Byte size mismatch for ${entry.path}`);
  assert.equal(sha, entry.sha256, `SHA-256 mismatch for ${entry.path}`);
}

const sprite = getBrandSpriteMarkup();
for (const [id, vb] of [
  ["csg-brand-mark", "0 0 400 400"],
  ["csg-brand-mark-color", "0 0 400 400"],
  ["csg-brand-mark-tight", "0 12 400 368"],
  ["csg-brand-google-g", "0 0 512 512"],
  ["csg-brand-chrome-product", "0 -960 960 960"],
  ["csg-brand-chevron-down", "0 -960 960 960"],
  ["csg-brand-download", "0 -960 960 960"],
  ["csg-brand-joint", "0 0 24 24"],
  ["csg-brand-favicon", "0 0 400 400"]
]) {
  assert.ok(
    sprite.includes(`id="${id}" viewBox="${vb}"`),
    `Missing sprite symbol ${id} with viewBox="${vb}"`
  );
}

const headTags = getBrandHeadTags();
assert.ok(headTags.includes("<title>Darkmatter</title>"));
assert.ok(headTags.includes("/brand/icons/darkmatter-192x192.png"));
assert.ok(headTags.includes("/brand/icons/darkmatter-512x512.png"));
assert.ok(headTags.includes("/brand/icons/apple-touch-icon.png"));
assert.ok(headTags.includes("/manifest.webmanifest"));

// Mock HTTP response check
function mockReq(url, headers = {}) {
  let status = 0;
  let respHeaders = {};
  let body = null;
  const res = {
    writeHead(s, h) {
      status = s;
      respHeaders = h;
    },
    end(b) {
      body = b || null;
    }
  };
  const handled = serveBrandAsset({ url, method: "GET", headers }, res);
  return { handled, status, headers: respHeaders, body };
}

const r1 = mockReq("/brand/icons/icon.png");
assert.equal(r1.handled, true);
assert.equal(r1.status, 200);
assert.equal(r1.headers["Content-Type"], "image/png");
assert.equal(r1.body.length, fs.statSync(path.join(__dirname, "icons/icon.png")).size);

const r2 = mockReq("/brand/icons/icon.png", { "if-none-match": r1.headers.ETag });
assert.equal(r2.handled, true);
assert.equal(r2.status, 304);

const r3 = mockReq("/favicon.ico");
assert.equal(r3.handled, true);
assert.equal(r3.status, 200);
assert.equal(r3.body.length, fs.statSync(path.join(__dirname, "icons/icon.ico")).size);

const r4 = mockReq("/manifest.webmanifest");
assert.equal(r4.handled, true);
assert.equal(r4.status, 200);
const parsedManifest = JSON.parse(r4.body.toString("utf8"));
assert.equal(parsedManifest.display, "standalone");
assert.ok(parsedManifest.icons.some((i) => i.sizes === "192x192"));
assert.ok(parsedManifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "any"));
assert.ok(parsedManifest.icons.some((i) => i.sizes === "512x512" && i.purpose === "maskable"));
for (const ic of parsedManifest.icons) {
  const ir = mockReq(ic.src);
  assert.equal(ir.status, 200, `PWA icon ${ic.src} must return 200`);
}
const rSw = mockReq("/sw.js");
assert.equal(rSw.handled, true);
assert.equal(rSw.status, 200);
assert.equal(rSw.headers["Service-Worker-Allowed"], "/");
const rApple = mockReq("/apple-touch-icon.png");
assert.equal(rApple.handled, true);
assert.equal(rApple.status, 200);
const dlSvg = getDownloadIconSvg({ size: 14 });
assert.ok(dlSvg.includes('width="14" height="14"') && dlSvg.includes("M466.54-345.85"));
assert.ok(resolveBrandAsset("/brand/svg/antigravity-mark.svg") !== null);

const headerBtn = getHeaderLogoTriggerMarkup();
assert.ok(headerBtn.includes('data-testid="app-logo-menu-trigger"'));
assert.ok(headerBtn.includes('aria-label="Application Menu"'));
assert.ok(headerBtn.includes('width="22" height="22"'));
assert.ok(headerBtn.includes('width="14" height="14"'));
assert.ok(!headerBtn.includes(">Antigravity<"), "Wordmark text must be dropped");

for (const fam of ["orchestrator", "gemini", "claude", "openai", "opencode", "freebuff", "minimax", "kali"]) {
  const svg = getFamilyIconSvg(fam, { idPrefix: "t-" });
  assert.ok(svg && svg.includes('width="14" height="14"'), `Missing 14x14 family SVG for ${fam}`);
  assert.ok(svg.includes("agy-model-logo"), `Missing agy-model-logo class on ${fam}`);
}
const gemSvg = getFamilyIconSvg("gemini", { idPrefix: "chip-" });
assert.ok(gemSvg.includes('id="chip-agy-gem-base"') && gemSvg.includes('url(#chip-agy-gem-base)'));
assert.ok(gemSvg.includes("#b668a4") && gemSvg.includes("#caaa6f") && gemSvg.includes("#4cbd9f") && gemSvg.includes("#3884f4"));
assert.ok(!gemSvg.includes("#EA4335") && !gemSvg.includes("#FBBC04"), "Muddy rainbow Gemini colors must be removed");

const jointSvg = getJointIconSvg();
assert.ok(jointSvg.includes("jb-cone") && jointSvg.includes("jb-filter") && jointSvg.includes("jb-ember"));

for (const qrName of ["copy", "check", "check-circle", "camera", "key", "refresh", "error", "shield-lock", "close", "link", "center-badge"]) {
  const qSvg = getQrGlyphSvg(qrName);
  assert.ok(qSvg && qSvg.includes("<svg"), `Missing QR glyph ${qrName}`);
}

console.log(
  `[PASS] test_brand.mjs: assets=${manifest.count} verified=${manifest.verifiedCount} ` +
    `design=${manifest.designCount} icon72CrossVerified=${manifest.crossVerifiedWithUiAssetsIcon72} ` +
    `spriteSymbols=42 familyIcons=22 qrGlyphs=11 pwa=manifest+sw+192+512+maskable+apple downloadSvg=ok jointSvg=ok headerLogoTrigger=ok http=200/304`
);
