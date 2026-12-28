// Zero-dependency, scroll-aware pinned tab preloader and SWR cache.
// Preloads GetCascadeTrajectory and /_agy/persona/state during idle time
// with bounded concurrency, LRU eviction, scroll-pause gating, and secret scrubbing.

export const DEFAULT_MAX_ENTRIES = 64;
export const DEFAULT_MAX_CONCURRENCY = 2;
export const DEFAULT_STALE_MS = 15000;
export const DEFAULT_SCROLL_SETTLE_MS = 350;
export const DEFAULT_TRAJECTORY_RPC =
  "/exa.language_server_pb.LanguageServerService/GetCascadeTrajectory";
export const DEFAULT_ALL_TRAJECTORIES_RPC =
  "/exa.language_server_pb.LanguageServerService/GetAllCascadeTrajectories";
export const DEFAULT_LIST_CONVERSATIONS_RPC =
  "/product.v1.ConversationService/ListConversations";
export const DEFAULT_PERSONA_PATH = "/_agy/persona/state";

const SECRET_KEY_RE =
  /^(apiKey|api_key|token|accessToken|refreshToken|idToken|secret|cookie|cookies|csrf|csrfToken|password|authorization|credential|credentials|syncWord|sessionId|session_id|x-api-key|x-csrf-token)$/i;

const SECRET_HEADER_RE =
  /^(authorization|cookie|set-cookie|x-csrf-token|x-api-key|x-auth-token)$/i;

const MAX_SCRUB_DEPTH = 12;

export function scrubSecrets(val, depth = 0) {
  if (depth > MAX_SCRUB_DEPTH || val === null || typeof val !== "object") {
    return val;
  }
  if (Array.isArray(val)) {
    return val.map((item) => scrubSecrets(item, depth + 1));
  }
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (SECRET_KEY_RE.test(k)) continue;
    out[k] = scrubSecrets(v, depth + 1);
  }
  return out;
}

function scrubHeaders(headers) {
  const safe = {};
  if (!headers) return safe;
  const entries =
    typeof headers.entries === "function"
      ? Array.from(headers.entries())
      : Object.entries(headers);
  for (const [k, v] of entries) {
    if (SECRET_HEADER_RE.test(String(k))) continue;
    safe[String(k)] = String(v);
  }
  return safe;
}

function scrubBodyText(rawText, contentType) {
  const text = String(rawText ?? "");
  const ct = String(contentType || "").toLowerCase();
  const trimmed = text.trim();
  const looksJson =
    ct.includes("application/json") ||
    trimmed.startsWith("{") ||
    trimmed.startsWith("[");
  if (!looksJson) {
    return text;
  }
  try {
    const parsed = JSON.parse(text);
    return JSON.stringify(scrubSecrets(parsed));
  } catch {
    return "";
  }
}

function extractUrlString(input) {
  if (typeof input === "string") return input;
  if (input && typeof input.url === "string") return input.url;
  return "";
}

function extractConvIdFromBody(body) {
  if (!body) return "";
  if (typeof body === "string") {
    try {
      const parsed = JSON.parse(body);
      return String(parsed?.cascadeId || parsed?.conversationId || "");
    } catch {
      return "";
    }
  }
  if (typeof body === "object") {
    return String(body.cascadeId || body.conversationId || "");
  }
  return "";
}

function stripLocalOrigin(rawUrl) {
  const m = String(rawUrl || "").match(
    /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(\/.*)$/
  );
  return m ? m[1] : String(rawUrl || "");
}

