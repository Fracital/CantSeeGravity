/*
 * Full Artifacts list, See All dedicated view, and List/Grid Views inside
 * the Right Side Pane for CantSeeGravity (Antigravity maximum parity).
 *
 * Uses verbatim Antigravity CSS tokens (--background, --card, --border,
 * --secondary, --primary, --foreground, --muted-foreground) and backs live
 * artifact discovery/reading/downloading via Dusk VFS, session overview state,
 * and /api/overview + /api/file endpoints.
 *
 * Plain ASCII only, zero npm packages.
 */

export const ARTIFACT_CATEGORIES = Object.freeze([
  { id: "all", label: "All" },
  { id: "markdown", label: "Markdown" },
  { id: "images", label: "Images" },
  { id: "code", label: "Code" },
  { id: "plans", label: "Plans" }
]);

const VIEW_MODE_STORAGE_KEY = "csg.artifacts.viewMode";
const ARTIFACTS_STYLE_ID = "csg-artifacts-view-style";
const LAST_ARTIFACTS_CACHE = new Map();

const IMAGE_EXTS = new Set([
  "png", "jpg", "jpeg", "webp", "gif", "svg", "bmp", "ico", "avif", "heic", "heif"
]);
const MARKDOWN_EXTS = new Set(["md", "mdx", "markdown", "txt", "rst"]);
const CODE_EXTS = new Set([
  "js", "mjs", "cjs", "ts", "tsx", "jsx", "c", "h", "cc", "cpp", "hpp",
  "rs", "go", "py", "sh", "bash", "zsh", "lua", "rb", "php", "java",
  "kt", "swift", "css", "scss", "html", "htm", "json", "jsonc", "yaml",
  "yml", "toml", "xml", "sql", "cmake", "mk", "makefile", "dockerfile",
  "zig", "wasm", "wat", "ini", "conf", "env"
]);
const PLAN_NAME_RE = /(^|[\/_-])(plan|implementation[_-]?plan|task|walkthrough|roadmap|spec|design|checklist|architecture)([._-]|$)/i;

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(s) {
  return escapeHtml(s);
}

export function isSafeArtifactUri(p) {
  if (typeof p !== "string") return false;
  const trimmed = p.trim();
  if (!trimmed) return false;
  if (/[\x00-\x1f]/.test(trimmed)) return false;
  if (/(^|[\\/])\.\.([\\/]|$)/.test(trimmed)) return false;
  if (/^(javascript|vbscript):/i.test(trimmed)) return false;
  return true;
}

