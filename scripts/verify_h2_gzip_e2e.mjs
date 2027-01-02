#!/usr/bin/env node
// verify_h2_gzip_e2e.mjs
// End-to-end TLS 1.3 + HTTP/2 + gzip verification harness.
// Uses Node built-ins only (plus openssl CLI for ephemeral self-signed certs).

import http2 from "node:http2";
import net from "node:net";
import tls from "node:tls";
import zlib from "node:zlib";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { Duplex } from "node:stream";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const DEFAULT_BIN = path.join(REPO_ROOT, "build", "csg_orch_daemon");
const DEFAULT_UA = "antigravity/hub/2.43.1 (aidev_client; os_type=linux; arch=amd64)";
const FORBIDDEN_PATTERNS = [
  { name: "CantSeeGravity", re: /cantseegravity/i },
  { name: "csg", re: /\bcsg\b/i },
  { name: "OpenSSL", re: /openssl/i },
  { name: "curl", re: /\bcurl\b/i },
];
const H2_PREFACE = Buffer.from("PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n", "ascii");

function parseArgs(argv) {
  const opts = {
    selfTest: false,
    bin: DEFAULT_BIN,
    probeFlag: null,
    expectedUa: null,
    timeoutMs: 15000,
    verbose: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--self-test") {
      opts.selfTest = true;
    } else if (a === "--bin" && i + 1 < argv.length) {
      opts.bin = path.resolve(argv[++i]);
    } else if (a === "--probe-flag" && i + 1 < argv.length) {
      opts.probeFlag = argv[++i];
    } else if (a === "--expect-ua" && i + 1 < argv.length) {
      opts.expectedUa = argv[++i];
    } else if (a === "--timeout-ms" && i + 1 < argv.length) {
      opts.timeoutMs = Number(argv[++i]) || 15000;
    } else if (a === "--verbose" || a === "-v") {
      opts.verbose = true;
    } else if (a === "--help" || a === "-h") {
      console.log(
        "Usage: verify_h2_gzip_e2e.mjs [--self-test] [--bin <path>] [--probe-flag <flag>] [--expect-ua <ua>] [--timeout-ms <ms>] [-v]"
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return opts;
}

function generateEphemeralCert(dir) {
  const keyPath = path.join(dir, "server.key");
  const certPath = path.join(dir, "server.crt");
  const cfgPath = path.join(dir, "openssl.cnf");
  const cfg = [
    "[req]",
    "distinguished_name = dn",
    "x509_extensions = v3_ext",
    "prompt = no",
    "[dn]",
    "CN = 127.0.0.1",
    "[v3_ext]",
    "subjectAltName = IP:127.0.0.1,DNS:localhost",
    "basicConstraints = CA:TRUE",
    "keyUsage = critical,digitalSignature,keyEncipherment,keyCertSign",
    "extendedKeyUsage = serverAuth",
    "",
  ].join("\n");
  fs.writeFileSync(cfgPath, cfg, { mode: 0o600 });
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "ec",
      "-pkeyopt",
      "ec_paramgen_curve:prime256v1",
      "-nodes",
      "-days",
      "1",
      "-keyout",
      keyPath,
      "-out",
      certPath,
      "-config",
      cfgPath,
    ],
    { stdio: "pipe" }
  );
  return {
    keyPath,
    certPath,
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
  };
}

function buildTestPayload() {
  const items = [];
  for (let i = 0; i < 64; i++) {
    const tag = crypto
      .createHash("sha256")
      .update(`csg-h2-gzip-item-${i}`)
      .digest("hex")
      .slice(0, 24);
    items.push({
      index: i,
      id: `evt_${String(i).padStart(3, "0")}_${tag.slice(0, 8)}`,
      kind: i % 3 === 0 ? "model_delta" : i % 3 === 1 ? "tool_event" : "status",
      digest: tag,
      tokens: (i * 17 + 13) % 256,
      ok: i % 7 !== 0,
      note: `Synthetic multi-block payload entry ${i} verifying dynamic Huffman gzip inflation over HTTP/2 stream 1.`,
    });
  }
  const obj = {
    schema: "h2-gzip-e2e-v1",
    encoding: "gzip",
    itemCount: items.length,
    items,
  };
  const jsonBuf = Buffer.from(JSON.stringify(obj), "utf8");
  const gzBuf = zlib.gzipSync(jsonBuf, { level: 6 });
  if (jsonBuf.length <= 4096) {
    throw new Error(`Expected JSON payload > 4096 bytes, got ${jsonBuf.length}`);
  }
  const verified = zlib.gunzipSync(gzBuf);
  if (!verified.equals(jsonBuf)) {
    throw new Error("Local gzip round-trip sanity check failed");
  }
  return { jsonBuf, gzBuf };
}

