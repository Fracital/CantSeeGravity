/*
 * CantSeeGravity brand & identity asset delivery layer.
 * Zero npm dependencies; pure Node.js standard library.
 *
 * Mount at /brand/* (plus convenience root aliases /favicon.ico, /favicon.svg,
 * and /manifest.webmanifest). Designed to sit alongside web/ui/assets/delivery.mjs
 * without duplicating the 88-icon UI sprite.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MANIFEST_PATH = path.join(__dirname, "manifest.json");
const MANIFEST = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));

const ROUTE_TABLE = new Map();

for (const entry of MANIFEST.assets) {
  const fullPath = path.join(__dirname, entry.path);
  const record = {
    filePath: fullPath,
    contentType: entry.contentType,
    cacheControl: "public, max-age=3600, must-revalidate",
    sha256: entry.sha256,
    immutable: false
  };
  ROUTE_TABLE.set(entry.url, record);
  if (entry.hashedUrl && entry.hashedPath) {
    ROUTE_TABLE.set(entry.hashedUrl, {
      filePath: path.join(__dirname, entry.hashedPath),
      contentType: entry.contentType,
      cacheControl: "public, max-age=31536000, immutable",
      sha256: entry.sha256,
      immutable: true
    });
  }
}

/* Root convenience aliases for browsers & PWA crawlers */
if (ROUTE_TABLE.has("/brand/icons/icon.ico")) {
  ROUTE_TABLE.set("/favicon.ico", ROUTE_TABLE.get("/brand/icons/icon.ico"));
}
if (ROUTE_TABLE.has("/brand/svg/favicon.svg")) {
  ROUTE_TABLE.set("/favicon.svg", ROUTE_TABLE.get("/brand/svg/favicon.svg"));
}
if (ROUTE_TABLE.has("/brand/manifest.webmanifest")) {
  ROUTE_TABLE.set("/manifest.webmanifest", ROUTE_TABLE.get("/brand/manifest.webmanifest"));
}
if (ROUTE_TABLE.has("/brand/icons/apple-touch-icon.png")) {
  ROUTE_TABLE.set("/apple-touch-icon.png", ROUTE_TABLE.get("/brand/icons/apple-touch-icon.png"));
}

const SW_PATH = path.resolve(__dirname, "../pwa/sw.js");
if (fs.existsSync(SW_PATH)) {
  const swRoute = {
    filePath: SW_PATH,
    contentType: "application/javascript; charset=utf-8",
    cacheControl: "no-cache",
    serviceWorkerAllowed: "/",
    sha256: "",
    immutable: false
  };
  ROUTE_TABLE.set("/sw.js", swRoute);
  ROUTE_TABLE.set("/brand/sw.js", swRoute);
}

const PWA_INSTALL_PATH = path.join(__dirname, "pwa_install.js");
if (fs.existsSync(PWA_INSTALL_PATH)) {
  const pwaRoute = {
    filePath: PWA_INSTALL_PATH,
    contentType: "application/javascript; charset=utf-8",
    cacheControl: "public, max-age=3600, must-revalidate",
    sha256: "",
    immutable: false
  };
  ROUTE_TABLE.set("/pwa_install.js", pwaRoute);
  ROUTE_TABLE.set("/brand/pwa_install.js", pwaRoute);
}

ROUTE_TABLE.set("/brand/manifest.json", {
  filePath: MANIFEST_PATH,
  contentType: "application/json; charset=utf-8",
  cacheControl: "public, max-age=60, must-revalidate",
  sha256: "",
  immutable: false
});

export const CSG_FAMILY_ICON_METRICS = Object.freeze({
  sizePx: 14,
  gapPx: 6,
  orchLabelGapPx: 4,
  source: "parity/css/stylesheets/live.css:1471-1515 & parity/reverse/bundles/main.js@7488660 (zX size=14)"
});

export function getBrandManifest() {
  return MANIFEST;
}

export function resolveBrandAsset(urlPath) {
  const clean = String(urlPath || "").split("?")[0];
  return ROUTE_TABLE.get(clean) || null;
}