export function classifyCacheableRequest(input, init = {}) {
  const rawUrl = stripLocalOrigin(extractUrlString(input));
  if (!rawUrl) return null;

  let pathname = rawUrl;
  let search = "";
  const qIdx = rawUrl.indexOf("?");
  if (qIdx >= 0) {
    pathname = rawUrl.slice(0, qIdx);
    search = rawUrl.slice(qIdx + 1);
  }
  if (pathname.startsWith("http://") || pathname.startsWith("https://")) {
    try {
      const u = new URL(rawUrl);
      pathname = u.pathname;
      search = u.search.startsWith("?") ? u.search.slice(1) : u.search;
    } catch {
      return null;
    }
  }

  // Never cache requests carrying tokens in query params.
  const params = new URLSearchParams(search);
  if (
    params.has("token") ||
    params.has("access_token") ||
    params.has("api_key") ||
    params.has("secret")
  ) {
    return null;
  }

  if (pathname.endsWith("/GetCascadeTrajectory")) {
    const method = String(
      init?.method || (input && typeof input === "object" && input.method) || "POST"
    ).toUpperCase();
    if (method !== "POST" && method !== "GET") return null;
    const convId =
      extractConvIdFromBody(init?.body) ||
      String(params.get("cascadeId") || params.get("conversationId") || "");
    if (!convId) return null;
    return {
      key: `trajectory:${convId}`,
      kind: "trajectory",
      convId,
    };
  }

  if (pathname.endsWith("/GetAllCascadeTrajectories")) {
    const method = String(
      init?.method || (input && typeof input === "object" && input.method) || "POST"
    ).toUpperCase();
    if (method !== "POST" && method !== "GET") return null;
    return {
      key: "all-trajectories",
      kind: "all-trajectories",
      convId: "",
    };
  }

  if (pathname.endsWith("/ListConversations")) {
    const method = String(
      init?.method || (input && typeof input === "object" && input.method) || "POST"
    ).toUpperCase();
    if (method !== "POST" && method !== "GET") return null;
    return {
      key: "list-conversations",
      kind: "list-conversations",
      convId: "",
    };
  }

  if (pathname === DEFAULT_PERSONA_PATH || pathname.endsWith(DEFAULT_PERSONA_PATH)) {
    const method = String(
      init?.method || (input && typeof input === "object" && input.method) || "GET"
    ).toUpperCase();
    if (method !== "GET") return null;
    const convId = String(params.get("conversationId") || "default");
    return {
      key: `persona:${convId}`,
      kind: "persona",
      convId,
    };
  }

  return null;
}

const HOVER_TARGET_SELECTOR =
  'a[href^="/c/"], [data-subagent-id], [data-conversation-id], [data-conv-id]';

const SUBAGENT_SELECTOR =
  '[data-subagent-id], [data-testid*="subagent" i][data-conversation-id]';

