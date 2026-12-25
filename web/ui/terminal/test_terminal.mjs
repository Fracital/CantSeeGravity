import assert from "node:assert/strict";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/* 1. Verify HTML & CSS parity */
const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
for (const marker of [
  "jetbox.css?v=4374f81b",
  "compiled_tailwind.css?v=b631f49d",
  "live.css?v=3c09bc48",
  "Google+Sans+Code",
  'id="bottom-terminal-panel"',
  'data-testid="bottom-terminal-panel-resize-handle"',
  'data-testid="bottom-terminal-panel-title"',
  'data-testid="bottom-terminal-panel-active-shell"',
  'data-testid="bottom-terminal-panel-menu-split"',
  'data-testid="bottom-terminal-panel-new"',
  'data-testid="bottom-terminal-panel-close"',
  'data-testid="bottom-terminal-panel-sidebar"',
  'data-testid="terminal-split-container"',
  'data-testid="terminal-output-card"',
  'data-testid="terminal-card-copy-button"',
  'data-testid="terminal-selection-popup-quote-button"',
  'data-testid="terminal-selection-popup-side-question-button"',
  'data-testid="csg-terminal-clear-design"',
  'data-testid="csg-terminal-maximize-design"'
]) {
  assert.ok(html.includes(marker), `Missing marker in index.html: ${marker}`);
}

const cssExpected = {
  "compiled_tailwind.css": "b631f49d",
  "jetbox.css": "4374f81b",
  "live.css": "3c09bc48"
};
for (const [fn, prefix] of Object.entries(cssExpected)) {
  const bytes = fs.readFileSync(path.join(__dirname, "css", fn));
  const digest = crypto.createHash("sha256").update(bytes).digest("hex");
  assert.ok(digest.startsWith(prefix), `SHA-256 mismatch for ${fn}: ${digest}`);
}

/* 2. Verify CSG1 binary wire codec & terminal payload framing in terminal.js */
const jsSrc = fs.readFileSync(path.join(__dirname, "terminal.js"), "utf8");
assert.ok(jsSrc.includes("0x43534731"), "Missing CSG1 magic");
assert.ok(jsSrc.includes("0x5452"), "Missing TR terminal wire magic");

/* Stub minimal DOM so we can import the exported wire functions directly */
globalThis.document = {
  getElementById: () => null,
  addEventListener: () => {},
  createElement: () => ({ className: "", dataset: {}, style: {}, setAttribute() {}, addEventListener() {}, append() {}, appendChild() {}, classList: { toggle() {}, add() {}, remove() {} } }),
  createTextNode: (t) => ({ t })
};
globalThis.window = {
  location: { search: "" },
  innerHeight: 983,
  getSelection: () => null,
  dispatchEvent: () => {}
};

const mod = await import(path.join(__dirname, "terminal.js"));
const payload = mod.encodeTermWire(0x04, 7, new TextEncoder().encode("ls -la\n"));
const pkt = mod.encodeCsgPacket({ type: 0x03, flags: 0x03, channel: 2, sessionId: 42, seq: 9, ack: 3, payload });
assert.equal(pkt.byteLength, 28 + 8 + 7);

const decodedPkt = mod.decodeCsgPacket(pkt);
assert.ok(decodedPkt, "Failed to decode valid CSG1 packet");
assert.equal(decodedPkt.sessionId, 42);
assert.equal(decodedPkt.seq, 9);

const decodedTerm = mod.decodeTermWire(decodedPkt.payload);
assert.ok(decodedTerm, "Failed to decode TR terminal wire payload");
assert.equal(decodedTerm.op, 0x04);
assert.equal(decodedTerm.termId, 7);
assert.equal(new TextDecoder().decode(decodedTerm.data), "ls -la\n");

/* Flip a byte and verify CRC-32 rejects corrupted packet */
pkt[30] ^= 0xFF;
assert.equal(mod.decodeCsgPacket(pkt), null, "CRC-32 should reject corrupted packet");

console.log("PASS test_terminal.mjs html_markers=20 css_sha256=3/3 csg1_wire_crc32=ok");
