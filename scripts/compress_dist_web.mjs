#!/usr/bin/env node
// Generates pre-compressed .br and .gz sidecars for top-level dist/web/ assets
// plus /ui/ and /stomp/ assets (>= 10 KB) so holyWisp edge serves Brotli/Gzip
// directly without runtime CPU cost.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const distDir = process.argv[2] || "dist/web";
const topTargets = [
  "index.html",
  "cantseegravity.wasm",
  "csg_hot.wasm",
  "csg_dusk.wasm",
  "csg_runtime.js",
  "sw.js",
  "pwa_install.js",
  "profile_dropdown.js",
  "sidebar_projects.js",
  "manifest.webmanifest",
  "shell_append.css",
  "sash_parity.css",
  "shell_hydrate.js",
  "holiday_snow.js",
  "styles.css",
];

const SUBDIR_MIN_BYTES = 10 * 1024;
const COMPRESSIBLE_EXTS = new Set([".js", ".mjs", ".css", ".json", ".wasm", ".svg", ".html"]);

let rawTotal = 0;
let brTotal = 0;
let gzTotal = 0;
let count = 0;
let pruned = 0;

function compressFile(full) {
  const srcStat = fs.statSync(full);
  const brPath = `${full}.br`;
  const gzPath = `${full}.gz`;
  if (
    fs.existsSync(brPath) &&
    fs.existsSync(gzPath) &&
    fs.statSync(brPath).mtimeMs >= srcStat.mtimeMs &&
    fs.statSync(gzPath).mtimeMs >= srcStat.mtimeMs
  ) {
    rawTotal += srcStat.size;
    brTotal += fs.statSync(brPath).size;
    gzTotal += fs.statSync(gzPath).size;
    count++;
    return;
  }
  const raw = fs.readFileSync(full);
  const br = zlib.brotliCompressSync(raw, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  const gz = zlib.gzipSync(raw, { level: 9 });
  fs.writeFileSync(brPath, br);
  fs.writeFileSync(gzPath, gz);
  rawTotal += raw.length;
  brTotal += br.length;
  gzTotal += gz.length;
  count++;
}

function pruneOrphanSidecars(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      pruneOrphanSidecars(full);
    } else if (ent.isFile() && (ent.name.endsWith(".br") || ent.name.endsWith(".gz"))) {
      const srcPath = full.slice(0, -3);
      if (!fs.existsSync(srcPath)) {
        fs.unlinkSync(full);
        pruned++;
      }
    }
  }
}

function walkSubdir(dir) {
  if (!fs.existsSync(dir)) return;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === "upstream" || ent.name === "pristine") continue;
      walkSubdir(full);
    } else if (ent.isFile()) {
      if (ent.name.endsWith(".br") || ent.name.endsWith(".gz")) continue;
      const ext = path.extname(ent.name);
      if (!COMPRESSIBLE_EXTS.has(ext)) continue;
      const st = fs.statSync(full);
      if (st.size >= SUBDIR_MIN_BYTES) {
        compressFile(full);
      } else {
        // Prune stale sidecars if an asset shrank below the threshold.
        for (const sfx of [".br", ".gz"]) {
          const sc = `${full}${sfx}`;
          if (fs.existsSync(sc)) {
            fs.unlinkSync(sc);
            pruned++;
          }
        }
      }
    }
  }
}

pruneOrphanSidecars(distDir);

for (const name of topTargets) {
  const full = path.join(distDir, name);
  if (!fs.existsSync(full)) continue;
  compressFile(full);
}

walkSubdir(path.join(distDir, "ui"));
walkSubdir(path.join(distDir, "stomp"));
walkSubdir(path.join(distDir, "assets/css"));

console.log(
  `[compress-web] files=${count} pruned=${pruned} raw=${rawTotal}B br=${brTotal}B gz=${gzTotal}B`
);