class H2Tap extends Duplex {
  constructor(inner, stats) {
    super({ allowHalfOpen: false });
    this.inner = inner;
    this.stats = stats;
    this._rawBuf = Buffer.alloc(0);
    this._parsedPreface = false;
    this._captureActive = true;
    this._captureLimit = 8192;
    this._captured = 0;

    // Mirror TLSSocket metadata properties expected by node:http2.
    this.encrypted = true;
    this.authorized = inner.authorized;
    this.alpnProtocol = inner.alpnProtocol;
    this.remoteAddress = inner.remoteAddress;
    this.remotePort = inner.remotePort;
    this.localAddress = inner.localAddress;
    this.localPort = inner.localPort;

    inner.on("data", (chunk) => {
      if (this._captureActive && this._captured < this._captureLimit) {
        this._captured += chunk.length;
        this._rawBuf = Buffer.concat([this._rawBuf, chunk]);
        this._inspectFrames();
      }
      if (!this.push(chunk)) {
        inner.pause();
      }
    });
    inner.on("end", () => this.push(null));
    inner.on("close", (hadError) => {
      if (!this.destroyed) this.destroy();
      this.emit("close", hadError);
    });
    inner.on("error", (err) => this.destroy(err));
  }

  _inspectFrames() {
    if (!this._parsedPreface) {
      if (this._rawBuf.length < H2_PREFACE.length) return;
      if (this._rawBuf.subarray(0, H2_PREFACE.length).equals(H2_PREFACE)) {
        this.stats.sawPreface = true;
        this._rawBuf = this._rawBuf.subarray(H2_PREFACE.length);
        this._parsedPreface = true;
      } else {
        this._captureActive = false;
        return;
      }
    }
    while (this._rawBuf.length >= 9) {
      const len =
        (this._rawBuf[0] << 16) | (this._rawBuf[1] << 8) | this._rawBuf[2];
      const type = this._rawBuf[3];
      const flags = this._rawBuf[4];
      const streamId =
        ((this._rawBuf[5] & 0x7f) << 24) |
        (this._rawBuf[6] << 16) |
        (this._rawBuf[7] << 8) |
        this._rawBuf[8];
      if (this._rawBuf.length < 9 + len) return;
      const payload = this._rawBuf.subarray(9, 9 + len);
      this._rawBuf = this._rawBuf.subarray(9 + len);
      this.stats.frames.push({ type, flags, streamId, length: len });
      if (type === 0x04 && (flags & 0x01) === 0 && streamId === 0) {
        const settings = [];
        for (let off = 0; off + 6 <= payload.length; off += 6) {
          const id = payload.readUInt16BE(off);
          const val = payload.readUInt32BE(off + 2);
          settings.push(`${id}:${val}`);
        }
        this.stats.clientSettings.push(settings.join(";"));
      } else if (type === 0x08 && streamId === 0 && payload.length === 4) {
        const inc = payload.readUInt32BE(0) & 0x7fffffff;
        this.stats.stream0WindowUpdates.push(inc);
      }
    }
  }

  _read() {
    this.inner.resume();
  }

  _write(chunk, encoding, cb) {
    this.inner.write(chunk, encoding, cb);
  }

  _final(cb) {
    this.inner.end(cb);
  }

  _destroy(err, cb) {
    if (!this.inner.destroyed) this.inner.destroy(err);
    cb(err);
  }

  getProtocol() {
    return this.inner.getProtocol();
  }

