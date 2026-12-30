/*
 * dusk_wasm_bridge.js - Bounds-checked JS bridge for dist/web/csg_dusk.wasm.
 * Wraps the C11 csg_dusk_vfs, csg_bash, csg_coreutils, csg_git_vfs, and
 * csg_sandbox_check_path (Firejail policy) exports with strict offset/length
 * verification on every linear memory access.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder("utf-8", { fatal: false });

export const CSG_SB_ACCESS_READ = 1 << 0;
export const CSG_SB_ACCESS_WRITE = 1 << 1;
export const CSG_SB_ACCESS_EXEC = 1 << 2;
export const CSG_SB_ACCESS_NET = 1 << 3;

export const CSG_SB_DECISIONS = Object.freeze({
  0: "allow",
  [-1]: "deny:invalid-path",
  [-2]: "deny:blacklist",
  [-3]: "deny:not-whitelisted",
  [-4]: "deny:read-only",
  [-5]: "deny:private",
  [-6]: "deny:net-none",
  [-7]: "deny:rlimit",
});

const REQUIRED_EXPORTS = [
  "memory",
  "csg_dusk_wasm_version",
  "csg_dusk_in_ptr",
  "csg_dusk_in_cap",
  "csg_dusk_out_ptr",
  "csg_dusk_out_cap",
  "csg_dusk_out_len",
  "csg_dusk_err_ptr",
  "csg_dusk_err_cap",
  "csg_dusk_err_len",
  "csg_dusk_last_exit_code",
  "csg_dusk_vfs_init",
  "csg_dusk_vfs_mkdir_p",
  "csg_dusk_vfs_write",
  "csg_dusk_vfs_read",
  "csg_dusk_vfs_stat",
  "csg_dusk_vfs_readdir",
  "csg_dusk_vfs_unlink",
  "csg_dusk_vfs_rm_rf",
  "csg_dusk_vfs_export",
  "csg_dusk_vfs_import",
  "csg_dusk_get_cwd",
  "csg_dusk_set_cwd",
  "csg_dusk_exec_line",
  "csg_dusk_sandbox_check_path",
  "csg_dusk_sandbox_reset_policy",
  "csg_dusk_sandbox_load_profile",
];

function createWasiImports(memRef) {
  const noop = () => 0;
  return {
    wasi_snapshot_preview1: {
      args_get: noop,
      args_sizes_get: noop,
      environ_get: noop,
      environ_sizes_get: noop,
      clock_res_get: (id, ptr) => 0,
      clock_time_get: (id, precision, outPtr) => {
        const mem = memRef ? memRef.memory : null;
        if (!mem) return 0;
        const view = new DataView(mem.buffer);
        const p = outPtr >>> 0;
        if (p + 8 <= mem.buffer.byteLength) {
          const ns = BigInt(Date.now()) * 1000000n;
          view.setBigUint64(p, ns, true);
        }
        return 0;
      },
      fd_close: noop,
      fd_fdstat_get: () => 8,
      fd_fdstat_set_flags: noop,
      fd_prestat_get: () => 8,
      fd_prestat_dir_name: () => 8,
      fd_read: () => 8,
      fd_seek: () => 8,
      fd_write: () => 8,
      fd_sync: noop,
      fd_datasync: noop,
      fd_tell: () => 8,
      path_open: () => 8,
      path_filestat_get: () => 8,
      path_create_directory: () => 8,
      path_remove_directory: () => 8,
      path_unlink_file: () => 8,
      path_rename: () => 8,
      path_readlink: () => 8,
      path_symlink: () => 8,
      poll_oneoff: () => 8,
      proc_exit: (code) => {
        throw new Error(`csg_dusk.wasm proc_exit(${code})`);
      },
      random_get: (ptr, len) => {
        const mem = memRef ? memRef.memory : null;
        if (!mem) return 0;
        const p = ptr >>> 0;
        const n = len >>> 0;
        if (p > mem.buffer.byteLength || n > mem.buffer.byteLength - p) {
          return 21;
        }
        const slice = new Uint8Array(mem.buffer, p, n);
        if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === "function") {
          globalThis.crypto.getRandomValues(slice);
        } else {
          for (let i = 0; i < n; i++) slice[i] = (i * 73 + 41) & 0xff;
        }
        return 0;
      },
      sched_yield: noop,
    },
  };
}

function createMemoryHelpers(exp) {
  const mem = exp.memory;

  function checkRange(ptr, len, label) {
    const bufLen = mem.buffer.byteLength;
    const p = ptr >>> 0;
    const n = len >>> 0;
    if (!Number.isFinite(ptr) || !Number.isFinite(len) || ptr < 0 || len < 0) {
      throw new RangeError(`${label}: negative or non-finite offset/length`);
    }
    if (p > bufLen || n > bufLen - p) {
      throw new RangeError(`${label}: range [${p}, ${p + n}) exceeds WASM memory (${bufLen})`);
    }
    return { p, n };
  }

  function inSlice(len) {
    const ptr = exp.csg_dusk_in_ptr() >>> 0;
    const cap = exp.csg_dusk_in_cap() >>> 0;
    if (len < 0 || len > cap) {
      throw new RangeError(`input length ${len} exceeds in_cap (${cap})`);
    }
    const { p, n } = checkRange(ptr, len, "in_buf");
    return new Uint8Array(mem.buffer, p, n);
  }

  function writeInBytes(bytes, offset = 0) {
    const ptr = exp.csg_dusk_in_ptr() >>> 0;
    const cap = exp.csg_dusk_in_cap() >>> 0;
    const src = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (offset < 0 || offset > cap || src.byteLength > cap - offset) {
      throw new RangeError(`writeInBytes [${offset}, ${offset + src.byteLength}) exceeds in_cap (${cap})`);
    }
    const { p, n } = checkRange(ptr + offset, src.byteLength, "in_buf_write");
    new Uint8Array(mem.buffer, p, n).set(src);
    return src.byteLength;
  }

  function writeInString(str, offset = 0) {
    const bytes = textEncoder.encode(String(str ?? ""));
    return writeInBytes(bytes, offset);
  }

  function readOutBytes(lenOverride) {
    const ptr = exp.csg_dusk_out_ptr() >>> 0;
    const cap = exp.csg_dusk_out_cap() >>> 0;
    const len = lenOverride !== undefined ? (lenOverride >>> 0) : (exp.csg_dusk_out_len() >>> 0);
    if (len > cap) {
      throw new RangeError(`out length ${len} exceeds out_cap (${cap})`);
    }
    const { p, n } = checkRange(ptr, len, "out_buf");
    return new Uint8Array(mem.buffer, p, n).slice();
  }

  function readOutString(lenOverride) {
    return textDecoder.decode(readOutBytes(lenOverride));
  }

  function readErrBytes() {
    const ptr = exp.csg_dusk_err_ptr() >>> 0;
    const cap = exp.csg_dusk_err_cap() >>> 0;
    const len = exp.csg_dusk_err_len() >>> 0;
    if (len > cap) {
      throw new RangeError(`err length ${len} exceeds err_cap (${cap})`);
    }
    const { p, n } = checkRange(ptr, len, "err_buf");
    return new Uint8Array(mem.buffer, p, n).slice();
  }

  function readErrString() {
    return textDecoder.decode(readErrBytes());
  }

  return {
    checkRange,
    inSlice,
    writeInBytes,
    writeInString,
    readOutBytes,
    readOutString,
    readErrBytes,
    readErrString,
  };
}

export function createDuskWasmBridgeFromInstance(instance, memRef = null) {
  if (!instance || !instance.exports) {
    throw new TypeError("Invalid WebAssembly.Instance");
  }
  const exp = instance.exports;
  for (const name of REQUIRED_EXPORTS) {
    if (!(name in exp)) {
      throw new Error(`csg_dusk.wasm missing required export: ${name}`);
    }
  }
  if (memRef) {
    memRef.memory = exp.memory;
  }
  if (typeof exp._initialize === "function") {
    exp._initialize();
  }

  const mem = createMemoryHelpers(exp);
  const initRc = exp.csg_dusk_vfs_init();
  if (initRc !== 0) {
    throw new Error(`csg_dusk_vfs_init failed with ${initRc}`);
  }

  function getCwd() {
    const rc = exp.csg_dusk_get_cwd();
    if (rc < 0) return "/";
    return mem.readOutString(rc);
  }

  function setCwd(path) {
    const len = mem.writeInString(path, 0);
    return exp.csg_dusk_set_cwd(len);
  }

  function execLine(command) {
    const len = mem.writeInString(String(command ?? ""), 0);
    const code = exp.csg_dusk_exec_line(len);
    const stdout = mem.readOutString();
    const stderr = mem.readErrString();
    const cwd = getCwd();
    return { code, stdout, stderr, cwd };
  }

  const vfs = Object.freeze({
    init: () => exp.csg_dusk_vfs_init(),
    mkdirP: (path, mode = 0o755) => {
      const len = mem.writeInString(path, 0);
      return exp.csg_dusk_vfs_mkdir_p(len, mode >>> 0);
    },
    writeFile: (path, content, mode = 0o644) => {
      const pathLen = mem.writeInString(path, 0);
      const bytes = content instanceof Uint8Array
        ? content
        : textEncoder.encode(String(content ?? ""));
      const dataLen = mem.writeInBytes(bytes, pathLen);
      return exp.csg_dusk_vfs_write(pathLen, dataLen, mode >>> 0);
    },
    readFile: (path) => {
      const pathLen = mem.writeInString(path, 0);
      const rc = exp.csg_dusk_vfs_read(pathLen);
      if (rc < 0) return { ok: false, error: rc, data: null };
      return { ok: true, error: 0, data: mem.readOutBytes(rc) };
    },
    readFileText: (path) => {
      const res = vfs.readFile(path);
      if (!res.ok) return res;
      return { ok: true, error: 0, text: textDecoder.decode(res.data) };
    },
    stat: (path) => {
      const pathLen = mem.writeInString(path, 0);
      const rc = exp.csg_dusk_vfs_stat(pathLen);
      if (rc < 0) return { ok: false, error: rc, stat: null };
      return { ok: true, error: 0, stat: JSON.parse(mem.readOutString(rc)) };
    },
    readdir: (path) => {
      const pathLen = mem.writeInString(path, 0);
      const rc = exp.csg_dusk_vfs_readdir(pathLen);
      if (rc < 0) return { ok: false, error: rc, entries: null };
      return { ok: true, error: 0, entries: JSON.parse(mem.readOutString(rc)) };
    },
    unlink: (path) => {
      const pathLen = mem.writeInString(path, 0);
      return exp.csg_dusk_vfs_unlink(pathLen);
    },
    rmRf: (path) => {
      const pathLen = mem.writeInString(path, 0);
      return exp.csg_dusk_vfs_rm_rf(pathLen);
    },
    exportSnapshot: () => {
      const rc = exp.csg_dusk_vfs_export();
      if (rc < 0) return { ok: false, error: rc, snapshot: null };
      return { ok: true, error: 0, snapshot: mem.readOutBytes(rc) };
    },
    importSnapshot: (snapshotBytes) => {
      const dataLen = mem.writeInBytes(snapshotBytes, 0);
      return exp.csg_dusk_vfs_import(dataLen);
    },
  });

  const sandbox = Object.freeze({
    checkPath: (path, accessFlags = CSG_SB_ACCESS_READ) => {
      const pathLen = mem.writeInString(path, 0);
      const code = exp.csg_dusk_sandbox_check_path(pathLen, accessFlags >>> 0);
      return {
        code,
        allowed: code === 0,
        decision: CSG_SB_DECISIONS[code] || `deny:${code}`,
      };
    },
    resetPolicy: () => exp.csg_dusk_sandbox_reset_policy(),
    loadProfile: (profileText) => {
      const len = mem.writeInString(profileText, 0);
      return exp.csg_dusk_sandbox_load_profile(len);
    },
  });

  return Object.freeze({
    version: exp.csg_dusk_wasm_version(),
    exports: exp,
    memory: exp.memory,
    checkRange: mem.checkRange,
    execLine,
    exec: (cmd) => execLine(cmd),
    getCwd,
    setCwd,
    vfs,
    sandbox,
    lastExitCode: () => exp.csg_dusk_last_exit_code(),
  });
}

export async function loadDuskWasm(source = "/csg_dusk.wasm") {
  const memRef = { memory: null };
  const imports = createWasiImports(memRef);
  let instance;
  if (source instanceof ArrayBuffer || ArrayBuffer.isView(source)) {
    const bytes = source instanceof ArrayBuffer
      ? source
      : new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
    const mod = await WebAssembly.instantiate(bytes, imports);
    instance = mod.instance;
  } else {
    const url = String(source);
    if (typeof fetch !== "function") {
      throw new Error("fetch is unavailable; pass WASM bytes directly to loadDuskWasm");
    }
    const resp = await fetch(url);
    if (!resp.ok) {
      throw new Error(`Failed to fetch ${url}: HTTP ${resp.status}`);
    }
    const bytes = await resp.arrayBuffer();
    const mod = await WebAssembly.instantiate(bytes, imports);
    instance = mod.instance;
  }
  return createDuskWasmBridgeFromInstance(instance, memRef);
}

export default loadDuskWasm;