export function getBrandHeadTags(options = {}) {
  const includeManifest = options.includeManifest !== false;
  const includeBrandCss = options.includeBrandCss !== false;
  const lines = [
    `  <title>${MANIFEST.productName || "Antigravity"}</title>`,
    `  <meta name="theme-color" content="#0c1f17" />`,
    `  <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🎁</text></svg>" />`,
    `  <link rel="icon" type="image/png" sizes="192x192" href="/brand/icons/antigravity-192x192.png" />`,
    `  <link rel="icon" type="image/png" sizes="512x512" href="/brand/icons/antigravity-512x512.png" />`,
    `  <link rel="apple-touch-icon" sizes="180x180" href="/brand/icons/apple-touch-icon.png" />`,
    `  <link rel="shortcut icon" href="/favicon.ico" />`
  ];
  if (includeManifest) {
    lines.push(`  <link rel="manifest" href="/manifest.webmanifest" />`);
  }
  if (includeBrandCss) {
    lines.push(`  <link rel="stylesheet" href="/brand/brand.css" />`);
  }
  return lines.join("\n");
}

export function getBrandSpriteMarkup() {
  return fs.readFileSync(path.join(__dirname, "brand-sprite.svg"), "utf8");
}

/*
 * Returns the verbatim DownloadIcon SVG from parity/reverse/bundles/main.js@2992731 (b_a)
 * for the top-right PWA install/download button next to window controls.
 */
export function getDownloadIconSvg(options = {}) {
  const size = options.size || 14;
  const raw = fs.readFileSync(path.join(__dirname, "svg/download-icon.svg"), "utf8");
  return raw.replace('width="16" height="16"', `width="${size}" height="${size}" aria-hidden="true"`);
}

/*
 * Returns verbatim QR & Sync modal glyphs extracted from parity/reverse/bundles/main.js:
 * copy, check, check-circle, camera, key, refresh, error, shield-lock, close, link,
 * plus center-badge (high-contrast Antigravity A mark for ECC-H QR center hole).
 */
export function getQrGlyphSvg(name, options = {}) {
  const slug = String(name || "").toLowerCase().replace(/^qr-/, "");
  const filePath = path.join(__dirname, "svg", `qr-${slug}.svg`);
  if (!fs.existsSync(filePath)) return null;
  let raw = fs.readFileSync(filePath, "utf8");
  if (options && options.size) {
    const s = Number(options.size);
    raw = raw.replace(/width="\d+" height="\d+"/, `width="${s}" height="${s}" aria-hidden="true"`);
  }
  return raw;
}

/*
 * Returns the verbatim 24x24 (rendered 18x18) lit rolled joint SVG extracted
 * byte-for-byte from parity/dom/live_dom.json (rect 1766, 11, 18x18).
 */
export function getJointIconSvg(options = {}) {
  const size = options.size || 18;
  const raw = fs.readFileSync(path.join(__dirname, "svg/john-book-joint.svg"), "utf8");
  return raw.replace(
    'width="24" height="24"',
    `width="${size}" height="${size}" class="w-[${size}px] h-[${size}px] shrink-0 object-contain"`
  );
}

/*
 * Returns the verbatim 14x14 inline SVG markup for any model family or the
 * orchestrator ("orchestrator" maps to "gemini" per the live Orchestrator
 * Gemini Neon Medium default). Grounded in live.js *_LOGO_SVG & main.js zX(size=14).
 *
 * Options:
 *   idPrefix: optional prefix for internal <defs> gradient/clip IDs when the
 *             same family SVG is inlined multiple times on one HTML document.
 */
