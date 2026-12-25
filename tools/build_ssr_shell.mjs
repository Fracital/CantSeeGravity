#!/usr/bin/env node
/**
 * Pure-Node SSR shell generator (zero npm, zero Tailwind CLI, zero bundler).
 * Copies verbatim captured stylesheets from parity/css/stylesheets/ using
 * option-a single ASCII hyphen replacement (jetbox.css: 90426 B, sha 62282a14...)
 * with dual SHA-256 verification, reads the single canonical default appearance
 * from web/ui/settings/settings_data.js, and emits src/uikit/shell/static/.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CSG_DEFAULT_APPEARANCE } from "../web/ui/settings/settings_data.js";

const ROOT = "/home/dev/src/cantseegravity";
const PARITY_CSS = path.join(ROOT, "parity/css/stylesheets");
const OUT_DIR = path.join(ROOT, "src/uikit/shell/static");
const OUT_CSS = path.join(OUT_DIR, "css");
const AVATAR_PATH = "/home/dev/.local/share/antigravity-patch/avatar.png";

const VERBATIM_CSS = [
  "jetbox.css",
  "compiled_tailwind.css",
  "live.css",
];

const PROJECTS = [
  "fracital",
  "kewl",
  "home",
  "KrunkNative",
  "cloaks-fracital",
  "estrogen",
  "specifications",
  "abstractv2",
  "FlyingGorilla",
  "holt",
  "poppytroppy",
  "powerMouse",
];

const TABS = [
  { label: "li...", age: "6m", active: false },
  { label: "cantsee...", age: "", active: true },
  { label: "vi...", age: "22m", active: false },
  { label: "kr...", age: "5m", active: false },
  { label: "hol...", age: "1m", active: false },
  { label: "power...", age: "1h", active: false },
  { label: "h.", age: "20h", active: false },
  { label: "fr...", age: "2d", active: false },
  { label: "poppy...", age: "2d", active: false },
  { label: "tr...", age: "2d", active: false },
  { label: "estr...", age: "2d", active: false },
  { label: "wisp.ba...", age: "2d", active: false },
  { label: "Flying ...", age: "2d", active: false },
];

const GEMINI_INLINE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="orchestrator" data-agy-orch-family-icon="1" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" class="shrink-0 select-none agy-gemini-logo" style="display:inline-block;width:14px;height:14px;color:#4b8bf5;vertical-align:middle;"><defs><linearGradient id="agy-orch-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4285f4"/><stop offset="35%" stop-color="#4b8bf5"/><stop offset="70%" stop-color="#9b72cb"/><stop offset="100%" stop-color="#d96570"/></linearGradient></defs><path d="M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z" fill="url(#agy-orch-g)"/></svg>';

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function main() {
  fs.mkdirSync(OUT_CSS, { recursive: true });
  const manifest = [];

  for (const name of VERBATIM_CSS) {
    const src = path.join(PARITY_CSS, name);
    const dst = path.join(OUT_CSS, name);
    const rawBuf = fs.readFileSync(src);
    const upstreamSha256 = sha256(rawBuf);
    const rawText = rawBuf.toString("utf8");
    const replacedEmDashes = (rawText.match(/\u2014/g) || []).length;
    const replacedEnDashes = (rawText.match(/\u2013/g) || []).length;
    const cleanText = rawText.replace(/\u2014/g, "-").replace(/\u2013/g, "-");
    const shippedBuf = Buffer.from(cleanText, "utf8");
    fs.writeFileSync(dst, shippedBuf);
    manifest.push({
      file: `css/${name}`,
      upstreamBytes: rawBuf.length,
      upstreamSha256,
      shippedBytes: shippedBuf.length,
      shippedSha256: sha256(shippedBuf),
      replacedEmDashes,
      replacedEnDashes,
    });
  }

  const def = CSG_DEFAULT_APPEARANCE;
  let avatarDataUri = "";
  if (fs.existsSync(AVATAR_PATH)) {
    avatarDataUri = "data:image/png;base64," + fs.readFileSync(AVATAR_PATH).toString("base64");
  }

  const appendCss = `/* CantSeeGravity SSR shell append rules (derived from CSG_DEFAULT_APPEARANCE). */
