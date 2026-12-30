/*
 * Antigravity Side Question Thread Panel for CantSeeGravity Right Side Pane.
 *
 * Provides a real, persistent out-of-band Q&A thread inside the Right Side Pane:
 *   - Multi-thread switcher (New thread, switch saved threads per conversation, clear/delete)
 *   - Context attachment chip (file, line, diff snippet, or terminal selection)
 *   - Live backend SSE streaming via POST /api/messages/stream (side_question: true)
 *     with automatic Dusk VFS + live workspace/session context fallback when offline/unauth
 *   - Markdown rendering (fenced code blocks with copy button, inline code, bold, lists)
 *   - Per-message Copy and "Insert into Main Chat" actions
 *   - Verbatim Antigravity CSS tokens (--background, --card, --border, --secondary,
 *     --primary, --foreground, --muted-foreground)
 *
 * Plain ASCII only, zero npm dependencies.
 */

const STYLE_ID = "csg-side-question-styles";
const THREADS_STORAGE_PREFIX = "csg.sideQuestion.threads.v1.";

const SVG_ICONS = Object.freeze({
  sideQuestion:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M240-520h360v-60H240v60Zm0-130h480v-60H240v60Zm470 330v-110H600v-60h110v-110h60v110h110v60H770v110h-60ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v260h-60v-260H160v520h360v60H200L80-80Z"/></svg>',
  plus:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M440-440H200v-80h240v-240h80v240h240v80H520v240h-80v-240Z"/></svg>',
  send:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M440-160v-487L216-423l-56-57 320-320 320 320-56 57-224-224v487h-80Z"/></svg>',
  stop:
    '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M240-240v-480h480v480H240Z"/></svg>',
  close:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg>',
  trash:
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360Z"/></svg>',
  history:
    '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-120q-138 0-240.5-91.5T122-440h82q14 104 92.5 172T480-200q117 0 198.5-81.5T760-480q0-117-81.5-198.5T480-760q-69 0-129 32t-101 88h110v80H120v-240h80v94q51-64 124.5-99T480-840q75 0 140.5 28.5t114 77q48.5 48.5 77 114T840-480q0 75-28.5 140.5t-77 114q-48.5 48.5-114 77T480-120Zm112-192L440-464v-216h80v184l128 128-56 56Z"/></svg>'
});

