import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const wasmPath = path.join(repoRoot, "dist/web/csg_hot.wasm");
const require = createRequire(import.meta.url);

// Import bridge before testing fallback behavior (not yet initialized).
const hot = await import("../web/ui/hot/csg_hot_bridge.js");

// Fallback safety when WASM is not yet ready.
assert.equal(hot.isReady(), false);
assert.equal(hot.diffLines(["a"], ["b"]), null);
assert.equal(hot.tokenizeLine("const x = 1;", "js"), null);
assert.equal(hot.highlightCode("c", "int x;"), null);
assert.equal(hot.renderMarkdown("# hi"), null);
assert.equal(hot.parseAnsiSegments("\x1b[31mhi\x1b[0m"), null);
assert.equal(hot.fuzzyBatch("a", ["abc"]), null);

// Load compiled WASM reactor module.
const wasmBytes = fs.readFileSync(wasmPath);
assert.ok(wasmBytes.byteLength > 1000, `unexpected wasm size: ${wasmBytes.byteLength}`);
const ok = await hot.init(wasmBytes);
assert.equal(ok, true, "expected csg_hot.wasm to initialize");
assert.equal(hot.isReady(), true);
assert.equal(hot.getVersion(), 1);
const info = hot.getInfo();
assert.ok(info.inCap >= 512 * 1024);
assert.ok(info.outCap >= 1024 * 1024);

// Load live JS modules for integration verification.
const diffEngine = require(path.join(repoRoot, "web/ui/editor/diff_engine.js"));
const chatRenderer = await import("../web/ui/chat/chat_renderer.js");
if (typeof globalThis.document === "undefined") {
  globalThis.document = {
    getElementById: () => null,
    querySelector: () => null,
    addEventListener: () => {}
  };
}
const terminal = await import("../web/ui/terminal/terminal.js");
delete globalThis.document;

// Verify exact exported WASM symbols.
const rawMod = await WebAssembly.instantiate(wasmBytes, {
  wasi_snapshot_preview1: {
    args_get: () => 0, args_sizes_get: () => 0, environ_get: () => 0, environ_sizes_get: () => 0,
    clock_time_get: () => 0, fd_close: () => 0, fd_fdstat_get: () => 0, fd_fdstat_set_flags: () => 0,
    fd_prestat_get: () => 8, fd_prestat_dir_name: () => 8, fd_read: () => 0, fd_seek: () => 0,
    fd_write: () => 0, proc_exit: () => {}, random_get: () => 0
  }
});
const expectedExports = [
  "csg_hot_in_ptr", "csg_hot_in_cap", "csg_hot_out_ptr", "csg_hot_out_cap",
  "csg_hot_diff_lines", "csg_hot_tokenize_line", "csg_hot_render_markdown",
  "csg_hot_highlight_code", "csg_hot_parse_ansi", "csg_hot_fuzzy_batch",
  "csg_hot_version"
];
for (const sym of expectedExports) {
  assert.equal(typeof rawMod.instance.exports[sym], "function", `missing export ${sym}`);
}

