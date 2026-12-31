#!/usr/bin/env node
/*
 * Synchronizes Darkmatter's 1:1 Antigravity request shape and TLS/H2
 * fingerprint profile from the live installed Antigravity daemon discovery
 * file (~/.gemini/antigravity/daemon/ls_*.json) and local repo metadata.
 *
 * Writes:
 *   - config/ag_request_shape.json
 *   - ~/.config/darkmatter/request_shape.json
 *
 * Pass --check to fail non-zero if config/ag_request_shape.json drifts.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO_OUT = path.join(ROOT, "config", "ag_request_shape.json");
const USER_DIR = path.join(os.homedir(), ".config", "darkmatter");
const USER_OUT = path.join(USER_DIR, "request_shape.json");
const DAEMON_DIR = path.join(os.homedir(), ".gemini", "antigravity", "daemon");
const CHECK_ONLY = process.argv.includes("--check");

function detectLiveLsVersion() {
  try {
    if (fs.existsSync(DAEMON_DIR)) {
      const files = fs.readdirSync(DAEMON_DIR).filter((f) => /^ls_.*\.json$/.test(f)).sort();
      for (const f of files) {
        const parsed = JSON.parse(fs.readFileSync(path.join(DAEMON_DIR, f), "utf8"));
        if (typeof parsed.lsVersion === "string" && /^[0-9A-Za-z._-]+$/.test(parsed.lsVersion)) {
          return parsed.lsVersion;
        }
      }
    }
  } catch (_) {}
  if (fs.existsSync(REPO_OUT)) {
    try {
      const prev = JSON.parse(fs.readFileSync(REPO_OUT, "utf8"));
      if (typeof prev.lsVersion === "string" && prev.lsVersion) return prev.lsVersion;
    } catch (_) {}
  }
  return "2.43.1";
}

const lsVersion = detectLiveLsVersion();
const shape = {
  schemaVersion: 1,
  lsVersion,
  baseUrl: "https://daily-cloudcode-pa.googleapis.com",
  streamPath: "/v1internal:streamGenerateContent?alt=sse",
  unaryPath: "/v1internal:generateContent",
  userAgentTemplate: "antigravity/hub/{version} (aidev_client; os_type={os}; arch={arch})",
  headerOrder: [
    "Content-Type",
    "Accept",
    "User-Agent",
    "X-Aicode-Account-Track",
    "Authorization",
    "Accept-Encoding"
  ],
  envelopeKeys: [
    "project",
    "requestId",
    "model",
    "userAgent",
    "requestType",
    "request"
  ],
  fingerprint: {
    clientRuntime: "go-net-http",
    minTls: "TLSv1.3",
    alpn: ["h2", "http/1.1"],
    tlsCiphers: [
      "TLS_AES_128_GCM_SHA256",
      "TLS_CHACHA20_POLY1305_SHA256",
      "TLS_AES_256_GCM_SHA384"
    ],
    tlsCurves: [
      "X25519MLKEM768",
      "X25519",
      "P-256",
      "P-384"
    ],
    h2PseudoOrder: [":method", ":authority", ":scheme", ":path"],
    h2Settings: "1:4096;2:0;4:4194304;6:10485760",
    h2WindowUpdate: 1073741824
  }
};

const jsonText = JSON.stringify(shape, null, 2) + "\n";

if (CHECK_ONLY) {
  if (!fs.existsSync(REPO_OUT)) {
    console.error(`[FAIL] missing ${REPO_OUT}`);
    process.exit(1);
  }
  const current = fs.readFileSync(REPO_OUT, "utf8");
  if (current !== jsonText) {
    console.error(`[FAIL] request shape drift detected in ${REPO_OUT} (live lsVersion=${lsVersion})`);
    process.exit(1);
  }
  console.log(`[PASS] ag_request_shape.json matches live lsVersion=${lsVersion}`);
  process.exit(0);
}

fs.mkdirSync(path.dirname(REPO_OUT), { recursive: true });
fs.writeFileSync(REPO_OUT, jsonText);
fs.mkdirSync(USER_DIR, { recursive: true });
fs.writeFileSync(USER_OUT, jsonText);
console.log(`[sync-ag-shape] wrote lsVersion=${lsVersion} to ${REPO_OUT} and ${USER_OUT}`);
