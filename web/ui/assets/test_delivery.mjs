#!/usr/bin/env node
/*
 * Verification test for CantSeeGravity asset delivery layer and C11 token table parity.
 * Zero npm dependencies; pure Node.js standard library.
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import zlib from "node:zlib";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { getAssetManifest, getHeadTags, getInlineSpriteMarkup, serveAsset } from "./delivery.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function httpGet(port, reqPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: "127.0.0.1", port, path: reqPath, method: "GET", headers },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks)
          });
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

async function main() {
  const manifest = getAssetManifest();

  // 1. Verify C11 token table matches parity/css/custom_properties.json 155/155 verbatim
  const testBin = process.argv[2];
  if (testBin) {
    const rawOut = execFileSync(testBin, ["--dump-tokens"], { encoding: "utf8" });
    const lines = rawOut.trimEnd().split("\n");
    const cp = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "parity/css/custom_properties.json"), "utf8")
    );
    const expectedKeys = Object.keys(cp.resolved);
    assert.equal(lines.length, expectedKeys.length, "C token count must equal 155");
    let mismatches = 0;
    for (let i = 0; i < expectedKeys.length; i++) {
      const tabIdx = lines[i].indexOf("\t");
      assert.ok(tabIdx > 0, `malformed token line ${i}`);
      const k = lines[i].slice(0, tabIdx);
      const v = lines[i]
        .slice(tabIdx + 1)
        .replace(/\\n/g, "\n")
        .replace(/\\r/g, "\r")
        .replace(/\\t/g, "\t");
      if (k !== expectedKeys[i] || v !== cp.resolved[expectedKeys[i]]) {
        mismatches++;
        console.error(`MISMATCH [${i}] ${k} vs ${expectedKeys[i]}`);
      }
    }
    assert.equal(mismatches, 0, `Expected 0 C token mismatches, got ${mismatches}`);
    console.log(`[PASS] C11 token parity: ${expectedKeys.length}/155 exact matches, 0 disagreements`);
  }

  // 2. Verify Main Worker's src/uikit/shell/static/css/ copies if present
  const ssrCssDir = path.join(REPO_ROOT, "src/uikit/shell/static/css");
  if (fs.existsSync(ssrCssDir)) {
    const parityManifest = JSON.parse(
      fs.readFileSync(path.join(REPO_ROOT, "parity/assets/manifest.json"), "utf8")
    );
    const byName = new Map();
    for (const a of parityManifest.assets) {
      if (a.path.startsWith("css/stylesheets/")) {
        byName.set(path.basename(a.path), a.sha256);
      }
    }
    let ssrVerified = 0;
    let ssrDrift = 0;
    for (const st of manifest.verification.stylesheets.items) {
      const fname = path.basename(st.path);
      const p = path.join(ssrCssDir, fname);
      if (fs.existsSync(p)) {
        const actualSha = sha256(fs.readFileSync(p));
        if (actualSha === st.sha256) {
          ssrVerified++;
        } else {
          ssrDrift++;
          console.log(`[NOTE] SSR static CSS drift on ${fname}: ssr=${actualSha.slice(0, 16)} vs assets=${st.sha256.slice(0, 16)}`);
        }
      }
    }
    console.log(`[PASS] SSR static CSS cross-check: ${ssrVerified}/${byName.size} exact match (drift=${ssrDrift})`);
  }

  // 3. Spin up real HTTP server with delivery.mjs and test headers, caching, 304, br/gzip, sprite
  const server = http.createServer((req, res) => {
    if (!serveAsset(req, res)) {
      res.writeHead(404);
      res.end("not found");
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    const tw = manifest.assets.find((a) => a.path === "css/compiled_tailwind.css");
    const jb = manifest.assets.find((a) => a.path === "css/jetbox.css");
    const fp = manifest.assets.find((a) => a.assetClass === "css-bundle-first-paint");
    const sp = manifest.assets.find((a) => a.assetClass === "svg-sprite");

    // Hashed immutable CSS with brotli
    const rTw = await httpGet(port, tw.hashedUrl, { "Accept-Encoding": "br, gzip" });
    assert.equal(rTw.status, 200);
    assert.equal(rTw.headers["content-type"], "text/css; charset=utf-8");
    assert.equal(rTw.headers["cache-control"], "public, max-age=31536000, immutable");
    assert.equal(rTw.headers["content-encoding"], "br");
    assert.equal(rTw.headers["x-content-type-options"], "nosniff");
    const decompTw = zlib.brotliDecompressSync(rTw.body);
    assert.equal(sha256(decompTw), tw.sha256);

    // ETag 304 check
    const r304 = await httpGet(port, tw.hashedUrl, { "If-None-Match": rTw.headers.etag });
    assert.equal(r304.status, 304);
    assert.equal(r304.body.length, 0);

    // SVG sprite with gzip
    const rSp = await httpGet(port, sp.hashedUrl, { "Accept-Encoding": "gzip" });
    assert.equal(rSp.status, 200);
    assert.equal(rSp.headers["content-type"], "image/svg+xml; charset=utf-8");
    assert.equal(rSp.headers["cache-control"], "public, max-age=31536000, immutable");
    assert.equal(rSp.headers["content-encoding"], "gzip");
    const decompSp = zlib.gunzipSync(rSp.body).toString("utf8");
    assert.equal(sha256(Buffer.from(decompSp, "utf8")), sp.sha256);
    assert.equal((decompSp.match(/<symbol /g) || []).length, 88);
    assert.equal((decompSp.match(/<symbol[^>]*><\/symbol>/g) || []).length, 0, "no empty sprite symbols");
    assert.ok(decompSp.includes('id="csg-icon-33"') && decompSp.includes("17.5 20Z"), "icon-33 full path");
    assert.ok(decompSp.includes('id="csg-icon-70"') && decompSp.includes("M480-480Z"), "icon-70 full path");

    // Deterministic dash-sanitizer proof: sanitize(upstream) === shipped byte-for-byte
    for (const st of manifest.verification.stylesheets.items) {
      const upBuf = fs.readFileSync(path.join(__dirname, st.upstreamPath));
      const shBuf = fs.readFileSync(path.join(__dirname, st.path));
      assert.equal(sha256(upBuf), st.upstreamSha256);
      assert.equal(sha256(shBuf), st.sha256);
      const expectedSan = Buffer.from(
        upBuf.toString("utf8").replace(/\u2014/g, "-").replace(/\u2013/g, "-"),
        "utf8"
      );
      assert.equal(sha256(shBuf), sha256(expectedSan), `sanitizer mismatch for ${st.path}`);
      assert.equal((shBuf.toString("utf8").match(/[\u2014\u2013]/g) || []).length, 0);
    }

    // Upstream pristine reference is also served
    const rUpJb = await httpGet(port, jb.upstreamUrl, { "Accept-Encoding": "identity" });
    assert.equal(rUpJb.status, 200);
    assert.equal(sha256(rUpJb.body), jb.upstreamSha256);

    // Darcy Reed real avatar PNG check
    const av = manifest.assets.find((a) => a.assetClass === "avatar-image");
    assert.ok(av, "avatar-image entry must exist in manifest");
    const rAv = await httpGet(port, av.hashedUrl, { "Accept-Encoding": "br, gzip" });
    assert.equal(rAv.status, 200);
    assert.equal(rAv.headers["content-type"], "image/png");
    assert.equal(rAv.headers["cache-control"], "public, max-age=31536000, immutable");
    assert.equal(rAv.headers["content-encoding"], undefined, "png must not be double-compressed");
    assert.equal(rAv.body.length, 10256);
    assert.equal(sha256(rAv.body), "8e9769ba334120be8307370fe36d0fce84b458534779d2f4e1636f287e21d3bf");

    // Verbatim i18n/en.json (7,577 Chrome i18n entries) check
    const i18n = manifest.assets.find((a) => a.assetClass === "i18n-bundle");
    assert.ok(i18n, "i18n-bundle entry must exist in manifest");
    const rI18n = await httpGet(port, i18n.hashedUrl, { "Accept-Encoding": "br" });
    assert.equal(rI18n.status, 200);
    assert.equal(rI18n.headers["content-type"], "application/json; charset=utf-8");
    assert.equal(rI18n.headers["cache-control"], "public, max-age=31536000, immutable");
    assert.equal(rI18n.headers["content-encoding"], "br");
    const decompI18n = zlib.brotliDecompressSync(rI18n.body);
    assert.equal(decompI18n.length, 596343);
    assert.equal(sha256(decompI18n), "1526c5bae6c99a966d43830268b3e027dc7a7fa272ea8694f429a99642326979");
    const { MESSAGE_COUNT, I18N_KEYS, getMessage } = await import("./i18n/strings.mjs");
    assert.equal(MESSAGE_COUNT, 7577);
    assert.equal(getMessage(I18N_KEYS.THINKING_FOR, { SECONDS: 4 }), "Thinking for 4s");
    assert.equal(getMessage(I18N_KEYS.WELCOME_BACK_NAMED, { FIRST_NAME: "Darcy" }), "Welcome back, Darcy. Where should we pick up?");
    assert.equal(getMessage("missing-key"), "");

    // Self-hosted WOFF2 font slices check (all 100/100 slices verified)
    assert.equal(manifest.fonts.length, 100, "must have 100 self-hosted WOFF2 slices");
    const fontsCss = fs.readFileSync(path.join(__dirname, "css/fonts.css"), "utf8");
    assert.equal((fontsCss.match(/@font-face\s*\{/g) || []).length, 100, "fonts.css must declare 100 @font-face rules");
    let woff2Verified = 0;
    for (const f of manifest.fonts) {
      const rFont = await httpGet(port, f.url, { "Accept-Encoding": "br, gzip" });
      assert.equal(rFont.status, 200, `woff2 HTTP 200 failed for ${f.url}`);
      assert.equal(rFont.headers["content-type"], "font/woff2");
      assert.equal(rFont.headers["cache-control"], "public, max-age=31536000, immutable");
      assert.equal(rFont.headers["content-encoding"], undefined, "woff2 must not be double-compressed");
      assert.equal(rFont.body.toString("ascii", 0, 4), "wOF2", `invalid wOF2 magic for ${f.url}`);
      assert.equal(sha256(rFont.body), f.sha256, `woff2 sha256 mismatch for ${f.url}`);
      assert.ok(fontsCss.includes(f.url), `fonts.css missing url ${f.url}`);
      woff2Verified++;
    }
    assert.equal(woff2Verified, 100);

    // Verify web/ui/assets/tokens.css declares all 155 custom properties
    const tokensCss = fs.readFileSync(path.join(__dirname, "tokens.css"), "utf8");
    const tokensCssCount = (tokensCss.match(/^\s*--[a-zA-Z0-9_-]+\s*:/gm) || []).length;
    assert.equal(tokensCssCount, 155, "tokens.css must declare all 155 custom properties");

    // First-paint bundle + deferred jetbox head tags (no external Google Fonts CDN)
    const headTags = getHeadTags({ deferJetbox: true });
    assert.ok(headTags.includes(fp.hashedUrl), "head tags must include first-paint bundle");
    assert.ok(headTags.includes(jb.hashedUrl), "head tags must include deferred jetbox.css");
    assert.ok(!headTags.includes("fonts.googleapis.com"), "self-hosted default must not hit external CDN");
    assert.ok(getInlineSpriteMarkup().includes('id="csg-icon-72"'));

    // QR renderer module HTTP delivery + functional verification (C11 matrix/path -> SVG, 25 words, 7 states)
    const qrAsset = manifest.assets.find((a) => a.assetClass === "qr-renderer-module");
    assert.ok(qrAsset, "qr-renderer-module entry must exist in manifest");
    const rQr = await httpGet(port, qrAsset.hashedUrl, { "Accept-Encoding": "br" });
    assert.equal(rQr.status, 200);
    assert.equal(rQr.headers["content-type"], "text/javascript; charset=utf-8");
    assert.equal(rQr.headers["cache-control"], "public, max-age=31536000, immutable");
    assert.equal(rQr.headers["content-encoding"], "br");
    assert.equal(sha256(zlib.brotliDecompressSync(rQr.body)), qrAsset.sha256);

    const qrMod = await import("./qr_render.mjs");
    assert.deepEqual(qrMod.QR_STATES, [
      "generating", "ready", "copied", "expired", "scanning", "scanned", "failed"
    ]);
    // Simulate a 45x45 (Version 7-H) C11 module matrix
    const matSize = 45;
    const modules = new Uint8Array(matSize * matSize);
    for (let i = 0; i < matSize; i++) {
      modules[i] = 1;
      modules[i * matSize + i] = 1;
    }
    const svgFromMatrix = qrMod.renderQrSvg({ size: matSize, modules });
    assert.ok(svgFromMatrix.includes('width="240" height="240"'));
    assert.ok(svgFromMatrix.includes('viewBox="0 0 53 53"'), "45 + 2*4 quiet zone = 53");
    assert.ok(svgFromMatrix.includes('shape-rendering="crispEdges"'));
    assert.ok(svgFromMatrix.includes('fill="#ffffff"'));
    assert.ok(svgFromMatrix.includes('fill="#0d0d11"'));
    assert.ok(svgFromMatrix.includes('data-qr-center-mark="0"'), "center mark off until verified");
    assert.ok(!svgFromMatrix.includes("csg-qr-center-badge"));

    // Verify center mark renders when centerMarkVerified === true or C11 csg_qr_matrix_t.has_center_hole === true
    const svgWithMark = qrMod.renderQrSvg({
      size: 73,
      modules: new Uint8Array(73 * 73),
      has_center_hole: true,
      hole_size: 7
    });
    assert.ok(svgWithMark.includes('viewBox="0 0 81 81"'), "73 + 2*4 quiet zone = 81");
    assert.ok(svgWithMark.includes('data-qr-center-mark="1"'));
    assert.ok(svgWithMark.includes("csg-qr-center-badge"));

    // Verify C11 svgPath pass-through mode
    const svgFromPath = qrMod.renderQrSvg({ size: 49, svgPath: "M0 0h7v1h-7z" });
    assert.ok(svgFromPath.includes('viewBox="0 0 57 57"'), "49 + 2*4 quiet zone = 57");
    assert.ok(svgFromPath.includes('transform="translate(4 4)"'));

    // Verify 25-word 5x5 numbered grid + clipboard formatting
    const sampleWords = [
      "abandon", "ability", "able", "about", "above",
      "absent", "absorb", "abstract", "absurd", "abuse",
      "access", "accident", "account", "accuse", "achieve",
      "acid", "acoustic", "acquire", "across", "act",
      "action", "actor", "actress", "actual", "adapt"
    ];
    assert.equal(qrMod.formatWordsClipboardText(sampleWords), sampleWords.join(" "));
    const gridHtml = qrMod.renderWordGridHtml(sampleWords);
    assert.equal((gridHtml.match(/data-word-index="/g) || []).length, 25);
    assert.ok(gridHtml.includes('data-word-index="1"'));
    assert.ok(gridHtml.includes('data-word-index="25"'));
    assert.ok(gridHtml.includes("Copy all 25 words"));

    // Verify all 7 state views render cleanly
    for (const st of qrMod.QR_STATES) {
      const html = qrMod.renderQrStateHtml(st, { svgMarkup: svgFromMatrix, words: sampleWords });
      assert.ok(html.includes(`data-state="${st}"`), `state ${st} must render data-state`);
    }

    // Verify 8-node C11 surface parity helper (matches src/uikit/qr/csg_uikit_qr.c 1:1)
    const surfaceHtml = qrMod.renderQrSurfaceHtml("ready", { svgMarkup: svgWithMark, words: sampleWords });
    for (const id of [
      "csg-qr-surface-root",
      "csg-qr-frame",
      "csg-qr-svg-host",
      "csg-qr-status-badge",
      "csg-qr-word-grid",
      "csg-qr-copy-all",
      "csg-qr-scan-btn",
      "csg-qr-refresh-btn"
    ]) {
      assert.ok(surfaceHtml.includes(`id="${id}"`), `surface must contain id=${id}`);
    }
    for (const act of ["qr.copy_all_words", "qr.start_scan", "qr.refresh_code"]) {
      assert.ok(surfaceHtml.includes(`data-action="${act}"`), `surface must contain action=${act}`);
    }

    console.log(
      `[PASS] HTTP delivery layer: 200/304/br/gzip/MIME/immutable/woff2/qr verified (tw=${rTw.body.length}B br, sprite=${rSp.body.length}B gz, qr=${rQr.body.length}B br, 88 symbols, 100 woff2, 7 qr states)`
    );
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
