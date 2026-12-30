/*
 * POSIX-like Guest Virtual Filesystem for Darkmatter / CantSeeGravity.
 * Ported from vibeOS src/dom/guestVfs.ts, src/dom/guestFs.ts, and src/dom/opfs.ts.
 *
 * Features:
 *   - POSIX errno constants and structured FsError instances
 *   - Safe path normalization blocking null bytes, ENAMETOOLONG, and root escapes
 *   - Symlinks with ELOOP cycle protection (MAX_LINK_HOPS = 40), lstat/stat/readlink/realpath
 *   - OPFS persistence with generation-tracked metadata journal, IndexedDB fallback,
 *     and in-memory FileSystemDirectoryHandle fallback for Node tests / private mode
 *   - Synthetic /proc, /dev, /sys, /etc/mtab, /bin, /home, /tmp nodes
 *   - Zero external dependencies, plain ASCII, browser + Node ESM compatible
 */

export const S_IFMT = 0o170000;
export const S_IFREG = 0o100000;
export const S_IFDIR = 0o040000;
export const S_IFLNK = 0o120000;
export const S_IFCHR = 0o020000;
export const GUEST_UID = 1000;
export const GUEST_GID = 1000;
export const DEFAULT_UMASK = 0o022;
export const HOME = "/home/user";
export const PROJECT = "/project";
export const MAX_LINK_HOPS = 40;

export const O_RDONLY = 0;
export const O_WRONLY = 1;
export const O_RDWR = 2;
export const O_ACCMODE = 3;
export const O_CREAT = 64;
export const O_EXCL = 128;
export const O_TRUNC = 512;
export const O_APPEND = 1024;
export const O_NOFOLLOW = 0o400000;

export const DESKTOP_USER = Object.freeze({ pid: 0 });

export const ERRNO = Object.freeze({
  EPERM: -1,
  ENOENT: -2,
  EIO: -5,
  EBADF: -9,
  EAGAIN: -11,
  EACCES: -13,
  EBUSY: -16,
  EEXIST: -17,
  EXDEV: -18,
  ENOTDIR: -20,
  EISDIR: -21,
  EINVAL: -22,
  ENOSPC: -28,
  EROFS: -30,
  ENAMETOOLONG: -36,
  ENOSYS: -38,
  ENOTEMPTY: -39,
  ELOOP: -40,
});

const ERRNO_DESCRIPTIONS = Object.freeze({
  EPERM: "operation not permitted",
  ENOENT: "no such file or directory",
  EIO: "i/o error",
  EBADF: "bad file descriptor",
  EAGAIN: "resource temporarily unavailable",
  EACCES: "permission denied",
  EBUSY: "resource busy or locked",
  EEXIST: "file already exists",
  EXDEV: "cross-device link not permitted",
  ENOTDIR: "not a directory",
  EISDIR: "illegal operation on a directory",
  EINVAL: "invalid argument",
  ENOSPC: "no space left on device",
  EROFS: "read-only file system",
  ENAMETOOLONG: "name too long",
  ENOSYS: "function not implemented",
  ENOTEMPTY: "directory not empty",
  ELOOP: "too many symbolic links encountered",
});

const META_NAME = ".vibeos-inodes.json";
const GENERATION_NAME = ".vibeos-inodes.gen";
const LEGACY_NAME = ".dusk-metadata.json";
const GDRIVE_STATE_NAME = ".vibeos-gdrive.json";
const TEST_ROOT_NAME = ".vibeos-fs-tests";
const RESERVED_NAMES = new Set([
  META_NAME,
  GENERATION_NAME,
  LEGACY_NAME,
  GDRIVE_STATE_NAME,
  ".TFS_STORE",
  TEST_ROOT_NAME,
]);

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const RETRIES = 8;
let opfsWarned = false;

export const isReservedRootEntry = (name) =>
  RESERVED_NAMES.has(name) || /^https?%3A%2F%2F/i.test(name);

export function fsError(code, syscall, path, detail) {
  const errno = Object.hasOwn(ERRNO, code) ? ERRNO[code] : ERRNO.EIO;
  const description = Object.hasOwn(ERRNO_DESCRIPTIONS, code)
    ? ERRNO_DESCRIPTIONS[code]
    : "i/o error";
  const suffix = path === undefined ? "" : " '" + path + "'";
  const error = new Error(
    code + ": " + (detail ?? description) + ", " + syscall + suffix,
  );
  error.code = code;
  error.errno = errno;
  error.syscall = syscall;
  if (path !== undefined) error.path = path;
  return error;
}

export const isFsError = (error) =>
  error instanceof Error &&
  typeof error.code === "string" &&
  /^E[A-Z]+$/.test(error.code);

const named = (error, name) =>
  Boolean(error && typeof error === "object" && error.name === name);

const domError = (name, message = name) => {
  if (typeof DOMException === "function") return new DOMException(message, name);
  const err = new Error(message);
  err.name = name;
  return err;
};

const translate = (error, syscall, path) => {
  if (isFsError(error)) return error;
  const name = error && typeof error === "object" ? error.name || "" : "";
  const code =
    name === "NotFoundError"
      ? "ENOENT"
      : name === "TypeMismatchError"
        ? "ENOTDIR"
        : name === "QuotaExceededError"
          ? "ENOSPC"
          : name === "InvalidModificationError"
            ? "ENOTEMPTY"
            : name === "NoModificationAllowedError"
              ? "EBUSY"
              : name === "SecurityError"
                ? "EACCES"
                : "EIO";
  const translated = fsError(
    code,
    syscall,
    path,
    code === "EIO" ? "i/o error (" + (name || String(error)) + ")" : undefined,
  );
  translated.cause = error;
  return translated;
};

export function normalizePath(path) {
  if (typeof path !== "string") {
    throw new TypeError('The "path" argument must be of type string');
  }
  if (path.includes("\0")) {
    throw fsError("EINVAL", "open", path, "path contains a null byte");
  }
  const parts = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      parts.pop();
    } else {
      if (part.length > 255) throw fsError("ENAMETOOLONG", "open", path);
      parts.push(part);
    }
  }
  return "/" + parts.join("/");
}

export function resolveGuestPath(cwd, target, home = HOME) {
  if (typeof target !== "string") {
    throw new TypeError('The "path" argument must be of type string');
  }
  let expanded = target;
  if (expanded === "~") expanded = home;
  else if (expanded.startsWith("~/")) expanded = home + expanded.slice(1);
  if (expanded.startsWith("/")) return normalizePath(expanded);
  const base = cwd && cwd.startsWith("/") ? cwd : "/";
  return normalizePath(base + "/" + expanded);
}

export function assertWithinRoot(path, root) {
  const cleanRoot = normalizePath(root);
  const cleanPath = normalizePath(path);
  if (cleanRoot === "/") return cleanPath;
  if (cleanPath === cleanRoot || cleanPath.startsWith(cleanRoot + "/")) {
    return cleanPath;
  }
  throw fsError(
    "EACCES",
    "open",
    path,
    "path escapes root '" + cleanRoot + "'",
  );
}

const under = (path, prefix) =>
  path === prefix || path.startsWith(prefix === "/" ? "/" : prefix + "/");
const parentOf = (path) => path.slice(0, path.lastIndexOf("/")) || "/";
const baseOf = (path) => path.slice(path.lastIndexOf("/") + 1);
const joinPath = (parent, name) =>
  parent === "/" ? "/" + name : parent + "/" + name;

const hashPath = (path) => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < path.length; i++) {
    hash ^= path.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash || 1;
};

const backoff = (attempt) =>
  new Promise((resolve) => setTimeout(resolve, attempt));

const makeUuid = () => {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

const randomBytes = (count) => {
  const out = new Uint8Array(count);
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.getRandomValues === "function"
  ) {
    crypto.getRandomValues(out);
    return out;
  }
  for (let i = 0; i < count; i++) out[i] = Math.floor(Math.random() * 256);
  return out;
};

const latin = (bytes) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 8192) {
    text += String.fromCharCode(
      ...bytes.subarray(i, Math.min(bytes.length, i + 8192)),
    );
  }
  return text;
};

const toBytes = async (chunk) => {
  if (typeof chunk === "string") return encoder.encode(chunk);
  if (chunk instanceof Uint8Array) {
    return new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength).slice();
  }
  if (ArrayBuffer.isView(chunk)) {
    return new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength).slice();
  }
  if (chunk instanceof ArrayBuffer) return new Uint8Array(chunk).slice();
  if (typeof Blob !== "undefined" && chunk instanceof Blob) {
    return new Uint8Array(await chunk.arrayBuffer());
  }
  if (chunk && typeof chunk === "object" && chunk.type === "write" && "data" in chunk) {
    return toBytes(chunk.data);
  }
  return new Uint8Array(0);
};

class MemoryFileHandle {
  constructor(name, initialData = new Uint8Array(0), initialModified = Date.now()) {
    this.kind = "file";
    this.name = name;
    this._data = initialData.slice();
    this._lastModified = initialModified;
  }

  async isSameEntry(other) {
    return other === this;
  }

