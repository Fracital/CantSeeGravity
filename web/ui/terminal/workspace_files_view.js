/*
 * Antigravity Right Side Pane - Workspace / Open File Tree & Code Viewer
 *
 * Full expandable/collapsible Workspace file tree backed by Dusk VFS + daemon
 * /api/files and /api/file, fuzzy filename filter, list/tree toggle,
 * breadcrumb path bar, line-numbered syntax-highlighted code viewer,
 * copy/download/reveal actions, and direct image handoff to Photo Viewer.
 *
 * Uses verbatim Antigravity CSS tokens (--background, --card, --border,
 * --secondary, --primary, --foreground, --muted-foreground).
 * Zero external deps, zero npm/npx, plain ASCII only.
 */

const IMAGE_EXTS = new Set([
  "png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "ico", "avif"
]);

const STYLE_ID = "csg-workspace-files-view-styles";

/* Verbatim Material Symbols SVGs matching Antigravity 2.43.1 right pane */
const SVG_SEARCH =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"/>' +
  "</svg>";

const SVG_CHEVRON_RIGHT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M517.85-480L354.92-642.92q-8.3-8.31-8.5-20.89t8.5-21.27q8.69-8.69 21.08-8.69t21.08,8.69l179.77,179.77q5.61,5.62 7.92,11.85q2.31,6.23 2.31,13.46t-2.31,13.46q-2.31,6.23-7.92,11.85L397.08-274.92q-8.31,8.3-20.89,8.5t-21.27-8.5q-8.69-8.69-8.69-21.08t8.69-21.08L517.85-480Z"/>' +
  "</svg>";

const SVG_FOLDER =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M172.31-180Q142-180 121-201t-21-51.31v-455.38Q100-738 121-759t51.31-21H391q15.38,0 29.12,6.04t24.11,16.42L480-720h307.69Q818-720 839-699t21,51.31v397.38Q860-220 839-199t-51.31,21H172.31Zm0-60h615.38q4.62,0 8.46-3.85T800-252.31v-397.38q0-4.62-3.85-8.46T787.69-660H455.38l-53.84-53.85q-2.31-2.3-5.19-4.23t-5.35-1.92H172.31q-4.62,0-8.46,3.85T160-707.69v455.38q0,4.62 3.85,8.46T172.31-240Z"/>' +
  "</svg>";

const SVG_FOLDER_OPEN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M172.31-180Q142-180 121-201t-21-51.31v-455.38Q100-738 121-759t51.31-21H391q15.38,0 29.12,6.04t24.11,16.42L480-720h307.69Q818-720 839-699t21,51.31v47.69h-60v-47.69q0-4.62-3.85-8.46T787.69-660H455.38l-53.84-53.85q-2.31-2.3-5.19-4.23t-5.35-1.92H172.31q-4.62,0-8.46,3.85T160-707.69v436.15l75.38-281.54q5.39-20 21.74-33.46T294-600h554.62q24.61,0 38.65,19.23t7.65,43.08l-76.15,283.84q-7.69,28.85-31.35,51.35T730.77-180H172.31Zm52.31-60h506.15q9.62,0 16.92-5.77t9.62-15L826.92-540H294q-4.62,0-8.46,2.69T280-529.23L224.62-240Z"/>' +
  "</svg>";

const SVG_FILE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"/>' +
  "</svg>";

const SVG_IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M212.31-140Q182-140 161-161t-21-51.31v-535.38Q140-778 161-799t51.31-21h535.38Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60h535.38q4.62,0 8.46-3.85T760-212.31v-535.38q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM270-290h423.07L561.54-465.38l-115.39,146.15l-82.3-102.31L270-290Z"/>' +
  "</svg>";

const SVG_CODE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M320-240L80-480l240-240l43,43l-197,197l197,197l-43,43Zm320,0l-43-43l197-197l-197-197l43-43l240,240l-240,240Z"/>' +
  "</svg>";

const SVG_TREE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M600-140v-120H460v-440H360v120H140v-240h220v60h160v180h80v-60h220v240H600v-60h-80v140h80v-60h220v240H600ZM200-640h100v-120H200v120Zm460,440h100v-120H660v120Zm0-220h100v-120H660v120Z"/>' +
  "</svg>";

const SVG_LIST =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M160-240v-60h640v60H160Zm0-210v-60h640v60H160Zm0-210v-60h640v60H160Z"/>' +
  "</svg>";

const SVG_REFRESH =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M480-160q-134,0-227-93t-93-227t93-227t227-93q69,0 132,28.5T720-690v-110h60v230H550v-60h138q-34-54-90.5-82T480-740q-109,0-184.5,75.5T220-480t75.5,184.5T480-220q84,0 151.5-47.5T726-392h63q-29,105-115.5,168.5T480-160Z"/>' +
  "</svg>";

const SVG_COPY =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M352.31-220Q322-220 301-241t-21-51.31v-495.38Q280-818 301-839t51.31-21h375.38Q758-860 779-839t21,51.31v495.38Q800-262 779-241t-51.31,21H352.31Zm0-60h375.38q4.62,0 8.46-3.85T740-292.31v-495.38q0-4.62-3.85-8.46T727.69-800H352.31q-4.62,0-8.46,3.85T340-787.69v495.38q0,4.62 3.85,8.46t8.46,3.85ZM212.31-80Q182-80 161-101t-21-51.31v-555.38h60v555.38q0,4.62 3.85,8.46t8.46,3.85h435.38v60H212.31Z"/>' +
  "</svg>";

const SVG_CHECK =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z"/>' +
  "</svg>";

const SVG_DOWNLOAD =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M480-328.46L309.23-499.23l42.16-43.38L450-444v-336h60v336l98.61-98.61l42.16,43.38L480-328.46ZM252.31-180Q222-180 201-201t-21-51.31v-108.46h60v108.46q0,4.62 3.85,8.46t8.46,3.85h455.38q4.62,0 8.46-3.85t3.85-8.46v-108.46h60v108.46Q780-222 759-201t-51.31,21H252.31Z"/>' +
  "</svg>";

const SVG_REVEAL =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M450-100v-74.62q-117.23-11.23-196.31-90.3T163.38-461.23H88.77v-60h74.61q11.24-117.23 90.31-196.31T450-807.85v-74.61h60v74.61q117.23,11.23 196.31,90.31t90.31,196.31h74.61v60h-74.61q-11.23,117.23-90.31,196.31T510-174.62V-100h-60Zm30-132.31q107.69,0 183.85-76.15T740-492.31q0-107.69-76.15-183.84T480-752.31q-107.69,0-183.85,76.16T220-492.31q0,107.69 76.15,183.85T480-232.31Zm0-150q-45.85,0-77.92-32.08T370-492.31q0-45.84 32.08-77.92T480-602.31q45.85,0 77.92,32.08T590-492.31q0,45.85-32.08,77.92T480-382.31Z"/>' +
  "</svg>";

const SVG_BACK =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M400-240L160-480l240-240l43,43l-167,167h524v60H276l167,167l-43,43Z"/>' +
  "</svg>";

const SVG_CLOSE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M256-213.85L213.85-256l224-224l-224-224L256-746.15l224,224l224-224L746.15-704l-224,224l224,224L704-213.85l-224-224l-224,224Z"/>' +
  "</svg>";

const SVG_EXPAND_ALL =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M480-120L300-300l43-43l137,137l137-137l43,43L480-120ZM343-617l-43-43l180-180l180,180l-43,43L480-754L343-617Z"/>' +
  "</svg>";

const SVG_COLLAPSE_ALL =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M343-120l-43-43l180-180l180,180l-43,43l-137-137L343-120Zm137-497L300-797l43-43l137,137l137-137l43,43L480-617Z"/>' +
  "</svg>";

