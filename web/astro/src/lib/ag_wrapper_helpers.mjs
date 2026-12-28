/**
 * Pure, testable helpers for the CantSeeGravity Antigravity 2.43.1 web wrapper.
 * Used both on the server (serialized into the real Antigravity boot script)
 * and in Node unit tests.
 */

export const SIDEBAR_INBOX_KEYS = Object.freeze({
  inboxMode: "sidebar_inbox_mode",
  defaultOverride: "sidebar_inbox_mode_default_override_v1",
  newUserSeed: "sidebar_inbox_mode_new_user_seed_v1",
  groupBy: "projectsGroupBy",
  groupByInternal: "projectsGroupByInternal",
});

export const CLAIM_BANKED_QUOTA_RPC =
  "/exa.language_server_pb.LanguageServerService/ClaimBankedQuotaReset";

/**
 * Feature 3: Default sidebarInboxMode to Projects ("false" / groupBy "project")
 * on first run when no saved user preference exists. Preserves any explicitly saved mode.
 */
export function applyDefaultSidebarInboxMode(storage) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    return { applied: false, mode: "project", preserved: false };
  }
  const existingInbox = storage.getItem(SIDEBAR_INBOX_KEYS.inboxMode);
  const existingGroup = storage.getItem(SIDEBAR_INBOX_KEYS.groupBy);
  const existingGroupInternal = storage.getItem(SIDEBAR_INBOX_KEYS.groupByInternal);
  let applied = false;
  let preserved = false;

  if (existingInbox === null || existingInbox === undefined) {
    storage.setItem(SIDEBAR_INBOX_KEYS.inboxMode, "false");
    storage.setItem(SIDEBAR_INBOX_KEYS.defaultOverride, "1");
    storage.setItem(SIDEBAR_INBOX_KEYS.newUserSeed, "skipped");
    applied = true;
  } else {
    preserved = true;
    if (existingInbox === "false") {
      // Prevent main.js JWd one-time override from flipping an explicit Projects choice back to Inbox.
      storage.setItem(SIDEBAR_INBOX_KEYS.defaultOverride, "1");
    }
  }

  if (existingGroup === null || existingGroup === undefined) {
    storage.setItem(SIDEBAR_INBOX_KEYS.groupBy, "project");
    applied = true;
  } else {
    preserved = true;
  }

  if (existingGroupInternal === null || existingGroupInternal === undefined) {
    storage.setItem(SIDEBAR_INBOX_KEYS.groupByInternal, "project");
    applied = true;
  }

  const finalInbox = storage.getItem(SIDEBAR_INBOX_KEYS.inboxMode);
  const finalGroup = storage.getItem(SIDEBAR_INBOX_KEYS.groupBy);
  const mode = finalInbox === "true" || finalGroup === "status" ? "inbox" : "project";
  return { applied, preserved, mode, inboxMode: finalInbox, groupBy: finalGroup };
}

/**
 * Feature 4: Account bridge claimBankedQuotaReset with dry-run support.
 * Supports both:
 *   claimBankedQuotaReset(resetId, requestId, { dryRun: true })
 *   claimBankedQuotaReset({ resetId, requestId, dryRun: true, account })
 * In dry-run mode, performs zero mutations and zero write RPCs, and returns
 * an exact report of what the real call would do against the current quota snapshot.
 */
