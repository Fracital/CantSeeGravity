/**
 * Darkmatter cross-platform MCP connector catalog.
 *
 * Implements the contract in docs/designs/mcp_connectors_os.md:
 *   - Flagship 1-click presets: IDA Pro, Roblox Studio, holyWisp
 *   - Ecosystem presets: GitHub, Cloudflare, Chrome DevTools, Postgres, Custom
 *   - OS auto-detection (userAgentData.platform -> platform -> UA -> linux)
 *     plus manual dm.mcp.osOverride preference
 *   - Per-OS plugin/config paths, PowerShell/bash/zsh commands, Blob downloads
 *   - Strict darkmatter://mcp/connect?... URI builder & validator
 *   - Recovery copy table for the 8-state connection machine
 *
 * Security invariants:
 *   - Zero hardcoded secrets, API keys, or bearer tokens; placeholders only.
 *   - Never invokes npm or npx in any generated command or script.
 *   - Strict deep-link allowlist: rejects unknown keys, duplicate keys,
 *     double-encoding, forbidden secret/exec keys, and arbitrary URLs.
 *   - Plain ASCII only, zero bundler/npm dependencies.
 */

export const HOST_OS_IDS = Object.freeze(["windows", "linux", "macos"]);
export const OS_OVERRIDE_KEY = "dm.mcp.osOverride";
export const OS_CHANGE_EVENT = "dm:mcp-os-change";

export const CONNECTOR_CATEGORIES = Object.freeze([
  "Reverse Engineering",
  "Game Dev",
  "Infra & Ops",
  "Databases",
  "Browser & Web",
  "Developer Tools",
  "Custom",
]);

export const DEEP_LINK_SCHEME = "darkmatter://mcp/connect";
export const DEEP_LINK_MAX_BYTES = 512;

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const UNSAFE_URI_CHARS_RE = /[\x00-\x20\x7f"'\\`;|$]/;
const DOUBLE_ENCODED_RE = /%(?:2f|5c|2e|25|0[0-9a-f]|1[0-9a-f]|7f)/i;
const WORKERS_RE = /^(?:[1-9]|1[0-6])$/;
const PORT_RE = /^[0-9]{4,5}$/;
const CONNECTOR_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;

const VALID_OS = new Set(HOST_OS_IDS);
const ALLOWED_DEEP_LINK_KEYS = new Set([
  "v",
  "connector",
  "transport",
  "os",
  "mode",
  "workers",
  "endpoint",
  "daemon_port",
]);
const FORBIDDEN_DEEP_LINK_KEYS = new Set([
  "token",
  "auth",
  "authorization",
  "bearer",
  "cookie",
  "secret",
  "key",
  "api_key",
  "apikey",
  "api-key",
  "password",
  "passwd",
  "code",
  "enroll_code",
  "phrase",
  "words",
  "cmd",
  "command",
  "arg",
  "args",
  "shell",
  "exec",
  "bin",
  "path",
  "cwd",
  "env",
  "host",
  "hub",
  "url",
  "redirect",
  "callback",
  "credential",
]);
const DEEP_LINK_COMPAT = Object.freeze({
  "ida-pro": Object.freeze({
    transports: new Set(["stdio"]),
    modes: new Set(["default", "headless", "gui"]),
  }),
  "roblox-studio": Object.freeze({
    transports: new Set(["stdio"]),
    modes: new Set(["default", "vinegar", "native"]),
  }),
  holywisp: Object.freeze({
    transports: new Set(["same-origin", "streamable-http", "stdio"]),
    modes: new Set(["default"]),
  }),
});
const ALLOWLISTED_ENDPOINTS = Object.freeze({
  "same-origin": new Set(["/api/mcp/holywisp/"]),
  "streamable-http": new Set(["https://holywisp-mcp.int.eli.gift/mcp"]),
});
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

const CONNECTOR_ALIASES = Object.freeze({
  ida: "ida-pro-mcp",
  "ida-pro": "ida-pro-mcp",
  idalib: "ida-pro-mcp",
  roblox: "roblox-studio",
  "roblox-studio-mcp": "roblox-studio",
  "roblox-studio-mcp-vinegar": "roblox-studio",
  holywisp: "holywisp-mcp",
  github: "github-mcp",
  cloudflare: "cloudflare-mcp",
  "chrome-devtools": "chrome-devtools-mcp",
  devtools: "chrome-devtools-mcp",
  postgres: "postgres-mcp",
  postgresql: "postgres-mcp",
  custom: "custom-mcp",
});

const DEEP_LINK_CANONICAL_ID = Object.freeze({
  "ida-pro-mcp": "ida-pro",
  "ida-pro": "ida-pro",
  "roblox-studio": "roblox-studio",
  "holywisp-mcp": "holywisp",
  holywisp: "holywisp",
});

function deepFreeze(obj) {
  if (!obj || typeof obj !== "object" || Object.isFrozen(obj)) return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj)) {
    deepFreeze(obj[key]);
  }
  return obj;
}