export function getArtifactExtension(uriOrName) {
  const clean = String(uriOrName || "")
    .replace(/^file:\/\//i, "")
    .split(/[?#]/)[0]
    .trim();
  const base = clean.split(/[\\/]/).filter(Boolean).pop() || "";
  const dot = base.lastIndexOf(".");
  if (dot <= 0 || dot === base.length - 1) return "";
  return base.slice(dot + 1).toLowerCase();
}

export function classifyArtifactType(art) {
  if (!art || typeof art !== "object") return "markdown";
  const explicit = String(art.category || art.type || art.kind || "").toLowerCase();
  const rawPath = String(art.path || art.uri || art.name || art.title || "");
  const title = String(art.title || art.name || "");
  const mime = String(art.mimeType || art.mime || "").toLowerCase();
  const ext = getArtifactExtension(rawPath) || getArtifactExtension(title);

  if (explicit === "image" || explicit === "images" || mime.startsWith("image/") || IMAGE_EXTS.has(ext)) {
    return "images";
  }
  if (
    explicit === "plan" ||
    explicit === "plans" ||
    explicit === "implementation_plan" ||
    explicit === "task" ||
    explicit === "walkthrough" ||
    PLAN_NAME_RE.test(rawPath) ||
    PLAN_NAME_RE.test(title)
  ) {
    return "plans";
  }
  if (explicit === "code" || CODE_EXTS.has(ext)) {
    return "code";
  }
  if (explicit === "markdown" || explicit === "doc" || explicit === "document" || MARKDOWN_EXTS.has(ext)) {
    return "markdown";
  }
  return "code";
}

export function formatArtifactSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return "";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatArtifactTime(ts) {
  if (!ts) return "";
  let ms = 0;
  if (typeof ts === "number" && Number.isFinite(ts)) {
    ms = ts < 1e12 ? ts * 1000 : ts;
  } else {
    const parsed = Date.parse(String(ts));
    if (Number.isFinite(parsed)) ms = parsed;
  }
  if (!ms) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 86400 * 30) return `${Math.floor(diffSec / 86400)}d ago`;
  try {
    return new Date(ms).toISOString().slice(0, 10);
  } catch {
    return "";
  }
}

export function normalizeArtifactEntry(raw, idx = 0) {
  if (!raw) return null;
  if (typeof raw === "string") {
    const clean = raw.trim();
    if (!clean) return null;
    const base = clean.split(/[\\/]/).filter(Boolean).pop() || clean;
    const entry = {
      id: `art-${idx}-${base}`,
      title: base,
      name: base,
      path: clean,
      uri: clean,
      summary: "",
      size: null,
      updatedAt: null,
      source: "session",
      previewUrl: "",
      content: null
    };
    entry.category = classifyArtifactType(entry);
    entry.ext = getArtifactExtension(clean);
    return entry;
  }
  if (typeof raw !== "object") return null;
  const pathStr = String(raw.path || raw.uri || raw.file || "").trim();
  const base = pathStr ? (pathStr.split(/[\\/]/).filter(Boolean).pop() || pathStr) : "";
  const title = String(raw.title || raw.displayName || raw.name || base || raw.id || `Artifact ${idx + 1}`).trim();
  const id = String(raw.id || pathStr || title || `art-${idx}`).trim();
  const entry = {
    id,
    title,
    name: String(raw.name || base || title),
    path: pathStr || id,
    uri: String(raw.uri || pathStr || id),
    summary: String(raw.summary || raw.description || "").trim(),
    size: typeof raw.size === "number" ? raw.size : (typeof raw.bytes === "number" ? raw.bytes : null),
    updatedAt: raw.updatedAt || raw.updated_at || raw.mtime || raw.modified || raw.timestamp || null,
    source: String(raw.source || "session"),
    previewUrl: String(raw.previewUrl || raw.thumbnailUrl || raw.dataUrl || ""),
    content: typeof raw.content === "string" ? raw.content : (typeof raw.text === "string" ? raw.text : null),
    mimeType: String(raw.mimeType || raw.mime || "")
  };
  entry.category = classifyArtifactType(entry);
  entry.ext = getArtifactExtension(entry.path) || getArtifactExtension(entry.name);
  return entry;
}

export function dedupeAndMergeArtifacts(lists) {
  const byKey = new Map();
  const ordered = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (let i = 0; i < list.length; i++) {
      const norm = normalizeArtifactEntry(list[i], ordered.length);
      if (!norm) continue;
      const key = (norm.path || norm.uri || norm.id).toLowerCase();
      if (byKey.has(key)) {
        const existing = byKey.get(key);
        if (!existing.summary && norm.summary) existing.summary = norm.summary;
        if (existing.size == null && norm.size != null) existing.size = norm.size;
        if (!existing.updatedAt && norm.updatedAt) existing.updatedAt = norm.updatedAt;
        if (!existing.previewUrl && norm.previewUrl) existing.previewUrl = norm.previewUrl;
        if (existing.content == null && norm.content != null) existing.content = norm.content;
        continue;
      }
      byKey.set(key, norm);
      ordered.push(norm);
    }
  }
  return ordered;
}

export function filterArtifacts(artifacts, { category = "all", query = "" } = {}) {
  const list = Array.isArray(artifacts) ? artifacts : [];
  const cat = String(category || "all").toLowerCase();
  const q = String(query || "").trim().toLowerCase();
  return list.filter((art) => {
    if (!art) return false;
    const artCat = art.category || classifyArtifactType(art);
    if (cat && cat !== "all") {
      if (cat === "markdown" && artCat === "plans") {
        const ext = art.ext || getArtifactExtension(art.path || art.name);
        if (!MARKDOWN_EXTS.has(ext)) return false;
      } else if (artCat !== cat) {
        return false;
      }
    }
    if (!q) return true;
    const hay = `${art.title || ""} ${art.name || ""} ${art.path || ""} ${art.summary || ""} ${artCat}`.toLowerCase();
    return hay.includes(q);
  });
}

export function countArtifactsByCategory(artifacts) {
  const list = Array.isArray(artifacts) ? artifacts : [];
  const counts = { all: list.length, markdown: 0, images: 0, code: 0, plans: 0 };
  for (const art of list) {
    if (!art) continue;
    const cat = art.category || classifyArtifactType(art);
    if (cat === "images") counts.images++;
    else if (cat === "code") counts.code++;
    else if (cat === "plans") {
      counts.plans++;
      const ext = art.ext || getArtifactExtension(art.path || art.name);
      if (MARKDOWN_EXTS.has(ext)) counts.markdown++;
    } else {
      counts.markdown++;
    }
  }
  return counts;
}

/* Verbatim Antigravity Material Symbols SVGs (14px-16px) */
const SVG_DOC = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"/></svg>';
const SVG_IMAGE = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M212.31-140Q182-140 161-161t-21-51.31v-535.38Q140-778 161-799t51.31-21h535.38Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60h535.38q4.62,0 8.46-3.85t3.85-8.46v-535.38q0-4.62-3.85-8.46t-8.46-3.85H212.31q-4.62,0-8.46,3.85t-3.85,8.46v535.38q0,4.62 3.85,8.46t8.46,3.85ZM270-290h423.08L561.54-465.38 449.23-319.23 369.23-420 270-290Z"/></svg>';
const SVG_CODE = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M320-240 80-480l240-240 43 43-197 197 197 197-43 43Zm320 0-43-43 197-197-197-197 43-43 240 240-240 240Z"/></svg>';
const SVG_PLAN = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M222-200 80-342l42-42 100 100 200-200 42 42-242 242Zm0-320L80-662l42-42 100 100 200-200 42 42-242 242Zm338 240v-60h320v60H560Zm0-320v-60h320v60H560Z"/></svg>';
const SVG_LIST = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M120-240v-60h720v60H120Zm0-210v-60h720v60H120Zm0-210v-60h720v60H120Z"/></svg>';
const SVG_GRID = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M160-520v-280h280v280H160Zm0 360v-280h280v280H160Zm360-360v-280h280v280H520Zm0 360v-280h280v280H520ZM220-580h160v-160H220v160Zm360 0h160v-160H580v160Zm0 360h160v-160H580v160Zm-360 0h160v-160H220v160Z"/></svg>';
const SVG_SEARCH = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"/></svg>';
const SVG_COPY = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M360-240q-29.7,0-50.85-21.15Q288-282.3 288-312v-480q0-29.7 21.15-50.85Q330.3-864 360-864h384q29.7,0 50.85,21.15Q816-821.7 816-792v480q0,29.7-21.15,50.85Q773.7-240 744-240H360Zm0-72h384v-480H360v480ZM216-96q-29.7,0-50.85-21.15Q144-138.3 144-168v-552h72v552h456v72H216Z"/></svg>';
const SVG_DOWNLOAD = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-328.46 309.23-499.23l42.16-43.38L450-444v-336h60v336l98.61-98.61 42.16,43.38L480-328.46ZM252.31-180Q222-180 201-201t-21-51.31v-108.46h60v108.46q0,4.62 3.85,8.46t8.46,3.85h455.38q4.62,0 8.46-3.85t3.85-8.46v-108.46h60v108.46Q780-222 759-201t-51.31,21H252.31Z"/></svg>';
const SVG_OPEN_TAB = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M212.31-140Q182-140 161-161t-21-51.31v-535.38Q140-778 161-799t51.31-21H460v60H212.31q-4.62,0-8.46,3.85t-3.85,8.46v535.38q0,4.62 3.85,8.46t8.46,3.85h535.38q4.62,0 8.46-3.85t3.85-8.46V-460h60v247.69Q820-182 799-161t-51.31,21H212.31Zm175.54-205.38-42.47-42.47L717.54-760H540v-60h280v280h-60v-177.54L387.85-345.38Z"/></svg>';
const SVG_REFRESH = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-160q-134,0-227-93t-93-227t93-227t227-93q69,0 132,28.5T720-690v-110h60v230H550v-60h138q-34-54-90.5-82T480-740q-109,0-184.5,75.5T220-480t75.5,184.5T480-220q84,0 151.5-47.5T726-392h63q-29,105-115.5,168.5T480-160Z"/></svg>';
const SVG_BACK = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M560-253.85 333.85-480 560-706.15 602.15-664 418.15-480l184,184L560-253.85Z"/></svg>';
const SVG_CHECK = '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M382-253.85L168.62-467.23l42.77-42.77L382-339.38L748.62-706l42.77,42.77L382-253.85Z"/></svg>';
const SVG_CLEAR = '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg>';

function iconForCategory(category) {
  if (category === "images") return SVG_IMAGE;
  if (category === "code") return SVG_CODE;
  if (category === "plans") return SVG_PLAN;
  return SVG_DOC;
}

function categoryBadgeLabel(category, ext) {
  if (category === "images") return (ext || "IMG").toUpperCase();
  if (category === "plans") return "PLAN";
  if (category === "markdown") return (ext || "MD").toUpperCase();
  return (ext || "CODE").toUpperCase();
}

const ARTIFACTS_VIEW_CSS = `
/* Artifacts dedicated See All + List/Grid views using verbatim Antigravity CSS tokens */
.csg-art-root {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
  min-width: 0;
  background: transparent;
  color: var(--foreground);
  overflow: hidden;
  font-family: inherit;
}
.csg-art-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px 6px;
  flex-shrink: 0;
}
.csg-art-title-wrap {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
}
.csg-art-title {
  font-size: 13px;
  line-height: 18px;
  font-weight: 500;
  color: var(--foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.csg-art-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 1px 6px;
  border-radius: 9999px;
  font-size: 11px;
  line-height: 14px;
  font-variant-numeric: tabular-nums;
  background: var(--secondary);
  color: var(--muted-foreground);
  flex-shrink: 0;
}
.csg-art-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 120ms ease, color 120ms ease, transform 80ms ease;
}
.csg-art-icon-btn:hover {
  background: var(--secondary, color-mix(in srgb, var(--foreground) 8%, transparent));
  color: var(--foreground);
}
.csg-art-icon-btn:active {
  background: color-mix(in srgb, var(--foreground) 14%, transparent);
  color: var(--foreground);
  transform: scale(0.94);
}
.csg-art-icon-btn:focus-visible {
  outline: 1px solid var(--focus-ring, color-mix(in srgb, var(--foreground) 24%, transparent));
  outline-offset: -1px;
}
.csg-art-icon-btn[aria-pressed="true"],
.csg-art-icon-btn.is-active {
  background: color-mix(in srgb, var(--foreground) 10%, transparent);
  color: var(--foreground);
}
.csg-art-view-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--foreground) 3%, transparent);
  flex-shrink: 0;
}
.csg-art-view-seg .csg-art-icon-btn {
  width: 24px;
  height: 22px;
  border-radius: 5px;
}
.csg-art-controls {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 2px 12px 10px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.csg-art-search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid color-mix(in srgb, var(--foreground) 8%, transparent);
  background: color-mix(in srgb, var(--foreground) 3.5%, transparent);
  color: var(--muted-foreground);
  transition: border-color 140ms ease, background-color 140ms ease;
}
.csg-art-search-box:focus-within {
  border-color: color-mix(in srgb, var(--foreground) 16%, transparent);
  background: color-mix(in srgb, var(--foreground) 5%, transparent);
  color: var(--foreground);
}
.csg-art-search-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--foreground);
  font-size: 13px;
  line-height: 18px;
}
.csg-art-search-input::placeholder {
  color: var(--muted-foreground);
  opacity: 0.72;
}
.csg-art-search-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-art-search-clear:hover {
  background: var(--secondary, color-mix(in srgb, var(--foreground) 8%, transparent));
  color: var(--foreground);
}
.csg-art-search-clear[hidden] {
  display: none;
}
.csg-art-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
.csg-art-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 12px;
  line-height: 16px;
  font-weight: 450;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease, transform 80ms ease;
}
.csg-art-filter-pill:hover {
  background: var(--secondary, color-mix(in srgb, var(--foreground) 8%, transparent));
  color: var(--foreground);
}
.csg-art-filter-pill:active {
  background: color-mix(in srgb, var(--foreground) 14%, transparent);
  color: var(--foreground);
  transform: scale(0.97);
}
.csg-art-filter-pill:focus-visible {
  outline: 1px solid var(--focus-ring, color-mix(in srgb, var(--foreground) 24%, transparent));
  outline-offset: -1px;
}
.csg-art-filter-pill[aria-pressed="true"] {
  background: color-mix(in srgb, var(--foreground) 10%, transparent);
  border-color: color-mix(in srgb, var(--foreground) 14%, transparent);
  color: var(--foreground);
}
.csg-art-filter-count {
  font-size: 10px;
  line-height: 12px;
  font-variant-numeric: tabular-nums;
  opacity: 0.7;
}
.csg-art-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 10px 16px;
}
.csg-art-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.csg-art-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--foreground);
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease, transform 80ms ease;
}
.csg-art-row:hover {
  background: var(--secondary, color-mix(in srgb, var(--foreground) 8%, transparent));
  border-color: var(--border);
}
.csg-art-row:active {
  background: color-mix(in srgb, var(--foreground) 12%, transparent);
  transform: scale(0.99);
}
.csg-art-row:focus-visible {
  outline: 1px solid var(--focus-ring, color-mix(in srgb, var(--foreground) 24%, transparent));
  outline-offset: -1px;
}
.csg-art-row-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: var(--card);
  border: 1px solid var(--border);
  color: var(--muted-foreground);
  flex-shrink: 0;
}
.csg-art-row-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  gap: 1px;
}
.csg-art-row-top {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.csg-art-row-title {
  font-size: 13px;
  line-height: 18px;
  font-weight: 450;
  color: var(--foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.csg-art-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 10px;
  line-height: 12px;
  font-weight: 500;
  letter-spacing: 0.02em;
  background: var(--secondary);
  color: var(--muted-foreground);
  flex-shrink: 0;
}
.csg-art-row-meta {
  font-size: 11px;
  line-height: 14px;
  color: var(--muted-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.csg-art-row-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  opacity: 0.72;
  transition: opacity 120ms ease;
}
.csg-art-row:hover .csg-art-row-actions,
.csg-art-card:hover .csg-art-card-actions {
  opacity: 1;
}
.csg-art-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 8px;
}
.csg-art-card {
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--card) 72%, transparent);
  overflow: hidden;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, transform 80ms ease;
}
.csg-art-card:hover {
  border-color: color-mix(in srgb, var(--foreground) 18%, transparent);
  background: var(--secondary, color-mix(in srgb, var(--foreground) 8%, transparent));
}
.csg-art-card:active {
  transform: scale(0.985);
}
.csg-art-card:focus-visible {
  outline: 1px solid var(--focus-ring, color-mix(in srgb, var(--foreground) 24%, transparent));
  outline-offset: -1px;
}
.csg-art-card-preview {
  position: relative;
  height: 86px;
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--foreground) 3%, transparent);
  border-bottom: 1px solid var(--border);
  overflow: hidden;
  color: var(--muted-foreground);
}
.csg-art-card-preview img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.csg-art-card-snippet {
  width: 100%;
  height: 100%;
  padding: 8px 46px 8px 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 10px;
  line-height: 13px;
  color: var(--muted-foreground);
  white-space: pre-wrap;
  overflow: hidden;
  text-align: left;
  box-sizing: border-box;
}
.csg-art-card-badge-corner {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 9px;
  line-height: 12px;
  font-weight: 500;
  background: var(--card);
  border: 1px solid var(--border);
  color: var(--muted-foreground);
}
.csg-art-card-foot {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 9px 7px;
  min-width: 0;
}
.csg-art-card-title {
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  color: var(--foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.csg-art-card-sub {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  line-height: 14px;
  color: var(--muted-foreground);
}
.csg-art-card-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  padding-top: 2px;
  border-top: 1px solid var(--border);
  opacity: 0.78;
}
.csg-art-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 36px 16px;
  text-align: center;
  color: var(--muted-foreground);
  font-size: 12px;
  line-height: 18px;
}
@media (max-width: 767px) {
  .csg-art-header {
    min-height: 46px;
    padding: 6px 10px;
  }
  .csg-art-icon-btn {
    width: 34px;
    height: 34px;
    min-width: 34px;
    min-height: 34px;
    touch-action: manipulation;
  }
  .csg-art-view-seg .csg-art-icon-btn {
    width: 34px;
    height: 32px;
    min-width: 34px;
    min-height: 32px;
  }
  .csg-art-controls {
    padding: 8px 10px;
    gap: 8px;
  }
  .csg-art-search-box {
    height: 38px;
  }
  .csg-art-search-input {
    font-size: 14px;
  }
  .csg-art-filters {
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
    gap: 6px;
    padding-bottom: 2px;
  }
  .csg-art-filters::-webkit-scrollbar {
    display: none;
  }
  .csg-art-filter-pill {
    min-height: 34px;
    height: 34px;
    padding: 0 11px;
    font-size: 12.5px;
    flex-shrink: 0;
    touch-action: manipulation;
  }
  .csg-art-row {
    min-height: 48px;
    padding: 8px 10px;
    touch-action: manipulation;
  }
  .csg-art-row-actions,
  .csg-art-card-actions {
    opacity: 1;
  }
  .csg-art-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
}
`;

export function ensureArtifactsViewStyle() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById(ARTIFACTS_STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = ARTIFACTS_STYLE_ID;
  st.textContent = ARTIFACTS_VIEW_CSS;
  document.head.appendChild(st);
}

function readViewModePref() {
  try {
    if (typeof localStorage !== "undefined") {
      const v = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (v === "grid" || v === "list") return v;
    }
  } catch {}
  return "list";
}

function writeViewModePref(mode) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode === "grid" ? "grid" : "list");
    }
  } catch {}
}

