/*
 * Unit tests for web/ui/providers/puter_provider.js (Puter.js v2 provider).
 * Pure Node ESM with zero external dependencies and mocked browser/SDK globals.
 */
import assert from "node:assert/strict";
import defaultExport, {
  PUTER_SDK_URL,
  PUTER_STORAGE_KEY,
  PUTER_ACCOUNTS_EVENT,
  PUTER_DEFAULT_MODELS,
  loadSdk,
  isSignedIn,
  getUser,
  signIn,
  signOut,
  listModels,
  chat,
  streamChat,
  kvGet,
  kvSet,
  getLastError,
} from "../web/ui/providers/puter_provider.js";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    _dump() {
      return new Map(map);
    },
  };
}

class MockCustomEvent {
  constructor(type, init = {}) {
    this.type = type;
    this.detail = init.detail;
  }
}

function createMockDom() {
  const scripts = [];
  const head = {
    children: scripts,
    appendChild(el) {
      scripts.push(el);
      if (typeof el.onAppend === "function") el.onAppend(el);
      return el;
    },
  };

  const doc = {
    head,
    createElement(tag) {
      const listeners = new Map();
      const attrs = new Map();
      return {
        tagName: String(tag).toUpperCase(),
        src: "",
        async: false,
        setAttribute(k, v) {
          attrs.set(k, String(v));
        },
        getAttribute(k) {
          return attrs.has(k) ? attrs.get(k) : null;
        },
        addEventListener(type, fn) {
          if (!listeners.has(type)) listeners.set(type, []);
          listeners.get(type).push(fn);
        },
        _emit(type) {
          const list = listeners.get(type) || [];
          for (const fn of list) fn();
        },
        _attrs: attrs,
      };
    },
    querySelector(selector) {
      if (selector === 'script[data-csg-puter-sdk="1"]') {
        return scripts.find((s) => s.getAttribute("data-csg-puter-sdk") === "1") || null;
      }
      const match = /^script\[src="(.+)"\]$/.exec(selector);
      if (match) {
        return scripts.find((s) => s.src === match[1]) || null;
      }
      return null;
    },
    _scripts: scripts,
  };

  return doc;
}

function installBrowserEnv({ sdk = undefined, dom = undefined } = {}) {
  const storage = createMemoryStorage();
  const events = [];
  const win = {
    localStorage: storage,
    CustomEvent: MockCustomEvent,
    dispatchEvent(evt) {
      events.push(evt);
      return true;
    },
  };
  if (sdk !== undefined) win.puter = sdk;

  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevCustomEvent = globalThis.CustomEvent;
  const prevLocalStorage = globalThis.localStorage;

  globalThis.window = win;
  if (dom !== undefined) {
    globalThis.document = dom;
  } else {
    delete globalThis.document;
  }
  globalThis.CustomEvent = MockCustomEvent;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    writable: true,
    value: storage,
  });

  const restore = async () => {
    await loadSdk({ sdk: null });
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
    if (prevCustomEvent === undefined) delete globalThis.CustomEvent;
    else globalThis.CustomEvent = prevCustomEvent;
    if (prevLocalStorage === undefined) delete globalThis.localStorage;
    else {
      Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        writable: true,
        value: prevLocalStorage,
      });
    }
  };

  return { win, storage, events, restore };
}

