/*
 * CantSeeGravity Remote SSH Host & Sync Controller.
 * Security invariants:
 * - Zero bearer tokens, cookies, or sync seeds in URLs, localStorage, DOM, or logs.
 * - Every remote and sync request uses credentials: "include" (HttpOnly,
 *   Secure, SameSite cookie session bound to a trusted device).
 */

import {
  fetchJailsState,
  renderFirejailManagerPanel,
  selectExecutionTarget,
} from "../firejail/firejail_layer.js";

const REMOTE_HUB_ICONS = Object.freeze({
  shield14:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M480-100q-123-31-201.5-143.5T200-496V-720l280-105l280,105v224q0,140-78.5,252.5T480-100Zm0-62q97-28 158.5-119.5T700-496V-678l-220-82l-220,82v182q0,123 61.5,214.5T480-162Zm0-318Z"/></svg>',
  chrome14:
    '<svg xmlns="http://www.w3.org/2000/svg" data-chrome-icon="/brand/svg/chrome-product-icon.svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z"/></svg>',
  computer14:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z"/></svg>',
  terminal:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-secondary-foreground"><path d="M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-640H160v387.69q0,4.62 3.85,8.46t8.46,3.85ZM300-294.23L258.23-336l103-104l-104-104L300-585.77L445.77-440L300-294.23ZM490-290v-60H710v60H490Z"/></svg>',
  terminal14:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-640H160v387.69q0,4.62 3.85,8.46t8.46,3.85ZM300-294.23L258.23-336l103-104l-104-104L300-585.77L445.77-440L300-294.23ZM490-290v-60H710v60H490Z"/></svg>',
  close:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg>',
  checkCircle14:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M423.23-309.85L692.15-578.77L650-620.92L423.23-394.15l-114-114L267.08-466L423.23-309.85ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"/></svg>',
  chevronRight14:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 transition-transform"><path d="M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z"/></svg>',
});

export const REMOTE_SURFACE_ID = 21;

export function shouldUseCustomRemote() {
  try {
    return Boolean(
      typeof window !== "undefined" &&
      window.CSGVdomApplier &&
      typeof window.CSGVdomApplier.shouldUseCustom === "function" &&
      window.CSGVdomApplier.shouldUseCustom("remote")
    );
  } catch (_) {
    return false;
  }
}

function isDesktopAppMode() {
  try {
    if (typeof document !== "undefined" && document.body && document.body.dataset) {
      if (document.body.dataset.csgDesktopApp === "1") return true;
      if (document.body.dataset.csgBrowserMode === "1") return false;
    }
    if (typeof window !== "undefined") {
      const ua = String((typeof navigator !== "undefined" && navigator && navigator.userAgent) || "");
      return Boolean(
        window.__CSG_IS_DESKTOP__ === true ||
          window.csgDesktop === true ||
          window.agyBridge ||
          window.electronAPI ||
          (window.chrome && window.chrome.webview) ||
          (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.csg) ||
          (typeof process !== "undefined" && process && process.versions && process.versions.electron) ||
          /Electron|DarkmatterDesktop|CantSeeGravity/i.test(ua)
      );
    }
  } catch (_) {}
  return false;
}

function defaultTargetLabel() {
  return isDesktopAppMode() ? "This Computer" : "Browser";
}

function isRemoteHost(alias) {
  return Boolean(alias && alias !== "local" && alias !== "browser" && alias !== "This Computer" && alias !== "Browser");
}

function normalizeSshHostEntry(item) {
  if (!item) return null;
  if (typeof item === "string") {
    const alias = item.trim();
    if (!alias || !isRemoteHost(alias)) return null;
    return { alias, label: alias, host: alias };
  }
  if (typeof item === "object") {
    const alias = String(item.alias || item.name || item.host || "").trim();
    if (!alias || !isRemoteHost(alias)) return null;
    return {
      alias,
      label: String(item.label || alias),
      host: String(item.hostname || item.host || alias),
    };
  }
  return null;
}

function normalizeSshHostList(raw) {
  if (!Array.isArray(raw)) return [];
  const normalized = [];
  const seen = new Set();
  for (const item of raw) {
    const entry = normalizeSshHostEntry(item);
    if (!entry || seen.has(entry.alias)) continue;
    seen.add(entry.alias);
    normalized.push(entry);
  }
  return normalized;
}

function readSsrSshHosts() {
  try {
    if (
      typeof window !== "undefined" &&
      window.__CSG_SSR_STATE__ &&
      Array.isArray(window.__CSG_SSR_STATE__.sshHosts)
    ) {
      return normalizeSshHostList(window.__CSG_SSR_STATE__.sshHosts);
    }
  } catch (_) {}
  return [];
}

