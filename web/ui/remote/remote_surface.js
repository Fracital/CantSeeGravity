/*
 * CantSeeGravity Remote Devbox + Trusted Devices + HolyWisp MCP + Sync UI.
 * Security invariants:
 * - Zero bearer tokens, cookies, or sync seeds in URLs, localStorage, DOM, or logs.
 * - Every remote, MCP, and sync request uses credentials: "include" (HttpOnly,
 *   Secure, SameSite cookie session bound to a trusted device).
 * - Matches captured frosted-glass overlay styling (parity/css/stylesheets/live.css:2252-2285).
 */

export function createRemoteHubController(options = {}) {
  const apiBase = options.apiBase || "";
  const state = {
    activeHost: "This Computer",
    connState: "connected",
    deviceId: "dev-web-current",
    deviceTrust: "pending",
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

  async function connectHost(alias) {
    if (alias === "devbox" && state.deviceTrust !== "trusted") {
      state.connState = "revoked";
      return { ok: false, requiresTrust: true, host: alias };
    }
    state.connState = "connecting";
    try {
      const res = await secureFetchJson("/v1/sync/health", { method: "GET" });
      if (res.ok && res.data && res.data.ok) {
        state.activeHost = alias;
        state.connState = "connected";
        state.sync.joined = true;
        state.sync.cursorSeq = Number(res.data.pushes || state.sync.cursorSeq || 0);
        return { ok: true, host: alias, status: res.status, service: res.data.service || "agy_sync" };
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
  async function openQrPairingModal(openerEl = null) {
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
      return true;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("csg:open-qr-sync", { detail: { deviceId: state.deviceId } }));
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
    dlg.setAttribute("aria-label", "Remote Devbox, HolyWisp MCP, and Sync");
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
      const toolsHtml = state.tools
        .map(
          (t) =>
            `<button type="button" data-mcp-tool="${t.name}" data-tool-state="${t.state}" style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:6px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:rgba(255,255,255,0.04);color:inherit;cursor:pointer;text-align:left;">` +
            `<span>${t.name}</span><span style="opacity:0.75;font-size:11px;">${t.state}</span></button>`
        )
        .join("");

      dlg.innerHTML =
        `<div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.08);">` +
        `<span style="font-size:14px;font-weight:500;">Remote Devbox, HolyWisp MCP &amp; Sync</span>` +
        `<button type="button" data-close-remote="1" aria-label="Close Remote Hub" style="border:0;background:transparent;color:inherit;cursor:pointer;width:28px;height:28px;border-radius:9999px;">x</button>` +
        `</div>` +
        `<div style="display:flex;flex-direction:column;gap:12px;padding-top:10px;">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">` +
        `<div><strong>Host:</strong> ${state.activeHost} <span style="opacity:0.75;">(${state.connState})</span></div>` +
        `<div style="display:flex;gap:6px;">` +
        `<button type="button" data-remote-action="connect-devbox" style="padding:5px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.08);color:inherit;cursor:pointer;">Connect devbox</button>` +
        `<button type="button" data-remote-action="switch-local" style="padding:5px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.12);background:transparent;color:inherit;cursor:pointer;">This Computer</button>` +
        `</div></div>` +
        `<div id="csg-device-trust-bar" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.18);">` +
        `<div><strong>Device Trust:</strong> ${state.deviceTrust} <span style="opacity:0.7;">(HttpOnly cookie session, zero tokens in DOM/storage)</span></div>` +
        `<div style="display:flex;gap:6px;">` +
        `<button type="button" data-trust-action="trusted" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.08);color:inherit;cursor:pointer;">Trust</button>` +
        `<button type="button" data-qr-pair="1" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(255,255,255,0.14);background:rgba(255,255,255,0.08);color:inherit;cursor:pointer;">QR Pair</button>` +
        `<button type="button" data-trust-action="revoked" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(226,58,58,0.4);background:rgba(226,58,58,0.14);color:inherit;cursor:pointer;">Revoke</button>` +
        `</div></div>` +
        `<div id="csg-sync-state-bar" style="display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.18);">` +
        `<div><strong>Sync (holyWisp unified auth):</strong> ${state.sync.joined ? "joined" : "unpaired"} (seq=${state.sync.cursorSeq})</div>` +
        `<button type="button" data-sync-action="refresh" style="padding:4px 8px;border-radius:6px;border:1px solid rgba(255,255,255,0.14);background:transparent;color:inherit;cursor:pointer;">Refresh</button>` +
        `</div>` +
        `<div id="csg-holywisp-mcp-tools" style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;">${toolsHtml}</div>` +
        `</div>`;

      dlg.querySelector('[data-close-remote="1"]')?.addEventListener("click", () => dlg.remove());
      dlg.querySelector('[data-remote-action="connect-devbox"]')?.addEventListener("click", async () => {
        await connectHost("devbox");
        renderBody();
      });
      dlg.querySelector('[data-remote-action="switch-local"]')?.addEventListener("click", () => {
        state.activeHost = "This Computer";
        state.connState = "connected";
        renderBody();
      });
      dlg.querySelector('[data-qr-pair="1"]')?.addEventListener("click", async (ev) => {
        await openQrPairingModal(ev.currentTarget);
      });
      dlg.querySelectorAll("[data-trust-action]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          await setDeviceTrust(btn.getAttribute("data-trust-action"));
          renderBody();
        });
      });
      dlg.querySelector('[data-sync-action="refresh"]')?.addEventListener("click", async () => {
        await refreshSyncState();
        renderBody();
      });
      dlg.querySelectorAll("[data-mcp-tool]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const name = btn.getAttribute("data-mcp-tool");
          await invokeHolyWispTool(name, {});
          renderBody();
        });
      });
    };

    renderBody();
    host.appendChild(dlg);
  }

  return {
    getState: () => ({ ...state, sync: { ...state.sync }, tools: state.tools.map((t) => ({ ...t })) }),
    connectHost,
    setDeviceTrust,
    mintQrEnrollment,
    approveQrPayload,
    openQrPairingModal,
    invokeHolyWispTool,
    refreshSyncState,
    openPanel,
  };
}
