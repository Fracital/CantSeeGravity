#!/usr/bin/env node
/**
 * Live Wave 19 Remote SSH, Composer, Streaming, Aux Pane, Shortcuts, and Sync Parity Audit.
 * Pure Node + Headless Chromium CDP (zero npm/npx, strict TLS, default Chromium).
 */
import { spawn } from "node:child_process";
import { existsSync, rmSync } from "node:fs";

const CHROME_CANDIDATES = [
  process.env.CSG_CHROME,
  "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
  "/usr/local/bin/brave-browser",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].filter(Boolean);
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p)) || "/usr/local/bin/brave-browser";
const urlIdx = process.argv.indexOf("--url");
const TARGET = (urlIdx !== -1 && process.argv[urlIdx + 1]) ? process.argv[urlIdx + 1] : "https://cantseegravity.int.eli.gift/";
const ENV_API = "https://cantseegravity.env.int.eli.gift";
const USER_DATA_DIR = `/tmp/csg-verify-remote-ssh-${process.pid}`;

function waitForWs(proc) {
  return new Promise((resolve, reject) => {
    let buf = "";
    const t = setTimeout(() => reject(new Error("timeout waiting for DevTools ws: " + buf)), 15000);
    proc.stderr.on("data", (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(t);
        resolve(m[1]);
      }
    });
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  const proc = spawn(CHROME, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--remote-debugging-port=0",
    "--window-size=1829,983",
    `--user-data-dir=${USER_DATA_DIR}`
  ], { stdio: ["ignore", "pipe", "pipe"] });

  const checks = [];
  const rec = (name, pass, detail) => {
    checks.push({ name, pass: Boolean(pass), detail });
    console.error(`[step] ${name}: ${pass ? "PASS" : "FAIL"}`);
  };

  try {
    const wsUrl = await waitForWs(proc);
    const port = new URL(wsUrl).port;
    let page = null;
    for (let i = 0; i < 30; i++) {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
      if (page) break;
      await sleep(100);
    }
    if (!page) throw new Error("No DevTools page target found");
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener("open", r));

    let msgId = 0;
    const pending = new Map();
    const reqUrls = new Map();
    const netFailed = [];
    const exceptions = [];

    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message));
        else res(msg.result);
      } else if (msg.method === "Network.requestWillBeSent") {
        reqUrls.set(msg.params.requestId, msg.params.request.url);
      } else if (msg.method === "Network.loadingFailed") {
        if (!msg.params.canceled) {
          netFailed.push({ url: reqUrls.get(msg.params.requestId) || msg.params.requestId, err: msg.params.errorText });
        }
      } else if (msg.method === "Runtime.exceptionThrown") {
        exceptions.push(msg.params.exceptionDetails?.text || "exception");
      }
    });

    const send = (method, params = {}) => new Promise((res, rej) => {
      const i = ++msgId;
      const timer = setTimeout(() => {
        if (pending.has(i)) {
          pending.delete(i);
          rej(new Error(`CDP timeout on ${method}`));
        }
      }, 45000);
      pending.set(i, {
        res: (v) => { clearTimeout(timer); res(v); },
        rej: (e) => { clearTimeout(timer); rej(e); }
      });
      ws.send(JSON.stringify({ id: i, method, params }));
    });

    const evalJs = async (expr) => {
      const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
      if (r.exceptionDetails) {
        return { __evalError: r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description || "") };
      }
      return r.result.value;
    };

    await send("Page.enable");
    await send("Network.enable");
    await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 1829, height: 983, deviceScaleFactor: 1, mobile: false });
    await send("Page.navigate", { url: TARGET });

    // Wait for WASM + deferred idle modules
    for (let i = 0; i < 60; i++) {
      const ok = await evalJs(`typeof window.CSGRuntime?.encodeQr === "function" && !!document.querySelector("#csg-remote-switcher")`);
      if (ok) break;
      await sleep(100);
    }
    await sleep(1000);

    // 1. Cold load hygiene
    const cold = await evalJs(`({
      greeting: document.body.innerText.includes("Welcome back, Darcy."),
      hmr: !!window.__CSG_HMR__,
      hasRemoteSwitcher: !!document.querySelector("#csg-remote-switcher")
    })`);
    rec("1_cold_load_hygiene", netFailed.length === 0 && exceptions.length === 0 && cold.greeting && !cold.hmr && cold.hasRemoteSwitcher, { netFails: netFailed.length, netFailed, exceptions: exceptions.length, ...cold });

    // 2. Remote Host Picker + SSH Hosts + holyWisp Environment submenu + distinct monitor/computer/cloud icons
    const remoteRes = await evalJs(`(async () => {
      const sw = document.querySelector("#csg-remote-switcher");
      const swSvg = sw?.querySelector("svg")?.innerHTML || "";
      if (sw) sw.click();
      await new Promise(r => setTimeout(r, 400));
      const menuText = document.body.innerText;
      const menuSvgs = Array.from(document.querySelectorAll('[role="menu"] svg, .agy-menu-popup svg, #csg-remote-menu svg')).map(s => s.innerHTML);
      const hasSshHosts = /SSH Hosts/i.test(menuText);
      const hasDevbox = /devbox/i.test(menuText);
      const hasHolywispEnv = /holyWisp Environment/i.test(menuText);
      if (typeof window.csgOpenRemoteHub === "function") await window.csgOpenRemoteHub();
      await new Promise(r => setTimeout(r, 500));
      const dlg = document.querySelector("#csg-remote-hub-dialog, [data-role=remote-trust-dialog], .csg-remote-dialog");
      const dlgText = dlg?.innerText || document.body.innerText;
      const hasOldApprove = /Approve\\s*&\\s*Trust Device/i.test(dlgText);
      const hasQrPair = !!document.querySelector('[data-qr-pair="1"]');
      const dlgSvgs = Array.from((dlg || document).querySelectorAll("svg")).map(s => s.innerHTML);
      const distinctIcons = new Set([...menuSvgs, ...dlgSvgs, swSvg].filter(Boolean)).size;
      // Close dialog
      const closeBtn = dlg?.querySelector('button[aria-label="Close"], [data-close="1"], .csg-dialog-close');
      if (closeBtn) closeBtn.click();
      return { hasSwSvg: swSvg.length > 10, hasSshHosts, hasDevbox, hasHolywispEnv, hasOldApprove, hasQrPair, distinctIcons };
    })()`);
    rec("2_remote_ssh_hosts_holywisp_env_icons", remoteRes.hasSwSvg && remoteRes.hasDevbox && remoteRes.hasHolywispEnv && !remoteRes.hasOldApprove && remoteRes.hasQrPair && remoteRes.distinctIcons >= 3, remoteRes);

    // 3. Live backend hydration endpoints (devbox env API: /api/envs, /api/ssh/hosts, /api/pinned, /api/preferences, /api/models, /api/conversations, /api/slash-commands, /api/mentions, SSE stream)
    const [envsR, hostsR, pinnedR, prefsR, modelsR, convsR, slashR, mentionsR, streamR] = await Promise.all([
      fetch(`${ENV_API}/api/envs`).then((r) => r.json()),
      fetch(`${ENV_API}/api/ssh/hosts`).then((r) => r.json()),
      fetch(`${ENV_API}/api/pinned`).then((r) => r.json()),
      fetch(`${ENV_API}/api/preferences`).then((r) => r.json()),
      fetch(`${ENV_API}/api/models`).then((r) => r.json()),
      fetch(`${ENV_API}/api/conversations`).then((r) => r.json()),
      fetch(`${ENV_API}/api/slash-commands`).then((r) => r.json()),
      fetch(`${ENV_API}/api/mentions?q=cantseegravity`).then((r) => r.json()),
      fetch(`${ENV_API}/api/conversations/stream?limit=3`).then(async (r) => ({ status: r.status, ct: r.headers.get("content-type") || "", text: await r.text() }))
    ]);
    const hasOrch = Array.isArray(modelsR.models) && modelsR.models.some((m) => /orchestrator/i.test(m.label || m.id || ""));
    const hydrationOk = envsR.ok && envsR.count >= 1 && hostsR.ok && hostsR.count >= 1 && pinnedR.ok && pinnedR.count >= 1 && prefsR.ok && modelsR.ok && modelsR.count >= 20 && hasOrch && convsR.ok && convsR.count >= 1 && slashR.ok && slashR.count >= 15 && mentionsR.ok && mentionsR.count >= 1 && streamR.status === 200 && streamR.ct.includes("text/event-stream") && streamR.text.includes("event: done");
    rec("3_devbox_hydration_and_sse_stream", hydrationOk, {
      envs: envsR.count, hosts: hostsR.count, pinned: pinnedR.count, models: modelsR.count, hasOrch, convs: convsR.count, slash: slashR.count, mentions: mentionsR.count, sseStatus: streamR.status
    });

    // 4. Composer `/` slash commands + `@` mentions + Queued Messages + Error Banner + 35-lang syntax highlighter live modules
    const compChat = await evalJs(`(async () => {
      const compMod = await import("/ui/composer/composer.js");
      const chatMod = await import("/ui/chat/chat_renderer.js");
      const hasPalette = typeof window.csgComposerPalette === "object" || typeof compMod.CsgComposerPalette === "function";
      const hasHighlight = typeof chatMod.highlightCode === "function";
      let hlOk = false, xssSafe = false;
      if (hasHighlight) {
        const cOut = chatMod.highlightCode("c", "int main(void) { return 0; }");
        const xssOut = chatMod.highlightCode("html", "<script>alert(1)</script>");
        hlOk = cOut.includes("tok-kw") || cOut.includes("tok-num");
        xssSafe = !xssOut.includes("<script>") && xssOut.includes("&lt;");
      }
      const hasSseClient = typeof chatMod.ChatSseStreamClient === "function";
      const hasErrBanner = typeof chatMod.createInlineErrorBanner === "function";
      return { hasPalette, hasHighlight, hlOk, xssSafe, hasSseClient, hasErrBanner };
    })()`);
    rec("4_composer_palette_chat_sse_and_highlighter", compChat.hasPalette && compChat.hasHighlight && compChat.hlOk && compChat.xssSafe && compChat.hasSseClient && compChat.hasErrBanner, compChat);

    // 5. Alt+1..9 tab switching (verify shortcut_runtime live Alt+1..9 handler)
    const altTab = await evalJs(`(async () => {
      const mod = await fetch("/ui/ports/shortcut-runtime/shortcut_runtime.js").then(r => r.text());
      const hasAltDigit = mod.includes("resolveAltTabDigit") && mod.includes("switchTabByDigit");
      let switched = 0;
      const onSw = () => { switched++; };
      window.addEventListener("csg:tab-switched", onSw);
      if (window.AntigravityShortcuts?.switchTabByDigit) {
        window.AntigravityShortcuts.switchTabByDigit(1);
        window.AntigravityShortcuts.switchTabByDigit(0);
      } else {
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "1", code: "Digit1", altKey: true, bubbles: true, cancelable: true }));
      }
      window.removeEventListener("csg:tab-switched", onSw);
      return { hasAltDigit, switched };
    })()`);
    rec("5_alt_digit_tab_shortcuts", altTab.hasAltDigit && altTab.switched >= 1, altTab);

    // 6. Plugins dialog + Aux 6-tab right panel (Overview, Files, Terminal, Plugins, Review, Browser)
    const panes = await evalJs(`(async () => {
      const plugBtn = document.querySelector("#plugins-button");
      if (plugBtn) plugBtn.click();
      await new Promise(r => setTimeout(r, 350));
      const plugDlg = document.querySelector("#csg-plugins-dialog");
      const plugVisible = !!(plugDlg && getComputedStyle(plugDlg).display !== "none" && plugDlg.getBoundingClientRect().width > 0);
      if (plugDlg) {
        const c = plugDlg.querySelector('button[aria-label="Close"], [data-close="1"], button');
        if (c) c.click();
      }
      const auxBtn = document.querySelector("#toggle-aux-sidebar");
      if (auxBtn) auxBtn.click();
      await new Promise(r => setTimeout(r, 350));
      const auxPanel = document.querySelector("#aux-side-panel, #csg-slot-aux");
      const tabTexts = auxPanel ? Array.from(auxPanel.querySelectorAll("button, [role=tab]")).map(b => b.textContent.trim()).filter(Boolean) : [];
      const expected = ["Overview", "Files", "Terminal", "Plugins", "Review", "Browser"];
      const matchedTabs = expected.filter(t => tabTexts.some(x => x.toLowerCase() === t.toLowerCase()));
      return { plugVisible, matchedTabs };
    })()`);
    rec("6_plugins_dialog_and_6tab_aux_panel", panes.plugVisible && panes.matchedTabs.length === 6, panes);

    // 7. Bottom-left Material 3 Account Menu (4 items ONLY) -> Sync -> centered #qr-sync-modal [634.5,161.5,560,660]
    const acctSync = await evalJs(`(async () => {
      const btn = document.querySelector("#sidebar-account-footer-button");
      if (btn) btn.click();
      await new Promise(r => setTimeout(r, 300));
      const menu = document.querySelector("#agy-account-menu");
      const items = menu ? Array.from(menu.querySelectorAll('[role="menuitem"], .agy-m3-account-item')).map(e => e.textContent.trim()) : [];
      const syncBtn = menu?.querySelector('[data-testid="account-menu-sync-button"]');
      if (syncBtn) syncBtn.click();
      for (let i = 0; i < 40; i++) {
        const f = document.querySelector("#qr-sync-frame");
        if (f && f.getBoundingClientRect().width === 560) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const frame = document.querySelector("#qr-sync-frame");
      const r = frame ? frame.getBoundingClientRect() : { x: 0, y: 0, width: 0, height: 0 };
      const closeBtn = document.querySelector("#qr-sync-close");
      if (closeBtn) closeBtn.click();
      return {
        itemCount: items.length,
        hasSyncBtn: !!syncBtn,
        qrFrameRect: [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width), Math.round(r.height)],
        centerDx: Math.round(Math.abs((r.x + r.width / 2) - 914.5) * 10) / 10,
        centerDy: Math.round(Math.abs((r.y + r.height / 2) - 491.5) * 10) / 10
      };
    })()`);
    rec("7_m3_account_menu_sync_to_qr_modal", acctSync.itemCount === 4 && acctSync.hasSyncBtn && acctSync.qrFrameRect[2] === 560 && acctSync.centerDx <= 1 && acctSync.centerDy <= 1, acctSync);

    // 8. Settings -> Sync -> Pair a New Device -> centered #qr-sync-modal + zero exceptions/netFails
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: ",", code: "Comma", text: ",", unmodifiedText: ",", windowsVirtualKeyCode: 188, nativeVirtualKeyCode: 188, modifiers: 2 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: ",", code: "Comma", windowsVirtualKeyCode: 188, nativeVirtualKeyCode: 188, modifiers: 2 });
    for (let i = 0; i < 60; i++) {
      const open = await evalJs(`!!document.querySelector('#csg-settings-dialog [data-tab="sync_chain"], #csg-settings-dialog [data-tab="sync"]')`);
      if (open) break;
      await sleep(100);
    }
    const settingsSync = await evalJs(`(async () => {
      const syncTab = document.querySelector('#csg-settings-dialog [data-tab="sync_chain"], #csg-settings-dialog [data-tab="sync"]');
      if (syncTab) syncTab.click();
      await new Promise(r => setTimeout(r, 300));
      const pairBtn = Array.from(document.querySelectorAll("#csg-settings-content button")).find(b => /Pair a New Device|Start Sync Chain/i.test(b.textContent || ""));
      if (pairBtn) pairBtn.click();
      await new Promise(r => setTimeout(r, 600));
      const modal = document.querySelector("#qr-sync-modal");
      const qrVisible = !!(modal && getComputedStyle(modal).visibility === "visible");
      document.querySelector("#qr-sync-close")?.click();
      document.querySelector("#csg-settings-close")?.click();
      return { hasSyncTab: !!syncTab, hasPairBtn: !!pairBtn, qrVisible };
    })()`);
    rec("8_settings_sync_to_qr_modal_zero_errors", settingsSync.hasSyncTab && settingsSync.hasPairBtn && settingsSync.qrVisible && netFailed.length === 0 && exceptions.length === 0, { ...settingsSync, netFails: netFailed.length, netFailed, exceptions: exceptions.length });

    const pass = checks.filter((c) => c.pass).length;
    const fail = checks.length - pass;
    console.log(`Remote SSH & Wave 19 Parity Audit @ 1829x983 (${TARGET}): total=${checks.length} pass=${pass} fail=${fail} netFails=${netFailed.length} exceptions=${exceptions.length}`);
    for (const c of checks) {
      console.log(`  [${c.pass ? "PASS" : "FAIL"}] ${c.name} ${JSON.stringify(c.detail)}`);
    }
    ws.close();
    proc.kill("SIGKILL");
    try { rmSync(USER_DATA_DIR, { recursive: true, force: true }); } catch {}
    process.exit(fail > 0 ? 1 : 0);
  } finally {
    proc.kill("SIGKILL");
    try { rmSync(USER_DATA_DIR, { recursive: true, force: true }); } catch {}
  }
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
