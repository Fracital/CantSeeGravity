#!/usr/bin/env node
// verify_ag_wire_parity.mjs
// Standalone raw TCP/TLS/HTTP2 wire capture and parity verifier for Antigravity
// request_shape.json profiles. Uses Node built-ins only.

import net from "node:net";
import tls from "node:tls";
import http2 from "node:http2";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { Duplex } from "node:stream";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const DEFAULT_PROFILE_PATHS = [
  "/home/dev/.config/darkmatter/request_shape.json",
  path.join(REPO_ROOT, "config", "ag_request_shape.json"),
];

const DEFAULT_C_BIN_PATH = path.join(REPO_ROOT, "build", "csg_orch_daemon");

const FORBIDDEN_STRINGS = ["CantSeeGravity", "csg", "OpenSSL", "curl"];

const TLS_VERSION_NAMES = new Map([
  [0x0300, "SSLv3"],
  [0x0301, "TLSv1.0"],
  [0x0302, "TLSv1.1"],
  [0x0303, "TLSv1.2"],
  [0x0304, "TLSv1.3"],
]);

const CIPHER_NAMES = new Map([
  [0x1301, "TLS_AES_128_GCM_SHA256"],
  [0x1302, "TLS_AES_256_GCM_SHA384"],
  [0x1303, "TLS_CHACHA20_POLY1305_SHA256"],
  [0x1304, "TLS_AES_128_CCM_SHA256"],
  [0x1305, "TLS_AES_128_CCM_8_SHA256"],
  [0xc02b, "TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256"],
  [0xc02f, "TLS_ECDHE_RSA_WITH_AES_128_GCM_SHA256"],
  [0xc02c, "TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384"],
  [0xc030, "TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384"],
  [0xcca9, "TLS_ECDHE_ECDSA_WITH_CHACHA20_POLY1305_SHA256"],
  [0xcca8, "TLS_ECDHE_RSA_WITH_CHACHA20_POLY1305_SHA256"],
  [0xc013, "TLS_ECDHE_RSA_WITH_AES_128_CBC_SHA"],
  [0xc014, "TLS_ECDHE_RSA_WITH_AES_256_CBC_SHA"],
  [0xc009, "TLS_ECDHE_ECDSA_WITH_AES_128_CBC_SHA"],
  [0xc00a, "TLS_ECDHE_ECDSA_WITH_AES_256_CBC_SHA"],
  [0x009c, "TLS_RSA_WITH_AES_128_GCM_SHA256"],
  [0x009d, "TLS_RSA_WITH_AES_256_GCM_SHA384"],
  [0x002f, "TLS_RSA_WITH_AES_128_CBC_SHA"],
  [0x0035, "TLS_RSA_WITH_AES_256_CBC_SHA"],
  [0x00ff, "TLS_EMPTY_RENEGOTIATION_INFO_SCSV"],
]);

const GROUP_NAMES = new Map([
  [0x0017, "P-256"],
  [0x0018, "P-384"],
  [0x0019, "P-521"],
  [0x001d, "X25519"],
  [0x001e, "X448"],
  [0x0100, "ffdhe2048"],
  [0x0101, "ffdhe3072"],
  [0x0102, "ffdhe4096"],
  [0x0103, "ffdhe6144"],
  [0x0104, "ffdhe8192"],
  [0x0200, "MLKEM512"],
  [0x0201, "MLKEM768"],
  [0x0202, "MLKEM1024"],
  [0x11eb, "SecP256r1MLKEM768"],
  [0x11ec, "X25519MLKEM768"],
  [0x11ed, "SecP384r1MLKEM1024"],
  [0x6399, "X25519Kyber768Draft00"],
]);

const EXTENSION_NAMES = new Map([
  [0x0000, "server_name"],
  [0x0005, "status_request"],
  [0x000a, "supported_groups"],
  [0x000b, "ec_point_formats"],
  [0x000d, "signature_algorithms"],
  [0x0010, "alpn"],
  [0x0012, "signed_certificate_timestamp"],
  [0x0015, "padding"],
  [0x0016, "encrypt_then_mac"],
  [0x0017, "extended_master_secret"],
  [0x001b, "compress_certificate"],
  [0x001c, "record_size_limit"],
  [0x0023, "session_ticket"],
  [0x0029, "pre_shared_key"],
  [0x002b, "supported_versions"],
  [0x002d, "psk_key_exchange_modes"],
  [0x0032, "signature_algorithms_cert"],
  [0x0033, "key_share"],
  [0x4469, "application_settings"],
  [0xfe0d, "encrypted_client_hello"],
  [0xff01, "renegotiation_info"],
]);

const SIGALG_NAMES = new Map([
  [0x0401, "rsa_pkcs1_sha256"],
  [0x0501, "rsa_pkcs1_sha384"],
  [0x0601, "rsa_pkcs1_sha512"],
  [0x0403, "ecdsa_secp256r1_sha256"],
  [0x0503, "ecdsa_secp384r1_sha384"],
  [0x0603, "ecdsa_secp521r1_sha512"],
  [0x0804, "rsa_pss_rsae_sha256"],
  [0x0805, "rsa_pss_rsae_sha384"],
  [0x0806, "rsa_pss_rsae_sha512"],
  [0x0807, "ed25519"],
  [0x0808, "ed448"],
  [0x0809, "rsa_pss_pss_sha256"],
  [0x080a, "rsa_pss_pss_sha384"],
  [0x080b, "rsa_pss_pss_sha512"],
  [0x0201, "rsa_pkcs1_sha1"],
  [0x0203, "ecdsa_sha1"],
]);

const H2_SETTING_NAMES = new Map([
  [1, "HEADER_TABLE_SIZE"],
  [2, "ENABLE_PUSH"],
  [3, "MAX_CONCURRENT_STREAMS"],
  [4, "INITIAL_WINDOW_SIZE"],
  [5, "MAX_FRAME_SIZE"],
  [6, "MAX_HEADER_LIST_SIZE"],
  [8, "ENABLE_CONNECT_PROTOCOL"],
  [9, "NO_RFC7540_PRIORITIES"],
]);

// Minimal RFC 7541 Appendix A static table (1-indexed).
const HPACK_STATIC_TABLE = [
  null,
  [":authority", ""],
  [":method", "GET"],
  [":method", "POST"],
  [":path", "/"],
  [":path", "/index.html"],
  [":scheme", "http"],
  [":scheme", "https"],
  [":status", "200"],
  [":status", "204"],
  [":status", "206"],
  [":status", "304"],
  [":status", "400"],
  [":status", "404"],
  [":status", "500"],
  ["accept-charset", ""],
  ["accept-encoding", "gzip, deflate"],
  ["accept-language", ""],
  ["accept-ranges", ""],
  ["accept", ""],
  ["access-control-allow-origin", ""],
  ["age", ""],
  ["allow", ""],
  ["authorization", ""],
  ["cache-control", ""],
  ["content-disposition", ""],
  ["content-encoding", ""],
  ["content-language", ""],
  ["content-length", ""],
  ["content-location", ""],
  ["content-range", ""],
  ["content-type", ""],
  ["cookie", ""],
  ["date", ""],
  ["etag", ""],
  ["expect", ""],
  ["expires", ""],
  ["from", ""],
  ["host", ""],
  ["if-match", ""],
  ["if-modified-since", ""],
  ["if-none-match", ""],
  ["if-range", ""],
  ["if-unmodified-since", ""],
  ["last-modified", ""],
  ["link", ""],
  ["location", ""],
  ["max-forwards", ""],
  ["proxy-authenticate", ""],
  ["proxy-authorization", ""],
  ["range", ""],
  ["referer", ""],
  ["refresh", ""],
  ["retry-after", ""],
  ["server", ""],
  ["set-cookie", ""],
  ["strict-transport-security", ""],
  ["transfer-encoding", ""],
  ["user-agent", ""],
  ["vary", ""],
  ["via", ""],
  ["www-authenticate", ""],
];

