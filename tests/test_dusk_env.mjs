/*
 * Unit and integration tests for Darkmatter Dusk/Web runtime:
 *   - guest_vfs.js
 *   - dusk_git.js
 *   - dusk_shell.js
 *   - dusk_stomp.js
 *   - dusk_runtime.js
 *
 * Run with: node tests/test_dusk_env.mjs
 * Zero external deps, zero npm/npx, pure ASCII.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  ERRNO,
  HOME,
  O_CREAT,
  O_EXCL,
  O_NOFOLLOW,
  O_RDWR,
  O_TRUNC,
  assertWithinRoot,
  createGuestFsBackend,
  createGuestVfs,
  createMemoryDirectoryHandle,
  isReservedRootEntry,
  normalizePath,
  resolveGuestPath,
} from "../web/ui/dusk/guest_vfs.js";
import { createGitClient, sha1Hex } from "../web/ui/dusk/dusk_git.js";
import {
  TerminalPtyPort,
  completeShell,
  completionWord,
  createDuskShell,
} from "../web/ui/dusk/dusk_shell.js";
import {
  RELAY_OVERRIDE_KEY,
  STOMP_REQUIRED_ASSETS,
  assertSafeNavigationUrl,
  createStompClient,
  getRelayOverride,
  isBlockedScheme,
  transportFetch,
  validateNavigationUrl,
} from "../web/ui/dusk/dusk_stomp.js";
import CSGDusk, {
  DEFAULT_BROWSER_WORKSPACE,
  SYNC_SESSIONS_STORAGE_KEY,
  SYNC_TOKEN_FALLBACK_KEYS,
  createDuskRuntime,
  discoverSyncSessions,
  getEnrolledBearerToken,
  loadCachedSyncSessions,
  mergeSyncSessions,
  saveCachedSyncSessions,
  setEnrolledBearerToken,
} from "../web/ui/dusk/dusk_runtime.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log("PASS " + name);
  } catch (error) {
    failed++;
    console.error("FAIL " + name);
    console.error(error && error.stack ? error.stack : String(error));
  }
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    clear: () => map.clear(),
    _dump: () => Object.fromEntries(map.entries()),
  };
}

async function expectCode(promise, expectedCode) {
  let caught = null;
  try {
    await promise;
  } catch (err) {
    caught = err;
  }
  assert.ok(caught, "expected error with code " + expectedCode);
  assert.equal(caught.code, expectedCode);
  assert.equal(caught.errno, ERRNO[expectedCode]);
  return caught;
}

await test("guest_vfs: path normalization, null bytes, length, and jail escapes", async () => {
  assert.equal(normalizePath("/a/b/../c/./d//"), "/a/c/d");
  assert.equal(normalizePath("/../../../etc/passwd"), "/etc/passwd");
  assert.equal(resolveGuestPath("/home/user/work", "../notes.txt"), "/home/user/notes.txt");
  assert.equal(resolveGuestPath("/tmp", "~/hello"), HOME + "/hello");
  assert.equal(assertWithinRoot("/home/user/a/b", "/home/user"), "/home/user/a/b");
  await expectCode(Promise.resolve().then(() => normalizePath("/bad\0path")), "EINVAL");
  await expectCode(Promise.resolve().then(() => normalizePath("/" + "a".repeat(256))), "ENAMETOOLONG");
  await expectCode(
    Promise.resolve().then(() => assertWithinRoot("/home/user/../../etc/passwd", "/home/user")),
    "EACCES",
  );
  assert.equal(isReservedRootEntry("https%3A%2F%2Fexample.com"), true);
  assert.equal(isReservedRootEntry(".vibeos-inodes.json"), true);
  assert.equal(isReservedRootEntry("readme.md"), false);
});

await test("guest_vfs: CRUD, binary, rename, renameNoReplace, rmdir, unlink, errno", async () => {
  const vfs = await createGuestVfs({ persistence: "memory" });
  assert.equal(vfs.persistenceKind, "memory");
  await vfs.mkdir("/home/user/demo/sub", { recursive: true });
  await vfs.writeFile("/home/user/demo/a.txt", "hello");
  await vfs.appendFile("/home/user/demo/a.txt", " world");
  assert.equal(await vfs.readFile("/home/user/demo/a.txt"), "hello world");

  const bin = new Uint8Array([0, 1, 2, 255, 42]);
  await vfs.writeFileBytes("/home/user/demo/bin.dat", bin);
  assert.deepEqual(await vfs.readFileBytes("/home/user/demo/bin.dat"), bin);

  assert.equal(await vfs.exists("/home/user/demo/a.txt"), true);
  assert.equal(await vfs.exists("/home/user/demo/missing.txt"), false);
  await expectCode(vfs.readFile("/home/user/demo/missing.txt"), "ENOENT");
  await expectCode(vfs.mkdir("/home/user/demo"), "EEXIST");
  await expectCode(vfs.rmdir("/home/user/demo"), "ENOTEMPTY");
  await expectCode(vfs.unlink("/home/user/demo"), "EISDIR");
  await expectCode(vfs.rmdir("/home/user/demo/a.txt"), "ENOTDIR");

  await vfs.writeFile("/home/user/demo/b.txt", "two");
  await expectCode(vfs.renameNoReplace("/home/user/demo/a.txt", "/home/user/demo/b.txt"), "EEXIST");
  await vfs.rename("/home/user/demo/a.txt", "/home/user/demo/c.txt");
  assert.equal(await vfs.readFile("/home/user/demo/c.txt"), "hello world");
  assert.equal(await vfs.exists("/home/user/demo/a.txt"), false);

  await vfs.chmod("/home/user/demo/c.txt", 0o755);
  const st = await vfs.stat("/home/user/demo/c.txt");
  assert.equal(st.mode & 0o777, 0o755);
  assert.equal(st.isFile, true);

  await vfs.unlink("/home/user/demo/b.txt");
  await vfs.rmdir("/home/user/demo/sub");
  const list = await vfs.readdir("/home/user/demo");
  assert.deepEqual(list, ["bin.dat", "c.txt"]);
});

await test("guest_vfs: symlinks, realpath, O_NOFOLLOW, ELOOP, and synthetic mounts", async () => {
  const vfs = await createGuestVfs({ persistence: "memory" });
  await vfs.writeFile("/home/user/target.txt", "payload");
  await vfs.symlink("/home/user/target.txt", "/home/user/link.txt");
  assert.equal(await vfs.readlink("/home/user/link.txt"), "/home/user/target.txt");
  assert.equal(await vfs.realpath("/home/user/link.txt"), "/home/user/target.txt");
  assert.equal((await vfs.lstat("/home/user/link.txt")).isSymlink, true);
  assert.equal((await vfs.stat("/home/user/link.txt")).isFile, true);
  assert.equal(await vfs.readFile("/home/user/link.txt"), "payload");

  await expectCode(vfs.openHandle("/home/user/link.txt", O_NOFOLLOW), "ELOOP");

  await vfs.symlink("/home/user/loop-b", "/home/user/loop-a");
  await vfs.symlink("/home/user/loop-a", "/home/user/loop-b");
  await expectCode(vfs.stat("/home/user/loop-a"), "ELOOP");

  assert.match(await vfs.readFile("/proc/version"), /Darkmatter Dusk VFS/);
  assert.equal(await vfs.readFile("/etc/mtab"), await vfs.readFile("/proc/self/mounts"));
  assert.match(await vfs.readFile("/sys/kernel/dusk_runtime"), /darkmatter-browser/);
  assert.equal((await vfs.readFileBytes("/dev/null")).length, 0);
  await expectCode(vfs.writeFile("/dev/full", "x"), "ENOSPC");
  await expectCode(vfs.writeFile("/proc/version", "nope"), "EROFS");

  // Exclusive create handle test.
  const h = await vfs.openHandle("/home/user/excl.txt", O_CREAT | O_EXCL | O_RDWR, undefined, 0o600);
  await vfs.writeHandle(h.handle, new TextEncoder().encode("secret"), 0);
  await vfs.closeHandle(h.handle);
  assert.equal(await vfs.readFile("/home/user/excl.txt"), "secret");
  await expectCode(vfs.openHandle("/home/user/excl.txt", O_CREAT | O_EXCL | O_TRUNC), "EEXIST");

  // Journal persistence across separate backend instances sharing the same root handle.
  const sharedRoot = createMemoryDirectoryHandle("");
  const b1 = await createGuestFsBackend({ root: sharedRoot });
  await b1.writeFile("/persist.txt", "kept");
  await b1.chmod("/persist.txt", 0o700);
  const b2 = await createGuestFsBackend({ root: sharedRoot });
  assert.equal(await b2.readFile("/persist.txt"), "kept");
  assert.equal((await b2.stat("/persist.txt")).mode & 0o777, 0o700);
});

await test("dusk_git: SHA-1 vector and full init/add/commit/status/log/branch/checkout/diff/reset", async () => {
  assert.equal(sha1Hex("abc"), "a9993e364706816aba3e25717850c26c9cd0d89d");

  const vfs = await createGuestVfs({ persistence: "memory" });
  const offlineStomp = createStompClient({
    allowDirectFallback: false,
    fetchImpl: async () => {
      throw new Error("offline");
    },
  });
  const git = createGitClient(vfs, offlineStomp);
  const repo = "/home/user/repo";
  await vfs.mkdir(repo, { recursive: true });

  await git.init(repo, { defaultBranch: "main" });
  assert.equal(await git.currentBranch(repo), "main");
  await git.setConfig(repo, "user.name", "Ada Lovelace");
  await git.setConfig(repo, "user.email", "ada@example.test");

  await vfs.writeFile(repo + "/README.md", "line 1\nline 2\n");
  let st = await git.status(repo);
  assert.equal(st.entries.length, 1);
  assert.equal(st.entries[0].marks, "??");

  await git.add(repo, "README.md");
  st = await git.status(repo);
  assert.equal(st.entries[0].marks, "A ");

  const c1 = await git.commit(repo, { message: "initial commit" });
  assert.match(c1, /^[0-9a-f]{40}$/);
  assert.equal((await git.status(repo)).clean, true);
  assert.equal(await vfs.exists(repo + "/.git/objects/" + c1.slice(0, 2) + "/" + c1.slice(2)), true);

  // Branch and checkout -b.
  await git.checkout(repo, { ref: "feat", create: true });
  assert.equal(await git.currentBranch(repo), "feat");
  await vfs.writeFile(repo + "/README.md", "line 1\nline 2 updated\n");
  const unstagedDiff = await git.diff(repo);
  assert.match(unstagedDiff, /-line 2/);
  assert.match(unstagedDiff, /\+line 2 updated/);

  await git.add(repo, "README.md");
  const stagedDiff = await git.diff(repo, { staged: true });
  assert.match(stagedDiff, /\+line 2 updated/);
  const c2 = await git.commit(repo, { message: "update readme" });

  await vfs.writeFile(repo + "/extra.txt", "temp");
  await git.add(repo, "extra.txt");
  await git.reset(repo, { paths: ["extra.txt"] });
  assert.equal((await git.status(repo)).entries.find((e) => e.path === "extra.txt")?.marks, "??");
  await vfs.unlink(repo + "/extra.txt");

  const logEntries = await git.log(repo, { depth: 5 });
  assert.equal(logEntries.length, 2);
  assert.equal(logEntries[0].oid, c2);
  assert.equal(logEntries[1].oid, c1);

  await git.checkout(repo, { ref: "main" });
  assert.equal(await git.currentBranch(repo), "main");
  assert.equal(await vfs.readFile(repo + "/README.md"), "line 1\nline 2\n");
  assert.deepEqual(await git.listBranches(repo), ["feat", "main"]);
  await git.deleteBranch(repo, "feat");
  assert.deepEqual(await git.listBranches(repo), ["main"]);

  await git.addRemote(repo, "origin", "https://example.test/repo.git");
  assert.deepEqual(await git.listRemotes(repo), [
    { remote: "origin", url: "https://example.test/repo.git" },
  ]);

  const cloneRes = await git.runCommand(["clone", "https://example.test/x.git", "x"], {
    cwd: "/home/user",
  });
  assert.equal(cloneRes.code, 1);
  assert.match(cloneRes.stderr, /unable to access/);
});

await test("dusk_shell: pipes, redirects, chaining, env, builtins, git, curl, completion, PTY", async () => {
  const vfs = await createGuestVfs({ persistence: "memory" });
  const mockStomp = createStompClient({
    fetchImpl: async (url) =>
      new Response("fetched:" + url, { status: 200, headers: { "content-type": "text/plain" } }),
  });
  const git = createGitClient(vfs, mockStomp);
  const shell = createDuskShell({ vfs, git, stomp: mockStomp, cwd: HOME });

  assert.equal((await shell.exec("pwd")).stdout.trim(), HOME);
  assert.equal((await shell.exec("export GREETING=hello")).code, 0);
  assert.equal((await shell.exec('echo "$GREETING world"')).stdout, "hello world\n");
  assert.equal((await shell.exec("echo '$GREETING literal'")).stdout, "$GREETING literal\n");

  await shell.exec("mkdir -p work && cd work");
  assert.equal(shell.getCwd(), HOME + "/work");

  await shell.exec('echo "alpha\nbeta\ngamma\nbeta2" > data.txt');
  await shell.exec('echo "delta" >> data.txt');
  const piped = await shell.exec("cat data.txt | grep beta | tail -n 1");
  assert.equal(piped.code, 0);
  assert.equal(piped.stdout, "beta2\n");

  const chained = await shell.exec("which missing_cmd && echo NO || echo FALLBACK");
  assert.equal(chained.stdout, "FALLBACK\n");
  assert.equal((await shell.exec("echo first; echo second")).stdout, "first\nsecond\n");

  await shell.exec("cp data.txt copy.txt && mv copy.txt moved.txt");
  const found = await shell.exec("find . -name '*.txt'");
  assert.match(found.stdout, /data\.txt/);
  assert.match(found.stdout, /moved\.txt/);

  // Git via shell.
  await shell.exec("git init -b main && git config user.name Dev && git config user.email dev@example.test");
  await shell.exec("git add data.txt && git commit -m 'add data'");
  const gl = await shell.exec("git log --oneline");
  assert.match(gl.stdout, /add data/);

  // curl via dusk_stomp.
  const curlRes = await shell.exec("curl -s https://example.test/ping");
  assert.equal(curlRes.code, 0);
  assert.equal(curlRes.stdout, "fetched:https://example.test/ping");

  // Completion: builtins, git subcommands, paths, and ~/
  const cmdWord = completionWord("echo hi | gr");
  assert.equal(cmdWord.command, true);
  assert.equal(cmdWord.word, "gr");

  const builtinComp = await completeShell(
    "gr",
    { cwd: shell.getCwd(), home: HOME, path: "/bin", builtins: [...shell.builtins], commands: [] },
    vfs,
  );
  assert.deepEqual(builtinComp.matches.map((m) => m.value), ["grep"]);

  const gitComp = await shell.complete("git ch");
  assert.deepEqual(gitComp.matches.map((m) => m.value), ["checkout"]);

  const pathComp = await shell.complete("cat d");
  assert.deepEqual(pathComp.matches.map((m) => m.value), ["data.txt"]);

  const homeComp = await shell.complete("~");
  assert.deepEqual(homeComp.matches.map((m) => m.value), ["~/"]);

  // History navigation and submit prompt.
  const hist = shell.getHistory();
  assert.ok(hist.length > 5);
  assert.equal(shell.historyPrev(), hist.at(-1));
  await shell.submit("echo done");
  assert.ok(shell.getLines().some((l) => l.includes("echo done")));

  // TerminalPtyPort foreground routing.
  const idleWrites = [];
  const fgWrites = [];
  const output = [];
  const port = new TerminalPtyPort(
    {
      write: (b) => idleWrites.push(new TextDecoder().decode(b)),
      resize: () => {},
      output: (b) => output.push(new TextDecoder().decode(b)),
      error: (err) => {
        throw err;
      },
    },
    { rows: 24, columns: 80, pixelWidth: 0, pixelHeight: 0 },
  );
  port.write(new TextEncoder().encode("idle"));
  assert.deepEqual(idleWrites, ["idle"]);

  let exitCb;
  let endCb;
  let resolveWait;
  const runPromise = port.run(
    async (_argv, _opts, handlers) => {
      exitCb = handlers.onExit;
      endCb = handlers.onEnd;
      return {
        write: async (bytes) => {
          fgWrites.push(new TextDecoder().decode(bytes));
          return bytes.length;
        },
        resize: async () => {},
        wait: () => new Promise((r) => (resolveWait = r)),
        close: async () => {},
        signal: async () => {},
      };
    },
    ["vim"],
    {},
  );
  await Promise.resolve();
  assert.equal(port.ownsForeground, true);
  port.write(new TextEncoder().encode("fg-key"));
  await Promise.resolve();
  assert.deepEqual(fgWrites, ["fg-key"]);
  exitCb(0);
  endCb();
  resolveWait(0);
  assert.equal(await runPromise, 0);
  assert.equal(port.ownsForeground, false);
});

await test("dusk_stomp: URL policy, transportFetch, abort, 1xx/204, offline fallback", async () => {
  for (const bad of [
    "javascript:alert(1)",
    "JaVa\tScRiPt:alert(1)",
    " data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
  ]) {
    assert.equal(isBlockedScheme(bad), true, "expected blocked: " + bad);
    assert.equal(validateNavigationUrl(bad).ok, false);
    assert.throws(() => assertSafeNavigationUrl(bad), /Blocked|Disallowed/);
  }
  assert.equal(validateNavigationUrl("https://kali.best/").ok, true);
  assert.equal(validateNavigationUrl("http://127.0.0.1:29415/v1/sync/health").ok, true);

  let initCount = 0;
  const mockTransport = {
    ready: false,
    async init() {
      initCount++;
      this.ready = true;
    },
    async request(url, method) {
      if (url.pathname === "/early") {
        return { status: 103, statusText: "Early Hints", headers: {}, body: null };
      }
      if (url.pathname === "/empty") {
        return { status: 204, statusText: "No Content", headers: {}, body: null };
      }
      const stream = new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(method + ":" + url.pathname));
          controller.close();
        },
      });
      return { status: 200, statusText: "OK", headers: { "x-via": "stomp" }, body: stream };
    },
  };
  const r = await transportFetch(() => Promise.resolve(mockTransport), "https://example.test/ok", {
    method: "POST",
  });
  assert.equal(initCount, 1);
  assert.equal(r.headers.get("x-via"), "stomp");
  assert.equal(await r.text(), "POST:/ok");

  const empty = await transportFetch(() => Promise.resolve(mockTransport), "https://example.test/empty");
  assert.equal(empty.status, 204);
  assert.equal(empty.body, null);

  await assert.rejects(
    () => transportFetch(() => Promise.resolve(mockTransport), "https://example.test/early"),
    /never returns/,
  );

  const ac = new AbortController();
  ac.abort(new Error("cancelled"));
  await assert.rejects(
    () => transportFetch(() => Promise.resolve(mockTransport), "https://example.test/ok", { signal: ac.signal }),
    /cancelled/,
  );

  const client = createStompClient({
    allowDirectFallback: false,
    fetchImpl: async () => new Response("", { status: 404 }),
  });
  assert.equal(STOMP_REQUIRED_ASSETS.length, 5);
  assert.equal(await client.load(), null);
  assert.equal(client.status, "offline");
  const offlineRes = await client.fetch("https://example.test/down");
  assert.equal(offlineRes.status, 503);
  const frameCfg = client.createSiteFrameConfig("https://example.test/app");
  assert.equal(frameCfg.siteFrameScript, "/stomp/siteFrame.js");
  assert.equal(frameCfg.rewriteWorkerScript, "/stomp/rewriteWorker.js");
  assert.ok(frameCfg.sandbox.includes("allow-scripts"));
  assert.ok(!frameCfg.sandbox.includes("allow-same-origin"));
  await assert.rejects(() => client.fetch("javascript:alert(1)"), /Blocked/);
});

await test("security: dusk_stomp sandbox, protocol-relative, control chars, relay TLS", async () => {
  const client = createStompClient();
  const cfg = client.createSiteFrameConfig("https://example.test/framed");
  assert.equal(cfg.sandbox, "allow-scripts allow-forms allow-popups");
  assert.ok(!cfg.sandbox.split(/\s+/).includes("allow-same-origin"));

  // Reject protocol-relative, backslash-relative, and control chars even with allowRelative: true.
  for (const bad of [
    "//evil.example",
    "//evil.example/path",
    "///evil.example/path",
    "  //evil.example",
    "/\\evil.example",
    "\\/evil.example",
    "\\\\evil.example",
    "https://example.test/\r\nX-Injected: 1",
    "/safe\npath",
    "/safe\x00path",
    "/safe\tpath",
    "/safe\x7fpath",
  ]) {
    const res = validateNavigationUrl(bad, { allowRelative: true, baseUrl: "https://app.test" });
    assert.equal(res.ok, false, "expected rejected: " + JSON.stringify(bad));
    assert.equal(res.blocked, true);
  }
  assert.equal(
    validateNavigationUrl("/safe/path", { allowRelative: true, baseUrl: "https://app.test" }).url,
    "https://app.test/safe/path",
  );
  assert.equal(
    validateNavigationUrl("./rel", { allowRelative: true, baseUrl: "https://app.test/dir/" }).url,
    "https://app.test/dir/rel",
  );
  assert.equal(
    validateNavigationUrl("/safe/path", { allowRelative: true, baseUrl: "not-a-url" }).ok,
    false,
  );

  // Relay overrides: require wss: for non-loopback hosts, allow ws: only on loopback.
  const prevStorage = globalThis.localStorage;
  const prevDevRelay = globalThis.__CSG_DEV_RELAY__;
  const storage = makeMemoryStorage();
  try {
    globalThis.localStorage = storage;
    delete globalThis.__CSG_DEV_RELAY__;

    for (const badRelay of [
      "ws://evil.example/wisp/",
      "ws://127.0.0.1.evil.example/wisp/",
      "ws://localhost.evil.example/wisp/",
      "wss://relay.example.test/\r\nwisp",
      "https://relay.example.test/wisp/",
      "javascript:alert(1)",
    ]) {
      storage.setItem(RELAY_OVERRIDE_KEY, badRelay);
      assert.equal(getRelayOverride(), null, "expected rejected relay: " + badRelay);
      storage.removeItem(RELAY_OVERRIDE_KEY);
      globalThis.__CSG_DEV_RELAY__ = badRelay;
      assert.equal(getRelayOverride(), null, "expected rejected dev relay: " + badRelay);
      delete globalThis.__CSG_DEV_RELAY__;
    }

    for (const goodRelay of [
      "wss://relay.example.test/wisp/",
      "ws://127.0.0.1:8080/wisp",
      "ws://localhost:8080/wisp",
      "ws://[::1]:8080/wisp",
    ]) {
      storage.setItem(RELAY_OVERRIDE_KEY, goodRelay);
      assert.equal(getRelayOverride(), goodRelay, "expected accepted relay: " + goodRelay);
      storage.removeItem(RELAY_OVERRIDE_KEY);
      globalThis.__CSG_DEV_RELAY__ = goodRelay;
      assert.equal(getRelayOverride(), goodRelay, "expected accepted dev relay: " + goodRelay);
      delete globalThis.__CSG_DEV_RELAY__;
    }
  } finally {
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
    if (prevDevRelay === undefined) delete globalThis.__CSG_DEV_RELAY__;
    else globalThis.__CSG_DEV_RELAY__ = prevDevRelay;
  }
});

await test("dusk_runtime: Browser Chrome default, Sync Chain discovery, token, dedup, no devbox", async () => {
  assert.equal(DEFAULT_BROWSER_WORKSPACE.id, "browser");
  assert.equal(DEFAULT_BROWSER_WORKSPACE.label, "Browser");
  assert.equal(DEFAULT_BROWSER_WORKSPACE.icon, "chrome");
  assert.equal(DEFAULT_BROWSER_WORKSPACE.iconSrc, "/brand/svg/chrome-product-icon.svg");
  assert.equal(CSGDusk.DEFAULT_BROWSER_WORKSPACE.id, "browser");

  const storage = makeMemoryStorage();
  setEnrolledBearerToken("tok-test-enrolled-1234", { storage });

  const seenHeaders = [];
  const res = await discoverSyncSessions(
    ["http://127.0.0.1:29414", "http://127.0.0.1:29415"],
    {
      storage,
      allowedOrigins: ["http://127.0.0.1:29414", "http://127.0.0.1:29415"],
      sshSessions: [
        { id: "ssh-prod", kind: "ssh", name: "workstation.lan", host: "workstation.lan", capabilities: ["terminal"] },
      ],
      fetchImpl: async (url, init) => {
        seenHeaders.push({
          url,
          auth: init?.headers?.Authorization || "",
          redirect: init?.redirect || "",
        });
        if (url === "http://127.0.0.1:29414/v1/sync/sessions") {
          return new Response(
            JSON.stringify({
              sessions: [
                { id: "ag-1", kind: "antigravity", name: "AG Desktop", capabilities: ["chat", "sync"] },
                { id: "dm-1", kind: "darkmatter-daemon", name: "DM Node", capabilities: ["sync"] },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (url === "http://127.0.0.1:29415/v1/sync/sessions") {
          return new Response("not found", { status: 404 });
        }
        if (url === "http://127.0.0.1:29415/api/sync/sessions") {
          return new Response(
            JSON.stringify({
              sessions: [
                { id: "dm-1", kind: "darkmatter-daemon", name: "DM Node", capabilities: ["firejail", "voice"] },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response("nope", { status: 500 });
      },
    },
  );

  assert.equal(res.enrolled, true);
  assert.equal(res.tokenInvalid, false);
  assert.equal(res.needsEnrollment, false);
  assert.ok(seenHeaders.every((h) => h.auth === "Bearer tok-test-enrolled-1234"));
  assert.ok(seenHeaders.every((h) => h.redirect === "error"));
  assert.equal(res.defaultWorkspace.id, "browser");
  assert.deepEqual(
    res.sessions.map((s) => s.id),
    ["browser", "ag-1", "dm-1", "ssh-prod"],
  );
  const dm = res.sessions.find((s) => s.id === "dm-1");
  assert.deepEqual(dm.capabilities.sort(), ["firejail", "sync", "voice"]);
  assert.ok(!JSON.stringify(res.sessions).toLowerCase().includes("devbox"));

  // Cached sessions never contain the bearer token.
  const cachedRaw = storage.getItem(SYNC_SESSIONS_STORAGE_KEY);
  assert.ok(cachedRaw);
  assert.ok(!cachedRaw.includes("tok-test-enrolled-1234"));

  const merged = mergeSyncSessions(
    [{ id: "browser", kind: "browser", name: "Override" }],
    [{ id: "ag-1", kind: "antigravity", name: "AG", capabilities: ["chat"] }],
    [{ id: "ag-1", kind: "antigravity", name: "AG", capabilities: ["mcp"] }],
  );
  assert.equal(merged[0].label, "Browser");
  assert.equal(merged.length, 2);
  assert.deepEqual(merged[1].capabilities.sort(), ["chat", "mcp"]);

  const runtime = await createDuskRuntime({ vfsOptions: { persistence: "memory" } });
  const desc = runtime.getWorkspaceDescriptor();
  assert.equal(desc.id, "browser");
  assert.equal(desc.icon, "chrome");
});

await test("security: dusk_runtime endpoint allowlist, redirect:error, sanitizeSession, logout, 401/403", async () => {
  // 1. Unsafe endpoint URLs are rejected before fetch() is ever invoked.
  const storage = makeMemoryStorage();
  setEnrolledBearerToken("tok-secret-never-leak", { storage });
  const fetched = [];
  const unsafeUrls = [
    "http://evil.example",
    "http://127.0.0.1.evil.example:29414",
    "http://localhost.evil.example:29414",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "//evil.example",
    "/\\evil.example",
    "https://user:pass@hub.example",
    "https://hub.example?token=abc",
    "https://hub.example#frag",
    "https://hub.example\r\nX:1",
  ];
  const blockedRes = await discoverSyncSessions(unsafeUrls, {
    storage,
    allowedOrigins: ["https://hub.example"],
    fetchImpl: async (url, init) => {
      fetched.push({ url, init });
      return new Response("{}", { status: 200 });
    },
  });
  assert.equal(fetched.length, 0);
  assert.equal(blockedRes.errors.length, unsafeUrls.length);
  assert.ok(blockedRes.errors.every((e) => e.blocked === true));
  assert.equal(blockedRes.tokenInvalid, false);
  assert.equal(blockedRes.needsEnrollment, false);

  // 2. Non-allowlisted valid origins never receive defaultToken (even loopback on another port).
  const crossCalls = [];
  const crossRes = await discoverSyncSessions(
    [
      "https://untrusted.example",
      { url: "http://127.0.0.1:9999", headers: { authorization: "Bearer spoofed" } },
      "https://hub.example",
      "http://localhost:29414",
      "http://[::1]:29414",
      { url: "https://custom-tok.example", token: "tok-ep-only" },
    ],
    {
      storage,
      allowedOrigins: ["https://hub.example", "http://localhost:29414"],
      enrolledOrigins: ["http://[::1]:29414"],
      fetchImpl: async (url, init) => {
        crossCalls.push({
          url,
          auth: init?.headers?.Authorization || init?.headers?.authorization || "",
          redirect: init?.redirect || "",
        });
        if (url.startsWith("https://untrusted.example")) {
          return new Response("unauthorized", { status: 401 });
        }
        return new Response(JSON.stringify({ sessions: [] }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    },
  );
  // Untrusted origins received no Authorization header; returning 401 there must not mark tokenInvalid.
  const untrustedCall = crossCalls.find((c) => c.url.startsWith("https://untrusted.example"));
  assert.ok(untrustedCall);
  assert.equal(untrustedCall.auth, "");
  const unallowedLoopback = crossCalls.find((c) => c.url.startsWith("http://127.0.0.1:9999"));
  assert.ok(unallowedLoopback);
  assert.equal(unallowedLoopback.auth, "");
  for (const trustedPrefix of [
    "https://hub.example",
    "http://localhost:29414",
    "http://[::1]:29414",
  ]) {
    const c = crossCalls.find((x) => x.url.startsWith(trustedPrefix));
    assert.ok(c, "missing call for " + trustedPrefix);
    assert.equal(c.auth, "Bearer tok-secret-never-leak");
    assert.equal(c.redirect, "error");
  }
  const epTokCall = crossCalls.find((c) => c.url.startsWith("https://custom-tok.example"));
  assert.ok(epTokCall);
  assert.equal(epTokCall.auth, "Bearer tok-ep-only");
  assert.equal(epTokCall.redirect, "error");
  assert.equal(crossRes.enrolled, true);
  assert.equal(crossRes.tokenInvalid, false);
  assert.equal(crossRes.needsEnrollment, false);

  // 3. Same-origin via globalThis.location.origin is allowed for defaultToken.
  const prevLocation = globalThis.location;
  try {
    globalThis.location = { origin: "https://same.example.test" };
    const sameCalls = [];
    await discoverSyncSessions(["https://same.example.test"], {
      storage,
      fetchImpl: async (url, init) => {
        sameCalls.push({ url, auth: init?.headers?.Authorization || "", redirect: init?.redirect });
        return new Response(JSON.stringify({ sessions: [] }), { status: 200 });
      },
    });
    assert.equal(sameCalls.length, 1);
    assert.equal(sameCalls[0].auth, "Bearer tok-secret-never-leak");
    assert.equal(sameCalls[0].redirect, "error");
  } finally {
    if (prevLocation === undefined) delete globalThis.location;
    else globalThis.location = prevLocation;
  }

  // 4. Authenticated 401 and 403 surface tokenInvalid: true and needsEnrollment: true.
  for (const status of [401, 403]) {
    const authErrRes = await discoverSyncSessions(["https://hub.example"], {
      storage,
      allowedOrigins: ["https://hub.example"],
      fetchImpl: async () => new Response("denied", { status }),
    });
    assert.equal(authErrRes.enrolled, true);
    assert.equal(authErrRes.tokenInvalid, true);
    assert.equal(authErrRes.needsEnrollment, true);
  }

  // 5. sanitizeSession validates endpoint and iconSrc schemes.
  const sanitized = mergeSyncSessions([
    { id: "bad-ep-1", kind: "antigravity", endpoint: "javascript:alert(1)", iconSrc: "data:image/svg+xml,<svg onload=1>" },
    { id: "bad-ep-2", kind: "antigravity", endpoint: "http://evil.example", iconSrc: "vbscript:msgbox(1)" },
    { id: "bad-ep-3", kind: "antigravity", endpoint: "//evil.example", iconSrc: "//evil.example/icon.png" },
    { id: "bad-ep-4", kind: "antigravity", endpoint: "/\\evil.example", iconSrc: "/\\evil.example/icon.png" },
    { id: "bad-ep-5", kind: "antigravity", endpoint: "https://hub.example\r\n", iconSrc: "/brand/icon.png\n" },
    { id: "", kind: "antigravity", endpoint: "javascript:alert(2)" },
    {
      id: "good-1",
      kind: "antigravity",
      endpoint: "https://hub.example/",
      iconSrc: "/brand/svg/chrome-product-icon.svg",
    },
    {
      id: "good-2",
      kind: "darkmatter-daemon",
      endpoint: "http://127.0.0.1:29415/",
      iconSrc: "https://cdn.example.test/icon.png",
    },
  ]);
  for (let i = 1; i <= 5; i++) {
    const item = sanitized.find((s) => s.id === "bad-ep-" + i);
    assert.ok(item);
    assert.equal(item.endpoint, undefined, "endpoint leaked for bad-ep-" + i);
    assert.equal(item.iconSrc, undefined, "iconSrc leaked for bad-ep-" + i);
  }
  assert.equal(sanitized.find((s) => s.kind === "antigravity" && !s.id.startsWith("bad-") && s.id !== "good-1"), undefined);
  assert.equal(sanitized.find((s) => s.id === "good-1").endpoint, "https://hub.example");
  assert.equal(sanitized.find((s) => s.id === "good-1").iconSrc, "/brand/svg/chrome-product-icon.svg");
  assert.equal(sanitized.find((s) => s.id === "good-2").endpoint, "http://127.0.0.1:29415");
  assert.equal(sanitized.find((s) => s.id === "good-2").iconSrc, "https://cdn.example.test/icon.png");
  saveCachedSyncSessions(sanitized, { storage });
  const reloaded = loadCachedSyncSessions({ storage });
  assert.equal(reloaded.find((s) => s.id === "bad-ep-1").endpoint, undefined);
  assert.equal(reloaded.find((s) => s.id === "bad-ep-1").iconSrc, undefined);

  // 6. Logout clears ALL SYNC_TOKEN_FALLBACK_KEYS.
  for (const key of SYNC_TOKEN_FALLBACK_KEYS) {
    storage.setItem(key, "legacy-" + key);
  }
  assert.equal(setEnrolledBearerToken(null, { storage }), true);
  for (const key of SYNC_TOKEN_FALLBACK_KEYS) {
    assert.equal(storage.getItem(key), null, "expected cleared key: " + key);
  }
  assert.equal(getEnrolledBearerToken({ storage }), null);

  storage.setItem(SYNC_TOKEN_FALLBACK_KEYS[1], "legacy-only");
  assert.equal(setEnrolledBearerToken("   ", { storage }), true);
  assert.equal(getEnrolledBearerToken({ storage }), null);

  // Unenrolled 401 still prompts enrollment without tokenInvalid.
  const unenrolledRes = await discoverSyncSessions(["https://hub.example"], {
    storage,
    allowedOrigins: ["https://hub.example"],
    fetchImpl: async () => new Response("auth required", { status: 401 }),
  });
  assert.equal(unenrolledRes.enrolled, false);
  assert.equal(unenrolledRes.tokenInvalid, false);
  assert.equal(unenrolledRes.needsEnrollment, true);
});

await test("hygiene: zero eval/new Function/innerHTML/fake devbox in all dusk modules", async () => {
  const dir = path.join(repoRoot, "web/ui/dusk");
  for (const name of ["guest_vfs.js", "dusk_git.js", "dusk_shell.js", "dusk_stomp.js", "dusk_runtime.js"]) {
    const content = fs.readFileSync(path.join(dir, name), "utf8");
    assert.ok(!/\beval\s*\(/.test(content), "unsafe eval in " + name);
    assert.ok(!/\bnew\s+Function\b/.test(content), "unsafe new Function in " + name);
    assert.ok(!/\.innerHTML\s*=/.test(content), "unsafe innerHTML in " + name);
    assert.ok(!/SSH:\s*devbox/i.test(content), "hardcoded devbox in " + name);
  }
});

console.log("DUSK_ENV_TESTS=" + (failed === 0 ? "OK" : "FAIL") + " passed=" + passed + " failed=" + failed);
if (failed > 0) process.exit(1);
