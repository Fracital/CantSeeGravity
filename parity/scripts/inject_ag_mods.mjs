/**
 * Shared helper to inject real Antigravity mods & themes from
 * `/home/dev/.local/share/antigravity-patch/` into a headless CDP page
 * (`http://127.0.0.1:36279`) with safe browser-context shims for Electron IPC.
 *
 * Used by both `parity/scripts/side_by_side_review.mjs` and
 * `parity/scripts/dump_live_ag_dom.mjs`. Zero npm dependencies.
 */
import fs from "node:fs";
import path from "node:path";

export const AGY_PATCH_DIR = "/home/dev/.local/share/antigravity-patch";

const MOD_JS_FILES = [
  "domBus.js",
  "themePresets.js",
  "backgrounds.js",
  "tabStrip.js",
];

const SHIM_SCRIPT = `(() => {
  if (window.__csgAgyModShimInstalled) return true;
  window.__csgAgyModShimInstalled = true;

  /* Apply Christmas + Threads + Frosted Glass + Top Tabbar root attributes */
  const html = document.documentElement;
  for (const cls of ["dark", "agy-bg-active", "agy-bg-glass", "agy-custom-theme-active"]) {
    html.classList.add(cls);
  }
  html.setAttribute("data-agy-wallpaper", "threads");
  html.setAttribute("data-agy-browser-tabs", "top");
  html.setAttribute("data-agy-tabbar-enabled", "1");
  html.setAttribute("data-agy-tabbar-pos", "top");

  /* Seed theme/wallpaper/tabstrip preferences in localStorage if absent */
  try {
    if (!localStorage.getItem("agy.themePreset")) localStorage.setItem("agy.themePreset", "christmas");
    if (!localStorage.getItem("agy.wallpaper")) localStorage.setItem("agy.wallpaper", "threads");
    if (!localStorage.getItem("agy.tabbar.enabled")) localStorage.setItem("agy.tabbar.enabled", "1");
    if (!localStorage.getItem("agy.tabbar.pos")) localStorage.setItem("agy.tabbar.pos", "top");
  } catch { /* ignore */ }

  /* Safe no-op Electron IPC shims so preload-expecting mods never throw in browser mode */
  const noopAsync = async () => ({ ok: true });
  const ipcStub = {
    invoke: async (ch) => {
      if (/account|identity|profile/i.test(String(ch))) {
        return { ok: true, displayName: "Darcy Reed", plan: "Ultra", email: "tickletickets@outlook.com", accounts: [] };
      }
      if (/usage|quota/i.test(String(ch))) {
        return { ok: true, quotas: [] };
      }
      if (/multimonitor/i.test(String(ch))) {
        return { ok: true, config: { enabled: false, workflowMode: "active-vs-inactive" } };
      }
      return { ok: true };
    },
    send: () => {},
    on: () => () => {},
    once: () => {},
    off: () => {},
    removeListener: () => {},
  };
  if (!window.electron) {
    window.electron = {
      ipcRenderer: ipcStub,
      platform: "linux",
      isMac: false,
      isLinux: true,
      isWindows: false,
      getAppVersion: () => "2.43.1",
      openExternal: () => {},
    };
  }
  if (!window.antigravity && !window.agyBridge) {
    window.agyBridge = {
      invoke: ipcStub.invoke,
      send: ipcStub.send,
      on: ipcStub.on,
      getIdentity: async () => ({ displayName: "Darcy Reed", plan: "Ultra" }),
      getAccounts: async () => [],
      getUsage: async () => ({ ok: true, quotas: [] }),
    };
  }
  if (!window.require) {
    window.require = (mod) => {
      if (mod === "electron") return { ipcRenderer: ipcStub, shell: { openExternal: () => {} } };
      return {};
    };
  }
  if (!window.process) {
    window.process = { platform: "linux", env: {}, versions: { electron: "35.0.0" } };
  }
  return true;
})();`;