  getCipher() {
    return this.inner.getCipher();
  }

  getSession() {
    return this.inner.getSession();
  }

  setNoDelay(noDelay) {
    if (typeof this.inner.setNoDelay === "function") {
      this.inner.setNoDelay(noDelay);
    }
    return this;
  }

  setTimeout(ms, cb) {
    if (typeof this.inner.setTimeout === "function") {
      this.inner.setTimeout(ms, cb);
    }
    return this;
  }

  setKeepAlive(enable, delay) {
    if (typeof this.inner.setKeepAlive === "function") {
      this.inner.setKeepAlive(enable, delay);
    }
    return this;
  }

  ref() {
    if (typeof this.inner.ref === "function") this.inner.ref();
    return this;
  }

  unref() {
    if (typeof this.inner.unref === "function") this.inner.unref();
    return this;
  }
}

function checkForbiddenHeaders(headers) {
  const hits = [];
  for (const [k, v] of Object.entries(headers)) {
    const valStr = Array.isArray(v) ? v.join(", ") : String(v ?? "");
    for (const { name, re } of FORBIDDEN_PATTERNS) {
      if (re.test(k) || re.test(valStr)) {
        hits.push(`${name} in ${k}`);
      }
    }
  }
  return hits;
}

const TLS_CIPHER_NAMES = new Map([
  [0x1301, "TLS_AES_128_GCM_SHA256"],
  [0x1302, "TLS_AES_256_GCM_SHA384"],
  [0x1303, "TLS_CHACHA20_POLY1305_SHA256"],
]);

function parseClientHelloCiphers(buf) {
  if (buf.length < 5 || buf[0] !== 0x16) return null;
  const recordLen = buf.readUInt16BE(3);
  if (buf.length < 5 + recordLen) return undefined; // need more bytes
  let off = 5;
  const end = 5 + recordLen;
  if (off + 4 > end || buf[off] !== 0x01) return null; // not ClientHello
  const hsLen = (buf[off + 1] << 16) | (buf[off + 2] << 8) | buf[off + 3];
  off += 4;
  const hsEnd = Math.min(end, off + hsLen);
  if (off + 34 > hsEnd) return null; // legacy_version (2) + random (32)
  off += 34;
  if (off + 1 > hsEnd) return null;
  const sidLen = buf[off];
  off += 1 + sidLen;
  if (off + 2 > hsEnd) return null;
  const csLen = buf.readUInt16BE(off);
  off += 2;
  if (csLen % 2 !== 0 || off + csLen > hsEnd) return null;
  const suites = [];
  for (let i = 0; i < csLen; i += 2) {
    const id = buf.readUInt16BE(off + i);
    suites.push(
      TLS_CIPHER_NAMES.get(id) || `0x${id.toString(16).padStart(4, "0")}`
    );
  }
  return suites;
}