// 1. Diff lines + invariant check + ignoreWhitespace + large edit distance.
{
  const a = ["line 1", "line 2", "line 3", "line 4", "line 5"];
  const b = ["line 1", "LINE 2", "line 3", "inserted", "line 4", "line 5"];
  const chunks = diffEngine.diffArrays(a, b);
  let recOld = [];
  let recNew = [];
  for (const c of chunks) {
    assert.equal(c.value.length, c.count);
    if (c.added) recNew.push(...c.value);
    else if (c.removed) recOld.push(...c.value);
    else { recOld.push(...c.value); recNew.push(...c.value); }
  }
  assert.deepEqual(recOld, a);
  assert.deepEqual(recNew, b);

  // Empty & identical edge cases
  assert.deepEqual(hot.diffLines([], []), []);
  assert.equal(hot.diffLines([], ["x"]).length, 1);
  assert.equal(hot.diffLines(["x"], []).length, 1);
  assert.equal(hot.diffLines(["same"], ["same"])[0].added, false);
  assert.equal(hot.diffLines(["same"], ["same"])[0].removed, false);

  // Ignore whitespace
  const wsChunks = hot.diffLines(["  int  a = 1;  "], ["int a=1;"], { ignoreWhitespace: true });
  assert.equal(wsChunks.length, 1);
  assert.equal(wsChunks[0].added, false);
  assert.equal(wsChunks[0].removed, false);

  // Syntax line tokenizer across multiple languages + Unicode UTF-16 offset safety
  const langs = [
    ["js", "const x = foo(42); // comment"],
    ["ts", "interface User { readonly id: number; }"],
    ["c", "#include <stdio.h>\nint main(void) { return 0; }"],
    ["cpp", "constexpr int kVal = 0x10;"],
    ["rust", "pub fn solve(n: usize) -> bool { true }"],
    ["python", "def greet(name): # hi\n    return 'ok'"],
    ["go", "package main\nfunc main() {}"],
    ["json", "{\"ok\": true, \"n\": 12}"],
    ["css", "--bg: #112233; width: 100px;"],
    ["html", "<div class=\"card\">hi</div>"],
    ["diff", "@@ -1,2 +1,2 @@\n-old\n+new"],
    ["shell", "export FOO=\"$BAR\" # env"]
  ];
  for (const [lang, src] of langs) {
    const toks = diffEngine.tokenizeLine(src, lang);
    assert.ok(Array.isArray(toks) && toks.length > 0, `tokenize failed for ${lang}`);
    assert.equal(toks.map((t) => t.text).join(""), src, `roundtrip mismatch for ${lang}`);
  }
  const uniLine = "const msg = 'hi'; // \u{1F680} rocket";
  const uniToks = diffEngine.tokenizeLine(uniLine, "js");
  assert.equal(uniToks.map((t) => t.text).join(""), uniLine, "UTF-16 slice roundtrip mismatch");
}

// 2. Markdown renderer + code highlight + XSS defense.
{
  const md = [
    "# Heading One",
    "",
    "Paragraph with **bold**, *italic*, ~~strike~~, and `code <tag>`.",
    "",
    "Safe: [link](https://example.com) and ![img](https://example.com/a.png)",
    "Blocked: [js](javascript:alert(1)) [cap](JaVaScRiPt:alert(1)) [data](data:text/html,<script>1</script>) [vb](vbscript:msgbox(1))",
    "Raw XSS: <script>alert(1)</script> <img src=x onerror=alert(1)>",
    "",
    "```rust",
    "pub fn add(a: i32, b: i32) -> i32 { a + b }",
    "```",
    "",
    "> Blockquote line 1",
    "> Blockquote line 2",
    "",
    "---",
    "",
    "3. Third",
    "4. Fourth",
    "",
    "- [x] Done",
    "- [ ] Pending",
    "",
    "| Col A | Col B |",
    "| :--- | ---: |",
    "| left | right |"
  ].join("\n");

  const html = chatRenderer.renderMarkdown(md);
  assert.ok(html.includes("<h1>Heading One</h1>"));
  assert.ok(html.includes("<strong>bold</strong>"));
  assert.ok(html.includes("<em>italic</em>"));
  assert.ok(html.includes("<del>strike</del>"));
  assert.ok(html.includes("<code>code &lt;tag&gt;</code>"));
  assert.ok(html.includes("href=\"https://example.com\""));
  assert.ok(html.includes("src=\"https://example.com/a.png\""));
  assert.ok(!html.toLowerCase().includes("javascript:"));
  assert.ok(!html.toLowerCase().includes("vbscript:"));
  assert.ok(!html.includes("<script>"));
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(1)&gt;"));
  assert.ok(html.includes("tok-kw"));
  assert.ok(html.includes("<blockquote>Blockquote line 1<br>Blockquote line 2</blockquote>"));
  assert.ok(html.includes("<ol start=\"3\">"));
  assert.ok(html.includes("csg-task-box"));
  assert.ok(html.includes("text-align:right"));

  const hl = chatRenderer.highlightCode("js", "const s = \"<script>\"; // note");
  assert.ok(hl.includes("tok-kw"));
  assert.ok(hl.includes("tok-str"));
  assert.ok(hl.includes("tok-cm"));
  assert.ok(hl.includes("&lt;script&gt;"));
}

