#!/usr/bin/env node
// Emits static SPA route entrypoints under dist/web/<route>/index.html (plus .br/.gz)
// with root-relative asset URLs and /csg_runtime.js route/WASM hydration so every
// captured route resolves directly on static hosts and survives reload.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const distDir = process.argv[2] || "dist/web";
const indexPath = path.join(distDir, "index.html");
if (!fs.existsSync(indexPath)) {
  console.error(`[emit-routes] missing ${indexPath}`);
  process.exit(1);
}

const ROUTES = [
  "auth",
  "oauth-callback",
  "plugins",
  "plugins/browse",
  "plugins/installed",
  "customizations",
  "customizations/installed",
  "settings",
  "settings-standalone",
];

let html = fs.readFileSync(indexPath, "utf8");

// Ensure top-level shell assets use root-relative URLs so nested routes work.
html = html
  .replace(/href="shell_append\.css"/g, 'href="/shell_append.css"')
  .replace(/href="styles\.css"/g, 'href="/styles.css"')
  .replace(/src="holiday_snow\.js"/g, 'src="/holiday_snow.js"')
  .replace(/src="shell_hydrate\.js"/g, 'src="/shell_hydrate.js"')
  .replace(/src="csg_runtime\.js"/g, 'src="/csg_runtime.js"');

// Ensure /csg_runtime.js is loaded once on both root and route shells.
if (!html.includes('src="/csg_runtime.js"')) {
  html = html.replace(
    "</body>",
    '  <script type="module" defer src="/csg_runtime.js"></script>\n</body>'
  );
}

// Update root dist/web/index.html so root and nested routes stay identical.
fs.writeFileSync(indexPath, html, "utf8");

let written = 0;
for (const route of ROUTES) {
  const dir = path.join(distDir, route);
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, "index.html");
  fs.writeFileSync(out, html, "utf8");
  const raw = Buffer.from(html, "utf8");
  fs.writeFileSync(
    `${out}.br`,
    zlib.brotliCompressSync(raw, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
    })
  );
  fs.writeFileSync(`${out}.gz`, zlib.gzipSync(raw, { level: 9 }));
  written++;
}

console.log(`[emit-routes] routes=${written} root_updated=1`);
