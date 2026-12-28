import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ALL_TRAJECTORIES_RPC,
  DEFAULT_LIST_CONVERSATIONS_RPC,
  DEFAULT_MAX_ENTRIES,
  DEFAULT_PERSONA_PATH,
  DEFAULT_SCROLL_SETTLE_MS,
  DEFAULT_TRAJECTORY_RPC,
  classifyCacheableRequest,
  collectVisibleSubagentIds,
  createTabPrewarmCache,
  extractConvIdFromElement,
  installTabPrewarm,
  scrubSecrets,
} from "../web/ui/tabs/tab_prewarm.mjs";

function makeFakeIdle() {
  const callbacks = [];
  let seq = 1;
  return {
    schedule(cb) {
      const handle = { id: seq++, cb };
      callbacks.push(handle);
      return handle;
    },
    cancel(handle) {
      const idx = callbacks.indexOf(handle);
      if (idx >= 0) callbacks.splice(idx, 1);
    },
    flush() {
      const batch = callbacks.splice(0, callbacks.length);
      for (const item of batch) item.cb();
    },
    pending() {
      return callbacks.length;
    },
  };
}

function makeFakeTimers() {
  let seq = 1;
  const timers = new Map();
  return {
    set(cb, ms) {
      const id = seq++;
      timers.set(id, { cb, ms });
      return id;
    },
    clear(id) {
      timers.delete(id);
    },
    runAll() {
      const list = Array.from(timers.values());
      timers.clear();
      for (const t of list) t.cb();
    },
    lastDelay() {
      const vals = Array.from(timers.values());
      return vals.length > 0 ? vals[vals.length - 1].ms : null;
    },
    count() {
      return timers.size;
    },
  };
}

function makeFakeWindow(initialPreload = {}) {
  const listeners = new Map();
  const docListeners = new Map();
  const add = (map, type, fn, opts) => {
    if (!map.has(type)) map.set(type, []);
    map.get(type).push({ fn, opts });
  };
  const remove = (map, type, fn) => {
    const arr = map.get(type);
    if (!arr) return;
    map.set(
      type,
      arr.filter((item) => item.fn !== fn)
    );
  };
  return {
    __CSG_SSR_PRELOAD__: initialPreload,
    fetch: async () => new Response("{}", { status: 200 }),
    addEventListener(type, fn, opts) {
      add(listeners, type, fn, opts);
    },
    removeEventListener(type, fn) {
      remove(listeners, type, fn);
    },
    dispatch(type) {
      for (const item of listeners.get(type) || []) item.fn();
    },
    getListeners(type) {
      return listeners.get(type) || [];
    },
    document: {
      addEventListener(type, fn, opts) {
        add(docListeners, type, fn, opts);
      },
      removeEventListener(type, fn) {
        remove(docListeners, type, fn);
      },
      dispatch(type, ev) {
        for (const item of docListeners.get(type) || []) item.fn(ev);
      },
      getListeners(type) {
        return docListeners.get(type) || [];
      },
      querySelectorAll() {
        return [];
      },
    },
  };
}

const tick = () => new Promise((r) => setImmediate(r));

