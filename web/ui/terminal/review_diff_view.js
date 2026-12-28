/*
 * Verbatim Review Changes diff viewer ported from Antigravity 2.43.1
 * (parity/reverse/bundles/main.js:18940-18960: NOd / MOd / IOd / FOd).
 *
 * Opens when clicking:
 *   - Overview -> Review (overview-panel-row-review)
 *   - Changed files card "Review" (changed-files-card-review)
 *   - Any changed file row (changed-files-card-file)
 *   - Or dispatching window event "csg:open-review-diff" with
 *     { conversation_id, conversationId, file, remoteBase }
 *
 * Populated strictly from live GET /api/diff?id=<cid> (&file=<path> on jump).
 * Zero fabricated diffs, plain ASCII only, zero npm packages.
 */

const SVG_CLOSE = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';
const SVG_FILE = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-70"><path d="M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"></path></svg>';

const J2W_REVIEW_DIFF_NODE = Object.freeze({
  fileSelect: 401,
  viewToggle: 402,
  filterChange: 403
});
const J2W_EV_CLICK = 1 << 1;
const J2W_EV_INPUT = 1 << 2;

function dispatchReviewDiffJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function statusMeta(status) {
  const s = String(status || "M").trim().toUpperCase();
  if (s === "UNTRACKED" || s === "?" || s === "U") {
    return { ch: "U", cls: "text-green-500 font-bold" };
  }
  if (s.startsWith("A") || s === "ADDED") {
    return { ch: "A", cls: "text-green-500 font-bold" };
  }
  if (s.startsWith("D") || s === "DELETED") {
    return { ch: "D", cls: "text-red-500 font-bold" };
  }
  if (s.startsWith("R") || s === "RENAMED") {
    return { ch: "R", cls: "text-blue-500 font-bold" };
  }
  if (s.startsWith("C") || s === "COPIED") {
    return { ch: "C", cls: "text-blue-500 font-bold" };
  }
  return { ch: "M", cls: "text-yellow-500 font-bold" };
}

function normalizeHunkLines(file) {
  const raw = file.hunks ?? file.diff ?? file.patch ?? "";
  if (typeof raw === "string") {
    return raw ? raw.split(/\r?\n/) : [];
  }
  if (Array.isArray(raw)) {
    const out = [];
    for (const h of raw) {
      if (typeof h === "string") {
        out.push(...h.split(/\r?\n/));
      } else if (h && typeof h === "object") {
        if (h.header) out.push(String(h.header));
        if (Array.isArray(h.lines)) {
          for (const ln of h.lines) {
            if (typeof ln === "string") out.push(ln);
            else if (ln && typeof ln === "object") {
              const pfx = ln.type === "add" ? "+" : ln.type === "del" ? "-" : " ";
              out.push(pfx + String(ln.text ?? ln.content ?? ""));
            }
          }
        } else if (typeof h.content === "string") {
          out.push(...h.content.split(/\r?\n/));
        }
      }
    }
    return out;
  }
  return [];
}

export function renderUnifiedDiffHtml(file) {
  const lines = normalizeHunkLines(file);
  if (!lines.length) {
    return '<div class="px-3 py-2 text-xs text-muted-foreground font-mono">No diff hunks available for this file.</div>';
  }
  return lines
    .map((line) => {
      const safe = escapeHtml(line);
      if (line.startsWith("@@")) {
        return `<div class="px-3 py-0.5 bg-secondary/50 text-muted-foreground font-mono text-xs whitespace-pre overflow-x-auto">${safe}</div>`;
      }
      if (line.startsWith("+") && !line.startsWith("+++")) {
        return `<div class="px-3 text-foreground font-mono text-xs leading-5 whitespace-pre overflow-x-auto" style="background:var(--diffEditor-insertedLineBackground, var(--editor-diff-inserted-line-background, rgba(46,160,67,0.16)))">${safe}</div>`;
      }
      if (line.startsWith("-") && !line.startsWith("---")) {
        return `<div class="px-3 text-foreground font-mono text-xs leading-5 whitespace-pre overflow-x-auto" style="background:var(--diffEditor-removedLineBackground, var(--editor-diff-removed-line-background, rgba(248,81,73,0.16)))">${safe}</div>`;
      }
      if (line.startsWith("diff --git") || line.startsWith("index ") || line.startsWith("---") || line.startsWith("+++")) {
        return `<div class="px-3 text-muted-foreground font-mono text-xs leading-5 whitespace-pre overflow-x-auto opacity-75">${safe}</div>`;
      }
      return `<div class="px-3 text-secondary-foreground font-mono text-xs leading-5 whitespace-pre overflow-x-auto">${safe || " "}</div>`;
    })
    .join("");
}