function resolveApiBase(overrideBase) {
  if (typeof overrideBase === "string" && overrideBase.length > 0) {
    return overrideBase.replace(/\/+$/, "");
  }
  const winBase =
    (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
    (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
    "";
  return winBase ? winBase.replace(/\/+$/, "") : "";
}

async function resolveDuskVfs(explicitVfs) {
  if (explicitVfs && typeof explicitVfs.readdir === "function") return explicitVfs;
  if (typeof window === "undefined") return null;
  if (window.CSGDusk && window.CSGDusk.vfs && typeof window.CSGDusk.vfs.readdir === "function") {
    return window.CSGDusk.vfs;
  }
  if (window.CSGDusk && typeof window.CSGDusk.createGuestVfs === "function") {
    try {
      const vfs = await window.CSGDusk.createGuestVfs();
      if (vfs && typeof vfs.readdir === "function") return vfs;
    } catch {}
  }
  return null;
}

export async function collectArtifactsFromDuskVfs(vfs, roots = ["/artifacts", "/home/user/artifacts", "/project/artifacts", "/tmp/artifacts"]) {
  if (!vfs || typeof vfs.readdir !== "function") return [];
  const found = [];
  const visited = new Set();

  const walk = async (dirPath, depth) => {
    if (depth > 3 || visited.has(dirPath)) return;
    visited.add(dirPath);
    let names = null;
    try {
      names = await vfs.readdir(dirPath);
    } catch {
      return;
    }
    if (!Array.isArray(names)) return;
    for (const rawName of names) {
      const name = typeof rawName === "string" ? rawName : String(rawName?.name || "");
      if (!name || name === "." || name === "..") continue;
      const full = dirPath.endsWith("/") ? `${dirPath}${name}` : `${dirPath}/${name}`;
      let st = null;
      try {
        if (typeof vfs.stat === "function") st = await vfs.stat(full);
      } catch {}
      const isDir = Boolean(
        (st && typeof st.isDirectory === "function" && st.isDirectory()) ||
        (st && st.type === "dir") ||
        (rawName && rawName.kind === "directory")
      );
      if (isDir) {
        await walk(full, depth + 1);
      } else {
        found.push(normalizeArtifactEntry({
          id: `vfs:${full}`,
          title: name,
          name,
          path: full,
          uri: full,
          size: st && typeof st.size === "number" ? st.size : null,
          updatedAt: st && (st.mtimeMs || st.mtime || null),
          source: "dusk-vfs"
        }, found.length));
      }
    }
  };

  for (const root of roots) {
    await walk(root, 0);
  }
  return found.filter(Boolean);
}

function resolveImagePreviewUrl(art, remoteBase, conversationId) {
  if (!art) return "";
  if (art.previewUrl) return art.previewUrl;
  if (art.category !== "images") return "";
  const p = String(art.path || art.uri || "");
  if (!p || !isSafeArtifactUri(p)) return "";
  if (/^(https?:|data:image\/|blob:)/i.test(p)) return p;
  if (art.source === "dusk-vfs") return "";
  const qs = new URLSearchParams();
  qs.set("path", p);
  qs.set("raw", "1");
  if (conversationId) qs.set("id", conversationId);
  return `${remoteBase}/api/file?${qs.toString()}`;
}

export function renderArtifactListRowHtml(art) {
  const cat = art.category || classifyArtifactType(art);
  const badge = categoryBadgeLabel(cat, art.ext);
  const metaParts = [];
  if (art.path) metaParts.push(art.path);
  const sz = formatArtifactSize(art.size);
  if (sz) metaParts.push(sz);
  const tm = formatArtifactTime(art.updatedAt);
  if (tm) metaParts.push(tm);
  const meta = metaParts.join("  |  ");

  return (
    `<div role="listitem" data-testid="artifact-list-row" data-artifact-id="${escapeAttr(art.id)}" data-artifact-uri="${escapeAttr(art.uri || art.path)}" data-artifact-title="${escapeAttr(art.title)}" data-artifact-category="${escapeAttr(cat)}" class="csg-art-row" tabindex="0">` +
    `<span class="csg-art-row-icon">${iconForCategory(cat)}</span>` +
    `<div class="csg-art-row-main">` +
    `<div class="csg-art-row-top">` +
    `<span class="csg-art-row-title" title="${escapeAttr(art.title)}">${escapeHtml(art.title)}</span>` +
    `<span class="csg-art-badge">${escapeHtml(badge)}</span>` +
    `</div>` +
    `<div class="csg-art-row-meta" title="${escapeAttr(meta)}">${escapeHtml(meta || art.summary || cat)}</div>` +
    `</div>` +
    `<div class="csg-art-row-actions">` +
    `<button type="button" class="csg-art-icon-btn" data-art-action="open" title="Open in tab" aria-label="Open ${escapeAttr(art.title)} in tab">${SVG_OPEN_TAB}</button>` +
    `<button type="button" class="csg-art-icon-btn" data-art-action="copy" title="Copy path" aria-label="Copy path for ${escapeAttr(art.title)}">${SVG_COPY}</button>` +
    `<button type="button" class="csg-art-icon-btn" data-art-action="download" title="Download" aria-label="Download ${escapeAttr(art.title)}">${SVG_DOWNLOAD}</button>` +
    `</div>` +
    `</div>`
  );
}

export function renderArtifactGridCardHtml(art, { remoteBase = "", conversationId = "" } = {}) {
  const cat = art.category || classifyArtifactType(art);
  const badge = categoryBadgeLabel(cat, art.ext);
  const imgUrl = resolveImagePreviewUrl(art, remoteBase, conversationId);
  const sz = formatArtifactSize(art.size);
  const tm = formatArtifactTime(art.updatedAt);
  const subLeft = sz || (art.source === "dusk-vfs" ? "VFS" : cat);
  const subRight = tm || "";

  let previewInner = "";
  if (cat === "images" && imgUrl) {
    previewInner = `<img src="${escapeAttr(imgUrl)}" alt="${escapeAttr(art.title)}" loading="lazy" />`;
  } else if (art.content || art.summary) {
    const snippet = String(art.content || art.summary).slice(0, 180);
    previewInner = `<div class="csg-art-card-snippet">${escapeHtml(snippet)}</div>`;
  } else {
    previewInner = `<span style="opacity:0.65;transform:scale(1.4);display:inline-flex;">${iconForCategory(cat)}</span>`;
  }

  return (
    `<div role="listitem" data-testid="artifact-grid-card" data-artifact-id="${escapeAttr(art.id)}" data-artifact-uri="${escapeAttr(art.uri || art.path)}" data-artifact-title="${escapeAttr(art.title)}" data-artifact-category="${escapeAttr(cat)}" class="csg-art-card" tabindex="0">` +
    `<div class="csg-art-card-preview">${previewInner}<span class="csg-art-card-badge-corner">${escapeHtml(badge)}</span></div>` +
    `<div class="csg-art-card-foot">` +
    `<div class="csg-art-card-title" title="${escapeAttr(art.title)}">${escapeHtml(art.title)}</div>` +
    `<div class="csg-art-card-sub"><span class="truncate">${escapeHtml(subLeft)}</span><span>${escapeHtml(subRight)}</span></div>` +
    `<div class="csg-art-card-actions">` +
    `<button type="button" class="csg-art-icon-btn" data-art-action="open" title="Open in tab" aria-label="Open ${escapeAttr(art.title)} in tab">${SVG_OPEN_TAB}</button>` +
    `<button type="button" class="csg-art-icon-btn" data-art-action="copy" title="Copy path" aria-label="Copy path for ${escapeAttr(art.title)}">${SVG_COPY}</button>` +
    `<button type="button" class="csg-art-icon-btn" data-art-action="download" title="Download" aria-label="Download ${escapeAttr(art.title)}">${SVG_DOWNLOAD}</button>` +
    `</div>` +
    `</div>` +
    `</div>`
  );
}

export function renderArtifactsViewHtml({
  artifacts = [],
  viewMode = "list",
  category = "all",
  query = "",
  loading = false,
  showBack = false,
  remoteBase = "",
  conversationId = ""
} = {}) {
  const normalized = dedupeAndMergeArtifacts([artifacts]);
  const counts = countArtifactsByCategory(normalized);
  const filtered = filterArtifacts(normalized, { category, query });
  const isGrid = viewMode === "grid";

  const filterPills = ARTIFACT_CATEGORIES.map((c) => {
    const active = c.id === category;
    const cnt = counts[c.id] || 0;
    return (
      `<button type="button" class="csg-art-filter-pill" data-testid="artifacts-filter-${c.id}" data-art-filter="${c.id}" aria-pressed="${active ? "true" : "false"}">` +
      `<span>${escapeHtml(c.label)}</span><span class="csg-art-filter-count">${cnt}</span></button>`
    );
  }).join("");

  let bodyInner = "";
  if (loading && normalized.length === 0) {
    bodyInner = `<div class="csg-art-empty" data-testid="artifacts-loading">Loading artifacts...</div>`;
  } else if (filtered.length === 0) {
    const msg = query || category !== "all"
      ? "No artifacts match the active filter."
      : "No artifacts in this session yet.";
    bodyInner = `<div class="csg-art-empty" data-testid="artifacts-empty">${escapeHtml(msg)}</div>`;
  } else if (isGrid) {
    bodyInner =
      `<div role="list" class="csg-art-grid" data-testid="artifacts-grid">` +
      filtered.map((a) => renderArtifactGridCardHtml(a, { remoteBase, conversationId })).join("") +
      `</div>`;
  } else {
    bodyInner =
      `<div role="list" class="csg-art-list" data-testid="artifacts-list">` +
      filtered.map(renderArtifactListRowHtml).join("") +
      `</div>`;
  }

  return (
    `<div class="csg-art-root" data-testid="aux-pane-artifacts" data-view-mode="${isGrid ? "grid" : "list"}">` +
    `<div class="csg-art-header">` +
    (showBack
      ? `<button type="button" class="csg-art-icon-btn" data-art-back="1" title="Back to Overview" aria-label="Back to Overview">${SVG_BACK}</button>`
      : "") +
    `<div class="csg-art-title-wrap">` +
    `<span class="csg-art-title">Artifacts</span>` +
    `<span class="csg-art-count" data-testid="artifacts-total-count">${filtered.length}${filtered.length !== normalized.length ? ` / ${normalized.length}` : ""}</span>` +
    `</div>` +
    `<div class="csg-art-view-seg" role="group" aria-label="View mode">` +
    `<button type="button" class="csg-art-icon-btn${!isGrid ? " is-active" : ""}" data-testid="artifacts-view-list" data-art-view-mode="list" aria-pressed="${!isGrid ? "true" : "false"}" title="List view" aria-label="List view">${SVG_LIST}</button>` +
    `<button type="button" class="csg-art-icon-btn${isGrid ? " is-active" : ""}" data-testid="artifacts-view-grid" data-art-view-mode="grid" aria-pressed="${isGrid ? "true" : "false"}" title="Grid view" aria-label="Grid view">${SVG_GRID}</button>` +
    `</div>` +
    `<button type="button" class="csg-art-icon-btn" data-art-refresh="1" title="Refresh artifacts" aria-label="Refresh artifacts">${SVG_REFRESH}</button>` +
    `</div>` +
    `<div class="csg-art-controls">` +
    `<div class="csg-art-search-box">${SVG_SEARCH}<input type="text" class="csg-art-search-input" data-testid="artifacts-search-input" data-art-search="1" value="${escapeAttr(query)}" placeholder="Search artifacts by name or path..." aria-label="Search artifacts" /><button type="button" class="csg-art-search-clear" data-art-search-clear="1" title="Clear search" aria-label="Clear search"${query ? "" : " hidden"}>${SVG_CLEAR}</button></div>` +
    `<div class="csg-art-filters" role="group" aria-label="Filter artifacts by type">${filterPills}</div>` +
    `</div>` +
    `<div class="csg-art-body custom-scrollbar">${bodyInner}</div>` +
    `</div>`
  );
}

async function readArtifactBytesForDownload(art, { vfs = null, remoteBase = "", conversationId = "", fetchFn = null } = {}) {
  if (typeof art.content === "string") {
    return { text: art.content, mime: art.mimeType || "text/plain;charset=utf-8" };
  }
  if (art.previewUrl && /^data:/i.test(art.previewUrl)) {
    return { dataUrl: art.previewUrl };
  }
  const targetPath = String(art.path || art.uri || "").trim();
  if (vfs && typeof vfs.readFile === "function" && targetPath) {
    try {
      const data = await vfs.readFile(targetPath);
      if (data instanceof Uint8Array || data instanceof ArrayBuffer) {
        return { bytes: data, mime: art.mimeType || "application/octet-stream" };
      }
      if (typeof data === "string") {
        return { text: data, mime: art.mimeType || "text/plain;charset=utf-8" };
      }
    } catch {}
  }
  const fetcher = typeof fetchFn === "function" ? fetchFn : (typeof fetch === "function" ? fetch : null);
  if (fetcher && targetPath && isSafeArtifactUri(targetPath)) {
    const qs = new URLSearchParams();
    qs.set("path", targetPath);
    if (conversationId) qs.set("id", conversationId);
    const urls = Array.from(new Set([
      `/api/file?${qs.toString()}`,
      ...(remoteBase ? [`${remoteBase}/api/file?${qs.toString()}`] : [])
    ]));
    for (const u of urls) {
      try {
        const r = await fetcher(u, { credentials: "include" });
        if (r && r.ok) {
          const ct = String(r.headers?.get?.("content-type") || "").toLowerCase();
          if (ct.includes("json")) {
            const j = await r.json().catch(() => null);
            if (j && typeof j.content === "string") {
              return { text: j.content, mime: art.mimeType || "text/plain;charset=utf-8" };
            }
          } else if (typeof r.blob === "function") {
            const blob = await r.blob();
            return { blob };
          }
        }
      } catch {}
    }
  }
  return { text: targetPath || art.title || "", mime: "text/plain;charset=utf-8" };
}

export async function triggerArtifactDownload(art, opts = {}) {
  if (typeof document === "undefined" || !art) return false;
  const filename = String(art.name || art.title || "artifact.txt").split(/[\\/]/).pop() || "artifact.txt";
  const payload = await readArtifactBytesForDownload(art, opts);
  let url = "";
  let revoke = false;
  if (payload.dataUrl) {
    url = payload.dataUrl;
  } else if (payload.blob) {
    url = URL.createObjectURL(payload.blob);
    revoke = true;
  } else if (payload.bytes) {
    const blob = new Blob([payload.bytes], { type: payload.mime || "application/octet-stream" });
    url = URL.createObjectURL(blob);
    revoke = true;
  } else {
    const blob = new Blob([String(payload.text ?? "")], { type: payload.mime || "text/plain;charset=utf-8" });
    url = URL.createObjectURL(blob);
    revoke = true;
  }
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body?.appendChild?.(a);
  a.click();
  a.remove?.();
  if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
    window.dispatchEvent(new CustomEvent("csg:artifact-download", { detail: { filename, path: art.path || art.uri || "" } }));
  }
  if (revoke) {
    setTimeout(() => {
      try { URL.revokeObjectURL(url); } catch {}
    }, 1000);
  }
  return true;
}

export function mountArtifactsView(containerEl, options = {}) {
  if (!containerEl) return null;
  ensureArtifactsViewStyle();

  const remoteBase = resolveApiBase(options.remoteBase);
  const fetchImpl = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? fetch.bind(globalThis) : null);

  const convKey = String(options.conversationId || options.conversation_id || "__default__");
  const initialArtifacts = dedupeAndMergeArtifacts([
    options.artifacts || [],
    (!Array.isArray(options.artifacts) || options.artifacts.length === 0) ? (LAST_ARTIFACTS_CACHE.get(convKey) || []) : []
  ]);
  if (initialArtifacts.length > 0) LAST_ARTIFACTS_CACHE.set(convKey, initialArtifacts.slice());
  const state = {
    artifacts: initialArtifacts,
    viewMode: options.viewMode === "grid" || options.viewMode === "list" ? options.viewMode : readViewModePref(),
    category: options.category || "all",
    query: options.query || "",
    loading: false,
    conversationId: options.conversationId || options.conversation_id || "",
    showBack: options.showBack !== false
  };

  let destroyed = false;
  let loadEpoch = 0;

  const findArtifactById = (id, uri) => {
    return state.artifacts.find((a) => a.id === id || (uri && (a.uri === uri || a.path === uri))) || null;
  };

  const openArtifact = (art) => {
    if (!art) return;
    const targetPath = String(art.path || art.uri || "").trim();
    if (!isSafeArtifactUri(targetPath)) return;
    if (typeof options.onOpenArtifact === "function") {
      options.onOpenArtifact(art);
      return;
    }
    const isImage = (art.category || classifyArtifactType(art)) === "images";
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      if (isImage) {
        const photoDetail = {
          path: targetPath,
          uri: targetPath,
          name: art.name || art.title || "",
          title: art.title || "",
          src: art.previewUrl || "",
          url: art.previewUrl || "",
          size: typeof art.size === "number" ? art.size : 0,
          artifact: art,
          remoteBase,
          conversationId: state.conversationId
        };
        const photoEv = new CustomEvent("csg:open-photo", {
          detail: photoDetail,
          cancelable: true
        });
        window.dispatchEvent(photoEv);
        if (photoEv.defaultPrevented) return;
        if (window.CSGPhotoViewer && typeof window.CSGPhotoViewer.openPhotoViewerInAuxPanel === "function") {
          window.CSGPhotoViewer.openPhotoViewerInAuxPanel(photoDetail);
          return;
        }
        import("./photo_viewer.js")
          .then((mod) => {
            if (mod && typeof mod.openPhotoViewerInAuxPanel === "function") {
              mod.openPhotoViewerInAuxPanel(photoDetail);
            }
          })
          .catch(() => {
            window.dispatchEvent(new CustomEvent("csg:open-file", { detail: photoDetail, cancelable: true }));
          });
        return;
      }
      const openEv = new CustomEvent("csg:open-file", {
        detail: { path: targetPath, uri: targetPath, title: art.title, artifact: art, conversationId: state.conversationId },
        cancelable: true
      });
      window.dispatchEvent(openEv);
      window.dispatchEvent(new CustomEvent("csg:open-artifact", {
        detail: { id: art.id, uri: targetPath, path: targetPath, title: art.title, category: art.category }
      }));
    }
  };

  const bindItemListeners = (scopeEl) => {
    if (!scopeEl) return;
    scopeEl.querySelectorAll("[data-artifact-id]").forEach((itemEl) => {
      const id = itemEl.getAttribute("data-artifact-id") || "";
      const uri = itemEl.getAttribute("data-artifact-uri") || "";
      const art = findArtifactById(id, uri);
      if (!art) return;

      itemEl.addEventListener("click", (ev) => {
        const actBtn = ev.target?.closest?.("[data-art-action]");
        if (actBtn) {
          ev.stopPropagation();
          const act = actBtn.getAttribute("data-art-action");
          if (act === "open") {
            openArtifact(art);
          } else if (act === "copy") {
            const p = art.path || art.uri || "";
            if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
              navigator.clipboard.writeText(p).catch(() => {});
            }
            if (actBtn._csgCopyTimer) {
              clearTimeout(actBtn._csgCopyTimer);
              actBtn._csgCopyTimer = null;
            }
            actBtn.innerHTML = SVG_CHECK;
            actBtn.setAttribute("data-copied", "1");
            actBtn._csgCopyTimer = setTimeout(() => {
              actBtn._csgCopyTimer = null;
              if (actBtn.isConnected) {
                actBtn.innerHTML = SVG_COPY;
                actBtn.removeAttribute("data-copied");
              }
            }, 1200);
          } else if (act === "download") {
            const vfsSync =
              (options.vfs && typeof options.vfs.readFile === "function" ? options.vfs : null) ||
              (typeof window !== "undefined" && window.CSGDusk && window.CSGDusk.vfs && typeof window.CSGDusk.vfs.readFile === "function"
                ? window.CSGDusk.vfs
                : null);
            triggerArtifactDownload(art, {
              vfs: vfsSync,
              remoteBase,
              conversationId: state.conversationId,
              fetchFn: fetchImpl
            }).catch(() => {});
          }
          return;
        }
        openArtifact(art);
      });

      itemEl.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openArtifact(art);
        }
      });
    });
  };

  const renderBodyInnerHtml = (normalized, filtered) => {
    const isGrid = state.viewMode === "grid";
    if (state.loading && normalized.length === 0) {
      return `<div class="csg-art-empty" data-testid="artifacts-loading">Loading artifacts...</div>`;
    }
    if (filtered.length === 0) {
      const msg = state.query || state.category !== "all"
        ? "No artifacts match the active filter."
        : "No artifacts in this session yet.";
      return `<div class="csg-art-empty" data-testid="artifacts-empty">${escapeHtml(msg)}</div>`;
    }
    if (isGrid) {
      return (
        `<div role="list" class="csg-art-grid" data-testid="artifacts-grid">` +
        filtered.map((a) => renderArtifactGridCardHtml(a, { remoteBase, conversationId: state.conversationId })).join("") +
        `</div>`
      );
    }
    return (
      `<div role="list" class="csg-art-list" data-testid="artifacts-list">` +
      filtered.map(renderArtifactListRowHtml).join("") +
      `</div>`
    );
  };

  const updateResultsOnly = () => {
    if (destroyed) return;
    const rootEl = containerEl.querySelector('[data-testid="aux-pane-artifacts"]');
    const bodyEl = containerEl.querySelector(".csg-art-body");
    if (!rootEl || !bodyEl) {
      paint(false);
      return;
    }
    const normalized = dedupeAndMergeArtifacts([state.artifacts]);
    const counts = countArtifactsByCategory(normalized);
    const filtered = filterArtifacts(normalized, { category: state.category, query: state.query });
    const isGrid = state.viewMode === "grid";

    rootEl.setAttribute("data-view-mode", isGrid ? "grid" : "list");

    const countEl = containerEl.querySelector('[data-testid="artifacts-total-count"]');
    if (countEl) {
      countEl.textContent = `${filtered.length}${filtered.length !== normalized.length ? ` / ${normalized.length}` : ""}`;
    }

    containerEl.querySelectorAll("[data-art-view-mode]").forEach((btn) => {
      const active = (btn.getAttribute("data-art-view-mode") === "grid") === isGrid;
      btn.setAttribute("aria-pressed", active ? "true" : "false");
      btn.classList.toggle("is-active", active);
    });

    containerEl.querySelectorAll("[data-art-filter]").forEach((btn) => {
      const id = btn.getAttribute("data-art-filter") || "all";
      btn.setAttribute("aria-pressed", id === state.category ? "true" : "false");
      const cntEl = btn.querySelector(".csg-art-filter-count");
      if (cntEl) cntEl.textContent = String(counts[id] || 0);
    });

    const clearBtn = containerEl.querySelector('[data-art-search-clear="1"]');
    if (clearBtn) {
      if (state.query) clearBtn.removeAttribute("hidden");
      else clearBtn.setAttribute("hidden", "");
    }

    bodyEl.innerHTML = renderBodyInnerHtml(normalized, filtered);
    bindItemListeners(bodyEl);
  };

  const paint = (preserveFocus = false) => {
    if (destroyed) return;
    const activeSearch = preserveFocus && typeof document !== "undefined"
      ? document.activeElement?.getAttribute?.("data-art-search") === "1"
      : false;
    const selStart = activeSearch ? document.activeElement.selectionStart : null;
    const selEnd = activeSearch ? document.activeElement.selectionEnd : null;

    containerEl.innerHTML = renderArtifactsViewHtml({
      artifacts: state.artifacts,
      viewMode: state.viewMode,
      category: state.category,
      query: state.query,
      loading: state.loading,
      showBack: state.showBack,
      remoteBase,
      conversationId: state.conversationId
    });

    const searchInput = containerEl.querySelector('[data-art-search="1"]');
    if (searchInput) {
      if (activeSearch) {
        searchInput.focus();
        if (typeof selStart === "number" && typeof searchInput.setSelectionRange === "function") {
          try { searchInput.setSelectionRange(selStart, selEnd ?? selStart); } catch {}
        }
      }
      searchInput.addEventListener("input", () => {
        state.query = searchInput.value;
        updateResultsOnly();
      });
    }

    containerEl.querySelector('[data-art-search-clear="1"]')?.addEventListener("click", () => {
      state.query = "";
      if (searchInput) {
        searchInput.value = "";
        searchInput.focus();
      }
      updateResultsOnly();
    });

    containerEl.querySelector('[data-art-back="1"]')?.addEventListener("click", () => {
      if (typeof options.onBack === "function") {
        options.onBack();
      } else if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:open-aux-view", { detail: { view: "Overview" } }));
      }
    });

    containerEl.querySelector('[data-art-refresh="1"]')?.addEventListener("click", () => {
      refresh();
    });

    containerEl.querySelectorAll("[data-art-view-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.getAttribute("data-art-view-mode") === "grid" ? "grid" : "list";
        if (state.viewMode !== nextMode) {
          state.viewMode = nextMode;
          writeViewModePref(nextMode);
          updateResultsOnly();
        }
      });
    });

    containerEl.querySelectorAll("[data-art-filter]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextCat = btn.getAttribute("data-art-filter") || "all";
        if (state.category !== nextCat) {
          state.category = nextCat;
          updateResultsOnly();
        }
      });
    });

    bindItemListeners(containerEl.querySelector(".csg-art-body"));
  };

  const refresh = async () => {
    if (destroyed) return state.artifacts;
    const myEpoch = ++loadEpoch;
    state.loading = true;
    updateResultsOnly();

    const sources = [];
    if (Array.isArray(options.artifacts) && options.artifacts.length > 0) {
      sources.push(options.artifacts);
    }

    if (typeof window !== "undefined" && window.CSGOverviewPanel && typeof window.CSGOverviewPanel.getArtifacts === "function") {
      try {
        const liveOverviewArts = window.CSGOverviewPanel.getArtifacts();
        if (Array.isArray(liveOverviewArts) && liveOverviewArts.length > 0) sources.push(liveOverviewArts);
      } catch {}
    }

    const vfsPromise = (async () => {
      try {
        const vfs = await Promise.race([
          resolveDuskVfs(options.vfs),
          new Promise((res) => setTimeout(() => res(null), 1500))
        ]);
        if (vfs) {
          const vfsArts = await collectArtifactsFromDuskVfs(vfs);
          if (vfsArts.length > 0) return vfsArts;
        }
      } catch {}
      return [];
    })();

    const apiPromise = (async () => {
      const apiItems = [];
      if (fetchImpl && options.fetchLive !== false) {
        const cidParam = state.conversationId ? `?id=${encodeURIComponent(state.conversationId)}` : "";
        const urls = Array.from(new Set([
          `/api/overview${cidParam}`,
          ...(remoteBase ? [`${remoteBase}/api/overview${cidParam}`] : []),
          ...(state.conversationId ? [`/api/thread/snapshot?id=${encodeURIComponent(state.conversationId)}&limit=1`] : []),
          ...(state.conversationId && remoteBase ? [`${remoteBase}/api/thread/snapshot?id=${encodeURIComponent(state.conversationId)}&limit=1`] : [])
        ]));
        for (const u of urls) {
          try {
            const r = await fetchImpl(u, { credentials: "include", cache: "no-store" });
            if (r && r.ok) {
              const j = await r.json().catch(() => null);
              const items = Array.isArray(j?.artifacts?.items)
                ? j.artifacts.items
                : (Array.isArray(j?.artifacts) ? j.artifacts : []);
              if (items.length > 0) apiItems.push(...items);
            }
          } catch {}
        }
      }
      return apiItems;
    })();

    const [vfsArts, apiArts] = await Promise.all([vfsPromise, apiPromise]);
    if (vfsArts.length > 0) sources.push(vfsArts);
    if (apiArts.length > 0) sources.push(apiArts);

    if (destroyed || myEpoch !== loadEpoch) return state.artifacts;
    const merged = dedupeAndMergeArtifacts(sources);
    if (merged.length > 0 || state.artifacts.length === 0) {
      state.artifacts = merged;
    }
    if (state.artifacts.length > 0) LAST_ARTIFACTS_CACHE.set(convKey, state.artifacts.slice());
    state.loading = false;
    updateResultsOnly();
    return state.artifacts;
  };

  const onSnapshot = (ev) => {
    const snap = ev?.detail;
    if (!snap || !Array.isArray(snap.artifacts)) return;
    if (snap.conversation_id && state.conversationId && snap.conversation_id !== state.conversationId) return;
    state.artifacts = dedupeAndMergeArtifacts([state.artifacts, snap.artifacts]);
    paint(false);
  };

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("csg:thread-snapshot", onSnapshot);
  }

  paint(false);
  if (options.fetchLive !== false) {
    refresh();
  }

  return {
    el: containerEl,
    refresh,
    setArtifacts: (list) => {
      state.artifacts = dedupeAndMergeArtifacts([list || []]);
      paint(false);
    },
    getArtifacts: () => state.artifacts.slice(),
    setViewMode: (mode) => {
      state.viewMode = mode === "grid" ? "grid" : "list";
      writeViewModePref(state.viewMode);
      paint(false);
    },
    getViewMode: () => state.viewMode,
    setCategory: (cat) => {
      state.category = cat || "all";
      paint(false);
    },
    setQuery: (q) => {
      state.query = String(q || "");
      paint(false);
    },
    destroy: () => {
      destroyed = true;
      loadEpoch++;
      if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
        window.removeEventListener("csg:thread-snapshot", onSnapshot);
      }
    }
  };
}

if (typeof window !== "undefined") {
  ensureArtifactsViewStyle();
  window.CSGArtifactsView = Object.freeze({
    ARTIFACT_CATEGORIES,
    classifyArtifactType,
    countArtifactsByCategory,
    dedupeAndMergeArtifacts,
    filterArtifacts,
    formatArtifactSize,
    formatArtifactTime,
    getArtifactExtension,
    isSafeArtifactUri,
    normalizeArtifactEntry,
    collectArtifactsFromDuskVfs,
    ensureArtifactsViewStyle,
    renderArtifactListRowHtml,
    renderArtifactGridCardHtml,
    renderArtifactsViewHtml,
    triggerArtifactDownload,
    mountArtifactsView
  });
}
