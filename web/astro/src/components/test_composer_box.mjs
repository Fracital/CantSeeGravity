import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  COMPOSER_STATE_MAGIC,
  COMPOSER_STATE_VERSION,
  decodeComposerState,
  encodeComposerState,
  escapeHtml,
  normalizeComposerState,
  renderComposerHtml,
  sanitizePreviewUrl,
} from "./composer_box.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");
const liveRipPath = path.join(repoRoot, "parity/dom/live_rip/composer.html");
const componentSourcePath = path.join(__dirname, "composer_box.mjs");

const liveRipHtml = fs.readFileSync(liveRipPath, "utf8");
const componentSource = fs.readFileSync(componentSourcePath, "utf8");

function extractAttrByTestId(html, testId, attrName) {
  const idx = html.indexOf(`data-testid="${testId}"`);
  assert.notEqual(idx, -1, `Expected data-testid="${testId}" in HTML`);
  const tagStart = html.lastIndexOf("<", idx);
  const tagEnd = html.indexOf(">", idx);
  assert.notEqual(tagStart, -1, `Expected tag start for ${testId}`);
  assert.notEqual(tagEnd, -1, `Expected tag end for ${testId}`);
  const tag = html.slice(tagStart, tagEnd + 1);
  const re = new RegExp(`${attrName}="([^"]*)"`);
  const m = tag.match(re);
  assert.ok(m, `Expected attribute ${attrName} on data-testid="${testId}"`);
  return m[1];
}

function extractAttrById(html, id, attrName) {
  const idx = html.indexOf(`id="${id}"`);
  assert.notEqual(idx, -1, `Expected id="${id}" in HTML`);
  const tagStart = html.lastIndexOf("<", idx);
  const tagEnd = html.indexOf(">", idx);
  const tag = html.slice(tagStart, tagEnd + 1);
  const re = new RegExp(`${attrName}="([^"]*)"`);
  const m = tag.match(re);
  assert.ok(m, `Expected attribute ${attrName} on id="${id}"`);
  return m[1];
}

// 1. Hot-path hygiene: zero JSON.parse / JSON.stringify in composer_box.mjs.
assert.equal(componentSource.includes("JSON.parse"), false, "composer_box.mjs must not call JSON.parse");
assert.equal(componentSource.includes("JSON.stringify"), false, "composer_box.mjs must not call JSON.stringify");

// 2. Idle state parity against parity/dom/live_rip/composer.html.
const idleHtml = renderComposerHtml({
  draftText: "",
  modelLabel: "No Model Selected",
  modelSelected: false,
  permissionMode: "Turbo",
  projectName: "cantseegravity",
  environmentLabel: "Local Checkout",
  isRunning: false,
  showScopeHeader: true,
  showSnowOverlay: true,
  showMic: true,
  includeSlotWrapper: true,
});

assert.ok(
  idleHtml.startsWith('<div id="csg-slot-composer" class="relative z-[1] shrink-0 w-full flex flex-col items-center px-4 pb-6">'),
  "Must preserve #csg-slot-composer wrapper geometry"
);

const parityTestIds = [
  "agent-input-box",
  "holiday-snow-overlay",
  "holiday-snow-ridge-hit",
  "holiday-frost-dismiss-button",
  "input-box-bottom-toolbar",
  "project-selector-trigger",
  "environment-selector-trigger",
  "holiday-frost-overlay",
  "add-context-button",
  "model-selector-trigger",
  "model-selector-trigger-label",
  "permissions-selector-trigger",
  "send-button",
];

for (const testId of parityTestIds) {
  const refClass = extractAttrByTestId(liveRipHtml, testId, "class");
  const actualClass = extractAttrByTestId(idleHtml, testId, "class");
  assert.equal(actualClass, refClass, `Tailwind class mismatch on data-testid="${testId}"`);
}

// Verify outer composer card and inner card classes match live rip verbatim.
assert.equal(
  extractAttrById(idleHtml, "antigravity.agentSidePanelInputBox", "class"),
  extractAttrById(liveRipHtml, "antigravity.agentSidePanelInputBox", "class"),
  "Outer #antigravity.agentSidePanelInputBox class mismatch"
);

const refCardClass = liveRipHtml.match(/data-chat-mention-drop-target="" class="([^"]*)"/)?.[1];
const actualCardClass = idleHtml.match(/data-chat-mention-drop-target="" class="([^"]*)"/)?.[1];
assert.ok(refCardClass && actualCardClass, "Missing surface-composer-card class");
assert.equal(actualCardClass, refCardClass, "Inner surface-composer-card class mismatch");

const refFooterClass = liveRipHtml.match(/data-agent-composer-root="" class="([^"]*)"/)?.[1];
const actualFooterClass = idleHtml.match(/data-agent-composer-root="" class="([^"]*)"/)?.[1];
assert.ok(refFooterClass && actualFooterClass, "Missing composer footer class");
assert.equal(actualFooterClass, refFooterClass, "Composer footer class mismatch");