function createMockSdk(overrides = {}) {
  let signedIn = Boolean(overrides.initialSignedIn);
  const kvStore = new Map(overrides.initialKv || []);
  const calls = {
    signIn: 0,
    signOut: 0,
    getUser: 0,
    listModels: 0,
    chat: [],
    kvGet: [],
    kvSet: [],
  };

  const sdk = {
    auth: {
      isSignedIn: () => signedIn,
      signIn: async (authOpts) => {
        calls.signIn += 1;
        if (overrides.onSignIn) return overrides.onSignIn(authOpts, (v) => { signedIn = v; });
        signedIn = true;
        return { success: true };
      },
      signOut: async () => {
        calls.signOut += 1;
        if (overrides.onSignOut) return overrides.onSignOut((v) => { signedIn = v; });
        signedIn = false;
      },
      getUser: async () => {
        calls.getUser += 1;
        if (overrides.onGetUser) return overrides.onGetUser();
        return {
          username: "ada_lovelace",
          email: "ada@example.com",
          avatar_url: "https://example.com/ada.png",
        };
      },
    },
    ai: {
      listModels: async () => {
        calls.listModels += 1;
        if (overrides.onListModels) return overrides.onListModels();
        return [
          { id: "gpt-4o", name: "GPT-4o (Live)", family: "openai" },
          "claude-opus-4-1",
          { id: "llama-3.3-70b", displayName: "Llama 3.3 70B", owned_by: "meta" },
        ];
      },
      chat: async (messages, opts) => {
        calls.chat.push({ messages, opts });
        if (overrides.onChat) return overrides.onChat(messages, opts);
        if (opts && opts.stream) {
          async function* gen() {
            yield { text: "Hello " };
            yield { text: "world" };
            yield "!";
          }
          return gen();
        }
        return { message: { content: "Non-stream reply" } };
      },
    },
    kv: {
      get: async (key) => {
        calls.kvGet.push(key);
        if (overrides.onKvGet) return overrides.onKvGet(key);
        return kvStore.has(key) ? kvStore.get(key) : undefined;
      },
      set: async (key, value) => {
        calls.kvSet.push({ key, value });
        if (overrides.onKvSet) return overrides.onKvSet(key, value);
        kvStore.set(key, value);
      },
    },
  };

  return { sdk, calls, kvStore, setSignedIn: (v) => { signedIn = v; } };
}

async function runTest(name, fn) {
  await fn();
  console.log(`PASS ${name}`);
}

