/*
 * Antigravity Review / Diff Viewer for CantSeeGravity Right Side Pane + Modal.
 *
 * Features:
 *   - Unified vs Side-by-Side (Split) diff mode toggle with synchronized row pairing
 *   - Changed file list with collapsible Staged / Changes groups, filter input, and +add/-del/status stats
 *   - Hunk parser and Prev/Next hunk navigation with live Hunk X/Y indicator and keyboard shortcuts ([ / ])
 *   - Real inline line comments (persisted in localStorage + Dusk VFS when available), resolve/delete,
 *     "Ask in Side Question" handoff, and "Send comments to chat"
 *   - Live GET /api/diff?id=<cid> (&file=<path>) with automatic Dusk VFS git diff fallback
 *   - Verbatim Antigravity CSS tokens (--background, --card, --border, --secondary, --primary,
 *     --foreground, --muted-foreground, --diffEditor-insertedLineBackground, --diffEditor-removedLineBackground)
 *
 * Preserves existing exports (renderUnifiedDiffHtml, renderReviewChangesHtml,
 * openReviewDiffView, closeReviewDiffView, window.CSGReviewDiffView) and adds
 * mountReviewDiffPane(containerEl, options) for docked Right Side Pane rendering.
 * Plain ASCII only, zero npm dependencies.
 */

import {
  normalizeHunkLines,
  renderReviewPaneHtml,
  renderUnifiedDiffHtml as renderExtractedUnifiedDiffHtml
} from "../extracted/review_and_aux_tabs.js";

const J2W_REVIEW_DIFF_NODE = Object.freeze({
  fileSelect: 401,
  viewToggle: 402,
  filterChange: 403,
  hunkNav: 404,
  inlineComment: 405
});
const J2W_EV_CLICK = 1 << 1;
const J2W_EV_INPUT = 1 << 2;

const STYLE_ID = "csg-review-diff-pane-styles";
const COMMENT_STORAGE_PREFIX = "csg.review.comments.v1.";
const VIEW_MODE_STORAGE_KEY = "csg.review.diffMode.v1";

const SVG_ICONS = Object.freeze({
  refresh:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"/></svg>',
  close:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg>',
  file:
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-65"><path d="M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"/></svg>',
  chevronDown:
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-344 240-584l56-56 184 184 184-184 56 56-240 240Z"/></svg>',
  chevronUp:
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-528 296-344l-56-56 240-240 240 240-56 56-184-184Z"/></svg>',
  chevronRight:
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"/></svg>',
  comment:
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M240-400h480v-60H240v60Zm0-130h480v-60H240v60Zm0-130h480v-60H240v60ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Zm126-220h594v-500H160v546l46-46Z"/></svg>',
  plus:
    '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M440-440H200v-80h240v-240h80v240h240v80H520v240h-80v-240Z"/></svg>',
  search:
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"/></svg>',
  sideQuestion:
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M240-520h360v-60H240v60Zm0-130h480v-60H240v60Zm470 330v-110H600v-60h110v-110h60v110h110v60H770v110h-60ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v260h-60v-260H160v520h360v60H200L80-80Z"/></svg>'
});

