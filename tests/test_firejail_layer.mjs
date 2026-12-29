#!/usr/bin/env node
import assert from "node:assert/strict";
import {
  TARGET_MODES,
  buildCommandArgv,
  buildHostArgv,
  buildJoinArgv,
  buildListArgv,
  buildRemoteArgv,
  buildShutdownArgv,
  createDefaultJail,
  createFirejailProfileStore,
  exportJailsJson,
  formatShellCommand,
  getCandidateJailsPaths,
  importJailsJson,
  isFirejailMode,
  isJailRunning,
  isRemoteMode,
  normalizeTargetMode,
  parseFirejailList,
  renderProxychainsConf,
  validateExtraFlag,
  validateJailName,
  validatePath,
  validateProxyLine,
  validateSshHost,
  validateSshUser,
} from "../web/ui/firejail/firejail_layer.js";

// 1. Target mode switching helpers.
assert.equal(normalizeTargetMode("host"), TARGET_MODES.HOST);
assert.equal(normalizeTargetMode("remote"), TARGET_MODES.REMOTE);
assert.equal(normalizeTargetMode("firejail-host"), TARGET_MODES.FIREJAIL_HOST);
assert.equal(normalizeTargetMode("FIREJAIL-REMOTE"), TARGET_MODES.FIREJAIL_REMOTE);
assert.throws(() => normalizeTargetMode("docker"));
assert.equal(isFirejailMode("firejail-host"), true);
assert.equal(isFirejailMode("firejail-remote"), true);
assert.equal(isFirejailMode("host"), false);
assert.equal(isRemoteMode("remote"), true);
assert.equal(isRemoteMode("firejail-remote"), true);
assert.equal(isRemoteMode("host"), false);

// 2. jails.json discovery paths.
const candidates = getCandidateJailsPaths({
  CSG_JAILS_JSON: "/custom/jails.json",
  HOME: "/home/dev",
});
assert.equal(candidates[0], "/custom/jails.json");
assert.ok(candidates.some((p) => p.includes("Code - Insiders/User/globalStorage/e9x.firejail-manager/jails.json")));
assert.ok(candidates.some((p) => p.includes("Code/User/globalStorage/e9x.firejail-manager/jails.json")));
assert.ok(candidates.some((p) => p.includes("Darkmatter/User/globalStorage/e9x.firejail-manager/jails.json")));
assert.ok(candidates.some((p) => p.includes("Antigravity/User/globalStorage/e9x.firejail-manager/jails.json")));

// 3. jails.json import/export round-trip and default-true semantics.
const rawJson = JSON.stringify([
  {
    name: "dev-box",
    privateDir: "~/jails/dev-box",
    net: "none",
    capsDropAll: true,
    seccomp: true,
    proxychainsEnabled: true,
    proxychains: ["socks5 127.0.0.1 9050"],
  },
  {
    name: "remote-box",
    privateDir: "/srv/jails/remote",
    profile: "/etc/firejail/server.profile",
    privateTmp: false,
    noprofile: false,
    targetMode: "firejail-remote",
    remoteHost: "build.example.org",
    remoteUser: "ops",
    remotePort: 2222,
  },
]);
const imported = importJailsJson(rawJson);
assert.equal(imported.length, 2);
assert.equal(imported[0].privateTmp, true);
assert.equal(imported[0].noprofile, true);
assert.equal(imported[0].tab, true);
assert.equal(imported[0].nonewprivs, true);
assert.equal(imported[0].noroot, true);
assert.deepEqual(imported[0].extraArgs, []);
assert.equal(imported[1].privateTmp, false);
assert.equal(imported[1].remotePort, 2222);

const exported = exportJailsJson(imported);
assert.ok(exported.includes("\n  {"));
assert.deepEqual(importJailsJson(exported), imported);
assert.throws(() => importJailsJson('[{"name":"dup","privateDir":"/a"},{"name":"dup","privateDir":"/b"}]'));
assert.throws(() => importJailsJson('{"not":"array"}'));

// 4. Host, remote, join, shutdown, list argv builders + proxychains4.
const hostJail = createDefaultJail("agent-1", "~/jails/agent-1", {
  netNone: true,
  capsDropAll: true,
  seccomp: true,
  proxychainsEnabled: true,
  proxychains: ["socks5 127.0.0.1 1080"],
});
const pcConf = renderProxychainsConf(hostJail.proxychains);
assert.ok(pcConf.includes("[ProxyList]\nsocks5 127.0.0.1 1080\n"));