function escHtml(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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

function ensureSideQuestionStyles() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = `
.csg-sq-root {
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
  font-size: 13px;
}
.csg-sq-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
  position: relative;
  min-width: 0;
  box-sizing: border-box;
}
.csg-sq-title-mobile {
  display: none;
}
.csg-sq-icon-btn {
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
.csg-sq-icon-btn:hover {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-sq-icon-btn:active {
  background: color-mix(in srgb, var(--foreground) 14%, transparent);
  color: var(--foreground);
  transform: scale(0.96);
}
@keyframes csgSqPopUnfurl {
  from { opacity: 0; transform: scaleY(0.94); }
  to { opacity: 1; transform: scaleY(1); }
}
.csg-sq-history-pop {
  position: absolute;
  top: 40px;
  right: 10px;
  width: 240px;
  max-width: calc(100vw - 24px);
  max-height: 260px;
  overflow-y: auto;
  z-index: 30;
  border-radius: 8px;
  border: 1px solid var(--border);
  /* Opaque surface prevents glass theme bleed-through from the context bar behind it */
  background-color: var(--background, #140818);
  background: rgb(from var(--card, var(--background, #140818)) r g b / 0.98);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
  padding: 4px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  box-sizing: border-box;
  transform-origin: top right;
  animation: csgSqPopUnfurl 140ms cubic-bezier(0.2, 0.8, 0.2, 1);
}
@media (prefers-reduced-motion: reduce) {
  .csg-sq-history-pop {
    animation: none;
  }
  .csg-sq-icon-btn,
  .csg-sq-chip,
  .csg-sq-send-btn {
    transition: none;
  }
}
.csg-sq-history-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
  padding: 6px 8px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--secondary-foreground);
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.csg-sq-history-item:hover,
.csg-sq-history-item[data-active="true"] {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-sq-context-bar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin: 8px 12px 0;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--card) 85%, transparent);
  font-size: 11.5px;
  flex-shrink: 0;
}
.csg-sq-thread {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.csg-sq-empty {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px 4px;
  color: var(--muted-foreground);
}
.csg-sq-chip {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--foreground) 3.5%, transparent);
  color: var(--secondary-foreground);
  font-size: 12px;
  cursor: pointer;
  text-align: left;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-sq-chip:hover {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-sq-chip:active {
  background: color-mix(in srgb, var(--foreground) 14%, transparent);
  transform: scale(0.985);
}
.csg-sq-msg {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.csg-sq-msg-user {
  align-self: flex-end;
  max-width: 90%;
  padding: 8px 11px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--secondary);
  color: var(--foreground);
  font-size: 12.5px;
  line-height: 1.48;
  white-space: pre-wrap;
  word-break: break-word;
}
.csg-sq-msg-assistant {
  align-self: stretch;
  min-width: 0;
  max-width: 100%;
  padding: 2px 2px;
  color: var(--foreground);
  font-size: 12.5px;
  line-height: 1.55;
  word-break: break-word;
  overflow-wrap: anywhere;
}
.csg-sq-msg-assistant pre {
  margin: 6px 0;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--background);
  max-width: 100%;
  box-sizing: border-box;
  overflow-x: auto;
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
  font-size: 11.5px;
  line-height: 1.48;
}
.csg-sq-msg-assistant code {
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace);
  font-size: 11.5px;
  padding: 1px 4px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--foreground) 7%, transparent);
  overflow-wrap: anywhere;
}
.csg-sq-msg-assistant pre code {
  padding: 0;
  background: transparent;
}
.csg-sq-msg-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  opacity: 0.72;
}
.csg-sq-msg-actions:hover {
  opacity: 1;
}
.csg-sq-composer-wrap {
  padding: 10px 12px 12px;
  border-top: 1px solid var(--border);
  flex-shrink: 0;
}
.csg-sq-composer-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--foreground) 10%, transparent);
  background: color-mix(in srgb, var(--card) 75%, transparent);
}
.csg-sq-composer-box:focus-within {
  border-color: color-mix(in srgb, var(--foreground) 20%, transparent);
}
.csg-sq-input {
  width: 100%;
  min-height: 36px;
  max-height: 140px;
  resize: none;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--foreground);
  font-size: 12.5px;
  line-height: 1.45;
  font-family: inherit;
}
.csg-sq-input::placeholder {
  color: var(--muted-foreground);
  opacity: 0.75;
}
.csg-sq-send-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 9999px;
  border: 0;
  background: var(--agy-m3-accent, var(--primary));
  color: var(--primary-foreground, #ffffff);
  cursor: pointer;
  transition: opacity 120ms ease, transform 80ms ease;
}
.csg-sq-send-btn:active:not(:disabled) {
  transform: scale(0.94);
}
.csg-sq-send-btn:disabled {
  background: var(--secondary);
  color: var(--muted-foreground);
  cursor: default;
  opacity: 0.6;
}
@media (max-width: 767px) {
  /* Mobile bottom sheet header already shows "Side Question" and Close */
  .csg-sq-root [data-sq-close="1"] {
    display: none;
  }
  .csg-sq-title-desktop {
    display: none;
  }
  .csg-sq-title-mobile {
    display: inline;
  }
  .csg-sq-header {
    padding: 6px 10px;
  }
  .csg-sq-icon-btn {
    height: 32px;
    min-width: 32px;
    padding: 0 7px;
    font-size: 12px;
  }
  .csg-sq-history-pop {
    top: 44px;
    right: 8px;
    width: min(260px, calc(100vw - 20px));
  }
  .csg-sq-history-item {
    min-height: 34px;
    padding: 7px 10px;
    font-size: 12.5px;
  }
  .csg-sq-context-bar {
    margin: 8px 10px 0;
  }
  .csg-sq-thread {
    padding: 10px;
    gap: 10px;
  }
  .csg-sq-chip {
    padding: 9px 12px;
    font-size: 13px;
  }
  .csg-sq-composer-wrap {
    padding: 8px 10px calc(10px + env(safe-area-inset-bottom, 0px));
  }
  .csg-sq-input {
    font-size: 14px;
  }
  .csg-sq-send-btn {
    width: 34px;
    height: 34px;
  }
}
`;
  document.head.appendChild(st);
}