export function extractConvIdFromElement(el) {
  if (!el || typeof el !== "object") return "";
  const candidate =
    typeof el.closest === "function" ? el.closest(HOVER_TARGET_SELECTOR) : el;
  if (!candidate || typeof candidate !== "object") return "";
  const getAttr = (name) =>
    typeof candidate.getAttribute === "function"
      ? candidate.getAttribute(name)
      : null;

  const direct =
    getAttr("data-conversation-id") ||
    getAttr("data-subagent-id") ||
    getAttr("data-conv-id") ||
    "";
  if (direct && String(direct).trim()) {
    return String(direct).trim();
  }

  const href = String(getAttr("href") || candidate.href || "");
  const m = href.match(/\/c\/([^/?#]+)/);
  if (m && m[1]) {
    try {
      return decodeURIComponent(m[1]).trim();
    } catch {
      return m[1].trim();
    }
  }
  return "";
}

export function collectVisibleSubagentIds(doc) {
  if (!doc || typeof doc.querySelectorAll !== "function") return [];
  let nodes = [];
  try {
    nodes = Array.from(doc.querySelectorAll(SUBAGENT_SELECTOR));
  } catch {
    return [];
  }
  const seen = new Set();
  const ids = [];
  for (const el of nodes) {
    if (!el || el.hidden === true) continue;
    const ariaHidden =
      typeof el.getAttribute === "function" ? el.getAttribute("aria-hidden") : null;
    if (ariaHidden === "true") continue;
    if (el.style && el.style.display === "none") continue;
    const id = extractConvIdFromElement(el);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function defaultScheduleIdle(cb) {
  if (typeof globalThis.requestIdleCallback === "function") {
    return { type: "idle", id: globalThis.requestIdleCallback(cb) };
  }
  return { type: "timer", id: setTimeout(cb, 0) };
}

function defaultCancelIdle(handle) {
  if (!handle) return;
  if (handle.type === "idle" && typeof globalThis.cancelIdleCallback === "function") {
    globalThis.cancelIdleCallback(handle.id);
    return;
  }
  if (handle.type === "timer") {
    clearTimeout(handle.id);
  }
}

export function createTabPrewarmCache(options = {}) {
  const maxEntries =
    Number.isInteger(options.maxEntries) && options.maxEntries > 0
      ? options.maxEntries
      : DEFAULT_MAX_ENTRIES;
  const maxConcurrency =
    Number.isInteger(options.maxConcurrency) && options.maxConcurrency > 0
      ? options.maxConcurrency
      : DEFAULT_MAX_CONCURRENCY;
  const staleMs =
    typeof options.staleMs === "number" && options.staleMs >= 0
      ? options.staleMs
      : DEFAULT_STALE_MS;
  const scrollSettleMs =
    typeof options.scrollSettleMs === "number" && options.scrollSettleMs >= 0
      ? options.scrollSettleMs
      : DEFAULT_SCROLL_SETTLE_MS;
  const trajectoryRpc = options.trajectoryRpc || DEFAULT_TRAJECTORY_RPC;
  const allTrajectoriesRpc =
    options.allTrajectoriesRpc || DEFAULT_ALL_TRAJECTORIES_RPC;
  const listConversationsRpc =
    options.listConversationsRpc || DEFAULT_LIST_CONVERSATIONS_RPC;
  const personaPath = options.personaPath || DEFAULT_PERSONA_PATH;
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const fetchImpl =
    typeof options.fetchImpl === "function"
      ? options.fetchImpl
      : (...args) => globalThis.fetch(...args);
  const scheduleIdle =
    typeof options.scheduleIdle === "function"
      ? options.scheduleIdle
      : defaultScheduleIdle;
  const cancelIdle =
    typeof options.cancelIdle === "function"
      ? options.cancelIdle
      : defaultCancelIdle;
  const setTimer =
    typeof options.setTimer === "function" ? options.setTimer : setTimeout;
  const clearTimer =
    typeof options.clearTimer === "function" ? options.clearTimer : clearTimeout;

  // Map preserves insertion order: oldest at head, most recently used at tail.
  const entries = new Map();
  const queued = new Map();
  const inFlightKeys = new Set();

  let activeConvId = String(options.activeConvId || "");
  let scrolling = false;
  let scrollTimer = null;
  let idleHandle = null;
  let disposed = false;

  const counters = {
    hits: 0,
    misses: 0,
    staleHits: 0,
    revalidations: 0,
    evictions: 0,
    pausedRefreshes: 0,
    errors: 0,
  };

  function evictIfNeeded() {
    while (entries.size > maxEntries) {
      const oldestKey = entries.keys().next().value;
      if (oldestKey === undefined) break;
      entries.delete(oldestKey);
      counters.evictions += 1;
    }
  }

  function get(key) {
    if (!entries.has(key)) return null;
    const entry = entries.get(key);
    entries.delete(key);
    entries.set(key, entry);
    return entry;
  }

  function set(key, rawEntry) {
    const contentType = String(rawEntry?.contentType || "application/json");
    const safeBody = scrubBodyText(rawEntry?.body ?? "", contentType);
    if (rawEntry?.body && !safeBody) return false;
    const safeHeaders = scrubHeaders(rawEntry?.headers);
    if (!safeHeaders["content-type"] && !safeHeaders["Content-Type"]) {
      safeHeaders["content-type"] = contentType;
    }
    const entry = {
      key,
      convId: String(rawEntry?.convId || ""),
      kind: String(rawEntry?.kind || ""),
      status: Number(rawEntry?.status || 200),
      statusText: String(rawEntry?.statusText || "OK"),
      contentType,
      headers: safeHeaders,
      body: safeBody,
      storedAt: typeof rawEntry?.storedAt === "number" ? rawEntry.storedAt : now(),
    };
    if (entries.has(key)) {
      entries.delete(key);
    }
    entries.set(key, entry);
    evictIfNeeded();
    return true;
  }

  function isStale(entry) {
    if (!entry) return true;
    return now() - entry.storedAt >= staleMs;
  }

  function buildResponse(entry, swrState) {
    const headers = {
      ...entry.headers,
      "x-csg-prewarm": swrState,
    };
    return new Response(entry.body, {
      status: entry.status,
      statusText: entry.statusText,
      headers,
    });
  }

  function pickNextTask() {
    let bestNonActive = null;
    for (const [key, task] of queued.entries()) {
      if (inFlightKeys.has(key)) continue;
      if (task.convId && task.convId === activeConvId) {
        queued.delete(key);
        return task;
      }
      if (!scrolling && !bestNonActive) {
        bestNonActive = task;
      }
    }
    if (bestNonActive) {
      queued.delete(bestNonActive.key);
      return bestNonActive;
    }
    return null;
  }

  function runTask(task) {
    inFlightKeys.add(task.key);
    if (task.isRevalidation) {
      counters.revalidations += 1;
    }
    Promise.resolve()
      .then(() => fetchImpl(task.url, task.init))
      .then(async (res) => {
        if (!res || !res.ok || res.status < 200 || res.status >= 300) return;
        const ct =
          typeof res.headers?.get === "function"
            ? res.headers.get("content-type") || "application/json"
            : "application/json";
        const body = typeof res.text === "function" ? await res.text() : "";
        if (!body) return;
        set(task.key, {
          convId: task.convId,
          kind: task.kind,
          status: res.status,
          statusText: res.statusText || "OK",
          contentType: ct,
          headers: res.headers,
          body,
          storedAt: now(),
        });
      })
      .catch(() => {
        counters.errors += 1;
      })
      .finally(() => {
        inFlightKeys.delete(task.key);
        if (!disposed) {
          schedulePump();
        }
      });
  }

  function drainQueue() {
    idleHandle = null;
    if (disposed) return;
    while (inFlightKeys.size < maxConcurrency) {
      const task = pickNextTask();
      if (!task) break;
      runTask(task);
    }
  }

  function schedulePump() {
    if (disposed || idleHandle !== null) return;
    if (queued.size === 0 || inFlightKeys.size >= maxConcurrency) return;
    let hasEligible = false;
    for (const [key, task] of queued.entries()) {
      if (inFlightKeys.has(key)) continue;
      if (!scrolling || (task.convId && task.convId === activeConvId)) {
        hasEligible = true;
        break;
      }
    }
    if (!hasEligible) return;
    idleHandle = scheduleIdle(drainQueue);
  }

  function enqueue(task) {
    if (disposed || !task || !task.key) return false;
    if (inFlightKeys.has(task.key) || queued.has(task.key)) return false;
    queued.set(task.key, task);
    if (scrolling && task.convId && task.convId !== activeConvId) {
      counters.pausedRefreshes += 1;
      return true;
    }
    schedulePump();
    return true;
  }

  function markScrolling() {
    if (disposed) return;
    scrolling = true;
    if (scrollTimer !== null) {
      clearTimer(scrollTimer);
    }
    scrollTimer = setTimer(() => {
      scrollTimer = null;
      scrolling = false;
      schedulePump();
    }, scrollSettleMs);
  }

  function setActiveConvId(convId) {
    activeConvId = String(convId || "");
    schedulePump();
  }

  function prewarmConv(convId, opts = {}) {
    const id = String(convId || "").trim();
    if (!id) return 0;
    let added = 0;
    const trajKey = `trajectory:${id}`;
    if (!entries.has(trajKey) || isStale(entries.get(trajKey))) {
      if (
        enqueue({
          key: trajKey,
          kind: "trajectory",
          convId: id,
          url: trajectoryRpc,
          init: {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ cascadeId: id }),
          },
          isRevalidation: entries.has(trajKey),
        })
      ) {
        added += 1;
      }
    }
    if (opts.includePersona !== false) {
      const personaKey = `persona:${id}`;
      if (!entries.has(personaKey) || isStale(entries.get(personaKey))) {
        if (
          enqueue({
            key: personaKey,
            kind: "persona",
            convId: id,
            url: `${personaPath}?conversationId=${encodeURIComponent(id)}`,
            init: {
              method: "GET",
              credentials: "include",
            },
            isRevalidation: entries.has(personaKey),
          })
        ) {
          added += 1;
        }
      }
    }
    return added;
  }

  function prewarmSubagents(items) {
    if (!Array.isArray(items)) return 0;
    const seen = new Set();
    let added = 0;
    for (const item of items) {
      const id =
        typeof item === "string" ? item.trim() : String(item?.id || "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      added += prewarmConv(id, { includePersona: false });
    }
    return added;
  }

  function prewarmGlobals() {
    let added = 0;
    if (!entries.has("all-trajectories") || isStale(entries.get("all-trajectories"))) {
      if (
        enqueue({
          key: "all-trajectories",
          kind: "all-trajectories",
          convId: "",
          url: allTrajectoriesRpc,
          init: {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: "{}",
          },
          isRevalidation: entries.has("all-trajectories"),
        })
      ) {
        added += 1;
      }
    }
    if (
      !entries.has("list-conversations") ||
      isStale(entries.get("list-conversations"))
    ) {
      if (
        enqueue({
          key: "list-conversations",
          kind: "list-conversations",
          convId: "",
          url: listConversationsRpc,
          init: {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: "{}",
          },
          isRevalidation: entries.has("list-conversations"),
        })
      ) {
        added += 1;
      }
    }
    return added;
  }

  function prewarmPinned(items) {
    if (!Array.isArray(items)) return 0;
    const seen = new Set();
    let added = 0;
    for (const item of items) {
      const convId =
        typeof item === "string" ? item.trim() : String(item?.id || "").trim();
      if (!convId || seen.has(convId)) continue;
      seen.add(convId);
      added += prewarmConv(convId, { includePersona: true });
    }
    return added;
  }

  function fetchSWR(input, init, fallbackFetch) {
    const doFetch = typeof fallbackFetch === "function" ? fallbackFetch : fetchImpl;
    const meta = classifyCacheableRequest(input, init);
    if (!meta) {
      return doFetch(input, init);
    }

    const cached = get(meta.key);
    if (cached) {
      if (isStale(cached)) {
        counters.staleHits += 1;
        const url = extractUrlString(input);
        const reqInit = init ? { ...init } : { method: meta.kind === "persona" ? "GET" : "POST" };
        enqueue({
          key: meta.key,
          kind: meta.kind,
          convId: meta.convId,
          url: stripLocalOrigin(url) || url,
          init: reqInit,
          isRevalidation: true,
        });
        return Promise.resolve(buildResponse(cached, "stale"));
      }
      counters.hits += 1;
      return Promise.resolve(buildResponse(cached, "hit"));
    }

    counters.misses += 1;
    return Promise.resolve(doFetch(input, init)).then((res) => {
      if (res && res.ok && res.status >= 200 && res.status < 300) {
        const ct =
          typeof res.headers?.get === "function"
            ? res.headers.get("content-type") || "application/json"
            : "application/json";
        if (typeof res.clone === "function") {
          res
            .clone()
            .text()
            .then((body) => {
              if (!body) return;
              set(meta.key, {
                convId: meta.convId,
                kind: meta.kind,
                status: res.status,
                statusText: res.statusText || "OK",
                contentType: ct,
                headers: res.headers,
                body,
                storedAt: now(),
              });
            })
            .catch(() => {});
        }
      }
      return res;
    });
  }

  function dispose() {
    disposed = true;
    if (scrollTimer !== null) {
      clearTimer(scrollTimer);
      scrollTimer = null;
    }
    if (idleHandle !== null) {
      cancelIdle(idleHandle);
      idleHandle = null;
    }
    queued.clear();
  }

  return {
    get size() {
      return entries.size;
    },
    get,
    set,
    has: (key) => entries.has(key),
    delete: (key) => entries.delete(key),
    clear: () => {
      entries.clear();
      queued.clear();
    },
    keys: () => Array.from(entries.keys()),
    isStale,
    isScrolling: () => scrolling,
    markScrolling,
    setActiveConvId,
    enqueue,
    prewarmConv,
    prewarmSubagents,
    prewarmGlobals,
    prewarmPinned,
    fetchSWR,
    drainQueue,
    stats: () => ({
      size: entries.size,
      maxEntries,
      maxConcurrency,
      hits: counters.hits,
      misses: counters.misses,
      staleHits: counters.staleHits,
      revalidations: counters.revalidations,
      evictions: counters.evictions,
      pausedRefreshes: counters.pausedRefreshes,
      errors: counters.errors,
      inFlight: inFlightKeys.size,
      queued: queued.size,
      scrolling,
      activeConvId,
    }),
    dispose,
  };
}

export function installTabPrewarm(win, options = {}) {
  if (!win) return null;
  if (win.__csgTabPrewarm) {
    if (Array.isArray(options.pinnedTabs) && options.pinnedTabs.length > 0) {
      win.__csgTabPrewarm.prewarmPinned(options.pinnedTabs);
    }
    return win.__csgTabPrewarm;
  }

  const origFetch =
    typeof options.fetchImpl === "function"
      ? options.fetchImpl
      : typeof win.fetch === "function"
        ? win.fetch.bind(win)
        : (...args) => globalThis.fetch(...args);

  const scheduleIdle =
    typeof options.scheduleIdle === "function"
      ? options.scheduleIdle
      : typeof win.requestIdleCallback === "function"
        ? (cb) => ({ type: "idle", id: win.requestIdleCallback(cb) })
        : (cb) => ({ type: "timer", id: setTimeout(cb, 0) });

  const cancelIdle =
    typeof options.cancelIdle === "function"
      ? options.cancelIdle
      : typeof win.cancelIdleCallback === "function"
        ? (h) => {
            if (h?.type === "idle") win.cancelIdleCallback(h.id);
            else if (h?.type === "timer") clearTimeout(h.id);
          }
        : defaultCancelIdle;

  const cache = createTabPrewarmCache({
    ...options,
    fetchImpl: origFetch,
    scheduleIdle,
    cancelIdle,
  });

  const onScroll = () => cache.markScrolling();
  const onPointerEnter = (ev) => {
    const convId = extractConvIdFromElement(ev?.target);
    if (!convId) return;
    cache.prewarmConv(convId, { includePersona: false });
  };
  if (typeof win.addEventListener === "function") {
    win.addEventListener("scroll", onScroll, { passive: true });
  }
  if (win.document && typeof win.document.addEventListener === "function") {
    win.document.addEventListener("scroll", onScroll, {
      passive: true,
      capture: true,
    });
    win.document.addEventListener("pointerenter", onPointerEnter, {
      passive: true,
      capture: true,
    });
  }

  const prewarmVisibleSubagents = () =>
    cache.prewarmSubagents(collectVisibleSubagentIds(win.document));

  const wrappedFetch = (input, init) => cache.fetchSWR(input, init, origFetch);
  if (typeof win.fetch === "function") {
    win.fetch = wrappedFetch;
  }

  const dispose = () => {
    cache.dispose();
    if (typeof win.removeEventListener === "function") {
      win.removeEventListener("scroll", onScroll);
    }
    if (win.document && typeof win.document.removeEventListener === "function") {
      win.document.removeEventListener("scroll", onScroll, { capture: true });
      win.document.removeEventListener("pointerenter", onPointerEnter, {
        capture: true,
      });
    }
    if (win.fetch === wrappedFetch) {
      win.fetch = origFetch;
    }
    delete win.__csgTabPrewarm;
  };

  const api = {
    cache,
    prewarmConv: cache.prewarmConv,
    prewarmSubagents: cache.prewarmSubagents,
    prewarmVisibleSubagents,
    prewarmGlobals: cache.prewarmGlobals,
    prewarmPinned: cache.prewarmPinned,
    setActiveConvId: cache.setActiveConvId,
    isScrolling: cache.isScrolling,
    markScrolling: cache.markScrolling,
    stats: cache.stats,
    dispose,
  };

  win.__csgTabPrewarm = api;

  if (options.autoPrewarm !== false) {
    const pinned = Array.isArray(options.pinnedTabs)
      ? options.pinnedTabs
      : Array.isArray(win.__CSG_SSR_PRELOAD__?.pinnedTabs)
        ? win.__CSG_SSR_PRELOAD__.pinnedTabs
        : [];
    if (pinned.length > 0) {
      cache.prewarmPinned(pinned);
    }
    prewarmVisibleSubagents();
  }

  return api;
}
