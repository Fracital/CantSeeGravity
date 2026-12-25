#!/usr/bin/env node
/**
 * Sync self-hosted Plugins Marketplace icons and catalog from
 * `parity/dom/live_rip/plugins.html`.
 *
 * Downloads unique plugin logos into `web/ui/assets/plugins/` (skipping any
 * fetch failures cleanly) and emits `web/ui/assets/plugins/catalog.json`
 * referencing ONLY same-origin `/assets/plugins/<file>` URLs (zero external
 * gstatic.com COEP failures).
 *
 * Pure Node.js ESM, zero npm dependencies.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = "/home/dev/src/cantseegravity";
const PLUGINS_HTML = path.join(ROOT, "parity", "dom", "live_rip", "plugins.html");
const OUT_DIR = path.join(ROOT, "web", "ui", "assets", "plugins");
const CATALOG_PATH = path.join(OUT_DIR, "catalog.json");

function decodeEntities(s) {
  return String(s || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function stripTags(s) {
  return decodeEntities(String(s || "").replace(/<[^>]+>/g, " "));
}

function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "plugin";
}

function extFromUrl(urlStr, contentType) {
  try {
    const p = new URL(urlStr).pathname.toLowerCase();
    if (p.endsWith(".svg")) return ".svg";
    if (p.endsWith(".png")) return ".png";
    if (p.endsWith(".webp")) return ".webp";
    if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return ".jpg";
  } catch {
    /* ignore */
  }
  const ct = String(contentType || "").toLowerCase();
  if (ct.includes("svg")) return ".svg";
  if (ct.includes("png")) return ".png";
  if (ct.includes("webp")) return ".webp";
  if (ct.includes("jpeg") || ct.includes("jpg")) return ".jpg";
  return ".svg";
}

function extractPrimaryRoot(html) {
  const m = html.match(
    /<!-- selector: \[data-testid='aux-pane-split'\] > div:first-child -->\n([\s\S]*?)(?:\n\n<!-- selector:|$)/
  );
  return m ? m[1] : html;
}