// RFC 7541 Appendix B Huffman codes: [code, bitLength] for symbols 0..256.
const HPACK_HUFFMAN_CODES = [
  [0x1ff8, 13], [0x7fffd8, 23], [0xfffffe2, 28], [0xfffffe3, 28],
  [0xfffffe4, 28], [0xfffffe5, 28], [0xfffffe6, 28], [0xfffffe7, 28],
  [0xfffffe8, 28], [0xffffea, 24], [0x3ffffffc, 30], [0xfffffe9, 28],
  [0xfffffea, 28], [0x3ffffffd, 30], [0xfffffeb, 28], [0xfffffec, 28],
  [0xfffffed, 28], [0xfffffee, 28], [0xfffffef, 28], [0xffffff0, 28],
  [0xffffff1, 28], [0xffffff2, 28], [0x3ffffffe, 30], [0xffffff3, 28],
  [0xffffff4, 28], [0xffffff5, 28], [0xffffff6, 28], [0xffffff7, 28],
  [0xffffff8, 28], [0xffffff9, 28], [0xffffffa, 28], [0xffffffb, 28],
  [0x14, 6], [0x3f8, 10], [0x3f9, 10], [0xffa, 12],
  [0x1ff9, 13], [0x15, 6], [0xf8, 8], [0x7fa, 11],
  [0x3fa, 10], [0x3fb, 10], [0xf9, 8], [0x7fb, 11],
  [0xfa, 8], [0x16, 6], [0x17, 6], [0x18, 6],
  [0x0, 5], [0x1, 5], [0x2, 5], [0x19, 6],
  [0x1a, 6], [0x1b, 6], [0x1c, 6], [0x1d, 6],
  [0x1e, 6], [0x1f, 6], [0x5c, 7], [0xfb, 8],
  [0x7ffc, 15], [0x20, 6], [0xffb, 12], [0x3fc, 10],
  [0x1ffa, 13], [0x21, 6], [0x5d, 7], [0x5e, 7],
  [0x5f, 7], [0x60, 7], [0x61, 7], [0x62, 7],
  [0x63, 7], [0x64, 7], [0x65, 7], [0x66, 7],
  [0x67, 7], [0x68, 7], [0x69, 7], [0x6a, 7],
  [0x6b, 7], [0x6c, 7], [0x6d, 7], [0x6e, 7],
  [0x6f, 7], [0x70, 7], [0x71, 7], [0x72, 7],
  [0xfc, 8], [0x73, 7], [0xfd, 8], [0x1ffb, 13],
  [0x7fff0, 19], [0x1ffc, 13], [0x3ffc, 14], [0x22, 6],
  [0x7ffd, 15], [0x3, 5], [0x23, 6], [0x4, 5],
  [0x24, 6], [0x5, 5], [0x25, 6], [0x26, 6],
  [0x27, 6], [0x6, 5], [0x74, 7], [0x75, 7],
  [0x28, 6], [0x29, 6], [0x2a, 6], [0x7, 5],
  [0x2b, 6], [0x76, 7], [0x2c, 6], [0x8, 5],
  [0x9, 5], [0x2d, 6], [0x77, 7], [0x78, 7],
  [0x79, 7], [0x7a, 7], [0x7b, 7], [0x7ffe, 15],
  [0x7fc, 11], [0x3ffd, 14], [0x1ffd, 13], [0xffffffc, 28],
  [0xfffe6, 20], [0x3fffd2, 22], [0xfffe7, 20], [0xfffe8, 20],
  [0x3fffd3, 22], [0x3fffd4, 22], [0x3fffd5, 22], [0x7fffd9, 23],
  [0x3fffd6, 22], [0x7fffda, 23], [0x7fffdb, 23], [0x7fffdc, 23],
  [0x7fffdd, 23], [0x7fffde, 23], [0xffffeb, 24], [0x7fffdf, 23],
  [0xffffec, 24], [0xffffed, 24], [0x3fffd7, 22], [0x7fffe0, 23],
  [0xffffee, 24], [0x7fffe1, 23], [0x7fffe2, 23], [0x7fffe3, 23],
  [0x7fffe4, 23], [0x1fffdc, 21], [0x3fffd8, 22], [0x7fffe5, 23],
  [0x3fffd9, 22], [0x7fffe6, 23], [0x7fffe7, 23], [0xffffef, 24],
  [0x3fffda, 22], [0x1fffdd, 21], [0xfffe9, 20], [0x3fffdb, 22],
  [0x3fffdc, 22], [0x7fffe8, 23], [0x7fffe9, 23], [0x1fffde, 21],
  [0x7fffea, 23], [0x3fffdd, 22], [0x3fffde, 22], [0xfffff0, 24],
  [0x1fffdf, 21], [0x3fffdf, 22], [0x7fffeb, 23], [0x7fffec, 23],
  [0x1fffe0, 21], [0x1fffe1, 21], [0x3fffe0, 22], [0x1fffe2, 21],
  [0x7fffed, 23], [0x3fffe1, 22], [0x7fffee, 23], [0x7fffef, 23],
  [0xfffea, 20], [0x3fffe2, 22], [0x3fffe3, 22], [0x3fffe4, 22],
  [0x7ffff0, 23], [0x3fffe5, 22], [0x3fffe6, 22], [0x7ffff1, 23],
  [0x3ffffe0, 26], [0x3ffffe1, 26], [0xfffeb, 20], [0x7fff1, 19],
  [0x3fffe7, 22], [0x7ffff2, 23], [0x3fffe8, 22], [0x1ffffec, 25],
  [0x3ffffe2, 26], [0x3ffffe3, 26], [0x3ffffe4, 26], [0x7ffffde, 27],
  [0x7ffffdf, 27], [0x3ffffe5, 26], [0xfffff1, 24], [0x1ffffed, 25],
  [0x7fff2, 19], [0x1fffe3, 21], [0x3ffffe6, 26], [0x7ffffe0, 27],
  [0x7ffffe1, 27], [0x3ffffe7, 26], [0x7ffffe2, 27], [0xfffff2, 24],
  [0x1fffe4, 21], [0x1fffe5, 21], [0x3ffffe8, 26], [0x3ffffe9, 26],
  [0xffffffd, 28], [0x7ffffe3, 27], [0x7ffffe4, 27], [0x7ffffe5, 27],
  [0xfffec, 20], [0xfffff3, 24], [0xfffed, 20], [0x1fffe6, 21],
  [0x3fffe9, 22], [0x1fffe7, 21], [0x1fffe8, 21], [0x7ffff3, 23],
  [0x3fffea, 22], [0x3fffeb, 22], [0x1ffffee, 25], [0x1ffffef, 25],
  [0xfffff4, 24], [0xfffff5, 24], [0x3ffffea, 26], [0x7ffff4, 23],
  [0x3ffffeb, 26], [0x7ffffe6, 27], [0x3ffffec, 26], [0x3ffffed, 26],
  [0x7ffffe7, 27], [0x7ffffe8, 27], [0x7ffffe9, 27], [0x7ffffea, 27],
  [0x7ffffeb, 27], [0xffffffe, 28], [0x7ffffec, 27], [0x7ffffed, 27],
  [0x7ffffee, 27], [0x7ffffef, 27], [0x7fffff0, 27], [0x3ffffee, 26],
  [0x3fffffff, 30],
];

// Build Huffman decoding trie once at module load.
function buildHuffmanTrie() {
  const root = { left: null, right: null, sym: -1 };
  for (let sym = 0; sym < HPACK_HUFFMAN_CODES.length; sym++) {
    const [code, len] = HPACK_HUFFMAN_CODES[sym];
    let node = root;
    for (let i = len - 1; i >= 0; i--) {
      const bit = (code >>> i) & 1;
      if (bit === 0) {
        if (!node.left) node.left = { left: null, right: null, sym: -1 };
        node = node.left;
      } else {
        if (!node.right) node.right = { left: null, right: null, sym: -1 };
        node = node.right;
      }
    }
    node.sym = sym;
  }
  return root;
}

const HUFFMAN_ROOT = buildHuffmanTrie();