export const MCP_CONNECTORS_CATALOG = deepFreeze([
  {
    id: "ida-pro-mcp",
    deepLinkId: "ida-pro",
    name: "IDA Pro",
    shortName: "IDA Pro",
    description:
      "Disassembly, decompilation, xrefs, symbols, and headless binary analysis over MCP.",
    category: "Reverse Engineering",
    iconKey: "ida-pro",
    accent: "#d6006c",
    featured: true,
    defaultTransport: "stdio",
    supportedTransports: ["stdio", "daemon"],
    command: "idalib-mcp",
    args: ["--stdio", "--max-workers", "4"],
    guiCommand: "ida-pro-mcp",
    guiArgs: [],
    packageName: "ida-pro-mcp",
    docsUrl: "https://github.com/mrexodia/ida-pro-mcp",
    pluginPaths: {
      windows: "%APPDATA%\\Hex-Rays\\IDA Pro\\plugins",
      linux: "~/.idapro/plugins",
      macos: "~/Library/Application Support/Hex-Rays/IDA Pro/plugins",
    },
    prerequisites: {
      windows: ["IDA Pro 8.3+ or 9.x", "Python 3.11+ with uv or pipx"],
      linux: ["IDA Pro 8.3+ or 9.x", "Python 3.11+ with uv or pipx"],
      macos: ["IDA Pro 8.3+ or 9.x", "Python 3.11+ with uv or pipx"],
    },
    envVars: [
      {
        name: "IDADIR",
        title: "IDA Install Directory",
        secret: false,
        placeholder: "<PATH_TO_IDA_INSTALL>",
      },
    ],
    headers: [],
    previewTools: [
      "get_metadata",
      "get_function_by_name",
      "decompile_function",
      "disassemble_function",
      "list_functions",
      "list_strings",
      "get_xrefs_to",
      "rename_function",
      "set_comment",
    ],
  },
  {
    id: "roblox-studio",
    deepLinkId: "roblox-studio",
    name: "Roblox Studio",
    shortName: "Roblox Studio",
    description:
      "Inspect DataModel hierarchy, edit Luau scripts, insert assets, and run playtests from Studio.",
    category: "Game Dev",
    iconKey: "roblox-studio",
    accent: "#ff4f9e",
    featured: true,
    defaultTransport: "stdio",
    supportedTransports: ["stdio", "daemon"],
    command: "roblox-studio-mcp-vinegar",
    args: [],
    commandsByOs: {
      windows: { command: "roblox-studio-mcp", args: [] },
      linux: { command: "roblox-studio-mcp-vinegar", args: [] },
      macos: { command: "roblox-studio-mcp", args: [] },
    },
    modeLabelByOs: {
      windows: "Native Studio plugin",
      linux: "Vinegar / Wine bridge",
      macos: "Native Studio plugin",
    },
    packageName: "roblox-studio-mcp",
    docsUrl: "https://create.roblox.com/docs/studio",
    pluginPaths: {
      windows: "%LOCALAPPDATA%\\Roblox\\Plugins",
      linux: "$XDG_DATA_HOME/vinegar/prefixes/studio/drive_c/users/$USER/AppData/Local/Roblox/Plugins",
      macos: "~/Documents/Roblox/Plugins",
    },
    flatpakPluginPath:
      "~/.var/app/org.vinegarhq.Vinegar/data/vinegar/prefixes/studio/drive_c/users/$USER/AppData/Local/Roblox/Plugins",
    prerequisites: {
      windows: ["Roblox Studio installed", "Local plugins folder writable"],
      linux: [
        "Vinegar installed (native or Flatpak org.vinegarhq.Vinegar)",
        "roblox-studio-mcp-vinegar on PATH (~/.local/bin)",
      ],
      macos: ["Roblox Studio installed", "~/Documents/Roblox/Plugins exists"],
    },
    envVars: [],
    headers: [],
    previewTools: [
      "get_place_info",
      "list_instances",
      "get_script_source",
      "set_script_source",
      "insert_model",
      "run_luau",
      "start_playtest",
      "get_console_output",
    ],
  },
  {
    id: "holywisp-mcp",
    deepLinkId: "holywisp",
    name: "holyWisp",
    shortName: "holyWisp",
    description:
      "Manage ephemeral dev environments, deploys, edge reloads, DNS, TLS checks, and CI runs.",
    category: "Infra & Ops",
    iconKey: "holywisp",
    accent: "#a855f7",
    featured: true,
    defaultTransport: "same-origin",
    supportedTransports: ["same-origin", "streamable-http", "stdio", "daemon"],
    endpoint: "/api/mcp/holywisp/",
    streamableHttpUrl: "https://holywisp-mcp.int.eli.gift/mcp",
    command: "holywisp-mcp",
    args: [],
    docsUrl: "https://holywisp-mcp.int.eli.gift/mcp",
    pluginPaths: {
      windows: "%LOCALAPPDATA%\\holyWisp\\bin",
      linux: "~/.local/bin",
      macos: "~/.local/bin",
    },
    homePaths: {
      windows: "%USERPROFILE%\\.holywisp",
      linux: "~/.holywisp",
      macos: "~/.holywisp",
    },
    prerequisites: {
      windows: ["Active Darkmatter session (same-origin) or holywisp-mcp.exe"],
      linux: ["Active Darkmatter session (same-origin) or ~/.local/bin/holywisp-mcp"],
      macos: ["Active Darkmatter session (same-origin) or ~/.local/bin/holywisp-mcp"],
    },
    envVars: [
      {
        name: "HOLYWISP_MCP_TOKEN",
        title: "holyWisp Bearer Token (optional for same-origin)",
        secret: true,
        placeholder: "<YOUR_TOKEN>",
      },
    ],
    headers: [
      {
        name: "Authorization",
        value: "Bearer <YOUR_TOKEN>",
        secret: true,
      },
    ],
    previewTools: [
      "hw_env_list",
      "hw_env_create",
      "hw_env_destroy",
      "hw_env_start_dev",
      "hw_env_url",
      "hw_env_exec",
      "hw_deploy",
      "hw_edge_reload",
      "hw_ci_latest",
      "hw_dns_list",
      "hw_tls_check",
      "hw_site_status",
    ],
  },
  {
    id: "github-mcp",
    name: "GitHub",
    shortName: "GitHub",
    description:
      "Search repositories, read files, inspect pull requests, triage issues, and review diffs.",
    category: "Developer Tools",
    iconKey: "github",
    iconPath: "/assets/plugins/github-d01c2b8fc5.svg",
    accent: "#60a5fa",
    featured: false,
    defaultTransport: "streamable-http",
    supportedTransports: ["streamable-http", "stdio", "daemon"],
    endpoint: "https://api.githubcopilot.com/mcp/",
    streamableHttpUrl: "https://api.githubcopilot.com/mcp/",
    command: "github-mcp-server",
    args: ["stdio"],
    docsUrl: "https://github.com/github/github-mcp-server",
    pluginPaths: {
      windows: "%APPDATA%\\Darkmatter",
      linux: "~/.config/darkmatter",
      macos: "~/Library/Application Support/Darkmatter",
    },
    prerequisites: {
      windows: ["GitHub personal access token (read-only scope recommended)"],
      linux: ["GitHub personal access token (read-only scope recommended)"],
      macos: ["GitHub personal access token (read-only scope recommended)"],
    },
    envVars: [
      {
        name: "GITHUB_PERSONAL_ACCESS_TOKEN",
        title: "GitHub Personal Access Token",
        secret: true,
        placeholder: "<YOUR_TOKEN>",
      },
    ],
    headers: [
      {
        name: "Authorization",
        value: "Bearer <YOUR_TOKEN>",
        secret: true,
      },
    ],
    previewTools: [
      "search_repositories",
      "get_file_contents",
      "list_issues",
      "list_pull_requests",
      "get_pull_request_diff",
      "list_commits",
    ],
  },
  {
    id: "cloudflare-mcp",
    name: "Cloudflare",
    shortName: "Cloudflare",
    description:
      "Inspect Workers, KV, R2, D1 bindings, DNS zones, and Cloudflare developer documentation.",
    category: "Infra & Ops",
    iconKey: "cloudflare",
    iconPath: "/assets/plugins/cloudflare-e9fbc9125d.png",
    accent: "#f97316",
    featured: false,
    defaultTransport: "streamable-http",
    supportedTransports: ["streamable-http", "sse"],
    endpoint: "https://bindings.mcp.cloudflare.com/mcp",
    streamableHttpUrl: "https://bindings.mcp.cloudflare.com/mcp",
    sseUrl: "https://docs.mcp.cloudflare.com/sse",
    docsUrl: "https://developers.cloudflare.com/agents/model-context-protocol/",
    pluginPaths: {
      windows: "%APPDATA%\\Darkmatter",
      linux: "~/.config/darkmatter",
      macos: "~/Library/Application Support/Darkmatter",
    },
    prerequisites: {
      windows: ["Cloudflare API token with least-privilege scopes"],
      linux: ["Cloudflare API token with least-privilege scopes"],
      macos: ["Cloudflare API token with least-privilege scopes"],
    },
    envVars: [
      {
        name: "CLOUDFLARE_API_TOKEN",
        title: "Cloudflare API Token",
        secret: true,
        placeholder: "<YOUR_TOKEN>",
      },
    ],
    headers: [
      {
        name: "Authorization",
        value: "Bearer <YOUR_TOKEN>",
        secret: true,
      },
    ],
    previewTools: [
      "workers_list",
      "kv_namespaces_list",
      "r2_buckets_list",
      "d1_databases_list",
      "search_cloudflare_documentation",
    ],
  },
  {
    id: "chrome-devtools-mcp",
    name: "Chrome DevTools",
    shortName: "DevTools",
    description:
      "Control headless or attached Chrome, capture console logs, network traces, and performance metrics.",
    category: "Browser & Web",
    iconKey: "chrome-devtools",
    iconPath: "/assets/plugins/chrome-devtools-436fb1eb56.svg",
    accent: "#34d399",
    featured: false,
    defaultTransport: "stdio",
    supportedTransports: ["stdio", "daemon"],
    command: "chrome-devtools-mcp",
    args: ["--isolated"],
    docsUrl: "https://chromedevtools.github.io/devtools-protocol/",
    pluginPaths: {
      windows: "%APPDATA%\\Darkmatter",
      linux: "~/.config/darkmatter",
      macos: "~/Library/Application Support/Darkmatter",
    },
    prerequisites: {
      windows: ["Chromium/Chrome with remote debugging on 127.0.0.1:9222"],
      linux: ["Chromium/Chrome with remote debugging on 127.0.0.1:9222"],
      macos: ["Chromium/Chrome with remote debugging on 127.0.0.1:9222"],
    },
    envVars: [
      {
        name: "CHROME_CDP_URL",
        title: "Chrome CDP URL",
        secret: false,
        placeholder: "http://127.0.0.1:9222",
      },
    ],
    headers: [],
    previewTools: [
      "list_pages",
      "navigate_page",
      "take_snapshot",
      "list_console_messages",
      "list_network_requests",
      "performance_start_trace",
    ],
  },
  {
    id: "postgres-mcp",
    name: "Postgres",
    shortName: "Postgres",
    description:
      "Inspect schemas, run read-restricted SQL queries, explain query plans, and check table health.",
    category: "Databases",
    iconKey: "postgres",
    accent: "#38bdf8",
    featured: false,
    defaultTransport: "stdio",
    supportedTransports: ["stdio", "daemon"],
    command: "postgres-mcp",
    args: ["--access-mode=restricted"],
    docsUrl: "https://www.postgresql.org/docs/",
    pluginPaths: {
      windows: "%APPDATA%\\Darkmatter",
      linux: "~/.config/darkmatter",
      macos: "~/Library/Application Support/Darkmatter",
    },
    prerequisites: {
      windows: ["Python 3.11+ with uv or pipx", "Read-only PostgreSQL role recommended"],
      linux: ["Python 3.11+ with uv or pipx", "Read-only PostgreSQL role recommended"],
      macos: ["Python 3.11+ with uv or pipx", "Read-only PostgreSQL role recommended"],
    },
    envVars: [
      {
        name: "DATABASE_URI",
        title: "PostgreSQL Connection URI",
        secret: true,
        placeholder: "postgresql://<USER>:<YOUR_PASSWORD>@127.0.0.1:5432/<DATABASE>",
      },
    ],
    headers: [],
    previewTools: [
      "list_schemas",
      "list_objects",
      "get_object_details",
      "execute_sql",
      "explain_query",
    ],
  },
  {
    id: "custom-mcp",
    name: "Custom Server",
    shortName: "Custom",
    description:
      "Connect any MCP server via Streamable HTTP, SSE, same-origin proxy, or local stdio daemon bridge.",
    category: "Custom",
    iconKey: "custom",
    accent: "#e2e8f0",
    featured: false,
    isTemplate: true,
    defaultTransport: "streamable-http",
    supportedTransports: ["streamable-http", "sse", "same-origin", "stdio", "daemon"],
    endpoint: "https://<YOUR_HOST>/mcp",
    command: "<YOUR_MCP_COMMAND>",
    args: [],
    docsUrl: "https://modelcontextprotocol.io/",
    pluginPaths: {
      windows: "%APPDATA%\\Darkmatter",
      linux: "~/.config/darkmatter",
      macos: "~/Library/Application Support/Darkmatter",
    },
    prerequisites: {
      windows: ["MCP 2025-03-26 compatible server"],
      linux: ["MCP 2025-03-26 compatible server"],
      macos: ["MCP 2025-03-26 compatible server"],
    },
    envVars: [],
    headers: [],
    previewTools: [],
  },
]);