function parsePluginsCatalog(primaryHtml) {
  const featured = [];
  const stageIdx = primaryHtml.indexOf('data-testid="featured-carousel-stage"');
  const firstH2Idx = primaryHtml.indexOf("<h2");
  if (stageIdx !== -1) {
    const heroSlice = firstH2Idx > stageIdx ? primaryHtml.slice(stageIdx, firstH2Idx) : primaryHtml.slice(stageIdx, stageIdx + 24000);
    const slides = heroSlice.split('data-testid="featured-carousel-eyebrow"').slice(1);
    for (const sl of slides) {
      const eyebrow = stripTags((sl.match(/^[^>]*>([\s\S]*?)<\//) || [])[1] || "Featured");
      const headline = stripTags((sl.match(/data-testid="featured-carousel-headline"[^>]*>([\s\S]*?)<\//) || [])[1] || "");
      const description = stripTags((sl.match(/data-testid="featured-carousel-description"[^>]*>([\s\S]*?)<\//) || [])[1] || "");
      const action = stripTags((sl.match(/data-testid="featured-carousel-primary-action"[^>]*>([\s\S]*?)<\/button>/) || [])[1] || "View");
      if (headline) {
        featured.push({ eyebrow, name: headline, description, action, iconUrl: null });
      }
    }
    const tileMatches = [...heroSlice.matchAll(/data-testid="featured-carousel-member-tile"[\s\S]*?<img[^>]+src="([^"]+)"/g)];
    for (let i = 0; i < Math.min(featured.length, tileMatches.length); i++) {
      featured[i].iconUrl = decodeEntities(tileMatches[i][1]);
    }
  }

  const sections = [];
  const h2Matches = [...primaryHtml.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)];
  for (let i = 0; i < h2Matches.length; i++) {
    const title = stripTags(h2Matches[i][1]);
    if (!title) continue;
    const start = h2Matches[i].index + h2Matches[i][0].length;
    const end = i + 1 < h2Matches.length ? h2Matches[i + 1].index : primaryHtml.length;
    const chunk = primaryHtml.slice(start, end);
    const cards = [];
    const cardParts = chunk.split('data-testid="customization-card"').slice(1);
    for (const part of cardParts) {
      const nameAttr = (part.match(/data-card-name="([^"]+)"/) || [])[1];
      const imgSrc = (part.match(/<img[^>]+src="([^"]+)"/) || [])[1];
      const pDesc = (part.match(/<p[^>]*>([\s\S]*?)<\/p>/) || [])[1];
      const spanTexts = [...part.matchAll(/<span[^>]*>([^<]{2,120})<\/span>/g)]
        .map((m) => decodeEntities(m[1]))
        .filter((t) => t && t !== nameAttr && !/^(install|installed|open|view|configure)$/i.test(t));
      const name = decodeEntities(nameAttr || spanTexts[0] || "");
      if (!name) continue;
      const description = stripTags(pDesc || spanTexts[1] || "");
      const badge = spanTexts.find((t) => /^(official|partner|verified|google|mcp|skill)$/i.test(t)) || null;
      cards.push({
        id: slugify(name),
        name,
        description,
        badge,
        iconUrl: imgSrc ? decodeEntities(imgSrc) : null,
      });
    }
    if (cards.length > 0) {
      sections.push({ id: slugify(title), title, cards });
    }
  }

  return { featured, sections };
}

async function downloadIcon(urlStr, hintName) {
  const hash = crypto.createHash("sha256").update(urlStr).digest("hex").slice(0, 10);
  const baseSlug = slugify(hintName);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(urlStr, {
      signal: controller.signal,
      headers: { "User-Agent": "CantSeeGravity-AssetSync/1.0" },
    });
    if (!res.ok) return { ok: false, status: res.status };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) return { ok: false, status: 0 };
    const ext = extFromUrl(urlStr, res.headers.get("content-type"));
    const filename = `${baseSlug}-${hash}${ext}`;
    const outPath = path.join(OUT_DIR, filename);
    fs.writeFileSync(outPath, buf);
    return { ok: true, filename, bytes: buf.length, localUrl: `/assets/plugins/${filename}` };
  } catch (err) {
    return { ok: false, error: err && err.message ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  if (!fs.existsSync(PLUGINS_HTML)) {
    throw new Error(`Missing ${PLUGINS_HTML}; run parity/scripts/dump_live_ag_dom.mjs first`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const rawHtml = fs.readFileSync(PLUGINS_HTML, "utf8");
  const primary = extractPrimaryRoot(rawHtml);
  const { featured, sections } = parsePluginsCatalog(primary);

  const urlToHint = new Map();
  for (const f of featured) {
    if (f.iconUrl && !urlToHint.has(f.iconUrl)) urlToHint.set(f.iconUrl, f.name);
  }
  for (const sec of sections) {
    for (const c of sec.cards) {
      if (c.iconUrl && !urlToHint.has(c.iconUrl)) urlToHint.set(c.iconUrl, c.name);
    }
  }

  const downloaded = new Map();
  let totalBytes = 0;
  let okCount = 0;
  let failCount = 0;

  const entries = [...urlToHint.entries()];
  const concurrency = 8;
  let cursor = 0;
  async function worker() {
    while (cursor < entries.length) {
      const idx = cursor++;
      const [urlStr, hint] = entries[idx];
      const res = await downloadIcon(urlStr, hint);
      if (res.ok) {
        downloaded.set(urlStr, res.localUrl);
        totalBytes += res.bytes;
        okCount++;
      } else {
        failCount++;
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => worker()));

  const cleanFeatured = featured.map((f) => ({
    eyebrow: f.eyebrow,
    name: f.name,
    description: f.description,
    action: f.action,
    icon: f.iconUrl ? downloaded.get(f.iconUrl) || null : null,
  }));

  const cleanSections = sections.map((sec) => ({
    id: sec.id,
    title: sec.title,
    cards: sec.cards.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      badge: c.badge,
      icon: c.iconUrl ? downloaded.get(c.iconUrl) || null : null,
    })),
  }));

  const catalog = {
    generatedAt: new Date().toISOString(),
    source: "parity/dom/live_rip/plugins.html",
    featured: cleanFeatured,
    sections: cleanSections,
    stats: {
      featuredCount: cleanFeatured.length,
      sectionCount: cleanSections.length,
      cardCount: cleanSections.reduce((a, s) => a + s.cards.length, 0),
      iconsDownloaded: okCount,
      iconsFailed: failCount,
      totalIconBytes: totalBytes,
    },
  };

  fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2));
  console.log(
    JSON.stringify(
      {
        catalog: path.relative(ROOT, CATALOG_PATH),
        ...catalog.stats,
        totalKB: Math.round((totalBytes / 1024) * 10) / 10,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("[sync_plugin_assets] ERROR:", err && err.stack ? err.stack : String(err));
  process.exit(1);
});