function hpackDecodeHuffman(buf) {
  const out = [];
  let node = HUFFMAN_ROOT;
  let bits = 0;
  for (let i = 0; i < buf.length; i++) {
    const byte = buf[i];
    for (let b = 7; b >= 0; b--) {
      const bit = (byte >>> b) & 1;
      node = bit === 0 ? node.left : node.right;
      bits++;
      if (!node) {
        return out.length ? Buffer.from(out).toString("utf8") : "";
      }
      if (node.sym >= 0) {
        if (node.sym === 256) return Buffer.from(out).toString("utf8");
        out.push(node.sym);
        node = HUFFMAN_ROOT;
        bits = 0;
      }
    }
  }
  // Ignore up to 7 trailing padding 1-bits per RFC 7541 section 5.2.
  void bits;
  return Buffer.from(out).toString("utf8");
}

function hpackReadInt(buf, offset, prefixBits) {
  const maxPrefix = (1 << prefixBits) - 1;
  let val = buf[offset] & maxPrefix;
  offset++;
  if (val < maxPrefix) return [val, offset];
  let shift = 0;
  while (offset < buf.length) {
    const byte = buf[offset++];
    val += (byte & 0x7f) * Math.pow(2, shift);
    shift += 7;
    if ((byte & 0x80) === 0) break;
  }
  return [val, offset];
}

function hpackReadString(buf, offset) {
  const huffman = (buf[offset] & 0x80) !== 0;
  const [len, nextOff] = hpackReadInt(buf, offset, 7);
  const end = Math.min(buf.length, nextOff + len);
  const slice = buf.subarray(nextOff, end);
  const str = huffman ? hpackDecodeHuffman(slice) : slice.toString("utf8");
  return [str, end];
}

// Decode one HPACK header block using a per-connection dynamic table.
function hpackDecodeBlock(buf, dynamicTable) {
  const headers = [];
  let off = 0;
  while (off < buf.length) {
    const b = buf[off];
    if ((b & 0x80) !== 0) {
      const [idx, nextOff] = hpackReadInt(buf, off, 7);
      off = nextOff;
      const entry =
        idx < HPACK_STATIC_TABLE.length
          ? HPACK_STATIC_TABLE[idx]
          : dynamicTable[idx - HPACK_STATIC_TABLE.length];
      if (entry) headers.push([entry[0], entry[1]]);
    } else if ((b & 0x40) !== 0) {
      const [idx, nextOff] = hpackReadInt(buf, off, 6);
      off = nextOff;
      let name = "";
      if (idx === 0) {
        [name, off] = hpackReadString(buf, off);
      } else {
        const entry =
          idx < HPACK_STATIC_TABLE.length
            ? HPACK_STATIC_TABLE[idx]
            : dynamicTable[idx - HPACK_STATIC_TABLE.length];
        name = entry ? entry[0] : `idx_${idx}`;
      }
      let value = "";
      [value, off] = hpackReadString(buf, off);
      dynamicTable.unshift([name, value]);
      headers.push([name, value]);
    } else if ((b & 0xe0) === 0x20) {
      const [maxSize, nextOff] = hpackReadInt(buf, off, 5);
      off = nextOff;
      let curSize = dynamicTable.reduce(
        (acc, [k, v]) => acc + k.length + v.length + 32,
        0
      );
      while (curSize > maxSize && dynamicTable.length > 0) {
        const removed = dynamicTable.pop();
        curSize -= removed[0].length + removed[1].length + 32;
      }
    } else {
      const [idx, nextOff] = hpackReadInt(buf, off, 4);
      off = nextOff;
      let name = "";
      if (idx === 0) {
        [name, off] = hpackReadString(buf, off);
      } else {
        const entry =
          idx < HPACK_STATIC_TABLE.length
            ? HPACK_STATIC_TABLE[idx]
            : dynamicTable[idx - HPACK_STATIC_TABLE.length];
        name = entry ? entry[0] : `idx_${idx}`;
      }
      let value = "";
      [value, off] = hpackReadString(buf, off);
      headers.push([name, value]);
    }
  }
  return headers;
}

function isGrease(val) {
  return (val & 0x0f0f) === 0x0a0a && ((val >>> 8) & 0xff) === (val & 0xff);
}

function hex4(val) {
  return val.toString(16).padStart(4, "0");
}

function isIpLiteral(host) {
  if (!host) return true;
  return net.isIP(host) !== 0;
}

