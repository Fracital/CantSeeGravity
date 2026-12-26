/*
 * Real CSG1-framed PTY / shell bridge server for web/ui/terminal/ (zero npm, Node stdlib only).
 * Speaks RFC 6455 binary WebSocket carrying CSG1 packets (magic 0x43534731, 28-byte header, IEEE CRC-32)
 * with TR (0x5452) terminal payloads (CREATE, INPUT, OUTPUT, CWD, EXIT, CLOSE, SPLIT, CLEAR).
 * Tracks persistent per-session CWD across commands, binds strictly to 127.0.0.1,
 * enforces a 10s per-command timeout with SIGTERM/SIGKILL cleanup, and caps output at 256 KiB.
 */

import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CSG_MAGIC = 0x43534731;
const CSG_VERSION = 1;
const CSG_HEADER_SIZE = 28;
const CSG_PKT_HELLO = 0x01;
const CSG_PKT_HELLO_ACK = 0x02;
const CSG_PKT_DATA = 0x03;
const CSG_PKT_PING = 0x05;
const CSG_PKT_PONG = 0x06;
const CSG_FLAG_RELIABLE = 0x01;
const CSG_FLAG_ORDERED = 0x02;
const CSG_CHAN_RELIABLE_ORDERED = 2;

const TERM_WIRE_MAGIC = 0x5452;
const TERM_OP_CREATE = 0x01;
const TERM_OP_CLOSE = 0x03;
const TERM_OP_INPUT = 0x04;
const TERM_OP_OUTPUT = 0x05;
const TERM_OP_CWD = 0x07;
const TERM_OP_EXIT = 0x08;
const TERM_OP_SPLIT = 0x0A;

export const DEFAULT_COMMAND_TIMEOUT_MS = 10_000;
export const MAX_OUTPUT_BYTES = 256 * 1024;
const SIGKILL_GRACE_MS = 1000;

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(bytes, init = 0) {
  let c = (~init) >>> 0;
  for (let i = 0; i < bytes.length; i++) c = CRC32_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (~c) >>> 0;
}

function encodeCsgPacket({ type, flags = 0, channel = CSG_CHAN_RELIABLE_ORDERED, sessionId = 1, seq = 1, ack = 0, payload = new Uint8Array(0) }) {
  const pkt = new Uint8Array(CSG_HEADER_SIZE + payload.length);
  const dv = new DataView(pkt.buffer);
  dv.setUint32(0, CSG_MAGIC, false);
  pkt[4] = CSG_VERSION;
  pkt[5] = type;
  pkt[6] = flags;
  pkt[7] = channel;
  dv.setUint32(8, sessionId >>> 0, false);
  dv.setUint16(12, seq & 0xFFFF, false);
  dv.setUint16(14, ack & 0xFFFF, false);
  dv.setUint32(16, 0, false);
  dv.setUint16(20, 32, false);
  dv.setUint16(22, payload.length & 0xFFFF, false);
  pkt.set(payload, CSG_HEADER_SIZE);
  let sum = crc32(pkt.subarray(0, 24), 0);
  if (payload.length > 0) sum = crc32(payload, sum);
  dv.setUint32(24, sum, false);
  return pkt;
}

function decodeCsgPacket(bytes) {
  if (!bytes || bytes.byteLength < CSG_HEADER_SIZE) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, false) !== CSG_MAGIC || bytes[4] !== CSG_VERSION) return null;
  const payloadLen = dv.getUint16(22, false);
  if (bytes.byteLength < CSG_HEADER_SIZE + payloadLen) return null;
  const payload = bytes.subarray(CSG_HEADER_SIZE, CSG_HEADER_SIZE + payloadLen);
  let sum = crc32(bytes.subarray(0, 24), 0);
  if (payloadLen > 0) sum = crc32(payload, sum);
  if (sum !== dv.getUint32(24, false)) return null;
  return { type: bytes[5], seq: dv.getUint16(12, false), payload };
}

