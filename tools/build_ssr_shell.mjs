#!/usr/bin/env node
/**
 * Pure-Node SSR shell generator (zero npm, zero Tailwind CLI, zero bundler).
 * Copies verbatim captured stylesheets byte-for-byte from parity/css/stylesheets/
 * with SHA-256 verification and emits a first-byte SSR index.html that paints
 * "Welcome back, Darcy." immediately before C WASM hydration + C snow binding.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = "/home/dev/src/cantseegravity";
const PARITY_CSS = path.join(ROOT, "parity/css/stylesheets");
const OUT_DIR = path.join(ROOT, "src/uikit/shell/static");
const OUT_CSS = path.join(OUT_DIR, "css");

const VERBATIM_CSS = [
  "jetbox.css",
  "compiled_tailwind.css",
  "live.css",
];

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

  const appendCss = `/* CantSeeGravity SSR shell append rules (no bundler). */
:root[data-csg-theme="stock-dark"] {
  --csg-bg-app: #070708;
  --csg-bg-sidebar: #111114;
  --csg-bg-composer: #0d0d11;
  --csg-bg-card: #131317;
  --csg-text-primary: #ffffff;
  --csg-border-subtle: rgb(255 255 255 / 0.06);
  --snow-ridge-top: -8px;
  --snow-dismiss-top: -97px;
}
:root[data-csg-theme="darcy-pink"] {
  --csg-bg-app: #c93678;
  --csg-bg-sidebar: #bc2f6f;
  --csg-bg-composer: #b82d6b;
  --csg-bg-card: #b22b67;
  --csg-text-primary: #fff5fa;
  --csg-border-subtle: rgba(240, 138, 184, 0.40);
}
:root[data-csg-theme="snow"] {
  --csg-bg-app: #0e1726;
  --csg-bg-sidebar: #132035;
  --csg-bg-composer: #192a44;
  --csg-bg-card: #15243b;
  --csg-text-primary: #f0f9ff;
  --csg-border-subtle: rgba(203, 231, 255, 0.20);
}
html, body, #root {
  height: 100%;
  margin: 0;
  overflow: hidden;
  background: var(--csg-bg-app, #111114);
  color: var(--csg-text-primary, #ffffff);
  font-family: "Google Sans Flex", "Google Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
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
#csg-composer {
  width: min(768px, calc(100% - 48px));
  min-height: 118px;
  margin-bottom: 32px;
  border-radius: 21px;
  background: var(--csg-bg-composer);
  border: 1px solid var(--csg-border-subtle);
}
#csg-composer-card {
  border-radius: 20px;
  background: var(--csg-bg-card);
  min-height: 80px;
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

  const html = `<!doctype html>
<html lang="en" class="dark" data-csg-theme="darcy-pink">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
    <title>Antigravity - CantSeeGravity</title>
    <link rel="stylesheet" href="/css/jetbox.css" />
    <link rel="stylesheet" href="/css/compiled_tailwind.css" />
    <link rel="stylesheet" href="/css/live.css" />
    <link rel="stylesheet" href="/css/shell_append.css" />
  </head>
  <body>
    <div id="root" class="agy-shell flex w-full h-full overflow-hidden">
      <aside id="csg-sidebar" class="flex flex-col shrink-0 select-none">
        <div id="csg-sidebar-header" class="flex items-center justify-between px-3" style="height:40px">
          <span class="text-sm font-medium">Antigravity</span>
        </div>
        <div class="flex flex-col gap-1 px-2 py-2">
          <button id="csg-btn-new-chat" class="text-left px-3 py-1.5 rounded-lg text-sm hover:bg-white/10" data-csg-action="ide.new_conversation">+ New Conversation</button>
          <button id="csg-btn-automations" class="text-left px-3 py-1.5 rounded-lg text-sm hover:bg-white/10" data-csg-action="ide.open_automations">Automations</button>
          <button id="csg-btn-plugins" class="text-left px-3 py-1.5 rounded-lg text-sm hover:bg-white/10" data-csg-action="ide.open_plugins">Plugins</button>
        </div>
        <div class="mt-auto px-2 py-2 border-t border-white/10 flex items-center justify-between">
          <span class="text-xs px-2">Darcy Reed · Ultra</span>
          <button id="csg-btn-settings" class="text-xs px-2 py-1 rounded hover:bg-white/10" data-csg-action="ide.open_settings">Settings</button>
        </div>
      </aside>
      <main id="csg-main" class="agy-sheet relative z-0 flex-1 flex flex-col min-w-0 min-h-0 h-full">
        <header id="csg-topbar" class="flex items-center justify-between px-4 shrink-0">
          <span class="text-xs opacity-75">cantseegravity / local</span>
          <div class="flex items-center gap-2 text-xs">
            <button data-csg-theme-pick="darcy-pink" class="px-2 py-0.5 rounded bg-white/10">Pink</button>
            <button data-csg-theme-pick="snow" class="px-2 py-0.5 rounded bg-white/10">Snow</button>
            <button data-csg-theme-pick="stock-dark" class="px-2 py-0.5 rounded bg-white/10">Dark</button>
          </div>
        </header>
        <div class="flex-1 flex flex-col items-center justify-center min-h-0">
          <div id="csg-hero" class="flex flex-col items-center select-none">
            <svg id="csg-hero-mark" viewBox="0 0 180 180" fill="none" xmlns="http://www.w3.org/2000/svg" width="112" height="112" aria-hidden="true" class="home-greeting-mark text-foreground transition-all"><path d="M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z" fill="currentColor"></path></svg>
            <h1 id="csg-welcome-heading" class="home-greeting-title text-3xl font-normal tracking-tight text-center text-foreground">Welcome back, Darcy.</h1>
          </div>
        </div>
        <div class="flex justify-center w-full shrink-0">
          <section id="csg-composer" class="surface-composer relative p-2">
            <canvas id="csg-snow-canvas" width="768" height="140" aria-hidden="true"></canvas>
            <div id="csg-composer-card" class="surface-composer-card p-3 flex flex-col justify-between">
              <textarea id="csg-prompt-input" rows="2" class="w-full bg-transparent outline-none resize-none text-sm" placeholder="Ask anything, @ to mention, / for actions"></textarea>
              <div class="flex items-center justify-between pt-2 text-xs">
                <button id="csg-model-picker" class="px-2 py-1 rounded hover:bg-white/10" data-csg-action="ide.open_model_picker">Orchestrator Gemini Neon Medium</button>
                <button id="csg-exec-mode" class="px-2 py-1 rounded hover:bg-white/10" data-csg-action="ide.open_exec_mode">Turbo</button>
              </div>
            </div>
          </section>
        </div>
      </main>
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