function parseClientHello(buf) {
  if (buf.length < 5) return null;
  const contentType = buf[0];
  if (contentType !== 0x16) return { error: "not_tls_handshake", contentType };
  const recordVersion = buf.readUInt16BE(1);
  const recordLength = buf.readUInt16BE(3);
  if (buf.length < 5 + recordLength) return null; // need more bytes

  let off = 5;
  const end = 5 + recordLength;
  const hsType = buf[off++];
  if (hsType !== 0x01) return { error: "not_client_hello", hsType };
  const hsLen = (buf[off] << 16) | (buf[off + 1] << 8) | buf[off + 2];
  off += 3;
  const hsEnd = Math.min(end, off + hsLen);

  const legacyVersion = buf.readUInt16BE(off);
  off += 2;
  const random = buf.subarray(off, off + 32);
  off += 32;

  const sessionIdLen = buf[off++];
  const sessionId = buf.subarray(off, off + sessionIdLen);
  off += sessionIdLen;

  const cipherSuitesLen = buf.readUInt16BE(off);
  off += 2;
  const cipherSuites = [];
  for (let i = 0; i < cipherSuitesLen; i += 2) {
    cipherSuites.push(buf.readUInt16BE(off + i));
  }
  off += cipherSuitesLen;

  const compressionLen = buf[off++];
  const compressionMethods = [];
  for (let i = 0; i < compressionLen; i++) {
    compressionMethods.push(buf[off + i]);
  }
  off += compressionLen;

  const extensions = [];
  let sni = null;
  const alpn = [];
  const supportedGroups = [];
  const ecPointFormats = [];
  const sigAlgs = [];
  const supportedVersions = [];
  const keyShareGroups = [];

  if (off + 2 <= hsEnd) {
    const extTotalLen = buf.readUInt16BE(off);
    off += 2;
    const extEnd = Math.min(hsEnd, off + extTotalLen);
    while (off + 4 <= extEnd) {
      const extType = buf.readUInt16BE(off);
      const extLen = buf.readUInt16BE(off + 2);
      off += 4;
      const extData = buf.subarray(off, Math.min(extEnd, off + extLen));
      off += extLen;
      extensions.push({ type: extType, length: extLen });

      if (extType === 0x0000 && extData.length >= 5) {
        const listLen = extData.readUInt16BE(0);
        let p = 2;
        while (p + 3 <= Math.min(extData.length, 2 + listLen)) {
          const nameType = extData[p];
          const nameLen = extData.readUInt16BE(p + 1);
          p += 3;
          if (nameType === 0 && p + nameLen <= extData.length) {
            sni = extData.subarray(p, p + nameLen).toString("utf8");
          }
          p += nameLen;
        }
      } else if (extType === 0x000a && extData.length >= 2) {
        const listLen = extData.readUInt16BE(0);
        for (let p = 2; p + 2 <= Math.min(extData.length, 2 + listLen); p += 2) {
          supportedGroups.push(extData.readUInt16BE(p));
        }
      } else if (extType === 0x000b && extData.length >= 1) {
        const listLen = extData[0];
        for (let p = 1; p < Math.min(extData.length, 1 + listLen); p++) {
          ecPointFormats.push(extData[p]);
        }
      } else if (extType === 0x000d && extData.length >= 2) {
        const listLen = extData.readUInt16BE(0);
        for (let p = 2; p + 2 <= Math.min(extData.length, 2 + listLen); p += 2) {
          sigAlgs.push(extData.readUInt16BE(p));
        }
      } else if (extType === 0x0010 && extData.length >= 2) {
        const listLen = extData.readUInt16BE(0);
        let p = 2;
        while (p < Math.min(extData.length, 2 + listLen)) {
          const protoLen = extData[p++];
          if (p + protoLen <= extData.length) {
            alpn.push(extData.subarray(p, p + protoLen).toString("utf8"));
          }
          p += protoLen;
        }
      } else if (extType === 0x002b && extData.length >= 1) {
        const listLen = extData[0];
        for (let p = 1; p + 2 <= Math.min(extData.length, 1 + listLen); p += 2) {
          supportedVersions.push(extData.readUInt16BE(p));
        }
      } else if (extType === 0x0033 && extData.length >= 2) {
        const listLen = extData.readUInt16BE(0);
        let p = 2;
        while (p + 4 <= Math.min(extData.length, 2 + listLen)) {
          const grp = extData.readUInt16BE(p);
          const klen = extData.readUInt16BE(p + 2);
          keyShareGroups.push(grp);
          p += 4 + klen;
        }
      }
    }
  }

  const nonGreaseVersions = supportedVersions.filter((v) => !isGrease(v));
  const maxVersionNum = nonGreaseVersions.length
    ? Math.max(...nonGreaseVersions)
    : legacyVersion;
  const maxVersion =
    TLS_VERSION_NAMES.get(maxVersionNum) || `0x${hex4(maxVersionNum)}`;

  const nonGreaseCiphers = cipherSuites.filter((c) => !isGrease(c));
  const nonGreaseExts = extensions.map((e) => e.type).filter((t) => !isGrease(t));
  const nonGreaseGroups = supportedGroups.filter((g) => !isGrease(g));

  // JA3: TLSVersion,Ciphers,Extensions,EllipticCurves,EllipticCurvePointFormats
  const ja3String = [
    legacyVersion,
    nonGreaseCiphers.join("-"),
    nonGreaseExts.join("-"),
    nonGreaseGroups.join("-"),
    ecPointFormats.join("-"),
  ].join(",");
  const ja3Hash = crypto.createHash("md5").update(ja3String).digest("hex");

  // JA4: t<ver><sni><cc><ec><alpn>_<cipher_sha256_12>_<ext_sigalg_sha256_12>
  const verCode =
    maxVersionNum === 0x0304
      ? "13"
      : maxVersionNum === 0x0303
        ? "12"
        : maxVersionNum === 0x0302
          ? "11"
          : "10";
  const sniCode = sni && !isIpLiteral(sni) ? "d" : "i";
  const ccCode = String(Math.min(nonGreaseCiphers.length, 99)).padStart(2, "0");
  const ecCode = String(Math.min(nonGreaseExts.length, 99)).padStart(2, "0");
  let alpnCode = "00";
  if (alpn.length > 0 && alpn[0].length > 0) {
    const first = alpn[0];
    alpnCode =
      first.length === 1
        ? `${first[0]}${first[0]}`
        : `${first[0]}${first[first.length - 1]}`;
  }
  const ja4A = `t${verCode}${sniCode}${ccCode}${ecCode}${alpnCode}`;
  const sortedCiphers = [...nonGreaseCiphers].sort((a, b) => a - b).map(hex4);
  const ja4B = crypto
    .createHash("sha256")
    .update(sortedCiphers.join(","))
    .digest("hex")
    .slice(0, 12);
  const ja4Exts = nonGreaseExts
    .filter((t) => t !== 0x0000 && t !== 0x0010)
    .sort((a, b) => a - b)
    .map(hex4);
  const sigAlgHex = sigAlgs.map(hex4);
  const ja4CInput =
    sigAlgHex.length > 0
      ? `${ja4Exts.join(",")}_${sigAlgHex.join(",")}`
      : ja4Exts.join(",");
  const ja4C = crypto
    .createHash("sha256")
    .update(ja4CInput)
    .digest("hex")
    .slice(0, 12);
  const ja4 = `${ja4A}_${ja4B}_${ja4C}`;

  return {
    recordVersion: `0x${hex4(recordVersion)}`,
    legacyVersion: `0x${hex4(legacyVersion)}`,
    maxVersion,
    randomHex: random.toString("hex").slice(0, 16),
    sessionIdLen,
    sni,
    alpn,
    cipherSuites: nonGreaseCiphers.map((c) => ({
      id: `0x${hex4(c)}`,
      name: CIPHER_NAMES.get(c) || `0x${hex4(c)}`,
    })),
    extensions: nonGreaseExts.map((t) => ({
      id: `0x${hex4(t)}`,
      name: EXTENSION_NAMES.get(t) || `0x${hex4(t)}`,
    })),
    supportedGroups: nonGreaseGroups.map((g) => ({
      id: `0x${hex4(g)}`,
      name: GROUP_NAMES.get(g) || `0x${hex4(g)}`,
    })),
    keyShareGroups: keyShareGroups.map((g) => ({
      id: `0x${hex4(g)}`,
      name: GROUP_NAMES.get(g) || `0x${hex4(g)}`,
    })),
    sigAlgs: sigAlgs.map((s) => ({
      id: `0x${hex4(s)}`,
      name: SIGALG_NAMES.get(s) || `0x${hex4(s)}`,
    })),
    ecPointFormats,
    hasGreaseCipher: cipherSuites.some(isGrease),
    hasGreaseExt: extensions.some((e) => isGrease(e.type)),
    hasX25519MLKEM768: nonGreaseGroups.includes(0x11ec),
    ja3String,
    ja3Hash,
    ja4,
  };
}

function loadProfile(explicitPath) {
  const candidates = explicitPath ? [explicitPath] : DEFAULT_PROFILE_PATHS;
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const raw = fs.readFileSync(p, "utf8");
      return { path: p, data: JSON.parse(raw) };
    }
  }
  throw new Error(`No request_shape.json found in: ${candidates.join(", ")}`);
}

function renderExpectedUserAgent(profile) {
  const archMap = new Map([
    ["x64", "x86_64"],
    ["arm64", "arm64"],
  ]);
  const osType = process.platform === "darwin" ? "darwin" : process.platform;
  const arch = archMap.get(process.arch) || process.arch;
  return profile.userAgentTemplate
    .replace("{version}", profile.lsVersion)
    .replace("{os}", osType)
    .replace("{arch}", arch);
}

function parseSettingsString(str) {
  if (!str) return [];
  return str
    .split(";")
    .filter(Boolean)
    .map((pair) => {
      const [idStr, valStr] = pair.split(":");
      return [Number(idStr), Number(valStr)];
    });
}

function formatSettingsPairs(pairs) {
  return pairs.map(([id, val]) => `${id}:${val}`).join(";");
}

function scanForbidden(items) {
  const hits = [];
  for (const { source, text } of items) {
    if (!text) continue;
    const lower = text.toLowerCase();
    for (const needle of FORBIDDEN_STRINGS) {
      if (lower.includes(needle.toLowerCase())) {
        hits.push({ source, needle, sample: text.slice(0, 120) });
      }
    }
  }
  return hits;
}