function encodeTermWire(op, termId, dataBytes = new Uint8Array(0)) {
  const buf = new Uint8Array(8 + dataBytes.length);
  const dv = new DataView(buf.buffer);
  dv.setUint16(0, TERM_WIRE_MAGIC, false);
  buf[2] = op;
  buf[3] = 0;
  dv.setUint16(4, termId & 0xFFFF, false);
  dv.setUint16(6, dataBytes.length & 0xFFFF, false);
  buf.set(dataBytes, 8);
  return buf;
}

function decodeTermWire(bytes) {
  if (!bytes || bytes.byteLength < 8) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint16(0, false) !== TERM_WIRE_MAGIC) return null;
  const len = dv.getUint16(6, false);
  if (bytes.byteLength < 8 + len) return null;
  return { op: bytes[2], termId: dv.getUint16(4, false), data: bytes.subarray(8, 8 + len) };
}

function wsSendBinary(socket, u8) {
  if (!socket || socket.destroyed || !socket.writable) return;
  const len = u8.byteLength;
  let hdr;
  if (len < 126) {
    hdr = Buffer.from([0x82, len]);
  } else if (len < 65536) {
    hdr = Buffer.alloc(4);
    hdr[0] = 0x82; hdr[1] = 126; hdr.writeUInt16BE(len, 2);
  } else {
    hdr = Buffer.alloc(10);
    hdr[0] = 0x82; hdr[1] = 127; hdr.writeBigUInt64BE(BigInt(len), 2);
  }
  socket.write(Buffer.concat([hdr, Buffer.from(u8.buffer, u8.byteOffset, u8.byteLength)]));
}

function terminateProcessTree(child) {
  if (!child || child.killed || child.exitCode !== null) return null;
  try {
    child.kill("SIGTERM");
  } catch {}
  const killTimer = setTimeout(() => {
    if (child.exitCode === null) {
      try {
        child.kill("SIGKILL");
      } catch {}
    }
  }, SIGKILL_GRACE_MS);
  if (typeof killTimer.unref === "function") killTimer.unref();
  return killTimer;
}

export function extractCwdMarker(output, marker, fallbackCwd) {
  const token = `${marker}:`;
  const idx = output.lastIndexOf(token);
  if (idx < 0) return { text: output, cwd: fallbackCwd };
  const after = output.slice(idx + token.length);
  const nl = after.indexOf("\n");
  const candidate = (nl >= 0 ? after.slice(0, nl) : after).trim();
  const before = output.slice(0, idx).replace(/\r?\n$/, "");
  const tail = nl >= 0 ? after.slice(nl + 1) : "";
  const text = before + (before && tail ? "\n" : "") + tail;
  let nextCwd = fallbackCwd;
  if (candidate) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
        nextCwd = candidate;
      }
    } catch {}
  }
  return { text, cwd: nextCwd };
}

export function executeSessionCommand(cmd, sessionCwd, {
  timeoutMs = DEFAULT_COMMAND_TIMEOUT_MS,
  maxOutputBytes = MAX_OUTPUT_BYTES,
  env = process.env,
  onSpawn = null
} = {}) {
  return new Promise((resolve) => {
    const marker = `__CSG_CWD_${crypto.randomBytes(6).toString("hex")}__`;
    const wrapped = `{ ${cmd}\n}; __csg_ec=$?; printf '\\n%s:%s\\n' '${marker}' "$(pwd -P)"; exit $__csg_ec`;
    const child = spawn("/bin/sh", ["-c", wrapped], { cwd: sessionCwd, env });
    if (typeof onSpawn === "function") onSpawn(child);

    let outBytes = 0;
    let truncated = false;
    let timedOut = false;
    const chunks = [];
    let killTimer = null;

    const appendChunk = (buf) => {
      if (!buf || !buf.length) return;
      if (truncated) return;
      if (outBytes + buf.length > maxOutputBytes) {
        const allow = Math.max(0, maxOutputBytes - outBytes);
        if (allow > 0) chunks.push(buf.subarray(0, allow));
        outBytes = maxOutputBytes;
        truncated = true;
        return;
      }
      chunks.push(buf);
      outBytes += buf.length;
    };

    child.stdout.on("data", appendChunk);
    child.stderr.on("data", appendChunk);

    const timer = setTimeout(() => {
      timedOut = true;
      killTimer = terminateProcessTree(child);
    }, timeoutMs);
    if (typeof timer.unref === "function") timer.unref();

    const finish = (code) => {
      clearTimeout(timer);
      if (killTimer) clearTimeout(killTimer);
      const raw = Buffer.concat(chunks).toString("utf8");
      const parsed = extractCwdMarker(raw, marker, sessionCwd);
      let text = parsed.text;
      if (truncated) {
        text += `${text ? "\n" : ""}[csg-pty: output truncated at ${Math.round(maxOutputBytes / 1024)} KiB]`;
      }
      if (timedOut) {
        text += `${text ? "\n" : ""}[csg-pty: command timed out after ${Math.round(timeoutMs / 1000)}s]`;
      }
      resolve({
        output: text,
        cwd: parsed.cwd,
        code: timedOut ? 124 : (code ?? 0),
        truncated,
        timedOut
      });
    };

    child.on("error", (err) => {
      appendChunk(Buffer.from(String(err?.message || "spawn error") + "\n", "utf8"));
      finish(127);
    });
    child.on("close", (code) => finish(code));
  });
}