function escHtml(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function dispatchReviewDiffJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

function resolveDiffApiBase(overrideBase) {
  if (typeof overrideBase === "string" && overrideBase.length > 0) {
    return overrideBase.replace(/\/+$/, "");
  }
  const winBase =
    (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
    (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
    "";
  return winBase ? winBase.replace(/\/+$/, "") : "";
}

function ensureReviewDiffStyles() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = `
.csg-rev-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
  overflow: hidden;
  background: transparent;
  color: var(--foreground);
  font-size: 12px;
}
.csg-rev-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
  min-width: 0;
  box-sizing: border-box;
}
.csg-rev-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--foreground) 2.5%, transparent);
  flex-shrink: 0;
  min-width: 0;
  box-sizing: border-box;
}
.csg-rev-seg {
  display: inline-flex;
  align-items: center;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--foreground) 3%, transparent);
  padding: 2px;
  gap: 2px;
}
.csg-rev-seg-btn {
  height: 22px;
  padding: 0 8px;
  border-radius: 4px;
  border: 0;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-rev-seg-btn:hover:not([aria-pressed="true"]) {
  background: color-mix(in srgb, var(--foreground) 6%, transparent);
  color: var(--foreground);
}
.csg-rev-seg-btn:active {
  transform: scale(0.98);
}
.csg-rev-seg-btn[aria-pressed="true"] {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-rev-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  min-width: 24px;
  padding: 0 5px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;
  font-size: 11px;
  gap: 4px;
  transition: background-color 140ms ease, color 140ms ease, transform 80ms ease;
}
.csg-rev-icon-btn:hover:not(:disabled) {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-rev-icon-btn:active:not(:disabled) {
  background: color-mix(in srgb, var(--foreground) 14%, transparent);
  color: var(--foreground);
  transform: scale(0.96);
}
.csg-rev-icon-btn:disabled {
  opacity: 0.4;
  cursor: default;
}
.csg-rev-filter-wrap {
  display: flex;
  align-items: center;
  flex: 1 1 130px;
  min-width: 0;
  gap: 6px;
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, var(--foreground) 8%, transparent);
  background: color-mix(in srgb, var(--foreground) 3%, transparent);
  color: var(--muted-foreground);
  box-sizing: border-box;
}
.csg-rev-filter-wrap:focus-within {
  border-color: color-mix(in srgb, var(--foreground) 18%, transparent);
}
.csg-rev-filter-input {
  width: 100%;
  min-width: 80px;
  background: transparent;
  border: 0;
  outline: none;
  color: var(--foreground);
  font-size: 12px;
}
.csg-rev-filter-input::placeholder {
  color: var(--muted-foreground);
  opacity: 0.75;
}
.csg-rev-tree {
  flex-shrink: 0;
  max-height: 34%;
  overflow-y: auto;
  border-bottom: 1px solid var(--border);
  padding: 6px 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.csg-rev-file-row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  padding: 4px 8px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--secondary-foreground);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-rev-file-row:hover {
  background: color-mix(in srgb, var(--foreground) 6%, transparent);
  color: var(--foreground);
}
.csg-rev-file-row:active {
  background: color-mix(in srgb, var(--foreground) 12%, transparent);
}
.csg-rev-file-row[data-active="true"] {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-rev-diff-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.csg-rev-diff-card {
  border-radius: 8px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--card) 75%, transparent);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.csg-rev-diff-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--foreground) 3.5%, transparent);
  position: sticky;
  top: 0;
  z-index: 2;
}
.csg-rev-hunk-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 3px 10px;
  position: sticky;
  left: 0;
  background: color-mix(in srgb, var(--secondary) 85%, transparent);
  color: var(--muted-foreground);
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
  font-size: 11px;
  line-height: 18px;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}
/* First hunk sits flush under .csg-rev-diff-card-head border-bottom: avoid 2px double border */
[data-diff-hunk="0"] > .csg-rev-hunk-head {
  border-top: 0;
}
.csg-rev-hunk-head[data-hunk-active="true"] {
  box-shadow: inset 2px 0 0 var(--agy-m3-accent, var(--primary));
  color: var(--foreground);
}
.csg-rev-line {
  display: grid;
  grid-template-columns: 20px 36px 36px 16px minmax(0, 1fr);
  align-items: stretch;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
  font-size: 11.5px;
  line-height: 19px;
  width: max-content;
  min-width: 100%;
}
.csg-rev-line:hover .csg-rev-line-add-comment {
  opacity: 1;
}
.csg-rev-line-add-comment {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  margin: 1px 0 0 2px;
  border-radius: 4px;
  border: 0;
  background: var(--secondary);
  color: var(--foreground);
  opacity: 0;
  cursor: pointer;
  transition: opacity 100ms ease, background-color 100ms ease;
}
.csg-rev-line-add-comment:hover,
.csg-rev-line-add-comment:focus-visible {
  opacity: 1;
  background: var(--agy-m3-accent, var(--primary));
  color: var(--primary-foreground, #ffffff);
}
.csg-rev-ln {
  user-select: none;
  text-align: right;
  padding: 0 5px;
  color: var(--muted-foreground);
  opacity: 0.65;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
.csg-rev-sign {
  user-select: none;
  text-align: center;
  color: var(--muted-foreground);
}
.csg-rev-code {
  white-space: pre;
  padding-right: 10px;
  color: var(--foreground);
}
.csg-rev-line-add {
  background: var(--diffEditor-insertedLineBackground, rgba(46, 160, 67, 0.16));
}
.csg-rev-line-del {
  background: var(--diffEditor-removedLineBackground, rgba(248, 81, 73, 0.16));
}
.csg-rev-line-ctx {
  background: transparent;
}
.csg-rev-line-empty {
  background: color-mix(in srgb, var(--foreground) 2%, transparent);
}
.csg-rev-split-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  border-bottom: 1px solid color-mix(in srgb, var(--border) 45%, transparent);
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
  font-size: 11px;
  line-height: 19px;
}
.csg-rev-split-cell {
  display: grid;
  grid-template-columns: 18px 34px 14px minmax(0, 1fr);
  min-width: 0;
  overflow-x: auto;
}
.csg-rev-split-cell:first-child {
  border-right: 1px solid var(--border);
}
.csg-rev-split-cell:hover .csg-rev-line-add-comment {
  opacity: 1;
}
.csg-rev-comment-box {
  margin: 6px 10px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card);
  display: flex;
  flex-direction: column;
  gap: 6px;
  position: sticky;
  left: 10px;
  max-width: calc(100% - 20px);
  box-sizing: border-box;
  overflow-wrap: anywhere;
}
.csg-rev-comment-box[data-resolved="true"] {
  opacity: 0.62;
}
.csg-rev-comment-textarea {
  width: 100%;
  min-height: 56px;
  resize: vertical;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  padding: 6px 8px;
  font-size: 12px;
  line-height: 1.45;
  outline: none;
  box-sizing: border-box;
}
.csg-rev-comment-textarea:focus {
  border-color: color-mix(in srgb, var(--agy-m3-accent, var(--primary)) 65%, var(--border));
}
.csg-rev-btn-primary {
  height: 24px;
  padding: 0 10px;
  border-radius: 6px;
  border: 0;
  background: var(--agy-m3-accent, var(--primary));
  color: var(--primary-foreground, #ffffff);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
}
.csg-rev-btn-primary:hover {
  opacity: 0.9;
}
.csg-rev-btn-primary:active {
  transform: scale(0.97);
}
.csg-rev-btn-secondary {
  height: 24px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--secondary);
  color: var(--foreground);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: opacity 120ms ease, transform 80ms ease;
}
.csg-rev-btn-secondary:hover {
  opacity: 0.88;
}
.csg-rev-btn-secondary:active {
  transform: scale(0.97);
}
@media (max-width: 767px), (hover: none) and (pointer: coarse) {
  /* Touch devices cannot hover; keep add-comment affordance subtly visible without cluttering desktop */
  .csg-rev-line-add-comment {
    opacity: 0.65;
  }
}
@media (max-width: 767px) {
  /* Mobile bottom sheet header already renders the Close button */
  .csg-rev-root [data-review-close="true"] {
    display: none;
  }
  .csg-rev-header {
    padding: 6px 10px;
    gap: 6px;
  }
  .csg-rev-toolbar {
    padding: 6px 10px;
    gap: 6px;
  }
  .csg-rev-seg-btn {
    height: 28px;
    padding: 0 10px;
    font-size: 12px;
  }
  .csg-rev-icon-btn {
    height: 30px;
    min-width: 30px;
    padding: 0 6px;
    font-size: 12px;
  }
  .csg-rev-btn-primary,
  .csg-rev-btn-secondary {
    height: 30px;
    padding: 0 11px;
    font-size: 12px;
  }
  .csg-rev-filter-wrap {
    flex: 1 1 100%;
    height: 32px;
  }
  .csg-rev-filter-input {
    font-size: 13px;
  }
  .csg-rev-tree {
    max-height: 28%;
    padding: 4px 8px;
  }
  .csg-rev-file-row {
    min-height: 34px;
    padding: 6px 8px;
    font-size: 12.5px;
  }
  .csg-rev-diff-scroll {
    padding: 8px;
    gap: 8px;
  }
  .csg-rev-diff-card-head {
    padding: 6px 8px;
    gap: 6px;
  }
  .csg-rev-line {
    grid-template-columns: 22px 30px 30px 14px minmax(0, 1fr);
    font-size: 11px;
    line-height: 22px;
  }
  .csg-rev-line-add-comment {
    width: 18px;
    height: 18px;
    margin: 2px 0 0 2px;
  }
  .csg-rev-split-row {
    font-size: 10.5px;
    line-height: 20px;
  }
  .csg-rev-split-cell {
    grid-template-columns: 18px 26px 12px minmax(0, 1fr);
    scrollbar-width: thin;
  }
  .csg-rev-comment-box {
    margin: 6px 8px;
    left: 8px;
    max-width: calc(100% - 16px);
  }
  .csg-rev-comment-textarea {
    font-size: 13px;
  }
}
`;
  document.head.appendChild(st);
}

/**
 * Parse unified diff lines into structured hunks with exact old/new line numbers
 * and paired split rows for Side-by-Side mode.
 */
export function parseDiffHunks(file) {
  const lines = normalizeHunkLines(file);
  const hunks = [];
  let current = null;
  let oldLine = 0;
  let newLine = 0;

  const ensureDefaultHunk = () => {
    if (!current) {
      current = {
        index: hunks.length,
        header: "@@ -1,0 +1,0 @@",
        oldStart: 1,
        newStart: 1,
        rows: []
      };
      hunks.push(current);
    }
  };

  for (const rawLine of lines) {
    if (
      rawLine.startsWith("diff --git") ||
      rawLine.startsWith("index ") ||
      rawLine.startsWith("--- ") ||
      rawLine.startsWith("+++ ") ||
      rawLine.startsWith("new file mode") ||
      rawLine.startsWith("deleted file mode")
    ) {
      continue;
    }
    if (rawLine.startsWith("@@")) {
      const m = /^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@(.*)$/.exec(rawLine);
      oldLine = m ? Number(m[1]) : 1;
      newLine = m ? Number(m[3]) : 1;
      current = {
        index: hunks.length,
        header: rawLine,
        oldStart: oldLine,
        newStart: newLine,
        rows: []
      };
      hunks.push(current);
      continue;
    }
    ensureDefaultHunk();
    if (rawLine.startsWith("+")) {
      current.rows.push({
        type: "add",
        sign: "+",
        oldLine: null,
        newLine: newLine++,
        text: rawLine.slice(1)
      });
    } else if (rawLine.startsWith("-")) {
      current.rows.push({
        type: "del",
        sign: "-",
        oldLine: oldLine++,
        newLine: null,
        text: rawLine.slice(1)
      });
    } else if (rawLine.startsWith("\\ No newline")) {
      current.rows.push({
        type: "meta",
        sign: "",
        oldLine: null,
        newLine: null,
        text: rawLine
      });
    } else {
      const text = rawLine.startsWith(" ") ? rawLine.slice(1) : rawLine;
      current.rows.push({
        type: "ctx",
        sign: " ",
        oldLine: oldLine++,
        newLine: newLine++,
        text
      });
    }
  }

  for (const h of hunks) {
    const splitRows = [];
    let i = 0;
    while (i < h.rows.length) {
      const r = h.rows[i];
      if (r.type === "ctx" || r.type === "meta") {
        splitRows.push({ left: r, right: r });
        i++;
        continue;
      }
      const dels = [];
      const adds = [];
      while (i < h.rows.length && h.rows[i].type === "del") {
        dels.push(h.rows[i++]);
      }
      while (i < h.rows.length && h.rows[i].type === "add") {
        adds.push(h.rows[i++]);
      }
      const maxLen = Math.max(dels.length, adds.length);
      for (let k = 0; k < maxLen; k++) {
        splitRows.push({
          left: dels[k] || null,
          right: adds[k] || null
        });
      }
    }
    h.splitRows = splitRows;
  }

  return hunks;
}

/**
 * Parse raw `git diff` unified output into a { file_count, total_additions, total_deletions, files } object.
 */
export function parseRawGitDiff(rawText) {
  const text = String(rawText || "");
  if (!text.trim()) {
    return { file_count: 0, total_additions: 0, total_deletions: 0, files: [] };
  }
  const chunks = text.split(/^diff --git /m).filter((c) => c.trim().length > 0);
  const files = [];
  let totalAdd = 0;
  let totalDel = 0;
  for (const chunk of chunks) {
    const full = "diff --git " + chunk;
    const lines = full.split(/\r?\n/);
    const head = lines[0] || "";
    const pathMatch = /^diff --git a\/(.+?)\s+b\/(.+)$/.exec(head);
    const filePath = pathMatch ? pathMatch[2] : "unknown";
    let status = "M";
    if (full.includes("\nnew file mode ")) status = "A";
    else if (full.includes("\ndeleted file mode ")) status = "D";
    else if (full.includes("\nrename from ")) status = "R";
    let add = 0;
    let del = 0;
    for (const ln of lines) {
      if (ln.startsWith("+") && !ln.startsWith("+++")) add++;
      else if (ln.startsWith("-") && !ln.startsWith("---")) del++;
    }
    totalAdd += add;
    totalDel += del;
    files.push({
      path: filePath,
      status,
      additions: add,
      deletions: del,
      hunks: full
    });
  }
  return {
    file_count: files.length,
    total_additions: totalAdd,
    total_deletions: totalDel,
    files
  };
}

async function loadDiffFromDuskVfs() {
  try {
    const dusk = typeof window !== "undefined" ? (window.csgDuskRuntime || window.__csgDuskRuntime || null) : null;
    if (!dusk) return null;
    if (dusk.shell && typeof dusk.shell.exec === "function") {
      const res = await dusk.shell.exec("git diff");
      const out = typeof res === "string" ? res : String(res?.stdout || res?.output || "");
      const parsed = parseRawGitDiff(out);
      if (parsed.files.length > 0) return parsed;
    }
  } catch {}
  return null;
}

function loadReviewComments(conversationId) {
  const key = COMMENT_STORAGE_PREFIX + (conversationId || "default");
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {}
  return [];
}

function saveReviewComments(conversationId, comments) {
  const key = COMMENT_STORAGE_PREFIX + (conversationId || "default");
  const json = JSON.stringify(comments || []);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, json);
    }
  } catch {}
  try {
    const dusk = typeof window !== "undefined" ? (window.csgDuskRuntime || window.__csgDuskRuntime || null) : null;
    if (dusk && dusk.vfs && typeof dusk.vfs.writeFile === "function") {
      Promise.resolve(dusk.vfs.mkdir?.("/home/user/.csg", { recursive: true })).catch(() => {}).finally(() => {
        Promise.resolve(dusk.vfs.writeFile("/home/user/.csg/review_comments.json", json)).catch(() => {});
      });
    }
  } catch {}
}