await runTest("exports constants, default export, and browser global", async () => {
  assert.equal(PUTER_SDK_URL, "https://js.puter.com/v2/");
  assert.equal(PUTER_STORAGE_KEY, "csg.puter.account.v1");
  assert.equal(PUTER_ACCOUNTS_EVENT, "csg:accounts-changed");
  assert.ok(Array.isArray(PUTER_DEFAULT_MODELS));
  assert.ok(PUTER_DEFAULT_MODELS.length >= 7);
  assert.ok(Object.isFrozen(PUTER_DEFAULT_MODELS));

  const ids = PUTER_DEFAULT_MODELS.map((m) => m.id);
  for (const required of [
    "gpt-5-nano",
    "gpt-4o",
    "gpt-4o-mini",
    "claude-sonnet-4-5",
    "gemini-2.5-flash",
    "deepseek-chat",
    "o3-mini",
  ]) {
    assert.ok(ids.includes(required), `missing default model ${required}`);
  }
  for (const model of PUTER_DEFAULT_MODELS) {
    assert.equal(model.provider, "puter");
    assert.equal(model.free, true);
    assert.ok(typeof model.name === "string" && model.name.length > 0);
    assert.ok(typeof model.family === "string" && model.family.length > 0);
  }

  for (const key of [
    "PUTER_SDK_URL",
    "PUTER_STORAGE_KEY",
    "PUTER_ACCOUNTS_EVENT",
    "PUTER_DEFAULT_MODELS",
    "loadSdk",
    "isSignedIn",
    "getUser",
    "signIn",
    "signOut",
    "listModels",
    "chat",
    "streamChat",
    "kvGet",
    "kvSet",
    "getLastError",
  ]) {
    assert.ok(key in defaultExport, `default export missing ${key}`);
  }

  // Re-import with window defined to verify window.CSGPuterProvider attachment.
  const prevWindow = globalThis.window;
  globalThis.window = {};
  try {
    const mod = await import(`../web/ui/providers/puter_provider.js?global-check=${Date.now()}`);
    assert.ok(globalThis.window.CSGPuterProvider);
    assert.equal(globalThis.window.CSGPuterProvider.PUTER_SDK_URL, PUTER_SDK_URL);
    assert.equal(globalThis.window.CSGPuterProvider.loadSdk, mod.loadSdk);
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

await runTest("loadSdk: offline Node env without DOM returns null gracefully", async () => {
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  delete globalThis.document;
  delete globalThis.window;
  try {
    await loadSdk({ sdk: null });
    const sdk = await loadSdk();
    assert.equal(sdk, null);
    const err = getLastError();
    assert.equal(err.code, "no_dom");
    assert.equal(err.offline, true);
  } finally {
    if (prevDoc !== undefined) globalThis.document = prevDoc;
    if (prevWin !== undefined) globalThis.window = prevWin;
  }
});

await runTest("loadSdk: supports mock sdk injection and reset", async () => {
  const { sdk } = createMockSdk();
  const loaded = await loadSdk({ sdk });
  assert.equal(loaded, sdk);
  assert.equal(getLastError(), null);

  const invalid = await loadSdk({ sdk: {} });
  assert.equal(invalid, null);
  assert.equal(getLastError().code, "invalid_sdk");

  const reset = await loadSdk({ sdk: null });
  assert.equal(reset, null);
  assert.equal(getLastError(), null);
});

await runTest("loadSdk: idempotent script injection and onload resolution", async () => {
  const dom = createMockDom();
  const { win, restore } = installBrowserEnv({ dom });
  const { sdk } = createMockSdk();
  try {
    const p1 = loadSdk({ timeoutMs: 500 });
    const p2 = loadSdk({ timeoutMs: 500 });
    assert.equal(p1, p2);
    assert.equal(dom._scripts.length, 1);
    assert.equal(dom._scripts[0].src, PUTER_SDK_URL);
    assert.equal(dom._scripts[0].async, true);
    assert.equal(dom._scripts[0].getAttribute("data-csg-puter-sdk"), "1");

    win.puter = sdk;
    dom._scripts[0]._emit("load");

    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1, sdk);
    assert.equal(r2, sdk);
    assert.equal(getLastError(), null);
  } finally {
    await restore();
  }
});

await runTest("loadSdk: script load error, missing global, and timeout guard", async () => {
  const dom1 = createMockDom();
  const env1 = installBrowserEnv({ dom: dom1 });
  try {
    const p = loadSdk({ timeoutMs: 500 });
    dom1._scripts[0]._emit("error");
    assert.equal(await p, null);
    assert.equal(getLastError().code, "sdk_load_failed");
    assert.equal(getLastError().offline, true);
  } finally {
    await env1.restore();
  }

  const dom2 = createMockDom();
  const env2 = installBrowserEnv({ dom: dom2 });
  try {
    const p = loadSdk({ timeoutMs: 500 });
    dom2._scripts[0]._emit("load");
    assert.equal(await p, null);
    assert.equal(getLastError().code, "sdk_unavailable");
  } finally {
    await env2.restore();
  }

  const dom3 = createMockDom();
  const env3 = installBrowserEnv({ dom: dom3 });
  try {
    const p = loadSdk({ timeoutMs: 30 });
    assert.equal(await p, null);
    assert.equal(getLastError().code, "sdk_timeout");
    assert.equal(getLastError().offline, true);
  } finally {
    await env3.restore();
  }
});

await runTest("loadSdk: reuses existing script element without duplicating", async () => {
  const dom = createMockDom();
  const existing = dom.createElement("script");
  existing.src = PUTER_SDK_URL;
  existing.setAttribute("data-csg-puter-sdk", "1");
  dom.head.appendChild(existing);

  const env = installBrowserEnv({ dom });
  const { sdk } = createMockSdk();
  try {
    const p = loadSdk({ timeoutMs: 500 });
    assert.equal(dom._scripts.length, 1);
    env.win.puter = sdk;
    existing._emit("load");
    assert.equal(await p, sdk);
  } finally {
    await env.restore();
  }
});

await runTest("isSignedIn and getUser: live SDK and localStorage fallback", async () => {
  const { sdk, setSignedIn } = createMockSdk({ initialSignedIn: false });
  const env = installBrowserEnv({ sdk });
  try {
    assert.equal(isSignedIn(), false);
    assert.equal(await getUser(), null);

    setSignedIn(true);
    assert.equal(isSignedIn(), true);
    const user = await getUser();
    assert.deepEqual(user, {
      provider: "puter",
      username: "ada_lovelace",
      email: "ada@example.com",
      avatarUrl: "https://example.com/ada.png",
      signedIn: true,
      plan: "Puter",
    });

    // Fallback to cached localStorage account when SDK is absent.
    delete env.win.puter;
    await loadSdk({ sdk: null });
    assert.equal(isSignedIn(), false);
    env.storage.setItem(
      PUTER_STORAGE_KEY,
      JSON.stringify({ username: "cached_dev", email: "c@example.com", signedIn: true }),
    );
    assert.equal(isSignedIn(), true);
    const cachedUser = await getUser();
    assert.deepEqual(cachedUser, {
      provider: "puter",
      username: "cached_dev",
      email: "c@example.com",
      avatarUrl: "",
      signedIn: true,
      plan: "Puter",
    });

    // Corrupt JSON does not crash.
    env.storage.setItem(PUTER_STORAGE_KEY, "{not-json");
    assert.equal(isSignedIn(), false);
    assert.equal(await getUser(), null);
  } finally {
    await env.restore();
  }
});

await runTest("signIn and signOut: persist account and dispatch csg:accounts-changed", async () => {
  const { sdk, calls } = createMockSdk({ initialSignedIn: false });
  const env = installBrowserEnv({ sdk });
  try {
    const res = await signIn({ authOptions: { attempt_temp_user_creation: true } });
    assert.equal(res.ok, true);
    assert.equal(calls.signIn, 1);
    assert.deepEqual(res.account, {
      provider: "puter",
      username: "ada_lovelace",
      email: "ada@example.com",
      avatarUrl: "https://example.com/ada.png",
      signedIn: true,
      plan: "Puter",
    });

    const stored = JSON.parse(env.storage.getItem(PUTER_STORAGE_KEY));
    assert.deepEqual(stored, res.account);
    assert.equal(env.events.length, 1);
    assert.equal(env.events[0].type, PUTER_ACCOUNTS_EVENT);
    assert.deepEqual(env.events[0].detail, {
      provider: "puter",
      action: "signin",
      account: res.account,
    });

    const out = await signOut();
    assert.equal(out.ok, true);
    assert.equal(out.clearedLocal, true);
    assert.equal(calls.signOut, 1);
    assert.equal(env.storage.getItem(PUTER_STORAGE_KEY), null);
    assert.equal(env.events.length, 2);
    assert.deepEqual(env.events[1].detail, {
      provider: "puter",
      action: "signout",
      account: null,
    });
  } finally {
    await env.restore();
  }
});

await runTest("signIn and signOut error paths", async () => {
  // Offline signIn
  const offlineEnv = installBrowserEnv();
  try {
    const res = await signIn();
    assert.equal(res.ok, false);
    assert.equal(res.account, null);
    assert.equal(res.error.offline, true);
    assert.equal(offlineEnv.events.length, 0);
  } finally {
    await offlineEnv.restore();
  }

  // Rejected signIn
  const failSignIn = createMockSdk({
    onSignIn: async () => {
      throw new Error("popup blocked");
    },
  });
  const env2 = installBrowserEnv({ sdk: failSignIn.sdk });
  try {
    const res = await signIn();
    assert.equal(res.ok, false);
    assert.equal(res.account, null);
    assert.match(res.error.message, /popup blocked/);
  } finally {
    await env2.restore();
  }

  // Sign-in returns no user and isSignedIn remains false
  const emptySignIn = createMockSdk({
    onSignIn: async () => null,
    onGetUser: async () => null,
  });
  const env3 = installBrowserEnv({ sdk: emptySignIn.sdk });
  try {
    const res = await signIn();
    assert.equal(res.ok, false);
    assert.equal(res.error.code, "signin_incomplete");
  } finally {
    await env3.restore();
  }

  // signOut failure still clears localStorage and dispatches event
  const failSignOut = createMockSdk({
    initialSignedIn: true,
    onSignOut: async () => {
      throw new Error("remote signout failed");
    },
  });
  const env4 = installBrowserEnv({ sdk: failSignOut.sdk });
  try {
    env4.storage.setItem(
      PUTER_STORAGE_KEY,
      JSON.stringify({ username: "ada", signedIn: true }),
    );
    const res = await signOut();
    assert.equal(res.ok, false);
    assert.equal(res.clearedLocal, true);
    assert.equal(env4.storage.getItem(PUTER_STORAGE_KEY), null);
    assert.equal(env4.events.length, 1);
    assert.equal(env4.events[0].detail.action, "signout");
  } finally {
    await env4.restore();
  }
});

await runTest("listModels: merges live models and falls back offline", async () => {
  const { sdk } = createMockSdk();
  const env = installBrowserEnv({ sdk });
  try {
    const merged = await listModels();
    const byId = new Map(merged.map((m) => [m.id, m]));
    assert.equal(byId.get("gpt-4o").name, "GPT-4o (Live)");
    assert.equal(byId.get("claude-opus-4-1").family, "anthropic");
    assert.equal(byId.get("claude-opus-4-1").provider, "puter");
    assert.equal(byId.get("claude-opus-4-1").free, true);
    assert.equal(byId.get("llama-3.3-70b").name, "Llama 3.3 70B");
    assert.equal(byId.get("llama-3.3-70b").family, "meta");
    assert.ok(byId.has("deepseek-chat"));
  } finally {
    await env.restore();
  }

  // Supports { data: [...] } shape
  const dataSdk = createMockSdk({
    onListModels: async () => ({
      data: [{ id: "grok-3", name: "Grok 3" }],
    }),
  });
  const envData = installBrowserEnv({ sdk: dataSdk.sdk });
  try {
    const models = await listModels();
    const grok = models.find((m) => m.id === "grok-3");
    assert.deepEqual(grok, {
      id: "grok-3",
      name: "Grok 3",
      provider: "puter",
      family: "xai",
      free: true,
    });
  } finally {
    await envData.restore();
  }

  // Failure falls back to PUTER_DEFAULT_MODELS
  const brokenSdk = createMockSdk({
    onListModels: async () => {
      throw new Error("network down");
    },
  });
  const envBroken = installBrowserEnv({ sdk: brokenSdk.sdk });
  try {
    const models = await listModels();
    assert.equal(models.length, PUTER_DEFAULT_MODELS.length);
  } finally {
    await envBroken.restore();
  }
});

await runTest("chat: non-stream responses, system prompt, validation, and errors", async () => {
  const { sdk, calls } = createMockSdk();
  const env = installBrowserEnv({ sdk });
  try {
    const res = await chat("Hi there", { model: "gpt-4o-mini", system: "Be brief" });
    assert.equal(res.ok, true);
    assert.equal(res.text, "Non-stream reply");
    assert.equal(res.model, "gpt-4o-mini");
    assert.equal(res.provider, "puter");
    assert.equal(calls.chat[0].opts.stream, false);
    assert.deepEqual(calls.chat[0].messages, [
      { role: "system", content: "Be brief" },
      { role: "user", content: "Hi there" },
    ]);

    const invalid = await chat([]);
    assert.equal(invalid.ok, false);
    assert.equal(invalid.error.code, "invalid_messages");

    const preAborted = new AbortController();
    preAborted.abort();
    const abortRes = await chat("Hello", { signal: preAborted.signal });
    assert.equal(abortRes.ok, false);
    assert.equal(abortRes.aborted, true);
    assert.equal(abortRes.error.code, "aborted");
  } finally {
    await env.restore();
  }

  // Various response shapes
  const shapes = [
    ["hello string", "hello string"],
    [{ text: "hello text" }, "hello text"],
    [{ choices: [{ message: { content: "hello choice" } }] }, "hello choice"],
    [{ message: { content: [{ type: "text", text: "a" }, { type: "text", text: "b" }] } }, "ab"],
  ];
  for (const [resp, expected] of shapes) {
    const mock = createMockSdk({ onChat: async () => resp });
    const shapeEnv = installBrowserEnv({ sdk: mock.sdk });
    try {
      const res = await chat([{ role: "user", content: "test" }]);
      assert.equal(res.ok, true);
      assert.equal(res.text, expected);
    } finally {
      await shapeEnv.restore();
    }
  }

  // Offline chat returns structured error
  const offEnv = installBrowserEnv();
  try {
    const res = await chat("hello");
    assert.equal(res.ok, false);
    assert.equal(res.error.offline, true);
  } finally {
    await offEnv.restore();
  }
});

await runTest("streamChat: async iterable chunks, non-stream fallback, abort, and errors", async () => {
  // Normal streaming
  const { sdk, calls } = createMockSdk();
  const env = installBrowserEnv({ sdk });
  try {
    const chunks = [];
    const res = await streamChat(
      [{ role: "user", content: "Say hi" }],
      { model: "claude-sonnet-4-5" },
      (chunk) => chunks.push(chunk),
    );
    assert.equal(res.ok, true);
    assert.equal(res.streamed, true);
    assert.equal(res.aborted, false);
    assert.equal(res.text, "Hello world!");
    assert.equal(calls.chat[0].opts.stream, true);
    assert.deepEqual(chunks, [
      { delta: "Hello ", text: "Hello ", done: false },
      { delta: "world", text: "Hello world", done: false },
      { delta: "!", text: "Hello world!", done: false },
      { delta: "", text: "Hello world!", done: true },
    ]);
  } finally {
    await env.restore();
  }

  // Non-stream plain string fallback
  const plainSdk = createMockSdk({ onChat: async () => "Full plain answer" });
  const envPlain = installBrowserEnv({ sdk: plainSdk.sdk });
  try {
    const chunks = [];
    const res = await streamChat("hello", {}, (c) => chunks.push(c));
    assert.equal(res.ok, true);
    assert.equal(res.streamed, false);
    assert.equal(res.text, "Full plain answer");
    assert.deepEqual(chunks, [
      { delta: "Full plain answer", text: "Full plain answer", done: false },
      { delta: "", text: "Full plain answer", done: true },
    ]);
  } finally {
    await envPlain.restore();
  }

  // Abort mid-stream
  const controller = new AbortController();
  const abortSdk = createMockSdk({
    onChat: async () => {
      async function* gen() {
        yield { text: "one " };
        controller.abort();
        yield { text: "two" };
      }
      return gen();
    },
  });
  const envAbort = installBrowserEnv({ sdk: abortSdk.sdk });
  try {
    const chunks = [];
    const res = await streamChat("hello", { signal: controller.signal }, (c) => chunks.push(c));
    assert.equal(res.ok, false);
    assert.equal(res.aborted, true);
    assert.equal(res.text, "one ");
    assert.equal(chunks.length, 1);
    assert.deepEqual(chunks[0], { delta: "one ", text: "one ", done: false });
  } finally {
    await envAbort.restore();
  }

  // Abort while awaiting puter.ai.chat promise
  const slowController = new AbortController();
  const slowSdk = createMockSdk({
    onChat: () =>
      new Promise(() => {
        // Intentionally never settles; abort must break out cleanly.
      }),
  });
  const envSlow = installBrowserEnv({ sdk: slowSdk.sdk });
  try {
    const p = streamChat("hello", { signal: slowController.signal });
    slowController.abort();
    const res = await p;
    assert.equal(res.ok, false);
    assert.equal(res.aborted, true);
    assert.equal(res.error.code, "aborted");
  } finally {
    await envSlow.restore();
  }

  // Stream error chunk
  const errChunkSdk = createMockSdk({
    onChat: async () => {
      async function* gen() {
        yield { text: "partial " };
        yield { error: { code: "rate_limited", message: "Too many requests" } };
      }
      return gen();
    },
  });
  const envErrChunk = installBrowserEnv({ sdk: errChunkSdk.sdk });
  try {
    const res = await streamChat("hello");
    assert.equal(res.ok, false);
    assert.equal(res.text, "partial ");
    assert.equal(res.error.code, "rate_limited");
  } finally {
    await envErrChunk.restore();
  }

  // Offline streamChat
  const envOff = installBrowserEnv();
  try {
    const res = await streamChat("hello");
    assert.equal(res.ok, false);
    assert.equal(res.error.offline, true);
  } finally {
    await envOff.restore();
  }
});

await runTest("kvGet and kvSet: auth guard, validation, round-trip, and errors", async () => {
  const { sdk, setSignedIn } = createMockSdk({ initialSignedIn: false });
  const env = installBrowserEnv({ sdk });
  try {
    const deniedGet = await kvGet("theme");
    assert.equal(deniedGet.ok, false);
    assert.equal(deniedGet.error.code, "not_signed_in");

    const deniedSet = await kvSet("theme", "dark");
    assert.equal(deniedSet.ok, false);
    assert.equal(deniedSet.error.code, "not_signed_in");

    setSignedIn(true);
    const missing = await kvGet("missing");
    assert.equal(missing.ok, true);
    assert.equal(missing.value, null);

    const setRes = await kvSet("theme", "dark");
    assert.equal(setRes.ok, true);
    assert.equal(setRes.value, "dark");

    const getRes = await kvGet("theme");
    assert.equal(getRes.ok, true);
    assert.equal(getRes.value, "dark");

    const badKey = await kvGet("   ");
    assert.equal(badKey.ok, false);
    assert.equal(badKey.error.code, "invalid_key");
  } finally {
    await env.restore();
  }

  // Unavailable KV
  const noKvEnv = installBrowserEnv();
  try {
    const res = await kvGet("x");
    assert.equal(res.ok, false);
    assert.equal(res.error.code, "kv_unavailable");
    assert.equal(res.error.offline, true);
  } finally {
    await noKvEnv.restore();
  }
});

console.log("PUTER_PROVIDER_TESTS=OK");
