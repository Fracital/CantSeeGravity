/**
 * Shared SSH Host & Remote Daemon Account Sync / Keychain module.
 * Used by Settings -> Sync / Keychain and Onboarding.
 * Zero bundler, plain ASCII, pure ES module.
 */

export const KEYCHAIN_ACCOUNTS_STORAGE_KEY = "csg.keychain.accounts.v1";
export const SSH_SYNC_PREFS_STORAGE_KEY = "csg.sync.ssh.v1";
export const SYNC_SESSIONS_STORAGE_KEY = "csg.sync.sessions.v1";
export const SYNC_TOKEN_STORAGE_KEY = "csg.sync.token.v1";
export const SETTINGS_STORAGE_KEY = "csg.settings.state.v1";

export const SSH_PICKER_ICONS = Object.freeze({
  computer:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M160-200q-26 0-43-17t-17-43v-440q0-26 17-43t43-17h640q26 0 43 17t17 43v440q0 26-17 43t-43 17h120v60H40v-60h120Zm0-60h640v-440H160v440Zm0 0v-440 440Z"/></svg>',
  cloud:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M258.46-180q-74.61 0-126.54-51.92Q80-283.85 80-358.46q0-66.92 43.46-117.31 43.46-50.38 109.62-59.61 21.54-79.23 86.15-131.93Q383.85-720 467.69-720q96.16 0 163.08 66.92 66.92 66.93 66.92 163.08v20h10q60.77 1.54 103.85 45.77Q854.62-380 854.62-318.46q0 57.69-40.39 98.08Q773.85-180 716.15-180H258.46Zm0-60h457.69q33.08 0 55.77-22.69t22.69-55.77q0-33.08-22.69-55.77T716.15-396.92h-78.46v-93.08q0-70.77-49.61-120.38Q538.46-660 467.69-660q-70.77 0-120.38 49.62-49.62 49.61-49.62 120.38h-39.23q-49.23 0-83.85 34.62-34.61 34.61-34.61 83.84 0 49.23 34.61 83.85 34.62 34.61 83.85 34.61Z"/></svg>',
  daemon:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0 145.08-85.11 262.46T480-100.77Zm0-63.23q104-33 172-132t68-220V-705L480-794.62L240-705v189q0 121 68 220T480-164Z"/></svg>',
  chevron:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 -ml-0.5"><path d="M480-344 240-584l43.08-43.08L480-430.15l196.92-196.93L720-584 480-344Z"/></svg>',
  check:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M382-240 154-468l43.08-43.08L382-326.15l380.92-380.93L806-664 382-240Z"/></svg>',
  plus:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M450-450H220v-60h230v-230h60v230h230v60H510v230h-60v-230Z"/></svg>',
  pull:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M480-328.46 309.23-499.23l42.16-43.38L450-444v-336h60v336l98.61-98.61 42.16 43.38L480-328.46ZM252.31-180Q222-180 201-201q-21-21-21-51.31v-108.46h60v108.46q0 4.62 3.85 8.46 3.84 3.85 8.46 3.85h455.38q4.62 0 8.46-3.85 3.85-3.84 3.85-8.46v-108.46h60v108.46Q780-222 759-201q-21 21-51.31 21H252.31Z"/></svg>',
});

function getStorage() {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
  } catch {
    /* ignore */
  }
  return null;
}

