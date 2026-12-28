import test from "node:test";
import assert from "node:assert/strict";
import {
  CLAIM_BANKED_QUOTA_RPC,
  SIDEBAR_INBOX_KEYS,
  applyDefaultSidebarInboxMode,
  createClaimBankedQuotaReset,
  createNavigationHistoryTracker,
  filterSshHosts,
  normalizeSshHostsPayload,
} from "../web/astro/src/lib/ag_wrapper_helpers.mjs";

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(k, String(v)); },
    removeItem(k) { map.delete(k); },
    dump() { return Object.fromEntries(map.entries()); },
  };
}

function makeFakeWindow(initialHref = "/") {
  const stack = [{ url: initialHref, state: null }];
  let idx = 0;
  const popListeners = new Set();

  const location = {
    pathname: initialHref,
    search: "",
    hash: "",
  };

  const applyUrl = (url) => {
    const u = new URL(String(url || "/"), "https://cantseegravity.int.eli.gift");
    location.pathname = u.pathname;
    location.search = u.search;
    location.hash = u.hash;
  };

  const history = {
    get state() { return stack[idx].state; },
    get length() { return stack.length; },
    pushState(state, _unused, url) {
      stack.splice(idx + 1);
      stack.push({ url: String(url || location.pathname), state });
      idx = stack.length - 1;
      applyUrl(stack[idx].url);
    },
    replaceState(state, _unused, url) {
      stack[idx] = { url: String(url || location.pathname), state };
      applyUrl(stack[idx].url);
    },
    back() {
      if (idx <= 0) return;
      idx -= 1;
      applyUrl(stack[idx].url);
      for (const fn of popListeners) fn({ state: stack[idx].state });
    },
    forward() {
      if (idx >= stack.length - 1) return;
      idx += 1;
      applyUrl(stack[idx].url);
      for (const fn of popListeners) fn({ state: stack[idx].state });
    },
  };

  return {
    location,
    history,
    addEventListener(ev, fn) { if (ev === "popstate") popListeners.add(fn); },
    removeEventListener(ev, fn) { if (ev === "popstate") popListeners.delete(fn); },
  };
}

/* Feature 1: Navigation history tracker (Back/Forward state) */
test("Feature 1: initial load with no history disables both Back and Forward", () => {
  const win = makeFakeWindow("/");
  const nav = createNavigationHistoryTracker(win);
  const st = nav.getState();
  assert.equal(st.canGoBack, false);
  assert.equal(st.canGoForward, false);
  assert.equal(st.index, 0);
  assert.equal(st.length, 1);
  assert.equal(nav.back(), false);
  assert.equal(nav.forward(), false);
  nav.destroy();
});

test("Feature 1: pushState, back, forward, and replaceState update real history state", () => {
  const win = makeFakeWindow("/");
  const nav = createNavigationHistoryTracker(win);
  const seen = [];
  nav.subscribe((s) => seen.push({ idx: s.index, back: s.canGoBack, fwd: s.canGoForward, cur: s.current }));

  win.history.pushState({ route: "c1" }, "", "/c/conv-1");
  assert.equal(nav.getState().canGoBack, true);
  assert.equal(nav.getState().canGoForward, false);
  assert.equal(nav.getState().current, "/c/conv-1");

  win.history.pushState({ route: "c2" }, "", "/c/conv-2");
  assert.equal(nav.getState().index, 2);
  assert.equal(nav.getState().canGoBack, true);
  assert.equal(nav.getState().canGoForward, false);

  assert.equal(nav.back(), true);
  assert.equal(nav.getState().index, 1);
  assert.equal(nav.getState().current, "/c/conv-1");
  assert.equal(nav.getState().canGoBack, true);
  assert.equal(nav.getState().canGoForward, true);

  assert.equal(nav.back(), true);
  assert.equal(nav.getState().index, 0);
  assert.equal(nav.getState().canGoBack, false);
  assert.equal(nav.getState().canGoForward, true);

  assert.equal(nav.forward(), true);
  assert.equal(nav.getState().index, 1);
  assert.equal(nav.getState().current, "/c/conv-1");

  // Pushing from middle truncates forward stack
  win.history.pushState({ route: "plugins" }, "", "/plugins");
  assert.equal(nav.getState().canGoForward, false);
  assert.equal(nav.getState().length, 3);
  assert.equal(nav.getState().current, "/plugins");

  // replaceState keeps index and does not grow history
  win.history.replaceState({ route: "plugins-v2" }, "", "/plugins?tab=installed");
  assert.equal(nav.getState().length, 3);
  assert.equal(nav.getState().current, "/plugins?tab=installed");
  assert.ok(seen.length >= 6);
  nav.destroy();
});

