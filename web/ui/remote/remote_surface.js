/*
 * CantSeeGravity Remote Devbox + Trusted Devices + HolyWisp MCP + Sync UI.
 * Security invariants:
 * - Zero bearer tokens, cookies, or sync seeds in URLs, localStorage, DOM, or logs.
 * - Every remote, MCP, and sync request uses credentials: "include" (HttpOnly,
 *   Secure, SameSite cookie session bound to a trusted device).
 * - Matches captured frosted-glass overlay styling (parity/css/stylesheets/live.css:2252-2285).
 */

const REMOTE_HUB_ICONS = Object.freeze({
  monitor:
    '<svg width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" style="flex-shrink:0;"><path d="M55.39-150.77v-60H904.61v60H55.39Zm116.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z"/></svg>',
  terminal:
    '<svg width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" style="flex-shrink:0;"><path d="M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-640H160v387.69q0,4.62 3.85,8.46t8.46,3.85ZM300-294.23L258.23-336l103-104l-104-104L300-585.77L445.77-440L300-294.23ZM490-290v-60H710v60H490Z"/></svg>',
  cloud:
    '<svg width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" style="flex-shrink:0;"><path d="M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Zm0-60H740q42,0 71-29t29-71t-29-71t-71-29H680v-80q0-83-58.5-141.5T480-720T338.5-661.5T280-520H260q-58,0-99,41t-41,99t41,99t99,41ZM480-480Z"/></svg>',
  shieldLock:
    '<svg width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" style="flex-shrink:0;"><path d="M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62ZM400.77-326.92H559.23q15.37,0 25.76-10.39t10.39-25.76V-481.54q0-15.37-10.39-25.76t-25.76-10.39h-3.46v-40q0-31.46-21.96-53.42t-53.42-21.96t-53.42,21.96T405-557.69v40h-4.23q-15.37,0-25.76,10.39t-10.39,25.76v118.46q0,15.37 10.39,25.76t25.76,10.39Zm39.62-190.77v-40q0-17 11.5-28.5t28.5-11.5t28.5,11.5t11.5,28.5v40h-80Z"/></svg>',
});

