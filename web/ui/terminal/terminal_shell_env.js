/*
 * JS parity module for:
 *   - parity/reverse/asar/dist/loginShellPolicy.js (terminal-0019)
 *   - parity/reverse/asar/dist/loginShellEnv.js    (terminal-0018)
 *   - parity/reverse/asar/dist/wsl.js              (terminal-0020)
 *   - parity/reverse/asar/dist/preload.js          (terminal-0001..0005: window.ide, window.wsl)
 *
 * Matches src/uikit/terminal/csg_terminal_shell_env.{h,c} 1:1. Zero npm packages.
 */

export const LOGIN_SHELL_INJECTED_ENV = Object.freeze({
  ANTIGRAVITY_RESOLVING_ENVIRONMENT: "1",
  DISABLE_AUTO_UPDATE: "true",
  ZSH_TMUX_AUTOSTARTED: "true",
  ZSH_TMUX_AUTOSTART: "false"
});

export const LOGIN_SHELL_DROPPED_VARS = Object.freeze([
  "PWD",
  "OLDPWD",
  "SHLVL",
  "_",
  "PS1",
  "PS2",
  "PROMPT_COMMAND",
  "TERM",
  "COLUMNS",
  "LINES",
  "SSH_CLIENT"
]);

export const LOGIN_SHELL_ENV_WAIT_SEC = 10;
export const LOGIN_SHELLS_READING_STDIN = Object.freeze(["csh", "tcsh"]);
export const SHELL_ENV_DELIMITER = "_AGY_SHELL_ENV_DELIMITER_";

const SKIPPED_VARS = new Set([
  ...Object.keys(LOGIN_SHELL_INJECTED_ENV),
  ...LOGIN_SHELL_DROPPED_VARS
]);

const WSL_SKIPPED_ENV_VARS = new Set([
  ...SKIPPED_VARS,
  "ANTIGRAVITY_SERVER_CSRF_TOKEN",
  "AGY_REQUIRE_AUTHENTICATED_UI_BOOTSTRAP",
  "ANTIGRAVITY_VSCODE_HOST",
  "AGY_WSL_ENV_EXPORTS",
  "AGY_BROWSER_ACTIVE_PORT_FILE",
  "AGY_BROWSER_WS_URL",
  "CHROME_DEVTOOLS_MCP_JS",
  "CHROME_DEVTOOLS_MCP_NO_CONFIG_DISCOVERY",
  "CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS",
  "CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS",
  "HOME",
  "IFS",
  "WSL_DISTRO_NAME",
  "WSL_INTEROP",
  "WSLENV"
]);

const OSC_SEQUENCE = /\x1b\][^\x07\x1b\n]*(?:\x07|\x1b\\)?/g;
const CSI_SEQUENCE = /\x1b\[[0-9;?]*[ -/]*[@-~]/g;
const ENV_NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function stripAnsi(text) {
  return String(text || "").replace(OSC_SEQUENCE, "").replace(CSI_SEQUENCE, "");
}

export function parseShellEnvOutput(stdout) {
  const s = String(stdout || "");
  const start = s.indexOf(SHELL_ENV_DELIMITER);
  const end = start < 0 ? -1 : s.indexOf(`\n${SHELL_ENV_DELIMITER}`, start + SHELL_ENV_DELIMITER.length);
  if (end < 0) return undefined;
  const env = {};
  let any = false;
  const frame = s.slice(start + SHELL_ENV_DELIMITER.length, end);
  for (const rawLine of stripAnsi(frame).split("\n")) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    const eq = line.indexOf("=");
    if (eq > 0) {
      any = true;
      const name = line.slice(0, eq);
      if (!SKIPPED_VARS.has(name)) {
        env[name] = line.slice(eq + 1);
      }
    }
  }
  return any ? env : undefined;
}

export function isSupportedDevDistro(name) {
  const n = String(name || "");
  if (!n) return false;
  return !n.startsWith("docker-desktop") && !n.startsWith("rancher-desktop");
}

export function parseWslListOutput(raw) {
  const out = [];
  for (const rawLine of String(raw || "").split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    let isDefault = false;
    let rest = trimmed;
    if (rest.startsWith("*")) {
      isDefault = true;
      rest = rest.slice(1).trim();
    }
    const name = rest.split(/\s+/)[0];
    if (!name || name === "NAME") continue;
    out.push({ name, isDefault, supported: isSupportedDevDistro(name) });
  }
  return out;
}

export function windowsToDistroPath(winPath) {
  const m = /^([A-Za-z]):(?:[\\/](.*))?$/.exec(String(winPath || ""));
  if (!m) return null;
  const drive = m[1].toLowerCase();
  const tail = (m[2] || "").replace(/\\/g, "/");
  return tail ? `/mnt/${drive}/${tail}` : `/mnt/${drive}`;
}

export function distroToWindowsPath(distro, linuxPath) {
  if (!distro || !linuxPath || !linuxPath.startsWith("/")) return null;
  return `\\\\wsl.localhost\\${distro}${linuxPath.replace(/\//g, "\\")}`;
}

export function buildWslEnvExports(envMap) {
  const lines = [];
  for (const [k, v] of Object.entries(envMap || {})) {
    if (!ENV_NAME_RE.test(k) || WSL_SKIPPED_ENV_VARS.has(k)) continue;
    const escaped = String(v).replace(/'/g, "'\\''");
    lines.push(`export ${k}='${escaped}'`);
  }
  return lines.length ? `${lines.join("\n")}\n` : "";
}

/* Preload bridge parity: window.ide (terminal-0001,0003) & window.wsl (terminal-0002,0004,0005) */
export function createTerminalHostBridges(ipcInvoke) {
  const invoke = typeof ipcInvoke === "function"
    ? ipcInvoke
    : async (channel, ...args) => {
        if (channel === "ide:is-installed") return { installed: false, host: "web" };
        if (channel === "wsl:get-state") return { available: false, activeDistro: null, distros: [] };
        if (channel === "wsl:connect") {
          const distro = args[0];
          if (typeof distro !== "string" || !distro.trim()) {
            throw new TypeError("wsl:connect requires a non-empty distro name");
          }
          return { connected: false, distro, reason: "wsl_unavailable_in_web_host" };
        }
        throw new Error(`Unsupported IPC channel: ${channel}`);
      };

  const ide = Object.freeze({
    isInstalled: () => invoke("ide:is-installed")
  });
  const wsl = Object.freeze({
    getState: () => invoke("wsl:get-state"),
    connect: (distro) => {
      if (typeof distro !== "string" || !distro.trim()) {
        return Promise.reject(new TypeError("wsl:connect requires a non-empty distro name"));
      }
      return invoke("wsl:connect", distro);
    }
  });
  return { ide, wsl };
}

export function installTerminalHostBridges(target = globalThis, ipcInvoke) {
  const { ide, wsl } = createTerminalHostBridges(ipcInvoke);
  if (target && !target.ide) target.ide = ide;
  if (target && !target.wsl) target.wsl = wsl;
  return { ide: target.ide, wsl: target.wsl };
}