async function generateTempCert() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "csg-wire-cap-"));
  const keyPath = path.join(dir, "server.key");
  const certPath = path.join(dir, "server.crt");
  await new Promise((resolve, reject) => {
    const proc = spawn(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "ec",
        "-pkeyopt",
        "ec_paramgen_curve:prime256v1",
        "-keyout",
        keyPath,
        "-out",
        certPath,
        "-days",
        "1",
        "-nodes",
        "-subj",
        "/CN=localhost",
        "-addext",
        "subjectAltName=DNS:localhost,DNS:daily-cloudcode-pa.googleapis.com,IP:127.0.0.1",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    let stderr = "";
    proc.stderr.on("data", (d) => (stderr += d.toString()));
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`openssl req failed (${code}): ${stderr}`));
    });
  });
  return {
    dir,
    keyPath,
    certPath,
    key: fs.readFileSync(keyPath),
    cert: fs.readFileSync(certPath),
    cleanup() {
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

// Create a Duplex pair where raw TCP bytes are sniffed before entering TLS.
function createPreTlsDuplex(rawSocket, initialBuf) {
  let pushedInitial = false;
  let closing = false;
  const duplex = new Duplex({
    read() {
      if (!pushedInitial) {
        pushedInitial = true;
        if (initialBuf && initialBuf.length > 0) {
          this.push(initialBuf);
        }
      }
      if (!rawSocket.destroyed) rawSocket.resume();
    },
    write(chunk, encoding, callback) {
      if (closing || rawSocket.destroyed || !rawSocket.writable) {
        process.nextTick(callback);
        return;
      }
      try {
        const ret = rawSocket.write(chunk, encoding);
        void ret;
        process.nextTick(callback);
      } catch {
        process.nextTick(callback);
      }
    },
    final(callback) {
      closing = true;
      if (rawSocket.destroyed) {
        process.nextTick(callback);
        return;
      }
      rawSocket.end(() => callback());
    },
    destroy(err, callback) {
      closing = true;
      if (!rawSocket.destroyed) rawSocket.destroy();
      process.nextTick(() => callback(err));
    },
  });
  rawSocket.on("data", (chunk) => {
    if (!duplex.destroyed && !duplex.push(chunk)) rawSocket.pause();
  });
  rawSocket.on("end", () => {
    if (!duplex.destroyed) duplex.push(null);
  });
  rawSocket.on("error", () => {
    closing = true;
  });
  rawSocket.on("close", () => {
    closing = true;
    if (!duplex.destroyed) duplex.push(null);
  });
  return duplex;
}

const H2_PREFACE = Buffer.from("PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n", "ascii");

// Shared H2 client preface and frame parser (no node:http2 dependency).
function createH2FrameSniffer(record, onEvent) {
  let buf = Buffer.alloc(0);
  let sawPreface = false;
  const dynamicTable = [];
  let headerBlockFragments = [];
  let pendingHeaderStreamId = 0;

  return function processH2Bytes(chunk) {
    buf = Buffer.concat([buf, chunk]);
    if (!sawPreface) {
      if (buf.length < H2_PREFACE.length) return;
      if (buf.subarray(0, H2_PREFACE.length).equals(H2_PREFACE)) {
        sawPreface = true;
        record.h2.sawPreface = true;
        buf = buf.subarray(H2_PREFACE.length);
      } else {
        return;
      }
    }
    while (buf.length >= 9) {
      const length = (buf[0] << 16) | (buf[1] << 8) | buf[2];
      const type = buf[3];
      const flags = buf[4];
      const streamId = buf.readUInt32BE(5) & 0x7fffffff;
      if (buf.length < 9 + length) return;
      const payload = buf.subarray(9, 9 + length);
      buf = buf.subarray(9 + length);

      if (type === 0x04 && (flags & 0x01) === 0) {
        const pairs = [];
        for (let i = 0; i + 6 <= payload.length; i += 6) {
          const id = payload.readUInt16BE(i);
          const val = payload.readUInt32BE(i + 2);
          pairs.push([id, val]);
        }
        record.h2.settingsFrames.push({ streamId, pairs });
        if (record.h2.settingsPairs.length === 0) {
          record.h2.settingsPairs = pairs;
        }
        if (onEvent) onEvent("settings", { streamId, pairs });
      } else if (type === 0x08 && payload.length >= 4) {
        const inc = payload.readUInt32BE(0) & 0x7fffffff;
        record.h2.windowUpdates.push({ streamId, increment: inc });
        if (streamId === 0 && record.h2.connWindowUpdate === null) {
          record.h2.connWindowUpdate = inc;
        }
        if (onEvent) onEvent("window_update", { streamId, increment: inc });
      } else if (type === 0x01) {
        let off = 0;
        let padLen = 0;
        if ((flags & 0x08) !== 0 && off < payload.length) {
          padLen = payload[off++];
        }
        if ((flags & 0x20) !== 0) {
          off += 5;
        }
        const frag = payload.subarray(off, Math.max(off, payload.length - padLen));
        pendingHeaderStreamId = streamId;
        headerBlockFragments = [frag];
        if ((flags & 0x04) !== 0) {
          const decoded = hpackDecodeBlock(
            Buffer.concat(headerBlockFragments),
            dynamicTable
          );
          record.h2.requests.push({
            streamId: pendingHeaderStreamId,
            rawHeaders: decoded,
          });
          headerBlockFragments = [];
          if (onEvent) onEvent("headers", { streamId: pendingHeaderStreamId, flags });
        }
      } else if (type === 0x09) {
        headerBlockFragments.push(payload);
        if ((flags & 0x04) !== 0) {
          const decoded = hpackDecodeBlock(
            Buffer.concat(headerBlockFragments),
            dynamicTable
          );
          record.h2.requests.push({
            streamId: pendingHeaderStreamId,
            rawHeaders: decoded,
          });
          headerBlockFragments = [];
          if (onEvent) onEvent("headers", { streamId: pendingHeaderStreamId, flags });
        }
      }
    }
  };
}

function attachRawH2Handler(tlsSocket, record, finish) {
  // Minimal HTTP/2 server connection preface: empty SETTINGS frame.
  const serverSettings = Buffer.from([0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00]);
  const settingsAck = Buffer.from([0x00, 0x00, 0x00, 0x04, 0x01, 0x00, 0x00, 0x00, 0x00]);
  // Indexed :status 200 (0x88) with END_HEADERS | END_STREAM (0x05).
  const writeStatus200 = (streamId) => {
    const hdr = Buffer.alloc(10);
    hdr[0] = 0x00;
    hdr[1] = 0x00;
    hdr[2] = 0x01;
    hdr[3] = 0x01;
    hdr[4] = 0x05;
    hdr.writeUInt32BE(streamId & 0x7fffffff, 5);
    hdr[9] = 0x88;
    if (!tlsSocket.destroyed && tlsSocket.writable) tlsSocket.write(hdr);
  };
  if (!tlsSocket.destroyed && tlsSocket.writable) tlsSocket.write(serverSettings);

  const processH2Bytes = createH2FrameSniffer(record, (evt, info) => {
    if (evt === "settings") {
      if (!tlsSocket.destroyed && tlsSocket.writable) tlsSocket.write(settingsAck);
    } else if (evt === "headers" && (info.flags & 0x01) !== 0) {
      writeStatus200(info.streamId);
    }
  });

  tlsSocket.on("data", (chunk) => {
    try {
      processH2Bytes(chunk);
    } catch {
      // Keep reading even if a frame is partial or malformed.
    }
  });
  tlsSocket.on("end", () => finish());
  tlsSocket.on("error", () => finish());
}

// Sniff HTTP/2 client frames passively while forwarding bytes to node:http2 server.
function createH2SnifferDuplex(tlsSocket, record) {
  const processH2Bytes = createH2FrameSniffer(record, null);

  const duplex = new Duplex({
    read() {
      tlsSocket.resume();
    },
    write(chunk, encoding, callback) {
      tlsSocket.write(chunk, encoding, callback);
    },
    final(callback) {
      tlsSocket.end(callback);
    },
    destroy(err, callback) {
      tlsSocket.destroy(err);
      callback(err);
    },
  });

  tlsSocket.on("data", (chunk) => {
    try {
      processH2Bytes(chunk);
    } catch {
      // Keep forwarding even if frame sniffing sees a partial/malformed frame.
    }
    if (!duplex.push(chunk)) tlsSocket.pause();
  });
  tlsSocket.on("end", () => duplex.push(null));
  tlsSocket.on("error", (err) => duplex.destroy(err));
  tlsSocket.on("close", () => {
    if (!duplex.destroyed) duplex.destroy();
  });
  return duplex;
}

function handleHttp1Connection(tlsSocket, record, done) {
  let raw = Buffer.alloc(0);
  let headerParsed = false;
  let contentLen = 0;
  let bodyStart = 0;

  tlsSocket.on("data", (chunk) => {
    raw = Buffer.concat([raw, chunk]);
    if (!headerParsed) {
      const idx = raw.indexOf("\r\n\r\n");
      if (idx === -1) return;
      headerParsed = true;
      const headStr = raw.subarray(0, idx).toString("latin1");
      bodyStart = idx + 4;
      const lines = headStr.split("\r\n");
      const reqLine = lines[0] || "";
      const [method, reqPath, version] = reqLine.split(" ");
      const headers = [];
      for (let i = 1; i < lines.length; i++) {
        const colon = lines[i].indexOf(":");
        if (colon === -1) continue;
        const k = lines[i].slice(0, colon).trim();
        const v = lines[i].slice(colon + 1).trim();
        headers.push([k, v]);
        if (k.toLowerCase() === "content-length") contentLen = Number(v) || 0;
      }
      record.http1 = { method, path: reqPath, version, headers, body: "" };
    }
    if (headerParsed && raw.length - bodyStart >= contentLen) {
      record.http1.body = raw
        .subarray(bodyStart, bodyStart + contentLen)
        .toString("utf8");
      const body = JSON.stringify({ ok: true, proto: "http/1.1" });
      tlsSocket.write(
        `HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`
      );
      tlsSocket.end();
      done();
    }
  });
  tlsSocket.on("end", () => done());
  tlsSocket.on("error", () => done());
}

async function createCaptureServer(certInfo, serverOpts = {}) {
  const rawH2 = Boolean(serverOpts.rawH2);
  const captures = [];
  const waiters = [];

  const h2Server = http2.createServer();
  h2Server.on("error", () => {});

  const tcpServer = net.createServer((rawSocket) => {
    const record = {
      id: captures.length + 1,
      remote: `${rawSocket.remoteAddress}:${rawSocket.remotePort}`,
      clientHello: null,
      negotiatedProtocol: null,
      tlsProtocol: null,
      tlsCipher: null,
      tlsError: null,
      h2: {
        sawPreface: false,
        settingsPairs: [],
        settingsFrames: [],
        windowUpdates: [],
        connWindowUpdate: null,
        requests: [],
        bodies: [],
      },
      http1: null,
    };
    captures.push(record);

    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      while (waiters.length > 0) {
        const w = waiters.shift();
        w(record);
      }
    };

    let chBuf = Buffer.alloc(0);
    let handedOff = false;

    const onInitialData = (chunk) => {
      if (handedOff) return;
      chBuf = Buffer.concat([chBuf, chunk]);
      const parsed = parseClientHello(chBuf);
      if (parsed === null && chBuf.length < 16384) return;

      handedOff = true;
      rawSocket.pause();
      rawSocket.removeListener("data", onInitialData);
      record.clientHello = parsed;

      const preTlsDuplex = createPreTlsDuplex(rawSocket, chBuf);
      const tlsSocket = new tls.TLSSocket(preTlsDuplex, {
        isServer: true,
        key: certInfo.key,
        cert: certInfo.cert,
        ALPNProtocols: ["h2", "http/1.1"],
        minVersion: "TLSv1.2",
        maxVersion: "TLSv1.3",
      });

      tlsSocket.on("secure", () => {
        record.negotiatedProtocol = tlsSocket.alpnProtocol || "http/1.1";
        record.tlsProtocol = tlsSocket.getProtocol();
        const cipherInfo = tlsSocket.getCipher();
        record.tlsCipher = cipherInfo ? cipherInfo.name : null;

        if (record.negotiatedProtocol === "h2") {
          if (rawH2) {
            attachRawH2Handler(tlsSocket, record, finish);
          } else {
            const sniffed = createH2SnifferDuplex(tlsSocket, record);
            sniffed._record = record;
            h2Server.emit("connection", sniffed);
          }
        } else {
          handleHttp1Connection(tlsSocket, record, finish);
        }
      });

      tlsSocket.on("error", (err) => {
        record.tlsError = err.message;
        finish();
      });

      tlsSocket.on("close", () => finish());
    };

    rawSocket.on("data", onInitialData);
    rawSocket.on("close", () => finish());
    rawSocket.on("error", (err) => {
      record.tlsError = err.message;
      finish();
    });
  });

  h2Server.on("stream", (stream, headers) => {
    const rec = stream.session?.socket?._record || captures[captures.length - 1];
    const chunks = [];
    stream.on("data", (d) => chunks.push(d));
    stream.on("end", () => {
      if (rec) {
        rec.h2.bodies.push({
          streamId: stream.id,
          path: headers[":path"] || "",
          body: Buffer.concat(chunks).toString("utf8"),
        });
      }
      const resp = JSON.stringify({ ok: true, proto: "h2" });
      stream.respond({
        ":status": 200,
        "content-type": "application/json",
        "content-length": Buffer.byteLength(resp),
      });
      stream.end(resp);
    });
    stream.on("error", () => {});
  });

  await new Promise((resolve, reject) => {
    tcpServer.once("error", reject);
    tcpServer.listen(0, "127.0.0.1", resolve);
  });

  const addr = tcpServer.address();
  return {
    port: addr.port,
    captures,
    waitForCapture(count = 1, timeoutMs = 5000) {
      if (captures.length >= count) {
        return Promise.resolve(captures[count - 1]);
      }
      return new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Timed out waiting for capture #${count}`)),
          timeoutMs
        );
        const check = () => {
          if (captures.length >= count) {
            clearTimeout(timer);
            resolve(captures[count - 1]);
          } else {
            waiters.push(check);
          }
        };
        waiters.push(check);
      });
    },
    async close() {
      h2Server.close();
      await new Promise((resolve) => tcpServer.close(() => resolve()));
    },
  };
}