const hostArgv = buildHostArgv(hostJail, ["bash", "-lc", "echo hi"], {
  homeDir: "/home/dev",
  proxychainsConf: "/home/dev/.config/csg/pc.conf",
});
assert.equal(hostArgv[0], "firejail");
assert.ok(hostArgv.includes("--name=agent-1"));
assert.ok(hostArgv.includes("--private=/home/dev/jails/agent-1"));
assert.ok(hostArgv.includes("--net=none"));
assert.ok(hostArgv.includes("--noroot"));
assert.ok(hostArgv.includes("--caps.drop=all"));
assert.ok(hostArgv.includes("--seccomp"));
const wlIdx = hostArgv.indexOf("--whitelist=/home/dev/.config/csg/pc.conf");
const pcIdx = hostArgv.indexOf("proxychains4");
assert.ok(wlIdx >= 0 && pcIdx > wlIdx);
assert.equal(hostArgv[pcIdx + 1], "-f");
assert.equal(hostArgv[pcIdx + 2], "/home/dev/.config/csg/pc.conf");

const joinArgv = buildJoinArgv(hostJail, ["bash"], {
  proxychainsConf: "/home/dev/.config/csg/pc.conf",
});
assert.deepEqual(joinArgv, [
  "firejail",
  "--join=agent-1",
  "proxychains4",
  "-f",
  "/home/dev/.config/csg/pc.conf",
  "bash",
]);

const remoteJail = createDefaultJail("remote-1", "/srv/jails/r1", {
  targetMode: "firejail-remote",
  remoteHost: "edge.example.org",
  remoteUser: "ops",
  remotePort: 22022,
  net: "none",
  profile: "/etc/firejail/ops.profile",
});
const remoteArgv = buildRemoteArgv(remoteJail, ["sh", "-c", "printf 'ok'"]);
assert.deepEqual(remoteArgv.slice(0, 9), [
  "ssh",
  "-o",
  "BatchMode=yes",
  "-p",
  "22022",
  "ops@edge.example.org",
  "--",
  "firejail",
  "--name=remote-1",
]);
assert.ok(remoteArgv.includes("--profile=/etc/firejail/ops.profile"));
assert.ok(!remoteArgv.includes("--noprofile"));
assert.ok(formatShellCommand(remoteArgv).includes("'printf '\\''ok'\\'''"));

assert.deepEqual(buildShutdownArgv(remoteJail).slice(6), ["--", "firejail", "--shutdown=remote-1"]);
assert.deepEqual(buildListArgv(remoteJail).slice(6), ["--", "firejail", "--list"]);

// 5. Profile store target mode switching.
const store = createFirejailProfileStore([remoteJail], "host");
assert.deepEqual(store.buildCommandFor("remote-1", ["ls", "-la"]), ["ls", "-la"]);
store.setTargetMode("remote");
assert.deepEqual(store.buildCommandFor("remote-1", ["ls", "-la"]), [
  "ssh",
  "-o",
  "BatchMode=yes",
  "-p",
  "22022",
  "ops@edge.example.org",
  "--",
  "ls",
  "-la",
]);
store.setTargetMode("firejail-host");
assert.equal(store.buildCommandFor("remote-1", ["ls"])[0], "firejail");
store.setTargetMode("firejail-remote");
assert.equal(store.buildCommandFor("remote-1", ["ls"])[0], "ssh");
assert.deepEqual(buildCommandArgv(null, ["pwd"], { targetMode: "host" }), ["pwd"]);

// 6. firejail --list parsing.
const listOut = [
  "101:user:agent-1:/usr/bin/firejail --name=agent-1 http://127.0.0.1:8080",
  "",
  "malformed",
  "202:ops:remote-1:/usr/bin/firejail --name=remote-1 node app.js",
].join("\n");
const entries = parseFirejailList(listOut);
assert.equal(entries.length, 2);
assert.equal(entries[0].pid, 101);
assert.ok(entries[0].command.includes("http://127.0.0.1:8080"));
assert.equal(isJailRunning(entries, "agent-1"), true);
assert.equal(isJailRunning(entries, "missing"), false);

// 7. Injection rejection.
assert.equal(validateJailName("-evil"), false);
assert.equal(validateJailName("bad/name"), false);
assert.equal(validateJailName("bad;id"), false);
assert.equal(validatePath("/tmp/../etc/passwd"), false);
assert.equal(validatePath("/tmp/$(whoami)"), false);
assert.equal(validateSshHost("-oProxyCommand=id"), false);
assert.equal(validateSshHost("host;id"), false);
assert.equal(validateSshHost("[::1]"), true);
assert.equal(validateSshUser("-evil"), false);
assert.equal(validateProxyLine("socks5 127.0.0.1 9050;id"), false);
assert.equal(validateExtraFlag("--env=X=$(id)"), false);
assert.throws(() => buildRemoteArgv({ ...remoteJail, remoteHost: "-oProxyCommand=sh" }, ["id"]));

console.log("[PASS] test_firejail_layer.mjs: all checks passed");