export function createClaimBankedQuotaReset({
  getUsage,
  fetchFn = typeof fetch === "function" ? fetch : null,
  rpcMethod = CLAIM_BANKED_QUOTA_RPC,
  onMutate = null,
} = {}) {
  return async function claimBankedQuotaReset(resetIdOrOpts, requestIdOrOpts, maybeOpts) {
    let resetId = "";
    let requestId = "";
    let dryRun = false;
    let accountFilter = "";

    if (resetIdOrOpts && typeof resetIdOrOpts === "object") {
      resetId = String(resetIdOrOpts.resetId || resetIdOrOpts.reset_id || "");
      requestId = String(resetIdOrOpts.requestId || resetIdOrOpts.request_id || "");
      dryRun = Boolean(resetIdOrOpts.dryRun || resetIdOrOpts.dry_run);
      accountFilter = String(resetIdOrOpts.account || resetIdOrOpts.email || "").trim().toLowerCase();
    } else {
      resetId = String(resetIdOrOpts || "");
      if (requestIdOrOpts && typeof requestIdOrOpts === "object") {
        requestId = String(requestIdOrOpts.requestId || requestIdOrOpts.request_id || "");
        dryRun = Boolean(requestIdOrOpts.dryRun || requestIdOrOpts.dry_run);
        accountFilter = String(requestIdOrOpts.account || requestIdOrOpts.email || "").trim().toLowerCase();
      } else {
        requestId = String(requestIdOrOpts || "");
        if (maybeOpts && typeof maybeOpts === "object") {
          dryRun = Boolean(maybeOpts.dryRun || maybeOpts.dry_run);
          accountFilter = String(maybeOpts.account || maybeOpts.email || "").trim().toLowerCase();
        }
      }
    }

    const resolvedResetId = resetId || "default-banked-reset";
    const resolvedRequestId = requestId || ("req-" + Date.now().toString(36));

    const cloneGroups = (groups) =>
      Array.isArray(groups)
        ? groups.map((g) => ({
            displayName: String(g?.displayName || ""),
            buckets: Array.isArray(g?.buckets)
              ? g.buckets.map((b) => ({
                  bucketId: String(b?.bucketId || ""),
                  window: String(b?.window || ""),
                  remainingFraction: typeof b?.remainingFraction === "number" ? b.remainingFraction : 0,
                  resetLabel: String(b?.resetLabel || ""),
                }))
              : [],
          }))
        : [];

    if (dryRun) {
      const usage = typeof getUsage === "function" ? await getUsage() : { ok: true, accounts: [], mergedGroups: [] };
      const accounts = Array.isArray(usage?.accounts) ? usage.accounts : [];
      const target =
        (accountFilter
          ? accounts.find(
              (a) =>
                String(a?.email || "").toLowerCase() === accountFilter ||
                String(a?.name || "").toLowerCase() === accountFilter
            )
          : null) ||
        accounts.find((a) => a?.active) ||
        accounts[0] ||
        null;

      const currentQuota = cloneGroups(target ? target.groups : usage?.mergedGroups || []);
      const plannedChanges = [];
      for (const g of currentQuota) {
        for (const b of g.buckets) {
          plannedChanges.push({
            group: g.displayName,
            bucketId: b.bucketId,
            window: b.window,
            currentRemainingFraction: b.remainingFraction,
            projectedRemainingFraction: 1,
            deltaRemainingFraction: Number((1 - b.remainingFraction).toFixed(4)),
            resetLabel: b.resetLabel,
          });
        }
      }
      return {
        ok: true,
        dryRun: true,
        mutated: false,
        wouldMutate: plannedChanges.length > 0 || Boolean(target),
        action: "claimBankedQuotaReset",
        rpcMethod,
        resetId: resolvedResetId,
        requestId: resolvedRequestId,
        targetAccount: target
          ? {
              email: String(target.email || target.name || ""),
              plan: String(target.plan || ""),
              active: Boolean(target.active),
            }
          : null,
        currentQuota,
        plannedChanges,
        quotaSummary: { groups: currentQuota },
      };
    }

    if (typeof fetchFn !== "function") {
      return {
        ok: false,
        dryRun: false,
        mutated: false,
        error: "fetch_unavailable",
        rpcMethod,
        resetId: resolvedResetId,
        requestId: resolvedRequestId,
      };
    }

    const res = await fetchFn(rpcMethod, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resetId: resolvedResetId, requestId: resolvedRequestId }),
    });
    let payload = null;
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
    const ok = Boolean(res && res.ok);
    if (ok && typeof onMutate === "function") {
      try {
        onMutate({ action: "claimBankedQuotaReset", resetId: resolvedResetId, requestId: resolvedRequestId });
      } catch {}
    }
    return {
      ok,
      dryRun: false,
      mutated: ok,
      status: res ? res.status : 0,
      rpcMethod,
      resetId: resolvedResetId,
      requestId: resolvedRequestId,
      response: payload,
      quotaSummary: payload?.quotaSummary || null,
    };
  };
}