function loadSavedDiffMode() {
  try {
    if (typeof localStorage !== "undefined") {
      const v = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (v === "split" || v === "unified") return v;
    }
  } catch {}
  return "unified";
}

function saveDiffMode(mode) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    }
  } catch {}
}

function statusBadgeInfo(status) {
  const s = String(status || "M").trim().toUpperCase();
  if (s === "U" || s === "?" || s === "UNTRACKED") return { ch: "U", color: "var(--success, #7aae66)" };
  if (s.startsWith("A")) return { ch: "A", color: "var(--success, #7aae66)" };
  if (s.startsWith("D")) return { ch: "D", color: "var(--error, #de5555)" };
  if (s.startsWith("R")) return { ch: "R", color: "var(--link, #6a9fcb)" };
  return { ch: "M", color: "var(--warning, #f3c949)" };
}

function splitPathParts(filePath) {
  const fp = String(filePath || "");
  const idx = fp.lastIndexOf("/");
  if (idx < 0) return { base: fp, dir: "" };
  return { base: fp.slice(idx + 1) || fp, dir: fp.slice(0, idx) };
}

export function renderUnifiedDiffHtml(file) {
  return renderExtractedUnifiedDiffHtml(file);
}

export function renderReviewChangesHtml({
  loading = false,
  error = "",
  diff = null,
  review = null,
  activeFile = "",
  collapsedGroups = {},
  collapsedFiles = {},
  showCloseButton = true
} = {}) {
  return renderReviewPaneHtml({
    loading,
    error,
    diff,
    review,
    activeFile,
    collapsedGroups,
    collapsedFiles,
    showCloseButton
  });
}

/**
 * Mount the full Antigravity Review / Diff Viewer into any container
 * (used directly inside #csg-slot-aux for docked Right Side Pane, or inside the modal frame).
 */
