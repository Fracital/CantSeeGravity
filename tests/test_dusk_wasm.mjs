#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CSG_SB_ACCESS_READ,
  CSG_SB_ACCESS_WRITE,
  loadDuskWasm,
} from "../web/ui/dusk/dusk_wasm_bridge.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const wasmPath = path.resolve(__dirname, "../dist/web/csg_dusk.wasm");
assert.ok(fs.existsSync(wasmPath), `missing ${wasmPath}; run make wasm-dusk first`);

const wasmBytes = fs.readFileSync(wasmPath);
const dusk = await loadDuskWasm(wasmBytes);
assert.equal(dusk.version, 1);
assert.equal(dusk.getCwd(), "/home/user");

// 1. VFS CRUD, binary round-trip, stat, readdir, unlink, rmRf.
assert.equal(dusk.vfs.mkdirP("/home/user/work/sub"), 0);
const binPayload = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
assert.equal(dusk.vfs.writeFile("/home/user/work/bin.dat", binPayload), 0);
const binRead = dusk.vfs.readFile("/home/user/work/bin.dat");
assert.equal(binRead.ok, true);
assert.deepEqual(Array.from(binRead.data), Array.from(binPayload));
const st = dusk.vfs.stat("/home/user/work/bin.dat");
assert.equal(st.ok, true);
assert.equal(st.stat.is_file, true);
assert.equal(st.stat.size, binPayload.length);
const dir = dusk.vfs.readdir("/home/user/work");
assert.equal(dir.ok, true);
assert.ok(dir.entries.some((e) => e.name === "bin.dat"));
assert.ok(dir.entries.some((e) => e.name === "sub" && e.is_dir));

// 2. Bash + coreutils (pipes, redirects, tr ranges, empty SET2 guard, sed zero-length match, awk, grep).
let res = dusk.execLine('printf "b\\na\\nc\\n" | sort | head -n 2');
assert.equal(res.code, 0);
assert.equal(res.stdout, "a\nb\n");

res = dusk.execLine('echo "hello world" | tr a-z A-Z');
assert.equal(res.code, 0);
assert.equal(res.stdout, "HELLO WORLD\n");

res = dusk.execLine('echo "abc" | tr a ""');
assert.equal(res.code, 1);
assert.ok(res.stderr.includes("string2 must be non-empty"));

res = dusk.execLine('echo "abc" | sed "s/a*/X/g"');
assert.equal(res.code, 0);
assert.equal(res.stdout, "XbXcX\n");

res = dusk.execLine('echo "hello world" | awk \'{print NF, $2, $1}\'');
assert.equal(res.code, 0);
assert.equal(res.stdout, "2 world hello\n");

// 3. Firejail policy enforcement via both direct sandbox API and bash redirects.
assert.equal(dusk.sandbox.checkPath("/etc/shadow", CSG_SB_ACCESS_READ).allowed, false);
assert.equal(dusk.sandbox.checkPath("/etc/passwd", CSG_SB_ACCESS_WRITE).allowed, false);
assert.equal(dusk.sandbox.checkPath("/home/user/ok.txt", CSG_SB_ACCESS_WRITE).allowed, true);

res = dusk.execLine("echo hack > /etc/passwd");
assert.notEqual(res.code, 0);
assert.ok(res.stderr.includes("Read-only file system"));

res = dusk.execLine("echo hack >> /etc/passwd");
assert.notEqual(res.code, 0);
assert.ok(res.stderr.includes("Read-only file system"));

res = dusk.execLine("echo hack > /etc/shadow");
assert.notEqual(res.code, 0);
assert.ok(res.stderr.includes("Permission denied"));

res = dusk.execLine("echo hack 2> /etc/passwd");
assert.notEqual(res.code, 0);
assert.ok(res.stderr.includes("Read-only file system"));

res = dusk.execLine("cat < /etc/shadow");
assert.notEqual(res.code, 0);
assert.ok(res.stderr.includes("Permission denied"));

// Embedded NUL byte in Firejail profile must be rejected (no truncation bypass).
assert.notEqual(dusk.sandbox.loadProfile("blacklist /secret\0blacklist /other\n"), 0);
assert.equal(dusk.sandbox.loadProfile("blacklist /home/user/secret\n"), 0);
assert.equal(dusk.sandbox.checkPath("/home/user/secret", CSG_SB_ACCESS_READ).allowed, false);
assert.equal(dusk.sandbox.resetPolicy(), 0);
assert.equal(dusk.sandbox.checkPath("/home/user/secret", CSG_SB_ACCESS_READ).allowed, true);

// 4. Git VFS end-to-end inside WASM.
res = dusk.execLine([
  "mkdir -p /home/user/repo",
  "cd /home/user/repo",
  "git init",
  'git config user.name "Test User"',
  'git config user.email "test@example.com"',
  'printf "v1\\n" > a.txt',
  "git add a.txt",
  'git commit -m "initial"',
  "git checkout -b feat",
  'printf "v2\\n" > a.txt',
  "git diff",
].join(" && "));
assert.equal(res.code, 0, res.stderr);
assert.ok(res.stdout.includes("-v1\n+v2\n"));

// 5. Snapshot export/import and multi-instance isolation.
const snap = dusk.vfs.exportSnapshot();
assert.equal(snap.ok, true);
assert.ok(snap.snapshot.byteLength > 32);

const dusk2 = await loadDuskWasm(wasmBytes);
assert.equal(dusk2.vfs.importSnapshot(snap.snapshot), 0);
const imported = dusk2.vfs.readFileText("/home/user/repo/a.txt");
assert.equal(imported.ok, true);
assert.equal(imported.text, "v2\n");
assert.equal(dusk2.vfs.writeFile("/home/user/only-in-2.txt", "two"), 0);
assert.equal(dusk.vfs.readFile("/home/user/only-in-2.txt").ok, false);

// Ensure earlier instance still works after second instance creation (per-instance WASI memory ref).
const r1 = dusk.execLine("date");
assert.equal(r1.code, 0);
assert.ok(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC\n$/.test(r1.stdout), `unexpected date output: ${JSON.stringify(r1.stdout)}`);

console.log("[PASS] test_dusk_wasm.mjs: all WASM VFS/bash/coreutils/git/firejail checks passed");
