/*
 * CantSeeGravity Memory-Bounded LRU Chat Store & Instant Scroll-Restore.
 * Zero npm/npx dependencies, zero idle timers, strict memory caps:
 *  - Max 24 cached conversations (LRU eviction of inactive chats)
 *  - Max 60 latest turns per conversation
 *  - Max 8 MiB approximate total payload budget
 *  - Max 64 per-conversation scroll states (scrollTop + atBottom)
 *  - Background pinned-tab pre-warming via requestIdleCallback, max concurrency 2,
 *    with AbortController cancellation and zero polling when document.hidden.
 */

const DEFAULT_MAX_CONVERSATIONS = 24;
const DEFAULT_MAX_TURNS = 60;
const DEFAULT_MAX_BYTES = 8 * 1024 * 1024;
const DEFAULT_MAX_SCROLL_STATES = 64;
const DEFAULT_PREWARM_CONCURRENCY = 2;
const DEFAULT_PREWARM_LIMIT = 30;
const BOTTOM_THRESHOLD_PX = 48;

function estimateTurnBytes(turn) {
  if (!turn || typeof turn !== "object") return 64;
  let bytes = 128;
  if (typeof turn.text === "string") bytes += turn.text.length * 2;
  if (typeof turn.content === "string") bytes += turn.content.length * 2;
  if (typeof turn.thinking === "string") bytes += turn.thinking.length * 2;
  if (Array.isArray(turn.tool_calls)) bytes += turn.tool_calls.length * 96;
  if (Array.isArray(turn.attachments)) bytes += turn.attachments.length * 256;
  return bytes;
}

function estimateEntryBytes(turns) {
  let total = 256;
  for (let i = 0; i < turns.length; i++) {
    total += estimateTurnBytes(turns[i]);
  }
  return total;
}

function turnSeqOf(turn, fallbackIdx) {
  if (!turn || typeof turn !== "object") return fallbackIdx;
  if (typeof turn.seq === "number" && Number.isFinite(turn.seq)) return turn.seq;
  if (typeof turn.step_index === "number" && Number.isFinite(turn.step_index)) return turn.step_index;
  return fallbackIdx;
}

function parseSseTurnsFromText(sseText) {
  const turns = [];
  let status = "idle";
  let lastSeq = 0;
  const blocks = String(sseText || "").split(/\r?\n\r?\n/);
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i].trim();
    if (!block) continue;
    let evName = "message";
    const dataLines = [];
    const lines = block.split(/\r?\n/);
    for (let j = 0; j < lines.length; j++) {
      const line = lines[j];
      if (line.startsWith("event:")) evName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
    }
    if (!dataLines.length) continue;
    let payload;
    try {
      payload = JSON.parse(dataLines.join("\n"));
    } catch (_) {
      continue;
    }
    if (evName === "turn" || evName === "message") {
      if (payload && typeof payload === "object") {
        const s = turnSeqOf(payload, turns.length + 1);
        if (s > lastSeq) lastSeq = s;
        if (typeof payload.status === "string" && payload.status) status = payload.status;
        turns.push(payload);
      }
    } else if (evName === "meta" || evName === "done" || evName === "status") {
      if (payload && typeof payload.status === "string" && payload.status) {
        status = payload.status;
      }
      if (payload && typeof payload.last_seq === "number" && payload.last_seq > lastSeq) {
        lastSeq = payload.last_seq;
      }
    }
  }
  return { turns, status, lastSeq };
}