export function renderReviewChangesHtml({ loading = false, error = "", diff = null, activeFile = "" } = {}) {
  if (loading) {
    return (
      '<div data-testid="review-changes-loading" class="flex items-center justify-center h-full w-full bg-background text-sm text-muted-foreground">' +
      '<span>Loading review changes...</span></div>'
    );
  }

  const files = Array.isArray(diff?.files) ? diff.files : [];
  const fileCount = Number(diff?.file_count ?? files.length);
  const totalAdd = Number(diff?.total_additions ?? 0);
  const totalDel = Number(diff?.total_deletions ?? 0);

  const sidebarRows = files.length
    ? files
        .map((f) => {
          const p = String(f.path || "");
          const isActive = activeFile && p === activeFile;
          const add = Number(f.additions || 0);
          const del = Number(f.deletions || 0);
          const st = statusMeta(f.status);
          const base = p.split("/").pop() || p;
          const dir = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
          return (
            `<button type="button" data-testid="changed-file-row" data-diff-jump="${escapeHtml(p)}" title="${escapeHtml(p)}" class="csg-review-file-row flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-border/80 py-1.5 px-2 select-none cursor-pointer ${isActive ? "bg-secondary text-foreground" : "bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground"}">` +
            SVG_FILE +
            `<span class="min-w-0 flex-1 truncate text-sm">${escapeHtml(base)}${dir ? `<span class="ml-1.5 text-xs text-muted-foreground">${escapeHtml(dir)}</span>` : ""}</span>` +
            `<span class="inline-flex items-center gap-1 text-xs font-mono tabular-nums shrink-0">${add ? `<span class="text-green-500">+${add}</span>` : ""}${del ? `<span class="text-red-500">-${del}</span>` : ""}</span>` +
            `<span class="w-4 text-center text-xs font-medium shrink-0 ${st.cls}">${st.ch}</span>` +
            "</button>"
          );
        })
        .join("")
    : '<div class="text-muted-foreground text-sm px-2">No changed files</div>';

  const mainCards = error
    ? `<div class="flex flex-col gap-1 p-3 text-secondary-foreground rounded-md border border-border select-text break-words"><span class="font-medium text-foreground">Failed to load diff</span><span class="text-sm font-mono">${escapeHtml(error)}</span></div>`
    : files.length
      ? files
          .map((f) => {
            const p = String(f.path || "");
            const add = Number(f.additions || 0);
            const del = Number(f.deletions || 0);
            const st = statusMeta(f.status);
            return (
              `<section data-diff-file="${escapeHtml(p)}" class="mb-3 overflow-hidden rounded-lg border border-border bg-card">` +
              '<div class="flex items-center justify-between gap-2 border-b border-border bg-secondary/40 px-3 py-1.5">' +
              `<div class="flex items-center gap-2 min-w-0">${SVG_FILE}<span class="font-mono text-sm text-foreground truncate">${escapeHtml(p)}</span></div>` +
              `<div class="flex items-center gap-2 shrink-0 text-xs font-mono tabular-nums"><span class="text-green-500">+${add}</span><span class="text-red-500">-${del}</span><span class="font-medium ${st.cls}">${st.ch}</span></div>` +
              "</div>" +
              `<div class="py-1 overflow-x-auto">${renderUnifiedDiffHtml(f)}</div>` +
              "</section>"
            );
          })
          .join("")
      : '<div class="flex items-center justify-center h-full text-sm text-muted-foreground">No changes to review</div>';

  return (
    '<div class="flex flex-col h-full w-full bg-background text-foreground overflow-hidden">' +
    '<div class="flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 h-10 select-none">' +
    '<div class="flex items-center gap-2 min-w-0">' +
    '<span class="text-sm font-medium text-foreground truncate">Review Changes</span>' +
    `<span class="text-[10px] bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 leading-none">${fileCount}</span>` +
    (totalAdd || totalDel
      ? `<span class="inline-flex items-center gap-1 tabular-nums text-xs font-mono"><span class="text-green-500">+${totalAdd}</span><span class="text-red-500">-${totalDel}</span></span>`
      : "") +
    "</div>" +
    `<button type="button" data-review-close="true" aria-label="Close Review Changes" class="flex items-center justify-center h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer transition-colors">${SVG_CLOSE}</button>` +
    "</div>" +
    '<div class="flex flex-1 min-h-0 w-full overflow-hidden">' +
    `<div data-review-main-scroll="true" tabindex="-1" class="h-full overflow-y-auto outline-none flex-1 min-w-0 bg-background p-3">${mainCards}</div>` +
    '<aside class="w-72 max-w-[40%] shrink-0 border-l border-border flex flex-col gap-3 overflow-y-auto h-full bg-background py-2">' +
    '<div data-testid="review-changes-section-agentEdits" class="w-full flex flex-col gap-2">' +
    '<div class="flex w-full items-center justify-between gap-1.5 select-none pl-4 pr-3">' +
    '<div class="flex items-center gap-1.5 min-w-0">' +
    '<span class="text-sm text-muted-foreground">Changed Files</span>' +
    `<span class="text-[10px] bg-muted text-muted-foreground rounded-full px-1.5 py-0.5 leading-none">${fileCount}</span>` +
    "</div></div>" +
    `<div class="px-2 flex flex-col gap-px">${sidebarRows}</div>` +
    "</div></aside>" +
    "</div></div>"
  );
}