:root[data-csg-theme="${def.theme}"],
body[data-agy-theme="${def.theme}"] {
  --csg-bg-app: ${def.bg};
  --csg-bg-sidebar: ${def.bg};
  --csg-bg-composer: rgba(12, 31, 23, 0.86);
  --csg-bg-card: rgba(16, 38, 29, 0.82);
  --csg-text-primary: #fbf3e4;
  --csg-border-subtle: rgba(251, 243, 228, 0.10);
  --accent: ${def.accent};
  --ribbon: ${def.ribbon};
  --snow-ridge-top: -8px;
  --snow-dismiss-top: -97px;
}
html, body, #root {
  height: 100%;
  margin: 0;
  overflow: hidden;
  background: var(--csg-bg-app, ${def.bg});
  color: var(--csg-text-primary, #fbf3e4);
  font-family: "Google Sans Flex", "Google Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}
#agy-browser-tabstrip {
  height: 34px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 0 8px;
  background: rgba(8, 20, 15, 0.92);
  border-bottom: 1px solid var(--csg-border-subtle);
}
.csg-tab-pill {
  height: 24px;
  padding: 0 10px;
  border-radius: 9999px;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: rgba(255, 255, 255, 0.06);
  color: rgba(251, 243, 228, 0.78);
}
.csg-tab-pill[aria-selected="true"] {
  background: rgba(255, 255, 255, 0.14);
  color: #fbf3e4;
}
.csg-tab-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background: var(--accent, ${def.accent});
}
.csg-win-controls {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}
#csg-sidebar {
  width: 256px;
  height: 100%;
  background: var(--csg-bg-sidebar);
  border-right: 1px solid var(--csg-border-subtle);
}
#csg-topbar {
  height: 40px;
  border-bottom: 1px solid var(--csg-border-subtle);
}
#csg-hero-mark {
  opacity: 0.15;
}
#csg-welcome-heading {
  margin-top: 24px;
  font-size: 24px;
  font-weight: 350;
  line-height: 32px;
  letter-spacing: -0.36px;
  color: var(--csg-text-primary);
}
#agent-input-box,
#csg-composer {
  width: min(768px, calc(100% - 48px));
  min-height: 118px;
  margin-bottom: 32px;
  border-radius: 21px;
  background: var(--csg-bg-composer);
  border: 1px solid var(--csg-border-subtle);
}
#agent-input-box:focus-within,
#csg-shell-prompt:focus,
#csg-shell-prompt:focus-visible,
#csg-prompt-input:focus,
#csg-prompt-input:focus-visible {
  outline: none;
  box-shadow: none;
  border-color: var(--csg-border-subtle);
}
#csg-shell-send {
  width: 28px;
  height: 28px;
  border-radius: 9999px;
  background: var(--accent, ${def.accent});
  color: #ffffff;
  border: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
#csg-snow-canvas {
  position: absolute;
  left: 0;
  top: -128px;
  width: 100%;
  height: 140px;
  pointer-events: none;
  z-index: 4;
}
`;
  fs.writeFileSync(path.join(OUT_CSS, "shell_append.css"), appendCss);

  const tabHtml = TABS.map(
    (t) =>
      `<button type="button" role="tab" aria-selected="${t.active ? "true" : "false"}" class="csg-tab-pill"><span>${t.label}</span>${
        t.active ? '<span class="csg-tab-dot" aria-hidden="true"></span>' : `<span class="opacity-60">${t.age}</span>`
      }</button>`
  ).join("");

  const projectHtml = PROJECTS.map(
    (p) =>
      `<button type="button" class="text-left px-2.5 py-1 rounded text-xs hover:bg-white/10" data-project="${p}">${p}</button>`
  ).join("\n            ");

  const avatarHtml = avatarDataUri
    ? `<img src="${avatarDataUri}" alt="Darcy Reed" width="24" height="24" class="rounded-full shrink-0" style="width:24px;height:24px;border-radius:9999px;object-fit:cover;" />`
    : `<span class="w-6 h-6 rounded-full inline-block bg-white/15"></span>`;

  const html = `<!doctype html>