export async function injectAntigravityMods(cdp, opts = {}) {
  const patchDir = opts.patchDir || AGY_PATCH_DIR;
  const includeJs = opts.includeJs !== false;
  const results = {
    cssInjected: false,
    shimInstalled: false,
    mods: [],
  };

  /* 1. Inject live.css first */
  const cssPath = path.join(patchDir, "live.css");
  if (fs.existsSync(cssPath)) {
    const css = fs.readFileSync(cssPath, "utf8");
    await cdp.evalJson(`
      if (!document.getElementById("csg-agy-patch-live-css")) {
        const st = document.createElement("style");
        st.id = "csg-agy-patch-live-css";
        st.textContent = ${JSON.stringify(css)};
        document.head.appendChild(st);
      }
      return true;
    `);
    results.cssInjected = true;
  }

  /* 2. Install root attributes + safe Electron IPC shims */
  await cdp.send("Runtime.evaluate", {
    expression: SHIM_SCRIPT,
    awaitPromise: false,
    returnByValue: true,
  });
  results.shimInstalled = true;

  if (!includeJs) return results;

  /* 3. Inject each mod JS inside a try/catch wrapper and report status/errors */
  for (const fname of MOD_JS_FILES) {
    const fp = path.join(patchDir, fname);
    if (!fs.existsSync(fp)) {
      results.mods.push({ file: fname, ok: false, skipped: true, error: "not_found" });
      continue;
    }
    const src = fs.readFileSync(fp, "utf8");
    /* Wrap in IIFE + try/catch so one mod cannot crash the page or block others */
    const wrapped = `(() => {
      try {
        ${src}
        return { ok: true };
      } catch (err) {
        return { ok: false, error: err && err.message ? String(err.message) : String(err) };
      }
    })()`;
    try {
      const ev = await Promise.race([
        cdp.send("Runtime.evaluate", {
          expression: wrapped,
          awaitPromise: false,
          returnByValue: true,
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error("mod_eval_timeout_5000ms")), 5000)),
      ]);
      if (ev && ev.exceptionDetails) {
        results.mods.push({
          file: fname,
          ok: false,
          error: ev.exceptionDetails.text || "exception",
        });
      } else {
        const val = ev && ev.result && ev.result.value ? ev.result.value : { ok: true };
        results.mods.push({ file: fname, ...val });
      }
    } catch (err) {
      results.mods.push({
        file: fname,
        ok: false,
        error: err && err.message ? String(err.message) : String(err),
      });
    }
  }

  /* 4. Activate Christmas theme CSS via window.__agyThemePresets.buildThemeCss() and re-assert root attributes */
  await cdp.evalJson(`
    const html = document.documentElement;
    for (const cls of ["dark", "agy-bg-active", "agy-bg-glass", "agy-custom-theme-active"]) {
      html.classList.add(cls);
    }
    html.setAttribute("data-agy-theme", "christmas");
    html.setAttribute("data-agy-wallpaper", "threads");
    html.setAttribute("data-agy-browser-tabs", "top");
    html.setAttribute("data-agy-tabbar-enabled", "1");
    html.setAttribute("data-agy-tabbar-pos", "top");

    let christmasApplied = false;
    try {
      const api = window.__agyThemePresets;
      if (api && typeof api.resolveThemeTokens === "function" && typeof api.buildThemeCss === "function") {
        const tokens = api.resolveThemeTokens("christmas");
        const themeCss = api.buildThemeCss(tokens, { glass: true });
        if (themeCss) {
          let st = document.getElementById("csg-agy-christmas-theme-css");
          if (!st) {
            st = document.createElement("style");
            st.id = "csg-agy-christmas-theme-css";
            document.head.appendChild(st);
          }
          st.textContent = themeCss;
          christmasApplied = true;
        }
      }
    } catch { /* fallback below */ }

    if (!christmasApplied) {
      let st = document.getElementById("csg-agy-christmas-theme-css");
      if (!st) {
        st = document.createElement("style");
        st.id = "csg-agy-christmas-theme-css";
        document.head.appendChild(st);
      }
      st.textContent = ":root, html.agy-custom-theme-active { --background: #0c1f17; --foreground: #fbf3e4; --primary: #e23a3a; --accent: #e23a3a; --agy-theme-fg: #fbf3e4; --agy-theme-bg: #0c1f17; --agy-theme-accent: #e23a3a; }";
      christmasApplied = true;
    }

    const fg = getComputedStyle(html).getPropertyValue("--foreground").trim();
    return {
      htmlClass: html.className,
      christmasApplied,
      foreground: fg,
      hasTabstrip: Boolean(document.getElementById("agy-browser-tabstrip")),
      hasBgHost: Boolean(document.getElementById("agy-fx-bg-host")),
      hasProfileBar: Boolean(document.getElementById("agy-sidebar-profile-bar")),
    };
  `).then((domState) => {
    results.domState = domState;
  }).catch(() => {});

  return results;
}