  async getFile() {
    const copy = this._data.slice();
    const self = this;
    if (typeof File === "function") {
      return new File([copy], self.name, { lastModified: self._lastModified });
    }
    return {
      name: self.name,
      size: copy.byteLength,
      lastModified: self._lastModified,
      arrayBuffer: async () => copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength),
      text: async () => decoder.decode(copy),
    };
  }

  async createWritable(options) {
    let buffer = options?.keepExistingData ? this._data.slice() : new Uint8Array(0);
    let offset = 0;
    let closed = false;

    const ensureOpen = () => {
      if (closed) throw domError("InvalidStateError", "Writable stream is already closed");
    };

    const writeAt = (bytes, pos) => {
      const end = pos + bytes.byteLength;
      if (end > buffer.byteLength) {
        const next = new Uint8Array(end);
        next.set(buffer);
        buffer = next;
      }
      buffer.set(bytes, pos);
      offset = end;
    };

    const seekImpl = async (position) => {
      ensureOpen();
      if (typeof position !== "number" || !Number.isFinite(position) || position < 0) {
        throw domError("SyntaxError", "Invalid seek position");
      }
      offset = Math.trunc(position);
    };

    const truncateImpl = async (size) => {
      ensureOpen();
      if (typeof size !== "number" || !Number.isFinite(size) || size < 0) {
        throw domError("SyntaxError", "Invalid truncate size");
      }
      const targetSize = Math.trunc(size);
      if (targetSize < buffer.byteLength) {
        buffer = buffer.slice(0, targetSize);
      } else if (targetSize > buffer.byteLength) {
        const next = new Uint8Array(targetSize);
        next.set(buffer);
        buffer = next;
      }
      if (offset > targetSize) offset = targetSize;
    };

    return {
      write: async (data) => {
        ensureOpen();
        if (
          data &&
          typeof data === "object" &&
          !(data instanceof ArrayBuffer) &&
          !ArrayBuffer.isView(data) &&
          !(typeof Blob !== "undefined" && data instanceof Blob) &&
          "type" in data
        ) {
          if (data.type === "seek") {
            await seekImpl(data.position);
            return;
          }
          if (data.type === "truncate") {
            await truncateImpl(data.size);
            return;
          }
          if (data.type === "write") {
            let pos = offset;
            if (data.position !== undefined) {
              if (typeof data.position !== "number" || !Number.isFinite(data.position) || data.position < 0) {
                throw domError("SyntaxError", "Invalid write position");
              }
              pos = Math.trunc(data.position);
            }
            writeAt(await toBytes(data.data), pos);
            return;
          }
          throw domError("SyntaxError", "Unsupported write chunk command");
        }
        writeAt(await toBytes(data), offset);
      },
      seek: seekImpl,
      truncate: truncateImpl,
      close: async () => {
        if (closed) return;
        closed = true;
        this._data = buffer;
        this._lastModified = Date.now();
      },
      abort: async () => {
        closed = true;
        buffer = new Uint8Array(0);
        offset = 0;
      },
    };
  }
}

class MemoryDirectoryHandle {
  constructor(name = "") {
    this.kind = "directory";
    this.name = name;
    this._children = new Map();
  }

  async isSameEntry(other) {
    return other === this;
  }

  async getDirectoryHandle(name, options = {}) {
    const existing = this._children.get(name);
    if (existing?.kind === "directory") return existing;
    if (existing) throw domError("TypeMismatchError");
    if (!options.create) throw domError("NotFoundError");
    const created = new MemoryDirectoryHandle(name);
    this._children.set(name, created);
    return created;
  }

  async getFileHandle(name, options = {}) {
    const existing = this._children.get(name);
    if (existing?.kind === "file") return existing;
    if (existing) throw domError("TypeMismatchError");
    if (!options.create) throw domError("NotFoundError");
    const created = new MemoryFileHandle(name);
    this._children.set(name, created);
    return created;
  }

  async removeEntry(name, options = {}) {
    const existing = this._children.get(name);
    if (!existing) throw domError("NotFoundError");
    if (existing.kind === "directory" && existing._children.size > 0 && !options.recursive) {
      throw domError("InvalidModificationError");
    }
    this._children.delete(name);
  }

  async resolve(possibleDescendant) {
    if (possibleDescendant === this) return [];
    for (const [childName, child] of this._children) {
      if (child === possibleDescendant) return [childName];
      if (child.kind === "directory") {
        const nested = await child.resolve(possibleDescendant);
        if (nested) return [childName, ...nested];
      }
    }
    return null;
  }

  async *entries() {
    for (const [childName, child] of [...this._children]) {
      yield [childName, child];
    }
  }

  async *keys() {
    for (const childName of [...this._children.keys()]) {
      yield childName;
    }
  }

  async *values() {
    for (const child of [...this._children.values()]) {
      yield child;
    }
  }

  [Symbol.asyncIterator]() {
    return this.entries();
  }
}

export function createMemoryDirectoryHandle(name = "") {
  return new MemoryDirectoryHandle(name);
}

export async function safeGetOpfsDirectory() {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.getDirectory !== "function"
  ) {
    return null;
  }
  try {
    return await navigator.storage.getDirectory();
  } catch (error) {
    if (!opfsWarned) {
      opfsWarned = true;
      if (typeof console !== "undefined" && typeof console.warn === "function") {
        console.warn("CSGDusk: OPFS unavailable; falling back to next storage backend", error);
      }
    }
    return null;
  }
}

export function resetOpfsWarningForTests() {
  opfsWarned = false;
}

/*
 * Lightweight IndexedDB-backed DirectoryHandle fallback for browsers where OPFS
 * is unavailable or restricted, keeping the exact same FileSystemDirectoryHandle API.
 */
function openIdbDatabase(dbName) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (fn, val) => {
      if (settled) return;
      settled = true;
      fn(val);
    };
    const req = indexedDB.open(dbName, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("entries")) {
        db.createObjectStore("entries", { keyPath: "path" });
      }
    };
    req.onblocked = () => {
      done(reject, domError("InvalidStateError", "IndexedDB open blocked by another connection"));
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        try { db.close(); } catch {}
      };
      done(resolve, db);
    };
    req.onerror = () => done(reject, req.error || new Error("IndexedDB open failed"));
  });
}

function deleteIdbDatabase(dbName) {
  return new Promise((resolve) => {
    if (typeof indexedDB === "undefined" || !indexedDB || typeof indexedDB.deleteDatabase !== "function") {
      resolve(false);
      return;
    }
    try {
      const req = indexedDB.deleteDatabase(dbName);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
      req.onblocked = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

function normalizeIdbBytes(raw) {
  if (raw instanceof Uint8Array) return raw.slice();
  if (ArrayBuffer.isView(raw)) {
    return new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength).slice();
  }
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw.slice(0));
  if (Array.isArray(raw)) return Uint8Array.from(raw);
  return new Uint8Array(0);
}

function idbGet(db, path) {
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction("entries", "readonly");
    } catch (err) {
      reject(err);
      return;
    }
    const req = tx.objectStore("entries").get(path);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error || tx.error || new Error("IndexedDB get failed"));
    tx.onabort = () => reject(tx.error || req.error || new Error("IndexedDB get aborted"));
  });
}

function idbPut(db, record) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    let tx;
    try {
      tx = db.transaction("entries", "readwrite");
    } catch (err) {
      fail(err);
      return;
    }
    const req = tx.objectStore("entries").put(record);
    req.onerror = () => fail(req.error || tx.error || new Error("IndexedDB put failed"));
    tx.onerror = () => fail(tx.error || req.error || new Error("IndexedDB put failed"));
    tx.onabort = () => fail(tx.error || req.error || domError("QuotaExceededError", "IndexedDB put aborted"));
    tx.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
  });
}

function idbDelete(db, path) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    let tx;
    try {
      tx = db.transaction("entries", "readwrite");
    } catch (err) {
      fail(err);
      return;
    }
    const req = tx.objectStore("entries").delete(path);
    req.onerror = () => fail(req.error || tx.error || new Error("IndexedDB delete failed"));
    tx.onerror = () => fail(tx.error || req.error || new Error("IndexedDB delete failed"));
    tx.onabort = () => fail(tx.error || req.error || new Error("IndexedDB delete aborted"));
    tx.oncomplete = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
  });
}

function idbAllKeys(db) {
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction("entries", "readonly");
    } catch (err) {
      reject(err);
      return;
    }
    const req = tx.objectStore("entries").getAllKeys();
    req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
    req.onerror = () => reject(req.error || tx.error || new Error("IndexedDB getAllKeys failed"));
    tx.onabort = () => reject(tx.error || req.error || new Error("IndexedDB getAllKeys aborted"));
  });
}

async function openAndEnsureIdbRoot(dbName) {
  const db = await openIdbDatabase(dbName);
  if (!db.objectStoreNames || !db.objectStoreNames.contains("entries")) {
    try { db.close(); } catch {}
    throw domError("NotFoundError", "IndexedDB entries store missing");
  }
  const existingRoot = await idbGet(db, "/");
  if (!existingRoot || existingRoot.kind !== "directory") {
    await idbPut(db, { path: "/", kind: "directory", name: "", lastModified: Date.now() });
  }
  return db;
}

