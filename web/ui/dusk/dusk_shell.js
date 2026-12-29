/*
 * Interactive POSIX-like Shell, Completion, and Terminal PTY Port for Darkmatter.
 * Ported from vibeOS src/desktop/jsTerm.ts, src/dom/shellCompletion.ts,
 * and src/dom/terminalPty.ts (zero eval, zero innerHTML, zero external deps).
 */

import { HOME, normalizePath, resolveGuestPath } from "./guest_vfs.js";
import { GIT_SUBCOMMANDS } from "./dusk_git.js";

export const SHELL_BUILTINS = Object.freeze([
  "ls",
  "cd",
  "pwd",
  "cat",
  "head",
  "tail",
  "echo",
  "grep",
  "find",
  "mkdir",
  "rm",
  "rmdir",
  "cp",
  "mv",
  "touch",
  "env",
  "export",
  "unset",
  "which",
  "clear",
  "help",
  "history",
  "stat",
  "readlink",
  "ln",
  "chmod",
  "realpath",
  "git",
  "curl",
]);

/*
 * 1:1 port of vibeOS src/dom/terminalPty.ts foreground ownership port.
 */
const isAgain = (error) =>
  typeof error === "object" &&
  error !== null &&
  ((("errno" in error) && error.errno === 6) || (("code" in error) && error.code === "EAGAIN"));

export class TerminalPtyPort {
  constructor(idle, size = { rows: 24, columns: 80, pixelWidth: 0, pixelHeight: 0 }) {
    this.idle = idle;
    this._size = { ...size };
    this._active = undefined;
    this._closed = false;
    this._sizeRevision = 0;
    this._queryRevision = 0;
    this._appliedQuery = 0;
    this._idleResize = undefined;
  }

  get ownsForeground() {
    return Boolean(this._active);
  }

  get winsize() {
    return { ...this._size };
  }

  write(bytes) {
    if (this._closed || !bytes?.length) return;
    const f = this._active;
    if (!f) {
      void Promise.resolve(this.idle.write(bytes)).catch(this.idle.error);
      return;
    }
    if (f.exited || f.ended) return;
    f.input.push(bytes.slice());
    void this._flush(f);
  }

  resize(size) {
    if (this._closed) return;
    this._sizeRevision++;
    this._applySize(size);
  }

  _applySize(size) {
    this._size = { ...size };
    const apply = () => this.idle.resize(size);
    try {
      const result = this._idleResize ? this._idleResize.then(apply) : apply();
      if (result) {
        const settled = Promise.resolve(result).catch(this.idle.error);
        this._idleResize = settled;
        void settled.then(() => {
          if (this._idleResize === settled) this._idleResize = undefined;
        });
      }
    } catch (error) {
      this.idle.error(error);
    }
    if (this._active?.job) this._resizeJob(this._active, size);
  }

  async refreshWinsize() {
    if (this._closed) return;
    if (typeof this.idle.getWinsize === "function") {
      const revision = this._sizeRevision;
      const query = ++this._queryRevision;
      const current = await this.idle.getWinsize();
      if (this._closed) return;
      if (revision === this._sizeRevision && query > this._appliedQuery) {
        this._appliedQuery = query;
        if (Object.keys(current).some((k) => current[k] !== this._size[k])) {
          this._applySize(current);
        }
      }
    }
    while (this._idleResize && !this._closed) await this._idleResize;
  }

  async writeFromOuter(bytes) {
    if (!this._active) {
      try {
        await this.refreshWinsize();
      } catch (error) {
        this.idle.error(error);
      }
    }
    this.write(bytes);
  }

  _resizeJob(f, size) {
    f.resizes = f.resizes
      .then(async () => {
        if (this._active !== f || f.exited || f.ended || !f.job) return;
        await f.job.resize(size.rows, size.columns, size.pixelWidth, size.pixelHeight);
      })
      .catch((error) => {
        if (!f.exited && !f.ended && !this._closed) this.idle.error(error);
      });
  }

  _wake(f) {
    f.ready++;
    f.waitWritable?.();
    f.waitWritable = undefined;
  }

  _finish(f) {
    if (!f.exited || !f.ended || f.finished) return;
    f.finished = true;
    f.input.length = 0;
    this._wake(f);
    if (this._active === f) this._active = undefined;
    f.resolve(f.status);
  }

  _fail(f, error) {
    if (f.finished) return;
    f.finished = true;
    f.input.length = 0;
    this._wake(f);
    if (this._active === f) this._active = undefined;
    f.reject(error);
    void f.job?.close?.().catch(this.idle.error);
  }