export function getFamilyIconSvg(familyId, options = {}) {
  const key = String(familyId || "").toLowerCase().replace(/^family-/, "");
  const slug = key === "orchestrator" ? "gemini" : key === "chatgpt" ? "openai" : key;
  const filePath = path.join(__dirname, "svg", `family-${slug}.svg`);
  if (!fs.existsSync(filePath)) return null;
  let svg = fs.readFileSync(filePath, "utf8");
  if (!svg.includes("agy-model-logo")) {
    svg = svg.replace(/class="([^"]*)"/, 'class="$1 agy-model-logo csg-family-icon"');
  }
  const prefix = options && options.idPrefix ? String(options.idPrefix) : "";
  if (prefix) {
    const ids = new Set();
    for (const m of svg.matchAll(/\bid="([^"]+)"/g)) ids.add(m[1]);
    for (const id of ids) {
      svg = svg.split(`id="${id}"`).join(`id="${prefix}${id}"`);
      svg = svg.split(`url(#${id})`).join(`url(#${prefix}${id})`);
    }
  }
  return svg;
}

/*
 * Exact header logo mark + chevron dropdown trigger from main.js @12054538 (EIe).
 * Drops the "Antigravity" text wordmark and renders Fz(22) + keyboard_arrow_down(14).
 */
export function getHeaderLogoTriggerMarkup(options = {}) {
  const useSprite = options.useSprite === true;
  const markSvg = useSprite
    ? `<svg id="app-logo-menu-mark" viewBox="0 0 180 180" fill="none" width="22" height="22" aria-hidden="true"><use href="#csg-brand-mark"/></svg>`
    : `<svg id="app-logo-menu-mark" viewBox="0 0 180 180" fill="none" xmlns="http://www.w3.org/2000/svg" width="22" height="22" aria-hidden="true"><path d="M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z" fill="currentColor"/></svg>`;
  const chevronSvg = useSprite
    ? `<svg id="app-logo-menu-chevron" viewBox="0 -960 960 960" fill="currentColor" width="14" height="14" aria-hidden="true"><use href="#csg-brand-chevron-down"/></svg>`
    : `<svg id="app-logo-menu-chevron" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z"/></svg>`;
  return (
    `<button type="button" id="app-logo-menu-trigger" data-testid="app-logo-menu-trigger" ` +
    `aria-label="Application Menu" aria-haspopup="menu" aria-expanded="false" ` +
    `class="csg-app-logo-menu-trigger shrink-0 ml-1 mr-1 pl-1 pr-0.5 h-7 flex items-center rounded-lg text-secondary-foreground cursor-pointer outline-none hover:bg-secondary hover:text-foreground focus-visible:bg-secondary focus-visible:text-foreground data-[popup-open]:bg-secondary transition-[background-color,color]">` +
    markSvg +
    chevronSvg +
    `</button>`
  );
}

export function serveBrandAsset(req, res) {
  const route = resolveBrandAsset(req.url);
  if (!route) return false;

  const raw = fs.readFileSync(route.filePath);
  const etag = route.sha256 ? `"${route.sha256.slice(0, 16)}"` : "";

  if (etag && req.headers && req.headers["if-none-match"] === etag) {
    res.writeHead(304, {
      "Cache-Control": route.cacheControl,
      ETag: etag
    });
    res.end();
    return true;
  }

  const compressible =
    route.contentType.startsWith("text/") ||
    route.contentType.includes("svg") ||
    route.contentType.includes("json");
  const acceptEnc = String((req.headers && req.headers["accept-encoding"]) || "");
  let body = raw;
  let encoding = null;
  if (compressible && raw.length >= 1024) {
    if (acceptEnc.includes("br")) {
      body = zlib.brotliCompressSync(raw);
      encoding = "br";
    } else if (acceptEnc.includes("gzip")) {
      body = zlib.gzipSync(raw, { level: 6 });
      encoding = "gzip";
    }
  }

  const headers = {
    "Content-Type": route.contentType,
    "Cache-Control": route.cacheControl,
    "X-Content-Type-Options": "nosniff",
    "Content-Length": String(body.length),
    Vary: "Accept-Encoding"
  };
  if (etag) headers.ETag = etag;
  if (encoding) headers["Content-Encoding"] = encoding;
  if (route.serviceWorkerAllowed) headers["Service-Worker-Allowed"] = route.serviceWorkerAllowed;

  res.writeHead(200, headers);
  if (req.method === "HEAD") {
    res.end();
  } else {
    res.end(body);
  }
  return true;
}
