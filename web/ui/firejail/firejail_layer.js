/*
 * Zero-dependency ES module for host and remote Firejail execution profiles.
 * Interoperates with e9x.firejail-manager (Fracital/FirejailManager) jails.json
 * and src/firejail/csg_firejail.{h,c}.
 */

export const TARGET_MODES = Object.freeze({
  HOST: "host",
  REMOTE: "remote",
  FIREJAIL_HOST: "firejail-host",
  FIREJAIL_REMOTE: "firejail-remote",
});

const VALID_TARGET_MODES = new Set(Object.values(TARGET_MODES));

const DEFAULT_TRUE_FLAGS = Object.freeze([
  "privateTmp",
  "noprofile",
  "tab",
  "nonewprivs",
  "noroot",
]);

const OPTIONAL_BOOLEAN_FLAGS = Object.freeze([
  ["nodbus", "--nodbus"],
  ["no3d", "--no3d"],
  ["nosound", "--nosound"],
  ["novideo", "--novideo"],
  ["nodvd", "--nodvd"],
  ["notv", "--notv"],
  ["nou2f", "--nou2f"],
  ["noinput", "--noinput"],
  ["privateDev", "--private-dev"],
  ["seccomp", "--seccomp"],
  ["apparmor", "--apparmor"],
  ["privateCache", "--private-cache"],
  ["disableMnt", "--disable-mnt"],
  ["writableVar", "--writable-var"],
  ["writableVarLog", "--writable-var-log"],
  ["writableRunUser", "--writable-run-user"],
  ["keepDevShm", "--keep-dev-shm"],
  ["machineId", "--machine-id"],
]);

const VALUE_FLAGS = Object.freeze([
  ["net", "--net"],
  ["netns", "--netns"],
  ["dns", "--dns"],
  ["ip", "--ip"],
  ["hostname", "--hostname"],
  ["timeout", "--timeout"],
  ["nice", "--nice"],
]);

const VALID_PROXY_TYPES = new Set(["socks4", "socks5", "http", "raw"]);
const SHELL_META_RE = /[;|&$`<>(){}\\"']/;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const JAIL_NAME_RE = /^[A-Za-z0-9._][A-Za-z0-9._-]{0,126}$/;
const SSH_USER_RE = /^[A-Za-z0-9._][A-Za-z0-9._-]{0,62}$/;
const BARE_HOST_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,126}$/;
const BRACKETED_IPV6_RE = /^\[[A-Fa-f0-9:.]+\]$/;
const NICE_RE = /^-?[0-9]+$/;

function hasParentTraversal(value) {
  return /(?:^|\/)\.\.(?:\/|$)/.test(value);
}

export function normalizeTargetMode(mode) {
  if (typeof mode !== "string") {
    throw new Error("Target mode must be a string");
  }
  const normalized = mode.trim().toLowerCase();
  if (!VALID_TARGET_MODES.has(normalized)) {
    throw new Error(`Unsupported target mode: ${mode}`);
  }
  return normalized;
}

export function isFirejailMode(mode) {
  const m = normalizeTargetMode(mode);
  return m === TARGET_MODES.FIREJAIL_HOST || m === TARGET_MODES.FIREJAIL_REMOTE;
}

export function isRemoteMode(mode) {
  const m = normalizeTargetMode(mode);
  return m === TARGET_MODES.REMOTE || m === TARGET_MODES.FIREJAIL_REMOTE;
}

export function validateJailName(name) {
  return typeof name === "string" && JAIL_NAME_RE.test(name);
}

export function validatePath(value) {
  if (typeof value !== "string" || value.length === 0 || value.length >= 512) {
    return false;
  }
  if (value.startsWith("-")) {
    return false;
  }
  if (CONTROL_CHAR_RE.test(value) || SHELL_META_RE.test(value)) {
    return false;
  }
  return !hasParentTraversal(value);
}

export function validateSshHost(host) {
  if (typeof host !== "string" || host.length === 0 || host.length >= 128) {
    return false;
  }
  if (host.startsWith("-")) {
    return false;
  }
  if (BRACKETED_IPV6_RE.test(host)) {
    return /[A-Fa-f0-9]/.test(host);
  }
  if (!BARE_HOST_RE.test(host)) {
    return false;
  }
  return /[A-Za-z0-9]/.test(host);
}

export function validateSshUser(user) {
  if (user === undefined || user === null || user === "") {
    return true;
  }
  return typeof user === "string" && SSH_USER_RE.test(user);
}

export function validateSshPort(port) {
  if (port === undefined || port === null || port === 0 || port === "") {
    return true;
  }
  const n = Number(port);
  return Number.isInteger(n) && n >= 1 && n <= 65535;
}

export function validateProxyLine(line) {
  if (typeof line !== "string" || line.length === 0 || line.length >= 256) {
    return false;
  }
  if (CONTROL_CHAR_RE.test(line) || SHELL_META_RE.test(line)) {
    return false;
  }
  const parts = line.trim().split(/[ \t]+/);
  if (parts.length < 3 || parts.length > 5) {
    return false;
  }
  if (!VALID_PROXY_TYPES.has(parts[0])) {
    return false;
  }
  if (!validateSshHost(parts[1])) {
    return false;
  }
  if (!/^[0-9]{1,5}$/.test(parts[2])) {
    return false;
  }
  const port = Number(parts[2]);
  if (port < 1 || port > 65535) {
    return false;
  }
  for (let i = 3; i < parts.length; i++) {
    if (parts[i].length === 0 || CONTROL_CHAR_RE.test(parts[i]) || SHELL_META_RE.test(parts[i])) {
      return false;
    }
  }
  return true;
}

const BLOCKED_EXTRA_FLAG_PREFIXES = Object.freeze([
  "--noprofile",
  "--nosandbox",
  "--private=/",
  "--bind=",
  "--caps.keep=",
  "--profile=",
  "--output=",
  "--output-stderr=",
  "--env=LD_",
]);

function isBlockedExtraFlag(flag) {
  return BLOCKED_EXTRA_FLAG_PREFIXES.some((prefix) => flag.startsWith(prefix));
}

export function validateExtraFlag(flag) {
  if (typeof flag !== "string" || flag.length === 0 || flag.length >= 256) {
    return false;
  }
  if (CONTROL_CHAR_RE.test(flag) || SHELL_META_RE.test(flag)) {
    return false;
  }
  return !isBlockedExtraFlag(flag);
}

function isSafeValueFlag(value) {
  if (value === undefined || value === null || value === "") {
    return true;
  }
  if (typeof value !== "string" || value.length >= 128) {
    return false;
  }
  if (value.startsWith("-")) {
    return false;
  }
  return !CONTROL_CHAR_RE.test(value) && !/\s/.test(value) && !SHELL_META_RE.test(value);
}

export function validateJailConfig(jail, opts = {}) {
  const errors = [];
  if (!jail || typeof jail !== "object" || Array.isArray(jail)) {
    return { valid: false, errors: ["Jail config must be an object"] };
  }
  if (!validateJailName(jail.name)) {
    errors.push(`Invalid jail name: ${String(jail.name)}`);
  }
  if (!validatePath(jail.privateDir)) {
    errors.push(`Invalid privateDir: ${String(jail.privateDir)}`);
  }
  if (jail.profile !== undefined && jail.profile !== "" && !validatePath(jail.profile)) {
    errors.push(`Invalid profile: ${String(jail.profile)}`);
  }
  for (const [key] of VALUE_FLAGS) {
    if (key === "nice") {
      if (jail.nice !== undefined && jail.nice !== "" && (typeof jail.nice !== "string" || !NICE_RE.test(jail.nice))) {
        errors.push(`Invalid nice: ${String(jail.nice)}`);
      }
      continue;
    }
    if (!isSafeValueFlag(jail[key])) {
      errors.push(`Invalid ${key}: ${String(jail[key])}`);
    }
  }
  if (jail.extraArgs !== undefined) {
    if (!Array.isArray(jail.extraArgs)) {
      errors.push("extraArgs must be an array");
    } else {
      for (const arg of jail.extraArgs) {
        if (!validateExtraFlag(arg)) {
          errors.push(`Invalid extraArg: ${String(arg)}`);
        }
      }
    }
  }
  if (jail.proxychains !== undefined) {
    if (!Array.isArray(jail.proxychains)) {
      errors.push("proxychains must be an array");
    } else {
      for (const line of jail.proxychains) {
        if (!validateProxyLine(line)) {
          errors.push(`Invalid proxy line: ${String(line)}`);
        }
      }
    }
  }
  let targetMode = TARGET_MODES.HOST;
  if (jail.targetMode !== undefined && jail.targetMode !== "") {
    try {
      targetMode = normalizeTargetMode(jail.targetMode);
    } catch (err) {
      errors.push(err.message);
    }
  }
  const requireRemote = opts.requireRemote || isRemoteMode(targetMode);
  if (jail.remoteHost !== undefined && jail.remoteHost !== "" && !validateSshHost(jail.remoteHost)) {
    errors.push(`Invalid remoteHost: ${String(jail.remoteHost)}`);
  }
  if (requireRemote && !validateSshHost(jail.remoteHost)) {
    errors.push("remoteHost is required for remote target mode");
  }
  if (!validateSshUser(jail.remoteUser)) {
    errors.push(`Invalid remoteUser: ${String(jail.remoteUser)}`);
  }
  if (!validateSshPort(jail.remotePort)) {
    errors.push(`Invalid remotePort: ${String(jail.remotePort)}`);
  }
  return { valid: errors.length === 0, errors };
}

function assertValidJail(jail, opts = {}) {
  const res = validateJailConfig(jail, opts);
  if (!res.valid) {
    throw new Error(res.errors.join("; "));
  }
}

export function createDefaultJail(name, privateDir, overrides = {}) {
  const jail = {
    name,
    privateDir,
    privateTmp: true,
    noprofile: true,
    tab: true,
    nonewprivs: true,
    noroot: true,
    extraArgs: [],
    ...overrides,
  };
  if (overrides.netNone === true && !jail.net) {
    jail.net = "none";
  }
  if (!Array.isArray(jail.extraArgs)) {
    jail.extraArgs = [];
  }
  return normalizeJail(jail);
}

function normalizeJail(raw) {
  const out = {
    name: raw.name,
    privateDir: raw.privateDir,
  };
  if (typeof raw.profile === "string" && raw.profile !== "") {
    out.profile = raw.profile;
  }
  for (const key of DEFAULT_TRUE_FLAGS) {
    out[key] = raw[key] === undefined ? true : Boolean(raw[key]);
  }
  const netValue = raw.netNone === true && !raw.net ? "none" : raw.net;
  for (const [key] of VALUE_FLAGS) {
    const val = key === "net" ? netValue : raw[key];
    if (typeof val === "string" && val !== "") {
      out[key] = val;
    }
  }
  for (const [key] of OPTIONAL_BOOLEAN_FLAGS) {
    if (raw[key] === true) {
      out[key] = true;
    }
  }
  if (raw.capsDropAll === true) {
    out.capsDropAll = true;
  }
  out.extraArgs = Array.isArray(raw.extraArgs) ? raw.extraArgs.slice() : [];
  if (raw.proxychainsEnabled === true) {
    out.proxychainsEnabled = true;
  }
  if (Array.isArray(raw.proxychains) && raw.proxychains.length > 0) {
    out.proxychains = raw.proxychains.slice();
  }
  if (typeof raw.targetMode === "string" && raw.targetMode !== "") {
    const normalized = normalizeTargetMode(raw.targetMode);
    if (normalized !== TARGET_MODES.HOST) {
      out.targetMode = normalized;
    }
  }
  if (typeof raw.remoteHost === "string" && raw.remoteHost !== "") {
    out.remoteHost = raw.remoteHost;
  }
  if (typeof raw.remoteUser === "string" && raw.remoteUser !== "") {
    out.remoteUser = raw.remoteUser;
  }
  if (raw.remotePort !== undefined && raw.remotePort !== null && Number(raw.remotePort) > 0) {
    out.remotePort = Number(raw.remotePort);
  }
  return out;
}

export function getCandidateJailsPaths(env = {}) {
  const paths = [];
  const home = typeof env.HOME === "string" && env.HOME !== "" ? env.HOME : "~";
  const xdg = typeof env.XDG_CONFIG_HOME === "string" && env.XDG_CONFIG_HOME !== ""
    ? env.XDG_CONFIG_HOME
    : `${home}/.config`;
  if (typeof env.CSG_JAILS_JSON === "string" && env.CSG_JAILS_JSON !== "") {
    paths.push(env.CSG_JAILS_JSON);
  }
  paths.push(
    `${xdg}/Code - Insiders/User/globalStorage/e9x.firejail-manager/jails.json`,
    `${xdg}/Code/User/globalStorage/e9x.firejail-manager/jails.json`,
    `${xdg}/Darkmatter/User/globalStorage/e9x.firejail-manager/jails.json`,
    `${xdg}/Antigravity/User/globalStorage/e9x.firejail-manager/jails.json`,
    `${xdg}/jailmanager/jails.json`,
  );
  return paths;
}

export function importJailsJson(jsonText) {
  if (typeof jsonText !== "string") {
    throw new Error("jails.json content must be a string");
  }
  const parsed = JSON.parse(jsonText);
  if (!Array.isArray(parsed)) {
    throw new Error("jails.json root must be a JSON array");
  }
  const seen = new Set();
  const result = [];
  for (const item of parsed) {
    assertValidJail(item);
    if (seen.has(item.name)) {
      throw new Error(`Duplicate jail name: ${item.name}`);
    }
    seen.add(item.name);
    result.push(normalizeJail(item));
  }
  return result;
}

export function exportJailsJson(jails) {
  if (!Array.isArray(jails)) {
    throw new Error("jails must be an array");
  }
  const seen = new Set();
  const normalized = [];
  for (const item of jails) {
    assertValidJail(item);
    if (seen.has(item.name)) {
      throw new Error(`Duplicate jail name: ${item.name}`);
    }
    seen.add(item.name);
    normalized.push(normalizeJail(item));
  }
  return JSON.stringify(normalized, null, 2);
}

export function renderProxychainsConf(proxies) {
  if (!Array.isArray(proxies)) {
    throw new Error("proxies must be an array");
  }
  const lines = [
    "strict_chain",
    "proxy_dns",
    "remote_dns_subnet 224",
    "tcp_read_time_out 15000",
    "tcp_connect_time_out 8000",
    "[ProxyList]",
  ];
  for (const raw of proxies) {
    const trimmed = String(raw ?? "").trim();
    if (trimmed === "" || trimmed.startsWith("#")) {
      continue;
    }
    if (!validateProxyLine(trimmed)) {
      throw new Error(`Invalid proxy line: ${trimmed}`);
    }
    lines.push(trimmed);
  }
  return `${lines.join("\n")}\n`;
}

function isProxyActive(jail, proxychainsConf) {
  return Boolean(
    jail.proxychainsEnabled &&
    Array.isArray(jail.proxychains) &&
    jail.proxychains.length > 0 &&
    typeof proxychainsConf === "string" &&
    proxychainsConf !== "",
  );
}

function appendSshPrefix(argv, jail) {
  if (!validateSshHost(jail.remoteHost)) {
    throw new Error(`Invalid remoteHost: ${String(jail.remoteHost)}`);
  }
  if (!validateSshUser(jail.remoteUser)) {
    throw new Error(`Invalid remoteUser: ${String(jail.remoteUser)}`);
  }
  if (!validateSshPort(jail.remotePort)) {
    throw new Error(`Invalid remotePort: ${String(jail.remotePort)}`);
  }
  argv.push("ssh", "-o", "BatchMode=yes");
  const port = Number(jail.remotePort || 0);
  if (port > 0) {
    argv.push("-p", String(port));
  }
  const target = jail.remoteUser ? `${jail.remoteUser}@${jail.remoteHost}` : jail.remoteHost;
  argv.push(target, "--");
}

function expandTilde(p, homeDir) {
  if (!homeDir || typeof p !== "string") {
    return p;
  }
  if (p === "~") {
    return homeDir;
  }
  if (p.startsWith("~/")) {
    return `${homeDir}${p.slice(1)}`;
  }
  return p;
}

export function buildFirejailArgs(jail, opts = {}) {
  assertValidJail(jail);
  const expand = opts.expandHome !== false && typeof opts.homeDir === "string" && opts.homeDir !== "";
  const privateDir = expand ? expandTilde(jail.privateDir, opts.homeDir) : jail.privateDir;
  const args = [`--name=${jail.name}`, `--private=${privateDir}`];
  const privateTmp = jail.privateTmp === undefined ? true : Boolean(jail.privateTmp);
  const noprofile = jail.noprofile === undefined ? true : Boolean(jail.noprofile);
  const tab = jail.tab === undefined ? true : Boolean(jail.tab);
  const nonewprivs = jail.nonewprivs === undefined ? true : Boolean(jail.nonewprivs);
  const noroot = jail.noroot === undefined ? true : Boolean(jail.noroot);

  if (privateTmp) {
    args.push("--private-tmp");
  }
  // firejail ignores --profile when --noprofile is also passed.
  if (typeof jail.profile === "string" && jail.profile !== "") {
    const profilePath = expand ? expandTilde(jail.profile, opts.homeDir) : jail.profile;
    args.push(`--profile=${profilePath}`);
  } else if (noprofile) {
    args.push("--noprofile");
  }
  if (tab) {
    args.push("--tab");
  }
  if (nonewprivs) {
    args.push("--nonewprivs");
  }
  if (noroot) {
    args.push("--noroot");
  }
  for (const [key, flag] of OPTIONAL_BOOLEAN_FLAGS) {
    if (jail[key] === true) {
      args.push(flag);
    }
  }
  if (jail.capsDropAll === true) {
    args.push("--caps.drop=all");
  }
  for (const [key, flag] of VALUE_FLAGS) {
    const val = key === "net" && jail.netNone === true && !jail.net ? "none" : jail[key];
    if (typeof val === "string" && val !== "") {
      args.push(`${flag}=${val}`);
    }
  }
  if (Array.isArray(jail.extraArgs)) {
    for (const extraArg of jail.extraArgs) {
      if (typeof extraArg === "string" && !isBlockedExtraFlag(extraArg)) {
        args.push(extraArg);
      }
    }
  }
  if (isProxyActive(jail, opts.proxychainsConf)) {
    if (!validatePath(opts.proxychainsConf)) {
      throw new Error(`Invalid proxychainsConf: ${opts.proxychainsConf}`);
    }
    args.push(`--whitelist=${opts.proxychainsConf}`);
  }
  return args;
}

function appendInnerCmd(argv, jail, cmdArgv, proxychainsConf) {
  const hasProxy = isProxyActive(jail, proxychainsConf);
  if (hasProxy) {
    if (!validatePath(proxychainsConf)) {
      throw new Error(`Invalid proxychainsConf: ${proxychainsConf}`);
    }
    // firejail strips host-side LD_PRELOAD, so proxychains4 prefixes the inner command.
    argv.push("proxychains4", "-f", proxychainsConf);
  }
  if (Array.isArray(cmdArgv) && cmdArgv.length > 0) {
    const first = String(cmdArgv[0]);
    if (!hasProxy && first !== "--") {
      argv.push("--");
    }
    for (const part of cmdArgv) {
      argv.push(String(part));
    }
  }
}

export function buildHostArgv(jail, cmdArgv = [], opts = {}) {
  assertValidJail(jail);
  const argv = ["firejail", ...buildFirejailArgs(jail, opts)];
  appendInnerCmd(argv, jail, cmdArgv, opts.proxychainsConf);
  return argv;
}

export function buildRemoteArgv(jail, cmdArgv = [], opts = {}) {
  assertValidJail(jail, { requireRemote: true });
  const argv = [];
  appendSshPrefix(argv, jail);
  argv.push("firejail", ...buildFirejailArgs(jail, { ...opts, expandHome: false }));
  appendInnerCmd(argv, jail, cmdArgv, opts.proxychainsConf);
  return argv;
}

export function buildJoinArgv(jail, cmdArgv = [], opts = {}) {
  const mode = normalizeTargetMode(opts.targetMode || jail.targetMode || TARGET_MODES.HOST);
  const remote = isRemoteMode(mode);
  assertValidJail(jail, { requireRemote: remote });
  const argv = [];
  if (remote) {
    appendSshPrefix(argv, jail);
  }
  argv.push("firejail", `--join=${jail.name}`);
  appendInnerCmd(argv, jail, cmdArgv, opts.proxychainsConf);
  return argv;
}

export function buildShutdownArgv(jail, opts = {}) {
  const mode = normalizeTargetMode(opts.targetMode || jail.targetMode || TARGET_MODES.HOST);
  const remote = isRemoteMode(mode);
  assertValidJail(jail, { requireRemote: remote });
  const argv = [];
  if (remote) {
    appendSshPrefix(argv, jail);
  }
  argv.push("firejail", `--shutdown=${jail.name}`);
  return argv;
}

export function buildListArgv(jail = null, opts = {}) {
  const mode = normalizeTargetMode(opts.targetMode || (jail && jail.targetMode) || TARGET_MODES.HOST);
  const argv = [];
  if (isRemoteMode(mode)) {
    if (!jail) {
      throw new Error("Jail with remoteHost is required for remote --list");
    }
    appendSshPrefix(argv, jail);
  }
  argv.push("firejail", "--list");
  return argv;
}

export function buildCommandArgv(jail, cmdArgv = [], opts = {}) {
  const mode = normalizeTargetMode(opts.targetMode || (jail && jail.targetMode) || TARGET_MODES.HOST);
  if (mode === TARGET_MODES.HOST) {
    return Array.isArray(cmdArgv) ? cmdArgv.map(String) : [];
  }
  if (mode === TARGET_MODES.REMOTE) {
    assertValidJail(jail, { requireRemote: true });
    const argv = [];
    appendSshPrefix(argv, jail);
    if (Array.isArray(cmdArgv)) {
      for (const part of cmdArgv) {
        argv.push(String(part));
      }
    }
    return argv;
  }
  if (mode === TARGET_MODES.FIREJAIL_HOST) {
    return buildHostArgv(jail, cmdArgv, opts);
  }
  return buildRemoteArgv(jail, cmdArgv, opts);
}

export function formatShellCommand(argv) {
  if (!Array.isArray(argv)) {
    throw new Error("argv must be an array");
  }
  return argv
    .map((part) => {
      const s = String(part);
      if (s !== "" && /^[A-Za-z0-9/._\-=:@+]+$/.test(s)) {
        return s;
      }
      return `'${s.replace(/'/g, "'\\''")}'`;
    })
    .join(" ");
}

