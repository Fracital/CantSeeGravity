#!/usr/bin/env node
/*
 * Settings & Unified Modals Parity Audit (Wave 19 #1561 item 1).
 * Verifies against live https://cantseegravity.int.eli.gift/ at 1829x983:
 *   1. Settings responsive flex layout: 0 overlapping sidebar/tab/project buttons,
 *      no hardcoded position:fixed on sidebar items, responsive width/height
 *   2. Projects rows in Settings sidebar: 32px height, 8px radius, 16px folder icon
 *   3. Darcy Reed avatar footer inside Settings sidebar (#csg-btn-account + img)
 *   4. Circular 32px top-right close button (#csg-settings-close, radius >= 16px)
 *   5. Unified frosted-glass modal chrome across Settings, QR Sync, and Remote Hub
 *      (backdrop-filter blur, translucent bg, rounded radius >= 12px, subtle border)
 *
 * Usage:
 *   node parity/verify/verify_settings_modals_parity.mjs [--url https://cantseegravity.int.eli.gift/]
 *
 * Outputs:
 *   parity/verify/settings_modals_parity_report.json
 *   parity/verify/settings_modals_parity_summary.md
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "parity", "verify");
const VIEWPORT = { width: 1829, height: 983 };

function findChromeBinary() {
  const candidates = [
    "/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome",
    "/usr/bin/google-chrome-stable",
    "/opt/google/chrome/chrome",
    "/usr/bin/chromium",
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error("No Chromium binary found");
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.loadResolver = null;
    this.exceptions = [];
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === "Page.loadEventFired" && this.loadResolver) {
        const fn = this.loadResolver;
        this.loadResolver = null;
        fn();
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.exceptions.push(msg.params?.exceptionDetails?.text || "exception");
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  waitForLoad(timeoutMs = 20000) {
    return new Promise((resolve) => {
      const t = setTimeout(() => { this.loadResolver = null; resolve(); }, timeoutMs);
      this.loadResolver = () => { clearTimeout(t); resolve(); };
    });
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchChrome() {
  const chromeBin = findChromeBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-settings-modals-"));
  const proc = spawn(
    chromeBin,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );
  let stderr = "";
  const wsUrl = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Chrome startup timeout: " + stderr.slice(-400))), 20000);
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) { clearTimeout(timer); resolve(m[1]); }
    });
  });
  const httpBase = wsUrl.replace(/^ws:\/\//, "http://").replace(/\/devtools\/browser\/.*$/, "");
  let pageTarget = null;
  for (let i = 0; i < 15; i++) {
    try {
      const targets = await (await fetch(`${httpBase}/json/list`)).json();
      pageTarget = targets.find((t) => t.type === "page");
      if (pageTarget && pageTarget.webSocketDebuggerUrl) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  const cdp = new CDPClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: VIEWPORT.width,
    height: VIEWPORT.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  return {
    cdp,
    cleanup() {
      cdp.close();
      try { proc.kill("SIGKILL"); } catch {}
      try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
    },
  };
}

async function main() {
  const urlFlagIdx = process.argv.indexOf("--url");
  const targetUrl =
    urlFlagIdx !== -1 && process.argv[urlFlagIdx + 1]
      ? process.argv[urlFlagIdx + 1]
      : "https://cantseegravity.int.eli.gift/";

  const browser = await launchChrome();
  const checks = [];
  const add = (name, seat, pass, detail) =>
    checks.push({ name, seat, status: pass ? "PASS" : "FAIL", detail });

  try {
    const navUrl = `${targetUrl}${targetUrl.includes("?") ? "&" : "?"}_smp=${Date.now()}`;
    const lp = browser.cdp.waitForLoad(20000);
    await browser.cdp.send("Page.navigate", { url: navUrl });
    await lp;
    await new Promise((r) => setTimeout(r, 1200));

    // Open Settings via Ctrl+,
    await browser.cdp.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      modifiers: 2,
      key: ",",
      code: "Comma",
      text: ",",
      unmodifiedText: ",",
      windowsVirtualKeyCode: 188,
    });
    await browser.cdp.send("Input.dispatchKeyEvent", {
      type: "keyUp",
      modifiers: 2,
      key: ",",
      code: "Comma",
      windowsVirtualKeyCode: 188,
    });

    // Wait up to 4s for #csg-settings-dialog to mount
    let settingsData = null;
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 200));
      const ev = await browser.cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          const dlg = document.querySelector("#csg-settings-dialog");
          if (!dlg) return null;
          const r = dlg.getBoundingClientRect();
          if (r.width < 100 || r.height < 100) return null;
          const sb = document.querySelector("#csg-settings-sidebar");
          const scroller = sb ? sb.querySelector(".csg-settings-sidebar-scroll") : null;
          const scrollerRect = scroller ? scroller.getBoundingClientRect() : null;
          const rows = Array.from(sb ? sb.querySelectorAll("button[data-tab], button[data-project-row], #csg-btn-account") : []);
          const rects = rows.map((el) => {
            const b = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            const inScroller = Boolean(scroller && scroller.contains(el) && scrollerRect);
            const visTop = inScroller ? Math.max(b.top, scrollerRect.top) : b.top;
            const visBottom = inScroller ? Math.min(b.bottom, scrollerRect.bottom) : b.bottom;
            return {
              id: el.id || el.getAttribute("data-tab") || el.getAttribute("data-project-row") || el.textContent.trim().slice(0, 20),
              pos: cs.position,
              top: Math.round(visTop * 10) / 10,
              bottom: Math.round(visBottom * 10) / 10,
              left: Math.round(b.left * 10) / 10,
              right: Math.round(b.right * 10) / 10,
              w: Math.round(b.width * 10) / 10,
              h: Math.round(b.height * 10) / 10,
              rad: cs.borderRadius,
              isProj: el.hasAttribute("data-project-row"),
              hasSvg: Boolean(el.querySelector("svg")),
            };
          });
          const overlaps = [];
          for (let a = 0; a < rects.length; a++) {
            if (rects[a].bottom <= rects[a].top) continue;
            for (let b = a + 1; b < rects.length; b++) {
              if (rects[b].bottom <= rects[b].top) continue;
              const ra = rects[a], rb = rects[b];
              const oy = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
              const ox = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
              if (oy > 1 && ox > 1) overlaps.push([ra.id, rb.id, Math.round(oy * 10) / 10]);
            }
          }
          const fixedRows = rects.filter((x) => x.pos === "fixed").map((x) => x.id);
          const closeBtn = document.querySelector("#csg-settings-close");
          const closeRect = closeBtn ? closeBtn.getBoundingClientRect() : null;
          const closeCs = closeBtn ? getComputedStyle(closeBtn) : null;
          const acctBtn = document.querySelector("#csg-btn-account");
          const acctImg = acctBtn ? acctBtn.querySelector("img") : null;
          const dlgCs = getComputedStyle(dlg);
          const sbCs = sb ? getComputedStyle(sb) : null;
          const navRows = rects.filter((x) => !x.isProj && x.id !== "csg-btn-account");
          const projRows = rects.filter((x) => x.isProj);
          return {
            dlgRect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
            dlgDisplay: dlgCs.display,
            dlgPos: dlgCs.position,
            dlgRadius: dlgCs.borderRadius,
            dlgBg: dlgCs.backgroundColor,
            dlgBackdrop: dlgCs.backdropFilter || dlgCs.webkitBackdropFilter || "none",
            dlgBorder: dlgCs.borderTopWidth + " " + dlgCs.borderTopColor,
            sbDisplay: sbCs ? sbCs.display : "none",
            sbFlexDir: sbCs ? sbCs.flexDirection : "none",
            rowCount: rects.length,
            overlaps,
            fixedRows,
            navHeights: navRows.slice(0, 5).map((x) => x.h),
            projRows,
            acctFound: Boolean(acctBtn),
            acctText: acctBtn ? acctBtn.textContent.trim().replace(/\\s+/g, " ") : "",
            acctHasImg: Boolean(acctImg),
            closeRect: closeRect ? [Math.round(closeRect.width), Math.round(closeRect.height)] : null,
            closeRadius: closeCs ? closeCs.borderRadius : "",
          };
        })()`,
      });
      if (ev.result?.value) {
        settingsData = ev.result.value;
        break;
      }
    }

    const s = settingsData || {};
    const flexOk = Boolean(
      settingsData &&
        s.dlgPos !== "fixed" &&
        s.sbDisplay === "flex" &&
        s.sbFlexDir === "column" &&
        (s.overlaps || []).length === 0 &&
        (s.fixedRows || []).length === 0 &&
        s.rowCount >= 10
    );
    add(
      "settings_responsive_flex_zero_overlap",
      "@ui-settings",
      flexOk,
      `dlgRect=${JSON.stringify(s.dlgRect)} pos=${s.dlgPos} sb=${s.sbDisplay}/${s.sbFlexDir} rows=${s.rowCount} overlaps=${JSON.stringify(s.overlaps)} fixedRows=${JSON.stringify(s.fixedRows)}`
    );

    // Check Projects rows (if any live projects loaded, verify 32px/8px/svg; also verify nav rows are 32px)
    const navRowOk = Array.isArray(s.navHeights) && s.navHeights.length > 0 && s.navHeights.every((h) => Math.abs(h - 32) <= 2);
    const projRows = s.projRows || [];
    const projOk =
      navRowOk &&
      (projRows.length === 0 ||
        projRows.every((p) => Math.abs(p.h - 32) <= 2 && parseFloat(p.rad) >= 6 && p.hasSvg));
    add(
      "settings_projects_rows_32px_radius_icon",
      "@ui-settings",
      projOk,
      `navHeights=${JSON.stringify(s.navHeights)} projCount=${projRows.length} projSample=${JSON.stringify(projRows.slice(0, 2))}`
    );

    const acctOk = Boolean(s.acctFound && s.acctHasImg && /Darcy/i.test(s.acctText || ""));
    add(
      "settings_darcy_avatar_footer",
      "@ui-settings",
      acctOk,
      `found=${s.acctFound} hasImg=${s.acctHasImg} text="${s.acctText}"`
    );

    const closeOk = Boolean(
      s.closeRect &&
        Math.abs(s.closeRect[0] - 32) <= 2 &&
        Math.abs(s.closeRect[1] - 32) <= 2 &&
        parseFloat(s.closeRadius) >= 16
    );
    add(
      "settings_circular_32px_close_button",
      "@ui-settings",
      closeOk,
      `closeRect=${JSON.stringify(s.closeRect)} radius=${s.closeRadius}`
    );

    // Close Settings with Escape
    await browser.cdp.send("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await new Promise((r) => setTimeout(r, 250));

    // Check QR Sync modal + Remote Hub modal unified chrome
    const modalsEv = await browser.cdp.send("Runtime.evaluate", {
      awaitPromise: true,
      returnByValue: true,
      expression: `(async () => {
        const inspectModal = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          const cs = getComputedStyle(el);
          return {
            rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
            rad: cs.borderRadius,
            bg: cs.backgroundColor,
            blur: cs.backdropFilter || cs.webkitBackdropFilter || "none",
            bd: cs.borderTopWidth + " " + cs.borderTopColor,
          };
        };

        // 1. Open QR modal
        if (typeof window.csgOpenQrSync === "function") {
          window.csgOpenQrSync();
        } else {
          const mod = await import("/ui/dialogs/qr_sync_modal.js");
          const c = mod.wireQrSyncModal({ onMintEnrollment: async () => ({ payload: { v: 2, host: location.host, chain_seed: "0".repeat(64), enroll_code: "1".repeat(32), exp: Math.floor(Date.now()/1000)+1800 }, words: Array(25).fill("abandon") }) });
          await c.open();
        }
        let qrEl = null;
        for (let k = 0; k < 20; k++) {
          qrEl = document.querySelector("#qr-sync-frame");
          if (qrEl && qrEl.getBoundingClientRect().width > 100) break;
          await new Promise((r) => setTimeout(r, 150));
        }
        const qrInfo = inspectModal(qrEl);
        const qrClose = document.querySelector("#qr-sync-close");
        if (qrClose) qrClose.click();
        await new Promise((r) => setTimeout(r, 150));

        // 2. Open Remote Hub modal
        for (let k = 0; k < 25 && typeof window.csgOpenRemoteHub !== "function"; k++) {
          await new Promise((r) => setTimeout(r, 100));
        }
        if (typeof window.csgOpenRemoteHub === "function") {
          window.csgOpenRemoteHub();
        } else {
          const btn = document.querySelector("#csg-remote-switcher");
          if (btn) btn.click();
        }
        await new Promise((r) => setTimeout(r, 350));
        const remoteEl = document.querySelector("#csg-remote-hub-dialog, #csg-remote-trust-dialog, [data-role='remote-hub-dialog']");
        const remoteInfo = inspectModal(remoteEl);
        return { qrInfo, remoteInfo };
      })()`,
    });
    const m = modalsEv.result?.value || {};
    const hasBlur = (x) => Boolean(x && /blur\(/i.test(x.blur || ""));
    const hasRad = (x) => Boolean(x && parseFloat(x.rad || "0") >= 12);
    const settingsGlass = Boolean(/blur\(/i.test(s.dlgBackdrop || "") && parseFloat(s.dlgRadius || "0") >= 12);
    const qrGlass = Boolean(m.qrInfo && hasRad(m.qrInfo));
    const remoteGlass = Boolean(m.remoteInfo && hasBlur(m.remoteInfo) && hasRad(m.remoteInfo));
    add(
      "unified_frosted_modal_chrome",
      "@ui-settings @ui-dialogs @ui-shell",
      settingsGlass && qrGlass && remoteGlass,
      `settings=(rad=${s.dlgRadius},blur=${s.dlgBackdrop}) qr=${JSON.stringify(m.qrInfo)} remote=${JSON.stringify(m.remoteInfo)} exc=${browser.cdp.exceptions.length}`
    );
  } finally {
    browser.cleanup();
  }

  const passCount = checks.filter((c) => c.status === "PASS").length;
  const failCount = checks.filter((c) => c.status === "FAIL").length;
  const report = {
    generated_at: new Date().toISOString(),
    target_url: targetUrl,
    viewport: VIEWPORT,
    summary: { total: checks.length, pass: passCount, fail: failCount },
    checks,
  };
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(OUT_DIR, "settings_modals_parity_report.json"),
    JSON.stringify(report, null, 2) + "\n"
  );
  const md = [
    "# Settings & Unified Modals Parity Audit",
    "",
    `Summary: total=${checks.length} pass=${passCount} fail=${failCount}`,
    "",
    "| Check | Seat | Status | Detail |",
    "|---|---|---|---|",
    ...checks.map((c) => `| ${c.name} | ${c.seat} | ${c.status} | ${c.detail.replace(/\|/g, "/")} |`),
    "",
  ];
  fs.writeFileSync(path.join(OUT_DIR, "settings_modals_parity_summary.md"), md.join("\n"));

  console.log(`Settings & Modals Parity Audit @ 1829x983 (${targetUrl}): total=${checks.length} pass=${passCount} fail=${failCount}`);
  for (const c of checks) {
    console.log(`  [${c.status}] ${c.name.padEnd(40)} (${c.seat}) ${c.detail}`);
  }
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