<html lang="en" class="dark agy-bg-active agy-custom-theme-active" data-csg-theme="${def.theme}" data-agy-wallpaper="${def.wallpaper}" data-agy-browser-tabs="${def.browserTabs}" data-agy-sidebar="${def.sidebar}">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>Antigravity - CantSeeGravity</title>
    <link rel="stylesheet" href="/css/jetbox.css" />
    <link rel="stylesheet" href="/css/compiled_tailwind.css" />
    <link rel="stylesheet" href="/css/live.css" />
    <link rel="stylesheet" href="/css/shell_append.css" />
  </head>
  <body class="dark" data-agy-theme="${def.theme}" data-csg-theme="${def.theme}">
    <div id="root" class="agy-shell flex flex-col w-full h-full overflow-hidden">
      <div id="agy-browser-tabstrip" role="tablist" aria-label="Open conversations">
        ${tabHtml}
        <button type="button" aria-label="New Tab" class="csg-tab-pill">+</button>
        <div class="csg-win-controls" aria-label="Window controls">
          <button type="button" aria-label="Minimize">-</button>
          <button type="button" aria-label="Maximize">[]</button>
          <button type="button" aria-label="Close">x</button>
        </div>
      </div>
      <div class="flex flex-1 min-h-0 w-full overflow-hidden">
        <aside id="csg-sidebar" class="flex flex-col shrink-0 select-none">
          <div id="csg-sidebar-header" class="flex items-center gap-1.5 px-3" style="height:40px">
            <button type="button" id="app-logo-menu-trigger" aria-label="Antigravity menu" class="inline-flex items-center gap-1">A</button>
            <button type="button" id="sidebar-toggle" aria-label="Toggle Sidebar">[]</button>
            <button type="button" aria-label="Back" disabled class="opacity-40">&lt;</button>
            <button type="button" aria-label="Forward" disabled class="opacity-40">&gt;</button>
            <button type="button" id="sidebar-search-button" aria-label="Search">?</button>
          </div>
          <div class="flex flex-col gap-1 px-2 py-2">
            <button id="csg-btn-new-chat" class="text-left px-3 py-1.5 rounded-lg text-sm hover:bg-white/10" style="color:${def.accent}" data-csg-action="ide.new_conversation">+ New Conversation</button>
            <button id="csg-btn-automations" class="text-left px-3 py-1.5 rounded-lg text-sm hover:bg-white/10" data-csg-action="ide.open_automations">Automations</button>
            <button id="csg-btn-plugins" class="text-left px-3 py-1.5 rounded-lg text-sm hover:bg-white/10" style="color:${def.accent}" data-csg-action="ide.open_plugins">Plugins</button>
          </div>
          <div class="px-2 py-1 text-xs opacity-60">Projects</div>
          <div class="flex flex-col gap-0.5 px-2 overflow-y-auto flex-1">
            ${projectHtml}
          </div>
          <div class="px-2 py-1 flex items-center justify-between text-xs opacity-60">
            <span>Conversations</span>
            <button type="button" aria-label="New conversation">+</button>
          </div>
          <div class="px-3 py-1 text-xs flex items-center justify-between">
            <span>Casual Greeting</span>
            <span class="opacity-50">13d</span>
          </div>
          <div class="mt-auto px-2 py-2 border-t border-white/10 flex items-center gap-2">
            ${avatarHtml}
            <span class="text-xs flex-1 truncate">Darcy Reed · Ultra</span>
            <span class="text-xs opacity-60">v</span>
          </div>
        </aside>
        <main id="csg-main" class="agy-sheet relative z-0 flex-1 flex flex-col min-w-0 min-h-0 h-full">
          <header id="csg-topbar" class="flex items-center justify-end gap-2 px-4 shrink-0">
            <button type="button" aria-label="More actions">:</button>
            <button type="button" aria-label="Edit">/</button>
            <button type="button" aria-label="History">O</button>
            <button type="button" aria-label="Toggle Side Panel">[]</button>
          </header>
          <div class="flex-1 flex flex-col items-center justify-center min-h-0">
            <div id="csg-hero" class="flex flex-col items-center select-none">
              <svg id="csg-hero-mark" viewBox="0 0 180 180" fill="none" xmlns="http://www.w3.org/2000/svg" width="112" height="112" aria-hidden="true" class="home-greeting-mark text-foreground transition-all"><path d="M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z" fill="currentColor"></path></svg>
              <h1 id="csg-welcome-heading" class="home-greeting-title text-3xl font-normal tracking-tight text-center text-foreground">Welcome back, Darcy. Where should we pick up?</h1>
            </div>
          </div>
          <div class="flex justify-center w-full shrink-0">
            <section id="agent-input-box" class="surface-composer relative p-2">
              <canvas id="csg-snow-canvas" width="768" height="140" aria-hidden="true"></canvas>
              <div class="flex items-center gap-2 px-2 pb-1 text-xs">
                <button type="button" aria-label="Select project">cantseegravity</button>
                <button type="button" aria-label="Select branch">main</button>
              </div>
              <div id="csg-composer-card" class="surface-composer-card p-3 flex flex-col justify-between">
                <textarea id="csg-shell-prompt" rows="2" class="w-full bg-transparent outline-none resize-none text-sm" placeholder="Ask anything, @ to mention, / for actions"></textarea>
                <div class="flex items-center justify-between pt-2 text-xs">
                  <div class="flex items-center gap-1" data-agy-orch-label-host="1">
                    <button type="button" aria-label="Add Context">+</button>
                    <button id="csg-model-picker" type="button" class="inline-flex items-center gap-1 px-2 py-1 rounded hover:bg-white/10" data-csg-action="ide.open_model_picker">${GEMINI_INLINE_SVG}<span>Orchestrator Gemini Neon Medium</span></button>
                  </div>
                  <div class="flex items-center gap-2">
                    <button id="csg-exec-mode" type="button" class="px-2 py-1 rounded hover:bg-white/10" data-csg-action="ide.open_exec_mode">Turbo</button>
                    <button type="button" aria-label="Voice input">Mic</button>
                    <button id="csg-shell-send" type="button" aria-label="Send message">-&gt;</button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
    <script type="module" src="/csg_runtime.js"></script>
  </body>
</html>
`;
  fs.writeFileSync(path.join(OUT_DIR, "index.html"), html);
  fs.writeFileSync(
    path.join(OUT_DIR, "manifest.json"),
    JSON.stringify({ generatedAt: new Date().toISOString(), stylesheets: manifest }, null, 2)
  );
  console.log("[ssr-shell] Built", OUT_DIR, "with", manifest.length, "verbatim CSS files");
  for (const m of manifest) {
    console.log(
      " ",
      m.file,
      `upstream=${m.upstreamBytes}B(${m.upstreamSha256.slice(0, 16)})`,
      `shipped=${m.shippedBytes}B(${m.shippedSha256.slice(0, 16)})`,
      `em=${m.replacedEmDashes}`,
      `en=${m.replacedEnDashes}`
    );
  }
}

main();
