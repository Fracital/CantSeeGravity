/*
 * Literal byte-for-byte verification of chat_runtime_strings.js against
 * parity/assets/fetched/i18n/en.json (7,577 keys) and main.js templates.
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CSG_CR_I18N_TABLE,
  CSG_THINKING_DOM_SPEC,
  getChatMessage,
  formatThinkingLive,
  formatThoughtDone,
  formatElapsedHms,
  formatReadBoard,
  formatToolSummary
} from "./chat_runtime_strings.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");
const enJson = JSON.parse(
  fs.readFileSync(path.join(repoRoot, "parity/assets/fetched/i18n/en.json"), "utf8")
);

/* 1. Every key in CSG_CR_I18N_TABLE must match parity/assets/fetched/i18n/en.json byte-for-byte */
const keys = Object.keys(CSG_CR_I18N_TABLE);
assert.equal(keys.length, 48);
for (const k of keys) {
  assert.ok(enJson[k], `Missing key ${k} in parity/assets/fetched/i18n/en.json`);
  assert.equal(
    CSG_CR_I18N_TABLE[k].message,
    enJson[k].message,
    `Literal mismatch on i18n key ${k}`
  );
}

/* 2. Verify exact strings and fallback */
assert.equal(formatReadBoard(3, "board"), "Read 3 messages from board");
assert.equal(formatReadBoard(1, "board"), "Read 1 message from board");
assert.equal(formatReadBoard(5, "coordinator"), "Read 5 messages from coordinator");
assert.equal(formatThinkingLive(0), "Thinking for 1s");
assert.equal(formatThinkingLive(7), "Thinking for 7s");
assert.equal(formatThinkingLive(-1), "Thinking");
assert.equal(formatThoughtDone(4), "Thought for 4s");
assert.equal(formatThoughtDone(undefined), "Thought Process");
assert.equal(formatElapsedHms(5000), "5s");
assert.equal(formatElapsedHms(125000), "2m 5s");
assert.equal(formatElapsedHms(3661000), "1h 1m 1s");
assert.equal(formatToolSummary("runCommand", "Build C11", "make test"), "Ran command: Build C11 (`make test`)");
assert.equal(formatToolSummary("viewFile", "chat_runtime.js", "1-50"), "Viewed chat_runtime.js:1-50");
assert.equal(formatToolSummary("codeAction", "csg_vdom.c"), "Edited csg_vdom.c");
assert.equal(formatToolSummary("invokeSubagent", "verifier"), "Invoked subagent: verifier");
assert.equal(formatToolSummary("mcpTool", "holywisp", "ci_latest"), "Used MCP tool: holywisp/ci_latest");
assert.equal(formatToolSummary("errorMessage"), "Error: The agent has encountered an internal error.");
assert.equal(getChatMessage("1733546387306644701"), "Ask anything, @ to mention, / for actions");
assert.equal(getChatMessage("5737950895296291755"), "Good response");
assert.equal(getChatMessage("8705735556621973123"), "Bad response");
assert.equal(getChatMessage("9999999999999999999"), "");
assert.equal(CSG_THINKING_DOM_SPEC.triggerTestId, "thinking-collapsible-trigger");
assert.equal(CSG_THINKING_DOM_SPEC.contentTestId, "thinking-collapsible-content");

console.log(
  `PASS test_chat_runtime_strings_js en_json_keys=${Object.keys(enJson).length} ` +
  `verified_verbatim=${keys.length}/${keys.length} differing=0 ` +
  `board_3="${formatReadBoard(3)}" thinking="${formatThinkingLive(7)}" ` +
  `thought="${formatThoughtDone(4)}" fallback=""`
);