export const RECOVERY_COPY = deepFreeze({
  disconnected: {
    label: "Disconnected",
    copy: "Not connected. Connect to load live tools and run requests.",
    primaryCta: "Connect",
    secondaryCta: "Setup",
  },
  probing: {
    label: "Checking...",
    copy: "Checking local darkmatter-daemon on 127.0.0.1:29415.",
    primaryCta: "Cancel",
    secondaryCta: null,
  },
  connecting: {
    label: "Connecting...",
    copy: "Starting handshake with {name}.",
    primaryCta: "Cancel",
    secondaryCta: null,
  },
  connected: {
    label: "Connected",
    copy: "{count} tools ready ({ms} ms).",
    primaryCta: "Test Ping",
    secondaryCta: "Disconnect",
  },
  "needs-daemon": {
    label: "Daemon offline",
    copy: "Local connectors need darkmatter-daemon running on 127.0.0.1:29415. Start it, then click Retry.",
    primaryCta: "Retry",
    secondaryCta: "Setup",
  },
  "auth-required": {
    label: "Link required",
    copy: "darkmatter-daemon is running, but this browser is not enrolled in the Sync Chain yet.",
    primaryCta: "Link Device",
    secondaryCta: "Retry",
  },
  "auth-required-same-origin": {
    label: "Sign in needed",
    copy: "holyWisp needs an active Darkmatter session cookie for /api/mcp/holywisp/.",
    primaryCta: "Refresh Session",
    secondaryCta: "Setup",
  },
  reconnecting: {
    label: "Reconnecting",
    copy: "Connection lost. Retrying automatically (attempt {attempt} of 6) in {sec}s.",
    primaryCta: "Retry Now",
    secondaryCta: "Disconnect",
  },
  error: {
    label: "Error",
    copy: "{name} returned an error. Check Setup or Logs and try again.",
    primaryCta: "Retry",
    secondaryCta: "View Logs",
  },
  mcp_timeout: {
    label: "Timed out",
    copy: "{name} did not respond within 10s. Confirm the app or bridge is ready and try again.",
    primaryCta: "Retry",
    secondaryCta: "View Logs",
  },
  mcp_spawn_failed: {
    label: "Launch failed",
    copy: "darkmatter-daemon could not start {name}. Check binary permissions and prerequisites in Setup.",
    primaryCta: "Open Setup",
    secondaryCta: "Retry",
  },
  origin_forbidden: {
    label: "Origin blocked",
    copy: "This page origin is not on darkmatter-daemon's allowlist. Use same-origin /api/mcp/holywisp/ or an allowed host.",
    primaryCta: "Open Setup",
    secondaryCta: "Dismiss",
  },
  rate_limited: {
    label: "Rate limited",
    copy: "Too many failed auth attempts. Wait {sec}s before trying again.",
    primaryCta: "Wait ({sec}s)",
    secondaryCta: "Dismiss",
  },
});

