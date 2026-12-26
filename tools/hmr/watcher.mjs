/*
 * Pure-Node incremental file watcher and targeted builder for CantSeeGravity HMR.
 * Zero npm, zero bundler. Watches:
 *   - web/ui/ (all subdirectories, CSS, JS, MJS, HTML)
 *   - web/ui/shell/index.html and web/ui/shell/build_shell.mjs
 *   - tools/build_ssr_shell.mjs
 *   - src/uikit/ (all subdirectories, .inc, .c, .h)
 *   - src/web/ (.c, .h)
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const SHELL_BUILDER_INPUTS = new Set([
  "web/ui/shell/build_shell.mjs",
  "web/ui/settings/settings_data.js",
  "web/ui/settings/theme_presets.js",
  "web/ui/chrome/tabstrip_wincontrols.mjs",
  "web/ui/accounts/sidebar_footer.html",
]);

const MAIN_WASM_SOURCES = [
  "src/ide/csg_arena.c",
  "src/ide/csg_family_icons.c",
  "src/ide/csg_geometry.c",
  "src/ide/csg_ide.c",
  "src/ide/csg_multimonitor.c",
  "src/ui/csg_theme.c",
  "src/ui/csg_settings.c",
  "src/render/csg_render.c",
  "src/render/csg_painter.c",
  "src/render/csg_krunk_frontend.c",
  "src/snow/csg_snow.c",
  "src/sync/csg_sync.c",
  "src/net/csg_socket.c",
  "src/net/csg_transport.c",
  "src/web/csg_vdom.c",
  "src/web/csg_app_ui.c",
  "src/web/csg_ports_registry.c",
  "src/web/csg_remote_surface.c",
  "src/uikit/remote/csg_uikit_remote.c",
  "src/uikit/ports/tabstrip-port/csg_uikit_tabstrip_port.c",
  "src/uikit/ports/mods-port/csg_mods_port.c",
  "src/uikit/ports/ctx-app/csg_uikit_ctx_app.c",
  "src/uikit/ports/ctx-chat/csg_uikit_ctx_chat.c",
  "src/uikit/ports/ctx-editor/csg_uikit_ctx_editor.c",
  "src/uikit/ports/ctx-files/csg_uikit_ctx_files.c",
  "src/uikit/ports/shortcut-runtime/csg_shortcut_runtime.c",
  "src/uikit/ports/sidebar-port/csg_sidebar_port.c",
  "src/uikit/ports/chat-runtime/csg_uikit_chat_runtime.c",
  "src/uikit/ports/hmr/csg_uikit_hmr.c",
  "src/qr/csg_qr_core.c",
  "src/web/csg_wasm_entry.c",
];

const MAIN_WASM_EXPORTS = [
  "-Wl,--export=csg_wasm_init",
  "-Wl,--export=csg_wasm_tick",
  "-Wl,--export=csg_wasm_dispatch_event",
  "-Wl,--export=csg_wasm_patch_ptr",
  "-Wl,--export=csg_wasm_patch_len",
  "-Wl,--export=csg_wasm_scratch_ptr",
  "-Wl,--export=csg_wasm_scratch_cap",
  "-Wl,--export=csg_wasm_net_connect",
  "-Wl,--export=csg_wasm_net_rx",
  "-Wl,--export=csg_wasm_net_tx_poll",
  "-Wl,--export=csg_wasm_alloc_count",
  "-Wl,--export=csg_wasm_active_panel",
  "-Wl,--export=csg_wasm_dom_node_count",
  "-Wl,--export=csg_wasm_idle_ticks",
  "-Wl,--export=csg_wasm_hmr_snapshot",
  "-Wl,--export=csg_wasm_hmr_rehydrate",
  "-Wl,--export=csg_wasm_hmr_remount_surface",
  "-Wl,--export=csg_wasm_registered_port_count",
  "-Wl,--export=csg_wasm_mount_port",
  "-Wl,--export=csg_wasm_qr_encode",
  "-Wl,--export=csg_wasm_qr_modules_ptr",
  "-Wl,--export=csg_wasm_qr_version",
  "-Wl,--export=csg_wasm_qr_mask",
  "-Wl,--export=csg_wasm_qr_has_mark",
  "-Wl,--export=csg_wasm_qr_hole_size",
];

const HMR_SURFACE_WASM_EXPORTS = [
  "-Wl,--export=csg_hmr_wasm_init",
  "-Wl,--export=csg_hmr_wasm_remount",
  "-Wl,--export=csg_hmr_wasm_rehydrate",
  "-Wl,--export=csg_hmr_wasm_dispatch_event",
  "-Wl,--export=csg_hmr_wasm_snapshot_capture",
  "-Wl,--export=csg_hmr_wasm_snapshot_ptr",
  "-Wl,--export=csg_hmr_wasm_scratch_ptr",
  "-Wl,--export=csg_hmr_wasm_scratch_cap",
  "-Wl,--export=csg_hmr_wasm_patch_ptr",
  "-Wl,--export=csg_hmr_wasm_patch_len",
  "-Wl,--export=csg_hmr_wasm_fallback_reason_ptr",
  "-Wl,--export=csg_hmr_wasm_fallback_reason_len",
  "-Wl,--export=csg_hmr_wasm_surface_version",
  "-Wl,--export=csg_hmr_wasm_alloc_count",
  "-Wl,--export=csg_hmr_wasm_node_count",
  "-Wl,--export=csg_hmr_wasm_ping_count",
  "-Wl,--export=csg_hmr_wasm_generation",
];

export function sha256Hex(bufOrStr) {
  return crypto.createHash("sha256").update(bufOrStr).digest("hex").slice(0, 16);
}

function listDirsRecursive(rootDir, out = []) {
  if (!fs.existsSync(rootDir)) return out;
  out.push(rootDir);
  for (const ent of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    if (ent.name === ".git" || ent.name === "node_modules" || ent.name === "static") continue;
    listDirsRecursive(path.join(rootDir, ent.name), out);
  }
  return out;
}

function inferSurface(relPath) {
  const parts = relPath.split("/");
  if (parts[0] === "web" && parts[1] === "ui") {
    if (parts[2] === "ports" && parts[3]) return parts[3];
    if (parts[2]) return parts[2];
  }
  if (parts[0] === "src" && parts[1] === "uikit") {
    if (parts[2] === "ports" && parts[3]) return parts[3];
    if (parts[2]) return parts[2];
  }
  return "all";
}

function mapUrlForFile(relPath) {
  if (relPath === "web/ui/shell/shell_append.css") return "/shell_append.css";
  if (relPath === "web/ui/shell/shell_hydrate.js") return "/shell_hydrate.js";
  if (relPath === "web/ui/shell/index.html") return "/index.html";
  if (relPath.startsWith("web/ui/")) return "/ui/" + relPath.slice("web/ui/".length);
  if (relPath.startsWith("web/")) return "/" + relPath.slice("web/".length);
  return "/" + relPath;
}

export async function buildHmrSurfaceWasm(repoRoot, devBuildDir) {
  const localCache = path.join(repoRoot, "build/zig-cache/local");
  const globalCache = path.join(repoRoot, "build/zig-cache/global");
  fs.mkdirSync(devBuildDir, { recursive: true });
  fs.mkdirSync(localCache, { recursive: true });
  fs.mkdirSync(globalCache, { recursive: true });

  const outPath = path.join(devBuildDir, "csg_hmr_surface.wasm");
  const args = [
    "cc",
    "-target", "wasm32-wasi",
    "-mexec-model=reactor",
    "-std=c11",
    "-O2",
    "-Wall", "-Wextra", "-Werror", "-Wpedantic",
    "-DCSG_WASM=1",
    "-Isrc",
    ...HMR_SURFACE_WASM_EXPORTS,
    "src/web/csg_vdom.c",
    "src/uikit/ports/hmr/csg_uikit_hmr.c",
    "src/uikit/ports/hmr/csg_hmr_wasm_entry.c",
    "-o", outPath,
  ];
  await execFileAsync("zig", args, {
    cwd: repoRoot,
    env: {
      ...process.env,
      ZIG_LOCAL_CACHE_DIR: localCache,
      ZIG_GLOBAL_CACHE_DIR: globalCache,
    },
  });
  const bytes = fs.readFileSync(outPath);
  const hmrSrcFiles = [
    "src/uikit/ports/hmr/csg_uikit_hmr_data.inc",
    "src/uikit/ports/hmr/csg_uikit_hmr.h",
    "src/uikit/ports/hmr/csg_uikit_hmr.c",
    "src/uikit/ports/hmr/csg_hmr_wasm_entry.c",
  ];
  const srcHash = sha256Hex(
    hmrSrcFiles.map((f) => fs.readFileSync(path.join(repoRoot, f), "utf8")).join("\n")
  );
  fs.writeFileSync(path.join(devBuildDir, "csg_hmr_surface.wasm.sha256"), srcHash, "utf8");
  return { outPath, bytes, hash: sha256Hex(bytes) };
}

export async function buildMainWasm(repoRoot, devBuildDir) {
  const localCache = path.join(repoRoot, "build/zig-cache/local");
  const globalCache = path.join(repoRoot, "build/zig-cache/global");
  fs.mkdirSync(devBuildDir, { recursive: true });
  fs.mkdirSync(localCache, { recursive: true });
  fs.mkdirSync(globalCache, { recursive: true });

  const outPath = path.join(devBuildDir, "cantseegravity.wasm");
  const args = [
    "cc",
    "-target", "wasm32-wasi",
    "-mexec-model=reactor",
    "-std=c11",
    "-O2",
    "-Wall", "-Wextra", "-Werror", "-Wpedantic",
    "-DCSG_WASM=1",
    "-Isrc",
    ...MAIN_WASM_EXPORTS,
    ...MAIN_WASM_SOURCES,
    "-o", outPath,
  ];
  await execFileAsync("zig", args, {
    cwd: repoRoot,
    env: {
      ...process.env,
      ZIG_LOCAL_CACHE_DIR: localCache,
      ZIG_GLOBAL_CACHE_DIR: globalCache,
    },
  });
  const bytes = fs.readFileSync(outPath);
  return { outPath, bytes, hash: sha256Hex(bytes) };
}

export class HmrWatcher {
  constructor({ repoRoot, devBuildDir, onPatch, onLog }) {
    this.repoRoot = repoRoot;
    this.devBuildDir = devBuildDir;
    this.onPatch = onPatch;
    this.onLog = onLog || (() => {});
    this.watchers = [];
    this.hashes = new Map();
    this.timers = new Map();
    this.watchedDirs = [];
    this.closed = false;
  }

  start() {
    const roots = [
      path.join(this.repoRoot, "web/ui"),
      path.join(this.repoRoot, "src/uikit"),
      path.join(this.repoRoot, "src/web"),
      path.join(this.repoRoot, "tools"),
    ];
    const dirSet = new Set();
    for (const r of roots) {
      if (!fs.existsSync(r)) continue;
      if (r.endsWith("/tools")) {
        dirSet.add(r);
      } else {
        for (const d of listDirsRecursive(r)) dirSet.add(d);
      }
    }
    this.watchedDirs = [...dirSet];
    for (const dir of this.watchedDirs) {
      try {
        const w = fs.watch(dir, { persistent: true }, (_event, filename) => {
          if (this.closed || !filename) return;
          const abs = path.join(dir, filename.toString());
          const rel = path.relative(this.repoRoot, abs).split(path.sep).join("/");
          this.schedule(rel, abs);
        });
        w.on("error", () => {});
        this.watchers.push(w);
      } catch {
        // Ignore transient dirs that disappeared during scan.
      }
    }
    this.onLog(`[hmr-watch] watching ${this.watchedDirs.length} directories`);
  }

  close() {
    this.closed = true;
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    for (const w of this.watchers) {
      try { w.close(); } catch {}
    }
    this.watchers = [];
  }

  schedule(rel, abs) {
    if (rel.startsWith("tools/") && rel !== "tools/build_ssr_shell.mjs") return;
    if (rel.includes("/test_") || rel.endsWith(".swp") || rel.endsWith("~")) return;
    const prev = this.timers.get(rel);
    if (prev) clearTimeout(prev);
    const timer = setTimeout(() => {
      this.timers.delete(rel);
      this.processChange(rel, abs).catch((err) => {
        this.onLog(`[hmr-watch] error handling ${rel}: ${err.message}`);
      });
    }, 35);
    this.timers.set(rel, timer);
  }

  async processChange(rel, abs) {
    if (this.closed || !fs.existsSync(abs)) return;
    const stat = fs.statSync(abs);
    if (!stat.isFile()) return;
    const raw = fs.readFileSync(abs);
    const hash = sha256Hex(raw);
    if (this.hashes.get(rel) === hash) return;
    this.hashes.set(rel, hash);

    const surface = inferSurface(rel);

    // 1. Shipped shell builder or its direct inputs -> run web/ui/shell/build_shell.mjs
    if (SHELL_BUILDER_INPUTS.has(rel)) {
      await execFileAsync("node", ["web/ui/shell/build_shell.mjs"], { cwd: this.repoRoot });
      const htmlPath = path.join(this.repoRoot, "web/ui/shell/index.html");
      const html = fs.readFileSync(htmlPath, "utf8");
      const htmlHash = sha256Hex(html);
      this.hashes.set("web/ui/shell/index.html", htmlHash);
      this.onPatch({
        type: "html",
        moduleId: "web/ui/shell/index.html",
        trigger: rel,
        surface: "shell",
        hash: htmlHash,
        html,
        timestamp: Date.now(),
      });
      return;
    }

    // 2. Shipped SSR shell builder -> run tools/build_ssr_shell.mjs
    if (rel === "tools/build_ssr_shell.mjs") {
      await execFileAsync("node", ["tools/build_ssr_shell.mjs"], { cwd: this.repoRoot });
      const cssPath = path.join(this.repoRoot, "src/uikit/shell/static/css/shell_append.css");
      if (fs.existsSync(cssPath)) {
        const cssText = fs.readFileSync(cssPath, "utf8");
        this.onPatch({
          type: "css",
          moduleId: "src/uikit/shell/static/css/shell_append.css",
          href: "/css/shell_append.css",
          surface: "shell",
          hash: sha256Hex(cssText),
          cssText,
          timestamp: Date.now(),
        });
      }
      return;
    }

    // 3. CSS files under web/ui/ (including web/ui/*/css/* and web/ui/*/*_append.css)
    if (rel.startsWith("web/ui/") && rel.endsWith(".css")) {
      const cssText = raw.toString("utf8");
      this.onPatch({
        type: "css",
        moduleId: rel,
        href: mapUrlForFile(rel),
        surface,
        hash,
        cssText,
        timestamp: Date.now(),
      });
      return;
    }

    // 4. Direct HTML edit (web/ui/shell/index.html)
    if (rel === "web/ui/shell/index.html") {
      this.onPatch({
        type: "html",
        moduleId: rel,
        surface: "shell",
        hash,
        html: raw.toString("utf8"),
        timestamp: Date.now(),
      });
      return;
    }

    // 5. JS / MJS modules under web/ui/
    if (rel.startsWith("web/ui/") && (rel.endsWith(".js") || rel.endsWith(".mjs"))) {
      if (path.basename(rel).startsWith("build_")) return;
      this.onPatch({
        type: "js",
        moduleId: rel,
        surface,
        url: mapUrlForFile(rel),
        hash,
        timestamp: Date.now(),
      });
      return;
    }

    // 6. C surface / .inc under src/uikit/ports/hmr/ -> rebuild csg_hmr_surface.wasm
    if (rel.startsWith("src/uikit/ports/hmr/") && (rel.endsWith(".inc") || rel.endsWith(".c") || rel.endsWith(".h"))) {
      const built = await buildHmrSurfaceWasm(this.repoRoot, this.devBuildDir);
      this.onPatch({
        type: "wasm",
        target: "hmr-surface",
        moduleId: rel,
        surface: "hmr",
        url: "/__hmr/csg_hmr_surface.wasm",
        hash: built.hash,
        bytes: built.bytes.byteLength,
        timestamp: Date.now(),
      });
      return;
    }

    // 7. Other C surfaces / .inc under src/uikit/ or src/web/ -> rebuild main cantseegravity.wasm
    if ((rel.startsWith("src/uikit/") || rel.startsWith("src/web/")) &&
        (rel.endsWith(".inc") || rel.endsWith(".c") || rel.endsWith(".h"))) {
      const built = await buildMainWasm(this.repoRoot, this.devBuildDir);
      this.onPatch({
        type: "wasm",
        target: "main",
        moduleId: rel,
        surface,
        url: "/cantseegravity.wasm",
        hash: built.hash,
        bytes: built.bytes.byteLength,
        timestamp: Date.now(),
      });
    }
  }
}
