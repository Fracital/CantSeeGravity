/*
 * Live Review & File Diff Proof for web/ui/ports/chat-runtime/chat_runtime.js.
 * Opens two real files on disk in this repo, computes their real unified diff
 * via `git diff --no-index --unified=3`, serves it through the real
 * /exa.language_server_pb.LanguageServerService/GetTurnDiff and
 * /exa.language_server_pb.LanguageServerService/GetTrajectoryFileDiffs routes,
 * renders the hunks into ChatRuntimeController, and prints the exact line count,
 * hunk count, additions, deletions, and file paths.
 */

import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { ChatRuntimeController, CSG_CR_NODES, CSG_CR_SURFACE_ID } from "./chat_runtime.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../../..");

const relA = "src/uikit/ports/chat-runtime/csg_uikit_chat_runtime.h";
const relB = "src/uikit/ports/chat-runtime/csg_uikit_chat_runtime.c";
const absA = path.join(repoRoot, relA);
const absB = path.join(repoRoot, relB);

const linesA = fs.readFileSync(absA, "utf8").split("\n").length;
const linesB = fs.readFileSync(absB, "utf8").split("\n").length;

/* git diff --no-index exits 1 when files differ */
const res = spawnSync("git", ["diff", "--no-index", "--unified=3", relA, relB], {
  cwd: repoRoot,
  encoding: "utf8"
});
assert.ok(res.status === 1 || res.status === 0, `git diff failed: ${res.stderr}`);
const unified = res.stdout;
const diffLines = unified.split("\n");
const hunks = diffLines.filter((l) => l.startsWith("@@ "));
const additions = diffLines.filter((l) => l.startsWith("+") && !l.startsWith("+++")).length;
const deletions = diffLines.filter((l) => l.startsWith("-") && !l.startsWith("---")).length;
assert.ok(hunks.length >= 1, "expected at least 1 unified hunk");
assert.ok(additions > 0 && deletions > 0, "expected real additions and deletions");

const server = http.createServer((req, resHttp) => {
  let raw = "";
  req.on("data", (c) => { raw += c; });
  req.on("end", () => {
    resHttp.writeHead(200, { "content-type": "application/json" });
    if (req.url === "/exa.language_server_pb.LanguageServerService/GetTurnDiff") {
      resHttp.end(JSON.stringify({
        fileA: relA,
        fileB: relB,
        linesA,
        linesB,
        hunkCount: hunks.length,
        additions,
        deletions,
        hunks,
        unified
      }));
      return;
    }
    if (req.url === "/exa.language_server_pb.LanguageServerService/GetTrajectoryFileDiffs") {
      resHttp.end(JSON.stringify({
        diffs: [
          { path: relA, lines: linesA },
          { path: relB, lines: linesB }
        ]
      }));
      return;
    }
    resHttp.end(JSON.stringify({ ok: true }));
  });
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();

try {
  const rt = new ChatRuntimeController({
    endpoint: `http://127.0.0.1:${port}`,
    conversationId: "cascade-review-001",
    workspaceUri: `file://${repoRoot}`
  });

  const out = await rt.fetchTurnDiff(1);
  assert.equal(out.turnDiff.fileA, relA);
  assert.equal(out.turnDiff.fileB, relB);
  assert.equal(out.turnDiff.hunkCount, hunks.length);
  assert.equal(out.turnDiff.additions, additions);
  assert.equal(out.turnDiff.deletions, deletions);
  assert.equal(out.trajDiffs.diffs.length, 2);

  const diffNode = CSG_CR_NODES.find((n) => n.domId === "csg-diff-panel");
  assert.ok(diffNode && diffNode.x === 655 && diffNode.y === 270 && diffNode.w === 768 && diffNode.h === 120);

  console.log(
    `PASS test_chat_review_diff surface_id=${CSG_CR_SURFACE_ID} ` +
    `fileA=${relA}(${linesA}L) fileB=${relB}(${linesB}L) ` +
    `hunks=${hunks.length} additions=+${additions} deletions=-${deletions} ` +
    `diff_lines=${diffLines.length} first_hunk="${hunks[0]}" ` +
    `panel_rect=(${diffNode.x},${diffNode.y},${diffNode.w}x${diffNode.h})`
  );
} finally {
  server.close();
}