export async function createIndexedDbDirectoryHandle(dbName = "csg-dusk-vfs-v1") {
  if (typeof indexedDB === "undefined" || !indexedDB || typeof indexedDB.open !== "function") {
    return null;
  }
  let db;
  try {
    db = await openAndEnsureIdbRoot(dbName);
  } catch {
    // Recover once from a corrupted or schema-mismatched IndexedDB store.
    const deleted = await deleteIdbDatabase(dbName);
    if (!deleted) return null;
    try {
      db = await openAndEnsureIdbRoot(dbName);
    } catch {
      return null;
    }
  }

  const makeFileHandle = (fullPath, name) => ({
    kind: "file",
    name,
    async isSameEntry(other) {
      return Boolean(other && other.kind === "file" && other._fullPath === fullPath);
    },
    _fullPath: fullPath,
    async getFile() {
      const rec = await idbGet(db, fullPath);
      if (!rec || rec.kind !== "file") throw domError("NotFoundError");
      const bytes = normalizeIdbBytes(rec.data);
      const lastModified = typeof rec.lastModified === "number" && Number.isFinite(rec.lastModified)
        ? rec.lastModified
        : Date.now();
      if (typeof File === "function") {
        return new File([bytes], name, { lastModified });
      }
      return {
        name,
        size: bytes.byteLength,
        lastModified,
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
        text: async () => decoder.decode(bytes),
      };
    },
    async createWritable(options) {
      let buffer = new Uint8Array(0);
      if (options?.keepExistingData) {
        const rec = await idbGet(db, fullPath);
        if (rec?.data) buffer = normalizeIdbBytes(rec.data);
      }
      let offset = 0;
      let closed = false;
      const writeAt = (bytes, pos) => {
        const end = pos + bytes.byteLength;
        if (end > buffer.byteLength) {
          const next = new Uint8Array(end);
          next.set(buffer);
          buffer = next;
        }
        buffer.set(bytes, pos);
        offset = end;
      };
      return {
        write: async (data) => {
          if (closed) throw domError("InvalidStateError");
          writeAt(await toBytes(data), offset);
        },
        seek: async (pos) => {
          if (closed) throw domError("InvalidStateError");
          offset = Math.max(0, Math.trunc(pos));
        },
        truncate: async (size) => {
          if (closed) throw domError("InvalidStateError");
          const target = Math.max(0, Math.trunc(size));
          if (target < buffer.byteLength) buffer = buffer.slice(0, target);
          else if (target > buffer.byteLength) {
            const next = new Uint8Array(target);
            next.set(buffer);
            buffer = next;
          }
          if (offset > target) offset = target;
        },
        close: async () => {
          if (closed) return;
          closed = true;
          await idbPut(db, {
            path: fullPath,
            kind: "file",
            name,
            data: buffer.slice(),
            lastModified: Date.now(),
          });
        },
        abort: async () => {
          closed = true;
          buffer = new Uint8Array(0);
        },
      };
    },
  });

  const makeDirHandle = (fullPath, name) => {
    const childPath = (childName) => (fullPath === "/" ? "/" + childName : fullPath + "/" + childName);
    const listChildNames = async () => {
      const keys = await idbAllKeys(db);
      const prefix = fullPath === "/" ? "/" : fullPath + "/";
      const out = [];
      for (const k of keys) {
        if (typeof k !== "string" || k === fullPath || !k.startsWith(prefix)) continue;
        const rest = k.slice(prefix.length);
        if (rest && !rest.includes("/")) out.push(rest);
      }
      return out.sort();
    };
    const handle = {
      kind: "directory",
      name,
      _fullPath: fullPath,
      async isSameEntry(other) {
        return Boolean(other && other.kind === "directory" && other._fullPath === fullPath);
      },
      async getDirectoryHandle(childName, options = {}) {
        const target = childPath(childName);
        const rec = await idbGet(db, target);
        if (rec?.kind === "directory") return makeDirHandle(target, childName);
        if (rec) throw domError("TypeMismatchError");
        if (!options.create) throw domError("NotFoundError");
        await idbPut(db, { path: target, kind: "directory", name: childName, lastModified: Date.now() });
        return makeDirHandle(target, childName);
      },
      async getFileHandle(childName, options = {}) {
        const target = childPath(childName);
        const rec = await idbGet(db, target);
        if (rec?.kind === "file") return makeFileHandle(target, childName);
        if (rec) throw domError("TypeMismatchError");
        if (!options.create) throw domError("NotFoundError");
        await idbPut(db, {
          path: target,
          kind: "file",
          name: childName,
          data: new Uint8Array(0),
          lastModified: Date.now(),
        });
        return makeFileHandle(target, childName);
      },
      async removeEntry(childName, options = {}) {
        const target = childPath(childName);
        const rec = await idbGet(db, target);
        if (!rec) throw domError("NotFoundError");
        if (rec.kind === "directory") {
          const keys = await idbAllKeys(db);
          const prefix = target + "/";
          const descendants = keys.filter((k) => typeof k === "string" && k.startsWith(prefix));
          if (descendants.length > 0 && !options.recursive) {
            throw domError("InvalidModificationError");
          }
          for (const desc of descendants) await idbDelete(db, desc);
        }
        await idbDelete(db, target);
      },
      async *entries() {
        for (const childName of await listChildNames()) {
          const target = childPath(childName);
          const rec = await idbGet(db, target);
          if (!rec) continue;
          yield [
            childName,
            rec.kind === "directory"
              ? makeDirHandle(target, childName)
              : makeFileHandle(target, childName),
          ];
        }
      },
      async *keys() {
        for (const childName of await listChildNames()) yield childName;
      },
      async *values() {
        for await (const [, val] of handle.entries()) yield val;
      },
      [Symbol.asyncIterator]() {
        return handle.entries();
      },
    };
    return handle;
  };

  return makeDirHandle("/", "");
}

const snapshotRace = (error) =>
  named(error, "InvalidStateError") ||
  named(error, "NotReadableError") ||
  named(error, "NotFoundError");

const readSnapshot = async (handle, read) => {
  let lastError;
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    try {
      return await read(await handle.getFile());
    } catch (error) {
      if (!snapshotRace(error)) throw error;
      lastError = error;
      await backoff(attempt);
    }
  }
  throw lastError;
};

