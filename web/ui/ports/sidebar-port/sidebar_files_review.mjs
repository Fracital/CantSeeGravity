/*
 * Real file-tree and unified-diff review helper for sidebar-port.
 * Consumes real files from disk or a real HTTP/IPC file provider (never fake trees).
 * Plain ASCII, zero external dependencies, zero idle timers.
 */

export function parseUnifiedDiff(diffText) {
  const lines = String(diffText || "").split(/\r?\n/);
  const files = [];
  let curFile = null;
  let curHunk = null;

  for (const line of lines) {
    if (line.startsWith("diff --git ")) {
      curFile = { header: line, oldPath: "", newPath: "", hunks: [], added: 0, removed: 0 };
      files.push(curFile);
      curHunk = null;
      continue;
    }
    if (!curFile) continue;
    if (line.startsWith("--- ")) {
      curFile.oldPath = line.slice(4).trim();
    } else if (line.startsWith("+++ ")) {
      curFile.newPath = line.slice(4).trim();
    } else if (line.startsWith("@@ ")) {
      const m = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@(.*)$/);
      curHunk = {
        header: line,
        oldStart: m ? Number(m[1]) : 0,
        oldCount: m ? Number(m[2] ?? 1) : 0,
        newStart: m ? Number(m[3]) : 0,
        newCount: m ? Number(m[4] ?? 1) : 0,
        context: m ? m[5].trim() : "",
        lines: []
      };
      curFile.hunks.push(curHunk);
    } else if (curHunk) {
      if (line.startsWith("+")) {
        curFile.added += 1;
        curHunk.lines.push({ kind: "add", text: line.slice(1) });
      } else if (line.startsWith("-")) {
        curFile.removed += 1;
        curHunk.lines.push({ kind: "del", text: line.slice(1) });
      } else if (line.startsWith(" ")) {
        curHunk.lines.push({ kind: "ctx", text: line.slice(1) });
      }
    }
  }
  return files;
}

export function renderFileTreeInto(doc, container, entries, onSelectFile) {
  if (!doc || !container) return 0;
  let count = 0;
  for (const entry of entries) {
    const row = doc.createElement("button");
    row.setAttribute("type", "button");
    row.setAttribute("data-sbp-role", "sidebar-file-row");
    row.setAttribute("data-file-path", entry.path);
    row.setAttribute("data-file-kind", entry.kind);
    row.textContent = `${entry.kind === "dir" ? "[dir] " : ""}${entry.path}`;
    row.addEventListener("click", () => {
      if (typeof onSelectFile === "function") onSelectFile(entry);
    });
    container.appendChild(row);
    count += 1;
  }
  return count;
}

export function renderDiffReviewInto(doc, container, parsedFiles) {
  if (!doc || !container) return { files: 0, hunks: 0, lines: 0 };
  let totalHunks = 0;
  let totalLines = 0;
  for (const file of parsedFiles) {
    const section = doc.createElement("section");
    section.setAttribute("data-sbp-role", "review-diff-file");
    section.setAttribute("data-file-path", file.newPath || file.oldPath);
    const title = doc.createElement("h3");
    title.textContent = `${file.newPath || file.oldPath} (+${file.added}/-${file.removed})`;
    section.appendChild(title);
    for (const hunk of file.hunks) {
      totalHunks += 1;
      const pre = doc.createElement("pre");
      pre.setAttribute("data-sbp-role", "review-diff-hunk");
      pre.setAttribute("data-hunk-header", hunk.header);
      pre.textContent =
        hunk.header +
        "\n" +
        hunk.lines.map((l) => (l.kind === "add" ? "+" : l.kind === "del" ? "-" : " ") + l.text).join("\n");
      totalLines += hunk.lines.length;
      section.appendChild(pre);
    }
    container.appendChild(section);
  }
  return { files: parsedFiles.length, hunks: totalHunks, lines: totalLines };
}
