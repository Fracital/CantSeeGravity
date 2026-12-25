/*
 * Live review + file-tree proof for sidebar-port (#1246 item 4).
 * Walks real files on disk, opens a real repo file, runs a real git unified diff
 * between two real commits on a real file in this repo, and verifies DOM rendering
 * and click dispatch.
 */

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import {
  parseUnifiedDiff,
  renderFileTreeInto,
  renderDiffReviewInto
} from "./sidebar_files_review.mjs";

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../../../..");

function walkRealTree(relRoot) {
  const absRoot = path.join(REPO, relRoot);
  const out = [];
  function walk(dir) {
    for (const dirent of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const abs = path.join(dir, dirent.name);
      const rel = path.relative(REPO, abs).split(path.sep).join("/");
      if (dirent.isDirectory()) {
        out.push({ path: rel, kind: "dir", bytes: 0 });
        walk(abs);
      } else {
        const st = fs.statSync(abs);
        out.push({ path: rel, kind: "file", bytes: st.size });
      }
    }
  }
  walk(absRoot);
  return out;
}

function makeMiniDoc() {
  class El {
    constructor(tag) {
      this.tagName = tag.toUpperCase();
      this.attrs = new Map();
      this.children = [];
      this.listeners = new Map();
      this.textContent = "";
    }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.get(k) ?? null; }
    appendChild(c) { this.children.push(c); return c; }
    addEventListener(ev, fn) {
      if (!this.listeners.has(ev)) this.listeners.set(ev, []);
      this.listeners.get(ev).push(fn);
    }
    click() {
      for (const fn of this.listeners.get("click") || []) fn({});
    }
  }
  return {
    createElement(tag) { return new El(tag); }
  };
}

/* 1. Real file tree on disk */
const entries = [
  ...walkRealTree("src/uikit/ports/sidebar-port"),
  ...walkRealTree("web/ui/ports/sidebar-port")
];
if (entries.length < 9) {
  throw new Error(`Expected >= 9 real files on disk, got ${entries.length}`);
}

const doc = makeMiniDoc();
const treeHost = doc.createElement("div");
let openedFile = null;
const renderedRows = renderFileTreeInto(doc, treeHost, entries, (entry) => {
  const text = fs.readFileSync(path.join(REPO, entry.path), "utf8");
  openedFile = {
    path: entry.path,
    bytes: Buffer.byteLength(text, "utf8"),
    lines: text.split(/\r?\n/).length
  };
});

/* Click a real file row in the tree (csg_sidebar_port.h) */
const targetRow = treeHost.children.find(
  (el) => el.getAttribute("data-file-path") === "src/uikit/ports/sidebar-port/csg_sidebar_port.h"
);
if (!targetRow) throw new Error("csg_sidebar_port.h not found in real file tree");
targetRow.click();
if (!openedFile || openedFile.lines < 150) {
  throw new Error(`Failed to open real file: ${JSON.stringify(openedFile)}`);
}

/* 2. Real unified diff of two real commits on src/uikit/ports/sidebar-port/csg_sidebar_port.c */
const diffText = execFileSync(
  "git",
  ["diff", "78a1eb6", "fdca4bd", "--", "src/uikit/ports/sidebar-port/csg_sidebar_port.c"],
  { cwd: REPO, encoding: "utf8" }
);
const parsed = parseUnifiedDiff(diffText);
if (parsed.length !== 1 || parsed[0].hunks.length < 1) {
  throw new Error(`Expected real unified diff hunks, got ${JSON.stringify(parsed)}`);
}

const diffHost = doc.createElement("div");
const diffStats = renderDiffReviewInto(doc, diffHost, parsed);
const f0 = parsed[0];
const hunkHeaders = f0.hunks.map((h) => h.header).join(" | ");

console.log(
  `SIDEBAR_REVIEW_FILES_PASS tree_entries=${renderedRows} ` +
  `opened_file=${openedFile.path} opened_lines=${openedFile.lines} opened_bytes=${openedFile.bytes} ` +
  `diff_file=${f0.newPath} diff_hunks=${diffStats.hunks} diff_lines=${diffStats.lines} ` +
  `added=${f0.added} removed=${f0.removed} headers="${hunkHeaders}"`
);
