#!/usr/bin/env node
/*
 * CantSeeGravity Single-Port Node-Only HMR Dev Server (tools/hmr/dev_server.mjs).
 * Zero npm, zero bundler.
 *
 * Serves on one port:
 *   - The SSR shell HTML built by web/ui/shell/build_shell.mjs (same builder as dist/web/)
 *     with the inline dev HMR runtime client injected ONLY in HTTP memory responses
 *     (never written to web/ui/shell/index.html or dist/web/).
 *   - Static assets (/assets/*, /css/*, /ui/*, /shell_append.css, /shell_hydrate.js,
 *     /csg_runtime.js, /cantseegravity.wasm, /__hmr/csg_hmr_surface.wasm).
 *   - SSE patch channel at /__hmr/events.
 *   - Diagnostics JSON at /__hmr/status.
 */

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { HmrWatcher, buildHmrSurfaceWasm, sha256Hex } from "./watcher.mjs";

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ROOT = path.resolve(__dirname, "../..");

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml; charset=utf-8",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const SPA_ROUTES = new Set([
  "/",
  "/index.html",
  "/auth",
  "/files",
  "/oauth-callback",
  "/plugins",
  "/plugins/",
  "/plugins/browse",
  "/plugins/installed",
  "/customizations",
  "/settings",
  "/settings-standalone",
  "/terminal-standalone",
  "/automations",
]);

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || "application/octet-stream";
}