function compareArraysEqual(expected, actual) {
  if (expected.length !== actual.length) return false;
  return expected.every((v, i) => v === actual[i]);
}

function evaluateParity(profile, capture, label) {
  const fp = profile.fingerprint;
  const rows = [];
  const addRow = (check, status, expected, actual) => {
    rows.push({ check, status, expected, actual });
  };

  const ch = capture.clientHello;
  if (!ch || ch.error) {
    addRow(
      "TLS ClientHello",
      "FAIL",
      "valid ClientHello",
      ch ? ch.error : "missing"
    );
    return { label, rows, forbiddenHits: [] };
  }

  addRow(
    "TLS maxVersion",
    ch.maxVersion === fp.minTls ? "PASS" : "DIFF",
    fp.minTls,
    ch.maxVersion
  );

  const actualAlpn = ch.alpn;
  addRow(
    "ALPN offer",
    compareArraysEqual(fp.alpn, actualAlpn) ? "PASS" : "DIFF",
    fp.alpn.join(","),
    actualAlpn.join(",") || "(none)"
  );

  const actualTls13Ciphers = ch.cipherSuites
    .map((c) => c.name)
    .filter((n) => n.startsWith("TLS_AES_") || n.startsWith("TLS_CHACHA20_"));
  addRow(
    "TLS 1.3 cipher order",
    compareArraysEqual(fp.tlsCiphers, actualTls13Ciphers) ? "PASS" : "DIFF",
    fp.tlsCiphers.join(","),
    actualTls13Ciphers.join(",") || "(none)"
  );

  addRow(
    "Total cipher suites",
    "INFO",
    "go-net-http subset",
    `${ch.cipherSuites.length} (GREASE=${ch.hasGreaseCipher})`
  );

  const actualGroups = ch.supportedGroups.map((g) => g.name);
  addRow(
    "PQ group X25519MLKEM768 (0x11ec)",
    ch.hasX25519MLKEM768 ? "PASS" : "DIFF",
    "present",
    ch.hasX25519MLKEM768 ? "present" : "missing"
  );
  addRow(
    "Supported groups (exact)",
    compareArraysEqual(fp.tlsCurves, actualGroups) ? "PASS" : "DIFF",
    fp.tlsCurves.join(","),
    actualGroups.join(",") || "(none)"
  );

  addRow("JA3 hash", "INFO", "go-net-http (varies by runtime)", ch.ja3Hash);
  addRow("JA4", "INFO", "t13d....h2_..._...", ch.ja4);

  const forbiddenInputs = [];
  if (ch.sni) forbiddenInputs.push({ source: "tls.sni", text: ch.sni });

  if (capture.h2 && capture.h2.sawPreface) {
    const expectedSettings = parseSettingsString(fp.h2Settings);
    const actualSettings = capture.h2.settingsPairs;
    const settingsStr = formatSettingsPairs(actualSettings);
    addRow(
      "H2 SETTINGS",
      formatSettingsPairs(expectedSettings) === settingsStr ? "PASS" : "DIFF",
      fp.h2Settings,
      settingsStr || "(none)"
    );

    addRow(
      "H2 WINDOW_UPDATE (stream 0)",
      capture.h2.connWindowUpdate === fp.h2WindowUpdate ? "PASS" : "DIFF",
      String(fp.h2WindowUpdate),
      String(capture.h2.connWindowUpdate ?? "(none)")
    );

    const firstReq = capture.h2.requests[0];
    if (firstReq) {
      const pseudoOrder = firstReq.rawHeaders
        .filter(([k]) => k.startsWith(":"))
        .map(([k]) => k);
      addRow(
        "H2 pseudo-header order",
        compareArraysEqual(fp.h2PseudoOrder, pseudoOrder) ? "PASS" : "DIFF",
        fp.h2PseudoOrder.join(","),
        pseudoOrder.join(",")
      );

      const regularHeaders = firstReq.rawHeaders.filter(
        ([k]) => !k.startsWith(":")
      );
      const regularNames = regularHeaders.map(([k]) => k.toLowerCase());
      const expectedNames = profile.headerOrder.map((k) => k.toLowerCase());
      const filteredActual = regularNames.filter((n) =>
        expectedNames.includes(n)
      );
      addRow(
        "Regular header order",
        compareArraysEqual(expectedNames, filteredActual) ? "PASS" : "DIFF",
        profile.headerOrder.join(","),
        regularHeaders.map(([k]) => k).join(",")
      );

      const uaPair = regularHeaders.find(([k]) => k.toLowerCase() === "user-agent");
      const expectedUa = renderExpectedUserAgent(profile);
      addRow(
        "User-Agent",
        uaPair && uaPair[1] === expectedUa ? "PASS" : "DIFF",
        expectedUa,
        uaPair ? uaPair[1] : "(missing)"
      );

      for (const [k, v] of firstReq.rawHeaders) {
        forbiddenInputs.push({ source: `h2.header:${k}`, text: `${k}: ${v}` });
      }
    }

    for (const b of capture.h2.bodies) {
      forbiddenInputs.push({ source: `h2.body:${b.streamId}`, text: b.body });
    }
  } else if (capture.http1) {
    const regularNames = capture.http1.headers.map(([k]) => k.toLowerCase());
    const expectedNames = profile.headerOrder.map((k) => k.toLowerCase());
    const filteredActual = regularNames.filter((n) => expectedNames.includes(n));
    addRow(
      "HTTP/1.1 header order",
      compareArraysEqual(expectedNames, filteredActual) ? "PASS" : "DIFF",
      profile.headerOrder.join(","),
      capture.http1.headers.map(([k]) => k).join(",")
    );
    const uaPair = capture.http1.headers.find(
      ([k]) => k.toLowerCase() === "user-agent"
    );
    const expectedUa = renderExpectedUserAgent(profile);
    addRow(
      "User-Agent",
      uaPair && uaPair[1] === expectedUa ? "PASS" : "DIFF",
      expectedUa,
      uaPair ? uaPair[1] : "(missing)"
    );
    for (const [k, v] of capture.http1.headers) {
      forbiddenInputs.push({ source: `h1.header:${k}`, text: `${k}: ${v}` });
    }
    forbiddenInputs.push({ source: "h1.body", text: capture.http1.body });
  }

  const forbiddenHits = scanForbidden(forbiddenInputs);
  addRow(
    "Forbidden strings scan",
    forbiddenHits.length === 0 ? "PASS" : "FAIL",
    `0 hits (${FORBIDDEN_STRINGS.join(",")})`,
    forbiddenHits.length === 0
      ? "0 hits"
      : `${forbiddenHits.length} hit(s): ${forbiddenHits
          .map((h) => `${h.needle}@${h.source}`)
          .join(", ")}`
  );

  return { label, rows, forbiddenHits, capture };
}

