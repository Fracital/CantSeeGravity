#!/usr/bin/env node
/*
 * Standing glass-token build gate for CantSeeGravity.
 * Fails non-zero if required captured glass/z-index tokens are missing or altered,
 * or if shell_append.css re-introduces an opaque !important fill over a glass panel.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");

const appendCss = fs.readFileSync(path.join(__dirname, "css/append.css"), "utf8");
const compiledTailwindCss = fs.existsSync(path.join(__dirname, "css/compiled_tailwind.css"))
  ? fs.readFileSync(path.join(__dirname, "css/compiled_tailwind.css"), "utf8")
  : "";
const liveCss = fs.existsSync(path.join(__dirname, "css/live.css"))
  ? fs.readFileSync(path.join(__dirname, "css/live.css"), "utf8")
  : "";
const combinedCss = `${appendCss}\n${liveCss}\n${compiledTailwindCss}`;
const customProps = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "parity/css/custom_properties.json"), "utf8")
);

const REQUIRED_TOKENS = {
  "--agy-panel-blur": "10px",
  "--csg-glass-blur": "min(var(--agy-panel-blur, 10px), 12px)",
  "--csg-glass-blur-tabstrip": "22px",
  "--csg-glass-blur-menu": "20px",
  "--csg-glass-saturate-tabstrip": "145%",
  "--csg-glass-saturate-menu": "160%",
  "--glass-border": customProps.resolved["--glass-border"],
  "--glass-highlight": customProps.resolved["--glass-highlight"],
  "--csg-border-width": "1px",
  "--border": customProps.resolved["--border"],
  "--card-border": customProps.resolved["--card-border"],
  "--card-edge": "rgb(255 255 255 / 0.1)",
  "--card-radius": "0.75rem",
  "--sash-line": "rgb(255 255 255 / 0.22)",
  "--sash-glow": "rgb(255 255 255 / 0.05)",
  "--nux-composer-radius": "var(--nux-radius-xl)",
  "--nux-composer-frame-radius": "calc(var(--nux-composer-radius) + 1px)",
  "--csg-z-bg-host": "0",
  "--csg-z-composer-card": "1",
  "--csg-z-snow-overlay": "2",
  "--csg-z-tabstrip": "99980",
  "--csg-z-modal": "99999",
  "--csg-z-menu": "2147482000",
  "--csg-z-ctx-menu": "2147483000",
  "--csg-qr-modal-w": "560px",
  "--csg-qr-modal-radius": "12px",
  "--csg-qr-size": "240px",
  "--csg-qr-bg": "#ffffff",
  "--csg-qr-fg": "#0d0d11",
  "--csg-qr-quiet-zone": "4"
};

let checked = 0;
let failures = 0;

for (const [token, expected] of Object.entries(REQUIRED_TOKENS)) {
  const re = new RegExp(`${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*:\\s*([^;]+);`, "g");
  const matches = [...combinedCss.matchAll(re)].map((x) => x[1].replace(/\s+/g, " ").trim());
  checked++;
  const actual = matches.includes(expected) ? expected : (matches[0] ?? null);
  if (actual !== expected) {
    console.error(`[FAIL] ${token}: expected="${expected}" actual="${actual}"`);
    failures++;
  }
}

// Check shell_append.css does not re-introduce opaque solid !important fills on glass panels
const shellAppendPath = path.join(REPO_ROOT, "web/ui/shell/shell_append.css");
if (fs.existsSync(shellAppendPath)) {
  const shellCss = fs.readFileSync(shellAppendPath, "utf8");
  const forbidden = [
    { name: "opaque_tabstrip", re: /#agy-browser-tabstrip[^{]*\{[^}]*background(?:-color)?:\s*#[0-9a-fA-F]{3,8}\s*!important/ },
    { name: "opaque_sidebar_92", re: /#sidebar-pane[^{]*\{[^}]*rgba\(\s*11\s*,\s*29\s*,\s*21\s*,\s*0\.92\s*\)\s*!important/ }
  ];
  for (const f of forbidden) {
    checked++;
    if (f.re.test(shellCss)) {
      console.error(`[FAIL] shell_append.css contains forbidden opaque glass override: ${f.name}`);
      failures++;
    }
  }
}

assert.equal(failures, 0, `verify_glass_tokens failed with ${failures} error(s)`);
console.log(`[PASS] verify_glass_tokens: checked=${checked} failures=0 (all captured glass + z-index tokens intact)`);