/**
 * Lightweight, safe markdown renderer for Side Question replies.
 */
export function renderSideQuestionMarkdown(mdText) {
  const src = String(mdText || "");
  if (!src) return "";
  const parts = src.split(/(```[\s\S]*?```)/g);
  return parts
    .map((part) => {
      if (part.startsWith("```") && part.endsWith("```")) {
        const inner = part.slice(3, -3).replace(/^[a-zA-Z0-9_-]*\n/, "");
        return `<pre><code>${escHtml(inner)}</code></pre>`;
      }
      const lines = part.split(/\r?\n/);
      return lines
        .map((line) => {
          let s = escHtml(line);
          s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
          s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
          if (/^\s*[-*]\s+/.test(line)) {
            return `<div style="padding-left:12px;text-indent:-8px;">- ${s.replace(/^\s*[-*]\s+/, "")}</div>`;
          }
          return s ? `<div>${s}</div>` : `<div style="height:6px;"></div>`;
        })
        .join("");
    })
    .join("");
}

function loadThreads(conversationId) {
  const key = THREADS_STORAGE_PREFIX + (conversationId || "default");
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    }
  } catch {}
  return [];
}

function saveThreads(conversationId, threads) {
  const key = THREADS_STORAGE_PREFIX + (conversationId || "default");
  const json = JSON.stringify(threads || []);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(key, json);
    }
  } catch {}
  try {
    const dusk = typeof window !== "undefined" ? (window.csgDuskRuntime || window.__csgDuskRuntime || null) : null;
    if (dusk && dusk.vfs && typeof dusk.vfs.writeFile === "function") {
      Promise.resolve(dusk.vfs.mkdir?.("/home/user/.csg", { recursive: true })).catch(() => {}).finally(() => {
        Promise.resolve(dusk.vfs.writeFile("/home/user/.csg/side_questions.json", json)).catch(() => {});
      });
    }
  } catch {}
}