function printReport(report) {
  console.log(`\n=== ${report.label} ===`);
  const ch = report.capture?.clientHello;
  if (ch && !ch.error) {
    console.log(`JA3 string : ${ch.ja3String}`);
    console.log(`JA3 md5    : ${ch.ja3Hash}`);
    console.log(`JA4        : ${ch.ja4}`);
    console.log(
      `Groups     : ${ch.supportedGroups.map((g) => `${g.name}(${g.id})`).join(", ")}`
    );
    console.log(
      `KeyShares  : ${ch.keyShareGroups.map((g) => `${g.name}(${g.id})`).join(", ")}`
    );
    console.log(
      `SigAlgs    : ${ch.sigAlgs.slice(0, 8).map((s) => `${s.name}(${s.id})`).join(", ")}${ch.sigAlgs.length > 8 ? ` (+${ch.sigAlgs.length - 8} more)` : ""}`
    );
  }
  if (report.capture?.h2?.sawPreface) {
    const detailed = report.capture.h2.settingsPairs
      .map(([id, val]) => `${H2_SETTING_NAMES.get(id) || id}=${val}`)
      .join(", ");
    console.log(`H2 settings: ${detailed || "(none)"}`);
    if (report.capture.h2.windowUpdates.length > 0) {
      console.log(
        `H2 win upd : ${report.capture.h2.windowUpdates
          .map((w) => `s${w.streamId}+=${w.increment}`)
          .join(", ")}`
      );
    }
  }
  if (report.probeSummary) {
    console.log(`Probe JSON : ${report.probeSummary}`);
  }
  if (report.notes && report.notes.length > 0) {
    for (const note of report.notes) {
      console.log(`Note       : ${note}`);
    }
  }
  console.log("");
  const wCheck = 32;
  const wStatus = 6;
  const wExp = 36;
  console.log(
    `${"CHECK".padEnd(wCheck)} | ${"STATUS".padEnd(wStatus)} | ${"EXPECTED".padEnd(wExp)} | ACTUAL`
  );
  console.log(`${"-".repeat(wCheck)}-+-${"-".repeat(wStatus)}-+-${"-".repeat(wExp)}-+--------`);
  for (const r of report.rows) {
    console.log(
      `${r.check.padEnd(wCheck)} | ${r.status.padEnd(wStatus)} | ${String(r.expected).slice(0, wExp).padEnd(wExp)} | ${r.actual}`
    );
  }
}