export function parseFirejailList(output) {
  if (typeof output !== "string") {
    return [];
  }
  const entries = [];
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    const c1 = line.indexOf(":");
    const c2 = c1 >= 0 ? line.indexOf(":", c1 + 1) : -1;
    const c3 = c2 >= 0 ? line.indexOf(":", c2 + 1) : -1;
    if (c1 < 0 || c2 < 0 || c3 < 0) {
      continue;
    }
    const pidStr = line.slice(0, c1).trim();
    if (!/^[0-9]+$/.test(pidStr)) {
      continue;
    }
    const pid = Number(pidStr);
    if (!Number.isSafeInteger(pid) || pid <= 0) {
      continue;
    }
    const user = line.slice(c1 + 1, c2).trim();
    const name = line.slice(c2 + 1, c3).trim();
    const command = line.slice(c3 + 1).trim();
    if (!name) {
      continue;
    }
    entries.push({ pid, user, name, command });
  }
  return entries;
}

export function isJailRunning(entries, name) {
  if (!Array.isArray(entries) || typeof name !== "string" || name === "") {
    return false;
  }
  return entries.some((entry) => entry && entry.name === name);
}

export function createFirejailProfileStore(initialJails = [], initialMode = TARGET_MODES.HOST) {
  let targetMode = normalizeTargetMode(initialMode);
  let jails = initialJails.map((j) => {
    assertValidJail(j);
    return normalizeJail(j);
  });

  return {
    getTargetMode: () => targetMode,
    setTargetMode(mode) {
      targetMode = normalizeTargetMode(mode);
      return targetMode;
    },
    listProfiles: () => jails.map((j) => ({
      ...j,
      extraArgs: j.extraArgs.slice(),
      ...(j.proxychains ? { proxychains: j.proxychains.slice() } : {}),
    })),
    getProfile: (name) => jails.find((j) => j.name === name) || null,
    upsertProfile(jail) {
      assertValidJail(jail);
      const normalized = normalizeJail(jail);
      const idx = jails.findIndex((j) => j.name === normalized.name);
      if (idx >= 0) {
        jails[idx] = normalized;
      } else {
        jails.push(normalized);
      }
      return normalized;
    },
    removeProfile(name) {
      const before = jails.length;
      jails = jails.filter((j) => j.name !== name);
      return jails.length !== before;
    },
    importJson(jsonText) {
      jails = importJailsJson(jsonText);
      return jails.length;
    },
    exportJson: () => exportJailsJson(jails),
    buildCommandFor(name, cmdArgv = [], opts = {}) {
      const jail = jails.find((j) => j.name === name);
      if (!jail && targetMode === TARGET_MODES.HOST) {
        return buildCommandArgv(null, cmdArgv, { ...opts, targetMode });
      }
      if (!jail) {
        throw new Error(`No jail profile named: ${name}`);
      }
      return buildCommandArgv(jail, cmdArgv, { ...opts, targetMode });
    },
  };
}

export { buildCommandArgv as buildFirejailArgv };

export const FIREJAIL_PROFILES_STORAGE_KEY = "csg.firejail.profiles.v1";
export const FIREJAIL_SELECTION_STORAGE_KEY = "csg.firejail.selection.v1";