test("instant cache hit returns cached Response in <5ms", async () => {
  const idle = makeFakeIdle();
  let clock = 1000;
  let fetchCalls = 0;

  const cache = createTabPrewarmCache({
    now: () => clock,
    staleMs: 10000,
    scheduleIdle: idle.schedule,
    cancelIdle: idle.cancel,
    fetchImpl: async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({ trajectory: { id: "c1", steps: [1, 2] } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  cache.prewarmPinned(["c1"]);
  idle.flush();
  await tick();
  await tick();

  assert.equal(fetchCalls, 2);
  assert.equal(cache.size, 2);

  const t0 = performance.now();
  const res = await cache.fetchSWR(DEFAULT_TRAJECTORY_RPC, {
    method: "POST",
    body: JSON.stringify({ cascadeId: "c1" }),
  });
  const elapsedMs = performance.now() - t0;

  assert.ok(elapsedMs < 5, `expected cache hit <5ms, got ${elapsedMs.toFixed(2)}ms`);
  assert.equal(res.headers.get("x-csg-prewarm"), "hit");
  const json = await res.json();
  assert.deepEqual(json, { trajectory: { id: "c1", steps: [1, 2] } });
  assert.equal(fetchCalls, 2);
  assert.equal(cache.stats().hits, 1);
  cache.dispose();
});

test("scroll-pause gating pauses non-active background refreshes and resumes after settle", async () => {
  const idle = makeFakeIdle();
  const timers = makeFakeTimers();
  let clock = 1000;
  const fetchedUrls = [];

  const cache = createTabPrewarmCache({
    activeConvId: "active-tab",
    now: () => clock,
    staleMs: 5000,
    scrollSettleMs: DEFAULT_SCROLL_SETTLE_MS,
    scheduleIdle: idle.schedule,
    cancelIdle: idle.cancel,
    setTimer: timers.set,
    clearTimer: timers.clear,
    fetchImpl: async (url, init) => {
      fetchedUrls.push({ url, body: init?.body || "" });
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  cache.markScrolling();
  assert.equal(cache.isScrolling(), true);
  assert.equal(timers.lastDelay(), 350);

  cache.prewarmPinned(["bg-tab"]);
  idle.flush();
  await tick();
  assert.equal(fetchedUrls.length, 0);
  assert.equal(cache.stats().pausedRefreshes, 2);

  // Active tab request is allowed even while scrolling.
  cache.prewarmPinned(["active-tab"]);
  idle.flush();
  await tick();
  await tick();
  assert.equal(fetchedUrls.length, 2);
  assert.ok(fetchedUrls.some((r) => r.body.includes("active-tab")));

  // Once scroll settles after 350ms, queued bg-tab prewarm resumes.
  timers.runAll();
  assert.equal(cache.isScrolling(), false);
  idle.flush();
  await tick();
  await tick();
  assert.equal(fetchedUrls.length, 4);
  assert.ok(fetchedUrls.some((r) => r.body.includes("bg-tab")));
  cache.dispose();
});

test("SWR stale refresh returns stale Response immediately and revalidates in background", async () => {
  const idle = makeFakeIdle();
  let clock = 1000;
  let version = 1;

  const cache = createTabPrewarmCache({
    now: () => clock,
    staleMs: 1000,
    scheduleIdle: idle.schedule,
    cancelIdle: idle.cancel,
    fetchImpl: async () =>
      new Response(JSON.stringify({ version }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  });

  cache.prewarmPinned(["conv-swr"]);
  idle.flush();
  await tick();
  await tick();

  // Advance clock past staleMs and bump server payload.
  clock += 2000;
  version = 2;

  const t0 = performance.now();
  const staleRes = await cache.fetchSWR(
    `${DEFAULT_PERSONA_PATH}?conversationId=conv-swr`,
    { method: "GET" }
  );
  const elapsedMs = performance.now() - t0;

  assert.ok(elapsedMs < 5, `expected stale hit <5ms, got ${elapsedMs.toFixed(2)}ms`);
  assert.equal(staleRes.headers.get("x-csg-prewarm"), "stale");
  assert.deepEqual(await staleRes.json(), { version: 1 });
  assert.equal(cache.stats().staleHits, 1);

  // Flush background revalidation.
  idle.flush();
  await tick();
  await tick();

  assert.equal(cache.stats().revalidations, 1);

  const freshRes = await cache.fetchSWR(
    `${DEFAULT_PERSONA_PATH}?conversationId=conv-swr`,
    { method: "GET" }
  );
  assert.equal(freshRes.headers.get("x-csg-prewarm"), "hit");
  assert.deepEqual(await freshRes.json(), { version: 2 });
  cache.dispose();
});

test("LRU eviction enforces maxEntries bound and default is 64", () => {
  assert.equal(DEFAULT_MAX_ENTRIES, 64);
  const cache = createTabPrewarmCache({ maxEntries: 3 });

  cache.set("k1", { convId: "c1", kind: "persona", body: '{"n":1}' });
  cache.set("k2", { convId: "c2", kind: "persona", body: '{"n":2}' });
  cache.set("k3", { convId: "c3", kind: "persona", body: '{"n":3}' });

  // Touch k1 so k2 becomes the least recently used.
  assert.ok(cache.get("k1"));

  cache.set("k4", { convId: "c4", kind: "persona", body: '{"n":4}' });

  assert.equal(cache.size, 3);
  assert.equal(cache.has("k2"), false);
  assert.equal(cache.has("k1"), true);
  assert.equal(cache.has("k3"), true);
  assert.equal(cache.has("k4"), true);
  assert.equal(cache.stats().evictions, 1);
  cache.dispose();
});

test("concurrency cap keeps at most 2 background requests in flight", async () => {
  const idle = makeFakeIdle();
  let inFlight = 0;
  let maxObserved = 0;
  const resolvers = [];

  const cache = createTabPrewarmCache({
    maxConcurrency: 2,
    scheduleIdle: idle.schedule,
    cancelIdle: idle.cancel,
    fetchImpl: () =>
      new Promise((resolve) => {
        inFlight += 1;
        if (inFlight > maxObserved) maxObserved = inFlight;
        resolvers.push(() => {
          inFlight -= 1;
          resolve(
            new Response(JSON.stringify({ ok: true }), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            })
          );
        });
      }),
  });

  cache.prewarmPinned(["c1", "c2", "c3"]);
  idle.flush();
  await tick();

  assert.equal(maxObserved, 2);
  assert.equal(inFlight, 2);

  while (resolvers.length > 0) {
    const done = resolvers.shift();
    done();
    await tick();
    await tick();
    idle.flush();
    await tick();
  }

  assert.equal(maxObserved, 2);
  assert.equal(cache.size, 6);
  cache.dispose();
});

test("zero secrets or tokens are cached in body, headers, or query params", () => {
  const scrubbed = scrubSecrets({
    ok: true,
    token: "secret-tok",
    apiKey: "sk-123",
    nested: { csrfToken: "x", keep: "yes" },
  });
  assert.deepEqual(scrubbed, { ok: true, nested: { keep: "yes" } });

  const withTokenUrl = classifyCacheableRequest(
    `${DEFAULT_PERSONA_PATH}?conversationId=c1&token=abc`,
    { method: "GET" }
  );
  assert.equal(withTokenUrl, null);

  const cache = createTabPrewarmCache();
  cache.set("persona:c1", {
    convId: "c1",
    kind: "persona",
    contentType: "application/json",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer super-secret",
      Cookie: "sid=secret",
      "X-Safe": "ok",
    },
    body: JSON.stringify({ persona: "nyx", accessToken: "drop-me", cookie: "drop" }),
  });

  const entry = cache.get("persona:c1");
  assert.equal(entry.headers.Authorization, undefined);
  assert.equal(entry.headers.Cookie, undefined);
  assert.equal(entry.headers["X-Safe"], "ok");
  assert.deepEqual(JSON.parse(entry.body), { persona: "nyx" });
  cache.dispose();
});

test("installTabPrewarm attaches passive scroll listeners and intercepts fetch", async () => {
  const idle = makeFakeIdle();
  const timers = makeFakeTimers();
  const win = makeFakeWindow({
    pinnedTabs: [{ id: "pin-1", title: "Pinned 1" }],
  });

  let origCalls = 0;
  win.fetch = async (url) => {
    origCalls += 1;
    return new Response(JSON.stringify({ url: String(url), ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const api = installTabPrewarm(win, {
    scheduleIdle: idle.schedule,
    cancelIdle: idle.cancel,
    setTimer: timers.set,
    clearTimer: timers.clear,
  });

  assert.ok(api);
  assert.equal(win.__csgTabPrewarm, api);

  const scrollListeners = win.getListeners("scroll");
  assert.equal(scrollListeners.length, 1);
  assert.equal(scrollListeners[0].opts.passive, true);

  win.dispatch("scroll");
  assert.equal(api.isScrolling(), true);
  timers.runAll();
  assert.equal(api.isScrolling(), false);

  idle.flush();
  await tick();
  await tick();
  assert.equal(origCalls, 2);

  // Subsequent fetch for pin-1 persona hits cache without invoking origFetch again.
  const res = await win.fetch(`${DEFAULT_PERSONA_PATH}?conversationId=pin-1`);
  assert.equal(res.headers.get("x-csg-prewarm"), "hit");
  assert.equal(origCalls, 2);

  api.dispose();
  assert.equal(win.__csgTabPrewarm, undefined);
  assert.equal(win.getListeners("scroll").length, 0);
  assert.equal(win.document.getListeners("pointerenter").length, 0);
});

test("SWR matcher covers GetCascadeTrajectory, GetAllCascadeTrajectories, ListConversations, and /_agy/persona/state", async () => {
  assert.deepEqual(
    classifyCacheableRequest(DEFAULT_TRAJECTORY_RPC, {
      method: "POST",
      body: JSON.stringify({ cascadeId: "c-123" }),
    }),
    { key: "trajectory:c-123", kind: "trajectory", convId: "c-123" }
  );
  assert.deepEqual(
    classifyCacheableRequest(DEFAULT_ALL_TRAJECTORIES_RPC, {
      method: "POST",
      body: "{}",
    }),
    { key: "all-trajectories", kind: "all-trajectories", convId: "" }
  );
  assert.deepEqual(
    classifyCacheableRequest(DEFAULT_LIST_CONVERSATIONS_RPC, {
      method: "POST",
      body: "{}",
    }),
    { key: "list-conversations", kind: "list-conversations", convId: "" }
  );
  assert.deepEqual(
    classifyCacheableRequest(`${DEFAULT_PERSONA_PATH}?conversationId=c-123`, {
      method: "GET",
    }),
    { key: "persona:c-123", kind: "persona", convId: "c-123" }
  );

  const idle = makeFakeIdle();
  let calls = 0;
  const cache = createTabPrewarmCache({
    scheduleIdle: idle.schedule,
    cancelIdle: idle.cancel,
    fetchImpl: async (url) => {
      calls += 1;
      return new Response(JSON.stringify({ url: String(url) }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    },
  });

  cache.prewarmGlobals();
  idle.flush();
  await tick();
  await tick();
  assert.equal(calls, 2);

  const allRes = await cache.fetchSWR(DEFAULT_ALL_TRAJECTORIES_RPC, {
    method: "POST",
    body: "{}",
  });
  const listRes = await cache.fetchSWR(DEFAULT_LIST_CONVERSATIONS_RPC, {
    method: "POST",
    body: "{}",
  });
  assert.equal(allRes.headers.get("x-csg-prewarm"), "hit");
  assert.equal(listRes.headers.get("x-csg-prewarm"), "hit");
  assert.equal(calls, 2);
  cache.dispose();
});

test("pointerenter hover prefetch warms chat and subagent trajectories", async () => {
  const idle = makeFakeIdle();
  const timers = makeFakeTimers();
  const win = makeFakeWindow();
  const requested = [];

  win.fetch = async (url, init) => {
    requested.push({ url: String(url), body: init?.body || "" });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const makeEl = (attrs) => ({
    getAttribute: (name) => (name in attrs ? attrs[name] : null),
    closest() {
      return this;
    },
  });

  assert.equal(extractConvIdFromElement(makeEl({ href: "/c/chat-42?tab=1" })), "chat-42");
  assert.equal(
    extractConvIdFromElement(makeEl({ "data-subagent-id": "sub-9" })),
    "sub-9"
  );

  const api = installTabPrewarm(win, {
    scheduleIdle: idle.schedule,
    cancelIdle: idle.cancel,
    setTimer: timers.set,
    clearTimer: timers.clear,
  });

  const peListeners = win.document.getListeners("pointerenter");
  assert.equal(peListeners.length, 1);
  assert.equal(peListeners[0].opts.passive, true);
  assert.equal(peListeners[0].opts.capture, true);

  win.document.dispatch("pointerenter", {
    target: makeEl({ href: "/c/hover-chat-1" }),
  });
  win.document.dispatch("pointerenter", {
    target: makeEl({ "data-subagent-id": "hover-sub-2" }),
  });

  idle.flush();
  await tick();
  await tick();

  assert.equal(requested.length, 2);
  assert.ok(requested.some((r) => r.body.includes("hover-chat-1")));
  assert.ok(requested.some((r) => r.body.includes("hover-sub-2")));

  api.dispose();
});

test("visible subagents prewarm when idle and pause during active scroll", async () => {
  const idle = makeFakeIdle();
  const timers = makeFakeTimers();
  const win = makeFakeWindow();
  const requested = [];

  const sub1 = {
    hidden: false,
    getAttribute: (n) => (n === "data-subagent-id" ? "sub-vis-1" : null),
    closest() {
      return this;
    },
  };
  const subHidden = {
    hidden: true,
    getAttribute: (n) => (n === "data-subagent-id" ? "sub-hidden" : null),
    closest() {
      return this;
    },
  };
  const subAriaHidden = {
    hidden: false,
    getAttribute: (n) =>
      n === "data-conversation-id"
        ? "sub-aria-hidden"
        : n === "aria-hidden"
          ? "true"
          : null,
    closest() {
      return this;
    },
  };
  win.document.querySelectorAll = () => [sub1, subHidden, subAriaHidden];

  assert.deepEqual(collectVisibleSubagentIds(win.document), ["sub-vis-1"]);

  win.fetch = async (url, init) => {
    requested.push({ url: String(url), body: init?.body || "" });
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const api = installTabPrewarm(win, {
    autoPrewarm: false,
    scheduleIdle: idle.schedule,
    cancelIdle: idle.cancel,
    setTimer: timers.set,
    clearTimer: timers.clear,
  });

  api.setActiveConvId("main-chat");
  api.markScrolling();
  api.prewarmVisibleSubagents();
  idle.flush();
  await tick();
  assert.equal(requested.length, 0);

  timers.runAll();
  idle.flush();
  await tick();
  await tick();
  assert.equal(requested.length, 1);
  assert.ok(requested[0].body.includes("sub-vis-1"));

  api.dispose();
});