export function getRecoveryCopy(stateOrCode, vars = {}) {
  const entry = RECOVERY_COPY[stateOrCode] || RECOVERY_COPY.error;
  const replace = (s) =>
    s == null
      ? null
      : String(s)
          .replace(/\{name\}/g, String(vars.name || "Connector"))
          .replace(/\{count\}/g, String(vars.count ?? 0))
          .replace(/\{ms\}/g, String(vars.ms ?? 0))
          .replace(/\{attempt\}/g, String(vars.attempt ?? 1))
          .replace(/\{sec\}/g, String(vars.sec ?? 0));
  return {
    label: entry.label,
    copy: replace(entry.copy),
    primaryCta: replace(entry.primaryCta),
    secondaryCta: replace(entry.secondaryCta),
  };
}

function normalizeConnectorId(id) {
  if (typeof id !== "string") return "";
  const clean = id.trim().toLowerCase();
  if (CONNECTOR_ALIASES[clean]) return CONNECTOR_ALIASES[clean];
  return clean;
}

export function detectClientOs(nav, storage) {
  const store = storage !== undefined ? storage : (() => {
    try {
      return globalThis.localStorage || null;
    } catch {
      return null;
    }
  })();

  try {
    const saved = store && typeof store.getItem === "function" ? store.getItem(OS_OVERRIDE_KEY) : "";
    if (saved && VALID_OS.has(saved)) {
      return { os: saved, source: "manual" };
    }
  } catch {
    // Storage may be blocked in hardened or sandboxed contexts.
  }

  const target = nav !== undefined ? nav : typeof navigator !== "undefined" ? navigator : null;
  const candidates = [
    target && target.userAgentData && typeof target.userAgentData.platform === "string"
      ? { value: target.userAgentData.platform, source: "ua-data" }
      : null,
    target && typeof target.platform === "string"
      ? { value: target.platform, source: "platform" }
      : null,
    target && typeof target.userAgent === "string"
      ? { value: target.userAgent, source: "ua" }
      : null,
  ].filter(Boolean);

  for (const item of candidates) {
    const s = item.value.toLowerCase();
    if (s.includes("win")) return { os: "windows", source: item.source };
    if (s.includes("mac") || s.includes("darwin")) return { os: "macos", source: item.source };
    if (s.includes("linux") || s.includes("x11") || s.includes("cros") || s.includes("freebsd")) {
      return { os: "linux", source: item.source };
    }
  }

  return { os: "linux", source: "fallback" };
}

export function detectHostOs(nav, storage) {
  return detectClientOs(nav, storage).os;
}

export function setClientOsOverride(os, storage) {
  const clean = typeof os === "string" ? os.trim().toLowerCase() : "";
  if (!VALID_OS.has(clean)) {
    throw new Error("OS must be one of: windows, linux, macos");
  }
  const store = storage !== undefined ? storage : (() => {
    try {
      return globalThis.localStorage || null;
    } catch {
      return null;
    }
  })();
  try {
    if (store && typeof store.setItem === "function") {
      store.setItem(OS_OVERRIDE_KEY, clean);
    }
  } catch {
    // Ignore storage write errors.
  }
  if (typeof globalThis.dispatchEvent === "function" && typeof CustomEvent === "function") {
    try {
      globalThis.dispatchEvent(new CustomEvent(OS_CHANGE_EVENT, { detail: { os: clean } }));
    } catch {
      // Ignore event dispatch errors.
    }
  }
  return clean;
}