function getOrCreateBrowserDeviceId() {
  const key = "csg.device.id.v1";
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const existing = String(window.localStorage.getItem(key) || "").trim();
      if (existing && /^[a-zA-Z0-9._-]{4,64}$/.test(existing)) return existing;
    }
  } catch (_) {}
  let generated = "";
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      generated = `dev-${crypto.randomUUID().slice(0, 12)}`;
    } else if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(6);
      crypto.getRandomValues(bytes);
      generated = `dev-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
    }
  } catch (_) {}
  if (!generated) generated = `dev-${Date.now().toString(36)}`;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(key, generated);
    }
  } catch (_) {}
  return generated;
}

export function createRemoteHubController(options = {}) {
  const apiBase = options.apiBase || "";
  const defaultEnvBase = (
    (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
    (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
    ""
  ).replace(/\/+$/, "");
  const remoteEnvBase = options.remoteEnvBase || defaultEnvBase;
  const initialHosts = Array.isArray(options.sshHosts)
    ? normalizeSshHostList(options.sshHosts)
    : readSsrSshHosts();
  const state = {
    activeHost: "",
    activeTab: "ssh",
    executionTarget: {
      mode: isDesktopAppMode() ? "host" : "browser",
      jail: "",
      remoteHost: "",
      authority: "",
      label: defaultTargetLabel(),
    },
    remoteAuthority: "",
    connState: "connected",
    deviceId: getOrCreateBrowserDeviceId(),
    deviceTrust: "pending",
    trustedDevices: [],
    sshHosts: initialHosts,
    activeEnv: "",
    envSubmenuOpen: false,
    hydrated: {
      info: null,
      projects: [],
      conversations: [],
      pinned: [],
      preferences: null,
      models: [],
      skills: [],
      swarms: [],
      envs: [],
    },
    sync: {
      joined: false,
      holywispAuthBound: true,
      cursorSeq: 0,
      chainPrefix: "unpaired",
    },
  };

  async function secureFetchJson(endpoint, init = {}) {
    const resp = await fetch(`${apiBase}${endpoint}`, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
    const text = await resp.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (_) {}
    return { ok: resp.ok, status: resp.status, data: json, raw: text };
  }

  async function secureFetchAbsoluteJson(url, init = {}) {
    const resp = await fetch(url, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
    const text = await resp.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (_) {}
    return { ok: resp.ok, status: resp.status, data: json, raw: text };
  }

  function updateSshBadge(hostAlias, modeOverride) {
    if (typeof document === "undefined") return;
    const badge = document.querySelector('[data-testid="ssh-host-label"]');
    if (!badge) return;
    badge.className =
      "flex min-w-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-sm font-medium text-muted-foreground";
    const mode = modeOverride || state.executionTarget.mode || "host";
    if (mode === "firejail-host" || mode === "firejail-remote") {
      const label = state.executionTarget.label || hostAlias || "Firejail";
      badge.innerHTML = `${REMOTE_HUB_ICONS.shield14}<span class="truncate">${escapeHtml(label)}</span>`;
    } else if (hostAlias && isRemoteHost(hostAlias)) {
      badge.innerHTML = `${REMOTE_HUB_ICONS.terminal14}<span class="truncate">SSH: ${escapeHtml(hostAlias)}</span>`;
    } else if (isDesktopAppMode()) {
      badge.innerHTML = `${REMOTE_HUB_ICONS.computer14}<span class="truncate">This Computer</span>`;
    } else {
      badge.innerHTML = `${REMOTE_HUB_ICONS.chrome14}<span class="truncate">Browser</span>`;
    }
  }

  function applyExecutionTargetDetail(detail) {
    if (!detail || typeof detail !== "object") return;
    const isDesktop = isDesktopAppMode();
    const rawMode = typeof detail.mode === "string" ? detail.mode : (isDesktop ? "host" : "browser");
    const mode = !isDesktop && rawMode === "host" ? "browser" : rawMode;
    const jail = typeof detail.jail === "string" ? detail.jail : "";
    const remoteHost = typeof detail.remoteHost === "string" ? detail.remoteHost : "";
    const authority = typeof detail.authority === "string" ? detail.authority : "";
    const label = typeof detail.label === "string" ? detail.label : (remoteHost ? `SSH: ${remoteHost}` : defaultTargetLabel());
    state.executionTarget = { mode, jail, remoteHost, authority, label };
    state.remoteAuthority = authority;
    if (mode === "browser" || mode === "host") {
      state.activeHost = "";
      updateSshBadge(isDesktop ? "local" : "browser", mode);
    } else if (mode === "remote") {
      state.activeHost = isRemoteHost(remoteHost) ? remoteHost : "";
      updateSshBadge(state.activeHost || (isDesktop ? "local" : "browser"), "remote");
    } else {
      state.activeHost = label;
      updateSshBadge(label, mode);
    }
  }

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("csg:execution-target-changed", (ev) => {
      if (ev && ev.detail) {
        applyExecutionTargetDetail(ev.detail);
      }
    });
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function applySyncedModels(modelsList, hostAlias = "") {
    const models = Array.isArray(modelsList) ? modelsList : [];
    state.hydrated.models = models;
    if (typeof window !== "undefined") {
      window.csgSyncedModels = models;
      if (typeof window.dispatchEvent === "function") {
        window.dispatchEvent(
          new CustomEvent("csg:models-updated", {
            detail: { host: hostAlias || "local", models },
          })
        );
      }
    }
    return models;
  }

  function isNoLocalDaemonBase(base) {
    if (typeof window === "undefined") return false;
    const raw = String(base || "").trim();
    if (raw) {
      try {
        if (new URL(raw).hostname.toLowerCase() === "api.kali.best") return true;
      } catch (_) {
        if (/^https?:\/\/api\.kali\.best(\/|$|:)/i.test(raw)) return true;
      }
    }
    if (window.__CSG_SSR_STATE__ && window.__CSG_SSR_STATE__.authenticated === false && !window.__APP_CONFIG__) {
      return true;
    }
    if (!window.__APP_CONFIG__ && !window.__CSG_SSR_STATE__) {
      const host = String((window.location && window.location.hostname) || "").toLowerCase();
      if (host === "kali.best" || host.endsWith(".kali.best") || host.endsWith(".pages.dev")) {
        return true;
      }
    }
    return false;
  }

  async function fetchSshHosts(baseOverride) {
    const base = baseOverride || remoteEnvBase;
    if (isNoLocalDaemonBase(base)) {
      return { ok: false, hosts: state.sshHosts };
    }
    const candidates = [`${base}/api/ssh/hosts`, `${base}/api/remote/hosts`, `${base}/api/ssh`];
    for (const url of candidates) {
      try {
        const res = await secureFetchAbsoluteJson(url, { method: "GET" });
        if (res.ok && res.data !== null) {
          const raw = Array.isArray(res.data)
            ? res.data
            : Array.isArray(res.data.hosts)
              ? res.data.hosts
              : Array.isArray(res.data.items)
                ? res.data.items
                : null;
          if (raw === null) continue;
          const normalized = normalizeSshHostList(raw);
          state.sshHosts = normalized;
          return { ok: true, hosts: normalized };
        }
      } catch (_) {}
    }
    return { ok: false, hosts: state.sshHosts };
  }

  async function probeDevboxModels(baseOverride) {
    const base = baseOverride || remoteEnvBase;
    if (isNoLocalDaemonBase(base)) {
      return { ok: false, count: state.hydrated.models.length, models: state.hydrated.models };
    }
    try {
      const [modelsRes] = await Promise.allSettled([
        secureFetchAbsoluteJson(`${base}/api/models`, { method: "GET" }),
        fetchSshHosts(base),
      ]);
      if (modelsRes.status === "fulfilled" && modelsRes.value && modelsRes.value.ok && modelsRes.value.data !== null) {
        const d = modelsRes.value.data;
        const list = Array.isArray(d) ? d : Array.isArray(d.models) ? d.models : Array.isArray(d.items) ? d.items : [];
        applySyncedModels(list, state.activeHost || "local");
        return { ok: true, count: list.length, models: list };
      }
    } catch (_) {}
    return { ok: false, count: state.hydrated.models.length, models: state.hydrated.models };
  }

  async function hydrateDevboxRemote(hostAliasOrBase, baseOverride) {
    const isUrl = typeof hostAliasOrBase === "string" && /^https?:\/\//i.test(hostAliasOrBase);
    const hostAlias =
      !isUrl && typeof hostAliasOrBase === "string" && hostAliasOrBase
        ? hostAliasOrBase
        : (state.activeHost || "");
    const base = baseOverride || (isUrl ? hostAliasOrBase : remoteEnvBase);
    if (isNoLocalDaemonBase(base)) {
      return {
        info: null,
        conversations: [],
        pinned: [],
        preferences: null,
        models: [],
        projects: [],
        skills: [],
        swarms: [],
        envs: [],
      };
    }
    const endpoints = [
      ["info", "/api/remote/info"],
      ["conversations", "/api/conversations"],
      ["pinned", "/api/pinned"],
      ["preferences", "/api/preferences"],
      ["models", "/api/models"],
      ["projects", "/api/projects"],
      ["skills", "/api/skills"],
      ["swarms", "/api/swarms"],
      ["envs", "/api/envs"],
    ];
    const settled = await Promise.allSettled(
      endpoints.map(([, ep]) => secureFetchAbsoluteJson(`${base}${ep}`, { method: "GET" }))
    );
    const out = {
      info: null,
      conversations: [],
      pinned: [],
      preferences: null,
      models: [],
      projects: [],
      skills: [],
      swarms: [],
      envs: [],
    };
    for (let i = 0; i < endpoints.length; i++) {
      const key = endpoints[i][0];
      const item = settled[i];
      if (item.status === "fulfilled" && item.value && item.value.ok && item.value.data !== null) {
        const d = item.value.data;
        if (key === "info" || key === "preferences") {
          out[key] = d;
        } else if (Array.isArray(d)) {
          out[key] = d;
        } else if (Array.isArray(d[key])) {
          out[key] = d[key];
        } else if (Array.isArray(d.tabs) && key === "pinned") {
          out[key] = d.tabs;
        } else if (Array.isArray(d.items)) {
          out[key] = d.items;
        }
      }
    }
    state.hydrated = out;
    state.remoteAuthority = isRemoteHost(hostAlias) ? `ssh-remote+${hostAlias}` : "";
    updateSshBadge(hostAlias || "local");
    applySyncedModels(out.models, hostAlias || "local");
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(
        new CustomEvent("csg:remote-hydrated", {
          detail: { host: hostAlias, authority: state.remoteAuthority, ...out },
        })
      );
      window.dispatchEvent(
        new CustomEvent("csg:sidebar-set-data", {
          detail: { host: hostAlias, projects: out.projects, conversations: out.conversations },
        })
      );
      window.dispatchEvent(
        new CustomEvent("csg:pinned-tabs-updated", {
          detail: { host: hostAlias, pinned: out.pinned },
        })
      );
      window.dispatchEvent(
        new CustomEvent("csg:preferences-synced", {
          detail: { host: hostAlias, preferences: out.preferences },
        })
      );
      window.dispatchEvent(
        new CustomEvent("csg:projects-updated", {
          detail: { host: hostAlias, projects: out.projects },
        })
      );
      window.dispatchEvent(
        new CustomEvent("csg:skills-updated", {
          detail: { host: hostAlias, skills: out.skills },
        })
      );
      window.dispatchEvent(
        new CustomEvent("csg:swarms-updated", {
          detail: { host: hostAlias, swarms: out.swarms },
        })
      );
      window.dispatchEvent(
        new CustomEvent("csg:envs-updated", {
          detail: { host: hostAlias, envs: out.envs },
        })
      );
    }
    return out;
  }

  async function fetchEnvs(baseOverride) {
    const base = baseOverride || remoteEnvBase;
    const res = await secureFetchAbsoluteJson(`${base}/api/envs`, { method: "GET" });
    if (res.ok && res.data !== null) {
      const list = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data.envs)
          ? res.data.envs
          : Array.isArray(res.data.items)
            ? res.data.items
            : [];
      state.hydrated.envs = list;
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:envs-updated", { detail: { host: state.activeHost || "local", envs: list } }));
      }
      return { ok: true, envs: list };
    }
    return { ok: false, status: res.status, envs: state.hydrated.envs };
  }

  function selectEnv(envName) {
    state.activeEnv = String(envName || "");
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(
        new CustomEvent("csg:env-selected", { detail: { env: state.activeEnv, host: state.activeHost } })
      );
    }
    return { ok: true, activeEnv: state.activeEnv };
  }

  async function createEnv(name, baseOverride) {
    const base = baseOverride || remoteEnvBase;
    const envName = String(name || `env-${Date.now().toString(36)}`).trim();
    const res = await secureFetchAbsoluteJson(`${base}/api/envs`, {
      method: "POST",
      body: JSON.stringify({ name: envName }),
    });
    if (res.ok) {
      const createdName = (res.data && (res.data.name || res.data.id)) || envName;
      await fetchEnvs(base);
      selectEnv(createdName);
      return { ok: true, status: res.status, name: createdName, data: res.data };
    }
    return { ok: false, status: res.status, data: res.data };
  }

  async function connectHost(alias) {
    const cleanAlias = typeof alias === "string" ? alias.trim() : "";
    const isRemote = isRemoteHost(cleanAlias);
    if (isRemote && state.deviceTrust !== "trusted") {
      state.connState = "revoked";
      return { ok: false, requiresTrust: true, host: cleanAlias };
    }
    state.connState = "connecting";
    try {
      const res = await secureFetchJson("/v1/sync/health", { method: "GET" });
      if (res.ok && res.data && res.data.ok) {
        state.activeHost = isRemote ? cleanAlias : "";
        state.connState = "connected";
        state.sync.joined = true;
        state.sync.cursorSeq = Number(res.data.pushes || state.sync.cursorSeq || 0);
        let hydrated = null;
        if (isRemote) {
          if (!state.sshHosts.some((h) => h.alias === cleanAlias)) {
            state.sshHosts.push({ alias: cleanAlias, label: cleanAlias, host: cleanAlias });
          }
          hydrated = await hydrateDevboxRemote(cleanAlias);
        } else {
          state.remoteAuthority = "";
          updateSshBadge("local");
        }
        return {
          ok: true,
          host: state.activeHost || "local",
          status: res.status,
          service: res.data.service || "agy_sync",
          hydrated,
        };
      }
      state.connState = "disconnected";
      return { ok: false, host: cleanAlias || "local", status: res.status };
    } catch (_) {
      state.connState = "disconnected";
      return { ok: false, host: cleanAlias || "local", status: 0 };
    }
  }

  async function setDeviceTrust(trust) {
    state.deviceTrust = trust;
    if (trust === "revoked" && isRemoteHost(state.activeHost)) {
      state.connState = "revoked";
    }
    try {
      const endpoint = trust === "revoked" ? "/v1/trust/revoke" : "/v1/trust/enroll";
      await secureFetchJson(endpoint, {
        method: "POST",
        body: JSON.stringify({ device_id: state.deviceId, label: "cantseegravity-web", trust }),
      });
    } catch (_) {}
    return { deviceId: state.deviceId, trust: state.deviceTrust };
  }

  async function mintQrEnrollment(ttlSec = 1800) {
    const body = JSON.stringify({
      device_id: state.deviceId,
      label: "cantseegravity-web",
      ttl_sec: Math.min(3600, Math.max(60, Number(ttlSec) || 1800)),
    });
    let res = await secureFetchJson("/api/sync/qr-code", {
      method: "POST",
      body,
    });
    if (!res.ok && (res.status === 404 || res.status === 405 || res.status === 502 || res.status === 503)) {
      res = await secureFetchJson("/v1/trust/qr-code", {
        method: "POST",
        body,
      });
    }
    if (!res.ok || !res.data || !res.data.payload) {
      const msg = (res.data && res.data.error) || `HTTP ${res.status}`;
      throw new Error(`QR mint failed: ${msg}`);
    }
    return {
      payload: res.data.payload,
      words: Array.isArray(res.data.words) ? res.data.words : [],
      svgMarkup: typeof res.data.svg === "string" ? res.data.svg : "",
    };
  }

  async function approveQrPayload(scanned) {
    const enrollCode = scanned && typeof scanned.enroll_code === "string" ? scanned.enroll_code : "";
    const redeemBody = JSON.stringify({
      device_id: state.deviceId,
      label: "cantseegravity-web",
      ...(enrollCode ? { enroll_code: enrollCode } : {}),
      ...(scanned && Array.isArray(scanned.words) ? { words: scanned.words } : {}),
    });
    let redeemRes = await secureFetchJson("/api/sync/qr-redeem", {
      method: "POST",
      body: redeemBody,
    });
    if (
      !redeemRes.ok &&
      (redeemRes.status === 404 || redeemRes.status === 405 || redeemRes.status === 502 || redeemRes.status === 503)
    ) {
      redeemRes = await secureFetchJson("/v1/trust/qr-redeem", {
        method: "POST",
        body: redeemBody,
      });
    }
    if (!redeemRes.ok) {
      const msg = (redeemRes.data && redeemRes.data.error) || `HTTP ${redeemRes.status}`;
      throw new Error(`QR redeem failed: ${msg}`);
    }
    state.deviceTrust = "trusted";
    state.sync.joined = true;
    const deviceId = (redeemRes.data && redeemRes.data.device_id) || state.deviceId;
    return { ok: true, state: "trusted", deviceId };
  }

  let qrModalCtrl = null;
  async function openQrPairingModal(openerEl = null, opts = {}) {
    const mode = opts && opts.mode === "scan" ? "scan" : "present";
    if (!qrModalCtrl) {
      const [modalMod, renderMod] = await Promise.all([
        import("/ui/dialogs/qr_sync_modal.js").catch(() => null),
        import("/assets/qr_render.mjs").catch(() => null),
      ]);
      if (modalMod && typeof modalMod.wireQrSyncModal === "function") {
        let onRenderQrSvg = null;
        if (
          renderMod &&
          typeof renderMod.createC11QrSvgRenderer === "function" &&
          typeof window !== "undefined" &&
          window.CSGRuntime &&
          typeof window.CSGRuntime.encodeQr === "function"
        ) {
          onRenderQrSvg = renderMod.createC11QrSvgRenderer(
            (payloadJson) => window.CSGRuntime.encodeQr(payloadJson, { ecc: 3, centerBrandHole: true }),
            { centerMarkVerified: true }
          );
        }
        qrModalCtrl = modalMod.wireQrSyncModal({
          onMintEnrollment: mintQrEnrollment,
          onRenderQrSvg,
          onApprovePayload: approveQrPayload,
        });
      }
    }
    if (qrModalCtrl) {
      await qrModalCtrl.open(openerEl, mode);
      return true;
    }
    return false;
  }

  async function refreshSyncState() {
    try {
      const res = await secureFetchJson("/v1/sync/health", { method: "GET" });
      if (res.ok && res.data) {
        state.sync.joined = Boolean(res.data.ok);
        state.sync.cursorSeq = Number(res.data.pushes || 0);
        state.sync.chainPrefix = String(res.data.service || "agy_sync").slice(0, 16);
      }
    } catch (_) {}
    return { ...state.sync };
  }

  let activeDialogCtx = null;

  function ensureRemoteSurfaceStyles() {
    if (typeof document === "undefined" || !document.head || typeof document.getElementById !== "function") {
      return;
    }
    if (document.getElementById("csg-remote-surface-style")) {
      return;
    }
    const style = document.createElement("style");
    if (!style) return;
    style.id = "csg-remote-surface-style";
    style.textContent = `