function startH2GzipServer(certInfo, payload) {
  const stats = {
    tlsVersion: null,
    alpn: null,
    cipher: null,
    clientHelloCiphers: [],
    sawPreface: false,
    clientSettings: [],
    stream0WindowUpdates: [],
    frames: [],
    requests: [],
  };

  const h2Server = http2.createSecureServer({
    key: certInfo.key,
    cert: certInfo.cert,
    minVersion: "TLSv1.3",
    ALPNProtocols: ["h2"],
    honorCipherOrder: false,
  });

  h2Server.on("stream", (stream, headers) => {
    const pseudoOrder = [];
    const regularOrder = [];
    for (const k of Object.keys(headers)) {
      if (k.startsWith(":")) pseudoOrder.push(k);
      else regularOrder.push(k);
    }
    stats.requests.push({
      method: headers[":method"] || "",
      authority: headers[":authority"] || "",
      scheme: headers[":scheme"] || "",
      path: headers[":path"] || "",
      pseudoOrder,
      regularOrder,
      headers: { ...headers },
      forbiddenHits: checkForbiddenHeaders(headers),
    });

    stream.respond({
      ":status": 200,
      "content-type": "application/json",
      "content-encoding": "gzip",
      "content-length": String(payload.gzBuf.length),
      "cache-control": "no-store",
    });
    stream.end(payload.gzBuf);
  });

  const tlsServer = tls.createServer(
    {
      key: certInfo.key,
      cert: certInfo.cert,
      minVersion: "TLSv1.3",
      ALPNProtocols: ["h2"],
      honorCipherOrder: false,
    },
    (tlsSock) => {
      stats.tlsVersion = tlsSock.getProtocol();
      stats.alpn = tlsSock.alpnProtocol;
      stats.cipher = tlsSock.getCipher()?.name || null;
      const tap = new H2Tap(tlsSock, stats);
      h2Server.emit("secureConnection", tap);
    }
  );

  const tcpServer = net.createServer((rawSock) => {
    let peekBuf = Buffer.alloc(0);
    let handedOff = false;
    const handoff = () => {
      if (handedOff) return;
      handedOff = true;
      rawSock.removeListener("data", onData);
      rawSock.pause();
      if (peekBuf.length > 0) {
        rawSock.unshift(peekBuf);
      }
      tlsServer.emit("connection", rawSock);
    };
    const onData = (chunk) => {
      peekBuf = Buffer.concat([peekBuf, chunk]);
      const parsed = parseClientHelloCiphers(peekBuf);
      if (parsed === undefined && peekBuf.length < 16384) {
        return;
      }
      if (Array.isArray(parsed)) {
        stats.clientHelloCiphers = parsed;
      }
      handoff();
    };
    rawSock.on("data", onData);
    rawSock.once("error", () => {});
  });

  return new Promise((resolve, reject) => {
    tcpServer.once("error", reject);
    tcpServer.listen(0, "127.0.0.1", () => {
      const addr = tcpServer.address();
      resolve({
        port: addr.port,
        url: `https://127.0.0.1:${addr.port}/v1internal:h2GzipProbe`,
        stats,
        close: () =>
          new Promise((done) => {
            try {
              h2Server.close(() => {});
            } catch {}
            try {
              tlsServer.close(() => {});
            } catch {}
            tcpServer.close(() => done());
          }),
      });
    });
  });
}

function runNodeSelfTest(server, certInfo, payload) {
  return new Promise((resolve, reject) => {
    const client = http2.connect(`https://127.0.0.1:${server.port}`, {
      ca: certInfo.cert,
      minVersion: "TLSv1.3",
      ALPNProtocols: ["h2"],
    });
    client.once("error", (err) => {
      client.close();
      reject(err);
    });
    const req = client.request({
      ":method": "GET",
      ":authority": `127.0.0.1:${server.port}`,
      ":scheme": "https",
      ":path": "/v1internal:h2GzipProbe",
      "user-agent": DEFAULT_UA,
      "accept-encoding": "gzip",
      accept: "application/json",
    });
    const chunks = [];
    let respHeaders = null;
    req.on("response", (h) => {
      respHeaders = h;
    });
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      client.close();
      const raw = Buffer.concat(chunks);
      if (!respHeaders || respHeaders[":status"] !== 200) {
        return reject(new Error(`Unexpected status: ${respHeaders?.[":status"]}`));
      }
      if (respHeaders["content-encoding"] !== "gzip") {
        return reject(
          new Error(`Expected content-encoding: gzip, got ${respHeaders["content-encoding"]}`)
        );
      }
      const inflated = zlib.gunzipSync(raw);
      if (!inflated.equals(payload.jsonBuf)) {
        return reject(
          new Error(
            `Inflated mismatch: got ${inflated.length} bytes vs expected ${payload.jsonBuf.length}`
          )
        );
      }
      resolve({ status: respHeaders[":status"], rawBytes: raw.length, inflatedBytes: inflated.length });
    });
    req.on("error", (err) => {
      client.close();
      reject(err);
    });
    req.end();
  });
}

