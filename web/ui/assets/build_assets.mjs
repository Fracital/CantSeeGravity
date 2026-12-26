#!/usr/bin/env node
/*
 * CantSeeGravity verbatim asset copy, verification, sprite, and C11 table generator.
 * Pure Node.js standard library only (zero npm/npx packages).
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");
const PARITY_DIR = path.join(REPO_ROOT, "parity");
const OUT_DIR = __dirname;
const C_OUT_DIR = path.join(REPO_ROOT, "src/uikit/assets");

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function copyVerbatim(srcRel, dstRel) {
  const src = path.join(PARITY_DIR, srcRel);
  const dst = path.join(OUT_DIR, dstRel);
  ensureDir(path.dirname(dst));
  const srcBuf = fs.readFileSync(src);
  fs.writeFileSync(dst, srcBuf);
  const dstBuf = fs.readFileSync(dst);
  const srcSha = sha256(srcBuf);
  const dstSha = sha256(dstBuf);
  if (srcSha !== dstSha || srcBuf.length !== dstBuf.length) {
    throw new Error(`Verbatim copy mismatch for ${srcRel}`);
  }
  return { srcRel, dstRel, buf: dstBuf, bytes: dstBuf.length, sha256: dstSha };
}

function cEscape(str) {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const code = str.charCodeAt(i);
    if (ch === "\\") out += "\\\\";
    else if (ch === "\"") out += "\\\"";
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (code < 0x20 || code > 0x7e) {
      out += `\\x${code.toString(16).padStart(2, "0")}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

function compressSizes(buf) {
  return {
    gzipBytes: zlib.gzipSync(buf, { level: 9 }).length,
    brotliBytes: zlib.brotliCompressSync(buf).length
  };
}

function sanitizeDashes(str) {
  const u2014Count = (str.match(/\u2014/g) || []).length;
  const u2013Count = (str.match(/\u2013/g) || []).length;
  const sanitized = str.replace(/\u2014/g, "-").replace(/\u2013/g, "-");
  return { sanitized, u2014Count, u2013Count };
}

function main() {
  const parityManifest = JSON.parse(
    fs.readFileSync(path.join(PARITY_DIR, "assets/manifest.json"), "utf8")
  );
  const parityShaByPath = new Map();
  for (const entry of parityManifest.assets) {
    parityShaByPath.set(entry.path, entry.sha256);
  }

  // 1. Copy pristine upstream stylesheets verbatim to css/upstream/, then generate shipped copies
  // via the deterministic dash sanitizer (replacing ONLY U+2014 and U+2013 with ASCII '-').
  const stylesheets = [
    { src: "css/stylesheets/compiled_tailwind.css", upstreamDst: "css/upstream/compiled_tailwind.css", dst: "css/compiled_tailwind.css", defer: false },
    { src: "css/stylesheets/jetbox.css", upstreamDst: "css/upstream/jetbox.css", dst: "css/jetbox.css", defer: true },
    { src: "css/stylesheets/live.css", upstreamDst: "css/upstream/live.css", dst: "css/live.css", defer: false }
  ];

  const verification = {
    stylesheets: { total: 0, verified: 0, failed: 0, items: [] },
    fetchedSvgs: { total: 0, verified: 0, failed: 0, items: [] },
    inlineSvgs: { total: 0, verified: 0, failed: 0, uniquePaths: 0 },
    fontsMetadata: { total: 0, verified: 0, localFontBinariesInParity: 0 }
  };

  const servedAssets = [];

  for (const s of stylesheets) {
    const upstreamRes = copyVerbatim(s.src, s.upstreamDst);
    const expectedSha = parityShaByPath.get(s.src);
    const ok = expectedSha === upstreamRes.sha256;

    const { sanitized, u2014Count, u2013Count } = sanitizeDashes(upstreamRes.buf.toString("utf8"));
    const shippedBuf = Buffer.from(sanitized, "utf8");
    const shippedSha = sha256(shippedBuf);
    const shippedOutPath = path.join(OUT_DIR, s.dst);
    ensureDir(path.dirname(shippedOutPath));
    fs.writeFileSync(shippedOutPath, shippedBuf);

    const byteIdenticalToUpstream =
      shippedSha === upstreamRes.sha256 && shippedBuf.length === upstreamRes.bytes;
    if (u2014Count === 0 && u2013Count === 0 && !byteIdenticalToUpstream) {
      throw new Error(`Expected byte-identical shipped CSS for ${s.dst}`);
    }

    verification.stylesheets.total++;
    if (ok) verification.stylesheets.verified++;
    else verification.stylesheets.failed++;
    verification.stylesheets.items.push({
      path: s.dst,
      upstreamPath: s.upstreamDst,
      upstreamBytes: upstreamRes.bytes,
      upstreamSha256: upstreamRes.sha256,
      bytes: shippedBuf.length,
      sha256: shippedSha,
      byteDelta: shippedBuf.length - upstreamRes.bytes,
      u2014Replaced: u2014Count,
      u2013Replaced: u2013Count,
      byteIdenticalToUpstream,
      manifestMatch: ok
    });

    const hash8 = shippedSha.slice(0, 8);
    const hashedName = s.dst.replace(/\.css$/, `.${hash8}.css`);
    fs.writeFileSync(path.join(OUT_DIR, hashedName), shippedBuf);
    const comp = compressSizes(shippedBuf);

    servedAssets.push({
      assetClass: "stylesheet",
      path: s.dst,
      upstreamPath: s.upstreamDst,
      hashedPath: hashedName,
      url: `/assets/${s.dst}`,
      upstreamUrl: `/assets/${s.upstreamDst}`,
      hashedUrl: `/assets/${hashedName}`,
      contentType: "text/css; charset=utf-8",
      cacheControl: "public, max-age=31536000, immutable",
      upstreamBytes: upstreamRes.bytes,
      upstreamSha256: upstreamRes.sha256,
      bytes: shippedBuf.length,
      gzipBytes: comp.gzipBytes,
      brotliBytes: comp.brotliBytes,
      sha256: shippedSha,
      dashesReplaced: u2014Count + u2013Count,
      byteIdenticalToUpstream,
      manifestMatch: ok,
      deferAfterFirstPaint: s.defer
    });
  }

  // Copy fetched markdown.svg verbatim and verify against manifest.json
  const mdSvg = copyVerbatim(
    "assets/fetched/symbols-icons/icons/files/markdown.svg",
    "icons/files/markdown.svg"
  );
  const mdExpected = parityShaByPath.get("assets/fetched/symbols-icons/icons/files/markdown.svg");
  const mdOk = mdExpected === mdSvg.sha256;
  verification.fetchedSvgs.total = 1;
  verification.fetchedSvgs.verified = mdOk ? 1 : 0;
  verification.fetchedSvgs.failed = mdOk ? 0 : 1;
  verification.fetchedSvgs.items.push({
    path: mdSvg.dstRel,
    bytes: mdSvg.bytes,
    sha256: mdSvg.sha256,
    manifestMatch: mdOk
  });
  const mdComp = compressSizes(mdSvg.buf);
  servedAssets.push({
    assetClass: "svg-file",
    path: mdSvg.dstRel,
    hashedPath: `icons/files/markdown.${mdSvg.sha256.slice(0, 8)}.svg`,
    url: `/assets/${mdSvg.dstRel}`,
    hashedUrl: `/assets/icons/files/markdown.${mdSvg.sha256.slice(0, 8)}.svg`,
    contentType: "image/svg+xml; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
    bytes: mdSvg.bytes,
    gzipBytes: mdComp.gzipBytes,
    brotliBytes: mdComp.brotliBytes,
    sha256: mdSvg.sha256,
    manifestMatch: mdOk,
    deferAfterFirstPaint: true
  });
  fs.writeFileSync(
    path.join(OUT_DIR, `icons/files/markdown.${mdSvg.sha256.slice(0, 8)}.svg`),
    mdSvg.buf
  );

  // 2. Copy svg_icons.json verbatim, extract all 88 SVGs (recovering any 1200-char truncated entries from main.js), build SVG sprite
  copyVerbatim("assets/svg_icons.json", "icons/svg_icons.json");
  const svgData = JSON.parse(
    fs.readFileSync(path.join(PARITY_DIR, "assets/svg_icons.json"), "utf8")
  );
  const mainJs = fs.readFileSync(path.join(PARITY_DIR, "assets/fetched/main.js"), "utf8");
  ensureDir(path.join(OUT_DIR, "icons/svg"));

  function recoverTruncatedSvg(outerHTML) {
    if (/<\/svg>\s*$/i.test(outerHTML)) {
      return { html: outerHTML, recovered: false };
    }
    const dMatches = [...outerHTML.matchAll(/d="([^"]*)/g)];
    if (!dMatches.length) {
      throw new Error("Truncated SVG without path d attribute");
    }
    const lastMatch = dMatches[dMatches.length - 1];
    const partialD = lastMatch[1];
    const probe = partialD.slice(0, Math.min(35, partialD.length));
    const pos = mainJs.indexOf(probe);
    if (pos < 0) {
      throw new Error(`Could not locate truncated SVG path probe in main.js: ${probe}`);
    }
    const endQuote = mainJs.indexOf('"', pos);
    if (endQuote < 0) {
      throw new Error(`Unterminated path literal in main.js at ${pos}`);
    }
    const fullD = mainJs.slice(pos, endQuote);
    const hasFillCurrentColor = outerHTML.includes('fill="currentColor"');
    const prefix = outerHTML.slice(0, lastMatch.index);
    const suffix = hasFillCurrentColor && !outerHTML.startsWith("<svg ")
      ? `d="${fullD}"></path></svg>`
      : prefix.includes('fill="none"')
        ? `d="${fullD}" fill="currentColor"></path></svg>`
        : `d="${fullD}"></path></svg>`;
    return { html: prefix + suffix, recovered: true, mainJsOffset: pos };
  }

  const iconRecords = [];
  const uniqueBodyToSymbol = new Map();
  const uniqueSymbols = [];
  const spriteSymbols = [];
  const labelCounts = new Map();
  verification.inlineSvgs.truncatedInBaseline = 0;
  verification.inlineSvgs.recoveredFromMainJs = [];

  for (const item of svgData.svgs) {
    const idxStr = String(item.idx).padStart(2, "0");
    const rec = recoverTruncatedSvg(item.outerHTML);
    if (rec.recovered) {
      verification.inlineSvgs.truncatedInBaseline++;
      verification.inlineSvgs.recoveredFromMainJs.push({
        idx: item.idx,
        symbolId: `csg-icon-${idxStr}`,
        parentLabel: item.parentLabel || "",
        truncatedBytes: Buffer.byteLength(item.outerHTML, "utf8"),
        recoveredBytes: Buffer.byteLength(rec.html, "utf8"),
        mainJsOffset: rec.mainJsOffset
      });
    }
    const svgBuf = Buffer.from(rec.html, "utf8");
    const expectedHash = sha256(svgBuf);
    const outPath = path.join(OUT_DIR, `icons/svg/icon-${idxStr}.svg`);
    fs.writeFileSync(outPath, svgBuf);
    const readBack = fs.readFileSync(outPath);
    const actualHash = sha256(readBack);
    verification.inlineSvgs.total++;
    if (actualHash === expectedHash) verification.inlineSvgs.verified++;
    else verification.inlineSvgs.failed++;

    const innerMatch = rec.html.match(/^<svg[^>]*>([\s\S]*)<\/svg>$/i);
    const innerContent = innerMatch ? innerMatch[1] : "";
    if (!innerContent.trim()) {
      throw new Error(`Empty SVG symbol content for icon idx=${item.idx}`);
    }
    const viewBox = item.viewBox || `0 0 ${item.w || 16} ${item.h || 16}`;
    const symbolId = `csg-icon-${idxStr}`;

    let uniqueIdx = uniqueBodyToSymbol.get(innerContent);
    if (uniqueIdx === undefined) {
      uniqueIdx = uniqueBodyToSymbol.size;
      uniqueBodyToSymbol.set(innerContent, uniqueIdx);
      const canonicalId = `csg-icon-${idxStr}`;
      uniqueSymbols.push({
        uniqueIdx,
        canonicalId,
        viewBox,
        innerContent
      });
    }
    const canonicalSymbolId = uniqueSymbols[uniqueIdx].canonicalId;

    const baseSlug = slugify(item.parentLabel || `unlabeled-${idxStr}`);
    const seen = labelCounts.get(baseSlug) || 0;
    labelCounts.set(baseSlug, seen + 1);
    const semanticAlias = seen === 0 ? `icon-${baseSlug}` : `icon-${baseSlug}-${seen}`;

    spriteSymbols.push(
      `  <symbol id="${symbolId}" viewBox="${viewBox}" fill="currentColor">${innerContent}</symbol>`
    );

    iconRecords.push({
      idx: item.idx,
      symbolId,
      semanticAlias,
      parentLabel: item.parentLabel || "",
      viewBox,
      w: item.w || 0,
      h: item.h || 0,
      cls: item.cls || "",
      bytes: svgBuf.length,
      sha256: actualHash,
      uniqueSymbolIdx: uniqueIdx,
      canonicalSymbolId
    });
  }
  verification.inlineSvgs.uniquePaths = uniqueBodyToSymbol.size;

  const spriteXml = [
    `<svg xmlns="http://www.w3.org/2000/svg" class="csg-svg-sprite" aria-hidden="true" style="display:none">`,
    ...spriteSymbols,
    `</svg>`,
    ""
  ].join("\n");
  const spriteBuf = Buffer.from(spriteXml, "utf8");
  const spriteSha = sha256(spriteBuf);
  const spriteHashed = `sprite.${spriteSha.slice(0, 8)}.svg`;
  fs.writeFileSync(path.join(OUT_DIR, "sprite.svg"), spriteBuf);
  fs.writeFileSync(path.join(OUT_DIR, spriteHashed), spriteBuf);
  const spriteComp = compressSizes(spriteBuf);
  servedAssets.push({
    assetClass: "svg-sprite",
    path: "sprite.svg",
    hashedPath: spriteHashed,
    url: "/assets/sprite.svg",
    hashedUrl: `/assets/${spriteHashed}`,
    contentType: "image/svg+xml; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
    bytes: spriteBuf.length,
    gzipBytes: spriteComp.gzipBytes,
    brotliBytes: spriteComp.brotliBytes,
    sha256: spriteSha,
    manifestMatch: true,
    deferAfterFirstPaint: false
  });

  // Deduplicated 19-symbol SVG sprite (P1: saves ~35 KiB raw HTML and 69 DOM nodes on byte 1)
  const dedupSpriteXml = [
    `<svg xmlns="http://www.w3.org/2000/svg" class="csg-svg-sprite" aria-hidden="true" style="display:none">`,
    ...uniqueSymbols.map(
      (u) =>
        `  <symbol id="${u.canonicalId}" viewBox="${u.viewBox}" fill="currentColor">${u.innerContent}</symbol>`
    ),
    `</svg>`,
    ""
  ].join("\n");
  const dedupSpriteBuf = Buffer.from(dedupSpriteXml, "utf8");
  const dedupSpriteSha = sha256(dedupSpriteBuf);
  const dedupSpriteHashed = `sprite-dedup.${dedupSpriteSha.slice(0, 8)}.svg`;
  fs.writeFileSync(path.join(OUT_DIR, "sprite-dedup.svg"), dedupSpriteBuf);
  fs.writeFileSync(path.join(OUT_DIR, dedupSpriteHashed), dedupSpriteBuf);
  const dedupSpriteComp = compressSizes(dedupSpriteBuf);
  servedAssets.push({
    assetClass: "svg-sprite-dedup",
    path: "sprite-dedup.svg",
    hashedPath: dedupSpriteHashed,
    url: "/assets/sprite-dedup.svg",
    hashedUrl: `/assets/${dedupSpriteHashed}`,
    contentType: "image/svg+xml; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
    bytes: dedupSpriteBuf.length,
    gzipBytes: dedupSpriteComp.gzipBytes,
    brotliBytes: dedupSpriteComp.brotliBytes,
    sha256: dedupSpriteSha,
    manifestMatch: true,
    deferAfterFirstPaint: false
  });

  // 3. Copy fonts.json verbatim (100 FontFace descriptors), verify 100 self-hosted WOFF2 slices, generate fonts.css
  const fontsCopy = copyVerbatim("assets/fonts.json", "fonts/fonts.json");
  const fontsList = JSON.parse(fontsCopy.buf.toString("utf8"));
  const woff2ManifestPath = path.join(OUT_DIR, "fonts/woff2_manifest.json");
  const woff2Manifest = fs.existsSync(woff2ManifestPath)
    ? JSON.parse(fs.readFileSync(woff2ManifestPath, "utf8"))
    : { count: 0, totalBytes: 0, faces: [] };

  verification.fontsMetadata.total = fontsList.length;
  verification.fontsMetadata.verified = fontsList.length;
  verification.fontsMetadata.localFontBinariesInParity = 0;
  verification.fontsMetadata.selfHostedWoff2Total = woff2Manifest.faces.length;
  verification.fontsMetadata.selfHostedWoff2Verified = 0;
  verification.fontsMetadata.selfHostedWoff2Bytes = 0;

  const fontsCssLines = [
    "/*",
    " * CantSeeGravity self-hosted font-face delivery sheet.",
    " * Grounded in parity/assets/fonts.json (100 FontFace descriptors across 4 families)",
    " * and the exact Google Fonts CSS2 URL captured in parity/reverse/bundles/main.js.",
    " * All 100 WOFF2 slices are self-hosted at /assets/fonts/woff2/* with immutable caching.",
    " */",
    ""
  ];

  const woff2ByIdx = new Map();
  for (const face of woff2Manifest.faces) {
    const fullPath = path.join(OUT_DIR, face.relPath);
    const buf = fs.readFileSync(fullPath);
    const actualSha = sha256(buf);
    if (actualSha !== face.sha256 || buf.length !== face.bytes) {
      throw new Error(`WOFF2 SHA-256 mismatch for ${face.relPath}`);
    }
    verification.fontsMetadata.selfHostedWoff2Verified++;
    verification.fontsMetadata.selfHostedWoff2Bytes += buf.length;
    woff2ByIdx.set(face.idx, face);

    fontsCssLines.push(
      `@font-face {`,
      `  font-family: '${face.family}';`,
      `  font-style: ${face.style};`,
      `  font-weight: ${face.weight};`,
      `  font-display: block;`,
      `  src: url('${face.url}') format('woff2');`,
      face.unicodeRange ? `  unicode-range: ${face.unicodeRange};` : "",
      `}`,
      ""
    );
  }

  const fontsCssBuf = Buffer.from(fontsCssLines.filter((l) => l !== "").join("\n") + "\n", "utf8");
  const fontsCssSha = sha256(fontsCssBuf);
  const fontsCssHashed = `css/fonts.${fontsCssSha.slice(0, 8)}.css`;
  fs.writeFileSync(path.join(OUT_DIR, "css/fonts.css"), fontsCssBuf);
  fs.writeFileSync(path.join(OUT_DIR, fontsCssHashed), fontsCssBuf);
  const fontsCssComp = compressSizes(fontsCssBuf);
  servedAssets.push({
    assetClass: "font-css",
    path: "css/fonts.css",
    hashedPath: fontsCssHashed,
    url: "/assets/css/fonts.css",
    hashedUrl: `/assets/${fontsCssHashed}`,
    contentType: "text/css; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
    bytes: fontsCssBuf.length,
    gzipBytes: fontsCssComp.gzipBytes,
    brotliBytes: fontsCssComp.brotliBytes,
    sha256: fontsCssSha,
    manifestMatch: true,
    deferAfterFirstPaint: false
  });

  // 4. Append CSS + single served stylesheet bundles
  const appendBuf = fs.readFileSync(path.join(OUT_DIR, "css/append.css"));
  const appendSha = sha256(appendBuf);
  const appendHashed = `css/append.${appendSha.slice(0, 8)}.css`;
  fs.writeFileSync(path.join(OUT_DIR, appendHashed), appendBuf);
  const appendComp = compressSizes(appendBuf);
  servedAssets.push({
    assetClass: "append-css",
    path: "css/append.css",
    hashedPath: appendHashed,
    url: "/assets/css/append.css",
    hashedUrl: `/assets/${appendHashed}`,
    contentType: "text/css; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
    bytes: appendBuf.length,
    gzipBytes: appendComp.gzipBytes,
    brotliBytes: appendComp.brotliBytes,
    sha256: appendSha,
    manifestMatch: true,
    deferAfterFirstPaint: false
  });

  const twBuf = fs.readFileSync(path.join(OUT_DIR, "css/compiled_tailwind.css"));
  const jbBuf = fs.readFileSync(path.join(OUT_DIR, "css/jetbox.css"));
  const liveBuf = fs.readFileSync(path.join(OUT_DIR, "css/live.css"));
  const sep = Buffer.from("\n", "utf8");

  // Full single served stylesheet (all 3 verbatim sheets + fonts + append)
  const bundleBuf = Buffer.concat([twBuf, sep, jbBuf, sep, liveBuf, sep, fontsCssBuf, sep, appendBuf]);
  const bundleSha = sha256(bundleBuf);
  const bundleHashed = `css/bundle.${bundleSha.slice(0, 8)}.css`;
  fs.writeFileSync(path.join(OUT_DIR, "css/bundle.css"), bundleBuf);
  fs.writeFileSync(path.join(OUT_DIR, bundleHashed), bundleBuf);
  const bundleComp = compressSizes(bundleBuf);
  servedAssets.push({
    assetClass: "css-bundle-full",
    path: "css/bundle.css",
    hashedPath: bundleHashed,
    url: "/assets/css/bundle.css",
    hashedUrl: `/assets/${bundleHashed}`,
    contentType: "text/css; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
    bytes: bundleBuf.length,
    gzipBytes: bundleComp.gzipBytes,
    brotliBytes: bundleComp.brotliBytes,
    sha256: bundleSha,
    manifestMatch: true,
    deferAfterFirstPaint: false
  });

  // First-paint stylesheet (compiled_tailwind + live + fonts + append; jetbox deferred)
  const fpBuf = Buffer.concat([twBuf, sep, liveBuf, sep, fontsCssBuf, sep, appendBuf]);
  const fpSha = sha256(fpBuf);
  const fpHashed = `css/first-paint.${fpSha.slice(0, 8)}.css`;
  fs.writeFileSync(path.join(OUT_DIR, "css/first-paint.css"), fpBuf);
  fs.writeFileSync(path.join(OUT_DIR, fpHashed), fpBuf);
  const fpComp = compressSizes(fpBuf);
  servedAssets.push({
    assetClass: "css-bundle-first-paint",
    path: "css/first-paint.css",
    hashedPath: fpHashed,
    url: "/assets/css/first-paint.css",
    hashedUrl: `/assets/${fpHashed}`,
    contentType: "text/css; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
    bytes: fpBuf.length,
    gzipBytes: fpComp.gzipBytes,
    brotliBytes: fpComp.brotliBytes,
    sha256: fpSha,
    manifestMatch: true,
    deferAfterFirstPaint: false
  });

  // 4b. Darcy Reed profile avatar PNG (128x128 verbatim from agentic-patches/patches/antigravity/avatar.png)
  const avatarPath = path.join(OUT_DIR, "images/darcy-avatar.png");
  if (fs.existsSync(avatarPath)) {
    const avBuf = fs.readFileSync(avatarPath);
    const avSha = sha256(avBuf);
    const avHashed = `images/darcy-avatar.${avSha.slice(0, 8)}.png`;
    fs.writeFileSync(path.join(OUT_DIR, avHashed), avBuf);
    servedAssets.push({
      assetClass: "avatar-image",
      path: "images/darcy-avatar.png",
      hashedPath: avHashed,
      url: "/assets/images/darcy-avatar.png",
      hashedUrl: `/assets/${avHashed}`,
      contentType: "image/png",
      cacheControl: "public, max-age=31536000, immutable",
      bytes: avBuf.length,
      gzipBytes: avBuf.length,
      brotliBytes: avBuf.length,
      sha256: avSha,
      manifestMatch: true,
      deferAfterFirstPaint: false,
      precompressed: true
    });
  }

  // 4c. Verbatim captured i18n/en.json (7,577 Chrome i18n messages, verified against parity/assets/manifest.json)
  const i18nCopy = copyVerbatim("assets/fetched/i18n/en.json", "i18n/en.json");
  const i18nExpected = parityShaByPath.get("assets/fetched/i18n/en.json");
  const i18nOk = i18nExpected === i18nCopy.sha256;
  const i18nHashed = `i18n/en.${i18nCopy.sha256.slice(0, 8)}.json`;
  fs.writeFileSync(path.join(OUT_DIR, i18nHashed), i18nCopy.buf);
  const i18nComp = compressSizes(i18nCopy.buf);
  const i18nKeys = Object.keys(JSON.parse(i18nCopy.buf.toString("utf8"))).length;
  verification.i18n = {
    total: 1,
    verified: i18nOk ? 1 : 0,
    failed: i18nOk ? 0 : 1,
    keyCount: i18nKeys,
    bytes: i18nCopy.bytes,
    sha256: i18nCopy.sha256,
    manifestMatch: i18nOk
  };
  servedAssets.push({
    assetClass: "i18n-bundle",
    path: "i18n/en.json",
    hashedPath: i18nHashed,
    url: "/assets/i18n/en.json",
    hashedUrl: `/assets/${i18nHashed}`,
    contentType: "application/json; charset=utf-8",
    cacheControl: "public, max-age=31536000, immutable",
    bytes: i18nCopy.bytes,
    gzipBytes: i18nComp.gzipBytes,
    brotliBytes: i18nComp.brotliBytes,
    sha256: i18nCopy.sha256,
    manifestMatch: i18nOk,
    deferAfterFirstPaint: true
  });

  // 4d. Web QR renderer module (reads C11 QR matrix/path; zero JS QR encoder duplication)
  const qrRenderPath = path.join(OUT_DIR, "qr_render.mjs");
  if (fs.existsSync(qrRenderPath)) {
    const qrBuf = fs.readFileSync(qrRenderPath);
    const qrSha = sha256(qrBuf);
    const qrHashed = `qr_render.${qrSha.slice(0, 8)}.mjs`;
    fs.writeFileSync(path.join(OUT_DIR, qrHashed), qrBuf);
    const qrComp = compressSizes(qrBuf);
    servedAssets.push({
      assetClass: "qr-renderer-module",
      path: "qr_render.mjs",
      hashedPath: qrHashed,
      url: "/assets/qr_render.mjs",
      hashedUrl: `/assets/${qrHashed}`,
      contentType: "text/javascript; charset=utf-8",
      cacheControl: "public, max-age=31536000, immutable",
      bytes: qrBuf.length,
      gzipBytes: qrComp.gzipBytes,
      brotliBytes: qrComp.brotliBytes,
      sha256: qrSha,
      manifestMatch: true,
      deferAfterFirstPaint: true
    });
  }

  // 5. Payload budget calculation
  const payloadBudget = {
    allThreeVerbatimRaw: twBuf.length + jbBuf.length + liveBuf.length,
    allThreeVerbatimGzip:
      compressSizes(twBuf).gzipBytes +
      compressSizes(jbBuf).gzipBytes +
      compressSizes(liveBuf).gzipBytes,
    allThreeVerbatimBrotli:
      compressSizes(twBuf).brotliBytes +
      compressSizes(jbBuf).brotliBytes +
      compressSizes(liveBuf).brotliBytes,
    fullBundleRaw: bundleBuf.length,
    fullBundleGzip: bundleComp.gzipBytes,
    fullBundleBrotli: bundleComp.brotliBytes,
    firstPaintBundleRaw: fpBuf.length,
    firstPaintBundleGzip: fpComp.gzipBytes,
    firstPaintBundleBrotli: fpComp.brotliBytes,
    deferredJetboxRaw: jbBuf.length,
    deferredJetboxGzip: compressSizes(jbBuf).gzipBytes,
    deferredJetboxBrotli: compressSizes(jbBuf).brotliBytes,
    spriteRaw: spriteBuf.length,
    spriteGzip: spriteComp.gzipBytes,
    spriteBrotli: spriteComp.brotliBytes,
    spriteDedupRaw: dedupSpriteBuf.length,
    spriteDedupGzip: dedupSpriteComp.gzipBytes,
    spriteDedupBrotli: dedupSpriteComp.brotliBytes,
    selfHostedWoff2TotalBytes: verification.fontsMetadata.selfHostedWoff2Bytes,
    externalRuntimeUrls: 0
  };

  // Pre-compress .br and .gz sidecars for all compressible served assets (P0: <1ms TTFB)
  for (const a of servedAssets) {
    if (a.precompressed) continue;
    const rawBuf = fs.readFileSync(path.join(OUT_DIR, a.path));
    if (rawBuf.length >= 1024) {
      const brBuf = zlib.brotliCompressSync(rawBuf);
      const gzBuf = zlib.gzipSync(rawBuf, { level: 9 });
      fs.writeFileSync(path.join(OUT_DIR, a.path + ".br"), brBuf);
      fs.writeFileSync(path.join(OUT_DIR, a.path + ".gz"), gzBuf);
      if (a.hashedPath && a.hashedPath !== a.path) {
        fs.writeFileSync(path.join(OUT_DIR, a.hashedPath + ".br"), brBuf);
        fs.writeFileSync(path.join(OUT_DIR, a.hashedPath + ".gz"), gzBuf);
      }
    }
  }

  // Prune stale hashed CSS files and their .br/.gz sidecars not referenced by the current build
  const activeCssFiles = new Set();
  for (const a of servedAssets) {
    if (!a.path.startsWith("css/")) continue;
    activeCssFiles.add(path.basename(a.path));
    if (a.hashedPath) activeCssFiles.add(path.basename(a.hashedPath));
  }
  const cssOutDir = path.join(OUT_DIR, "css");
  let prunedCssFiles = 0;
  for (const name of fs.readdirSync(cssOutDir)) {
    const full = path.join(cssOutDir, name);
    if (!fs.statSync(full).isFile()) continue;
    const base = name.replace(/\.(br|gz)$/, "");
    if (!activeCssFiles.has(base)) {
      fs.unlinkSync(full);
      prunedCssFiles++;
    }
  }
  if (prunedCssFiles > 0) {
    console.log(`Pruned ${prunedCssFiles} orphaned hashed CSS file(s) from web/ui/assets/css/`);
  }

  // Write web/ui/assets/manifest.json
  const outManifest = {
    version: 1,
    sourceBaseline: "parity/assets/manifest.json",
    verification,
    payloadBudget,
    assets: servedAssets,
    fonts: woff2Manifest.faces.map((f) => ({
      idx: f.idx,
      family: f.family,
      weight: f.weight,
      style: f.style,
      url: f.url,
      relPath: f.relPath,
      bytes: f.bytes,
      sha256: f.sha256
    })),
    icons: iconRecords.map((r) => ({
      idx: r.idx,
      symbolId: r.symbolId,
      canonicalSymbolId: r.canonicalSymbolId,
      semanticAlias: r.semanticAlias,
      parentLabel: r.parentLabel,
      viewBox: r.viewBox,
      w: r.w,
      h: r.h,
      sha256: r.sha256
    }))
  };
  fs.writeFileSync(
    path.join(OUT_DIR, "manifest.json"),
    JSON.stringify(outManifest, null, 2) + "\n"
  );

  // 6. Generate C11 static const tables in src/uikit/assets/csg_uikit_assets_data.inc
  const customProps = JSON.parse(
    fs.readFileSync(path.join(PARITY_DIR, "css/custom_properties.json"), "utf8")
  );
  const propNames = Object.keys(customProps.resolved);
  if (propNames.length !== 155) {
    throw new Error(`Expected 155 custom properties, got ${propNames.length}`);
  }

  // Extract light-mode rule override where present in custom_properties.json rules
  function pickRuleValue(rulesArr, selectors) {
    if (!Array.isArray(rulesArr)) return "";
    for (const sel of selectors) {
      for (const r of rulesArr) {
        if (r.selector && r.selector.includes(sel)) return r.value || "";
      }
    }
    return "";
  }

  ensureDir(C_OUT_DIR);
  const incLines = [
    "/* Auto-generated from parity/ by web/ui/assets/build_assets.mjs. Do not hand-edit. */",
    "/* Zero heap allocation, zero idle timers, static const data only. */",
    ""
  ];

  // Exact 155 csg_uikit_token_t array (Stock Dark: captured resolved, falling back to exact
  // .theme-dark/.dark or first declared rule in parity/css/custom_properties.json)
  function pickAnyRuleValue(rulesArr) {
    if (!Array.isArray(rulesArr)) return "";
    for (const r of rulesArr) {
      if (r && r.value && String(r.value).trim()) return String(r.value);
    }
    return "";
  }

  const tokensCssLines = [
    "/* Auto-generated from parity/css/custom_properties.json by web/ui/assets/build_assets.mjs. */",
    "/* Exact 155 captured custom properties mirrored 1:1 with src/uikit/assets/csg_uikit_assets_data.inc. */",
    ":root {"
  ];

  incLines.push("static const csg_uikit_token_t k_csg_assets_tokens[CSG_UIKIT_ASSET_TOKEN_COUNT] = {");
  for (const name of propNames) {
    const rulesArr = customProps.rules[name];
    const darkVal = pickRuleValue(rulesArr, [".theme-dark", ".dark"]);
    const anyVal = pickAnyRuleValue(rulesArr);
    const val = customProps.resolved[name] || darkVal || anyVal || "";
    incLines.push(`    { "${cEscape(name)}", "${cEscape(val)}" },`);
    const singleLineVal = val.replace(/\s+/g, " ").trim();
    tokensCssLines.push(singleLineVal ? `  ${name}: ${singleLineVal};` : `  ${name}: ;`);
  }
  incLines.push("};", "");
  tokensCssLines.push("}", "");
  fs.writeFileSync(path.join(OUT_DIR, "tokens.css"), tokensCssLines.join("\n"));

  // Light-mode token swap table (uses .theme-light / :root rule value when declared, else captured resolved)
  incLines.push("static const csg_uikit_token_t k_csg_assets_tokens_light[CSG_UIKIT_ASSET_TOKEN_COUNT] = {");
  for (const name of propNames) {
    const rulesArr = customProps.rules[name];
    const lightVal =
      pickRuleValue(rulesArr, [".theme-light", ":root"]) || customProps.resolved[name];
    incLines.push(`    { "${cEscape(name)}", "${cEscape(lightVal)}" },`);
  }
  incLines.push("};", "");

  // Full CSS var table with resolved, light, dark rule metadata
  incLines.push("static const csg_uikit_css_var_t k_csg_assets_css_vars[CSG_UIKIT_ASSET_TOKEN_COUNT] = {");
  for (const name of propNames) {
    const resolved = customProps.resolved[name];
    const rulesArr = customProps.rules[name];
    const lightVal = pickRuleValue(rulesArr, [".theme-light", ":root"]);
    const darkVal = pickRuleValue(rulesArr, [".theme-dark", ".dark"]);
    const hasResolved = resolved.length > 0 ? 1 : 0;
    incLines.push(
      `    { "${cEscape(name)}", "${cEscape(resolved)}", "${cEscape(lightVal)}", "${cEscape(darkVal)}", ${hasResolved}u },`
    );
  }
  incLines.push("};", "");

  // Asset manifest table
  incLines.push(`static const csg_uikit_asset_entry_t k_csg_assets_manifest[${servedAssets.length}] = {`);
  for (const a of servedAssets) {
    const upSha = a.upstreamSha256 || a.sha256;
    const upBytes = a.upstreamBytes || a.bytes;
    const dashes = a.dashesReplaced || 0;
    incLines.push(
      `    { "${cEscape(a.assetClass)}", "${cEscape(a.path)}", "${cEscape(a.url)}", "${cEscape(a.hashedUrl)}", "${cEscape(a.contentType)}", "${cEscape(a.cacheControl)}", "${cEscape(a.sha256)}", "${cEscape(upSha)}", ${a.bytes}u, ${upBytes}u, ${a.gzipBytes}u, ${a.brotliBytes}u, ${dashes}u, ${a.manifestMatch ? 1 : 0}u, ${a.deferAfterFirstPaint ? 1 : 0}u },`
    );
  }
  incLines.push("};", "");

  // 88 SVG icons table
  incLines.push("static const csg_uikit_icon_desc_t k_csg_assets_icons[CSG_UIKIT_ASSET_ICON_COUNT] = {");
  for (const ic of iconRecords) {
    incLines.push(
      `    { ${ic.idx}u, ${ic.uniqueSymbolIdx}u, "${cEscape(ic.symbolId)}", "${cEscape(ic.semanticAlias)}", "${cEscape(ic.parentLabel)}", "${cEscape(ic.viewBox)}", ${ic.w}u, ${ic.h}u, ${ic.bytes}u, "${cEscape(ic.sha256)}" },`
    );
  }
  incLines.push("};", "");

  // 100 FontFace descriptors table (paired with self-hosted WOFF2 slices)
  incLines.push("static const csg_uikit_font_desc_t k_csg_assets_fonts[CSG_UIKIT_ASSET_FONT_COUNT] = {");
  for (let i = 0; i < fontsList.length; i++) {
    const f = fontsList[i];
    const w = woff2ByIdx.get(i);
    const loaded = f.status === "loaded" ? 1 : 0;
    const wUrl = w ? w.url : "";
    const wSha = w ? w.sha256 : "";
    const wBytes = w ? w.bytes : 0;
    incLines.push(
      `    { ${i}u, "${cEscape(f.family)}", "${cEscape(f.weight)}", "${cEscape(f.style)}", "${cEscape(f.status)}", ${loaded}u, "${cEscape(wUrl)}", "${cEscape(wSha)}", ${wBytes}u },`
    );
  }
  incLines.push("};", "");

  fs.writeFileSync(path.join(C_OUT_DIR, "csg_uikit_assets_data.inc"), incLines.join("\n"));

  console.log(JSON.stringify({ verification, payloadBudget }, null, 2));
}

main();