  async _flush(f) {
    if (f.writing || !f.job || f.finished) return;
    f.writing = true;
    try {
      while (this._active === f && !this._closed && !f.exited && !f.ended && f.input.length) {
        const bytes = f.input[0];
        const generation = f.ready;
        const count = await f.job.write(bytes).catch((error) => {
          if (isAgain(error)) return 0;
          throw error;
        });
        if (this._active !== f || f.finished || f.exited || f.ended) break;
        if (count > 0 && count <= bytes.length) {
          if (count === bytes.length) f.input.shift();
          else f.input[0] = bytes.subarray(count);
        } else if (count !== 0) {
          throw new Error("Invalid PTY write count " + count);
        }
        if (count < bytes.length && generation === f.ready) {
          await new Promise((resolve) => {
            f.waitWritable = resolve;
          });
        }
      }
    } catch (error) {
      if (this._active === f && !f.exited && !f.ended && !this._closed) this._fail(f, error);
    } finally {
      f.writing = false;
    }
  }

  async run(spawn, argv, options = {}, onStart) {
    if (this._closed || this._active) throw new Error("Terminal is unavailable");
    let resolve;
    let reject;
    const done = new Promise((a, b) => {
      resolve = a;
      reject = b;
    });
    void done.catch(() => {});
    const f = {
      job: undefined,
      input: [],
      writing: false,
      ready: 0,
      waitWritable: undefined,
      ended: false,
      exited: false,
      status: undefined,
      finished: false,
      done,
      resolve,
      reject,
      resizes: Promise.resolve(),
    };
    this._active = f;
    const abort = () => {
      void f.job?.close?.().catch(this.idle.error);
    };
    options.signal?.addEventListener("abort", abort, { once: true });
    try {
      if (options.signal?.aborted) {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      }
      if (typeof this.idle.getWinsize === "function") await this.refreshWinsize();
      const initial = this.winsize;
      f.job = await spawn(
        argv,
        { ...options, ...initial },
        {
          onData: (bytes) => {
            if (this._closed || this._active !== f) return;
            return this.idle.output(bytes);
          },
          onExit: (status) => {
            f.exited = true;
            f.status = status;
            this._wake(f);
            this._finish(f);
          },
          onEnd: () => {
            f.ended = true;
            this._wake(f);
            this._finish(f);
          },
          onWritable: () => this._wake(f),
        },
      );
      onStart?.(f.job);
      if (this._closed || options.signal?.aborted) {
        await f.job.close();
      } else if (!f.finished) {
        if (Object.keys(initial).some((k) => initial[k] !== this._size[k])) {
          this._resizeJob(f, this._size);
        }
        void this._flush(f);
      }
      void f.job.wait().then(
        (status) => {
          f.exited = true;
          f.status = status;
          this._wake(f);
          this._finish(f);
        },
        (error) => this._fail(f, error),
      );
      return await done;
    } catch (error) {
      this._fail(f, error);
      throw error;
    } finally {
      options.signal?.removeEventListener("abort", abort);
      await f.job?.close?.();
    }
  }

  async signal(signum) {
    await this._active?.job?.signal?.(signum);
  }

  close() {
    this._closed = true;
    if (this._active) {
      const f = this._active;
      f.input.length = 0;
      this._wake(f);
      void f.job?.close?.().catch(this.idle.error);
    }
  }
}

const terminalPorts = new Map();
export function registerTerminalPort(pid, port) {
  if (terminalPorts.has(pid)) throw new Error("Terminal port already registered for PID " + pid);
  terminalPorts.set(pid, port);
  return () => {
    if (terminalPorts.get(pid) === port) terminalPorts.delete(pid);
    port.close();
  };
}
export const terminalPort = (pid) => terminalPorts.get(pid);

let foregroundLauncher;
export const setForegroundLauncher = (launcher) => {
  foregroundLauncher = launcher;
};
export const launchForeground = (...args) => foregroundLauncher?.(...args);

/*
 * 1:1 port of vibeOS src/dom/shellCompletion.ts readline-style completion,
 * extended with git subcommand completion.
 */
export function completionWord(prefix) {
  let start = 0;
  let word = "";
  let quote = "";
  let opening = "";
  let escape = false;
  let command = true;
  let active = false;
  let redirects = false;
  let commandName = "";
  let tokenIndex = 0;

  const finish = () => {
    if (active) {
      if (!redirects && command && !/^[A-Za-z_][A-Za-z0-9_]*=/.test(word)) {
        command = false;
        commandName = word;
        tokenIndex = 1;
      } else if (!redirects && !command) {
        tokenIndex++;
      }
      redirects = false;
    }
    active = false;
    word = "";
    opening = "";
    quote = "";
  };

  const chars = Array.from(prefix);
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (!active && !quote && !escape && !/[\s;|&()<>]/.test(c)) {
      start = i;
      active = true;
    }
    if (escape) {
      word += c;
      escape = false;
      continue;
    }
    if (c === "\\" && quote !== "'") {
      escape = true;
      continue;
    }
    if (quote) {
      if (c === quote) quote = "";
      else word += c;
      continue;
    }
    if (c === "'" || c === '"') {
      if (!word && i === start) opening = c;
      quote = c;
      active = true;
      continue;
    }
    if (/\s/.test(c)) {
      finish();
      start = i + 1;
      continue;
    }
    if (/[;|&()]/.test(c)) {
      finish();
      command = true;
      redirects = false;
      commandName = "";
      tokenIndex = 0;
      start = i + 1;
      continue;
    }
    if (/[<>]/.test(c)) {
      finish();
      redirects = true;
      start = i + 1;
      continue;
    }
    word += c;
  }

  return {
    start,
    word,
    quote: opening && quote === opening ? quote : "",
    command: command && !redirects,
    commandName,
    tokenIndex,
  };
}