// Verify Lexical editor attributes, placeholder, disabled send button, and mic button.
assert.ok(idleHtml.includes('data-lexical-editor="true"'), "Missing Lexical editor marker");
assert.ok(idleHtml.includes('data-lexical-placeholder="true"'), "Missing placeholder in empty idle state");
assert.ok(idleHtml.includes('disabled=""'), "Idle empty send button must be disabled");
assert.ok(idleHtml.includes('data-testid="chat-composer-mic"'), "Missing mic button");
assert.ok(idleHtml.includes('data-recording="false"'), "Idle mic must have data-recording=false");
assert.equal(idleHtml.includes('data-testid="input-cancel-button"'), false, "Idle state must not render stop button");

// 3. Active draft state enables send button and hides placeholder.
const draftHtml = renderComposerHtml({
  draftText: "Ship Wave 163",
  modelLabel: "Orchestrator",
  modelSelected: true,
  isRunning: false,
});
assert.equal(draftHtml.includes('data-lexical-placeholder="true"'), false, "Draft text must hide placeholder");
assert.ok(draftHtml.includes("Ship Wave 163"), "Draft text must be rendered inside editor");
assert.ok(
  extractAttrByTestId(draftHtml, "send-button", "class").includes("bg-primary text-primary-foreground hover:opacity-90 cursor-pointer"),
  "Active send button must use bg-primary classes"
);
assert.equal(draftHtml.includes('disabled=""'), false, "Active send button must not be disabled");

// 4. Running state renders verbatim stop button (agy-stop-button / input-cancel-button).
const runningHtml = renderComposerHtml({
  draftText: "",
  isRunning: true,
  isRecording: true,
  showScopeHeader: false,
});
assert.ok(runningHtml.includes('data-testid="input-cancel-button"'), "Running state must render stop button");
assert.ok(
  extractAttrByTestId(runningHtml, "input-cancel-button", "class").includes("agy-stop-button"),
  "Stop button must carry agy-stop-button class"
);
assert.ok(
  runningHtml.includes('<span aria-hidden="true" class="bg-red-500 w-[0.625rem] h-[0.625rem] rounded-[1px]"></span>'),
  "Stop button must render verbatim red square indicator"
);
assert.equal(runningHtml.includes('data-testid="send-button"'), false, "Running state must replace send button with stop button");
assert.equal(runningHtml.includes('data-testid="input-box-bottom-toolbar"'), false, "showScopeHeader=false must omit scope header");
assert.ok(runningHtml.includes('data-recording="true"'), "Recording mic must set data-recording=true");
assert.ok(runningHtml.includes('aria-label="Stop recording"'), "Recording mic must update aria-label");

// 5. Home scope header with branch pill trigger.
const homeScopeHtml = renderComposerHtml({
  showScopeHeader: true,
  projectName: "cantseegravity",
  environmentLabel: "Local Checkout",
  branchName: "main",
});
assert.ok(homeScopeHtml.includes('data-testid="project-selector-trigger"'), "Home scope must render project trigger");
assert.ok(homeScopeHtml.includes('data-testid="environment-selector-trigger"'), "Home scope must render environment trigger");
assert.ok(homeScopeHtml.includes('data-testid="branch-pill-trigger"'), "Home scope with branchName must render branch pill trigger");
assert.ok(homeScopeHtml.includes('<span data-testid="branch-pill-label" class="select-none truncate min-w-0 max-w-40">main</span>'), "Branch label mismatch");

// 6. Attachments strip (image ready + file uploading + error).
const attachedHtml = renderComposerHtml({
  draftText: "",
  attachments: [
    {
      id: "img-1",
      name: "diagram.png",
      mimeType: "image/png",
      previewUrl: "data:image/png;base64,iVBORw0KGgo=",
      kind: "image",
      status: "ready",
    },
    {
      id: "doc-2",
      name: "notes.md",
      mimeType: "text/markdown",
      kind: "file",
      status: "uploading",
    },
    {
      id: "err-3",
      name: "broken.bin",
      mimeType: "application/octet-stream",
      kind: "file",
      status: "error",
      error: "Upload failed",
    },
  ],
});
assert.ok(attachedHtml.includes('data-testid="chat-composer-attachments"'), "Missing attachment strip container");
assert.ok(attachedHtml.includes('data-testid="chat-composer-attachment-preview"'), "Ready image must render preview button");
assert.ok(attachedHtml.includes('data-testid="chat-composer-attachment-remove"'), "Attachments must render remove buttons");
assert.ok(attachedHtml.includes('data-attachment-id="img-1" data-attachment-kind="image" data-attachment-status="ready"'));
assert.ok(attachedHtml.includes('data-attachment-id="doc-2" data-attachment-kind="file" data-attachment-status="uploading" aria-busy="true"'));
assert.ok(attachedHtml.includes('border-error/60 bg-error/10'), "Error attachment must use error border/bg classes");
assert.equal(attachedHtml.includes('disabled=""'), false, "Attachments alone must enable send button");

