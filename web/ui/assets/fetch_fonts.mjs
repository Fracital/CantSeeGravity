#!/usr/bin/env node
/*
 * Self-hosts all 100 captured Google Fonts woff2 slices from the exact CSS2 URL
 * in parity/reverse/bundles/main.js into web/ui/assets/fonts/woff2/.
 * Pure Node.js standard library only (zero npm/npx).
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CSS2_URL =
  "https://fonts.googleapis.com/css2?family=Google+Sans:ital,wght@0,400..700;1,400..700&family=Google+Sans+Code:ital,wght@0,300..800;1,300..800&family=Google+Sans+Flex:ROND,opsz,slnt,wdth,wght@0..100,6..144,-10..0,92..100,100..1000&family=Inter:ital,opsz,wght@0,14..32,100..900;1,14..32,100..900&display=swap";
const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const WOFF2_DIR = path.join(__dirname, "fonts/woff2");
const MANIFEST_OUT = path.join(__dirname, "fonts/woff2_manifest.json");

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function slug(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function main() {
  fs.mkdirSync(WOFF2_DIR, { recursive: true });
  const resp = await fetch(CSS2_URL, { headers: { "User-Agent": UA } });
  if (!resp.ok) {
    throw new Error(`Failed to fetch Google Fonts CSS2: HTTP ${resp.status}`);
  }
  const css = await resp.text();
  const blocks = css.match(/@font-face\s*\{[^}]*\}/g) || [];
  if (blocks.length !== 100) {
    throw new Error(`Expected 100 @font-face blocks, got ${blocks.length}`);
  }

  const faces = [];
  let totalBytes = 0;

  // Fetch in bounded parallel batches of 10
  for (let i = 0; i < blocks.length; i += 10) {
    const batch = blocks.slice(i, i + 10);
    const results = await Promise.all(
      batch.map(async (block, offset) => {
        const idx = i + offset;
        const famM = block.match(/font-family:\s*'([^']+)'/);
        const styleM = block.match(/font-style:\s*([^;]+);/);
        const weightM = block.match(/font-weight:\s*([^;]+);/);
        const rangeM = block.match(/unicode-range:\s*([^;]+);/);
        const urlM = block.match(/url\((https:\/\/[^)]+\.woff2)\)/);
        if (!famM || !urlM) {
          throw new Error(`Malformed @font-face block at index ${idx}`);
        }
        const family = famM[1].trim();
        const style = styleM ? styleM[1].trim() : "normal";
        const weight = weightM ? weightM[1].trim() : "400";
        const unicodeRange = rangeM ? rangeM[1].trim() : "";
        const remoteUrl = urlM[1];

        const fResp = await fetch(remoteUrl, { headers: { "User-Agent": UA } });
        if (!fResp.ok) {
          throw new Error(`Failed to fetch font ${idx} (${remoteUrl}): HTTP ${fResp.status}`);
        }
        const buf = Buffer.from(await fResp.arrayBuffer());
        // Verify wOF2 magic bytes (0x77 0x4f 0x46 0x32)
        if (buf.length < 4 || buf.toString("ascii", 0, 4) !== "wOF2") {
          throw new Error(`Invalid WOFF2 magic at index ${idx}`);
        }
        const hash = sha256(buf);
        const idxStr = String(idx).padStart(2, "0");
        const fileName = `${slug(family)}-${idxStr}.${hash.slice(0, 8)}.woff2`;
        const outPath = path.join(WOFF2_DIR, fileName);
        fs.writeFileSync(outPath, buf);
        return {
          idx,
          family,
          style,
          weight,
          unicodeRange,
          fileName,
          relPath: `fonts/woff2/${fileName}`,
          url: `/assets/fonts/woff2/${fileName}`,
          bytes: buf.length,
          sha256: hash
        };
      })
    );
    for (const r of results) {
      totalBytes += r.bytes;
      faces.push(r);
    }
  }

  faces.sort((a, b) => a.idx - b.idx);
  const manifest = {
    sourceUrl: CSS2_URL,
    count: faces.length,
    totalBytes,
    faces
  };
  fs.writeFileSync(MANIFEST_OUT, JSON.stringify(manifest, null, 2) + "\n");
  console.log(
    `[OK] Self-hosted ${faces.length}/100 WOFF2 font slices (${totalBytes} bytes total) into web/ui/assets/fonts/woff2/`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