export function createChatStore(options = {}) {
  const maxConversations = options.maxConversations || DEFAULT_MAX_CONVERSATIONS;
  const maxTurns = options.maxTurns || DEFAULT_MAX_TURNS;
  const maxBytes = options.maxBytes || DEFAULT_MAX_BYTES;
  const maxScrollStates = options.maxScrollStates || DEFAULT_MAX_SCROLL_STATES;
  const prewarmConcurrency = options.prewarmConcurrency || DEFAULT_PREWARM_CONCURRENCY;
  const fetchImpl = options.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);

  /* Insertion-ordered Map acts as O(1) LRU: oldest at front, MRU at back. */
  const entries = new Map();
  const scrollStates = new Map();
  const inflight = new Map();
  let totalBytes = 0;
  let activeCid = "";
  let prewarmAbort = null;

  function touchLru(cid, entry) {
    entries.delete(cid);
    entries.set(cid, entry);
  }

  function evictIfNeeded(protectCid) {
    while (entries.size > maxConversations || totalBytes > maxBytes) {
      let victimKey = null;
      for (const key of entries.keys()) {
        if (key !== activeCid && key !== protectCid) {
          victimKey = key;
          break;
        }
      }
      if (victimKey === null) {
        /* If only protected entries remain and we are over byte cap, drop oldest anyway if > 1. */
        if (entries.size <= 1) break;
        victimKey = entries.keys().next().value;
      }
      const victim = entries.get(victimKey);
      entries.delete(victimKey);
      if (victim) totalBytes = Math.max(0, totalBytes - victim.bytes);
    }
  }

  function setActive(cid) {
    activeCid = cid ? String(cid) : "";
    if (activeCid && entries.has(activeCid)) {
      touchLru(activeCid, entries.get(activeCid));
    }
  }

  function get(cid) {
    if (!cid) return null;
    const key = String(cid);
    const entry = entries.get(key);
    if (!entry) return null;
    touchLru(key, entry);
    return {
      cid: key,
      turns: entry.turns.slice(),
      lastSeq: entry.lastSeq,
      status: entry.status,
      updatedAt: entry.updatedAt,
      bytes: entry.bytes
    };
  }

  function has(cid) {
    return Boolean(cid && entries.has(String(cid)));
  }

  function put(cid, rawTurns, meta = {}) {
    if (!cid) return null;
    const key = String(cid);
    const prev = entries.get(key);
    if (prev) {
      totalBytes = Math.max(0, totalBytes - prev.bytes);
      entries.delete(key);
    }
    const list = Array.isArray(rawTurns) ? rawTurns : [];
    const trimmed = list.length > maxTurns ? list.slice(list.length - maxTurns) : list.slice();
    let lastSeq = typeof meta.lastSeq === "number" ? meta.lastSeq : 0;
    for (let i = 0; i < trimmed.length; i++) {
      const s = turnSeqOf(trimmed[i], i + 1);
      if (s > lastSeq) lastSeq = s;
    }
    const bytes = estimateEntryBytes(trimmed);
    const entry = {
      cid: key,
      turns: trimmed,
      lastSeq,
      status: typeof meta.status === "string" && meta.status ? meta.status : "idle",
      updatedAt: Date.now(),
      bytes
    };
    entries.set(key, entry);
    totalBytes += bytes;
    evictIfNeeded(key);
    return get(key);
  }

  function appendTurns(cid, deltaTurns, meta = {}) {
    if (!cid) return null;
    const key = String(cid);
    const existing = entries.get(key);
    if (!existing) {
      return put(key, deltaTurns, meta);
    }
    const seen = new Set();
    for (let i = 0; i < existing.turns.length; i++) {
      seen.add(turnSeqOf(existing.turns[i], i + 1));
    }
    const merged = existing.turns.slice();
    const incoming = Array.isArray(deltaTurns) ? deltaTurns : [];
    let lastSeq = existing.lastSeq;
    for (let i = 0; i < incoming.length; i++) {
      const t = incoming[i];
      const s = turnSeqOf(t, merged.length + 1);
      if (!seen.has(s)) {
        seen.add(s);
        merged.push(t);
      }
      if (s > lastSeq) lastSeq = s;
    }
    if (typeof meta.lastSeq === "number" && meta.lastSeq > lastSeq) {
      lastSeq = meta.lastSeq;
    }
    return put(key, merged, {
      lastSeq,
      status: meta.status || existing.status
    });
  }

  function remove(cid) {
    if (!cid) return false;
    const key = String(cid);
    const prev = entries.get(key);
    if (!prev) return false;
    entries.delete(key);
    totalBytes = Math.max(0, totalBytes - prev.bytes);
    return true;
  }

  function clear() {
    abortPrewarm();
    entries.clear();
    scrollStates.clear();
    totalBytes = 0;
  }

  function saveScrollState(cid, viewportEl) {
    if (!cid || !viewportEl) return null;
    const key = String(cid);
    const scrollTop = Math.max(0, Number(viewportEl.scrollTop) || 0);
    const scrollHeight = Math.max(0, Number(viewportEl.scrollHeight) || 0);
    const clientHeight = Math.max(0, Number(viewportEl.clientHeight) || 0);
    const distFromBottom = scrollHeight - (scrollTop + clientHeight);
    const atBottom = scrollHeight <= clientHeight || distFromBottom <= BOTTOM_THRESHOLD_PX;
    const state = { scrollTop, atBottom };
    scrollStates.delete(key);
    scrollStates.set(key, state);
    while (scrollStates.size > maxScrollStates) {
      const oldest = scrollStates.keys().next().value;
      scrollStates.delete(oldest);
    }
    return state;
  }

  function getScrollState(cid) {
    if (!cid) return null;
    return scrollStates.get(String(cid)) || null;
  }

  function restoreScrollState(cid, viewportEl) {
    if (!viewportEl) return false;
    const saved = cid ? scrollStates.get(String(cid)) : null;
    if (!saved || saved.atBottom) {
      viewportEl.scrollTop = viewportEl.scrollHeight;
      return true;
    }
    const maxTop = Math.max(0, (viewportEl.scrollHeight || 0) - (viewportEl.clientHeight || 0));
    viewportEl.scrollTop = Math.min(saved.scrollTop, maxTop);
    return true;
  }

  function abortPrewarm() {
    if (prewarmAbort) {
      try { prewarmAbort.abort(); } catch (_) {}
      prewarmAbort = null;
    }
    inflight.clear();
  }

  async function fetchConversationIntoStore(cid, apiBase, signal, limit = DEFAULT_PREWARM_LIMIT) {
    if (!cid || !fetchImpl) return null;
    const key = String(cid);
    if (inflight.has(key)) return inflight.get(key);

    const existing = entries.get(key);
    const base = String(apiBase || "").replace(/\/+$/, "");
    let url = `${base}/api/conversations/stream?id=${encodeURIComponent(key)}&limit=${limit}`;
    if (existing && existing.lastSeq > 0) {
      url += `&since_seq=${existing.lastSeq}`;
    }

    const p = (async () => {
      try {
        const res = await fetchImpl(url, {
          method: "GET",
          credentials: "include",
          headers: { Accept: "text/event-stream, application/json" },
          signal
        });
        if (!res || !res.ok) return null;
        const text = await res.text();
        const parsed = parseSseTurnsFromText(text);
        if (existing && existing.lastSeq > 0) {
          return appendTurns(key, parsed.turns, {
            lastSeq: parsed.lastSeq,
            status: parsed.status
          });
        }
        return put(key, parsed.turns, {
          lastSeq: parsed.lastSeq,
          status: parsed.status
        });
      } catch (_) {
        return null;
      } finally {
        inflight.delete(key);
      }
    })();

    inflight.set(key, p);
    return p;
  }

  function prewarmPinned(cids, apiBase, opts = {}) {
    if (!Array.isArray(cids) || cids.length === 0 || !fetchImpl) {
      return Promise.resolve([]);
    }
    if (typeof document !== "undefined" && document.hidden && !opts.ignoreHidden) {
      return Promise.resolve([]);
    }

    const queue = [];
    const seen = new Set();
    for (let i = 0; i < cids.length; i++) {
      const id = cids[i] ? String(cids[i]) : "";
      if (id && !seen.has(id)) {
        seen.add(id);
        queue.push(id);
      }
    }
    if (queue.length === 0) return Promise.resolve([]);

    abortPrewarm();
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    prewarmAbort = ctrl;
    const signal = ctrl ? ctrl.signal : undefined;
    const limit = opts.limit || DEFAULT_PREWARM_LIMIT;
    const concurrency = Math.max(1, Math.min(opts.concurrency || prewarmConcurrency, queue.length));

    const runQueue = async () => {
      const results = [];
      let cursor = 0;

      const worker = async () => {
        while (cursor < queue.length) {
          if (signal && signal.aborted) return;
          if (typeof document !== "undefined" && document.hidden && !opts.ignoreHidden) return;
          const idx = cursor++;
          const cid = queue[idx];
          const res = await fetchConversationIntoStore(cid, apiBase, signal, limit);
          if (res) results.push(cid);
        }
      };

      const workers = [];
      for (let w = 0; w < concurrency; w++) workers.push(worker());
      await Promise.all(workers);
      if (prewarmAbort === ctrl) prewarmAbort = null;
      return results;
    };

    if (opts.immediate || typeof window === "undefined") {
      return runQueue();
    }

    return new Promise((resolve) => {
      const launch = () => {
        if (signal && signal.aborted) {
          resolve([]);
          return;
        }
        runQueue().then(resolve, () => resolve([]));
      };
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(launch, { timeout: 1200 });
      } else if (typeof window.requestAnimationFrame === "function") {
        window.requestAnimationFrame(() => setTimeout(launch, 0));
      } else {
        setTimeout(launch, 0);
      }
    });
  }

  function stats() {
    return {
      conversationCount: entries.size,
      totalBytes,
      maxConversations,
      maxTurns,
      maxBytes,
      scrollStateCount: scrollStates.size,
      maxScrollStates,
      activeCid
    };
  }

  return {
    get,
    has,
    put,
    set: put,
    appendTurns,
    remove,
    clear,
    setActive,
    saveScrollState,
    getScrollState,
    restoreScrollState,
    prewarmPinned,
    abortPrewarm,
    fetchDelta: (cid, apiBase) => fetchConversationIntoStore(cid, apiBase, undefined, DEFAULT_PREWARM_LIMIT),
    stats
  };
}

if (typeof window !== "undefined") {
  if (!window.CSGChatStore) {
    window.CSGChatStore = createChatStore();
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && window.CSGChatStore) {
          window.CSGChatStore.abortPrewarm();
        }
      });
    }
  }
}