let activeModalEl = null;
let activeKeyHandler = null;

export function closeReviewDiffView() {
  if (activeModalEl && activeModalEl.parentNode) {
    activeModalEl.parentNode.removeChild(activeModalEl);
  }
  activeModalEl = null;
  if (activeKeyHandler && typeof document !== "undefined") {
    document.removeEventListener("keydown", activeKeyHandler);
    activeKeyHandler = null;
  }
}

function resolveDiffApiBase(overrideBase) {
  if (typeof overrideBase === "string" && overrideBase.length > 0) {
    return overrideBase.replace(/\/+$/, "");
  }
  const winBase = typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string"
    ? window.__CSG_API_BASE__.trim()
    : "";
  if (winBase) return winBase.replace(/\/+$/, "");
  const host = typeof location !== "undefined" && typeof location.hostname === "string"
    ? location.hostname
    : "";
  return host === "cantseegravity.int.eli.gift" ? "https://cantseegravity.env.int.eli.gift" : "";
}

export function openReviewDiffView(options = {}) {
  if (typeof document === "undefined") return null;
  closeReviewDiffView();

  const remoteBase = resolveDiffApiBase(options.remoteBase);
  const conversationId = options.conversationId || options.conversation_id || "";
  const state = {
    loading: !(options.diff && Array.isArray(options.diff.files)),
    error: "",
    diff: options.diff || null,
    activeFile: options.file || ""
  };
  let isClosed = false;
  let fetchEpoch = 0;
  let activeAbort = null;
  const abortInFlight = () => {
    fetchEpoch++;
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
  };
  const closeThisModal = () => {
    isClosed = true;
    abortInFlight();
    closeReviewDiffView();
  };
  const isStale = (epoch) => isClosed || epoch !== fetchEpoch || activeModalEl !== overlay;

  const overlay = document.createElement("div");
  overlay.setAttribute("data-review-diff-overlay", "true");
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-label", "Review Changes");
  overlay.className = "fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4";

  const frame = document.createElement("div");
  frame.className = "csg-review-diff-frame flex flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl w-[calc(100vw-48px)] max-w-[1152px] h-[85vh]";
  overlay.appendChild(frame);
  document.body.appendChild(overlay);
  activeModalEl = overlay;

  const scrollToFile = (filePath) => {
    if (!filePath) return;
    const esc = typeof CSS !== "undefined" && typeof CSS.escape === "function"
      ? CSS.escape(filePath)
      : filePath.replace(/["\\]/g, "\\$&");
    const target = frame.querySelector(`[data-diff-file="${esc}"]`);
    if (target && typeof target.scrollIntoView === "function") {
      target.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  };

  const paint = () => {
    frame.innerHTML = renderReviewChangesHtml(state);
    const closeBtn = frame.querySelector('[data-review-close="true"]');
    if (closeBtn) closeBtn.addEventListener("click", closeThisModal);
    for (const row of frame.querySelectorAll('[data-diff-jump]')) {
      row.addEventListener("click", () => {
        const targetFile = row.getAttribute("data-diff-jump") || "";
        state.activeFile = targetFile;
        dispatchReviewDiffJs2Wasm(J2W_REVIEW_DIFF_NODE.fileSelect, J2W_EV_CLICK, {
          file: targetFile,
          conversationId
        });
        const found = (state.diff?.files || []).find((f) => f.path === targetFile);
        paint();
        if (found && normalizeHunkLines(found).length > 0) {
          scrollToFile(targetFile);
        } else if (targetFile && typeof fetch === "function") {
          abortInFlight();
          const epoch = fetchEpoch;
          const ctrl = typeof AbortController === "function" ? new AbortController() : null;
          activeAbort = ctrl;
          const qs = new URLSearchParams();
          if (conversationId) qs.set("id", conversationId);
          qs.set("file", targetFile);
          fetch(`${remoteBase}/api/diff?${qs.toString()}`, ctrl ? { credentials: "include", signal: ctrl.signal } : { credentials: "include" })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (isStale(epoch)) return;
              if (activeAbort === ctrl) activeAbort = null;
              const updated = Array.isArray(data?.files) ? data.files.find((f) => f.path === targetFile) || data.files[0] : null;
              if (updated && found) {
                found.hunks = updated.hunks ?? updated.diff ?? updated.patch ?? found.hunks;
              }
              paint();
              scrollToFile(targetFile);
            })
            .catch(() => {
              if (!isStale(epoch)) scrollToFile(targetFile);
            });
        }
      });
    }
    for (const toggleBtn of frame.querySelectorAll('[data-diff-view-toggle], [data-action="editor.diff.toggle_split"]')) {
      toggleBtn.addEventListener("click", () => {
        const mode = toggleBtn.getAttribute("data-diff-view-mode") || toggleBtn.getAttribute("aria-pressed") || "";
        dispatchReviewDiffJs2Wasm(J2W_REVIEW_DIFF_NODE.viewToggle, J2W_EV_CLICK, {
          mode,
          conversationId
        });
      });
    }
    for (const filterEl of frame.querySelectorAll('[data-diff-filter]')) {
      filterEl.addEventListener("input", () => {
        const value = typeof filterEl.value === "string" ? filterEl.value : "";
        dispatchReviewDiffJs2Wasm(J2W_REVIEW_DIFF_NODE.filterChange, J2W_EV_INPUT, {
          length: value.length,
          conversationId
        });
      });
    }
  };

  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay) closeThisModal();
  });

  activeKeyHandler = (ev) => {
    if (ev.key === "Escape") closeThisModal();
  };
  document.addEventListener("keydown", activeKeyHandler);

  paint();

  if (typeof fetch === "function") {
    const epoch = fetchEpoch;
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    activeAbort = ctrl;
    const qs = new URLSearchParams();
    if (conversationId) qs.set("id", conversationId);
    if (state.activeFile) qs.set("file", state.activeFile);
    fetch(`${remoteBase}/api/diff?${qs.toString()}`, ctrl ? { credentials: "include", signal: ctrl.signal } : { credentials: "include" })
      .then((r) => {
        if (r.status === 404) return { file_count: 0, total_additions: 0, total_deletions: 0, files: [] };
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data) => {
        if (isStale(epoch)) return;
        if (activeAbort === ctrl) activeAbort = null;
        state.loading = false;
        state.diff = data || { file_count: 0, total_additions: 0, total_deletions: 0, files: [] };
        if (!state.activeFile && Array.isArray(state.diff.files) && state.diff.files.length > 0) {
          state.activeFile = state.diff.files[0].path || "";
        }
        paint();
        if (options.file) scrollToFile(options.file);
      })
      .catch((err) => {
        if (isStale(epoch)) return;
        if (activeAbort === ctrl) activeAbort = null;
        state.loading = false;
        state.error = err?.message || "Unable to load diff";
        paint();
      });
  } else {
    state.loading = false;
    state.diff = options.diff || { file_count: 0, total_additions: 0, total_deletions: 0, files: [] };
    paint();
  }

  return { close: closeThisModal, el: overlay };
}

if (typeof window !== "undefined") {
  window.CSGReviewDiffView = Object.freeze({
    open: openReviewDiffView,
    close: closeReviewDiffView,
    renderReviewChangesHtml,
    renderUnifiedDiffHtml
  });

  if (!window.__csgReviewDiffListenerBound && typeof window.addEventListener === "function") {
    window.__csgReviewDiffListenerBound = true;
    window.addEventListener("csg:open-review-diff", (ev) => {
      if (ev?.defaultPrevented) return;
      const detail = ev?.detail || {};
      openReviewDiffView({
        conversationId: detail.conversation_id || detail.conversationId || "",
        file: detail.file || "",
        diff: detail.diff || null,
        remoteBase: resolveDiffApiBase(detail.remoteBase)
      });
    });
  }
}