function readJson(key, fallback) {
  const st = getStorage();
  if (!st) return fallback;
  try {
    const raw = st.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    if (fallback && typeof fallback === "object" && !Array.isArray(fallback)) {
      if (typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
}

function writeJson(key, val) {
  const st = getStorage();
  if (!st) return;
  try {
    st.setItem(key, JSON.stringify(val));
  } catch {
    /* ignore */
  }
}

export function isRealHostId(raw) {
  const h = String(raw || "").trim();
  if (!h) return false;
  const low = h.toLowerCase();
  return low !== "browser" && low !== "local" && low !== "none" && low !== "this computer";
}

export function formatTargetLabel(target) {
  if (!target) return "Select SSH Host";
  if (target.kind === "custom") {
    const h = String(target.host || "").trim();
    return h ? `SSH: ${h}` : "Custom SSH Host";
  }
  if (target.kind === "darkmatter-daemon") {
    return target.label || `${target.name || target.host || "daemon"} [darkmatter-daemon]`;
  }
  if (target.kind === "sync") {
    return target.label || `${target.name || target.host || "Sync Chain"} [sync]`;
  }
  const h = String(target.host || target.id || "").trim();
  if (target.label && /^SSH:/i.test(target.label)) return target.label;
  return h ? `SSH: ${h}` : "Select SSH Host";
}

export function targetIconHtml(target) {
  if (!target) return SSH_PICKER_ICONS.computer;
  if (target.kind === "darkmatter-daemon") return SSH_PICKER_ICONS.daemon;
  if (target.kind === "sync") return SSH_PICKER_ICONS.cloud;
  return SSH_PICKER_ICONS.computer;
}

export function loadSshSyncPrefs() {
  const saved = readJson(SSH_SYNC_PREFS_STORAGE_KEY, null);
  const settings = readJson(SETTINGS_STORAGE_KEY, null);
  const host = String(
    (saved && saved.host) || (settings && settings.accountsSshHost) || ""
  ).trim();
  const user = String(
    (saved && saved.user) || (settings && settings.accountsSshUser) || ""
  ).trim();
  const port = String(
    (saved && saved.port) || (settings && settings.accountsSshPort) || "22"
  ).trim();
  const selectedId = String((saved && saved.selectedId) || "").trim();
  const lastSynced = String(
    (saved && saved.lastSynced) || (settings && settings.accountsLastSynced) || "Never"
  ).trim();
  return { host, user, port, selectedId, lastSynced };
}

export function saveSshSyncPrefs(patch) {
  const cur = loadSshSyncPrefs();
  const next = { ...cur, ...(patch || {}) };
  writeJson(SSH_SYNC_PREFS_STORAGE_KEY, next);
  try {
    const settings = readJson(SETTINGS_STORAGE_KEY, {});
    if (settings && typeof settings === "object") {
      settings.accountsSshHost = next.host || "";
      settings.accountsSshUser = next.user || "";
      settings.accountsSshPort = next.port || "22";
      if (next.lastSynced) settings.accountsLastSynced = next.lastSynced;
      writeJson(SETTINGS_STORAGE_KEY, settings);
    }
  } catch {
    /* ignore */
  }
  return next;
}

export function normalizeAccountRecord(raw, sourceLabel = "") {
  if (!raw || typeof raw !== "object") return null;
  const email = String(raw.email || "").trim();
  const displayName = String(raw.displayName || raw.name || raw.label || "").trim();
  const id = String(raw.id || email || displayName || "").trim();
  if (!id && !email) return null;
  const provider = String(raw.provider || raw.providerId || "antigravity").trim();
  const plan = String(raw.plan || raw.tier || raw.planBadge || "").trim();
  const state = String(raw.state || raw.status || "ready").trim();
  const sourceHost = String(raw.sourceHost || sourceLabel || "local").trim();
  return {
    id: id || `acct-${email.toLowerCase()}`,
    email: email || id,
    label: displayName || (email ? email.split("@")[0] : id),
    displayName: displayName || (email ? email.split("@")[0] : id),
    provider,
    plan,
    state,
    isPrimary: Boolean(raw.isPrimary || raw.role === "primary"),
    sourceHost,
    importedAt: raw.importedAt || new Date().toISOString(),
  };
}

export function loadKeychainAccounts() {
  const list = readJson(KEYCHAIN_ACCOUNTS_STORAGE_KEY, []);
  const settings = readJson(SETTINGS_STORAGE_KEY, null);
  const fromSettings = settings && Array.isArray(settings.accountsProfiles)
    ? settings.accountsProfiles
    : [];
  const merged = mergeImportedAccounts(
    Array.isArray(list) ? list : [],
    fromSettings,
    "local"
  );
  return merged.accounts;
}

export function mergeImportedAccounts(existing, incoming, sourceLabel = "") {
  const out = [];
  const byKey = new Map();
  let added = 0;
  let updated = 0;

  const pushExisting = (item) => {
    const norm = normalizeAccountRecord(item, item && item.sourceHost);
    if (!norm) return;
    const key = String(norm.email || norm.id).trim().toLowerCase();
    if (!key || byKey.has(key)) return;
    byKey.set(key, out.length);
    out.push(norm);
  };

  if (Array.isArray(existing)) {
    for (const item of existing) pushExisting(item);
  }

  if (Array.isArray(incoming)) {
    for (const raw of incoming) {
      const norm = normalizeAccountRecord(raw, sourceLabel);
      if (!norm) continue;
      const key = String(norm.email || norm.id).trim().toLowerCase();
      if (!key) continue;
      if (byKey.has(key)) {
        const idx = byKey.get(key);
        out[idx] = {
          ...out[idx],
          ...norm,
          isPrimary: Boolean(out[idx].isPrimary || norm.isPrimary),
        };
        updated += 1;
      } else {
        byKey.set(key, out.length);
        out.push(norm);
        added += 1;
      }
    }
  }

  return { accounts: out, added, updated };
}

export function saveKeychainAccounts(accounts, detail = {}) {
  const clean = Array.isArray(accounts)
    ? accounts.map((a) => normalizeAccountRecord(a)).filter(Boolean)
    : [];
  writeJson(KEYCHAIN_ACCOUNTS_STORAGE_KEY, clean);
  try {
    const settings = readJson(SETTINGS_STORAGE_KEY, {});
    if (settings && typeof settings === "object") {
      const existing = Array.isArray(settings.accountsProfiles) ? settings.accountsProfiles : [];
      const merged = mergeImportedAccounts(existing, clean, detail.sourceHost || "");
      settings.accountsProfiles = merged.accounts;
      writeJson(SETTINGS_STORAGE_KEY, settings);
    }
  } catch {
    /* ignore */
  }
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      const payload = {
        accounts: clean,
        added: Number(detail.added || 0),
        sourceHost: String(detail.sourceHost || ""),
      };
      window.dispatchEvent(new CustomEvent("csg:accounts-imported", { detail: payload }));
      window.dispatchEvent(new CustomEvent("csg:sync-accounts-updated", { detail: payload }));
    }
  } catch {
    /* ignore */
  }
  return clean;
}

export function extractAccountsFromPayload(payload, sourceLabel = "") {
  if (!payload || typeof payload !== "object") return [];
  const collected = [];
  const push = (item, extra = {}) => {
    const norm = normalizeAccountRecord(item ? { ...item, ...extra } : null, sourceLabel);
    if (norm) collected.push(norm);
  };

  if (Array.isArray(payload)) {
    for (const item of payload) push(item);
    return collected;
  }

  if (payload.primary && typeof payload.primary === "object") {
    if (payload.primary.email || payload.primary.displayName) {
      push(payload.primary, { isPrimary: true });
    }
  }
  if (payload.account && typeof payload.account === "object") {
    if (payload.account.email || payload.account.displayName) {
      push(payload.account, { isPrimary: true });
    }
  }
  if (payload.rotationPool && Array.isArray(payload.rotationPool.accounts)) {
    for (const a of payload.rotationPool.accounts) push(a);
  }
  if (Array.isArray(payload.accounts)) {
    for (const a of payload.accounts) push(a);
  }
  if (Array.isArray(payload.providers)) {
    for (const p of payload.providers) {
      if (p && (p.email || p.connected || p.authenticated)) push(p);
    }
  }
  if (payload.snapshot && typeof payload.snapshot === "object") {
    for (const a of extractAccountsFromPayload(payload.snapshot, sourceLabel)) {
      collected.push(a);
    }
  }
  if (payload.email && !payload.primary && !Array.isArray(payload.accounts)) {
    push(payload);
  }
  return mergeImportedAccounts([], collected, sourceLabel).accounts;
}

export async function discoverRemoteTargets(opts = {}) {
  const disableFetch = Boolean(opts.disableFetch);
  const apiBase = String(opts.apiBase || "").replace(/\/+$/, "");
  const targets = [];
  const seen = new Set();

  const addTarget = (raw) => {
    if (!raw || typeof raw !== "object") return;
    const kind = String(raw.kind || "ssh").trim().toLowerCase();
    const host = String(raw.host || raw.id || "").trim();
    if (kind === "ssh" && !isRealHostId(host)) return;
    const id = String(raw.id || `${kind}:${host || raw.name || "default"}`).trim();
    const dedupeKey = kind === "ssh" ? `ssh:${host.toLowerCase()}` : `${kind}:${id.toLowerCase()}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    const label = formatTargetLabel({ ...raw, kind, host, id });
    targets.push({
      id,
      kind,
      host,
      name: String(raw.name || host || id).trim(),
      label,
      desc: String(
        raw.desc ||
        (kind === "darkmatter-daemon"
          ? "Connected Daemon"
          : kind === "sync"
            ? "Sync Chain Peer"
            : "SSH Host")
      ).trim(),
      user: String(raw.user || "").trim(),
      port: String(raw.port || "").trim(),
      endpoint: String(raw.endpoint || raw.hubUrl || "").trim(),
    });
  };

  /* 1. SSR state hosts */
  try {
    const ssr = typeof window !== "undefined" ? window.__CSG_SSR_STATE__ : null;
    if (ssr && typeof ssr === "object") {
      if (isRealHostId(ssr.sshHost)) {
        addTarget({ id: ssr.sshHost, kind: "ssh", host: ssr.sshHost, label: `SSH: ${ssr.sshHost}` });
      }
      if (Array.isArray(ssr.sshHosts)) {
        for (const h of ssr.sshHosts) {
          const hid = String(typeof h === "string" ? h : (h && (h.host || h.id)) || "").trim();
          if (isRealHostId(hid)) {
            addTarget({
              id: hid,
              kind: "ssh",
              host: hid,
              label: (typeof h === "object" && h && h.label) ? h.label : `SSH: ${hid}`,
            });
          }
        }
      }
    }
  } catch {
    /* ignore */
  }

  /* 2. URL ?remote=<host>, persisted execution target, active remote, and saved SSH prefs */
  try {
    const st = getStorage();
    if (typeof window !== "undefined" && window.location && window.location.search) {
      const qHost = String(new URLSearchParams(window.location.search).get("remote") || "").trim();
      if (isRealHostId(qHost)) {
        if (st) {
          try { st.setItem("csg_active_remote", qHost); } catch { /* ignore */ }
        }
        addTarget({ id: qHost, kind: "ssh", host: qHost, label: `SSH: ${qHost}` });
      }
    }
    const execTarget = readJson("csg_execution_target", null);
    if (execTarget && isRealHostId(execTarget.host || execTarget.remoteHost)) {
      const h = String(execTarget.host || execTarget.remoteHost).trim();
      addTarget({ id: h, kind: "ssh", host: h, label: `SSH: ${h}` });
    }
    const activeRem = st ? String(st.getItem("csg_active_remote") || "").trim() : "";
    if (isRealHostId(activeRem)) {
      addTarget({ id: activeRem, kind: "ssh", host: activeRem, label: `SSH: ${activeRem}` });
    }
    const prefs = loadSshSyncPrefs();
    if (isRealHostId(prefs.host)) {
      addTarget({
        id: prefs.host,
        kind: "ssh",
        host: prefs.host,
        user: prefs.user,
        port: prefs.port,
        label: `SSH: ${prefs.host}`,
      });
    }
  } catch {
    /* ignore */
  }

  /* 3. Cached sync sessions */
  try {
    const cachedSessions = readJson(SYNC_SESSIONS_STORAGE_KEY, []);
    const list = Array.isArray(cachedSessions)
      ? cachedSessions
      : (cachedSessions && Array.isArray(cachedSessions.sessions) ? cachedSessions.sessions : []);
    for (const s of list) {
      if (!s || typeof s !== "object") continue;
      const rawKind = String(s.kind || s.type || "sync").toLowerCase();
      if (rawKind === "ssh" && isRealHostId(s.host)) {
        addTarget({ id: s.host, kind: "ssh", host: s.host, label: `SSH: ${s.host}` });
      } else {
        addTarget({
          id: String(s.id || s.sessionId || s.name || "daemon"),
          kind: rawKind === "darkmatter-daemon" ? "darkmatter-daemon" : "sync",
          host: String(s.host || "").trim(),
          name: String(s.name || s.label || s.host || "Sync Chain Session").trim(),
          endpoint: String(s.endpoint || s.hubUrl || "").trim(),
        });
      }
    }
  } catch {
    /* ignore */
  }

  /* 4. Live HTTP discovery */
  if (!disableFetch && typeof fetch === "function") {
    const tryJson = async (url) => {
      try {
        const resp = await fetch(url, { credentials: "include", cache: "no-store" });
        if (!resp || !resp.ok) return null;
        const ctype = String(resp.headers && resp.headers.get ? resp.headers.get("content-type") : "");
        if (ctype && !ctype.includes("json")) return null;
        return await resp.json();
      } catch {
        return null;
      }
    };

    const isSyncOnlyBase = /^https?:\/\/api\.kali\.best(\/|$|:)/i.test(String(apiBase || "").trim());
    const [sshHostsRes, syncSessionsRes] = await Promise.all([
      isSyncOnlyBase
        ? Promise.resolve(null)
        : tryJson(`${apiBase}/api/ssh/hosts`).then((d) => d || tryJson(`${apiBase}/api/ssh`)),
      isSyncOnlyBase
        ? Promise.resolve(null)
        : tryJson(`${apiBase}/api/sync/sessions`).then((d) => d || tryJson(`${apiBase}/v1/sync/sessions`)),
    ]);

    if (sshHostsRes) {
      const rawList = Array.isArray(sshHostsRes)
        ? sshHostsRes
        : (Array.isArray(sshHostsRes.hosts) ? sshHostsRes.hosts : []);
      for (const h of rawList) {
        const hid = String(typeof h === "string" ? h : (h && (h.host || h.id)) || "").trim();
        if (!isRealHostId(hid)) continue;
        addTarget({
          id: hid,
          kind: "ssh",
          host: hid,
          label: (typeof h === "object" && h && h.label) ? h.label : `SSH: ${hid}`,
        });
      }
    }

    if (syncSessionsRes) {
      const rawSessions = Array.isArray(syncSessionsRes)
        ? syncSessionsRes
        : (Array.isArray(syncSessionsRes.sessions) ? syncSessionsRes.sessions : (syncSessionsRes.id ? [syncSessionsRes] : []));
      for (const s of rawSessions) {
        if (!s || typeof s !== "object") continue;
        const rawKind = String(s.kind || s.type || "sync").toLowerCase();
        if (rawKind === "ssh" && isRealHostId(s.host)) {
          addTarget({ id: s.host, kind: "ssh", host: s.host, label: `SSH: ${s.host}` });
        } else {
          addTarget({
            id: String(s.id || s.sessionId || s.name || "daemon"),
            kind: rawKind === "darkmatter-daemon" ? "darkmatter-daemon" : "sync",
            host: String(s.host || "").trim(),
            name: String(s.name || s.label || s.host || "Sync Chain Session").trim(),
            endpoint: String(s.endpoint || s.hubUrl || "").trim(),
          });
        }
      }
    }
  }

  return targets;
}

export async function pullAccountsFromTarget(target, opts = {}) {
  const disableFetch = Boolean(opts.disableFetch);
  const apiBase = String(opts.apiBase || "").replace(/\/+$/, "");
  if (!target || typeof target !== "object") {
    const existingAccounts = loadKeychainAccounts();
    return {
      ok: false,
      reachable: false,
      accounts: existingAccounts,
      added: 0,
      updated: 0,
      total: existingAccounts.length,
      sourceLabel: "No SSH host selected",
      timestamp: new Date().toLocaleTimeString(),
      message: "Select or enter an SSH host before pulling accounts.",
      error: "No SSH host configured",
    };
  }
  const effectiveTarget = target;
  const host = String(effectiveTarget.host || "").trim();
  const user = String(effectiveTarget.user || opts.user || "").trim();
  const port = String(effectiveTarget.port || opts.port || "22").trim();
  const sourceLabel = formatTargetLabel(effectiveTarget);

  const collected = [];
  let reachable = false;
  let errorMsg = "";

  if (!disableFetch && typeof fetch === "function") {
    const st = getStorage();
    const token = st ? String(st.getItem(SYNC_TOKEN_STORAGE_KEY) || "").trim() : "";
    const headers = { Accept: "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    const tryFetchJson = async (url, init = {}) => {
      try {
        const resp = await fetch(url, {
          credentials: "include",
          cache: "no-store",
          ...init,
          headers: { ...headers, ...(init.headers || {}) },
        });
        if (!resp || !resp.ok) return null;
        const ctype = String(resp.headers && resp.headers.get ? resp.headers.get("content-type") : "");
        if (ctype && !ctype.includes("json")) return null;
        return await resp.json();
      } catch {
        return null;
      }
    };

    const targetBase = effectiveTarget.endpoint
      ? String(effectiveTarget.endpoint).replace(/\/+$/, "")
      : apiBase;

    if ((effectiveTarget.kind === "ssh" || effectiveTarget.kind === "custom") && isRealHostId(host)) {
      const pullPayload = await tryFetchJson(`${apiBase}/api/sync/ssh/pull-accounts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ host, user, port }),
      });
      if (pullPayload) {
        reachable = true;
        collected.push(...extractAccountsFromPayload(pullPayload, sourceLabel));
      }

      if (collected.length === 0) {
        const usageUrl = `${apiBase}/api/usage?host=${encodeURIComponent(host)}`;
        const usagePayload = await tryFetchJson(usageUrl);
        if (usagePayload && usagePayload.ok !== false) {
          reachable = true;
          collected.push(...extractAccountsFromPayload(usagePayload, sourceLabel));
        }
      }
    }

    if (collected.length === 0) {
      const snapPayload = await tryFetchJson(`${targetBase}/api/sync/snapshot`);
      if (snapPayload) {
        reachable = true;
        collected.push(...extractAccountsFromPayload(snapPayload, sourceLabel));
      }
    }

    if (collected.length === 0) {
      const usageFallback = await tryFetchJson(`${targetBase}/api/usage`);
      if (usageFallback && usageFallback.ok !== false) {
        reachable = true;
        collected.push(...extractAccountsFromPayload(usageFallback, sourceLabel));
      }
    }
  }

  /* Also inspect live in-memory usage cache if present */
  try {
    const cache = typeof window !== "undefined" ? window.__CSG_USAGE_CACHE__ : null;
    if (cache && cache.data && typeof cache.data === "object") {
      const fromCache = extractAccountsFromPayload(cache.data, sourceLabel);
      if (fromCache.length > 0) {
        reachable = true;
        collected.push(...fromCache);
      }
    }
  } catch {
    /* ignore */
  }

  const existing = loadKeychainAccounts();
  const merged = mergeImportedAccounts(existing, collected, sourceLabel);
  const saved = saveKeychainAccounts(merged.accounts, {
    added: merged.added,
    sourceHost: sourceLabel,
  });

  const timestamp = new Date().toLocaleTimeString();
  saveSshSyncPrefs({
    host: isRealHostId(host) ? host : loadSshSyncPrefs().host,
    user: user || "",
    port: port || "22",
    selectedId: effectiveTarget.id || host || "",
    lastSynced: timestamp,
  });

  let message = "";
  if (merged.added > 0) {
    message = `Pulled ${merged.added} account${merged.added === 1 ? "" : "s"} from ${sourceLabel} into local keychain.`;
  } else if (collected.length > 0) {
    message = `Keychain synced with ${sourceLabel} (${saved.length} account${saved.length === 1 ? "" : "s"}).`;
  } else if (reachable) {
    message = `Connected to ${sourceLabel}. No additional accounts found (${saved.length} in keychain).`;
  } else {
    message = `Could not reach ${sourceLabel} right now. Host saved for next pull.`;
    errorMsg = "Daemon unreachable";
  }

  return {
    ok: reachable || merged.added > 0,
    reachable,
    accounts: saved,
    added: merged.added,
    updated: merged.updated,
    total: saved.length,
    sourceLabel,
    timestamp,
    message,
    error: errorMsg,
  };
}

