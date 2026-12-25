/*
 * Real CSG1-framed PTY / shell bridge server for web/ui/terminal/ (zero npm, Node stdlib only).
 * Speaks RFC 6455 binary WebSocket carrying CSG1 packets (magic 0x43534731, 28-byte header, IEEE CRC-32)
 * with TR (0x5452) terminal payloads (CREATE, INPUT, OUTPUT, CWD, EXIT, CLOSE, CLEAR).
 * Executes real OS commands via child_process.spawn("/bin/sh", ["-c", cmd]) and streams stdout/stderr + exit code.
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
const TERM_OP_INPUT = 0x04;
const TERM_OP_OUTPUT = 0x05;
const TERM_OP_CWD = 0x07;
const TERM_OP_EXIT = 0x08;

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

export function startTerminalPtyServer({ port = 0, cwd = process.cwd(), staticRoot = __dirname } = {}) {
  const server = http.createServer((req, res) => {
    const u = (req.url || "/").split("?")[0];
    const fp = path.join(staticRoot, u === "/" || u === "/terminal-standalone" ? "index.html" : u);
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

    const handleFrame = (payload) => {
      const pkt = decodeCsgPacket(payload);
      if (!pkt) return;
      if (pkt.type === CSG_PKT_HELLO) {
        const ackPayload = new Uint8Array(24);
        ackPayload.set(pkt.payload.subarray(0, 8), 0);
        wsSendBinary(socket, encodeCsgPacket({ type: CSG_PKT_HELLO_ACK, sessionId, seq: seq++, ack: pkt.seq, payload: ackPayload }));
        sendTerm(TERM_OP_CWD, 0, enc.encode(cwd));
      } else if (pkt.type === CSG_PKT_PING) {
        wsSendBinary(socket, encodeCsgPacket({ type: CSG_PKT_PONG, sessionId, seq: seq++, ack: pkt.seq, payload: pkt.payload }));
      } else if (pkt.type === CSG_PKT_DATA) {
        const msg = decodeTermWire(pkt.payload);
        if (!msg || msg.op !== TERM_OP_INPUT) return;
        const cmd = Buffer.from(msg.data).toString("utf8").trim();
        if (!cmd) return;
        const child = spawn("/bin/sh", ["-c", cmd], { cwd, env: process.env });
        const emit = (chunk) => {
          const text = chunk.toString("utf8");
          if (text) sendTerm(TERM_OP_OUTPUT, msg.termId, enc.encode(text));
        };
        child.stdout.on("data", emit);
        child.stderr.on("data", emit);
        child.on("close", (code) => {
          const exitBytes = new Uint8Array(4);
          new DataView(exitBytes.buffer).setInt32(0, code ?? 0, false);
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