export async function createGuestFsBackend(options = {}) {
  let ephemeral = false;
  let persistenceKind = "custom";
  let root = options.root || null;
  if (!root) {
    if (options.persistence !== "memory" && options.persistence !== "idb") {
      const opfsRoot = await safeGetOpfsDirectory();
      if (opfsRoot) {
        root = opfsRoot;
        persistenceKind = "opfs";
      }
    }
    if (!root && options.persistence !== "memory") {
      const idbRoot = await createIndexedDbDirectoryHandle(options.dbName || "csg-dusk-vfs-v1");
      if (idbRoot) {
        root = idbRoot;
        persistenceKind = "indexeddb";
      }
    }
    if (!root) {
      root = createMemoryDirectoryHandle("");
      ephemeral = true;
      persistenceKind = "memory";
    }
  }

  const lockName = options.lockName ?? "csg-dusk-guest-fs";
  const quota = options.quotaBytes ?? null;
  const hasWebLocks =
    typeof navigator !== "undefined" &&
    typeof navigator.locks?.request === "function" &&
    persistenceKind === "opfs";

  let localLockChain = Promise.resolve();
  const acquireLock = (mode, task) => {
    if (hasWebLocks) {
      return navigator.locks.request(lockName, { mode }, task);
    }
    const run = localLockChain.then(task, task);
    localLockChain = run.catch(() => {});
    return run;
  };

  let inodes = new Map();
  let generation = null;
  let usedBytes = 0;
  const listeners = new Set();
  const dirHandles = new Map();

  const emit = (event) => {
    for (const listener of listeners) {
      try {
        listener(event);
      } catch {
        // Isolate subscriber failures.
      }
    }
  };

  const forgetDirs = (path) => {
    for (const key of [...dirHandles.keys()]) {
      if (under(key, path)) dirHandles.delete(key);
    }
  };
  const rememberDir = (path, handle) => {
    if (dirHandles.size >= 8192) dirHandles.clear();
    dirHandles.set(path, handle);
  };
  const cachedAncestor = (path) => {
    for (let end = path.length; end > 0; end = path.lastIndexOf("/", end - 1)) {
      const handle = dirHandles.get(path.slice(0, end));
      if (handle) return { handle, walked: path.slice(0, end) };
    }
    return { handle: root, walked: "" };
  };

  const readText = async (name, retryMissing = false) => {
    for (let attempt = 0; ; attempt++) {
      let handle;
      try {
        handle = await root.getFileHandle(name);
      } catch (error) {
        if (!named(error, "NotFoundError")) throw error;
        if (!retryMissing || attempt >= RETRIES) return null;
        await backoff(attempt);
        continue;
      }
      try {
        return await readSnapshot(handle, (file) => file.text());
      } catch (error) {
        if (named(error, "NotFoundError")) return null;
        throw error;
      }
    }
  };

  const writeAtomic = async (directory, name, data, path) => {
    const handle = await directory.getFileHandle(name, { create: true });
    const writable = await handle.createWritable();
    try {
      await writable.write(data);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => {});
      throw translate(error, "write", path);
    }
  };

  const refresh = async () => {
    let token = null;
    let parsed = null;
    for (let attempt = 0; attempt < RETRIES; attempt++) {
      const provisioned = generation !== null;
      token = await readText(GENERATION_NAME, provisioned);
      if (token !== null && token === generation) return;
      const text = await readText(META_NAME, provisioned || token !== null);
      parsed = text === null ? null : JSON.parse(text);
      if (
        parsed !== null &&
        (parsed.format !== 1 || typeof parsed.entries !== "object" || parsed.entries === null)
      ) {
        throw fsError("EIO", "read", "/" + META_NAME, "unrecognized inode journal format");
      }
      const agrees =
        parsed === null
          ? token === null && !provisioned
          : typeof parsed.generation !== "string" || parsed.generation === token;
      if (agrees) break;
      await backoff(attempt);
    }
    const next = new Map();
    usedBytes = 0;
    if (parsed !== null) {
      for (const [path, inode] of Object.entries(parsed.entries)) {
        if (inode && typeof inode === "object") next.set(path, inode);
      }
      usedBytes = typeof parsed.used === "number" ? parsed.used : 0;
    }
    inodes = next;
    generation = token;
    dirHandles.clear();
  };

  const publish = async () => {
    const token = makeUuid();
    await writeAtomic(root, GENERATION_NAME, token, "/" + GENERATION_NAME);
    const entries = Object.fromEntries(
      [...inodes].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
    );
    await writeAtomic(
      root,
      META_NAME,
      JSON.stringify({ format: 1, generation: token, used: usedBytes, entries }),
      "/" + META_NAME,
    );
    generation = token;
  };

  const locked = (mode, task) =>
    acquireLock(mode, async () => {
      await refresh();
      return task();
    });
  const shared = (task) => locked("shared", task);

  let queued = [];
  let batchRequested = false;
  let publishPending = false;
  let jobDirtied = false;
  const BATCH_MAX = 256;

  const runBatch = () => {
    batchRequested = true;
    void acquireLock("exclusive", async () => {
      const settled = [];
      try {
        await refresh();
      } catch (error) {
        const jobs = queued;
        queued = [];
        batchRequested = false;
        for (const job of jobs) job.reject(error);
        if (queued.length) runBatch();
        return;
      }
      while (queued.length && settled.length < BATCH_MAX) {
        const job = queued.shift();
        jobDirtied = false;
        try {
          settled.push({ job, ok: true, value: await job.task(), dirtied: jobDirtied });
        } catch (error) {
          settled.push({ job, ok: false, value: error, dirtied: jobDirtied });
        }
      }
      jobDirtied = false;
      let publishError = null;
      if (publishPending) {
        try {
          await publish();
          publishPending = false;
        } catch (error) {
          publishError = error;
        }
      }
      batchRequested = false;
      if (queued.length) runBatch();
      for (const { job, ok, value, dirtied } of settled) {
        if (ok && dirtied && publishError !== null) job.reject(publishError);
        else if (ok) job.resolve(value);
        else job.reject(value);
      }
    });
  };

  const exclusive = (task) =>
    new Promise((resolve, reject) => {
      queued.push({ task, resolve, reject });
      if (!batchRequested) runBatch();
    });

  const markDirty = () => {
    publishPending = true;
    jobDirtied = true;
  };

  const directoryAt = async (path, syscall, create = false) => {
    let { handle: current, walked } = cachedAncestor(path);
    if (walked === path) return current;
    for (const part of path.slice(walked.length).split("/").filter(Boolean)) {
      walked += "/" + part;
      if (walked === path && create) {
        current = await current.getDirectoryHandle(part, { create: true });
        rememberDir(walked, current);
        continue;
      }
      try {
        current = await current.getDirectoryHandle(part);
      } catch (error) {
        if (named(error, "TypeMismatchError")) throw fsError("ENOTDIR", syscall, path);
        throw translate(error, syscall, path);
      }
      rememberDir(walked, current);
    }
    return current;
  };

  const lookup = async (path) => {
    if (path === "/") return { kind: "directory", handle: root };
    if (parentOf(path) === "/" && isReservedRootEntry(baseOf(path))) return null;
    let parent;
    try {
      parent = await directoryAt(parentOf(path), "stat");
    } catch (error) {
      if (isFsError(error) && (error.code === "ENOENT" || error.code === "ENOTDIR")) {
        return null;
      }
      throw error;
    }
    const name = baseOf(path);
    try {
      return { kind: "file", handle: await parent.getFileHandle(name) };
    } catch (error) {
      if (!named(error, "TypeMismatchError") && !named(error, "NotFoundError")) {
        throw translate(error, "stat", path);
      }
    }
    try {
      const handle = await parent.getDirectoryHandle(name);
      rememberDir(path, handle);
      return { kind: "directory", handle };
    } catch (error) {
      if (named(error, "NotFoundError") || named(error, "TypeMismatchError")) return null;
      throw translate(error, "stat", path);
    }
  };

  const isEmpty = async (directory) => {
    for await (const name of directory.keys()) {
      if (name) return false;
    }
    return true;
  };

  const guard = (path, syscall) => {
    const first = path.split("/")[1] ?? "";
    if (isReservedRootEntry(first)) throw fsError("EACCES", syscall, path);
  };

  const need = async (path, syscall) => {
    const entry = await lookup(path);
    if (!entry) throw fsError("ENOENT", syscall, path);
    return entry;
  };

  const isLink = (path, entry) =>
    Boolean(entry && entry.kind === "file" && typeof inodes.get(path)?.target === "string");

  const statOf = async (path, entry) => {
    const inode = inodes.get(path) ?? {};
    const link = isLink(path, entry);
    let size = 0;
    let modified = inode.mtimeMs ?? 0;
    if (entry.kind === "file") {
      const file = await entry.handle.getFile();
      size = link ? encoder.encode(inode.target ?? "").length : file.size;
      const explicit = inode.mtimeMs !== undefined && inode.stamp === file.lastModified;
      modified = explicit ? inode.mtimeMs : file.lastModified;
    }
    let accessed = inode.atimeMs ?? modified;
    if (entry.kind === "file" && inode.mtimeMs === undefined) accessed = modified;
    const type = link ? S_IFLNK : entry.kind === "directory" ? S_IFDIR : S_IFREG;
    const permissions =
      inode.mode !== undefined
        ? inode.mode & 0o7777
        : link
          ? 0o777
          : entry.kind === "directory"
            ? 0o755
            : 0o644;
    const changed = Math.max(modified, inode.ctimeMs ?? 0);
    return {
      isFile: entry.kind === "file" && !link,
      isDirectory: entry.kind === "directory",
      isSymlink: link,
      size,
      mtimeMs: modified,
      atimeMs:
        entry.kind === "file" && inode.stamp !== undefined && modified !== inode.mtimeMs
          ? modified
          : accessed,
      ctimeMs: changed,
      birthtimeMs: inode.birthtimeMs ?? modified,
      mode: type | permissions,
      uid: inode.uid ?? GUEST_UID,
      gid: inode.gid ?? GUEST_GID,
      nlink: entry.kind === "directory" ? 2 : 1,
      ino: hashPath(path),
      dev: 0x76696265,
      rdev: 0,
      blksize: 4096,
      blocks: Math.ceil(size / 512),
    };
  };

  const touchDirectory = (path) => {
    const now = Date.now();
    const inode = inodes.get(path) ?? { birthtimeMs: now };
    inodes.set(path, { ...inode, mtimeMs: now, ctimeMs: now, atimeMs: inode.atimeMs ?? now });
  };

  const dropInodes = (path) => {
    let changed = false;
    for (const key of [...inodes.keys()]) {
      if (under(key, path)) {
        inodes.delete(key);
        changed = true;
      }
    }
    return changed;
  };

  const ensureParents = async (path, syscall) => {
    let { handle: current, walked } = cachedAncestor(parentOf(path));
    let changed = false;
    const parts = parentOf(path).slice(walked.length).split("/").filter(Boolean);
    for (const part of parts) {
      walked += "/" + part;
      try {
        current = await current.getDirectoryHandle(part);
        rememberDir(walked, current);
        continue;
      } catch (error) {
        if (named(error, "TypeMismatchError")) throw fsError("ENOTDIR", syscall, path);
        if (!named(error, "NotFoundError")) throw translate(error, syscall, path);
      }
      current = await current.getDirectoryHandle(part, { create: true });
      rememberDir(walked, current);
      dropInodes(walked);
      touchDirectory(walked);
      changed = true;
    }
    return { directory: current, changed };
  };

  const checkQuota = (delta, path) => {
    if (quota === null || delta <= 0) return;
    if (usedBytes + delta > quota) throw fsError("ENOSPC", "write", path);
  };

  const sizeOfTree = async (directory, path) => {
    let total = 0;
    for await (const [name, handle] of directory.entries()) {
      if (path === "/" && isReservedRootEntry(name)) continue;
      if (handle.kind === "file") {
        total += (await handle.getFile()).size;
      } else {
        total += await sizeOfTree(handle, path + "/" + name);
      }
    }
    return total;
  };

  const copyTree = async (from, to) => {
    for await (const [name, handle] of from.entries()) {
      if (handle.kind === "file") {
        const data = await readSnapshot(handle, (file) => file.arrayBuffer());
        await writeAtomic(to, name, data, name);
      } else {
        await copyTree(handle, await to.getDirectoryHandle(name, { create: true }));
      }
    }
  };

  const writeBytesUnlocked = async (path, data, syscall = "open", createMode) => {
    if (path === "/") throw fsError("EISDIR", syscall, path);
    guard(path, syscall);
    const existing = await lookup(path);
    if (existing?.kind === "directory") throw fsError("EISDIR", syscall, path);
    const previous = existing ? (await existing.handle.getFile()).size : 0;
    checkQuota(data.length - previous, path);
    const { directory, changed } = await ensureParents(path, syscall);
    let dirty = changed;
    if (!existing) {
      dirty = dropInodes(path) || dirty;
      if (createMode !== undefined) inodes.set(path, { mode: createMode & 0o7777 });
      touchDirectory(parentOf(path));
      dirty = true;
    } else if (isLink(path, existing)) {
      throw fsError("EINVAL", syscall, path, "refusing to write through a symlink placeholder");
    }
    const copy = new Uint8Array(data.length);
    copy.set(data);
    try {
      await writeAtomic(directory, baseOf(path), copy, path);
    } catch (error) {
      if (!existing) {
        await directory.removeEntry(baseOf(path)).catch(() => {});
        if (createMode !== undefined) inodes.delete(path);
      }
      throw error;
    }
    if (quota !== null) {
      usedBytes += data.length - previous;
      dirty = true;
    }
    if (dirty) markDirty();
  };

  const readBytesUnlocked = async (path, syscall = "open") => {
    const entry = await lookup(path);
    if (!entry) throw fsError("ENOENT", syscall, path);
    if (entry.kind === "directory") throw fsError("EISDIR", "read", path);
    if (isLink(path, entry)) throw fsError("EINVAL", "read", path, "path is a symbolic link");
    try {
      return new Uint8Array(await readSnapshot(entry.handle, (file) => file.arrayBuffer()));
    } catch (error) {
      throw translate(error, "read", path);
    }
  };

  await acquireLock("exclusive", async () => {
    await refresh();
    let dirty = false;
    if ((await readText(META_NAME)) === null) {
      dirty = true;
    }
    if (quota !== null) {
      usedBytes = await sizeOfTree(root, "/");
      dirty = true;
    }
    if (dirty) await publish();
  });

  const handles = new Map();
  let nextHandle = 1;
  const unlinkHandles = (path) => {
    for (const record of handles.values()) {
      if (under(record.path, path)) record.unlinked = true;
    }
  };
  const moveHandles = (from, to) => {
    for (const record of handles.values()) {
      if (!record.unlinked && under(record.path, from)) {
        record.path = to + record.path.slice(from.length);
      }
    }
  };
  const openHandleFor = (handle) => {
    const record = handles.get(handle);
    if (!record || record.closed) throw fsError("EBADF", "read");
    return record;
  };

  const renameImpl = async (from, to, noReplace) => {
    const source = normalizePath(from);
    const destination = normalizePath(to);
    await exclusive(async () => {
      const entry = await need(source, "rename");
      if (source === "/" || destination === "/") throw fsError("EBUSY", "rename", source);
      guard(source, "rename");
      guard(destination, "rename");
      if (source === destination) {
        if (noReplace) throw fsError("EEXIST", "rename", destination);
        return;
      }
      if (entry.kind === "directory" && under(destination, source)) {
        throw fsError("EINVAL", "rename", source);
      }
      const existing = await lookup(destination);
      if (existing) {
        if (noReplace) throw fsError("EEXIST", "rename", destination);
        if (entry.kind === "directory" && existing.kind !== "directory") {
          throw fsError("ENOTDIR", "rename", destination);
        }
        if (entry.kind !== "directory" && existing.kind === "directory") {
          throw fsError("EISDIR", "rename", destination);
        }
        if (existing.kind === "directory" && !(await isEmpty(existing.handle))) {
          throw fsError("ENOTEMPTY", "rename", destination);
        }
      }
      const targetParent = noReplace
        ? await directoryAt(parentOf(destination), "rename")
        : (await ensureParents(destination, "rename")).directory;
      const sourceParent = await directoryAt(parentOf(source), "rename");
      let kept = null;
      let placed = 0;
      if (entry.kind === "file") {
        const data = await readSnapshot(entry.handle, (file) => file.arrayBuffer());
        kept = await statOf(source, entry);
        if (existing?.kind === "file" && quota !== null) {
          usedBytes -= (await existing.handle.getFile()).size;
        }
        await writeAtomic(targetParent, baseOf(destination), data, destination);
        placed = (await (await targetParent.getFileHandle(baseOf(destination))).getFile()).lastModified;
        await sourceParent.removeEntry(baseOf(source)).catch((error) => {
          throw translate(error, "rename", source);
        });
      } else {
        forgetDirs(source);
        forgetDirs(destination);
        if (existing) await targetParent.removeEntry(baseOf(destination), { recursive: true });
        await copyTree(
          entry.handle,
          await targetParent.getDirectoryHandle(baseOf(destination), { create: true }),
        );
        await sourceParent.removeEntry(baseOf(source), { recursive: true }).catch((error) => {
          throw translate(error, "rename", source);
        });
      }
      dropInodes(destination);
      if (existing) unlinkHandles(destination);
      moveHandles(source, destination);
      for (const [key, inode] of [...inodes]) {
        if (!under(key, source)) continue;
        inodes.delete(key);
        inodes.set(destination + key.slice(source.length), { ...inode, ctimeMs: Date.now() });
      }
      if (kept) {
        inodes.set(destination, {
          ...inodes.get(destination),
          atimeMs: kept.atimeMs,
          mtimeMs: kept.mtimeMs,
          ctimeMs: Date.now(),
          stamp: placed,
        });
      }
      touchDirectory(parentOf(source));
      touchDirectory(parentOf(destination));
      markDirty();
    });
    emit({ type: "rename", path: destination, previousPath: source });
  };

  return {
    ephemeral,
    persistenceKind,
    readFile: async (path) => {
      const target = normalizePath(path);
      return decoder.decode(await shared(() => readBytesUnlocked(target)));
    },
    readFileBytes: async (path) => {
      const target = normalizePath(path);
      return shared(() => readBytesUnlocked(target));
    },
    writeFile: async (path, data) => {
      const target = normalizePath(path);
      await exclusive(() => writeBytesUnlocked(target, encoder.encode(String(data))));
      emit({ type: "write", path: target });
    },
    writeFileBytes: async (path, data) => {
      const target = normalizePath(path);
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
      await exclusive(() => writeBytesUnlocked(target, bytes));
      emit({ type: "write", path: target });
    },
    writeTextBatch: async (entries) => {
      if (!entries.length) return;
      const deduped = new Map();
      for (const [rawPath, text] of entries) {
        deduped.set(normalizePath(rawPath), String(text));
      }
      const mutated = [];
      await exclusive(async () => {
        for (const [target, text] of deduped.entries()) {
          await writeBytesUnlocked(target, encoder.encode(text), "write");
          mutated.push(target);
        }
      });
      for (const path of mutated) emit({ type: "write", path });
    },
    appendFileBytes: async (path, data) => {
      const target = normalizePath(path);
      const chunk = data instanceof Uint8Array ? data : new Uint8Array(data);
      await exclusive(async () => {
        let previous = new Uint8Array(0);
        try {
          previous = await readBytesUnlocked(target);
        } catch (error) {
          if (!isFsError(error) || error.code !== "ENOENT") throw error;
        }
        const joined = new Uint8Array(previous.length + chunk.length);
        joined.set(previous);
        joined.set(chunk, previous.length);
        await writeBytesUnlocked(target, joined, "write");
      });
      emit({ type: "write", path: target });
    },
    readdir: async (path) => {
      const target = normalizePath(path);
      return shared(async () => {
        const entry = await need(target, "scandir");
        if (entry.kind !== "directory") throw fsError("ENOTDIR", "scandir", target);
        const names = [];
        try {
          for await (const name of entry.handle.keys()) {
            if (!(target === "/" && isReservedRootEntry(name))) names.push(name);
          }
        } catch (error) {
          throw translate(error, "scandir", target);
        }
        return names.sort();
      });
    },
    mkdir: async (path, opts) => {
      const target = normalizePath(path);
      const created = await exclusive(async () => {
        if (target === "/") {
          if (opts?.recursive) return false;
          throw fsError("EEXIST", "mkdir", target);
        }
        guard(target, "mkdir");
        const existing = await lookup(target);
        if (existing) {
          if (opts?.recursive && existing.kind === "directory") return false;
          throw fsError("EEXIST", "mkdir", target);
        }
        let parent;
        if (opts?.recursive) {
          parent = (await ensureParents(target, "mkdir")).directory;
        } else {
          const parentEntry = await lookup(parentOf(target));
          if (!parentEntry) throw fsError("ENOENT", "mkdir", target);
          if (parentEntry.kind !== "directory" || isLink(parentOf(target), parentEntry)) {
            throw fsError("ENOTDIR", "mkdir", target);
          }
          parent = parentEntry.handle;
        }
        try {
          await parent.getDirectoryHandle(baseOf(target), { create: true });
        } catch (error) {
          throw translate(error, "mkdir", target);
        }
        dropInodes(target);
        touchDirectory(target);
        touchDirectory(parentOf(target));
        markDirty();
        return true;
      });
      if (created) emit({ type: "mkdir", path: target });
    },
    rm: async (path, opts) => {
      const target = normalizePath(path);
      await exclusive(async () => {
        if (target === "/") throw fsError("EBUSY", "rm", target);
        guard(target, "rm");
        const entry = await need(target, "rm");
        const parent = await directoryAt(parentOf(target), "rm");
        let freed = 0;
        if (entry.kind === "directory") {
          if (!opts?.recursive && !(await isEmpty(entry.handle))) {
            throw fsError("ENOTEMPTY", "rmdir", target);
          }
          if (quota !== null) freed = await sizeOfTree(entry.handle, target);
        } else if (quota !== null && !isLink(target, entry)) {
          freed = (await entry.handle.getFile()).size;
        }
        forgetDirs(target);
        try {
          await parent.removeEntry(baseOf(target), { recursive: entry.kind === "directory" });
        } catch (error) {
          throw translate(error, "rm", target);
        }
        usedBytes = Math.max(0, usedBytes - freed);
        dropInodes(target);
        unlinkHandles(target);
        touchDirectory(parentOf(target));
        markDirty();
      });
      emit({ type: "rm", path: target });
    },
    exists: async (path) => {
      const target = normalizePath(path);
      return shared(async () => (await lookup(target)) !== null);
    },
    stat: async (path) => {
      const target = normalizePath(path);
      return shared(async () => statOf(target, await need(target, "stat")));
    },
    lstat: async (path) => {
      const target = normalizePath(path);
      return shared(async () => statOf(target, await need(target, "lstat")));
    },
    rename: (from, to) => renameImpl(from, to, false),
    renameNoReplace: (from, to) => renameImpl(from, to, true),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    symlink: async (target, path) => {
      const link = normalizePath(path);
      if (typeof target !== "string" || !target || target.includes("\0")) {
        throw fsError("EINVAL", "symlink", link);
      }
      await exclusive(async () => {
        guard(link, "symlink");
        if (await lookup(link)) throw fsError("EEXIST", "symlink", link);
        const parent = await lookup(parentOf(link));
        if (!parent) throw fsError("ENOENT", "symlink", link);
        if (parent.kind !== "directory") throw fsError("ENOTDIR", "symlink", link);
        checkQuota(target.length, link);
        const now = Date.now();
        dropInodes(link);
        inodes.set(link, { target, mode: 0o777, mtimeMs: now, atimeMs: now, ctimeMs: now, birthtimeMs: now });
        touchDirectory(parentOf(link));
        await publish();
        const handle = await parent.handle.getFileHandle(baseOf(link), { create: true });
        const writable = await handle.createWritable();
        await writable.write(target);
        await writable.close();
        const stamp = (await handle.getFile()).lastModified;
        inodes.set(link, { ...inodes.get(link), stamp });
        markDirty();
      });
      emit({ type: "write", path: link });
    },
    readlink: async (path) => {
      const link = normalizePath(path);
      return shared(async () => {
        const entry = await need(link, "readlink");
        if (!isLink(link, entry)) throw fsError("EINVAL", "readlink", link);
        return inodes.get(link).target;
      });
    },
    chmod: async (path, mode) => {
      const target = normalizePath(path);
      if (!Number.isInteger(mode) || mode < 0) throw fsError("EINVAL", "chmod", target);
      await exclusive(async () => {
        const entry = await need(target, "chmod");
        if (isLink(target, entry)) {
          throw fsError("EPERM", "chmod", target, "symbolic link modes are fixed");
        }
        const inode = inodes.get(target) ?? {};
        inodes.set(target, { ...inode, mode: mode & 0o7777, ctimeMs: Date.now() });
        markDirty();
      });
      emit({ type: "write", path: target });
    },
    chown: async (path, uid, gid) => {
      const target = normalizePath(path);
      await exclusive(async () => {
        await need(target, "chown");
        const inode = inodes.get(target) ?? {};
        inodes.set(target, {
          ...inode,
          uid: uid >= 0 ? uid : inode.uid ?? GUEST_UID,
          gid: gid >= 0 ? gid : inode.gid ?? GUEST_GID,
          ctimeMs: Date.now(),
        });
        markDirty();
      });
    },
    utimes: async (path, atimeMs, mtimeMs) => {
      const target = normalizePath(path);
      if (!Number.isFinite(atimeMs) || !Number.isFinite(mtimeMs)) {
        throw fsError("EINVAL", "utime", target);
      }
      await exclusive(async () => {
        const entry = await need(target, "utime");
        const inode = inodes.get(target) ?? {};
        const stamp = entry.kind === "file" ? (await entry.handle.getFile()).lastModified : undefined;
        inodes.set(target, {
          ...inode,
          atimeMs,
          mtimeMs,
          ctimeMs: Date.now(),
          ...(stamp === undefined ? {} : { stamp }),
        });
        markDirty();
      });
      emit({ type: "write", path: target });
    },
    inodes: () => shared(async () => inodes),
    cachedInodes: () => inodes,
    usage: () =>
      shared(async () => ({
        used: quota === null ? await sizeOfTree(root, "/") : usedBytes,
        quota,
      })),
    openHandle: async (path, flags = 0, _caller, mode) => {
      const target = normalizePath(path);
      if (mode !== undefined && (!Number.isInteger(mode) || mode < 0)) {
        throw fsError("EINVAL", "open", target);
      }
      return exclusive(async () => {
        const entry = await lookup(target);
        if (entry && (flags & O_EXCL) && (flags & O_CREAT)) throw fsError("EEXIST", "open", target);
        if (entry && (flags & O_NOFOLLOW) && isLink(target, entry)) throw fsError("ELOOP", "open", target);
        if (!entry && !(flags & O_CREAT)) throw fsError("ENOENT", "open", target);
        if (entry?.kind === "directory") throw fsError("EISDIR", "open", target);
        let contents = new Uint8Array(0);
        if (!entry || (flags & O_TRUNC)) {
          await writeBytesUnlocked(target, contents, "open", entry ? undefined : mode);
        } else {
          contents = await readBytesUnlocked(target);
        }
        const handle = nextHandle++;
        handles.set(handle, {
          path: target,
          contents,
          appendOnly: (flags & O_APPEND) !== 0,
          dirty: false,
          closed: false,
        });
        return { handle, size: contents.length, appendOnly: (flags & O_APPEND) !== 0 };
      });
    },
    readHandle: async (handle, length, position) => {
      const record = openHandleFor(handle);
      const start = Math.max(0, Math.min(position, record.contents.length));
      const bytes = record.contents.slice(start, Math.min(record.contents.length, start + length));
      return { bytes, bytesRead: bytes.length };
    },
    writeHandle: async (handle, data, position) => {
      const record = openHandleFor(handle);
      const chunk = data instanceof Uint8Array ? data : new Uint8Array(data);
      const at = record.appendOnly ? record.contents.length : Math.max(0, position);
      const next = new Uint8Array(Math.max(record.contents.length, at + chunk.length));
      next.set(record.contents);
      next.set(chunk, at);
      record.contents = next;
      record.dirty = true;
      return { bytesWritten: chunk.length };
    },
    closeHandle: async (handle) => {
      const record = handles.get(handle);
      if (!record || record.closed) throw fsError("EBADF", "close");
      record.closed = true;
      if (!record.dirty) {
        handles.delete(handle);
        return;
      }
      let written = false;
      try {
        written = await exclusive(async () => {
          if (record.unlinked) return false;
          await writeBytesUnlocked(record.path, record.contents, "write");
          return true;
        });
      } finally {
        handles.delete(handle);
      }
      if (written) emit({ type: "write", path: record.path });
    },
    fstatHandle: async (handle) => {
      const record = openHandleFor(handle);
      const current = await shared(async () => statOf(record.path, await need(record.path, "fstat")));
      return { ...current, size: record.contents.length };
    },
    ftruncateHandle: async (handle, length) => {
      const record = openHandleFor(handle);
      const next = new Uint8Array(Math.max(0, length));
      next.set(record.contents.subarray(0, Math.min(record.contents.length, next.length)));
      record.contents = next;
      record.dirty = true;
    },
    fsyncHandle: async (handle) => {
      const record = openHandleFor(handle);
      if (!record.dirty) return;
      const written = await exclusive(async () => {
        if (record.unlinked) return false;
        await writeBytesUnlocked(record.path, record.contents, "fsync");
        return true;
      });
      record.dirty = false;
      if (written) emit({ type: "write", path: record.path });
    },
  };
}

