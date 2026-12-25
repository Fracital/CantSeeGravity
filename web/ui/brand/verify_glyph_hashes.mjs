#!/usr/bin/env node
/*
 * Standing glyph path-data hash verifier for web/ui/brand/svg/*.svg.
 * Compares every brand, header, download, joint, and model-family SVG path
 * against parity/reverse/bundles/main.js, parity/dom/live_dom.json, and
 * ~/.local/share/antigravity-patch/live.js (when present on host).
 * Fails with exit code 1 if any glyph is redrawn, simplified, or swapped.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const MAIN_JS = path.join(REPO_ROOT, "parity/reverse/bundles/main.js");
const LIVE_DOM = path.join(REPO_ROOT, "parity/dom/live_dom.json");
const LIVE_PATCH_JS = "/home/dev/.local/share/antigravity-patch/live.js";

function sha12(s) {
  return crypto.createHash("sha256").update(s).digest("hex").slice(0, 12);
}

function extractMainJsGlyph(mainJs, displayName) {
  const idx = mainJs.indexOf(`.displayName="${displayName}"`);
  if (idx === -1) throw new Error(`Missing ${displayName} in main.js`);
  const block = mainJs.slice(Math.max(0, idx - 1600), idx);
  const start = block.lastIndexOf('createElement("svg"');
  const sub = start >= 0 ? block.slice(start) : block;
  const viewBox = (sub.match(/viewBox:"([^"]+)"/) || [])[1] || "";
  const paths = [...sub.matchAll(/d:"([^"]+)"/g)].map((m) => m[1]);
  return { viewBox, d: paths.join("|"), offset: idx };
}

function extractSvgFile(relPath) {
  const txt = fs.readFileSync(path.join(REPO_ROOT, relPath), "utf8");
  const viewBox = (txt.match(/viewBox="([^"]+)"/) || [])[1] || "";
  const paths = [...txt.matchAll(/\bd="([^"]+)"/g)].map((m) => m[1]);
  return { txt, viewBox, d: paths.join("|") };
}

function main() {
  const mainJs = fs.readFileSync(MAIN_JS, "utf8");
  let checked = 0;
  let mismatches = 0;

  const mainChecks = [
    ["app-logo-menu-mark", "AntigravityIcon", "web/ui/brand/svg/antigravity-mark.svg"],
    ["app-logo-menu-chevron", "KeyboardArrowDownIcon", "web/ui/brand/svg/keyboard-arrow-down.svg"],
    ["header-install-download", "DownloadIcon", "web/ui/brand/svg/download-icon.svg"],
    ["google-g-logo", "GoogleGLogo", "web/ui/brand/svg/google-g-logo.svg"],
    ["chrome-product-icon", "ChromeProductIcon", "web/ui/brand/svg/chrome-product-icon.svg"],
    ["qr-copy", "ContentCopyIcon", "web/ui/brand/svg/qr-copy.svg"],
    ["qr-check", "CheckIcon", "web/ui/brand/svg/qr-check.svg"],
    ["qr-check-circle", "CheckCircleIcon", "web/ui/brand/svg/qr-check-circle.svg"],
    ["qr-camera", "PhotoCameraIcon", "web/ui/brand/svg/qr-camera.svg"],
    ["qr-key", "KeyIcon", "web/ui/brand/svg/qr-key.svg"],
    ["qr-refresh", "RefreshIcon", "web/ui/brand/svg/qr-refresh.svg"],
    ["qr-error", "ErrorIcon", "web/ui/brand/svg/qr-error.svg"],
    ["qr-shield-lock", "ShieldLockIcon", "web/ui/brand/svg/qr-shield-lock.svg"],
    ["qr-close", "CloseIcon", "web/ui/brand/svg/qr-close.svg"],
    ["qr-link", "LinkIcon", "web/ui/brand/svg/qr-link.svg"],
    ["qr-center-badge", "AntigravityIcon", "web/ui/brand/svg/qr-center-badge.svg"]
  ];

  for (const [name, displayName, relPath] of mainChecks) {
    const ref = extractMainJsGlyph(mainJs, displayName);
    const our = extractSvgFile(relPath);
    checked++;
    if (sha12(ref.d) !== sha12(our.d) || ref.viewBox !== our.viewBox) {
      console.error(
        `[FAIL] ${name}: ref=${sha12(ref.d)} (${ref.viewBox}) != our=${sha12(our.d)} (${our.viewBox}) in ${relPath}`
      );
      mismatches++;
    }
  }

  // Hotbox lit joint SVG vs parity/dom/live_dom.json
  const dom = JSON.parse(fs.readFileSync(LIVE_DOM, "utf8"));
  let refJoint = "";
  (function findJoint(node) {
    if (!node || typeof node !== "object" || refJoint) return;
    if (node.tag === "img" && node.attrs && typeof node.attrs.src === "string" && node.attrs.src.includes("jb-cone")) {
      refJoint = decodeURIComponent(node.attrs.src.replace(/^data:image\/svg\+xml;charset=utf-8,/, ""));
      return;
    }
    if (Array.isArray(node.children)) node.children.forEach(findJoint);
  })(dom);
  const ourJoint = fs.readFileSync(path.join(REPO_ROOT, "web/ui/brand/svg/john-book-joint.svg"), "utf8");
  checked++;
  if (!refJoint || sha12(refJoint) !== sha12(ourJoint)) {
    console.error(`[FAIL] titlebar-extension-shortcut (joint): ref=${sha12(refJoint)} != our=${sha12(ourJoint)}`);
    mismatches++;
  }

  // 22 model-family SVGs vs live.js (when present) and manifest.json SHA-256 (always)
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "manifest.json"), "utf8"));
  const hasLiveJs = fs.existsSync(LIVE_PATCH_JS);
  const liveJs = hasLiveJs ? fs.readFileSync(LIVE_PATCH_JS, "utf8") : "";
  const famAssets = manifest.assets.filter((a) => a.assetClass === "model-family-icon");
  for (const asset of famAssets) {
    const full = path.join(__dirname, asset.path);
    const buf = fs.readFileSync(full);
    const actualSha = crypto.createHash("sha256").update(buf).digest("hex");
    checked++;
    if (actualSha !== asset.sha256) {
      console.error(`[FAIL] ${asset.id}: sha256=${actualSha} != manifest=${asset.sha256}`);
      mismatches++;
      continue;
    }
    if (hasLiveJs) {
      const txt = buf.toString("utf8");
      const dList = [...txt.matchAll(/\bd="([^"]+)"/g)].map((m) => m[1]);
      const primList = [...txt.matchAll(/<(rect|circle|polyline|polygon|line)\b[^>]*>/g)].map((m) => m[0]);
      const ok = asset.id === "family-kali"
        ? liveJs.includes("KALI_LOGO_DATA_URI")
        : dList.length > 0
          ? dList.every((d) => liveJs.includes(d))
          : primList.length > 0 && primList.every((p) => liveJs.includes(p));
      if (!ok) {
        console.error(`[FAIL] ${asset.id}: SVG geometry not found verbatim in ${LIVE_PATCH_JS}`);
        mismatches++;
      }
    }
  }

  if (mismatches > 0) {
    console.error(`[FAIL] verify_glyph_hashes.mjs: checked=${checked} mismatches=${mismatches}`);
    process.exit(1);
  }
  console.log(
    `[PASS] verify_glyph_hashes.mjs: checked=${checked} mismatches=0 mainJs=${mainChecks.length} liveDom=1 familyIcons=${famAssets.length} liveJsCrossCheck=${hasLiveJs}`
  );
}

main();