export function mountReviewDiffPane(containerEl, options = {}) {
  if (!containerEl || typeof document === "undefined") return null;
  ensureReviewDiffStyles();

  const remoteBase = resolveDiffApiBase(options.remoteBase);
  const conversationId = String(options.conversationId || options.conversation_id || "");
  const showCloseButton = options.showCloseButton !== false;

  const state = {
    loading: !(options.diff && Array.isArray(options.diff.files)),
    error: "",
    sourceLabel: "",
    diff: options.diff || null,
    activeFile: String(options.file || ""),
    viewMode: options.viewMode === "split" || options.viewMode === "unified" ? options.viewMode : loadSavedDiffMode(),
    filterQuery: "",
    collapsedGroups: {},
    activeHunkIndex: 0,
    comments: loadReviewComments(conversationId),
    draftTarget: null, // { file, side, lineNumber, lineText }
    draftText: "",
    loadingFileHunks: ""
  };

  const hunksCache = new Map();
  let isDestroyed = false;
  let fetchEpoch = 0;
  let activeAbort = null;

  const abortInFlight = () => {
    fetchEpoch++;
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
  };

  const getFiles = () => (Array.isArray(state.diff?.files) ? state.diff.files : []);

  const getFilteredFiles = () => {
    const q = state.filterQuery.trim().toLowerCase();
    const list = getFiles();
    if (!q) return list;
    return list.filter((f) => String(f?.path || f?.file || "").toLowerCase().includes(q));
  };

  const getActiveFileObj = () => {
    const files = getFiles();
    if (!files.length) return null;
    return files.find((f) => String(f?.path || f?.file || "") === state.activeFile) || files[0];
  };

  const getActiveFileHunks = () => {
    const f = getActiveFileObj();
    if (!f) return [];
    const fp = String(f.path || f.file || "");
    const cached = hunksCache.get(fp);
    return parseDiffHunks(cached !== undefined ? { ...f, hunks: cached } : f);
  };

  const getCommentsForLine = (filePath, side, lineNumber) =>
    state.comments.filter((c) => c.file === filePath && c.side === side && Number(c.lineNumber) === Number(lineNumber));

  const getCommentCountForFile = (filePath) =>
    state.comments.filter((c) => c.file === filePath && !c.resolved).length;

  const sendCommentsToChat = () => {
    const openComments = state.comments.filter((c) => !c.resolved);
    if (!openComments.length) return;
    const lines = ["Please address these review comments:"];
    for (const c of openComments) {
      lines.push(`- \`${c.file}:${c.lineNumber}\` (${c.side === "old" ? "original" : "modified"}): ${c.text}`);
    }
    const prompt = lines.join("\n");
    if (typeof window !== "undefined") {
      const box = document.getElementById("csg-shell-prompt");
      if (box && "value" in box) {
        box.value = prompt;
        box.dispatchEvent(new Event("input", { bubbles: true }));
        box.focus();
      }
      window.dispatchEvent(new CustomEvent("csg:insert-chat-prompt", { detail: { text: prompt, source: "review" } }));
    }
  };

  const askCommentInSideQuestion = (comment) => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(
      new CustomEvent("csg:open-side-question", {
        detail: {
          conversationId,
          context: {
            file: comment.file,
            lineNumber: comment.lineNumber,
            side: comment.side,
            snippet: comment.lineText || "",
            source: "Review Diff"
          },
          initialPrompt: comment.text
        }
      })
    );
  };

  const scrollToActiveHunk = () => {
    const target = containerEl.querySelector(`[data-diff-hunk-index="${state.activeHunkIndex}"]`);
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  };

  const stepHunk = (delta) => {
    const hunks = getActiveFileHunks();
    if (!hunks.length) return;
    state.activeHunkIndex = (state.activeHunkIndex + delta + hunks.length) % hunks.length;
    dispatchReviewDiffJs2Wasm(J2W_REVIEW_DIFF_NODE.hunkNav, J2W_EV_CLICK, {
      file: state.activeFile,
      hunkIndex: state.activeHunkIndex,
      totalHunks: hunks.length
    });
    paint();
    scrollToActiveHunk();
  };

  const renderInlineCommentsHtml = (filePath, side, lineNumber) => {
    const list = getCommentsForLine(filePath, side, lineNumber);
    const isDraftHere =
      state.draftTarget &&
      state.draftTarget.file === filePath &&
      state.draftTarget.side === side &&
      Number(state.draftTarget.lineNumber) === Number(lineNumber);

    let out = "";
    for (const c of list) {
      const ts = c.createdAt ? new Date(c.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
      out +=
        `<div class="csg-rev-comment-box" data-review-comment-id="${escHtml(c.id)}" data-resolved="${c.resolved ? "true" : "false"}">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
        `<span style="font-size:11px;font-weight:500;color:var(--foreground);">Line ${Number(c.lineNumber)} ${c.resolved ? "(Resolved)" : ""}<span style="margin-left:6px;font-weight:400;color:var(--muted-foreground);">${escHtml(ts)}</span></span>` +
        `<span style="display:inline-flex;align-items:center;gap:4px;">` +
        `<button type="button" class="csg-rev-icon-btn" data-comment-ask="${escHtml(c.id)}" title="Ask in Side Question">${SVG_ICONS.sideQuestion}<span>Ask</span></button>` +
        `<button type="button" class="csg-rev-icon-btn" data-comment-resolve="${escHtml(c.id)}">${c.resolved ? "Reopen" : "Resolve"}</button>` +
        `<button type="button" class="csg-rev-icon-btn" data-comment-delete="${escHtml(c.id)}">Delete</button>` +
        `</span></div>` +
        `<div style="font-size:12px;line-height:1.45;color:var(--foreground);white-space:pre-wrap;">${escHtml(c.text)}</div>` +
        `</div>`;
    }

    if (isDraftHere) {
      out +=
        `<div class="csg-rev-comment-box" data-review-comment-draft="1">` +
        `<div style="font-size:11px;color:var(--muted-foreground);">Comment on <span style="font-family:var(--font-mono);color:var(--foreground);">${escHtml(filePath)}:${Number(lineNumber)}</span></div>` +
        `<textarea class="csg-rev-comment-textarea" data-comment-draft-input="1" placeholder="Write a review comment... (Ctrl+Enter to add)">${escHtml(state.draftText)}</textarea>` +
        `<div style="display:flex;align-items:center;justify-content:flex-end;gap:6px;">` +
        `<button type="button" class="csg-rev-btn-secondary" data-comment-draft-cancel="1">Cancel</button>` +
        `<button type="button" class="csg-rev-btn-primary" data-comment-draft-submit="1">Add comment</button>` +
        `</div></div>`;
    }
    return out;
  };

  const renderUnifiedHunksHtml = (filePath, hunks) => {
    if (!hunks.length) {
      return `<div style="padding:14px 12px;font-family:var(--font-mono);font-size:11.5px;color:var(--muted-foreground);">No text diff hunks for this file.</div>`;
    }
    return hunks
      .map((h) => {
        const isActiveHunk = h.index === state.activeHunkIndex;
        const rowsHtml = h.rows
          .map((r) => {
            const cls =
              r.type === "add"
                ? "csg-rev-line-add"
                : r.type === "del"
                  ? "csg-rev-line-del"
                  : "csg-rev-line-ctx";
            const side = r.type === "del" ? "old" : "new";
            const lineNum = r.type === "del" ? r.oldLine : (r.newLine ?? r.oldLine);
            const canComment = lineNum !== null && lineNum !== undefined && r.type !== "meta";
            const btnHtml = canComment
              ? `<button type="button" class="csg-rev-line-add-comment" data-add-comment-file="${escHtml(filePath)}" data-add-comment-side="${side}" data-add-comment-line="${lineNum}" data-add-comment-text="${escHtml(r.text)}" aria-label="Add comment on line ${lineNum}" title="Add inline comment">${SVG_ICONS.plus}</button>`
              : `<span></span>`;
            const commentsHtml = canComment
              ? renderInlineCommentsHtml(filePath, side, lineNum) +
                (r.type === "ctx" && r.oldLine != null
                  ? renderInlineCommentsHtml(filePath, "old", r.oldLine)
                  : "")
              : "";
            return (
              `<div class="csg-rev-line ${cls}" data-diff-line="${lineNum ?? ""}">` +
              btnHtml +
              `<span class="csg-rev-ln" ${canComment ? `data-add-comment-file="${escHtml(filePath)}" data-add-comment-side="${side}" data-add-comment-line="${lineNum}" data-add-comment-text="${escHtml(r.text)}"` : ""}>${r.oldLine ?? ""}</span>` +
              `<span class="csg-rev-ln" ${canComment ? `data-add-comment-file="${escHtml(filePath)}" data-add-comment-side="${side}" data-add-comment-line="${lineNum}" data-add-comment-text="${escHtml(r.text)}"` : ""}>${r.newLine ?? ""}</span>` +
              `<span class="csg-rev-sign">${escHtml(r.sign)}</span>` +
              `<span class="csg-rev-code">${escHtml(r.text) || " "}</span>` +
              `</div>` +
              commentsHtml
            );
          })
          .join("");
        return (
          `<div data-diff-hunk="${h.index}">` +
          `<div class="csg-rev-hunk-head" data-diff-hunk-index="${h.index}" data-hunk-active="${isActiveHunk ? "true" : "false"}">` +
          `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(h.header)}</span>` +
          `<span style="flex-shrink:0;opacity:0.7;">Hunk ${h.index + 1}/${hunks.length}</span>` +
          `</div>` +
          rowsHtml +
          `</div>`
        );
      })
      .join("");
  };

  const renderSplitHunksHtml = (filePath, hunks) => {
    if (!hunks.length) {
      return `<div style="padding:14px 12px;font-family:var(--font-mono);font-size:11.5px;color:var(--muted-foreground);">No text diff hunks for this file.</div>`;
    }
    return hunks
      .map((h) => {
        const isActiveHunk = h.index === state.activeHunkIndex;
        const rowsHtml = h.splitRows
          .map(({ left, right }) => {
            const leftCls = !left ? "csg-rev-line-empty" : left.type === "del" ? "csg-rev-line-del" : "csg-rev-line-ctx";
            const rightCls = !right ? "csg-rev-line-empty" : right.type === "add" ? "csg-rev-line-add" : "csg-rev-line-ctx";
            const leftBtn = left && left.oldLine != null
              ? `<button type="button" class="csg-rev-line-add-comment" data-add-comment-file="${escHtml(filePath)}" data-add-comment-side="old" data-add-comment-line="${left.oldLine}" data-add-comment-text="${escHtml(left.text)}" aria-label="Add comment on old line ${left.oldLine}">${SVG_ICONS.plus}</button>`
              : `<span></span>`;
            const rightBtn = right && right.newLine != null
              ? `<button type="button" class="csg-rev-line-add-comment" data-add-comment-file="${escHtml(filePath)}" data-add-comment-side="new" data-add-comment-line="${right.newLine}" data-add-comment-text="${escHtml(right.text)}" aria-label="Add comment on new line ${right.newLine}">${SVG_ICONS.plus}</button>`
              : `<span></span>`;
            const leftComments = left && left.oldLine != null ? renderInlineCommentsHtml(filePath, "old", left.oldLine) : "";
            const rightComments = right && right.newLine != null ? renderInlineCommentsHtml(filePath, "new", right.newLine) : "";
            return (
              `<div class="csg-rev-split-row">` +
              `<div class="csg-rev-split-cell ${leftCls}">` +
              leftBtn +
              `<span class="csg-rev-ln" ${left && left.oldLine != null ? `data-add-comment-file="${escHtml(filePath)}" data-add-comment-side="old" data-add-comment-line="${left.oldLine}" data-add-comment-text="${escHtml(left.text)}"` : ""}>${left && left.oldLine != null ? left.oldLine : ""}</span>` +
              `<span class="csg-rev-sign">${left ? escHtml(left.sign) : ""}</span>` +
              `<span class="csg-rev-code">${left ? escHtml(left.text) || " " : " "}</span>` +
              `</div>` +
              `<div class="csg-rev-split-cell ${rightCls}">` +
              rightBtn +
              `<span class="csg-rev-ln" ${right && right.newLine != null ? `data-add-comment-file="${escHtml(filePath)}" data-add-comment-side="new" data-add-comment-line="${right.newLine}" data-add-comment-text="${escHtml(right.text)}"` : ""}>${right && right.newLine != null ? right.newLine : ""}</span>` +
              `<span class="csg-rev-sign">${right ? escHtml(right.sign) : ""}</span>` +
              `<span class="csg-rev-code">${right ? escHtml(right.text) || " " : " "}</span>` +
              `</div></div>` +
              leftComments +
              rightComments
            );
          })
          .join("");
        return (
          `<div data-diff-hunk="${h.index}">` +
          `<div class="csg-rev-hunk-head" data-diff-hunk-index="${h.index}" data-hunk-active="${isActiveHunk ? "true" : "false"}">` +
          `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(h.header)}</span>` +
          `<span style="flex-shrink:0;opacity:0.7;">Hunk ${h.index + 1}/${hunks.length}</span>` +
          `</div>` +
          rowsHtml +
          `</div>`
        );
      })
      .join("");
  };

  const renderFileRowHtml = (f) => {
    const fp = String(f.path || f.file || "");
    const isActive = fp === state.activeFile;
    const { base, dir } = splitPathParts(fp);
    const add = Number(f.additions ?? f.added ?? 0);
    const del = Number(f.deletions ?? f.removed ?? 0);
    const st = statusBadgeInfo(f.status);
    const cCount = getCommentCountForFile(fp);
    return (
      `<button type="button" class="csg-rev-file-row" data-diff-jump="${escHtml(fp)}" data-aux-review-file="${escHtml(fp)}" data-active="${isActive ? "true" : "false"}" title="${escHtml(fp)}">` +
      SVG_ICONS.file +
      `<span style="min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">` +
      `${escHtml(base)}` +
      (dir ? `<span style="margin-left:6px;font-size:11px;color:var(--muted-foreground);">${escHtml(dir)}</span>` : "") +
      `</span>` +
      (cCount > 0 ? `<span style="display:inline-flex;align-items:center;gap:2px;padding:0 5px;height:16px;border-radius:9999px;background:var(--secondary);color:var(--foreground);font-size:10px;font-variant-numeric:tabular-nums;">${SVG_ICONS.comment}${cCount}</span>` : "") +
      `<span style="display:inline-flex;align-items:center;gap:4px;font-family:var(--font-mono);font-size:11px;font-variant-numeric:tabular-nums;flex-shrink:0;">` +
      (add ? `<span style="color:var(--success,#7aae66);">+${add}</span>` : "") +
      (del ? `<span style="color:var(--error,#de5555);">-${del}</span>` : "") +
      `</span>` +
      `<span style="width:14px;text-align:center;font-family:var(--font-mono);font-size:11px;font-weight:700;flex-shrink:0;color:${st.color};">${st.ch}</span>` +
      `</button>`
    );
  };

  const renderGroupHtml = (groupKey, title, items) => {
    const collapsed = Boolean(state.collapsedGroups[groupKey]);
    return (
      `<div style="display:flex;flex-direction:column;gap:2px;">` +
      `<button type="button" data-review-group-toggle="${escHtml(groupKey)}" style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:2px 6px;border:0;background:transparent;color:var(--muted-foreground);font-size:11px;font-weight:500;cursor:pointer;">` +
      `<span style="display:inline-flex;align-items:center;gap:4px;">${collapsed ? SVG_ICONS.chevronRight : SVG_ICONS.chevronDown}<span>${escHtml(title)}</span></span>` +
      `<span style="font-variant-numeric:tabular-nums;">${items.length}</span>` +
      `</button>` +
      (collapsed ? "" : items.map(renderFileRowHtml).join("")) +
      `</div>`
    );
  };

  const fetchSingleFileHunks = async (fp) => {
    if (!fp || typeof fetch !== "function") return;
    state.loadingFileHunks = fp;
    paint();
    abortInFlight();
    const epoch = fetchEpoch;
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    activeAbort = ctrl;
    const qs = new URLSearchParams();
    if (conversationId) qs.set("id", conversationId);
    qs.set("file", fp);
    const urls = Array.from(new Set([`/api/diff?${qs.toString()}`, ...(remoteBase ? [`${remoteBase}/api/diff?${qs.toString()}`] : [])]));
    for (const u of urls) {
      try {
        const r = await fetch(u, ctrl ? { credentials: "include", cache: "no-store", signal: ctrl.signal } : { credentials: "include", cache: "no-store" });
        if (!r || !r.ok) continue;
        const data = await r.json().catch(() => null);
        if (isDestroyed || epoch !== fetchEpoch) return;
        const matched = Array.isArray(data?.files)
          ? data.files.find((x) => String(x.path || x.file || "") === fp) || data.files[0]
          : null;
        const hunksVal = matched?.hunks ?? matched?.patch ?? matched?.diff ?? data?.diff ?? data?.patch ?? "";
        hunksCache.set(fp, hunksVal);
        break;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    if (!isDestroyed && epoch === fetchEpoch) {
      state.loadingFileHunks = "";
      paint();
    }
  };

  const selectFile = (fp) => {
    state.activeFile = fp;
    state.activeHunkIndex = 0;
    state.draftTarget = null;
    state.draftText = "";
    dispatchReviewDiffJs2Wasm(J2W_REVIEW_DIFF_NODE.fileSelect, J2W_EV_CLICK, { file: fp, conversationId });
    const fObj = getActiveFileObj();
    if (fObj && normalizeHunkLines(fObj).length === 0 && !hunksCache.has(fp)) {
      fetchSingleFileHunks(fp);
    } else {
      paint();
    }
  };

  const loadAllDiffs = async () => {
    state.loading = true;
    state.error = "";
    paint();
    abortInFlight();
    const epoch = fetchEpoch;
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    activeAbort = ctrl;

    let loaded = null;
    if (typeof fetch === "function") {
      const qs = new URLSearchParams();
      if (conversationId) qs.set("id", conversationId);
      const suffix = qs.toString() ? `?${qs.toString()}` : "";
      const urls = Array.from(new Set([`/api/diff${suffix}`, ...(remoteBase ? [`${remoteBase}/api/diff${suffix}`] : [])]));
      for (const u of urls) {
        try {
          const r = await fetch(u, ctrl ? { credentials: "include", cache: "no-store", signal: ctrl.signal } : { credentials: "include", cache: "no-store" });
          if (!r) continue;
          if (r.status === 404) {
            loaded = { file_count: 0, total_additions: 0, total_deletions: 0, files: [] };
            break;
          }
          if (!r.ok) continue;
          const j = await r.json().catch(() => null);
          if (j && typeof j === "object") {
            loaded = j;
            state.sourceLabel = "live";
            break;
          }
        } catch (err) {
          if (err && err.name === "AbortError") return;
        }
      }
    }

    if (!loaded || (!Array.isArray(loaded.files) || loaded.files.length === 0)) {
      const vfsDiff = await loadDiffFromDuskVfs();
      if (vfsDiff && vfsDiff.files.length > 0) {
        loaded = vfsDiff;
        state.sourceLabel = "dusk-vfs";
      }
    }

    if (isDestroyed || epoch !== fetchEpoch) return;
    state.loading = false;
    state.diff = loaded || { file_count: 0, total_additions: 0, total_deletions: 0, files: [] };
    const files = getFiles();
    if (files.length > 0 && (!state.activeFile || !files.some((x) => String(x.path || x.file || "") === state.activeFile))) {
      state.activeFile = String(files[0].path || files[0].file || "");
    }
    state.activeHunkIndex = 0;
    paint();
    const cur = getActiveFileObj();
    if (cur && normalizeHunkLines(cur).length === 0 && !hunksCache.has(state.activeFile)) {
      fetchSingleFileHunks(state.activeFile);
    }
  };

  const paint = () => {
    if (isDestroyed) return;
    const files = getFiles();
    const filteredFiles = getFilteredFiles();
    const activeFileObj = getActiveFileObj();
    const hunks = getActiveFileHunks();
    if (state.activeHunkIndex >= hunks.length) state.activeHunkIndex = 0;

    const totalAdd = Number(state.diff?.total_additions ?? state.diff?.added ?? files.reduce((a, f) => a + Number(f.additions ?? f.added ?? 0), 0));
    const totalDel = Number(state.diff?.total_deletions ?? state.diff?.removed ?? files.reduce((a, f) => a + Number(f.deletions ?? f.removed ?? 0), 0));
    const unresolvedCount = state.comments.filter((c) => !c.resolved).length;

    const statusSummary = state.loading
      ? "Loading..."
      : `${files.length} changed` +
        (totalAdd || totalDel
          ? ` <span style="color:var(--success,#7aae66);">+${totalAdd}</span> <span style="color:var(--error,#de5555);">-${totalDel}</span>`
          : "");

    const stagedFiles = filteredFiles.filter((f) => f && (f.staged === true || String(f.group || "").toLowerCase() === "staged"));
    const unstagedFiles = filteredFiles.filter((f) => !(f && (f.staged === true || String(f.group || "").toLowerCase() === "staged")));
    const treeSections = [];
    if (stagedFiles.length > 0) treeSections.push(renderGroupHtml("staged", "Staged Changes", stagedFiles));
    if (unstagedFiles.length > 0) treeSections.push(renderGroupHtml("changes", "Changes", unstagedFiles));

    let diffBodyHtml = "";
    if (state.loading) {
      diffBodyHtml = `<div data-testid="review-changes-loading" style="padding:24px 12px;text-align:center;color:var(--muted-foreground);">Loading uncommitted changes...</div>`;
    } else if (!activeFileObj) {
      diffBodyHtml = `<div style="padding:28px 16px;text-align:center;color:var(--muted-foreground);">No uncommitted changes in workspace.</div>`;
    } else {
      const fp = String(activeFileObj.path || activeFileObj.file || "");
      const add = Number(activeFileObj.additions ?? activeFileObj.added ?? 0);
      const del = Number(activeFileObj.deletions ?? activeFileObj.removed ?? 0);
      const st = statusBadgeInfo(activeFileObj.status);
      const inner =
        state.loadingFileHunks === fp
          ? `<div style="padding:14px 12px;font-family:var(--font-mono);color:var(--muted-foreground);">Loading diff hunks...</div>`
          : state.viewMode === "split"
            ? renderSplitHunksHtml(fp, hunks)
            : renderUnifiedHunksHtml(fp, hunks);
      diffBodyHtml =
        `<section data-diff-file="${escHtml(fp)}" class="csg-rev-diff-card">` +
        `<div class="csg-rev-diff-card-head">` +
        `<span style="min-width:0;flex:1 1 auto;font-family:var(--font-mono);font-size:11.5px;color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escHtml(fp)}">${escHtml(fp)}</span>` +
        `<span style="display:inline-flex;align-items:center;gap:8px;flex-shrink:0;font-family:var(--font-mono);font-size:11px;font-variant-numeric:tabular-nums;">` +
        `<span style="color:var(--success,#7aae66);">+${add}</span>` +
        `<span style="color:var(--error,#de5555);">-${del}</span>` +
        `<span style="font-weight:700;color:${st.color};">${st.ch}</span>` +
        `<button type="button" class="csg-rev-btn-secondary" data-aux-diff-open="${escHtml(fp)}">Open</button>` +
        `</span></div>` +
        `<div style="overflow-x:auto;">${inner}</div>` +
        `</section>`;
    }

    containerEl.innerHTML =
      `<div data-testid="aux-pane-review" class="csg-rev-root">` +
      `<div class="csg-rev-header">` +
      `<div style="display:flex;align-items:center;gap:8px;min-width:0;">` +
      `<span style="font-weight:500;font-size:13px;color:var(--foreground);">Uncommitted</span>` +
      `<span style="font-size:11px;color:var(--muted-foreground);font-variant-numeric:tabular-nums;" data-aux-status>${statusSummary}</span>` +
      `</div>` +
      `<div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">` +
      (unresolvedCount > 0
        ? `<button type="button" class="csg-rev-btn-secondary" data-review-send-comments="1" title="Insert all unresolved inline comments into chat">Send ${unresolvedCount} comment${unresolvedCount === 1 ? "" : "s"}</button>`
        : "") +
      `<button type="button" class="csg-rev-icon-btn" data-aux-review-refresh="1" aria-label="Refresh changes" title="Refresh changes">${SVG_ICONS.refresh}</button>` +
      (showCloseButton
        ? `<button type="button" class="csg-rev-icon-btn" data-review-close="true" data-aux-pane-close="1" aria-label="Close Review" title="Close Review">${SVG_ICONS.close}</button>`
        : "") +
      `</div></div>` +
      `<div class="csg-rev-toolbar">` +
      `<div style="display:flex;align-items:center;gap:6px;">` +
      `<div class="csg-rev-seg" role="group" aria-label="Diff view mode">` +
      `<button type="button" class="csg-rev-seg-btn" data-diff-view-toggle="1" data-diff-view-mode="unified" aria-pressed="${state.viewMode === "unified" ? "true" : "false"}">Unified</button>` +
      `<button type="button" class="csg-rev-seg-btn" data-diff-view-toggle="1" data-diff-view-mode="split" data-action="editor.diff.toggle_split" aria-pressed="${state.viewMode === "split" ? "true" : "false"}">Split</button>` +
      `</div>` +
      `<div style="display:inline-flex;align-items:center;gap:2px;" role="group" aria-label="Hunk navigation">` +
      `<button type="button" class="csg-rev-icon-btn" data-diff-hunk-prev="1" title="Previous hunk ([)" aria-label="Previous hunk" ${hunks.length < 2 ? "disabled" : ""}>${SVG_ICONS.chevronUp}</button>` +
      `<span data-diff-hunk-counter="1" style="font-size:11px;color:var(--muted-foreground);font-variant-numeric:tabular-nums;padding:0 3px;">${hunks.length ? `${state.activeHunkIndex + 1}/${hunks.length}` : "0/0"}</span>` +
      `<button type="button" class="csg-rev-icon-btn" data-diff-hunk-next="1" title="Next hunk (])" aria-label="Next hunk" ${hunks.length < 2 ? "disabled" : ""}>${SVG_ICONS.chevronDown}</button>` +
      `</div></div>` +
      `<div class="csg-rev-filter-wrap">` +
      SVG_ICONS.search +
      `<input type="text" class="csg-rev-filter-input" data-diff-filter="1" placeholder="Filter files..." value="${escHtml(state.filterQuery)}" aria-label="Filter changed files" />` +
      `</div></div>` +
      (files.length > 0
        ? `<div class="csg-rev-tree" data-aux-review-tree>${treeSections.length ? treeSections.join("") : `<div style="padding:6px 8px;color:var(--muted-foreground);font-size:11px;">No files matching "${escHtml(state.filterQuery)}".</div>`}</div>`
        : "") +
      `<div class="csg-rev-diff-scroll" data-aux-review-diff>${diffBodyHtml}</div>` +
      `</div>`;

    /* Bind toolbar and interactive controls */
    containerEl.querySelector('[data-aux-review-refresh="1"]')?.addEventListener("click", () => {
      hunksCache.clear();
      loadAllDiffs();
    });

    containerEl.querySelector('[data-review-close="true"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (typeof options.onClose === "function") options.onClose();
    });

    containerEl.querySelector('[data-review-send-comments="1"]')?.addEventListener("click", () => {
      sendCommentsToChat();
    });

    containerEl.querySelectorAll("[data-diff-view-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.getAttribute("data-diff-view-mode") === "split" ? "split" : "unified";
        if (state.viewMode !== mode) {
          state.viewMode = mode;
          saveDiffMode(mode);
          dispatchReviewDiffJs2Wasm(J2W_REVIEW_DIFF_NODE.viewToggle, J2W_EV_CLICK, { mode, conversationId });
          paint();
        }
      });
    });

    containerEl.querySelector('[data-diff-hunk-prev="1"]')?.addEventListener("click", () => stepHunk(-1));
    containerEl.querySelector('[data-diff-hunk-next="1"]')?.addEventListener("click", () => stepHunk(1));

    const filterInput = containerEl.querySelector('[data-diff-filter="1"]');
    if (filterInput) {
      filterInput.addEventListener("input", () => {
        state.filterQuery = String(filterInput.value || "");
        dispatchReviewDiffJs2Wasm(J2W_REVIEW_DIFF_NODE.filterChange, J2W_EV_INPUT, {
          length: state.filterQuery.length,
          conversationId
        });
        paint();
        const refocused = containerEl.querySelector('[data-diff-filter="1"]');
        if (refocused) {
          refocused.focus();
          try {
            refocused.setSelectionRange(refocused.value.length, refocused.value.length);
          } catch {}
        }
      });
    }

    containerEl.querySelectorAll("[data-review-group-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-review-group-toggle") || "";
        if (!key) return;
        state.collapsedGroups[key] = !state.collapsedGroups[key];
        paint();
      });
    });

    containerEl.querySelectorAll("[data-diff-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const fp = btn.getAttribute("data-diff-jump") || "";
        if (fp) selectFile(fp);
      });
    });

    containerEl.querySelectorAll("[data-aux-diff-open]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const fp = btn.getAttribute("data-aux-diff-open") || "";
        if (!fp) return;
        if (typeof options.onOpenFile === "function") {
          options.onOpenFile(fp);
        } else if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("csg:open-file", { detail: { path: fp } }));
        }
      });
    });

    containerEl.querySelectorAll("[data-add-comment-line]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const file = el.getAttribute("data-add-comment-file") || state.activeFile;
        const side = el.getAttribute("data-add-comment-side") || "new";
        const lineNumber = Number(el.getAttribute("data-add-comment-line") || 0);
        const lineText = el.getAttribute("data-add-comment-text") || "";
        if (!lineNumber) return;
        state.draftTarget = { file, side, lineNumber, lineText };
        state.draftText = "";
        paint();
        containerEl.querySelector('[data-comment-draft-input="1"]')?.focus();
      });
    });

    const draftInput = containerEl.querySelector('[data-comment-draft-input="1"]');
    const submitDraft = () => {
      if (!state.draftTarget) return;
      const body = String(draftInput ? draftInput.value : state.draftText).trim();
      if (!body) return;
      const newComment = {
        id: `rc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file: state.draftTarget.file,
        side: state.draftTarget.side,
        lineNumber: state.draftTarget.lineNumber,
        lineText: state.draftTarget.lineText,
        text: body,
        resolved: false,
        createdAt: Date.now()
      };
      state.comments.push(newComment);
      saveReviewComments(conversationId, state.comments);
      dispatchReviewDiffJs2Wasm(J2W_REVIEW_DIFF_NODE.inlineComment, J2W_EV_CLICK, {
        file: newComment.file,
        lineNumber: newComment.lineNumber
      });
      state.draftTarget = null;
      state.draftText = "";
      paint();
    };

    if (draftInput) {
      draftInput.addEventListener("input", () => {
        state.draftText = draftInput.value;
      });
      draftInput.addEventListener("keydown", (ev) => {
        if ((ev.ctrlKey || ev.metaKey) && ev.key === "Enter") {
          ev.preventDefault();
          submitDraft();
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          state.draftTarget = null;
          state.draftText = "";
          paint();
        }
      });
    }

    containerEl.querySelector('[data-comment-draft-submit="1"]')?.addEventListener("click", submitDraft);
    containerEl.querySelector('[data-comment-draft-cancel="1"]')?.addEventListener("click", () => {
      state.draftTarget = null;
      state.draftText = "";
      paint();
    });

    containerEl.querySelectorAll("[data-comment-resolve]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-comment-resolve");
        const c = state.comments.find((x) => x.id === id);
        if (!c) return;
        c.resolved = !c.resolved;
        saveReviewComments(conversationId, state.comments);
        paint();
      });
    });

    containerEl.querySelectorAll("[data-comment-delete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-comment-delete");
        state.comments = state.comments.filter((x) => x.id !== id);
        saveReviewComments(conversationId, state.comments);
        paint();
      });
    });

    containerEl.querySelectorAll("[data-comment-ask]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-comment-ask");
        const c = state.comments.find((x) => x.id === id);
        if (c) askCommentInSideQuestion(c);
      });
    });
  };

  const keyHandler = (ev) => {
    if (isDestroyed) return;
    if (!containerEl.contains(document.activeElement)) return;
    const tag = (document.activeElement?.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (ev.key === "]") {
      ev.preventDefault();
      stepHunk(1);
    } else if (ev.key === "[") {
      ev.preventDefault();
      stepHunk(-1);
    }
  };
  document.addEventListener("keydown", keyHandler);

  if (state.diff && Array.isArray(state.diff.files)) {
    state.loading = false;
    if (!state.activeFile && state.diff.files.length > 0) {
      state.activeFile = String(state.diff.files[0].path || state.diff.files[0].file || "");
    }
    paint();
  } else {
    loadAllDiffs();
  }

  return {
    destroy() {
      isDestroyed = true;
      abortInFlight();
      document.removeEventListener("keydown", keyHandler);
    },
    refresh: loadAllDiffs,
    setViewMode(mode) {
      if (mode === "split" || mode === "unified") {
        state.viewMode = mode;
        saveDiffMode(mode);
        paint();
      }
    },
    selectFile,
    stepHunk,
    getState: () => ({
      viewMode: state.viewMode,
      activeFile: state.activeFile,
      activeHunkIndex: state.activeHunkIndex,
      fileCount: getFiles().length,
      commentCount: state.comments.length
    })
  };
}

let activeModalEl = null;
let activeKeyHandler = null;
let activeModalHandle = null;

export function closeReviewDiffView() {
  if (activeModalHandle && typeof activeModalHandle.destroy === "function") {
    activeModalHandle.destroy();
  }
  activeModalHandle = null;
  if (activeModalEl && activeModalEl.parentNode) {
    activeModalEl.parentNode.removeChild(activeModalEl);
  }
  activeModalEl = null;
  if (activeKeyHandler && typeof document !== "undefined") {
    document.removeEventListener("keydown", activeKeyHandler);
    activeKeyHandler = null;
  }
}

export function openReviewDiffView(options = {}) {
  if (typeof document === "undefined") return null;
  closeReviewDiffView();

  const overlay = document.createElement("div");
  overlay.setAttribute("data-review-diff-overlay", "true");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Review Changes");
  overlay.className = "fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4";

  const frame = document.createElement("div");
  frame.className = "flex flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl w-[calc(100vw-48px)] max-w-[1152px] h-[85vh]";
  overlay.appendChild(frame);
  document.body.appendChild(overlay);
  activeModalEl = overlay;

  activeModalHandle = mountReviewDiffPane(frame, {
    ...options,
    showCloseButton: true,
    onClose: closeReviewDiffView
  });

  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay) closeReviewDiffView();
  });

  activeKeyHandler = (ev) => {
    if (ev.key === "Escape") closeReviewDiffView();
  };
  document.addEventListener("keydown", activeKeyHandler);

  return { close: closeReviewDiffView, el: overlay, handle: activeModalHandle };
}

if (typeof window !== "undefined") {
  window.CSGReviewDiffView = Object.freeze({
    mount: mountReviewDiffPane,
    open: openReviewDiffView,
    close: closeReviewDiffView,
    parseDiffHunks,
    parseRawGitDiff,
    renderReviewChangesHtml,
    renderUnifiedDiffHtml
  });

  if (!window.__csgReviewDiffListenerBound && typeof window.addEventListener === "function") {
    window.__csgReviewDiffListenerBound = true;
    window.addEventListener("csg:open-review-diff", (ev) => {
      if (ev?.defaultPrevented) return;
      const detail = ev?.detail || {};
      /* When docked Right Side Pane (#csg-slot-aux) is present, shell_hydrate owns csg:open-review-diff unless modal is explicit */
      if (!detail.modal && typeof document !== "undefined" && document.getElementById("csg-slot-aux")) {
        return;
      }
      openReviewDiffView({
        conversationId: detail.conversation_id || detail.conversationId || "",
        file: detail.file || "",
        diff: detail.diff || null,
        remoteBase: resolveDiffApiBase(detail.remoteBase)
      });
    });
  }
}