const DEVICES = Object.freeze({
  null: { rdev: (1 << 8) | 3, read: () => new Uint8Array(0), write: "discard" },
  zero: { rdev: (1 << 8) | 5, read: () => new Uint8Array(65536), write: "discard" },
  full: { rdev: (1 << 8) | 7, read: () => new Uint8Array(65536), write: "ENOSPC" },
  random: { rdev: (1 << 8) | 8, read: () => randomBytes(4096), write: "discard" },
  urandom: { rdev: (1 << 8) | 9, read: () => randomBytes(4096), write: "discard" },
  tty: { rdev: 5 << 8, read: () => new Uint8Array(0), write: "discard" },
  stdin: { rdev: 136 << 8, read: () => new Uint8Array(0), write: "discard" },
  stdout: { rdev: 136 << 8, read: () => new Uint8Array(0), write: "discard" },
  stderr: { rdev: 136 << 8, read: () => new Uint8Array(0), write: "discard" },
});

/*
 * High-level POSIX Guest VFS modeled directly after vibeOS installGuestVfs().
 * Persists /home/user and /project in the persistent GuestFsBackend and keeps
 * /tmp, /etc, /var, /run in the ephemeral store (which can share the same backend
 * when initialized standalone in the Browser workspace).
 */
export async function createGuestVfs(options = {}) {
  const persistent = options.persistent || (await createGuestFsBackend(options));
  const memoryMeta = new Map([
    ["/etc/mtab", { target: "/proc/self/mounts", mode: 0o777, uid: 0, gid: 0 }],
  ]);
  const umasks = new Map();
  const bootTime =
    typeof performance !== "undefined" && typeof performance.timeOrigin === "number"
      ? performance.timeOrigin
      : Date.now();
  const hostname = options.hostname || "darkmatter-browser";
  const jailRoot = options.jailRoot ? normalizePath(options.jailRoot) : null;
  const virtualHandles = new Map();
  let nextVirtualHandle = 0x40000000;
  let processStateFn = options.processState || (() => "S");

  // Ensure standard POSIX top-level directories exist in the backing store.
  const seedDirs = [
    HOME,
    HOME + "/workspace",
    PROJECT,
    "/tmp",
    "/etc",
    "/var",
    "/var/tmp",
    "/run",
    "/bin",
  ];
  for (const dir of seedDirs) {
    await persistent.mkdir(dir, { recursive: true }).catch(() => {});
  }

  const areaOf = (path) => {
    if (under(path, "/proc")) return "proc";
    if (under(path, "/dev")) return "dev";
    if (under(path, "/sys")) return "sys";
    if (path === "/etc/mtab") return "memory";
    if (under(path, HOME) || under(path, PROJECT)) return "persistent";
    if (path === "/home") return "home";
    return "memory";
  };

  const callerPid = (caller) =>
    caller && Number.isSafeInteger(caller.pid) ? caller.pid : 0;
  const uidOf = (caller) => (caller ? GUEST_UID : 0);

  const syntheticStat = (path, type, permissions, size = 0, rdev = 0, owner = 0) => ({
    isFile: type === S_IFREG,
    isDirectory: type === S_IFDIR,
    isSymlink: type === S_IFLNK,
    size,
    mtimeMs: bootTime,
    atimeMs: bootTime,
    ctimeMs: bootTime,
    birthtimeMs: bootTime,
    mode: type | permissions,
    uid: owner,
    gid: owner,
    nlink: type === S_IFDIR ? 2 : 1,
    ino: hashPath(path),
    dev: areaOf(path) === "proc" ? 4 : areaOf(path) === "sys" ? 5 : 6,
    rdev,
    blksize: 4096,
    blocks: 0,
  });

  const sysTree = () => {
    const cpus = Math.max(
      1,
      (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 1,
    );
    const range = cpus === 1 ? "0\n" : "0-" + (cpus - 1) + "\n";
    return {
      "/sys": null,
      "/sys/class": null,
      "/sys/class/net": null,
      "/sys/class/net/lo": null,
      "/sys/class/net/lo/address": "00:00:00:00:00:00\n",
      "/sys/class/net/lo/mtu": "65536\n",
      "/sys/class/net/lo/operstate": "unknown\n",
      "/sys/devices": null,
      "/sys/devices/system": null,
      "/sys/devices/system/cpu": null,
      "/sys/devices/system/cpu/online": range,
      "/sys/devices/system/cpu/possible": range,
      "/sys/devices/system/cpu/present": range,
      "/sys/kernel": null,
      "/sys/kernel/dusk_runtime": "darkmatter-browser\n",
    };
  };

  const procFiles = {
    "/proc/version": () =>
      "Darkmatter Dusk VFS 1.0 (browser userspace, POSIX emulation)\n",
    "/proc/uptime": () => ((Date.now() - bootTime) / 1000).toFixed(2) + " 0.00\n",
    "/proc/filesystems": () =>
      "nodev\tproc\nnodev\tsysfs\nnodev\tdevtmpfs\nnodev\ttmpfs\nnodev\topfs\n",
    "/proc/mounts": () =>
      [
        "memfs / memfs rw 0 0",
        "proc /proc proc rw,nosuid,nodev,noexec 0 0",
        "sysfs /sys sysfs ro,nosuid,nodev,noexec 0 0",
        "devtmpfs /dev devtmpfs rw,nosuid 0 0",
        "dusk " + HOME + " " + persistent.persistenceKind + " rw 0 0",
        "dusk " + PROJECT + " " + persistent.persistenceKind + " rw 0 0",
      ].join("\n") + "\n",
    "/proc/self/mounts": () => procFiles["/proc/mounts"](),
    "/proc/sys/kernel/hostname": () => hostname + "\n",
    "/proc/sys/kernel/ostype": () => "Dusk\n",
    "/proc/sys/kernel/osrelease": () => "1.0.0\n",
    "/proc/sys/kernel/pid_max": () => "4194304\n",
    "/proc/cpuinfo": () => {
      const cpus = Math.max(
        1,
        (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 1,
      );
      let out = "";
      for (let i = 0; i < cpus; i++) {
        out +=
          "processor\t: " +
          i +
          "\nvendor_id\t: browser\nmodel name\t: Dusk browser worker CPU\ncpu cores\t: " +
          cpus +
          "\n\n";
      }
      return out;
    },
    "/proc/meminfo": () => {
      const memGb =
        (typeof navigator !== "undefined" && navigator.deviceMemory) || 4;
      const total = Math.round(memGb * 1024 * 1024);
      const row = (name, val) =>
        (name + ":").padEnd(16) + String(val).padStart(10) + " kB\n";
      return (
        row("MemTotal", total) +
        row("MemFree", total) +
        row("MemAvailable", total) +
        row("SwapTotal", 0) +
        row("SwapFree", 0)
      );
    },
  };

  const linkTarget = (path, caller) => {
    if (path === "/etc/mtab") return "/proc/self/mounts";
    if (path === "/proc/self" && callerPid(caller) > 0) return String(callerPid(caller));
    if (path === "/proc/mounts") return "self/mounts";
    const mem = memoryMeta.get(path);
    if (mem?.target !== undefined) return mem.target;
    return persistent.cachedInodes().get(path)?.target;
  };

  const checkJail = (normalized) => {
    if (jailRoot) assertWithinRoot(normalized, jailRoot);
    return normalized;
  };

  const resolve = (path, follow, caller, syscall = "stat") => {
    const start = checkJail(normalizePath(path));
    let pending = start.split("/").filter((part) => part && part !== ".");
    let current = "";
    let hops = 0;
    while (pending.length) {
      const part = pending.shift();
      if (part === "..") {
        current = current.slice(0, current.lastIndexOf("/"));
        continue;
      }
      const next = current + "/" + part;
      if (!pending.length && !follow) {
        current = next;
        break;
      }
      const target = linkTarget(next, caller);
      if (target === undefined) {
        current = next;
        continue;
      }
      if (++hops > MAX_LINK_HOPS) throw fsError("ELOOP", syscall, path);
      if (target.startsWith("/")) current = "";
      pending = [...target.split("/").filter((p) => p && p !== "."), ...pending];
    }
    return checkJail(current || "/");
  };

  const resolveEntry = (path, caller, syscall = "lstat") => {
    const normalized = checkJail(normalizePath(path));
    if (normalized === "/") return "/";
    return checkJail(
      joinPath(resolve(parentOf(normalized), true, caller, syscall), baseOf(normalized)),
    );
  };

  const deviceOf = (path) => {
    if (!path.startsWith("/dev/")) return undefined;
    const name = path.slice("/dev/".length);
    return Object.hasOwn(DEVICES, name) ? name : undefined;
  };

  const readSynthetic = (path, caller) => {
    const area = areaOf(path);
    if (area === "proc") {
      if (path === "/proc" || path === "/proc/sys" || path === "/proc/sys/kernel") {
        throw fsError("EISDIR", "read", path);
      }
      const fn = procFiles[path];
      if (!fn) throw fsError("ENOENT", "open", path);
      return encoder.encode(fn(caller));
    }
    if (area === "sys") {
      const tree = sysTree();
      if (!Object.hasOwn(tree, path)) throw fsError("ENOENT", "open", path);
      if (tree[path] === null) throw fsError("EISDIR", "read", path);
      return encoder.encode(tree[path]);
    }
    if (area === "dev" && path !== "/dev") {
      const name = deviceOf(path);
      if (!name) throw fsError("ENOENT", "open", path);
      return DEVICES[name].read();
    }
    return null;
  };

  const statAt = async (path, caller, syscall) => {
    const area = areaOf(path);
    if (path === "/etc/mtab") return syntheticStat(path, S_IFLNK, 0o777, 17);
    if (area === "proc") {
      if (path === "/proc" || path === "/proc/sys" || path === "/proc/sys/kernel") {
        return syntheticStat(path, S_IFDIR, 0o555);
      }
      if (Object.hasOwn(procFiles, path)) {
        const bytes = encoder.encode(procFiles[path](caller));
        return syntheticStat(path, S_IFREG, 0o444, bytes.length);
      }
      throw fsError("ENOENT", syscall, path);
    }
    if (area === "sys") {
      const tree = sysTree();
      if (!Object.hasOwn(tree, path)) throw fsError("ENOENT", syscall, path);
      const content = tree[path];
      return content === null
        ? syntheticStat(path, S_IFDIR, 0o555)
        : syntheticStat(path, S_IFREG, 0o444, encoder.encode(content).length);
    }
    if (area === "dev") {
      if (path === "/dev") return syntheticStat(path, S_IFDIR, 0o755);
      const name = deviceOf(path);
      if (!name) throw fsError("ENOENT", syscall, path);
      return syntheticStat(
        path,
        S_IFCHR,
        name === "stdin" || name === "stdout" || name === "stderr" ? 0o620 : 0o666,
        0,
        DEVICES[name].rdev,
      );
    }
    if (area === "home") {
      return syntheticStat(path, S_IFDIR, 0o755);
    }
    return persistent.lstat(path, caller);
  };

  const permits = (stat, want, uid) => {
    if (uid === 0) return true;
    const bits =
      stat.uid === uid
        ? (stat.mode >> 6) & 7
        : stat.gid === GUEST_GID
          ? (stat.mode >> 3) & 7
          : stat.mode & 7;
    return (bits & want) === want;
  };

  const assertWritableArea = (path, syscall) => {
    const area = areaOf(path);
    if (area === "proc" || area === "sys" || area === "home") {
      throw fsError("EROFS", syscall, path);
    }
  };

  const existsAt = async (path, caller) => {
    try {
      await statAt(path, caller, "access");
      return true;
    } catch {
      return false;
    }
  };

  const umaskOf = (pid) => (umasks.has(pid) ? umasks.get(pid) : DEFAULT_UMASK);

  const vfs = {
    ephemeral: persistent.ephemeral,
    persistenceKind: persistent.persistenceKind,
    home: HOME,
    project: PROJECT,
    processState: (pid) => processStateFn(pid),
    setProcessStateHandler: (fn) => {
      if (typeof fn === "function") processStateFn = fn;
    },
    normalizePath,
    resolveGuestPath,
    assertWithinRoot,
    stat: async (path, caller) =>
      statAt(resolve(path, true, caller, "stat"), caller, "stat"),
    lstat: async (path, caller) =>
      statAt(resolveEntry(path, caller, "lstat"), caller, "lstat"),
    exists: async (path, caller) => {
      try {
        return await existsAt(resolve(path, true, caller, "access"), caller);
      } catch {
        return false;
      }
    },
    realpath: async (path, caller) => {
      const target = resolve(path, true, caller, "realpath");
      await statAt(target, caller, "realpath");
      return target;
    },
    readlink: async (path, caller) => {
      const link = resolveEntry(path, caller, "readlink");
      if (link === "/etc/mtab") return "/proc/self/mounts";
      const area = areaOf(link);
      if (area === "proc" || area === "sys" || area === "dev") {
        throw fsError("EINVAL", "readlink", link);
      }
      return persistent.readlink(link, caller);
    },
    symlink: async (target, path, caller) => {
      if (typeof target !== "string" || !target || target.includes("\0")) {
        throw fsError("EINVAL", "symlink", path);
      }
      const link = resolveEntry(path, caller, "symlink");
      assertWritableArea(link, "symlink");
      if (areaOf(link) === "dev") throw fsError("EACCES", "symlink", link);
      await persistent.symlink(target, link, caller);
    },
    readFile: async (path, caller) => {
      const target = resolve(path, true, caller, "open");
      const synth = readSynthetic(target, caller);
      if (synth) return areaOf(target) === "dev" ? latin(synth) : decoder.decode(synth);
      return persistent.readFile(target, caller);
    },
    readFileBytes: async (path, caller) => {
      const target = resolve(path, true, caller, "open");
      const synth = readSynthetic(target, caller);
      if (synth) return synth;
      return persistent.readFileBytes(target, caller);
    },
    writeFile: async (path, data, caller) => {
      const target = resolve(path, true, caller, "open");
      if (areaOf(target) === "dev" && target !== "/dev") {
        const name = deviceOf(target);
        if (!name) throw fsError("EACCES", "open", target);
        if (DEVICES[name].write === "ENOSPC") throw fsError("ENOSPC", "write", target);
        return;
      }
      assertWritableArea(target, "open");
      await persistent.writeFile(target, String(data), caller);
    },
    writeFileBytes: async (path, data, caller) => {
      const target = resolve(path, true, caller, "open");
      if (areaOf(target) === "dev" && target !== "/dev") {
        const name = deviceOf(target);
        if (!name) throw fsError("EACCES", "open", target);
        if (DEVICES[name].write === "ENOSPC") throw fsError("ENOSPC", "write", target);
        return;
      }
      assertWritableArea(target, "open");
      await persistent.writeFileBytes(target, data, caller);
    },
    appendFile: async (path, data, caller) => {
      const target = resolve(path, true, caller, "open");
      if (areaOf(target) === "dev" && target !== "/dev") {
        const name = deviceOf(target);
        if (!name) throw fsError("EACCES", "open", target);
        if (DEVICES[name].write === "ENOSPC") throw fsError("ENOSPC", "write", target);
        return;
      }
      assertWritableArea(target, "open");
      const bytes =
        data instanceof Uint8Array ? data : encoder.encode(String(data));
      await persistent.appendFileBytes(target, bytes);
    },
    writeTextBatch: async (entries) => {
      await persistent.writeTextBatch(entries);
    },
    readdir: async (path, caller) => {
      const target = resolve(path, true, caller, "scandir");
      const area = areaOf(target);
      if (area === "proc") {
        if (target === "/proc") {
          return ["cpuinfo", "filesystems", "meminfo", "mounts", "sys", "uptime", "version"].sort();
        }
        if (target === "/proc/sys") return ["kernel"];
        if (target === "/proc/sys/kernel") {
          return ["hostname", "osrelease", "ostype", "pid_max"];
        }
        await statAt(target, caller, "scandir");
        throw fsError("ENOTDIR", "scandir", target);
      }
      if (area === "sys") {
        const tree = sysTree();
        if (!Object.hasOwn(tree, target)) throw fsError("ENOENT", "scandir", target);
        if (tree[target] !== null) throw fsError("ENOTDIR", "scandir", target);
        return Object.keys(tree)
          .filter((k) => k !== target && parentOf(k) === target)
          .map(baseOf)
          .sort();
      }
      if (area === "dev") {
        if (target !== "/dev") {
          throw fsError(deviceOf(target) ? "ENOTDIR" : "ENOENT", "scandir", target);
        }
        return Object.keys(DEVICES).sort();
      }
      const names = await persistent.readdir(target, caller);
      if (target === "/etc") return [...new Set([...names, "mtab"])].sort();
      if (target === "/") {
        return [
          ...new Set([...names, "bin", "dev", "etc", "home", "proc", "project", "run", "sys", "tmp", "var"]),
        ].sort();
      }
      return names;
    },
    mkdir: async (path, opts, caller) => {
      const target = resolveEntry(path, caller, "mkdir");
      const area = areaOf(target);
      if (area === "proc" || area === "sys" || area === "dev" || area === "home") {
        if (await existsAt(target, caller)) {
          if (opts?.recursive) return;
          throw fsError("EEXIST", "mkdir", target);
        }
        throw fsError("EROFS", "mkdir", target);
      }
      await persistent.mkdir(target, opts, caller);
    },
    rmdir: async (path, caller) => {
      const target = resolveEntry(path, caller, "rmdir");
      assertWritableArea(target, "rmdir");
      if (areaOf(target) === "dev") throw fsError("EACCES", "rmdir", target);
      const st = await persistent.lstat(target, caller);
      if (!st.isDirectory) throw fsError("ENOTDIR", "rmdir", target);
      await persistent.rm(target, { recursive: false }, caller);
    },
    unlink: async (path, caller) => {
      const target = resolveEntry(path, caller, "unlink");
      assertWritableArea(target, "unlink");
      if (areaOf(target) === "dev") throw fsError("EACCES", "unlink", target);
      const st = await persistent.lstat(target, caller);
      if (st.isDirectory) throw fsError("EISDIR", "unlink", target);
      await persistent.rm(target, { recursive: false }, caller);
    },
    rm: async (path, opts, caller) => {
      const target = resolveEntry(path, caller, "rm");
      assertWritableArea(target, "rm");
      if (areaOf(target) === "dev") throw fsError("EACCES", "rm", target);
      await persistent.rm(target, opts, caller);
    },
    rename: async (from, to, caller) => {
      const source = resolveEntry(from, caller, "rename");
      const dest = resolveEntry(to, caller, "rename");
      assertWritableArea(source, "rename");
      assertWritableArea(dest, "rename");
      await persistent.rename(source, dest, caller);
    },
    renameNoReplace: async (from, to, caller) => {
      const source = resolveEntry(from, caller, "rename");
      const dest = resolveEntry(to, caller, "rename");
      assertWritableArea(source, "rename");
      assertWritableArea(dest, "rename");
      await persistent.renameNoReplace(source, dest, caller);
    },
    chmod: async (path, mode, caller) => {
      const target = resolve(path, true, caller, "chmod");
      assertWritableArea(target, "chmod");
      await persistent.chmod(target, mode, caller);
    },
    chown: async (path, uid, gid, caller, follow = true) => {
      const target = follow
        ? resolve(path, true, caller, "chown")
        : resolveEntry(path, caller, "lchown");
      assertWritableArea(target, "chown");
      await persistent.chown(target, uid, gid, caller);
    },
    utimes: async (path, atimeMs, mtimeMs, caller) => {
      const target = resolve(path, true, caller, "utime");
      assertWritableArea(target, "utime");
      await persistent.utimes(target, atimeMs, mtimeMs, caller);
    },
    access: async (path, mode = 0, caller) => {
      const target = resolve(path, true, caller, "access");
      const current = await statAt(target, caller, "access");
      const want = mode & 7;
      if (!want) return;
      const uid = uidOf(caller);
      if (uid === 0) {
        if ((want & 1) && !(current.mode & 0o111) && !current.isDirectory) {
          throw fsError("EACCES", "access", target);
        }
        return;
      }
      if (!permits(current, want, uid)) {
        throw fsError("EACCES", "access", target);
      }
    },
    statfs: async (path, caller) => {
      const target = resolve(path, true, caller, "statfs");
      await statAt(target, caller, "statfs");
      const area = areaOf(target);
      const id =
        area === "persistent"
          ? persistent.persistenceKind
          : area === "memory"
            ? "tmpfs"
            : area;
      if (
        area === "persistent" &&
        typeof navigator !== "undefined" &&
        typeof navigator.storage?.estimate === "function"
      ) {
        const estimate = await navigator.storage.estimate();
        if (typeof estimate.quota === "number" && typeof estimate.usage === "number") {
          const free = Math.max(0, estimate.quota - estimate.usage);
          return {
            type: id,
            filesystemId: id,
            totalBytes: estimate.quota,
            freeBytes: free,
            availableBytes: free,
            usedBytes: estimate.usage,
            maxNameLength: 255,
            capacityScope: "origin",
          };
        }
      }
      const usage = await persistent.usage();
      return {
        type: id,
        filesystemId: id,
        totalBytes: usage.quota,
        freeBytes: usage.quota === null ? null : Math.max(0, usage.quota - usage.used),
        availableBytes: usage.quota === null ? null : Math.max(0, usage.quota - usage.used),
        usedBytes: usage.used,
        maxNameLength: 255,
      };
    },
    umask: (pid, mask) => {
      const previous = umaskOf(pid);
      if (mask !== undefined) umasks.set(pid, mask & 0o777);
      return previous;
    },
    openHandle: async (path, flags = 0, caller, mode) => {
      const exclusive = (flags & (O_CREAT | O_EXCL)) === (O_CREAT | O_EXCL);
      const target =
        exclusive || (flags & O_NOFOLLOW)
          ? resolveEntry(path, caller, "open")
          : resolve(path, true, caller, "open");
      if (!exclusive && (flags & O_NOFOLLOW) && (await statAt(target, caller, "open")).isSymlink) {
        throw fsError("ELOOP", "open", target);
      }
      const area = areaOf(target);
      const writing = (flags & O_ACCMODE) !== 0 || (flags & (O_CREAT | O_TRUNC | O_APPEND)) !== 0;
      if (area === "proc" || area === "sys" || area === "dev") {
        if (area === "dev" && target !== "/dev") {
          const name = deviceOf(target);
          if (!name) throw fsError(flags & O_CREAT ? "EACCES" : "ENOENT", "open", target);
          const handle = nextVirtualHandle++;
          virtualHandles.set(handle, {
            path: target,
            bytes: new Uint8Array(0),
            device: name,
            closed: false,
          });
          return { handle, size: 0, appendOnly: false };
        }
        if (writing) throw fsError("EROFS", "open", target);
        const bytes = readSynthetic(target, caller);
        const handle = nextVirtualHandle++;
        virtualHandles.set(handle, { path: target, bytes, closed: false });
        return { handle, size: bytes.length, appendOnly: false };
      }
      const createMode =
        mode !== undefined && (flags & O_CREAT)
          ? mode & ~umaskOf(callerPid(caller)) & 0o7777
          : undefined;
      return persistent.openHandle(target, flags, caller, createMode);
    },
    readHandle: async (handle, length, position, caller) => {
      const rec = virtualHandles.get(handle);
      if (rec) {
        if (rec.closed) throw fsError("EBADF", "read");
        const src = rec.device ? DEVICES[rec.device].read() : rec.bytes;
        const start = rec.device ? 0 : Math.max(0, Math.min(position, src.length));
        const bytes = src.slice(start, Math.min(src.length, start + length));
        return { bytes, bytesRead: bytes.length };
      }
      return persistent.readHandle(handle, length, position, caller);
    },
    writeHandle: async (handle, data, position, caller) => {
      const rec = virtualHandles.get(handle);
      if (rec) {
        if (rec.closed || !rec.device) throw fsError("EBADF", "write", rec.path);
        if (DEVICES[rec.device].write === "ENOSPC") throw fsError("ENOSPC", "write", rec.path);
        return { bytesWritten: data.length };
      }
      return persistent.writeHandle(handle, data, position, caller);
    },
    closeHandle: async (handle, caller) => {
      const rec = virtualHandles.get(handle);
      if (rec) {
        virtualHandles.delete(handle);
        return;
      }
      return persistent.closeHandle(handle, caller);
    },
    fstatHandle: async (handle, caller) => {
      const rec = virtualHandles.get(handle);
      if (rec) {
        if (rec.closed) throw fsError("EBADF", "fstat");
        const st = await statAt(rec.path, caller, "fstat");
        return { ...st, size: rec.device ? 0 : rec.bytes.length };
      }
      return persistent.fstatHandle(handle, caller);
    },
    ftruncateHandle: async (handle, length, caller) => {
      const rec = virtualHandles.get(handle);
      if (rec) {
        if (rec.closed || !rec.device) throw fsError("EINVAL", "ftruncate", rec.path);
        return;
      }
      return persistent.ftruncateHandle(handle, length, caller);
    },
    fsyncHandle: async (handle, caller) => {
      const rec = virtualHandles.get(handle);
      if (rec) {
        if (rec.closed) throw fsError("EBADF", "fsync");
        return;
      }
      return persistent.fsyncHandle(handle, caller);
    },
    subscribe: (listener) => persistent.subscribe(listener),
  };

  // Node fs.promises compatible surface for Git and tooling.
  vfs.fsPromises = {
    readFile: (path, encOrOpts) => {
      const enc = typeof encOrOpts === "string" ? encOrOpts : encOrOpts?.encoding;
      if (enc === "utf8" || enc === "utf-8") return vfs.readFile(path);
      return vfs.readFileBytes(path);
    },
    writeFile: (path, data) =>
      typeof data === "string" ? vfs.writeFile(path, data) : vfs.writeFileBytes(path, data),
    unlink: (path) => vfs.unlink(path),
    readdir: (path) => vfs.readdir(path),
    mkdir: (path, opts) => vfs.mkdir(path, opts),
    rmdir: (path) => vfs.rmdir(path),
    rm: (path, opts) => vfs.rm(path, opts),
    stat: (path) => vfs.stat(path),
    lstat: (path) => vfs.lstat(path),
    readlink: (path) => vfs.readlink(path),
    symlink: (target, path) => vfs.symlink(target, path),
    realpath: (path) => vfs.realpath(path),
    rename: (from, to) => vfs.rename(from, to),
    chmod: (path, mode) => vfs.chmod(path, mode),
    access: (path, mode) => vfs.access(path, mode),
  };

  return vfs;
}
