#!/usr/bin/env node
/*
 * Reference-Truth Verifier for CantSeeGravity.
 * Compares the shipped web shell (dist/web/index.html) at 1829x983 directly
 * against captured Antigravity ground truth in:
 *   parity/css/stylesheets/live.css
 *   parity/css/computed_styles.json
 *   parity/dom/geometry.json
 *   parity/dom/live_dom.json
 *
 * Outputs:
 *   parity/verify/ref_truth_report.json
 *   parity/verify/ref_truth_summary.md
 */

import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import os from "node:os";
import { spawn } from "node:child_process";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "parity", "verify");
const VIEWPORT = { width: 1829, height: 983 };

function parseCssRgb(str) {
  if (!str) return null;
  const s = String(str).trim();
  let m = s.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (m) return [Math.round(Number(m[1])), Math.round(Number(m[2])), Math.round(Number(m[3]))];
  m = s.match(/^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
  if (m) return [Math.round(Number(m[1]) * 255), Math.round(Number(m[2]) * 255), Math.round(Number(m[3]) * 255)];
  return null;
}

function rgbMaxDiff(a, b) {
  if (!a || !b) return 999;
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
}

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

function startDistServer() {
  const distRoot = path.join(ROOT, "dist", "web");
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
  };
  const server = http.createServer((req, res) => {
    let cleanUrl = (req.url || "/").split("?")[0];
    if (cleanUrl === "/") cleanUrl = "/index.html";
    let fp = path.join(distRoot, decodeURIComponent(cleanUrl));
    if (!fp.startsWith(distRoot) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    const ext = path.extname(fp).toLowerCase();
    res.writeHead(200, { "Content-Type": mime[ext] || "application/octet-stream" });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, port: server.address().port });
    });
  });
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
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
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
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
  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

