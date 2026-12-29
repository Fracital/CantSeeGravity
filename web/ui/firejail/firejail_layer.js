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

export function validateExtraFlag(flag) {
  if (typeof flag !== "string" || flag.length === 0 || flag.length >= 256) {
    return false;
  }
  return !CONTROL_CHAR_RE.test(flag) && !SHELL_META_RE.test(flag);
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
    args.push(...jail.extraArgs);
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
  if (isProxyActive(jail, proxychainsConf)) {
    if (!validatePath(proxychainsConf)) {
      throw new Error(`Invalid proxychainsConf: ${proxychainsConf}`);
    }
    // firejail strips host-side LD_PRELOAD, so proxychains4 prefixes the inner command.
    argv.push("proxychains4", "-f", proxychainsConf);
  }
  if (Array.isArray(cmdArgv)) {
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
  if (typeof apiBase !== "string") {
    return "";
  }
  return apiBase.trim().replace(/\/+$/, "");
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
    label: "This Computer",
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
    noprofile: base.noprofile === undefined ? true : Boolean(base.noprofile),
    tab: base.tab === undefined ? true : Boolean(base.tab),
    nonewprivs: base.nonewprivs === undefined ? true : Boolean(base.nonewprivs),
    noroot: base.noroot === undefined ? true : Boolean(base.noroot),
    capsDropAll: Boolean(base.capsDropAll),
    seccomp: Boolean(base.seccomp),
    extraArgs: Array.isArray(base.extraArgs) ? base.extraArgs.map(String) : [],
    proxychainsEnabled: base.proxychainsEnabled === true || (base.proxychainsEnabled === undefined && proxychains.length > 0),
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
    const activeMode = safeNormalizeMode(data.activeMode || TARGET_MODES.HOST);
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
  const res = await fetchJsonSafe(
    `${base}/api/firejail/save`,
    {
      method: "POST",
      body: JSON.stringify(normalized),
    },
    opts.fetchFn,
  );
  if (res.ok && res.data && res.data.ok !== false) {
    return {
      ok: true,
      source: "daemon",
      offline: false,
      jail: res.data.jail || normalized,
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
        netNone: cfg.net === "none",
        noroot: Boolean(cfg.noroot),
        capsDropAll: Boolean(cfg.capsDropAll),
        seccomp: Boolean(cfg.seccomp),
        proxychains: cfg.proxychains || [],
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
  const pcList = Array.isArray(jail.proxychains) ? jail.proxychains : [];
  return {
    name: String(jail.name || ""),
    privateDir: String(jail.privateDir || (jail.name ? `~/jails/${jail.name}` : "~/jails/sandbox")),
    profile: String(jail.profile || ""),
    privateTmp: jail.privateTmp === undefined ? true : Boolean(jail.privateTmp),
    noprofile: jail.noprofile === undefined ? true : Boolean(jail.noprofile),
    tab: jail.tab === undefined ? true : Boolean(jail.tab),
    nonewprivs: jail.nonewprivs === undefined ? true : Boolean(jail.nonewprivs),
    netNone: jail.net === "none" || jail.netNone === true,
    noroot: jail.noroot === undefined ? true : Boolean(jail.noroot),
    capsDropAll: Boolean(jail.capsDropAll),
    seccomp: Boolean(jail.seccomp),
    extraArgs: Array.isArray(jail.extraArgs) ? jail.extraArgs.slice() : [],
    proxychainsEnabled: Boolean(jail.proxychainsEnabled || pcList.length > 0),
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

export function renderFirejailManagerPanel(container, opts = {}) {
  if (!container) {
    throw new Error("container element is required");
  }
  const apiBase = normalizeApiBase(opts.apiBase || "");
  const storage = opts.storage;
  const fetchFn = opts.fetchFn;
  let destroyed = false;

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

  function readFormInputs() {
    if (typeof container.querySelector !== "function") return;
    const val = (sel) => {
      const el = container.querySelector(sel);
      return el ? el.value : "";
    };
    const chk = (sel) => {
      const el = container.querySelector(sel);
      return Boolean(el && el.checked);
    };
    if (container.querySelector('[data-fj-field="name"]')) {
      panelState.form = {
        ...panelState.form,
        name: val('[data-fj-field="name"]'),
        privateDir: val('[data-fj-field="privateDir"]'),
        profile: val('[data-fj-field="profile"]'),
        netNone: chk('[data-fj-field="netNone"]'),
        noroot: chk('[data-fj-field="noroot"]'),
        capsDropAll: chk('[data-fj-field="capsDropAll"]'),
        seccomp: chk('[data-fj-field="seccomp"]'),
        proxychainsEnabled: chk('[data-fj-field="proxychainsEnabled"]'),
        proxychainsText: val('[data-fj-field="proxychainsText"]'),
        remoteHost: val('[data-fj-field="remoteHost"]'),
        remoteUser: val('[data-fj-field="remoteUser"]'),
        remotePort: val('[data-fj-field="remotePort"]'),
      };
    }
    const cmdInput = container.querySelector('[data-fj-field="previewCmd"]');
    if (cmdInput) {
      panelState.previewCmd = cmdInput.value;
    }
    const ioArea = container.querySelector('[data-fj-field="ioText"]');
    if (ioArea) {
      panelState.ioText = ioArea.value;
    }
  }

  function render() {
    if (destroyed) return;
    computeSyncPreview();
    const sourceBadge = panelState.offline
      ? `<span class="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-xs text-muted-foreground">Offline local store</span>`
      : `<span class="inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-xs text-emerald-400">Live daemon${panelState.firejailAvailable ? " (firejail ready)" : ""}</span>`;

    const modeButtonsHtml = MODE_OPTIONS.map(([mode, label]) => {
      const active = panelState.activeMode === mode;
      const cls = active
        ? "agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 h-7 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer"
        : "agy-button agy-button-sm inline-flex items-center justify-center rounded-md px-2.5 h-7 text-xs font-medium bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary border-none cursor-pointer";
      return `<button type="button" data-fj-mode="${escapeHtml(mode)}" data-testid="firejail-mode-${escapeHtml(mode)}" aria-pressed="${active ? "true" : "false"}" class="${cls}">${escapeHtml(label)}</button>`;
    }).join("");

    const jailsHtml = panelState.jails.length > 0
      ? panelState.jails.map((j) => {
          const isRemote = Boolean(j.remoteHost) || isRemoteMode(j.targetMode || TARGET_MODES.HOST);
          const isRunning = Boolean(j.running);
          const isSelected = panelState.activeJail === j.name;
          const dotCls = isRunning ? "bg-emerald-500" : "bg-muted-foreground/40";
          const statusLabel = isRunning ? (j.pid ? `Running (PID ${escapeHtml(j.pid)})` : "Running") : "Stopped";
          const scopeLabel = isRemote ? `Remote: ${escapeHtml(j.remoteHost || "unset")}` : "Host";
          return (
            `<div data-testid="firejail-jail-row" data-jail-name="${escapeHtml(j.name)}" class="flex flex-col gap-1.5 rounded-lg border border-border ${isSelected ? "bg-secondary" : "bg-background/60"} p-2">` +
            `<div class="flex items-center justify-between gap-2 min-w-0">` +
            `<div class="flex items-center gap-2 min-w-0">` +
            `<span class="inline-block h-2 w-2 shrink-0 rounded-full ${dotCls}" title="${statusLabel}"></span>` +
            `<span class="truncate text-sm font-medium text-foreground">${escapeHtml(j.name)}</span>` +
            `</div>` +
            `<span class="shrink-0 rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground">${scopeLabel}</span>` +
            `</div>` +
            `<div class="flex items-center justify-between gap-2 text-xs text-muted-foreground">` +
            `<span class="truncate font-mono">${escapeHtml(j.privateDir || "")}</span>` +
            `<span class="shrink-0">${statusLabel}</span>` +
            `</div>` +
            `<div class="flex flex-wrap items-center gap-1.5 pt-1">` +
            `<button type="button" data-fj-select="${escapeHtml(j.name)}" class="agy-button agy-button-xs inline-flex items-center justify-center rounded-md px-2 h-6 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer">Use</button>` +
            `<button type="button" data-fj-edit="${escapeHtml(j.name)}" class="agy-button agy-button-xs inline-flex items-center justify-center rounded-md px-2 h-6 text-xs font-medium bg-secondary text-secondary-foreground hover:text-foreground border-none cursor-pointer">Edit</button>` +
            `<button type="button" data-fj-stop="${escapeHtml(j.name)}" data-testid="firejail-stop-${escapeHtml(j.name)}" class="agy-button agy-button-xs inline-flex items-center justify-center rounded-md px-2 h-6 text-xs font-medium bg-transparent text-red-500 hover:bg-secondary border border-border cursor-pointer">Stop</button>` +
            `</div>` +
            `</div>`
          );
        }).join("")
      : `<div class="rounded-lg border border-border bg-background/40 px-3 py-4 text-xs text-muted-foreground text-center">No jails configured yet. Add one on the right or import jails.json.</div>`;

    const actionBtnCls = (act) =>
      panelState.previewAction === act
        ? "agy-button agy-button-xs rounded-md px-2 h-6 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer"
        : "agy-button agy-button-xs rounded-md px-2 h-6 text-xs font-medium bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary border-none cursor-pointer";

    const f = panelState.form;
    const errorHtml = panelState.error
      ? `<div data-testid="firejail-error" class="rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-400 break-words">${escapeHtml(panelState.error)}</div>`
      : "";
    const statusHtml = panelState.status
      ? `<div data-testid="firejail-status" class="rounded-lg border border-border bg-secondary px-2.5 py-1.5 text-xs text-foreground break-words">${escapeHtml(panelState.status)}</div>`
      : "";
    const ioHtml = panelState.ioOpen
      ? `<div class="flex flex-col gap-2 rounded-lg border border-border bg-background/60 p-2.5">` +
        `<div class="flex items-center justify-between gap-2">` +
        `<span class="text-xs font-medium text-foreground">jails.json (Fracital/FirejailManager format)</span>` +
        `<button type="button" data-fj-io-close="1" class="text-xs text-muted-foreground hover:text-foreground cursor-pointer bg-transparent border-none">Close</button>` +
        `</div>` +
        `<textarea data-fj-field="ioText" data-testid="firejail-io-textarea" rows="5" spellcheck="false" class="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs font-mono text-foreground outline-none focus:border-foreground/40">${escapeHtml(panelState.ioText)}</textarea>` +
        `<div class="flex flex-wrap items-center gap-2">` +
        `<button type="button" data-fj-io-import="1" data-testid="firejail-import-apply" class="agy-button agy-button-xs rounded-md px-2.5 h-7 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer">Import jails.json</button>` +
        `<button type="button" data-fj-io-copy="1" class="agy-button agy-button-xs rounded-md px-2.5 h-7 text-xs font-medium bg-secondary text-secondary-foreground hover:text-foreground border-none cursor-pointer">Copy JSON</button>` +
        `</div>` +
        `</div>`
      : "";

    container.innerHTML =
      `<div data-testid="firejail-manager-panel" class="surface-glass flex flex-col gap-3 rounded-xl border border-border bg-card p-3 text-foreground">` +
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div class="flex items-center gap-2 min-w-0">` +
      `<span class="text-sm font-medium text-foreground">Execution Mode</span>` +
      `${sourceBadge}` +
      `</div>` +
      `<div class="flex items-center gap-1.5">` +
      `<button type="button" data-fj-refresh="1" class="agy-button agy-button-xs rounded-md px-2 h-6 text-xs font-medium bg-secondary text-secondary-foreground hover:text-foreground border-none cursor-pointer">Refresh</button>` +
      `<button type="button" data-fj-io-open="import" data-testid="firejail-import-btn" class="agy-button agy-button-xs rounded-md px-2 h-6 text-xs font-medium bg-secondary text-secondary-foreground hover:text-foreground border-none cursor-pointer">Import</button>` +
      `<button type="button" data-fj-io-open="export" data-testid="firejail-export-btn" class="agy-button agy-button-xs rounded-md px-2 h-6 text-xs font-medium bg-secondary text-secondary-foreground hover:text-foreground border-none cursor-pointer">Export</button>` +
      `</div>` +
      `</div>` +
      `<div role="group" aria-label="Execution target mode" class="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-background/60 p-1">${modeButtonsHtml}</div>` +
      `${errorHtml}${statusHtml}${ioHtml}` +
      `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">` +
      `<div class="flex flex-col gap-2 min-w-0">` +
      `<div class="flex items-center justify-between gap-2">` +
      `<span class="text-xs font-medium text-muted-foreground">Configured Jails (${panelState.jails.length})</span>` +
      `<button type="button" data-fj-new="1" class="agy-button agy-button-xs rounded-md px-2 h-6 text-xs font-medium bg-secondary text-secondary-foreground hover:text-foreground border-none cursor-pointer">+ New</button>` +
      `</div>` +
      `<div class="flex flex-col gap-2 max-h-64 overflow-y-auto pr-0.5">${jailsHtml}</div>` +
      `</div>` +
      `<form data-fj-form="1" class="flex flex-col gap-2 min-w-0 rounded-lg border border-border bg-background/40 p-2.5">` +
      `<div class="text-xs font-medium text-muted-foreground">${panelState.editingName ? `Edit Jail: ${escapeHtml(panelState.editingName)}` : "Add / Edit Jail Profile"}</div>` +
      `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">` +
      `<label class="flex flex-col gap-1 text-xs text-muted-foreground">Name` +
      `<input type="text" data-fj-field="name" data-testid="firejail-field-name" value="${escapeHtml(f.name)}" placeholder="dev-sandbox" autocomplete="off" spellcheck="false" class="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-foreground/40" /></label>` +
      `<label class="flex flex-col gap-1 text-xs text-muted-foreground">Private Dir` +
      `<input type="text" data-fj-field="privateDir" data-testid="firejail-field-privateDir" value="${escapeHtml(f.privateDir)}" placeholder="~/jails/dev-sandbox" autocomplete="off" spellcheck="false" class="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-foreground/40" /></label>` +
      `</div>` +
      `<label class="flex flex-col gap-1 text-xs text-muted-foreground">Profile Path (blank uses --noprofile)` +
      `<input type="text" data-fj-field="profile" data-testid="firejail-field-profile" value="${escapeHtml(f.profile)}" placeholder="/etc/firejail/server.profile" autocomplete="off" spellcheck="false" class="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-foreground/40" /></label>` +
      `<div class="grid grid-cols-2 gap-1.5 text-xs text-foreground">` +
      `<label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-fj-field="netNone" data-testid="firejail-field-netNone"${f.netNone ? " checked" : ""} /><span>netNone</span></label>` +
      `<label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-fj-field="noroot" data-testid="firejail-field-noroot"${f.noroot ? " checked" : ""} /><span>noroot</span></label>` +
      `<label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-fj-field="capsDropAll" data-testid="firejail-field-capsDropAll"${f.capsDropAll ? " checked" : ""} /><span>capsDropAll</span></label>` +
      `<label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" data-fj-field="seccomp" data-testid="firejail-field-seccomp"${f.seccomp ? " checked" : ""} /><span>seccomp</span></label>` +
      `</div>` +
      `<div class="flex flex-col gap-1">` +
      `<label class="inline-flex items-center gap-1.5 text-xs text-foreground cursor-pointer"><input type="checkbox" data-fj-field="proxychainsEnabled" data-testid="firejail-field-proxychainsEnabled"${f.proxychainsEnabled ? " checked" : ""} /><span>proxychains</span></label>` +
      `<textarea data-fj-field="proxychainsText" data-testid="firejail-field-proxychains" rows="2" placeholder="socks5 127.0.0.1 9050" spellcheck="false" class="w-full rounded-md border border-border bg-background px-2 py-1 text-xs font-mono text-foreground outline-none focus:border-foreground/40">${escapeHtml(f.proxychainsText)}</textarea>` +
      `</div>` +
      `<div class="grid grid-cols-1 sm:grid-cols-3 gap-2">` +
      `<label class="flex flex-col gap-1 text-xs text-muted-foreground">Remote Host` +
      `<input type="text" data-fj-field="remoteHost" data-testid="firejail-field-remoteHost" value="${escapeHtml(f.remoteHost)}" placeholder="build.example.org" autocomplete="off" spellcheck="false" class="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-foreground/40" /></label>` +
      `<label class="flex flex-col gap-1 text-xs text-muted-foreground">Remote User` +
      `<input type="text" data-fj-field="remoteUser" data-testid="firejail-field-remoteUser" value="${escapeHtml(f.remoteUser)}" placeholder="ops" autocomplete="off" spellcheck="false" class="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-foreground/40" /></label>` +
      `<label class="flex flex-col gap-1 text-xs text-muted-foreground">Remote Port` +
      `<input type="text" data-fj-field="remotePort" data-testid="firejail-field-remotePort" value="${escapeHtml(f.remotePort)}" placeholder="22" autocomplete="off" spellcheck="false" class="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none focus:border-foreground/40" /></label>` +
      `</div>` +
      `<div class="flex flex-wrap items-center gap-2 pt-1">` +
      `<button type="submit" data-testid="firejail-save-btn" class="agy-button agy-button-sm rounded-md px-2.5 h-7 text-xs font-medium bg-primary text-primary-foreground border-none cursor-pointer">Save Profile</button>` +
      `<button type="button" data-fj-stop-form="1" data-testid="firejail-stop-btn" class="agy-button agy-button-sm rounded-md px-2.5 h-7 text-xs font-medium bg-transparent text-red-500 hover:bg-secondary border border-border cursor-pointer">Stop Sandbox</button>` +
      `</div>` +
      `</form>` +
      `</div>` +
      `<div class="flex flex-col gap-2 rounded-lg border border-border bg-background/60 p-2.5">` +
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
      `<div class="flex items-center gap-1">` +
      `<span class="text-xs font-medium text-muted-foreground pr-1">Command Preview</span>` +
      `<button type="button" data-fj-action="run" class="${actionBtnCls("run")}">run</button>` +
      `<button type="button" data-fj-action="join" class="${actionBtnCls("join")}">join</button>` +
      `<button type="button" data-fj-action="shutdown" class="${actionBtnCls("shutdown")}">shutdown</button>` +
      `</div>` +
      `<div class="flex items-center gap-1.5">` +
      `<input type="text" data-fj-field="previewCmd" value="${escapeHtml(panelState.previewCmd)}" placeholder="sh" autocomplete="off" spellcheck="false" class="w-28 rounded-md border border-border bg-background px-2 py-0.5 text-xs font-mono text-foreground outline-none focus:border-foreground/40" />` +
      `<button type="button" data-fj-copy-preview="1" class="agy-button agy-button-xs rounded-md px-2 h-6 text-xs font-medium bg-secondary text-secondary-foreground hover:text-foreground border-none cursor-pointer">Copy</button>` +
      `</div>` +
      `</div>` +
      `<pre data-testid="firejail-command-preview" class="m-0 overflow-x-auto whitespace-pre-wrap break-all rounded-md border border-border bg-background px-2.5 py-2 text-xs font-mono text-foreground">${escapeHtml(panelState.previewShell)}</pre>` +
      `</div>` +
      `</div>`;

    bindEvents();
  }

  function bindEvents() {
    if (typeof container.querySelectorAll !== "function") return;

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
            jail: panelState.form.name || panelState.activeJail,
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
      const handler = () => {
        readFormInputs();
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
    renderFirejailManagerPanel,
  });
}