async function runSelfTest(server, profile) {
  const expectedUa = renderExpectedUserAgent(profile);
  const expectedSettingsArr = parseSettingsString(profile.fingerprint.h2Settings);
  const settingsObj = {};
  for (const [id, val] of expectedSettingsArr) {
    if (id === 1) settingsObj.headerTableSize = val;
    else if (id === 2) settingsObj.enablePush = val !== 0;
    else if (id === 4) settingsObj.initialWindowSize = val;
    else if (id === 6) settingsObj.maxHeaderListSize = val;
  }

  const startIdx = server.captures.length;
  await new Promise((resolve, reject) => {
    const client = http2.connect(
      `https://daily-cloudcode-pa.googleapis.com:${server.port}`,
      {
        servername: "daily-cloudcode-pa.googleapis.com",
        rejectUnauthorized: false,
        lookup: (_host, opts, cb) => {
          if (opts && opts.all) {
            cb(null, [{ address: "127.0.0.1", family: 4 }]);
          } else {
            cb(null, "127.0.0.1", 4);
          }
        },
        ALPNProtocols: ["h2", "http/1.1"],
        minVersion: "TLSv1.3",
        settings: settingsObj,
      }
    );
    client.on("error", reject);

    const payload = JSON.stringify({
      project: "self-test-project",
      requestId: "req-self-test-001",
      model: "gemini-2.5-pro",
      userAgent: "antigravity",
      requestType: "agent",
      request: { contents: [] },
    });

    const req = client.request({
      ":method": "POST",
      ":authority": "daily-cloudcode-pa.googleapis.com",
      ":scheme": "https",
      ":path": profile.streamPath,
      "content-type": "application/json",
      accept: "text/event-stream",
      "user-agent": expectedUa,
      authorization: "Bearer self-test-redacted",
      "accept-encoding": "gzip",
    });

    const chunks = [];
    req.on("data", (d) => chunks.push(d));
    req.on("end", () => {
      client.close();
      resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", reject);
    req.end(payload);
  });

  const cap = await server.waitForCapture(startIdx + 1, 5000);
  // Give the server close event a brief tick to finish flushing body capture.
  await new Promise((r) => setTimeout(r, 80));
  return evaluateParity(
    profile,
    cap,
    "Self-Test: local Node v22 TLS/H2 client vs Go request_shape.json"
  );
}

async function runCompareOpenSsl(server, profile) {
  const startIdx = server.captures.length;
  await new Promise((resolve) => {
    let closed = false;
    const done = () => {
      if (closed) return;
      closed = true;
      resolve();
    };
    const proc = spawn(
      "openssl",
      [
        "s_client",
        "-connect",
        `127.0.0.1:${server.port}`,
        "-servername",
        "daily-cloudcode-pa.googleapis.com",
        "-alpn",
        "h2,http/1.1",
        "-tls1_3",
        "-brief",
      ],
      { stdio: ["pipe", "pipe", "pipe"] }
    );
    let sentQuit = false;
    const quit = () => {
      if (sentQuit) return;
      sentQuit = true;
      try {
        proc.stdin.end("Q\n");
      } catch {
        // ignore
      }
    };
    const onOut = (chunk) => {
      const s = chunk.toString("utf8");
      if (s.includes("ALPN protocol") || s.includes("Protocol version") || s.includes("Ciphersuite")) {
        setTimeout(quit, 50);
      }
    };
    proc.stdout.on("data", onOut);
    proc.stderr.on("data", onOut);
    setTimeout(quit, 500);
    proc.on("error", done);
    proc.on("close", done);
    setTimeout(() => {
      try {
        proc.kill("SIGTERM");
      } catch {
        // ignore
      }
      done();
    }, 4000);
  });

  const cap = await server.waitForCapture(startIdx + 1, 5000);
  return evaluateParity(
    profile,
    cap,
    "Compare: OpenSSL s_client ClientHello vs Go request_shape.json"
  );
}

async function runProbeCBin(server, profile, binPath) {
  const startIdx = server.captures.length;
  const result = await new Promise((resolve, reject) => {
    const proc = spawn(
      binPath,
      [
        "--wire-probe",
        `127.0.0.1:${server.port}`,
        "--wire-probe-host",
        "daily-cloudcode-pa.googleapis.com",
        "--wire-probe-insecure",
      ],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      try {
        proc.kill("SIGKILL");
      } catch {
        // ignore
      }
      reject(new Error(`Timed out running ${binPath} --wire-probe`));
    }, 10000);
    proc.stdout.on("data", (d) => (stdout += d.toString("utf8")));
    proc.stderr.on("data", (d) => (stderr += d.toString("utf8")));
    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });

  if (result.code !== 0) {
    throw new Error(
      `${binPath} --wire-probe exited ${result.code}: ${result.stderr || result.stdout}`
    );
  }

  const cap = await server.waitForCapture(startIdx + 1, 5000);
  await new Promise((r) => setTimeout(r, 80));
  const rep = evaluateParity(
    profile,
    cap,
    `Probe: actual C binary (${path.basename(binPath)}) vs Go request_shape.json`
  );
  rep.probeSummary = result.stdout || null;
  rep.notes = [
    `OpenSSL runtime vs Go crypto/tls: GREASE cipher=${cap.clientHello?.hasGreaseCipher ?? false}, GREASE ext=${cap.clientHello?.hasGreaseExt ?? false} (Go crypto/tls does not emit BoringSSL/Chrome GREASE by default, but extension ordering and TLS record framing differ from Go net/http).`,
  ];
  return rep;
}

function parseArgs(argv) {
  const opts = {
    profile: null,
    probeCBin: null,
    selfTest: false,
    compareOpenSsl: false,
    listen: false,
    maxConns: 0,
    strict: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--profile" && i + 1 < argv.length) opts.profile = argv[++i];
    else if (a.startsWith("--profile=")) opts.profile = a.slice(10);
    else if (a === "--probe-c-bin" && i + 1 < argv.length)
      opts.probeCBin = argv[++i];
    else if (a.startsWith("--probe-c-bin=")) opts.probeCBin = a.slice(14);
    else if (a === "--self-test") opts.selfTest = true;
    else if (a === "--compare-openssl") opts.compareOpenSsl = true;
    else if (a === "--listen") opts.listen = true;
    else if (a === "--max-conns" && i + 1 < argv.length)
      opts.maxConns = Number(argv[++i]) || 0;
    else if (a === "--strict") opts.strict = true;
    else if (a === "--json") opts.json = true;
    else if (a === "--help" || a === "-h") {
      console.log(
        "Usage: node scripts/verify_ag_wire_parity.mjs [--profile PATH] [--probe-c-bin PATH] [--self-test] [--compare-openssl] [--listen] [--max-conns N] [--strict] [--json]"
      );
      process.exit(0);
    }
  }
  if (!opts.probeCBin && !opts.selfTest && !opts.compareOpenSsl && !opts.listen) {
    if (fs.existsSync(DEFAULT_C_BIN_PATH)) {
      opts.probeCBin = DEFAULT_C_BIN_PATH;
    } else {
      opts.selfTest = true;
    }
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { path: profilePath, data: profile } = loadProfile(opts.profile);
  console.log(`Loaded profile: ${profilePath}`);
  console.log(
    `Expected runtime: ${profile.fingerprint.clientRuntime} | minTls=${profile.fingerprint.minTls} | alpn=${profile.fingerprint.alpn.join(",")} | h2Settings=${profile.fingerprint.h2Settings}`
  );

  const certInfo = await generateTempCert();
  const server = await createCaptureServer(certInfo, {
    rawH2: Boolean(opts.probeCBin && !opts.selfTest),
  });
  const reports = [];
  let exitCode = 0;

  try {
    if (opts.probeCBin) {
      const rep = await runProbeCBin(server, profile, opts.probeCBin);
      reports.push(rep);
      printReport(rep);
      if (
        !rep.capture?.clientHello ||
        rep.capture.clientHello.error ||
        !rep.capture?.h2?.sawPreface ||
        rep.forbiddenHits.length > 0
      ) {
        exitCode = 1;
      }
      if (opts.strict && rep.rows.some((r) => r.status === "DIFF" || r.status === "FAIL")) {
        exitCode = 1;
      }
    }

    if (opts.selfTest) {
      const rep = await runSelfTest(server, profile);
      reports.push(rep);
      printReport(rep);
      if (
        !rep.capture?.clientHello ||
        rep.capture.clientHello.error ||
        !rep.capture?.h2?.sawPreface ||
        rep.forbiddenHits.length > 0
      ) {
        exitCode = 1;
      }
      if (opts.strict && rep.rows.some((r) => r.status === "DIFF" || r.status === "FAIL")) {
        exitCode = 1;
      }
    }

    if (opts.compareOpenSsl) {
      const rep = await runCompareOpenSsl(server, profile);
      reports.push(rep);
      printReport(rep);
      if (!rep.capture?.clientHello || rep.capture.clientHello.error) {
        exitCode = 1;
      }
      if (opts.strict && rep.rows.some((r) => r.status === "DIFF" || r.status === "FAIL")) {
        exitCode = 1;
      }
    }

    if (opts.listen) {
      console.log(`Capture server listening on 127.0.0.1:${server.port} (cert: ${certInfo.certPath})`);
      const target = opts.maxConns > 0 ? opts.maxConns : Number.POSITIVE_INFINITY;
      let count = 0;
      while (count < target) {
        const cap = await server.waitForCapture(count + 1, 600000);
        count++;
        const rep = evaluateParity(profile, cap, `Capture #${cap.id} from ${cap.remote}`);
        reports.push(rep);
        printReport(rep);
        if (rep.forbiddenHits.length > 0) exitCode = 1;
      }
    }

    if (opts.json) {
      console.log(
        JSON.stringify(
          reports.map((r) => ({
            label: r.label,
            ja3: r.capture?.clientHello?.ja3Hash || null,
            ja4: r.capture?.clientHello?.ja4 || null,
            hasX25519MLKEM768: r.capture?.clientHello?.hasX25519MLKEM768 || false,
            h2Settings: r.capture?.h2?.settingsPairs || [],
            h2WindowUpdate: r.capture?.h2?.connWindowUpdate ?? null,
            forbiddenHits: r.forbiddenHits,
            rows: r.rows,
          })),
          null,
          2
        )
      );
    }
  } finally {
    await server.close();
    certInfo.cleanup();
  }

  process.exit(exitCode);
}

main().catch((err) => {
  console.error(`verify_ag_wire_parity error: ${err.message}`);
  process.exit(1);
});