/* Feature 2: SSH host list normalization and filtering */
test("Feature 2: normalizeSshHostsPayload preserves real hosts and never fakes fallback hosts", () => {
  const empty = normalizeSshHostsPayload({ ok: true, hosts: [] });
  assert.deepEqual(empty.hosts, []);
  assert.equal(empty.currentHost, "");

  const real = normalizeSshHostsPayload({
    ok: true,
    currentHost: "edge",
    details: [
      { host: "devbox", label: "SSH: devbox", authority: "ssh-remote+devbox", source: "local", current: false },
      { host: "edge", label: "SSH: edge", authority: "ssh-remote+edge", source: "ssh_config", current: true },
      { host: "172.16.5.10", label: "SSH: 172.16.5.10", authority: "ssh-remote+172.16.5.10", source: "known_hosts", current: false },
      { host: "edge", label: "SSH: edge", authority: "ssh-remote+edge", source: "ssh_config", current: true },
    ],
  });
  assert.equal(real.currentHost, "edge");
  assert.equal(real.hosts.length, 3);
  assert.equal(real.hosts[1].source, "ssh_config");
  assert.equal(real.hosts[2].source, "known_hosts");

  const filtered = filterSshHosts(real.hosts, "known_hosts");
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].host, "172.16.5.10");
});

/* Feature 3: sidebarInboxMode default to Projects */
test("Feature 3: first run with no saved preference defaults sidebarInboxMode to Projects", () => {
  const storage = makeMemoryStorage();
  const res = applyDefaultSidebarInboxMode(storage);
  assert.equal(res.applied, true);
  assert.equal(res.preserved, false);
  assert.equal(res.mode, "project");
  assert.equal(storage.getItem(SIDEBAR_INBOX_KEYS.inboxMode), "false");
  assert.equal(storage.getItem(SIDEBAR_INBOX_KEYS.defaultOverride), "1");
  assert.equal(storage.getItem(SIDEBAR_INBOX_KEYS.newUserSeed), "skipped");
  assert.equal(storage.getItem(SIDEBAR_INBOX_KEYS.groupBy), "project");
  assert.equal(storage.getItem(SIDEBAR_INBOX_KEYS.groupByInternal), "project");
});

test("Feature 3: explicitly saved Inbox preference wins over Projects default", () => {
  const storage = makeMemoryStorage({
    [SIDEBAR_INBOX_KEYS.inboxMode]: "true",
    [SIDEBAR_INBOX_KEYS.groupBy]: "status",
  });
  const res = applyDefaultSidebarInboxMode(storage);
  assert.equal(res.preserved, true);
  assert.equal(res.mode, "inbox");
  assert.equal(storage.getItem(SIDEBAR_INBOX_KEYS.inboxMode), "true");
  assert.equal(storage.getItem(SIDEBAR_INBOX_KEYS.groupBy), "status");
});

test("Feature 3: explicitly saved Projects preference stays Projects and blocks JWd override", () => {
  const storage = makeMemoryStorage({
    [SIDEBAR_INBOX_KEYS.inboxMode]: "false",
    [SIDEBAR_INBOX_KEYS.groupBy]: "project",
  });
  const res = applyDefaultSidebarInboxMode(storage);
  assert.equal(res.preserved, true);
  assert.equal(res.mode, "project");
  assert.equal(storage.getItem(SIDEBAR_INBOX_KEYS.inboxMode), "false");
  assert.equal(storage.getItem(SIDEBAR_INBOX_KEYS.defaultOverride), "1");
});

