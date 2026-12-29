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