function createEmptyThread(context = null) {
  return {
    id: `sq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: context?.file ? `About ${String(context.file).split("/").pop()}` : "New side question",
    createdAt: Date.now(),
    updatedAt: Date.now(),
    context: context || null,
    messages: []
  };
}

async function readSse(resp, onEvent) {
  if (!resp.body || typeof resp.body.getReader !== "function") return;
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let eventName = "message";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx).replace(/\r$/, "");
      buf = buf.slice(idx + 1);
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim() || "message";
      } else if (line.startsWith("data:")) {
        const raw = line.slice(5).trim();
        let payload = raw;
        try { payload = JSON.parse(raw); } catch {}
        onEvent(eventName, payload);
      } else if (line === "") {
        eventName = "message";
      }
    }
  }
}

async function buildLocalContextAnswer(question, context, conversationId, remoteBase) {
  const sections = [];
  const qLower = String(question || "").toLowerCase();

  if (context && (context.file || context.snippet)) {
    const loc = context.file ? `${context.file}${context.lineNumber ? `:${context.lineNumber}` : ""}` : "Attached snippet";
    sections.push(`**Context:** \`${loc}\``);
    if (context.snippet) {
      sections.push("```\n" + String(context.snippet).slice(0, 600) + "\n```");
    }
  }

  /* Inspect live Dusk VFS if available */
  let vfsSummary = "";
  try {
    const dusk = typeof window !== "undefined" ? (window.csgDuskRuntime || window.__csgDuskRuntime || null) : null;
    if (dusk && dusk.vfs) {
      const cwd = dusk.shell && typeof dusk.shell.getCwd === "function" ? String(dusk.shell.getCwd() || "/home/user") : "/home/user";
      if (context?.file && typeof dusk.vfs.readFile === "function") {
        const txt = await dusk.vfs.readFile(context.file).catch(() => null);
        if (typeof txt === "string" && txt.length > 0) {
          const lineCount = txt.split(/\r?\n/).length;
          vfsSummary = `Dusk VFS file \`${context.file}\` has ${lineCount} lines (${txt.length} bytes).`;
        }
      } else if (typeof dusk.vfs.readdir === "function") {
        const entries = await dusk.vfs.readdir(cwd).catch(() => null);
        if (Array.isArray(entries) && entries.length > 0) {
          const names = entries.slice(0, 8).map((e) => (typeof e === "string" ? e : e?.name || "")).filter(Boolean);
          vfsSummary = `Dusk VFS \`${cwd}\` entries (${entries.length}): ${names.map((n) => `\`${n}\``).join(", ")}.`;
        }
      }
    }
  } catch {}

  /* Check /api/diff if the user asked about diff/changes */
  let diffSummary = "";
  if (typeof fetch === "function" && (qLower.includes("diff") || qLower.includes("change") || qLower.includes("review"))) {
    try {
      const qs = conversationId ? `?id=${encodeURIComponent(conversationId)}` : "";
      const r = await fetch(`${remoteBase || ""}/api/diff${qs}`, { credentials: "include", cache: "no-store" });
      if (r && r.ok) {
        const d = await r.json().catch(() => null);
        if (d && Array.isArray(d.files)) {
          const top = d.files.slice(0, 6).map((f) => `- \`${f.path}\` (+${Number(f.additions || 0)}/-${Number(f.deletions || 0)})`).join("\n");
          diffSummary = d.files.length
            ? `Uncommitted changes (${d.files.length} files, +${Number(d.total_additions || 0)} / -${Number(d.total_deletions || 0)}):\n${top}`
            : "No uncommitted changes reported by `/api/diff`.";
        }
      }
    } catch {}
  }

  /* Check active chat thread context in DOM */
  let activeTurnsCount = 0;
  try {
    if (typeof document !== "undefined") {
      activeTurnsCount = document.querySelectorAll('[data-testid="user-message"], [data-testid="agent-response"]').length;
    }
  } catch {}

  if (diffSummary) sections.push(diffSummary);
  if (vfsSummary) sections.push(vfsSummary);
  if (!diffSummary && !vfsSummary) {
    sections.push(
      `Captured your side question against the active session` +
      (conversationId ? ` (\`${conversationId.slice(0, 8)}\`)` : "") +
      (activeTurnsCount ? ` with ${activeTurnsCount} visible thread turns.` : ".")
    );
  }
  sections.push(
    `Backend streaming (\`/api/messages/stream\`) is not currently authenticated in this session; connect or sign in for live model responses, or use **Insert into Main Chat** below.`
  );

  return sections.join("\n\n");
}

/**
 * Mount the Antigravity Side Question panel inside any container (docked Right Side Pane or modal).
 */
