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
      const svg = svgEl(doc, "svg", {
        xmlns: SVG_NS,
        width: String(s),
        height: String(s),
        viewBox: "0 0 32 32",
        fill: "none",
        "aria-hidden": "true",
      });
      svg.appendChild(svgEl(doc, "rect", { x: "2", y: "2", width: "28", height: "28", rx: "7", fill: "#180b24" }));
      svg.appendChild(svgEl(doc, "path", {
        d: "M16.5 5.5c1.1 3.6 5.2 5.9 5.5 11.1.2 4.1-2.5 7.9-6 8.4-3.7-.4-6.3-3.5-6.1-7.4.1-2.5 1.3-4.6 2.8-6.4-.1 1.6.6 2.6 1.6 3 .2-3.4.9-6.2 2.2-8.7z",
        fill: "#a855f7",
      }));
      svg.appendChild(svgEl(doc, "path", {
        d: "M16.3 12.2c.9 2.3 3.1 3.8 3 6.9-.1 2.4-1.6 4.4-3.3 4.8-1.9-.3-3.4-2.1-3.3-4.2.1-1.9 1.2-3.2 2.2-4.6.2 1.1.7 1.6 1.4 1.8-.2-1.8-.2-3.2 0-4.7z",
        fill: "#34d399",
      }));
      return svg;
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
      svg.setAttribute("stroke", "#d6006c");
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
      return JSON.parse(raw);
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
      toastMsg: "",
      toastTimer: null,
      refreshing: false,
      abMode: shouldUseCustom() ? "custom" : "js",
    };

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

    function showToast(msg) {
      state.toastMsg = String(msg || "");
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

    async function connectServer(id) {
      const c = getConnector(id);
      if (!c) return;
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
            state.statuses[id] = res.needsDaemon ? "needs-daemon" : "error";
            pushLog(id, "ERR", "initialize", 1, ms, { error: res.error || "Connection failed" });
            showToast(c.name + ": " + (res.error || "failed to connect"));
          } else {
            state.statuses[id] = "connected";
            pushLog(id, "RX", "initialize", 1, ms, { ok: true, tools: c.tools.length });
            showToast(c.name + " connected (" + ms + " ms)");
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
          pushLog(id, "ERR", "initialize", 1, ms, { error: "darkmatter-daemon offline on 127.0.0.1:29415" });
          showToast(c.name + " needs darkmatter-daemon running");
        } else {
          state.statuses[id] = "error";
          pushLog(id, "ERR", "initialize", 1, ms, { error: "MCP hub engine not loaded yet" });
          showToast("Engine loading; retry shortly");
        }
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
      state.selectedId = id;
      state.drawerOpen = true;
      if (tab) state.drawerTab = tab;
      state.toolSearch = "";
      render();
    }

    function closeDrawer() {
      state.drawerOpen = false;
      render();
    }

    function openModal(tab) {
      state.modalOpen = true;
      state.modalTab = tab || "http";
      state.modalError = "";
      render();
    }

    function closeModal() {
      state.modalOpen = false;
      state.modalError = "";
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
      loadConnectors();
      state.modalOpen = false;
      state.modalError = "";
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
      for (let i = 0; i < c.tools.length; i++) {
        if (c.tools[i].name.toLowerCase().includes(q)) return true;
      }
      return false;
    }

    /* ---------------- DOM Rendering ---------------- */

    let toastNode = null;

    function buildCard(c) {
      const status = getStatus(c.id);
      const isConn = status === "connected";
      const lat = getLatency(c.id);

      const card = el(doc, "article", {
        className: c.flagship ? "csg-mh-card csg-mh-card-flagship" : "csg-mh-card",
        "data-connector-id": c.id,
        "data-connector-status": status,
        "data-testid": c.flagship ? "mcp-hub-flagship-card" : "mcp-hub-eco-card",
        tabindex: "0",
        role: "button",
        "aria-label": c.name + " connector, " + statusLabel(status),
      });
      card.addEventListener("click", function () { openDrawer(c.id, "overview"); });
      card.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openDrawer(c.id, "overview");
        }
      });

      const iconBox = el(doc, "div", { className: "csg-mh-icon-box" });
      iconBox.appendChild(buildSvgIcon(doc, c.id, 30));

      const body = el(doc, "div", { className: "csg-mh-card-body" });
      const titleRow = el(doc, "div", { className: "csg-mh-card-title-row" });
      titleRow.appendChild(el(doc, "h3", { className: "csg-mh-card-name" }, c.name));
      if (isConn || status === "connecting" || status === "probing" || status === "error" || status === "needs-daemon" || status === "auth-required") {
        titleRow.appendChild(el(doc, "span", { className: "csg-mh-status-pill", "data-status": status }, statusLabel(status)));
      }
      if (c.isCustom) {
        titleRow.appendChild(el(doc, "span", { className: "csg-mh-meta-badge" }, "Custom"));
      }
      if (typeof lat === "number") {
        titleRow.appendChild(el(doc, "span", { className: "csg-mh-meta-badge" }, Math.round(lat) + " ms"));
      }
      body.appendChild(titleRow);
      body.appendChild(el(doc, "p", { className: "csg-mh-card-desc", title: c.description }, c.description));

      const actionWrap = el(doc, "div", { className: "csg-mh-card-action" });
      const cta = el(doc, "button", {
        type: "button",
        className: isConn ? "csg-mh-btn csg-mh-btn-sm" : "csg-mh-btn csg-mh-btn-primary csg-mh-btn-sm",
        "data-testid": "mcp-card-cta-" + c.id,
      }, isConn ? "Manage" : "Connect");
      cta.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (isConn) openDrawer(c.id, "overview");
        else connectServer(c.id);
      });
      actionWrap.appendChild(cta);

      card.appendChild(iconBox);
      card.appendChild(body);
      card.appendChild(actionWrap);
      return card;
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
          ["Tools", String(c.tools.length)],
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

        const bToggle = el(doc, "button", {
          type: "button",
          className: isConn ? "csg-mh-btn csg-mh-btn-danger csg-mh-btn-sm" : "csg-mh-btn csg-mh-btn-primary csg-mh-btn-sm",
          "data-testid": "mcp-action-toggle-conn",
        }, isConn ? "Disconnect" : "Connect");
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
        body.appendChild(search);

        const q = state.toolSearch.trim().toLowerCase();
        const filtered = c.tools.filter(function (t) {
          return !q || t.name.toLowerCase().includes(q) || t.description.toLowerCase().includes(q);
        });

        if (!filtered.length) {
          body.appendChild(el(doc, "div", { className: "csg-mh-empty" }, "No tools match your search."));
          return body;
        }

        for (let i = 0; i < filtered.length; i++) {
          const tool = filtered[i];
          const key = c.id + ":" + tool.name;
          const expanded = state.expandedTool === key || i === 0 && !state.expandedTool;
          const item = el(doc, "div", { className: "csg-mh-tool-item" });

          const head = el(doc, "div", { className: "csg-mh-tool-head" });
          const nameBtn = el(doc, "button", { type: "button", className: "csg-mh-btn csg-mh-btn-ghost csg-mh-btn-sm" }, tool.name);
          nameBtn.addEventListener("click", function () {
            state.expandedTool = expanded ? "__none__" : key;
            render();
          });
          head.appendChild(nameBtn);
          head.appendChild(el(doc, "span", { className: "csg-mh-meta-badge" }, getPerm(c.id, tool).toUpperCase()));
          item.appendChild(head);
          item.appendChild(el(doc, "p", { className: "csg-mh-tool-desc" }, tool.description));

          if (expanded) {
            const ta = el(doc, "textarea", {
              className: "csg-mh-textarea",
              "data-testid": "mcp-tool-args-" + tool.name,
              value: state.toolArgs[key] !== undefined ? state.toolArgs[key] : safeJsonStringify(tool.defaultArgs || {}),
            });
            ta.addEventListener("input", function (ev) {
              state.toolArgs[key] = ev.target.value;
            });
            item.appendChild(ta);

            const row = el(doc, "div", { className: "csg-mh-action-row" });
            const runBtn = el(doc, "button", {
              type: "button",
              className: "csg-mh-btn csg-mh-btn-primary csg-mh-btn-sm",
              "data-testid": "mcp-tool-run-" + tool.name,
            }, "Run Tool");
            runBtn.addEventListener("click", function () { runTool(c.id, tool); });
            row.appendChild(runBtn);
            item.appendChild(row);

            if (state.toolResults[key]) {
              const res = state.toolResults[key];
              const meta = el(doc, "div", { className: "csg-mh-hint" }, (res.ok ? "OK" : "Error") + " (" + res.latencyMs + " ms)");
              item.appendChild(meta);
              item.appendChild(el(doc, "pre", { className: "csg-mh-code", "data-testid": "mcp-tool-output-" + tool.name }, res.output));
            }
          }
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
              ? "darkmatter-daemon reachable on 127.0.0.1:29415. Enrolled requests authenticate automatically."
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
            state.authDrafts[c.id][k] = Boolean(ev.target.value);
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
      for (let i = 0; i < c.tools.length; i++) {
        const tool = c.tools[i];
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
      if (state.abMode === "custom") {
        const applier = globalScope.CSGVdomApplier;
        if (applier && typeof applier.mountSurface === "function") {
          applier.mountSurface(MCP_HUB_SURFACE_ID, containerEl, { bindEvents: true });
          return;
        }
      }

      while (containerEl.firstChild) containerEl.removeChild(containerEl.firstChild);

      const root = el(doc, "section", {
        className: "csg-mh-root",
        "data-testid": "mcp-hub-root",
        "data-surface-id": String(MCP_HUB_SURFACE_ID),
      });

      /* Sticky Header (aligned with Plugins Marketplace) */
      const stickyHead = el(doc, "div", { className: "csg-mh-sticky-head" });
      const hdr = el(doc, "header", { className: "csg-mh-header" });
      const trow = el(doc, "div", { className: "csg-mh-title-row" });
      trow.appendChild(el(doc, "h1", { className: "csg-mh-title" }, "MCP Hub"));

      const hact = el(doc, "div", { className: "csg-mh-header-actions" });
      const bImp = el(doc, "button", { type: "button", className: "csg-mh-btn", "data-testid": "mcp-hub-import-btn" }, "Import Config");
      bImp.addEventListener("click", function () { openModal("import"); });
      const bAdd = el(doc, "button", { type: "button", className: "csg-mh-btn csg-mh-btn-primary", "data-testid": "mcp-hub-add-btn" }, "+ Add Custom");
      bAdd.addEventListener("click", function () { openModal("http"); });
      hact.appendChild(bImp);
      hact.appendChild(bAdd);
      trow.appendChild(hact);
      hdr.appendChild(trow);

      /* Search + Filter Pills */
      const ctrl = el(doc, "div", { className: "csg-mh-controls" });
      const sw = el(doc, "div", { className: "csg-mh-search-wrap" });
      const sIcon = el(doc, "span", { className: "csg-mh-search-icon" });
      sIcon.appendChild(buildSvgIcon(doc, "search", 16));
      const sInput = el(doc, "input", {
        type: "search",
        className: "csg-mh-search-input",
        placeholder: "Search connectors...",
        value: state.query,
        "data-testid": "mcp-hub-search-input",
        "aria-label": "Search MCP connectors",
      });
      sInput.addEventListener("input", function (ev) {
        state.query = ev.target.value;
        render();
      });
      sw.appendChild(sIcon);
      sw.appendChild(sInput);
      ctrl.appendChild(sw);

      const pills = el(doc, "div", { className: "csg-mh-pills", role: "group", "aria-label": "Filter connectors", "data-csg-hscroll": "1" });
      for (let i = 0; i < FILTER_DEFS.length; i++) {
        const fd = FILTER_DEFS[i];
        const active = state.filter === fd.id;
        const pb = el(doc, "button", {
          type: "button",
          className: active ? "csg-mh-pill is-active" : "csg-mh-pill",
          "aria-pressed": active ? "true" : "false",
          "data-testid": "mcp-filter-" + fd.id,
        }, fd.label);
        pb.addEventListener("click", function () {
          state.filter = fd.id;
          render();
        });
        pills.appendChild(pb);
      }
      ctrl.appendChild(pills);
      hdr.appendChild(ctrl);
      stickyHead.appendChild(hdr);
      root.appendChild(stickyHead);

      const cont = el(doc, "div", { className: "csg-mh-container" });

      /* Live Status Strip */
      let connectedCount = 0;
      let totalTools = 0;
      const lats = [];
      for (let i = 0; i < state.connectors.length; i++) {
        const c = state.connectors[i];
        totalTools += c.tools.length;
        if (getStatus(c.id) === "connected") {
          connectedCount++;
          const l = getLatency(c.id);
          if (typeof l === "number") lats.push(l);
        }
      }
      const avgLat = lats.length
        ? Math.round(lats.reduce(function (a, b) { return a + b; }, 0) / lats.length) + " ms"
        : "--";

      const bar = el(doc, "div", { className: "csg-mh-status-bar", "data-testid": "mcp-hub-status-bar" });
      const metrics = el(doc, "div", { className: "csg-mh-metrics" });
      const mConn = el(doc, "span", { className: "csg-mh-metric" });
      mConn.appendChild(el(doc, "span", { className: "csg-mh-metric-val", "data-testid": "mcp-metric-connected" }, connectedCount + " connected"));
      metrics.appendChild(mConn);

      const mTools = el(doc, "span", { className: "csg-mh-metric" });
      mTools.appendChild(el(doc, "span", { className: "csg-mh-metric-val", "data-testid": "mcp-metric-tools" }, String(totalTools)));
      mTools.appendChild(el(doc, "span", null, "tools"));
      metrics.appendChild(mTools);

      const mLat = el(doc, "span", { className: "csg-mh-metric" });
      mLat.appendChild(el(doc, "span", { className: "csg-mh-metric-val", "data-testid": "mcp-metric-latency" }, avgLat));
      mLat.appendChild(el(doc, "span", null, "latency"));
      metrics.appendChild(mLat);

      const sact = el(doc, "div", { className: "csg-mh-status-actions" });
      sact.appendChild(
        el(
          doc,
          "span",
          { className: "csg-mh-daemon-chip", "data-online": state.daemonOnline ? "true" : "false" },
          state.daemonOnline ? "Daemon linked" : "Daemon offline"
        )
      );
      const bRef = el(doc, "button", {
        type: "button",
        className: "csg-mh-btn csg-mh-btn-sm",
        disabled: state.refreshing,
        "data-testid": "mcp-hub-refresh-all",
      }, state.refreshing ? "Refreshing..." : "Refresh All");
      bRef.addEventListener("click", refreshAll);
      sact.appendChild(bRef);

      bar.appendChild(metrics);
      bar.appendChild(sact);
      cont.appendChild(bar);

      /* Flagship Grid */
      const matched = state.connectors.filter(matchesFilter);
      const flagship = matched.filter(function (c) { return c.flagship; });
      const eco = matched.filter(function (c) { return !c.flagship && !c.isCustom; });
      const custom = matched.filter(function (c) { return c.isCustom; });

      const fSec = el(doc, "section", { className: "csg-mh-section" });
      const fHead = el(doc, "div", { className: "csg-mh-section-head" });
      fHead.appendChild(el(doc, "h2", { className: "csg-mh-section-title" }, "Flagship Connectors"));
      fHead.appendChild(el(doc, "span", { className: "csg-mh-section-meta" }, flagship.length + " featured"));
      fSec.appendChild(fHead);
      if (flagship.length) {
        const fGrid = el(doc, "div", { className: "csg-mh-featured-grid" });
        for (let i = 0; i < flagship.length; i++) fGrid.appendChild(buildCard(flagship[i]));
        fSec.appendChild(fGrid);
      } else {
        fSec.appendChild(el(doc, "div", { className: "csg-mh-empty" }, "No flagship connectors match this filter."));
      }
      cont.appendChild(fSec);

      /* Ecosystem Grid */
      const eSec = el(doc, "section", { className: "csg-mh-section" });
      const eHead = el(doc, "div", { className: "csg-mh-section-head" });
      eHead.appendChild(el(doc, "h2", { className: "csg-mh-section-title" }, "Ecosystem"));
      eHead.appendChild(el(doc, "span", { className: "csg-mh-section-meta" }, eco.length + " connectors"));
      eSec.appendChild(eHead);
      if (eco.length) {
        const eGrid = el(doc, "div", { className: "csg-mh-eco-grid" });
        for (let i = 0; i < eco.length; i++) eGrid.appendChild(buildCard(eco[i]));
        eSec.appendChild(eGrid);
      } else {
        eSec.appendChild(el(doc, "div", { className: "csg-mh-empty" }, "No ecosystem connectors match this filter."));
      }
      cont.appendChild(eSec);

      /* Custom Grid (only if user added any) */
      if (custom.length) {
        const cSec = el(doc, "section", { className: "csg-mh-section" });
        const cHead = el(doc, "div", { className: "csg-mh-section-head" });
        cHead.appendChild(el(doc, "h2", { className: "csg-mh-section-title" }, "Custom Servers"));
        cHead.appendChild(el(doc, "span", { className: "csg-mh-section-meta" }, custom.length + " custom"));
        cSec.appendChild(cHead);
        const cGrid = el(doc, "div", { className: "csg-mh-eco-grid" });
        for (let i = 0; i < custom.length; i++) cGrid.appendChild(buildCard(custom[i]));
        cSec.appendChild(cGrid);
        cont.appendChild(cSec);
      }

      root.appendChild(cont);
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
    }

    function onKeyDown(ev) {
      if (ev.key === "Escape") {
        if (state.modalOpen) closeModal();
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

    return {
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
        if (state.toastTimer) clearTimeout(state.toastTimer);
        if (doc && typeof doc.removeEventListener === "function") {
          doc.removeEventListener("keydown", onKeyDown);
        }
        if (globalScope && typeof globalScope.removeEventListener === "function") {
          globalScope.removeEventListener("csg:mcp-hub-engine-ready", onEngineReady);
          globalScope.removeEventListener("csg:mcp-connectors-ready", onEngineReady);
          globalScope.removeEventListener("csg:mcp-hub-changed", onEngineReady);
          globalScope.removeEventListener("dm:mcp-os-change", onEngineReady);
        }
      },
    };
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