@keyframes backdropFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes backdropFadeOut {
  from { opacity: 1; }
  to { opacity: 0; }
}
@keyframes modalFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes modalScaleIn {
  from { opacity: 0; transform: translate3d(0, 6px, 0) scale(0.97); }
  to { opacity: 1; transform: none; }
}
@keyframes modalScaleOut {
  from { opacity: 1; transform: none; }
  to { opacity: 0; transform: translate3d(0, 4px, 0) scale(0.97); }
}
.animate-backdropFadeIn {
  animation: backdropFadeIn 160ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)) forwards;
}
.animate-modalFadeIn {
  animation: modalFadeIn 160ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)) forwards;
}
.animate-modalScaleIn {
  animation: modalScaleIn 160ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)) forwards;
}
[data-testid="modal-backdrop"].is-closing,
.animate-backdropFadeIn.is-closing,
.animate-modalFadeIn.is-closing {
  animation: backdropFadeOut 140ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)) forwards;
  pointer-events: none;
}
#csg-remote-trust-dialog.is-closing,
.animate-modalScaleIn.is-closing {
  animation: modalScaleOut 140ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)) forwards;
  pointer-events: none;
}
#csg-remote-trust-dialog {
  display: flex;
  flex-direction: column;
  padding: 0;
  overflow: hidden;
  max-height: min(88vh, 820px);
  width: 100%;
  max-width: min(560px, calc(100vw - 32px));
  margin: auto;
  border-radius: 16px;
  border: 1px solid var(--agy-theme-border, var(--card-border, rgba(255, 255, 255, 0.08)));
  background: color-mix(in srgb, var(--agy-theme-card, var(--card, #131317)) 96%, transparent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: 0 20px 56px -16px rgb(0 0 0 / 0.72), 0 4px 14px -4px rgb(0 0 0 / 0.45);
  box-sizing: border-box;
}
#csg-remote-trust-dialog.max-w-2xl {
  max-width: min(680px, calc(100vw - 32px));
}
[data-csg-remote-center="1"] {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  box-sizing: border-box;
  z-index: 2147482150;
}
#csg-remote-trust-dialog [data-testid="ssh-connect-host-input"] {
  color-scheme: dark;
  border: 1px solid var(--agy-theme-border, var(--border, rgba(255, 255, 255, 0.08)));
  background: color-mix(in srgb, var(--agy-theme-input-bg, var(--sidebar-muted, rgba(255, 255, 255, 0.05))) 68%, transparent);
  color: var(--foreground, #ececef);
  transition: border-color 140ms ease, background-color 140ms ease;
}
#csg-remote-trust-dialog [data-testid="ssh-connect-host-input"]::placeholder {
  color: var(--muted-foreground, #87888f);
}
#csg-remote-trust-dialog [data-testid="ssh-connect-host-input"]:focus-visible {
  border-color: color-mix(in srgb, var(--foreground, #ececef) 24%, transparent);
  outline: 1px solid color-mix(in srgb, var(--foreground, #ececef) 14%, transparent);
  outline-offset: 0;
}
#csg-remote-trust-dialog button:focus-visible {
  outline: 1.5px solid color-mix(in srgb, var(--foreground, #ececef) 26%, transparent);
  outline-offset: 2px;
}
#csg-remote-trust-dialog .csg-rh-header {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 8px 8px 14px;
  border-bottom: 1px solid var(--border, rgba(255, 255, 255, 0.08));
  background: color-mix(in srgb, var(--agy-theme-card, var(--card, #131317)) 88%, transparent);
  min-height: 56px;
  box-sizing: border-box;
}
#csg-remote-trust-dialog .csg-rh-body {
  flex: 1 1 0%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  padding: 16px;
  padding-bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
}
#csg-remote-trust-dialog .csg-rh-close {
  width: 44px;
  height: 44px;
  min-width: 44px;
  min-height: 44px;
  flex-shrink: 0;
  border-radius: 10px;
  border: none;
  background: transparent;
  color: var(--muted-foreground, #87888f);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, transform 90ms ease;
}
#csg-remote-trust-dialog .csg-rh-close:hover {
  background: var(--sidebar-secondary, rgba(255, 255, 255, 0.09));
  color: var(--foreground, #fff);
}
#csg-remote-trust-dialog .csg-rh-close:active {
  background: color-mix(in srgb, var(--foreground, #fff) 16%, transparent);
  transform: scale(0.96);
}
#csg-remote-trust-dialog .csg-rh-tab {
  transition: background-color 120ms ease, color 120ms ease, filter 120ms ease, transform 90ms ease;
}
#csg-remote-trust-dialog .csg-rh-tab:hover:not(:disabled) {
  filter: brightness(1.08);
}
#csg-remote-trust-dialog .csg-rh-tab:active:not(:disabled) {
  filter: brightness(0.92);
  transform: translateY(0.5px) scale(0.98);
}
#csg-remote-trust-dialog [data-testid="ssh-connect-button"] {
  transition: filter 120ms ease, transform 90ms ease, box-shadow 120ms ease;
}
#csg-remote-trust-dialog [data-testid="ssh-connect-button"]:hover:not(:disabled) {
  filter: brightness(1.1);
  box-shadow: 0 2px 10px color-mix(in srgb, var(--primary, #d6006c) 38%, transparent);
}
#csg-remote-trust-dialog [data-testid="ssh-connect-button"]:active:not(:disabled) {
  filter: brightness(0.92);
  transform: translateY(0.5px) scale(0.98);
}
#csg-remote-trust-dialog .csg-select-pill:not([data-testid="ssh-connect-button"]) {
  transition: background-color 120ms ease, color 120ms ease, filter 120ms ease, transform 90ms ease;
}
#csg-remote-trust-dialog .csg-select-pill:not([data-testid="ssh-connect-button"]):hover:not(:disabled) {
  filter: brightness(1.12);
}
#csg-remote-trust-dialog .csg-select-pill:not([data-testid="ssh-connect-button"]):active:not(:disabled) {
  filter: brightness(0.92);
  transform: translateY(0.5px) scale(0.98);
}
#csg-remote-trust-dialog .csg-rh-host-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 48px;
  padding: 10px 14px;
  border: none;
  border-bottom: 1px solid var(--border, rgba(255, 255, 255, 0.08));
  background: transparent;
  color: var(--foreground, #fff);
  text-align: left;
  cursor: pointer;
  box-sizing: border-box;
  transition: background-color 120ms ease;
}
#csg-remote-trust-dialog .csg-rh-host-row:last-child {
  border-bottom: none;
}
#csg-remote-trust-dialog .csg-rh-host-row:hover {
  background: var(--muted, rgba(255, 255, 255, 0.05));
}
#csg-remote-trust-dialog .csg-rh-host-row:active {
  background: color-mix(in srgb, var(--foreground, #fff) 10%, transparent);
}
#csg-remote-trust-dialog .csg-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  box-sizing: border-box;
  border-bottom: 1px solid var(--agy-theme-border, var(--border, rgba(255, 255, 255, 0.07)));
}
#csg-remote-trust-dialog .csg-settings-row:last-child {
  border-bottom: none;
}
#csg-remote-trust-dialog [data-testid="ssh-machine-switcher-status"] {
  display: flex;
  align-items: center;
  gap: 6px;
}
#csg-remote-trust-dialog .csg-settings-card {
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}
#csg-remote-trust-dialog .text-muted-foreground {
  color: var(--muted-foreground, #9a9ba5);
}
#csg-remote-trust-dialog .text-foreground {
  color: var(--foreground, #ececef);
}
#csg-remote-trust-dialog .text-sm {
  font-size: 13px;
  line-height: 1.4;
}
#csg-remote-trust-dialog .text-xs {
  font-size: 12px;
  line-height: 1.4;
}
#csg-remote-trust-dialog .font-medium {
  font-weight: 500;
}
#csg-remote-trust-dialog .truncate {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
#csg-remote-trust-dialog .shrink-0 {
  flex-shrink: 0;
}
#csg-remote-trust-dialog .flex {
  display: flex;
}
#csg-remote-trust-dialog .items-center {
  align-items: center;
}
#csg-remote-trust-dialog .gap-1 {
  gap: 4px;
}
#csg-remote-trust-dialog .gap-1\.5 {
  gap: 6px;
}
@media (max-width: 767px) {
  [data-csg-remote-center="1"] {
    padding: max(16px, env(safe-area-inset-top, 0px)) 12px max(16px, env(safe-area-inset-bottom, 0px)) 12px !important;
    align-items: center !important;
    justify-content: center !important;
  }
  #csg-remote-trust-dialog {
    width: calc(100vw - 24px) !important;
    max-width: calc(100vw - 24px) !important;
    height: auto !important;
    max-height: calc(100dvh - max(32px, env(safe-area-inset-top, 0px) + env(safe-area-inset-bottom, 0px) + 24px)) !important;
    border-radius: 16px !important;
    border: 1px solid var(--agy-theme-border, var(--card-border, rgba(255, 255, 255, 0.10))) !important;
    padding-top: 0 !important;
    padding-bottom: 0 !important;
  }
  #csg-remote-trust-dialog .csg-rh-header {
    padding: 8px 8px 8px 12px;
  }
  #csg-remote-trust-dialog .csg-rh-tab {
    min-height: 36px;
    padding: 0 10px;
  }
  #csg-remote-trust-dialog .csg-rh-body {
    padding: 14px;
  }
  #csg-remote-trust-dialog [data-testid="ssh-connect-host-input"] {
    min-height: 44px;
    font-size: 16px;
  }
  #csg-remote-trust-dialog [data-testid="ssh-connect-button"],
  #csg-remote-trust-dialog [data-testid="ssh-machine-switcher-this-computer"],
  #csg-remote-trust-dialog [data-testid="open-firejail-manager-btn"] {
    min-height: 44px;
    height: auto;
    padding: 8px 14px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .animate-backdropFadeIn,
  .animate-modalFadeIn,
  .animate-modalScaleIn,
  [data-testid="modal-backdrop"].is-closing,
  .animate-backdropFadeIn.is-closing,
  .animate-modalFadeIn.is-closing,
  #csg-remote-trust-dialog,
  #csg-remote-trust-dialog.is-closing {
    animation: none !important;
  }
  #csg-remote-trust-dialog [data-testid="ssh-connect-host-input"],
  #csg-remote-trust-dialog .csg-rh-close,
  #csg-remote-trust-dialog .csg-rh-tab,
  #csg-remote-trust-dialog [data-testid="ssh-connect-button"],
  #csg-remote-trust-dialog .csg-select-pill,
  #csg-remote-trust-dialog .csg-rh-host-row {
    transition: none !important;
  }
}
`;
    document.head.appendChild(style);
  }

  function openPanel(mountRoot, openOpts = {}) {
    ensureRemoteSurfaceStyles();
    const requestedTab = openOpts && (openOpts.tab === "firejail" || openOpts.tab === "ssh")
      ? openOpts.tab
      : "";
    const host =
      mountRoot ||
      document.querySelector("[data-overlay-container]") ||
      document.querySelector("[data-base-ui-portal]") ||
      document.body;
    const existingPortal = host.querySelector('[data-testid="ssh-connect-dialog"]')?.closest("[data-base-ui-portal]");
    if (existingPortal) {
      if (requestedTab && activeDialogCtx && activeDialogCtx.portal === existingPortal) {
        activeDialogCtx.setTab(requestedTab);
        return activeDialogCtx;
      }
      if (activeDialogCtx && typeof activeDialogCtx.close === "function") {
        activeDialogCtx.close();
      } else {
        existingPortal.remove();
      }
      return null;
    }

    state.activeTab = requestedTab || "ssh";
    const useCustomRemote = shouldUseCustomRemote();
    let firejailPanelCtrl = null;

    const prevFocus =
      typeof document !== "undefined" &&
      typeof HTMLElement !== "undefined" &&
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const portal = document.createElement("div");
    portal.setAttribute("data-base-ui-portal", "");

    const backdrop = document.createElement("div");
    backdrop.setAttribute("data-modal-shell", "");
    backdrop.setAttribute("data-testid", "modal-backdrop");
    backdrop.className = "fixed inset-0 animate-backdropFadeIn bg-black/55 backdrop-blur-[2px] z-[2147482150]";
    if (backdrop.style) {
      backdrop.style.zIndex = "2147482150";
      backdrop.style.background = "rgba(0, 0, 0, 0.55)";
      backdrop.style.backdropFilter = "blur(2px)";
      backdrop.style.webkitBackdropFilter = "blur(2px)";
    }

    const centerWrap = document.createElement("div");
    centerWrap.setAttribute("data-csg-remote-center", "1");
    centerWrap.className = "flex items-center justify-center p-4 animate-modalFadeIn z-[2147482150] fixed inset-0";
    if (centerWrap.style) centerWrap.style.zIndex = "2147482151";

    const dlg = document.createElement("div");
    dlg.id = "csg-remote-trust-dialog";
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-label", state.activeTab === "firejail" ? "Firejail Sandboxes" : "Connect to SSH Host");
    dlg.setAttribute("data-modal-shell", "");
    if (useCustomRemote) {
      dlg.setAttribute("data-csg-vdom-mode", "custom");
    }
    dlg.setAttribute("tabindex", "-1");
    if (dlg.style) {
      dlg.style.display = "flex";
      dlg.style.flexDirection = "column";
      dlg.style.padding = "0";
      dlg.style.overflow = "hidden";
      dlg.style.maxHeight = "min(88vh, 820px)";
    }
    const syncDialogWidth = () => {
      const widthCls = state.activeTab === "firejail" ? "max-w-2xl" : "max-w-lg";
      dlg.className =
        `agy-dialog surface-glass relative shadow-lg bg-card border border-border rounded-xl flex flex-col outline-none w-full ${widthCls} animate-modalScaleIn`;
      dlg.setAttribute("aria-label", state.activeTab === "firejail" ? "Firejail Sandboxes" : "Connect to SSH Host");
    };
    syncDialogWidth();

    const destroyFirejailPanel = () => {
      if (firejailPanelCtrl && typeof firejailPanelCtrl.destroy === "function") {
        firejailPanelCtrl.destroy();
      }
      firejailPanelCtrl = null;
    };

    let portalClosed = false;
    let portalCloseTimer = 0;
    const closePortal = () => {
      if (portalClosed) return;
      portalClosed = true;
      destroyFirejailPanel();
      if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
        document.removeEventListener("keydown", onKeyDown, true);
      }
      if (typeof window !== "undefined" && window.CSGOverlayCoordinator && typeof window.CSGOverlayCoordinator.release === "function") {
        window.CSGOverlayCoordinator.release("remote-trust-dialog");
      }
      if (activeDialogCtx && activeDialogCtx.portal === portal) {
        activeDialogCtx = null;
      }
      if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === "function") {
        try { prevFocus.focus({ preventScroll: true }); } catch (_) { prevFocus.focus(); }
      }
      const reduceMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      const removePortal = () => {
        if (portalCloseTimer) {
          clearTimeout(portalCloseTimer);
          portalCloseTimer = 0;
        }
        portal.remove();
      };
      const canAnimate =
        !reduceMotion &&
        portal.isConnected &&
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        typeof backdrop?.classList?.add === "function";
      if (canAnimate) {
        backdrop.classList.add("is-closing");
        centerWrap?.classList?.add?.("is-closing");
        dlg?.classList?.add?.("is-closing");
        if (portal.style) portal.style.pointerEvents = "none";
        portalCloseTimer = setTimeout(removePortal, 140);
      } else {
        removePortal();
      }
    };
    if (typeof window !== "undefined" && window.CSGOverlayCoordinator) {
      if (typeof window.CSGOverlayCoordinator.claim === "function") {
        window.CSGOverlayCoordinator.claim("remote-trust-dialog", closePortal);
      }
      if (typeof window.CSGOverlayCoordinator.push === "function") {
        window.CSGOverlayCoordinator.push("remote-trust-dialog", closePortal);
      }
    }

    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        const topId = typeof window !== "undefined" && window.CSGOverlayCoordinator?.peek?.();
        if (topId && topId !== "remote-trust-dialog") return;
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
        closePortal();
      }
    };

    backdrop.addEventListener("click", closePortal);
    centerWrap.addEventListener("click", (ev) => {
      if (ev.target === centerWrap) {
        closePortal();
      }
    });
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("keydown", onKeyDown, true);
    }

    const renderBody = () => {
      destroyFirejailPanel();
      syncDialogWidth();
      const sshTabActive = state.activeTab !== "firejail";
      const tabBaseStyle =
        "display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:9999px;padding:0 12px;height:30px;font-size:12px;font-weight:500;border:none;cursor:pointer;white-space:nowrap;";
      const sshTabCls = sshTabActive
        ? "csg-rh-tab agy-button agy-button-sm inline-flex items-center justify-center rounded-full px-3 h-8 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer gap-1.5"
        : "csg-rh-tab agy-button agy-button-sm inline-flex items-center justify-center rounded-full px-3 h-8 text-xs font-medium bg-transparent text-muted-foreground hover:text-foreground border-none cursor-pointer gap-1.5";
      const fjTabCls = !sshTabActive
        ? "csg-rh-tab agy-button agy-button-sm inline-flex items-center justify-center rounded-full px-3 h-8 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer gap-1.5"
        : "csg-rh-tab agy-button agy-button-sm inline-flex items-center justify-center rounded-full px-3 h-8 text-xs font-medium bg-transparent text-muted-foreground hover:text-foreground border-none cursor-pointer gap-1.5";
      const sshTabStyle = `${tabBaseStyle}${sshTabActive ? "background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);" : "background:transparent;color:var(--muted-foreground,#87888f);"}`;
      const fjTabStyle = `${tabBaseStyle}${!sshTabActive ? "background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);" : "background:transparent;color:var(--muted-foreground,#87888f);"}`;

      const headerHtml =
        `<div class="csg-rh-header" style="flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 8px 8px 14px;border-bottom:1px solid var(--border,rgba(255,255,255,0.08));min-height:56px;box-sizing:border-box;">` +
        `<div role="tablist" aria-label="Remote and sandbox views" class="csg-segmented" style="display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:9999px;background:color-mix(in srgb,var(--agy-theme-surface-2,var(--sidebar-secondary,rgba(255,255,255,0.09))) 58%,transparent);border:1px solid var(--agy-theme-border,var(--border,rgba(255,255,255,0.08)));min-width:0;overflow-x:auto;">` +
        `<button type="button" role="tab" aria-selected="${sshTabActive ? "true" : "false"}" data-remote-tab="ssh" data-testid="remote-tab-ssh" class="${sshTabCls}" style="${sshTabStyle}">${REMOTE_HUB_ICONS.terminal14}<span>SSH Hosts</span></button>` +
        `<button type="button" role="tab" aria-selected="${!sshTabActive ? "true" : "false"}" data-remote-tab="firejail" data-testid="remote-tab-firejail" class="${fjTabCls}" style="${fjTabStyle}">${REMOTE_HUB_ICONS.shield14}<span>Firejail Sandboxes</span></button>` +
        `</div>` +
        `<button type="button" data-close-remote="1" class="csg-rh-close agy-button agy-button-icon inline-flex items-center justify-center rounded-lg bg-transparent text-muted-foreground hover:text-foreground shrink-0" style="width:44px;height:44px;min-width:44px;min-height:44px;flex-shrink:0;" aria-label="Close">${REMOTE_HUB_ICONS.close}</button>` +
        `</div>`;

      if (!sshTabActive) {
        dlg.innerHTML =
          `${headerHtml}` +
          `<div class="csg-rh-body" style="flex:1 1 0%;min-height:0;overflow-y:auto;overflow-x:hidden;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));box-sizing:border-box;">` +
          `<div data-testid="ssh-connect-dialog" style="display:flex;flex-direction:column;gap:12px;width:100%;min-width:0;">` +
          `<div data-testid="firejail-tab-mount" style="display:flex;flex-direction:column;gap:8px;width:100%;min-width:0;"></div>` +
          `</div>` +
          `</div>`;

        dlg.querySelector('[data-close-remote="1"]')?.addEventListener("click", closePortal);
        dlg.querySelectorAll("[data-remote-tab]").forEach((btn) => {
          btn.addEventListener("click", () => {
            state.activeTab = btn.getAttribute("data-remote-tab") === "firejail" ? "firejail" : "ssh";
            renderBody();
          });
        });

        const fjMount = dlg.querySelector('[data-testid="firejail-tab-mount"]');
        if (fjMount) {
          firejailPanelCtrl = renderFirejailManagerPanel(fjMount, {
            apiBase,
            embeddedInSettings: true,
            initialMode: state.executionTarget.mode,
            initialJail: state.executionTarget.jail,
            initialRemoteHost: state.executionTarget.remoteHost,
            onTargetChanged: (detail) => {
              applyExecutionTargetDetail(detail);
            },
          });
        }
        return;
      }

      const cardCls =
        "csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border";
      const cardStyle =
        "padding:0;gap:0;display:flex;flex-direction:column;background-color:color-mix(in srgb,var(--agy-theme-card,var(--card,#141418)) 58%,transparent);border:1px solid var(--agy-theme-border,var(--border,rgba(255,255,255,0.08)));border-radius:12px;overflow:hidden;box-sizing:border-box;width:100%;min-width:0;";
      const rowCls =
        "csg-settings-row py-2.5 px-3.5 w-full bg-transparent flex justify-between gap-4 items-center";

      const sshHostsHtml = state.sshHosts.length
        ? state.sshHosts
            .map((h) => {
              const active = isRemoteHost(state.activeHost) && state.activeHost === h.alias;
              const label = escapeHtml(h.label || h.alias);
              const aliasAttr = escapeHtml(h.alias);
              const subtitle = h.host && h.host !== h.alias ? escapeHtml(h.host) : `ssh-remote+${aliasAttr}`;
              const rowBg = active
                ? "background:color-mix(in srgb,var(--primary,#d6006c) 8%,transparent);"
                : "";
              const statusBadge = active
                ? `<span class="csg-settings-status-pill" data-status="connected" style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:500;line-height:16px;white-space:nowrap;background:var(--secondary,rgba(255,255,255,0.075));color:var(--foreground,#fff);">Connected</span>`
                : `<span class="shrink-0 text-muted-foreground" style="opacity:0.6;">${REMOTE_HUB_ICONS.chevronRight14}</span>`;
              return (
                `<button type="button" data-testid="ssh-connect-host-option" data-ssh-host="${aliasAttr}"` +
                (active ? ` data-ssh-connected="true"` : "") +
                ` class="${rowCls} csg-rh-host-row" style="min-height:48px;width:100%;border-left:none;border-right:none;border-top:none;cursor:pointer;text-align:left;${rowBg}">` +
                `<span style="display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 0%;">` +
                `<span class="shrink-0 flex items-center">${REMOTE_HUB_ICONS.terminal}</span>` +
                `<span style="display:flex;flex-direction:column;min-width:0;gap:1px;">` +
                `<span class="text-sm font-medium text-foreground truncate">${label}</span>` +
                `<span class="text-xs text-muted-foreground truncate">${subtitle}</span>` +
                `</span>` +
                `</span>` +
                `${statusBadge}` +
                `</button>`
              );
            })
            .join("")
        : `<div class="${rowCls}" data-testid="ssh-hosts-empty-state" style="min-height:48px;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:12px 14px;box-sizing:border-box;">` +
          `<span class="text-sm text-muted-foreground">No SSH hosts connected</span>` +
          `<button type="button" data-testid="ssh-add-host-button" class="csg-select-pill agy-button agy-button-sm inline-flex items-center font-medium cursor-pointer bg-secondary text-secondary-foreground hover:text-foreground rounded-full gap-1.5 px-3" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:9999px;padding:0 12px;height:30px;font-size:12px;font-weight:500;background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;cursor:pointer;flex-shrink:0;">Add SSH Host</button>` +
          `</div>`;

      const isDesktop = isDesktopAppMode();
      const statusText = isRemoteHost(state.activeHost)
        ? `Connected to ${escapeHtml(state.activeHost)}`
        : (isDesktop ? "Connected to This Computer" : "Connected to Browser");
      const localBtnIcon = isDesktop ? REMOTE_HUB_ICONS.computer14 : REMOTE_HUB_ICONS.chrome14;
      const localBtnLabel = isDesktop ? "This Computer" : "Browser";

      dlg.innerHTML =
        `${headerHtml}` +
        `<div class="csg-rh-body" style="flex:1 1 0%;min-height:0;overflow-y:auto;overflow-x:hidden;padding:16px;padding-bottom:calc(16px + env(safe-area-inset-bottom,0px));box-sizing:border-box;">` +
        `<div data-testid="ssh-connect-dialog" style="display:flex;flex-direction:column;gap:16px;width:100%;min-width:0;">` +
        `<section style="display:flex;flex-direction:column;gap:6px;min-width:0;">` +
        `<h3 style="margin:0;font-size:14px;font-weight:500;color:var(--foreground,#fff);">Connect to SSH Host</h3>` +
        `<div class="${cardCls}" style="${cardStyle}">` +
        `<div class="${rowCls}" style="flex-direction:column;align-items:stretch;gap:8px;padding:12px 14px;box-sizing:border-box;">` +
        `<p class="text-xs text-muted-foreground" style="margin:0;">Enter a host to connect via SSH or choose a configured host below.</p>` +
        `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;width:100%;">` +
        `<input type="text" data-autofocus="true" data-testid="ssh-connect-host-input" placeholder="user@host:port" autocomplete="off" autocapitalize="off" spellcheck="false" class="csg-settings-input flex-1 min-w-0 rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground outline-none" style="flex:1 1 180px;min-width:0;min-height:34px;padding:6px 10px;border-radius:8px;border:1px solid var(--agy-theme-border,var(--border,rgba(255,255,255,0.08)));background:color-mix(in srgb,var(--agy-theme-input-bg,var(--sidebar-muted,rgba(255,255,255,0.05))) 68%,transparent);color:var(--foreground,#ececef);font-size:13px;box-sizing:border-box;" />` +
        `<button type="button" data-testid="ssh-connect-button" class="csg-select-pill agy-button agy-button-md inline-flex items-center justify-center font-medium cursor-pointer bg-primary text-primary-foreground border-none rounded-full px-4" style="background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);border:none;border-radius:9999px;height:34px;padding:0 16px;font-size:13px;font-weight:500;cursor:pointer;flex-shrink:0;">Connect</button>` +
        `</div>` +
        `<div role="group" data-testid="ssh-config-file" class="flex items-center gap-1 min-w-0 text-xs text-muted-foreground">` +
        `<span class="flex items-center gap-1 min-w-0"><span class="shrink-0">Config: </span><span data-testid="ssh-config-file-name" class="min-w-0 truncate text-foreground">~/.ssh/config</span></span>` +
        `</div>` +
        `</div>` +
        `</div>` +
        `</section>` +
        `<section style="display:flex;flex-direction:column;gap:6px;min-width:0;">` +
        `<div data-testid="ssh-connect-host-group-label" style="font-size:14px;font-weight:500;color:var(--foreground,#fff);">SSH Hosts</div>` +
        `<div role="group" class="${cardCls}" style="${cardStyle}">` +
        `${sshHostsHtml}` +
        `</div>` +
        `</section>` +
        `<section style="display:flex;flex-direction:column;gap:6px;min-width:0;">` +
        `<div class="${cardCls}" style="${cardStyle}">` +
        `<div class="${rowCls}" style="flex-wrap:wrap;gap:10px;padding:12px 14px;min-height:48px;box-sizing:border-box;">` +
        `<div role="presentation" data-testid="ssh-machine-switcher-status" class="flex items-center gap-1.5 text-sm text-muted-foreground" style="min-width:0;flex:1 1 160px;">` +
        `<span class="flex shrink-0">${REMOTE_HUB_ICONS.checkCircle14}</span>` +
        `<span class="min-w-0 break-words">${statusText}</span>` +
        `</div>` +
        `<button type="button" data-testid="ssh-machine-switcher-this-computer" data-target-kind="${isDesktop ? "local" : "browser"}" class="csg-select-pill agy-button agy-button-sm inline-flex items-center font-medium cursor-pointer bg-transparent text-foreground rounded-full gap-1.5 px-3" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:9999px;padding:0 12px;height:30px;font-size:12px;font-weight:500;background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;cursor:pointer;flex-shrink:0;">${localBtnIcon}<span>${localBtnLabel}</span></button>` +
        `</div>` +
        `<div class="${rowCls}" style="justify-content:space-between;flex-wrap:wrap;gap:10px;padding:12px 14px;min-height:48px;box-sizing:border-box;">` +
        `<div style="min-width:0;flex:1 1 160px;display:flex;flex-direction:column;gap:1px;">` +
        `<span class="text-sm font-medium text-foreground">Sandboxed Execution</span>` +
        `<span class="text-xs text-muted-foreground">Configure local and remote Firejail profiles.</span>` +
        `</div>` +
        `<button type="button" data-testid="open-firejail-manager-btn" class="csg-select-pill agy-button agy-button-sm inline-flex items-center font-medium cursor-pointer bg-secondary text-secondary-foreground hover:text-foreground rounded-full gap-1.5 px-3" style="display:inline-flex;align-items:center;justify-content:center;gap:6px;border-radius:9999px;padding:0 12px;height:30px;font-size:12px;font-weight:500;background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;cursor:pointer;flex-shrink:0;">${REMOTE_HUB_ICONS.shield14}<span>Manage Firejail Sandboxes...</span></button>` +
        `</div>` +
        `</div>` +
        `</section>` +
        `</div>` +
        `</div>`;

      dlg.querySelector('[data-close-remote="1"]')?.addEventListener("click", closePortal);
      dlg.querySelectorAll("[data-remote-tab]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.activeTab = btn.getAttribute("data-remote-tab") === "firejail" ? "firejail" : "ssh";
          renderBody();
        });
      });
      dlg.querySelector('[data-testid="open-firejail-manager-btn"]')?.addEventListener("click", () => {
        state.activeTab = "firejail";
        renderBody();
      });

      const hostInput = dlg.querySelector('[data-testid="ssh-connect-host-input"]');
      const connectBtn = dlg.querySelector('[data-testid="ssh-connect-button"]');
      const submitHost = async () => {
        const val = hostInput ? hostInput.value.trim() : "";
        if (!val) return;
        await connectHost(val);
        renderBody();
      };
      connectBtn?.addEventListener("click", submitHost);
      hostInput?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" && !ev.isComposing) {
          ev.preventDefault();
          submitHost();
        }
      });

      dlg.querySelector('[data-testid="ssh-add-host-button"]')?.addEventListener("click", () => {
        if (hostInput && typeof hostInput.focus === "function") {
          hostInput.focus();
        }
      });

      dlg.querySelectorAll('[data-testid="ssh-connect-host-option"]').forEach((btn) => {
        btn.addEventListener("click", async () => {
          const alias = btn.getAttribute("data-ssh-host") || "";
          if (!alias) return;
          await connectHost(alias);
          renderBody();
        });
      });

      dlg.querySelector('[data-testid="ssh-machine-switcher-this-computer"]')?.addEventListener("click", () => {
        const isDesktop = isDesktopAppMode();
        state.activeHost = "";
        state.remoteAuthority = "";
        state.executionTarget = {
          mode: isDesktop ? "host" : "browser",
          jail: "",
          remoteHost: "",
          authority: "",
          label: isDesktop ? "This Computer" : "Browser",
        };
        state.connState = "connected";
        updateSshBadge(isDesktop ? "local" : "browser", isDesktop ? "host" : "browser");
        renderBody();
      });
    };

    activeDialogCtx = {
      portal,
      close: closePortal,
      setTab(tab) {
        state.activeTab = tab === "firejail" ? "firejail" : "ssh";
        renderBody();
      },
      getFirejailController: () => firejailPanelCtrl,
    };

    renderBody();
    if (
      useCustomRemote &&
      typeof window !== "undefined" &&
      window.CSGVdomApplier &&
      typeof window.CSGVdomApplier.mountSurface === "function"
    ) {
      const slot = document.createElement("div");
      slot.setAttribute("data-csg-remote-vdom-slot", "1");
      if (slot.style) slot.style.display = "none";
      dlg.appendChild(slot);
      Promise.resolve(
        window.CSGVdomApplier.mountSurface(REMOTE_SURFACE_ID, slot, { tab: state.activeTab })
      ).catch(() => {});
    }
    centerWrap.appendChild(dlg);
    portal.appendChild(backdrop);
    portal.appendChild(centerWrap);
    host.appendChild(portal);

    fetchSshHosts().then((r) => {
      if (r.ok && dlg.isConnected && state.activeTab === "ssh") renderBody();
    });
    return activeDialogCtx;
  }

  function openFirejailManager(mountRoot, openOpts = {}) {
    return openPanel(mountRoot, { ...openOpts, tab: "firejail" });
  }

  function renderRemoteTrustDialog(mountRoot, openOpts = {}) {
    return openPanel(mountRoot, openOpts);
  }

  return {
    getState: () => ({
      ...state,
      executionTarget: { ...state.executionTarget },
      sshHosts: state.sshHosts.map((h) => ({ ...h })),
      sync: { ...state.sync },
      hydrated: {
        info: state.hydrated.info,
        projects: state.hydrated.projects.slice(),
        conversations: state.hydrated.conversations.slice(),
        pinned: state.hydrated.pinned.slice(),
        preferences: state.hydrated.preferences,
        models: state.hydrated.models.slice(),
        skills: state.hydrated.skills.slice(),
        swarms: state.hydrated.swarms.slice(),
        envs: state.hydrated.envs.slice(),
      },
    }),
    connectHost,
    fetchSshHosts,
    fetchJailsState: (opts) => fetchJailsState(apiBase, opts),
    selectExecutionTarget: (selection, opts) => selectExecutionTarget(apiBase, selection, opts),
    probeDevboxModels,
    hydrateDevboxRemote,
    fetchEnvs,
    selectEnv,
    createEnv,
    setDeviceTrust,
    mintQrEnrollment,
    approveQrPayload,
    openQrPairingModal,
    refreshSyncState,
    openPanel,
    openFirejailManager,
    renderRemoteTrustDialog,
  };
}