export async function autoScanAndImportAccounts(opts = {}) {
  const disableFetch = Boolean(opts.disableFetch);
  const apiBase = String(opts.apiBase || "").replace(/\/+$/, "");
  const targets = await discoverRemoteTargets({ disableFetch, apiBase });
  const scannedSources = [];
  const discovered = [];

  /* Check in-memory usage cache and SSR state first */
  try {
    const cache = typeof window !== "undefined" ? window.__CSG_USAGE_CACHE__ : null;
    if (cache && cache.data) {
      const fromCache = extractAccountsFromPayload(cache.data, targets[0] ? targets[0].label : "local");
      if (fromCache.length > 0) {
        discovered.push(...fromCache);
        scannedSources.push(targets[0] ? targets[0].label : "local");
      }
    }
    const ssr = typeof window !== "undefined" ? window.__CSG_SSR_STATE__ : null;
    if (ssr && ssr.account) {
      const fromSsr = extractAccountsFromPayload({ account: ssr.account }, ssr.sshHost ? `SSH: ${ssr.sshHost}` : "local");
      if (fromSsr.length > 0) {
        discovered.push(...fromSsr);
        scannedSources.push(ssr.sshHost ? `SSH: ${ssr.sshHost}` : "local");
      }
    }
  } catch {
    /* ignore */
  }

  /* Non-blocking probe of connected local daemon and primary SSH host */
  if (!disableFetch && typeof fetch === "function") {
    const primaryLabel = targets[0] ? targets[0].label : "local";
    const probeUrls = [
      { url: `${apiBase}/api/usage`, label: primaryLabel },
      { url: `${apiBase}/api/sync/snapshot`, label: primaryLabel },
    ];
    const results = await Promise.all(
      probeUrls.map(async ({ url, label }) => {
        try {
          const resp = await fetch(url, { credentials: "include", cache: "no-store" });
          if (!resp || !resp.ok) return [];
          const ctype = String(resp.headers && resp.headers.get ? resp.headers.get("content-type") : "");
          if (ctype && !ctype.includes("json")) return [];
          const data = await resp.json();
          const accts = extractAccountsFromPayload(data, label);
          if (accts.length > 0) scannedSources.push(label);
          return accts;
        } catch {
          return [];
        }
      })
    );
    for (const list of results) {
      discovered.push(...list);
    }
  }

  const existing = loadKeychainAccounts();
  const merged = mergeImportedAccounts(existing, discovered, scannedSources[0] || "local");
  const saved = discovered.length > 0
    ? saveKeychainAccounts(merged.accounts, {
        added: merged.added,
        sourceHost: scannedSources[0] || (targets[0] ? targets[0].label : "local"),
      })
    : existing;

  return {
    targets,
    accounts: saved,
    added: merged.added,
    scannedSources: Array.from(new Set(scannedSources)),
    completedAt: new Date().toISOString(),
  };
}
