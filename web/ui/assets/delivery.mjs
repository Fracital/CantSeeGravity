/*
 * CantSeeGravity CSS, SVG sprite, and font delivery layer.
 * Zero npm dependencies; pure Node.js standard library.
 *
 * Serves verbatim captured stylesheets, the hand-written append sheet,
 * font-face declarations, and the 88-icon SVG sprite with exact MIME types,
 * ETag/304 support, gzip/brotli negotiation, and far-future immutable caching
 * for content-hashed URLs.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MANIFEST_PATH = path.join(__dirname, "manifest.json");
const MANIFEST = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));

const CONTENT_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf"
};

const ROUTE_TABLE = new Map();

for (const entry of MANIFEST.assets) {
  const fullPath = path.join(__dirname, entry.path);
  const isBinary = entry.contentType === "image/png" || entry.precompressed === true;
  ROUTE_TABLE.set(entry.url, {
    filePath: fullPath,
    contentType: entry.contentType,
    cacheControl: "public, max-age=300, must-revalidate",
    sha256: entry.sha256,
    immutable: false,
    precompressed: isBinary
  });
  if (entry.hashedUrl && entry.hashedPath) {
    ROUTE_TABLE.set(entry.hashedUrl, {
      filePath: path.join(__dirname, entry.hashedPath),
      contentType: entry.contentType,
      cacheControl: entry.cacheControl || "public, max-age=31536000, immutable",
      sha256: entry.sha256,
      immutable: true,
      precompressed: isBinary
    });
  }
  if (entry.upstreamUrl && entry.upstreamPath) {
    ROUTE_TABLE.set(entry.upstreamUrl, {
      filePath: path.join(__dirname, entry.upstreamPath),
      contentType: entry.contentType,
      cacheControl: "public, max-age=31536000, immutable",
      sha256: entry.upstreamSha256 || "",
      immutable: true
    });
  }
}

for (const f of MANIFEST.fonts || []) {
  ROUTE_TABLE.set(f.url, {
    filePath: path.join(__dirname, f.relPath),
    contentType: CONTENT_TYPES[".woff2"],
    cacheControl: "public, max-age=31536000, immutable",
    sha256: f.sha256,
    immutable: true,
    precompressed: true
  });
}

ROUTE_TABLE.set("/assets/manifest.json", {
  filePath: MANIFEST_PATH,
  contentType: "application/json; charset=utf-8",
  cacheControl: "public, max-age=60, must-revalidate",
  sha256: "",
  immutable: false
});

ROUTE_TABLE.set("/assets/fonts/fonts.json", {
  filePath: path.join(__dirname, "fonts/fonts.json"),
  contentType: "application/json; charset=utf-8",
  cacheControl: "public, max-age=300, must-revalidate",
  sha256: "",
  immutable: false
});

export function getAssetManifest() {
  return MANIFEST;
}

export function resolveAsset(urlPath) {
  const clean = String(urlPath || "").split("?")[0];
  if (ROUTE_TABLE.has(clean)) {
    return ROUTE_TABLE.get(clean);
  }
  const svgMatch = clean.match(/^\/assets\/icons\/svg\/(icon-\d{2}\.svg)$/);
  if (svgMatch) {
    const filePath = path.join(__dirname, "icons/svg", svgMatch[1]);
    if (fs.existsSync(filePath)) {
      return {
        filePath,
        contentType: CONTENT_TYPES[".svg"],
        cacheControl: "public, max-age=3600",
        sha256: "",
        immutable: false
      };
    }
  }
  return null;
}

export function getHeadTags(options = {}) {
  const deferJetbox = options.deferJetbox !== false;
  const find = (cls) => MANIFEST.assets.find((a) => a.assetClass === cls);

  const fp = find("css-bundle-first-paint");
  const full = find("css-bundle-full");
  const jetbox = MANIFEST.assets.find((a) => a.path === "css/jetbox.css");

  const lines = [];
  if (deferJetbox && fp && jetbox) {
    lines.push(
      `  <link rel="stylesheet" href="${fp.hashedUrl}" />`,
      `  <link rel="preload" as="style" href="${jetbox.hashedUrl}" onload="this.onload=null;this.rel='stylesheet'" />`,
      `  <noscript><link rel="stylesheet" href="${jetbox.hashedUrl}" /></noscript>`
    );
  } else if (full) {
    lines.push(`  <link rel="stylesheet" href="${full.hashedUrl}" />`);
  }
  return lines.join("\n");
}

export function getInlineSpriteMarkup() {
  return fs.readFileSync(path.join(__dirname, "sprite.svg"), "utf8");
}

export function getDeduplicatedSpriteMarkup() {
  return fs.readFileSync(path.join(__dirname, "sprite-dedup.svg"), "utf8");
}

/* In-memory cache of { raw, br, gz } buffers keyed by filePath (reads pre-compressed sidecars when present). */
const PAYLOAD_CACHE = new Map();

function loadCachedPayload(route) {
  let entry = PAYLOAD_CACHE.get(route.filePath);
  if (entry) return entry;

  const raw = fs.readFileSync(route.filePath);
  let br = null;
  let gz = null;
  if (!route.precompressed && raw.length >= 1024) {
    const brPath = route.filePath + ".br";
    const gzPath = route.filePath + ".gz";
    br = fs.existsSync(brPath) ? fs.readFileSync(brPath) : zlib.brotliCompressSync(raw);
    gz = fs.existsSync(gzPath) ? fs.readFileSync(gzPath) : zlib.gzipSync(raw, { level: 6 });
  }
  entry = { raw, br, gz };
  PAYLOAD_CACHE.set(route.filePath, entry);
  return entry;
}

export function serveAsset(req, res) {
  const route = resolveAsset(req.url);
  if (!route) return false;

  const etag = route.sha256 ? `"${route.sha256.slice(0, 16)}"` : "";

  if (etag && req.headers && req.headers["if-none-match"] === etag) {
    res.writeHead(304, {
      "Cache-Control": route.cacheControl,
      ETag: etag
    });
    res.end();
    return true;
  }

  const cached = loadCachedPayload(route);
  const acceptEnc = String((req.headers && req.headers["accept-encoding"]) || "");
  let body = cached.raw;
  let encoding = null;
  if (cached.br && acceptEnc.includes("br")) {
    body = cached.br;
    encoding = "br";
  } else if (cached.gz && acceptEnc.includes("gzip")) {
    body = cached.gz;
    encoding = "gzip";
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

  res.writeHead(200, headers);
  if (req.method === "HEAD") {
    res.end();
  } else {
    res.end(body);
  }
  return true;
}