export function startTerminalPtyServer({
  port = 0,
  cwd = process.cwd(),
  staticRoot = __dirname,
  timeoutMs = DEFAULT_COMMAND_TIMEOUT_MS,
  maxOutputBytes = MAX_OUTPUT_BYTES
} = {}) {
  const resolvedRoot = path.resolve(staticRoot);
  const server = http.createServer((req, res) => {
    const u = (req.url || "/").split("?")[0];
    const rel = u === "/" || u === "/terminal-standalone" ? "index.html" : u.replace(/^\/+/, "");
    const fp = path.resolve(resolvedRoot, rel);
    if (!fp.startsWith(resolvedRoot + path.sep) && fp !== resolvedRoot) {
      res.writeHead(403); res.end("forbidden"); return;
    }
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404); res.end("not found"); return;
    }
    const ext = path.extname(fp);
    const ct = ext === ".html" ? "text/html; charset=utf-8"
      : ext === ".css" ? "text/css; charset=utf-8"
      : ext === ".js" || ext === ".mjs" ? "application/javascript; charset=utf-8"
      : "application/octet-stream";
    res.writeHead(200, { "content-type": ct });
    fs.createReadStream(fp).pipe(res);
  });

  server.on("upgrade", (req, socket) => {
    const key = req.headers["sec-websocket-key"];
    if (!key) { socket.destroy(); return; }
    const accept = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
      "Upgrade: websocket\r\n" +
      "Connection: Upgrade\r\n" +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    );

    let rxBuf = Buffer.alloc(0);
    let seq = 1;
    const sessionId = 1001;
    const enc = new TextEncoder();
    const termCwds = new Map([[0, cwd]]);
    const activeChildren = new Map();

    const sendTerm = (op, termId, data) => {
      const body = encodeTermWire(op, termId, data);
      const pkt = encodeCsgPacket({
        type: CSG_PKT_DATA,
        flags: CSG_FLAG_RELIABLE | CSG_FLAG_ORDERED,
        sessionId,
        seq: seq++,
        payload: body
      });
      wsSendBinary(socket, pkt);
    };

    const cleanupAllChildren = () => {
      for (const child of activeChildren.values()) {
        terminateProcessTree(child);
      }
      activeChildren.clear();
    };
    socket.on("close", cleanupAllChildren);
    socket.on("error", cleanupAllChildren);

    const handleFrame = (payload) => {
      const pkt = decodeCsgPacket(payload);
      if (!pkt) return;
      if (pkt.type === CSG_PKT_HELLO) {
        const ackPayload = new Uint8Array(24);
        ackPayload.set(pkt.payload.subarray(0, 8), 0);
        wsSendBinary(socket, encodeCsgPacket({ type: CSG_PKT_HELLO_ACK, sessionId, seq: seq++, ack: pkt.seq, payload: ackPayload }));
        sendTerm(TERM_OP_CWD, 0, enc.encode(termCwds.get(0) || cwd));
      } else if (pkt.type === CSG_PKT_PING) {
        wsSendBinary(socket, encodeCsgPacket({ type: CSG_PKT_PONG, sessionId, seq: seq++, ack: pkt.seq, payload: pkt.payload }));
      } else if (pkt.type === CSG_PKT_DATA) {
        const msg = decodeTermWire(pkt.payload);
        if (!msg) return;
        if (msg.op === TERM_OP_CREATE || msg.op === TERM_OP_SPLIT) {
          const baseCwd = termCwds.get(msg.termId) || cwd;
          termCwds.set(msg.termId, baseCwd);
          sendTerm(TERM_OP_CWD, msg.termId, enc.encode(baseCwd));
          return;
        }
        if (msg.op === TERM_OP_CLOSE) {
          const running = activeChildren.get(msg.termId);
          if (running) {
            terminateProcessTree(running);
            activeChildren.delete(msg.termId);
          }
          termCwds.delete(msg.termId);
          return;
        }
        if (msg.op !== TERM_OP_INPUT) return;

        /* Handle Ctrl+C (ETX 0x03) interrupt against active child */
        if (msg.data.byteLength === 1 && msg.data[0] === 0x03) {
          const running = activeChildren.get(msg.termId);
          if (running) {
            terminateProcessTree(running);
            activeChildren.delete(msg.termId);
          }
          return;
        }

        const cmd = Buffer.from(msg.data).toString("utf8").trim();
        if (!cmd) return;
        const curCwd = termCwds.get(msg.termId) || cwd;

        executeSessionCommand(cmd, curCwd, {
          timeoutMs,
          maxOutputBytes,
          onSpawn: (child) => { activeChildren.set(msg.termId, child); }
        }).then((res) => {
          activeChildren.delete(msg.termId);
          if (res.cwd !== curCwd) {
            termCwds.set(msg.termId, res.cwd);
            sendTerm(TERM_OP_CWD, msg.termId, enc.encode(res.cwd));
          }
          if (res.output) {
            /* Chunk output into <= 32 KiB TR frames so 16-bit payload lengths never overflow */
            const bytes = enc.encode(res.output);
            const CHUNK = 32768;
            for (let off = 0; off < bytes.byteLength; off += CHUNK) {
              sendTerm(TERM_OP_OUTPUT, msg.termId, bytes.subarray(off, Math.min(off + CHUNK, bytes.byteLength)));
            }
          }
          const exitBytes = new Uint8Array(4);
          new DataView(exitBytes.buffer).setInt32(0, res.code, false);
          sendTerm(TERM_OP_EXIT, msg.termId, exitBytes);
        });
      }
    };

    socket.on("data", (chunk) => {
      rxBuf = Buffer.concat([rxBuf, chunk]);
      while (rxBuf.length >= 2) {
        const opcode = rxBuf[0] & 0x0F;
        const masked = (rxBuf[1] & 0x80) !== 0;
        let plen = rxBuf[1] & 0x7F;
        let off = 2;
        if (plen === 126) {
          if (rxBuf.length < 4) return;
          plen = rxBuf.readUInt16BE(2); off = 4;
        } else if (plen === 127) {
          if (rxBuf.length < 10) return;
          plen = Number(rxBuf.readBigUInt64BE(2)); off = 10;
        }
        const need = off + (masked ? 4 : 0) + plen;
        if (rxBuf.length < need) return;
        let data = rxBuf.subarray(off + (masked ? 4 : 0), need);
        if (masked) {
          const mask = rxBuf.subarray(off, off + 4);
          const unmasked = Buffer.alloc(plen);
          for (let i = 0; i < plen; i++) unmasked[i] = data[i] ^ mask[i & 3];
          data = unmasked;
        }
        rxBuf = rxBuf.subarray(need);
        if (opcode === 0x8) { socket.end(); return; }
        if (opcode === 0x2) handleFrame(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(port, "127.0.0.1", () => {
      resolve({ server, port: server.address().port });
    });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 0);
  startTerminalPtyServer({ port }).then(({ port: bound }) => {
    console.log(`CSG_TERM_PTY_SERVER listening on http://127.0.0.1:${bound}`);
  });
}