export async function completeShell(prefix, env, fs, registered = [], pid = 0) {
  const token = completionWord(prefix);
  const { word, command, commandName, tokenIndex } = token;
  const caller = { pid };
  const entries = new Map();

  const add = (value, directory = false) => {
    if (!value.startsWith(word)) return;
    entries.set(value, directory);
  };

  const scan = async (dir, fragment, display, executable) => {
    let names;
    try {
      names = await fs.readdir(dir, caller);
    } catch {
      return;
    }
    for (const name of names) {
      if (
        !name.startsWith(fragment) ||
        (name.startsWith(".") && !fragment.startsWith(".")) ||
        name === "." ||
        name === ".."
      ) {
        continue;
      }
      try {
        const info = await fs.stat(resolveGuestPath(dir, name, env.home), caller);
        if (executable && (info.isDirectory || !(info.mode & 0o111))) continue;
        add(display + name + (info.isDirectory ? "/" : ""), info.isDirectory);
      } catch {
        // Vanished or inaccessible entry.
      }
    }
  };

  if (command && !word.includes("/") && !word.startsWith("~")) {
    for (const name of env.builtins || SHELL_BUILTINS) add(name);
    const dirs = String(env.path || "/bin")
      .split(":")
      .map((p) => resolveGuestPath(env.cwd, p || ".", env.home));
    for (const dir of new Set(dirs)) {
      await scan(dir, word, "", true);
      for (const key of registered) {
        if (key.includes("/")) {
          const slash = key.lastIndexOf("/");
          if (key.slice(0, slash) === dir) add(key.slice(slash + 1));
        } else if (dir === "/bin") {
          add(key);
        }
      }
    }
    if (dirs.includes("/bin") || dirs.includes("/usr/bin")) {
      for (const name of env.commands || []) add(name);
    }
  } else if (commandName === "git" && tokenIndex === 1 && !word.includes("/")) {
    for (const sub of GIT_SUBCOMMANDS) add(sub);
  } else {
    const slash = word.lastIndexOf("/");
    const display = word.slice(0, slash + 1);
    const fragment = word.slice(slash + 1);
    let directory = display || ".";
    if (directory === "~/" || directory.startsWith("~/")) {
      directory = env.home + directory.slice(1);
    }
    if (word === "~") add("~/", true);
    else await scan(resolveGuestPath(env.cwd, directory, env.home), fragment, display, false);
  }

  return {
    start: token.start,
    word,
    quote: token.quote,
    matches: [...entries]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([value, directory]) => ({ value, directory })),
  };
}

/*
 * Tokenizer supporting single/double quotes, backslash escapes, variable
 * expansion ($VAR, ${VAR}, $?), pipes (|), redirects (>, >>, <), and
 * command separators (;, &&, ||).
 */
function expandVars(str, env, lastStatus) {
  let out = "";
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch !== "$") {
      out += ch;
      continue;
    }
    const next = str[i + 1];
    if (next === "?") {
      out += String(lastStatus);
      i++;
      continue;
    }
    if (next === "{") {
      const end = str.indexOf("}", i + 2);
      if (end > i + 2) {
        const key = str.slice(i + 2, end);
        out += Object.hasOwn(env, key) ? String(env[key]) : "";
        i = end;
        continue;
      }
    }
    if (next && /[A-Za-z_]/.test(next)) {
      let j = i + 2;
      while (j < str.length && /[A-Za-z0-9_]/.test(str[j])) j++;
      const key = str.slice(i + 1, j);
      out += Object.hasOwn(env, key) ? String(env[key]) : "";
      i = j - 1;
      continue;
    }
    out += "$";
  }
  return out;
}