// 3. ANSI/VT100 SGR parser.
{
  const stream = "\x1b]0;xterm title\x07\x1b[1;31mFAIL\x1b[0m \x1b[2;32mhint\x1b[0m \x1b[38;5;208morange\x1b[48;2;10;20;30mbg\x1b[3;4;9;7mstyle\x1b[2K\x1b[0m";
  const segs = terminal.parseAnsiSegments(stream);
  assert.equal(segs.map((s) => s.text).join(""), "FAIL hint orangebgstyle");
  assert.ok(segs[0].classes.includes("csg-ansi-bold"));
  assert.ok(segs[0].classes.includes("csg-ansi-red"));
  assert.equal(segs[2].classes.includes("csg-ansi-dim"), true);
  assert.equal(segs[2].classes.includes("csg-ansi-green"), true);
  const orange = segs.find((s) => s.text === "orange");
  assert.equal(orange.fg, "#ff8700");
  const bg = segs.find((s) => s.text === "bg");
  assert.equal(bg.bg, "#0a141e");
  const sty = segs.find((s) => s.text === "style");
  assert.ok(sty.classes.includes("csg-ansi-italic"));
  assert.ok(sty.classes.includes("csg-ansi-underline"));
  assert.ok(sty.classes.includes("csg-ansi-strike"));
  assert.ok(sty.classes.includes("csg-ansi-inverse"));
}

// 4. Fuzzy batch scorer.
{
  const items = [
    "src/hot/csg_hot_diff.c",
    "web/ui/editor/diff_engine.js",
    "openDiffConfig",
    "old_doc_cache",
    "random_unrelated_entry.txt",
    "diff_engine"
  ];
  const res = hot.fuzzyBatch("diff", items, { topK: 4 });
  assert.equal(res.length, 4);
  assert.equal(items[res[0].index], "diff_engine", "exact prefix should rank first");
  for (let i = 1; i < res.length; i++) {
    assert.ok(res[i - 1].score >= res[i].score, "results must be sorted descending");
  }
  const camel = hot.fuzzyBatch("odc", items, { topK: 2 });
  assert.equal(camel.length, 2);
  assert.ok(camel.every((m) => m.index === 2 || m.index === 3), `unexpected camel matches: ${JSON.stringify(camel)}`);
}

// 4b. Verify shortcuts_dispatcher.js controller integrates CSGHot.fuzzyBatch cleanly.
{
  require(path.join(repoRoot, "web/ui/shortcuts/shortcuts_dispatcher.js"));
  const ctrl = new globalThis.CsgShortcutsController({
    files: ["src/hot/csg_hot_diff.c", "old_doc_cache", "openDiffConfig", "unrelated.txt"]
  });
  ctrl.mode = globalThis.CSG_FASTPICK_MODES.find((m) => m.id === "Files");
  ctrl.query = "odc";
  const groups = ctrl.buildGroups();
  assert.equal(groups.length, 1);
  assert.ok(groups[0].items.length >= 2);
  assert.ok(
    groups[0].items[0].label === "old_doc_cache" || groups[0].items[0].label === "openDiffConfig",
    `unexpected top command palette match: ${groups[0].items[0].label}`
  );
}

// 5. Boundary / oversized input returns null gracefully (never throws).
{
  const huge = "x".repeat(info.inCap + 1024);
  assert.equal(hot.tokenizeLine(huge, "js"), null);
  assert.equal(hot.highlightCode("js", huge), null);
  assert.equal(hot.renderMarkdown(huge), null);
  assert.equal(hot.parseAnsiSegments(huge), null);
}

console.log(
  `[PASS] test_hot_wasm.mjs (wasm=${wasmBytes.byteLength}B version=${hot.getVersion()} ` +
  `inCap=${info.inCap}B outCap=${info.outCap}B exports=${expectedExports.length})`
);