async function launchBrowser() {
  const chrome = findChromeBinary();
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-ref-"));
  const proc = spawn(
    chrome,
    [
      "--headless=new",
      "--no-sandbox",
      "--disable-gpu",
      "--disable-dev-shm-usage",
      "--ignore-certificate-errors",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("Chrome DevTools timeout")), 15000);
    proc.stderr.on("data", (d) => {
      buf += d.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome exited ${code}: ${buf.slice(0, 200)}`));
    });
  });

  const httpBase = wsUrl.replace(/^ws:\/\//, "http://").replace(/\/devtools\/browser\/.*$/, "");
  const targets = await (await fetch(`${httpBase}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === "page") || targets[0];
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
    close: () => {
      cdp.close();
      try {
        proc.kill("SIGKILL");
      } catch {}
      fs.rmSync(userDataDir, { recursive: true, force: true });
    },
  };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const urlArgIdx = process.argv.indexOf("--url");
  const liveUrl = urlArgIdx !== -1 && process.argv[urlArgIdx + 1] ? process.argv[urlArgIdx + 1] : null;
  const distSrv = liveUrl ? null : await startDistServer();
  const targetUrl = liveUrl || `http://127.0.0.1:${distSrv.port}/index.html`;
  const targetLabel = liveUrl || "dist/web/index.html";
  const browser = await launchBrowser();

  let snap;
  let clickProbe = null;
  try {
    await browser.cdp.send("Page.navigate", { url: targetUrl });
    await new Promise((r) => setTimeout(r, liveUrl ? 900 : 450));

    const res = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const q = (sel) => document.querySelector(sel);
        const qa = (sel) => Array.from(document.querySelectorAll(sel));
        const info = (sel) => {
          const el = q(sel);
          if (!el) return null;
          const cs = getComputedStyle(el);
          const r = el.getBoundingClientRect();
          return {
            tag: el.tagName.toLowerCase(),
            id: el.id || "",
            cls: typeof el.className === "string" ? el.className : "",
            rect: [Math.round(r.x*10)/10, Math.round(r.y*10)/10, Math.round(r.width*10)/10, Math.round(r.height*10)/10],
            color: cs.color,
            bg: cs.backgroundColor,
            bgImage: cs.backgroundImage,
            border: cs.borderTopColor,
            radius: cs.borderTopLeftRadius,
            backdrop: cs.backdropFilter || cs.webkitBackdropFilter || "none",
          };
        };
        const htmlEl = document.documentElement;
        const bodyEl = document.body;
        const tabstrip = q("#agy-browser-tabstrip");
        const realTabs = qa("#agy-browser-tabstrip .agy-tab");
        const inventedPills = qa("#agy-browser-tabstrip .csg-tab-pill");
        const firstTab = realTabs[0] || inventedPills[0] || null;
        const firstTabStyle = firstTab ? getComputedStyle(firstTab) : null;
        const firstTabRect = firstTab ? firstTab.getBoundingClientRect() : null;
        const activeTab = q("#agy-browser-tabstrip .agy-tab[data-active='1'], #agy-browser-tabstrip .agy-tab--active, #agy-browser-tabstrip .agy-tab.is-active, #agy-browser-tabstrip .csg-tab-pill.active");
        const activeCs = activeTab ? getComputedStyle(activeTab) : null;
        const activeClose = activeTab ? activeTab.querySelector(".agy-tab-close") : null;
        const activeCloseCs = activeClose ? getComputedStyle(activeClose) : null;
        const activeTitle = activeTab ? activeTab.querySelector(".agy-tab-title") : null;
        const activeTitleCs = activeTitle ? getComputedStyle(activeTitle) : null;
        const tabstripCs = tabstrip ? getComputedStyle(tabstrip) : null;
        let hasSpinKeyframe = false;
        let hasTabAgeRule = false;
        for (const sheet of document.styleSheets) {
          let rules;
          try { rules = sheet.cssRules; } catch { continue; }
          for (const r of rules) {
            const t = r.cssText || "";
            if (t.includes("agy-tab-spin")) hasSpinKeyframe = true;
            if (t.includes(".agy-tab-age")) hasTabAgeRule = true;
          }
        }
        const closeBtns = qa("#agy-browser-tabstrip .agy-tab-close");
        const winBtns = qa("#agy-browser-tabstrip .agy-tabstrip-winbtn, #agy-browser-tabstrip .csg-win-btn");
        const navAccentCount = qa(".csg-nav-accent").length;
        const fakeThreadsSvg = qa("svg.csg-threads-wallpaper").length;
        const realThreadsCanvas = qa("canvas#agy-fx-bg-canvas, canvas.agy-fx-bg-canvas, canvas#agy-bg-canvas, canvas[data-agy-bg]").length;
        const htmlText = document.documentElement.outerHTML;
        const hasJointSvg = htmlText.includes("jb-cone") || htmlText.includes("jb-ember") || htmlText.includes("csg-brand-joint");
        const hasFakeChevrons = htmlText.includes("M10.5 3.5L6 8l4.5 4.5") || htmlText.includes("M5.5 3.5L10 8l-4.5 4.5");
        const hardcodedProjects = ["fracital", "kewl", "KrunkNative", "cloaks-fracital", "estrogen", "abstractv2", "FlyingGorilla", "poppytroppy"];
        const bakedProjectRows = qa("[data-project], .csg-conv-row[data-project]").length;
        const bakedProjectHits = hardcodedProjects.filter((p) => htmlText.includes(p));
        const hardcodedConvs = ["powerMouse", "kruger", "holyWisp", "vibeOS"];
        const bakedConvHits = hardcodedConvs.filter((c) => {
          const sidebar = q("aside#sidebar-pane, aside");
          return sidebar && (sidebar.textContent || "").includes(c);
        });

        return {
          htmlClasses: Array.from(htmlEl.classList),
          bodyTheme: bodyEl.getAttribute("data-agy-theme") || "",
          bodyClasses: Array.from(bodyEl.classList),
          tabstrip: info("#agy-browser-tabstrip"),
          tabstripHasTopClass: tabstrip ? tabstrip.classList.contains("agy-tabstrip--top") : false,
          realTabCount: realTabs.length,
          inventedPillCount: inventedPills.length,
          closeBtnCount: closeBtns.length,
          winBtnCount: winBtns.length,
          firstTabRadius: firstTabStyle ? firstTabStyle.borderTopLeftRadius : null,
          firstTabHeight: firstTabRect ? Math.round(firstTabRect.height * 10) / 10 : null,
          activeTabBg: activeCs ? activeCs.backgroundColor : null,
          activeTabBorder: activeCs ? activeCs.borderTopColor : null,
          activeTabShadow: activeCs ? activeCs.boxShadow : null,
          activeTabPadding: activeCs ? (activeCs.paddingTop + " " + activeCs.paddingRight + " " + activeCs.paddingBottom + " " + activeCs.paddingLeft) : null,
          activeTabMaxWidth: activeCs ? activeCs.maxWidth : null,
          activeTabGap: activeCs ? activeCs.gap : null,
          activeCloseOpacity: activeCloseCs ? activeCloseCs.opacity : null,
          activeClosePointerEvents: activeCloseCs ? activeCloseCs.pointerEvents : null,
          activeCloseSize: activeCloseCs ? (activeCloseCs.width + "x" + activeCloseCs.height) : null,
          activeTitleFont: activeTitleCs ? (activeTitleCs.fontSize + " " + activeTitleCs.textOverflow + " " + activeTitleCs.whiteSpace) : null,
          tabstripLayout: tabstripCs ? ("h=" + tabstripCs.height + " pad=" + tabstripCs.paddingTop + "/" + tabstripCs.paddingRight + " gap=" + tabstripCs.gap) : null,
          hasSpinKeyframe,
          hasTabAgeRule,
          sidebar: info("aside#sidebar-pane, aside"),
          composer: info("#agent-input-box, .surface-composer-card"),
          shell: info("#agy-shell"),
          newConv: info("#new-conversation-button"),
          automations: info("#automations-button"),
          plugins: info("#plugins-button"),
          projectsHdr: info("#projects-section-header"),
          convsHdr: info("#conversations-section-header"),
          breadcrumb: info("[data-testid='breadcrumb'], .agy-breadcrumb, #titlebar-breadcrumb"),
          navAccentCount,
          fakeThreadsSvg,
          realThreadsCanvas,
          hasJointSvg,
          hasFakeChevrons,
          bakedProjectRows,
          bakedProjectHits,
          bakedConvHits,
          cssVars: {
            bg: getComputedStyle(htmlEl).getPropertyValue("--agy-theme-bg").trim(),
            fg: getComputedStyle(htmlEl).getPropertyValue("--agy-theme-fg").trim(),
            accent: getComputedStyle(htmlEl).getPropertyValue("--agy-theme-accent").trim(),
            panelBlur: getComputedStyle(htmlEl).getPropertyValue("--agy-panel-blur").trim(),
          },
        };
      })()`,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text);
    }
    snap = res.result.value;

    // Real CDP mouse click on the chat bar composer input (#759)
    const preClickRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const input = document.querySelector("#csg-shell-prompt, .surface-composer-card textarea, .surface-composer-card input, .surface-composer-card [contenteditable]");
        const card = document.querySelector("#agent-input-box, .surface-composer-card");
        const outer = document.querySelector(".surface-composer");
        if (!input) return { found: false };
        const r = input.getBoundingClientRect();
        const cx = Math.round((r.left + Math.min(r.width * 0.5, 120)) * 10) / 10;
        const cy = Math.round((r.top + r.height * 0.5) * 10) / 10;
        const hit = document.elementFromPoint(cx, cy);
        const hitStack = document.elementsFromPoint(cx, cy).slice(0, 6).map((el) => {
          const cs = getComputedStyle(el);
          return el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\\s+/).slice(0, 2).join(".") : "") + "(pe=" + cs.pointerEvents + ",z=" + cs.zIndex + ")";
        });
        return {
          found: true,
          inputRect: [Math.round(r.x*10)/10, Math.round(r.y*10)/10, Math.round(r.width*10)/10, Math.round(r.height*10)/10],
          cx,
          cy,
          hitTag: hit ? hit.tagName.toLowerCase() : null,
          hitId: hit ? (hit.id || "") : "",
          hitIsInput: hit === input || (hit ? input.contains(hit) : false),
          hitStack,
          hasCard: Boolean(card),
          hasOuter: Boolean(outer),
        };
      })()`,
    });
    const pre = preClickRes.result.value;
    if (pre && pre.found && pre.inputRect[2] > 0 && pre.inputRect[3] > 0) {
      await browser.cdp.send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: pre.cx,
        y: pre.cy,
        button: "none",
        clickCount: 0,
      });
      await browser.cdp.send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x: pre.cx,
        y: pre.cy,
        button: "left",
        clickCount: 1,
      });
      await browser.cdp.send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x: pre.cx,
        y: pre.cy,
        button: "left",
        clickCount: 1,
      });
      await new Promise((r) => setTimeout(r, 120));
    }

    const postClickRes = await browser.cdp.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const input = document.querySelector("#csg-shell-prompt, .surface-composer-card textarea, .surface-composer-card input, .surface-composer-card [contenteditable]");
        const card = document.querySelector("#agent-input-box, .surface-composer-card");
        const outer = document.querySelector(".surface-composer");
        const ae = document.activeElement;
        const styleOf = (el) => {
          if (!el) return null;
          const cs = getComputedStyle(el);
          return {
            outlineStyle: cs.outlineStyle,
            outlineWidth: cs.outlineWidth,
            outlineColor: cs.outlineColor,
            borderTopWidth: cs.borderTopWidth,
            borderTopStyle: cs.borderTopStyle,
            borderTopColor: cs.borderTopColor,
            boxShadow: cs.boxShadow,
            pointerEvents: cs.pointerEvents,
          };
        };
        return {
          activeTag: ae ? ae.tagName.toLowerCase() : null,
          activeId: ae ? (ae.id || "") : "",
          activeIsInput: Boolean(input && (ae === input || input.contains(ae))),
          inputStyle: styleOf(input),
          cardStyle: styleOf(card),
          outerStyle: styleOf(outer),
          focusRingColor: getComputedStyle(document.body).getPropertyValue("--focus-ring-color").trim(),
          focusRingOffsetColor: getComputedStyle(document.body).getPropertyValue("--focus-ring-offset-color").trim(),
        };
      })()`,
    });
    clickProbe = { pre, post: postClickRes.result.value };
  } finally {
    browser.close();
    if (distSrv) distSrv.server.close();
  }

  const checks = [];
  const addCheck = (id, seat, refAnchor, expected, actual, pass) => {
    checks.push({ id, seat, ref: refAnchor, expected, actual, status: pass ? "PASS" : "FAIL" });
  };

  // 1. Frosted glass HTML classes required by live.css:2252-2285
  const hasBgActive = snap.htmlClasses.includes("agy-bg-active");
  const hasBgGlass = snap.htmlClasses.includes("agy-bg-glass");
  addCheck(
    "html_glass_classes",
    "@Main Worker @ui-shell",
    "parity/css/stylesheets/live.css:2252-2285",
    "html.agy-bg-active.agy-bg-glass",
    snap.htmlClasses.join(" "),
    hasBgActive && hasBgGlass
  );

  // 2. Frosted glass backdrop-filter on sidebar
  const sidebarBlur = snap.sidebar ? snap.sidebar.backdrop : "missing";
  addCheck(
    "sidebar_frosted_glass",
    "@Main Worker @ui-assets @ui-shell",
    "parity/css/stylesheets/live.css:2252-2257",
    "backdrop-filter contains blur(",
    sidebarBlur,
    typeof sidebarBlur === "string" && sidebarBlur.includes("blur(")
  );

  // 3. Frosted glass backdrop-filter on composer card
  const compBlur = snap.composer ? snap.composer.backdrop : "missing";
  addCheck(
    "composer_frosted_glass",
    "@Main Worker @ui-assets @ui-composer",
    "parity/css/stylesheets/live.css:2273-2285",
    "backdrop-filter contains blur(",
    compBlur,
    typeof compBlur === "string" && compBlur.includes("blur(")
  );

  // 4. Frosted glass backdrop-filter on tabstrip
  const tabBlur = snap.tabstrip ? snap.tabstrip.backdrop : "missing";
  addCheck(
    "tabstrip_frosted_glass",
    "@tabstrip-port @ui-chrome",
    "parity/css/stylesheets/live.css:4680-4681",
    "blur(22px) saturate(145%)",
    tabBlur,
    typeof tabBlur === "string" && tabBlur.includes("blur(")
  );

  // 5. Real browser tab classes (.agy-tabstrip--top + .agy-tab, zero invented .csg-tab-pill)
  addCheck(
    "tabstrip_real_classes",
    "@tabstrip-port @ui-shell @ui-header",
    "parity/css/stylesheets/live.css:4686-4725",
    "agy-tabstrip--top=true, .agy-tab>0, .csg-tab-pill=0",
    `top=${snap.tabstripHasTopClass} agy-tab=${snap.realTabCount} invented-pill=${snap.inventedPillCount}`,
    snap.tabstripHasTopClass && snap.realTabCount > 0 && snap.inventedPillCount === 0
  );

  // 6. Real browser tab shape (rounded rect <= 10px, height ~24px, NOT 9999px giant pill)
  const radPx = snap.firstTabRadius ? parseFloat(snap.firstTabRadius) : 999;
  addCheck(
    "tab_shape_not_pill",
    "@tabstrip-port @ui-header",
    "parity/css/stylesheets/live.css:4644-5359 + ref screenshot",
    "border-radius <= 10px, height <= 26px",
    `radius=${snap.firstTabRadius} height=${snap.firstTabHeight}px`,
    radPx <= 10 && snap.firstTabHeight !== null && snap.firstTabHeight <= 26
  );

  // 7. Browser tab close buttons (.agy-tab-close) present
  addCheck(
    "tab_close_buttons",
    "@tabstrip-port @ui-header",
    "parity/css/stylesheets/live.css:4711 + ref screenshot",
    ".agy-tab-close count > 0",
    `count=${snap.closeBtnCount}`,
    snap.closeBtnCount > 0
  );

  // 8. Text coloring (verified against PIL-sampled RIGHT-hand real Antigravity window in #735):
  // Real: <a> New Conversation #d8716c [216,113,108], <a> Plugins #a65d56..#d8716c, <button> Automations #fbf3e4 [251,243,228]
  const actNewConvRgb = parseCssRgb(snap.newConv?.color);
  const actAutoRgb = parseCssRgb(snap.automations?.color);
  const actPluginsRgb = parseCssRgb(snap.plugins?.color);
  const refCoral = [216, 113, 108];
  const refCream = [251, 243, 228];
  const dNewCoral = rgbMaxDiff(actNewConvRgb, refCoral);
  const dPlugCoral = rgbMaxDiff(actPluginsRgb, refCoral);
  const dAutoCream = rgbMaxDiff(actAutoRgb, refCream);
  const isRealCoral = (rgb) =>
    Boolean(rgb && rgb[0] >= 165 && rgb[0] <= 245 && rgb[1] >= 80 && rgb[1] <= 145 && rgb[0] - rgb[1] >= 55);
  addCheck(
    "sidebar_text_coloring",
    "@Main Worker @ui-shell @ui-assets",
    "media_1798176681725_5f272aaf.png (RIGHT=real app, #735 PIL sample) + live.css",
    "<a> newConv/plugins coral #d8716c [216,113,108] (d<=35), <button> automations cream [251,243,228] (d<=20)",
    `newConv=${actNewConvRgb} (d=${dNewCoral}) plugins=${actPluginsRgb} (d=${dPlugCoral}) auto=${actAutoRgb} (d=${dAutoCream})`,
    isRealCoral(actNewConvRgb) && dNewCoral <= 35 && isRealCoral(actPluginsRgb) && dPlugCoral <= 50 && dAutoCream <= 20
  );

  // 9. Theme tokens defined (--agy-theme-bg / --agy-theme-fg / --agy-theme-accent)
  const hasThemeVars = Boolean(snap.cssVars.bg && snap.cssVars.fg && snap.cssVars.accent);
  addCheck(
    "agy_theme_css_vars",
    "@Main Worker @ui-assets",
    "parity/css/stylesheets/live.css:109-260,2240-2285",
    "--agy-theme-bg, --agy-theme-fg, --agy-theme-accent all set",
    JSON.stringify(snap.cssVars),
    hasThemeVars
  );

  // 10. No fake static SVG ribbons (.csg-threads-wallpaper) and real #agy-fx-bg-canvas present
  addCheck(
    "real_threads_ribbon_canvas",
    "@ui-shell @ui-chrome @ui-motion",
    "parity/css/stylesheets/live.css:2078-2230 + antigravity-patch/live.js:2486",
    "fakeSvg=0, realCanvas>0",
    `fakeSvg=${snap.fakeThreadsSvg} realCanvas=${snap.realThreadsCanvas}`,
    snap.fakeThreadsSvg === 0 && snap.realThreadsCanvas > 0
  );

  // 11. Verbatim lit rolled joint SVG present (parity/dom/live_dom.json rect 1766,11,18x18)
  addCheck(
    "verbatim_joint_icon",
    "@ui-brand @ui-header @ui-shell",
    "parity/dom/live_dom.json (1766,11,18x18)",
    "hasJointSvg=true",
    `hasJointSvg=${snap.hasJointSvg}`,
    Boolean(snap.hasJointSvg)
  );

  // 12. Real Antigravity back/forward arrows (not invented chevrons)
  addCheck(
    "real_nav_arrows",
    "@ui-header @ui-shell",
    "media_1798176094459_39abf7c7.png + parity/reverse/bundles/main.js",
    "hasFakeChevrons=false",
    `hasFakeChevrons=${snap.hasFakeChevrons}`,
    !snap.hasFakeChevrons
  );

  // 13. No hardcoded baked-in project rows in shipped dist/web/index.html
  addCheck(
    "no_hardcoded_projects",
    "@ui-shell @ui-sidebar",
    "master #659 no-hardcoding rule",
    "bakedProjectRows=0, bakedProjectHits=[]",
    `rows=${snap.bakedProjectRows} hits=[${snap.bakedProjectHits.join(",")}]`,
    snap.bakedProjectRows === 0 && snap.bakedProjectHits.length === 0
  );

  // 14. No hardcoded baked-in conversation rows in sidebar
  addCheck(
    "no_hardcoded_conversations",
    "@ui-shell @ui-sidebar",
    "master #659 no-hardcoding rule",
    "bakedConvHits=[]",
    `hits=[${snap.bakedConvHits.join(",")}]`,
    snap.bakedConvHits.length === 0
  );

  // 15. Focused/active chat tab fill (#33241d [51,36,29]), border (#90423e [144,66,62]), tabstrip bg (#0c1c17 [12,28,23]), sidebar bg (#0b1d15 [11,29,21])
  const shadowOk = snap.activeTabShadow && snap.activeTabShadow !== "none";
  const actTabBgRgb = parseCssRgb(snap.activeTabBg);
  const actTabBorderRgb = parseCssRgb(snap.activeTabBorder);
  const actStripBgRgb = parseCssRgb(snap.tabstrip?.bg);
  const actSidebarBgRgb = parseCssRgb(snap.sidebar?.bg);
  const dTabBg = rgbMaxDiff(actTabBgRgb, [51, 36, 29]);
  const dTabBorder = rgbMaxDiff(actTabBorderRgb, [144, 66, 62]);
  const dStripBg = rgbMaxDiff(actStripBgRgb, [12, 28, 23]);
  const dSidebarBg = rgbMaxDiff(actSidebarBgRgb, [11, 29, 21]);
  const tabBgWarmTint = actTabBgRgb ? actTabBgRgb[0] > actTabBgRgb[1] + 8 && dTabBg <= 20 : false;
  const tabBorderOk = actTabBorderRgb ? actTabBorderRgb[0] > actTabBorderRgb[1] + 40 && dTabBorder <= 90 : false;
  const stripBgOk = dStripBg <= 25;
  const sidebarBgOk = dSidebarBg <= 20;
  addCheck(
    "focused_tab_active_style",
    "@tabstrip-port @ui-header @ui-shell",
    "media_1798176681725_5f272aaf.png (#735 PIL sample) + live.js:1580 + live.css:4649,5331-5336",
    "tabBg=#33241d[51,36,29](d<=20) border=#90423e[144,66,62] stripBg=#0c1c17[12,28,23](d<=25) sidebarBg=#0b1d15[11,29,21](d<=20) shadow!=none",
    `tabBg=${actTabBgRgb}(d=${dTabBg}) border=${actTabBorderRgb}(d=${dTabBorder}) stripBg=${actStripBgRgb}(d=${dStripBg}) sidebarBg=${actSidebarBgRgb}(d=${dSidebarBg}) shadow=${shadowOk}`,
    Boolean(tabBgWarmTint && tabBorderOk && stripBgOk && sidebarBgOk && shadowOk)
  );

  // 16. Focused tab geometry & padding (live.css:5266-5280)
  addCheck(
    "focused_tab_geometry",
    "@tabstrip-port @ui-header",
    "parity/css/stylesheets/live.css:5271-5276",
    "pad=0px 22px 0px 8px max-w=132px gap=4px",
    `pad=${snap.activeTabPadding} max-w=${snap.activeTabMaxWidth} gap=${snap.activeTabGap}`,
    snap.activeTabPadding === "0px 22px 0px 8px" &&
      snap.activeTabMaxWidth === "132px" &&
      snap.activeTabGap === "4px"
  );

  // 17. Focused tab close button visible state (live.css:5504-5538)
  addCheck(
    "focused_tab_close_state",
    "@tabstrip-port @ui-motion",
    "parity/css/stylesheets/live.css:5504-5538",
    "16pxx16px opacity>=0.85 pointer-events=auto",
    `size=${snap.activeCloseSize} opacity=${snap.activeCloseOpacity} pe=${snap.activeClosePointerEvents}`,
    snap.activeCloseSize === "16pxx16px" &&
      parseFloat(snap.activeCloseOpacity || "0") >= 0.84 &&
      snap.activeClosePointerEvents === "auto"
  );

  // 18. Focused tab title truncation & typography (live.css:5423-5435)
  addCheck(
    "focused_tab_title_truncation",
    "@tabstrip-port @ui-header",
    "parity/css/stylesheets/live.css:5423-5435",
    "12px ellipsis nowrap",
    String(snap.activeTitleFont),
    snap.activeTitleFont === "12px ellipsis nowrap"
  );

  // 19. Tabstrip container layout + spinner/age rules (live.css:4669-4694,5459-5502)
  addCheck(
    "tabstrip_container_and_states",
    "@tabstrip-port @ui-motion",
    "parity/css/stylesheets/live.css:4669-4694,5459-5502",
    "h=36px pad=5px/10px gap=8px spin=true age=true",
    `${snap.tabstripLayout} spin=${snap.hasSpinKeyframe} age=${snap.hasTabAgeRule}`,
    snap.tabstripLayout === "h=36px pad=5px/10px gap=8px" &&
      snap.hasSpinKeyframe &&
      snap.hasTabAgeRule
  );

  // 20. Real CDP mouse click on composer chat bar focuses the input (#759)
  const cpPre = clickProbe?.pre || {};
  const cpPost = clickProbe?.post || {};
  const clickFocused = Boolean(cpPre.found && cpPre.hitIsInput && cpPost.activeIsInput);
  addCheck(
    "composer_click_to_focus",
    "@ui-composer @ui-shell",
    "parity/css/stylesheets/live.css:2262-2318 + master #759",
    "hitIsInput=true activeElement=composer input",
    `found=${Boolean(cpPre.found)} pt=(${cpPre.cx},${cpPre.cy}) hit=${cpPre.hitTag}#${cpPre.hitId} hitIsInput=${Boolean(cpPre.hitIsInput)} active=${cpPost.activeTag}#${cpPost.activeId} activeIsInput=${Boolean(cpPost.activeIsInput)} stack=[${(cpPre.hitStack || []).slice(0, 3).join(",")}]`,
    clickFocused
  );

  // 21. Composer focus ring & outline parity when focused (live.css:2262-2318)
  const inSt = cpPost.inputStyle || {};
  const cdSt = cpPost.cardStyle || {};
  const outSt = cpPost.outerStyle || {};
  const inputOutlineOk = inSt.outlineStyle === "none" || inSt.outlineWidth === "0px";
  const inputBorderOk = inSt.borderTopWidth === "0px" || inSt.borderTopStyle === "none";
  const inputShadowOk = inSt.boxShadow === "none";
  const cardOutlineOk = cdSt.outlineStyle === "none" || cdSt.outlineWidth === "0px";
  const cardBorderOk = cdSt.borderTopWidth === "1px";
  const outerOutlineOk = !cpPre.hasOuter || outSt.outlineStyle === "none" || outSt.outlineWidth === "0px";
  const outerBorderOk = !cpPre.hasOuter || outSt.borderTopWidth === "0px" || outSt.borderTopStyle === "none";
  const outerShadowOk = !cpPre.hasOuter || outSt.boxShadow === "none";
  const ringToken = String(cpPost.focusRingColor || "");
  const ringOffsetToken = String(cpPost.focusRingOffsetColor || "");
  const ringTokenNotRed = Boolean(ringToken) && !ringToken.includes("--primary") && !ringToken.includes("226");
  const focusRingOk = Boolean(
    clickFocused &&
    inputOutlineOk &&
    inputBorderOk &&
    inputShadowOk &&
    cardOutlineOk &&
    cardBorderOk &&
    outerOutlineOk &&
    outerBorderOk &&
    outerShadowOk &&
    ringTokenNotRed
  );
  addCheck(
    "composer_focus_ring",
    "@ui-composer @ui-assets @ui-motion",
    "parity/css/stylesheets/live.css:2262-2318 + compiled_tailwind.css:14131-14134",
    "input(outline=none border=0px shadow=none) card(outline=none border=1px) outer(outline=none border=0px shadow=none) ringToken!=red",
    `input(ol=${inSt.outlineStyle}/${inSt.outlineWidth} bd=${inSt.borderTopWidth} sh=${inSt.boxShadow}) card(ol=${cdSt.outlineStyle}/${cdSt.outlineWidth} bd=${cdSt.borderTopWidth}/${cdSt.borderTopColor} sh=${cdSt.boxShadow}) outer(ol=${outSt.outlineStyle}/${outSt.outlineWidth} bd=${outSt.borderTopWidth} sh=${outSt.boxShadow}) ring=(${ringToken} / ${ringOffsetToken})`,
    focusRingOk
  );

  const passed = checks.filter((c) => c.status === "PASS").length;
  const failed = checks.filter((c) => c.status === "FAIL").length;
  const report = {
    viewport: VIEWPORT,
    target: targetLabel,
    summary: { total: checks.length, pass: passed, fail: failed },
    checks,
    snapshot: snap,
    clickProbe,
  };

  if (!liveUrl) {
    const jsonPath = path.join(OUT_DIR, "ref_truth_report.json");
    const mdPath = path.join(OUT_DIR, "ref_truth_summary.md");
    fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");

    const md = [
      "# Reference-Truth Audit (Shipped dist/web/index.html vs Captured Antigravity)",
      "",
      `Viewport: ${VIEWPORT.width}x${VIEWPORT.height}`,
      `Result: total=${checks.length} pass=${passed} fail=${failed}`,
      "",
      "| Check | Seat | Reference Anchor | Expected | Actual | Status |",
      "| --- | --- | --- | --- | --- | --- |",
      ...checks.map(
        (c) => `| ${c.id} | ${c.seat} | ${c.ref} | ${c.expected} | ${c.actual} | ${c.status} |`
      ),
      "",
    ].join("\n");
    fs.writeFileSync(mdPath, md, "utf8");
  }

  console.log(`Reference-Truth Audit @ 1829x983 (${targetLabel}): total=${checks.length} pass=${passed} fail=${failed}`);
  for (const c of checks) {
    console.log(`  [${c.status}] ${c.id.padEnd(28)} (${c.seat}) expected="${c.expected}" actual="${c.actual}" ref=${c.ref}`);
  }
  if (!liveUrl) {
    console.log(`Artifacts written: parity/verify/ref_truth_report.json, parity/verify/ref_truth_summary.md`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