/**
 * Feature 1: Real navigation history tracker hooked into window.history
 * (pushState, replaceState, popstate) so Back/Forward buttons reflect
 * actual router history and stay visibly disabled when no history exists.
 */
export function createNavigationHistoryTracker(win) {
  const getHref = () => {
    try {
      const loc = win && win.location ? win.location : null;
      return loc ? `${loc.pathname || "/"}${loc.search || ""}${loc.hash || ""}` : "/";
    } catch {
      return "/";
    }
  };

  let entries = [getHref()];
  let index = 0;
  let seq = 0;
  const listeners = new Set();

  const snapshot = () => ({
    entries: entries.slice(),
    index,
    length: entries.length,
    canGoBack: index > 0,
    canGoForward: index < entries.length - 1,
    current: entries[index] || "/",
  });

  const notify = () => {
    const snap = snapshot();
    for (const fn of listeners) {
      try { fn(snap); } catch {}
    }
  };

  const tagState = (state, idx) => {
    const base = state && typeof state === "object" && !Array.isArray(state) ? { ...state } : {};
    base.__csgHistIdx = idx;
    base.__csgHistSeq = ++seq;
    return base;
  };

  const hist = win && win.history ? win.history : null;
  let origPush = null;
  let origReplace = null;
  let onPop = null;

  if (hist && typeof hist.pushState === "function" && typeof hist.replaceState === "function") {
    origPush = hist.pushState.bind(hist);
    origReplace = hist.replaceState.bind(hist);

    try {
      origReplace(tagState(hist.state, 0), "", getHref());
    } catch {}

    hist.pushState = function csgTrackedPushState(state, unused, url) {
      const nextIdx = index + 1;
      const tagged = tagState(state, nextIdx);
      const ret = origPush(tagged, unused, url);
      const href = typeof url === "string" && url ? url : getHref();
      entries = entries.slice(0, index + 1);
      entries.push(href);
      index = entries.length - 1;
      notify();
      return ret;
    };

    hist.replaceState = function csgTrackedReplaceState(state, unused, url) {
      const tagged = tagState(state, index);
      const ret = origReplace(tagged, unused, url);
      const href = typeof url === "string" && url ? url : getHref();
      entries[index] = href;
      notify();
      return ret;
    };

    onPop = (ev) => {
      const stIdx = ev?.state && typeof ev.state.__csgHistIdx === "number" ? ev.state.__csgHistIdx : null;
      if (stIdx !== null && stIdx >= 0 && stIdx < entries.length) {
        index = stIdx;
      } else {
        const cur = getHref();
        const found = entries.lastIndexOf(cur);
        if (found >= 0) index = found;
      }
      notify();
    };
    if (typeof win.addEventListener === "function") {
      win.addEventListener("popstate", onPop);
    }
  }

  return {
    getState: snapshot,
    subscribe(fn) {
      if (typeof fn === "function") {
        listeners.add(fn);
        try { fn(snapshot()); } catch {}
      }
      return () => { listeners.delete(fn); };
    },
    back() {
      if (index <= 0) return false;
      if (hist && typeof hist.back === "function") {
        hist.back();
        return true;
      }
      index -= 1;
      notify();
      return true;
    },
    forward() {
      if (index >= entries.length - 1) return false;
      if (hist && typeof hist.forward === "function") {
        hist.forward();
        return true;
      }
      index += 1;
      notify();
      return true;
    },
    destroy() {
      if (hist && origPush) hist.pushState = origPush;
      if (hist && origReplace) hist.replaceState = origReplace;
      if (win && onPop && typeof win.removeEventListener === "function") {
        win.removeEventListener("popstate", onPop);
      }
      listeners.clear();
    },
  };
}

