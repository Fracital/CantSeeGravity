/*
 * Verbatim Review Changes diff viewer ported from Antigravity 2.43.1
 * (parity/reverse/bundles/main.js: NOd / MOd / SOd / IOd / FOd / Dzd / nGb / gOd / vOd).
 *
 * Uses the extracted state-driven renderer in web/ui/extracted/review_and_aux_tabs.js
 * directly by default (zero opt-in flags, zero innerHTML).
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

import {
  normalizeHunkLines,
  renderReviewPaneDom,
  renderReviewPaneHtml,
  renderUnifiedDiffHtml as renderExtractedUnifiedDiffHtml
} from "../extracted/review_and_aux_tabs.js";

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
    activeFile: options.file || "",
    collapsedGroups: {},
    collapsedFiles: {},
    showCloseButton: true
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
  frame.className = "flex flex-col overflow-hidden rounded-xl border border-border bg-background shadow-2xl w-[calc(100vw-48px)] max-w-[1152px] h-[85vh]";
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
    const rendered = renderReviewPaneDom(state, document);
    if (typeof frame.replaceChildren === "function") {
      frame.replaceChildren(rendered);
    } else {
      while (frame.firstChild) frame.removeChild(frame.firstChild);
      frame.appendChild(rendered);
    }

    const closeBtn = frame.querySelector('[data-review-close="true"]');
    if (closeBtn) closeBtn.addEventListener("click", closeThisModal);

    for (const groupBtn of frame.querySelectorAll("[data-review-group-toggle]")) {
      groupBtn.addEventListener("click", () => {
        const key = groupBtn.getAttribute("data-review-group-toggle") || "";
        if (!key) return;
        state.collapsedGroups[key] = !state.collapsedGroups[key];
        paint();
      });
    }

    for (const headerEl of frame.querySelectorAll("[data-diff-accordion-header]")) {
      headerEl.addEventListener("click", () => {
        const filePath = headerEl.getAttribute("data-diff-accordion-header") || "";
        if (!filePath) return;
        state.collapsedFiles[filePath] = !state.collapsedFiles[filePath];
        paint();
      });
    }

    const activateRow = (row) => {
      const targetFile = row.getAttribute("data-diff-jump") || "";
      state.activeFile = targetFile;
      if (state.collapsedFiles[targetFile]) {
        state.collapsedFiles[targetFile] = false;
      }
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
    };

    for (const row of frame.querySelectorAll("[data-diff-jump]")) {
      row.addEventListener("click", () => activateRow(row));
      row.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          activateRow(row);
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

    for (const filterEl of frame.querySelectorAll("[data-diff-filter]")) {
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
