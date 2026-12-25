#!/usr/bin/env node
// Emits a deterministic served-file manifest (dist/web/dist_manifest.json)
// containing every served file's path, exact byte count, and SHA-256 hash,
// plus a reproducible tree_sha256 over the sorted entries.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const distDir = path.resolve(process.argv[2] || "dist/web");
const outPath = path.join(distDir, "dist_manifest.json");

function walk(dir, relPrefix = "") {
  const out = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const ent of entries) {
    const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      out.push(...walk(full, rel));
    } else if (ent.isFile()) {
      if (rel === "dist_manifest.json") continue;
      const buf = fs.readFileSync(full);
      const sha256 = crypto.createHash("sha256").update(buf).digest("hex");
      out.push({ path: `/${rel}`, bytes: buf.length, sha256 });
    }
  }
  return out;
}

const files = walk(distDir);
let totalBytes = 0;
let sidecarCount = 0;
let rawFileCount = 0;
const treeHash = crypto.createHash("sha256");

for (const f of files) {
  totalBytes += f.bytes;
  if (f.path.endsWith(".br") || f.path.endsWith(".gz")) {
    sidecarCount++;
  } else {
    rawFileCount++;
  }
  treeHash.update(`${f.path}\0${f.bytes}\0${f.sha256}\n`);
}

const treeSha256 = treeHash.digest("hex");
const manifest = {
  schema: "csg.dist_manifest.v1",
  root: "dist/web",
  file_count: files.length,
  raw_file_count: rawFileCount,
  sidecar_count: sidecarCount,
  total_bytes: totalBytes,
  tree_sha256: treeSha256,
  files,
};

fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
console.log(
  `[dist-manifest] files=${files.length} (raw=${rawFileCount} sidecars=${sidecarCount}) total_bytes=${totalBytes} tree_sha256=${treeSha256.slice(0, 16)}`
);
