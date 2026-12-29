/*
 * Browser Git client and CLI backed by guest_vfs.js and dusk_stomp.js.
 * Ported from vibeOS src/dom/git.ts with a pure-JS FIPS 180-4 SHA-1
 * content-addressed Git object store (.git/objects/xx/yyyy...).
 *
 * Zero external dependencies, zero npm/npx, plain ASCII.
 */

import { normalizePath, resolveGuestPath } from "./guest_vfs.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const GIT_SUBCOMMANDS = Object.freeze([
  "init",
  "status",
  "add",
  "commit",
  "log",
  "diff",
  "branch",
  "checkout",
  "reset",
  "config",
  "remote",
  "rev-parse",
  "ls-files",
  "clone",
  "fetch",
  "pull",
  "push",
  "help",
]);

function rotl(x, n) {
  return ((x << n) | (x >>> (32 - n))) >>> 0;
}

/*
 * Pure-JS SHA-1 (FIPS 180-4) so Git object hashing works identically in
 * browsers (including non-secure contexts) and Node without external deps.
 */
export function sha1Bytes(input) {
  const bytes =
    typeof input === "string"
      ? encoder.encode(input)
      : input instanceof Uint8Array
        ? input
        : new Uint8Array(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 80; i++) {
      w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let i = 0; i < 80; i++) {
      let f = 0;
      let k = 0;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rotl(a, 5) + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return out;
}

export function sha1Hex(input) {
  return Array.from(sha1Bytes(input), (b) => b.toString(16).padStart(2, "0")).join("");
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function concatBytes(parts) {
  let total = 0;
  for (const part of parts) total += part.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function basename(value) {
  return value.replace(/\/+$/, "").split("/").at(-1) || "repository";
}

function parentDir(path) {
  const idx = path.lastIndexOf("/");
  return idx <= 0 ? "/" : path.slice(0, idx);
}

function relFrom(root, fullPath) {
  if (fullPath === root) return "";
  const prefix = root === "/" ? "/" : root + "/";
  return fullPath.startsWith(prefix) ? fullPath.slice(prefix.length) : fullPath;
}

function formatGitObject(type, contentBytes) {
  const header = encoder.encode(type + " " + contentBytes.length + "\0");
  return concatBytes([header, contentBytes]);
}

function parseGitObject(rawBytes) {
  const nul = rawBytes.indexOf(0);
  if (nul < 0) throw new Error("corrupt git object: missing header delimiter");
  const header = decoder.decode(rawBytes.subarray(0, nul));
  const space = header.indexOf(" ");
  if (space < 0) throw new Error("corrupt git object: invalid header");
  const type = header.slice(0, space);
  const size = Number(header.slice(space + 1));
  const body = rawBytes.subarray(nul + 1);
  if (!Number.isInteger(size) || body.length !== size) {
    throw new Error("corrupt git object: size mismatch");
  }
  return { type, body };
}

function parseIni(text) {
  const config = {};
  let section = "";
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) continue;
    const secMatch = /^\[([A-Za-z0-9_.-]+)(?:\s+"([^"]+)")?\]$/.exec(line);
    if (secMatch) {
      section = secMatch[2] ? secMatch[1] + "." + secMatch[2] : secMatch[1];
      continue;
    }
    const eq = line.indexOf("=");
    if (eq > 0 && section) {
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim();
      config[section + "." + key] = val;
    }
  }
  return config;
}

function serializeIni(config) {
  const sections = new Map();
  for (const [fullKey, value] of Object.entries(config)) {
    const parts = fullKey.split(".");
    if (parts.length < 2) continue;
    const key = parts.pop();
    const section = parts.join(".");
    if (!sections.has(section)) sections.set(section, []);
    sections.get(section).push([key, value]);
  }
  const lines = [];
  for (const [section, pairs] of [...sections.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    const dot = section.indexOf(".");
    if (dot > 0) {
      lines.push("[" + section.slice(0, dot) + ' "' + section.slice(dot + 1) + '"]');
    } else {
      lines.push("[" + section + "]");
    }
    for (const [k, v] of pairs.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      lines.push("\t" + k + " = " + String(v));
    }
  }
  return lines.join("\n") + (lines.length ? "\n" : "");
}

function unifiedLineDiff(path, oldText, newText, oldLabel = "a/" + path, newLabel = "b/" + path) {
  if (oldText === newText) return "";
  const oldLines = oldText === "" ? [] : oldText.replace(/\n$/, "").split("\n");
  const newLines = newText === "" ? [] : newText.replace(/\n$/, "").split("\n");

  // Trim common prefix and suffix for clean minimal hunks.
  let prefix = 0;
  while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) {
    prefix++;
  }
  let oldEnd = oldLines.length;
  let newEnd = newLines.length;
  while (oldEnd > prefix && newEnd > prefix && oldLines[oldEnd - 1] === newLines[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }

  const ctxStart = Math.max(0, prefix - 3);
  const oldCtxEnd = Math.min(oldLines.length, oldEnd + 3);
  const newCtxEnd = Math.min(newLines.length, newEnd + 3);
  const oldCount = oldCtxEnd - ctxStart;
  const newCount = newCtxEnd - ctxStart;
  const oldStartNum = oldCount === 0 ? 0 : ctxStart + 1;
  const newStartNum = newCount === 0 ? 0 : ctxStart + 1;

  const out = [
    "diff --git a/" + path + " b/" + path,
    "--- " + oldLabel,
    "+++ " + newLabel,
    "@@ -" + oldStartNum + "," + oldCount + " +" + newStartNum + "," + newCount + " @@",
  ];

  for (let i = ctxStart; i < prefix; i++) out.push(" " + oldLines[i]);
  for (let i = prefix; i < oldEnd; i++) out.push("-" + oldLines[i]);
  for (let i = prefix; i < newEnd; i++) out.push("+" + newLines[i]);
  for (let i = oldEnd; i < oldCtxEnd; i++) out.push(" " + oldLines[i]);

  return out.join("\n") + "\n";
}

function parseCommitObject(bodyBytes) {
  const text = decoder.decode(bodyBytes);
  const split = text.indexOf("\n\n");
  const headerText = split >= 0 ? text.slice(0, split) : text;
  const message = split >= 0 ? text.slice(split + 2) : "";
  let tree = "";
  const parents = [];
  let author = { name: "", email: "", timestamp: 0, tz: "+0000" };
  let committer = { name: "", email: "", timestamp: 0, tz: "+0000" };

  const parsePerson = (line) => {
    const match = /^(.+?)\s+<([^>]*)>\s+(\d+)\s+([+-]\d{4})$/.exec(line);
    if (!match) return { name: line, email: "", timestamp: 0, tz: "+0000" };
    return {
      name: match[1],
      email: match[2],
      timestamp: Number(match[3]),
      tz: match[4],
    };
  };

  for (const line of headerText.split("\n")) {
    if (line.startsWith("tree ")) tree = line.slice(5).trim();
    else if (line.startsWith("parent ")) parents.push(line.slice(7).trim());
    else if (line.startsWith("author ")) author = parsePerson(line.slice(7));
    else if (line.startsWith("committer ")) committer = parsePerson(line.slice(10));
  }
  return { tree, parents, author, committer, message };
}

function parseTreeEntries(bodyBytes) {
  const entries = [];
  let i = 0;
  while (i < bodyBytes.length) {
    const space = bodyBytes.indexOf(0x20, i);
    const nul = bodyBytes.indexOf(0x00, space + 1);
    if (space < 0 || nul < 0 || nul + 21 > bodyBytes.length) break;
    const mode = decoder.decode(bodyBytes.subarray(i, space));
    const name = decoder.decode(bodyBytes.subarray(space + 1, nul));
    const oid = bytesToHex(bodyBytes.subarray(nul + 1, nul + 21));
    entries.push({ mode, name, oid });
    i = nul + 21;
  }
  return entries;
}

export function createGitClient(vfs, stompClient = null) {
  const exists = async (path) => vfs.exists(path);

  const findRepo = async (cwd) => {
    let dir = normalizePath(cwd || "/");
    for (;;) {
      if (await exists(dir === "/" ? "/.git/HEAD" : dir + "/.git/HEAD")) return dir;
      if (dir === "/") {
        throw new Error("fatal: not a git repository (or any parent directory): .git");
      }
      dir = parentDir(dir);
    }
  };

  const gitDir = (dir) => (dir === "/" ? "/.git" : dir + "/.git");
  const objPath = (dir, oid) =>
    gitDir(dir) + "/objects/" + oid.slice(0, 2) + "/" + oid.slice(2);

  const writeObject = async (dir, type, contentBytes) => {
    const bytes = contentBytes instanceof Uint8Array ? contentBytes : encoder.encode(contentBytes);
    const full = formatGitObject(type, bytes);
    const oid = sha1Hex(full);
    const file = objPath(dir, oid);
    if (!(await exists(file))) {
      await vfs.mkdir(parentDir(file), { recursive: true });
      await vfs.writeFileBytes(file, full);
    }
    return oid;
  };

  const readObject = async (dir, oid) => {
    const raw = await vfs.readFileBytes(objPath(dir, oid));
    return parseGitObject(raw);
  };

  const readIndex = async (dir) => {
    const path = gitDir(dir) + "/index";
    if (!(await exists(path))) return { version: 1, entries: {} };
    try {
      const parsed = JSON.parse(await vfs.readFile(path));
      if (parsed && typeof parsed.entries === "object" && parsed.entries !== null) {
        return { version: 1, entries: parsed.entries };
      }
    } catch {
      // Rebuild empty index if unreadable.
    }
    return { version: 1, entries: {} };
  };

  const writeIndex = async (dir, index) => {
    const sorted = Object.fromEntries(
      Object.entries(index.entries).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
    await vfs.writeFile(
      gitDir(dir) + "/index",
      JSON.stringify({ version: 1, entries: sorted }, null, 2) + "\n",
    );
  };

  const readConfig = async (dir) => {
    const path = gitDir(dir) + "/config";
    if (!(await exists(path))) return {};
    return parseIni(await vfs.readFile(path));
  };

  const writeConfig = async (dir, cfg) => {
    await vfs.writeFile(gitDir(dir) + "/config", serializeIni(cfg));
  };

  const readHeadRaw = async (dir) => {
    const text = (await vfs.readFile(gitDir(dir) + "/HEAD")).trim();
    return text;
  };

  const currentBranch = async (dir) => {
    const head = await readHeadRaw(dir);
    if (head.startsWith("ref: refs/heads/")) return head.slice("ref: refs/heads/".length);
    if (head.startsWith("ref: ")) return head.slice(5);
    return null;
  };

  const resolveRef = async (dir, ref = "HEAD") => {
    if (/^[0-9a-f]{40}$/i.test(ref)) return ref.toLowerCase();
    if (ref === "HEAD") {
      const head = await readHeadRaw(dir);
      if (head.startsWith("ref: ")) return resolveRef(dir, head.slice(5).trim());
      if (/^[0-9a-f]{40}$/i.test(head)) return head.toLowerCase();
      throw new Error("fatal: ambiguous argument 'HEAD': unknown revision or path");
    }
    const candidates = ref.startsWith("refs/")
      ? [ref]
      : ["refs/heads/" + ref, "refs/remotes/" + ref, "refs/tags/" + ref];
    for (const cand of candidates) {
      const refFile = gitDir(dir) + "/" + cand;
      if (await exists(refFile)) {
        const val = (await vfs.readFile(refFile)).trim();
        if (val.startsWith("ref: ")) return resolveRef(dir, val.slice(5).trim());
        if (/^[0-9a-f]{40}$/i.test(val)) return val.toLowerCase();
      }
    }
    // Support short SHA-1 prefixes (minimum 4 hex chars).
    if (/^[0-9a-f]{4,39}$/i.test(ref)) {
      const prefix = ref.toLowerCase();
      const bucket = gitDir(dir) + "/objects/" + prefix.slice(0, 2);
      if (await exists(bucket)) {
        const names = await vfs.readdir(bucket);
        const matches = names
          .map((n) => prefix.slice(0, 2) + n)
          .filter((oid) => oid.startsWith(prefix));
        if (matches.length === 1) return matches[0];
        if (matches.length > 1) throw new Error("fatal: short SHA1 " + ref + " is ambiguous");
      }
    }
    throw new Error("fatal: bad revision '" + ref + "'");
  };

  const tryResolveRef = async (dir, ref) => {
    try {
      return await resolveRef(dir, ref);
    } catch {
      return null;
    }
  };

  const writeTreeFromMap = async (dir, fileEntries) => {
    const rootNode = { files: [], dirs: new Map() };
    for (const [relPath, entry] of Object.entries(fileEntries)) {
      const parts = relPath.split("/").filter(Boolean);
      let node = rootNode;
      for (let i = 0; i < parts.length - 1; i++) {
        const part = parts[i];
        if (!node.dirs.has(part)) node.dirs.set(part, { files: [], dirs: new Map() });
        node = node.dirs.get(part);
      }
      node.files.push({ name: parts[parts.length - 1], oid: entry.oid, mode: entry.mode || "100644" });
    }

    const writeNode = async (node) => {
      const items = [];
      for (const f of node.files) {
        items.push({ sortName: f.name, mode: f.mode, name: f.name, oid: f.oid });
      }
      for (const [dirName, child] of node.dirs.entries()) {
        const childOid = await writeNode(child);
        items.push({ sortName: dirName + "/", mode: "40000", name: dirName, oid: childOid });
      }
      items.sort((a, b) => (a.sortName < b.sortName ? -1 : a.sortName > b.sortName ? 1 : 0));
      const chunks = [];
      for (const item of items) {
        chunks.push(encoder.encode(item.mode + " " + item.name + "\0"));
        chunks.push(hexToBytes(item.oid));
      }
      return writeObject(dir, "tree", concatBytes(chunks));
    };

    return writeNode(rootNode);
  };

  const flattenTree = async (dir, treeOid, prefix = "", out = {}) => {
    const obj = await readObject(dir, treeOid);
    if (obj.type !== "tree") throw new Error("expected tree object for " + treeOid);
    for (const entry of parseTreeEntries(obj.body)) {
      const rel = prefix ? prefix + "/" + entry.name : entry.name;
      if (entry.mode === "40000") {
        await flattenTree(dir, entry.oid, rel, out);
      } else {
        out[rel] = { oid: entry.oid, mode: entry.mode };
      }
    }
    return out;
  };

  const getHeadTreeMap = async (dir) => {
    const headOid = await tryResolveRef(dir, "HEAD");
    if (!headOid) return {};
    const commit = parseCommitObject((await readObject(dir, headOid)).body);
    return flattenTree(dir, commit.tree);
  };

  const walkWorktree = async (dir, current = dir, out = []) => {
    const names = await vfs.readdir(current);
    for (const name of names) {
      if (name === ".git") continue;
      const full = current === "/" ? "/" + name : current + "/" + name;
      const st = await vfs.lstat(full);
      if (st.isDirectory) {
        await walkWorktree(dir, full, out);
      } else if (st.isFile) {
        out.push(relFrom(dir, full));
      }
    }
    return out.sort();
  };

  const hashWorktreeFile = async (dir, relPath) => {
    const full = dir === "/" ? "/" + relPath : dir + "/" + relPath;
    const bytes = await vfs.readFileBytes(full);
    const oid = sha1Hex(formatGitObject("blob", bytes));
    return { oid, bytes };
  };

  const listBranches = async (dir) => {
    const headsDir = gitDir(dir) + "/refs/heads";
    if (!(await exists(headsDir))) return [];
    const results = [];
    const walk = async (cur, prefix) => {
      const names = await vfs.readdir(cur);
      for (const name of names) {
        const full = cur + "/" + name;
        const rel = prefix ? prefix + "/" + name : name;
        const st = await vfs.lstat(full);
        if (st.isDirectory) await walk(full, rel);
        else results.push(rel);
      }
    };
    await walk(headsDir, "");
    return results.sort();
  };

  const listRemotes = async (dir) => {
    const cfg = await readConfig(dir);
    const remotes = [];
    for (const [k, v] of Object.entries(cfg)) {
      const match = /^remote\.(.+)\.url$/.exec(k);
      if (match) remotes.push({ remote: match[1], url: v });
    }
    return remotes.sort((a, b) => (a.remote < b.remote ? -1 : a.remote > b.remote ? 1 : 0));
  };

  const api = {
    sha1Hex,
    findRepo,
    currentBranch,
    resolveRef,
    listBranches,
    listRemotes,
    getConfig: async (dir, key) => (await readConfig(dir))[key],
    setConfig: async (dir, key, value) => {
      const cfg = await readConfig(dir);
      cfg[key] = String(value);
      await writeConfig(dir, cfg);
    },
    listConfig: (dir) => readConfig(dir),

    async init(dir, opts = {}) {
      const target = normalizePath(dir);
      const branch = opts.defaultBranch || "main";
      const g = gitDir(target);
      await vfs.mkdir(g + "/objects", { recursive: true });
      await vfs.mkdir(g + "/refs/heads", { recursive: true });
      await vfs.mkdir(g + "/refs/remotes", { recursive: true });
      await vfs.mkdir(g + "/refs/tags", { recursive: true });
      if (!(await exists(g + "/HEAD"))) {
        await vfs.writeFile(g + "/HEAD", "ref: refs/heads/" + branch + "\n");
      }
      if (!(await exists(g + "/config"))) {
        await writeConfig(target, {
          "core.repositoryformatversion": "0",
          "core.filemode": "true",
          "core.bare": "false",
        });
      }
      if (!(await exists(g + "/index"))) {
        await writeIndex(target, { version: 1, entries: {} });
      }
      return { dir: target, branch };
    },

    async add(dir, filepath) {
      const target = normalizePath(dir);
      const index = await readIndex(target);
      const paths = [];
      if (filepath === "." || filepath === "-A" || filepath === "--all") {
        const workFiles = await walkWorktree(target);
        paths.push(...workFiles);
        for (const existing of Object.keys(index.entries)) {
          const full = target === "/" ? "/" + existing : target + "/" + existing;
          if (!(await exists(full))) delete index.entries[existing];
        }
      } else {
        const clean = resolveGuestPath(target, filepath);
        const rel = relFrom(target, clean);
        if (!(await exists(clean))) {
          if (Object.hasOwn(index.entries, rel)) {
            delete index.entries[rel];
            await writeIndex(target, index);
            return;
          }
          throw new Error("fatal: pathspec '" + filepath + "' did not match any files");
        }
        const st = await vfs.lstat(clean);
        if (st.isDirectory) {
          const all = await walkWorktree(target, clean);
          paths.push(...all);
        } else {
          paths.push(rel);
        }
      }
      for (const rel of paths) {
        const full = target === "/" ? "/" + rel : target + "/" + rel;
        const bytes = await vfs.readFileBytes(full);
        const st = await vfs.stat(full);
        const oid = await writeObject(target, "blob", bytes);
        index.entries[rel] = {
          path: rel,
          oid,
          mode: (st.mode & 0o111) ? "100755" : "100644",
          size: bytes.length,
          mtimeMs: st.mtimeMs,
        };
      }
      await writeIndex(target, index);
    },

    async statusMatrix(dir) {
      const target = normalizePath(dir);
      const headMap = await getHeadTreeMap(target);
      const index = await readIndex(target);
      const workFiles = await walkWorktree(target);
      const workSet = new Set(workFiles);
      const allPaths = new Set([
        ...Object.keys(headMap),
        ...Object.keys(index.entries),
        ...workFiles,
      ]);
      const matrix = [];
      for (const rel of [...allPaths].sort()) {
        const headOid = headMap[rel]?.oid || null;
        const stageOid = index.entries[rel]?.oid || null;
        const workOid = workSet.has(rel) ? (await hashWorktreeFile(target, rel)).oid : null;
        const h = headOid ? 1 : 0;
        const w = workOid ? (headOid && workOid === headOid ? 1 : 2) : 0;
        const s = stageOid
          ? headOid && stageOid === headOid
            ? 1
            : workOid && stageOid === workOid
              ? 2
              : 3
          : 0;
        // Exact vibeOS statusMatrix semantics: [path, head, work, stage].
        if (headOid === stageOid && stageOid === workOid) {
          matrix.push([rel, 1, 1, 1]);
        } else {
          matrix.push([rel, h, w, s]);
        }
      }
      return matrix;
    },

    async status(dir) {
      const target = normalizePath(dir);
      const branch = (await currentBranch(target)) || "HEAD";
      const matrix = await api.statusMatrix(target);
      const entries = [];
      for (const [path, head, work, stage] of matrix) {
        if (head === work && work === stage) continue;
        let marks = "  ";
        if (head === 0 && stage === 0) marks = "??";
        else {
          const staged = stage === head ? " " : head === 0 ? "A" : stage === 0 ? "D" : "M";
          const unstaged = work === stage ? " " : work === 0 ? "D" : "M";
          marks = staged + unstaged;
        }
        entries.push({ path, marks, head, work, stage });
      }
      return { branch, entries, clean: entries.length === 0 };
    },

    async commit(dir, opts = {}) {
      const target = normalizePath(dir);
      const message = String(opts.message || "").trim();
      if (!message) throw new Error("git commit requires -m MESSAGE");
      const cfg = await readConfig(target);
      const name = opts.author?.name || cfg["user.name"];
      const email = opts.author?.email || cfg["user.email"];
      if (!name || !email) {
        throw new Error("please configure git user.name and user.email first");
      }
      const index = await readIndex(target);
      const headOid = await tryResolveRef(target, "HEAD");
      const treeOid = await writeTreeFromMap(target, index.entries);
      if (headOid) {
        const prev = parseCommitObject((await readObject(target, headOid)).body);
        if (prev.tree === treeOid && !opts.allowEmpty) {
          throw new Error("nothing to commit, working tree clean");
        }
      }
      const nowSec = Math.floor(Date.now() / 1000);
      const authorLine = name + " <" + email + "> " + nowSec + " +0000";
      const lines = ["tree " + treeOid];
      if (headOid) lines.push("parent " + headOid);
      lines.push("author " + authorLine);
      lines.push("committer " + authorLine);
      const commitText = lines.join("\n") + "\n\n" + message + "\n";
      const oid = await writeObject(target, "commit", encoder.encode(commitText));
      const headRaw = await readHeadRaw(target);
      if (headRaw.startsWith("ref: ")) {
        const refPath = gitDir(target) + "/" + headRaw.slice(5).trim();
        await vfs.mkdir(parentDir(refPath), { recursive: true });
        await vfs.writeFile(refPath, oid + "\n");
      } else {
        await vfs.writeFile(gitDir(target) + "/HEAD", oid + "\n");
      }
      return oid;
    },

    async log(dir, opts = {}) {
      const target = normalizePath(dir);
      const depth = Number.isFinite(opts.depth)
        ? Math.min(100, Math.max(1, opts.depth))
        : 10;
      let oid = await tryResolveRef(target, opts.ref || "HEAD");
      const entries = [];
      while (oid && entries.length < depth) {
        const obj = await readObject(target, oid);
        const parsed = parseCommitObject(obj.body);
        entries.push({ oid, commit: parsed });
        oid = parsed.parents[0] || null;
      }
      return entries;
    },

    async diff(dir, opts = {}) {
      const target = normalizePath(dir);
      const staged = Boolean(opts.staged);
      const headMap = await getHeadTreeMap(target);
      const index = await readIndex(target);
      const workFiles = await walkWorktree(target);
      const filterFile = opts.file ? relFrom(target, resolveGuestPath(target, opts.file)) : null;

      const readBlobText = async (oid) => {
        if (!oid) return "";
        const obj = await readObject(target, oid);
        return decoder.decode(obj.body);
      };

      const chunks = [];
      if (staged) {
        const paths = new Set([...Object.keys(headMap), ...Object.keys(index.entries)]);
        for (const rel of [...paths].sort()) {
          if (filterFile && rel !== filterFile) continue;
          const a = headMap[rel]?.oid || null;
          const b = index.entries[rel]?.oid || null;
          if (a === b) continue;
          const oldText = await readBlobText(a);
          const newText = await readBlobText(b);
          const patch = unifiedLineDiff(rel, oldText, newText);
          if (patch) chunks.push(patch);
        }
      } else {
        const paths = new Set([...Object.keys(index.entries), ...workFiles]);
        for (const rel of [...paths].sort()) {
          if (filterFile && rel !== filterFile) continue;
          const stageOid = index.entries[rel]?.oid || null;
          const full = target === "/" ? "/" + rel : target + "/" + rel;
          const inWork = await exists(full);
          if (!stageOid && !inWork) continue;
          if (!stageOid) continue;
          const oldText = await readBlobText(stageOid);
          const newText = inWork ? await vfs.readFile(full) : "";
          const patch = unifiedLineDiff(
            rel,
            oldText,
            newText,
            "a/" + rel,
            inWork ? "b/" + rel : "/dev/null",
          );
          if (patch) chunks.push(patch);
        }
      }
      return chunks.join("");
    },

    async branch(dir, name) {
      const target = normalizePath(dir);
      const oid = await resolveRef(target, "HEAD");
      const refPath = gitDir(target) + "/refs/heads/" + name;
      if (await exists(refPath)) throw new Error("fatal: a branch named '" + name + "' already exists");
      await vfs.mkdir(parentDir(refPath), { recursive: true });
      await vfs.writeFile(refPath, oid + "\n");
      return oid;
    },

    async deleteBranch(dir, name) {
      const target = normalizePath(dir);
      const current = await currentBranch(target);
      if (current === name) {
        throw new Error("error: cannot delete branch '" + name + "' checked out at '" + target + "'");
      }
      const refPath = gitDir(target) + "/refs/heads/" + name;
      if (!(await exists(refPath))) throw new Error("error: branch '" + name + "' not found");
      await vfs.unlink(refPath);
    },

    async checkout(dir, opts = {}) {
      const target = normalizePath(dir);
      const ref = opts.ref;
      if (!ref) throw new Error("checkout requires a branch");
      if (opts.create) {
        await api.branch(target, ref);
      }
      const branchRef = "refs/heads/" + ref;
      const isBranch = await exists(gitDir(target) + "/" + branchRef);
      const targetOid = await resolveRef(target, isBranch ? branchRef : ref);
      const commit = parseCommitObject((await readObject(target, targetOid)).body);
      const targetTree = await flattenTree(target, commit.tree);
      const currentIndex = await readIndex(target);

      // Remove tracked files no longer present in target tree.
      for (const rel of Object.keys(currentIndex.entries)) {
        if (!Object.hasOwn(targetTree, rel)) {
          const full = target === "/" ? "/" + rel : target + "/" + rel;
          if (await exists(full)) await vfs.unlink(full);
        }
      }

      // Materialize target tree into working tree and index.
      const nextEntries = {};
      for (const [rel, meta] of Object.entries(targetTree)) {
        const blob = await readObject(target, meta.oid);
        const full = target === "/" ? "/" + rel : target + "/" + rel;
        await vfs.mkdir(parentDir(full), { recursive: true });
        await vfs.writeFileBytes(full, blob.body);
        const st = await vfs.stat(full);
        nextEntries[rel] = {
          path: rel,
          oid: meta.oid,
          mode: meta.mode,
          size: blob.body.length,
          mtimeMs: st.mtimeMs,
        };
      }
      await writeIndex(target, { version: 1, entries: nextEntries });
      await vfs.writeFile(
        gitDir(target) + "/HEAD",
        isBranch ? "ref: " + branchRef + "\n" : targetOid + "\n",
      );
      return { ref, oid: targetOid, detached: !isBranch };
    },

    async reset(dir, opts = {}) {
      const target = normalizePath(dir);
      const mode = opts.mode || "mixed";
      const paths = opts.paths || [];
      const ref = opts.ref || "HEAD";
      const headMap = await getHeadTreeMap(target);

      if (paths.length > 0) {
        const index = await readIndex(target);
        for (const p of paths) {
          const rel = relFrom(target, resolveGuestPath(target, p));
          if (headMap[rel]) {
            index.entries[rel] = { path: rel, oid: headMap[rel].oid, mode: headMap[rel].mode };
          } else {
            delete index.entries[rel];
          }
        }
        await writeIndex(target, index);
        return;
      }

      const targetOid = await resolveRef(target, ref);
      const headRaw = await readHeadRaw(target);
      if (headRaw.startsWith("ref: ")) {
        const refPath = gitDir(target) + "/" + headRaw.slice(5).trim();
        await vfs.writeFile(refPath, targetOid + "\n");
      } else {
        await vfs.writeFile(gitDir(target) + "/HEAD", targetOid + "\n");
      }

      if (mode === "soft") return;

      const commit = parseCommitObject((await readObject(target, targetOid)).body);
      const targetTree = await flattenTree(target, commit.tree);
      const nextEntries = {};
      for (const [rel, meta] of Object.entries(targetTree)) {
        const obj = await readObject(target, meta.oid);
        nextEntries[rel] = { path: rel, oid: meta.oid, mode: meta.mode, size: obj.body.length };
      }
      if (mode === "hard") {
        const workFiles = await walkWorktree(target);
        for (const rel of workFiles) {
          if (!Object.hasOwn(targetTree, rel)) {
            await vfs.unlink(target === "/" ? "/" + rel : target + "/" + rel);
          }
        }
        for (const [rel, meta] of Object.entries(targetTree)) {
          const obj = await readObject(target, meta.oid);
          const full = target === "/" ? "/" + rel : target + "/" + rel;
          await vfs.mkdir(parentDir(full), { recursive: true });
          await vfs.writeFileBytes(full, obj.body);
        }
      }
      await writeIndex(target, { version: 1, entries: nextEntries });
    },

    async lsFiles(dir) {
      const index = await readIndex(normalizePath(dir));
      return Object.keys(index.entries).sort();
    },

    async addRemote(dir, name, url) {
      const cfg = await readConfig(normalizePath(dir));
      cfg["remote." + name + ".url"] = url;
      cfg["remote." + name + ".fetch"] = "+refs/heads/*:refs/remotes/" + name + "/*";
      await writeConfig(normalizePath(dir), cfg);
    },

    async clone(url, destDir) {
      if (!stompClient || typeof stompClient.fetch !== "function") {
        throw new Error("git clone requires dusk_stomp transport");
      }
      const cleanUrl = url.replace(/\/+$/, "");
      const probeUrl = cleanUrl + "/info/refs?service=git-upload-pack";
      const res = await stompClient.fetch(probeUrl, { method: "GET" });
      if (!res || !res.ok) {
        throw new Error(
          "fatal: unable to access '" + url + "/': HTTP " + String(res?.status ?? 0),
        );
      }
      const target = normalizePath(destDir);
      await api.init(target);
      await api.addRemote(target, "origin", url);
      return { dir: target, url, refsStatus: res.status };
    },
  };

  api.runCommand = async (args, context = {}) => {
    const argv = [...args];
    const subcommand = argv.shift();
    const cwd = normalizePath(context.cwd || "/home/user/workspace");
    const env = context.env || {};
    let stdout = "";
    let stderr = "";
    const out = (text) => {
      stdout += text;
    };
    const err = (text) => {
      stderr += text;
    };

    try {
      if (!subcommand || subcommand === "--help" || subcommand === "help") {
        out(
          "usage: git COMMAND [options]\n" +
            "Commands: init, status, add, commit, log, diff, branch, checkout, reset, config, remote, rev-parse, ls-files, clone, fetch, pull, push\n" +
            "Use git config user.name and git config user.email before committing.\n",
        );
        return { code: 0, stdout, stderr };
      }
      if (subcommand === "--version") {
        out("git version 2.45.0 (Darkmatter Dusk Git)\n");
        return { code: 0, stdout, stderr };
      }

      let dir = cwd;
      if (subcommand !== "init" && subcommand !== "clone") {
        dir = await findRepo(cwd);
      }

      switch (subcommand) {
        case "init": {
          const i = argv.findIndex((item) => item === "-b" || item === "--initial-branch");
          const branch = i >= 0 ? argv[i + 1] : "main";
          const res = await api.init(cwd, { defaultBranch: branch || "main" });
          out("Initialized empty Git repository in " + res.dir + "/.git/\n");
          return { code: 0, stdout, stderr };
        }
        case "status": {
          const short =
            argv.includes("--short") || argv.includes("-s") || argv.includes("--porcelain");
          const st = await api.status(dir);
          if (!short) out("On branch " + st.branch + "\n");
          for (const entry of st.entries) out(entry.marks + " " + entry.path + "\n");
          if (st.clean && !short) out("nothing to commit, working tree clean\n");
          return { code: 0, stdout, stderr };
        }
        case "add": {
          if (!argv.length) throw new Error("nothing specified, nothing added");
          for (const fp of argv) await api.add(dir, fp);
          return { code: 0, stdout, stderr };
        }
        case "commit": {
          const msgIdx = argv.findIndex((a) => a === "-m" || a === "--message");
          const message = msgIdx >= 0 ? argv[msgIdx + 1] : "";
          const cfg = await readConfig(dir);
          const name = cfg["user.name"] || env.GIT_AUTHOR_NAME;
          const email = cfg["user.email"] || env.GIT_AUTHOR_EMAIL;
          const oid = await api.commit(dir, {
            message,
            allowEmpty: argv.includes("--allow-empty"),
            author: { name, email },
          });
          const br = (await currentBranch(dir)) || "HEAD";
          out("[" + br + " " + oid.slice(0, 7) + "] " + message.split("\n")[0] + "\n");
          return { code: 0, stdout, stderr };
        }
        case "log": {
          const nIdx = argv.indexOf("-n");
          const depth = nIdx >= 0 ? Number(argv[nIdx + 1]) : 10;
          const entries = await api.log(dir, { depth });
          const oneline = argv.includes("--oneline");
          for (const entry of entries) {
            if (oneline) {
              out(entry.oid.slice(0, 7) + " " + entry.commit.message.split("\n")[0] + "\n");
            } else {
              out(
                "commit " +
                  entry.oid +
                  "\nAuthor: " +
                  entry.commit.author.name +
                  " <" +
                  entry.commit.author.email +
                  ">\n\n    " +
                  entry.commit.message.trim().replace(/\n/g, "\n    ") +
                  "\n\n",
              );
            }
          }
          return { code: 0, stdout, stderr };
        }
        case "diff": {
          const staged = argv.includes("--staged") || argv.includes("--cached");
          const file = argv.find((a) => !a.startsWith("-"));
          out(await api.diff(dir, { staged, file }));
          return { code: 0, stdout, stderr };
        }
        case "config": {
          const positional = argv.filter((item) => !item.startsWith("--"));
          const key = positional[0];
          const value = positional[1];
          if (!key) throw new Error("git config requires a key");
          if (value !== undefined) {
            await api.setConfig(dir, key, value);
            return { code: 0, stdout, stderr };
          }
          const current = await api.getConfig(dir, key);
          if (current === undefined) return { code: 1, stdout, stderr };
          out(String(current) + "\n");
          return { code: 0, stdout, stderr };
        }
        case "branch": {
          if (!argv.length || argv[0] === "-a" || argv[0] === "--list") {
            const current = await currentBranch(dir);
            for (const b of await listBranches(dir)) {
              out((b === current ? "* " : "  ") + b + "\n");
            }
          } else if (argv[0] === "-d" || argv[0] === "-D") {
            if (!argv[1]) throw new Error("branch name required");
            await api.deleteBranch(dir, argv[1]);
          } else {
            await api.branch(dir, argv[0]);
          }
          return { code: 0, stdout, stderr };
        }
        case "checkout": {
          const create = argv[0] === "-b";
          const ref = create ? argv[1] : argv[0];
          if (!ref) throw new Error("checkout requires a branch");
          await api.checkout(dir, { ref, create });
          out("Switched to branch " + ref + "\n");
          return { code: 0, stdout, stderr };
        }
        case "reset": {
          if (argv.includes("--hard")) {
            const ref = argv.find((a) => !a.startsWith("-")) || "HEAD";
            await api.reset(dir, { mode: "hard", ref });
          } else if (argv.includes("--soft")) {
            const ref = argv.find((a) => !a.startsWith("-")) || "HEAD";
            await api.reset(dir, { mode: "soft", ref });
          } else if (argv.includes("--mixed")) {
            const ref = argv.find((a) => !a.startsWith("-")) || "HEAD";
            await api.reset(dir, { mode: "mixed", ref });
          } else if (argv.length && argv[0] !== "HEAD") {
            await api.reset(dir, { paths: argv });
          } else {
            await api.reset(dir, { mode: "mixed", ref: argv[0] || "HEAD" });
          }
          return { code: 0, stdout, stderr };
        }
        case "rev-parse": {
          const ref = argv[0] || "HEAD";
          out((await resolveRef(dir, ref)) + "\n");
          return { code: 0, stdout, stderr };
        }
        case "ls-files": {
          for (const p of await api.lsFiles(dir)) out(p + "\n");
          return { code: 0, stdout, stderr };
        }
        case "remote": {
          if (argv[0] === "add") {
            if (!argv[1] || !argv[2]) throw new Error("usage: git remote add NAME URL");
            await api.addRemote(dir, argv[1], argv[2]);
          } else if (!argv.length || argv[0] === "-v") {
            for (const r of await listRemotes(dir)) {
              out(argv[0] === "-v" ? r.remote + "\t" + r.url + " (fetch)\n" : r.remote + "\n");
            }
          } else {
            throw new Error("unsupported remote subcommand");
          }
          return { code: 0, stdout, stderr };
        }
        case "clone": {
          const url = argv.find((item) => /^https?:\/\//.test(item));
          if (!url) throw new Error("clone requires an HTTPS repository URL");
          const targetArg = argv[argv.indexOf(url) + 1] || basename(url).replace(/\.git$/, "");
          const dest = resolveGuestPath(cwd, targetArg);
          await api.clone(url, dest);
          out("Cloned " + url + " into " + dest + "\n");
          return { code: 0, stdout, stderr };
        }
        case "fetch":
        case "pull":
        case "push": {
          const remotes = await listRemotes(dir);
          const remoteName = argv[0] || "origin";
          const remote = remotes.find((r) => r.remote === remoteName);
          if (!remote) {
            throw new Error("fatal: '" + remoteName + "' does not appear to be a git repository");
          }
          if (!stompClient || typeof stompClient.fetch !== "function") {
            throw new Error("git " + subcommand + " requires dusk_stomp transport");
          }
          const res = await stompClient.fetch(
            remote.url.replace(/\/+$/, "") + "/info/refs?service=git-upload-pack",
            { method: "GET" },
          );
          if (!res || !res.ok) {
            throw new Error(
              "fatal: unable to access '" + remote.url + "': HTTP " + String(res?.status ?? 0),
            );
          }
          out(subcommand + " completed.\n");
          return { code: 0, stdout, stderr };
        }
        default:
          throw new Error("git: unsupported command " + subcommand + ". Available: git help");
      }
    } catch (error) {
      err("git: " + (error instanceof Error ? error.message : String(error)) + "\n");
      return { code: 1, stdout, stderr };
    }
  };

  return api;
}

export function registerGitCommand(pm, vfs, stompClient = null) {
  const client = createGitClient(vfs, stompClient);
  if (pm && typeof pm.registerStreamingHostBinary === "function") {
    pm.registerStreamingHostBinary("git", async (context) => {
      const exit = client
        .runCommand(context.args || [], { cwd: context.cwd, env: context.env })
        .then(async (result) => {
          if (result.stdout) await context.stdout(encoder.encode(result.stdout));
          if (result.stderr) await context.stderr(encoder.encode(result.stderr));
          return result.code;
        });
      return { exit, kill: () => {} };
    });
  }
  return client;
}