function normalizeApiBase(apiBase) {
  const explicit = typeof apiBase === "string" ? apiBase.trim().replace(/\/+$/, "") : "";
  if (explicit) return explicit;
  if (typeof window !== "undefined") {
    try {
      if (window.location && window.location.search) {
        const q = String(new URLSearchParams(window.location.search).get("api") || "").trim();
        if (q && /^https?:\/\//i.test(q)) return q.replace(/\/+$/, "");
      }
    } catch {}
    const fromWin =
      (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (typeof window.__CSG_SYNC_API_BASE__ === "string" && window.__CSG_SYNC_API_BASE__.trim()) ||
      (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      "";
    if (fromWin) return fromWin.replace(/\/+$/, "");
  }
  return "";
}

function getSafeStorage(storageOverride) {
  if (storageOverride && typeof storageOverride.getItem === "function" && typeof storageOverride.setItem === "function") {
    return storageOverride;
  }
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch (_) {}
  return null;
}

function getFetchFn(fetchOverride) {
  if (typeof fetchOverride === "function") {
    return fetchOverride;
  }
  if (typeof fetch === "function") {
    return fetch;
  }
  return null;
}

function safeNormalizeMode(mode) {
  try {
    return normalizeTargetMode(mode || TARGET_MODES.HOST);
  } catch (_) {
    return TARGET_MODES.HOST;
  }
}

function isBrowserWebRuntime() {
  if (typeof window === "undefined") return false;
  if (window.csgNative || window.__TAURI__) return false;
  const ua = typeof navigator !== "undefined" ? String(navigator.userAgent || "") : "";
  if (/\b(Electron|DarkmatterDesktop|CSGDesktop)\b/i.test(ua)) return false;
  return true;
}

export function formatExecutionTargetLabel(selection = {}) {
  const mode = safeNormalizeMode(selection.mode || selection.targetMode || TARGET_MODES.HOST);
  const jail = typeof selection.jail === "string" ? selection.jail.trim() : "";
  const remoteHost = typeof selection.remoteHost === "string" ? selection.remoteHost.trim() : "";
  if (mode === TARGET_MODES.REMOTE) {
    return {
      authority: remoteHost ? `ssh-remote+${remoteHost}` : "",
      label: remoteHost ? `SSH: ${remoteHost}` : "Remote SSH",
    };
  }
  if (mode === TARGET_MODES.FIREJAIL_HOST) {
    return {
      authority: jail ? `firejail-host+${jail}` : "firejail-host",
      label: jail ? `JAIL: ${jail}` : "JAIL: none",
    };
  }
  if (mode === TARGET_MODES.FIREJAIL_REMOTE) {
    const target = jail && remoteHost ? `${jail}@${remoteHost}` : jail || remoteHost;
    const label = jail
      ? (remoteHost ? `JAIL: ${jail} (${remoteHost})` : `JAIL: ${jail}`)
      : (remoteHost ? `SSH: ${remoteHost}` : "JAIL: none");
    return {
      authority: target ? `firejail-remote+${target}` : "firejail-remote",
      label,
    };
  }
  return {
    authority: "",
    label: isBrowserWebRuntime() ? "Browser" : "This Computer",
  };
}

function loadLocalStore(storageOverride) {
  const storage = getSafeStorage(storageOverride);
  let jails = [];
  let selection = {
    mode: TARGET_MODES.HOST,
    jail: "",
    remoteHost: "",
    remoteUser: "",
    remotePort: 0,
  };
  if (storage) {
    try {
      const rawProfiles = storage.getItem(FIREJAIL_PROFILES_STORAGE_KEY);
      if (rawProfiles) {
        jails = importJailsJson(rawProfiles);
      }
    } catch (_) {
      jails = [];
    }
    try {
      const rawSelection = storage.getItem(FIREJAIL_SELECTION_STORAGE_KEY);
      if (rawSelection) {
        const parsed = JSON.parse(rawSelection);
        if (parsed && typeof parsed === "object") {
          selection = {
            mode: safeNormalizeMode(parsed.mode),
            jail: typeof parsed.jail === "string" ? parsed.jail : "",
            remoteHost: typeof parsed.remoteHost === "string" ? parsed.remoteHost : "",
            remoteUser: typeof parsed.remoteUser === "string" ? parsed.remoteUser : "",
            remotePort: Number(parsed.remotePort || 0) || 0,
          };
        }
      }
    } catch (_) {}
  }
  return {
    storage,
    store: createFirejailProfileStore(jails, selection.mode),
    selection,
  };
}

function saveLocalProfiles(jails, storageOverride) {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return false;
  try {
    storage.setItem(FIREJAIL_PROFILES_STORAGE_KEY, exportJailsJson(jails));
    return true;
  } catch (_) {
    return false;
  }
}

function saveLocalSelection(selection, storageOverride) {
  const storage = getSafeStorage(storageOverride);
  if (!storage) return false;
  try {
    storage.setItem(FIREJAIL_SELECTION_STORAGE_KEY, JSON.stringify({
      mode: safeNormalizeMode(selection.mode),
      jail: String(selection.jail || ""),
      remoteHost: String(selection.remoteHost || ""),
      remoteUser: String(selection.remoteUser || ""),
      remotePort: Number(selection.remotePort || 0) || 0,
    }));
    return true;
  } catch (_) {
    return false;
  }
}

function dispatchExecutionTargetChanged(detail) {
  if (typeof window === "undefined" || typeof window.dispatchEvent !== "function") {
    return;
  }
  const EventCtor = typeof CustomEvent === "function"
    ? CustomEvent
    : (typeof window.CustomEvent === "function" ? window.CustomEvent : null);
  if (!EventCtor) {
    return;
  }
  window.dispatchEvent(new EventCtor("csg:execution-target-changed", { detail }));
}

function isHardApiErrorStatus(status) {
  return status === 400 || status === 401 || status === 403 || status === 422;
}

async function fetchJsonSafe(url, init = {}, fetchOverride = null) {
  const fn = getFetchFn(fetchOverride);
  if (!fn) {
    return { networkError: true, status: 0, ok: false, data: null };
  }
  try {
    const resp = await fn(url, {
      ...init,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(init.headers || {}),
      },
    });
    const text = typeof resp.text === "function" ? await resp.text() : "";
    let data = null;
    let jsonValid = false;
    if (text) {
      try {
        data = JSON.parse(text);
        jsonValid = data !== null && typeof data === "object";
      } catch (_) {
        jsonValid = false;
      }
    }
    return {
      networkError: false,
      status: Number(resp.status || 0),
      ok: Boolean(resp.ok) && jsonValid,
      jsonValid,
      data,
    };
  } catch (_) {
    return { networkError: true, status: 0, ok: false, jsonValid: false, data: null };
  }
}

function normalizeProxyInput(value) {
  if (Array.isArray(value)) {
    return value.map((line) => String(line ?? "").trim()).filter((line) => line !== "");
  }
  if (typeof value === "string") {
    return value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "" && !line.startsWith("#"));
  }
  return [];
}

function normalizeJailInput(raw = {}, opts = {}) {
  const base = raw && typeof raw === "object" ? raw : {};
  const proxychains = normalizeProxyInput(base.proxychains);
  const net = base.netNone === true && !base.net
    ? "none"
    : (typeof base.net === "string" ? base.net.trim() : "");
  const modeVal = base.targetMode || opts.targetMode || "";
  const cfg = {
    name: typeof base.name === "string" ? base.name.trim() : "",
    privateDir: typeof base.privateDir === "string" && base.privateDir.trim() !== ""
      ? base.privateDir.trim()
      : (base.name ? `~/jails/${String(base.name).trim()}` : ""),
    privateTmp: base.privateTmp === undefined ? true : Boolean(base.privateTmp),
    privateDev: Boolean(base.privateDev),
    noprofile: base.noprofile === undefined ? true : Boolean(base.noprofile),
    tab: base.tab === undefined ? true : Boolean(base.tab),
    nonewprivs: base.nonewprivs === undefined ? true : Boolean(base.nonewprivs),
    noroot: base.noroot === undefined ? true : Boolean(base.noroot),
    capsDropAll: Boolean(base.capsDropAll),
    seccomp: Boolean(base.seccomp),
    extraArgs: Array.isArray(base.extraArgs)
      ? base.extraArgs.map(String)
      : (Array.isArray(base.extraFlags) ? base.extraFlags.map(String) : []),
    proxychainsEnabled: base.proxychainsEnabled === true || (base.proxychainsEnabled === undefined && (base.proxychains === true || proxychains.length > 0)),
    proxychains,
    remoteHost: typeof base.remoteHost === "string" ? base.remoteHost.trim() : "",
    remoteUser: typeof base.remoteUser === "string" ? base.remoteUser.trim() : "",
    remotePort: base.remotePort === undefined || base.remotePort === null || base.remotePort === ""
      ? 0
      : Number(base.remotePort),
  };
  if (typeof base.profile === "string" && base.profile.trim() !== "") {
    cfg.profile = base.profile.trim();
  }
  if (net !== "") {
    cfg.net = net;
  }
  if (typeof modeVal === "string" && modeVal.trim() !== "") {
    cfg.targetMode = modeVal.trim();
  }
  return cfg;
}

function splitCommandString(cmd) {
  if (Array.isArray(cmd)) {
    return cmd.map(String);
  }
  if (typeof cmd !== "string") {
    return [];
  }
  const tokens = [];
  let cur = "";
  let quote = "";
  for (let i = 0; i < cmd.length; i++) {
    const ch = cmd[i];
    if (quote) {
      if (ch === quote) {
        quote = "";
      } else if (ch === "\\" && quote === "\"" && i + 1 < cmd.length) {
        cur += cmd[++i];
      } else {
        cur += ch;
      }
    } else if (ch === "'" || ch === "\"") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur !== "") {
        tokens.push(cur);
        cur = "";
      }
    } else {
      cur += ch;
    }
  }
  if (cur !== "") {
    tokens.push(cur);
  }
  return tokens;
}

function validateSelectionFields(selection = {}) {
  const errors = [];
  let mode = TARGET_MODES.HOST;
  try {
    mode = normalizeTargetMode(selection.mode || selection.targetMode || TARGET_MODES.HOST);
  } catch (err) {
    errors.push(err.message);
  }
  const jail = typeof selection.jail === "string" ? selection.jail.trim() : "";
  const remoteHost = typeof selection.remoteHost === "string" ? selection.remoteHost.trim() : "";
  const remoteUser = typeof selection.remoteUser === "string" ? selection.remoteUser.trim() : "";
  const rawPort = selection.remotePort;
  const remotePort = rawPort === undefined || rawPort === null || rawPort === "" ? 0 : Number(rawPort);

  if (jail !== "" && !validateJailName(jail)) {
    errors.push(`Invalid jail name: ${jail}`);
  }
  if (remoteHost !== "" && !validateSshHost(remoteHost)) {
    errors.push(`Invalid remoteHost: ${remoteHost}`);
  }
  if (!validateSshUser(remoteUser)) {
    errors.push(`Invalid remoteUser: ${remoteUser}`);
  }
  if (!validateSshPort(rawPort)) {
    errors.push(`Invalid remotePort: ${String(rawPort)}`);
  }
  return {
    valid: errors.length === 0,
    errors,
    normalized: {
      mode,
      jail,
      remoteHost,
      remoteUser,
      remotePort: Number.isInteger(remotePort) && remotePort > 0 ? remotePort : 0,
    },
  };
}

export async function fetchJailsState(apiBase = "", opts = {}) {
  const base = normalizeApiBase(apiBase);
  const res = await fetchJsonSafe(`${base}/api/firejail/jails`, { method: "GET" }, opts.fetchFn);
  if (res.ok && res.data && res.data.ok !== false) {
    const data = res.data;
    const jails = Array.isArray(data.jails) ? data.jails : [];
    const hasExplicitActiveMode = typeof data.activeMode === "string" && data.activeMode.trim().length > 0;
    const activeMode = safeNormalizeMode(hasExplicitActiveMode ? data.activeMode : TARGET_MODES.HOST);
    const activeJail = typeof data.activeJail === "string" ? data.activeJail : "";
    const activeRemoteHost = typeof data.activeRemoteHost === "string" ? data.activeRemoteHost : "";
    const activeRemoteUser = typeof data.activeRemoteUser === "string" ? data.activeRemoteUser : "";
    const activeRemotePort = Number(data.activeRemotePort || 0) || 0;
    return {
      ok: true,
      source: "daemon",
      offline: false,
      configPath: typeof data.configPath === "string" ? data.configPath : "",
      firejailAvailable: Boolean(data.firejailAvailable),
      hasExplicitActiveMode,
      activeMode,
      activeJail,
      activeRemoteHost,
      activeRemoteUser,
      activeRemotePort,
      jails,
    };
  }
  const { store, selection } = loadLocalStore(opts.storage);
  return {
    ok: true,
    source: "local",
    offline: true,
    configPath: `localStorage://${FIREJAIL_PROFILES_STORAGE_KEY}`,
    firejailAvailable: false,
    activeMode: selection.mode,
    activeJail: selection.jail,
    activeRemoteHost: selection.remoteHost,
    activeRemoteUser: selection.remoteUser,
    activeRemotePort: selection.remotePort,
    jails: store.listProfiles().map((j) => ({ ...j, running: false, pid: 0 })),
  };
}

export async function selectExecutionTarget(apiBase = "", selection = {}, opts = {}) {
  const check = validateSelectionFields(selection);
  if (!check.valid) {
    return {
      ok: false,
      status: 400,
      source: "validation",
      errors: check.errors,
      error: check.errors.join("; "),
    };
  }
  const normalized = check.normalized;
  const meta = formatExecutionTargetLabel(normalized);
  const base = normalizeApiBase(apiBase);
  const res = await fetchJsonSafe(
    `${base}/api/firejail/select`,
    {
      method: "POST",
      body: JSON.stringify(normalized),
    },
    opts.fetchFn,
  );
  if (res.ok && res.data && res.data.ok !== false) {
    const detail = {
      ok: true,
      source: "daemon",
      offline: false,
      mode: safeNormalizeMode(res.data.mode || normalized.mode),
      jail: typeof res.data.jail === "string" ? res.data.jail : normalized.jail,
      remoteHost: typeof res.data.remoteHost === "string" ? res.data.remoteHost : normalized.remoteHost,
      remoteUser: typeof res.data.remoteUser === "string" ? res.data.remoteUser : normalized.remoteUser,
      remotePort: Number(res.data.remotePort ?? normalized.remotePort) || 0,
      authority: typeof res.data.authority === "string" ? res.data.authority : meta.authority,
      label: typeof res.data.label === "string" ? res.data.label : meta.label,
    };
    saveLocalSelection(detail, opts.storage);
    dispatchExecutionTargetChanged(detail);
    return detail;
  }
  if (!res.networkError && isHardApiErrorStatus(res.status)) {
    return {
      ok: false,
      status: res.status,
      source: "daemon",
      error: (res.data && res.data.error) || `HTTP ${res.status}`,
    };
  }
  const { store } = loadLocalStore(opts.storage);
  store.setTargetMode(normalized.mode);
  saveLocalSelection(normalized, opts.storage);
  const detail = {
    ok: true,
    source: "local",
    offline: true,
    ...normalized,
    ...meta,
  };
  dispatchExecutionTargetChanged(detail);
  return detail;
}

