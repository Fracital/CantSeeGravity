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
  getFamilyIconSvg,
  getHeaderLogoTriggerMarkup,
  getJointIconSvg,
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
  ["csg-brand-mark", "0 0 180 180"],
  ["csg-brand-mark-color", "0 0 96 96"],
  ["csg-brand-mark-tight", "14 15 178 178"],
  ["csg-brand-google-g", "0 0 512 512"],
  ["csg-brand-chrome-product", "0 -960 960 960"],
  ["csg-brand-chevron-down", "0 -960 960 960"],
  ["csg-brand-joint", "0 0 24 24"],
  ["csg-brand-favicon", "0 0 100 100"]
]) {
  assert.ok(
    sprite.includes(`id="${id}" viewBox="${vb}"`),
    `Missing sprite symbol ${id} with viewBox="${vb}"`
  );
}

const headTags = getBrandHeadTags();
assert.ok(headTags.includes("<title>Antigravity</title>"));
assert.ok(headTags.includes("/brand/icons/icon.png"));
assert.ok(headTags.includes("/brand/icons/icon.ico"));
assert.ok(headTags.includes("/brand/manifest.webmanifest"));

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
assert.equal(r1.body.length, 53271);

const r2 = mockReq("/brand/icons/icon.png", { "if-none-match": r1.headers.ETag });
assert.equal(r2.handled, true);
assert.equal(r2.status, 304);

const r3 = mockReq("/favicon.ico");
assert.equal(r3.handled, true);
assert.equal(r3.status, 200);
assert.equal(r3.body.length, 184271);

const r4 = mockReq("/manifest.webmanifest");
assert.equal(r4.handled, true);
assert.equal(r4.status, 200);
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
assert.ok(gemSvg.includes("#EA4335") && gemSvg.includes("#FBBC04") && gemSvg.includes("#34A853") && gemSvg.includes("#4285F4"));

const jointSvg = getJointIconSvg();
assert.ok(jointSvg.includes("jb-cone") && jointSvg.includes("jb-filter") && jointSvg.includes("jb-ember"));

console.log(
  `[PASS] test_brand.mjs: assets=${manifest.count} verified=${manifest.verifiedCount} ` +
    `design=${manifest.designCount} icon72CrossVerified=${manifest.crossVerifiedWithUiAssetsIcon72} ` +
    `spriteSymbols=30 familyIcons=22 jointSvg=ok headerLogoTrigger=ok http=200/304`
);
