/*
 * CantSeeGravity Chat Surface Renderer (web/ui/chat/chat_renderer.js).
 * Zero npm, zero bundler, pure ES module.
 *
 * Implements the three SavedDestination surfaces owned by ui-chat:
 *   1. Conversation (messages, markdown, code blocks + language chip + copy,
 *      artifact/file cards, thinking disclosure, streaming shimmer, status banner,
 *      sticky auto-scroll @25px and scroll-to-bottom anchor @100px)
 *   2. TurnDiff (per-turn file diffs with +N / -M counters and unified hunks)
 *   3. ConversationFiles (touched workspace files and artifacts list)
 * Plus Empty state (captured home-greeting-mark + Welcome back, Darcy).
 */

import {
  getChatMessage,
  formatThinkingLabel,
  formatScrollToBottomLabel,
  formatBoardReadStatus
} from "./chat_i18n.js";

const AUTO_SCROLL_THRESHOLD_PX = 25;   /* parity/reverse/bundles/main.js @5062502 */
const SCROLL_BTN_THRESHOLD_PX = 100;   /* parity/reverse/bundles/main.js @5062502 */

/* Verbatim greeting SVG from parity/assets/svg_icons.json[72] (112x112) */
const GREETING_MARK_SVG = `<svg viewBox="0 0 180 180" fill="none" xmlns="http://www.w3.org/2000/svg" width="112" height="112" aria-hidden="true" class="home-greeting-mark text-foreground transition-all"><path d="M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z" fill="currentColor" fill-opacity="0.22"/></svg>`;

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderInlineMarkdown(text) {
  let out = escapeHtml(text);
  out = out.replace(
    /@\[(conversation|project|file|skill|agent|swarm):&quot;([^&]+?)&quot;\]/g,
    (_, kind, target) =>
      `<button type="button" class="csg-mention-chip csg-mention-${kind}" data-mention-kind="${kind}" data-mention-target="${target}"><span class="csg-mention-at">@</span><span class="csg-mention-label">${target}</span></button>`
  );
  out = out.replace(
    /(^|\s)(\/(?:goal|compact|schedule|browser|plan|grill-me|teamwork|learn|boost|swarm|blunt-rotation|site-auditor|theme|plugin|automation|status|review)\b)/g,
    (_, pre, cmd) => `${pre}<span class="csg-slash-badge" data-slash-cmd="${cmd}">${cmd}</span>`
  );
  out = out.replace(/`([^`]+)`/g, '<code class="csg-inline-code">$1</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[\s(])\*([^*]+)\*(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>");
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  return out;
}

export function extractCrossProjectMentions(text) {
  const out = [];
  const rx = /@\[(conversation|project|file|skill|agent|swarm):"([^"]+?)"\]/g;
  let m;
  while ((m = rx.exec(String(text || ""))) !== null) {
    out.push({ kind: m[1], target: m[2] });
  }
  return out;
}

export async function dispatchChatMessage({
  text,
  conversationId = "",
  project = "",
  model = "",
  endpointBase = ""
}) {
  const mentions = extractCrossProjectMentions(text);
  const crossTargets = mentions.filter((m) => m.kind === "conversation" || m.kind === "project");
  const route = crossTargets.length > 0 ? "/api/messages/cross-project" : "/api/messages/send";
  const url = `${endpointBase}${route}`;
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      conversationId,
      project,
      model,
      targets: crossTargets
    })
  });
  if (!resp.ok) {
    const err = new Error(`Message dispatch failed (${resp.status})`);
    err.status = resp.status;
    err.route = route;
    throw err;
  }
  return resp.json();
}

export function parseSseEvents(buffer) {
  const events = [];
  const parts = buffer.split("\n\n");
  const remainder = parts.pop() || "";
  for (const block of parts) {
    if (!block.trim()) continue;
    let eventName = "message";
    const dataLines = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    const rawData = dataLines.join("\n");
    let data = rawData;
    try { data = JSON.parse(rawData); } catch {}
    events.push({ event: eventName, data });
  }
  return { events, remainder };
}

/*
 * Wave 19e SSE streaming consumer:
 *   - loadConversationStream(): consumes GET /api/conversations/stream?id=...&limit=20&before=...
 *     tail-first with rAF + DocumentFragment coalescing and lazy older-turn pagination.
 *   - sendMessageStream(): renders optimistic user turn immediately (0ms perceived latency)
 *     and consumes POST /api/messages/stream (thinking, tool, delta, done, error).
 */
export class ChatSseStreamClient {
  constructor(opts = {}) {
    this.endpointBase = opts.endpointBase || "";
    this.fetchImpl = opts.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    this.onFlush = opts.onFlush || null;
    this.pendingEvents = [];
    this.rafScheduled = false;
    this.nextBefore = null;
    this.hasMore = false;
    this.loadingOlder = false;
  }

  _enqueue(ev) {
    this.pendingEvents.push(ev);
    if (this.rafScheduled) return;
    this.rafScheduled = true;
    const flush = () => {
      this.rafScheduled = false;
      const batch = this.pendingEvents.splice(0, this.pendingEvents.length);
      if (batch.length > 0 && typeof this.onFlush === "function") {
        this.onFlush(batch);
      }
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(flush);
    } else {
      queueMicrotask(flush);
    }
  }

  flushSync() {
    this.rafScheduled = false;
    const batch = this.pendingEvents.splice(0, this.pendingEvents.length);
    if (batch.length > 0 && typeof this.onFlush === "function") {
      this.onFlush(batch);
    }
    return batch;
  }

  async _consumeResponseStream(resp) {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    let firstEventMs = null;
    let totalEvents = 0;
    const reader = resp.body && typeof resp.body.getReader === "function" ? resp.body.getReader() : null;
    const decoder = new TextDecoder();
    let buf = "";

    if (!reader) {
      const text = await resp.text();
      const parsed = parseSseEvents(text + "\n\n");
      firstEventMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
      for (const ev of parsed.events) {
        totalEvents++;
        this._handleMeta(ev);
        this._enqueue(ev);
      }
      this.flushSync();
      return { totalEvents, firstEventMs };
    }

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parsed = parseSseEvents(buf);
      buf = parsed.remainder;
      for (const ev of parsed.events) {
        if (firstEventMs === null) {
          firstEventMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
        }
        totalEvents++;
        this._handleMeta(ev);
        this._enqueue(ev);
      }
    }
    if (buf.trim()) {
      const parsed = parseSseEvents(buf + "\n\n");
      for (const ev of parsed.events) {
        totalEvents++;
        this._handleMeta(ev);
        this._enqueue(ev);
      }
    }
    this.flushSync();
    return { totalEvents, firstEventMs: firstEventMs ?? 0 };
  }

  _handleMeta(ev) {
    if (ev.event === "done" && ev.data && typeof ev.data === "object") {
      this.hasMore = Boolean(ev.data.has_more);
      this.nextBefore = ev.data.next_before ?? null;
    }
  }

  async loadConversationStream({ conversationId, limit = 20, before = null } = {}) {
    const qs = new URLSearchParams();
    if (conversationId) qs.set("id", conversationId);
    qs.set("limit", String(limit));
    if (before !== null && before !== undefined) qs.set("before", String(before));
    const url = `${this.endpointBase}/api/conversations/stream?${qs.toString()}`;
    const resp = await this.fetchImpl(url, {
      method: "GET",
      headers: { Accept: "text/event-stream" }
    });
    if (!resp.ok) throw new Error(`Conversation stream failed (${resp.status})`);
    return this._consumeResponseStream(resp);
  }

  async loadOlderTurns({ conversationId, limit = 20 } = {}) {
    if (!this.hasMore || this.loadingOlder || this.nextBefore === null) {
      return { totalEvents: 0, firstEventMs: 0, skipped: true };
    }
    this.loadingOlder = true;
    try {
      return await this.loadConversationStream({ conversationId, limit, before: this.nextBefore });
    } finally {
      this.loadingOlder = false;
    }
  }

  async sendMessageStream({ text, conversationId = "", model = "", onOptimistic = null } = {}) {
    const optimisticTurn = {
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
      optimistic: true
    };
    if (typeof onOptimistic === "function") onOptimistic(optimisticTurn);

    const url = `${this.endpointBase}/api/messages/stream`;
    const resp = await this.fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({ text, conversationId, model })
    });
    if (!resp.ok) throw new Error(`Message stream failed (${resp.status})`);
    const stats = await this._consumeResponseStream(resp);
    return { ...stats, optimisticTurn };
  }
}

export function attachLazyScrollTopLoader(scrollEl, streamClient, opts = {}) {
  if (!scrollEl || !streamClient) return () => {};
  const thresholdPx = opts.thresholdPx ?? 64;
  const onScroll = () => {
    if (scrollEl.scrollTop <= thresholdPx && streamClient.hasMore && !streamClient.loadingOlder) {
      streamClient.loadOlderTurns({
        conversationId: opts.conversationId || "",
        limit: opts.limit || 20
      }).catch(() => {});
    }
  };
  scrollEl.addEventListener("scroll", onScroll, { passive: true });
  return () => scrollEl.removeEventListener("scroll", onScroll);
}

export function createInlineErrorBanner({ kind = "connection", message = "", detail = "", onRetry = null, onDismiss = null } = {}) {
  const banner = document.createElement("div");
  banner.className = `csg-inline-error-banner is-${kind}`;
  banner.setAttribute("role", "alert");

  const titles = {
    mcp: "MCP error",
    quota: "Model unavailable, retrying",
    connection: "Lost connection to the language server. Agent features may not work."
  };
  const titleText = titles[kind] || "Error";

  const copyWrap = document.createElement("div");
  copyWrap.className = "csg-error-copy";
  const titleEl = document.createElement("div");
  titleEl.className = "csg-error-title";
  titleEl.textContent = titleText;
  copyWrap.appendChild(titleEl);
  if (message || detail) {
    const msgEl = document.createElement("div");
    msgEl.className = "csg-error-detail";
    msgEl.textContent = message || detail;
    copyWrap.appendChild(msgEl);
  }
  banner.appendChild(copyWrap);

  const actions = document.createElement("div");
  actions.className = "csg-error-actions";
  if (typeof onRetry === "function") {
    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "csg-action-btn csg-error-retry";
    retryBtn.textContent = "Retry";
    retryBtn.addEventListener("click", () => onRetry());
    actions.appendChild(retryBtn);
  }
  const dismissBtn = document.createElement("button");
  dismissBtn.type = "button";
  dismissBtn.className = "csg-action-btn csg-error-dismiss";
  dismissBtn.textContent = "Dismiss";
  dismissBtn.addEventListener("click", () => {
    if (typeof onDismiss === "function") onDismiss();
    else banner.remove();
  });
  actions.appendChild(dismissBtn);
  banner.appendChild(actions);

  return banner;
}

export function renderMarkdownToNodes(mdText) {
  const frag = document.createDocumentFragment();
  const lines = String(mdText || "").replace(/\r\n/g, "\n").split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    /* Fenced code block: ```lang ... ``` */
    const fence = line.match(/^```([a-zA-Z0-9_+-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || "text";
      const codeLines = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const codeText = codeLines.join("\n");
      frag.appendChild(createCodeBlock(lang, codeText));
      continue;
    }

    /* Blank line */
    if (!line.trim()) {
      i++;
      continue;
    }

    /* Headings */
    const h = line.match(/^(#{1,4})\s+(.+)$/);
    if (h) {
      const el = document.createElement("h" + h[1].length);
      el.innerHTML = renderInlineMarkdown(h[2]);
      frag.appendChild(el);
      i++;
      continue;
    }

    /* Blockquote */
    if (line.startsWith("> ")) {
      const bq = document.createElement("blockquote");
      const qLines = [];
      while (i < lines.length && lines[i].startsWith("> ")) {
        qLines.push(lines[i].slice(2));
        i++;
      }
      bq.innerHTML = qLines.map(renderInlineMarkdown).join("<br>");
      frag.appendChild(bq);
      continue;
    }

    /* Unordered list */
    if (/^\s*[-*]\s+/.test(line)) {
      const ul = document.createElement("ul");
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const li = document.createElement("li");
        li.innerHTML = renderInlineMarkdown(lines[i].replace(/^\s*[-*]\s+/, ""));
        ul.appendChild(li);
        i++;
      }
      frag.appendChild(ul);
      continue;
    }

    /* Markdown pipe table */
    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const wrap = document.createElement("div");
      wrap.className = "md-table-bleed";
      const table = document.createElement("table");
      table.className = "md-table-host";
      const parseRow = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const thead = document.createElement("thead");
      const htr = document.createElement("tr");
      for (const cell of parseRow(line)) {
        const th = document.createElement("th");
        th.innerHTML = renderInlineMarkdown(cell);
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      table.appendChild(thead);
      i += 2;
      const tbody = document.createElement("tbody");
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        const tr = document.createElement("tr");
        for (const cell of parseRow(lines[i])) {
          const td = document.createElement("td");
          td.innerHTML = renderInlineMarkdown(cell);
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
        i++;
      }
      table.appendChild(tbody);
      wrap.appendChild(table);
      frag.appendChild(wrap);
      continue;
    }

    /* Paragraph */
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^```/.test(lines[i]) &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !lines[i].startsWith("> ")
    ) {
      pLines.push(lines[i]);
      i++;
    }
    const p = document.createElement("p");
    p.innerHTML = pLines.map(renderInlineMarkdown).join("<br>");
    frag.appendChild(p);
  }

  return frag;
}

export function createCodeBlock(lang, codeText, bindPrimaryIds = false) {
  const box = document.createElement("div");
  if (bindPrimaryIds) box.id = "csg-codeblock-0";
  box.className = "csg-codeblock";

  const hdr = document.createElement("div");
  if (bindPrimaryIds) hdr.id = "csg-codeblock-hdr-0";
  hdr.className = "csg-codeblock-header";

  const chip = document.createElement("span");
  if (bindPrimaryIds) chip.id = "csg-code-lang-0";
  chip.className = "csg-code-lang";
  chip.textContent = lang || "text";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  if (bindPrimaryIds) copyBtn.id = "csg-code-copy-0";
  copyBtn.setAttribute("data-csg-action", "chat.code.copy");
  copyBtn.className = "csg-code-copy";
  copyBtn.textContent = "Copy";
  copyBtn.addEventListener("click", () => {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(codeText).catch(() => {});
    }
    copyBtn.textContent = "Copied";
    setTimeout(() => {
      copyBtn.textContent = "Copy";
    }, 2000);
  });

  hdr.appendChild(chip);
  hdr.appendChild(copyBtn);

  const pre = document.createElement("pre");
  if (bindPrimaryIds) pre.id = "csg-code-pre-0";
  pre.className = "csg-code-pre";
  const code = document.createElement("code");
  code.className = `language-${lang || "text"}`;
  code.textContent = codeText;
  pre.appendChild(code);

  box.appendChild(hdr);
  box.appendChild(pre);
  return box;
}

function formatRelativeTime(iso) {
  if (!iso) return "imported";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  return d.toISOString().slice(11, 19) + "Z";
}

export class ChatSurfaceController {
  constructor(rootEl, data) {
    this.rootEl = rootEl;
    this.data = data;
    this.activeView = "Conversation";
    this.activeChatIndex = 0;
    this.autoScroll = false;
    this.showBanner = false;
    this.streaming = false;
    this.scrollerEl = null;
    this.scrollBtnEl = null;
    this.render();
  }

  get activeChat() {
    const list = this.data?.conversations || [];
    return list[this.activeChatIndex] || null;
  }

  setView(viewName) {
    this.activeView = viewName;
    this.render();
  }

  selectChat(index) {
    this.activeChatIndex = index;
    if (this.activeView === "Empty") this.activeView = "Conversation";
    this.render();
  }

  render() {
    this.rootEl.textContent = "";
    const shell = document.createElement("section");
    shell.id = "csg-chat-pane";
    shell.className = "csg-chat-shell dark";

    /* Top bar: imported conversation picker + SavedDestination view tabs */
    const topbar = document.createElement("header");
    topbar.id = "csg-chat-viewbar";
    topbar.className = "csg-chat-topbar";

    const left = document.createElement("div");
    left.className = "csg-chat-topbar-left";

    const select = document.createElement("select");
    select.className = "csg-chat-select";
    select.setAttribute("data-csg-action", "chat.imported.select");
    select.setAttribute("aria-label", "Imported Antigravity conversations");
    const convs = this.data?.conversations || [];
    convs.forEach((c, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = `${c.title} (${c.step_count} steps)`;
      if (idx === this.activeChatIndex) opt.selected = true;
      select.appendChild(opt);
    });
    select.addEventListener("change", (ev) => this.selectChat(Number(ev.target.value)));
    left.appendChild(select);

    const badge = document.createElement("span");
    badge.className = "text-xs text-muted-foreground";
    badge.textContent = `${this.data?.total_db_conversations || 0} DB summaries`;
    left.appendChild(badge);

    const right = document.createElement("div");
    right.className = "csg-chat-topbar-right";
    const tabMeta = {
      Conversation: { id: "csg-chat-tab-conv", action: "chat.view.conversation" },
      TurnDiff: { id: "csg-chat-tab-diff", action: "chat.view.turn_diff" },
      ConversationFiles: { id: "csg-chat-tab-files", action: "chat.view.files" },
      Empty: { id: "", action: "chat.view.empty" }
    };
    for (const v of ["Conversation", "TurnDiff", "ConversationFiles", "Empty"]) {
      const btn = document.createElement("button");
      btn.type = "button";
      if (tabMeta[v].id) btn.id = tabMeta[v].id;
      btn.setAttribute("data-csg-action", tabMeta[v].action);
      btn.className = "csg-chat-tab" + (this.activeView === v ? " is-active" : "");
      btn.textContent = v;
      btn.addEventListener("click", () => this.setView(v));
      right.appendChild(btn);
    }

    const streamBtn = document.createElement("button");
    streamBtn.type = "button";
    streamBtn.className = "csg-chat-tab" + (this.streaming ? " is-active" : "");
    streamBtn.textContent = this.streaming ? "Streaming: ON" : "Working";
    streamBtn.addEventListener("click", () => {
      this.streaming = !this.streaming;
      this.render();
    });
    right.appendChild(streamBtn);

    topbar.appendChild(left);
    topbar.appendChild(right);
    shell.appendChild(topbar);

    /* Scroll container */
    const scroller = document.createElement("main");
    scroller.id = "csg-chat-scroller";
    scroller.className = "csg-chat-scroller";
    this.scrollerEl = scroller;

    if (this.activeView === "Empty" || !this.activeChat) {
      scroller.appendChild(this.renderEmptyState());
    } else if (this.activeView === "TurnDiff") {
      scroller.appendChild(this.renderTurnDiff());
    } else if (this.activeView === "ConversationFiles") {
      scroller.appendChild(this.renderConversationFiles());
    } else {
      const { timeline, thread } = this.renderConversation(this.activeChat);
      scroller.appendChild(timeline);
      scroller.appendChild(thread);
    }

    shell.appendChild(scroller);

    /* Floating scroll-to-bottom anchor button (100px threshold from main.js @5062502) */
    const scrollBtn = document.createElement("button");
    scrollBtn.type = "button";
    scrollBtn.id = "csg-scroll-bottom-btn";
    scrollBtn.setAttribute("data-csg-action", "chat.scroll.bottom");
    scrollBtn.className = "csg-scroll-bottom-btn";
    scrollBtn.textContent = formatScrollToBottomLabel(0);
    scrollBtn.addEventListener("click", () => {
      this.autoScroll = true;
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
    });
    this.scrollBtnEl = scrollBtn;
    shell.appendChild(scrollBtn);

    scroller.addEventListener("scroll", () => this.handleScroll());
    this.rootEl.appendChild(shell);

    if (this.autoScroll && this.activeView === "Conversation") {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  handleScroll() {
    if (!this.scrollerEl || !this.scrollBtnEl) return;
    const dist = this.scrollerEl.scrollHeight - this.scrollerEl.scrollTop - this.scrollerEl.clientHeight;
    this.autoScroll = dist <= AUTO_SCROLL_THRESHOLD_PX;
    this.scrollBtnEl.classList.toggle("is-visible", dist > SCROLL_BTN_THRESHOLD_PX);
  }

  renderEmptyState() {
    const wrap = document.createElement("div");
    wrap.className = "csg-empty-wrap";
    wrap.dataset.csgEmpty = "greeting";
    wrap.innerHTML = GREETING_MARK_SVG;
    const h1 = document.createElement("h1");
    h1.className = "home-greeting-title csg-empty-title";
    h1.textContent = getChatMessage("2438941963566848969", { FIRST_NAME: "Darcy" });
    wrap.appendChild(h1);
    return wrap;
  }

  emitAction(name, detail) {
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent(name, { detail, cancelable: true }));
    }
  }

  revertToTurn(idx) {
    const chat = this.activeChat;
    if (!chat || idx < 0 || idx >= chat.turns.length) return;
    const removed = chat.turns.splice(idx);
    chat.step_count = chat.turns.length;
    this.emitAction("csg:chat:revert", {
      conversationId: chat.conversation_id,
      stepIndex: removed[0]?.step_index ?? idx,
      restoredText: removed[0]?.content || ""
    });
    this.render();
  }

  forkFromTurn(idx) {
    const chat = this.activeChat;
    if (!chat || idx < 0 || idx >= chat.turns.length) return;
    const forkedTurns = chat.turns.slice(0, idx + 1).map((t) => ({ ...t }));
    const forked = {
      ...chat,
      conversation_id: `${chat.conversation_id}-fork-${Date.now().toString(36)}`,
      title: `${chat.title} (fork)`,
      status: "CASCADE_RUN_STATUS_IDLE",
      step_count: forkedTurns.length,
      turns: forkedTurns
    };
    this.data.conversations.unshift(forked);
    this.activeChatIndex = 0;
    this.emitAction("csg:chat:fork", {
      sourceConversationId: chat.conversation_id,
      conversationId: forked.conversation_id,
      stepIndex: forkedTurns[forkedTurns.length - 1]?.step_index ?? idx
    });
    this.render();
  }

  setFeedback(idx, dir) {
    const chat = this.activeChat;
    if (!chat || !chat.turns[idx]) return;
    const turn = chat.turns[idx];
    turn.feedback = turn.feedback === dir ? null : dir;
    this.emitAction("csg:chat:feedback", {
      conversationId: chat.conversation_id,
      stepIndex: turn.step_index,
      feedback: turn.feedback
    });
    this.render();
  }

  sendMessage(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return null;
    if (!this.activeChat) {
      if (!this.data.conversations) this.data.conversations = [];
      this.data.conversations.unshift({
        conversation_id: `local-${Date.now().toString(36)}`,
        title: trimmed.slice(0, 48),
        preview: trimmed.slice(0, 120),
        status: "CASCADE_RUN_STATUS_RUNNING",
        step_count: 0,
        last_modified_time: new Date().toISOString(),
        turns: []
      });
      this.activeChatIndex = 0;
    }
    const chat = this.activeChat;
    const turn = {
      step_index: chat.turns.length,
      role: "user",
      type: "USER_INPUT",
      status: "DONE",
      created_at: new Date().toISOString(),
      content: trimmed
    };
    chat.turns.push(turn);
    chat.step_count = chat.turns.length;
    this.streaming = true;
    this.activeView = "Conversation";
    this.autoScroll = true;
    this.emitAction("csg:chat:send", {
      conversationId: chat.conversation_id,
      stepIndex: turn.step_index,
      text: trimmed
    });
    this.render();
    return turn;
  }

  appendStreamChunk(chunk, model = "") {
    const chat = this.activeChat;
    if (!chat) return;
    let last = chat.turns[chat.turns.length - 1];
    if (!last || last.role !== "assistant") {
      last = {
        step_index: chat.turns.length,
        role: "assistant",
        type: "PLANNER_RESPONSE",
        status: "RUNNING",
        created_at: new Date().toISOString(),
        model,
        content: ""
      };
      chat.turns.push(last);
    }
    last.content = (last.content || "") + String(chunk || "");
    this.streaming = true;
    this.render();
  }

  finishStream() {
    const chat = this.activeChat;
    if (chat) {
      chat.status = "CASCADE_RUN_STATUS_IDLE";
      const last = chat.turns[chat.turns.length - 1];
      if (last && last.role === "assistant") last.status = "DONE";
    }
    this.streaming = false;
    this.render();
  }

  closeContextMenu() {
    if (this.ctxMenuEl && this.ctxMenuEl.parentNode) {
      this.ctxMenuEl.parentNode.removeChild(this.ctxMenuEl);
    }
    this.ctxMenuEl = null;
  }

  openContextMenu(ev, detail, items) {
    ev.preventDefault();
    ev.stopPropagation();
    this.closeContextMenu();
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      const evt = new CustomEvent("csg:contextmenu", {
        detail: { ...detail, x: ev.clientX, y: ev.clientY, items: items.map((it) => it.id || it.label) },
        cancelable: true
      });
      if (!window.dispatchEvent(evt)) return; /* handled by ctx-chat */
    }
    const menu = document.createElement("div");
    menu.className = "csg-ctx-menu";
    menu.setAttribute("role", "menu");
    menu.style.left = `${Math.min(ev.clientX, Math.max(8, window.innerWidth - 220))}px`;
    menu.style.top = `${Math.min(ev.clientY, Math.max(8, window.innerHeight - items.length * 32 - 16))}px`;
    for (const it of items) {
      if (it.separator) {
        const sep = document.createElement("div");
        sep.className = "csg-ctx-sep";
        menu.appendChild(sep);
        continue;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csg-ctx-item";
      btn.setAttribute("role", "menuitem");
      btn.textContent = it.label;
      btn.addEventListener("click", () => {
        this.closeContextMenu();
        it.action();
      });
      menu.appendChild(btn);
    }
    document.body.appendChild(menu);
    this.ctxMenuEl = menu;
    const onDismiss = () => {
      this.closeContextMenu();
      window.removeEventListener("click", onDismiss);
      window.removeEventListener("keydown", onEsc);
    };
    const onEsc = (kev) => { if (kev.key === "Escape") onDismiss(); };
    setTimeout(() => {
      window.addEventListener("click", onDismiss);
      window.addEventListener("keydown", onEsc);
    }, 0);
  }

  renderConversation(chat) {
    const timeline = document.createElement("nav");
    timeline.id = "csg-chat-timeline";
    timeline.className = "csg-chat-timeline";
    timeline.setAttribute("aria-label", "Conversation turns");

    const thread = document.createElement("div");
    thread.id = "csg-chat-thread";
    thread.className = "csg-chat-thread";

    let firstAssistantBound = false;
    let firstUserBound = false;

    chat.turns.forEach((turn, idx) => {
      const turnId = `csg-turn-${idx}`;
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "csg-timeline-dot" + (idx === chat.turns.length - 1 ? " is-active" : "");
      dot.title = `${turn.role} step ${turn.step_index}`;
      dot.addEventListener("click", () => {
        const el = document.getElementById(turnId);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      timeline.appendChild(dot);

      const art = document.createElement("article");
      const isFirstUser = turn.role === "user" && !firstUserBound;
      const isFirstAssistant = turn.role !== "user" && !firstAssistantBound;
      if (isFirstUser) firstUserBound = true;
      if (isFirstAssistant) firstAssistantBound = true;
      if (isFirstAssistant) art.id = "csg-msg-assistant-0";
      else if (isFirstUser) art.id = "csg-msg-user-1";
      art.dataset.turnId = turnId;
      art.className = turn.role === "user" ? "csg-msg csg-msg-user" : "csg-msg csg-msg-assistant";
      art.dataset.stepIndex = String(turn.step_index);
      art.addEventListener("contextmenu", (ev) => {
        const copyText = turn.content || "";
        const items = [
          { id: "copy-message", label: "Copy message", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(copyText).catch(() => {}); } },
          { id: "fork-turn", label: "Fork conversation from here", action: () => this.forkFromTurn(idx) },
          { separator: true },
          { id: "revert-turn", label: "Revert to this step", action: () => this.revertToTurn(idx) }
        ];
        this.openContextMenu(ev, { targetKind: "chat-message", role: turn.role, conversationId: chat.conversation_id, stepIndex: turn.step_index, text: copyText }, items);
      });

      if (turn.role === "user") {
        const bubble = document.createElement("div");
        if (isFirstUser) bubble.id = "csg-user-bubble-1";
        bubble.className = "csg-user-bubble";
        const hasRichTokens = /@\[(conversation|project|file|skill|agent|swarm):"[^"]+?"\]|(^|\s)\/(?:goal|compact|schedule|browser|plan|grill-me|teamwork|learn|boost|swarm|blunt-rotation|site-auditor|theme|plugin|automation|status|review)\b/.test(turn.content || "");
        if (hasRichTokens) {
          bubble.innerHTML = renderInlineMarkdown(turn.content);
          bubble.querySelectorAll(".csg-mention-chip").forEach((chip) => {
            chip.addEventListener("click", () => {
              const detail = {
                kind: chip.getAttribute("data-mention-kind") || "",
                target: chip.getAttribute("data-mention-target") || "",
                conversationId: chat.conversation_id
              };
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("csg:mention-open", { detail }));
              }
            });
          });
        } else {
          bubble.textContent = turn.content;
        }
        if (turn.queued) {
          const qBadge = document.createElement("span");
          qBadge.className = "csg-queued-badge";
          qBadge.textContent = "Queued";
          bubble.appendChild(qBadge);
        }
        art.appendChild(bubble);

        if (turn.error) {
          const errKind = turn.error_kind ||
            (/mcp/i.test(turn.error) ? "mcp" : /quota|rate|429/i.test(turn.error) ? "quota" : "connection");
          art.appendChild(createInlineErrorBanner({
            kind: errKind,
            message: turn.error,
            onRetry: () => {
              const prevUser = chat.turns.slice(0, idx).reverse().find((t) => t.role === "user");
              if (prevUser) {
                dispatchChatMessage({
                  text: prevUser.content,
                  conversationId: chat.conversation_id,
                  model: turn.model || ""
                }).catch(() => {});
              }
            },
            onDismiss: () => {
              turn.error = "";
              this.render();
            }
          }));
        }

        const actions = document.createElement("div");
        if (isFirstUser) actions.id = "csg-user-actions-1";
        actions.className = "csg-msg-actions";
        const timeSpan = document.createElement("span");
        if (isFirstUser) timeSpan.id = "csg-user-time-1";
        timeSpan.textContent = formatRelativeTime(turn.created_at);
        actions.appendChild(timeSpan);

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        if (isFirstUser) copyBtn.id = "csg-user-copy-1";
        copyBtn.setAttribute("data-csg-action", "chat.message.copy");
        copyBtn.className = "csg-action-btn";
        copyBtn.textContent = "Copy";
        copyBtn.addEventListener("click", () => {
          if (navigator.clipboard) navigator.clipboard.writeText(turn.content).catch(() => {});
          copyBtn.textContent = "Copied";
          setTimeout(() => { copyBtn.textContent = "Copy"; }, 2000);
        });
        const undoBtn = document.createElement("button");
        undoBtn.type = "button";
        if (isFirstUser) undoBtn.id = "csg-user-undo-1";
        undoBtn.setAttribute("data-csg-action", "chat.turn.undo");
        undoBtn.className = "csg-action-btn";
        undoBtn.textContent = "Undo";
        undoBtn.addEventListener("click", () => this.revertToTurn(idx));
        actions.appendChild(copyBtn);
        actions.appendChild(undoBtn);
        art.appendChild(actions);
      } else {
        if (turn.thinking) {
          const tbox = document.createElement("div");
          tbox.className = "csg-thinking-box";
          const tbtn = document.createElement("button");
          tbtn.type = "button";
          if (isFirstAssistant) tbtn.id = "csg-thinking-toggle-0";
          tbtn.setAttribute("data-csg-action", "chat.thinking.toggle");
          tbtn.className = "csg-thinking-toggle";
          tbtn.textContent = formatThinkingLabel({
            isRunning: turn.status === "RUNNING",
            seconds: typeof turn.thinking_seconds === "number" ? turn.thinking_seconds : null
          });
          const tbody = document.createElement("div");
          tbody.className = "csg-thinking-body";
          tbody.style.display = "none";
          tbody.textContent = turn.thinking;
          tbtn.addEventListener("click", () => {
            tbody.style.display = tbody.style.display === "none" ? "block" : "none";
          });
          tbox.appendChild(tbtn);
          tbox.appendChild(tbody);
          art.appendChild(tbox);
        }

        if (turn.tool_calls && turn.tool_calls.length > 0) {
          const pills = document.createElement("div");
          pills.className = "csg-tool-pills";
          for (const tc of turn.tool_calls) {
            const p = document.createElement("span");
            p.className = "csg-tool-pill";
            const summaryText = tc.name === "read_board" && typeof tc.message_count === "number"
              ? formatBoardReadStatus(tc.message_count, "board")
              : (tc.summary || "").slice(0, 64);
            p.innerHTML = `<span class="csg-tool-pill-name">${escapeHtml(tc.name)}</span><span>${escapeHtml(summaryText)}</span>`;
            p.addEventListener("contextmenu", (ev) => {
              this.openContextMenu(ev, { targetKind: "tool-call-card", toolName: tc.name, summary: tc.summary || "", conversationId: chat.conversation_id, stepIndex: turn.step_index }, [
                { id: "copy-tool", label: `Copy ${tc.name} invocation`, action: () => { if (navigator.clipboard) navigator.clipboard.writeText(`${tc.name}: ${tc.summary || ""}`).catch(() => {}); } },
                { id: "open-diff", label: "Open TurnDiff", action: () => this.setView("TurnDiff") }
              ]);
            });
            pills.appendChild(p);
          }
          art.appendChild(pills);
        }

        if (turn.content) {
          const body = document.createElement("div");
          if (isFirstAssistant) body.id = "csg-msg-body-0";
          body.className = "prose markdown csg-msg-body";
          body.appendChild(renderMarkdownToNodes(turn.content));
          if (typeof body.querySelectorAll === "function") {
            body.querySelectorAll(".csg-mention-chip").forEach((chip) => {
              chip.addEventListener("click", () => {
                const detail = {
                  kind: chip.getAttribute("data-mention-kind") || "",
                  target: chip.getAttribute("data-mention-target") || "",
                  conversationId: chat.conversation_id
                };
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new CustomEvent("csg:mention-open", { detail }));
                }
              });
            });
          }
          if (isFirstAssistant && typeof body.querySelector === "function") {
            const ic = body.querySelector("code.csg-inline-code");
            if (ic) ic.id = "csg-inline-code-0";
            const existingCode = body.querySelector(".csg-codeblock");
            if (existingCode) {
              existingCode.id = "csg-codeblock-0";
              const h = existingCode.querySelector(".csg-codeblock-header"); if (h) h.id = "csg-codeblock-hdr-0";
              const l = existingCode.querySelector(".csg-code-lang"); if (l) l.id = "csg-code-lang-0";
              const c = existingCode.querySelector(".csg-code-copy"); if (c) c.id = "csg-code-copy-0";
              const p = existingCode.querySelector(".csg-code-pre"); if (p) p.id = "csg-code-pre-0";
            }
          }
          art.appendChild(body);
        }

        /* Artifact / file card rendered only when the turn carries real touched files */
        const turnFiles = Array.isArray(turn.files) ? turn.files : [];
        if (turnFiles.length > 0) {
          const f = turnFiles[0];
          const card = document.createElement("button");
          card.type = "button";
          card.id = "csg-artifact-card-0";
          card.setAttribute("data-csg-action", "chat.artifact.open");
          card.className = "csg-artifact-card";
          card.innerHTML = `<span id="csg-artifact-title-0" class="text-sm font-medium truncate">${escapeHtml(f.path)}</span><span id="csg-artifact-meta-0" class="text-xs text-muted-foreground"><span class="csg-diff-add">+${f.additions}</span> <span class="csg-diff-del">-${f.deletions}</span></span>`;
          card.addEventListener("click", () => this.setView("TurnDiff"));
          card.addEventListener("contextmenu", (ev) => {
            this.openContextMenu(ev, { targetKind: "artifact-card", path: f.path, conversationId: chat.conversation_id }, [
              { id: "open-diff", label: "Open in TurnDiff", action: () => this.setView("TurnDiff") },
              { id: "open-files", label: "Show in ConversationFiles", action: () => this.setView("ConversationFiles") },
              { id: "copy-path", label: "Copy file path", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(f.path).catch(() => {}); } }
            ]);
          });
          art.appendChild(card);
        }

        if (turn.error) {
          const errKind = turn.error_kind ||
            (/mcp/i.test(turn.error) ? "mcp" : /quota|rate|429/i.test(turn.error) ? "quota" : "connection");
          art.appendChild(createInlineErrorBanner({
            kind: errKind,
            message: turn.error,
            onRetry: () => {
              const prevUser = chat.turns.slice(0, idx).reverse().find((t) => t.role === "user");
              if (prevUser) {
                dispatchChatMessage({
                  text: prevUser.content,
                  conversationId: chat.conversation_id,
                  model: turn.model || ""
                }).catch(() => {});
              }
            },
            onDismiss: () => {
              turn.error = "";
              this.render();
            }
          }));
        }

        const actions = document.createElement("div");
        if (isFirstAssistant) actions.id = "csg-msg-actions-0";
        actions.className = "csg-msg-actions";
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        if (isFirstAssistant) copyBtn.id = "csg-act-copy-0";
        copyBtn.setAttribute("data-csg-action", "chat.message.copy");
        copyBtn.className = "csg-action-btn";
        copyBtn.textContent = "Copy";
        copyBtn.addEventListener("click", () => {
          if (navigator.clipboard) navigator.clipboard.writeText(turn.content || "").catch(() => {});
          copyBtn.textContent = "Copied";
          setTimeout(() => { copyBtn.textContent = "Copy"; }, 2000);
        });
        actions.appendChild(copyBtn);

        const forkBtn = document.createElement("button");
        forkBtn.type = "button";
        if (isFirstAssistant) forkBtn.id = "csg-act-fork-0";
        forkBtn.setAttribute("data-csg-action", "chat.turn.fork");
        forkBtn.setAttribute("aria-label", getChatMessage("6349591039363328137"));
        forkBtn.className = "csg-action-btn";
        forkBtn.textContent = getChatMessage("6349591039363328137");
        forkBtn.addEventListener("click", () => this.forkFromTurn(idx));
        actions.appendChild(forkBtn);

        const goodBtn = document.createElement("button");
        goodBtn.type = "button";
        if (isFirstAssistant) goodBtn.id = "csg-act-up-0";
        goodBtn.setAttribute("data-csg-action", "chat.feedback.up");
        goodBtn.setAttribute("aria-label", getChatMessage("5351701614056809666"));
        goodBtn.className = "csg-action-btn" + (turn.feedback === "up" ? " is-active" : "");
        goodBtn.textContent = getChatMessage("5351701614056809666");
        goodBtn.addEventListener("click", () => this.setFeedback(idx, "up"));
        actions.appendChild(goodBtn);

        const badBtn = document.createElement("button");
        badBtn.type = "button";
        if (isFirstAssistant) badBtn.id = "csg-act-down-0";
        badBtn.setAttribute("data-csg-action", "chat.feedback.down");
        badBtn.setAttribute("aria-label", getChatMessage("2873013010102492996"));
        badBtn.className = "csg-action-btn" + (turn.feedback === "down" ? " is-active" : "");
        badBtn.textContent = getChatMessage("2873013010102492996");
        badBtn.addEventListener("click", () => this.setFeedback(idx, "down"));
        actions.appendChild(badBtn);

        const meta = document.createElement("span");
        if (isFirstAssistant) meta.id = "csg-act-time-0";
        meta.textContent = `${formatRelativeTime(turn.created_at)}${turn.model ? " | " + turn.model : ""}`;
        actions.appendChild(meta);
        art.appendChild(actions);
      }

      thread.appendChild(art);
    });

    /* Streaming state: verbatim shimmer DOM from parity/reverse/bundles/main.js @4099477 */
    if (this.streaming || chat.status === "CASCADE_RUN_STATUS_RUNNING") {
      const shimmer = document.createElement("span");
      shimmer.id = "csg-streaming-shimmer";
      shimmer.className = "animate-shimmer-text text-sm text-muted-foreground";
      shimmer.innerHTML = '<span id="csg-shimmer-mask" class="shimmer-text-mask"><span id="csg-shimmer-track" class="shimmer-text-track"><span id="csg-shimmer-content" class="shimmer-text-content">Working</span></span></span>';
      thread.appendChild(shimmer);
    }

    if (this.showBanner) {
      const banner = document.createElement("div");
      banner.id = "csg-status-banner";
      banner.className = "csg-status-banner";
      banner.innerHTML = '<span>Lost connection to the language server. Agent features may not work.</span>';
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.id = "csg-status-dismiss";
      dismiss.setAttribute("data-csg-action", "chat.banner.dismiss");
      dismiss.className = "csg-action-btn";
      dismiss.textContent = "Dismiss";
      dismiss.addEventListener("click", () => {
        this.showBanner = false;
        this.render();
      });
      banner.appendChild(dismiss);
      thread.appendChild(banner);
    }

    return { timeline, thread };
  }

  renderTurnDiff() {
    const wrap = document.createElement("div");
    wrap.className = "csg-surface-wide";
    const diffs = this.data?.diffs || [];
    const totalAdd = diffs.reduce((s, d) => s + (d.additions || 0), 0);
    const totalDel = diffs.reduce((s, d) => s + (d.deletions || 0), 0);

    const hdr = document.createElement("div");
    hdr.className = "flex items-center justify-between pb-3 border-b border-border";
    hdr.innerHTML = `<h2 class="text-base font-medium">Turn Diff (${diffs.length} files)</h2><span class="text-xs font-mono"><span class="csg-diff-add">+${totalAdd}</span> <span class="csg-diff-del">-${totalDel}</span></span>`;
    wrap.appendChild(hdr);

    for (const d of diffs) {
      if (typeof window !== "undefined" && window.CsgEditorSurface && typeof window.CsgEditorSurface.renderDiffCardHtml === "function") {
        const host = document.createElement("div");
        host.innerHTML = window.CsgEditorSurface.renderDiffCardHtml(d, { compact: true });
        wrap.appendChild(host);
        continue;
      }
      const card = document.createElement("div");
      card.className = "csg-diff-file";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csg-diff-file-hdr";
      btn.innerHTML = `<span class="font-mono">${escapeHtml(d.path)}</span><span class="text-xs font-mono"><span class="csg-diff-add">+${d.additions}</span> <span class="csg-diff-del">-${d.deletions}</span></span>`;
      const pre = document.createElement("div");
      pre.className = "csg-diff-hunk";
      let ln = 1;
      for (const rawLine of (d.hunk || "").split("\n")) {
        const row = document.createElement("div");
        const isAdd = rawLine.startsWith("+") && !rawLine.startsWith("+++");
        const isDel = rawLine.startsWith("-") && !rawLine.startsWith("---");
        const isHunk = rawLine.startsWith("@@");
        row.className = "csg-diff-line" + (isAdd ? " is-add" : isDel ? " is-del" : isHunk ? " is-hunk" : "");
        const mark = isAdd ? "+" : isDel ? "-" : " ";
        row.innerHTML = `<span class="csg-diff-ln">${isHunk ? "" : ln++}</span><span class="agy-sysprompt-diff-mark" data-diff="${isAdd ? "added" : isDel ? "removed" : ""}">${mark}</span><span>${escapeHtml(rawLine)}</span>`;
        pre.appendChild(row);
      }
      btn.addEventListener("click", () => {
        pre.style.display = pre.style.display === "none" ? "block" : "none";
      });
      card.appendChild(btn);
      card.appendChild(pre);
      wrap.appendChild(card);
    }

    return wrap;
  }

  renderConversationFiles() {
    const wrap = document.createElement("div");
    wrap.className = "csg-surface-wide";
    const files = this.data?.files || [];

    const hdr = document.createElement("div");
    hdr.className = "flex items-center justify-between pb-3 border-b border-border";
    hdr.innerHTML = `<h2 class="text-base font-medium">Conversation Files (${files.length})</h2><span class="text-xs text-muted-foreground">max-artifact-width: 56rem</span>`;
    wrap.appendChild(hdr);

    for (const f of files) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "csg-artifact-card";
      card.innerHTML = `<span class="font-mono text-sm truncate">${escapeHtml(f.path)}</span><span class="text-xs text-muted-foreground font-mono">${escapeHtml(f.kind || "file")} | <span class="csg-diff-add">+${f.additions}</span> <span class="csg-diff-del">-${f.deletions}</span></span>`;
      card.addEventListener("click", () => this.setView("TurnDiff"));
      wrap.appendChild(card);
    }

    return wrap;
  }
}

export async function bootChatSurface(rootId = "csg-chat-root", dataUrl = "./captures/imported_chats.json") {
  const rootEl = document.querySelector("[data-csg-chat-root]") || document.getElementById(rootId);
  if (!rootEl) return null;
  const resp = await fetch(dataUrl);
  const data = await resp.json();
  return new ChatSurfaceController(rootEl, data);
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.addEventListener("DOMContentLoaded", () => {
    bootChatSurface().catch((err) => {
      const el = document.querySelector("[data-csg-chat-root]") || document.getElementById("csg-chat-root");
      if (el) el.textContent = `Chat surface load error: ${err.message}`;
    });
  });
}
