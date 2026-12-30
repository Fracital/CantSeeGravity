/**
 * Darkmatter Plugin Runtime (`window.CSGPluginRuntime` + ESM exports)
 *
 * Manages plugin discovery, installation, updates, enable/disable toggling,
 * uninstallation, custom manifest registration, permissions, and live
 * activation/teardown of slash commands, skills, rules, and MCP servers.
 *
 * Dual persistence:
 *   1. Static web: localStorage["csg.plugins.installed.v1"] plus optional
 *      window.CSGDusk.vfs under /home/user/.darkmatter/plugins/<id>/manifest.json
 *   2. Live backend: GET /api/plugins, POST /api/plugins/{install,toggle,uninstall}
 *      with graceful fallback to local state on HTML SPA fallback, 404, or timeout.
 *
 * Security invariants:
 *   - Strict plugin ID allowlist: /^[a-z0-9][a-z0-9_-]{0,63}$/
 *   - Zero eval, zero new Function, zero innerHTML
 *   - HTTPS-only remote URLs (explicit loopback HTTP permitted for local dev)
 *   - Never stores or emits raw secrets/tokens/passwords
 *   - Plain ASCII only, zero bundler dependencies.
 */

export const PLUGINS_STORAGE_KEY = "csg.plugins.installed.v1";
export const PLUGINS_VFS_ROOT = "/home/user/.darkmatter/plugins";
export const PLUGINS_EVENT_NAME = "csg:plugins-changed";
export const PLUGINS_CATALOG_URL = "/assets/plugins/catalog.json";