export async function saveJailProfile(apiBase = "", cfg = {}, opts = {}) {
  const normalized = normalizeJailInput(cfg);
  const check = validateJailConfig(normalized);
  if (!check.valid) {
    return {
      ok: false,
      status: 400,
      source: "validation",
      errors: check.errors,
      error: check.errors.join("; "),
    };
  }
  const base = normalizeApiBase(apiBase);
  const daemonPayload = {
    ...normalized,
    netNone: normalized.net === "none",
    proxychains: Boolean(normalized.proxychainsEnabled && normalized.proxychains.length > 0),
    proxies: normalized.proxychains,
    extraFlags: normalized.extraArgs,
    privateDev: Boolean(normalized.privateDev),
  };
  const res = await fetchJsonSafe(
    `${base}/api/firejail/save`,
    {
      method: "POST",
      body: JSON.stringify(daemonPayload),
    },
    opts.fetchFn,
  );
  if (res.ok && res.data && res.data.ok !== false) {
    return {
      ok: true,
      source: "daemon",
      offline: false,
      jail: (res.data.jail && typeof res.data.jail === "object") ? res.data.jail : normalized,
      configPath: typeof res.data.configPath === "string" ? res.data.configPath : "",
      jails: Array.isArray(res.data.jails) ? res.data.jails : undefined,
    };
  }
  if (!res.networkError && isHardApiErrorStatus(res.status)) {
    return {
      ok: false,
      status: res.status,
      source: "daemon",
      error: (res.data && res.data.error) || `HTTP ${res.status}`,
    };
  }
  const { store } = loadLocalStore(opts.storage);
  const saved = store.upsertProfile(normalized);
  const all = store.listProfiles();
  saveLocalProfiles(all, opts.storage);
  return {
    ok: true,
    source: "local",
    offline: true,
    jail: saved,
    configPath: `localStorage://${FIREJAIL_PROFILES_STORAGE_KEY}`,
    jails: all,
  };
}

export async function stopJailSandbox(apiBase = "", opts = {}) {
  const jailName = typeof opts.jail === "string"
    ? opts.jail.trim()
    : (typeof opts.name === "string" ? opts.name.trim() : "");
  const mode = safeNormalizeMode(opts.targetMode || opts.mode || TARGET_MODES.FIREJAIL_HOST);
  const remoteHost = typeof opts.remoteHost === "string" ? opts.remoteHost.trim() : "";
  const remoteUser = typeof opts.remoteUser === "string" ? opts.remoteUser.trim() : "";
  const remotePort = opts.remotePort === undefined || opts.remotePort === null || opts.remotePort === ""
    ? 0
    : Number(opts.remotePort);

  const errors = [];
  if (!validateJailName(jailName)) {
    errors.push(`Invalid jail name: ${jailName}`);
  }
  if (isRemoteMode(mode) && !validateSshHost(remoteHost)) {
    errors.push("remoteHost is required for remote stop");
  }
  if (remoteHost !== "" && !validateSshHost(remoteHost)) {
    errors.push(`Invalid remoteHost: ${remoteHost}`);
  }
  if (!validateSshUser(remoteUser)) {
    errors.push(`Invalid remoteUser: ${remoteUser}`);
  }
  if (!validateSshPort(opts.remotePort)) {
    errors.push(`Invalid remotePort: ${String(opts.remotePort)}`);
  }
  if (errors.length > 0) {
    return {
      ok: false,
      status: 400,
      source: "validation",
      errors,
      error: errors.join("; "),
    };
  }

  const jailCfg = createDefaultJail(jailName, "~/jails/" + jailName, {
    targetMode: mode,
    ...(remoteHost ? { remoteHost } : {}),
    ...(remoteUser ? { remoteUser } : {}),
    ...(remotePort > 0 ? { remotePort } : {}),
  });
  const argv = buildShutdownArgv(jailCfg, { targetMode: mode });
  const shell = formatShellCommand(argv);

  const base = normalizeApiBase(apiBase);
  const res = await fetchJsonSafe(
    `${base}/api/firejail/stop`,
    {
      method: "POST",
      body: JSON.stringify({
        jail: jailName,
        targetMode: mode,
        remoteHost,
        remoteUser,
        remotePort: remotePort > 0 ? remotePort : 0,
      }),
    },
    opts.fetchFn,
  );
  if (res.ok && res.data && res.data.ok !== false) {
    return {
      ok: true,
      source: "daemon",
      offline: false,
      exitCode: Number(res.data.exitCode ?? 0),
      jail: jailName,
      argv,
      shell,
    };
  }
  if (!res.networkError && isHardApiErrorStatus(res.status)) {
    return {
      ok: false,
      status: res.status,
      source: "daemon",
      error: (res.data && res.data.error) || `HTTP ${res.status}`,
      jail: jailName,
      argv,
      shell,
    };
  }
  return {
    ok: false,
    source: "local",
    offline: true,
    exitCode: -1,
    jail: jailName,
    argv,
    shell,
    error: "Daemon offline: run the shutdown command in a terminal",
  };
}

function buildLocalCommandPreview(action, mode, cfg, cmdArgv, opts = {}) {
  if (mode === TARGET_MODES.HOST && action === "run") {
    const argv = buildCommandArgv(null, cmdArgv, { targetMode: mode });
    return { ok: true, source: "local", action, mode, argv, shell: formatShellCommand(argv) };
  }
  if (mode === TARGET_MODES.REMOTE && action === "run") {
    if (!validateSshHost(cfg.remoteHost)) {
      return { ok: false, status: 400, source: "validation", error: "remoteHost is required for remote target mode" };
    }
    if (!validateSshUser(cfg.remoteUser)) {
      return { ok: false, status: 400, source: "validation", error: `Invalid remoteUser: ${cfg.remoteUser}` };
    }
    if (!validateSshPort(cfg.remotePort)) {
      return { ok: false, status: 400, source: "validation", error: `Invalid remotePort: ${String(cfg.remotePort)}` };
    }
    const argv = buildCommandArgv(cfg, cmdArgv, { targetMode: mode });
    return { ok: true, source: "local", action, mode, argv, shell: formatShellCommand(argv) };
  }
  const check = validateJailConfig(cfg, { requireRemote: isRemoteMode(mode) });
  if (!check.valid) {
    return { ok: false, status: 400, source: "validation", errors: check.errors, error: check.errors.join("; ") };
  }
  const pcConf = cfg.proxychainsEnabled && cfg.proxychains && cfg.proxychains.length > 0
    ? (opts.proxychainsConf || `~/.config/darkmatter/proxychains-${cfg.name}.conf`)
    : "";
  let argv;
  if (action === "shutdown") {
    argv = buildShutdownArgv(cfg, { targetMode: mode });
  } else if (action === "join") {
    argv = buildJoinArgv(cfg, cmdArgv, { targetMode: mode, proxychainsConf: pcConf });
  } else {
    argv = buildCommandArgv(cfg, cmdArgv, {
      targetMode: mode,
      homeDir: opts.homeDir,
      proxychainsConf: pcConf,
    });
  }
  return { ok: true, source: "local", action, mode, argv, shell: formatShellCommand(argv) };
}