/* Feature 4: Dry-run claimBankedQuotaReset */
test("Feature 4: dry-run claimBankedQuotaReset reports planned changes and leaves state unchanged", async () => {
  const quotaState = {
    ok: true,
    accounts: [
      {
        name: "tickletickets@outlook.com",
        email: "tickletickets@outlook.com",
        plan: "Ultra",
        active: true,
        groups: [
          {
            displayName: "Gemini",
            buckets: [
              { bucketId: "gemini-5h", window: "5h", remainingFraction: 0.42, resetLabel: "2h 15m" },
              { bucketId: "gemini-weekly", window: "weekly", remainingFraction: 0.78, resetLabel: "4d" },
            ],
          },
          {
            displayName: "Claude",
            buckets: [
              { bucketId: "claude-5h", window: "5h", remainingFraction: 0.15, resetLabel: "1h 10m" },
            ],
          },
        ],
      },
    ],
    mergedGroups: [],
  };
  const beforeSnapshot = structuredClone(quotaState);
  let fetchCalls = 0;
  let mutateEvents = 0;

  const claimBankedQuotaReset = createClaimBankedQuotaReset({
    getUsage: async () => quotaState,
    fetchFn: async () => {
      fetchCalls += 1;
      return { ok: true, status: 200, json: async () => ({}) };
    },
    onMutate: () => { mutateEvents += 1; },
  });

  // Positional signature with options object
  const res1 = await claimBankedQuotaReset("reset-abc", "req-001", { dryRun: true });
  assert.equal(res1.ok, true);
  assert.equal(res1.dryRun, true);
  assert.equal(res1.mutated, false);
  assert.equal(res1.wouldMutate, true);
  assert.equal(res1.rpcMethod, CLAIM_BANKED_QUOTA_RPC);
  assert.equal(res1.resetId, "reset-abc");
  assert.equal(res1.requestId, "req-001");
  assert.equal(res1.targetAccount.email, "tickletickets@outlook.com");
  assert.equal(res1.plannedChanges.length, 3);
  assert.deepEqual(res1.plannedChanges[0], {
    group: "Gemini",
    bucketId: "gemini-5h",
    window: "5h",
    currentRemainingFraction: 0.42,
    projectedRemainingFraction: 1,
    deltaRemainingFraction: 0.58,
    resetLabel: "2h 15m",
  });

  // Object signature with dry_run
  const res2 = await claimBankedQuotaReset({ resetId: "reset-xyz", dry_run: true });
  assert.equal(res2.dryRun, true);
  assert.equal(res2.mutated, false);
  assert.equal(res2.resetId, "reset-xyz");

  // Mutating the returned dry-run report must not mutate underlying quota state
  res1.currentQuota[0].buckets[0].remainingFraction = 0;
  assert.deepEqual(quotaState, beforeSnapshot);
  assert.equal(fetchCalls, 0);
  assert.equal(mutateEvents, 0);
});

test("Feature 4: non-dry-run claimBankedQuotaReset invokes ConnectRPC endpoint", async () => {
  const calls = [];
  let mutatedCount = 0;
  const claimBankedQuotaReset = createClaimBankedQuotaReset({
    getUsage: async () => ({ ok: true, accounts: [], mergedGroups: [] }),
    fetchFn: async (url, init) => {
      calls.push({ url, init });
      return {
        ok: true,
        status: 200,
        json: async () => ({ quotaSummary: { groups: [] } }),
      };
    },
    onMutate: () => { mutatedCount += 1; },
  });

  const res = await claimBankedQuotaReset("reset-live-1", "req-live-1", { dryRun: false });
  assert.equal(res.ok, true);
  assert.equal(res.dryRun, false);
  assert.equal(res.mutated, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, CLAIM_BANKED_QUOTA_RPC);
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].init.body), { resetId: "reset-live-1", requestId: "req-live-1" });
  assert.equal(mutatedCount, 1);
});