export function tokenizeCommandLine(input, env = {}, lastStatus = 0) {
  const tokens = [];
  let i = 0;
  let current = "";
  let hasWord = false;
  let quoted = false;

  const pushWord = () => {
    if (hasWord) {
      tokens.push({ type: "word", value: current, quoted });
      current = "";
      hasWord = false;
      quoted = false;
    }
  };

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      pushWord();
      i++;
      continue;
    }
    if (ch === "#") {
      if (!hasWord) break;
    }
    if (ch === "|") {
      pushWord();
      if (input[i + 1] === "|") {
        tokens.push({ type: "op", value: "||" });
        i += 2;
      } else {
        tokens.push({ type: "op", value: "|" });
        i++;
      }
      continue;
    }
    if (ch === "&" && input[i + 1] === "&") {
      pushWord();
      tokens.push({ type: "op", value: "&&" });
      i += 2;
      continue;
    }
    if (ch === ";") {
      pushWord();
      tokens.push({ type: "op", value: ";" });
      i++;
      continue;
    }
    if (ch === ">") {
      pushWord();
      if (input[i + 1] === ">") {
        tokens.push({ type: "redir", value: ">>" });
        i += 2;
      } else {
        tokens.push({ type: "redir", value: ">" });
        i++;
      }
      continue;
    }
    if (ch === "<") {
      pushWord();
      tokens.push({ type: "redir", value: "<" });
      i++;
      continue;
    }
    if (ch === "'") {
      hasWord = true;
      quoted = true;
      i++;
      while (i < input.length && input[i] !== "'") {
        current += input[i++];
      }
      if (i < input.length) i++;
      continue;
    }
    if (ch === '"') {
      hasWord = true;
      quoted = true;
      i++;
      let buf = "";
      while (i < input.length && input[i] !== '"') {
        if (input[i] === "\\" && i + 1 < input.length) {
          const esc = input[i + 1];
          if (esc === '"' || esc === "\\" || esc === "$" || esc === "`") {
            buf += esc;
            i += 2;
            continue;
          }
        }
        buf += input[i++];
      }
      if (i < input.length) i++;
      current += expandVars(buf, env, lastStatus);
      continue;
    }
    if (ch === "\\" && i + 1 < input.length) {
      hasWord = true;
      current += input[i + 1];
      i += 2;
      continue;
    }
    if (ch === "$") {
      hasWord = true;
      let raw = "$";
      if (input[i + 1] === "?") {
        raw += "?";
        i += 2;
      } else if (input[i + 1] === "{") {
        const end = input.indexOf("}", i + 2);
        if (end > i + 2) {
          raw = input.slice(i, end + 1);
          i = end + 1;
        } else {
          i++;
        }
      } else if (input[i + 1] && /[A-Za-z_]/.test(input[i + 1])) {
        let j = i + 2;
        while (j < input.length && /[A-Za-z0-9_]/.test(input[j])) j++;
        raw = input.slice(i, j);
        i = j;
      } else {
        i++;
      }
      current += expandVars(raw, env, lastStatus);
      continue;
    }
    hasWord = true;
    current += ch;
    i++;
  }
  pushWord();
  return tokens;
}

function parseCommandList(tokens) {
  const list = [];
  let pipeline = [];
  let current = { args: [], envOverrides: {}, redirs: [] };

  const pushCmd = () => {
    if (current.args.length || Object.keys(current.envOverrides).length || current.redirs.length) {
      pipeline.push(current);
      current = { args: [], envOverrides: {}, redirs: [] };
    }
  };
  const pushPipeline = (opAfter = null) => {
    pushCmd();
    if (pipeline.length) {
      list.push({ pipeline, opAfter });
      pipeline = [];
    }
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok.type === "op") {
      if (tok.value === "|") {
        pushCmd();
      } else {
        pushPipeline(tok.value);
      }
      continue;
    }
    if (tok.type === "redir") {
      const target = tokens[i + 1];
      if (!target || target.type !== "word") {
        throw new Error("syntax error near unexpected token '" + tok.value + "'");
      }
      current.redirs.push({ op: tok.value, target: target.value });
      i++;
      continue;
    }
    if (
      current.args.length === 0 &&
      !tok.quoted &&
      /^[A-Za-z_][A-Za-z0-9_]*=/.test(tok.value)
    ) {
      const eq = tok.value.indexOf("=");
      current.envOverrides[tok.value.slice(0, eq)] = tok.value.slice(eq + 1);
      continue;
    }
    current.args.push(tok.value);
  }
  pushPipeline(null);
  return list;
}

function formatMode(mode) {
  const type = (mode & 0o170000) === 0o040000 ? "d" : (mode & 0o170000) === 0o120000 ? "l" : "-";
  const bits = [
    mode & 0o400 ? "r" : "-",
    mode & 0o200 ? "w" : "-",
    mode & 0o100 ? "x" : "-",
    mode & 0o040 ? "r" : "-",
    mode & 0o020 ? "w" : "-",
    mode & 0o010 ? "x" : "-",
    mode & 0o004 ? "r" : "-",
    mode & 0o002 ? "w" : "-",
    mode & 0o001 ? "x" : "-",
  ];
  return type + bits.join("");
}