export async function previewJailCommand(apiBase = "", opts = {}) {
  const action = typeof opts.action === "string" ? opts.action.trim().toLowerCase() : "run";
  if (action !== "run" && action !== "join" && action !== "shutdown") {
    return { ok: false, status: 400, source: "validation", error: `Unsupported action: ${action}` };
  }
  let mode;
  try {
    mode = normalizeTargetMode(opts.targetMode || opts.mode || (opts.jail && typeof opts.jail === "object" && opts.jail.targetMode) || TARGET_MODES.FIREJAIL_HOST);
  } catch (err) {
    return { ok: false, status: 400, source: "validation", error: err.message };
  }
  const jailBase = opts.jail && typeof opts.jail === "object"
    ? { ...opts.jail, ...opts, name: opts.jail.name || opts.name || "" }
    : { ...opts, name: typeof opts.jail === "string" ? opts.jail : (opts.name || "") };
  const cfg = normalizeJailInput(jailBase, { targetMode: mode });
  const rawCmd = opts.cmd === undefined ? (action === "shutdown" ? [] : ["sh"]) : opts.cmd;
  const cmdArgv = splitCommandString(rawCmd);

  const localPreview = buildLocalCommandPreview(action, mode, cfg, cmdArgv, opts);
  if (!localPreview.ok) {
    return localPreview;
  }
  if (opts.offlineOnly === true) {
    return localPreview;
  }
  const base = normalizeApiBase(apiBase);
  const res = await fetchJsonSafe(
    `${base}/api/firejail/command`,
    {
      method: "POST",
      body: JSON.stringify({
        action,
        jail: cfg.name,
        privateDir: cfg.privateDir,
        profile: cfg.profile || "",
        privateTmp: Boolean(cfg.privateTmp),
        privateDev: Boolean(cfg.privateDev),
        noprofile: Boolean(cfg.noprofile),
        tab: Boolean(cfg.tab),
        nonewprivs: Boolean(cfg.nonewprivs),
        netNone: cfg.net === "none",
        net: cfg.net || "",
        noroot: Boolean(cfg.noroot),
        capsDropAll: Boolean(cfg.capsDropAll),
        seccomp: Boolean(cfg.seccomp),
        proxychains: Boolean(cfg.proxychainsEnabled && cfg.proxychains && cfg.proxychains.length > 0),
        proxies: cfg.proxychains || [],
        extraFlags: cfg.extraArgs || [],
        targetMode: mode,
        remoteHost: cfg.remoteHost || "",
        remoteUser: cfg.remoteUser || "",
        remotePort: Number(cfg.remotePort || 0) || 0,
        cmd: cmdArgv,
      }),
    },
    opts.fetchFn,
  );
  if (res.ok && res.data && res.data.ok !== false && Array.isArray(res.data.argv)) {
    return {
      ok: true,
      source: "daemon",
      offline: false,
      action: res.data.action || action,
      mode: safeNormalizeMode(res.data.mode || mode),
      argv: res.data.argv,
      shell: typeof res.data.shell === "string" ? res.data.shell : formatShellCommand(res.data.argv),
    };
  }
  if (!res.networkError && isHardApiErrorStatus(res.status)) {
    return {
      ok: false,
      status: res.status,
      source: "daemon",
      error: (res.data && res.data.error) || `HTTP ${res.status}`,
    };
  }
  return { ...localPreview, offline: true };
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const MODE_OPTIONS = Object.freeze([
  [TARGET_MODES.HOST, "Host"],
  [TARGET_MODES.REMOTE, "Remote SSH"],
  [TARGET_MODES.FIREJAIL_HOST, "Firejail Host"],
  [TARGET_MODES.FIREJAIL_REMOTE, "Firejail Remote"],
]);

const SWITCH_FLAGS = Object.freeze([
  {
    field: "netNone",
    title: "Block Network Access",
    description: "Passes --net=none to isolate this sandbox from host and internet sockets.",
  },
  {
    field: "noroot",
    title: "Restrict Root Privileges",
    description: "Passes --noroot to remove user namespace root mapping inside the sandbox.",
  },
  {
    field: "capsDropAll",
    title: "Drop All Capabilities",
    description: "Passes --caps.drop=all to strip Linux kernel capabilities from processes.",
  },
  {
    field: "seccomp",
    title: "Enable Seccomp Filter",
    description: "Passes --seccomp to restrict allowed system calls inside the sandbox.",
  },
  {
    field: "proxychainsEnabled",
    title: "Route Through Proxychains",
    description: "Prefixes commands with proxychains4 using the proxy list below.",
  },
]);

const CARD_CLS =
  "csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border";
const ROW_CLS =
  "csg-settings-row py-2.5 px-3.5 w-full bg-transparent flex justify-between gap-4 items-center";
const CARD_STYLE =
  "padding:0;gap:0;display:flex;flex-direction:column;background-color:color-mix(in srgb,var(--agy-theme-card,var(--card,#141418)) 58%,transparent);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:1px solid var(--agy-theme-border,var(--border,rgba(255,255,255,0.07)));border-radius:12px;overflow:hidden;box-sizing:border-box;width:100%;min-width:0;";
const INPUT_CLS =
  "csg-settings-input w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm text-foreground outline-none focus:border-foreground/40";
const INPUT_STYLE =
  "width:100%;min-height:34px;padding:6px 10px;border-radius:8px;border:1px solid var(--agy-theme-border,var(--border,rgba(255,255,255,0.08)));background:color-mix(in srgb,var(--agy-theme-input-bg,var(--sidebar-muted,var(--muted,rgba(255,255,255,0.05)))) 68%,transparent);color:var(--foreground,#ececef);font-size:13px;box-sizing:border-box;outline:none;min-width:0;";
const TEXTAREA_STYLE =
  "width:100%;min-height:72px;padding:8px 10px;border-radius:8px;border:1px solid var(--agy-theme-border,var(--border,rgba(255,255,255,0.08)));background:color-mix(in srgb,var(--agy-theme-input-bg,var(--sidebar-muted,var(--muted,rgba(255,255,255,0.05)))) 68%,transparent);color:var(--foreground,#ececef);font-family:'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:18px;resize:vertical;box-sizing:border-box;outline:none;";
const PILL_BTN_CLS =
  "csg-select-pill agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 text-xs font-medium bg-secondary text-secondary-foreground hover:text-foreground border-none cursor-pointer";
const PRIMARY_BTN_CLS =
  "csg-select-pill agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-3 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer";
const DANGER_BTN_CLS =
  "csg-select-pill agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 text-xs font-medium bg-transparent cursor-pointer";

function ensureFirejailStyles() {
  if (typeof document === "undefined" || !document.head || typeof document.getElementById !== "function") {
    return;
  }
  if (document.getElementById("csg-firejail-ui-style")) {
    return;
  }
  const style = document.createElement("style");
  if (!style) return;
  style.id = "csg-firejail-ui-style";
  style.textContent = `
[data-testid="firejail-manager-panel"] {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
[data-testid="firejail-manager-panel"] .csg-fj-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
[data-testid="firejail-manager-panel"] .csg-fj-section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--foreground, #fff);
  line-height: 20px;
}
[data-testid="firejail-manager-panel"] .csg-fj-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  min-height: 44px;
  box-sizing: border-box;
  border-bottom: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
[data-testid="firejail-manager-panel"] .csg-fj-row:last-child {
  border-bottom: none;
}
[data-testid="firejail-manager-panel"] .csg-fj-field-row {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 6px;
  padding: 12px 14px;
  box-sizing: border-box;
  border-bottom: 1px solid var(--border, rgba(255, 255, 255, 0.08));
}
[data-testid="firejail-manager-panel"] .csg-fj-field-row:last-child {
  border-bottom: none;
}
[data-testid="firejail-manager-panel"] .csg-fj-remote-grid {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) minmax(0, 0.8fr);
  gap: 10px;
  width: 100%;
  min-width: 0;
}
[data-testid="firejail-manager-panel"] .csg-switch {
  width: 44px;
  height: 24px;
  border-radius: 9999px;
  border: none;
  background: var(--sidebar-secondary, rgb(255 255 255 / 0.09));
  position: relative;
  cursor: pointer;
  padding: 0;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  transition: background-color 200ms ease-in-out;
}
[data-testid="firejail-manager-panel"] .csg-switch[aria-checked="true"] {
  background: var(--primary, #d6006c);
}
[data-testid="firejail-manager-panel"] .csg-switch-thumb {
  display: inline-block;
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: #ffffff;
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
  transform: translateX(4px);
  transition: transform 200ms ease-in-out;
}
[data-testid="firejail-manager-panel"] .csg-switch[aria-checked="true"] .csg-switch-thumb {
  transform: translateX(24px);
}
[data-testid="firejail-manager-panel"] .csg-switch:focus-visible {
  outline: 1.5px solid color-mix(in srgb, var(--foreground, #ececef) 26%, transparent);
  outline-offset: 2px;
}
[data-testid="firejail-manager-panel"] .csg-fj-mode-group {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--agy-theme-surface-2, var(--sidebar-secondary, rgb(255 255 255 / 0.09))) 58%, transparent);
  border: 1px solid var(--agy-theme-border, var(--border, rgba(255, 255, 255, 0.08)));
}
[data-testid="firejail-manager-panel"] .csg-fj-mode-btn {
  border: none;
  border-radius: 6px;
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background-color 120ms ease, color 120ms ease, filter 120ms ease;
}
[data-testid="firejail-manager-panel"] .csg-fj-mode-btn:hover:not([aria-pressed="true"]) {
  background: color-mix(in srgb, var(--foreground, #fff) 8%, transparent) !important;
  color: var(--foreground, #fff) !important;
}
[data-testid="firejail-manager-panel"] .csg-fj-mode-btn:focus-visible,
[data-testid="firejail-manager-panel"] .csg-fj-pill:focus-visible {
  outline: 1.5px solid color-mix(in srgb, var(--foreground, #ececef) 26%, transparent);
  outline-offset: 2px;
}
[data-testid="firejail-manager-panel"] input[type="text"],
[data-testid="firejail-manager-panel"] textarea {
  transition: border-color 140ms ease, background-color 140ms ease;
}
[data-testid="firejail-manager-panel"] input[type="text"]:focus-visible,
[data-testid="firejail-manager-panel"] textarea:focus-visible {
  border-color: color-mix(in srgb, var(--foreground, #ececef) 24%, transparent);
  outline: 1px solid color-mix(in srgb, var(--foreground, #ececef) 14%, transparent);
  outline-offset: 0;
}
[data-testid="firejail-manager-panel"] .csg-fj-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border-radius: 6px;
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  box-sizing: border-box;
  border: 1px solid var(--agy-theme-border, var(--border, rgba(255, 255, 255, 0.08)));
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease, filter 120ms ease;
}
[data-testid="firejail-manager-panel"] .csg-fj-pill:hover {
  filter: brightness(1.08);
  border-color: color-mix(in srgb, var(--foreground, #ececef) 18%, transparent);
}
[data-testid="firejail-manager-panel"] [data-testid="firejail-jail-row"] {
  transition: background-color 120ms ease;
}
[data-testid="firejail-manager-panel"] [data-testid="firejail-jail-row"]:hover {
  background: color-mix(in srgb, var(--foreground, #fff) 4%, transparent);
}
@media (max-width: 767px) {
  [data-testid="firejail-manager-panel"] .csg-fj-row {
    flex-wrap: wrap;
    gap: 10px;
    padding: 12px;
  }
  [data-testid="firejail-manager-panel"] .csg-fj-switch-row {
    flex-wrap: nowrap;
  }
  [data-testid="firejail-manager-panel"] .csg-fj-remote-grid {
    grid-template-columns: 1fr;
  }
  [data-testid="firejail-manager-panel"] .csg-fj-pill,
  [data-testid="firejail-manager-panel"] .csg-fj-mode-btn,
  [data-testid="firejail-manager-panel"] button[data-fj-action],
  [data-testid="firejail-manager-panel"] button[data-fj-select],
  [data-testid="firejail-manager-panel"] button[data-fj-edit],
  [data-testid="firejail-manager-panel"] button[data-fj-stop],
  [data-testid="firejail-manager-panel"] button[data-fj-stop-form],
  [data-testid="firejail-manager-panel"] button[data-fj-delete-form],
  [data-testid="firejail-manager-panel"] button[data-fj-new],
  [data-testid="firejail-manager-panel"] button[data-fj-refresh],
  [data-testid="firejail-manager-panel"] button[data-fj-io-open],
  [data-testid="firejail-manager-panel"] button[data-fj-copy-preview],
  [data-testid="firejail-manager-panel"] button[data-testid="firejail-save-btn"] {
    min-height: 44px;
    height: auto;
    padding: 8px 14px;
    font-size: 13px;
  }
  [data-testid="firejail-manager-panel"] .csg-fj-mode-group {
    border-radius: 12px;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
    box-sizing: border-box;
    padding: 4px;
    gap: 4px;
  }
  [data-testid="firejail-manager-panel"] .csg-fj-mode-btn {
    width: 100%;
    border-radius: 8px;
  }
  [data-testid="firejail-manager-panel"] .csg-switch::after {
    content: "";
    position: absolute;
    inset: -10px -4px;
  }
  [data-testid="firejail-manager-panel"] input[type="text"],
  [data-testid="firejail-manager-panel"] textarea {
    min-height: 44px;
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-testid="firejail-manager-panel"] .csg-switch,
  [data-testid="firejail-manager-panel"] .csg-switch-thumb,
  [data-testid="firejail-manager-panel"] .csg-fj-mode-btn,
  [data-testid="firejail-manager-panel"] input[type="text"],
  [data-testid="firejail-manager-panel"] textarea,
  [data-testid="firejail-manager-panel"] .csg-fj-pill,
  [data-testid="firejail-manager-panel"] [data-testid="firejail-jail-row"] {
    transition: none !important;
  }
}
`;
  document.head.appendChild(style);
}

function renderSwitchButton(field, title, checked) {
  const isOn = Boolean(checked);
  const trackBg = isOn
    ? "var(--primary, #d6006c)"
    : "var(--sidebar-secondary, rgb(255 255 255 / 0.09))";
  const thumbTx = isOn ? "translateX(24px)" : "translateX(4px)";
  return (
    `<button type="button" role="switch" aria-checked="${isOn ? "true" : "false"}"` +
    ` aria-label="${escapeHtml(title)}"` +
    ` data-fj-switch="${escapeHtml(field)}" data-fj-field="${escapeHtml(field)}" data-testid="firejail-field-${escapeHtml(field)}"` +
    ` class="csg-switch relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer"` +
    ` style="background:${trackBg};">` +
    `<span class="csg-switch-thumb inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4"` +
    ` style="transform:${thumbTx};"></span>` +
    `</button>`
  );
}

function syncSwitchVisual(btn, checked) {
  if (!btn) return;
  const isOn = Boolean(checked);
  btn.setAttribute("aria-checked", isOn ? "true" : "false");
  if (btn.style) {
    btn.style.background = isOn
      ? "var(--primary, #d6006c)"
      : "var(--sidebar-secondary, rgb(255 255 255 / 0.09))";
  }
  const thumb = typeof btn.querySelector === "function"
    ? btn.querySelector(".csg-switch-thumb")
    : null;
  if (thumb && thumb.style) {
    thumb.style.transform = isOn ? "translateX(24px)" : "translateX(4px)";
  }
}

function blankForm(mode = TARGET_MODES.FIREJAIL_HOST) {
  return {
    name: "",
    privateDir: "~/jails/sandbox",
    profile: "",
    privateTmp: true,
    noprofile: true,
    tab: true,
    nonewprivs: true,
    netNone: true,
    noroot: true,
    capsDropAll: true,
    seccomp: true,
    extraArgs: [],
    proxychainsEnabled: false,
    proxychainsText: "",
    remoteHost: "",
    remoteUser: "",
    remotePort: "",
    targetMode: mode,
  };
}

function jailToForm(jail, fallbackMode = TARGET_MODES.FIREJAIL_HOST) {
  if (!jail || typeof jail !== "object") {
    return blankForm(fallbackMode);
  }
  const pcList = Array.isArray(jail.proxychains)
    ? jail.proxychains
    : (Array.isArray(jail.proxies) ? jail.proxies : []);
  return {
    name: String(jail.name || ""),
    privateDir: String(jail.privateDir || (jail.name ? `~/jails/${jail.name}` : "~/jails/sandbox")),
    profile: String(jail.profile || ""),
    privateTmp: jail.privateTmp === undefined ? true : Boolean(jail.privateTmp),
    privateDev: Boolean(jail.privateDev),
    noprofile: jail.noprofile === undefined ? true : Boolean(jail.noprofile),
    tab: jail.tab === undefined ? true : Boolean(jail.tab),
    nonewprivs: jail.nonewprivs === undefined ? true : Boolean(jail.nonewprivs),
    netNone: jail.net === "none" || jail.netNone === true,
    noroot: jail.noroot === undefined ? true : Boolean(jail.noroot),
    capsDropAll: Boolean(jail.capsDropAll),
    seccomp: Boolean(jail.seccomp),
    extraArgs: Array.isArray(jail.extraArgs)
      ? jail.extraArgs.slice()
      : (Array.isArray(jail.extraFlags) ? jail.extraFlags.slice() : []),
    proxychainsEnabled: Boolean(jail.proxychainsEnabled || jail.proxychains === true || pcList.length > 0),
    proxychainsText: pcList.join("\n"),
    remoteHost: String(jail.remoteHost || ""),
    remoteUser: String(jail.remoteUser || ""),
    remotePort: jail.remotePort ? String(jail.remotePort) : "",
    targetMode: safeNormalizeMode(jail.targetMode || fallbackMode),
  };
}

function formToJailPayload(form, activeMode) {
  const remoteHost = String(form.remoteHost || "").trim();
  const requestedMode = safeNormalizeMode(activeMode || form.targetMode || TARGET_MODES.FIREJAIL_HOST);
  const mode = remoteHost === "" && isRemoteMode(requestedMode)
    ? TARGET_MODES.FIREJAIL_HOST
    : requestedMode;
  const proxychains = normalizeProxyInput(form.proxychainsText);
  const payload = {
    name: String(form.name || "").trim(),
    privateDir: String(form.privateDir || "").trim(),
    privateTmp: form.privateTmp === undefined ? true : Boolean(form.privateTmp),
    privateDev: Boolean(form.privateDev),
    noprofile: form.noprofile === undefined ? true : Boolean(form.noprofile),
    tab: form.tab === undefined ? true : Boolean(form.tab),
    nonewprivs: form.nonewprivs === undefined ? true : Boolean(form.nonewprivs),
    netNone: Boolean(form.netNone),
    net: form.netNone ? "none" : "",
    noroot: Boolean(form.noroot),
    capsDropAll: Boolean(form.capsDropAll),
    seccomp: Boolean(form.seccomp),
    extraArgs: Array.isArray(form.extraArgs) ? form.extraArgs.slice() : [],
    proxychainsEnabled: Boolean(form.proxychainsEnabled && proxychains.length > 0),
    proxychains,
    remoteHost,
    remoteUser: String(form.remoteUser || "").trim(),
    remotePort: form.remotePort ? Number(form.remotePort) : 0,
    targetMode: mode,
  };
  if (String(form.profile || "").trim() !== "") {
    payload.profile = String(form.profile).trim();
  }
  return payload;
}

export const FIREJAIL_SURFACE_ID = 20;

export function shouldUseCustomFirejail() {
  return (
    typeof window !== "undefined" &&
    Boolean(window.CSGVdomApplier?.shouldUseCustom?.("firejail"))
  );
}

export function renderFirejailManagerPanel(container, opts = {}) {
  if (!container) {
    throw new Error("container element is required");
  }
  ensureFirejailStyles();
  const apiBase = normalizeApiBase(opts.apiBase || "");
  const storage = opts.storage;
  const fetchFn = opts.fetchFn;
  const embeddedInSettings = Boolean(opts.embeddedInSettings);
  let destroyed = false;
  let customMountPending = false;
  let customMounted = false;
  let customMountFailed = false;

  const panelState = {
    loading: true,
    source: "local",
    offline: true,
    configPath: "",
    firejailAvailable: false,
    activeMode: safeNormalizeMode(opts.initialMode || TARGET_MODES.HOST),
    activeJail: String(opts.initialJail || ""),
    activeRemoteHost: String(opts.initialRemoteHost || ""),
    jails: [],
    editingName: "",
    form: blankForm(TARGET_MODES.FIREJAIL_HOST),
    previewAction: "run",
    previewCmd: "sh",
    previewShell: "",
    error: "",
    status: "",
    ioOpen: false,
    ioText: "",
  };

  function computeSyncPreview() {
    const payload = formToJailPayload(panelState.form, panelState.activeMode);
    if ((panelState.activeMode === TARGET_MODES.FIREJAIL_HOST || panelState.activeMode === TARGET_MODES.FIREJAIL_REMOTE) && !payload.name) {
      panelState.previewShell = "Enter a jail name to preview the Firejail command.";
      return;
    }
    const local = buildLocalCommandPreview(
      panelState.previewAction,
      panelState.activeMode,
      normalizeJailInput(payload, { targetMode: panelState.activeMode }),
      splitCommandString(panelState.previewCmd || (panelState.previewAction === "shutdown" ? "" : "sh")),
    );
    if (local.ok) {
      panelState.previewShell = local.shell;
    } else {
      panelState.previewShell = `Invalid config: ${local.error}`;
    }
  }

  async function refreshPreviewFromApi() {
    const payload = formToJailPayload(panelState.form, panelState.activeMode);
    if ((panelState.activeMode === TARGET_MODES.FIREJAIL_HOST || panelState.activeMode === TARGET_MODES.FIREJAIL_REMOTE) && !payload.name) {
      return;
    }
    const res = await previewJailCommand(apiBase, {
      ...payload,
      action: panelState.previewAction,
      cmd: panelState.previewCmd,
      targetMode: panelState.activeMode,
      fetchFn,
    });
    if (destroyed) return;
    if (res.ok) {
      panelState.previewShell = res.shell;
      updatePreviewNode();
    } else if (res.error) {
      panelState.previewShell = `Invalid config: ${res.error}`;
      updatePreviewNode();
    }
  }

  function updatePreviewNode() {
    if (typeof container.querySelector !== "function") return;
    const pre = container.querySelector('[data-testid="firejail-command-preview"]');
    if (pre) {
      pre.textContent = panelState.previewShell;
    }
  }

  function syncProxychainsVisibility() {
    if (typeof container.querySelector !== "function") return;
    const wrap = container.querySelector('[data-fj-proxychains-wrap="1"]');
    if (!wrap || !wrap.style) return;
    const text = String(panelState.form.proxychainsText || "").trim();
    const visible = Boolean(panelState.form.proxychainsEnabled || text !== "");
    wrap.style.display = visible ? "flex" : "none";
  }

  function readFormInputs() {
    if (typeof container.querySelector !== "function") return;
    const val = (sel) => {
      const el = container.querySelector(sel);
      return el && el.value !== undefined ? el.value : "";
    };
    const chk = (sel, fallback = false) => {
      const el = container.querySelector(sel);
      if (!el) return Boolean(fallback);
      const role = typeof el.getAttribute === "function" ? el.getAttribute("role") : null;
      const ariaChecked = typeof el.getAttribute === "function" ? el.getAttribute("aria-checked") : null;
      if (role === "switch" || ariaChecked !== null) {
        return ariaChecked === "true";
      }
      return Boolean(el.checked);
    };
    const nameEl = container.querySelector('[data-fj-field="name"]');
    const privateDirEl = container.querySelector('[data-fj-field="privateDir"]');
    const profileEl = container.querySelector('[data-fj-field="profile"]');
    const proxyTextEl = container.querySelector('[data-fj-field="proxychainsText"]');
    const remoteHostEl = container.querySelector('[data-fj-field="remoteHost"]');
    const remoteUserEl = container.querySelector('[data-fj-field="remoteUser"]');
    const remotePortEl = container.querySelector('[data-fj-field="remotePort"]');
    const hasSwitch = Boolean(
      container.querySelector('[data-fj-field="netNone"]') ||
      container.querySelector('[data-fj-field="noroot"]') ||
      container.querySelector('[data-fj-field="capsDropAll"]') ||
      container.querySelector('[data-fj-field="seccomp"]') ||
      container.querySelector('[data-fj-field="proxychainsEnabled"]')
    );
    if (nameEl || hasSwitch) {
      const f = panelState.form;
      panelState.form = {
        ...f,
        name: nameEl ? val('[data-fj-field="name"]') : f.name,
        privateDir: privateDirEl ? val('[data-fj-field="privateDir"]') : f.privateDir,
        profile: profileEl ? val('[data-fj-field="profile"]') : f.profile,
        netNone: chk('[data-fj-field="netNone"]', f.netNone),
        noroot: chk('[data-fj-field="noroot"]', f.noroot),
        capsDropAll: chk('[data-fj-field="capsDropAll"]', f.capsDropAll),
        seccomp: chk('[data-fj-field="seccomp"]', f.seccomp),
        proxychainsEnabled: chk('[data-fj-field="proxychainsEnabled"]', f.proxychainsEnabled),
        proxychainsText: proxyTextEl ? val('[data-fj-field="proxychainsText"]') : f.proxychainsText,
        remoteHost: remoteHostEl ? val('[data-fj-field="remoteHost"]') : f.remoteHost,
        remoteUser: remoteUserEl ? val('[data-fj-field="remoteUser"]') : f.remoteUser,
        remotePort: remotePortEl ? val('[data-fj-field="remotePort"]') : f.remotePort,
      };
    }
    const cmdInput = container.querySelector('[data-fj-field="previewCmd"]');
    if (cmdInput && cmdInput.value !== undefined) {
      panelState.previewCmd = cmdInput.value;
    }
    const ioArea = container.querySelector('[data-fj-field="ioText"]');
    if (ioArea && ioArea.value !== undefined) {
      panelState.ioText = ioArea.value;
    }
  }

  function tryMountCustomSurface() {
    if (
      destroyed ||
      customMounted ||
      customMountPending ||
      customMountFailed ||
      !shouldUseCustomFirejail() ||
      typeof window === "undefined" ||
      typeof window.CSGVdomApplier?.mountSurface !== "function"
    ) {
      return false;
    }
    const surfaceRef = opts.surfaceId ?? FIREJAIL_SURFACE_ID;
    customMountPending = true;
    try {
      Promise.resolve(
        window.CSGVdomApplier.mountSurface(surfaceRef, container, {
          embeddedInSettings,
        }),
      )
        .then((res) => {
          customMountPending = false;
          if (destroyed) return;
          if (res && Number(res.patchLen || 0) > 0) {
            customMounted = true;
            if (typeof container.setAttribute === "function") {
              container.setAttribute("data-ab-mode", "custom");
            }
          } else {
            customMountFailed = true;
            render();
          }
        })
        .catch(() => {
          customMountPending = false;
          if (destroyed) return;
          customMountFailed = true;
          render();
        });
      return true;
    } catch (_) {
      customMountPending = false;
      customMountFailed = true;
      return false;
    }
  }

  function render() {
    if (destroyed) return;
    if (shouldUseCustomFirejail() && !customMountFailed) {
      if (customMounted) return;
      if (tryMountCustomSurface()) return;
    }
    computeSyncPreview();
    const targetMeta = formatExecutionTargetLabel({
      mode: panelState.activeMode,
      jail: panelState.activeJail,
      remoteHost: panelState.activeRemoteHost,
    });
    const sourceBadge = panelState.offline
      ? `<span class="csg-settings-status-pill" style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:500;line-height:16px;white-space:nowrap;background:var(--muted,rgba(255,255,255,0.06));color:var(--muted-foreground,#87888f);">Offline</span>`
      : `<span class="csg-settings-status-pill" data-status="connected" style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:500;line-height:16px;white-space:nowrap;background:var(--secondary,rgba(255,255,255,0.075));color:var(--foreground,#fff);">Live daemon${panelState.firejailAvailable ? " (ready)" : ""}</span>`;

    const modeButtonsHtml = MODE_OPTIONS.map(([mode, label]) => {
      const active = panelState.activeMode === mode;
      const cls = active
        ? "csg-fj-mode-btn agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer"
        : "csg-fj-mode-btn agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 text-xs font-medium bg-transparent text-muted-foreground hover:text-foreground border-none cursor-pointer";
      const bgStyle = active
        ? "background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);border-radius:6px;"
        : "background:transparent;color:var(--muted-foreground,#87888f);border-radius:6px;";
      return `<button type="button" data-fj-mode="${escapeHtml(mode)}" data-testid="firejail-mode-${escapeHtml(mode)}" aria-pressed="${active ? "true" : "false"}" class="${cls}" style="${bgStyle}">${escapeHtml(label)}</button>`;
    }).join("");

    const jailsHtml = panelState.jails.length > 0
      ? panelState.jails.map((j) => {
          const isRemote = Boolean(j.remoteHost) || isRemoteMode(j.targetMode || TARGET_MODES.HOST);
          const isRunning = Boolean(j.running);
          const isSelected = panelState.activeJail === j.name;
          const statusLabel = isRunning ? (j.pid ? `Running (PID ${escapeHtml(j.pid)})` : "Running") : "Stopped";
          const scopeLabel = isRemote ? `SSH: ${escapeHtml(j.remoteHost || "unset")}` : "Local host";
          const activeBadge = isSelected
            ? `<span class="csg-settings-status-pill" data-status="connected" style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:500;line-height:16px;white-space:nowrap;background:var(--secondary,rgba(255,255,255,0.075));color:var(--foreground,#fff);">Active</span>`
            : "";
          const rowBg = isSelected
            ? "background:color-mix(in srgb,var(--secondary,rgba(255,255,255,0.075)) 60%,transparent);"
            : "background:transparent;";
          return (
            `<div data-testid="firejail-jail-row" data-jail-name="${escapeHtml(j.name)}" class="${ROW_CLS} csg-fj-row" style="${rowBg}">` +
            `<div style="min-width:0;flex:1 1 180px;display:flex;flex-direction:column;gap:2px;">` +
            `<div style="display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap;">` +
            `<span class="text-sm font-medium text-foreground" style="overflow-wrap:anywhere;">${escapeHtml(j.name)}</span>` +
            `${activeBadge}` +
            `<span class="csg-settings-status-pill" style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:500;line-height:16px;white-space:nowrap;background:var(--muted,rgba(255,255,255,0.06));color:var(--muted-foreground,#87888f);">${scopeLabel}</span>` +
            `</div>` +
            `<div class="text-xs text-muted-foreground" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">` +
            `<span class="font-mono" style="overflow-wrap:anywhere;">${escapeHtml(j.privateDir || "")}</span>` +
            `<span>${statusLabel}</span>` +
            `</div>` +
            `</div>` +
            `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0;">` +
            `<button type="button" data-fj-select="${escapeHtml(j.name)}" class="${PRIMARY_BTN_CLS} csg-fj-pill" style="background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);border:none;">${isSelected ? "Selected" : "Use"}</button>` +
            `<button type="button" data-fj-edit="${escapeHtml(j.name)}" class="${PILL_BTN_CLS} csg-fj-pill" style="background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;">Edit</button>` +
            `<button type="button" data-fj-stop="${escapeHtml(j.name)}" data-testid="firejail-stop-${escapeHtml(j.name)}" class="${DANGER_BTN_CLS} csg-fj-pill" style="color:var(--error,#de5555);border:1px solid var(--border,rgba(255,255,255,0.08));">Stop</button>` +
            `</div>` +
            `</div>`
          );
        }).join("")
      : `<div class="${ROW_CLS} csg-fj-row"><div class="text-xs text-muted-foreground" style="width:100%;text-align:center;padding:8px 0;">No sandboxes configured yet. Fill in Sandbox Configuration below or import jails.json.</div></div>`;

    const actionBtnCls = (act) =>
      panelState.previewAction === act
        ? "csg-fj-pill agy-button agy-button-xs rounded-md px-2.5 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer"
        : "csg-fj-pill agy-button agy-button-xs rounded-md px-2.5 text-xs font-medium bg-transparent text-muted-foreground hover:text-foreground border-none cursor-pointer";
    const actionBtnStyle = (act) =>
      panelState.previewAction === act
        ? "background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);border:none;height:26px;"
        : "background:transparent;color:var(--muted-foreground,#87888f);border:none;height:26px;";

    const f = panelState.form;
    const showProxychains = Boolean(f.proxychainsEnabled || (f.proxychainsText && f.proxychainsText.trim() !== ""));
    const switchRowsHtml = SWITCH_FLAGS.map((sw) => {
      const checked = Boolean(f[sw.field]);
      return (
        `<div class="${ROW_CLS} csg-fj-row csg-fj-switch-row">` +
        `<div style="min-width:0;flex:1 1 0%;display:flex;flex-direction:column;gap:2px;">` +
        `<span class="text-sm font-medium text-foreground">${escapeHtml(sw.title)}</span>` +
        `<span class="text-xs text-muted-foreground" style="line-height:1.4;">${escapeHtml(sw.description)}</span>` +
        `</div>` +
        `<div class="shrink-0">${renderSwitchButton(sw.field, sw.title, checked)}</div>` +
        `</div>`
      );
    }).join("");

    const canDelete = Boolean(
      panelState.editingName && panelState.jails.some((j) => j.name === panelState.editingName)
    );
    const errorHtml = panelState.error
      ? `<div data-testid="firejail-error" class="rounded-lg px-3 py-2 text-xs break-words" style="border:1px solid color-mix(in srgb,var(--error,#de5555) 45%,transparent);background:color-mix(in srgb,var(--error,#de5555) 12%,transparent);color:var(--error,#de5555);border-radius:10px;">${escapeHtml(panelState.error)}</div>`
      : "";
    const statusHtml = panelState.status
      ? `<div data-testid="firejail-status" class="rounded-lg px-3 py-2 text-xs text-foreground break-words" style="border:1px solid var(--border,rgba(255,255,255,0.08));background:var(--muted,rgba(255,255,255,0.05));border-radius:10px;">${escapeHtml(panelState.status)}</div>`
      : "";
    const ioHtml = panelState.ioOpen
      ? `<div class="${CARD_CLS}" style="${CARD_STYLE}">` +
        `<div class="${ROW_CLS} csg-fj-row">` +
        `<span class="text-sm font-medium text-foreground">jails.json (Fracital/FirejailManager format)</span>` +
        `<button type="button" data-fj-io-close="1" class="${PILL_BTN_CLS} csg-fj-pill" style="background:transparent;color:var(--muted-foreground,#87888f);border:1px solid var(--border,rgba(255,255,255,0.08));">Close</button>` +
        `</div>` +
        `<div class="csg-fj-field-row">` +
        `<textarea data-fj-field="ioText" data-testid="firejail-io-textarea" rows="5" spellcheck="false" class="csg-settings-textarea" style="${TEXTAREA_STYLE}">${escapeHtml(panelState.ioText)}</textarea>` +
        `<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-top:4px;">` +
        `<button type="button" data-fj-io-import="1" data-testid="firejail-import-apply" class="${PRIMARY_BTN_CLS} csg-fj-pill" style="background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);border:none;">Import jails.json</button>` +
        `<button type="button" data-fj-io-copy="1" class="${PILL_BTN_CLS} csg-fj-pill" style="background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;">Copy JSON</button>` +
        `</div>` +
        `</div>` +
        `</div>`
      : "";

    const outerCls = embeddedInSettings
      ? "flex flex-col gap-4 text-foreground w-full min-w-0"
      : "surface-glass flex flex-col gap-4 rounded-xl border border-border bg-card p-4 text-foreground w-full min-w-0";
    const outerStyle = embeddedInSettings
      ? "display:flex;flex-direction:column;gap:16px;width:100%;min-width:0;box-sizing:border-box;"
      : "display:flex;flex-direction:column;gap:16px;width:100%;min-width:0;box-sizing:border-box;border-radius:14px;";

    const isWeb = isBrowserWebRuntime();
    const backToHostBtn = panelState.activeMode !== TARGET_MODES.HOST
      ? `<button type="button" data-fj-mode="host" class="${PILL_BTN_CLS} csg-fj-pill" style="background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;">${isWeb ? "Use Browser" : "Use This Computer"}</button>`
      : `<span class="csg-settings-status-pill" data-status="connected" style="display:inline-flex;align-items:center;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:500;line-height:16px;white-space:nowrap;background:var(--secondary,rgba(255,255,255,0.075));color:var(--foreground,#fff);">${isWeb ? "Browser" : "Local"}</span>`;

    const FJ_SVG = {
      refresh: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"/></svg>',
      upload: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M450-320v-386L324-580l-42-42 198-198 198 198-42 42-126-126v386h-60ZM212.31-140Q182-140 161-161t-21-51.31V-340h60v127.69q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-340h60v127.69Q820-182 799-161t-51.31,21H212.31Z"/></svg>',
      download: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-320 282-518l42-42 126 126v-386h60v386l126-126 42 42-198 198ZM212.31-140Q182-140 161-161t-21-51.31V-340h60v127.69q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-340h60v127.69Q820-182 799-161t-51.31,21H212.31Z"/></svg>',
      plus: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"/></svg>',
      save: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M820-680v467.69Q820-182 799-161t-51.31,21H212.31Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H680l140,140Zm-60,25.38L654.62-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-654.62ZM480-270q45,0 77.5-32.5T590-380q0-45-32.5-77.5T480-490q-45,0-77.5,32.5T370-380q0,45 32.5,77.5T480-270ZM260-580h320v-120H260v120Z"/></svg>',
      stop: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"/></svg>',
      trash: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z"/></svg>',
      copy: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z"/></svg>',
    };

    container.innerHTML =
      `<div data-testid="firejail-manager-panel" class="${outerCls}" style="${outerStyle}">` +
      `${errorHtml}${statusHtml}` +
      `<section style="display:flex;flex-direction:column;min-width:0;">` +
      `<div class="csg-fj-section-head">` +
      `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0;">` +
      `<h3 class="csg-fj-section-title">Execution Mode</h3>` +
      `${sourceBadge}` +
      `</div>` +
      `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">` +
      `<button type="button" data-fj-refresh="1" class="${PILL_BTN_CLS} csg-fj-pill" style="background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;">${FJ_SVG.refresh}<span>Refresh</span></button>` +
      `<button type="button" data-fj-io-open="import" data-testid="firejail-import-btn" class="${PILL_BTN_CLS} csg-fj-pill" style="background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;">${FJ_SVG.upload}<span>Import</span></button>` +
      `<button type="button" data-fj-io-open="export" data-testid="firejail-export-btn" class="${PILL_BTN_CLS} csg-fj-pill" style="background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;">${FJ_SVG.download}<span>Export</span></button>` +
      `</div>` +
      `</div>` +
      `<div class="${CARD_CLS}" style="${CARD_STYLE}">` +
      `<div class="${ROW_CLS} csg-fj-row">` +
      `<div style="min-width:0;flex:1 1 0%;display:flex;flex-direction:column;gap:2px;">` +
      `<span class="text-sm font-medium text-foreground">Active Target</span>` +
      `<span class="text-xs text-muted-foreground" style="overflow-wrap:anywhere;">${escapeHtml(targetMeta.label)}${panelState.activeMode === TARGET_MODES.HOST ? (isWeb ? " (Dusk VFS + WASM browser sandbox)" : " (running directly without a sandbox)") : ""}</span>` +
      `</div>` +
      `<div class="shrink-0">${backToHostBtn}</div>` +
      `</div>` +
      `<div class="${ROW_CLS} csg-fj-row" style="flex-wrap:wrap;gap:10px;">` +
      `<div style="min-width:0;display:flex;flex-direction:column;gap:2px;">` +
      `<span class="text-sm font-medium text-foreground">Target Layer</span>` +
      `<span class="text-xs text-muted-foreground">Choose host, SSH remote, or sandboxed execution.</span>` +
      `</div>` +
      `<div role="group" aria-label="Execution target mode" class="csg-fj-mode-group">${modeButtonsHtml}</div>` +
      `</div>` +
      `</div>` +
      `</section>` +
      `${ioHtml}` +
      `<section style="display:flex;flex-direction:column;min-width:0;">` +
      `<div class="csg-fj-section-head">` +
      `<div style="display:flex;align-items:center;gap:8px;">` +
      `<h3 class="csg-fj-section-title">Sandboxes</h3>` +
      `<span class="csg-settings-status-pill" style="display:inline-flex;align-items:center;padding:1px 7px;border-radius:9999px;font-size:11px;font-weight:500;background:var(--muted,rgba(255,255,255,0.06));color:var(--muted-foreground,#87888f);">${panelState.jails.length}</span>` +
      `</div>` +
      `<button type="button" data-fj-new="1" class="${PILL_BTN_CLS} csg-fj-pill" style="background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;">${FJ_SVG.plus}<span>New Sandbox</span></button>` +
      `</div>` +
      `<div class="${CARD_CLS}" style="${CARD_STYLE}">${jailsHtml}</div>` +
      `</section>` +
      `<section style="display:flex;flex-direction:column;min-width:0;">` +
      `<div class="csg-fj-section-head">` +
      `<h3 class="csg-fj-section-title">Sandbox Configuration</h3>` +
      `<span class="text-xs text-muted-foreground">${panelState.editingName ? `Editing: ${escapeHtml(panelState.editingName)}` : "New Sandbox Profile"}</span>` +
      `</div>` +
      `<form data-fj-form="1" class="${CARD_CLS}" style="${CARD_STYLE}">` +
      `<div class="csg-fj-field-row">` +
      `<label for="csg-fj-input-name" class="text-sm font-medium text-foreground">Sandbox Name</label>` +
      `<input id="csg-fj-input-name" type="text" data-fj-field="name" data-testid="firejail-field-name" value="${escapeHtml(f.name)}" placeholder="dev-sandbox" autocomplete="off" spellcheck="false" class="${INPUT_CLS}" style="${INPUT_STYLE}" />` +
      `</div>` +
      `<div class="csg-fj-field-row">` +
      `<label for="csg-fj-input-privateDir" class="text-sm font-medium text-foreground">Private Directory</label>` +
      `<input id="csg-fj-input-privateDir" type="text" data-fj-field="privateDir" data-testid="firejail-field-privateDir" value="${escapeHtml(f.privateDir)}" placeholder="~/jails/dev-sandbox" autocomplete="off" spellcheck="false" class="${INPUT_CLS}" style="${INPUT_STYLE}" />` +
      `</div>` +
      `<div class="csg-fj-field-row">` +
      `<label for="csg-fj-input-profile" class="text-sm font-medium text-foreground">Profile Path</label>` +
      `<span class="text-xs text-muted-foreground">Leave blank to pass --noprofile.</span>` +
      `<input id="csg-fj-input-profile" type="text" data-fj-field="profile" data-testid="firejail-field-profile" value="${escapeHtml(f.profile)}" placeholder="/etc/firejail/server.profile" autocomplete="off" spellcheck="false" class="${INPUT_CLS}" style="${INPUT_STYLE}" />` +
      `</div>` +
      `${switchRowsHtml}` +
      `<div data-fj-proxychains-wrap="1" class="csg-fj-field-row" style="display:${showProxychains ? "flex" : "none"};flex-direction:column;gap:6px;">` +
      `<label for="csg-fj-input-proxychains" class="text-sm font-medium text-foreground">Proxy List</label>` +
      `<span class="text-xs text-muted-foreground">One entry per line: socks5 127.0.0.1 9050 or http host port.</span>` +
      `<textarea id="csg-fj-input-proxychains" data-fj-field="proxychainsText" data-testid="firejail-field-proxychains" rows="3" placeholder="socks5 127.0.0.1 9050" spellcheck="false" class="csg-settings-textarea" style="${TEXTAREA_STYLE}">${escapeHtml(f.proxychainsText)}</textarea>` +
      `</div>` +
      `<div class="csg-fj-field-row">` +
      `<span class="text-sm font-medium text-foreground">Remote SSH Target</span>` +
      `<span class="text-xs text-muted-foreground">Optional. Set these to run the sandbox over SSH (firejail-remote).</span>` +
      `<div class="csg-fj-remote-grid">` +
      `<label class="text-xs text-muted-foreground" style="display:flex;flex-direction:column;gap:4px;">Remote Host` +
      `<input type="text" data-fj-field="remoteHost" data-testid="firejail-field-remoteHost" value="${escapeHtml(f.remoteHost)}" placeholder="build.example.org" autocomplete="off" spellcheck="false" class="${INPUT_CLS}" style="${INPUT_STYLE}" /></label>` +
      `<label class="text-xs text-muted-foreground" style="display:flex;flex-direction:column;gap:4px;">Remote User` +
      `<input type="text" data-fj-field="remoteUser" data-testid="firejail-field-remoteUser" value="${escapeHtml(f.remoteUser)}" placeholder="ops" autocomplete="off" spellcheck="false" class="${INPUT_CLS}" style="${INPUT_STYLE}" /></label>` +
      `<label class="text-xs text-muted-foreground" style="display:flex;flex-direction:column;gap:4px;">Port` +
      `<input type="text" data-fj-field="remotePort" data-testid="firejail-field-remotePort" value="${escapeHtml(f.remotePort)}" placeholder="22" autocomplete="off" spellcheck="false" class="${INPUT_CLS}" style="${INPUT_STYLE}" /></label>` +
      `</div>` +
      `</div>` +
      `<div class="${ROW_CLS} csg-fj-row" style="justify-content:flex-start;flex-wrap:wrap;gap:8px;">` +
      `<button type="submit" data-testid="firejail-save-btn" class="${PRIMARY_BTN_CLS} csg-fj-pill" style="background:var(--primary,#d6006c);color:var(--primary-foreground,#fff);border:none;">${FJ_SVG.save}<span>Save Profile</span></button>` +
      `<button type="button" data-fj-stop-form="1" data-testid="firejail-stop-btn" class="${DANGER_BTN_CLS} csg-fj-pill" style="color:var(--error,#de5555);border:1px solid var(--border,rgba(255,255,255,0.08));">${FJ_SVG.stop}<span>Stop Sandbox</span></button>` +
      `${canDelete ? `<button type="button" data-fj-delete-form="1" data-testid="firejail-delete-btn" class="${DANGER_BTN_CLS} csg-fj-pill" style="color:var(--error,#de5555);border:1px solid color-mix(in srgb,var(--error,#de5555) 35%,transparent);margin-left:auto;">${FJ_SVG.trash}<span>Delete</span></button>` : ""}` +
      `</div>` +
      `</form>` +
      `</section>` +
      `<section style="display:flex;flex-direction:column;min-width:0;">` +
      `<div class="csg-fj-section-head">` +
      `<h3 class="csg-fj-section-title">Command Preview</h3>` +
      `<div role="group" aria-label="Preview action" style="display:inline-flex;align-items:center;gap:4px;">` +
      `<button type="button" data-fj-action="run" class="${actionBtnCls("run")}" style="${actionBtnStyle("run")}">run</button>` +
      `<button type="button" data-fj-action="join" class="${actionBtnCls("join")}" style="${actionBtnStyle("join")}">join</button>` +
      `<button type="button" data-fj-action="shutdown" class="${actionBtnCls("shutdown")}" style="${actionBtnStyle("shutdown")}">shutdown</button>` +
      `</div>` +
      `</div>` +
      `<div class="${CARD_CLS}" style="${CARD_STYLE}">` +
      `<div class="${ROW_CLS} csg-fj-row" style="flex-wrap:wrap;gap:8px;">` +
      `<label class="text-xs text-muted-foreground" for="csg-fj-preview-cmd" style="flex-shrink:0;">Command</label>` +
      `<input id="csg-fj-preview-cmd" type="text" data-fj-field="previewCmd" aria-label="Command to preview" value="${escapeHtml(panelState.previewCmd)}" placeholder="sh" autocomplete="off" spellcheck="false" class="${INPUT_CLS} font-mono" style="${INPUT_STYLE}flex:1 1 160px;max-width:100%;" />` +
      `<button type="button" data-fj-copy-preview="1" class="${PILL_BTN_CLS} csg-fj-pill" style="background:color-mix(in srgb,var(--sidebar-secondary,rgba(255,255,255,0.09)) 70%,transparent);color:var(--foreground,#fff);border:none;">${FJ_SVG.copy}<span>Copy</span></button>` +
      `</div>` +
      `<div class="csg-fj-field-row">` +
      `<pre data-testid="firejail-command-preview" style="margin:0;overflow-x:auto;white-space:pre-wrap;word-break:break-all;border-radius:8px;border:1px solid var(--border,rgba(255,255,255,0.08));background:var(--background,#070708);padding:10px 12px;font-family:'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;line-height:18px;color:var(--foreground,#fff);">${escapeHtml(panelState.previewShell)}</pre>` +
      `</div>` +
      `</div>` +
      `</section>` +
      `</div>`;

    bindEvents();
  }

  function bindEvents() {
    if (typeof container.querySelectorAll !== "function") return;

    const toggleSwitch = (btn) => {
      const field = btn.getAttribute("data-fj-switch") || btn.getAttribute("data-fj-field") || "";
      if (!field) return;
      const cur = btn.getAttribute("aria-checked") === "true";
      const next = !cur;
      syncSwitchVisual(btn, next);
      panelState.form = { ...panelState.form, [field]: next };
      if (field === "proxychainsEnabled") {
        syncProxychainsVisibility();
      }
      computeSyncPreview();
      updatePreviewNode();
      refreshPreviewFromApi();
    };

    container.querySelectorAll("[data-fj-switch]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
        toggleSwitch(btn);
      });
      btn.addEventListener("keydown", (ev) => {
        if (ev && (ev.key === " " || ev.key === "Spacebar" || ev.key === "Enter")) {
          if (typeof ev.preventDefault === "function") ev.preventDefault();
          toggleSwitch(btn);
        }
      });
    });

    container.querySelectorAll("[data-fj-mode]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        readFormInputs();
        const mode = btn.getAttribute("data-fj-mode") || TARGET_MODES.HOST;
        panelState.error = "";
        panelState.status = "";
        const sel = await selectExecutionTarget(
          apiBase,
          {
            mode,
            jail: mode === TARGET_MODES.HOST || mode === TARGET_MODES.REMOTE
              ? ""
              : (panelState.form.name || panelState.activeJail),
            remoteHost: panelState.form.remoteHost || panelState.activeRemoteHost,
            remoteUser: panelState.form.remoteUser,
            remotePort: panelState.form.remotePort,
          },
          { storage, fetchFn },
        );
        if (!sel.ok) {
          panelState.error = sel.error || "Failed to switch target mode";
        } else {
          panelState.activeMode = sel.mode;
          panelState.activeJail = sel.jail;
          panelState.activeRemoteHost = sel.remoteHost;
          panelState.status = `Target set: ${sel.label}`;
          if (typeof opts.onTargetChanged === "function") {
            opts.onTargetChanged(sel);
          }
        }
        render();
        refreshPreviewFromApi();
      });
    });

    container.querySelectorAll("[data-fj-select]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const name = btn.getAttribute("data-fj-select") || "";
        const jail = panelState.jails.find((j) => j.name === name);
        if (!jail) return;
        const mode = isRemoteMode(jail.targetMode || TARGET_MODES.HOST) || jail.remoteHost
          ? TARGET_MODES.FIREJAIL_REMOTE
          : TARGET_MODES.FIREJAIL_HOST;
        panelState.error = "";
        const sel = await selectExecutionTarget(
          apiBase,
          {
            mode,
            jail: jail.name,
            remoteHost: jail.remoteHost || "",
            remoteUser: jail.remoteUser || "",
            remotePort: jail.remotePort || 0,
          },
          { storage, fetchFn },
        );
        if (!sel.ok) {
          panelState.error = sel.error || "Failed to select jail";
        } else {
          panelState.activeMode = sel.mode;
          panelState.activeJail = sel.jail;
          panelState.activeRemoteHost = sel.remoteHost;
          panelState.editingName = jail.name;
          panelState.form = jailToForm(jail, mode);
          panelState.status = `Active target: ${sel.label}`;
          if (typeof opts.onTargetChanged === "function") {
            opts.onTargetChanged(sel);
          }
        }
        render();
        refreshPreviewFromApi();
      });
    });

    container.querySelectorAll("[data-fj-edit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const name = btn.getAttribute("data-fj-edit") || "";
        const jail = panelState.jails.find((j) => j.name === name);
        if (!jail) return;
        panelState.editingName = jail.name;
        panelState.form = jailToForm(jail, panelState.activeMode);
        panelState.error = "";
        panelState.status = "";
        render();
        refreshPreviewFromApi();
      });
    });

    const handleStop = async (jailName, overrides = {}) => {
      panelState.error = "";
      const res = await stopJailSandbox(apiBase, {
        jail: jailName,
        targetMode: overrides.targetMode || panelState.activeMode,
        remoteHost: overrides.remoteHost || "",
        remoteUser: overrides.remoteUser || "",
        remotePort: overrides.remotePort || 0,
        fetchFn,
      });
      if (res.ok) {
        panelState.status = `Stopped ${jailName} (exit ${res.exitCode})`;
        await refresh();
      } else {
        panelState.error = res.error || `Failed to stop ${jailName}`;
        if (res.shell) {
          panelState.previewShell = res.shell;
        }
        render();
      }
    };

    container.querySelectorAll("[data-fj-stop]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const name = btn.getAttribute("data-fj-stop") || "";
        const jail = panelState.jails.find((j) => j.name === name);
        const mode = jail && (isRemoteMode(jail.targetMode || TARGET_MODES.HOST) || jail.remoteHost)
          ? TARGET_MODES.FIREJAIL_REMOTE
          : TARGET_MODES.FIREJAIL_HOST;
        await handleStop(name, {
          targetMode: mode,
          remoteHost: jail ? jail.remoteHost || "" : "",
          remoteUser: jail ? jail.remoteUser || "" : "",
          remotePort: jail ? jail.remotePort || 0 : 0,
        });
      });
    });

    container.querySelector('[data-fj-stop-form="1"]')?.addEventListener("click", async () => {
      readFormInputs();
      const payload = formToJailPayload(panelState.form, panelState.activeMode);
      const stopMode = isRemoteMode(panelState.activeMode) || payload.remoteHost
        ? TARGET_MODES.FIREJAIL_REMOTE
        : TARGET_MODES.FIREJAIL_HOST;
      await handleStop(payload.name, {
        targetMode: stopMode,
        remoteHost: payload.remoteHost,
        remoteUser: payload.remoteUser,
        remotePort: payload.remotePort,
      });
    });

    container.querySelector('[data-fj-delete-form="1"]')?.addEventListener("click", async () => {
      const targetName = panelState.editingName;
      if (!targetName) return;
      panelState.error = "";
      if (!panelState.offline) {
        panelState.error = "Daemon does not expose profile deletion yet. Use Export/Import jails.json to remove a saved profile.";
        render();
        return;
      }
      const nextJails = panelState.jails.filter((j) => j.name !== targetName);
      saveLocalProfiles(nextJails, storage);
      panelState.jails = nextJails;
      panelState.editingName = "";
      panelState.form = blankForm(
        isFirejailMode(panelState.activeMode) ? panelState.activeMode : TARGET_MODES.FIREJAIL_HOST,
      );
      if (panelState.activeJail === targetName) {
        const fallbackMode = panelState.activeRemoteHost ? TARGET_MODES.REMOTE : TARGET_MODES.HOST;
        const sel = await selectExecutionTarget(
          apiBase,
          { mode: fallbackMode, jail: "", remoteHost: panelState.activeRemoteHost },
          { storage, fetchFn },
        );
        if (sel.ok) {
          panelState.activeMode = sel.mode;
          panelState.activeJail = sel.jail;
          if (typeof opts.onTargetChanged === "function") {
            opts.onTargetChanged(sel);
          }
        }
      }
      panelState.status = `Removed ${targetName} from local store`;
      render();
    });

    container.querySelector('[data-fj-new="1"]')?.addEventListener("click", () => {
      panelState.editingName = "";
      panelState.form = blankForm(
        isFirejailMode(panelState.activeMode) ? panelState.activeMode : TARGET_MODES.FIREJAIL_HOST,
      );
      panelState.error = "";
      panelState.status = "";
      render();
    });

    container.querySelector('[data-fj-refresh="1"]')?.addEventListener("click", () => {
      refresh();
    });

    container.querySelector('[data-fj-form="1"]')?.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      readFormInputs();
      panelState.error = "";
      panelState.status = "";
      const payload = formToJailPayload(panelState.form, panelState.activeMode);
      const res = await saveJailProfile(apiBase, payload, { storage, fetchFn });
      if (!res.ok) {
        panelState.error = res.error || "Failed to save jail profile";
        render();
        return;
      }
      panelState.editingName = payload.name;
      panelState.status = `Saved jail ${payload.name} (${res.source})`;
      if (Array.isArray(res.jails)) {
        panelState.jails = res.jails;
        panelState.source = res.source;
        panelState.offline = Boolean(res.offline);
        render();
        refreshPreviewFromApi();
      } else {
        await refresh();
      }
    });

    container.querySelectorAll("[data-fj-field]").forEach((el) => {
      if (typeof el.getAttribute === "function" && el.getAttribute("role") === "switch") {
        return;
      }
      const handler = () => {
        readFormInputs();
        if (typeof el.getAttribute === "function" && el.getAttribute("data-fj-field") === "proxychainsText") {
          syncProxychainsVisibility();
        }
        computeSyncPreview();
        updatePreviewNode();
      };
      el.addEventListener("input", handler);
      el.addEventListener("change", handler);
    });

    container.querySelectorAll("[data-fj-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        readFormInputs();
        panelState.previewAction = btn.getAttribute("data-fj-action") || "run";
        render();
        refreshPreviewFromApi();
      });
    });

    container.querySelector('[data-fj-copy-preview="1"]')?.addEventListener("click", () => {
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(panelState.previewShell).catch(() => {});
      }
      panelState.status = "Command copied";
      render();
    });

    container.querySelectorAll("[data-fj-io-open]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const kind = btn.getAttribute("data-fj-io-open");
        panelState.ioOpen = true;
        panelState.error = "";
        if (kind === "export") {
          try {
            panelState.ioText = exportJailsJson(panelState.jails);
            panelState.status = `Exported ${panelState.jails.length} jail profile(s)`;
          } catch (err) {
            panelState.error = err.message;
          }
        } else {
          panelState.ioText = "";
        }
        render();
      });
    });

    container.querySelector('[data-fj-io-close="1"]')?.addEventListener("click", () => {
      panelState.ioOpen = false;
      render();
    });

    container.querySelector('[data-fj-io-copy="1"]')?.addEventListener("click", () => {
      readFormInputs();
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(panelState.ioText).catch(() => {});
      }
      panelState.status = "jails.json copied";
      render();
    });

    container.querySelector('[data-fj-io-import="1"]')?.addEventListener("click", async () => {
      readFormInputs();
      panelState.error = "";
      try {
        const parsed = importJailsJson(panelState.ioText);
        if (panelState.offline) {
          saveLocalProfiles(parsed, storage);
          panelState.jails = parsed.map((j) => ({ ...j, running: false, pid: 0 }));
          panelState.status = `Imported ${parsed.length} jail profile(s) into local store`;
          panelState.ioOpen = false;
          render();
          return;
        }
        for (const item of parsed) {
          const res = await saveJailProfile(apiBase, item, { storage, fetchFn });
          if (!res.ok) {
            panelState.error = res.error || `Failed importing ${item.name}`;
            render();
            return;
          }
        }
        panelState.status = `Imported ${parsed.length} jail profile(s)`;
        panelState.ioOpen = false;
        await refresh();
      } catch (err) {
        panelState.error = err.message || "Invalid jails.json";
        render();
      }
    });
  }

  async function refresh() {
    panelState.loading = true;
    const data = await fetchJailsState(apiBase, { storage, fetchFn });
    if (destroyed) return data;
    panelState.loading = false;
    panelState.source = data.source;
    panelState.offline = Boolean(data.offline);
    panelState.configPath = data.configPath;
    panelState.firejailAvailable = Boolean(data.firejailAvailable);
    panelState.activeMode = data.activeMode;
    panelState.activeJail = data.activeJail;
    panelState.activeRemoteHost = data.activeRemoteHost;
    panelState.jails = data.jails;
    if (!panelState.editingName && panelState.activeJail) {
      const found = panelState.jails.find((j) => j.name === panelState.activeJail);
      if (found) {
        panelState.editingName = found.name;
        panelState.form = jailToForm(found, panelState.activeMode);
      }
    }
    render();
    refreshPreviewFromApi();
    return data;
  }

  render();
  refresh();

  return {
    refresh,
    destroy() {
      destroyed = true;
    },
    getState: () => ({
      ...panelState,
      jails: panelState.jails.slice(),
      form: { ...panelState.form },
    }),
    openImport() {
      panelState.ioOpen = true;
      panelState.ioText = "";
      render();
    },
    exportJson() {
      return exportJailsJson(panelState.jails);
    },
  };
}