let defaultRemoteHub = null;
function getDefaultRemoteHub() {
  if (!defaultRemoteHub) {
    defaultRemoteHub = createRemoteHubController();
  }
  return defaultRemoteHub;
}

export async function openQrSync(openerEl = null, opts = {}) {
  return getDefaultRemoteHub().openQrPairingModal(openerEl, opts);
}

export function openFirejailManager(mountRoot = null, opts = {}) {
  return getDefaultRemoteHub().openFirejailManager(mountRoot, opts);
}

export function renderRemoteTrustDialog(mountRoot = null, opts = {}) {
  return getDefaultRemoteHub().renderRemoteTrustDialog(mountRoot, opts);
}

if (typeof window !== "undefined") {
  window.csgOpenQrSync = openQrSync;
  if (!window.csgRemoteHub) {
    window.csgRemoteHub = getDefaultRemoteHub();
  }
  window.CSGRemoteSurface = {
    REMOTE_SURFACE_ID,
    createRemoteHubController,
    shouldUseCustomRemote,
    openQrSync,
    openPanel: (mountRoot, opts) => getDefaultRemoteHub().openPanel(mountRoot, opts),
    openFirejailManager,
    renderRemoteTrustDialog,
  };
  if (typeof fetch === "function") {
    window.csgRemoteHub.probeDevboxModels().catch(() => {});
  }
}