export function createRemoteHubController(options = {}) {
  const apiBase = options.apiBase || "";
  const remoteEnvBase = options.remoteEnvBase || "https://cantseegravity.env.int.eli.gift";
  const state = {
    activeHost: "This Computer",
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
    tools: [
      { name: "hw_list", server: "holywisp-mcp", state: "ready", lastResult: "" },
      { name: "hw_stats", server: "holywisp-mcp", state: "ready", lastResult: "" },
      { name: "hw_edge_status", server: "holywisp-mcp", state: "ready", lastResult: "" },
      { name: "hw_verify", server: "holywisp-mcp", state: "ready", lastResult: "" },
      { name: "hw_deploy", server: "holywisp-mcp", state: "ready", lastResult: "" },
      { name: "hw_logs", server: "holywisp-mcp", state: "ready", lastResult: "" },
      { name: "hw_config_read", server: "holywisp-mcp", state: "ready", lastResult: "" },
      { name: "hw_ci", server: "holywisp-mcp", state: "ready", lastResult: "" },
    ],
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

  function updateSshBadge(hostAlias) {
    if (typeof document === "undefined") return;
    const badge = document.getElementById("csg-remote-ssh-badge");
    if (!badge) return;
    if (hostAlias && hostAlias !== "local" && hostAlias !== "This Computer") {
      badge.textContent = `SSH: ${hostAlias}`;
      badge.setAttribute("data-remote-authority", `ssh-remote+${hostAlias}`);
      badge.setAttribute("data-remote-host", hostAlias);
    } else {
      badge.textContent = "This Computer";
      badge.removeAttribute("data-remote-authority");
      badge.setAttribute("data-remote-host", "local");
    }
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

  async function invokeHolyWispTool(toolName, args = {}) {
    const entry = state.tools.find((t) => t.name === toolName);
    if (entry) entry.state = "running";
    try {
      const res = await secureFetchJson("/api/mcp/holywisp/call", {
        method: "POST",
        body: JSON.stringify({ name: toolName, tool: toolName, arguments: args }),
      });
      if (entry) {
        entry.state = res.ok ? "ok" : "error";
        entry.lastResult = res.ok ? JSON.stringify(res.data || { ok: true }).slice(0, 200) : `HTTP ${res.status}`;
      }
      return res;
    } catch (_) {
      if (entry) {
        entry.state = "error";
        entry.lastResult = "network_error";
      }
      return { ok: false, status: 0, data: null };
    }
  }

  async function mintQrEnrollment(ttlSec = 1800) {
    const res = await secureFetchJson("/v1/trust/qr-code", {
      method: "POST",
      body: JSON.stringify({
        device_id: state.deviceId,
        label: "cantseegravity-web",
        ttl_sec: Math.min(3600, Math.max(60, Number(ttlSec) || 1800)),
      }),
    });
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
    const redeemBody = {
      device_id: state.deviceId,
      label: "cantseegravity-web",
      ...(enrollCode ? { enroll_code: enrollCode } : {}),
      ...(scanned && Array.isArray(scanned.words) ? { words: scanned.words } : {}),
    };
    const redeemRes = await secureFetchJson("/v1/trust/qr-redeem", {
      method: "POST",
      body: JSON.stringify(redeemBody),
    });
    if (!redeemRes.ok) {
      const msg = (redeemRes.data && redeemRes.data.error) || `HTTP ${redeemRes.status}`;
      throw new Error(`QR redeem failed: ${msg}`);
    }
    state.deviceTrust = "trusted";
    state.sync.joined = true;
    return { ok: true, state: "trusted", deviceId: state.deviceId };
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
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { deviceId: state.deviceId, mode } }));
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

  function openPanel(mountRoot) {
    const host = mountRoot || document.getElementById("csg-slot-settings") || document.body;
    const existing = document.getElementById("csg-remote-hub-dialog");
    if (existing) {
      existing.remove();
      return;
    }
    const dlg = document.createElement("section");
    dlg.id = "csg-remote-hub-dialog";
    dlg.setAttribute("role", "dialog");
    dlg.setAttribute("aria-modal", "true");
    dlg.setAttribute("aria-label", "Remote Devbox, holyWisp Environment, and Device Trust");
    dlg.setAttribute("data-testid", "remote-devbox-hub");
    dlg.setAttribute("data-conn-state", state.connState);
    dlg.setAttribute("data-trust-state", state.deviceTrust);
    dlg.setAttribute("data-sync-joined", state.sync.joined ? "1" : "0");
    dlg.className = "agy-overlay csg-modal";
    dlg.style.cssText =
      "position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:2147482100;width:min(580px,92vw);max-height:80vh;overflow:auto;padding:14px;border-radius:12px;border:1px solid var(--card-border,rgba(255,255,255,0.086));background:color-mix(in srgb,var(--card,#131317) 78%,transparent);backdrop-filter:blur(20px) saturate(1.4);-webkit-backdrop-filter:blur(20px) saturate(1.4);color:var(--foreground,#fbf3e4);box-shadow:0 20px 44px -12px rgba(0,0,0,0.45);font-size:13px;";

    const renderBody = () => {
      dlg.setAttribute("data-conn-state", state.connState);
      dlg.setAttribute("data-trust-state", state.deviceTrust);
      dlg.setAttribute("data-sync-joined", state.sync.joined ? "1" : "0");

      const devicesHtml = state.trustedDevices
        .map((d) => {
          const st = d.id === state.deviceId ? state.deviceTrust : d.state;
          return (
            `<div data-trusted-device="${d.id}" style="display:flex;align-items:center;justify-content:space-between;padding:5px 8px;border-radius:6px;background:rgba(255,255,255,0.04);font-size:12px;">` +
            `<span>${d.label} <span style="opacity:0.65;">(${d.id})</span></span>` +
            `<span style="opacity:0.8;text-transform:capitalize;">${st}</span>` +
            `</div>`
          );
        })
        .join("");

      const envsList = Array.isArray(state.hydrated.envs) ? state.hydrated.envs : [];
      const envRowsHtml = envsList.length
        ? envsList
            .map((e) => {
              const id = typeof e === "string" ? e : e.name || e.id || "env";
              const status = typeof e === "object" && e.status ? e.status : "ready";
              const selected = state.activeEnv === id;
              return (
                `<button type="button" data-env-select="${id}" data-selected="${selected ? "1" : "0"}" style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:6px 8px;border-radius:6px;border:1px solid ${selected ? "rgba(47,113,227,0.55)" : "rgba(255,255,255,0.08)"};background:${selected ? "rgba(47,113,227,0.14)" : "rgba(255,255,255,0.03)"};color:inherit;cursor:pointer;text-align:left;font-size:12px;">` +
                `<span>${id}</span><span style="opacity:0.75;font-size:11px;">${selected ? "attached" : status}</span>` +
                `</button>`
              );
            })
            .join("")
        : `<div style="padding:6px 8px;font-size:12px;opacity:0.7;">No active environments</div>`;

      const sshHostsHtml = state.sshHosts
        .map((h) => {
          const active = state.activeHost === h.alias;
          return (
            `<button type="button" data-ssh-host="${h.alias}" data-selected="${active ? "1" : "0"}" style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:6px 8px;border-radius:6px;border:1px solid ${active ? "rgba(47,113,227,0.55)" : "rgba(255,255,255,0.08)"};background:${active ? "rgba(47,113,227,0.14)" : "rgba(255,255,255,0.03)"};color:inherit;cursor:pointer;text-align:left;font-size:12px;">` +
            `<span style="display:inline-flex;align-items:center;gap:6px;">${REMOTE_HUB_ICONS.terminal}<span>${h.label}</span></span><span style="opacity:0.75;font-size:11px;">${active ? state.connState : "SSH"}</span>` +
            `</button>`
          );
        })
        .join("");

      dlg.innerHTML =
        `<div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.08);">` +
        `<span style="font-size:14px;font-weight:500;">Remote Hosts &amp; holyWisp Environment</span>` +
        `<button type="button" data-close-remote="1" aria-label="Close Remote Hub" style="border:0;background:transparent;color:inherit;cursor:pointer;width:28px;height:28px;border-radius:9999px;">x</button>` +
        `</div>` +
        `<div style="display:flex;flex-direction:column;gap:12px;padding-top:10px;">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
        `<div><strong>Current Host:</strong> ${state.activeHost} <span style="opacity:0.75;">(${state.connState})</span></div>` +
        `<button type="button" data-remote-action="switch-local" style="display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.12);background:transparent;color:inherit;cursor:pointer;">${REMOTE_HUB_ICONS.monitor}<span>This Computer</span></button>` +
        `</div>` +
        `<div data-role="ssh-hosts-section" style="display:flex;flex-direction:column;gap:6px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.18);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;">` +
        `<span style="display:inline-flex;align-items:center;gap:6px;">${REMOTE_HUB_ICONS.terminal}<strong>SSH Hosts</strong></span><span style="font-size:11px;opacity:0.7;">${state.sshHosts.length} configured</span>` +
        `</div>` +
        `<div style="display:flex;flex-direction:column;gap:4px;">${sshHostsHtml}</div>` +
        `</div>` +
        `<div id="csg-holywisp-mcp-tools" data-role="holywisp-env-section" style="display:flex;flex-direction:column;gap:8px;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.18);">` +
        `<button type="button" data-env-submenu-trigger="1" aria-expanded="${state.envSubmenuOpen ? "true" : "false"}" style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:2px 0;border:0;background:transparent;color:inherit;cursor:pointer;font:inherit;text-align:left;">` +
        `<span style="display:inline-flex;align-items:center;gap:6px;">${REMOTE_HUB_ICONS.cloud}<strong>holyWisp Environment</strong>${state.activeEnv ? ` <span style="opacity:0.75;">(${state.activeEnv})</span>` : ""}</span>` +
        `<span style="opacity:0.75;">${state.envSubmenuOpen ? "v" : ">"}</span>` +
        `</button>` +
        `<div data-env-submenu="1"${state.envSubmenuOpen ? "" : " hidden"} style="display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,0.08);">` +
        `${envRowsHtml}` +
        `<button type="button" data-env-create="1" style="padding:6px 8px;border-radius:6px;border:1px dashed rgba(255,255,255,0.2);background:transparent;color:inherit;cursor:pointer;text-align:left;font-size:12px;">+ Create New Environment...</button>` +
        `</div></div>` +
        `<div id="csg-sync-state-bar" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.18);">` +
        `<div><strong>Sync (holyWisp unified auth):</strong> ${state.sync.joined ? "joined" : "unpaired"} (seq=${state.sync.cursorSeq})</div>` +
        `<button type="button" data-sync-action="refresh" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(255,255,255,0.14);background:transparent;color:inherit;cursor:pointer;">Refresh</button>` +
        `</div>` +
        `<div id="csg-device-trust-bar" style="display:flex;flex-direction:column;gap:8px;padding-top:10px;border-top:1px solid rgba(255,255,255,0.08);">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
        `<span style="display:inline-flex;align-items:center;gap:6px;">${REMOTE_HUB_ICONS.shieldLock}<strong>Device &amp; Trust</strong></span>` +
        `<button type="button" data-qr-pair="1" style="display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:6px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.08);color:inherit;cursor:pointer;font-size:12px;">${REMOTE_HUB_ICONS.shieldLock}<span>Pair Device (QR)</span></button>` +
        `</div>` +
        `<div style="display:flex;flex-direction:column;gap:4px;">${devicesHtml}</div>` +
        `</div>` +
        `</div>`;

      dlg.querySelector('[data-close-remote="1"]')?.addEventListener("click", () => dlg.remove());
      dlg.querySelectorAll("[data-ssh-host]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const alias = btn.getAttribute("data-ssh-host") || "devbox";
          await connectHost(alias);
          renderBody();
        });
      });
      dlg.querySelector('[data-remote-action="switch-local"]')?.addEventListener("click", () => {
        state.activeHost = "This Computer";
        state.remoteAuthority = "";
        state.connState = "connected";
        updateSshBadge("local");
        renderBody();
      });
      dlg.querySelector('[data-env-submenu-trigger="1"]')?.addEventListener("click", async () => {
        state.envSubmenuOpen = !state.envSubmenuOpen;
        if (state.envSubmenuOpen) {
          await fetchEnvs();
        }
        renderBody();
      });
      dlg.querySelectorAll("[data-env-select]").forEach((btn) => {
        btn.addEventListener("click", () => {
          selectEnv(btn.getAttribute("data-env-select"));
          renderBody();
        });
      });
      dlg.querySelector('[data-env-create="1"]')?.addEventListener("click", async () => {
        await createEnv();
        renderBody();
      });
      dlg.querySelector('[data-qr-pair="1"]')?.addEventListener("click", async (ev) => {
        await openQrPairingModal(ev.currentTarget);
      });
      dlg.querySelector('[data-sync-action="refresh"]')?.addEventListener("click", async () => {
        await refreshSyncState();
        renderBody();
      });
    };

    renderBody();
    host.appendChild(dlg);
    fetchSshHosts().then((r) => {
      if (r.ok && dlg.isConnected) renderBody();
    });
  }

  return {
    getState: () => ({
      ...state,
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
      tools: state.tools.map((t) => ({ ...t })),
    }),
    connectHost,
    fetchSshHosts,
    probeDevboxModels,
    hydrateDevboxRemote,
    fetchEnvs,
    selectEnv,
    createEnv,
    setDeviceTrust,
    mintQrEnrollment,
    approveQrPayload,
    openQrPairingModal,
    invokeHolyWispTool,
    refreshSyncState,
    openPanel,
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

if (typeof window !== "undefined") {
  window.csgOpenQrSync = openQrSync;
  if (!window.csgRemoteHub) {
    window.csgRemoteHub = getDefaultRemoteHub();
  }
  if (typeof fetch === "function") {
    window.csgRemoteHub.probeDevboxModels().catch(() => {});
  }
}