if (typeof window !== "undefined") {
  window.CSGFirejailLayer = Object.freeze({
    TARGET_MODES,
    FIREJAIL_PROFILES_STORAGE_KEY,
    FIREJAIL_SELECTION_STORAGE_KEY,
    FIREJAIL_SURFACE_ID,
    normalizeTargetMode,
    isFirejailMode,
    isRemoteMode,
    validateJailName,
    validatePath,
    validateSshHost,
    validateSshUser,
    validateSshPort,
    validateProxyLine,
    validateExtraFlag,
    validateJailConfig,
    createDefaultJail,
    getCandidateJailsPaths,
    importJailsJson,
    exportJailsJson,
    renderProxychainsConf,
    buildFirejailArgs,
    buildHostArgv,
    buildRemoteArgv,
    buildJoinArgv,
    buildShutdownArgv,
    buildListArgv,
    buildCommandArgv,
    buildFirejailArgv: buildCommandArgv,
    formatShellCommand,
    parseFirejailList,
    isJailRunning,
    createFirejailProfileStore,
    formatExecutionTargetLabel,
    fetchJailsState,
    selectExecutionTarget,
    saveJailProfile,
    stopJailSandbox,
    previewJailCommand,
    shouldUseCustomFirejail,
    renderFirejailManagerPanel,
  });
}