// 7. Strict XSS escaping and previewUrl sanitization.
const xssPayload = '"><script>alert(1)</script><img src=x onerror=alert(2)>';
const xssHtml = renderComposerHtml({
  draftText: xssPayload,
  placeholder: xssPayload,
  modelLabel: xssPayload,
  permissionMode: xssPayload,
  projectName: xssPayload,
  environmentLabel: xssPayload,
  branchName: xssPayload,
  attachments: [
    {
      id: xssPayload,
      name: xssPayload,
      mimeType: "image/svg+xml",
      previewUrl: "javascript:alert(1)",
      kind: "image",
      status: "ready",
    },
    {
      id: "svg-att",
      name: "evil.svg",
      mimeType: "image/svg+xml",
      previewUrl: "data:image/svg+xml;base64,PHN2Zy8+",
      kind: "image",
      status: "ready",
    },
  ],
});
assert.equal(xssHtml.includes("<script>"), false, "Raw <script> tag must never appear in SSR output");
assert.equal(xssHtml.includes("<img src=x"), false, "Raw <img> injection tag must never appear in SSR output");
assert.equal(xssHtml.includes("javascript:alert"), false, "javascript: URL must be stripped");
assert.equal(xssHtml.includes("data:image/svg+xml"), false, "SVG data URL must be stripped");
assert.equal(xssHtml.includes('data-testid="chat-composer-attachment-preview"'), false, "Sanitized-away image must not render img preview");
assert.ok(xssHtml.includes(escapeHtml(xssPayload)), "Escaped payload must be preserved safely");
assert.equal(sanitizePreviewUrl("javascript:alert(1)"), "");
assert.equal(sanitizePreviewUrl("vbscript:msgbox(1)"), "");
assert.equal(sanitizePreviewUrl("data:text/html,<script>alert(1)</script>"), "");
assert.equal(sanitizePreviewUrl("//evil.example/a.png"), "");
assert.equal(sanitizePreviewUrl("/assets/thumb.png"), "/assets/thumb.png");
assert.equal(sanitizePreviewUrl("https://cdn.example/a.png"), "https://cdn.example/a.png");

// 8. Binary ArrayBuffer/DataView encode/decode round-trip + direct binary rendering.
const richState = normalizeComposerState({
  draftText: "Hello world! Line 2\nWith unicode: cafe & <tags>",
  placeholder: "Ask anything, @ to mention, / for actions",
  modelLabel: "Orchestrator Gemini Neon Medium",
  modelSelected: true,
  permissionMode: "Turbo",
  projectName: "cantseegravity",
  environmentLabel: "Local Checkout",
  branchName: "feature/astro-composer",
  isRunning: false,
  isRecording: true,
  showScopeHeader: true,
  showSnowOverlay: true,
  showMic: true,
  includeSlotWrapper: false,
  contextFraction: 0.75,
  attachments: [
    {
      id: "a1",
      name: "shot.webp",
      mimeType: "image/webp",
      previewUrl: "data:image/webp;base64,UklGRg==",
      kind: "image",
      status: "ready",
    },
    {
      id: "a2",
      name: "spec.txt",
      mimeType: "text/plain",
      previewUrl: "",
      kind: "file",
      status: "error",
      error: "Too large",
    },
  ],
});

const encoded = encodeComposerState(richState);
assert.ok(encoded instanceof ArrayBuffer, "encodeComposerState must return ArrayBuffer");
const headerView = new DataView(encoded);
assert.equal(headerView.getUint32(0, false), COMPOSER_STATE_MAGIC, "Binary magic header mismatch");
assert.equal(headerView.getUint8(4), COMPOSER_STATE_VERSION, "Binary version mismatch");

const decoded = decodeComposerState(encoded);
assert.deepEqual(decoded, richState, "Binary round-trip state mismatch");

// Render directly from ArrayBuffer and Uint8Array slice view; must match object render identically.
const htmlFromObj = renderComposerHtml(richState);
const htmlFromBuf = renderComposerHtml(encoded);
const padded = new Uint8Array(encoded.byteLength + 16);
padded.set(new Uint8Array(encoded), 8);
const htmlFromSlice = renderComposerHtml(padded.subarray(8, 8 + encoded.byteLength));
assert.equal(htmlFromBuf, htmlFromObj, "Render from ArrayBuffer must match render from object");
assert.equal(htmlFromSlice, htmlFromObj, "Render from Uint8Array subarray must match render from object");

// Corrupt/truncated binary buffers must throw cleanly.
assert.throws(() => decodeComposerState(new ArrayBuffer(4)), RangeError);
const badMagic = new Uint8Array(encoded.slice(0));
badMagic[0] = 0x00;
assert.throws(() => decodeComposerState(badMagic), /Invalid composer binary magic/);

console.log("test_composer_box.mjs: ALL PASS (live_rip parity, idle, draft, running, home-scope, attachments, XSS, binary round-trip)");