export function normalizeOs(os) {
  if (typeof os !== "string" || !os.trim()) return detectHostOs();
  const clean = os.trim().toLowerCase();
  if (clean === "windows" || clean === "win" || clean === "win32" || clean === "win64") {
    return "windows";
  }
  if (clean === "macos" || clean === "mac" || clean === "darwin" || clean === "osx") {
    return "macos";
  }
  if (clean === "linux" || clean === "unix" || clean === "x11" || clean === "posix") {
    return "linux";
  }
  return detectHostOs();
}

export function getConnector(id) {
  const key = normalizeConnectorId(id);
  if (!key) return null;
  return MCP_CONNECTORS_CATALOG.find((c) => c.id === key) || null;
}

export function listConnectors(filter = {}) {
  const opts = filter && typeof filter === "object" ? filter : {};
  const category = typeof opts.category === "string" ? opts.category.trim().toLowerCase() : "";
  const query = typeof opts.query === "string" ? opts.query.trim().toLowerCase() : "";
  const transport = typeof opts.transport === "string" ? opts.transport.trim().toLowerCase() : "";

  return MCP_CONNECTORS_CATALOG.filter((item) => {
    if (opts.featured === true && !item.featured) return false;
    if (opts.featured === false && item.featured) return false;
    if (!opts.includeTemplate && item.isTemplate) return false;
    if (category && category !== "all" && item.category.toLowerCase() !== category) return false;
    if (transport && !item.supportedTransports.includes(transport)) return false;
    if (query) {
      const haystack = `${item.id} ${item.name} ${item.description} ${item.category} ${(item.previewTools || []).join(" ")}`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function getPluginPath(id, os) {
  const connector = getConnector(id);
  if (!connector) return "";
  const hostOs = normalizeOs(os);
  return connector.pluginPaths?.[hostOs] || connector.pluginPaths?.linux || "";
}

export function getConfigPath(os) {
  const hostOs = normalizeOs(os);
  if (hostOs === "windows") return "%APPDATA%\\Darkmatter\\mcp_config.json";
  if (hostOs === "macos") return "~/Library/Application Support/Darkmatter/mcp_config.json";
  return "~/.config/darkmatter/mcp_config.json";
}

function getCommandSpecForOs(connector, hostOs, mode) {
  if (connector.id === "ida-pro-mcp" && mode === "gui") {
    return { command: connector.guiCommand || "ida-pro-mcp", args: [] };
  }
  if (connector.commandsByOs && connector.commandsByOs[hostOs]) {
    return connector.commandsByOs[hostOs];
  }
  return {
    command: connector.command || "",
    args: Array.isArray(connector.args) ? connector.args : [],
  };
}

function isValidEndpointForLink(rawUrl) {
  if (typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return false;
  if (trimmed.startsWith("//") || trimmed.includes("\\")) return false;
  if (trimmed.startsWith("/api/mcp/")) {
    if (trimmed.includes("..")) return false;
    if (trimmed.startsWith("/api/mcp/holywisp/") && (trimmed.includes("?") || trimmed.includes("#"))) {
      return false;
    }
    return true;
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  const proto = parsed.protocol.toLowerCase();
  if (proto === "https:") return true;
  if (proto === "http:" && LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) return true;
  return false;
}

function buildConfigObject(id, os, opts = {}) {
  const connector = getConnector(id);
  if (!connector) {
    throw new Error("Unknown MCP connector: " + String(id));
  }
  const hostOs = normalizeOs(os);
  const transport =
    typeof opts.transport === "string" && connector.supportedTransports.includes(opts.transport)
      ? opts.transport
      : connector.defaultTransport;

  const entry = {};

  if (transport === "same-origin") {
    entry.type = "streamable-http";
    entry.url = connector.endpoint || "/api/mcp/holywisp/";
  } else if (transport === "streamable-http") {
    entry.type = "streamable-http";
    entry.url = opts.endpoint && isValidEndpointForLink(opts.endpoint)
      ? opts.endpoint
      : connector.streamableHttpUrl || connector.endpoint || "https://<YOUR_HOST>/mcp";
    if (connector.headers && connector.headers.length > 0 && opts.includePlaceholders !== false) {
      entry.headers = {};
      for (const h of connector.headers) {
        entry.headers[h.name] = h.value;
      }
    }
  } else if (transport === "sse") {
    entry.type = "sse";
    entry.url = opts.endpoint && isValidEndpointForLink(opts.endpoint)
      ? opts.endpoint
      : connector.sseUrl || connector.endpoint || "https://<YOUR_HOST>/sse";
    if (connector.headers && connector.headers.length > 0 && opts.includePlaceholders !== false) {
      entry.headers = {};
      for (const h of connector.headers) {
        entry.headers[h.name] = h.value;
      }
    }
  } else {
    const spec = getCommandSpecForOs(connector, hostOs, opts.mode);
    entry.command = spec.command;
    entry.args = [...spec.args];
    if (connector.id === "ida-pro-mcp" && opts.mode !== "gui" && Number.isInteger(opts.workers)) {
      const w = Math.max(1, Math.min(16, opts.workers));
      entry.args = ["--stdio", "--max-workers", String(w)];
    }
    if (connector.envVars && connector.envVars.length > 0 && opts.includePlaceholders !== false) {
      entry.env = {};
      for (const v of connector.envVars) {
        entry.env[v.name] = v.placeholder || "<YOUR_TOKEN>";
      }
    }
  }

  return {
    mcpServers: {
      [connector.id]: entry,
    },
  };
}

export function buildConfigJson(id, os, opts = {}) {
  return JSON.stringify(buildConfigObject(id, os, opts), null, 2);
}

export function buildSetupCommand(id, os, opts = {}) {
  const connector = getConnector(id);
  if (!connector) {
    throw new Error("Unknown MCP connector: " + String(id));
  }
  const hostOs = normalizeOs(os);
  const pluginPath = getPluginPath(connector.id, hostOs);

  if (connector.id === "ida-pro-mcp") {
    if (hostOs === "windows") {
      return `$p="${pluginPath}"; New-Item -ItemType Directory -Force -Path $p | Out-Null; if (Get-Command idalib-mcp -ErrorAction SilentlyContinue) { idalib-mcp --help | Out-Null; Write-Host "OK: idalib-mcp ready; plugins=$p" } else { Write-Host "MISSING: install ida-pro-mcp/idalib-mcp with uv or pipx; plugins=$p" }`;
    }
    if (hostOs === "macos") {
      return `p="$HOME/Library/Application Support/Hex-Rays/IDA Pro/plugins"; mkdir -p "$p" && (command -v idalib-mcp >/dev/null 2>&1 && echo "OK: $(command -v idalib-mcp); plugins=$p" || echo "MISSING: install ida-pro-mcp/idalib-mcp into ~/.local/bin; plugins=$p")`;
    }
    return `p="$HOME/.idapro/plugins"; mkdir -p "$p" && (command -v idalib-mcp >/dev/null 2>&1 && echo "OK: $(command -v idalib-mcp); plugins=$p" || echo "MISSING: install ida-pro-mcp/idalib-mcp into ~/.local/bin; plugins=$p")`;
  }

  if (connector.id === "roblox-studio") {
    if (hostOs === "windows") {
      return `$p="${pluginPath}"; New-Item -ItemType Directory -Force -Path $p | Out-Null; Write-Host "OK: plugins=$p"`;
    }
    if (hostOs === "macos") {
      return `p="$HOME/Documents/Roblox/Plugins"; mkdir -p "$p" && echo "OK: plugins=$p"`;
    }
    return `command -v roblox-studio-mcp-vinegar >/dev/null 2>&1 && echo "OK: $(command -v roblox-studio-mcp-vinegar)" || echo "MISSING: install roblox-studio-mcp-vinegar in ~/.local/bin"; ls -d "\${XDG_DATA_HOME:-$HOME/.local/share}/vinegar/prefixes/studio/drive_c/users"/*/AppData/Local/Roblox "$HOME/.var/app/org.vinegarhq.Vinegar/data/vinegar/prefixes/studio/drive_c/users"/*/AppData/Local/Roblox 2>/dev/null || echo "INFO: launch Roblox Studio via Vinegar once to initialize prefix"`;
  }

  if (connector.id === "holywisp-mcp") {
    if (hostOs === "windows") {
      return `$b=Get-Command holywisp-mcp -ErrorAction SilentlyContinue; if ($b) { Write-Host "OK: $($b.Source)" } else { Write-Host "INFO: browser uses /api/mcp/holywisp/; install holywisp-mcp for local stdio" }; Invoke-RestMethod -Uri "http://127.0.0.1:29415/api/health" -TimeoutSec 2`;
    }
    return `command -v holywisp-mcp >/dev/null 2>&1 && echo "OK: $(command -v holywisp-mcp)" || echo "INFO: browser uses /api/mcp/holywisp/; install holywisp-mcp for local stdio"; curl -fsS --max-time 2 http://127.0.0.1:29415/api/health || echo "INFO: darkmatter-daemon not running on :29415"`;
  }

  if (connector.id === "github-mcp" || connector.id === "cloudflare-mcp") {
    const httpUrl = connector.streamableHttpUrl;
    const cfgPath = getConfigPath(hostOs);
    if (hostOs === "windows") {
      return `Write-Host "Add ${httpUrl} to ${cfgPath} with Authorization: Bearer <YOUR_TOKEN>"`;
    }
    return `echo "Add ${httpUrl} to ${cfgPath} with Authorization: Bearer <YOUR_TOKEN>"`;
  }

  if (connector.id === "chrome-devtools-mcp") {
    if (hostOs === "windows") {
      return `if (Get-Command chrome-devtools-mcp -ErrorAction SilentlyContinue) { chrome-devtools-mcp --isolated } else { Write-Host "MISSING: install chrome-devtools-mcp and start Chrome on 127.0.0.1:9222" }`;
    }
    return `command -v chrome-devtools-mcp >/dev/null 2>&1 && chrome-devtools-mcp --isolated || echo "MISSING: install chrome-devtools-mcp and start Chrome on 127.0.0.1:9222"`;
  }

  if (connector.id === "postgres-mcp") {
    if (hostOs === "windows") {
      return `uv tool install postgres-mcp; Write-Host "Set DATABASE_URI=postgresql://<USER>:<YOUR_PASSWORD>@127.0.0.1:5432/<DATABASE>"`;
    }
    return `uv tool install postgres-mcp && echo "Set DATABASE_URI=postgresql://<USER>:<YOUR_PASSWORD>@127.0.0.1:5432/<DATABASE>"`;
  }

  const transport = typeof opts.transport === "string" ? opts.transport : connector.defaultTransport;
  if (transport === "streamable-http" || transport === "sse" || transport === "same-origin") {
    const url = isValidEndpointForLink(opts.endpoint)
      ? opts.endpoint
      : connector.endpoint || "https://<YOUR_HOST>/mcp";
    if (hostOs === "windows") {
      return `Write-Host "Configure MCP ${connector.id} at ${url}"`;
    }
    return `echo "Configure MCP ${connector.id} at ${url}"`;
  }

  const spec = getCommandSpecForOs(connector, hostOs, opts.mode);
  const argStr = spec.args.join(" ");
  return argStr ? `${spec.command} ${argStr}` : spec.command || "";
}

function escapeSingleQuotePosix(value) {
  return "'" + String(value).replace(/'/g, "'\\''") + "'";
}

function escapeSingleQuotePs(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

export function buildInstallerScript(id, os, opts = {}) {
  const connector = getConnector(id);
  if (!connector) {
    throw new Error("Unknown MCP connector: " + String(id));
  }
  const hostOs = normalizeOs(os);
  const pluginPath = getPluginPath(connector.id, hostOs);
  const setupCmd = buildSetupCommand(connector.id, hostOs, opts);
  const configJson = buildConfigJson(connector.id, hostOs, opts);

  if (hostOs === "windows") {
    const lines = [
      `#Requires -Version 5.1`,
      `# Darkmatter MCP setup script for ${connector.name} (Windows PowerShell)`,
      `Set-StrictMode -Version Latest`,
      `$ErrorActionPreference = 'Stop'`,
      `$ConfigDir = Join-Path $env:APPDATA 'Darkmatter'`,
      `New-Item -ItemType Directory -Force -Path $ConfigDir | Out-Null`,
      `$PluginDir = ${escapeSingleQuotePs(pluginPath)}`,
      `if ($PluginDir) {`,
      `  $ExpandedPluginDir = [Environment]::ExpandEnvironmentVariables($PluginDir)`,
      `  New-Item -ItemType Directory -Force -Path $ExpandedPluginDir | Out-Null`,
      `}`,
      `$SnippetPath = Join-Path $ConfigDir ${escapeSingleQuotePs(connector.id + ".mcp_config.json")}`,
      `$Json = @'`,
      configJson,
      `'@`,
      `Set-Content -Path $SnippetPath -Value $Json -Encoding UTF8`,
      `Write-Host '[OK] Wrote MCP config snippet:' $SnippetPath`,
      `Write-Host 'Next step:'`,
      `Write-Host ${escapeSingleQuotePs(setupCmd)}`,
    ];
    return {
      filename: `setup-${connector.id}.ps1`,
      mimeType: "text/plain; charset=utf-8",
      shell: "powershell",
      os: hostOs,
      content: lines.join("\r\n") + "\r\n",
    };
  }

  const isMac = hostOs === "macos";
  const shellName = isMac ? "zsh" : "bash";
  const shebang = isMac ? "#!/usr/bin/env zsh" : "#!/usr/bin/env bash";
  const ext = isMac ? ".command" : ".sh";
  const configDirExpr = isMac
    ? `"$HOME/Library/Application Support/Darkmatter"`
    : `"\${XDG_CONFIG_HOME:-$HOME/.config}/darkmatter"`;

  const lines = [
    shebang,
    `# Darkmatter MCP setup script for ${connector.name} (${isMac ? "macOS" : "Linux"})`,
    `set -euo pipefail`,
    `umask 077`,
    `CONFIG_DIR=${configDirExpr}`,
    `mkdir -p "$CONFIG_DIR"`,
  ];

  if (connector.id === "roblox-studio" && !isMac) {
    lines.push(
      `for base in "\${XDG_DATA_HOME:-$HOME/.local/share}/vinegar/prefixes/studio/drive_c/users" "$HOME/.var/app/org.vinegarhq.Vinegar/data/vinegar/prefixes/studio/drive_c/users"; do`,
      `  if [ -d "$base" ]; then`,
      `    for udir in "$base"/*/AppData/Local/Roblox; do`,
      `      [ -d "$udir" ] && mkdir -p "$udir/Plugins" && printf '[OK] Roblox Plugins -> %s/Plugins\\n' "$udir"`,
      `    done`,
      `  fi`,
      `done`,
    );
  } else if (pluginPath && !pluginPath.includes("$USER") && !pluginPath.includes("<USER>")) {
    const safePath = pluginPath.replace(/^~(?=\/|$)/, "$HOME").replace(/"/g, '\\"');
    lines.push(`mkdir -p "${safePath}"`);
  }

  lines.push(
    `SNIPPET_PATH="$CONFIG_DIR/${connector.id}.mcp_config.json"`,
    `cat > "$SNIPPET_PATH" <<'EOF'`,
    configJson,
    `EOF`,
    `chmod 0600 "$SNIPPET_PATH"`,
    `printf '[OK] Wrote %s\\n' "$SNIPPET_PATH"`,
    `printf 'Next step:\\n%s\\n' ${escapeSingleQuotePosix(setupCmd)}`,
  );

  return {
    filename: `setup-${connector.id}${ext}`,
    mimeType: "text/x-shellscript",
    shell: shellName,
    os: hostOs,
    content: lines.join("\n") + "\n",
  };
}

/**
 * Strict validator matching docs/designs/mcp_connectors_os.md Section 4.
 * Accepts ONLY darkmatter://mcp/connect?v=1&connector=...&transport=...
 */
export function parseMcpConnectUri(raw) {
  if (typeof raw !== "string") {
    return { ok: false, code: "invalid_uri", error: "Deep link must be a string" };
  }
  if (raw.length === 0 || raw.length > DEEP_LINK_MAX_BYTES) {
    return { ok: false, code: "invalid_length", error: "Deep link length out of bounds" };
  }
  if (UNSAFE_URI_CHARS_RE.test(raw)) {
    return { ok: false, code: "unsafe_chars", error: "Deep link contains disallowed characters" };
  }
  if (raw.includes("#")) {
    return { ok: false, code: "fragment_rejected", error: "Fragments are not allowed in MCP deep links" };
  }

  const qIdx = raw.indexOf("?");
  if (qIdx === -1) {
    return { ok: false, code: "missing_query", error: "Deep link must include query parameters" };
  }
  const head = raw.slice(0, qIdx);
  if (head.toLowerCase() !== DEEP_LINK_SCHEME) {
    return { ok: false, code: "invalid_scheme", error: "Deep link must use " + DEEP_LINK_SCHEME };
  }

  const queryStr = raw.slice(qIdx + 1);
  if (!queryStr) {
    return { ok: false, code: "missing_query", error: "Deep link query string is empty" };
  }

  const pairs = queryStr.split("&");
  const seen = new Map();

  for (const pair of pairs) {
    const eqIdx = pair.indexOf("=");
    if (eqIdx <= 0) {
      return { ok: false, code: "invalid_param", error: "Malformed query parameter" };
    }
    const rawKey = pair.slice(0, eqIdx);
    const rawVal = pair.slice(eqIdx + 1);
    let key;
    let val;
    try {
      key = decodeURIComponent(rawKey).toLowerCase();
      val = decodeURIComponent(rawVal);
    } catch {
      return { ok: false, code: "invalid_encoding", error: "Invalid percent-encoding in deep link" };
    }

    if (DOUBLE_ENCODED_RE.test(val) || CONTROL_CHAR_RE.test(val)) {
      return { ok: false, code: "double_encoding", error: "Disallowed encoded characters in parameter" };
    }
    if (FORBIDDEN_DEEP_LINK_KEYS.has(key)) {
      return { ok: false, code: "forbidden_param", error: "Forbidden parameter in deep link: " + key };
    }
    if (!ALLOWED_DEEP_LINK_KEYS.has(key)) {
      return { ok: false, code: "unknown_param", error: "Unknown parameter in deep link: " + key };
    }
    if (seen.has(key)) {
      return { ok: false, code: "duplicate_param", error: "Duplicate parameter in deep link: " + key };
    }
    seen.set(key, val);
  }

  if (seen.get("v") !== "1") {
    return { ok: false, code: "invalid_version", error: "Deep link requires v=1" };
  }

  const connector = seen.get("connector") || "";
  const compat = DEEP_LINK_COMPAT[connector];
  if (!compat) {
    return { ok: false, code: "unknown_connector", error: "Unsupported connector in deep link" };
  }

  const transport = seen.get("transport") || "";
  if (!compat.transports.has(transport)) {
    return {
      ok: false,
      code: "incompatible_connector_options",
      error: "Transport is not compatible with connector",
    };
  }

  const mode = seen.get("mode") || "default";
  if (!compat.modes.has(mode)) {
    return {
      ok: false,
      code: "incompatible_connector_options",
      error: "Mode is not compatible with connector",
    };
  }

  const os = seen.has("os") ? seen.get("os") : null;
  if (os !== null && !VALID_OS.has(os)) {
    return { ok: false, code: "invalid_os", error: "Unsupported OS in deep link" };
  }

  let workers = 4;
  if (seen.has("workers")) {
    const wRaw = seen.get("workers");
    if (connector !== "ida-pro" || mode !== "headless") {
      return {
        ok: false,
        code: "incompatible_connector_options",
        error: "workers is only allowed for ida-pro headless mode",
      };
    }
    if (!WORKERS_RE.test(wRaw)) {
      return { ok: false, code: "invalid_workers", error: "workers must be an integer 1..16" };
    }
    workers = Number(wRaw);
  }

  let endpoint = null;
  if (seen.has("endpoint")) {
    const ep = seen.get("endpoint");
    const allowedSet = ALLOWLISTED_ENDPOINTS[transport];
    if (!allowedSet || !allowedSet.has(ep)) {
      return { ok: false, code: "disallowed_endpoint", error: "Endpoint is not allowlisted" };
    }
    endpoint = ep;
  }

  let daemonPort = 29415;
  if (seen.has("daemon_port")) {
    const pRaw = seen.get("daemon_port");
    if (!PORT_RE.test(pRaw)) {
      return { ok: false, code: "invalid_port", error: "daemon_port must be 1024..65535" };
    }
    const p = Number(pRaw);
    if (p < 1024 || p > 65535) {
      return { ok: false, code: "invalid_port", error: "daemon_port must be 1024..65535" };
    }
    daemonPort = p;
  }

  return {
    ok: true,
    data: {
      v: "1",
      connector,
      transport,
      os,
      mode,
      workers,
      endpoint,
      daemonPort,
    },
  };
}

export function buildDeepLink(id, params = {}) {
  const rawId = typeof id === "string" ? id.trim().toLowerCase() : "";
  const canonical = DEEP_LINK_CANONICAL_ID[rawId];
  if (!canonical) {
    if (!CONNECTOR_ID_RE.test(rawId)) {
      throw new Error("Invalid connector id");
    }
    throw new Error("Deep link is only supported for flagship connectors: ida-pro, roblox-studio, holywisp");
  }

  const input = params && typeof params === "object" && !Array.isArray(params) ? params : {};
  for (const key of Object.keys(input)) {
    const lk = key.trim().toLowerCase();
    if (FORBIDDEN_DEEP_LINK_KEYS.has(lk)) {
      throw new Error("Forbidden parameter in deep link: " + key);
    }
  }

  const defaultTransport = canonical === "holywisp" ? "same-origin" : "stdio";
  const transport = input.transport ? String(input.transport).trim().toLowerCase() : defaultTransport;

  const qs = new URLSearchParams();
  qs.set("v", "1");
  qs.set("connector", canonical);
  qs.set("transport", transport);

  if (input.mode !== undefined && input.mode !== null && input.mode !== "") {
    qs.set("mode", String(input.mode).trim().toLowerCase());
  }
  if (input.workers !== undefined && input.workers !== null && input.workers !== "") {
    qs.set("workers", String(input.workers).trim());
  }
  if (input.os !== undefined && input.os !== null && input.os !== "") {
    qs.set("os", String(input.os).trim().toLowerCase());
  }
  if (input.endpoint !== undefined && input.endpoint !== null && input.endpoint !== "") {
    qs.set("endpoint", String(input.endpoint).trim());
  }
  const daemonPort = input.daemon_port ?? input.daemonPort;
  if (daemonPort !== undefined && daemonPort !== null && daemonPort !== "") {
    qs.set("daemon_port", String(daemonPort).trim());
  }

  const uri = `${DEEP_LINK_SCHEME}?${qs.toString()}`;
  const check = parseMcpConnectUri(uri);
  if (!check.ok) {
    throw new Error(check.error);
  }
  return uri;
}

export function parseDeepLink(uri) {
  return parseMcpConnectUri(uri);
}

export const CSGMcpConnectorsCatalog = Object.freeze({
  HOST_OS_IDS,
  OS_OVERRIDE_KEY,
  OS_CHANGE_EVENT,
  CONNECTOR_CATEGORIES,
  DEEP_LINK_SCHEME,
  DEEP_LINK_MAX_BYTES,
  MCP_CONNECTORS_CATALOG,
  RECOVERY_COPY,
  getRecoveryCopy,
  detectClientOs,
  detectHostOs,
  setClientOsOverride,
  normalizeOs,
  getConnector,
  listConnectors,
  getPluginPath,
  getConfigPath,
  buildSetupCommand,
  buildConfigJson,
  buildInstallerScript,
  parseMcpConnectUri,
  buildDeepLink,
  parseDeepLink,
});

if (typeof window !== "undefined") {
  window.CSGMcpConnectorsCatalog = CSGMcpConnectorsCatalog;
}

export default CSGMcpConnectorsCatalog;