export function createDuskShell(options = {}) {
  const vfs = options.vfs;
  if (!vfs) throw new Error("createDuskShell requires a vfs instance");
  const git = options.git || null;
  const stomp = options.stomp || null;
  const maxLines = Number.isInteger(options.maxLines) ? options.maxLines : 500;
  const maxHistory = Number.isInteger(options.maxHistory) ? options.maxHistory : 200;

  let cwd = normalizePath(options.cwd || HOME);
  const env = {
    HOME,
    PWD: cwd,
    PATH: "/bin:/usr/bin",
    SHELL: "/bin/dusk-sh",
    TERM: "xterm-256color",
    USER: "user",
    ...(options.env || {}),
  };
  let lastStatus = 0;
  const history = [];
  let historyCursor = 0;
  const lines = ["Darkmatter Dusk Shell | Type 'help' for commands."];
  let destroyed = false;

  const pushScrollback = (text) => {
    if (!text) return;
    for (const line of text.replace(/\n$/, "").split("\n")) {
      lines.push(line);
    }
    while (lines.length > maxLines) lines.shift();
  };

  const resolvePath = (target) => resolveGuestPath(cwd, target, env.HOME || HOME);

  const runBuiltin = async (cmdName, args, stdin, runEnv) => {
    let stdout = "";
    let stderr = "";
    const out = (s) => {
      stdout += s;
    };
    const err = (s) => {
      stderr += s;
    };

    try {
      switch (cmdName) {
        case "pwd":
          out(cwd + "\n");
          return { code: 0, stdout, stderr };

        case "cd": {
          const target = args[0] || runEnv.HOME || HOME;
          const next = resolvePath(target);
          const st = await vfs.stat(next);
          if (!st.isDirectory) {
            err("cd: not a directory: " + target + "\n");
            return { code: 1, stdout, stderr };
          }
          cwd = next;
          env.PWD = cwd;
          return { code: 0, stdout, stderr };
        }

        case "echo": {
          const noNewline = args[0] === "-n";
          const rest = noNewline ? args.slice(1) : args;
          out(rest.join(" ") + (noNewline ? "" : "\n"));
          return { code: 0, stdout, stderr };
        }

        case "clear":
          lines.length = 0;
          return { code: 0, stdout: "", stderr: "", cleared: true };

        case "help":
          out("Available builtins: " + SHELL_BUILTINS.join(", ") + "\n");
          out("Features: pipes (|), redirects (>, >>, <), chaining (&&, ||, ;), env ($VAR, export), tab completion\n");
          return { code: 0, stdout, stderr };

        case "history":
          history.forEach((item, idx) => {
            out(String(idx + 1).padStart(4) + "  " + item + "\n");
          });
          return { code: 0, stdout, stderr };

        case "env":
          for (const [k, v] of Object.entries(runEnv).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
            out(k + "=" + v + "\n");
          }
          return { code: 0, stdout, stderr };

        case "export":
          if (!args.length) {
            for (const [k, v] of Object.entries(env).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
              out("export " + k + "=" + v + "\n");
            }
            return { code: 0, stdout, stderr };
          }
          for (const item of args) {
            const eq = item.indexOf("=");
            if (eq > 0) {
              const key = item.slice(0, eq);
              env[key] = item.slice(eq + 1);
            } else if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(item)) {
              err("export: not a valid identifier: " + item + "\n");
              return { code: 1, stdout, stderr };
            }
          }
          return { code: 0, stdout, stderr };

        case "unset":
          for (const key of args) delete env[key];
          return { code: 0, stdout, stderr };

        case "which": {
          let code = 0;
          for (const name of args) {
            if (SHELL_BUILTINS.includes(name)) {
              out(name + ": shell builtin\n");
            } else {
              err(name + " not found\n");
              code = 1;
            }
          }
          return { code, stdout, stderr };
        }

        case "ls": {
          let showAll = false;
          let longFmt = false;
          const targets = [];
          for (const arg of args) {
            if (arg.startsWith("-") && arg.length > 1) {
              for (const flag of arg.slice(1)) {
                if (flag === "a") showAll = true;
                else if (flag === "l") longFmt = true;
                else if (flag === "1") continue;
              }
            } else {
              targets.push(arg);
            }
          }
          if (!targets.length) targets.push(".");
          for (let ti = 0; ti < targets.length; ti++) {
            const t = targets[ti];
            const full = resolvePath(t);
            const st = await vfs.lstat(full);
            if (!st.isDirectory) {
              out(longFmt ? formatMode(st.mode) + " " + String(st.size).padStart(8) + " " + t + "\n" : t + "\n");
              continue;
            }
            if (targets.length > 1) out(t + ":\n");
            let names = await vfs.readdir(full);
            if (!showAll) names = names.filter((n) => !n.startsWith("."));
            for (const name of names) {
              if (longFmt) {
                const entryPath = full === "/" ? "/" + name : full + "/" + name;
                const est = await vfs.lstat(entryPath);
                out(formatMode(est.mode) + " " + String(est.size).padStart(8) + " " + name + "\n");
              } else {
                out(name + "\n");
              }
            }
            if (ti + 1 < targets.length) out("\n");
          }
          return { code: 0, stdout, stderr };
        }

        case "cat": {
          if (!args.length) {
            out(stdin);
            return { code: 0, stdout, stderr };
          }
          for (const file of args) {
            if (file === "-") {
              out(stdin);
              continue;
            }
            out(await vfs.readFile(resolvePath(file)));
          }
          return { code: 0, stdout, stderr };
        }

        case "head": {
          let count = 10;
          const files = [];
          for (let i = 0; i < args.length; i++) {
            if (args[i] === "-n" && args[i + 1] !== undefined) {
              count = Math.max(0, Number(args[++i]) || 0);
            } else {
              files.push(args[i]);
            }
          }
          const content = files.length ? await vfs.readFile(resolvePath(files[0])) : stdin;
          const split = content.split("\n");
          if (content.endsWith("\n")) split.pop();
          const slice = split.slice(0, count);
          if (slice.length) out(slice.join("\n") + "\n");
          return { code: 0, stdout, stderr };
        }

        case "tail": {
          let count = 10;
          const files = [];
          for (let i = 0; i < args.length; i++) {
            if (args[i] === "-n" && args[i + 1] !== undefined) {
              count = Math.max(0, Number(args[++i]) || 0);
            } else {
              files.push(args[i]);
            }
          }
          const content = files.length ? await vfs.readFile(resolvePath(files[0])) : stdin;
          const split = content.split("\n");
          if (content.endsWith("\n")) split.pop();
          const slice = count === 0 ? [] : split.slice(-count);
          if (slice.length) out(slice.join("\n") + "\n");
          return { code: 0, stdout, stderr };
        }

        case "grep": {
          let ignoreCase = false;
          let lineNumbers = false;
          let invert = false;
          let countOnly = false;
          const positional = [];
          for (const arg of args) {
            if (arg.startsWith("-") && arg.length > 1 && positional.length === 0) {
              for (const flag of arg.slice(1)) {
                if (flag === "i") ignoreCase = true;
                else if (flag === "n") lineNumbers = true;
                else if (flag === "v") invert = true;
                else if (flag === "c") countOnly = true;
              }
            } else {
              positional.push(arg);
            }
          }
          const pattern = positional.shift();
          if (!pattern) {
            err("grep: missing pattern\n");
            return { code: 2, stdout, stderr };
          }
          const re = new RegExp(pattern, ignoreCase ? "i" : "");
          const sources = positional.length
            ? await Promise.all(
                positional.map(async (f) => ({ name: f, text: await vfs.readFile(resolvePath(f)) })),
              )
            : [{ name: "", text: stdin }];
          let matchedTotal = 0;
          const multi = sources.length > 1;
          for (const src of sources) {
            const srcLines = src.text.split("\n");
            if (src.text.endsWith("\n")) srcLines.pop();
            let count = 0;
            srcLines.forEach((line, idx) => {
              const hit = re.test(line);
              if (invert ? !hit : hit) {
                count++;
                matchedTotal++;
                if (!countOnly) {
                  const prefix =
                    (multi && src.name ? src.name + ":" : "") +
                    (lineNumbers ? String(idx + 1) + ":" : "");
                  out(prefix + line + "\n");
                }
              }
            });
            if (countOnly) {
              out((multi && src.name ? src.name + ":" : "") + count + "\n");
            }
          }
          return { code: matchedTotal > 0 ? 0 : 1, stdout, stderr };
        }

        case "find": {
          const rootArg = args[0] && !args[0].startsWith("-") ? args[0] : ".";
          let nameFilter = null;
          let typeFilter = null;
          for (let i = rootArg === args[0] ? 1 : 0; i < args.length; i++) {
            if (args[i] === "-name" && args[i + 1]) {
              const pat = args[++i].replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
              nameFilter = new RegExp("^" + pat + "$");
            } else if (args[i] === "-type" && args[i + 1]) {
              typeFilter = args[++i];
            }
          }
          const start = resolvePath(rootArg);
          const walk = async (cur, display) => {
            const st = await vfs.lstat(cur);
            const base = display.split("/").at(-1) || display;
            const typeOk =
              !typeFilter ||
              (typeFilter === "f" && st.isFile) ||
              (typeFilter === "d" && st.isDirectory) ||
              (typeFilter === "l" && st.isSymlink);
            const nameOk = !nameFilter || nameFilter.test(base);
            if (typeOk && nameOk) out(display + "\n");
            if (st.isDirectory) {
              for (const name of await vfs.readdir(cur)) {
                const nextCur = cur === "/" ? "/" + name : cur + "/" + name;
                const nextDisp = display === "/" ? "/" + name : display + "/" + name;
                await walk(nextCur, nextDisp);
              }
            }
          };
          await walk(start, rootArg === "/" ? "/" : rootArg.replace(/\/+$/, ""));
          return { code: 0, stdout, stderr };
        }

        case "mkdir": {
          const recursive = args.includes("-p") || args.includes("--parents");
          const dirs = args.filter((a) => !a.startsWith("-"));
          if (!dirs.length) {
            err("mkdir: missing operand\n");
            return { code: 1, stdout, stderr };
          }
          for (const d of dirs) await vfs.mkdir(resolvePath(d), { recursive });
          return { code: 0, stdout, stderr };
        }

        case "rmdir":
          for (const d of args) await vfs.rmdir(resolvePath(d));
          return { code: 0, stdout, stderr };

        case "rm": {
          let recursive = false;
          let force = false;
          const targets = [];
          for (const arg of args) {
            if (arg.startsWith("-") && arg.length > 1) {
              for (const flag of arg.slice(1)) {
                if (flag === "r" || flag === "R") recursive = true;
                else if (flag === "f") force = true;
              }
            } else {
              targets.push(arg);
            }
          }
          for (const t of targets) {
            try {
              await vfs.rm(resolvePath(t), { recursive });
            } catch (error) {
              if (!force) throw error;
            }
          }
          return { code: 0, stdout, stderr };
        }

        case "touch": {
          const now = Date.now();
          for (const f of args) {
            const full = resolvePath(f);
            if (await vfs.exists(full)) {
              await vfs.utimes(full, now, now);
            } else {
              await vfs.writeFile(full, "");
            }
          }
          return { code: 0, stdout, stderr };
        }

        case "cp": {
          let recursive = false;
          const positional = [];
          for (const arg of args) {
            if (arg === "-r" || arg === "-R" || arg === "-a") recursive = true;
            else positional.push(arg);
          }
          if (positional.length < 2) {
            err("cp: missing file operand\n");
            return { code: 1, stdout, stderr };
          }
          const src = resolvePath(positional[0]);
          const dst = resolvePath(positional[1]);
          const copyEntry = async (from, to) => {
            const st = await vfs.stat(from);
            if (st.isDirectory) {
              if (!recursive) throw new Error("cp: omitting directory '" + from + "'");
              await vfs.mkdir(to, { recursive: true });
              for (const name of await vfs.readdir(from)) {
                await copyEntry(from === "/" ? "/" + name : from + "/" + name, to === "/" ? "/" + name : to + "/" + name);
              }
            } else {
              await vfs.writeFileBytes(to, await vfs.readFileBytes(from));
            }
          };
          await copyEntry(src, dst);
          return { code: 0, stdout, stderr };
        }

        case "mv": {
          if (args.length < 2) {
            err("mv: missing file operand\n");
            return { code: 1, stdout, stderr };
          }
          await vfs.rename(resolvePath(args[0]), resolvePath(args[1]));
          return { code: 0, stdout, stderr };
        }

        case "stat": {
          for (const f of args) {
            const st = await vfs.lstat(resolvePath(f));
            out("  File: " + f + "\n  Size: " + st.size + "  Mode: " + formatMode(st.mode) + "\n");
          }
          return { code: 0, stdout, stderr };
        }

        case "readlink":
          for (const f of args) out((await vfs.readlink(resolvePath(f))) + "\n");
          return { code: 0, stdout, stderr };

        case "ln": {
          const sym = args[0] === "-s";
          const rest = sym ? args.slice(1) : args;
          if (!sym || rest.length < 2) {
            err("ln: only symlink (-s) is supported: ln -s TARGET LINK\n");
            return { code: 1, stdout, stderr };
          }
          await vfs.symlink(rest[0], resolvePath(rest[1]));
          return { code: 0, stdout, stderr };
        }

        case "chmod": {
          if (args.length < 2) {
            err("chmod: missing operand\n");
            return { code: 1, stdout, stderr };
          }
          const mode = parseInt(args[0], 8);
          await vfs.chmod(resolvePath(args[1]), mode);
          return { code: 0, stdout, stderr };
        }

        case "realpath":
          for (const f of args) out((await vfs.realpath(resolvePath(f))) + "\n");
          return { code: 0, stdout, stderr };

        case "git": {
          if (!git) {
            err("git: not available in this shell\n");
            return { code: 1, stdout, stderr };
          }
          return git.runCommand(args, { cwd, env: runEnv });
        }

        case "curl": {
          if (!stomp) {
            err("curl: STOMP transport not available\n");
            return { code: 1, stdout, stderr };
          }
          let method = "GET";
          const headers = {};
          let body = undefined;
          let includeHeaders = false;
          let outFile = null;
          let url = "";
          for (let i = 0; i < args.length; i++) {
            const a = args[i];
            if ((a === "-X" || a === "--request") && args[i + 1]) {
              method = args[++i].toUpperCase();
            } else if ((a === "-H" || a === "--header") && args[i + 1]) {
              const raw = args[++i];
              const colon = raw.indexOf(":");
              if (colon > 0) headers[raw.slice(0, colon).trim()] = raw.slice(colon + 1).trim();
            } else if ((a === "-d" || a === "--data") && args[i + 1] !== undefined) {
              body = args[++i];
              if (method === "GET") method = "POST";
            } else if ((a === "-o" || a === "--output") && args[i + 1]) {
              outFile = args[++i];
            } else if (a === "-i") {
              includeHeaders = true;
            } else if (a === "-s" || a === "--silent" || a === "-L") {
              continue;
            } else if (!a.startsWith("-")) {
              url = a;
            }
          }
          if (!url) {
            err("curl: no URL specified\n");
            return { code: 2, stdout, stderr };
          }
          const res = await stomp.fetch(url, { method, headers, body });
          const text = await res.text();
          let payload = text;
          if (includeHeaders) {
            const hdrs = [];
            res.headers.forEach((v, k) => hdrs.push(k + ": " + v));
            payload = "HTTP/1.1 " + res.status + " " + res.statusText + "\n" + hdrs.join("\n") + "\n\n" + text;
          }
          if (outFile) {
            await vfs.writeFile(resolvePath(outFile), payload);
          } else {
            out(payload);
          }
          return { code: res.ok ? 0 : 22, stdout, stderr };
        }

        default:
          err(cmdName + ": command not found\n");
          return { code: 127, stdout, stderr };
      }
    } catch (error) {
      err((error instanceof Error ? error.message : String(error)) + "\n");
      return { code: 1, stdout, stderr };
    }
  };

  const exec = async (rawLine) => {
    if (destroyed) return { code: 1, stdout: "", stderr: "shell is closed\n" };
    const line = String(rawLine ?? "").trim();
    if (!line) return { code: lastStatus, stdout: "", stderr: "" };

    history.push(line);
    while (history.length > maxHistory) history.shift();
    historyCursor = history.length;

    let totalOut = "";
    let totalErr = "";
    let code = 0;

    try {
      const tokens = tokenizeCommandLine(line, env, lastStatus);
      const list = parseCommandList(tokens);
      let shouldRunNext = true;

      for (const item of list) {
        if (!shouldRunNext) {
          shouldRunNext = item.opAfter === ";" || (item.opAfter === "||" && code !== 0) || (item.opAfter === "&&" && code === 0);
          continue;
        }
        let pipeData = "";
        for (let pi = 0; pi < item.pipeline.length; pi++) {
          const cmd = item.pipeline[pi];
          const runEnv = { ...env, ...cmd.envOverrides };
          let stdin = pipeData;
          let stdoutTarget = null;

          for (const r of cmd.redirs) {
            if (r.op === "<") stdin = await vfs.readFile(resolvePath(r.target));
            else stdoutTarget = r;
          }

          if (cmd.args.length === 0) {
            Object.assign(env, cmd.envOverrides);
            pipeData = "";
            code = 0;
          } else {
            const result = await runBuiltin(cmd.args[0], cmd.args.slice(1), stdin, runEnv);
            code = result.code;
            totalErr += result.stderr || "";
            if (stdoutTarget) {
              const dest = resolvePath(stdoutTarget.target);
              if (stdoutTarget.op === ">>") await vfs.appendFile(dest, result.stdout || "");
              else await vfs.writeFile(dest, result.stdout || "");
              pipeData = "";
            } else {
              pipeData = result.stdout || "";
            }
          }
        }
        totalOut += pipeData;
        lastStatus = code;

        if (item.opAfter === "&&") shouldRunNext = code === 0;
        else if (item.opAfter === "||") shouldRunNext = code !== 0;
        else shouldRunNext = true;
      }
    } catch (error) {
      code = 2;
      totalErr += (error instanceof Error ? error.message : String(error)) + "\n";
      lastStatus = code;
    }

    pushScrollback(totalOut);
    pushScrollback(totalErr);
    return { code, stdout: totalOut, stderr: totalErr };
  };

  const getPrompt = () => "user@darkmatter:" + (cwd === env.HOME ? "~" : cwd) + "$ ";

  return {
    builtins: SHELL_BUILTINS,
    getCwd: () => cwd,
    getEnv: () => ({ ...env }),
    getLastStatus: () => lastStatus,
    getLines: () => [...lines],
    getHistory: () => [...history],
    getPrompt,
    exec,
    submit: async (line) => {
      lines.push(getPrompt() + line);
      while (lines.length > maxLines) lines.shift();
      return exec(line);
    },
    complete: (prefix) =>
      completeShell(
        prefix,
        {
          cwd,
          home: env.HOME || HOME,
          path: env.PATH || "/bin",
          builtins: [...SHELL_BUILTINS],
          commands: [],
        },
        vfs,
        [],
        0,
      ),
    historyPrev: () => {
      if (!history.length) return "";
      historyCursor = Math.max(0, historyCursor - 1);
      return history[historyCursor] || "";
    },
    historyNext: () => {
      if (!history.length) return "";
      historyCursor = Math.min(history.length, historyCursor + 1);
      return historyCursor >= history.length ? "" : history[historyCursor];
    },
    clear: () => {
      lines.length = 0;
    },
    destroy: () => {
      destroyed = true;
    },
  };
}