export const PLUGIN_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const SLASH_CMD_RE = /^[a-z0-9][a-z0-9:_-]{0,47}$/;
export const PERMISSION_KEY_RE = /^[a-z0-9][a-z0-9._:-]{0,63}$/;
export const ENV_KEY_RE = /^[A-Z_][A-Z0-9_]{0,63}$/;
export const VERSION_RE = /^[0-9a-zA-Z._+-]{1,32}$/;

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const SHELL_META_RE = /[;&|`$<>()\r\n\x00]/;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const RESERVED_PLUGIN_IDS = new Set(["__proto__", "constructor", "prototype", "builtin", "all", "default"]);
const SECRET_FIELD_RE = /^(token|secret|apikey|api_key|password|passwd|authorization|cookie|credential|privatekey|private_key|accesstoken|access_token|refreshtoken|refresh_token)$/i;

const ALLOWED_PERMISSION_VALUES = new Set(["allow", "ask", "deny"]);
const ALLOWED_TRANSPORTS = new Set(["http", "streamable-http", "sse", "stdio", "local-daemon"]);
const ALLOWED_RULE_SCOPES = new Set(["always", "workspace", "agent"]);
const ALLOWED_AUTH_TYPES = new Set(["none", "oauth", "api-key", "bearer", "local-daemon"]);
const ALLOWED_SOURCES = new Set(["catalog", "custom", "url", "vfs", "backend"]);

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const RASTER_DATA_IMG_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export const ELEVATED_PERMISSIONS = Object.freeze([
  "shell",
  "filesystem",
  "credentials",
  "network",
  "browser",
]);

const ELEVATED_PERM_SET = new Set(ELEVATED_PERMISSIONS);

const MAX_MANIFEST_BYTES = 128 * 1024;
const MAX_INSTALLED_PLUGINS = 128;
const MAX_LIST_ITEMS = 64;
const MAX_SKILL_CONTENT_CHARS = 16 * 1024;
const MAX_RULE_CONTENT_CHARS = 8 * 1024;
const MAX_URL_LENGTH = 2048;
const DEFAULT_FETCH_TIMEOUT_MS = 2500;

/**
 * Curated built-in catalog definitions with real declarative skills,
 * slash commands, rules, MCP server descriptors, and permission scopes.
 * Zero hardcoded secrets or tokens.
 */
export const DEFAULT_CATALOG = Object.freeze([
  {
    id: "ida-pro",
    name: "IDA Pro",
    displayName: "IDA Pro",
    version: "1.2.0",
    category: "reverse-engineering",
    author: "Hex-Rays Community",
    description: "Binary analysis, decompilation, xrefs, and symbol renaming via idalib-mcp.",
    icon: "",
    builtin: false,
    auth: { required: false, type: "local-daemon", status: "not-required", label: "Local Daemon" },
    permissions: { mcp: "ask", filesystem: "ask", shell: "ask" },
    slashCommands: [
      {
        command: "ida-analyze",
        name: "Analyze Binary",
        description: "Inspect functions, strings, and imports in the active IDA database.",
        promptTemplate: "Analyze the active binary in IDA Pro focusing on: {{args}}",
      },
      {
        command: "ida-xrefs",
        name: "Trace Xrefs",
        description: "Trace cross-references to a symbol or address in IDA Pro.",
        promptTemplate: "Trace all incoming and outgoing cross-references for: {{args}}",
      },
    ],
    skills: [
      {
        id: "ida-triage",
        name: "Binary Triage",
        description: "Structured triage workflow for PE, ELF, and Mach-O targets using IDA MCP tools.",
        content: "Enumerate entry points, imports, strings, and suspicious functions before renaming symbols.",
        tags: ["reverse-engineering", "binary"],
      },
    ],
    rules: [
      {
        id: "ida-readonly-first",
        name: "Read-only inspection first",
        description: "Prefer non-destructive queries before renaming or patching IDA databases.",
        content: "Inspect decompilation and xrefs before modifying comments, types, or function names.",
        scope: "workspace",
      },
    ],
    mcpServers: [
      {
        id: "ida-pro-mcp",
        name: "IDA Pro MCP",
        transport: "local-daemon",
        command: "idalib-mcp",
        args: ["--stdio", "--max-workers", "4"],
        envKeys: [],
        authType: "local-daemon",
        description: "Local IDA Pro MCP server routed through darkmatter-daemon.",
      },
    ],
  },
  {
    id: "roblox-studio",
    name: "Roblox Studio",
    displayName: "Roblox Studio",
    version: "1.1.0",
    category: "game-dev",
    author: "Roblox Community",
    description: "Inspect DataModel hierarchies, edit Luau scripts, and run Studio automation.",
    icon: "",
    builtin: false,
    auth: { required: false, type: "local-daemon", status: "not-required", label: "Local Daemon" },
    permissions: { mcp: "ask", filesystem: "ask" },
    slashCommands: [
      {
        command: "rbx-inspect",
        name: "Inspect DataModel",
        description: "Inspect services and instances in the active Roblox Studio place.",
        promptTemplate: "Inspect the Roblox Studio DataModel path: {{args}}",
      },
      {
        command: "rbx-script",
        name: "Audit Luau Script",
        description: "Review or refactor a Luau script for replication safety and types.",
        promptTemplate: "Audit this Roblox Luau script or service: {{args}}",
      },
    ],
    skills: [
      {
        id: "luau-strict",
        name: "Luau Engineering",
        description: "Client/server boundary checks and strict typing for Roblox experiences.",
        content: "Validate RemoteEvent inputs on the server and prefer task.* scheduling APIs.",
        tags: ["game-dev", "luau"],
      },
    ],
    rules: [],
    mcpServers: [
      {
        id: "roblox-studio",
        name: "Roblox Studio MCP",
        transport: "local-daemon",
        command: "roblox-studio-mcp-vinegar",
        args: [],
        envKeys: [],
        authType: "local-daemon",
        description: "Local Roblox Studio MCP bridge (Vinegar on Linux, native plugin on Windows/macOS).",
      },
    ],
  },
  {
    id: "holywisp",
    name: "holyWisp",
    displayName: "holyWisp",
    version: "1.0.0",
    category: "infra-ops",
    author: "holyWisp",
    description: "Manage isolated dev environments, preview URLs, and exec sessions via holywisp-mcp.",
    icon: "",
    builtin: false,
    auth: { required: false, type: "local-daemon", status: "not-required", label: "Same-Origin Cookie" },
    permissions: { mcp: "ask", shell: "ask", network: "allow" },
    slashCommands: [
      {
        command: "hw-env",
        name: "Environment Status",
        description: "List or inspect active holyWisp dev environments.",
        promptTemplate: "Check holyWisp environments using hw_env_list and summarize: {{args}}",
      },
      {
        command: "hw-exec",
        name: "Exec in Env",
        description: "Run a scoped command inside a holyWisp sandbox environment.",
        promptTemplate: "Prepare a safe hw_env_exec command for: {{args}}",
      },
    ],
    skills: [
      {
        id: "holywisp-env",
        name: "holyWisp Sandboxes",
        description: "Manage ephemeral development environments via same-origin JSON-RPC.",
        content: "Use hw_env_list before creating a new environment and clean up unused sandboxes.",
        tags: ["infra", "sandbox"],
      },
    ],
    rules: [],
    mcpServers: [
      {
        id: "holywisp-mcp",
        name: "holyWisp MCP",
        transport: "streamable-http",
        url: "/api/mcp/holywisp/",
        envKeys: [],
        authType: "none",
        description: "Same-origin JSON-RPC 2.0 endpoint for holywisp-mcp.",
      },
    ],
  },
  {
    id: "github",
    name: "GitHub",
    displayName: "GitHub",
    version: "2.0.0",
    category: "more-plugins",
    author: "GitHub",
    description: "Browse repositories, triage issues, review pull requests, and inspect Actions runs.",
    icon: "/assets/plugins/github-d01c2b8fc5.svg",
    builtin: false,
    auth: { required: true, type: "api-key", status: "signed-out", label: "Personal Access Token" },
    permissions: { mcp: "ask", network: "allow", credentials: "ask" },
    slashCommands: [
      {
        command: "pr",
        name: "Review PR",
        description: "Summarize diff risk, tests, and review notes for a pull request.",
        promptTemplate: "Review pull request: {{args}}",
      },
      {
        command: "issue",
        name: "Triage Issue",
        description: "Draft reproduction steps and labels for a GitHub issue.",
        promptTemplate: "Triage GitHub issue: {{args}}",
      },
    ],
    skills: [
      {
        id: "github-pr-review",
        name: "Pull Request Review",
        description: "Focused correctness, security, and regression checks on PR diffs.",
        content: "Prioritize logic bugs, missing tests, and unintended breaking changes.",
        tags: ["git", "review"],
      },
    ],
    rules: [],
    mcpServers: [
      {
        id: "github-mcp",
        name: "GitHub MCP",
        transport: "streamable-http",
        url: "https://api.githubcopilot.com/mcp/",
        envKeys: ["GITHUB_PERSONAL_ACCESS_TOKEN"],
        authType: "bearer",
        description: "Official GitHub MCP Streamable HTTP endpoint.",
      },
    ],
  },
  {
    id: "cloudflare",
    name: "Cloudflare",
    displayName: "Cloudflare",
    version: "1.4.0",
    category: "cloud-hosting-deployment",
    author: "Cloudflare",
    description: "Manage Workers, Pages deployments, DNS records, KV namespaces, and R2 buckets.",
    icon: "/assets/plugins/cloudflare-e9fbc9125d.png",
    builtin: false,
    auth: { required: true, type: "api-key", status: "signed-out", label: "API Token" },
    permissions: { mcp: "ask", network: "allow", credentials: "ask" },
    slashCommands: [
      {
        command: "cf-deploy",
        name: "Cloudflare Deploy Check",
        description: "Verify Pages/Workers config and deployment readiness.",
        promptTemplate: "Audit Cloudflare deployment config for: {{args}}",
      },
      {
        command: "cf-dns",
        name: "Cloudflare DNS Audit",
        description: "Check DNS record hygiene and TLS proxy mode.",
        promptTemplate: "Review Cloudflare DNS configuration for: {{args}}",
      },
    ],
    skills: [],
    rules: [],
    mcpServers: [
      {
        id: "cloudflare-mcp",
        name: "Cloudflare MCP",
        transport: "streamable-http",
        url: "https://bindings.mcp.cloudflare.com/mcp",
        envKeys: ["CLOUDFLARE_API_TOKEN"],
        authType: "bearer",
        description: "Cloudflare Workers and bindings MCP server.",
      },
    ],
  },
  {
    id: "chrome-devtools",
    name: "Chrome DevTools",
    displayName: "Chrome DevTools",
    version: "1.3.0",
    category: "build-with-google",
    author: "Chrome Team",
    description: "Reliable automation, debugging, and performance analysis using Chrome DevTools.",
    icon: "/assets/plugins/chrome-devtools-436fb1eb56.svg",
    builtin: false,
    auth: { required: false, type: "local-daemon", status: "not-required", label: "Local Browser" },
    permissions: { mcp: "ask", browser: "ask" },
    slashCommands: [
      {
        command: "devtools-audit",
        name: "DevTools Audit",
        description: "Run console, network, and accessibility checks on the active page.",
        promptTemplate: "Run a Chrome DevTools audit for: {{args}}",
      },
      {
        command: "perf-trace",
        name: "Performance Trace",
        description: "Capture and analyze long tasks, layout shifts, and LCP.",
        promptTemplate: "Analyze page performance bottlenecks for: {{args}}",
      },
    ],
    skills: [],
    rules: [],
    mcpServers: [
      {
        id: "chrome-devtools-mcp",
        name: "Chrome DevTools MCP",
        transport: "local-daemon",
        command: "chrome-devtools-mcp",
        args: ["--isolated"],
        envKeys: [],
        authType: "local-daemon",
        description: "Local Chrome DevTools protocol MCP server.",
      },
    ],
  },
  {
    id: "firebase",
    name: "Firebase",
    displayName: "Firebase",
    version: "1.5.0",
    category: "build-with-google",
    author: "Google",
    description: "Prototype, build, and run modern apps with Firebase backend and operational tooling.",
    icon: "/assets/plugins/firebase-4e2c1dfed0.svg",
    builtin: false,
    auth: { required: true, type: "oauth", status: "signed-out", label: "OAuth" },
    permissions: { mcp: "ask", network: "allow" },
    slashCommands: [
      {
        command: "fb-rules",
        name: "Audit Security Rules",
        description: "Review Firestore and Storage security rules for overly broad access.",
        promptTemplate: "Audit Firebase security rules: {{args}}",
      },
    ],
    skills: [
      {
        id: "firebase-security-rules",
        name: "Firebase Rules Audit",
        description: "Check auth claims, read/write predicates, and data validation.",
        content: "Deny by default and verify request.auth.uid matches resource ownership.",
        tags: ["firebase", "security"],
      },
    ],
    rules: [],
    mcpServers: [
      {
        id: "firebase-mcp",
        name: "Firebase MCP",
        transport: "local-daemon",
        command: "firebase",
        args: ["mcp"],
        envKeys: [],
        authType: "oauth",
        description: "Firebase CLI MCP server.",
      },
    ],
  },
  {
    id: "stripe",
    name: "Stripe",
    displayName: "Stripe",
    version: "1.2.0",
    category: "business",
    author: "Stripe",
    description: "Inspect customers, products, prices, invoices, subscriptions, and documentation.",
    icon: "/assets/plugins/stripe-f9bdc72d25.svg",
    builtin: false,
    auth: { required: true, type: "api-key", status: "signed-out", label: "Restricted Key" },
    permissions: { mcp: "ask", network: "allow", credentials: "ask" },
    slashCommands: [
      {
        command: "stripe-check",
        name: "Webhook & Billing Audit",
        description: "Verify webhook signature handling and idempotency.",
        promptTemplate: "Audit Stripe integration for: {{args}}",
      },
    ],
    skills: [],
    rules: [],
    mcpServers: [
      {
        id: "stripe-mcp",
        name: "Stripe MCP",
        transport: "streamable-http",
        url: "https://mcp.stripe.com",
        envKeys: ["STRIPE_SECRET_KEY"],
        authType: "bearer",
        description: "Official Stripe MCP server.",
      },
    ],
  },
  {
    id: "postgres",
    name: "Postgres",
    displayName: "Postgres",
    version: "1.1.0",
    category: "databases",
    author: "Community",
    description: "Inspect schemas, explain query plans, and run read-only SQL diagnostics.",
    icon: "",
    builtin: false,
    auth: { required: true, type: "api-key", status: "signed-out", label: "Connection URI" },
    permissions: { mcp: "ask", network: "ask", credentials: "ask" },
    slashCommands: [
      {
        command: "sql-explain",
        name: "Explain Query Plan",
        description: "Analyze a PostgreSQL EXPLAIN plan and suggest index improvements.",
        promptTemplate: "Analyze this PostgreSQL query and plan: {{args}}",
      },
    ],
    skills: [],
    rules: [
      {
        id: "pg-readonly",
        name: "Read-only SQL by default",
        description: "Require explicit confirmation before DDL or mutating DML.",
        content: "Use read-only SELECT and EXPLAIN statements unless the user approves writes.",
        scope: "always",
      },
    ],
    mcpServers: [
      {
        id: "postgres-mcp",
        name: "Postgres MCP",
        transport: "local-daemon",
        command: "postgres-mcp",
        args: ["--access-mode=restricted"],
        envKeys: ["DATABASE_URL"],
        authType: "api-key",
        description: "Local Postgres MCP server in restricted read-only mode.",
      },
    ],
  },
  {
    id: "blender",
    name: "Blender",
    displayName: "Blender",
    version: "1.0.0",
    category: "design-creative-media",
    author: "Blender Lab",
    description: "Inspect, create, and edit 3D scenes directly in Blender.",
    icon: "/assets/plugins/blender-e6a50bce44.svg",
    builtin: false,
    auth: { required: false, type: "local-daemon", status: "not-required", label: "Local Blender" },
    permissions: { mcp: "ask", filesystem: "ask" },
    slashCommands: [
      {
        command: "blender-scene",
        name: "Inspect Scene",
        description: "Summarize objects, materials, and lighting in the open Blender scene.",
        promptTemplate: "Inspect the Blender scene focusing on: {{args}}",
      },
    ],
    skills: [],
    rules: [],
    mcpServers: [
      {
        id: "blender-mcp",
        name: "Blender MCP",
        transport: "local-daemon",
        command: "blender-mcp",
        args: [],
        envKeys: [],
        authType: "local-daemon",
        description: "Local Blender Lab MCP server.",
      },
    ],
  },
]);

function hasForbiddenKeysDeep(value, seen = new WeakSet(), depth = 0) {
  if (depth > 16) return true;
  if (!value || typeof value !== "object") return false;
  if (seen.has(value)) return false;
  seen.add(value);
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      if (hasForbiddenKeysDeep(value[i], seen, depth + 1)) return true;
    }
    return false;
  }
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (FORBIDDEN_KEYS.has(k)) return true;
    if (hasForbiddenKeysDeep(value[k], seen, depth + 1)) return true;
  }
  return false;
}

function cleanText(raw, maxLen, allowNewlines = false) {
  if (typeof raw !== "string") return "";
  let out = "";
  for (let i = 0; i < raw.length && out.length < maxLen; i++) {
    const code = raw.charCodeAt(i);
    if (allowNewlines && (code === 10 || code === 9)) {
      out += raw[i];
    } else if (code === 13) {
      if (allowNewlines) continue;
      out += " ";
    } else if (code < 32 || code === 127) {
      continue;
    } else {
      out += raw[i];
    }
  }
  return out.trim();
}

function deepCloneSafe(val) {
  if (val === null || val === undefined) return val;
  if (typeof val !== "object") return val;
  if (Array.isArray(val)) return val.map((item) => deepCloneSafe(item));
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (FORBIDDEN_KEYS.has(k) || SECRET_FIELD_RE.test(k)) continue;
    out[k] = deepCloneSafe(v);
  }
  return out;
}

/**
 * Validates a plugin ID against /^[a-z0-9][a-z0-9_-]{0,63}$/.
 * Rejects path traversal, slashes, uppercase, spaces, and control characters.
 */
export function validatePluginId(id) {
  if (typeof id !== "string") {
    return { ok: false, error: "plugin_id_must_be_string" };
  }
  const trimmed = id.trim();
  if (!trimmed) {
    return { ok: false, error: "plugin_id_empty" };
  }
  if (CONTROL_CHAR_RE.test(trimmed)) {
    return { ok: false, error: "plugin_id_control_chars" };
  }
  if (trimmed.includes("..") || trimmed.includes("/") || trimmed.includes("\\")) {
    return { ok: false, error: "plugin_id_path_chars" };
  }
  if (!PLUGIN_ID_RE.test(trimmed)) {
    return { ok: false, error: "plugin_id_invalid_format" };
  }
  if (RESERVED_PLUGIN_IDS.has(trimmed)) {
    return { ok: false, error: "plugin_id_reserved" };
  }
  return { ok: true, id: trimmed };
}

function isLoopbackHostname(hostname) {
  if (!hostname || typeof hostname !== "string") return false;
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

function isPrivateOrMetadataIp(hostname) {
  if (!hostname || typeof hostname !== "string") return false;
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "169.254.169.254" || h.startsWith("169.254.")) return true;
  if (h.startsWith("10.")) return true;
  if (h.startsWith("192.168.")) return true;
  if (h.startsWith("fc") || h.startsWith("fd") || h.startsWith("fe80:")) return true;
  const m172 = /^172\.(\d{1,3})\./.exec(h);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

/**
 * Validates a remote URL.
 * Allows https: everywhere, and http: strictly on loopback hosts.
 * When allowSameOriginPath is true, also permits single-slash relative paths
 * without backslash, protocol-relative //, or .. traversal segments.
 */
export function validateRemoteUrl(raw, opts = {}) {
  if (typeof raw !== "string") {
    return { ok: false, error: "url_must_be_string" };
  }
  const str = raw.trim();
  if (!str) {
    return { ok: false, error: "url_empty" };
  }
  if (str.length > MAX_URL_LENGTH) {
    return { ok: false, error: "url_too_long" };
  }
  if (CONTROL_CHAR_RE.test(str) || str.includes("\\")) {
    return { ok: false, error: "url_forbidden_chars" };
  }
  if (str.startsWith("//")) {
    return { ok: false, error: "url_protocol_relative_blocked" };
  }

  if (str.startsWith("/")) {
    if (!opts.allowSameOriginPath) {
      return { ok: false, error: "url_relative_not_allowed" };
    }
    if (str.startsWith("/\\")) {
      return { ok: false, error: "url_forbidden_chars" };
    }
    const pathOnly = str.split("?")[0].split("#")[0];
    const segments = pathOnly.split("/");
    if (segments.some((seg) => seg === "..")) {
      return { ok: false, error: "url_path_traversal_blocked" };
    }
    return { ok: true, url: str, relative: true };
  }

  let parsed;
  try {
    parsed = new URL(str);
  } catch {
    return { ok: false, error: "url_invalid" };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "url_userinfo_blocked" };
  }

  const host = parsed.hostname.toLowerCase();
  const loopback = isLoopbackHostname(host);
  if (!loopback && isPrivateOrMetadataIp(host)) {
    return { ok: false, error: "url_private_host_blocked" };
  }

  const proto = parsed.protocol.toLowerCase();
  if (proto === "https:") {
    return { ok: true, url: parsed.href, relative: false, loopback };
  }
  if (proto === "http:" && loopback) {
    return { ok: true, url: parsed.href, relative: false, loopback: true };
  }
  return { ok: false, error: "url_scheme_blocked" };
}

/**
 * Validates plugin icon URLs.
 * Allows safe relative /assets/... or /brand/... paths, https: URLs,
 * or base64 raster data:image/(png|jpeg|webp|gif) URIs (blocks SVG data URIs).
 */
export function validateIconUrl(raw) {
  if (!raw || typeof raw !== "string") return "";
  const str = raw.trim();
  if (!str || str.length > MAX_URL_LENGTH || CONTROL_CHAR_RE.test(str) || str.includes("\\")) {
    return "";
  }
  if (str.startsWith("//")) return "";
  if (RASTER_DATA_IMG_RE.test(str)) return str;
  if (str.startsWith("/assets/") || str.startsWith("/brand/")) {
    const pathOnly = str.split("?")[0].split("#")[0];
    if (pathOnly.split("/").some((seg) => seg === "..")) return "";
    return str;
  }
  const checked = validateRemoteUrl(str, { allowSameOriginPath: false });
  if (checked.ok && !checked.loopback) return checked.url;
  return "";
}

export function isElevatedPermission(perm) {
  if (typeof perm !== "string") return false;
  return ELEVATED_PERM_SET.has(perm.trim().toLowerCase());
}

function normalizePermissionValue(val) {
  if (val === true) return "allow";
  if (val === false) return "deny";
  if (typeof val === "string") {
    const low = val.trim().toLowerCase();
    if (ALLOWED_PERMISSION_VALUES.has(low)) return low;
  }
  return null;
}

function normalizePermissions(raw) {
  const out = {};
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length && i < MAX_LIST_ITEMS; i++) {
      const key = typeof raw[i] === "string" ? raw[i].trim().toLowerCase() : "";
      if (PERMISSION_KEY_RE.test(key)) out[key] = "ask";
    }
    return out;
  }
  if (raw && typeof raw === "object") {
    let count = 0;
    for (const [rawKey, rawVal] of Object.entries(raw)) {
      if (count >= MAX_LIST_ITEMS) break;
      if (FORBIDDEN_KEYS.has(rawKey)) continue;
      const key = rawKey.trim().toLowerCase();
      if (!PERMISSION_KEY_RE.test(key)) continue;
      const norm = normalizePermissionValue(rawVal);
      if (norm) {
        out[key] = norm;
        count++;
      }
    }
  }
  return out;
}

function normalizeSkills(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < raw.length && out.length < MAX_LIST_ITEMS; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rawId = cleanText(item.id || item.name || "skill-" + (i + 1), 64)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^[-_]+|[-_]+$/g, "");
    const id = PLUGIN_ID_RE.test(rawId) ? rawId : "skill-" + (i + 1);
    if (seen.has(id)) continue;
    seen.add(id);
    const name = cleanText(item.name || item.displayName || id, 96);
    const description = cleanText(item.description || "", 512);
    const content = cleanText(item.content || "", MAX_SKILL_CONTENT_CHARS, true);
    const tags = Array.isArray(item.tags)
      ? item.tags
          .map((t) => cleanText(t, 32).toLowerCase())
          .filter((t) => t.length > 0)
          .slice(0, 12)
      : [];
    out.push({ id, name, description, content, tags });
  }
  return out;
}

function normalizeRules(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < raw.length && out.length < MAX_LIST_ITEMS; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rawId = cleanText(item.id || item.name || "rule-" + (i + 1), 64)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^[-_]+|[-_]+$/g, "");
    const id = PLUGIN_ID_RE.test(rawId) ? rawId : "rule-" + (i + 1);
    if (seen.has(id)) continue;
    seen.add(id);
    const name = cleanText(item.name || id, 96);
    const description = cleanText(item.description || "", 512);
    const content = cleanText(item.content || "", MAX_RULE_CONTENT_CHARS, true);
    const scopeRaw = cleanText(item.scope || "workspace", 16).toLowerCase();
    const scope = ALLOWED_RULE_SCOPES.has(scopeRaw) ? scopeRaw : "workspace";
    out.push({ id, name, description, content, scope });
  }
  return out;
}

function normalizeSlashCommands(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < raw.length && out.length < MAX_LIST_ITEMS; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    let cmd = cleanText(item.command || item.trigger || item.name || "", 49).toLowerCase();
    if (cmd.startsWith("/")) cmd = cmd.slice(1);
    if (!SLASH_CMD_RE.test(cmd) || seen.has(cmd)) continue;
    seen.add(cmd);
    const name = cleanText(item.name || cmd, 96);
    const description = cleanText(item.description || "", 256);
    const promptTemplate = cleanText(item.promptTemplate || item.prompt || "", 4096, true);
    const args = Array.isArray(item.args)
      ? item.args
          .map((a) => cleanText(a, 48))
          .filter((a) => a.length > 0)
          .slice(0, 12)
      : [];
    out.push({
      command: cmd,
      trigger: "/" + cmd,
      name,
      description,
      promptTemplate,
      args,
    });
  }
  return out;
}

function normalizeMcpServers(raw, errors) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (let i = 0; i < raw.length && out.length < MAX_LIST_ITEMS; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const rawId = cleanText(item.id || item.name || "", 64).toLowerCase();
    const idCheck = validatePluginId(rawId);
    if (!idCheck.ok) {
      if (errors) errors.push("invalid_mcp_server_id");
      continue;
    }
    if (seen.has(idCheck.id)) continue;
    seen.add(idCheck.id);

    const transportRaw = cleanText(item.transport || (item.url ? "streamable-http" : "stdio"), 24).toLowerCase();
    const transport = ALLOWED_TRANSPORTS.has(transportRaw) ? transportRaw : "streamable-http";

    let url = "";
    if (item.url !== undefined && item.url !== null && String(item.url).trim() !== "") {
      const checked = validateRemoteUrl(String(item.url), { allowSameOriginPath: true });
      if (!checked.ok) {
        if (errors) errors.push("invalid_mcp_server_url:" + checked.error);
        continue;
      }
      if (checked.relative && !checked.url.startsWith("/api/mcp/")) {
        if (errors) errors.push("invalid_mcp_server_url:relative_must_be_api_mcp");
        continue;
      }
      url = checked.url;
    }

    let command = "";
    if (typeof item.command === "string" && item.command.trim() !== "") {
      const trimmedCmd = item.command.trim();
      if (trimmedCmd.length > 128 || SHELL_META_RE.test(trimmedCmd) || /\s/.test(trimmedCmd)) {
        if (errors) errors.push("invalid_mcp_server_command");
        continue;
      }
      command = trimmedCmd;
    }

    if (!url && !command) {
      if (errors) errors.push("mcp_server_missing_endpoint_or_command");
      continue;
    }

    const args = [];
    if (Array.isArray(item.args)) {
      for (let j = 0; j < item.args.length && args.length < 32; j++) {
        if (typeof item.args[j] !== "string") continue;
        const a = item.args[j];
        if (a.length > 256 || CONTROL_CHAR_RE.test(a)) continue;
        args.push(a);
      }
    }

    const envKeys = [];
    const envSource = Array.isArray(item.envKeys)
      ? item.envKeys
      : item.env && typeof item.env === "object"
        ? Object.keys(item.env)
        : [];
    for (let j = 0; j < envSource.length && envKeys.length < 32; j++) {
      const k = typeof envSource[j] === "string" ? envSource[j].trim() : "";
      if (ENV_KEY_RE.test(k) && !envKeys.includes(k)) {
        envKeys.push(k);
      }
    }

    const authRaw = cleanText(item.authType || "none", 24).toLowerCase();
    const authType = ALLOWED_AUTH_TYPES.has(authRaw) ? authRaw : "none";

    out.push({
      id: idCheck.id,
      name: cleanText(item.name || idCheck.id, 96),
      transport,
      url,
      command,
      args,
      envKeys,
      authType,
      description: cleanText(item.description || "", 256),
    });
  }
  return out;
}

function normalizeAuth(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { required: false, type: "none", status: "not-required", label: "None" };
  }
  const typeRaw = cleanText(raw.type || "none", 24).toLowerCase();
  const type = ALLOWED_AUTH_TYPES.has(typeRaw) ? typeRaw : "none";
  const required = Boolean(raw.required);
  const statusRaw = cleanText(raw.status || (required ? "signed-out" : "not-required"), 24).toLowerCase();
  const status =
    statusRaw === "connected" || statusRaw === "signed-out" || statusRaw === "not-required"
      ? statusRaw
      : required
        ? "signed-out"
        : "not-required";
  const label = cleanText(raw.label || (required ? "Sign-in Required" : "None"), 48);
  return { required, type, status, label };
}

function compareVersions(a, b) {
  const pa = String(a || "0.0.0").split(/[.+-]/).map((x) => parseInt(x, 10));
  const pb = String(b || "0.0.0").split(/[.+-]/).map((x) => parseInt(x, 10));
  for (let i = 0; i < 3; i++) {
    const na = Number.isFinite(pa[i]) ? pa[i] : 0;
    const nb = Number.isFinite(pb[i]) ? pb[i] : 0;
    if (na !== nb) return na < nb ? -1 : 1;
  }
  return 0;
}

/**
 * Strictly validates and normalizes a plugin manifest object.
 * Strips unknown/executable fields and rejects prototype pollution or invalid URLs.
 */
export function validateAndNormalizeManifest(input, opts = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "manifest_must_be_object" };
  }
  if (hasForbiddenKeysDeep(input)) {
    return { ok: false, error: "manifest_forbidden_keys" };
  }

  const rawId = input.id !== undefined ? input.id : input.name;
  const idCheck = validatePluginId(typeof rawId === "string" ? rawId : "");
  if (!idCheck.ok) {
    return { ok: false, error: idCheck.error };
  }

  const versionRaw = cleanText(input.version || "1.0.0", 32);
  const version = VERSION_RE.test(versionRaw) ? versionRaw : "1.0.0";

  let latestVersion = "";
  if (typeof input.latestVersion === "string" && input.latestVersion.trim()) {
    const lv = cleanText(input.latestVersion, 32);
    if (VERSION_RE.test(lv)) latestVersion = lv;
  }

  let homepage = "";
  if (typeof input.homepage === "string" && input.homepage.trim()) {
    const hp = validateRemoteUrl(input.homepage, { allowSameOriginPath: false });
    if (!hp.ok) return { ok: false, error: "invalid_homepage:" + hp.error };
    homepage = hp.url;
  }

  let manifestUrl = "";
  if (typeof input.manifestUrl === "string" && input.manifestUrl.trim()) {
    const mu = validateRemoteUrl(input.manifestUrl, { allowSameOriginPath: false });
    if (!mu.ok) return { ok: false, error: "invalid_manifest_url:" + mu.error };
    manifestUrl = mu.url;
  }

  const mcpErrors = [];
  const mcpServers = normalizeMcpServers(input.mcpServers, mcpErrors);
  if (opts.strict && mcpErrors.length > 0) {
    return { ok: false, error: mcpErrors[0], errors: mcpErrors };
  }

  const sourceRaw = cleanText(opts.source || input.source || "custom", 24).toLowerCase();
  const source = ALLOWED_SOURCES.has(sourceRaw) ? sourceRaw : "custom";

  const displayName = cleanText(input.displayName || input.name || idCheck.id, 96);
  const name = cleanText(input.name || displayName, 96);
  const icon = validateIconUrl(input.icon || input.logo || "");
  const permissions = normalizePermissions(input.permissions);
  const updateAvailable = latestVersion ? compareVersions(version, latestVersion) < 0 : Boolean(input.updateAvailable);

  const manifest = {
    id: idCheck.id,
    name,
    displayName,
    version,
    latestVersion,
    updateAvailable,
    description: cleanText(input.description || "", 512),
    author: cleanText(input.author || "", 96),
    category: cleanText(input.category || "custom", 64).toLowerCase() || "custom",
    homepage,
    manifestUrl,
    icon,
    source,
    builtin: Boolean(input.builtin),
    skills: normalizeSkills(input.skills),
    rules: normalizeRules(input.rules),
    slashCommands: normalizeSlashCommands(input.slashCommands),
    mcpServers,
    permissions,
    auth: normalizeAuth(input.auth),
  };

  return { ok: true, manifest, warnings: mcpErrors };
}

function getDefaultStorage() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted frames.
  }
  return null;
}

function getDefaultVfs() {
  try {
    if (typeof globalThis !== "undefined" && globalThis.CSGDusk && globalThis.CSGDusk.vfs) {
      return globalThis.CSGDusk.vfs;
    }
  } catch {
    // Ignore inaccessible global.
  }
  return null;
}

function getDefaultEventTarget() {
  try {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      return window;
    }
  } catch {
    // Ignore missing window.
  }
  return typeof EventTarget !== "undefined" ? new EventTarget() : null;
}

function isJsonResponse(res) {
  if (!res || !res.headers || typeof res.headers.get !== "function") return false;
  const ct = String(res.headers.get("content-type") || "").toLowerCase();
  return ct.includes("application/json") || ct.includes("+json");
}

function isHtmlResponse(res) {
  if (!res || !res.headers || typeof res.headers.get !== "function") return false;
  const ct = String(res.headers.get("content-type") || "").toLowerCase();
  return ct.includes("text/html");
}

async function fetchWithTimeout(fetchFn, url, init, timeoutMs) {
  const controller = typeof AbortController === "function" ? new AbortController() : null;
  let timer = null;
  if (controller && timeoutMs > 0) {
    timer = setTimeout(() => {
      try {
        controller.abort();
      } catch {
        // Ignore abort errors.
      }
    }, timeoutMs);
  }
  try {
    const reqInit = Object.assign({}, init || {});
    if (controller) reqInit.signal = controller.signal;
    return await fetchFn(url, reqInit);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function dispatchSafeEvent(target, name, detail) {
  if (!target || typeof target.dispatchEvent !== "function") return;
  try {
    if (typeof CustomEvent === "function") {
      target.dispatchEvent(new CustomEvent(name, { detail }));
    } else if (typeof Event === "function") {
      const ev = new Event(name);
      ev.detail = detail;
      target.dispatchEvent(ev);
    }
  } catch {
    // Ignore dispatch errors in restricted runtimes.
  }
}

function makeElevatedList(permissions) {
  const out = [];
  if (!permissions || typeof permissions !== "object") return out;
  for (const [k, v] of Object.entries(permissions)) {
    if (isElevatedPermission(k) && v !== "deny") {
      out.push(k);
    }
  }
  return out;
}

/**
 * Creates a Darkmatter Plugin Runtime instance.
 */
export function createPluginRuntime(opts = {}) {
  const storageKey = typeof opts.storageKey === "string" ? opts.storageKey : PLUGINS_STORAGE_KEY;
  const vfsRoot = typeof opts.vfsRoot === "string" ? opts.vfsRoot.replace(/\/+$/, "") : PLUGINS_VFS_ROOT;
  const apiBase = typeof opts.apiBase === "string" ? opts.apiBase.replace(/\/+$/, "") : "";
  const catalogUrl = typeof opts.catalogUrl === "string" ? opts.catalogUrl : PLUGINS_CATALOG_URL;
  const fetchTimeoutMs = Number.isFinite(opts.fetchTimeoutMs) ? opts.fetchTimeoutMs : DEFAULT_FETCH_TIMEOUT_MS;
  const eventTarget = opts.eventTarget !== undefined ? opts.eventTarget : getDefaultEventTarget();
  const resolveStorage = () => (opts.storage !== undefined ? opts.storage : getDefaultStorage());
  let lazyVfs = null;
  let lazyVfsPromise = null;
  const resolveVfs = () => {
    if (opts.vfs !== undefined) return opts.vfs;
    const direct = getDefaultVfs();
    if (direct) return direct;
    return lazyVfs;
  };
  async function ensureVfs() {
    const existing = resolveVfs();
    if (existing) return existing;
    if (opts.vfs !== undefined) return null;
    try {
      const dusk = typeof globalThis !== "undefined" ? globalThis.CSGDusk : null;
      if (dusk && typeof dusk.createGuestVfs === "function") {
        if (!lazyVfsPromise) {
          lazyVfsPromise = Promise.resolve(dusk.createGuestVfs())
            .then((v) => {
              lazyVfs = v || null;
              return lazyVfs;
            })
            .catch(() => null);
        }
        return await lazyVfsPromise;
      }
    } catch {
      // Ignore lazy VFS creation failure.
    }
    return null;
  }
  const resolveFetch = () => (opts.fetchImpl !== undefined ? opts.fetchImpl : globalThis.fetch);

  const catalogMap = new Map();
  const installedMap = new Map();
  const subscribers = new Set();
  let backendMode = "unknown";
  let lastUpdatedAt = new Date().toISOString();
  let catalogLoaded = false;
  let initPromise = null;

  // Seed curated built-in catalog.
  for (const entry of DEFAULT_CATALOG) {
    const norm = validateAndNormalizeManifest(entry, { source: "catalog" });
    if (norm.ok) {
      catalogMap.set(norm.manifest.id, norm.manifest);
    }
  }

  function apiUrl(path) {
    return apiBase ? apiBase + path : path;
  }

  function loadFromStorage() {
    const storage = resolveStorage();
    if (!storage || typeof storage.getItem !== "function") return;
    let raw = null;
    try {
      raw = storage.getItem(storageKey);
    } catch {
      return;
    }
    if (!raw || typeof raw !== "string") {
      installedMap.clear();
      return;
    }
    let parsed = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object" || hasForbiddenKeysDeep(parsed)) return;
    const records = parsed.plugins && typeof parsed.plugins === "object" ? parsed.plugins : parsed;
    if (!records || typeof records !== "object" || Array.isArray(records)) return;

    const next = new Map();
    for (const [key, val] of Object.entries(records)) {
      if (next.size >= MAX_INSTALLED_PLUGINS) break;
      if (FORBIDDEN_KEYS.has(key) || !val || typeof val !== "object") continue;
      const merged = Object.assign({}, val, { id: val.id || key });
      const norm = validateAndNormalizeManifest(merged, { source: val.source || "custom" });
      if (!norm.ok) continue;
      const record = Object.assign({}, norm.manifest, {
        installed: val.installed !== false,
        enabled: val.enabled !== false,
        installedAt: typeof val.installedAt === "string" ? val.installedAt : new Date().toISOString(),
        updatedAt: typeof val.updatedAt === "string" ? val.updatedAt : new Date().toISOString(),
      });
      if (record.installed) {
        next.set(record.id, record);
      }
    }
    installedMap.clear();
    for (const [id, rec] of next.entries()) {
      installedMap.set(id, rec);
    }
    if (typeof parsed.updatedAt === "string") {
      lastUpdatedAt = parsed.updatedAt;
    }
  }

  function persistToStorage() {
    const storage = resolveStorage();
    if (!storage || typeof storage.setItem !== "function") return false;
    const plugins = {};
    for (const [id, rec] of installedMap.entries()) {
      plugins[id] = deepCloneSafe(rec);
    }
    lastUpdatedAt = new Date().toISOString();
    const payload = {
      version: 1,
      updatedAt: lastUpdatedAt,
      plugins,
    };
    try {
      storage.setItem(storageKey, JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  function pluginVfsDir(id) {
    return vfsRoot + "/" + id;
  }

  function pluginVfsManifestPath(id) {
    return pluginVfsDir(id) + "/manifest.json";
  }

  async function writePluginToVfs(record) {
    const vfs = await ensureVfs();
    if (!vfs || typeof vfs.writeFile !== "function") return false;
    const idCheck = validatePluginId(record && record.id);
    if (!idCheck.ok) return false;
    const dir = pluginVfsDir(idCheck.id);
    const manifestPath = pluginVfsManifestPath(idCheck.id);
    try {
      if (typeof vfs.mkdir === "function") {
        await vfs.mkdir(dir, { recursive: true });
      }
      const serialized = JSON.stringify(deepCloneSafe(record), null, 2);
      await vfs.writeFile(manifestPath, serialized);
      if (Array.isArray(record.skills)) {
        for (const skill of record.skills) {
          if (!skill || !skill.content) continue;
          const sid = validatePluginId(skill.id);
          if (!sid.ok) continue;
          const sdir = dir + "/skills/" + sid.id;
          if (typeof vfs.mkdir === "function") {
            await vfs.mkdir(sdir, { recursive: true });
          }
          await vfs.writeFile(sdir + "/SKILL.md", skill.content);
        }
      }
      if (Array.isArray(record.rules)) {
        for (const rule of record.rules) {
          if (!rule || !rule.content) continue;
          const rid = validatePluginId(rule.id);
          if (!rid.ok) continue;
          const rdir = dir + "/rules";
          if (typeof vfs.mkdir === "function") {
            await vfs.mkdir(rdir, { recursive: true });
          }
          await vfs.writeFile(rdir + "/" + rid.id + ".md", rule.content);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  async function removePluginFromVfs(id) {
    const vfs = await ensureVfs();
    if (!vfs) return false;
    const idCheck = validatePluginId(id);
    if (!idCheck.ok) return false;
    const dir = pluginVfsDir(idCheck.id);
    const manifestPath = pluginVfsManifestPath(idCheck.id);
    let removed = false;
    try {
      if (typeof vfs.unlink === "function") {
        await vfs.unlink(manifestPath);
        removed = true;
      }
    } catch {
      // Ignore missing manifest file.
    }
    try {
      if (typeof vfs.rm === "function") {
        await vfs.rm(dir, { recursive: true });
        removed = true;
      } else if (typeof vfs.rmdir === "function") {
        await vfs.rmdir(dir);
        removed = true;
      }
    } catch {
      // Ignore missing dir or non-empty dir errors.
    }
    return removed;
  }

  async function hydrateFromVfs() {
    const vfs = await ensureVfs();
    if (!vfs || typeof vfs.readdir !== "function" || typeof vfs.readFile !== "function") {
      return 0;
    }
    let entries;
    try {
      entries = await vfs.readdir(vfsRoot);
    } catch {
      return 0;
    }
    if (!Array.isArray(entries)) return 0;
    let added = 0;
    for (const rawEntry of entries) {
      const name = typeof rawEntry === "string" ? rawEntry : rawEntry && rawEntry.name;
      const idCheck = validatePluginId(name);
      if (!idCheck.ok) continue;
      if (installedMap.has(idCheck.id)) continue;
      try {
        let text = null;
        try {
          text = await vfs.readFile(pluginVfsManifestPath(idCheck.id));
        } catch {
          text = await vfs.readFile(pluginVfsDir(idCheck.id) + "/plugin.json");
        }
        if (typeof text !== "string" || text.length > MAX_MANIFEST_BYTES) continue;
        const parsed = JSON.parse(text);
        const norm = validateAndNormalizeManifest(parsed, { source: "vfs" });
        if (!norm.ok) continue;
        installedMap.set(norm.manifest.id, Object.assign({}, norm.manifest, {
          installed: parsed.installed !== false,
          enabled: parsed.enabled !== false,
          installedAt: typeof parsed.installedAt === "string" ? parsed.installedAt : new Date().toISOString(),
          updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
        }));
        added++;
      } catch {
        // Ignore unreadable plugin manifests.
      }
    }
    if (added > 0) {
      persistToStorage();
    }
    return added;
  }

  async function postBackend(path, payload) {
    const fetchFn = resolveFetch();
    if (typeof fetchFn !== "function") {
      backendMode = "static";
      return { ok: false, synced: false, reason: "no_fetch" };
    }
    if (backendMode === "static") {
      return { ok: false, synced: false, reason: "static_mode" };
    }
    try {
      const res = await fetchWithTimeout(
        fetchFn,
        apiUrl(path),
        {
          method: "POST",
          credentials: "same-origin",
          redirect: "error",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify(payload),
        },
        fetchTimeoutMs
      );
      if (!res || !res.ok || isHtmlResponse(res) || !isJsonResponse(res)) {
        if (res && (res.status === 404 || res.status === 405 || isHtmlResponse(res))) {
          backendMode = "static";
        }
        return { ok: false, synced: false, status: res ? res.status : 0 };
      }
      const data = await res.json();
      if (!data || data.ok === false) {
        return { ok: false, synced: false, data };
      }
      backendMode = "live";
      return { ok: true, synced: true, data };
    } catch {
      return { ok: false, synced: false, reason: "network_or_timeout" };
    }
  }

  function getSlashCommands() {
    const out = [];
    const seen = new Set();
    for (const rec of installedMap.values()) {
      if (!rec.installed || !rec.enabled) continue;
      for (const cmd of rec.slashCommands || []) {
        const key = cmd.command;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({
          command: cmd.command,
          trigger: "/" + cmd.command,
          name: "/" + cmd.command,
          title: cmd.name,
          description: cmd.description,
          promptTemplate: cmd.promptTemplate,
          args: cmd.args.slice(),
          pluginId: rec.id,
          pluginName: rec.displayName || rec.name,
          source: "plugin",
        });
      }
    }
    out.sort((a, b) => a.command.localeCompare(b.command));
    return out;
  }

  function getActiveSkills() {
    const out = [];
    for (const rec of installedMap.values()) {
      if (!rec.installed || !rec.enabled) continue;
      for (const skill of rec.skills || []) {
        out.push({
          id: skill.id,
          name: skill.name,
          description: skill.description,
          content: skill.content,
          tags: skill.tags.slice(),
          pluginId: rec.id,
          pluginName: rec.displayName || rec.name,
        });
      }
    }
    return out;
  }

  function getActiveRules() {
    const out = [];
    for (const rec of installedMap.values()) {
      if (!rec.installed || !rec.enabled) continue;
      for (const rule of rec.rules || []) {
        out.push({
          id: rule.id,
          name: rule.name,
          description: rule.description,
          content: rule.content,
          scope: rule.scope,
          pluginId: rec.id,
          pluginName: rec.displayName || rec.name,
        });
      }
    }
    return out;
  }

  function getActiveMcpServers() {
    const out = [];
    for (const rec of installedMap.values()) {
      if (!rec.installed || !rec.enabled) continue;
      for (const srv of rec.mcpServers || []) {
        out.push({
          id: srv.id,
          serverId: srv.id,
          name: srv.name,
          transport: srv.transport,
          url: srv.url,
          command: srv.command,
          args: srv.args.slice(),
          envKeys: srv.envKeys.slice(),
          authType: srv.authType,
          description: srv.description,
          pluginId: rec.id,
          pluginName: rec.displayName || rec.name,
          permissions: deepCloneSafe(rec.permissions || {}),
        });
      }
    }
    return out;
  }

  function listInstalled(listOpts = {}) {
    const out = [];
    for (const rec of installedMap.values()) {
      if (!rec.installed) continue;
      if (listOpts && listOpts.enabledOnly && !rec.enabled) continue;
      out.push(deepCloneSafe(rec));
    }
    out.sort((a, b) => (a.displayName || a.id).localeCompare(b.displayName || b.id));
    return out;
  }

  function listCatalog(listOpts = {}) {
    const out = [];
    const filterCat =
      listOpts && typeof listOpts.category === "string" && listOpts.category.trim()
        ? listOpts.category.trim().toLowerCase()
        : "";
    const query =
      listOpts && typeof listOpts.query === "string" ? listOpts.query.trim().toLowerCase() : "";

    for (const entry of catalogMap.values()) {
      if (filterCat && filterCat !== "all" && entry.category !== filterCat) continue;
      if (query) {
        const hay = (
          entry.id +
          " " +
          entry.name +
          " " +
          entry.displayName +
          " " +
          entry.description +
          " " +
          entry.category
        ).toLowerCase();
        if (!hay.includes(query)) continue;
      }
      const inst = installedMap.get(entry.id);
      const installed = Boolean(inst && inst.installed);
      const enabled = installed ? inst.enabled !== false : false;
      const updateAvailable = installed
        ? compareVersions(inst.version, entry.latestVersion || entry.version) < 0 ||
          Boolean(inst.updateAvailable)
        : false;
      out.push(
        Object.assign(deepCloneSafe(entry), {
          installed,
          enabled,
          installedVersion: installed ? inst.version : null,
          updateAvailable,
        })
      );
    }
    return out;
  }

  function getSnapshot(meta = {}) {
    const installed = listInstalled();
    const activeSlashCommands = getSlashCommands();
    const activeSkills = getActiveSkills();
    const activeRules = getActiveRules();
    const activeMcpServers = getActiveMcpServers();
    const updatesAvailable = installed
      .filter((rec) => {
        const cat = catalogMap.get(rec.id);
        return Boolean(
          rec.updateAvailable ||
            (cat && compareVersions(rec.version, cat.latestVersion || cat.version) < 0)
        );
      })
      .map((rec) => rec.id);

    const enabledCount = installed.filter((r) => r.enabled).length;
    const action = meta.source || "local";
    const pluginId = meta.pluginId || null;
    const changedRec = pluginId ? installedMap.get(pluginId) : null;

    return {
      version: 1,
      action,
      pluginId,
      enabled: changedRec ? changedRec.enabled : action === "uninstall" ? false : null,
      mode: backendMode,
      backendMode,
      installed,
      installedCount: installed.length,
      enabledCount,
      counts: {
        installed: installed.length,
        enabled: enabledCount,
        updates: updatesAvailable.length,
        skills: activeSkills.length,
        rules: activeRules.length,
        slashCommands: activeSlashCommands.length,
        mcpServers: activeMcpServers.length,
      },
      activeSlashCommands,
      activeSkills,
      activeRules,
      activeMcpServers,
      updatesAvailable,
      updatedAt: lastUpdatedAt,
      timestamp: Date.now(),
      source: action,
    };
  }

  function emitChange(meta = {}) {
    const snapshot = getSnapshot(meta);
    dispatchSafeEvent(eventTarget, PLUGINS_EVENT_NAME, snapshot);
    for (const listener of subscribers) {
      try {
        listener(deepCloneSafe(snapshot));
      } catch {
        // Isolate subscriber errors.
      }
    }
    return snapshot;
  }

  function onStorageEvent(ev) {
    if (!ev || (ev.key !== storageKey && ev.key !== null)) return;
    loadFromStorage();
    emitChange({ source: "storage-sync" });
  }

  if (eventTarget && typeof eventTarget.addEventListener === "function") {
    eventTarget.addEventListener("storage", onStorageEvent);
  }

  loadFromStorage();

  async function syncFromBackend() {
    if (
      typeof window !== "undefined" &&
      window.__CSG_SSR_STATE__ &&
      window.__CSG_SSR_STATE__.authenticated === false &&
      !window.__APP_CONFIG__
    ) {
      backendMode = "static";
      return { ok: false, backendMode, plugins: listInstalled() };
    }
    const fetchFn = resolveFetch();
    if (typeof fetchFn !== "function") {
      backendMode = "static";
      return { ok: false, backendMode, plugins: listInstalled() };
    }
    try {
      const res = await fetchWithTimeout(
        fetchFn,
        apiUrl("/api/plugins"),
        {
          method: "GET",
          credentials: "same-origin",
          redirect: "error",
          headers: { Accept: "application/json" },
        },
        fetchTimeoutMs
      );
      if (!res || !res.ok || isHtmlResponse(res) || !isJsonResponse(res)) {
        backendMode = "static";
        return { ok: false, backendMode, plugins: listInstalled() };
      }
      const data = await res.json();
      if (!data || !Array.isArray(data.plugins)) {
        backendMode = "static";
        return { ok: false, backendMode, plugins: listInstalled() };
      }
      backendMode = "live";
      let changed = false;
      for (const remote of data.plugins) {
        if (!remote || typeof remote !== "object") continue;
        const idCheck = validatePluginId(remote.id || remote.name);
        if (!idCheck.ok) continue;
        const existing = installedMap.get(idCheck.id);
        const cat = catalogMap.get(idCheck.id);
        if (remote.installed === false) {
          if (existing) {
            installedMap.delete(idCheck.id);
            changed = true;
          }
          continue;
        }
        const mergedInput = Object.assign({}, cat || {}, existing || {}, remote, {
          id: idCheck.id,
          source: existing ? existing.source : cat ? "catalog" : "backend",
        });
        const norm = validateAndNormalizeManifest(mergedInput, { source: mergedInput.source });
        if (!norm.ok) continue;
        const nextRec = Object.assign({}, norm.manifest, {
          installed: true,
          enabled: remote.enabled !== false,
          installedAt: (existing && existing.installedAt) || new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        if (
          !existing ||
          existing.enabled !== nextRec.enabled ||
          existing.version !== nextRec.version ||
          existing.displayName !== nextRec.displayName
        ) {
          installedMap.set(idCheck.id, nextRec);
          changed = true;
        }
      }
      if (changed) {
        persistToStorage();
        emitChange({ source: "backend-sync" });
      }
      return { ok: true, backendMode, plugins: listInstalled() };
    } catch {
      backendMode = "static";
      return { ok: false, backendMode, plugins: listInstalled() };
    }
  }

  async function loadCatalog(loadOpts = {}) {
    if (catalogLoaded && !loadOpts.force) return listCatalog();
    const fetchFn = resolveFetch();
    if (typeof fetchFn !== "function") {
      catalogLoaded = true;
      return listCatalog();
    }
    try {
      const res = await fetchWithTimeout(
        fetchFn,
        catalogUrl,
        {
          method: "GET",
          credentials: "same-origin",
          redirect: "error",
          headers: { Accept: "application/json" },
        },
        fetchTimeoutMs
      );
      if (!res || !res.ok || isHtmlResponse(res) || !isJsonResponse(res)) {
        catalogLoaded = true;
        return listCatalog();
      }
      const data = await res.json();
      if (data && Array.isArray(data.sections)) {
        for (const section of data.sections) {
          if (!section || !Array.isArray(section.cards)) continue;
          const catId = cleanText(section.id || "more-plugins", 64).toLowerCase();
          for (const card of section.cards) {
            if (!card || typeof card !== "object") continue;
            const idCheck = validatePluginId(card.id || "");
            if (!idCheck.ok) continue;
            const existing = catalogMap.get(idCheck.id);
            if (existing) {
              if (!existing.icon && card.icon) {
                const icon = validateIconUrl(card.icon);
                if (icon) catalogMap.set(idCheck.id, Object.assign({}, existing, { icon }));
              }
              continue;
            }
            const norm = validateAndNormalizeManifest(
              {
                id: idCheck.id,
                name: card.name || idCheck.id,
                displayName: card.name || idCheck.id,
                description: card.description || "",
                category: catId,
                icon: card.icon || "",
                version: card.version || "1.0.0",
              },
              { source: "catalog" }
            );
            if (norm.ok) catalogMap.set(norm.manifest.id, norm.manifest);
          }
        }
      }
      catalogLoaded = true;
    } catch {
      catalogLoaded = true;
    }
    return listCatalog();
  }

  async function init() {
    if (!initPromise) {
      initPromise = (async () => {
        loadFromStorage();
        await hydrateFromVfs();
        await Promise.all([loadCatalog(), syncFromBackend()]);
        return getSnapshot({ source: "init" });
      })();
    }
    return initPromise;
  }

  function ready() {
    return initPromise || init();
  }

  async function install(pluginOrId, installOpts = {}) {
    if (installedMap.size >= MAX_INSTALLED_PLUGINS) {
      return { ok: false, error: "max_plugins_reached" };
    }
    let input = null;
    let source = "catalog";
    if (typeof pluginOrId === "string") {
      const idCheck = validatePluginId(pluginOrId);
      if (!idCheck.ok) return { ok: false, error: idCheck.error };
      const cat = catalogMap.get(idCheck.id);
      input = cat
        ? Object.assign({}, deepCloneSafe(cat), installOpts.manifestPatch || {})
        : Object.assign({ id: idCheck.id, displayName: idCheck.id }, installOpts.manifestPatch || {});
      source = cat ? "catalog" : "custom";
    } else if (pluginOrId && typeof pluginOrId === "object") {
      input = pluginOrId;
      source = installOpts.source || pluginOrId.source || "custom";
    } else {
      return { ok: false, error: "invalid_plugin_input" };
    }

    const norm = validateAndNormalizeManifest(input, { source, strict: Boolean(installOpts.strict) });
    if (!norm.ok) {
      return { ok: false, error: norm.error, errors: norm.errors };
    }

    const now = new Date().toISOString();
    const existing = installedMap.get(norm.manifest.id);
    const record = Object.assign({}, norm.manifest, {
      installed: true,
      enabled: installOpts.enabled !== undefined ? Boolean(installOpts.enabled) : true,
      installedAt: (existing && existing.installedAt) || now,
      updatedAt: now,
    });

    if (installOpts.permissions && typeof installOpts.permissions === "object") {
      record.permissions = Object.assign({}, record.permissions, normalizePermissions(installOpts.permissions));
    }

    installedMap.set(record.id, record);
    persistToStorage();
    const vfsSynced = await writePluginToVfs(record);
    const backendRes = await postBackend("/api/plugins/install", {
      id: record.id,
      displayName: record.displayName,
      description: record.description,
    });

    emitChange({ source: "install", pluginId: record.id });
    return {
      ok: true,
      plugin: deepCloneSafe(record),
      backendSynced: Boolean(backendRes.synced),
      vfsSynced,
      warnings: norm.warnings,
    };
  }

  async function installCustom(manifestOrJsonOrUrl, installOpts = {}) {
    if (typeof manifestOrJsonOrUrl === "string") {
      const trimmed = manifestOrJsonOrUrl.trim();
      if (!trimmed) return { ok: false, error: "custom_input_empty" };
      if (trimmed.length > MAX_MANIFEST_BYTES) return { ok: false, error: "manifest_too_large" };

      if (trimmed.startsWith("{")) {
        let parsed;
        try {
          parsed = JSON.parse(trimmed);
        } catch {
          return { ok: false, error: "invalid_manifest_json" };
        }
        return install(parsed, Object.assign({}, installOpts, { source: installOpts.source || "custom", strict: true }));
      }

      const urlCheck = validateRemoteUrl(trimmed, { allowSameOriginPath: false });
      if (!urlCheck.ok) {
        return { ok: false, error: urlCheck.error };
      }

      const fetchFn = resolveFetch();
      if (typeof fetchFn !== "function") {
        return { ok: false, error: "fetch_unavailable" };
      }

      let res;
      try {
        res = await fetchWithTimeout(
          fetchFn,
          urlCheck.url,
          {
            method: "GET",
            redirect: "error",
            headers: { Accept: "application/json" },
          },
          fetchTimeoutMs
        );
      } catch {
        return { ok: false, error: "manifest_fetch_failed" };
      }

      if (!res || !res.ok || isHtmlResponse(res)) {
        return { ok: false, error: "manifest_fetch_invalid_response" };
      }

      let rawText;
      try {
        rawText = await res.text();
      } catch {
        return { ok: false, error: "manifest_read_failed" };
      }
      if (rawText.length > MAX_MANIFEST_BYTES) {
        return { ok: false, error: "manifest_too_large" };
      }

      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        return { ok: false, error: "invalid_manifest_json" };
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { ok: false, error: "manifest_must_be_object" };
      }
      const withSource = Object.assign({}, parsed, { manifestUrl: urlCheck.url });
      return install(withSource, Object.assign({}, installOpts, { source: "url", strict: true }));
    }

    if (manifestOrJsonOrUrl && typeof manifestOrJsonOrUrl === "object") {
      if (manifestOrJsonOrUrl.type === "json" && typeof manifestOrJsonOrUrl.raw === "string") {
        return installCustom(manifestOrJsonOrUrl.raw, installOpts);
      }
      if (manifestOrJsonOrUrl.type === "url" && typeof manifestOrJsonOrUrl.url === "string") {
        return installCustom(manifestOrJsonOrUrl.url, installOpts);
      }
      if (manifestOrJsonOrUrl.type === "vfs" && typeof manifestOrJsonOrUrl.path === "string") {
        const vfsPath = manifestOrJsonOrUrl.path.trim();
        if (!vfsPath.startsWith(vfsRoot + "/") || vfsPath.includes("..") || vfsPath.includes("\\") || CONTROL_CHAR_RE.test(vfsPath)) {
          return { ok: false, error: "vfs_path_forbidden" };
        }
        const vfs = await ensureVfs();
        if (!vfs || typeof vfs.readFile !== "function") {
          return { ok: false, error: "vfs_unavailable" };
        }
        let targetFile = vfsPath;
        if (!targetFile.endsWith(".json")) {
          targetFile = targetFile.replace(/\/+$/, "") + "/manifest.json";
        }
        let rawText;
        try {
          rawText = await vfs.readFile(targetFile);
        } catch {
          if (vfsPath.endsWith(".json")) return { ok: false, error: "vfs_read_failed" };
          try {
            rawText = await vfs.readFile(vfsPath.replace(/\/+$/, "") + "/plugin.json");
          } catch {
            return { ok: false, error: "vfs_read_failed" };
          }
        }
        if (typeof rawText !== "string" || rawText.length > MAX_MANIFEST_BYTES) {
          return { ok: false, error: "manifest_too_large" };
        }
        return installCustom(rawText, Object.assign({}, installOpts, { source: "vfs" }));
      }
      return install(manifestOrJsonOrUrl, Object.assign({}, installOpts, { source: "custom", strict: true }));
    }

    return { ok: false, error: "invalid_custom_manifest_input" };
  }

  async function toggle(id, enabled) {
    const idCheck = validatePluginId(id);
    if (!idCheck.ok) return { ok: false, error: idCheck.error };
    const cur = installedMap.get(idCheck.id);
    if (!cur || !cur.installed) {
      return { ok: false, error: "plugin_not_installed" };
    }
    const nextEnabled = typeof enabled === "boolean" ? enabled : !cur.enabled;
    const updated = Object.assign({}, cur, {
      enabled: nextEnabled,
      updatedAt: new Date().toISOString(),
    });
    installedMap.set(idCheck.id, updated);
    persistToStorage();
    const vfsSynced = await writePluginToVfs(updated);
    const backendRes = await postBackend("/api/plugins/toggle", {
      id: idCheck.id,
      enabled: nextEnabled,
    });
    emitChange({ source: "toggle", pluginId: idCheck.id });
    return {
      ok: true,
      plugin: deepCloneSafe(updated),
      backendSynced: Boolean(backendRes.synced),
      vfsSynced,
    };
  }

  async function update(id, manifestPatch = {}) {
    const idCheck = validatePluginId(id);
    if (!idCheck.ok) return { ok: false, error: idCheck.error };
    const cur = installedMap.get(idCheck.id);
    if (!cur || !cur.installed) {
      return { ok: false, error: "plugin_not_installed" };
    }
    if (!manifestPatch || typeof manifestPatch !== "object" || Array.isArray(manifestPatch)) {
      return { ok: false, error: "invalid_manifest_patch" };
    }
    if (hasForbiddenKeysDeep(manifestPatch)) {
      return { ok: false, error: "manifest_forbidden_keys" };
    }
    if (manifestPatch.id && manifestPatch.id !== idCheck.id) {
      return { ok: false, error: "cannot_change_plugin_id" };
    }

    const cat = catalogMap.get(idCheck.id);
    const merged = Object.assign({}, deepCloneSafe(cur), cat && Object.keys(manifestPatch).length === 0 ? deepCloneSafe(cat) : {}, manifestPatch, {
      id: idCheck.id,
    });
    const norm = validateAndNormalizeManifest(merged, { source: cur.source, strict: true });
    if (!norm.ok) {
      return { ok: false, error: norm.error, errors: norm.errors };
    }

    const updated = Object.assign({}, norm.manifest, {
      installed: true,
      enabled: cur.enabled,
      installedAt: cur.installedAt,
      updatedAt: new Date().toISOString(),
    });
    if (manifestPatch.version && (!manifestPatch.latestVersion || compareVersions(updated.version, updated.latestVersion) >= 0)) {
      updated.updateAvailable = false;
    }

    installedMap.set(idCheck.id, updated);
    persistToStorage();
    const vfsSynced = await writePluginToVfs(updated);
    const backendRes = await postBackend("/api/plugins/install", {
      id: updated.id,
      displayName: updated.displayName,
      description: updated.description,
    });
    emitChange({ source: "update", pluginId: updated.id });
    return {
      ok: true,
      plugin: deepCloneSafe(updated),
      backendSynced: Boolean(backendRes.synced),
      vfsSynced,
    };
  }

  async function uninstall(id) {
    const idCheck = validatePluginId(id);
    if (!idCheck.ok) return { ok: false, error: idCheck.error };
    const existed = installedMap.has(idCheck.id);
    installedMap.delete(idCheck.id);
    persistToStorage();
    const vfsSynced = await removePluginFromVfs(idCheck.id);
    const backendRes = await postBackend("/api/plugins/uninstall", { id: idCheck.id });
    emitChange({ source: "uninstall", pluginId: idCheck.id });
    return {
      ok: true,
      id: idCheck.id,
      removed: existed,
      backendSynced: Boolean(backendRes.synced),
      vfsSynced,
    };
  }

  function getPermissions(id) {
    const idCheck = validatePluginId(id);
    if (!idCheck.ok) return { ok: false, error: idCheck.error, permissions: {}, elevated: [] };
    const rec = installedMap.get(idCheck.id) || catalogMap.get(idCheck.id);
    if (!rec) return { ok: false, error: "plugin_not_found", permissions: {}, elevated: [] };
    const permissions = deepCloneSafe(rec.permissions || {});
    return {
      ok: true,
      pluginId: idCheck.id,
      permissions,
      elevated: makeElevatedList(permissions),
    };
  }

  async function setPermission(id, perm, value) {
    const idCheck = validatePluginId(id);
    if (!idCheck.ok) return { ok: false, error: idCheck.error };
    const cur = installedMap.get(idCheck.id);
    if (!cur || !cur.installed) {
      return { ok: false, error: "plugin_not_installed" };
    }
    const key = typeof perm === "string" ? perm.trim().toLowerCase() : "";
    if (!PERMISSION_KEY_RE.test(key)) {
      return { ok: false, error: "invalid_permission_key" };
    }
    const normVal = normalizePermissionValue(value);
    if (!normVal) {
      return { ok: false, error: "invalid_permission_value" };
    }
    const nextPerms = Object.assign({}, cur.permissions || {}, { [key]: normVal });
    const updated = Object.assign({}, cur, {
      permissions: nextPerms,
      updatedAt: new Date().toISOString(),
    });
    installedMap.set(idCheck.id, updated);
    persistToStorage();
    const vfsSynced = await writePluginToVfs(updated);
    emitChange({ source: "permission", pluginId: idCheck.id });
    return {
      ok: true,
      pluginId: idCheck.id,
      permission: key,
      value: normVal,
      permissions: deepCloneSafe(nextPerms),
      elevated: makeElevatedList(nextPerms),
      vfsSynced,
    };
  }

  function getPlugin(id) {
    const idCheck = validatePluginId(id);
    if (!idCheck.ok) return null;
    const inst = installedMap.get(idCheck.id);
    const cat = catalogMap.get(idCheck.id);
    if (inst) return deepCloneSafe(inst);
    if (cat) {
      return Object.assign(deepCloneSafe(cat), {
        installed: false,
        enabled: false,
      });
    }
    return null;
  }

  function subscribe(listener) {
    if (typeof listener !== "function") return () => {};
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  }

  function dispose() {
    if (eventTarget && typeof eventTarget.removeEventListener === "function") {
      eventTarget.removeEventListener("storage", onStorageEvent);
    }
    subscribers.clear();
  }

  return Object.freeze({
    STORAGE_KEY: storageKey,
    VFS_ROOT: vfsRoot,
    EVENT_NAME: PLUGINS_EVENT_NAME,
    PLUGIN_ID_RE,
    ELEVATED_PERMISSIONS,
    DEFAULT_CATALOG,
    validatePluginId,
    validateRemoteUrl,
    validateIconUrl,
    validateAndNormalizeManifest,
    validateManifest: validateAndNormalizeManifest,
    isElevatedPermission,
    init,
    ready,
    loadCatalog,
    syncFromBackend,
    listCatalog,
    listInstalled,
    getPlugin,
    isInstalled: (id) => {
      const c = validatePluginId(id);
      return c.ok && installedMap.has(c.id);
    },
    isEnabled: (id) => {
      const c = validatePluginId(id);
      if (!c.ok) return false;
      const r = installedMap.get(c.id);
      return Boolean(r && r.installed && r.enabled);
    },
    install,
    installCustom,
    uninstall,
    toggle,
    update,
    getSlashCommands,
    getActiveSkills,
    getActiveRules,
    getActiveMcpServers,
    getPermissions,
    setPermission,
    getSnapshot,
    getBackendMode: () => backendMode,
    getMode: () => backendMode,
    subscribe,
    dispose,
  });
}

export const CSGPluginRuntime = createPluginRuntime();

if (typeof globalThis !== "undefined") {
  globalThis.CSGPluginRuntime = CSGPluginRuntime;
}

export default CSGPluginRuntime;