function safeResolve(baseDir, relPath) {
  const resolved = path.resolve(baseDir, relPath.replace(/^\/+/, ""));
  if (resolved !== baseDir && !resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

export async function startDevServer({
  repoRoot = DEFAULT_ROOT,
  host = "127.0.0.1",
  port = 4173,
  includeProbe = true,
  quiet = false,
} = {}) {
  const log = quiet ? () => {} : (...args) => console.log(...args);
  const devBuildDir = path.join(repoRoot, "build/hmr-dev");
  const shellIndexPath = path.join(repoRoot, "web/ui/shell/index.html");
  const hmrClientPath = path.join(repoRoot, "web/ui/ports/hmr/hmr_client.js");

  // Ensure the shell page exists using the exact shipped builder.
  if (!fs.existsSync(shellIndexPath)) {
    await execFileAsync("node", ["web/ui/shell/build_shell.mjs"], { cwd: repoRoot });
  }

  // Ensure the HMR C11 VDOM surface WASM reactor matches current sources.
  const hmrWasmPath = path.join(devBuildDir, "csg_hmr_surface.wasm");
  const hmrStampPath = path.join(devBuildDir, "csg_hmr_surface.wasm.sha256");
  const hmrSrcFiles = [
    "src/uikit/ports/hmr/csg_uikit_hmr_data.inc",
    "src/uikit/ports/hmr/csg_uikit_hmr.h",
    "src/uikit/ports/hmr/csg_uikit_hmr.c",
    "src/uikit/ports/hmr/csg_hmr_wasm_entry.c",
  ];
  const srcHash = sha256Hex(
    hmrSrcFiles.map((f) => fs.readFileSync(path.join(repoRoot, f), "utf8")).join("\n")
  );
  const prevStamp = fs.existsSync(hmrStampPath) ? fs.readFileSync(hmrStampPath, "utf8").trim() : "";
  if (!fs.existsSync(hmrWasmPath) || prevStamp !== srcHash) {
    await buildHmrSurfaceWasm(repoRoot, devBuildDir);
    fs.writeFileSync(hmrStampPath, srcHash, "utf8");
  }

  const sseClients = new Set();
  let lastPatch = null;
  let patchSeq = 0;

  function broadcast(eventName, payload) {
    const wire = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(wire);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  const watcher = new HmrWatcher({
    repoRoot,
    devBuildDir,
    onLog: log,
    onPatch(patch) {
      patchSeq += 1;
      lastPatch = { seq: patchSeq, ...patch };
      log(`[hmr] #${patchSeq} ${patch.type} ${patch.moduleId} (${patch.hash})`);
      broadcast("hmr:patch", lastPatch);
    },
  });
  watcher.start();

  function renderDevIndexHtml() {
    const rawHtml = fs.readFileSync(shellIndexPath, "utf8");
    const clientJs = fs.readFileSync(hmrClientPath, "utf8");
    const probeHead = includeProbe
      ? '  <link rel="stylesheet" href="/ui/ports/hmr/hmr_probe.css" />\n'
      : "";
    const probeBody = includeProbe
      ? '  <script type="module" src="/ui/ports/hmr/hmr_probe_surface.js"></script>\n'
      : "";
    const inlineClient =
      `  <script type="module" data-csg-hmr-client="1">\n${clientJs}\n  </script>\n${probeBody}`;

    let out = rawHtml;
    if (probeHead && out.includes("</head>")) {
      out = out.replace("</head>", `${probeHead}</head>`);
    }
    if (out.includes("</body>")) {
      out = out.replace("</body>", `${inlineClient}</body>`);
    } else {
      out += inlineClient;
    }
    return out;
  }

  function resolveStaticFile(pathname) {
    if (pathname === "/__hmr/csg_hmr_surface.wasm") {
      return hmrWasmPath;
    }
    if (pathname === "/cantseegravity.wasm") {
      const devWasm = path.join(devBuildDir, "cantseegravity.wasm");
      if (fs.existsSync(devWasm)) return devWasm;
      return path.join(repoRoot, "dist/web/cantseegravity.wasm");
    }
    if (pathname === "/shell_append.css" || pathname === "/shell_hydrate.js") {
      return safeResolve(path.join(repoRoot, "web/ui/shell"), pathname);
    }
    if (pathname === "/csg_runtime.js" || pathname === "/styles.css") {
      return safeResolve(path.join(repoRoot, "web"), pathname);
    }
    if (pathname.startsWith("/assets/")) {
      return safeResolve(path.join(repoRoot, "web/ui/assets"), pathname.slice("/assets/".length));
    }
    if (pathname.startsWith("/css/")) {
      return safeResolve(path.join(repoRoot, "src/uikit/shell/static/css"), pathname.slice("/css/".length));
    }
    if (pathname.startsWith("/ui/")) {
      return safeResolve(path.join(repoRoot, "web/ui"), pathname.slice("/ui/".length));
    }
    return safeResolve(path.join(repoRoot, "dist/web"), pathname);
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || `${host}:${port}`}`);
    const pathname = decodeURIComponent(url.pathname);

    // 1. SSE Patch Channel
    if (pathname === "/__hmr/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });
      res.write(
        `event: hmr:hello\ndata: ${JSON.stringify({
          ok: true,
          watchedDirs: watcher.watchedDirs.length,
          shellHash: sha256Hex(fs.readFileSync(shellIndexPath)),
          patchSeq,
        })}\n\n`
      );
      sseClients.add(res);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    // 2. Diagnostics Endpoint
    if (pathname === "/__hmr/status") {
      res.writeHead(200, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
      res.end(
        JSON.stringify({
          ok: true,
          watchedDirs: watcher.watchedDirs.length,
          connectedClients: sseClients.size,
          patchSeq,
          lastPatch: lastPatch
            ? {
                seq: lastPatch.seq,
                type: lastPatch.type,
                moduleId: lastPatch.moduleId,
                hash: lastPatch.hash,
              }
            : null,
        })
      );
      return;
    }

    // 3. Dev-served Shell HTML (inline HMR client injected in memory only)
    if (SPA_ROUTES.has(pathname) || pathname.startsWith("/plugins/")) {
      const html = renderDevIndexHtml();
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "credentialless",
        "Cross-Origin-Resource-Policy": "cross-origin",
      });
      res.end(html);
      return;
    }

    // 4. Static Assets
    const filePath = resolveStaticFile(pathname);
    if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Not found: ${pathname}`);
      return;
    }

    const body = fs.readFileSync(filePath);
    res.writeHead(200, {
      "Content-Type": contentTypeFor(filePath),
      "Content-Length": String(body.byteLength),
      "Cache-Control": "no-store",
      "Cross-Origin-Resource-Policy": "cross-origin",
    });
    res.end(body);
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => resolve());
  });

  const addr = server.address();
  const actualPort = typeof addr === "object" && addr ? addr.port : port;
  const origin = `http://${host}:${actualPort}`;
  log(`[hmr-server] listening on ${origin} (sse=${origin}/__hmr/events)`);

  return {
    server,
    watcher,
    origin,
    port: actualPort,
    broadcast,
    async close() {
      watcher.close();
      for (const res of sseClients) {
        try { res.end(); } catch {}
      }
      sseClients.clear();
      if (typeof server.closeAllConnections === "function") {
        server.closeAllConnections();
      }
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

function parseCliArgs(argv) {
  const out = { host: "127.0.0.1", port: 4173, includeProbe: true };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--port" && argv[i + 1]) out.port = Number(argv[++i]);
    else if (argv[i] === "--host" && argv[i + 1]) out.host = argv[++i];
    else if (argv[i] === "--no-probe") out.includeProbe = false;
  }
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const opts = parseCliArgs(process.argv.slice(2));
  const handle = await startDevServer(opts);
  const shutdown = async () => {
    await handle.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