function detectProbeFlag(binPath) {
  return new Promise((resolve) => {
    const child = spawn(binPath, ["--help"], { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(null);
    }, 3000);
    child.stdout.on("data", (c) => (out += c.toString("utf8")));
    child.stderr.on("data", (c) => (out += c.toString("utf8")));
    child.on("close", () => {
      clearTimeout(timer);
      if (out.includes("--wire-probe-h2-get")) resolve("--wire-probe-h2-get");
      else if (out.includes("--wire-probe-url")) resolve("--wire-probe-url");
      else resolve(null);
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
  });
}

function runBinaryProbe(binPath, probeFlag, url, certInfo, timeoutMs) {
  return new Promise((resolve, reject) => {
    const env = {
      ...process.env,
      SSL_CERT_FILE: certInfo.certPath,
      CURL_CA_BUNDLE: certInfo.certPath,
    };
    const child = spawn(binPath, [probeFlag, url], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    const stdoutChunks = [];
    const stderrChunks = [];
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Binary probe timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on("data", (c) => stdoutChunks.push(c));
    child.stderr.on("data", (c) => stderrChunks.push(c));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({
        code,
        signal,
        stdout: Buffer.concat(stdoutChunks),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      });
    });
  });
}

function extractBodyBuffer(stdoutBuf, expectedJsonBuf) {
  if (stdoutBuf.equals(expectedJsonBuf)) return stdoutBuf;
  const trimmed = Buffer.from(stdoutBuf.toString("utf8").trim(), "utf8");
  if (trimmed.equals(expectedJsonBuf)) return trimmed;
  // Support wrapper JSON output containing a `body` string if a probe emits metadata.
  try {
    const parsed = JSON.parse(trimmed.toString("utf8"));
    if (parsed && typeof parsed.body === "string") {
      const inner = Buffer.from(parsed.body, "utf8");
      if (inner.equals(expectedJsonBuf)) return inner;
    }
  } catch {}
  return trimmed;
}

function verifyServerStats(stats, opts) {
  const failures = [];
  if (stats.tlsVersion !== "TLSv1.3") {
    failures.push(`TLS version ${stats.tlsVersion} != TLSv1.3`);
  }
  if (stats.alpn !== "h2") {
    failures.push(`ALPN ${stats.alpn} != h2`);
  }
  if (!opts.selfTest) {
    const firstCipher = stats.clientHelloCiphers[0] || null;
    if (firstCipher !== "TLS_AES_128_GCM_SHA256") {
      failures.push(
        `ClientHello first cipher ${firstCipher} != TLS_AES_128_GCM_SHA256 (offered: [${stats.clientHelloCiphers.join(",")}])`
      );
    }
    if (stats.cipher !== "TLS_AES_128_GCM_SHA256") {
      failures.push(
        `Negotiated cipher ${stats.cipher} != TLS_AES_128_GCM_SHA256`
      );
    }
  }
  if (!stats.sawPreface) {
    failures.push("Did not observe HTTP/2 client connection preface");
  }
  if (stats.requests.length !== 1) {
    failures.push(`Expected 1 HTTP/2 request, saw ${stats.requests.length}`);
  } else {
    const r = stats.requests[0];
    const ae = String(r.headers["accept-encoding"] || "");
    if (!ae.toLowerCase().includes("gzip")) {
      failures.push(`accept-encoding missing gzip: "${ae}"`);
    }
    const ua = String(r.headers["user-agent"] || "");
    if (!ua) {
      failures.push("Missing user-agent header");
    } else if (opts.expectedUa && ua !== opts.expectedUa) {
      failures.push(`user-agent mismatch: got "${ua}", expected "${opts.expectedUa}"`);
    }
    if (r.forbiddenHits.length > 0) {
      failures.push(`Forbidden header strings: ${r.forbiddenHits.join(", ")}`);
    }
    const wantPseudo = [":method", ":authority", ":scheme", ":path"];
    if (!opts.selfTest && r.pseudoOrder.join(",") !== wantPseudo.join(",")) {
      failures.push(
        `Pseudo-header order mismatch: got [${r.pseudoOrder.join(",")}], expected [${wantPseudo.join(",")}]`
      );
    }
  }
  if (!opts.selfTest && stats.stream0WindowUpdates.length === 0) {
    failures.push("Missing stream-0 WINDOW_UPDATE frame");
  }
  return failures;
}

async function main() {
  const opts = parseArgs(process.argv);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-h2-e2e-"));
  let server = null;
  let exitCode = 0;

  try {
    const certInfo = generateEphemeralCert(tmpDir);
    const payload = buildTestPayload();
    server = await startH2GzipServer(certInfo, payload);

    if (opts.selfTest) {
      const res = await runNodeSelfTest(server, certInfo, payload);
      const failures = verifyServerStats(server.stats, opts);
      if (failures.length > 0) {
        console.error("SELF-TEST FAIL:", failures.join("; "));
        exitCode = 1;
      } else {
        const req = server.stats.requests[0];
        console.log(
          JSON.stringify({
            mode: "self-test",
            result: "PASS",
            tls: server.stats.tlsVersion,
            cipher: server.stats.cipher,
            clientHelloCiphers: server.stats.clientHelloCiphers,
            alpn: server.stats.alpn,
            preface: server.stats.sawPreface,
            clientSettings: server.stats.clientSettings,
            stream0WindowUpdates: server.stats.stream0WindowUpdates,
            pseudoOrder: req.pseudoOrder,
            regularOrder: req.regularOrder,
            acceptEncoding: req.headers["accept-encoding"],
            userAgent: req.headers["user-agent"],
            forbiddenHits: req.forbiddenHits,
            gzipBytes: res.rawBytes,
            inflatedBytes: res.inflatedBytes,
          })
        );
      }
      return;
    }

    if (!fs.existsSync(opts.bin)) {
      throw new Error(`Binary not found: ${opts.bin}`);
    }
    const probeFlag = opts.probeFlag || (await detectProbeFlag(opts.bin));
    if (!probeFlag) {
      throw new Error(
        `No H2 probe flag found in ${opts.bin} --help (expected --wire-probe-h2-get or --wire-probe-url)`
      );
    }

    const run = await runBinaryProbe(
      opts.bin,
      probeFlag,
      server.url,
      certInfo,
      opts.timeoutMs
    );
    if (run.code !== 0) {
      console.error(
        `FAIL: ${opts.bin} ${probeFlag} exited code=${run.code} signal=${run.signal}\nstderr: ${run.stderr.slice(0, 1024)}`
      );
      exitCode = 1;
      return;
    }

    const bodyBuf = extractBodyBuffer(run.stdout, payload.jsonBuf);
    const bodyMatch = bodyBuf.equals(payload.jsonBuf);
    const failures = verifyServerStats(server.stats, opts);
    if (!bodyMatch) {
      failures.push(
        `Inflated body mismatch: got ${bodyBuf.length} bytes vs expected ${payload.jsonBuf.length} bytes`
      );
    }

    const req = server.stats.requests[0] || {};
    const summary = {
      mode: "c-binary-e2e",
      bin: opts.bin,
      probeFlag,
      result: failures.length === 0 ? "PASS" : "FAIL",
      tls: server.stats.tlsVersion,
      cipher: server.stats.cipher,
      clientHelloCiphers: server.stats.clientHelloCiphers,
      alpn: server.stats.alpn,
      preface: server.stats.sawPreface,
      clientSettings: server.stats.clientSettings,
      stream0WindowUpdates: server.stats.stream0WindowUpdates,
      pseudoOrder: req.pseudoOrder || [],
      regularOrder: req.regularOrder || [],
      acceptEncoding: req.headers?.["accept-encoding"] || "",
      userAgent: req.headers?.["user-agent"] || "",
      forbiddenHits: req.forbiddenHits || [],
      gzipBytes: payload.gzBuf.length,
      expectedBytes: payload.jsonBuf.length,
      receivedBytes: bodyBuf.length,
      bodyMatch,
      failures,
    };

    if (opts.verbose && run.stderr) {
      summary.stderrTail = run.stderr.slice(-512);
    }
    console.log(JSON.stringify(summary));
    if (failures.length > 0) exitCode = 1;
  } finally {
    if (server) {
      await server.close();
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
    process.exit(exitCode);
  }
}

main().catch((err) => {
  console.error(`ERROR: ${err.message}`);
  process.exit(1);
});
