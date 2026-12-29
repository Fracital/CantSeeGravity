import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

const hot = await import("../web/ui/hot/csg_hot_bridge.js");
const wasmBytes = fs.readFileSync(path.join(repoRoot, "dist/web/csg_hot.wasm"));
await hot.init(wasmBytes);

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

const ROUNDS = 10;

function median(values) {
  const s = values.slice().sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function runPaired(name, jsFn, wasmFn) {
  // Warmup
  jsFn();
  wasmFn();

  const jsTimes = [];
  const wasmTimes = [];
  for (let r = 0; r < ROUNDS; r++) {
    if (r % 2 === 0) {
      let t0 = performance.now();
      jsFn();
      jsTimes.push(performance.now() - t0);

      t0 = performance.now();
      wasmFn();
      wasmTimes.push(performance.now() - t0);
    } else {
      let t0 = performance.now();
      wasmFn();
      wasmTimes.push(performance.now() - t0);

      t0 = performance.now();
      jsFn();
      jsTimes.push(performance.now() - t0);
    }
  }
  const jsMed = median(jsTimes);
  const wasmMed = median(wasmTimes);
  const speedup = jsMed / Math.max(wasmMed, 1e-6);
  console.log(
    `${name.padEnd(28)} JS=${jsMed.toFixed(3).padStart(8)} ms | ` +
    `WASM=${wasmMed.toFixed(3).padStart(8)} ms | speedup=${speedup.toFixed(2)}x`
  );
  return { name, jsMed, wasmMed, speedup };
}

function withHotDisabled(fn) {
  const saved = globalThis.CSGHot;
  globalThis.CSGHot = null;
  try {
    return fn();
  } finally {
    globalThis.CSGHot = saved;
  }
}

// --- Workload 1: 2,000-line Myers diff (realistic ~6% edits scattered throughout) ---
const oldLines = [];
const newLines = [];
for (let i = 0; i < 2000; i++) {
  const base = `  const entry_${i} = computeValue(state, ${i}, "module_${i % 17}");`;
  oldLines.push(base);
  if (i % 33 === 0) {
    newLines.push(`  const entry_${i} = computeFastValue(state, ${i + 1}, "module_${i % 17}");`);
  } else if (i % 97 === 0) {
    newLines.push(base);
    newLines.push(`  // inserted trace line ${i}`);
  } else if (i % 131 === 0) {
    // deleted line
  } else {
    newLines.push(base);
  }
}

// --- Workload 2: 100 KB Markdown + fenced code blocks ---
const mdSection = [
  "## Section Heading",
  "",
  "This paragraph has **bold text**, *italic text*, ~~strikethrough~~, `inline_code()`, and a [safe link](https://example.com/docs).",
  "",
  "- Item one with **emphasis**",
  "- [x] Completed task item",
  "- [ ] Pending task item",
  "",
  "```c",
  "static uint32_t hash_block(const uint8_t *buf, uint32_t len) {",
  "    uint32_t h = 2166136261u;",
  "    for (uint32_t i = 0; i < len; ++i) {",
  "        h ^= buf[i];",
  "        h *= 16777619u;",
  "    }",
  "    return h;",
  "}",
  "```",
  "",
  "| Key | Value | Notes |",
  "| :--- | :---: | ---: |",
  "| alpha | 42 | ok |",
  "| beta | 99 | ready |",
  "",
  "> Quoted summary line with `x < y && y > z`.",
  ""
].join("\n");
let md100k = "";
while (md100k.length < 100 * 1024) md100k += mdSection + "\n";

function escHtmlJs(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function jsMarkdownBaseline(src) {
  const lines = src.split("\n");
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const ln = lines[i];
    const fence = ln.match(/^```([a-zA-Z0-9_+-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || "text";
      const code = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        code.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const hl = withHotDisabled(() => chatRenderer.highlightCode(lang, code.join("\n")));
      out.push(`<div class="csg-codeblock"><pre><code class="language-${escHtmlJs(lang)}">${hl}</code></pre></div>`);
      continue;
    }
    if (!ln.trim()) { i++; continue; }
    const h = ln.match(/^(#{1,6})\s+(.+)$/);
    if (h) { out.push(`<h${h[1].length}>${escHtmlJs(h[2])}</h${h[1].length}>`); i++; continue; }
    let html = escHtmlJs(ln)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/~~([^~]+)~~/g, "<del>$1</del>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, "<a href=\"$2\">$1</a>");
    out.push(`<p>${html}</p>`);
    i++;
  }
  return out.join("");
}

// --- Workload 3: 50 KB ANSI/VT100 terminal stream ---
const ansiChunk =
  "\x1b]0;build\x07\x1b[1;32m[PASS]\x1b[0m \x1b[36mCompiling\x1b[0m src/hot/csg_hot_diff.c " +
  "\x1b[2m(142 ms)\x1b[0m \x1b[33mwarn\x1b[0m \x1b[31merr\x1b[0m\x1b[2K\n";
let ansi50k = "";
while (ansi50k.length < 50 * 1024) ansi50k += ansiChunk;

// --- Workload 4: 2,000-item fuzzy search ---
const dirs = ["src/hot", "src/web", "src/ide", "src/net", "web/ui/chat", "web/ui/editor", "web/ui/terminal", "web/ui/shortcuts"];
const verbs = ["open", "render", "parse", "compute", "dispatch", "sync", "build", "toggle"];
const nouns = ["DiffEngine", "MarkdownBlock", "AnsiStream", "FuzzyMatcher", "TerminalPane", "PaletteItem", "ShortcutKey", "CodeBlock"];
const fuzzyItems = new Array(2000);
for (let i = 0; i < 2000; i++) {
  fuzzyItems[i] = `${dirs[i % dirs.length]}/${verbs[(i * 3) % verbs.length]}${nouns[(i * 7) % nouns.length]}_${i}.js`;
}
const fuzzyQuery = "rndDiff";

function jsFuzzyBatch(query, items) {
  const q = query.toLowerCase();
  const qlen = q.length;
  const out = [];
  for (let idx = 0; idx < items.length; idx++) {
    const s = items[idx];
    const sl = s.toLowerCase();
    let qi = 0;
    let score = 0;
    let prev = -1;
    let streak = 0;
    for (let ti = 0; ti < s.length && qi < qlen; ti++) {
      if (sl.charCodeAt(ti) !== q.charCodeAt(qi)) continue;
      score += 10;
      if (ti === 0) score += 16;
      else {
        const p = s[ti - 1];
        if (p === "/" || p === "_" || p === "-" || p === " " || p === ".") score += 14;
        else if (p >= "a" && p <= "z" && s[ti] >= "A" && s[ti] <= "Z") score += 12;
      }
      if (prev >= 0) {
        const gap = ti - prev - 1;
        if (gap === 0) { streak++; score += 10 + Math.min(8, streak * 2); }
        else { streak = 0; score -= Math.min(12, gap); }
      }
      prev = ti;
      qi++;
    }
    if (qi === qlen) {
      const sub = sl.indexOf(q);
      if (sub >= 0) { score += 18; if (sub === 0) score += 24; }
      score -= Math.floor(s.length / 16);
      out.push({ index: idx, score });
    }
  }
  out.sort((a, b) => (b.score - a.score) || (a.index - b.index));
  return out;
}

console.log(`Darkmatter hot-path benchmark (${ROUNDS} paired rotated rounds, wasm=${wasmBytes.byteLength}B)`);
console.log("-".repeat(78));
runPaired(
  "diff_2000_lines",
  () => withHotDisabled(() => diffEngine.diffArrays(oldLines, newLines)),
  () => hot.diffLines(oldLines, newLines)
);
runPaired(
  "markdown_100kb_code",
  () => jsMarkdownBaseline(md100k),
  () => hot.renderMarkdown(md100k)
);
runPaired(
  "ansi_50kb_stream",
  () => withHotDisabled(() => terminal.parseAnsiSegments(ansi50k)),
  () => hot.parseAnsiSegments(ansi50k)
);
runPaired(
  "fuzzy_2000_items",
  () => jsFuzzyBatch(fuzzyQuery, fuzzyItems),
  () => hot.fuzzyBatch(fuzzyQuery, fuzzyItems, { topK: 0 })
);
console.log("-".repeat(78));