/**
 * Feature 2: Normalize real SSH host payloads from /api/ssh/hosts.
 * Never fabricates a fake host list.
 */
export function normalizeSshHostsPayload(payload) {
  const seen = new Set();
  const hosts = [];
  const rawList = Array.isArray(payload?.details)
    ? payload.details
    : Array.isArray(payload?.hosts)
      ? payload.hosts
      : [];

  for (const item of rawList) {
    const name = typeof item === "string" ? item.trim() : String(item?.host || item?.name || "").trim();
    if (!name || seen.has(name)) continue;
    if (!/^[a-zA-Z0-9._:-]{1,128}$/.test(name)) continue;
    seen.add(name);
    hosts.push({
      host: name,
      label: typeof item === "object" && item?.label ? String(item.label) : `SSH: ${name}`,
      authority:
        typeof item === "object" && item?.authority ? String(item.authority) : `ssh-remote+${name}`,
      source: typeof item === "object" && item?.source ? String(item.source) : "ssh_config",
      current: Boolean(typeof item === "object" && item?.current),
    });
  }

  const currentHost =
    String(payload?.currentHost || "").trim() ||
    hosts.find((h) => h.current)?.host ||
    hosts[0]?.host ||
    "";

  return { currentHost, hosts };
}

export function filterSshHosts(hosts, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return Array.isArray(hosts) ? hosts : [];
  return (Array.isArray(hosts) ? hosts : []).filter(
    (h) =>
      String(h?.host || "").toLowerCase().includes(q) ||
      String(h?.source || "").toLowerCase().includes(q)
  );
}

/**
 * Convert a daemon *_reset_iso timestamp or relative reset string (e.g. "2h 1m", "3d 3h")
 * into a future ISO 8601 timestamp string for Antigravity usage ring hover countdowns.
 */
export function resolveBucketResetIso(resetLabel, resetIso, nowMs = Date.now()) {
  const isoCandidate = String(resetIso || "").trim();
  if (isoCandidate) {
    const parsed = Date.parse(isoCandidate);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  const label = String(resetLabel || "").trim();
  if (!label) return "";
  const directMs = Date.parse(label);
  if (/^\d{4}-\d{2}-\d{2}T/.test(label) && Number.isFinite(directMs)) {
    return new Date(directMs).toISOString();
  }
  let totalMs = 0;
  let matched = false;
  const re = /(\d+(?:\.\d+)?)\s*(w|wk|wks|d|day|days|h|hr|hrs|m|min|mins|s|sec|secs)\b/gi;
  let m;
  while ((m = re.exec(label)) !== null) {
    const n = Number(m[1]);
    if (!Number.isFinite(n) || n < 0) continue;
    const unit = m[2].toLowerCase();
    matched = true;
    if (unit === "w" || unit === "wk" || unit === "wks") totalMs += n * 7 * 86400000;
    else if (unit === "d" || unit === "day" || unit === "days") totalMs += n * 86400000;
    else if (unit === "h" || unit === "hr" || unit === "hrs") totalMs += n * 3600000;
    else if (unit === "m" || unit === "min" || unit === "mins") totalMs += n * 60000;
    else if (unit === "s" || unit === "sec" || unit === "secs") totalMs += n * 1000;
  }
  if (!matched || totalMs <= 0) return "";
  return new Date(nowMs + Math.round(totalMs)).toISOString();
}

/**
 * Normalize COS Settings config.roots so { name, path } objects become plain strings
 * and Workspace Roots never render "[object Object]".
 */
export function normalizeCosConfigRoots(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const normalizeList = (arr) =>
    arr
      .map((r) => {
        if (typeof r === "string") return r.trim();
        if (r && typeof r === "object") return String(r.path || r.name || "").trim();
        return "";
      })
      .filter(Boolean);
  if (Array.isArray(payload.roots)) {
    payload.roots = normalizeList(payload.roots);
  }
  if (payload.config && typeof payload.config === "object" && Array.isArray(payload.config.roots)) {
    payload.config.roots = normalizeList(payload.config.roots);
  }
  return payload;
}
