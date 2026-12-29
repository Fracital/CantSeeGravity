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
  computer14:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M55.39-150.77v-60H904.61v60H55.39Zm116.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z"/></svg>',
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

export function createRemoteHubController(options = {}) {
  const apiBase = options.apiBase || "";
  const defaultEnvBase =
    typeof window !== "undefined" &&
    window.location &&
    /(?:^|\.)cantseegravity\.int\.eli\.gift$/i.test(String(window.location.hostname || ""))
      ? "https://cantseegravity.env.int.eli.gift"
      : "";
  const remoteEnvBase = options.remoteEnvBase || defaultEnvBase;
  const state = {
    activeHost: "This Computer",
    activeTab: "ssh",
    executionTarget: {
      mode: "host",
      jail: "",
      remoteHost: "",
      authority: "",
      label: "This Computer",
    },
    remoteAuthority: "",
    connState: "connected",
    deviceId: "dev-web-current",
    deviceTrust: "pending",
    trustedDevices: [
      { id: "dev-web-current", label: "Current Browser", state: "pending" },
    ],
    sshHosts: [
      { alias: "devbox", label: "devbox", host: "devbox" },
    ],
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
    } else if (hostAlias && hostAlias !== "local" && hostAlias !== "This Computer") {
      badge.innerHTML = `${REMOTE_HUB_ICONS.terminal14}<span class="truncate">SSH: ${escapeHtml(hostAlias)}</span>`;
    } else {
      badge.innerHTML = `${REMOTE_HUB_ICONS.computer14}<span class="truncate">This Computer</span>`;
    }
  }

  function applyExecutionTargetDetail(detail) {
    if (!detail || typeof detail !== "object") return;
    const mode = typeof detail.mode === "string" ? detail.mode : "host";
    const jail = typeof detail.jail === "string" ? detail.jail : "";
    const remoteHost = typeof detail.remoteHost === "string" ? detail.remoteHost : "";
    const authority = typeof detail.authority === "string" ? detail.authority : "";
    const label = typeof detail.label === "string" ? detail.label : (remoteHost ? `SSH: ${remoteHost}` : "This Computer");
    state.executionTarget = { mode, jail, remoteHost, authority, label };
    state.remoteAuthority = authority;
    if (mode === "host") {
      state.activeHost = "This Computer";
      updateSshBadge("local", "host");
    } else if (mode === "remote") {
      state.activeHost = remoteHost || "Remote SSH";
      updateSshBadge(remoteHost || "local", "remote");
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

  function applySyncedModels(modelsList, hostAlias = "devbox") {
    const models = Array.isArray(modelsList) ? modelsList : [];
    state.hydrated.models = models;
    if (typeof window !== "undefined") {
      window.csgSyncedModels = models;
      if (typeof window.dispatchEvent === "function") {
        window.dispatchEvent(
          new CustomEvent("csg:models-updated", {
            detail: { host: hostAlias, models },
          })
        );
      }
    }
    return models;
  }

  async function fetchSshHosts(baseOverride) {
    const base = baseOverride || remoteEnvBase;
    try {
      const res = await secureFetchAbsoluteJson(`${base}/api/ssh/hosts`, { method: "GET" });
      if (res.ok && res.data !== null) {
        const raw = Array.isArray(res.data)
          ? res.data
          : Array.isArray(res.data.hosts)
            ? res.data.hosts
            : Array.isArray(res.data.items)
              ? res.data.items
              : [];
        const normalized = [];
        const seen = new Set();
        for (const item of raw) {
          const alias = typeof item === "string" ? item : item.alias || item.name || item.host || "";
          if (!alias || seen.has(alias)) continue;
          seen.add(alias);
          normalized.push({
            alias,
            label: (typeof item === "object" && item.label) || alias,
            host: (typeof item === "object" && (item.hostname || item.host)) || alias,
          });
        }
        if (!seen.has("devbox")) {
          normalized.unshift({ alias: "devbox", label: "devbox", host: "devbox" });
        }
        state.sshHosts = normalized;
        return { ok: true, hosts: normalized };
      }
    } catch (_) {}
    return { ok: false, hosts: state.sshHosts };
  }

  async function probeDevboxModels(baseOverride) {
    const base = baseOverride || remoteEnvBase;
    try {
      const [modelsRes] = await Promise.allSettled([
        secureFetchAbsoluteJson(`${base}/api/models`, { method: "GET" }),
        fetchSshHosts(base),
      ]);
      if (modelsRes.status === "fulfilled" && modelsRes.value && modelsRes.value.ok && modelsRes.value.data !== null) {
        const d = modelsRes.value.data;
        const list = Array.isArray(d) ? d : Array.isArray(d.models) ? d.models : Array.isArray(d.items) ? d.items : [];
        applySyncedModels(list, "devbox");
        return { ok: true, count: list.length, models: list };
      }
    } catch (_) {}
    return { ok: false, count: state.hydrated.models.length, models: state.hydrated.models };
  }

  async function hydrateDevboxRemote(hostAliasOrBase, baseOverride) {
    const isUrl = typeof hostAliasOrBase === "string" && /^https?:\/\//i.test(hostAliasOrBase);
    const hostAlias = !isUrl && typeof hostAliasOrBase === "string" && hostAliasOrBase ? hostAliasOrBase : "devbox";
    const base = baseOverride || (isUrl ? hostAliasOrBase : remoteEnvBase);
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
    state.remoteAuthority = `ssh-remote+${hostAlias}`;
    updateSshBadge(hostAlias);
    applySyncedModels(out.models, hostAlias);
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
        window.dispatchEvent(new CustomEvent("csg:envs-updated", { detail: { host: "devbox", envs: list } }));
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
    const isRemote = alias && alias !== "local" && alias !== "This Computer";
    if (isRemote && state.deviceTrust !== "trusted") {
      state.connState = "revoked";
      return { ok: false, requiresTrust: true, host: alias };
    }
    state.connState = "connecting";
    try {
      const res = await secureFetchJson("/v1/sync/health", { method: "GET" });
      if (res.ok && res.data && res.data.ok) {
        state.activeHost = isRemote ? alias : "This Computer";
        state.connState = "connected";
        state.sync.joined = true;
        state.sync.cursorSeq = Number(res.data.pushes || state.sync.cursorSeq || 0);
        let hydrated = null;
        if (isRemote) {
          hydrated = await hydrateDevboxRemote(alias);
        } else {
          state.remoteAuthority = "";
          updateSshBadge("local");
        }
        return { ok: true, host: state.activeHost, status: res.status, service: res.data.service || "agy_sync", hydrated };
      }
      state.connState = "disconnected";
      return { ok: false, host: alias, status: res.status };
    } catch (_) {
      state.connState = "disconnected";
      return { ok: false, host: alias, status: 0 };
    }
  }

  async function setDeviceTrust(trust) {
    state.deviceTrust = trust;
    if (trust === "revoked" && state.activeHost === "devbox") {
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
        } else if (renderMod && typeof renderMod.renderQrSvg === "function") {
          onRenderQrSvg = (payload) => renderMod.renderQrSvg(payload);
        }
        qrModalCtrl = modalMod.wireQrSyncModal({
          onMintEnrollment: mintQrEnrollment,
          onRenderQrSvg,
          onApprovePayload: approveQrPayload,
        });
      }
    }
    if (qrModalCtrl) {
      await qrModalCtrl.open(openerEl);
      if (mode === "scan") {
        if (typeof qrModalCtrl.startScanner === "function") {
          await qrModalCtrl.startScanner();
        } else if (typeof qrModalCtrl.switchMode === "function") {
          qrModalCtrl.switchMode("scan");
        }
      } else if (typeof qrModalCtrl.switchMode === "function") {
        qrModalCtrl.switchMode("present");
      }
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

  function openPanel(mountRoot, openOpts = {}) {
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
    let firejailPanelCtrl = null;

    const portal = document.createElement("div");
    portal.setAttribute("data-base-ui-portal", "");

    const backdrop = document.createElement("div");
    backdrop.setAttribute("data-modal-shell", "");
    backdrop.setAttribute("data-testid", "modal-backdrop");
    backdrop.className = "fixed inset-0 animate-backdropFadeIn bg-black/25 z-[5000]";

    const centerWrap = document.createElement("div");
    centerWrap.className = "flex items-center justify-center p-4 animate-modalFadeIn z-[5000] fixed inset-0";

    const dlg = document.createElement("div");
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-label", state.activeTab === "firejail" ? "Firejail Sandboxes" : "Connect to SSH Host");
    dlg.setAttribute("data-modal-shell", "");
    dlg.setAttribute("tabindex", "-1");
    const syncDialogWidth = () => {
      const widthCls = state.activeTab === "firejail" ? "max-w-2xl" : "max-w-md";
      dlg.className =
        `agy-dialog surface-glass relative shadow-lg max-h-full bg-card border border-border rounded-xl flex flex-col outline-none w-full p-4 ${widthCls} animate-modalScaleIn`;
      dlg.setAttribute("aria-label", state.activeTab === "firejail" ? "Firejail Sandboxes" : "Connect to SSH Host");
    };
    syncDialogWidth();

    const destroyFirejailPanel = () => {
      if (firejailPanelCtrl && typeof firejailPanelCtrl.destroy === "function") {
        firejailPanelCtrl.destroy();
      }
      firejailPanelCtrl = null;
    };

    const closePortal = () => {
      destroyFirejailPanel();
      if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
        document.removeEventListener("keydown", onKeyDown);
      }
      if (activeDialogCtx && activeDialogCtx.portal === portal) {
        activeDialogCtx = null;
      }
      portal.remove();
    };

    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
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
      document.addEventListener("keydown", onKeyDown);
    }

    const renderBody = () => {
      destroyFirejailPanel();
      syncDialogWidth();
      const sshTabActive = state.activeTab !== "firejail";
      const sshTabCls = sshTabActive
        ? "agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 h-7 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer gap-1.5"
        : "agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 h-7 text-xs font-medium bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary border-none cursor-pointer gap-1.5";
      const fjTabCls = !sshTabActive
        ? "agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 h-7 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer gap-1.5"
        : "agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 h-7 text-xs font-medium bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary border-none cursor-pointer gap-1.5";

      const tabBarHtml =
        `<div role="tablist" aria-label="Remote and sandbox views" class="flex items-center gap-1 rounded-lg border border-border bg-background/60 p-1 mb-3">` +
        `<button type="button" role="tab" aria-selected="${sshTabActive ? "true" : "false"}" data-remote-tab="ssh" data-testid="remote-tab-ssh" class="${sshTabCls}">${REMOTE_HUB_ICONS.terminal14}<span>SSH Hosts</span></button>` +
        `<button type="button" role="tab" aria-selected="${!sshTabActive ? "true" : "false"}" data-remote-tab="firejail" data-testid="remote-tab-firejail" class="${fjTabCls}">${REMOTE_HUB_ICONS.shield14}<span>Firejail Sandboxes</span></button>` +
        `</div>`;

      const titleText = sshTabActive ? "Connect to SSH Host" : "Firejail Sandboxes";

      if (!sshTabActive) {
        dlg.innerHTML =
          `<div class="flex items-center mb-3 justify-between">` +
          `<h2 class="text-lg font-medium text-foreground">${titleText}</h2>` +
          `<button type="button" data-close-remote="1" class="agy-button agy-button-icon inline-flex items-center justify-center rounded-lg bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-7 w-7" aria-label="Close">${REMOTE_HUB_ICONS.close}</button>` +
          `</div>` +
          `${tabBarHtml}` +
          `<div class="overflow-y-auto flex-1 min-h-0 px-1 py-1 -mx-1 -my-1">` +
          `<div data-testid="ssh-connect-dialog" class="flex flex-col gap-3">` +
          `<div data-testid="firejail-tab-mount" class="flex flex-col gap-2"></div>` +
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

      const sshHostsHtml = state.sshHosts.length
        ? state.sshHosts
            .map((h) => {
              const active = state.activeHost === h.alias;
              const label = escapeHtml(h.label || h.alias);
              const aliasAttr = escapeHtml(h.alias);
              return (
                `<div class="group relative flex items-center rounded-md hover:bg-secondary has-[:focus-visible]:bg-secondary">` +
                `<button type="button" data-testid="ssh-connect-host-option" data-ssh-host="${aliasAttr}"` +
                (active ? ` data-ssh-connected="true"` : "") +
                ` class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-start w-full px-2 h-7 text-base rounded-md gap-1.5 text-foreground aria-disabled:opacity-50 aria-disabled:pointer-events-none">` +
                `<span class="shrink-0 flex items-center">${REMOTE_HUB_ICONS.terminal}</span>` +
                `<span class="flex flex-col flex-1 min-w-0 text-left"><span class="truncate">${label}</span></span>` +
                (active ? `<span class="shrink-0 text-sm text-muted-foreground">Connected</span>` : "") +
                `</button>` +
                `</div>`
              );
            })
            .join("")
        : `<div class="text-sm px-2 py-2 text-muted-foreground">No configured SSH hosts</div>`;

      const statusText =
        state.activeHost && state.activeHost !== "This Computer"
          ? `Connected to ${escapeHtml(state.activeHost)}`
          : "Connected to This Computer";

      dlg.innerHTML =
        `<div class="flex items-center mb-3 justify-between">` +
        `<h2 class="text-lg font-medium text-foreground">${titleText}</h2>` +
        `<button type="button" data-close-remote="1" class="agy-button agy-button-icon inline-flex items-center justify-center rounded-lg bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-7 w-7" aria-label="Close">${REMOTE_HUB_ICONS.close}</button>` +
        `</div>` +
        `${tabBarHtml}` +
        `<div class="overflow-y-auto flex-1 min-h-0 px-2 py-1 -mx-2 -my-1">` +
        `<div data-testid="ssh-connect-dialog" class="flex flex-col gap-3">` +
        `<p class="text-sm text-muted-foreground">Enter a host to connect via SSH or select a configured host.</p>` +
        `<div class="flex flex-col gap-1">` +
        `<div class="flex items-center gap-2">` +
        `<input type="text" data-autofocus="true" data-testid="ssh-connect-host-input" placeholder="user@host:port" autocomplete="off" autocapitalize="off" spellcheck="false" class="flex-1 min-w-0 rounded-md border border-border bg-background px-2 py-1 text-base text-foreground outline-none focus:border-foreground/40" />` +
        `<button type="button" data-testid="ssh-connect-button" class="agy-button agy-button-md inline-flex items-center justify-center font-medium transition-colors select-none outline-none cursor-pointer bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-8 text-base rounded-lg gap-1.5 px-2.5 aria-disabled:opacity-50 aria-disabled:pointer-events-none">Connect</button>` +
        `</div>` +
        `<div role="group" data-testid="ssh-config-file" class="flex items-center gap-1 min-w-0 text-sm text-muted-foreground">` +
        `<span class="flex items-center gap-1 min-w-0 pr-1"><span class="shrink-0">Config: </span><span data-testid="ssh-config-file-name" class="min-w-0 truncate text-foreground">~/.ssh/config</span></span>` +
        `</div>` +
        `</div>` +
        `<div class="-mx-2 flex flex-col gap-2 max-h-64 overflow-y-auto">` +
        `<div role="group" class="flex flex-col">` +
        `<div data-testid="ssh-connect-host-group-label" class="px-2 pb-1 text-sm font-medium text-muted-foreground">SSH Hosts</div>` +
        `${sshHostsHtml}` +
        `</div>` +
        `</div>` +
        `<div class="flex items-center justify-between gap-2 pt-2 border-t border-border">` +
        `<div role="presentation" data-testid="ssh-machine-switcher-status" class="flex items-center gap-1.5 px-2 py-1 text-sm text-muted-foreground contain-inline-size">` +
        `<span class="flex shrink-0">${REMOTE_HUB_ICONS.checkCircle14}</span>` +
        `<span class="min-w-0 break-words">${statusText}</span>` +
        `</div>` +
        `<button type="button" data-testid="ssh-machine-switcher-this-computer" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-7 text-base rounded-md gap-1.5 px-2">${REMOTE_HUB_ICONS.computer14}<span>This Computer</span></button>` +
        `</div>` +
        `<div class="flex items-center justify-end">` +
        `<button type="button" data-testid="open-firejail-manager-btn" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground h-7 text-xs rounded-md gap-1.5 px-2.5">${REMOTE_HUB_ICONS.shield14}<span>Manage Firejail Sandboxes...</span></button>` +
        `</div>` +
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

      dlg.querySelectorAll('[data-testid="ssh-connect-host-option"]').forEach((btn) => {
        btn.addEventListener("click", async () => {
          const alias = btn.getAttribute("data-ssh-host") || "devbox";
          await connectHost(alias);
          renderBody();
        });
      });

      dlg.querySelector('[data-testid="ssh-machine-switcher-this-computer"]')?.addEventListener("click", () => {
        state.activeHost = "This Computer";
        state.remoteAuthority = "";
        state.executionTarget = {
          mode: "host",
          jail: "",
          remoteHost: "",
          authority: "",
          label: "This Computer",
        };
        state.connState = "connected";
        updateSshBadge("local", "host");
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
    createRemoteHubController,
    openQrSync,
    openPanel: (mountRoot, opts) => getDefaultRemoteHub().openPanel(mountRoot, opts),
    openFirejailManager,
    renderRemoteTrustDialog,
  };
  if (typeof fetch === "function") {
    window.csgRemoteHub.probeDevboxModels().catch(() => {});
  }
}
