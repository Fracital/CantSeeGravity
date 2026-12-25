#!/usr/bin/env node
// Generates pre-compressed .br and .gz sidecars for top-level dist/web/ assets
// so holyWisp edge serves Brotli/Gzip directly without runtime CPU cost.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const distDir = process.argv[2] || "dist/web";
const targets = [
  "index.html",
  "cantseegravity.wasm",
  "csg_runtime.js",
  "sw.js",
  "pwa_install.js",
  "profile_dropdown.js",
  "sidebar_projects.js",
  "manifest.webmanifest",
  "shell_append.css",
  "shell_hydrate.js",
  "holiday_snow.js",
  "styles.css",
];

let rawTotal = 0;
let brTotal = 0;
let gzTotal = 0;
let count = 0;

for (const name of targets) {
  const full = path.join(distDir, name);
  if (!fs.existsSync(full)) continue;
  const raw = fs.readFileSync(full);
  const br = zlib.brotliCompressSync(raw, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  const gz = zlib.gzipSync(raw, { level: 9 });
  fs.writeFileSync(`${full}.br`, br);
  fs.writeFileSync(`${full}.gz`, gz);
  rawTotal += raw.length;
  brTotal += br.length;
  gzTotal += gz.length;
  count++;
}

console.log(
  `[compress-web] files=${count} raw=${rawTotal}B br=${brTotal}B gz=${gzTotal}B`
);