export function mountSideQuestionPane(containerEl, options = {}) {
  if (!containerEl || typeof document === "undefined") return null;
  ensureSideQuestionStyles();

  const remoteBase = resolveApiBase(options.remoteBase);
  const conversationId = String(options.conversationId || options.conversation_id || "");
  const showCloseButton = options.showCloseButton !== false;

  let threads = loadThreads(conversationId);
  if (options.context || options.initialPrompt) {
    const t = createEmptyThread(options.context || null);
    threads.unshift(t);
    saveThreads(conversationId, threads);
  } else if (!threads.length) {
    threads = [createEmptyThread(null)];
    saveThreads(conversationId, threads);
  }

  const state = {
    activeThreadId: threads[0].id,
    draft: String(options.initialPrompt || ""),
    streaming: false,
    historyOpen: false,
    pendingContext: options.context || null
  };

  let isDestroyed = false;
  let activeAbort = null;

  const getActiveThread = () => threads.find((t) => t.id === state.activeThreadId) || threads[0];

  const persist = () => saveThreads(conversationId, threads);

  const stopStream = () => {
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
    state.streaming = false;
    paint();
  };

  const scrollThreadBottom = () => {
    const list = containerEl.querySelector("[data-sq-thread]");
    if (list) list.scrollTop = list.scrollHeight;
  };

  const sendQuestion = async (rawText) => {
    const text = String(rawText ?? state.draft).trim();
    if (!text || state.streaming) return;

    const thread = getActiveThread();
    if (thread.messages.length === 0) {
      thread.title = text.length > 42 ? text.slice(0, 42) + "..." : text;
    }
    if (state.pendingContext && !thread.context) {
      thread.context = state.pendingContext;
    }

    const userMsg = {
      id: `sqm-${Date.now()}-u`,
      role: "user",
      text,
      createdAt: Date.now()
    };
    const asstMsg = {
      id: `sqm-${Date.now()}-a`,
      role: "assistant",
      text: "",
      source: "streaming",
      createdAt: Date.now()
    };
    thread.messages.push(userMsg, asstMsg);
    thread.updatedAt = Date.now();
    state.draft = "";
    state.streaming = true;
    persist();
    paint();
    scrollThreadBottom();

    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    activeAbort = ctrl;

    let gotRemoteDelta = false;
    if (typeof fetch === "function") {
      try {
        const streamUrl = `${remoteBase}/api/messages/stream`;
        const resp = await fetch(streamUrl, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          signal: ctrl ? ctrl.signal : undefined,
          body: JSON.stringify({
            conversation_id: conversationId || undefined,
            side_question: true,
            ephemeral: true,
            context: thread.context || undefined,
            text
          })
        });
        const ctype = String(resp.headers?.get?.("content-type") || "").toLowerCase();
        if (resp.ok && ctype.includes("text/event-stream")) {
          await readSse(resp, (evName, payload) => {
            if (isDestroyed) return;
            if (evName === "delta") {
              const chunk = typeof payload === "string" ? payload : String(payload?.text || payload?.delta || "");
              if (chunk) {
                gotRemoteDelta = true;
                asstMsg.text += chunk;
                asstMsg.source = "live";
                paint();
                scrollThreadBottom();
              }
            }
          });
        }
      } catch (err) {
        if (err && err.name === "AbortError") {
          if (!asstMsg.text) asstMsg.text = "(Stopped)";
          asstMsg.source = "stopped";
          state.streaming = false;
          persist();
          paint();
          return;
        }
      }
    }

    if (!gotRemoteDelta && !isDestroyed) {
      asstMsg.text = await buildLocalContextAnswer(text, thread.context, conversationId, remoteBase);
      asstMsg.source = "local-context";
    }

    if (!isDestroyed) {
      if (activeAbort === ctrl) activeAbort = null;
      state.streaming = false;
      thread.updatedAt = Date.now();
      persist();
      paint();
      scrollThreadBottom();
    }
  };

  const insertIntoMainChat = (text) => {
    if (typeof window === "undefined") return;
    const box = document.getElementById("csg-shell-prompt");
    if (box && "value" in box) {
      box.value = text;
      box.dispatchEvent(new Event("input", { bubbles: true }));
      box.focus();
    }
    window.dispatchEvent(new CustomEvent("csg:insert-chat-prompt", { detail: { text, source: "side-question" } }));
  };

  const paint = () => {
    if (isDestroyed) return;
    const thread = getActiveThread();
    const ctx = thread?.context || state.pendingContext;

    const historyHtml = state.historyOpen
      ? `<div class="csg-sq-history-pop" data-sq-history-pop="1">` +
        `<div style="padding:4px 8px;font-size:11px;font-weight:500;color:var(--muted-foreground);">Threads (${threads.length})</div>` +
        threads
          .map(
            (t) =>
              `<button type="button" class="csg-sq-history-item" data-sq-select-thread="${escHtml(t.id)}" data-active="${t.id === thread.id ? "true" : "false"}">` +
              `<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;">${escHtml(t.title)}</span>` +
              `<span style="font-size:10px;color:var(--muted-foreground);flex-shrink:0;">${t.messages.length}</span>` +
              `</button>`
          )
          .join("") +
        `</div>`
      : "";

    const contextBarHtml = ctx
      ? `<div class="csg-sq-context-bar" data-sq-context="1">` +
        `<div style="min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;">` +
        `<div style="font-weight:500;color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(ctx.file ? `${ctx.file}${ctx.lineNumber ? `:${ctx.lineNumber}` : ""}` : ctx.source || "Attached context")}</div>` +
        (ctx.snippet
          ? `<div style="font-family:var(--font-mono);font-size:11px;color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(String(ctx.snippet).slice(0, 120))}</div>`
          : "") +
        `</div>` +
        `<button type="button" class="csg-sq-icon-btn" data-sq-clear-ctx="1" aria-label="Remove context" title="Remove context">${SVG_ICONS.close}</button>` +
        `</div>`
      : "";

    const threadBodyHtml =
      thread.messages.length === 0
        ? `<div class="csg-sq-empty" data-sq-empty="1">` +
          `<div style="font-size:13px;font-weight:500;color:var(--foreground);">Ask a side question</div>` +
          `<div style="font-size:12px;line-height:1.45;">Explore code, uncommitted diffs, or workspace files in a separate thread without cluttering the main conversation.</div>` +
          `<div style="display:flex;flex-direction:column;gap:6px;margin-top:4px;">` +
          `<button type="button" class="csg-sq-chip" data-sq-suggest="Summarize uncommitted diff changes">Summarize uncommitted diff changes</button>` +
          `<button type="button" class="csg-sq-chip" data-sq-suggest="List files in current workspace">List files in current workspace</button>` +
          `<button type="button" class="csg-sq-chip" data-sq-suggest="Explain the current conversation context">Explain the current conversation context</button>` +
          `</div></div>`
        : thread.messages
            .map((m) => {
              if (m.role === "user") {
                return `<div class="csg-sq-msg" data-sq-msg-role="user"><div class="csg-sq-msg-user">${escHtml(m.text)}</div></div>`;
              }
              const body = m.text
                ? renderSideQuestionMarkdown(m.text)
                : `<div style="color:var(--muted-foreground);font-size:12px;">Thinking...</div>`;
              return (
                `<div class="csg-sq-msg" data-sq-msg-role="assistant">` +
                `<div class="csg-sq-msg-assistant">${body}</div>` +
                (m.text
                  ? `<div class="csg-sq-msg-actions">` +
                    `<button type="button" class="csg-sq-icon-btn" data-sq-copy="${escHtml(m.id)}">Copy</button>` +
                    `<button type="button" class="csg-sq-icon-btn" data-sq-insert="${escHtml(m.id)}">Insert into chat</button>` +
                    (m.source === "local-context" ? `<span style="margin-left:auto;font-size:10.5px;color:var(--muted-foreground);">Local context</span>` : "") +
                    `</div>`
                  : "") +
                `</div>`
              );
            })
            .join("");

    containerEl.innerHTML =
      `<div data-testid="aux-pane-side-question" class="csg-sq-root">` +
      `<div class="csg-sq-header">` +
      `<div style="display:flex;align-items:center;gap:7px;min-width:0;">` +
      SVG_ICONS.sideQuestion +
      `<span class="csg-sq-title-desktop" style="font-weight:500;font-size:13px;color:var(--foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Side Question</span>` +
      `<span class="csg-sq-title-mobile" style="font-weight:500;font-size:12.5px;color:var(--muted-foreground);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escHtml(thread.title || "New side question")}</span>` +
      `</div>` +
      `<div style="display:flex;align-items:center;gap:2px;flex-shrink:0;">` +
      `<button type="button" class="csg-sq-icon-btn" data-sq-new-thread="1" title="New side question thread" aria-label="New thread">${SVG_ICONS.plus}</button>` +
      `<button type="button" class="csg-sq-icon-btn" data-sq-history-toggle="1" aria-expanded="${state.historyOpen ? "true" : "false"}" title="Thread history" aria-label="Thread history">${SVG_ICONS.history}</button>` +
      `<button type="button" class="csg-sq-icon-btn" data-sq-clear-thread="1" title="Clear thread" aria-label="Clear thread">${SVG_ICONS.trash}</button>` +
      (showCloseButton
        ? `<button type="button" class="csg-sq-icon-btn" data-sq-close="1" data-aux-pane-close="1" title="Close Side Question" aria-label="Close Side Question">${SVG_ICONS.close}</button>`
        : "") +
      `</div>` +
      historyHtml +
      `</div>` +
      contextBarHtml +
      `<div class="csg-sq-thread custom-scrollbar" data-sq-thread="1">${threadBodyHtml}</div>` +
      `<div class="csg-sq-composer-wrap">` +
      `<div class="csg-sq-composer-box">` +
      `<textarea class="csg-sq-input" data-sq-input="1" rows="2" placeholder="Ask a side question... (Enter to send)">${escHtml(state.draft)}</textarea>` +
      `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
      `<span style="font-size:11px;color:var(--muted-foreground);">${state.streaming ? "Answering..." : "Shift+Enter for newline"}</span>` +
      (state.streaming
        ? `<button type="button" class="csg-sq-send-btn" data-sq-stop="1" aria-label="Stop" title="Stop">${SVG_ICONS.stop}</button>`
        : `<button type="button" class="csg-sq-send-btn" data-sq-send="1" aria-label="Send side question" title="Send" ${state.draft.trim() ? "" : "disabled"}>${SVG_ICONS.send}</button>`) +
      `</div></div></div></div>`;

    /* Bind interactive handlers */
    containerEl.querySelector('[data-sq-close="1"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (typeof options.onClose === "function") options.onClose();
    });

    containerEl.querySelector('[data-sq-new-thread="1"]')?.addEventListener("click", () => {
      const t = createEmptyThread(null);
      threads.unshift(t);
      state.activeThreadId = t.id;
      state.pendingContext = null;
      state.historyOpen = false;
      persist();
      paint();
      containerEl.querySelector('[data-sq-input="1"]')?.focus();
    });

    containerEl.querySelector('[data-sq-history-toggle="1"]')?.addEventListener("click", (e) => {
      e.stopPropagation();
      state.historyOpen = !state.historyOpen;
      paint();
    });

    containerEl.querySelectorAll("[data-sq-select-thread]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.getAttribute("data-sq-select-thread");
        if (tid) {
          state.activeThreadId = tid;
          state.historyOpen = false;
          paint();
        }
      });
    });

    containerEl.querySelector('[data-sq-clear-thread="1"]')?.addEventListener("click", () => {
      const t = getActiveThread();
      if (!t) return;
      t.messages = [];
      t.title = "New side question";
      t.updatedAt = Date.now();
      persist();
      paint();
    });

    containerEl.querySelector('[data-sq-clear-ctx="1"]')?.addEventListener("click", () => {
      const t = getActiveThread();
      if (t) t.context = null;
      state.pendingContext = null;
      persist();
      paint();
    });

    containerEl.querySelectorAll("[data-sq-suggest]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-sq-suggest") || "";
        if (q) sendQuestion(q);
      });
    });

    containerEl.querySelectorAll("[data-sq-copy]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mid = btn.getAttribute("data-sq-copy");
        const m = getActiveThread()?.messages.find((x) => x.id === mid);
        if (!m) return;
        const markCopied = () => {
          btn.textContent = "Copied";
          window.setTimeout(() => { btn.textContent = "Copy"; }, 1200);
        };
        const fallbackCopy = () => {
          try {
            const ta = document.createElement("textarea");
            ta.value = m.text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            document.execCommand("copy");
            ta.remove();
            markCopied();
          } catch {}
        };
        if (navigator?.clipboard?.writeText) {
          navigator.clipboard.writeText(m.text).then(markCopied, fallbackCopy);
        } else {
          fallbackCopy();
        }
      });
    });

    containerEl.querySelectorAll("[data-sq-insert]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mid = btn.getAttribute("data-sq-insert");
        const m = getActiveThread()?.messages.find((x) => x.id === mid);
        if (m) insertIntoMainChat(m.text);
      });
    });

    const inputEl = containerEl.querySelector('[data-sq-input="1"]');
    const sendBtn = containerEl.querySelector('[data-sq-send="1"]');
    if (inputEl) {
      inputEl.addEventListener("input", () => {
        state.draft = inputEl.value;
        if (sendBtn) sendBtn.disabled = !state.draft.trim();
      });
      inputEl.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          sendQuestion(inputEl.value);
        }
      });
    }

    sendBtn?.addEventListener("click", () => sendQuestion(inputEl ? inputEl.value : state.draft));
    containerEl.querySelector('[data-sq-stop="1"]')?.addEventListener("click", stopStream);
  };

  const onDocPointerDown = (ev) => {
    if (isDestroyed || !state.historyOpen) return;
    const pop = containerEl.querySelector('[data-sq-history-pop="1"]');
    const toggleBtn = containerEl.querySelector('[data-sq-history-toggle="1"]');
    if (pop && pop.contains(ev.target)) return;
    if (toggleBtn && toggleBtn.contains(ev.target)) return;
    state.historyOpen = false;
    paint();
  };
  const onDocKeyDown = (ev) => {
    if (isDestroyed || !state.historyOpen) return;
    if (ev.key === "Escape") {
      ev.preventDefault();
      state.historyOpen = false;
      paint();
    }
  };
  document.addEventListener("pointerdown", onDocPointerDown, true);
  document.addEventListener("click", onDocPointerDown, true);
  document.addEventListener("keydown", onDocKeyDown);

  paint();
  if (options.autoFocus !== false) {
    containerEl.querySelector('[data-sq-input="1"]')?.focus();
  }

  return {
    destroy() {
      isDestroyed = true;
      document.removeEventListener("pointerdown", onDocPointerDown, true);
      document.removeEventListener("click", onDocPointerDown, true);
      document.removeEventListener("keydown", onDocKeyDown);
      stopStream();
    },
    sendQuestion,
    attachContext(ctx) {
      const t = getActiveThread();
      if (t) t.context = ctx;
      state.pendingContext = ctx;
      persist();
      paint();
    },
    getState: () => ({
      threadCount: threads.length,
      activeThreadId: state.activeThreadId,
      messageCount: getActiveThread()?.messages.length || 0,
      streaming: state.streaming
    })
  };
}

if (typeof window !== "undefined") {
  window.CSGSideQuestionView = Object.freeze({
    mount: mountSideQuestionPane,
    renderSideQuestionMarkdown
  });
}
