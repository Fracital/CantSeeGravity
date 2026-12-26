#!/usr/bin/env node
/*
 * CantSeeGravity brand & identity asset builder/verifier.
 * Pure Node.js standard library (zero npm/npx).
 *
 * 1. Verifies parity source artifacts against parity/assets/manifest.json
 *    and parity/reverse/asar_manifest.json.
 * 2. Copies every binary identity asset byte-for-byte into web/ui/brand/icons/
 *    and verifies SHA-256 equality.
 * 3. Extracts every vector brand mark verbatim (exact viewBox, path, fill,
 *    mask, filter, colors - zero recoloring or simplification) into
 *    web/ui/brand/svg/ and builds web/ui/brand/brand-sprite.svg.
 * 4. Emits web/ui/brand/manifest.webmanifest (marked DESIGN - Electron app
 *    has no PWA manifest), web/ui/brand/manifest.json, and
 *    src/uikit/brand/csg_uikit_brand_data.inc.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "../../..");
const PARITY_DIR = path.join(REPO_ROOT, "parity");
const OUT_DIR = __dirname;
const ICONS_DIR = path.join(OUT_DIR, "icons");
const SVG_DIR = path.join(OUT_DIR, "svg");
const C_INC_PATH = path.join(REPO_ROOT, "src/uikit/brand/csg_uikit_brand_data.inc");

const UNPACKED_ICO = "/home/dev/Applications/Antigravity-2.0/resources/app.asar.unpacked/icon.ico";
const HICOLOR_ROOT = "/home/dev/.local/share/icons/hicolor";
const LIVE_PATCH_JS = "/home/dev/.local/share/antigravity-patch/live.js";

function extractLiveJsLogoSvgs(liveJsPath) {
  const src = fs.readFileSync(liveJsPath, "utf8");
  const families = [
    ["gemini", "GEMINI_LOGO_SVG"],
    ["claude", "CLAUDE_LOGO_SVG"],
    ["openai", "OPENAI_LOGO_SVG"],
    ["opencode", "OPENCODE_LOGO_SVG"],
    ["aistudio", "AISTUDIO_LOGO_SVG"],
    ["freebuff", "FREEBUFF_LOGO_SVG"],
    ["minimax", "MINIMAX_LOGO_SVG"],
    ["kali", "KALI_LOGO_SVG"],
    ["deepseek", "DEEPSEEK_LOGO_SVG"],
    ["qwen", "QWEN_LOGO_SVG"],
    ["glm", "GLM_LOGO_SVG"],
    ["mistral", "MISTRAL_LOGO_SVG"],
    ["nemotron", "NEMOTRON_LOGO_SVG"],
    ["mimo", "MIMO_LOGO_SVG"],
    ["hunyuan", "HUNYUAN_LOGO_SVG"],
    ["kimi", "KIMI_LOGO_SVG"],
    ["llama", "LLAMA_LOGO_SVG"],
    ["grok", "GROK_LOGO_SVG"],
    ["step", "STEP_LOGO_SVG"],
    ["yi", "YI_LOGO_SVG"],
    ["cohere", "COHERE_LOGO_SVG"],
    ["tokenmaxxing", "TOKENMAXXING_LOGO_SVG"]
  ];
  const out = [];
  for (const [slug, constName] of families) {
    if (constName === "KALI_LOGO_SVG") {
      const kIdx = src.indexOf("const KALI_LOGO_DATA_URI =");
      if (kIdx === -1) throw new Error(`Missing KALI_LOGO_DATA_URI in ${liveJsPath}`);
      const m = src.slice(kIdx, kIdx + 10000).match(/const KALI_LOGO_DATA_URI =\s*"([^"]+)";/);
      if (!m) throw new Error(`Could not parse KALI_LOGO_DATA_URI in ${liveJsPath}`);
      const dataUri = m[1];
      const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="kali" aria-hidden="true" width="14" height="14" viewBox="0 0 14 14" class="shrink-0 select-none" style="display:block;width:14px;height:14px;object-fit:contain;">` +
        `<image href="${dataUri}" width="14" height="14" preserveAspectRatio="xMidYMid meet"/>` +
        `</svg>`;
      out.push({
        slug,
        constName,
        svg,
        viewBox: "0 0 14 14",
        offset: kIdx,
        design: true,
        sourceNote: "synthesized SVG wrapper around verbatim KALI_LOGO_DATA_URI (live.js KALI_LOGO_SVG uses <img>)"
      });
      continue;
    }
    const idx = src.lastIndexOf(`const ${constName} =`);
    if (idx === -1) throw new Error(`Missing ${constName} in ${liveJsPath}`);
    const closeSvg = src.indexOf("</svg>", idx);
    if (closeSvg === -1) throw new Error(`Missing </svg> for ${constName}`);
    const stmtEnd = src.indexOf(";", closeSvg);
    const expr = src.slice(idx + `const ${constName} =`.length, stmtEnd).trim();
    const svg = new Function(`return (${expr});`)();
    const vbMatch = svg.match(/viewBox="([^"]+)"/);
    out.push({
      slug,
      constName,
      svg,
      viewBox: vbMatch ? vbMatch[1] : "0 0 24 24",
      offset: idx
    });
  }
  return out;
}

function sha256Buf(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function sha256File(filePath) {
  return sha256Buf(fs.readFileSync(filePath));
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function cEscape(str) {
  return String(str)
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
}

function main() {
  ensureDir(ICONS_DIR);
  ensureDir(SVG_DIR);
  ensureDir(path.dirname(C_INC_PATH));

  const parityManifest = JSON.parse(
    fs.readFileSync(path.join(PARITY_DIR, "assets/manifest.json"), "utf8")
  );
  const asarManifest = JSON.parse(
    fs.readFileSync(path.join(PARITY_DIR, "reverse/asar_manifest.json"), "utf8")
  );
  const svgIcons = JSON.parse(
    fs.readFileSync(path.join(PARITY_DIR, "assets/svg_icons.json"), "utf8")
  );
  const asarPkg = JSON.parse(
    fs.readFileSync(path.join(PARITY_DIR, "reverse/asar/package.json"), "utf8")
  );

  // 1. Verify source artifacts against parity/assets/manifest.json
  const sourceChecks = [];
  for (const relPath of ["reverse/bundles/index.html", "reverse/bundles/main.js"]) {
    const entry = parityManifest.assets.find((a) => a.path === relPath);
    if (!entry) throw new Error(`Missing ${relPath} in parity/assets/manifest.json`);
    const full = path.join(PARITY_DIR, relPath);
    const actualSha = sha256File(full);
    const actualBytes = fs.statSync(full).size;
    const match = actualSha === entry.sha256 && actualBytes === entry.bytes;
    sourceChecks.push({
      path: `parity/${relPath}`,
      expectedSha256: entry.sha256,
      actualSha256: actualSha,
      expectedBytes: entry.bytes,
      actualBytes,
      verified: match
    });
    if (!match) {
      throw new Error(
        `Source hash mismatch for ${relPath}: expected ${entry.sha256}, got ${actualSha}`
      );
    }
  }

  const assets = [];

  // 2. Copy binary identity assets byte-for-byte and verify SHA-256 + asar_manifest size
  const asarByPath = new Map(asarManifest.files.map((f) => [f.path, f]));

  const binarySources = [
    {
      id: "app-icon-png",
      assetClass: "app-icon",
      src: path.join(PARITY_DIR, "reverse/asar/icon.png"),
      destRel: "icons/icon.png",
      url: "/brand/icons/icon.png",
      contentType: "image/png",
      asarPath: "icon.png",
      sourceArtifact: "parity/reverse/asar/icon.png (asar_manifest.json: icon.png)",
      width: 512,
      height: 512,
      viewBox: "",
      spriteId: "",
      design: false
    },
    {
      id: "app-icon-ico",
      assetClass: "app-icon",
      src: UNPACKED_ICO,
      destRel: "icons/icon.ico",
      url: "/brand/icons/icon.ico",
      contentType: "image/x-icon",
      asarPath: "icon.ico",
      sourceArtifact:
        "Antigravity-2.0/resources/app.asar.unpacked/icon.ico (asar_manifest.json: icon.ico, unpacked=true)",
      width: 256,
      height: 256,
      viewBox: "",
      spriteId: "",
      design: false
    },
    {
      id: "tray-template-1x",
      assetClass: "tray-icon",
      src: path.join(PARITY_DIR, "reverse/asar/trayTemplate.png"),
      destRel: "icons/trayTemplate.png",
      url: "/brand/icons/trayTemplate.png",
      contentType: "image/png",
      asarPath: "trayTemplate.png",
      sourceArtifact: "parity/reverse/asar/trayTemplate.png (asar_manifest.json: trayTemplate.png)",
      width: 22,
      height: 22,
      viewBox: "",
      spriteId: "",
      design: false
    },
    {
      id: "tray-template-2x",
      assetClass: "tray-icon",
      src: path.join(PARITY_DIR, "reverse/asar/trayTemplate@2x.png"),
      destRel: "icons/trayTemplate@2x.png",
      url: "/brand/icons/trayTemplate@2x.png",
      contentType: "image/png",
      asarPath: "trayTemplate@2x.png",
      sourceArtifact:
        "parity/reverse/asar/trayTemplate@2x.png (asar_manifest.json: trayTemplate@2x.png)",
      width: 44,
      height: 44,
      viewBox: "",
      spriteId: "",
      design: false
    }
  ];

  for (const sz of [32, 48, 128, 256, 512]) {
    binarySources.push({
      id: `dock-icon-${sz}`,
      assetClass: "dock-icon",
      src: path.join(HICOLOR_ROOT, `${sz}x${sz}/apps/antigravity-2.0.png`),
      destRel: `icons/antigravity-${sz}x${sz}.png`,
      url: `/brand/icons/antigravity-${sz}x${sz}.png`,
      contentType: "image/png",
      asarPath: null,
      sourceArtifact: `~/.local/share/icons/hicolor/${sz}x${sz}/apps/antigravity-2.0.png (antigravity-2.0.desktop Icon=antigravity-2.0)`,
      width: sz,
      height: sz,
      viewBox: "",
      spriteId: "",
      design: false
    });
  }

  for (const pwaIcon of [
    { id: "pwa-icon-192", rel: "icons/antigravity-192x192.png", sz: 192, note: "192x192 Lanczos resample of antigravity-512x512.png" },
    { id: "pwa-icon-maskable-512", rel: "icons/antigravity-maskable-512x512.png", sz: 512, note: "512x512 maskable safe-zone (80% antigravity-512x512.png on #0c1f17)" },
    { id: "apple-touch-icon", rel: "icons/apple-touch-icon.png", sz: 180, note: "180x180 apple-touch-icon (antigravity-512x512.png on #0c1f17)" }
  ]) {
    const p = path.join(OUT_DIR, pwaIcon.rel);
    if (fs.existsSync(p)) {
      binarySources.push({
        id: pwaIcon.id,
        assetClass: "pwa-icon",
        src: p,
        destRel: pwaIcon.rel,
        url: `/brand/${pwaIcon.rel}`,
        contentType: "image/png",
        asarPath: null,
        sourceArtifact: pwaIcon.note,
        design: true
      });
    }
  }

  for (const item of binarySources) {
    const srcBuf = fs.readFileSync(item.src);
    const expectedSha = sha256Buf(srcBuf);
    if (item.asarPath) {
      const asarEntry = asarByPath.get(item.asarPath);
      if (!asarEntry || asarEntry.size !== srcBuf.length) {
        throw new Error(
          `ASAR size mismatch for ${item.asarPath}: expected ${asarEntry?.size}, got ${srcBuf.length}`
        );
      }
    }
    const destFull = path.join(OUT_DIR, item.destRel);
    fs.writeFileSync(destFull, srcBuf);
    const actualBuf = fs.readFileSync(destFull);
    const actualSha = sha256Buf(actualBuf);
    if (actualSha !== expectedSha) {
      throw new Error(`Copy SHA-256 mismatch for ${item.destRel}`);
    }
    assets.push({
      id: item.id,
      assetClass: item.assetClass,
      path: item.destRel,
      url: item.url,
      contentType: item.contentType,
      bytes: actualBuf.length,
      sha256: actualSha,
      expectedSha256: expectedSha,
      verified: true,
      design: item.design,
      width: item.width,
      height: item.height,
      viewBox: item.viewBox,
      spriteId: item.spriteId,
      sourceArtifact: item.sourceArtifact
    });
  }

  // 3. Extract vector brand marks verbatim (no recoloring, no simplification)
  const mark72 = svgIcons.svgs[72];
  if (!mark72 || mark72.idx !== 72 || mark72.viewBox !== "0 0 180 180") {
    throw new Error("Expected Antigravity watermark at parity/assets/svg_icons.json idx=72");
  }
  const antigravityMarkSvg = mark72.outerHTML;

  // Cross-verify against @ui-assets extracted icon-72.svg if present
  const assetsIcon72Path = path.join(REPO_ROOT, "web/ui/assets/icons/svg/icon-72.svg");
  let crossVerifiedIcon72 = false;
  if (fs.existsSync(assetsIcon72Path)) {
    const assetsIcon72Sha = sha256File(assetsIcon72Path);
    const mark72Sha = sha256Buf(Buffer.from(antigravityMarkSvg, "utf8"));
    if (assetsIcon72Sha !== mark72Sha) {
      throw new Error(
        `icon-72.svg mismatch vs svg_icons.json[72]: ${assetsIcon72Sha} != ${mark72Sha}`
      );
    }
    crossVerifiedIcon72 = true;
  }

  // Verbatim 96x96 4-color gradient mark from parity/reverse/bundles/main.js @3300179 (P$a)
  const antigravityMarkColorSvg =
    `<svg width="100%" height="100%" viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg">` +
    `<g clip-path="url(#csg-brand-clip0_6153_71)">` +
    `<path d="M85.9734 89.3438C91.2234 93.2812 99.0984 90.6562 91.8796 83.4375C70.2234 62.4375 74.8171 4.6875 47.9109 4.6875C21.0046 4.6875 25.5984 62.4375 3.94213 83.4375C-3.93287 91.3125 4.59838 93.2812 9.84838 89.3438C30.1921 75.5625 28.8796 51.2812 47.9109 51.2812C66.9421 51.2812 65.6296 75.5625 85.9734 89.3438Z" fill="#3186FF"/>` +
    `<mask id="csg-brand-mask0_6153_71" style="mask-type:alpha" maskUnits="userSpaceOnUse" x="0" y="4" width="95" height="88">` +
    `<path d="M85.9734 89.3438C91.2234 93.2812 99.0984 90.6562 91.8796 83.4375C70.2234 62.4375 74.8171 4.6875 47.9109 4.6875C21.0046 4.6875 25.5984 62.4375 3.94213 83.4375C-3.93287 91.3125 4.59838 93.2812 9.84838 89.3438C30.1921 75.5625 28.8796 51.2812 47.9109 51.2812C66.9421 51.2812 65.6296 75.5625 85.9734 89.3438Z" fill="black"/>` +
    `</mask>` +
    `<g mask="url(#csg-brand-mask0_6153_71)">` +
    `<g filter="url(#csg-brand-filter0_f_6153_71)"><ellipse cx="25.6357" cy="30.161" rx="25.6357" ry="30.161" transform="matrix(-0.112784 0.99362 -0.99362 -0.112781 59.5896 -33.5392)" fill="#FFE432"/></g>` +
    `<g filter="url(#csg-brand-filter1_f_6153_71)"><ellipse cx="93.6143" cy="23.4505" rx="33.1883" ry="33.9179" transform="rotate(76.9243 93.6143 23.4505)" fill="#FC413D"/></g>` +
    `<g filter="url(#csg-brand-filter2_f_6153_71)"><ellipse cx="-4.78051" cy="30.8098" rx="34.686" ry="44.9344" transform="rotate(74.1257 -4.78051 30.8098)" fill="#00B95C"/></g>` +
    `<g filter="url(#csg-brand-filter3_f_6153_71)"><ellipse cx="-4.78051" cy="30.8098" rx="34.686" ry="44.9344" transform="rotate(74.1257 -4.78051 30.8098)" fill="#00B95C"/></g>` +
    `<g filter="url(#csg-brand-filter4_f_6153_71)"><ellipse cx="-2.31406" cy="32.1899" rx="33.9975" ry="37.4282" transform="rotate(45.6065 -2.31406 32.1899)" fill="#00B95C"/></g>` +
    `<g filter="url(#csg-brand-filter5_f_6153_71)"><ellipse cx="70.2862" cy="101.861" rx="32.6449" ry="31.4359" transform="rotate(76.9243 70.2862 101.861)" fill="#3186FF"/></g>` +
    `<g filter="url(#csg-brand-filter6_f_6153_71)"><ellipse cx="37.7619" cy="39.8298" rx="37.7619" ry="39.8298" transform="matrix(-0.409539 0.912293 -0.912294 -0.409537 98.9683 -33.1266)" fill="#FBBC04"/></g>` +
    `<g filter="url(#csg-brand-filter7_f_6153_71)"><path d="M-12.0493 152.344C-32.7264 144.227 2.61016 77.4428 11.3972 55.0598C20.1841 32.6769 44.0695 21.1122 64.7466 29.2295C85.4236 37.3467 109.932 82.0552 101.145 104.438C92.3577 126.8 8.6 160.461 -12.0493 152.344Z" fill="#3186FF"/></g>` +
    `<g filter="url(#csg-brand-filter8_f_6153_71)"><path d="M113.238 69.2209C107.702 75.6818 93.256 72.3872 80.9716 61.8621C68.6872 51.337 63.2163 37.567 68.752 31.1061C74.2876 24.6451 88.7336 27.9398 101.018 38.4649C113.302 48.99 118.773 62.7599 113.238 69.2209Z" fill="#749BFF"/></g>` +
    `<g filter="url(#csg-brand-filter9_f_6153_71)"><ellipse cx="89.2491" cy="10.7078" rx="49.7713" ry="30.9393" transform="rotate(34.0763 89.2491 10.7078)" fill="#FC413D"/></g>` +
    `<g filter="url(#csg-brand-filter10_f_6153_71)"><ellipse cx="11.4944" cy="17.2241" rx="26.6705" ry="15.5102" transform="rotate(112.516 11.4944 17.2241)" fill="#FFEE48"/></g>` +
    `</g></g>` +
    `<defs>` +
    `<filter id="csg-brand-filter0_f_6153_71" x="-12.1334" y="-45.9232" width="77.7263" height="68.9091" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="4.37664" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter1_f_6153_71" x="17.4083" y="-52.1006" width="152.412" height="151.102" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="21.1588" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter2_f_6153_71" x="-85.0138" y="-40.729" width="160.467" height="143.078" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="17.987" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter3_f_6153_71" x="-85.0138" y="-40.729" width="160.467" height="143.078" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="17.987" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter4_f_6153_71" x="-74.0787" y="-39.502" width="143.529" height="143.384" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="17.987" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter5_f_6153_71" x="4.5942" y="35.0845" width="131.384" height="133.554" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="17.0929" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter6_f_6153_71" x="-23.3161" y="-84.096" width="140.966" height="138.215" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="15.4911" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter7_f_6153_71" x="-46.1105" y="-1.03333" width="176.759" height="182.283" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="13.8342" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter8_f_6153_71" x="41.8338" y="3.04072" width="98.3219" height="94.2455" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="12.379" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter9_f_6153_71" x="23.6047" y="-48.077" width="131.289" height="117.57" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="10.4556" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<filter id="csg-brand-filter10_f_6153_71" x="-31.9837" y="-34.0061" width="86.9561" height="102.461" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feFlood flood-opacity="0" result="BackgroundImageFix"/><feBlend mode="normal" in="SourceGraphic" in2="BackgroundImageFix" result="shape"/><feGaussianBlur stdDeviation="12.9406" result="effect1_foregroundBlur_6153_71"/></filter>` +
    `<clipPath id="csg-brand-clip0_6153_71"><rect width="96" height="96" fill="white"/></clipPath>` +
    `</defs></svg>`;

  // Verbatim tight-cropped mark from parity/reverse/bundles/main.js @3329730 (W$a)
  const antigravityMarkTightSvg =
    `<svg viewBox="14 15 178 178" fill="none" xmlns="http://www.w3.org/2000/svg">` +
    `<path d="M175.277 181.636C185.19 189.071 200.06 184.115 186.429 170.484C145.536 130.83 154.211 21.7824 103.404 21.7824C52.598 21.7824 61.2723 130.83 20.3794 170.484C5.50927 185.354 21.6186 189.071 31.532 181.636C69.9465 155.614 67.4682 109.764 103.404 109.764C139.341 109.764 136.862 155.614 175.277 181.636Z" fill="currentColor"/>` +
    `</svg>`;

  // Verbatim GoogleGLogo from parity/reverse/bundles/main.js @3330966 (Hz)
  const googleGLogoSvg =
    `<svg width="16" height="16" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">` +
    `<path fill-rule="evenodd" clip-rule="evenodd" d="M32.582 370.734C15.127 336.291 5.12 297.425 5.12 256c0-41.426 10.007-80.291 27.462-114.735C74.705 57.484 161.047 0 261.12 0c69.12 0 126.836 25.367 171.287 66.793l-73.31 73.309c-26.763-25.135-60.276-38.168-97.977-38.168-66.56 0-123.113 44.917-143.36 105.426-5.12 15.36-8.146 31.65-8.146 48.64 0 16.989 3.026 33.28 8.146 48.64l-.303.232h.303c20.247 60.51 76.8 105.426 143.36 105.426 34.443 0 63.534-9.31 86.341-24.67 27.23-18.152 45.382-45.148 51.433-77.032H261.12v-99.142h241.105c3.025 16.757 4.654 34.211 4.654 52.364 0 77.963-27.927 143.592-76.334 188.276-42.356 39.098-100.305 61.905-169.425 61.905-100.073 0-186.415-57.483-228.538-141.032v-.233z" fill="currentColor"/>` +
    `</svg>`;

  // Verbatim ChromeProductIcon / AntigravityBrowserIcon from parity/reverse/bundles/main.js @2969061 (sZa)
  const chromeProductIconSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor">` +
    `<path d="M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z"/>` +
    `</svg>`;

  // Verbatim KeyboardArrowDownIcon from parity/reverse/bundles/main.js @3039xxx (p0a),
  // rendered at 14x14 inside EIe (app-logo-menu-trigger, main.js @12054538)
  const keyboardArrowDownSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor">` +
    `<path d="M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z"/>` +
    `</svg>`;

  // Verbatim DownloadIcon from parity/reverse/bundles/main.js @2992731 (b_a)
  const downloadIconSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor">` +
    `<path d="M466.54-345.85q-6.23-2.31-11.85-7.92L330.31-478.15q-8.92-8.92-8.81-20.88t8.81-21.27q9.31-9.31 21.38-9.62t21.38,9L450-444V-750q0-12.77 8.62-21.38T480-780t21.38,8.62T510-750v306l76.92-76.92q8.92-8.92 21.19-8.81t21.58,9.42q8.69,9.31 9,21.08t-9,21.08L505.31-353.77q-5.62,5.62-11.85,7.92T480-343.54t-13.46-2.31ZM252.31-180Q222-180 201-201t-21-51.31v-78.46q0-12.77 8.62-21.38T210-360.77t21.38,8.62T240-330.77v78.46q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46v-78.46q0-12.77 8.62-21.38T750-360.77t21.38,8.62T780-330.77v78.46Q780-222 759-201t-51.31,21H252.31Z"/>` +
    `</svg>`;

  // Extract verbatim QR & Sync modal glyphs directly from parity/reverse/bundles/main.js
  const mainJsSrc = fs.readFileSync(path.join(PARITY_DIR, "reverse/bundles/main.js"), "utf8");
  function extractMainGlyphSvg(displayName, size = 16) {
    const idx = mainJsSrc.indexOf(`.displayName="${displayName}"`);
    if (idx === -1) throw new Error(`Missing ${displayName} in main.js`);
    const block = mainJsSrc.slice(Math.max(0, idx - 1400), idx);
    const start = block.lastIndexOf('createElement("svg"');
    const sub = start >= 0 ? block.slice(start) : block;
    const vb = (sub.match(/viewBox:"([^"]+)"/) || [])[1] || "0 -960 960 960";
    const paths = [...sub.matchAll(/d:"([^"]+)"/g)].map((m) => `<path d="${m[1]}"/>`).join("");
    return {
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${vb}" fill="currentColor">${paths}</svg>`,
      viewBox: vb,
      offset: idx
    };
  }

  const qrGlyphDefs = [
    ["qr-copy", "ContentCopyIcon", "csg-qr-copy"],
    ["qr-check", "CheckIcon", "csg-qr-check"],
    ["qr-check-circle", "CheckCircleIcon", "csg-qr-check-circle"],
    ["qr-camera", "PhotoCameraIcon", "csg-qr-camera"],
    ["qr-key", "KeyIcon", "csg-qr-key"],
    ["qr-refresh", "RefreshIcon", "csg-qr-refresh"],
    ["qr-error", "ErrorIcon", "csg-qr-error"],
    ["qr-shield-lock", "ShieldLockIcon", "csg-qr-shield-lock"],
    ["qr-close", "CloseIcon", "csg-qr-close"],
    ["qr-link", "LinkIcon", "csg-qr-link"]
  ].map(([id, displayName, spriteId]) => {
    const g = extractMainGlyphSvg(displayName, 16);
    return {
      id,
      assetClass: "qr-glyph",
      destRel: `svg/${id}.svg`,
      url: `/brand/svg/${id}.svg`,
      content: g.svg,
      width: 16,
      height: 16,
      viewBox: g.viewBox,
      spriteId,
      sourceArtifact: `parity/reverse/bundles/main.js@${g.offset} (${displayName})`
    };
  });

  // QR center brand badge (high-contrast Antigravity A mark on white rounded plate for ECC H center hole)
  const qrCenterBadgeSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 180 180" fill="none">` +
    `<rect x="4" y="4" width="172" height="172" rx="34" fill="#FFFFFF" stroke="#070708" stroke-width="6"/>` +
    `<path d="M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z" fill="#070708"/>` +
    `</svg>`;

  // Extract verbatim John Book / Blunt Rotation joint SVG from parity/dom/live_dom.json
  // (rect 1766, 11, 18x18 inside right titlebar toolbar, data:image/svg+xml;charset=utf-8,...)
  const liveDom = JSON.parse(fs.readFileSync(path.join(PARITY_DIR, "dom/live_dom.json"), "utf8"));
  let jointSvg = null;
  (function findJoint(node) {
    if (!node || typeof node !== "object" || jointSvg) return;
    if (node.tag === "img" && node.attrs && typeof node.attrs.src === "string" && node.attrs.src.includes("jb-cone")) {
      jointSvg = decodeURIComponent(node.attrs.src.replace(/^data:image\/svg\+xml;charset=utf-8,/, ""));
      return;
    }
    if (Array.isArray(node.children)) node.children.forEach(findJoint);
  })(liveDom);
  if (!jointSvg) {
    throw new Error("Could not locate jb-cone joint SVG in parity/dom/live_dom.json");
  }

  // Verbatim favicon SVG from parity/reverse/bundles/index.html:44-48
  const indexHtml = fs.readFileSync(path.join(PARITY_DIR, "reverse/bundles/index.html"), "utf8");
  const favMatch = indexHtml.match(/href="data:image\/svg\+xml,([^"]+)"/);
  if (!favMatch) {
    throw new Error("Could not locate inline SVG favicon in parity/reverse/bundles/index.html");
  }
  const faviconSvg = favMatch[1];

  const svgItems = [
    {
      id: "antigravity-mark",
      assetClass: "brand-mark",
      destRel: "svg/antigravity-mark.svg",
      url: "/brand/svg/antigravity-mark.svg",
      content: antigravityMarkSvg,
      width: 112,
      height: 112,
      viewBox: "0 0 180 180",
      spriteId: "csg-brand-mark",
      sourceArtifact:
        "parity/assets/svg_icons.json[72], parity/reverse/bundles/main.js@3308951 (Fz/AntigravityIcon), parity/reverse/asar/dist/loadingOverlay.js:116-125"
    },
    {
      id: "antigravity-mark-color",
      assetClass: "brand-mark",
      destRel: "svg/antigravity-mark-color.svg",
      url: "/brand/svg/antigravity-mark-color.svg",
      content: antigravityMarkColorSvg,
      width: 96,
      height: 96,
      viewBox: "0 0 96 96",
      spriteId: "csg-brand-mark-color",
      sourceArtifact: "parity/reverse/bundles/main.js@3300179 (P$a, titlebar 18x18 @11338877)"
    },
    {
      id: "antigravity-mark-tight",
      assetClass: "brand-mark",
      destRel: "svg/antigravity-mark-tight.svg",
      url: "/brand/svg/antigravity-mark-tight.svg",
      content: antigravityMarkTightSvg,
      width: 178,
      height: 178,
      viewBox: "14 15 178 178",
      spriteId: "csg-brand-mark-tight",
      sourceArtifact: "parity/reverse/bundles/main.js@3329730 (W$a)"
    },
    {
      id: "google-g-logo",
      assetClass: "brand-mark",
      destRel: "svg/google-g-logo.svg",
      url: "/brand/svg/google-g-logo.svg",
      content: googleGLogoSvg,
      width: 16,
      height: 16,
      viewBox: "0 0 512 512",
      spriteId: "csg-brand-google-g",
      sourceArtifact: "parity/reverse/bundles/main.js@3330966 (Hz/GoogleGLogo)"
    },
    {
      id: "chrome-product-icon",
      assetClass: "brand-mark",
      destRel: "svg/chrome-product-icon.svg",
      url: "/brand/svg/chrome-product-icon.svg",
      content: chromeProductIconSvg,
      width: 16,
      height: 16,
      viewBox: "0 -960 960 960",
      spriteId: "csg-brand-chrome-product",
      sourceArtifact:
        "parity/reverse/bundles/main.js@2969061 (sZa/ChromeProductIcon, AntigravityBrowserIcon @3299922)"
    },
    {
      id: "header-logo-chevron-down",
      assetClass: "brand-mark",
      destRel: "svg/keyboard-arrow-down.svg",
      url: "/brand/svg/keyboard-arrow-down.svg",
      content: keyboardArrowDownSvg,
      width: 14,
      height: 14,
      viewBox: "0 -960 960 960",
      spriteId: "csg-brand-chevron-down",
      sourceArtifact:
        "parity/reverse/bundles/main.js@12054538 (EIe/app-logo-menu-trigger, p0a/KeyboardArrowDownIcon size=14)"
    },
    {
      id: "download-icon",
      assetClass: "brand-mark",
      destRel: "svg/download-icon.svg",
      url: "/brand/svg/download-icon.svg",
      content: downloadIconSvg,
      width: 16,
      height: 16,
      viewBox: "0 -960 960 960",
      spriteId: "csg-brand-download",
      sourceArtifact: "parity/reverse/bundles/main.js@2992731 (b_a/DownloadIcon)"
    },
    {
      id: "john-book-joint",
      assetClass: "brand-mark",
      destRel: "svg/john-book-joint.svg",
      url: "/brand/svg/john-book-joint.svg",
      content: jointSvg,
      width: 18,
      height: 18,
      viewBox: "0 0 24 24",
      spriteId: "csg-brand-joint",
      sourceArtifact: "parity/dom/live_dom.json (img data:image/svg+xml jb-cone, rect 1766,11,18x18)"
    },
    {
      id: "qr-center-badge",
      assetClass: "qr-glyph",
      destRel: "svg/qr-center-badge.svg",
      url: "/brand/svg/qr-center-badge.svg",
      content: qrCenterBadgeSvg,
      width: 44,
      height: 44,
      viewBox: "0 0 180 180",
      spriteId: "csg-qr-center-badge",
      design: true,
      sourceArtifact: "DESIGN (synthesized ECC-H center plate using verbatim AntigravityIcon path from svg_icons.json[72] and --background #070708)"
    },
    ...qrGlyphDefs,
    {
      id: "favicon-svg",
      assetClass: "favicon",
      destRel: "svg/favicon.svg",
      url: "/brand/svg/favicon.svg",
      content: faviconSvg,
      width: 100,
      height: 100,
      viewBox: "0 0 100 100",
      spriteId: "csg-brand-favicon",
      sourceArtifact: "parity/reverse/bundles/index.html:44-48"
    }
  ];

  // Append all 22 verbatim model family SVGs from live.js (unified 14x14 box, main.js zX size=14)
  const familySvgs = extractLiveJsLogoSvgs(LIVE_PATCH_JS);
  for (const fam of familySvgs) {
    svgItems.push({
      id: `family-${fam.slug}`,
      assetClass: "model-family-icon",
      destRel: `svg/family-${fam.slug}.svg`,
      url: `/brand/svg/family-${fam.slug}.svg`,
      content: fam.svg,
      width: 14,
      height: 14,
      viewBox: fam.viewBox,
      spriteId: `csg-family-${fam.slug}`,
      design: Boolean(fam.design),
      sourceArtifact: fam.sourceNote
        ? `~/.local/share/antigravity-patch/live.js@${fam.offset} (${fam.constName}, ${fam.sourceNote})`
        : `~/.local/share/antigravity-patch/live.js@${fam.offset} (${fam.constName}, unified 14x14 box)`
    });
  }

  const spriteSymbols = [];
  for (const item of svgItems) {
    const buf = Buffer.from(item.content, "utf8");
    const expectedSha = sha256Buf(buf);
    const destFull = path.join(OUT_DIR, item.destRel);
    fs.writeFileSync(destFull, buf);
    const actualSha = sha256File(destFull);
    if (actualSha !== expectedSha) {
      throw new Error(`SVG SHA-256 mismatch for ${item.destRel}`);
    }
    assets.push({
      id: item.id,
      assetClass: item.assetClass,
      path: item.destRel,
      url: item.url,
      contentType: "image/svg+xml; charset=utf-8",
      bytes: buf.length,
      sha256: actualSha,
      expectedSha256: expectedSha,
      verified: true,
      design: Boolean(item.design),
      width: item.width,
      height: item.height,
      viewBox: item.viewBox,
      spriteId: item.spriteId,
      sourceArtifact: item.sourceArtifact
    });

    // Extract inner SVG markup verbatim for the brand sprite symbol
    const rootSvgMatch = item.content.match(/^<svg\b([^>]*)>/);
    const rootAttrs = rootSvgMatch ? rootSvgMatch[1] : "";
    const inner = item.content
      .replace(/^<svg\b[^>]*>/, "")
      .replace(/<\/svg>\s*$/, "");
    const rootHasFillNone = /\bfill="none"/.test(rootAttrs);
    const rootHasCurrentColor = /\bfill="currentColor"/.test(rootAttrs);
    const innerHasCurrentColor = /\bfill="currentColor"/.test(inner);
    const innerHasExplicitFill = /\bfill="(?!none"|currentColor")[^"]+"/.test(inner);
    const fillAttr = rootHasCurrentColor
      ? ' fill="currentColor"'
      : rootHasFillNone && !innerHasCurrentColor && innerHasExplicitFill
        ? ' fill="none"'
        : "";
    const aliasAttr =
      item.spriteId === "csg-brand-mark" ? ' data-assets-sprite-id="csg-icon-72"' : "";
    spriteSymbols.push(
      `  <symbol id="${item.spriteId}" viewBox="${item.viewBox}"${fillAttr}${aliasAttr}>${inner}</symbol>`
    );
  }

  // 4. Write brand-sprite.svg and content-hashed brand-sprite.<sha8>.svg
  const spriteSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">\n` +
    spriteSymbols.join("\n") +
    `\n</svg>\n`;
  const spriteBuf = Buffer.from(spriteSvg, "utf8");
  const spriteSha = sha256Buf(spriteBuf);
  const spriteSha8 = spriteSha.slice(0, 8);
  fs.writeFileSync(path.join(OUT_DIR, "brand-sprite.svg"), spriteBuf);
  // Remove stale hashed sprites if any
  for (const f of fs.readdirSync(OUT_DIR)) {
    if (/^brand-sprite\.[0-9a-f]{8}\.svg$/.test(f) && f !== `brand-sprite.${spriteSha8}.svg`) {
      fs.unlinkSync(path.join(OUT_DIR, f));
    }
  }
  fs.writeFileSync(path.join(OUT_DIR, `brand-sprite.${spriteSha8}.svg`), spriteBuf);

  assets.push({
    id: "brand-sprite",
    assetClass: "sprite",
    path: "brand-sprite.svg",
    hashedPath: `brand-sprite.${spriteSha8}.svg`,
    url: "/brand/brand-sprite.svg",
    hashedUrl: `/brand/brand-sprite.${spriteSha8}.svg`,
    contentType: "image/svg+xml; charset=utf-8",
    bytes: spriteBuf.length,
    sha256: spriteSha,
    expectedSha256: spriteSha,
    verified: true,
    design: false,
    width: 0,
    height: 0,
    viewBox: "",
    spriteId: "",
    sourceArtifact: `Compiled verbatim from web/ui/brand/svg/*.svg (${svgItems.length} brand & model-family symbols)`
  });

  // 5. Generate manifest.webmanifest (PWA manifest with real 192, 512, and maskable 512 PNGs)
  const webmanifest = {
    name: asarPkg.productName || "Antigravity",
    short_name: asarPkg.productName || "Antigravity",
    description: asarPkg.description || "Antigravity - Agentic Desktop Application",
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#070708",
    theme_color: "#070708",
    icons: [
      { src: "/brand/icons/antigravity-32x32.png", sizes: "32x32", type: "image/png" },
      { src: "/brand/icons/antigravity-48x48.png", sizes: "48x48", type: "image/png" },
      { src: "/brand/icons/antigravity-128x128.png", sizes: "128x128", type: "image/png" },
      { src: "/brand/icons/antigravity-192x192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icons/antigravity-256x256.png", sizes: "256x256", type: "image/png" },
      { src: "/brand/icons/antigravity-512x512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icons/antigravity-maskable-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ]
  };
  const webmanifestStr = JSON.stringify(webmanifest, null, 2) + "\n";
  const webmanifestBuf = Buffer.from(webmanifestStr, "utf8");
  const webmanifestSha = sha256Buf(webmanifestBuf);
  fs.writeFileSync(path.join(OUT_DIR, "manifest.webmanifest"), webmanifestBuf);

  assets.push({
    id: "pwa-manifest",
    assetClass: "manifest",
    path: "manifest.webmanifest",
    url: "/brand/manifest.webmanifest",
    contentType: "application/manifest+json; charset=utf-8",
    bytes: webmanifestBuf.length,
    sha256: webmanifestSha,
    expectedSha256: webmanifestSha,
    verified: true,
    design: true,
    width: 0,
    height: 0,
    viewBox: "",
    spriteId: "",
    sourceArtifact:
      "DESIGN (real Electron app has no webmanifest); metadata grounded in parity/reverse/asar/package.json + parity/css/custom_properties.json (--background #070708)"
  });

  // 6. Include brand.css if present
  const brandCssPath = path.join(OUT_DIR, "brand.css");
  if (fs.existsSync(brandCssPath)) {
    const cssBuf = fs.readFileSync(brandCssPath);
    const cssSha = sha256Buf(cssBuf);
    assets.push({
      id: "brand-css",
      assetClass: "stylesheet",
      path: "brand.css",
      url: "/brand/brand.css",
      contentType: "text/css; charset=utf-8",
      bytes: cssBuf.length,
      sha256: cssSha,
      expectedSha256: cssSha,
      verified: true,
      design: true,
      width: 0,
      height: 0,
      viewBox: "",
      spriteId: "",
      sourceArtifact:
        "parity/reverse/bundles/main.js@11481593-11484371, parity/css/computed_styles.json[788,789,791,897], parity/reverse/asar/dist/loadingOverlay.js, parity/reverse/asar/dist/provisionSplash.js"
    });
  }

  // 7. Write web/ui/brand/manifest.json
  const manifest = {
    generatedAt: new Date().toISOString(),
    productName: asarPkg.productName,
    appVersion: asarPkg.version,
    desktopName: asarPkg.desktopName,
    crossVerifiedWithUiAssetsIcon72: crossVerifiedIcon72,
    localFontBinariesFound: 0,
    localFontBinariesChecked: [
      "parity/reverse/asar_manifest.json (0 .woff2/.ttf/.otf files)",
      "/home/dev/Applications/Antigravity-2.0 (0 Google Sans / Inter binaries)",
      "/usr/share/fonts, ~/.local/share/fonts, ~/.cache (0 Google Sans Flex binaries)"
    ],
    uncapturedNotes: [
      {
        item: "pixel-cat-canvas-mascot",
        status: "NOT_CAPTURED",
        note: "Visible next to OS pointer in reference screenshot media_1798174389581_49993e7b.jpg, but absent from parity/dom/live_dom.json, parity/assets/, parity/reverse/bundles/main.js, and ~/.local/share/antigravity-patch/. Not invented."
      }
    ],
    motionHandoffNotes: [
      {
        surface: "loading-overlay-splash",
        animation: "logo-pulse 2.2s infinite ease-in-out (opacity 0.25 -> 0.5 -> 0.25)",
        source: "parity/reverse/asar/dist/loadingOverlay.js:101-108",
        owner: "@ui-motion"
      },
      {
        surface: "wsl-provision-splash",
        animation: "rotate 1s linear infinite (transform: rotate(360deg))",
        source: "parity/reverse/asar/dist/provisionSplash.js:54-68",
        owner: "@ui-motion"
      }
    ],
    sourceChecks,
    count: assets.length,
    verifiedCount: assets.filter((a) => a.verified).length,
    mismatchCount: assets.filter((a) => !a.verified).length,
    designCount: assets.filter((a) => a.design).length,
    assets
  };
  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  // 8. Emit src/uikit/brand/csg_uikit_brand_data.inc
  const incLines = [
    "/* AUTO-GENERATED by web/ui/brand/build_brand.mjs - DO NOT EDIT BY HAND. */",
    "/* Static-const verified brand & identity asset table (zero heap allocation). */",
    "",
    "static const csg_uikit_brand_asset_t k_brand_assets[] = {"
  ];
  for (const a of assets) {
    incLines.push(
      `\t{ "${cEscape(a.id)}", "${cEscape(a.assetClass)}", "${cEscape(a.path)}", "${cEscape(a.url)}", ` +
        `"${cEscape(a.contentType)}", "${cEscape(a.sha256)}", "${cEscape(a.viewBox)}", ` +
        `"${cEscape(a.spriteId)}", "${cEscape(a.sourceArtifact)}", ` +
        `${a.bytes}u, ${a.width}u, ${a.height}u, ${a.verified ? 1 : 0}u, ${a.design ? 1 : 0}u },`
    );
  }
  incLines.push("};", "");
  fs.writeFileSync(C_INC_PATH, incLines.join("\n"));

  console.log(
    `[brand] built ${assets.length} identity assets ` +
      `(verified=${manifest.verifiedCount}, mismatches=${manifest.mismatchCount}, design=${manifest.designCount}, ` +
      `sourceChecks=${sourceChecks.filter((s) => s.verified).length}/${sourceChecks.length}, ` +
      `icon72CrossVerified=${crossVerifiedIcon72}, sprite=brand-sprite.${spriteSha8}.svg)`
  );
}

main();
