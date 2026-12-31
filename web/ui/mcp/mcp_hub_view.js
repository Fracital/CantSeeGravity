/*
 * Darkmatter MCP Hub View (window.CSGMcpHubView).
 *
 * Unique ChatGPT-Apps/Connectors-inspired hub harmonized with T-Mobile Velvet
 * (#05000a / #09000c / #0f0011 / #d6006c) and frosted glass.
 *
 * Features:
 *   - Clean header + Search + 8 category/status filter pills
 *   - Live Connected status bar (connected count, total tools, latency, actions)
 *   - Featured flagship 1-click linking cards (IDA Pro, Roblox Studio, holyWisp)
 *   - Ecosystem grid (GitHub, Cloudflare, Chrome DevTools, Postgres) + Custom
 *   - Slide-over Inspector Drawer (460px desktop, swipe-down bottom sheet <= 767px)
 *     with 6 tabs: Overview, Tools, Auth & Env, Setup, Logs, Permissions
 *   - Add Custom MCP Server modal (Streamable HTTP, SSE, Local Stdio, Import JSON)
 *   - A/B render mode toggle (?ab=mcp-hub&mode=js|custom) via CSGVdomApplier
 *   - Zero innerHTML anywhere, plain ASCII only, zero secret leaks.
 */
(function (globalScope) {
  "use strict";

  const MCP_HUB_SURFACE_ID = 38; /* Suggested CSG_SURF_ID_MCP_HUB */
  const SVG_NS = "http://www.w3.org/2000/svg";
  const LOG_RING_MAX = 200;
  const PERMS_KEY = "csg.mcp.permissions.v1";
  const CUSTOM_KEY = "csg.mcp.custom.v1";
  const OS_KEY = "dm.mcp.osOverride";
  const SHEET_DISMISS_DELTA_PX = 110;
  const SHEET_DISMISS_VELOCITY = 0.55;

  const FILTER_DEFS = Object.freeze([
    { id: "all", label: "All" },
    { id: "connected", label: "Connected" },
    { id: "reverse-engineering", label: "Reverse Engineering" },
    { id: "game-dev", label: "Game Dev" },
    { id: "infra-ops", label: "Infra & Ops" },
    { id: "databases", label: "Databases" },
    { id: "browser-web", label: "Browser & Web" },
    { id: "local", label: "Local" },
  ]);

  const DRAWER_TABS = Object.freeze([
    { id: "overview", label: "Overview" },
    { id: "tools", label: "Tools" },
    { id: "auth", label: "Auth & Env" },
    { id: "setup", label: "Setup" },
    { id: "logs", label: "Logs" },
    { id: "permissions", label: "Permissions" },
  ]);

  const OS_DEFS = Object.freeze([
    { id: "windows", label: "Windows", shell: "PowerShell" },
    { id: "linux", label: "Linux", shell: "bash" },
    { id: "macos", label: "macOS", shell: "zsh" },
  ]);

  /* Exact positions, rotations, and sway timings copied from plugins_marketplace.js */
  const FEATURED_POSITIONS = Object.freeze([
    { left: "12%", top: "35%", rotate: "0deg", swayDur: "7.2s", swayDelay: "-1.3s" },
    { left: "27%", top: "66%", rotate: "3deg", swayDur: "8.6s", swayDelay: "-4.1s" },
    { left: "42%", top: "32%", rotate: "-2deg", swayDur: "6.4s", swayDelay: "-2.6s" },
    { left: "58%", top: "64%", rotate: "4deg", swayDur: "7.8s", swayDelay: "-0.8s" },
    { left: "73%", top: "34%", rotate: "-3deg", swayDur: "8.2s", swayDelay: "-3.4s" },
    { left: "88%", top: "63%", rotate: "2deg", swayDur: "6.9s", swayDelay: "-1.9s" },
  ]);

  const VIEW_TABS = Object.freeze([
    { id: "all", label: "All" },
    { id: "connected", label: "Connected" },
    { id: "local", label: "Local" },
  ]);

  const SECRET_KEY_RE = /(token|secret|password|passwd|api[_-]?key|auth|authorization|cookie|credential|dsn|private[_-]?key)/i;

  const FALLBACK_CONNECTORS = Object.freeze([
    {
      id: "ida-pro",
      name: "IDA Pro",
      category: "reverse-engineering",
      categoryLabel: "Reverse Engineering",
      flagship: true,
      isLocal: true,
      transport: "stdio",
      command: "idalib-mcp --stdio --max-workers 4",
      endpoint: "local://darkmatter-daemon/ida-pro",
      description: "Decompile, rename symbols, inspect xrefs, and script headless IDB analysis.",
      osBadges: ["Win", "Linux", "macOS"],
      envKeys: ["IDA_DIR", "IDA_MCP_WORKERS"],
      setup: {
        windows: {
          pluginPath: "%APPDATA%\\Hex-Rays\\IDA Pro\\plugins",
          configPath: "%APPDATA%\\Darkmatter\\mcp_config.json",
          cmd: '$p="$env:APPDATA\\Hex-Rays\\IDA Pro\\plugins"; New-Item -ItemType Directory -Force -Path $p | Out-Null; if (Get-Command idalib-mcp -ErrorAction SilentlyContinue) { Write-Host "OK: idalib-mcp ready; plugins=$p" } else { Write-Host "MISSING: install ida-pro-mcp/idalib-mcp with uv or pipx; plugins=$p" }',
        },
        linux: {
          pluginPath: "~/.idapro/plugins",
          configPath: "~/.config/darkmatter/mcp_config.json",
          cmd: 'p="$HOME/.idapro/plugins"; mkdir -p "$p" && (command -v idalib-mcp >/dev/null 2>&1 && echo "OK: $(command -v idalib-mcp); plugins=$p" || echo "MISSING: install ida-pro-mcp/idalib-mcp into ~/.local/bin; plugins=$p")',
        },
        macos: {
          pluginPath: "~/Library/Application Support/Hex-Rays/IDA Pro/plugins",
          configPath: "~/Library/Application Support/Darkmatter/mcp_config.json",
          cmd: 'p="$HOME/Library/Application Support/Hex-Rays/IDA Pro/plugins"; mkdir -p "$p" && (command -v idalib-mcp >/dev/null 2>&1 && echo "OK: $(command -v idalib-mcp); plugins=$p" || echo "MISSING: install ida-pro-mcp/idalib-mcp into ~/.local/bin; plugins=$p")',
        },
      },
      tools: [
        { name: "ida_list_functions", description: "List functions matching a prefix or address range.", risk: "read", defaultArgs: { limit: 25 } },
        { name: "ida_decompile", description: "Decompile function pseudocode at a symbol or address.", risk: "read", defaultArgs: { address: "main" } },
        { name: "ida_xrefs_to", description: "List cross-references targeting an address.", risk: "read", defaultArgs: { address: "0x401000" } },
        { name: "ida_strings", description: "Search printable strings inside the active IDB.", risk: "read", defaultArgs: { query: "http" } },
        { name: "ida_rename_symbol", description: "Rename a function or global symbol in the IDB.", risk: "write", defaultArgs: { address: "0x401000", name: "sub_init" } },
        { name: "ida_set_comment", description: "Attach a repeatable comment at an address.", risk: "write", defaultArgs: { address: "0x401000", comment: "entry" } },
        { name: "ida_read_bytes", description: "Read raw bytes from an IDB segment.", risk: "read", defaultArgs: { address: "0x401000", size: 32 } },
        { name: "ida_run_script", description: "Execute an IDAPython snippet inside the worker.", risk: "exec", defaultArgs: { code: "print('ready')" } },
      ],
    },
    {
      id: "roblox-studio",
      name: "Roblox Studio",
      category: "game-dev",
      categoryLabel: "Game Dev",
      flagship: true,
      isLocal: true,
      transport: "stdio",
      command: "roblox-studio-mcp-vinegar",
      endpoint: "local://darkmatter-daemon/roblox-studio",
      description: "Inspect DataModel trees, edit Luau scripts, and drive Studio playtests.",
      osBadges: ["Win", "Linux", "macOS"],
      envKeys: ["ROBLOX_STUDIO_PORT"],
      setup: {
        windows: {
          pluginPath: "%LOCALAPPDATA%\\Roblox\\Plugins",
          configPath: "%APPDATA%\\Darkmatter\\mcp_config.json",
          cmd: '$p="$env:LOCALAPPDATA\\Roblox\\Plugins"; New-Item -ItemType Directory -Force -Path $p | Out-Null; Write-Host "OK: plugins=$p"',
        },
        linux: {
          pluginPath: "$XDG_DATA_HOME/vinegar/prefixes/studio/drive_c/users/$USER/AppData/Local/Roblox/Plugins",
          configPath: "~/.config/darkmatter/mcp_config.json",
          cmd: 'command -v roblox-studio-mcp-vinegar >/dev/null 2>&1 && echo "OK: $(command -v roblox-studio-mcp-vinegar)" || echo "MISSING: install roblox-studio-mcp-vinegar in ~/.local/bin"',
        },
        macos: {
          pluginPath: "~/Documents/Roblox/Plugins",
          configPath: "~/Library/Application Support/Darkmatter/mcp_config.json",
          cmd: 'p="$HOME/Documents/Roblox/Plugins"; mkdir -p "$p" && echo "OK: plugins=$p"',
        },
      },
      tools: [
        { name: "studio_tree", description: "Inspect the active DataModel hierarchy.", risk: "read", defaultArgs: { path: "game.Workspace", depth: 2 } },
        { name: "studio_get_script", description: "Read source of a Luau Script or ModuleScript.", risk: "read", defaultArgs: { path: "game.ServerScriptService.Main" } },
        { name: "studio_set_script", description: "Update source code on a Luau script instance.", risk: "write", defaultArgs: { path: "game.ServerScriptService.Main", source: "-- updated" } },
        { name: "studio_get_props", description: "Read properties of a selected Instance.", risk: "read", defaultArgs: { path: "game.Workspace.Baseplate" } },
        { name: "studio_set_props", description: "Set properties on an Instance.", risk: "write", defaultArgs: { path: "game.Workspace.Baseplate", props: { Anchored: true } } },
        { name: "studio_playtest", description: "Start or stop a Studio playtest session.", risk: "exec", defaultArgs: { action: "start" } },
        { name: "studio_console", description: "Read recent Output console messages.", risk: "read", defaultArgs: { limit: 50 } },
      ],
    },
    {
      id: "holywisp",
      name: "holyWisp",
      category: "infra-ops",
      categoryLabel: "Infra & Ops",
      flagship: true,
      isLocal: true,
      transport: "Same-origin",
      command: "holywisp-mcp",
      endpoint: "/api/mcp/holywisp/",
      description: "Manage edge sandboxes, run remote exec, check DNS/TLS, and deploy sites.",
      osBadges: ["Win", "Linux", "macOS"],
      envKeys: ["HOLYWISP_PROFILE"],
      setup: {
        windows: {
          pluginPath: "%LOCALAPPDATA%\\holyWisp\\bin\\holywisp-mcp.exe",
          configPath: "%APPDATA%\\Darkmatter\\mcp_config.json",
          cmd: '$b=Get-Command holywisp-mcp -ErrorAction SilentlyContinue; if ($b) { Write-Host "OK: $($b.Source)" } else { Write-Host "INFO: browser uses /api/mcp/holywisp/" }',
        },
        linux: {
          pluginPath: "~/.local/bin/holywisp-mcp",
          configPath: "~/.config/darkmatter/mcp_config.json",
          cmd: 'command -v holywisp-mcp >/dev/null 2>&1 && echo "OK: $(command -v holywisp-mcp)" || echo "INFO: browser uses /api/mcp/holywisp/"',
        },
        macos: {
          pluginPath: "~/.local/bin/holywisp-mcp",
          configPath: "~/Library/Application Support/Darkmatter/mcp_config.json",
          cmd: 'command -v holywisp-mcp >/dev/null 2>&1 && echo "OK: $(command -v holywisp-mcp)" || echo "INFO: browser uses /api/mcp/holywisp/"',
        },
      },
      tools: [
        { name: "hw_env_list", description: "List active edge sandboxes.", risk: "read", defaultArgs: {} },
        { name: "hw_env_create", description: "Provision a new isolated edge sandbox.", risk: "write", defaultArgs: { name: "preview" } },
        { name: "hw_env_destroy", description: "Destroy a sandbox environment.", risk: "destructive", defaultArgs: { id: "" } },
        { name: "hw_env_start_dev", description: "Start a dev server inside a sandbox.", risk: "exec", defaultArgs: { id: "" } },
        { name: "hw_env_url", description: "Resolve the live URL of a sandbox.", risk: "read", defaultArgs: { id: "" } },
        { name: "hw_env_exec", description: "Run a bounded command inside a sandbox.", risk: "exec", defaultArgs: { id: "", command: "uname -a" } },
        { name: "hw_deploy", description: "Trigger a production deployment.", risk: "destructive", defaultArgs: { target: "" } },
        { name: "hw_edge_reload", description: "Reload edge proxy configuration.", risk: "write", defaultArgs: {} },
        { name: "hw_ci_latest", description: "Fetch latest CI workflow status.", risk: "read", defaultArgs: {} },
        { name: "hw_dns_list", description: "List DNS records for configured zones.", risk: "read", defaultArgs: {} },
        { name: "hw_tls_check", description: "Verify TLS certificate health and expiry.", risk: "read", defaultArgs: {} },
        { name: "hw_site_status", description: "Check HTTP status of edge sites.", risk: "read", defaultArgs: {} },
      ],
    },
    {
      id: "github",
      name: "GitHub",
      category: "infra-ops",
      categoryLabel: "Infra & Ops",
      flagship: false,
      isLocal: false,
      transport: "HTTP",
      endpoint: "https://api.githubcopilot.com/mcp/",
      description: "Read repos, diff pull requests, triage issues, and inspect Actions runs.",
      osBadges: ["Cloud HTTP"],
      envKeys: ["GITHUB_TOKEN"],
      setup: {
        windows: { pluginPath: "Cloud Streamable HTTP", configPath: "%APPDATA%\\Darkmatter\\mcp_config.json", cmd: 'Write-Host "Configure GITHUB_TOKEN in Auth & Env (masked)"' },
        linux: { pluginPath: "Cloud Streamable HTTP", configPath: "~/.config/darkmatter/mcp_config.json", cmd: 'echo "Configure GITHUB_TOKEN in Auth & Env (masked)"' },
        macos: { pluginPath: "Cloud Streamable HTTP", configPath: "~/Library/Application Support/Darkmatter/mcp_config.json", cmd: 'echo "Configure GITHUB_TOKEN in Auth & Env (masked)"' },
      },
      tools: [
        { name: "gh_get_repo", description: "Fetch repository metadata.", risk: "read", defaultArgs: { owner: "", repo: "" } },
        { name: "gh_list_prs", description: "List pull requests for a repository.", risk: "read", defaultArgs: { owner: "", repo: "", state: "open" } },
        { name: "gh_get_pr_diff", description: "Read diff hunks for a pull request.", risk: "read", defaultArgs: { owner: "", repo: "", number: 1 } },
        { name: "gh_list_issues", description: "List issues matching a query.", risk: "read", defaultArgs: { owner: "", repo: "" } },
        { name: "gh_create_issue", description: "Open a new repository issue.", risk: "write", defaultArgs: { owner: "", repo: "", title: "" } },
        { name: "gh_list_runs", description: "Inspect recent Actions workflow runs.", risk: "read", defaultArgs: { owner: "", repo: "" } },
      ],
    },
    {
      id: "cloudflare",
      name: "Cloudflare",
      category: "infra-ops",
      categoryLabel: "Infra & Ops",
      flagship: false,
      isLocal: false,
      transport: "HTTP",
      endpoint: "https://bindings.mcp.cloudflare.com/mcp",
      description: "Query DNS zones, inspect Workers logs, manage KV, and purge edge cache.",
      osBadges: ["Cloud HTTP"],
      envKeys: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"],
      setup: {
        windows: { pluginPath: "Cloud Streamable HTTP", configPath: "%APPDATA%\\Darkmatter\\mcp_config.json", cmd: 'Write-Host "Configure CLOUDFLARE_API_TOKEN in Auth & Env (masked)"' },
        linux: { pluginPath: "Cloud Streamable HTTP", configPath: "~/.config/darkmatter/mcp_config.json", cmd: 'echo "Configure CLOUDFLARE_API_TOKEN in Auth & Env (masked)"' },
        macos: { pluginPath: "Cloud Streamable HTTP", configPath: "~/Library/Application Support/Darkmatter/mcp_config.json", cmd: 'echo "Configure CLOUDFLARE_API_TOKEN in Auth & Env (masked)"' },
      },
      tools: [
        { name: "cf_list_zones", description: "List DNS zones on the account.", risk: "read", defaultArgs: {} },
        { name: "cf_dns_records", description: "List DNS records inside a zone.", risk: "read", defaultArgs: { zone_id: "" } },
        { name: "cf_list_workers", description: "List deployed Workers scripts.", risk: "read", defaultArgs: {} },
        { name: "cf_kv_get", description: "Read a value from a KV namespace.", risk: "read", defaultArgs: { namespace_id: "", key: "" } },
        { name: "cf_purge_cache", description: "Purge cached URLs for a zone.", risk: "write", defaultArgs: { zone_id: "", purge_everything: false } },
      ],
    },
    {
      id: "chrome-devtools",
      name: "Chrome DevTools",
      category: "browser-web",
      categoryLabel: "Browser & Web",
      flagship: false,
      isLocal: true,
      transport: "stdio",
      command: "chrome-devtools-mcp --isolated",
      endpoint: "local://darkmatter-daemon/chrome-devtools",
      description: "Capture traces, inspect DOM/CSS, monitor network, and evaluate console state.",
      osBadges: ["Win", "Linux", "macOS"],
      envKeys: ["CHROME_PATH"],
      setup: {
        windows: { pluginPath: "%APPDATA%\\Darkmatter\\mcp_config.json", configPath: "%APPDATA%\\Darkmatter\\mcp_config.json", cmd: 'Get-Command chrome-devtools-mcp -ErrorAction SilentlyContinue' },
        linux: { pluginPath: "~/.config/darkmatter/mcp_config.json", configPath: "~/.config/darkmatter/mcp_config.json", cmd: 'command -v chrome-devtools-mcp || echo "Install chrome-devtools-mcp in ~/.local/bin"' },
        macos: { pluginPath: "~/Library/Application Support/Darkmatter/mcp_config.json", configPath: "~/Library/Application Support/Darkmatter/mcp_config.json", cmd: 'command -v chrome-devtools-mcp || echo "Install chrome-devtools-mcp in ~/.local/bin"' },
      },
      tools: [
        { name: "cdp_list_pages", description: "List open browser pages.", risk: "read", defaultArgs: {} },
        { name: "cdp_navigate", description: "Navigate the active page to a URL.", risk: "write", defaultArgs: { url: "https://example.com" } },
        { name: "cdp_screenshot", description: "Capture a screenshot of the active viewport.", risk: "read", defaultArgs: { fullPage: false } },
        { name: "cdp_network_list", description: "Inspect recent network requests.", risk: "read", defaultArgs: {} },
        { name: "cdp_console_logs", description: "Read recent console messages.", risk: "read", defaultArgs: {} },
        { name: "cdp_eval", description: "Evaluate JavaScript in the page context.", risk: "exec", defaultArgs: { expression: "document.title" } },
      ],
    },
    {
      id: "postgres",
      name: "Postgres",
      category: "databases",
      categoryLabel: "Databases",
      flagship: false,
      isLocal: true,
      transport: "stdio",
      command: "postgres-mcp --readonly",
      endpoint: "local://darkmatter-daemon/postgres",
      description: "Inspect schemas, run read-only SQL queries, explain plans, and check table stats.",
      osBadges: ["Win", "Linux", "macOS"],
      envKeys: ["DATABASE_URL"],
      setup: {
        windows: { pluginPath: "%APPDATA%\\Darkmatter\\mcp_config.json", configPath: "%APPDATA%\\Darkmatter\\mcp_config.json", cmd: 'Write-Host "Set DATABASE_URL in Auth & Env (masked)"' },
        linux: { pluginPath: "~/.config/darkmatter/mcp_config.json", configPath: "~/.config/darkmatter/mcp_config.json", cmd: 'echo "Set DATABASE_URL in Auth & Env (masked)"' },
        macos: { pluginPath: "~/Library/Application Support/Darkmatter/mcp_config.json", configPath: "~/Library/Application Support/Darkmatter/mcp_config.json", cmd: 'echo "Set DATABASE_URL in Auth & Env (masked)"' },
      },
      tools: [
        { name: "pg_list_tables", description: "List tables and row estimates.", risk: "read", defaultArgs: { schema: "public" } },
        { name: "pg_describe_table", description: "Inspect columns, types, and indexes.", risk: "read", defaultArgs: { table: "" } },
        { name: "pg_query", description: "Run a read-only SQL SELECT query.", risk: "read", defaultArgs: { sql: "SELECT 1 AS ok;" } },
        { name: "pg_explain", description: "Run EXPLAIN on a SQL query.", risk: "read", defaultArgs: { sql: "SELECT 1;" } },
        { name: "pg_stats", description: "Inspect table size and vacuum statistics.", risk: "read", defaultArgs: {} },
      ],
    },
  ]);

  /* ---------------- SVG Helpers (zero innerHTML) ---------------- */

  function el(doc, tag, attrs, text) {
    const node = doc.createElement(tag);
    if (attrs) {
      const keys = Object.keys(attrs);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const v = attrs[k];
        if (v === undefined || v === null || v === false) continue;
        if (k === "className") node.setAttribute("class", String(v));
        else if (k === "value") node.value = String(v);
        else if (v === true) node.setAttribute(k, "");
        else node.setAttribute(k, String(v));
      }
    }
    if (text !== undefined && text !== null) {
      node.textContent = String(text);
    }
    return node;
  }

  function svgEl(doc, tag, attrs) {
    const node = doc.createElementNS(SVG_NS, tag);
    if (attrs) {
      const keys = Object.keys(attrs);
      for (let i = 0; i < keys.length; i++) {
        node.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    return node;
  }

  function iconBaseKind(kind) {
    return String(kind || "").replace(/-mcp$/, "");
  }

  function buildSvgIcon(doc, kind, size) {
    const s = size || 28;
    const base = iconBaseKind(kind);

    if (base === "ida-pro") {
      const svg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: String(s),
        height: String(s),
        viewBox: "0 0 32 32",
        fill: "none",
        "aria-hidden": "true",
      });
      svg.appendChild(svgEl(doc, "rect", { x: "2", y: "2", width: "28", height: "28", rx: "7", fill: "#1f120b" }));
      svg.appendChild(svgEl(doc, "polygon", { points: "16,5 25.5,10.5 25.5,21.5 16,27 6.5,21.5 6.5,10.5", fill: "#e8590c" }));
      svg.appendChild(svgEl(doc, "polygon", { points: "16,5 25.5,10.5 16,16 6.5,10.5", fill: "#ffa94d" }));
      svg.appendChild(svgEl(doc, "polygon", { points: "16,16 25.5,10.5 25.5,21.5 16,27", fill: "#c2410c" }));
      svg.appendChild(svgEl(doc, "path", { d: "M16 11.2v9.6M11.6 13.7l4.4 2.5 4.4-2.5", stroke: "#ffffff", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round" }));
      return svg;
    }

    if (base === "roblox-studio") {
      const svg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: String(s),
        height: String(s),
        viewBox: "0 0 32 32",
        fill: "none",
        "aria-hidden": "true",
      });
      svg.appendChild(svgEl(doc, "path", {
        "fill-rule": "evenodd",
        "clip-rule": "evenodd",
        d: "M9.6 3.5L28.5 8.6L22.4 28.5L3.5 23.4L9.6 3.5ZM14.2 13.1L19.1 14.4L17.8 19.3L12.9 18L14.2 13.1Z",
        fill: "#00a2ff",
      }));
      return svg;
    }

    if (base === "holywisp") {
      return el(doc, "img", {
        src: "/assets/plugins/holywisp-29fdbb4826.png",
        alt: "",
        width: String(s),
        height: String(s),
        draggable: "false",
        "aria-hidden": "true",
        style: `width:${s}px;height:${s}px;display:block;object-fit:contain;border-radius:22%;`,
      });
    }

    if (base === "github") {
      /* Verbatim Octocat path from web/ui/assets/plugins/github-d01c2b8fc5.svg */
      const svg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: String(s),
        height: String(s),
        viewBox: "-2.3 -2.7 36.6 36.6",
        fill: "none",
        "aria-hidden": "true",
      });
      svg.appendChild(svgEl(doc, "path", {
        "fill-rule": "evenodd",
        "clip-rule": "evenodd",
        fill: "#f5f5f7",
        d: "M16 0C7.16 0 0 7.16 0 16C0 23.08 4.58 29.06 10.94 31.18C11.74 31.32 12.04 30.84 12.04 30.42C12.04 30.04 12.02 28.78 12.02 27.44C8 28.18 6.96 26.46 6.64 25.56C6.46 25.1 5.68 23.68 5 23.3C4.44 23 3.64 22.26 4.98 22.24C6.24 22.22 7.14 23.4 7.44 23.88C8.88 26.3 11.18 25.62 12.1 25.2C12.24 24.16 12.66 23.46 13.12 23.06C9.56 22.66 5.84 21.28 5.84 15.16C5.84 13.42 6.46 11.98 7.48 10.86C7.32 10.46 6.76 8.82 7.64 6.62C7.64 6.62 8.98 6.2 12.04 8.26C13.32 7.9 14.68 7.72 16.04 7.72C17.4 7.72 18.76 7.9 20.04 8.26C23.1 6.18 24.44 6.62 24.44 6.62C25.32 8.82 24.76 10.46 24.6 10.86C25.62 11.98 26.24 13.4 26.24 15.16C26.24 21.3 22.5 22.66 18.94 23.06C19.52 23.56 20.02 24.52 20.02 26.02C20.02 28.16 20 29.88 20 30.42C20 30.84 20.3 31.34 21.1 31.18C27.42 29.06 32 23.06 32 16C32 7.16 24.84 0 16 0V0Z",
      }));
      return svg;
    }

    if (base === "cloudflare") {
      const svg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: String(s),
        height: String(s),
        viewBox: "0 0 32 32",
        fill: "none",
        "aria-hidden": "true",
      });
      svg.appendChild(svgEl(doc, "path", {
        fill: "#f38020",
        d: "M22.2 22.5H6.9c-2.2 0-3.9-1.7-3.9-3.9 0-1.9 1.4-3.5 3.3-3.8.5-3.2 3.2-5.6 6.5-5.6 2.8 0 5.3 1.8 6.2 4.4.6-.3 1.2-.4 1.9-.4 2.5 0 4.5 2 4.6 4.5.1.1-1.3 4.8-3.3 4.8z",
      }));
      svg.appendChild(svgEl(doc, "path", {
        fill: "#faae40",
        d: "M22.6 13.7c-.4 0-.8.1-1.2.2 1.2 1.1 2 2.7 2 4.5 0 1.6-.6 3-1.6 4.1h4.1c1.7 0 3.1-1.4 3.1-3.1 0-1.6-1.2-2.9-2.7-3.1-.3-1.5-1.9-2.6-3.7-2.6z",
      }));
      return svg;
    }

    if (base === "chrome-devtools") {
      /* Verbatim 4-color Chrome ring from web/ui/assets/plugins/chrome-devtools-436fb1eb56.svg */
      const svg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: String(s),
        height: String(s),
        viewBox: "0 0 192 192",
        fill: "none",
        "aria-hidden": "true",
      });
      svg.appendChild(svgEl(doc, "path", {
        fill: "#ea4335",
        d: "M19.79,51.98l12.13,37.01l25.98,29L96,52l76.21-0.01C156.99,25.69,128.56,8,96,8 C63.44,8,35.01,25.69,19.79,51.98z",
      }));
      svg.appendChild(svgEl(doc, "path", {
        fill: "#34a853",
        d: "M95.99,184l25.98-29.01l12.12-37l-76.2,0 l-38.11-66c-15.16,26.33-16.27,59.8,0.01,88C36.08,168.19,65.62,183.97,95.99,184z",
      }));
      svg.appendChild(svgEl(doc, "path", {
        fill: "#fbbc04",
        d: "M172.21,52L96,52l38.1,66L96,184 c30.38-0.03,59.92-15.81,76.2-44.01C188.48,111.79,187.37,78.32,172.21,52z",
      }));
      svg.appendChild(svgEl(doc, "ellipse", { cx: "96", cy: "95.99", fill: "#ffffff", rx: "43.99", ry: "44" }));
      svg.appendChild(svgEl(doc, "ellipse", { cx: "96", cy: "95.99", fill: "#1a73e8", rx: "35.74", ry: "35.75" }));
      return svg;
    }

    if (base === "postgres") {
      const svg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: String(s),
        height: String(s),
        viewBox: "0 0 32 32",
        fill: "none",
        "aria-hidden": "true",
      });
      svg.appendChild(svgEl(doc, "path", {
        fill: "#336791",
        d: "M16.1 4.5c-4.9 0-8.6 3.1-9.4 7.3-.5 2.7.2 6.6 2 8.7.9 1.1 2.2 1.6 3.4 1.3 1.1-.3 1.6-1.1 1.7-2.2l.4 5.2c.1 1.6 1.3 2.7 2.8 2.7 1.3 0 2.4-.9 2.6-2.3l.4-2.8c1.5-.3 3.1-1.3 4.1-2.8 1.5-2.2 2-5.4 1.4-8.1-.9-4.1-4.5-7-9.4-7z",
      }));
      svg.appendChild(svgEl(doc, "path", {
        stroke: "#ffffff",
        "stroke-width": "1.35",
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
        d: "M12.2 11.4c-.9.3-1.6 1.1-1.7 2.3-.1 1.4.4 3.4 1.5 4.2M19.8 11.4c1 .4 1.7 1.3 1.7 2.7 0 2-1.1 3.7-2.8 4.4M14.4 14.5v7.6M17.2 14.5v6.2",
      }));
      svg.appendChild(svgEl(doc, "circle", { cx: "13.3", cy: "11.5", r: "0.9", fill: "#ffffff" }));
      svg.appendChild(svgEl(doc, "circle", { cx: "18.6", cy: "11.5", r: "0.9", fill: "#ffffff" }));
      svg.appendChild(svgEl(doc, "path", {
        stroke: "#ffffff",
        "stroke-width": "1.3",
        "stroke-linecap": "round",
        d: "M14.6 18.7c-.6.8-1.4 1.1-2.2.9M17.2 18.7c.7.9 1.6 1.2 2.4.8",
      }));
      return svg;
    }

    if (base === "filesystem") {
      const svg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: String(s),
        height: String(s),
        viewBox: "0 0 32 32",
        fill: "none",
        "aria-hidden": "true",
      });
      svg.appendChild(svgEl(doc, "path", {
        fill: "#60a5fa",
        d: "M4 9.5A2.5 2.5 0 0 1 6.5 7h5.3l2.2 2.5h11.5A2.5 2.5 0 0 1 28 12v11.5a2.5 2.5 0 0 1-2.5 2.5h-19A2.5 2.5 0 0 1 4 23.5v-14z",
      }));
      svg.appendChild(svgEl(doc, "path", {
        fill: "#93c5fd",
        d: "M4 13h24v10.5a2.5 2.5 0 0 1-2.5 2.5h-19A2.5 2.5 0 0 1 4 23.5V13z",
      }));
      return svg;
    }

    if (base === "plus-16") {
      const pSvg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: "16",
        height: "16",
        viewBox: "0 -960 960 960",
        fill: "currentColor",
        "aria-hidden": "true",
        class: "-mr-1",
      });
      pSvg.appendChild(svgEl(doc, "path", {
        d: "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z",
      }));
      return pSvg;
    }

    if (base === "plus-22") {
      const pSvg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: "22",
        height: "22",
        viewBox: "0 -960 960 960",
        fill: "currentColor",
        "aria-hidden": "true",
      });
      pSvg.appendChild(svgEl(doc, "path", {
        d: "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z",
      }));
      return pSvg;
    }

    if (base === "more-vert-22") {
      const mSvg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: "22",
        height: "22",
        viewBox: "0 -960 960 960",
        fill: "currentColor",
        "aria-hidden": "true",
      });
      mSvg.appendChild(svgEl(doc, "path", {
        d: "M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z",
      }));
      return mSvg;
    }

    if (base === "search-16") {
      const sSvg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: "16",
        height: "16",
        viewBox: "0 -960 960 960",
        fill: "currentColor",
        "aria-hidden": "true",
        class: "absolute left-2 text-muted-foreground",
      });
      sSvg.appendChild(svgEl(doc, "path", {
        d: "M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z",
      }));
      return sSvg;
    }

    if (base === "filter-16") {
      const fSvg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: "16",
        height: "16",
        viewBox: "0 -960 960 960",
        fill: "currentColor",
        "aria-hidden": "true",
      });
      fSvg.appendChild(svgEl(doc, "path", {
        d: "M441.15-260q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T441.15-320h77.31q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T518.46-260H441.15Zm-155-190q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T286.15-510H673.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T673.46-450H286.15ZM170-640q-12.75,0-21.37-8.63T140-670.01t8.62-21.37T170-700h620q12.75,0 21.37,8.63T820-669.99t-8.62,21.37T790-640H170Z",
      }));
      return fSvg;
    }

    if (base === "spotlight-ring") {
      const rSvg = svgEl(doc, "svg", {
        "aria-hidden": "true",
        class: "agy-spotlight-ring-svg pointer-events-none overflow-visible",
        style: "position:absolute;inset:0px;width:100%;height:100%;opacity:1;",
      });
      rSvg.appendChild(svgEl(doc, "rect", {
        x: "0",
        y: "0",
        width: "100%",
        height: "100%",
        rx: "18",
        ry: "18",
        fill: "none",
        "stroke-width": "2.5",
        style: "stroke:var(--agy-m3-accent,var(--primary,#d6006c));stroke-opacity:0.24;",
      }));
      rSvg.appendChild(svgEl(doc, "rect", {
        x: "0",
        y: "0",
        width: "100%",
        height: "100%",
        rx: "18",
        ry: "18",
        fill: "none",
        "stroke-width": "2.5",
        "stroke-linecap": "round",
        pathLength: "100",
        "stroke-dasharray": "100",
        class: "agy-spotlight-progress-ring agy-spotlight-progress-running",
        style: "stroke:var(--agy-m3-accent,var(--primary,#d6006c));",
      }));
      return rSvg;
    }

    const svg = svgEl(doc, "svg", {
      xmlns: SVG_NS,
      width: String(s),
      height: String(s),
      viewBox: "0 0 24 24",
      fill: "none",
      "stroke-width": "1.8",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    });

    if (base === "search") {
      svg.setAttribute("stroke", "currentColor");
      svg.appendChild(svgEl(doc, "circle", { cx: "11", cy: "11", r: "7" }));
      svg.appendChild(svgEl(doc, "path", { d: "M20 20l-4-4" }));
    } else if (base === "close") {
      svg.setAttribute("stroke", "currentColor");
      svg.appendChild(svgEl(doc, "path", { d: "M18 6L6 18M6 6l12 12" }));
    } else {
      /* Custom / generic MCP plug-node mark */
      svg.setAttribute("stroke", "currentColor");
      svg.appendChild(svgEl(doc, "circle", { cx: "12", cy: "12", r: "3.2" }));
      svg.appendChild(svgEl(doc, "circle", { cx: "5.5", cy: "6.5", r: "1.8" }));
      svg.appendChild(svgEl(doc, "circle", { cx: "18.5", cy: "6.5", r: "1.8" }));
      svg.appendChild(svgEl(doc, "circle", { cx: "12", cy: "19.5", r: "1.8" }));
      svg.appendChild(svgEl(doc, "path", { d: "M7 7.8l2.6 2.2M17 7.8l-2.6 2.2M12 15.2v2.5" }));
    }
    return svg;
  }

  /* ---------------- Utilities & Security ---------------- */

  function detectClientOs() {
    try {
      const saved = globalScope.localStorage && globalScope.localStorage.getItem(OS_KEY);
      if (saved === "windows" || saved === "linux" || saved === "macos") return saved;
    } catch (_) {}
    const nav = globalScope.navigator || {};
    const raw = String(
      (nav.userAgentData && nav.userAgentData.platform) ||
      nav.platform ||
      nav.userAgent ||
      ""
    ).toLowerCase();
    if (raw.includes("win")) return "windows";
    if (raw.includes("mac") || raw.includes("darwin")) return "macos";
    return "linux";
  }

  function isLoopbackHost(host) {
    const h = String(host || "").toLowerCase();
    return h === "127.0.0.1" || h === "localhost" || h === "::1" || h === "[::1]";
  }

  function validateEndpointUrl(raw) {
    const s = String(raw || "").trim();
    if (!s) return { ok: false, error: "Endpoint URL is required." };
    if (s.startsWith("/api/mcp/")) {
      if (s.includes("?") || s.includes("#")) {
        return { ok: false, error: "Same-origin paths must not include query strings or fragments." };
      }
      return { ok: true, url: s };
    }
    let parsed;
    try {
      parsed = new URL(s);
    } catch (_) {
      return { ok: false, error: "Enter a valid https:// URL (or http://localhost for local endpoints)." };
    }
    if (parsed.username || parsed.password) {
      return { ok: false, error: "URL must not embed credentials." };
    }
    if (parsed.protocol === "https:") return { ok: true, url: parsed.toString() };
    if (parsed.protocol === "http:" && isLoopbackHost(parsed.hostname)) {
      return { ok: true, url: parsed.toString() };
    }
    return { ok: false, error: "Only https:// URLs or loopback http://localhost endpoints are allowed." };
  }

  function redactValue(value, depth) {
    const d = depth || 0;
    if (d > 6) return "[DEPTH_LIMIT]";
    if (value === null || value === undefined) return value;
    if (typeof value === "string") {
      if (/^(Bearer|Basic)\s+\S+/i.test(value)) return "[REDACTED]";
      if (/^(dm1\.|ghp_|gho_|sk-|cfut_)/i.test(value)) return "[REDACTED]";
      return value.length > 400 ? value.slice(0, 400) + "...[TRUNCATED]" : value;
    }
    if (typeof value !== "object") return value;
    if (Array.isArray(value)) {
      return value.slice(0, 20).map(function (item) {
        return redactValue(item, d + 1);
      });
    }
    const out = {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (SECRET_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redactValue(value[k], d + 1);
      }
    }
    return out;
  }

  function safeJsonStringify(obj) {
    try {
      return JSON.stringify(obj, null, 2);
    } catch (_) {
      return String(obj);
    }
  }

  function slugify(str) {
    return String(str || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48);
  }

  function loadJsonStorage(key, fallback) {
    try {
      if (!globalScope.localStorage) return fallback;
      const raw = globalScope.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      if (parsed === null || parsed === undefined) return fallback;
      if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
      if (fallback && typeof fallback === "object" && !Array.isArray(fallback)) {
        if (typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
      }
      return parsed;
    } catch (_) {
      return fallback;
    }
  }

  function saveJsonStorage(key, val) {
    try {
      if (globalScope.localStorage) {
        globalScope.localStorage.setItem(key, JSON.stringify(val));
      }
    } catch (_) {}
  }

  function shouldUseCustom() {
    try {
      const applier = globalScope.CSGVdomApplier;
      return Boolean(
        applier &&
        typeof applier.shouldUseCustom === "function" &&
        applier.shouldUseCustom("mcp-hub")
      );
    } catch (_) {
      return false;
    }
  }

  function normalizeConnector(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = slugify(raw.id || raw.slug || raw.name);
    if (!id || id === "custom-mcp") return null;
    const rawTools = Array.isArray(raw.tools) && raw.tools.length
      ? raw.tools
      : Array.isArray(raw.previewTools)
        ? raw.previewTools
        : [];
    const tools = rawTools.map(function (t) {
      if (typeof t === "string") {
        const isWrite = /(rename|set_|create|destroy|delete|write|deploy|exec|run|purge|reload|playtest)/i.test(t);
        return { name: t, description: "MCP tool", risk: isWrite ? "write" : "read", defaultArgs: {} };
      }
      return {
        name: String(t.name || "tool"),
        description: String(t.description || ""),
        risk: String(t.risk || "read"),
        defaultArgs: t.defaultArgs || t.exampleArgs || {},
        inputSchema: t.inputSchema || null,
      };
    });
    const transport = String(raw.transport || raw.defaultTransport || "HTTP");
    const catRaw = String(raw.category || "infra-ops");
    const catSlug = slugify(catRaw.replace(/&/g, " "));
    const envKeys = Array.isArray(raw.envKeys)
      ? raw.envKeys
      : Array.isArray(raw.envVars)
        ? raw.envVars.map(function (ev) { return typeof ev === "string" ? ev : String(ev.name || ""); }).filter(Boolean)
        : [];
    const setup = raw.setup || (raw.pluginPaths ? {
      windows: { pluginPath: raw.pluginPaths.windows || "", configPath: "%APPDATA%\\Darkmatter\\mcp_config.json", cmd: "" },
      linux: { pluginPath: raw.pluginPaths.linux || "", configPath: "~/.config/darkmatter/mcp_config.json", cmd: "" },
      macos: { pluginPath: raw.pluginPaths.macos || "", configPath: "~/Library/Application Support/Darkmatter/mcp_config.json", cmd: "" },
    } : null);
    const argsStr = Array.isArray(raw.args) && raw.args.length ? " " + raw.args.join(" ") : "";
    return {
      id: id,
      name: String(raw.name || raw.displayName || id),
      category: catSlug || "infra-ops",
      categoryLabel: String(raw.categoryLabel || raw.category || "Custom"),
      flagship: Boolean(raw.flagship || raw.featured),
      isLocal: Boolean(raw.isLocal || transport === "stdio" || transport === "daemon"),
      isCustom: Boolean(raw.isCustom),
      transport: transport,
      command: raw.command ? String(raw.command) + (raw.command.includes(" ") ? "" : argsStr) : "",
      endpoint: raw.endpoint || raw.url ? String(raw.endpoint || raw.url) : "",
      description: String(raw.description || "Custom MCP server connector."),
      osBadges: Array.isArray(raw.osBadges) && raw.osBadges.length
        ? raw.osBadges
        : (transport === "http" || transport === "HTTP" || transport === "streamable-http")
          ? ["Cloud HTTP"]
          : ["Win", "Linux", "macOS"],
      envKeys: envKeys,
      setup: setup,
      tools: tools,
    };
  }

  function defaultPermForTool(tool) {
    if (tool && (tool.risk === "write" || tool.risk === "exec" || tool.risk === "destructive")) {
      return "ask";
    }
    return "allow";
  }

  function statusLabel(status) {
    switch (status) {
      case "connected": return "Connected";
      case "connecting":
      case "probing": return "Connecting...";
      case "needs-daemon": return "Needs daemon";
      case "auth-required": return "Auth required";
      case "error": return "Error";
      default: return "Ready";
    }
  }

  function buildConfigSnippet(connector) {
    const entry = connector.transport === "stdio"
      ? { command: (connector.command || connector.id).split(/\s+/)[0], args: (connector.command || "").split(/\s+/).slice(1) }
      : { url: connector.endpoint || ("https://example.invalid/mcp/" + connector.id) };
    const cfg = { mcpServers: {} };
    cfg.mcpServers[connector.id] = entry;
    return safeJsonStringify(cfg);
  }

  /* ---------------- Controller Factory ---------------- */

  function createController(containerEl, opts) {
    const doc = (containerEl && containerEl.ownerDocument) || globalScope.document;
    const options = opts || {};

    if (containerEl && containerEl._csgMcpController) {
      const existing = containerEl._csgMcpController;
      if (!options.forceRemount) {
        const nextSlug = options.initialSlug || options.slug;
        if (nextSlug && typeof existing.openDrawer === "function") {
          existing.openDrawer(String(nextSlug));
        } else if (typeof existing.render === "function") {
          existing.render();
        }
        return existing;
      }
      if (typeof existing.destroy === "function") existing.destroy();
    }

    const state = {
      query: "",
      filter: "all",
      os: detectClientOs(),
      daemonOnline: false,
      daemonChecked: false,
      connectors: [],
      customConnectors: loadJsonStorage(CUSTOM_KEY, []),
      statuses: {},
      latencies: {},
      logs: {},
      perms: loadJsonStorage(PERMS_KEY, {}),
      authDrafts: {},
      selectedId: null,
      drawerOpen: false,
      drawerTab: "overview",
      toolSearch: "",
      expandedTool: null,
      toolArgs: {},
      toolResults: {},
      modalOpen: false,
      modalTab: "http",
      modalError: "",
      modalDraft: { name: "", target: "", json: "" },
      filterOpen: false,
      activeFeaturedIdx: 0,
      toastMsg: "",
      toastTimer: null,
      refreshing: false,
      abMode: shouldUseCustom() ? "custom" : "js",
    };
    const runtimeSecrets = {};
    let spotlightTimer = null;
    let spotlightHovered = false;
    let spotlightHostEl = null;
    let spotlightRingEl = null;
    let drawerCloseTimer = null;
    let modalCloseTimer = null;

    function prefersReducedMotion() {
      try {
        return Boolean(
          globalScope.matchMedia &&
          globalScope.matchMedia("(prefers-reduced-motion: reduce)").matches
        );
      } catch (_) {
        return false;
      }
    }

    function setFilterMenuOpen(open) {
      state.filterOpen = Boolean(open);
      const btn = containerEl && containerEl.querySelector
        ? containerEl.querySelector('[data-testid="marketplace-filter-button"]')
        : null;
      const menu = containerEl && containerEl.querySelector
        ? containerEl.querySelector('[data-testid="marketplace-filter-menu"]')
        : null;
      if (btn) btn.setAttribute("aria-expanded", state.filterOpen ? "true" : "false");
      if (menu) {
        menu.setAttribute("data-open", state.filterOpen ? "true" : "false");
        menu.classList.toggle("hidden", !state.filterOpen);
        menu.removeAttribute("hidden");
      }
    }

    function getEngine() {
      return globalScope.CSGMcpHubEngine || null;
    }

    function getCatalog() {
      return globalScope.CSGMcpConnectorsCatalog || null;
    }

    function loadConnectors() {
      const cat = getCatalog();
      let base = [];
      if (cat && typeof cat.listConnectors === "function") {
        base = cat.listConnectors();
      } else if (cat && Array.isArray(cat.CONNECTORS)) {
        base = cat.CONNECTORS;
      } else {
        base = FALLBACK_CONNECTORS;
      }
      const seen = {};
      const merged = [];
      const addList = function (list, markCustom) {
        for (let i = 0; i < list.length; i++) {
          const item = normalizeConnector(list[i]);
          if (!item || seen[item.id]) continue;
          if (markCustom) item.isCustom = true;
          seen[item.id] = true;
          merged.push(item);
        }
      };
      addList(base, false);
      if (Array.isArray(state.customConnectors)) {
        addList(state.customConnectors, true);
      }
      state.connectors = merged;
    }

    function getConnector(id) {
      for (let i = 0; i < state.connectors.length; i++) {
        if (state.connectors[i].id === id) return state.connectors[i];
      }
      return null;
    }

    function getStatus(id) {
      const engine = getEngine();
      if (engine && typeof engine.getServer === "function") {
        const srv = engine.getServer(id);
        if (srv && srv.state) return String(srv.state);
      }
      if (engine && typeof engine.getStatus === "function") {
        const es = engine.getStatus(id);
        if (es && typeof es === "object" && (es.status || es.state)) return String(es.status || es.state);
        if (typeof es === "string") return es;
      }
      return state.statuses[id] || "disconnected";
    }

    function getLatency(id) {
      const engine = getEngine();
      if (engine && typeof engine.getServer === "function") {
        const srv = engine.getServer(id);
        if (srv && typeof srv.latencyMs === "number") return srv.latencyMs;
      }
      if (engine && typeof engine.getStatus === "function") {
        const es = engine.getStatus(id);
        if (es && typeof es.latencyMs === "number") return es.latencyMs;
      }
      return state.latencies[id];
    }

    function pushLog(serverId, dir, method, rpcId, latencyMs, payload) {
      if (!state.logs[serverId]) state.logs[serverId] = [];
      const list = state.logs[serverId];
      const now = new Date();
      const ts = now.toISOString().slice(11, 23);
      list.push({
        ts: ts,
        dir: dir,
        method: method,
        id: rpcId,
        latencyMs: typeof latencyMs === "number" ? Math.round(latencyMs) : null,
        payload: redactValue(payload),
      });
      while (list.length > LOG_RING_MAX) list.shift();
    }

    function showToast(msg, type) {
      const clean = String(msg || "").split(/\r?\n/)[0].trim();
      if (!clean) return;
      if (globalScope && typeof globalScope.csgToast === "function") {
        globalScope.csgToast(clean, { type: type || "info" });
        return;
      }
      state.toastMsg = clean;
      if (state.toastTimer) clearTimeout(state.toastTimer);
      render();
      if (typeof setTimeout === "function") {
        state.toastTimer = setTimeout(function () {
          state.toastMsg = "";
          state.toastTimer = null;
          if (toastNode && toastNode.parentNode) toastNode.parentNode.removeChild(toastNode);
        }, 2200);
      }
    }

    function copyText(text, label) {
      const nav = globalScope.navigator;
      if (nav && nav.clipboard && typeof nav.clipboard.writeText === "function") {
        nav.clipboard.writeText(String(text)).then(
          function () { showToast((label || "Copied") + " to clipboard"); },
          function () { showToast("Copy blocked by browser permissions"); }
        );
      } else {
        showToast("Clipboard API unavailable");
      }
    }

    function downloadSnippet(filename, content, mime) {
      if (typeof Blob !== "function" || !globalScope.URL || !globalScope.URL.createObjectURL) {
        showToast("Download unavailable in this environment");
        return;
      }
      const blob = new Blob([String(content)], { type: mime || "application/json" });
      const url = globalScope.URL.createObjectURL(blob);
      const a = doc.createElement("a");
      a.setAttribute("href", url);
      a.setAttribute("download", filename);
      doc.body.appendChild(a);
      a.click();
      doc.body.removeChild(a);
      setTimeout(function () { globalScope.URL.revokeObjectURL(url); }, 500);
      showToast("Downloaded " + filename);
    }

    function getPerm(serverId, tool) {
      const key = serverId + ":" + tool.name;
      if (state.perms[key]) return state.perms[key];
      return defaultPermForTool(tool);
    }

    function setPerm(serverId, toolName, val) {
      if (val !== "allow" && val !== "ask" && val !== "deny") return;
      state.perms[serverId + ":" + toolName] = val;
      saveJsonStorage(PERMS_KEY, state.perms);
      const engine = getEngine();
      if (engine && typeof engine.setToolPermission === "function") {
        try { engine.setToolPermission(serverId, toolName, val); } catch (_) {}
      } else if (engine && typeof engine.setPermission === "function") {
        try { engine.setPermission(serverId, toolName, val); } catch (_) {}
      }
      render();
    }

    function mapEngineTransport(t) {
      const low = String(t || "").toLowerCase();
      if (low === "sse") return "sse";
      if (low === "stdio" || low === "daemon") return "stdio";
      return "streamable-http";
    }

    function inferToolRisk(name) {
      return /(rename|set_|create|destroy|delete|write|deploy|exec|run|purge|reload|playtest)/i.test(String(name || ""))
        ? "write"
        : "read";
    }

    function defaultArgsFromSchema(schema) {
      if (!schema || typeof schema !== "object" || !schema.properties || typeof schema.properties !== "object") {
        return {};
      }
      const out = {};
      const keys = Object.keys(schema.properties);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const prop = schema.properties[k];
        if (!prop || typeof prop !== "object") continue;
        if (prop.default !== undefined) out[k] = prop.default;
        else if (prop.type === "boolean") out[k] = false;
        else if (prop.type === "number" || prop.type === "integer") out[k] = 0;
        else if (prop.type === "array") out[k] = [];
        else if (prop.type === "object") out[k] = {};
        else out[k] = "";
      }
      return out;
    }

    function mergeDiscoveredTools(c, rawTools) {
      if (!Array.isArray(rawTools)) return c ? c.tools : [];
      const prevByName = {};
      const prev = c && Array.isArray(c.tools) ? c.tools : [];
      for (let i = 0; i < prev.length; i++) {
        if (prev[i] && prev[i].name) prevByName[prev[i].name] = prev[i];
      }
      const out = [];
      for (let i = 0; i < rawTools.length; i++) {
        const t = rawTools[i];
        if (typeof t === "string") {
          const existing = prevByName[t];
          out.push(existing || { name: t, description: "MCP tool", risk: inferToolRisk(t), defaultArgs: {}, inputSchema: null });
        } else if (t && typeof t === "object" && t.name) {
          const name = String(t.name);
          const existing = prevByName[name];
          const schema = t.inputSchema || (existing ? existing.inputSchema : null);
          out.push({
            name: name,
            description: String(t.description || (existing ? existing.description : "") || "MCP tool"),
            risk: String(t.risk || (existing ? existing.risk : inferToolRisk(name))),
            defaultArgs: t.defaultArgs || t.exampleArgs || (existing && existing.defaultArgs) || defaultArgsFromSchema(schema),
            inputSchema: schema,
          });
        }
      }
      return out;
    }

    function getTools(c) {
      if (!c) return [];
      const engine = getEngine();
      if (engine && typeof engine.getServer === "function") {
        const srv = engine.getServer(c.id);
        if (srv && Array.isArray(srv.tools) && srv.tools.length) {
          return mergeDiscoveredTools(c, srv.tools);
        }
      }
      return Array.isArray(c.tools) ? c.tools : [];
    }

    function applyRuntimeAuthToEngine(serverId) {
      const engine = getEngine();
      if (!engine || typeof engine.setRuntimeAuthHeaders !== "function") return;
      const secretMap = runtimeSecrets[serverId];
      if (!secretMap) {
        try { engine.setRuntimeAuthHeaders(serverId, null); } catch (_) {}
        return;
      }
      const headers = {};
      const keys = Object.keys(secretMap);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const v = String(secretMap[k] || "").trim();
        if (!v) continue;
        if (/^authorization$/i.test(k)) {
          headers.Authorization = /^bearer\s+/i.test(v) ? v : ("Bearer " + v);
        } else if (/^x-[a-z0-9-]+$/i.test(k)) {
          headers[k] = v;
        } else if (/token|api[_-]?key|secret|auth/i.test(k)) {
          headers.Authorization = /^bearer\s+/i.test(v) ? v : ("Bearer " + v);
        } else {
          headers["X-" + k.replace(/[^a-zA-Z0-9-]/g, "-")] = v;
        }
      }
      try {
        engine.setRuntimeAuthHeaders(serverId, Object.keys(headers).length ? headers : null);
      } catch (_) {}
    }

    function syncCustomToEngine(norm) {
      const engine = getEngine();
      if (!engine || typeof engine.addCustomServer !== "function" || !norm) return;
      try {
        engine.addCustomServer({
          id: norm.id,
          name: norm.name,
          description: norm.description || "Custom MCP server",
          transport: mapEngineTransport(norm.transport),
          endpoint: norm.endpoint || "",
          command: norm.command || "",
        });
      } catch (_) {}
      applyRuntimeAuthToEngine(norm.id);
    }

    async function connectServer(id) {
      const c = getConnector(id);
      if (!c) return;
      if (c.isCustom) syncCustomToEngine(c);
      else applyRuntimeAuthToEngine(c.id);
      state.statuses[id] = "connecting";
      const t0 = Date.now();
      pushLog(id, "TX", "initialize", 1, null, { client: "darkmatter", protocolVersion: "2025-03-26" });
      render();

      const engine = getEngine();
      if (engine && typeof engine.connect === "function") {
        try {
          const res = await engine.connect(id, c);
          const ms = Date.now() - t0;
          state.latencies[id] = ms;
          if (res && res.ok === false) {
            state.statuses[id] = res.authRequired
              ? "auth-required"
              : res.needsDaemon
                ? "needs-daemon"
                : "error";
            pushLog(id, "ERR", "initialize", 1, ms, { error: res.error || "Connection failed" });
            showToast(c.name + ": " + (res.error || "failed to connect"));
          } else {
            state.statuses[id] = "connected";
            if (res && Array.isArray(res.tools) && res.tools.length) {
              c.tools = mergeDiscoveredTools(c, res.tools);
            }
            const liveTools = getTools(c);
            pushLog(id, "RX", "initialize", 1, ms, { ok: true, tools: liveTools.length });
            if (res && res.toolsOk === false && res.toolsError) {
              pushLog(id, "ERR", "tools/list", 2, ms, { error: res.toolsError });
              showToast(c.name + " connected (tools/list failed)");
            } else {
              pushLog(id, "RX", "tools/list", 2, ms, { count: liveTools.length, tools: liveTools.map(function (t) { return t.name; }) });
              showToast(c.name + " connected (" + liveTools.length + " tools, " + ms + " ms)");
            }
          }
        } catch (err) {
          const ms = Date.now() - t0;
          state.statuses[id] = "error";
          pushLog(id, "ERR", "initialize", 1, ms, { error: err && err.message ? err.message : "Error" });
          showToast(c.name + " connection error");
        }
      } else {
        const ms = Date.now() - t0;
        if (c.isLocal && !state.daemonOnline) {
          state.statuses[id] = "needs-daemon";
          pushLog(id, "ERR", "initialize", 1, ms, { error: "darkmatter-daemon offline" });
          showToast(c.name + " needs darkmatter-daemon running");
        } else {
          state.statuses[id] = "error";
          pushLog(id, "ERR", "initialize", 1, ms, { error: "MCP hub engine not loaded yet" });
          showToast("Engine loading; retry shortly");
        }
      }
      render();
    }

    async function refreshServerTools(id) {
      const c = getConnector(id);
      if (!c) return;
      if (c.isCustom) syncCustomToEngine(c);
      else applyRuntimeAuthToEngine(c.id);
      const t0 = Date.now();
      pushLog(id, "TX", "tools/list", 2, null, {});
      const engine = getEngine();
      if (engine && typeof engine.refreshTools === "function") {
        try {
          const res = await engine.refreshTools(id);
          const ms = (res && typeof res.latencyMs === "number") ? res.latencyMs : (Date.now() - t0);
          if (res && res.ok !== false && Array.isArray(res.tools)) {
            c.tools = mergeDiscoveredTools(c, res.tools);
            pushLog(id, "RX", "tools/list", 2, ms, { count: c.tools.length, tools: c.tools.map(function (t) { return t.name; }) });
            showToast(c.name + ": discovered " + c.tools.length + " tools");
          } else {
            pushLog(id, "ERR", "tools/list", 2, ms, { error: (res && res.error && res.error.message) || (res && res.error) || "tools/list failed" });
            showToast(c.name + ": tools/list failed");
          }
        } catch (err) {
          pushLog(id, "ERR", "tools/list", 2, Date.now() - t0, { error: err && err.message ? err.message : "Error" });
          showToast(c.name + ": tools/list error");
        }
      } else {
        pushLog(id, "ERR", "tools/list", 2, Date.now() - t0, { error: "MCP hub engine not loaded yet" });
        showToast("Engine loading; retry shortly");
      }
      render();
    }

    async function disconnectServer(id) {
      const c = getConnector(id);
      if (!c) return;
      const engine = getEngine();
      if (engine && typeof engine.disconnect === "function") {
        try { await engine.disconnect(id); } catch (_) {}
      }
      state.statuses[id] = "disconnected";
      delete state.latencies[id];
      pushLog(id, "TX", "disconnect", 0, 0, { server: id });
      showToast(c.name + " disconnected");
      render();
    }

    async function pingServer(id) {
      const c = getConnector(id);
      if (!c) return;
      if (c.isCustom) syncCustomToEngine(c);
      else applyRuntimeAuthToEngine(c.id);
      const t0 = Date.now();
      pushLog(id, "TX", "ping", 2, null, {});
      const engine = getEngine();
      if (engine && typeof engine.ping === "function") {
        try {
          const res = await engine.ping(id);
          const ms = (res && typeof res.latencyMs === "number") ? res.latencyMs : (Date.now() - t0);
          state.latencies[id] = ms;
          pushLog(id, res && res.ok === false ? "ERR" : "RX", "ping", 2, ms, res || { ok: true });
          showToast(res && res.ok === false ? (c.name + " ping failed") : (c.name + " ping OK (" + ms + " ms)"));
        } catch (err) {
          pushLog(id, "ERR", "ping", 2, Date.now() - t0, { error: err && err.message ? err.message : "Ping failed" });
          showToast(c.name + " ping error");
        }
      } else {
        const ms = Date.now() - t0;
        pushLog(id, "ERR", "ping", 2, ms, { error: "No live session active" });
        showToast(c.name + ": no live session");
      }
      render();
    }

    async function refreshAll() {
      if (state.refreshing) return;
      state.refreshing = true;
      render();
      const engine = getEngine();
      if (engine && typeof engine.discoverLocalDaemon === "function") {
        try {
          const d = await engine.discoverLocalDaemon();
          state.daemonOnline = Boolean(d && d.ok !== false && d.online !== false);
          state.daemonChecked = true;
        } catch (_) {
          state.daemonOnline = false;
          state.daemonChecked = true;
        }
      } else if (engine && typeof engine.probeDaemon === "function") {
        try {
          const d = await engine.probeDaemon();
          state.daemonOnline = Boolean(d && d.online);
          state.daemonChecked = true;
        } catch (_) {
          state.daemonOnline = false;
          state.daemonChecked = true;
        }
      }
      if (engine && typeof engine.refreshAll === "function") {
        try { await engine.refreshAll(); } catch (_) {}
      }
      state.refreshing = false;
      render();
    }

    async function runTool(serverId, tool) {
      const perm = getPerm(serverId, tool);
      if (perm === "deny") {
        showToast("Blocked by Permissions tab");
        return;
      }
      const key = serverId + ":" + tool.name;
      const rawArgs = state.toolArgs[key] !== undefined ? state.toolArgs[key] : safeJsonStringify(tool.defaultArgs || {});
      let parsedArgs;
      try {
        parsedArgs = rawArgs.trim() ? JSON.parse(rawArgs) : {};
      } catch (err) {
        state.toolResults[key] = {
          ok: false,
          latencyMs: 0,
          output: safeJsonStringify({ error: "Invalid JSON arguments: " + (err && err.message ? err.message : "parse error") }),
        };
        render();
        return;
      }

      const c = getConnector(serverId);
      if (c && c.isCustom) syncCustomToEngine(c);
      else if (c) applyRuntimeAuthToEngine(c.id);
      const t0 = Date.now();
      pushLog(serverId, "TX", "tools/call", 3, null, { name: tool.name, arguments: parsedArgs });
      const engine = getEngine();
      if (engine && typeof engine.callTool === "function") {
        try {
          const res = await engine.callTool(serverId, tool.name, parsedArgs);
          const ms = (res && typeof res.latencyMs === "number") ? res.latencyMs : (Date.now() - t0);
          state.latencies[serverId] = ms;
          const redacted = redactValue(res);
          pushLog(serverId, res && res.ok === false ? "ERR" : "RX", "tools/call", 3, ms, redacted);
          state.toolResults[key] = {
            ok: !(res && res.ok === false),
            latencyMs: ms,
            output: safeJsonStringify(redacted),
          };
        } catch (err) {
          const ms = Date.now() - t0;
          const errObj = { ok: false, error: err && err.message ? err.message : "Tool call failed" };
          pushLog(serverId, "ERR", "tools/call", 3, ms, errObj);
          state.toolResults[key] = { ok: false, latencyMs: ms, output: safeJsonStringify(errObj) };
        }
      } else {
        const ms = Date.now() - t0;
        const msg = {
          ok: false,
          error: "Connector session is not active. Start darkmatter-daemon or connect this endpoint before running tools.",
        };
        pushLog(serverId, "ERR", "tools/call", 3, ms, msg);
        state.toolResults[key] = { ok: false, latencyMs: ms, output: safeJsonStringify(msg) };
      }
      render();
    }

    function openDrawer(id, tab) {
      if (!getConnector(id)) return;
      if (drawerCloseTimer) {
        clearTimeout(drawerCloseTimer);
        drawerCloseTimer = null;
      }
      state.selectedId = id;
      state.drawerOpen = true;
      if (tab) state.drawerTab = tab;
      state.toolSearch = "";
      render();
    }

    function closeDrawer() {
      if (!state.drawerOpen) return;
      const backdrop = containerEl && containerEl.querySelector
        ? containerEl.querySelector('[data-testid="mcp-hub-drawer-backdrop"]')
        : null;
      if (backdrop && !prefersReducedMotion()) {
        backdrop.setAttribute("data-open", "false");
        if (drawerCloseTimer) clearTimeout(drawerCloseTimer);
        drawerCloseTimer = setTimeout(function () {
          drawerCloseTimer = null;
          state.drawerOpen = false;
          render();
        }, 220);
        return;
      }
      state.drawerOpen = false;
      render();
    }

    function openModal(tab) {
      if (modalCloseTimer) {
        clearTimeout(modalCloseTimer);
        modalCloseTimer = null;
      }
      state.modalOpen = true;
      state.modalTab = tab || "http";
      state.modalError = "";
      render();
    }

    function closeModal() {
      if (!state.modalOpen) return;
      const backdrop = containerEl && containerEl.querySelector
        ? containerEl.querySelector('[data-testid="mcp-hub-modal-backdrop"]')
        : null;
      if (backdrop && !prefersReducedMotion()) {
        backdrop.setAttribute("data-open", "false");
        if (modalCloseTimer) clearTimeout(modalCloseTimer);
        modalCloseTimer = setTimeout(function () {
          modalCloseTimer = null;
          state.modalOpen = false;
          state.modalError = "";
          state.modalDraft = { name: "", target: "", json: "" };
          render();
        }, 200);
        return;
      }
      state.modalOpen = false;
      state.modalError = "";
      state.modalDraft = { name: "", target: "", json: "" };
      render();
    }

    function addCustomConnector(cfg) {
      const norm = normalizeConnector(Object.assign({}, cfg, { isCustom: true }));
      if (!norm) {
        state.modalError = "Server name is required.";
        render();
        return false;
      }
      const next = state.customConnectors.filter(function (c) { return c.id !== norm.id; });
      next.push(norm);
      state.customConnectors = next;
      saveJsonStorage(CUSTOM_KEY, next);
      syncCustomToEngine(norm);
      loadConnectors();
      state.modalOpen = false;
      state.modalError = "";
      state.modalDraft = { name: "", target: "", json: "" };
      showToast("Added " + norm.name);
      render();
      return true;
    }

    function matchesFilter(c) {
      const status = getStatus(c.id);
      if (state.filter === "connected" && status !== "connected") return false;
      if (state.filter === "local" && !c.isLocal) return false;
      if (
        state.filter !== "all" &&
        state.filter !== "connected" &&
        state.filter !== "local" &&
        c.category !== state.filter
      ) {
        return false;
      }
      const q = state.query.trim().toLowerCase();
      if (!q) return true;
      if (
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.transport.toLowerCase().includes(q) ||
        c.categoryLabel.toLowerCase().includes(q)
      ) {
        return true;
      }
      const tools = getTools(c);
      for (let i = 0; i < tools.length; i++) {
        if (tools[i].name.toLowerCase().includes(q)) return true;
      }
      return false;
    }

    /* ---------------- DOM Rendering ---------------- */

    let toastNode = null;

    function buildCard(c) {
      const status = getStatus(c.id);
      const isConn = status === "connected";
      const lat = getLatency(c.id);

      const card = el(doc, "div", {
        className: "agy-card csg-mkt-card relative isolate rounded-xl transition-colors",
        "data-connector-id": c.id,
        "data-connector-status": status,
        "data-card-name": c.name,
        "data-testid": c.flagship ? "mcp-hub-flagship-card" : "mcp-hub-eco-card",
      });

      const inner = el(doc, "div", { className: "flex items-center gap-3 p-3 min-h-[72px]" });

      const iconBox = el(doc, "div", {
        className: "csg-mkt-icon-box flex items-center justify-center flex-shrink-0 overflow-hidden w-12 h-12 rounded-xl",
        style: "width:48px;height:48px;",
      });
      iconBox.appendChild(buildSvgIcon(doc, c.id, 30));

      const body = el(doc, "div", { className: "flex-1 min-w-0 flex flex-col gap-0.5 pr-2" });
      const titleRow = el(doc, "div", { className: "flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0" });
      const nameWrap = el(doc, "div", {
        className: "font-medium text-foreground truncate min-w-0 max-w-full",
        title: c.name,
      });
      const nameLink = el(doc, "a", {
        href: "#mcp/" + c.id,
        className: "rounded-sm after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary text-left text-foreground no-underline",
      }, c.name);
      nameLink.addEventListener("click", function (ev) {
        ev.preventDefault();
        openDrawer(c.id, "overview");
      });
      nameWrap.appendChild(nameLink);
      titleRow.appendChild(nameWrap);

      if (isConn) {
        titleRow.appendChild(el(doc, "span", { className: "csg-mkt-badge csg-mkt-badge-ok" }, "Connected"));
      } else if (status === "error") {
        titleRow.appendChild(el(doc, "span", { className: "csg-mkt-badge csg-mkt-badge-err" }, "Error"));
      } else if (status === "connecting" || status === "probing" || status === "needs-daemon" || status === "auth-required") {
        titleRow.appendChild(el(doc, "span", { className: "csg-mkt-badge csg-mkt-badge-warn" }, statusLabel(status)));
      }
      if (c.isCustom) {
        titleRow.appendChild(el(doc, "span", { className: "csg-mkt-badge csg-mkt-badge-muted" }, "Custom"));
      }
      if (isConn && typeof lat === "number") {
        titleRow.appendChild(el(doc, "span", { className: "csg-mkt-badge csg-mkt-badge-muted" }, Math.round(lat) + " ms"));
      }
      body.appendChild(titleRow);
      body.appendChild(el(doc, "div", { className: "text-sm text-muted-foreground truncate", title: c.description }, c.description));

      const actionWrap = el(doc, "div", { className: "relative z-10 flex-shrink-0 flex items-center" });
      const isBusy = status === "connecting" || status === "probing";
      const ctaLabel = isBusy ? ("Connecting " + c.name) : ((isConn ? "Manage " : "Connect ") + c.name);
      const cta = el(doc, "button", {
        type: "button",
        className: "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-6 w-6 shrink-0 rounded-md disabled:opacity-50",
        "data-testid": "mcp-card-cta-" + c.id,
        "aria-label": ctaLabel,
        title: ctaLabel,
        disabled: isBusy ? true : null,
      });
      cta.appendChild(buildSvgIcon(doc, isConn ? "more-vert-22" : "plus-22", 22));
      cta.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (isConn) openDrawer(c.id, "overview");
        else connectServer(c.id);
      });
      actionWrap.appendChild(cta);

      card.addEventListener("click", function (ev) {
        if (ev && ev.target && typeof ev.target.closest === "function") {
          if (ev.target.closest('[data-testid^="mcp-card-cta-"]')) return;
          if (ev.target.closest("a")) return;
        }
        openDrawer(c.id, "overview");
      });

      inner.appendChild(iconBox);
      inner.appendChild(body);
      inner.appendChild(actionWrap);
      card.appendChild(inner);
      return card;
    }

    function isTextInputFocused() {
      const ae = doc && doc.activeElement;
      if (!ae || !containerEl) return false;
      const tag = String(ae.tagName || "").toUpperCase();
      if (tag !== "INPUT" && tag !== "TEXTAREA") return false;
      return typeof containerEl.contains === "function" ? containerEl.contains(ae) : false;
    }

    function updateSpotlightInPlace(nextIdx, count) {
      const members = state.connectors.slice(0, 6);
      const total = count || members.length;
      if (total < 1) return;
      const clamped = Math.max(0, Math.min(total - 1, nextIdx));
      state.activeFeaturedIdx = clamped;
      if (!spotlightHostEl || !spotlightHostEl.isConnected) {
        render();
        return;
      }
      spotlightHostEl.setAttribute("data-active-index", String(clamped));
      const tiles = spotlightHostEl.querySelectorAll('[data-testid="featured-carousel-member-tile"]');
      for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i];
        const pos = FEATURED_POSITIONS[i % FEATURED_POSITIONS.length];
        const active = i === clamped;
        tile.setAttribute("aria-selected", active ? "true" : "false");
        tile.setAttribute("tabindex", active ? "0" : "-1");
        tile.setAttribute("data-active", active ? "true" : "false");
        tile.style.transform =
          "translate3d(-50%,-50%,0) rotate(" + (active ? "0deg" : pos.rotate) + ") " +
          (active ? "scale(1.12)" : "scale(1)");
        tile.className = active
          ? "agy-spotlight-tile no-focus-ring absolute rounded-[18px] cursor-pointer z-10 opacity-100"
          : "agy-spotlight-tile no-focus-ring absolute rounded-[18px] cursor-pointer opacity-80 hover:opacity-100";
        const shell = tile.querySelector(".agy-spotlight-sway-shell");
        if (shell) {
          shell.className = active
            ? "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card shadow-[0_18px_40px_rgba(0,0,0,0.55)]"
            : "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card ring-1 ring-border shadow-[0_12px_26px_rgba(0,0,0,0.40)]";
          if (active && spotlightRingEl) {
            if (spotlightRingEl.parentNode !== shell) {
              shell.appendChild(spotlightRingEl);
            }
            const ringRect = spotlightRingEl.querySelector(".agy-spotlight-progress-ring");
            if (ringRect) {
              ringRect.classList.remove("agy-spotlight-progress-running");
              void ringRect.getBoundingClientRect();
              ringRect.classList.add("agy-spotlight-progress-running");
            }
          }
        }
      }
      const panels = spotlightHostEl.querySelectorAll(".agy-spotlight-panel-item");
      for (let i = 0; i < panels.length; i++) {
        const pItem = panels[i];
        const active = i === clamped;
        pItem.setAttribute("aria-hidden", active ? "false" : "true");
        pItem.setAttribute("data-active", active ? "true" : "false");
        const eyebrow = pItem.querySelector('[data-spot-role="eyebrow"]');
        const headline = pItem.querySelector('[data-spot-role="headline"]');
        const desc = pItem.querySelector('[data-spot-role="description"]');
        const actions = pItem.querySelector('[data-spot-role="actions"]');
        const primary = pItem.querySelector('[data-spot-role="primary-action"]');
        if (eyebrow) active ? eyebrow.setAttribute("data-testid", "featured-carousel-eyebrow") : eyebrow.removeAttribute("data-testid");
        if (headline) active ? headline.setAttribute("data-testid", "featured-carousel-headline") : headline.removeAttribute("data-testid");
        if (desc) active ? desc.setAttribute("data-testid", "featured-carousel-description") : desc.removeAttribute("data-testid");
        if (actions) active ? actions.setAttribute("data-testid", "featured-carousel-actions") : actions.removeAttribute("data-testid");
        if (primary) active ? primary.setAttribute("data-testid", "featured-carousel-primary-action") : primary.removeAttribute("data-testid");
        const focusables = pItem.querySelectorAll("button, a");
        for (let f = 0; f < focusables.length; f++) {
          focusables[f].setAttribute("tabindex", active ? "0" : "-1");
        }
      }
      scheduleSpotlightAdvance(total);
    }

    function scheduleSpotlightAdvance(count) {
      if (spotlightTimer) {
        clearTimeout(spotlightTimer);
        spotlightTimer = null;
      }
      if (count < 2 || typeof setTimeout !== "function") return;
      spotlightTimer = setTimeout(function () {
        if (!containerEl || !containerEl.isConnected) return;
        if (!spotlightHovered && !state.modalOpen && !state.drawerOpen && !isTextInputFocused()) {
          updateSpotlightInPlace((state.activeFeaturedIdx + 1) % count, count);
        } else {
          scheduleSpotlightAdvance(count);
        }
      }, 4000);
    }

    function buildFeaturedCarousel() {
      const members = state.connectors.slice(0, 6);
      if (!members.length) return null;
      const activeIdx = Math.max(0, Math.min(members.length - 1, state.activeFeaturedIdx));

      const host = el(doc, "section", {
        className: "agy-spotlight-host",
        "aria-label": "Featured",
        "data-testid": "featured-carousel",
        "data-picked": "false",
        "data-active-index": String(activeIdx),
      });
      host.addEventListener("mouseenter", function () { spotlightHovered = true; });
      host.addEventListener("mouseleave", function () { spotlightHovered = false; });

      const card = el(doc, "div", { className: "agy-spotlight-card relative border border-border bg-card overflow-hidden" });

      const stage = el(doc, "div", {
        role: "tablist",
        "aria-label": "MCP servers in Featured",
        "data-testid": "featured-carousel-stage",
        className: "agy-spotlight-stage",
        "data-csg-hscroll": "1",
      });
      stage.appendChild(el(doc, "div", { "aria-hidden": "true", className: "agy-spotlight-bg-light absolute inset-0 -z-10 dark:hidden" }));
      stage.appendChild(el(doc, "div", { "aria-hidden": "true", className: "agy-spotlight-bg-dark absolute inset-0 -z-10 hidden dark:block" }));

      const panel = el(doc, "div", { className: "agy-spotlight-panel" });
      const panelGrid = el(doc, "div", { className: "agy-spotlight-panel-grid grid" });

      for (let i = 0; i < members.length; i++) {
        const m = members[i];
        const pos = FEATURED_POSITIONS[i % FEATURED_POSITIONS.length];
        const active = i === activeIdx;
        const mStatus = getStatus(m.id);
        const isConn = mStatus === "connected";
        const isBusy = mStatus === "connecting" || mStatus === "probing";

        const tileCls = active
          ? "agy-spotlight-tile no-focus-ring absolute rounded-[18px] cursor-pointer z-10 opacity-100"
          : "agy-spotlight-tile no-focus-ring absolute rounded-[18px] cursor-pointer opacity-80 hover:opacity-100";
        const shellCls = active
          ? "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card shadow-[0_18px_40px_rgba(0,0,0,0.55)]"
          : "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card ring-1 ring-border shadow-[0_12px_26px_rgba(0,0,0,0.40)]";

        const tile = el(doc, "button", {
          type: "button",
          role: "tab",
          id: "csg-mcp-spot-tab-" + i,
          "aria-controls": "csg-mcp-spot-panel-" + i,
          "data-testid": "featured-carousel-member-tile",
          "data-member-index": String(i),
          "data-member-id": m.id,
          "data-active": active ? "true" : "false",
          "aria-selected": active ? "true" : "false",
          "aria-label": m.name,
          title: m.name,
          tabindex: active ? "0" : "-1",
          className: tileCls,
          style: "left:" + pos.left + ";top:" + pos.top + ";transform:translate3d(-50%,-50%,0) rotate(" + (active ? "0deg" : pos.rotate) + ") " + (active ? "scale(1.12)" : "scale(1)") + ";",
        });
        tile.addEventListener("click", (function (idx) {
          return function () {
            updateSpotlightInPlace(idx, members.length);
          };
        })(i));

        const shell = el(doc, "span", {
          className: shellCls,
          style: "animation:" + pos.swayDur + " cubic-bezier(0.37, 0, 0.63, 1) " + pos.swayDelay + " infinite alternate none running agy-spotlight-sway;",
        });
        const iconFrame = el(doc, "div", {
          className: "flex items-center justify-center flex-shrink-0 overflow-hidden w-[64%] h-[64%] rounded-[10px]",
          style: "width:64%;height:64%;",
        });
        const ico = buildSvgIcon(doc, m.id, 38);
        const icoTag = String(ico.tagName || "").toUpperCase();
        ico.setAttribute(
          "style",
          icoTag === "IMG"
            ? "width:100%;height:100%;display:block;object-fit:contain;border-radius:22%;"
            : "width:100%;height:100%;display:block;"
        );
        iconFrame.appendChild(ico);
        shell.appendChild(iconFrame);
        if (active) {
          spotlightRingEl = buildSvgIcon(doc, "spotlight-ring", 64);
          shell.appendChild(spotlightRingEl);
        }
        tile.appendChild(shell);
        stage.appendChild(tile);

        const pItem = el(doc, "div", {
          role: "tabpanel",
          id: "csg-mcp-spot-panel-" + i,
          "aria-labelledby": "csg-mcp-spot-tab-" + i,
          "data-member-panel": String(i),
          "aria-hidden": active ? "false" : "true",
          className: "agy-spotlight-panel-item col-start-1 row-start-1 min-w-0 flex flex-col",
        });
        pItem.appendChild(el(doc, "span", {
          "data-spot-role": "eyebrow",
          "data-testid": active ? "featured-carousel-eyebrow" : null,
          className: "text-sm font-medium text-muted-foreground truncate",
        }, "Featured"));
        pItem.appendChild(el(doc, "h3", {
          "data-spot-role": "headline",
          "data-testid": active ? "featured-carousel-headline" : null,
          className: "text-2xl leading-tight font-semibold tracking-tight text-foreground m-0 truncate",
        }, m.name));
        pItem.appendChild(el(doc, "p", {
          "data-spot-role": "description",
          "data-testid": active ? "featured-carousel-description" : null,
          className: "mt-2.5 text-sm leading-relaxed text-muted-foreground m-0 line-clamp-3",
          title: m.description,
        }, m.description));

        const actions = el(doc, "div", {
          "data-spot-role": "actions",
          "data-testid": active ? "featured-carousel-actions" : null,
          className: "mt-4 flex items-center gap-2",
        });
        const primaryWrap = el(doc, "span", {
          "data-spot-role": "primary-action",
          "data-testid": active ? "featured-carousel-primary-action" : null,
          className: "inline-flex items-center min-h-7",
        });
        const primaryBtn = el(doc, "button", {
          type: "button",
          className: isConn
            ? "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-foreground border-none h-7 text-base rounded-md gap-1.5 px-3"
            : "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 pl-2 pr-3",
          "aria-label": isBusy ? ("Connecting " + m.name) : ((isConn ? "Manage " : "Connect ") + m.name),
          tabindex: active ? "0" : "-1",
          disabled: isBusy ? true : null,
        });
        if (!isConn && !isBusy) {
          const pIconWrap = el(doc, "span", { className: "shrink-0 flex items-center" });
          pIconWrap.appendChild(buildSvgIcon(doc, "plus-16", 16));
          primaryBtn.appendChild(pIconWrap);
        }
        primaryBtn.appendChild(el(doc, "span", null, isBusy ? "Connecting..." : (isConn ? "Manage" : "Connect")));
        primaryBtn.addEventListener("click", (function (srv, conn) {
          return function () {
            if (conn) openDrawer(srv.id, "overview");
            else connectServer(srv.id);
          };
        })(m, isConn));
        primaryWrap.appendChild(primaryBtn);
        actions.appendChild(primaryWrap);

        const detailsLink = el(doc, "a", {
          href: "#mcp/" + m.id,
          "aria-label": "Details for " + m.name,
          tabindex: active ? "0" : "-1",
          className: "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5 no-underline",
        }, "Details");
        detailsLink.addEventListener("click", (function (srvId) {
          return function (ev) {
            ev.preventDefault();
            openDrawer(srvId, "overview");
          };
        })(m.id));
        actions.appendChild(detailsLink);
        pItem.appendChild(actions);
        panelGrid.appendChild(pItem);
      }

      panel.appendChild(panelGrid);
      card.appendChild(stage);
      card.appendChild(panel);
      host.appendChild(card);
      spotlightHostEl = host;
      scheduleSpotlightAdvance(members.length);
      return host;
    }

    function buildDrawerBody(c) {
      const body = el(doc, "div", { className: "csg-mh-drawer-body" });
      const status = getStatus(c.id);
      const isConn = status === "connected";
      const lat = getLatency(c.id);

      if (state.drawerTab === "overview") {
        const panel = el(doc, "div", { className: "csg-mh-panel" });
        panel.appendChild(el(doc, "h3", { className: "csg-mh-panel-title" }, "Connection"));
        const kvRows = [
          ["Status", statusLabel(status)],
          ["Transport", c.transport],
          ["Endpoint", c.endpoint || c.command || "Local stdio"],
          ["Latency", typeof lat === "number" ? Math.round(lat) + " ms" : "--"],
          ["Tools", String(getTools(c).length)],
        ];
        for (let i = 0; i < kvRows.length; i++) {
          const row = el(doc, "div", { className: "csg-mh-kv-row" });
          row.appendChild(el(doc, "span", { className: "csg-mh-kv-key" }, kvRows[i][0]));
          row.appendChild(el(doc, "span", { className: "csg-mh-kv-val" }, kvRows[i][1]));
          panel.appendChild(row);
        }

        const actions = el(doc, "div", { className: "csg-mh-action-row" });
        const bPing = el(doc, "button", { type: "button", className: "csg-mh-btn csg-mh-btn-sm", "data-testid": "mcp-action-ping" }, "Test Ping");
        bPing.addEventListener("click", function () { pingServer(c.id); });

        const bRestart = el(doc, "button", { type: "button", className: "csg-mh-btn csg-mh-btn-sm", "data-testid": "mcp-action-restart" }, "Restart");
        bRestart.addEventListener("click", async function () {
          await disconnectServer(c.id);
          await connectServer(c.id);
        });

        const isBusy = status === "connecting" || status === "probing";
        const bToggle = el(doc, "button", {
          type: "button",
          className: isConn ? "csg-mh-btn csg-mh-btn-danger csg-mh-btn-sm" : "csg-mh-btn csg-mh-btn-primary csg-mh-btn-sm",
          "data-testid": "mcp-action-toggle-conn",
          disabled: isBusy ? true : null,
        }, isBusy ? "Connecting..." : (isConn ? "Disconnect" : "Connect"));
        bToggle.addEventListener("click", function () {
          if (isConn) disconnectServer(c.id);
          else connectServer(c.id);
        });

        const bLink = el(doc, "button", { type: "button", className: "csg-mh-btn csg-mh-btn-ghost csg-mh-btn-sm", "data-testid": "mcp-action-deeplink" }, "Copy Deep Link");
        bLink.addEventListener("click", function () {
          copyText("darkmatter://mcp/connect?id=" + c.id + "&os=" + state.os, "Deep link copied");
        });

        actions.appendChild(bPing);
        actions.appendChild(bRestart);
        actions.appendChild(bToggle);
        actions.appendChild(bLink);
        panel.appendChild(actions);
        body.appendChild(panel);

        const about = el(doc, "div", { className: "csg-mh-panel" });
        about.appendChild(el(doc, "h3", { className: "csg-mh-panel-title" }, "About"));
        about.appendChild(el(doc, "p", { className: "csg-mh-tool-desc" }, c.description));
        body.appendChild(about);
        return body;
      }

      if (state.drawerTab === "tools") {
        const bar = el(doc, "div", { className: "csg-mh-action-row" });
        const search = el(doc, "input", {
          type: "search",
          className: "csg-mh-input",
          placeholder: "Filter tools...",
          value: state.toolSearch,
          "data-testid": "mcp-tools-search",
        });
        search.addEventListener("input", function (ev) {
          state.toolSearch = ev.target.value;
          render();
        });
        const bRefresh = el(doc, "button", {
          type: "button",
          className: "csg-mh-btn csg-mh-btn-sm",
          "data-testid": "mcp-action-refresh-tools",
        }, "Refresh Tools");
        bRefresh.addEventListener("click", function () { refreshServerTools(c.id); });
        bar.appendChild(search);
        bar.appendChild(bRefresh);
        body.appendChild(bar);

        const q = state.toolSearch.trim().toLowerCase();
        const allTools = getTools(c);
        const filtered = allTools.filter(function (t) {
          return !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
        });

        if (!filtered.length) {
          body.appendChild(
            el(
              doc,
              "div",
              { className: "csg-mh-empty" },
              q
                ? "No tools match your search."
                : "No tools discovered yet. Click Connect or Refresh Tools to run tools/list."
            )
          );
          return body;
        }

        const toolItems = [];
        for (let i = 0; i < filtered.length; i++) {
          const tool = filtered[i];
          const key = c.id + ":" + tool.name;
          const expanded = state.expandedTool === key || (i === 0 && !state.expandedTool);
          const item = el(doc, "div", {
            className: "csg-mh-tool-item",
            "data-open": expanded ? "true" : "false",
            "data-tool-key": key,
          });

          const head = el(doc, "div", { className: "csg-mh-tool-head" });
          const nameBtn = el(doc, "button", {
            type: "button",
            className: "csg-mh-btn csg-mh-btn-ghost csg-mh-btn-sm",
            "aria-expanded": expanded ? "true" : "false",
          }, tool.name);
          nameBtn.addEventListener("click", (function (thisKey, thisBtn, thisItem) {
            return function () {
              const isOpen = thisItem.getAttribute("data-open") === "true";
              state.expandedTool = isOpen ? "__none__" : thisKey;
              for (let j = 0; j < toolItems.length; j++) {
                const entry = toolItems[j];
                const open = !isOpen && entry.key === thisKey;
                entry.item.setAttribute("data-open", open ? "true" : "false");
                entry.btn.setAttribute("aria-expanded", open ? "true" : "false");
              }
            };
          })(key, nameBtn, item));
          head.appendChild(nameBtn);
          head.appendChild(el(doc, "span", { className: "csg-mh-meta-badge" }, getPerm(c.id, tool).toUpperCase()));
          item.appendChild(head);
          item.appendChild(el(doc, "p", { className: "csg-mh-tool-desc" }, tool.description));

          const collapse = el(doc, "div", { className: "csg-mh-collapse" });
          const collapseInner = el(doc, "div", { className: "csg-mh-collapse-inner" });
          const ta = el(doc, "textarea", {
            className: "csg-mh-textarea",
            "data-testid": "mcp-tool-args-" + tool.name,
            value: state.toolArgs[key] !== undefined ? state.toolArgs[key] : safeJsonStringify(tool.defaultArgs || {}),
          });
          ta.addEventListener("input", function (ev) {
            state.toolArgs[key] = ev.target.value;
          });
          collapseInner.appendChild(ta);

          const row = el(doc, "div", { className: "csg-mh-action-row" });
          const runBtn = el(doc, "button", {
            type: "button",
            className: "csg-mh-btn csg-mh-btn-primary csg-mh-btn-sm",
            "data-testid": "mcp-tool-run-" + tool.name,
          }, "Run Tool");
          runBtn.addEventListener("click", function () { runTool(c.id, tool); });
          row.appendChild(runBtn);
          collapseInner.appendChild(row);

          if (state.toolResults[key]) {
            const res = state.toolResults[key];
            const meta = el(doc, "div", { className: "csg-mh-hint" }, (res.ok ? "OK" : "Error") + " (" + res.latencyMs + " ms)");
            collapseInner.appendChild(meta);
            collapseInner.appendChild(el(doc, "pre", { className: "csg-mh-code", "data-testid": "mcp-tool-output-" + tool.name }, res.output));
          }
          collapse.appendChild(collapseInner);
          item.appendChild(collapse);
          toolItems.push({ key: key, item: item, btn: nameBtn });
          body.appendChild(item);
        }
        return body;
      }

      if (state.drawerTab === "auth") {
        const daemonPanel = el(doc, "div", { className: "csg-mh-panel" });
        daemonPanel.appendChild(el(doc, "h3", { className: "csg-mh-panel-title" }, "Daemon Status"));
        daemonPanel.appendChild(
          el(
            doc,
            "p",
            { className: "csg-mh-tool-desc" },
            state.daemonOnline
              ? "darkmatter-daemon reachable. Enrolled requests authenticate automatically."
              : "Local daemon offline (optional for cloud and same-origin connectors)."
          )
        );
        body.appendChild(daemonPanel);

        const envPanel = el(doc, "div", { className: "csg-mh-panel" });
        envPanel.appendChild(el(doc, "h3", { className: "csg-mh-panel-title" }, "Auth & Environment"));
        const keys = c.envKeys && c.envKeys.length ? c.envKeys : ["API_TOKEN"];
        for (let i = 0; i < keys.length; i++) {
          const k = keys[i];
          const f = el(doc, "div", { className: "csg-mh-field" });
          f.appendChild(el(doc, "label", { className: "csg-mh-label" }, k));
          const input = el(doc, "input", {
            type: "password",
            className: "csg-mh-input",
            autocomplete: "off",
            placeholder: "Stored masked (never logged)",
            value: (state.authDrafts[c.id] && state.authDrafts[c.id][k]) ? "************" : "",
          });
          input.addEventListener("change", function (ev) {
            if (!state.authDrafts[c.id]) state.authDrafts[c.id] = {};
            if (!runtimeSecrets[c.id]) runtimeSecrets[c.id] = {};
            const val = String(ev.target.value || "").trim();
            if (val && val !== "************") {
              runtimeSecrets[c.id][k] = val;
              state.authDrafts[c.id][k] = true;
            } else if (!val) {
              delete runtimeSecrets[c.id][k];
              state.authDrafts[c.id][k] = false;
            }
            applyRuntimeAuthToEngine(c.id);
          });
          f.appendChild(input);
          envPanel.appendChild(f);
        }
        envPanel.appendChild(el(doc, "p", { className: "csg-mh-hint" }, "Values stay masked and are never printed into logs, deep links, or exported configs."));
        body.appendChild(envPanel);
        return body;
      }

      if (state.drawerTab === "setup") {
        const panel = el(doc, "div", { className: "csg-mh-panel" });
        panel.appendChild(el(doc, "h3", { className: "csg-mh-panel-title" }, "Target Operating System"));

        const seg = el(doc, "div", { className: "csg-mh-seg dm-mcp-os-switcher", role: "radiogroup", "aria-label": "Target operating system" });
        for (let i = 0; i < OS_DEFS.length; i++) {
          const os = OS_DEFS[i];
          const active = state.os === os.id;
          const btn = el(doc, "button", {
            type: "button",
            role: "radio",
            "aria-checked": active ? "true" : "false",
            "aria-pressed": active ? "true" : "false",
            className: active ? "csg-mh-seg-btn is-active" : "csg-mh-seg-btn",
            "data-os": os.id,
            "data-testid": "mcp-os-pill-" + os.id,
          }, os.label);
          btn.addEventListener("click", function () {
            state.os = os.id;
            try { if (globalScope.localStorage) globalScope.localStorage.setItem(OS_KEY, os.id); } catch (_) {}
            render();
          });
          btn.addEventListener("keydown", function (ev) {
            let nextIdx = -1;
            if (ev.key === "ArrowRight") nextIdx = (i + 1) % OS_DEFS.length;
            else if (ev.key === "ArrowLeft") nextIdx = (i + OS_DEFS.length - 1) % OS_DEFS.length;
            else if (ev.key === "Home") nextIdx = 0;
            else if (ev.key === "End") nextIdx = OS_DEFS.length - 1;
            if (nextIdx >= 0) {
              ev.preventDefault();
              state.os = OS_DEFS[nextIdx].id;
              render();
            }
          });
          seg.appendChild(btn);
        }
        panel.appendChild(seg);

        const cat = getCatalog();
        const osDef = OS_DEFS.find(function (d) { return d.id === state.os; }) || OS_DEFS[1];
        const fallbackInfo = (c.setup && c.setup[state.os]) || {
          pluginPath: c.endpoint || c.command || "Standard MCP config",
          configPath: "~/.config/darkmatter/mcp_config.json",
          cmd: c.command || ('echo "Configure ' + c.id + ' in mcp_config.json"'),
        };
        const catPluginPath = (cat && typeof cat.getPluginPath === "function") ? cat.getPluginPath(c.id, state.os) : "";
        const catConfigPath = (cat && typeof cat.getConfigPath === "function") ? cat.getConfigPath(state.os) : "";
        const catCmdObj = (cat && typeof cat.buildSetupCommand === "function") ? cat.buildSetupCommand(c.id, state.os) : null;
        const catCmd = typeof catCmdObj === "string" ? catCmdObj : (catCmdObj && catCmdObj.command ? catCmdObj.command : "");
        const info = {
          pluginPath: fallbackInfo.pluginPath || catPluginPath || c.endpoint || c.command || "Standard MCP config",
          configPath: catConfigPath || fallbackInfo.configPath || "~/.config/darkmatter/mcp_config.json",
          cmd: catCmd || fallbackInfo.cmd || c.command || ('echo "Configure ' + c.id + ' in mcp_config.json"'),
        };

        panel.appendChild(el(doc, "div", { className: "csg-mh-label" }, "Plugin / Binary Path"));
        panel.appendChild(el(doc, "pre", { className: "csg-mh-code", "data-testid": "mcp-setup-plugin-path" }, info.pluginPath));
        panel.appendChild(el(doc, "div", { className: "csg-mh-label" }, "Config File Path"));
        panel.appendChild(el(doc, "pre", { className: "csg-mh-code" }, info.configPath));
        panel.appendChild(el(doc, "div", { className: "csg-mh-label" }, "Setup Command (" + osDef.shell + ")"));
        panel.appendChild(el(doc, "pre", { className: "csg-mh-code", "data-testid": "mcp-setup-cmd" }, info.cmd));

        const actions = el(doc, "div", { className: "csg-mh-action-row" });
        const bCopy = el(doc, "button", { type: "button", className: "csg-mh-btn csg-mh-btn-primary csg-mh-btn-sm", "data-testid": "mcp-setup-copy" }, "Copy " + osDef.shell + " Command");
        bCopy.addEventListener("click", function () { copyText(info.cmd, "Command copied"); });

        const bDl = el(doc, "button", { type: "button", className: "csg-mh-btn csg-mh-btn-sm", "data-testid": "mcp-setup-download" }, "Download mcp_config.json");
        bDl.addEventListener("click", function () { downloadSnippet(c.id + ".mcp_config.json", buildConfigSnippet(c), "application/json"); });

        actions.appendChild(bCopy);
        actions.appendChild(bDl);
        panel.appendChild(actions);
        body.appendChild(panel);
        return body;
      }

      if (state.drawerTab === "logs") {
        const engine = getEngine();
        const engineLogs = (engine && typeof engine.getTrafficLog === "function")
          ? engine.getTrafficLog({ serverId: c.id, limit: LOG_RING_MAX }).map(function (e) {
              return {
                ts: e.timestamp ? new Date(e.timestamp).toISOString().slice(11, 23) : "",
                dir: String(e.direction || "RX").toUpperCase(),
                method: String(e.method || "rpc"),
                id: e.rpcId,
                latencyMs: typeof e.latencyMs === "number" ? Math.round(e.latencyMs) : null,
                payload: redactValue(e.payload || e.body || e),
              };
            })
          : [];
        const logs = engineLogs.length ? engineLogs : (state.logs[c.id] || []);
        const bar = el(doc, "div", { className: "csg-mh-action-row" });
        bar.appendChild(el(doc, "span", { className: "csg-mh-hint" }, logs.length + (logs.length === 1 ? " redacted frame" : " redacted frames")));
        const bClear = el(doc, "button", { type: "button", className: "csg-mh-btn csg-mh-btn-ghost csg-mh-btn-sm" }, "Clear");
        bClear.addEventListener("click", function () {
          state.logs[c.id] = [];
          if (engine && typeof engine.clearTrafficLog === "function") {
            try { engine.clearTrafficLog(c.id); } catch (_) {}
          }
          render();
        });
        bar.appendChild(bClear);
        body.appendChild(bar);

        if (!logs.length) {
          body.appendChild(el(doc, "div", { className: "csg-mh-empty" }, "No JSON-RPC 2.0 traffic yet. Click Test Ping or run a tool."));
          return body;
        }
        for (let i = logs.length - 1; i >= 0; i--) {
          const entry = logs[i];
          const card = el(doc, "div", { className: "csg-mh-log-entry" });
          const meta = el(doc, "div", { className: "csg-mh-log-meta" });
          const dirClass = entry.dir === "TX" ? "csg-mh-log-dir-tx" : entry.dir === "RX" ? "csg-mh-log-dir-rx" : "csg-mh-log-dir-err";
          meta.appendChild(el(doc, "span", { className: dirClass }, entry.dir + " " + entry.method));
          meta.appendChild(el(doc, "span", null, entry.ts + (entry.latencyMs !== null ? " (" + entry.latencyMs + " ms)" : "")));
          card.appendChild(meta);
          card.appendChild(el(doc, "pre", { className: "csg-mh-code" }, safeJsonStringify(entry.payload)));
          body.appendChild(card);
        }
        return body;
      }

      /* permissions tab */
      const panel = el(doc, "div", { className: "csg-mh-panel" });
      panel.appendChild(el(doc, "h3", { className: "csg-mh-panel-title" }, "Per-Tool Permissions"));
      panel.appendChild(el(doc, "p", { className: "csg-mh-hint" }, "Read tools default to Allow. Write, exec, and destructive tools default to Ask."));
      const permTools = getTools(c);
      for (let i = 0; i < permTools.length; i++) {
        const tool = permTools[i];
        const current = getPerm(c.id, tool);
        const row = el(doc, "div", { className: "csg-mh-perm-row" });
        const left = el(doc, "div", null);
        left.appendChild(el(doc, "div", { className: "csg-mh-tool-name" }, tool.name));
        left.appendChild(el(doc, "div", { className: "csg-mh-hint" }, tool.risk));

        const seg = el(doc, "div", { className: "csg-mh-seg", role: "group", "aria-label": "Permission for " + tool.name });
        const vals = ["allow", "ask", "deny"];
        for (let j = 0; j < vals.length; j++) {
          const pv = vals[j];
          const label = pv.charAt(0).toUpperCase() + pv.slice(1);
          const pb = el(doc, "button", {
            type: "button",
            className: current === pv ? "csg-mh-seg-btn is-active" : "csg-mh-seg-btn",
            "data-perm": pv,
            "data-testid": "mcp-perm-" + tool.name + "-" + pv,
            "aria-pressed": current === pv ? "true" : "false",
          }, label);
          pb.addEventListener("click", function () { setPerm(c.id, tool.name, pv); });
          seg.appendChild(pb);
        }

        row.appendChild(left);
        row.appendChild(seg);
        panel.appendChild(row);
      }
      body.appendChild(panel);
      return body;
    }

    function buildDrawer() {
      if (!state.drawerOpen || !state.selectedId) return null;
      const c = getConnector(state.selectedId);
      if (!c) return null;

      const backdrop = el(doc, "div", { className: "csg-mh-backdrop", "data-testid": "mcp-hub-drawer-backdrop" });
      backdrop.addEventListener("click", function (ev) {
        if (ev.target === backdrop) closeDrawer();
      });

      const drawer = el(doc, "aside", {
        className: "csg-mh-drawer",
        role: "dialog",
        "aria-modal": "false",
        "aria-label": c.name + " inspector",
        "data-testid": "mcp-hub-drawer",
      });

      /* Swipe-down dismiss for mobile bottom sheet */
      const handle = el(doc, "div", { className: "csg-mh-sheet-handle", "aria-hidden": "true" });
      let dragStartY = 0;
      let dragStartTime = 0;
      let lastDelta = 0;
      handle.addEventListener("touchstart", function (ev) {
        if (ev.touches && ev.touches[0]) {
          dragStartY = ev.touches[0].clientY;
          dragStartTime = Date.now();
          lastDelta = 0;
        }
      }, { passive: true });
      handle.addEventListener("touchmove", function (ev) {
        if (ev.touches && ev.touches[0]) {
          const dy = Math.max(0, ev.touches[0].clientY - dragStartY);
          lastDelta = dy;
          drawer.style.transform = "translateY(" + dy + "px)";
        }
      }, { passive: true });
      handle.addEventListener("touchend", function () {
        const dt = Math.max(1, Date.now() - dragStartTime);
        const velocity = lastDelta / dt;
        drawer.style.transform = "";
        if (lastDelta > SHEET_DISMISS_DELTA_PX || velocity > SHEET_DISMISS_VELOCITY) {
          closeDrawer();
        }
      });
      handle.addEventListener("touchcancel", function () {
        lastDelta = 0;
        drawer.style.transform = "";
      });
      drawer.appendChild(handle);

      const head = el(doc, "div", { className: "csg-mh-drawer-head" });
      const tw = el(doc, "div", { className: "csg-mh-drawer-title-wrap" });
      const ib = el(doc, "div", { className: "csg-mh-icon-box csg-mh-icon-box-sm" });
      ib.appendChild(buildSvgIcon(doc, c.id, 20));
      const ts = el(doc, "div", null);
      ts.appendChild(el(doc, "h2", { className: "csg-mh-drawer-title" }, c.name));
      const sub = el(doc, "div", { className: "csg-mh-drawer-sub" });
      sub.appendChild(el(doc, "span", { className: "csg-mh-meta-badge" }, statusLabel(getStatus(c.id))));
      sub.appendChild(el(doc, "span", { className: "csg-mh-meta-badge" }, c.transport));
      ts.appendChild(sub);
      tw.appendChild(ib);
      tw.appendChild(ts);

      const closeBtn = el(doc, "button", {
        type: "button",
        className: "csg-mh-icon-btn csg-mh-drawer-close",
        "aria-label": "Close inspector",
        "data-testid": "mcp-hub-drawer-close",
      });
      closeBtn.appendChild(buildSvgIcon(doc, "close", 18));
      closeBtn.addEventListener("click", closeDrawer);

      head.appendChild(tw);
      head.appendChild(closeBtn);
      drawer.appendChild(head);

      const tabs = el(doc, "div", { className: "csg-mh-drawer-tabs", role: "tablist", "data-csg-hscroll": "1" });
      for (let i = 0; i < DRAWER_TABS.length; i++) {
        const td = DRAWER_TABS[i];
        const active = state.drawerTab === td.id;
        const tb = el(doc, "button", {
          type: "button",
          role: "tab",
          "aria-selected": active ? "true" : "false",
          className: active ? "csg-mh-tab is-active" : "csg-mh-tab",
          "data-testid": "mcp-drawer-tab-" + td.id,
        }, td.label);
        tb.addEventListener("click", function () {
          state.drawerTab = td.id;
          render();
        });
        tabs.appendChild(tb);
      }
      drawer.appendChild(tabs);
      drawer.appendChild(buildDrawerBody(c));
      backdrop.appendChild(drawer);
      return backdrop;
    }

    function buildModal() {
      if (!state.modalOpen) return null;
      const backdrop = el(doc, "div", { className: "csg-mh-modal-backdrop", "data-testid": "mcp-hub-modal-backdrop" });
      backdrop.addEventListener("click", function (ev) {
        if (ev.target === backdrop) closeModal();
      });

      const modal = el(doc, "div", {
        className: "csg-mh-modal",
        role: "dialog",
        "aria-modal": "true",
        "aria-label": "Add Custom MCP Server",
        "data-testid": "mcp-hub-modal",
      });

      const head = el(doc, "div", { className: "csg-mh-modal-head" });
      head.appendChild(el(doc, "h2", { className: "csg-mh-modal-title" }, "Add Custom MCP Server"));
      const cl = el(doc, "button", {
        type: "button",
        className: "csg-mh-icon-btn",
        "aria-label": "Close modal",
        "data-testid": "mcp-hub-modal-close",
      });
      cl.appendChild(buildSvgIcon(doc, "close", 16));
      cl.addEventListener("click", closeModal);
      head.appendChild(cl);
      modal.appendChild(head);

      const body = el(doc, "div", { className: "csg-mh-modal-body" });
      const tabs = el(doc, "div", { className: "csg-mh-seg", role: "tablist" });
      const mTabs = [
        { id: "http", label: "Streamable HTTP" },
        { id: "sse", label: "SSE" },
        { id: "stdio", label: "Local Stdio" },
        { id: "import", label: "Import JSON" },
      ];
      for (let i = 0; i < mTabs.length; i++) {
        const mt = mTabs[i];
        const active = state.modalTab === mt.id;
        const tb = el(doc, "button", {
          type: "button",
          role: "tab",
          "aria-selected": active ? "true" : "false",
          "aria-pressed": active ? "true" : "false",
          className: active ? "csg-mh-seg-btn is-active" : "csg-mh-seg-btn",
          "data-testid": "mcp-modal-tab-" + mt.id,
        }, mt.label);
        tb.addEventListener("click", function () {
          state.modalTab = mt.id;
          state.modalError = "";
          render();
        });
        tabs.appendChild(tb);
      }
      body.appendChild(tabs);

      if (state.modalError) {
        body.appendChild(el(doc, "div", { className: "csg-mh-error-box", "data-testid": "mcp-modal-error" }, state.modalError));
      }

      let nameInput = null;
      let targetInput = null;
      let jsonArea = null;

      if (state.modalTab === "import") {
        const f = el(doc, "div", { className: "csg-mh-field" });
        f.appendChild(el(doc, "label", { className: "csg-mh-label" }, "Paste mcp_config.json"));
        jsonArea = el(doc, "textarea", {
          className: "csg-mh-textarea",
          "data-testid": "mcp-import-json-input",
          placeholder: '{"mcpServers":{"my-srv":{"url":"https://mcp.example.com"}}}',
          value: state.modalDraft.json,
        });
        jsonArea.addEventListener("input", function (ev) {
          state.modalDraft.json = ev.target.value;
        });
        f.appendChild(jsonArea);
        f.appendChild(el(doc, "p", { className: "csg-mh-hint" }, "Values matching token/secret/password are never stored in browser logs."));
        body.appendChild(f);
      } else {
        const nf = el(doc, "div", { className: "csg-mh-field" });
        nf.appendChild(el(doc, "label", { className: "csg-mh-label" }, "Server Name"));
        nameInput = el(doc, "input", {
          type: "text",
          className: "csg-mh-input",
          "data-testid": "mcp-custom-name",
          placeholder: "e.g. Internal Docs MCP",
          value: state.modalDraft.name,
        });
        nameInput.addEventListener("input", function (ev) {
          state.modalDraft.name = ev.target.value;
        });
        nf.appendChild(nameInput);
        body.appendChild(nf);

        const tf = el(doc, "div", { className: "csg-mh-field" });
        tf.appendChild(
          el(
            doc,
            "label",
            { className: "csg-mh-label" },
            state.modalTab === "stdio" ? "Binary Command (via darkmatter-daemon)" : "Endpoint URL (https:// or localhost)"
          )
        );
        targetInput = el(doc, "input", {
          type: "text",
          className: "csg-mh-input",
          "data-testid": "mcp-custom-target",
          placeholder: state.modalTab === "stdio" ? "my-mcp-bin --stdio" : "https://mcp.example.com/mcp",
          value: state.modalDraft.target,
        });
        targetInput.addEventListener("input", function (ev) {
          state.modalDraft.target = ev.target.value;
        });
        tf.appendChild(targetInput);
        body.appendChild(tf);
      }

      modal.appendChild(body);

      const foot = el(doc, "div", { className: "csg-mh-modal-foot" });
      const cancel = el(doc, "button", { type: "button", className: "csg-mh-btn csg-mh-btn-ghost" }, "Cancel");
      cancel.addEventListener("click", closeModal);

      const submit = el(doc, "button", {
        type: "button",
        className: "csg-mh-btn csg-mh-btn-primary",
        "data-testid": "mcp-modal-submit",
      }, state.modalTab === "import" ? "Import Servers" : "Save Server");
      submit.addEventListener("click", function () {
        if (state.modalTab === "import") {
          let parsed;
          try {
            parsed = JSON.parse(jsonArea.value || "");
          } catch (_) {
            state.modalError = "Invalid JSON. Check syntax and try again.";
            render();
            return;
          }
          const servers = parsed && parsed.mcpServers && typeof parsed.mcpServers === "object"
            ? parsed.mcpServers
            : null;
          if (!servers) {
            state.modalError = "Expected an object with an mcpServers map.";
            render();
            return;
          }
          const keys = Object.keys(servers);
          if (!keys.length) {
            state.modalError = "mcpServers map is empty.";
            render();
            return;
          }
          let added = 0;
          for (let i = 0; i < keys.length; i++) {
            const k = keys[i];
            const entry = servers[k] || {};
            if (entry.url) {
              const check = validateEndpointUrl(entry.url);
              if (!check.ok) {
                state.modalError = k + ": " + check.error;
                render();
                return;
              }
              addCustomConnector({ id: k, name: k, transport: "HTTP", endpoint: check.url, isLocal: false });
              added++;
            } else if (entry.command) {
              const args = Array.isArray(entry.args) ? " " + entry.args.join(" ") : "";
              addCustomConnector({
                id: k,
                name: k,
                transport: "stdio",
                command: String(entry.command) + args,
                isLocal: true,
              });
              added++;
            }
          }
          if (!added) {
            state.modalError = "No valid server entries found (need url or command).";
            render();
          }
          return;
        }

        const name = nameInput ? nameInput.value.trim() : "";
        const target = targetInput ? targetInput.value.trim() : "";
        if (!name) {
          state.modalError = "Server name is required.";
          render();
          return;
        }
        if (state.modalTab === "stdio") {
          if (!target) {
            state.modalError = "Command is required for local stdio servers.";
            render();
            return;
          }
          addCustomConnector({ name: name, transport: "stdio", command: target, isLocal: true });
        } else {
          const check = validateEndpointUrl(target);
          if (!check.ok) {
            state.modalError = check.error;
            render();
            return;
          }
          addCustomConnector({
            name: name,
            transport: state.modalTab === "sse" ? "SSE" : "HTTP",
            endpoint: check.url,
            isLocal: false,
          });
        }
      });

      foot.appendChild(cancel);
      foot.appendChild(submit);
      modal.appendChild(foot);
      backdrop.appendChild(modal);
      return backdrop;
    }

    function render() {
      if (!containerEl) return;
      if (spotlightTimer) {
        clearTimeout(spotlightTimer);
        spotlightTimer = null;
      }
      if (state.abMode === "custom") {
        const applier = globalScope.CSGVdomApplier;
        if (applier && typeof applier.mountSurface === "function") {
          applier.mountSurface(MCP_HUB_SURFACE_ID, containerEl, { bindEvents: true });
          return;
        }
      }

      let focusRestoreId = null;
      let focusSelStart = null;
      let focusSelEnd = null;
      const prevActive = doc.activeElement;
      if (prevActive && typeof prevActive.getAttribute === "function") {
        const prevTid = prevActive.getAttribute("data-testid");
        if (
          prevTid === "mcp-hub-search-input" ||
          prevTid === "mcp-tools-search" ||
          prevTid === "mcp-custom-name" ||
          prevTid === "mcp-custom-target" ||
          prevTid === "mcp-import-json-input"
        ) {
          focusRestoreId = prevTid;
          if (typeof prevActive.selectionStart === "number") focusSelStart = prevActive.selectionStart;
          if (typeof prevActive.selectionEnd === "number") focusSelEnd = prevActive.selectionEnd;
        }
      }

      while (containerEl.firstChild) containerEl.removeChild(containerEl.firstChild);

      let connectedCount = 0;
      for (let i = 0; i < state.connectors.length; i++) {
        if (getStatus(state.connectors[i].id) === "connected") connectedCount++;
      }

      const root = el(doc, "div", {
        className: "flex-1 min-h-0 min-w-0 overflow-y-auto [scrollbar-gutter:stable] custom-scrollbar flex flex-col bg-background",
        "data-testid": "mcp-hub-root",
        "data-surface-id": String(MCP_HUB_SURFACE_ID),
      });

      /* Sticky Header (copied 1:1 from plugins_marketplace.js) */
      const stickyHead = el(doc, "div", { className: "sticky top-0 z-20 bg-background" });
      const hdrInner = el(doc, "div", { className: "w-full max-w-4xl mx-auto px-4 sm:px-8 pt-8 pb-4 flex flex-col gap-4" });

      const titleRow = el(doc, "div", { className: "flex flex-wrap items-center justify-between gap-2 sm:gap-4" });
      const titleLeft = el(doc, "div", { className: "flex items-center gap-2.5 min-w-0" });
      titleLeft.appendChild(el(doc, "h1", { className: "text-xl font-medium text-foreground select-none sm:px-3 m-0" }, "MCP Hub"));
      titleLeft.appendChild(el(doc, "span", {
        className: "text-xs text-muted-foreground whitespace-nowrap",
        "data-testid": "mcp-metric-connected",
      }, connectedCount + " connected"));
      titleRow.appendChild(titleLeft);

      const rightActions = el(doc, "div", { className: "flex flex-wrap items-center gap-2" });

      const bAdd = el(doc, "button", {
        type: "button",
        "data-testid": "mcp-hub-add-btn",
        className: "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-foreground hover:opacity-90 border border-border h-8 text-sm rounded-lg gap-1.5 px-2.5",
      });
      const addIconWrap = el(doc, "span", { className: "shrink-0 flex items-center" });
      addIconWrap.appendChild(buildSvgIcon(doc, "plus-16", 16));
      bAdd.appendChild(addIconWrap);
      bAdd.appendChild(el(doc, "span", null, "Add Custom"));
      bAdd.addEventListener("click", function () { openModal("http"); });
      rightActions.appendChild(bAdd);

      const nav = el(doc, "nav", {
        "aria-label": "MCP Hub views",
        "data-testid": "mcp-hub-tabs",
        className: "agy-pill inline-flex items-center h-8 rounded-lg border border-border bg-secondary/20 p-0.5 gap-0.5 select-none",
      });
      for (let i = 0; i < VIEW_TABS.length; i++) {
        const vt = VIEW_TABS[i];
        const active = state.filter === vt.id;
        const baseCls = "agy-pill inline-flex items-center justify-center h-full px-2 rounded-md shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary";
        const tabLink = el(doc, "a", {
          href: "#mcp/" + vt.id,
          "aria-current": active ? "page" : null,
          "data-status": active ? "active" : null,
          "data-testid": "mcp-tab-" + vt.id,
          className: active ? baseCls + " bg-secondary text-foreground active" : baseCls + " text-secondary-foreground hover:text-foreground",
        }, vt.label);
        tabLink.addEventListener("click", (function (tid) {
          return function (ev) {
            if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
            state.filter = tid;
            state.filterOpen = false;
            render();
          };
        })(vt.id));
        nav.appendChild(tabLink);
      }
      rightActions.appendChild(nav);
      titleRow.appendChild(rightActions);
      hdrInner.appendChild(titleRow);

      /* Search + Filter Button + Dropdown Menu (copied 1:1 from plugins_marketplace.js) */
      const searchRow = el(doc, "div", { className: "relative flex items-center gap-2" });
      const searchCol = el(doc, "div", { className: "min-w-0 flex-1" });
      const searchFlex = el(doc, "div", { className: "flex items-center" });
      const searchWrap = el(doc, "div", { className: "agy-field csg-mkt-search-wrap focus-within-ring relative flex items-center h-8 grow rounded-lg bg-muted border border-border transition-colors" });
      searchWrap.appendChild(buildSvgIcon(doc, "search-16", 16));
      const sInput = el(doc, "input", {
        type: "text",
        placeholder: "Search MCP servers...",
        "data-testid": "mcp-hub-search-input",
        "aria-label": "Search MCP servers",
        className: "csg-mkt-search-input w-full h-full !pl-7 pr-3 placeholder:text-placeholder bg-transparent outline-none no-focus-ring text-foreground select-text",
        value: state.query,
      });
      sInput.addEventListener("input", function (ev) {
        state.query = ev.target.value;
        render();
      });
      searchWrap.appendChild(sInput);
      searchFlex.appendChild(searchWrap);
      searchCol.appendChild(searchFlex);
      searchRow.appendChild(searchCol);

      const filterBtn = el(doc, "button", {
        type: "button",
        className: "csg-mkt-filter-btn agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer bg-muted border border-border text-secondary-foreground hover:text-foreground agy-pill h-8 w-8 shrink-0 flex items-center justify-center rounded-lg",
        "aria-label": "Filter MCP servers",
        "aria-haspopup": "menu",
        "aria-expanded": state.filterOpen ? "true" : "false",
        "data-testid": "marketplace-filter-button",
      });
      filterBtn.appendChild(buildSvgIcon(doc, "filter-16", 16));
      filterBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        setFilterMenuOpen(!state.filterOpen);
      });
      searchRow.appendChild(filterBtn);

      const filterMenu = el(doc, "div", {
        "data-testid": "marketplace-filter-menu",
        role: "menu",
        "data-open": state.filterOpen ? "true" : "false",
        className: (state.filterOpen ? "" : "hidden ") + "min-w-[230px] rounded-xl border border-border bg-card p-1.5 shadow-xl",
      });
      for (let i = 0; i < FILTER_DEFS.length; i++) {
        const fd = FILTER_DEFS[i];
        const sel = state.filter === fd.id;
        const mi = el(doc, "button", {
          type: "button",
          role: "menuitemradio",
          "aria-checked": sel ? "true" : "false",
          "data-testid": "mcp-filter-" + fd.id,
          className: "w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none cursor-pointer transition-colors " +
            (sel
              ? "bg-secondary text-foreground font-medium"
              : "bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground"),
        }, fd.label);
        mi.addEventListener("click", (function (fid) {
          return function () {
            state.filter = fid;
            state.filterOpen = false;
            render();
          };
        })(fd.id));
        filterMenu.appendChild(mi);
      }
      searchRow.appendChild(filterMenu);

      hdrInner.appendChild(searchRow);
      stickyHead.appendChild(hdrInner);
      root.appendChild(stickyHead);

      /* Main Body Container (copied 1:1 from plugins_marketplace.js) */
      const mktWrap = el(doc, "div", {
        className: "w-full max-w-4xl mx-auto px-4 sm:px-8 pt-2 pb-20 flex flex-col gap-4",
        "data-testid": "customizations-marketplace",
      });
      const results = el(doc, "div", {
        className: "flex flex-col gap-10",
        "data-testid": "customizations-results",
      });

      const q = state.query.trim().toLowerCase();
      if (!q && state.filter === "all") {
        const spot = buildFeaturedCarousel();
        if (spot) results.appendChild(spot);
      }

      const matched = state.connectors.filter(matchesFilter);
      const flagship = matched.filter(function (c) { return c.flagship; });
      const eco = matched.filter(function (c) { return !c.flagship && !c.isCustom; });
      const custom = matched.filter(function (c) { return c.isCustom; });

      function appendShelf(title, desc, items, gridClass) {
        if (!items.length) return;
        const sec = el(doc, "section", { "aria-label": title, className: "flex flex-col gap-3" });
        const head = el(doc, "div", { className: "px-3 flex flex-col gap-1" });
        head.appendChild(el(doc, "h2", { className: "m-0 text-lg font-medium text-foreground" }, title));
        if (desc) head.appendChild(el(doc, "p", { className: "m-0 text-sm text-muted-foreground" }, desc));
        sec.appendChild(head);
        const grid = el(doc, "div", { className: gridClass || "grid gap-2 grid-cols-1 sm:grid-cols-2" });
        for (let i = 0; i < items.length; i++) grid.appendChild(buildCard(items[i]));
        sec.appendChild(grid);
        results.appendChild(sec);
      }

      appendShelf(
        "Flagship Connectors",
        "Core local and edge MCP bridges for reverse engineering, game dev, and deployments.",
        flagship,
        "csg-mcp-flagship-grid grid gap-2 grid-cols-1 sm:grid-cols-3"
      );
      appendShelf(
        "Ecosystem",
        "Cloud APIs, browser automation, and database connectors.",
        eco
      );
      appendShelf(
        "Custom Servers",
        "MCP servers added from HTTPS URLs, local stdio commands, or imported JSON.",
        custom
      );

      if (!flagship.length && !eco.length && !custom.length) {
        const empty = el(doc, "div", { className: "px-3 py-12 flex flex-col items-start gap-2" });
        const emptyTitle = (!q && state.filter === "connected")
          ? "No connected MCP servers"
          : "No MCP servers found";
        const emptySub = (!q && state.filter === "connected")
          ? "Connect a server from All or add a custom endpoint."
          : "Try clearing your search or category filter.";
        empty.appendChild(el(doc, "p", { className: "m-0 text-base font-medium text-foreground" }, emptyTitle));
        empty.appendChild(el(doc, "p", { className: "m-0 text-sm text-muted-foreground" }, emptySub));
        results.appendChild(empty);
      }

      mktWrap.appendChild(results);
      root.appendChild(mktWrap);

      const drawerEl = buildDrawer();
      if (drawerEl) root.appendChild(drawerEl);
      const modalEl = buildModal();
      if (modalEl) root.appendChild(modalEl);

      toastNode = null;
      if (state.toastMsg) {
        toastNode = el(doc, "div", { className: "csg-mh-toast", role: "status", "aria-live": "polite" }, state.toastMsg);
        root.appendChild(toastNode);
      }

      containerEl.appendChild(root);

      if (focusRestoreId && typeof containerEl.querySelector === "function") {
        const restored = containerEl.querySelector('[data-testid="' + focusRestoreId + '"]');
        if (restored && typeof restored.focus === "function") {
          try {
            restored.focus({ preventScroll: true });
          } catch (_) {
            restored.focus();
          }
          if (typeof restored.setSelectionRange === "function" && focusSelStart !== null) {
            try {
              restored.setSelectionRange(focusSelStart, focusSelEnd !== null ? focusSelEnd : focusSelStart);
            } catch (_) {}
          }
        }
      }
    }

    function onDocClick(ev) {
      if (!state.filterOpen) return;
      const target = ev && ev.target;
      if (target && typeof target.closest === "function") {
        if (
          target.closest('[data-testid="marketplace-filter-menu"]') ||
          target.closest('[data-testid="marketplace-filter-button"]')
        ) {
          return;
        }
      }
      setFilterMenuOpen(false);
    }

    function onKeyDown(ev) {
      if (ev.key === "Escape") {
        if (state.filterOpen) {
          setFilterMenuOpen(false);
        } else if (state.modalOpen) closeModal();
        else if (state.drawerOpen) closeDrawer();
      }
    }

    function onEngineReady() {
      loadConnectors();
      render();
    }

    loadConnectors();
    if (doc && typeof doc.addEventListener === "function") {
      doc.addEventListener("keydown", onKeyDown);
      doc.addEventListener("click", onDocClick);
    }
    if (globalScope && typeof globalScope.addEventListener === "function") {
      globalScope.addEventListener("csg:mcp-hub-engine-ready", onEngineReady);
      globalScope.addEventListener("csg:mcp-connectors-ready", onEngineReady);
      globalScope.addEventListener("csg:mcp-hub-changed", onEngineReady);
      globalScope.addEventListener("dm:mcp-os-change", onEngineReady);
    }
    const initSlug = options.initialSlug || options.slug;
    if (initSlug) {
      state.selectedId = String(initSlug);
      state.drawerOpen = true;
    }
    render();

    const ctrl = {
      render: render,
      refreshAll: refreshAll,
      openDrawer: openDrawer,
      closeDrawer: closeDrawer,
      openModal: openModal,
      closeModal: closeModal,
      setFilter: function (id) { state.filter = id; render(); },
      setQuery: function (q) { state.query = String(q || ""); render(); },
      setOs: function (os) { state.os = os; render(); },
      getState: function () { return state; },
      destroy: function () {
        if (spotlightTimer) {
          clearTimeout(spotlightTimer);
          spotlightTimer = null;
        }
        if (drawerCloseTimer) {
          clearTimeout(drawerCloseTimer);
          drawerCloseTimer = null;
        }
        if (modalCloseTimer) {
          clearTimeout(modalCloseTimer);
          modalCloseTimer = null;
        }
        spotlightHostEl = null;
        spotlightRingEl = null;
        if (state.toastTimer) {
          clearTimeout(state.toastTimer);
          state.toastTimer = null;
        }
        if (doc && typeof doc.removeEventListener === "function") {
          doc.removeEventListener("keydown", onKeyDown);
          doc.removeEventListener("click", onDocClick);
        }
        if (globalScope && typeof globalScope.removeEventListener === "function") {
          globalScope.removeEventListener("csg:mcp-hub-engine-ready", onEngineReady);
          globalScope.removeEventListener("csg:mcp-connectors-ready", onEngineReady);
          globalScope.removeEventListener("csg:mcp-hub-changed", onEngineReady);
          globalScope.removeEventListener("dm:mcp-os-change", onEngineReady);
        }
        if (containerEl && containerEl._csgMcpController === ctrl) {
          delete containerEl._csgMcpController;
        }
      },
    };
    if (containerEl) containerEl._csgMcpController = ctrl;
    return ctrl;
  }

  const api = {
    MCP_HUB_SURFACE_ID: MCP_HUB_SURFACE_ID,
    FILTER_DEFS: FILTER_DEFS,
    DRAWER_TABS: DRAWER_TABS,
    FALLBACK_CONNECTORS: FALLBACK_CONNECTORS,
    shouldUseCustom: shouldUseCustom,
    validateEndpointUrl: validateEndpointUrl,
    redactValue: redactValue,
    detectClientOs: detectClientOs,
    mount: createController,
    open: function (containerEl, opts) { return createController(containerEl, opts); },
    show: function (containerEl, opts) { return createController(containerEl, opts); },
  };

  globalScope.CSGMcpHubView = api;
})(typeof window !== "undefined" ? window : globalThis);