export function escapeHtml(str) {
  return String(str == null ? "" : str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function getFileExtension(filePath) {
  const base = String(filePath || "").split(/[\\/]/).pop() || "";
  const idx = base.lastIndexOf(".");
  if (idx <= 0 || idx === base.length - 1) return "";
  return base.slice(idx + 1).toLowerCase();
}

export function isImageFilePath(filePath) {
  return IMAGE_EXTS.has(getFileExtension(filePath));
}

export function formatByteSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return "";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function normalizeWorkspacePath(raw) {
  let s = String(raw || "").replace(/^file:\/\//i, "").split("#")[0].trim();
  s = s.replace(/\\/g, "/").replace(/\/+/g, "/");
  if (s.startsWith("./")) s = s.slice(2);
  if (s.length > 1 && s.endsWith("/")) s = s.slice(0, -1);
  return s;
}

export function isSafeFilePath(raw) {
  const p = normalizeWorkspacePath(raw);
  if (!p) return false;
  if (/[\x00-\x1f\x7f]/.test(p)) return false;
  if (/(^|\/)\.\.(\/|$)/.test(p)) return false;
  return true;
}

/*
 * Fuzzy filename matcher with character match indices for highlighting.
 * Scores exact basename match > basename prefix > basename substring >
 * boundary-weighted subsequence.
 */
export function fuzzyMatchPath(query, targetPath) {
  const q = String(query || "").trim().toLowerCase();
  const full = String(targetPath || "");
  if (!q) return { matched: true, score: 0, indices: [] };
  const lower = full.toLowerCase();
  const slashIdx = full.lastIndexOf("/");
  const baseStart = slashIdx >= 0 ? slashIdx + 1 : 0;
  const baseLower = lower.slice(baseStart);

  if (baseLower === q) {
    const indices = [];
    for (let i = 0; i < q.length; i++) indices.push(baseStart + i);
    return { matched: true, score: 10000 - full.length, indices };
  }
  const baseSubIdx = baseLower.indexOf(q);
  if (baseSubIdx >= 0) {
    const indices = [];
    for (let i = 0; i < q.length; i++) indices.push(baseStart + baseSubIdx + i);
    const bonus = baseSubIdx === 0 ? 5000 : 2500;
    return { matched: true, score: bonus - baseSubIdx * 8 - full.length, indices };
  }
  const fullSubIdx = lower.indexOf(q);
  if (fullSubIdx >= 0) {
    const indices = [];
    for (let i = 0; i < q.length; i++) indices.push(fullSubIdx + i);
    return { matched: true, score: 1500 - fullSubIdx * 2 - full.length, indices };
  }

  let qi = 0;
  let score = 0;
  let prevMatch = -2;
  const indices = [];
  for (let i = 0; i < lower.length && qi < q.length; i++) {
    if (lower[i] === q[qi]) {
      indices.push(i);
      if (i === prevMatch + 1) score += 28;
      if (i >= baseStart) score += 22;
      if (i === 0 || i === baseStart || "/_-.".includes(full[i - 1])) score += 35;
      else if (full[i] >= "A" && full[i] <= "Z") score += 18;
      score += 10;
      prevMatch = i;
      qi++;
    }
  }
  if (qi < q.length) return { matched: false, score: -1, indices: [] };
  score -= full.length;
  return { matched: true, score, indices };
}

function highlightWithIndices(text, indices, offset) {
  if (!indices || !indices.length) return escapeHtml(text);
  const set = new Set();
  for (const idx of indices) {
    const rel = idx - offset;
    if (rel >= 0 && rel < text.length) set.add(rel);
  }
  if (!set.size) return escapeHtml(text);
  let out = "";
  let inMark = false;
  for (let i = 0; i < text.length; i++) {
    const hit = set.has(i);
    if (hit && !inMark) {
      out += '<mark class="csg-wf-match">';
      inMark = true;
    } else if (!hit && inMark) {
      out += "</mark>";
      inMark = false;
    }
    out += escapeHtml(text[i]);
  }
  if (inMark) out += "</mark>";
  return out;
}

/*
 * Build hierarchical sorted file tree from flat file list.
 * Each item: { path, name, ext, source, size? }
 */
export function buildFileTree(files) {
  const root = { name: "", path: "", type: "dir", children: [], childMap: new Map() };
  for (const raw of files || []) {
    const item = typeof raw === "string"
      ? { path: raw, name: raw.split("/").pop() || raw, ext: getFileExtension(raw), source: "api" }
      : raw;
    const clean = normalizeWorkspacePath(item?.path || item?.name || "");
    if (!clean) continue;
    const isAbs = clean.startsWith("/");
    const parts = clean.split("/").filter(Boolean);
    if (!parts.length) continue;
    let cursor = root;
    let acc = isAbs ? "" : "";
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      acc = i === 0 ? (isAbs ? "/" + part : part) : (acc + "/" + part);
      const isLeaf = i === parts.length - 1;
      if (isLeaf) {
        if (!cursor.childMap.has(part)) {
          const leaf = {
            name: part,
            path: clean,
            type: "file",
            ext: item.ext || getFileExtension(part),
            source: item.source || "api",
            size: item.size || 0
          };
          cursor.childMap.set(part, leaf);
          cursor.children.push(leaf);
        }
      } else {
        let dirNode = cursor.childMap.get(part);
        if (!dirNode || dirNode.type !== "dir") {
          dirNode = {
            name: part,
            path: acc,
            type: "dir",
            source: item.source || "api",
            children: [],
            childMap: new Map()
          };
          cursor.childMap.set(part, dirNode);
          cursor.children.push(dirNode);
        }
        cursor = dirNode;
      }
    }
  }
  const sortRecursive = (node) => {
    node.children.sort((a, b) => {
      if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });
    for (const c of node.children) {
      if (c.type === "dir") sortRecursive(c);
    }
  };
  sortRecursive(root);
  return root;
}

/* Built-in lightweight syntax highlighter fallback (plain ASCII, theme tokens) */
const CODE_KEYWORDS = new Set([
  "const", "let", "var", "function", "return", "if", "else", "for", "while",
  "do", "switch", "case", "break", "continue", "default", "class", "extends",
  "new", "try", "catch", "finally", "throw", "async", "await", "import",
  "export", "from", "as", "typeof", "instanceof", "in", "of", "true", "false",
  "null", "undefined", "void", "static", "public", "private", "protected",
  "struct", "enum", "typedef", "sizeof", "include", "define", "ifdef", "endif",
  "def", "elif", "lambda", "with", "yield", "pass", "None", "True", "False",
  "fn", "pub", "impl", "trait", "match", "mut", "mod", "use", "crate", "package",
  "func", "go", "defer", "select", "chan", "interface", "type", "int", "char",
  "bool", "double", "float", "size_t", "uint8_t", "uint32_t", "uint64_t", "auto"
]);

export function highlightCodeLine(ext, line) {
  const raw = String(line == null ? "" : line);
  if (!raw) return " ";
  if (typeof window !== "undefined" && typeof window.CSGChatHighlightCode === "function") {
    try {
      const res = window.CSGChatHighlightCode(ext || "", raw);
      if (typeof res === "string" && res.length > 0) return res;
    } catch {}
  }
  const e = String(ext || "").toLowerCase();
  if (e === "txt" || e === "log") return escapeHtml(raw);

  const trimmed = raw.trimStart();
  if (
    trimmed.startsWith("//") ||
    (trimmed.startsWith("#") && ["py", "sh", "bash", "zsh", "yml", "yaml", "toml", "rb", "makefile", "mk"].includes(e)) ||
    trimmed.startsWith("/*") ||
    trimmed.startsWith("* ") ||
    trimmed.startsWith("*/")
  ) {
    return `<span class="csg-wf-tok-comment">${escapeHtml(raw)}</span>`;
  }

  let out = "";
  let i = 0;
  const n = raw.length;
  while (i < n) {
    const ch = raw[i];
    if (ch === "/" && raw[i + 1] === "/") {
      out += `<span class="csg-wf-tok-comment">${escapeHtml(raw.slice(i))}</span>`;
      break;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const q = ch;
      let j = i + 1;
      while (j < n) {
        if (raw[j] === "\\" && j + 1 < n) {
          j += 2;
          continue;
        }
        if (raw[j] === q) {
          j++;
          break;
        }
        j++;
      }
      out += `<span class="csg-wf-tok-str">${escapeHtml(raw.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    if (ch >= "0" && ch <= "9" && (i === 0 || !/[A-Za-z0-9_$]/.test(raw[i - 1]))) {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxX._]/.test(raw[j])) j++;
      out += `<span class="csg-wf-tok-num">${escapeHtml(raw.slice(i, j))}</span>`;
      i = j;
      continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$-]/.test(raw[j])) j++;
      const word = raw.slice(i, j);
      if (CODE_KEYWORDS.has(word)) {
        out += `<span class="csg-wf-tok-kw">${escapeHtml(word)}</span>`;
      } else if (raw[j] === "(") {
        out += `<span class="csg-wf-tok-fn">${escapeHtml(word)}</span>`;
      } else {
        out += escapeHtml(word);
      }
      i = j;
      continue;
    }
    out += escapeHtml(ch);
    i++;
  }
  return out || " ";
}

function renderSimpleMarkdown(text) {
  const lines = String(text || "").split(/\r?\n/);
  const out = [];
  let inCode = false;
  let codeBuf = [];
  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (inCode) {
        out.push(`<pre class="csg-wf-md-pre"><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
        codeBuf = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeBuf.push(line);
      continue;
    }
    const hm = line.match(/^(#{1,4})\s+(.*)$/);
    if (hm) {
      const lvl = hm[1].length;
      out.push(`<h${lvl} class="csg-wf-md-h${lvl}">${escapeHtml(hm[2])}</h${lvl}>`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      out.push(`<div class="csg-wf-md-li">&bull; ${escapeHtml(line.replace(/^\s*[-*]\s+/, ""))}</div>`);
      continue;
    }
    if (!line.trim()) {
      out.push('<div class="csg-wf-md-gap"></div>');
      continue;
    }
    const inline = escapeHtml(line)
      .replace(/`([^`]+)`/g, '<code class="csg-wf-md-code">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out.push(`<p class="csg-wf-md-p">${inline}</p>`);
  }
  if (inCode && codeBuf.length) {
    out.push(`<pre class="csg-wf-md-pre"><code>${escapeHtml(codeBuf.join("\n"))}</code></pre>`);
  }
  return out.join("");
}

function resolveApiBase(overrideBase) {
  if (typeof overrideBase === "string" && overrideBase.trim()) {
    return overrideBase.trim().replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const b =
      (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      "";
    if (b) return b.replace(/\/+$/, "");
  }
  return "";
}

async function resolveDuskVfs(explicitVfs) {
  if (explicitVfs && typeof explicitVfs.readdir === "function") return explicitVfs;
  if (typeof window === "undefined") return null;
  if (window.CSGDusk && window.CSGDusk.vfs && typeof window.CSGDusk.vfs.readdir === "function") {
    return window.CSGDusk.vfs;
  }
  try {
    if (window.parent && window.parent !== window && window.parent.CSGDusk && window.parent.CSGDusk.vfs) {
      return window.parent.CSGDusk.vfs;
    }
  } catch {}
  return null;
}

async function walkDuskVfsFiles(vfs, roots = ["/project", "/home/user/workspace"], maxFiles = 300) {
  if (!vfs || typeof vfs.readdir !== "function") return [];
  const results = [];
  const seen = new Set();
  const walk = async (dirPath, depth) => {
    if (depth > 8 || results.length >= maxFiles) return;
    let names = [];
    try {
      names = await vfs.readdir(dirPath);
    } catch {
      return;
    }
    if (!Array.isArray(names)) return;
    for (const name of names) {
      if (results.length >= maxFiles) break;
      if (!name || name === "." || name === ".." || name === ".git" || name === "node_modules") continue;
      const full = dirPath === "/" ? "/" + name : dirPath + "/" + name;
      if (seen.has(full)) continue;
      seen.add(full);
      let st = null;
      try {
        st = typeof vfs.lstat === "function" ? await vfs.lstat(full) : await vfs.stat(full);
      } catch {}
      const isDir = Boolean(st && (st.isDirectory === true || (typeof st.isDirectory === "function" && st.isDirectory())));
      if (isDir) {
        await walk(full, depth + 1);
      } else {
        results.push({
          path: full,
          name,
          ext: getFileExtension(name),
          source: "dusk",
          size: Number(st?.size || 0)
        });
      }
    }
  };
  for (const r of roots) {
    await walk(r, 0);
  }
  return results;
}

function fileIconSvg(ext, isImg) {
  if (isImg) return SVG_IMAGE;
  if ([
    "js", "mjs", "cjs", "ts", "tsx", "jsx", "c", "h", "cc", "cpp", "rs",
    "go", "py", "sh", "css", "html", "json", "yml", "yaml", "lua", "sql"
  ].includes(ext)) {
    return SVG_CODE;
  }
  return SVG_FILE;
}

function mimeFromExt(ext) {
  switch (String(ext || "").toLowerCase()) {
    case "png": return "image/png";
    case "jpg":
    case "jpeg": return "image/jpeg";
    case "gif": return "image/gif";
    case "webp": return "image/webp";
    case "svg": return "image/svg+xml";
    case "bmp": return "image/bmp";
    case "ico": return "image/x-icon";
    case "avif": return "image/avif";
    default: return "application/octet-stream";
  }
}

export function ensureWorkspaceFilesStyles() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent =
    ".csg-wf-root{display:flex;flex-direction:column;height:100%;width:100%;min-height:0;overflow:hidden;background:transparent;color:var(--foreground,#ffffff);font-family:inherit;font-size:13px;font-weight:350;}" +
    ".csg-wf-header{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:7px 12px;border-bottom:1px solid color-mix(in srgb,var(--border,rgba(255,255,255,0.08)) 65%,transparent);flex-shrink:0;min-height:38px;}" +
    ".csg-wf-title-wrap{display:flex;align-items:center;gap:6px;min-width:0;flex:1;}" +
    ".csg-wf-title{font-size:13px;line-height:18px;font-weight:450;color:var(--foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}" +
    ".csg-wf-count{font-size:11px;line-height:16px;font-weight:350;color:var(--muted-foreground);font-variant-numeric:tabular-nums;white-space:nowrap;}" +
    ".csg-wf-toolbar{display:flex;align-items:center;gap:4px;flex-shrink:0;}" +
    ".csg-wf-seg{display:inline-flex;align-items:center;padding:2px;border-radius:7px;background:color-mix(in srgb,var(--foreground) 4%,transparent);border:1px solid color-mix(in srgb,var(--border,rgba(255,255,255,0.08)) 85%,transparent);}" +
    ".csg-wf-seg-btn{display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 7px;border:0;border-radius:5px;background:transparent;color:var(--muted-foreground);font-size:11px;font-weight:350;cursor:pointer;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}" +
    ".csg-wf-seg-btn:hover{color:var(--foreground);background:color-mix(in srgb,var(--foreground) 5%,transparent);}" +
    ".csg-wf-seg-btn:active{background:color-mix(in srgb,var(--foreground) 14%,transparent);color:var(--foreground);transform:scale(0.96);}" +
    ".csg-wf-seg-btn[aria-pressed='true']{background:var(--secondary,rgba(255,255,255,0.1));color:var(--foreground);font-weight:450;}" +
    ".csg-wf-icon-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:24px;min-width:24px;padding:0 6px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);font-size:11px;font-weight:350;cursor:pointer;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}" +
    ".csg-wf-icon-btn:hover{background:var(--secondary,rgba(255,255,255,0.08));color:var(--foreground);}" +
    ".csg-wf-icon-btn:active{background:color-mix(in srgb,var(--foreground) 14%,transparent);color:var(--foreground);transform:scale(0.94);}" +
    ".csg-wf-icon-btn[aria-pressed='true']{background:var(--secondary,rgba(255,255,255,0.12));color:var(--foreground);}" +
    ".csg-wf-icon-btn[data-copied='true'],.csg-wf-action-btn[data-copied='true']{background:color-mix(in srgb,var(--agy-m3-accent,var(--primary,#d6006c)) 16%,transparent);color:var(--agy-m3-accent,var(--primary,#d6006c));}" +
    ".csg-wf-icon-btn:disabled,.csg-wf-action-btn:disabled{opacity:0.42;pointer-events:none;cursor:default;}" +
    ".csg-wf-search-wrap{padding:8px 12px 6px;flex-shrink:0;}" +
    ".csg-wf-search-box{display:flex;align-items:center;gap:8px;height:32px;padding:0 8px 0 10px;border-radius:8px;border:1px solid color-mix(in srgb,var(--foreground) 8%,transparent);background:color-mix(in srgb,var(--foreground) 3.5%,transparent);color:var(--muted-foreground);transition:border-color 140ms ease,background-color 140ms ease;}" +
    ".csg-wf-search-box:focus-within{border-color:color-mix(in srgb,var(--foreground) 18%,transparent);background:color-mix(in srgb,var(--foreground) 5%,transparent);}" +
    ".csg-wf-search-input{flex:1;min-width:0;height:100%;border:0;background:transparent;color:var(--foreground);font-size:13px;font-weight:350;outline:none;box-shadow:none;}" +
    ".csg-wf-search-input::placeholder{color:var(--muted-foreground);opacity:0.72;}" +
    ".csg-wf-clear-btn{height:20px;min-width:20px;padding:0;border-radius:4px;}" +
    ".csg-wf-source-bar{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:0 12px 6px;flex-shrink:0;}" +
    ".csg-wf-source-tabs{display:inline-flex;align-items:center;gap:2px;}" +
    ".csg-wf-source-btn{height:22px;padding:0 8px;border:0;border-radius:5px;background:transparent;color:var(--muted-foreground);font-size:11px;font-weight:350;cursor:pointer;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}" +
    ".csg-wf-source-btn:hover{color:var(--foreground);background:color-mix(in srgb,var(--foreground) 6%,transparent);}" +
    ".csg-wf-source-btn:active{background:color-mix(in srgb,var(--foreground) 14%,transparent);color:var(--foreground);transform:scale(0.96);}" +
    ".csg-wf-source-btn[aria-pressed='true']{background:var(--secondary,rgba(255,255,255,0.09));color:var(--foreground);font-weight:450;}" +
    ".csg-wf-tree-scroll{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;padding:2px 8px 12px;}" +
    ".csg-wf-row{display:flex;align-items:center;gap:6px;width:100%;height:28px;padding:0 8px;border:0;border-radius:6px;background:transparent;color:color-mix(in srgb,var(--foreground) 84%,transparent);font-family:inherit;font-size:13px;font-weight:350;line-height:18px;text-align:left;cursor:pointer;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;position:relative;}" +
    ".csg-wf-row:hover{background:var(--secondary,color-mix(in srgb,var(--foreground) 8%,transparent));color:var(--foreground);}" +
    ".csg-wf-row:active{background:color-mix(in srgb,var(--foreground) 14%,transparent);color:var(--foreground);transform:scale(0.985);}" +
    ".csg-wf-row[data-active='true']{background:color-mix(in srgb,var(--primary,#d6006c) 16%,var(--secondary,rgba(255,255,255,0.08)));color:var(--foreground);font-weight:450;}" +
    ".csg-wf-row-chev{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;color:var(--muted-foreground);transition:transform 120ms ease;flex-shrink:0;}" +
    ".csg-wf-row[data-expanded='true'] .csg-wf-row-chev{transform:rotate(90deg);}" +
    ".csg-wf-row-icon{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;color:var(--muted-foreground);flex-shrink:0;opacity:0.85;}" +
    ".csg-wf-row[data-is-image='true'] .csg-wf-row-icon{color:var(--agy-m3-accent,var(--primary));opacity:0.95;}" +
    ".csg-wf-row-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:inherit;font-size:13px;}" +
    ".csg-wf-row-dir{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:11px;color:var(--muted-foreground);opacity:0.75;margin-left:4px;}" +
    ".csg-wf-row-badge{font-size:10px;line-height:16px;padding:0 5px;border-radius:4px;background:var(--secondary,rgba(255,255,255,0.08));color:var(--muted-foreground);flex-shrink:0;margin-left:auto;}" +
    ".csg-wf-match{background:color-mix(in srgb,var(--agy-m3-accent,var(--primary)) 28%,transparent);color:var(--foreground);border-radius:2px;padding:0 1px;}" +
    ".csg-wf-empty{padding:24px 12px;text-align:center;color:var(--muted-foreground);font-size:12px;font-weight:350;}" +
    ".csg-wf-bc-bar{display:flex;align-items:center;gap:4px;padding:6px 10px;border-bottom:1px solid color-mix(in srgb,var(--border,rgba(255,255,255,0.08)) 75%,transparent);background:transparent;flex-shrink:0;min-height:36px;}" +
    ".csg-wf-bc-path{display:flex;align-items:center;gap:2px;min-width:0;flex:1;overflow-x:auto;scrollbar-width:none;}" +
    ".csg-wf-bc-path::-webkit-scrollbar{display:none;}" +
    ".csg-wf-bc-seg{display:inline-flex;align-items:center;gap:4px;padding:2px 5px;border:0;border-radius:4px;background:transparent;color:var(--muted-foreground);font-size:12px;font-weight:350;white-space:nowrap;cursor:pointer;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}" +
    ".csg-wf-bc-seg:hover{background:var(--secondary,rgba(255,255,255,0.08));color:var(--foreground);}" +
    ".csg-wf-bc-seg:active{background:color-mix(in srgb,var(--foreground) 14%,transparent);color:var(--foreground);transform:scale(0.96);}" +
    ".csg-wf-bc-seg[data-current='true']{color:var(--foreground);font-weight:450;}" +
    ".csg-wf-bc-sep{color:var(--muted-foreground);opacity:0.5;font-size:11px;user-select:none;}" +
    ".csg-wf-actions{display:flex;align-items:center;gap:2px;flex-shrink:0;}" +
    ".csg-wf-action-btn{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 7px;border:0;border-radius:6px;background:transparent;color:var(--muted-foreground);font-size:11px;font-weight:350;cursor:pointer;white-space:nowrap;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}" +
    ".csg-wf-action-btn:hover{background:var(--secondary,rgba(255,255,255,0.08));color:var(--foreground);}" +
    ".csg-wf-action-btn:active{background:color-mix(in srgb,var(--foreground) 14%,transparent);color:var(--foreground);transform:scale(0.95);}" +
    ".csg-wf-action-btn[aria-pressed='true']{background:var(--secondary,rgba(255,255,255,0.12));color:var(--foreground);font-weight:450;}" +
    ".csg-wf-seg-btn:focus-visible,.csg-wf-icon-btn:focus-visible,.csg-wf-source-btn:focus-visible,.csg-wf-row:focus-visible,.csg-wf-bc-seg:focus-visible,.csg-wf-action-btn:focus-visible{outline:1.5px solid color-mix(in srgb,var(--agy-m3-accent,var(--primary,#d6006c)) 75%,transparent);outline-offset:-1.5px;}" +
    ".csg-wf-meta-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:3px 12px;border-bottom:1px solid color-mix(in srgb,var(--border,rgba(255,255,255,0.08)) 45%,transparent);font-size:11px;font-weight:350;color:var(--muted-foreground);flex-shrink:0;min-height:28px;}" +
    ".csg-wf-code-scroll{flex:1;min-height:0;overflow:auto;padding:8px 0;font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace);font-size:12px;line-height:19px;background:transparent;}" +
    ".csg-wf-code-line{display:flex;align-items:flex-start;padding:0 12px 0 0;min-height:19px;}" +
    ".csg-wf-code-line:hover{background:color-mix(in srgb,var(--foreground) 3%,transparent);}" +
    ".csg-wf-code-line[data-selected='true']{background:color-mix(in srgb,var(--agy-m3-accent,var(--primary)) 16%,transparent);}" +
    ".csg-wf-ln{min-width:44px;padding:0 12px 0 8px;text-align:right;color:var(--muted-foreground);opacity:0.55;user-select:none;font-variant-numeric:tabular-nums;flex-shrink:0;border:0;background:transparent;font:inherit;cursor:pointer;}" +
    ".csg-wf-ln:hover{opacity:0.95;color:var(--foreground);}" +
    ".csg-wf-code-text{flex:1;min-width:0;white-space:pre;color:var(--foreground);}" +
    ".csg-wf-code-scroll[data-wrap='true'] .csg-wf-code-text{white-space:pre-wrap;overflow-wrap:anywhere;}" +
    ".csg-wf-tok-kw,.csg-wf-code-text .tok-kw{color:var(--agy-m3-accent,var(--primary,#c586c0));}" +
    ".csg-wf-tok-str,.csg-wf-code-text .tok-str{color:#ce9178;}" +
    ".csg-wf-tok-num,.csg-wf-code-text .tok-num{color:#b5cea8;}" +
    ".csg-wf-tok-fn,.csg-wf-code-text .tok-fn,.csg-wf-code-text .tok-tag{color:#dcdcaa;}" +
    ".csg-wf-code-text .tok-attr,.csg-wf-code-text .tok-var{color:#9cdcfe;}" +
    ".csg-wf-code-text .tok-punct,.csg-wf-code-text .tok-op{color:var(--muted-foreground);}" +
    ".csg-wf-tok-comment,.csg-wf-code-text .tok-cm{color:var(--muted-foreground);opacity:0.75;font-style:italic;}" +
    ".csg-wf-md-body{flex:1;min-height:0;overflow:auto;padding:14px 16px;font-size:13px;line-height:1.6;color:var(--foreground);}" +
    ".csg-wf-md-h1{font-size:18px;font-weight:550;margin:8px 0 6px;}" +
    ".csg-wf-md-h2{font-size:15px;font-weight:550;margin:10px 0 4px;}" +
    ".csg-wf-md-h3,.csg-wf-md-h4{font-size:13px;font-weight:550;margin:8px 0 4px;}" +
    ".csg-wf-md-p{margin:0 0 6px;color:color-mix(in srgb,var(--foreground) 90%,transparent);}" +
    ".csg-wf-md-li{padding-left:12px;margin:2px 0;color:color-mix(in srgb,var(--foreground) 88%,transparent);}" +
    ".csg-wf-md-gap{height:8px;}" +
    ".csg-wf-md-code{padding:1px 5px;border-radius:4px;background:var(--secondary,rgba(255,255,255,0.08));font-family:var(--font-mono,monospace);font-size:12px;}" +
    ".csg-wf-md-pre{padding:10px 12px;border-radius:8px;background:color-mix(in srgb,var(--card,#131317) 85%,transparent);border:1px solid var(--border);overflow-x:auto;font-family:var(--font-mono,monospace);font-size:12px;}" +
    ".csg-wf-img-fallback{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:16px;overflow:auto;background:color-mix(in srgb,var(--background,#070708) 75%,transparent);}" +
    ".csg-wf-img-fallback img{max-width:100%;max-height:100%;object-fit:contain;border-radius:6px;border:1px solid var(--border);}" +
    "@media (max-width:767px){" +
    ".csg-wf-header{min-height:46px;padding:6px 10px;gap:6px;}" +
    ".csg-wf-seg-btn{min-height:32px;height:32px;padding:0 9px;font-size:12px;touch-action:manipulation;}" +
    ".csg-wf-icon-btn{min-width:34px;min-height:34px;width:34px;height:34px;padding:0;touch-action:manipulation;}" +
    ".csg-wf-search-wrap{padding:8px 10px 6px;}" +
    ".csg-wf-search-box{height:38px;padding:0 10px;}" +
    ".csg-wf-search-input{font-size:14px;}" +
    ".csg-wf-source-btn{min-height:32px;height:32px;padding:0 10px;font-size:12px;touch-action:manipulation;}" +
    ".csg-wf-row{min-height:40px;height:auto;padding-top:6px;padding-bottom:6px;font-size:13px;touch-action:manipulation;}" +
    ".csg-wf-row-name{font-size:13px;}" +
    ".csg-wf-bc-bar{min-height:44px;padding:4px 8px;gap:4px;}" +
    ".csg-wf-bc-seg{min-height:34px;padding:0 6px;font-size:12.5px;touch-action:manipulation;}" +
    ".csg-wf-action-btn{min-height:34px;height:34px;padding:0 10px;font-size:12px;touch-action:manipulation;}" +
    ".csg-wf-meta-bar{min-height:38px;padding:4px 10px;font-size:12px;}" +
    ".csg-wf-root [data-wf-close='1'],.csg-wf-root [data-testid='wf-reveal-btn']{display:none !important;}" +
    "}" +
    "@media (prefers-reduced-motion:reduce){.csg-wf-seg-btn,.csg-wf-icon-btn,.csg-wf-search-box,.csg-wf-source-btn,.csg-wf-row,.csg-wf-row-chev,.csg-wf-bc-seg,.csg-wf-action-btn{transition:none;}}";
  document.head.appendChild(st);
}

/*
 * Open an image path straight into Slice 2 Photo Viewer when available,
 * with a clean event + dynamic import handoff.
 */
export async function handoffImageToPhotoViewer(opts = {}) {
  const cleanPath = normalizeWorkspacePath(opts.path || "");
  if (!cleanPath) return false;
  const name = cleanPath.split("/").pop() || cleanPath;
  const detail = {
    path: cleanPath,
    name,
    src: opts.src || "",
    url: opts.url || opts.src || "",
    size: Number(opts.size || 0),
    conversationId: opts.conversationId || "",
    remoteBase: opts.remoteBase || "",
    source: opts.source || "api",
    vfs: opts.vfs || null,
    onRevealInTree: typeof opts.onRevealInTree === "function" ? opts.onRevealInTree : null,
    onClose: typeof opts.onClose === "function" ? opts.onClose : null
  };

  if (typeof window !== "undefined") {
    const pv = window.CSGPhotoViewer;
    if (pv && typeof pv.openPhotoViewerInAuxPanel === "function") {
      pv.openPhotoViewerInAuxPanel(detail);
      return true;
    }
    if (pv && typeof pv.openPhotoViewer === "function") {
      pv.openPhotoViewer(detail);
      return true;
    }
    if (pv && typeof pv.mountPhotoViewer === "function" && opts.containerEl) {
      pv.mountPhotoViewer(opts.containerEl, detail);
      return true;
    }
  }

  try {
    const mod = await import("./photo_viewer.js");
    if (mod) {
      if (typeof mod.openPhotoViewerInAuxPanel === "function") {
        mod.openPhotoViewerInAuxPanel(detail);
        return true;
      }
      if (typeof mod.openPhotoViewer === "function") {
        mod.openPhotoViewer(detail);
        return true;
      }
      if (typeof mod.mountPhotoViewer === "function" && opts.containerEl) {
        mod.mountPhotoViewer(opts.containerEl, detail);
        return true;
      }
    }
  } catch {}

  if (typeof window !== "undefined" && typeof CustomEvent === "function") {
    const ev1 = new CustomEvent("csg:open-photo-viewer", { detail, cancelable: true });
    window.dispatchEvent(ev1);
    if (ev1.defaultPrevented) return true;
    const ev2 = new CustomEvent("csg:open-photo", { detail, cancelable: true });
    window.dispatchEvent(ev2);
    if (ev2.defaultPrevented) return true;
  }
  return false;
}

/*
 * Fetch workspace files from both daemon /api/files and Dusk VFS.
 */
export async function loadWorkspaceFiles({
  conversationId = "",
  remoteBase = "",
  vfs = null,
  fetchFn = null,
  limit = 500
} = {}) {
  const fetcher = typeof fetchFn === "function"
    ? fetchFn
    : (typeof fetch === "function" ? (u, init) => fetch(u, init) : null);
  const base = resolveApiBase(remoteBase);
  const qs = new URLSearchParams();
  if (conversationId) qs.set("id", conversationId);
  if (limit) qs.set("limit", String(limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  const apiFiles = [];
  let workspaceDir = "";
  if (fetcher) {
    const urls = Array.from(new Set([
      `/api/files${suffix}`,
      ...(base ? [`${base}/api/files${suffix}`] : [])
    ]));
    for (const u of urls) {
      try {
        const r = await fetcher(u, { credentials: "include", cache: "no-store" });
        if (!r || !r.ok) continue;
        const data = await r.json().catch(() => null);
        if (!data) continue;
        if (typeof data.workspace === "string" && data.workspace) {
          workspaceDir = data.workspace;
        }
        const raw = Array.isArray(data)
          ? data
          : (Array.isArray(data.files) ? data.files : (Array.isArray(data.items) ? data.items : []));
        for (const entry of raw) {
          const fp = normalizeWorkspacePath(typeof entry === "string" ? entry : (entry?.path || entry?.name || ""));
          if (!fp) continue;
          apiFiles.push({
            path: fp,
            name: (typeof entry === "object" && entry?.name) || fp.split("/").pop() || fp,
            ext: (typeof entry === "object" && entry?.ext) || getFileExtension(fp),
            source: "api",
            size: Number(entry?.size || 0)
          });
        }
        if (apiFiles.length > 0) break;
      } catch {}
    }
  }

  const resolvedVfs = await resolveDuskVfs(vfs);
  const duskFiles = resolvedVfs ? await walkDuskVfsFiles(resolvedVfs) : [];

  const merged = [];
  const seen = new Set();
  for (const f of apiFiles) {
    if (!seen.has(f.path)) {
      seen.add(f.path);
      merged.push(f);
    }
  }
  for (const f of duskFiles) {
    if (!seen.has(f.path)) {
      seen.add(f.path);
      merged.push(f);
    }
  }

  return {
    files: merged,
    apiCount: apiFiles.length,
    duskCount: duskFiles.length,
    workspaceDir
  };
}

/*
 * Load a single file's content from Dusk VFS or daemon /api/file.
 */
export async function loadWorkspaceFileContent({
  path = "",
  source = "",
  conversationId = "",
  remoteBase = "",
  vfs = null,
  fetchFn = null,
  signal = null
} = {}) {
  const cleanPath = normalizeWorkspacePath(path);
  if (!isSafeFilePath(cleanPath)) {
    return { ok: false, error: "invalid_path", path: cleanPath };
  }
  const resolvedVfs = await resolveDuskVfs(vfs);
  const isImg = isImageFilePath(cleanPath);

  if (resolvedVfs && (source === "dusk" || cleanPath.startsWith("/project/") || cleanPath.startsWith("/home/user/"))) {
    try {
      if (isImg && typeof resolvedVfs.readFileBytes === "function") {
        const bytes = await resolvedVfs.readFileBytes(cleanPath);
        const blob = new Blob([bytes], { type: mimeFromExt(getFileExtension(cleanPath)) });
        const objectUrl = typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
          ? URL.createObjectURL(blob)
          : "";
        return {
          ok: true,
          path: cleanPath,
          name: cleanPath.split("/").pop() || cleanPath,
          size: bytes.length,
          binary: true,
          isImage: true,
          bytes,
          objectUrl,
          source: "dusk"
        };
      }
      if (typeof resolvedVfs.readFile === "function") {
        const text = await resolvedVfs.readFile(cleanPath);
        const content = String(text == null ? "" : text);
        return {
          ok: true,
          path: cleanPath,
          name: cleanPath.split("/").pop() || cleanPath,
          size: content.length,
          lines: content ? content.split("\n").length : 0,
          truncated: false,
          binary: false,
          content,
          source: "dusk"
        };
      }
    } catch {}
  }

  const fetcher = typeof fetchFn === "function"
    ? fetchFn
    : (typeof fetch === "function" ? (u, init) => fetch(u, init) : null);
  if (!fetcher) {
    return { ok: false, error: "no_fetcher", path: cleanPath };
  }

  const base = resolveApiBase(remoteBase);
  const qs = new URLSearchParams();
  qs.set("path", cleanPath);
  if (conversationId) qs.set("id", conversationId);
  const urls = Array.from(new Set([
    `/api/file?${qs.toString()}`,
    ...(base ? [`${base}/api/file?${qs.toString()}`] : [])
  ]));
  const init = signal ? { credentials: "include", cache: "no-store", signal } : { credentials: "include", cache: "no-store" };

  for (const u of urls) {
    try {
      const r = await fetcher(u, init);
      if (!r || !r.ok) continue;
      const data = await r.json().catch(() => null);
      if (data && data.ok) {
        return {
          ...data,
          path: cleanPath,
          name: data.name || cleanPath.split("/").pop() || cleanPath,
          isImage: isImg,
          source: "api"
        };
      }
    } catch (err) {
      if (err && err.name === "AbortError") throw err;
    }
  }
  return { ok: false, error: "file_not_found", path: cleanPath };
}

function copyTextReliable(text) {
  const s = String(text == null ? "" : text);
  const fallback = () => {
    if (typeof document === "undefined") return false;
    try {
      const ta = document.createElement("textarea");
      ta.value = s;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch {
      return false;
    }
  };
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      const p = navigator.clipboard.writeText(s);
      if (p && typeof p.catch === "function") p.catch(() => fallback());
      return true;
    } catch {
      return fallback();
    }
  }
  return fallback();
}

function triggerDownload(filename, contentOrBytes, mime = "text/plain;charset=utf-8") {
  if (typeof document === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") return false;
  try {
    const blob = contentOrBytes instanceof Uint8Array
      ? new Blob([contentOrBytes], { type: mime })
      : new Blob([String(contentOrBytes == null ? "" : contentOrBytes)], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "file.txt";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 2000);
    return true;
  } catch {
    return false;
  }
}

function triggerUrlDownload(filename, url) {
  if (typeof document === "undefined" || !url) return false;
  try {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename || "file";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } catch {
    return false;
  }
}

/*
 * Mount the full Workspace File Tree + Code Viewer into containerEl.
 * Can open in "browser" mode (file tree/list) or "viewer" mode (single file
 * with breadcrumb bar + reveal-in-tree back to the full workspace tree).
 */
export function mountWorkspaceFilesView(containerEl, options = {}) {
  if (!containerEl || typeof document === "undefined") return null;
  ensureWorkspaceFilesStyles();

  const state = {
    conversationId: options.conversationId || "",
    remoteBase: resolveApiBase(options.remoteBase),
    vfs: options.vfs || null,
    fetchFn: options.fetchFn || null,
    viewMode: options.initialViewMode === "list" ? "list" : "tree",
    sourceFilter: "all",
    filterQuery: String(options.initialQuery || ""),
    files: Array.isArray(options.initialFiles) ? options.initialFiles.slice() : [],
    apiCount: 0,
    duskCount: 0,
    workspaceDir: "",
    loadingList: !Array.isArray(options.initialFiles),
    expandedDirs: new Set(Array.isArray(options.expandedDirs) ? options.expandedDirs : []),
    activeFilePath: normalizeWorkspacePath(options.initialFile || ""),
    activeFileSource: options.initialFileSource || "",
    activeFileData: null,
    loadingFile: false,
    startLine: Number(options.startLine || 0),
    endLine: Number(options.endLine || 0),
    selectedLine: Number(options.startLine || 0),
    wordWrap: false,
    markdownPreview: false,
    mode: options.initialFile ? "viewer" : "browser",
    onOpenFile: typeof options.onOpenFile === "function" ? options.onOpenFile : null,
    onClose: typeof options.onClose === "function" ? options.onClose : null
  };

  let listLoadedOnce = Array.isArray(options.initialFiles);
  let destroyed = false;
  let fileAbort = null;
  let fileEpoch = 0;
  let copyPathTimer = null;
  let copyCodeTimer = null;
  let cachedTreeKey = "";
  let cachedTree = null;

  const recomputeSourceCounts = () => {
    let api = 0;
    let dusk = 0;
    for (const f of state.files) {
      if (f && f.source === "dusk") dusk++;
      else api++;
    }
    state.apiCount = api;
    state.duskCount = dusk;
    if (state.sourceFilter === "api" && api === 0) state.sourceFilter = "all";
    if (state.sourceFilter === "dusk" && dusk === 0) state.sourceFilter = "all";
  };
  if (state.files.length > 0) recomputeSourceCounts();

  const getCachedTree = (hits) => {
    const key = `${state.files.length}|${state.sourceFilter}|${state.filterQuery.trim()}|${hits.length}`;
    if (cachedTree && cachedTreeKey === key) return cachedTree;
    cachedTree = buildFileTree(hits.map((h) => h.file));
    cachedTreeKey = key;
    return cachedTree;
  };

  const expandAncestorsOf = (filePath) => {
    const clean = normalizeWorkspacePath(filePath);
    if (!clean) return;
    const isAbs = clean.startsWith("/");
    const parts = clean.split("/").filter(Boolean);
    let acc = "";
    for (let i = 0; i < parts.length - 1; i++) {
      acc = i === 0 ? (isAbs ? "/" + parts[i] : parts[i]) : (acc + "/" + parts[i]);
      state.expandedDirs.add(acc);
    }
  };

  const getFilteredFiles = () => {
    let base = state.files;
    if (state.sourceFilter !== "all") {
      base = base.filter((f) => f.source === state.sourceFilter);
    }
    const q = state.filterQuery.trim();
    if (!q) {
      return base.map((f) => ({ file: f, score: 0, indices: [] }));
    }
    const hits = [];
    for (const f of base) {
      const m = fuzzyMatchPath(q, f.path);
      if (m.matched) hits.push({ file: f, score: m.score, indices: m.indices });
    }
    hits.sort((a, b) => b.score - a.score || a.file.path.localeCompare(b.file.path));
    return hits;
  };

  const collectAllDirPaths = (node, out = []) => {
    for (const c of node.children || []) {
      if (c.type === "dir") {
        out.push(c.path);
        collectAllDirPaths(c, out);
      }
    }
    return out;
  };

  const refreshFileList = async () => {
    state.loadingList = true;
    render();
    const res = await loadWorkspaceFiles({
      conversationId: state.conversationId,
      remoteBase: state.remoteBase,
      vfs: state.vfs,
      fetchFn: state.fetchFn
    });
    if (destroyed) return;
    state.files = res.files;
    state.workspaceDir = res.workspaceDir;
    state.loadingList = false;
    listLoadedOnce = true;
    cachedTree = null;
    cachedTreeKey = "";
    recomputeSourceCounts();

    if (state.expandedDirs.size === 0 && state.files.length > 0) {
      const tree = buildFileTree(state.files);
      for (const c of tree.children) {
        if (c.type === "dir") state.expandedDirs.add(c.path);
      }
    }
    if (state.activeFilePath) expandAncestorsOf(state.activeFilePath);
    render();
  };

  const revealInTree = async (targetPath) => {
    if (fileAbort) {
      try { fileAbort.abort(); } catch {}
      fileAbort = null;
    }
    fileEpoch++;
    state.loadingFile = false;
    const clean = normalizeWorkspacePath(targetPath || state.activeFilePath);
    if (clean) {
      state.activeFilePath = clean;
      expandAncestorsOf(clean);
      if (state.filterQuery.trim() && !fuzzyMatchPath(state.filterQuery, clean).matched) {
        state.filterQuery = "";
      }
      if (state.sourceFilter !== "all") {
        const match = state.files.find((f) => f.path === clean);
        if (match && match.source !== state.sourceFilter) state.sourceFilter = "all";
      }
    }
    state.viewMode = "tree";
    state.mode = "browser";
    if (!listLoadedOnce) {
      await refreshFileList();
    } else {
      render();
    }
    if (destroyed || !clean) return;
    requestAnimationFrame(() => {
      if (destroyed) return;
      const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function"
        ? CSS.escape(clean)
        : clean.replace(/"/g, '\\"');
      const row = containerEl.querySelector(`[data-wf-path="${escaped}"]`);
      if (row && typeof row.scrollIntoView === "function") {
        row.scrollIntoView({ block: "center" });
      }
    });
  };

  const openFile = async (filePath, fileOpts = {}) => {
    const clean = normalizeWorkspacePath(filePath);
    if (!isSafeFilePath(clean)) return;
    const found = state.files.find((f) => f.path === clean);
    const source = fileOpts.source || found?.source || "";

    if (isImageFilePath(clean) && !fileOpts.skipPhotoViewer) {
      const qs = new URLSearchParams();
      qs.set("path", clean);
      qs.set("raw", "1");
      if (state.conversationId) qs.set("id", state.conversationId);
      const base = state.remoteBase;
      const rawUrl = `${base || ""}/api/file?${qs.toString()}`;
      let imgSrc = "";
      let imgSize = Number(found?.size || 0);
      if (source === "dusk" || clean.startsWith("/project/") || clean.startsWith("/home/user/")) {
        const loaded = await loadWorkspaceFileContent({
          path: clean,
          source: "dusk",
          conversationId: state.conversationId,
          remoteBase: state.remoteBase,
          vfs: state.vfs,
          fetchFn: state.fetchFn
        });
        if (loaded && loaded.ok && loaded.objectUrl) {
          imgSrc = loaded.objectUrl;
          imgSize = loaded.size || imgSize;
        }
      }
      const handedOff = await handoffImageToPhotoViewer({
        path: clean,
        src: imgSrc || rawUrl,
        url: imgSrc || rawUrl,
        size: imgSize,
        source,
        conversationId: state.conversationId,
        remoteBase: state.remoteBase,
        vfs: state.vfs,
        containerEl,
        onRevealInTree: () => revealInTree(clean),
        onClose: () => revealInTree(clean)
      });
      if (handedOff) return;
    }

    if (state.onOpenFile && !fileOpts.forceInline) {
      const handled = state.onOpenFile(clean, { source, startLine: fileOpts.startLine || 0, endLine: fileOpts.endLine || 0 });
      if (handled === true) return;
    }

    if (fileAbort) {
      try { fileAbort.abort(); } catch {}
      fileAbort = null;
    }
    const epoch = ++fileEpoch;
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    fileAbort = ctrl;

    state.activeFilePath = clean;
    state.activeFileSource = source;
    state.startLine = Number(fileOpts.startLine || 0);
    state.endLine = Number(fileOpts.endLine || state.startLine || 0);
    state.selectedLine = state.startLine;
    state.markdownPreview = false;
    state.loadingFile = true;
    state.activeFileData = null;
    state.mode = "viewer";
    expandAncestorsOf(clean);
    render();

    try {
      const data = await loadWorkspaceFileContent({
        path: clean,
        source,
        conversationId: state.conversationId,
        remoteBase: state.remoteBase,
        vfs: state.vfs,
        fetchFn: state.fetchFn,
        signal: ctrl ? ctrl.signal : null
      });
      if (destroyed || epoch !== fileEpoch) return;
      if (fileAbort === ctrl) fileAbort = null;
      state.activeFileData = data;
      state.loadingFile = false;
      render();
      if (state.startLine > 0) {
        requestAnimationFrame(() => {
          const lineEl = containerEl.querySelector(`[data-wf-line="${state.startLine}"]`);
          if (lineEl && typeof lineEl.scrollIntoView === "function") {
            lineEl.scrollIntoView({ block: "center" });
          }
        });
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
      if (destroyed || epoch !== fileEpoch) return;
      state.activeFileData = { ok: false, error: "load_failed", path: clean };
      state.loadingFile = false;
      render();
    }
  };

  const renderTreeRowsHtml = (hits) => {
    if (state.loadingList && !state.files.length) {
      return '<div class="csg-wf-empty">Loading workspace files...</div>';
    }
    if (!hits.length) {
      return `<div class="csg-wf-empty">${state.filterQuery.trim() ? "No matching files." : "No workspace files available."}</div>`;
    }

    if (state.viewMode === "list") {
      return hits.slice(0, 300).map(({ file, indices }) => {
        const slashIdx = file.path.lastIndexOf("/");
        const baseStart = slashIdx >= 0 ? slashIdx + 1 : 0;
        const base = slashIdx >= 0 ? file.path.slice(baseStart) : file.path;
        const dir = slashIdx >= 0 ? file.path.slice(0, slashIdx) : "";
        const isImg = isImageFilePath(file.path);
        const active = file.path === state.activeFilePath;
        return (
          `<button type="button" class="csg-wf-row" data-testid="aux-file-row" data-wf-file="${escapeHtml(file.path)}" data-wf-path="${escapeHtml(file.path)}" data-active="${active ? "true" : "false"}" data-is-image="${isImg ? "true" : "false"}" title="${escapeHtml(file.path)}">` +
          `<span class="csg-wf-row-icon">${fileIconSvg(file.ext, isImg)}</span>` +
          `<span class="csg-wf-row-name">${highlightWithIndices(base, indices, baseStart)}</span>` +
          (dir ? `<span class="csg-wf-row-dir">${highlightWithIndices(dir, indices, 0)}</span>` : "") +
          (file.source === "dusk" ? '<span class="csg-wf-row-badge">VFS</span>' : "") +
          "</button>"
        );
      }).join("");
    }

    const hitMap = new Map();
    for (const h of hits) hitMap.set(h.file.path, h.indices);
    const tree = getCachedTree(hits);
    const filtering = state.filterQuery.trim().length > 0;
    const rows = [];

    const visit = (node, depth) => {
      for (const child of node.children) {
        const padLeft = 8 + depth * 14;
        if (child.type === "dir") {
          const expanded = filtering || state.expandedDirs.has(child.path);
          rows.push(
            `<button type="button" class="csg-wf-row" data-testid="wf-dir-row" data-wf-dir="${escapeHtml(child.path)}" data-wf-path="${escapeHtml(child.path)}" data-expanded="${expanded ? "true" : "false"}" style="padding-left:${padLeft}px;" title="${escapeHtml(child.path)}">` +
            `<span class="csg-wf-row-chev">${SVG_CHEVRON_RIGHT}</span>` +
            `<span class="csg-wf-row-icon">${expanded ? SVG_FOLDER_OPEN : SVG_FOLDER}</span>` +
            `<span class="csg-wf-row-name">${escapeHtml(child.name)}</span>` +
            "</button>"
          );
          if (expanded) visit(child, depth + 1);
        } else {
          const isImg = isImageFilePath(child.path);
          const active = child.path === state.activeFilePath;
          const indices = hitMap.get(child.path) || [];
          const slashIdx = child.path.lastIndexOf("/");
          const baseStart = slashIdx >= 0 ? slashIdx + 1 : 0;
          rows.push(
            `<button type="button" class="csg-wf-row" data-testid="aux-file-row" data-wf-file="${escapeHtml(child.path)}" data-wf-path="${escapeHtml(child.path)}" data-active="${active ? "true" : "false"}" data-is-image="${isImg ? "true" : "false"}" style="padding-left:${padLeft + 16}px;" title="${escapeHtml(child.path)}">` +
            `<span class="csg-wf-row-icon">${fileIconSvg(child.ext, isImg)}</span>` +
            `<span class="csg-wf-row-name">${highlightWithIndices(child.name, indices, baseStart)}</span>` +
            (child.source === "dusk" ? '<span class="csg-wf-row-badge">VFS</span>' : "") +
            "</button>"
          );
        }
      }
    };
    visit(tree, 0);
    return rows.join("");
  };

  const renderBrowserView = () => {
    const hits = getFilteredFiles();
    const showSourceTabs = state.apiCount > 0 && state.duskCount > 0;
    const countLabel = state.loadingList
      ? "Loading..."
      : `${hits.length} ${hits.length === 1 ? "file" : "files"}`;

    const rootTestIdAttr = containerEl.getAttribute("data-testid") === "aux-pane-files"
      ? 'data-testid="wf-root"'
      : 'data-testid="aux-pane-files"';
    containerEl.setAttribute("data-wf-mode", "browser");

    containerEl.innerHTML =
      `<div class="csg-wf-root" ${rootTestIdAttr} data-wf-mode="browser" data-aux-files-conv-id="${escapeHtml(state.conversationId)}">` +
      `<div class="csg-wf-header">` +
      `<div class="csg-wf-title-wrap"><span class="csg-wf-title">Workspace</span><span class="csg-wf-count" data-aux-status>${escapeHtml(countLabel)}</span></div>` +
      `<div class="csg-wf-toolbar">` +
      `<div class="csg-wf-seg" role="group" aria-label="View mode">` +
      `<button type="button" class="csg-wf-seg-btn" data-testid="wf-toggle-tree" data-wf-view="tree" aria-pressed="${state.viewMode === "tree" ? "true" : "false"}" title="Tree view">${SVG_TREE}<span>Tree</span></button>` +
      `<button type="button" class="csg-wf-seg-btn" data-testid="wf-toggle-list" data-wf-view="list" aria-pressed="${state.viewMode === "list" ? "true" : "false"}" title="List view">${SVG_LIST}<span>List</span></button>` +
      `</div>` +
      (state.viewMode === "tree"
        ? `<button type="button" class="csg-wf-icon-btn" data-wf-expand-all="1" title="Expand all folders">${SVG_EXPAND_ALL}</button>` +
          `<button type="button" class="csg-wf-icon-btn" data-wf-collapse-all="1" title="Collapse all folders">${SVG_COLLAPSE_ALL}</button>`
        : "") +
      `<button type="button" class="csg-wf-icon-btn" data-wf-refresh="1" title="Refresh files">${SVG_REFRESH}</button>` +
      (state.onClose ? `<button type="button" class="csg-wf-icon-btn" data-wf-close="1" title="Close">${SVG_CLOSE}</button>` : "") +
      `</div></div>` +
      `<div class="csg-wf-search-wrap"><div class="csg-wf-search-box">` +
      SVG_SEARCH +
      `<input type="text" class="csg-wf-search-input" data-testid="wf-filter-input" data-aux-files-filter="1" placeholder="Filter workspace files..." value="${escapeHtml(state.filterQuery)}" />` +
      `<button type="button" class="csg-wf-icon-btn csg-wf-clear-btn" data-wf-clear-filter="1" title="Clear filter" aria-label="Clear filter"${state.filterQuery ? "" : ' style="display:none;"'}>${SVG_CLOSE}</button>` +
      `</div></div>` +
      (showSourceTabs
        ? `<div class="csg-wf-source-bar"><div class="csg-wf-source-tabs">` +
          `<button type="button" class="csg-wf-source-btn" data-wf-source="all" aria-pressed="${state.sourceFilter === "all" ? "true" : "false"}">All (${state.files.length})</button>` +
          `<button type="button" class="csg-wf-source-btn" data-wf-source="api" aria-pressed="${state.sourceFilter === "api" ? "true" : "false"}">Workspace (${state.apiCount})</button>` +
          `<button type="button" class="csg-wf-source-btn" data-wf-source="dusk" aria-pressed="${state.sourceFilter === "dusk" ? "true" : "false"}">Dusk VFS (${state.duskCount})</button>` +
          `</div></div>`
        : "") +
      `<div class="csg-wf-tree-scroll custom-scrollbar" data-aux-list="1" data-testid="wf-file-tree">${renderTreeRowsHtml(hits)}</div>` +
      `</div>`;

    const filterInput = containerEl.querySelector('[data-testid="wf-filter-input"], [data-aux-files-filter="1"]');
    const clearBtn = containerEl.querySelector('[data-wf-clear-filter="1"]');
    const syncFilterResults = () => {
      if (clearBtn) clearBtn.style.display = state.filterQuery ? "" : "none";
      const listEl = containerEl.querySelector('[data-aux-list="1"]');
      const statusEl = containerEl.querySelector("[data-aux-status]");
      const nextHits = getFilteredFiles();
      if (listEl) {
        listEl.innerHTML = renderTreeRowsHtml(nextHits);
      }
      if (statusEl) {
        statusEl.textContent = `${nextHits.length} ${nextHits.length === 1 ? "file" : "files"}`;
      }
    };
    if (filterInput) {
      filterInput.addEventListener("input", () => {
        state.filterQuery = filterInput.value;
        syncFilterResults();
      });
      filterInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape" && state.filterQuery) {
          ev.preventDefault();
          state.filterQuery = "";
          filterInput.value = "";
          syncFilterResults();
        }
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        state.filterQuery = "";
        if (filterInput) {
          filterInput.value = "";
          filterInput.focus();
        }
        syncFilterResults();
      });
    }

    containerEl.querySelectorAll("[data-wf-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.getAttribute("data-wf-view");
        if (next === "tree" || next === "list") {
          state.viewMode = next;
          render();
        }
      });
    });

    containerEl.querySelectorAll("[data-wf-source]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sourceFilter = btn.getAttribute("data-wf-source") || "all";
        render();
      });
    });

    const expBtn = containerEl.querySelector('[data-wf-expand-all="1"]');
    if (expBtn) {
      expBtn.addEventListener("click", () => {
        const tree = buildFileTree(state.files);
        for (const p of collectAllDirPaths(tree)) state.expandedDirs.add(p);
        render();
      });
    }

    const colBtn = containerEl.querySelector('[data-wf-collapse-all="1"]');
    if (colBtn) {
      colBtn.addEventListener("click", () => {
        state.expandedDirs.clear();
        render();
      });
    }

    const refBtn = containerEl.querySelector('[data-wf-refresh="1"]');
    if (refBtn) refBtn.addEventListener("click", () => refreshFileList());

    const closeBtn = containerEl.querySelector('[data-wf-close="1"]');
    if (closeBtn && state.onClose) closeBtn.addEventListener("click", () => state.onClose());

    const listEl = containerEl.querySelector('[data-aux-list="1"]');
    if (listEl) bindTreeRows(listEl);
  };

  const bindTreeRows = (listEl) => {
    listEl.addEventListener("click", (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest("[data-wf-dir], [data-wf-file]") : null;
      if (!target || !listEl.contains(target)) return;
      const dir = target.getAttribute("data-wf-dir");
      if (dir) {
        if (state.expandedDirs.has(dir)) state.expandedDirs.delete(dir);
        else state.expandedDirs.add(dir);
        const prevScroll = listEl.scrollTop;
        const hits = getFilteredFiles();
        listEl.innerHTML = renderTreeRowsHtml(hits);
        listEl.scrollTop = prevScroll;
        return;
      }
      const fp = target.getAttribute("data-wf-file");
      if (fp) openFile(fp);
    });
  };

  const renderBreadcrumbHtml = (filePath) => {
    const clean = normalizeWorkspacePath(filePath);
    const isAbs = clean.startsWith("/");
    const parts = clean.split("/").filter(Boolean);
    const ext = getFileExtension(clean);
    const isImg = isImageFilePath(clean);
    let acc = "";
    const segs = [];
    for (let i = 0; i < parts.length; i++) {
      acc = i === 0 ? (isAbs ? "/" + parts[i] : parts[i]) : (acc + "/" + parts[i]);
      const isLast = i === parts.length - 1;
      if (i > 0) segs.push('<span class="csg-wf-bc-sep" aria-hidden="true">&rsaquo;</span>');
      segs.push(
        `<button type="button" class="csg-wf-bc-seg" data-wf-bc="${escapeHtml(acc)}" data-wf-bc-dir="${isLast ? "0" : "1"}" data-current="${isLast ? "true" : "false"}" title="${escapeHtml(acc)}">` +
        (isLast ? fileIconSvg(ext, isImg) : "") +
        `<span>${escapeHtml(parts[i])}</span></button>`
      );
    }
    return segs.join("");
  };

  const renderViewerView = () => {
    const fp = state.activeFilePath;
    const ext = getFileExtension(fp);
    const isMd = ext === "md" || ext === "markdown";
    const isImg = isImageFilePath(fp);
    const data = state.activeFileData;
    const rawText = data && data.ok && !data.binary ? String(data.content || "") : "";
    const lineCount = data && data.ok && !data.binary ? (rawText ? rawText.split("\n").length : 0) : 0;
    const sizeText = data && data.ok && data.size ? formatByteSize(data.size) : "";

    let bodyHtml = "";
    if (state.loadingFile) {
      bodyHtml = '<div class="csg-wf-empty" data-aux-file-body="1">Loading file...</div>';
    } else if (!data || !data.ok) {
      bodyHtml = `<div class="csg-wf-empty" data-aux-file-body="1">Unable to read ${escapeHtml(fp)}</div>`;
    } else if (isImg) {
      const src = data.objectUrl || "";
      bodyHtml =
        `<div class="csg-wf-img-fallback" data-aux-file-body="1">` +
        (src ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(data.name || fp)}" />` : `<div class="csg-wf-empty">Image file (${escapeHtml(sizeText || "binary")})</div>`) +
        `<button type="button" class="csg-wf-action-btn" data-wf-open-photo="1">Open in Photo Viewer</button>` +
        `</div>`;
    } else if (data.binary) {
      bodyHtml =
        `<div class="csg-wf-empty" data-aux-file-body="1">` +
        `Binary file (${escapeHtml(sizeText || (Number(data.size || 0) + " B"))})` +
        `</div>`;
    } else if (isMd && state.markdownPreview) {
      bodyHtml = `<div class="csg-wf-md-body custom-scrollbar" data-aux-file-body="1">${renderSimpleMarkdown(rawText)}</div>`;
    } else {
      const lines = rawText.split("\n");
      const rows = lines.map((line, i) => {
        const ln = i + 1;
        const selected = state.selectedLine > 0 && ln >= state.selectedLine && ln <= Math.max(state.selectedLine, state.endLine || state.selectedLine);
        return (
          `<div class="csg-wf-code-line" data-wf-line="${ln}" data-aux-line="${ln}" data-selected="${selected ? "true" : "false"}">` +
          `<button type="button" class="csg-wf-ln" data-wf-ln="${ln}" tabindex="-1">${ln}</button>` +
          `<span class="csg-wf-code-text">${highlightCodeLine(ext, line)}</span>` +
          `</div>`
        );
      }).join("");
      bodyHtml =
        `<div class="csg-wf-code-scroll custom-scrollbar" data-testid="wf-code-viewer" data-aux-file-body="1" data-wrap="${state.wordWrap ? "true" : "false"}">` +
        rows +
        (data.truncated ? '<div class="csg-wf-empty">File truncated at 256 KiB.</div>' : "") +
        `</div>`;
    }

    const canDownload = Boolean(!state.loadingFile && data && data.ok);
    const rootTestIdAttr = containerEl.getAttribute("data-testid") === "aux-pane-files"
      ? 'data-testid="wf-root"'
      : 'data-testid="aux-pane-files"';
    containerEl.setAttribute("data-wf-mode", "viewer");

    containerEl.innerHTML =
      `<div class="csg-wf-root" ${rootTestIdAttr} data-wf-mode="viewer">` +
      `<div class="csg-wf-bc-bar" data-testid="wf-breadcrumb-bar">` +
      `<button type="button" class="csg-wf-icon-btn" data-testid="wf-back-to-tree" data-wf-reveal="1" title="Back to workspace tree">${SVG_BACK}</button>` +
      `<div class="csg-wf-bc-path" role="navigation" aria-label="File path">${renderBreadcrumbHtml(fp)}</div>` +
      `<div class="csg-wf-actions">` +
      (isMd ? `<button type="button" class="csg-wf-action-btn" data-wf-md-toggle="1" aria-pressed="${state.markdownPreview ? "true" : "false"}">${state.markdownPreview ? "Code" : "Preview"}</button>` : "") +
      (!isImg && !(data && data.binary)
        ? `<button type="button" class="csg-wf-action-btn" data-wf-wrap="1" aria-pressed="${state.wordWrap ? "true" : "false"}" title="Toggle word wrap">Wrap</button>`
        : "") +
      `<button type="button" class="csg-wf-icon-btn" data-testid="wf-reveal-btn" data-wf-reveal="1" title="Reveal in tree">${SVG_REVEAL}</button>` +
      `<button type="button" class="csg-wf-icon-btn" data-testid="wf-copy-path-btn" data-wf-copy-path="1" title="Copy path">${SVG_COPY}</button>` +
      `<button type="button" class="csg-wf-icon-btn" data-testid="wf-download-btn" data-wf-download="1" title="Download file"${canDownload ? "" : " disabled"}>${SVG_DOWNLOAD}</button>` +
      (state.onClose ? `<button type="button" class="csg-wf-icon-btn" data-wf-close="1" title="Close">${SVG_CLOSE}</button>` : "") +
      `</div></div>` +
      `<div class="csg-wf-meta-bar">` +
      `<span>${escapeHtml((ext || "text").toUpperCase())}${lineCount ? ` &middot; ${lineCount} lines` : ""}${sizeText ? ` &middot; ${sizeText}` : ""}</span>` +
      (!isImg && rawText
        ? `<button type="button" class="csg-wf-action-btn" data-testid="wf-copy-code-btn" data-wf-copy-code="1">Copy</button>`
        : `<span>${escapeHtml(data?.source === "dusk" ? "Dusk VFS" : "Workspace")}</span>`) +
      `</div>` +
      bodyHtml +
      `</div>`;

    containerEl.querySelectorAll("[data-wf-bc]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const segPath = btn.getAttribute("data-wf-bc") || "";
        const isDir = btn.getAttribute("data-wf-bc-dir") === "1";
        if (isDir) {
          expandAncestorsOf(segPath + "/_");
          state.expandedDirs.add(segPath);
          state.viewMode = "tree";
          state.mode = "browser";
          if (!listLoadedOnce) refreshFileList();
          else render();
        } else {
          revealInTree(segPath);
        }
      });
    });

    containerEl.querySelectorAll("[data-wf-reveal]").forEach((btn) => {
      btn.addEventListener("click", () => revealInTree(fp));
    });

    const copyPathBtn = containerEl.querySelector('[data-wf-copy-path="1"]');
    if (copyPathBtn) {
      copyPathBtn.addEventListener("click", () => {
        copyTextReliable(fp);
        if (copyPathTimer) clearTimeout(copyPathTimer);
        copyPathBtn.setAttribute("data-copied", "true");
        copyPathBtn.title = "Copied path";
        copyPathBtn.innerHTML = SVG_CHECK;
        copyPathTimer = setTimeout(() => {
          copyPathTimer = null;
          if (destroyed) return;
          copyPathBtn.removeAttribute("data-copied");
          copyPathBtn.title = "Copy path";
          copyPathBtn.innerHTML = SVG_COPY;
        }, 1200);
      });
    }

    const copyCodeBtn = containerEl.querySelector('[data-wf-copy-code="1"]');
    if (copyCodeBtn) {
      copyCodeBtn.addEventListener("click", () => {
        copyTextReliable(rawText);
        if (copyCodeTimer) clearTimeout(copyCodeTimer);
        copyCodeBtn.setAttribute("data-copied", "true");
        copyCodeBtn.textContent = "Copied";
        copyCodeTimer = setTimeout(() => {
          copyCodeTimer = null;
          if (destroyed) return;
          copyCodeBtn.removeAttribute("data-copied");
          copyCodeBtn.textContent = "Copy";
        }, 1200);
      });
    }

    const dlBtn = containerEl.querySelector('[data-wf-download="1"]');
    if (dlBtn) {
      dlBtn.addEventListener("click", () => {
        if (!data || !data.ok) return;
        const name = fp.split("/").pop() || "file.txt";
        if (data.bytes) {
          triggerDownload(name, data.bytes, mimeFromExt(ext));
        } else if (isImg && data.objectUrl) {
          triggerUrlDownload(name, data.objectUrl);
        } else if (isImg) {
          const qs = new URLSearchParams();
          qs.set("path", fp);
          if (state.conversationId) qs.set("id", state.conversationId);
          triggerUrlDownload(name, `${state.remoteBase || ""}/api/file?${qs.toString()}`);
        } else {
          triggerDownload(name, rawText, "text/plain;charset=utf-8");
        }
      });
    }

    const wrapBtn = containerEl.querySelector('[data-wf-wrap="1"]');
    if (wrapBtn) {
      wrapBtn.addEventListener("click", () => {
        state.wordWrap = !state.wordWrap;
        wrapBtn.setAttribute("aria-pressed", state.wordWrap ? "true" : "false");
        const scroller = containerEl.querySelector('[data-testid="wf-code-viewer"]');
        if (scroller) scroller.setAttribute("data-wrap", state.wordWrap ? "true" : "false");
      });
    }

    const mdBtn = containerEl.querySelector('[data-wf-md-toggle="1"]');
    if (mdBtn) {
      mdBtn.addEventListener("click", () => {
        state.markdownPreview = !state.markdownPreview;
        render();
      });
    }

    const photoBtn = containerEl.querySelector('[data-wf-open-photo="1"]');
    if (photoBtn) {
      photoBtn.addEventListener("click", () => openFile(fp, { skipPhotoViewer: false }));
    }

    const closeBtn = containerEl.querySelector('[data-wf-close="1"]');
    if (closeBtn && state.onClose) closeBtn.addEventListener("click", () => state.onClose());

    const codeScroller = containerEl.querySelector('[data-testid="wf-code-viewer"]');
    if (codeScroller) {
      codeScroller.addEventListener("click", (ev) => {
        const lnBtn = ev.target instanceof Element ? ev.target.closest("[data-wf-ln]") : null;
        if (!lnBtn || !codeScroller.contains(lnBtn)) return;
        const ln = Number(lnBtn.getAttribute("data-wf-ln") || 0);
        if (!ln) return;
        if (ev.shiftKey && state.selectedLine > 0) {
          const lo = Math.min(state.selectedLine, ln);
          const hi = Math.max(state.selectedLine, ln);
          state.selectedLine = lo;
          state.endLine = hi;
        } else {
          state.selectedLine = ln;
          state.endLine = ln;
        }
        const hiEnd = Math.max(state.selectedLine, state.endLine || state.selectedLine);
        codeScroller.querySelectorAll('.csg-wf-code-line[data-selected="true"]').forEach((el) => {
          const n = Number(el.getAttribute("data-wf-line") || 0);
          if (n < state.selectedLine || n > hiEnd) el.setAttribute("data-selected", "false");
        });
        for (let n = state.selectedLine; n <= hiEnd; n++) {
          const el = codeScroller.querySelector(`[data-wf-line="${n}"]`);
          if (el) el.setAttribute("data-selected", "true");
        }
      });
    }
  };

  const render = () => {
    if (destroyed) return;
    if (state.mode === "viewer" && state.activeFilePath) {
      renderViewerView();
    } else {
      renderBrowserView();
    }
  };

  render();
  if (state.mode === "viewer" && state.activeFilePath) {
    openFile(state.activeFilePath, {
      source: state.activeFileSource,
      startLine: state.startLine,
      endLine: state.endLine,
      forceInline: true
    });
  } else if (!listLoadedOnce) {
    refreshFileList();
  }

  return {
    refresh: refreshFileList,
    openFile,
    revealInTree,
    setViewMode: (m) => {
      if (m === "tree" || m === "list") {
        state.viewMode = m;
        render();
      }
    },
    setFilter: (q) => {
      state.filterQuery = String(q || "");
      render();
    },
    getState: () => ({
      mode: state.mode,
      viewMode: state.viewMode,
      filterQuery: state.filterQuery,
      fileCount: state.files.length,
      activeFilePath: state.activeFilePath,
      expandedCount: state.expandedDirs.size
    }),
    destroy: () => {
      destroyed = true;
      if (copyPathTimer) { clearTimeout(copyPathTimer); copyPathTimer = null; }
      if (copyCodeTimer) { clearTimeout(copyCodeTimer); copyCodeTimer = null; }
      if (fileAbort) {
        try { fileAbort.abort(); } catch {}
        fileAbort = null;
      }
    }
  };
}

export function openWorkspaceFilesView(options = {}) {
  if (typeof document === "undefined") return null;
  const host = options.containerEl || document.getElementById("csg-slot-aux");
  if (!host) return null;
  return mountWorkspaceFilesView(host, options);
}

export const CSGWorkspaceFilesView = Object.freeze({
  mountWorkspaceFilesView,
  openWorkspaceFilesView,
  loadWorkspaceFiles,
  loadWorkspaceFileContent,
  buildFileTree,
  fuzzyMatchPath,
  highlightCodeLine,
  isImageFilePath,
  handoffImageToPhotoViewer,
  ensureWorkspaceFilesStyles
});

if (typeof window !== "undefined") {
  window.CSGWorkspaceFilesView = CSGWorkspaceFilesView;
}

export default CSGWorkspaceFilesView;
