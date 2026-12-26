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

const VCS_DOT_CLASSES = {
  M: "bg-amber-500",
  A: "bg-emerald-500",
  U: "bg-teal-400",
  D: "bg-rose-500"
};

function createGoogleSymbol(doc, name, className, sizePx = 16) {
  const icon = doc.createElement("span");
  icon.setAttribute("class", className ? `google-symbols ${className}` : "google-symbols");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute(
    "style",
    `display:flex;align-items:center;justify-content:center;font-size:${sizePx}px;user-select:none`
  );
  icon.textContent = name;
  return icon;
}

function basenameOf(filePath) {
  const clean = String(filePath || "").replace(/^(?:a|b)\//, "");
  const idx = clean.lastIndexOf("/");
  return idx >= 0 ? clean.slice(idx + 1) : clean;
}

function dirnameOf(filePath) {
  const clean = String(filePath || "").replace(/^(?:a|b)\//, "");
  const idx = clean.lastIndexOf("/");
  return idx > 0 ? clean.slice(0, idx) : "";
}

export function renderFileTreeInto(doc, container, entries, onSelectFile) {
  if (!doc || !container) return 0;
  const tree = doc.createElement("div");
  tree.setAttribute("role", "tree");
  tree.setAttribute("tabindex", "-1");
  tree.setAttribute("class", "overflow-y-auto outline-none flex-1 w-full group/tree");

  let count = 0;
  for (const entry of entries || []) {
    const isDir = entry.kind === "dir" || entry.fileType === 2;
    const isSelected = Boolean(entry.isSelected);
    const isExpanded = Boolean(entry.isExpanded);
    const depth = Number.isFinite(entry.depth) ? Math.max(0, entry.depth) : 0;
    const labelText = entry.name ?? basenameOf(entry.path || entry.uri || "");

    const item = doc.createElement("div");
    item.setAttribute("role", "treeitem");
    if (isDir) {
      item.setAttribute("aria-expanded", String(isExpanded));
    }
    item.setAttribute("aria-selected", String(isSelected));
    item.setAttribute(
      "class",
      [
        "flex items-stretch group cursor-pointer select-none min-w-0 w-full rounded-md transition-colors",
        isSelected
          ? "bg-secondary text-foreground opacity-100"
          : "text-muted-foreground hover:text-secondary-foreground hover:bg-secondary"
      ].join(" ")
    );

    for (let i = 0; i < depth; i += 1) {
      const indent = doc.createElement("div");
      indent.setAttribute(
        "class",
        "w-2.5 shrink-0 border-r border-border opacity-0 group-hover/tree:opacity-100 transition-opacity"
      );
      item.appendChild(indent);
    }

    const inner = doc.createElement("div");
    inner.setAttribute("class", "flex items-center gap-1.5 py-1 pl-2 pr-2 flex-grow min-w-0");

    const iconSlot = doc.createElement("div");
    iconSlot.setAttribute("data-testid", "file-tree-node-icon");
    iconSlot.setAttribute("class", "shrink-0 h-4 w-4 flex items-center justify-center");
    iconSlot.appendChild(createGoogleSymbol(doc, isDir ? "folder" : "description", "stroke-1", 16));
    inner.appendChild(iconSlot);

    const label = doc.createElement("div");
    label.setAttribute("class", "whitespace-nowrap truncate flex-grow min-w-0");
    label.textContent = labelText;
    inner.appendChild(label);

    if (entry.vcsStatus && entry.vcsStatus.code) {
      const dot = doc.createElement("span");
      dot.setAttribute("data-testid", "file-tree-vcs-dot");
      dot.setAttribute("data-vcs-status", entry.vcsStatus.code);
      if (entry.vcsStatus.title) {
        dot.setAttribute("title", entry.vcsStatus.title);
        dot.setAttribute("aria-label", entry.vcsStatus.title);
      }
      const colorCls = VCS_DOT_CLASSES[entry.vcsStatus.code] || "";
      dot.setAttribute("class", colorCls ? `h-2 w-2 shrink-0 rounded-full ${colorCls}` : "h-2 w-2 shrink-0 rounded-full");
      inner.appendChild(dot);
    }

    item.appendChild(inner);
    item.addEventListener("click", (ev) => {
      ev?.stopPropagation?.();
      if (isDir) {
        const nextExpanded = item.getAttribute("aria-expanded") !== "true";
        item.setAttribute("aria-expanded", String(nextExpanded));
      }
      if (typeof onSelectFile === "function") onSelectFile(entry);
    });

    tree.appendChild(item);
    count += 1;
  }

  container.appendChild(tree);
  return count;
}

function buildExpansionBanner(doc, collapsedCount) {
  const banner = doc.createElement("div");
  banner.setAttribute("class", "relative py-0.5 flex items-center justify-center select-none bg-muted/20");

  const rule = doc.createElement("div");
  rule.setAttribute("class", "absolute inset-x-0 border-t-2");
  banner.appendChild(rule);

  const controls = doc.createElement("div");
  controls.setAttribute("class", "relative flex items-center gap-1 text-sm font-medium font-sans text-secondary-foreground");

  const expandAllBtn = doc.createElement("button");
  expandAllBtn.setAttribute("type", "button");
  expandAllBtn.setAttribute(
    "class",
    "group relative border rounded-md bg-muted hover:bg-secondary hover:text-foreground p-0 overflow-hidden transition-all px-2 py-0.5"
  );
  expandAllBtn.textContent = `Expand ${collapsedCount} lines`;
  controls.appendChild(expandAllBtn);

  if (collapsedCount >= 10) {
    const stepWrap = doc.createElement("div");
    stepWrap.setAttribute("class", "flex flex-col gap-0.5");

    const topBtn = doc.createElement("button");
    topBtn.setAttribute("type", "button");
    topBtn.setAttribute(
      "class",
      "group relative border rounded-t-md bg-muted hover:bg-secondary hover:text-foreground p-0 overflow-hidden transition-all px-1 py-0.5"
    );
    topBtn.textContent = "+10";

    const bottomBtn = doc.createElement("button");
    bottomBtn.setAttribute("type", "button");
    bottomBtn.setAttribute(
      "class",
      "group relative border rounded-b-md bg-muted hover:bg-secondary hover:text-foreground p-0 overflow-hidden transition-all px-1 py-0.5"
    );
    bottomBtn.textContent = "+10";

    stepWrap.appendChild(topBtn);
    stepWrap.appendChild(bottomBtn);
    controls.appendChild(stepWrap);
  }

  banner.appendChild(controls);
  return banner;
}

export function renderDiffReviewInto(doc, container, parsedFiles) {
  if (!doc || !container) return { files: 0, hunks: 0, lines: 0 };
  const files = parsedFiles || [];
  let maxLineNum = 1;
  for (const file of files) {
    for (const hunk of file.hunks || []) {
      maxLineNum = Math.max(
        maxLineNum,
        (hunk.oldStart || 0) + (hunk.oldCount || 0),
        (hunk.newStart || 0) + (hunk.newCount || 0)
      );
    }
  }
  const lineNumberWidth = `${String(maxLineNum).length}ch`;

  const outer = doc.createElement("div");
  outer.setAttribute("class", "w-full pb-[calc(0.5rem+var(--aux-pane-floating-composer-clearance,0px))] relative");
  const listWrap = doc.createElement("div");
  listWrap.setAttribute("class", "w-full relative select-text");

  let totalHunks = 0;
  let totalLines = 0;

  for (const file of files) {
    const fileUri = file.newPath || file.oldPath || "";
    const groupKey = String(file.groupKey ?? "unspecified");

    const fileGroup = doc.createElement("div");
    fileGroup.setAttribute("data-file-uri", fileUri);
    fileGroup.setAttribute("data-group-key", groupKey);

    const stickyWrap = doc.createElement("div");
    stickyWrap.setAttribute("class", "bg-background sticky top-0 z-20 w-full");

    const headerRow = doc.createElement("div");
    headerRow.setAttribute(
      "class",
      "flex cursor-pointer select-none items-center justify-between p-0.5 pr-1.5 hover:bg-muted transition-colors bg-background border-b"
    );

    const titleWrap = doc.createElement("div");
    titleWrap.setAttribute("class", "overflow-hidden w-full");

    const fileTitle = doc.createElement("div");
    fileTitle.setAttribute("data-file-uri", fileUri);
    fileTitle.setAttribute("class", "flex w-full items-center justify-between gap-1.5 px-2 py-1 min-w-0");
    fileTitle.appendChild(createGoogleSymbol(doc, "description", "stroke-1", 16));

    const nameSpan = doc.createElement("span");
    nameSpan.setAttribute("data-testid", "file-title-name");
    nameSpan.setAttribute("class", "truncate min-w-0 text-secondary-foreground !text-foreground");
    nameSpan.textContent = basenameOf(fileUri);
    fileTitle.appendChild(nameSpan);

    const pathWrap = doc.createElement("div");
    pathWrap.setAttribute("class", "overflow-hidden whitespace-nowrap max-w-full min-w-0 text-sm text-muted-foreground flex-1");
    pathWrap.setAttribute("style", "direction:rtl;text-align:left;text-overflow:ellipsis");
    const pathSpan = doc.createElement("span");
    pathSpan.setAttribute("style", "direction:ltr;unicode-bidi:embed");
    pathSpan.textContent = dirnameOf(fileUri);
    pathWrap.appendChild(pathSpan);
    fileTitle.appendChild(pathWrap);

    const statsWrap = doc.createElement("div");
    statsWrap.setAttribute("class", "flex items-center gap-1 text-sm font-medium shrink-0");
    const addSpan = doc.createElement("span");
    addSpan.setAttribute("class", "text-green-500");
    addSpan.textContent = `+${file.added ?? 0}`;
    const delSpan = doc.createElement("span");
    delSpan.setAttribute("class", "text-red-500");
    delSpan.textContent = `-${file.removed ?? 0}`;
    statsWrap.appendChild(addSpan);
    statsWrap.appendChild(delSpan);
    fileTitle.appendChild(statsWrap);

    titleWrap.appendChild(fileTitle);
    headerRow.appendChild(titleWrap);

    const toggleBtn = doc.createElement("button");
    toggleBtn.setAttribute("type", "button");
    toggleBtn.setAttribute("data-testid", "file-diff-accordion-toggle");
    toggleBtn.setAttribute("aria-label", "Toggle file diff");
    toggleBtn.setAttribute("aria-expanded", "true");
    toggleBtn.setAttribute(
      "class",
      "flex items-center justify-center shrink-0 p-1.5 text-secondary-foreground hover:text-foreground"
    );
    const chevron = createGoogleSymbol(
      doc,
      "chevron_right",
      "w-4 h-4 origin-center transition-all duration-100 ease-in-out rotate-90",
      16
    );
    toggleBtn.appendChild(chevron);
    headerRow.appendChild(toggleBtn);
    stickyWrap.appendChild(headerRow);
    fileGroup.appendChild(stickyWrap);

    const diffBody = doc.createElement("div");
    diffBody.setAttribute("class", "w-full");

    let isOpen = true;
    const toggleAccordion = () => {
      isOpen = !isOpen;
      toggleBtn.setAttribute("aria-expanded", String(isOpen));
      chevron.setAttribute(
        "class",
        isOpen
          ? "google-symbols w-4 h-4 origin-center transition-all duration-100 ease-in-out rotate-90"
          : "google-symbols w-4 h-4 origin-center transition-all duration-100 ease-in-out"
      );
      diffBody.setAttribute("style", isOpen ? "" : "display:none");
    };
    headerRow.addEventListener("click", () => {
      toggleAccordion();
    });

    const hunks = file.hunks || [];
    let prevEndModLine = 1;
    for (let hIdx = 0; hIdx < hunks.length; hIdx += 1) {
      const hunk = hunks[hIdx];
      totalHunks += 1;

      const hunkStartMod = hunk.newStart || 1;
      const collapsedCount = hunkStartMod - prevEndModLine;
      if (collapsedCount > 0) {
        diffBody.appendChild(buildExpansionBanner(doc, collapsedCount));
      }

      let origLine = hunk.oldStart || 1;
      let modLine = hunk.newStart || 1;

      for (const line of hunk.lines || []) {
        totalLines += 1;
        const isAdd = line.kind === "add";
        const isDel = line.kind === "del";
        const diffType = isAdd ? 0 : isDel ? 1 : 2;
        const side = isDel ? "original" : "modified";
        const currentOrig = isAdd ? undefined : origLine;
        const currentMod = isDel ? undefined : modLine;
        const lineNum = currentMod ?? currentOrig ?? 1;

        if (!isAdd) origLine += 1;
        if (!isDel) modLine += 1;

        const rowWrap = doc.createElement("div");
        rowWrap.setAttribute("class", "w-full bg-background font-mono text-sm");

        const codeLine = doc.createElement("div");
        codeLine.setAttribute("class", "code-line group flex flex-nowrap select-contain");
        codeLine.setAttribute("style", "min-height:1.2rem");
        codeLine.setAttribute("data-file-uri", fileUri);
        codeLine.setAttribute("data-diff-type", String(diffType));
        codeLine.setAttribute("data-side", side);
        if (currentOrig !== undefined) {
          codeLine.setAttribute("data-current-original-line", String(currentOrig));
        }
        if (currentMod !== undefined) {
          codeLine.setAttribute("data-current-modified-line", String(currentMod));
        }
        codeLine.setAttribute("data-line-start", String(lineNum));
        codeLine.setAttribute("data-line-end", String(lineNum));

        const gutter = doc.createElement("span");
        gutter.setAttribute("data-testid", "code-gutter-diff");
        const gutterSide = isAdd ? "modified" : isDel ? "original" : "";
        if (gutterSide) {
          gutter.setAttribute("data-gutter-side", gutterSide);
        }
        gutter.setAttribute(
          "class",
          "text-editorLineNumber-foreground relative inline-flex justify-end box-content pl-1 pr-[9px] flex-shrink-0 select-none"
        );
        gutter.setAttribute("style", `width:${lineNumberWidth}`);

        const gutterNum = doc.createElement("span");
        gutterNum.setAttribute("class", "text-right");
        gutterNum.textContent = String(lineNum);
        gutter.appendChild(gutterNum);

        if (gutterSide) {
          const strip = doc.createElement("span");
          strip.setAttribute("data-testid", "diff-gutter-strip");
          strip.setAttribute("aria-hidden", "true");
          strip.setAttribute(
            "class",
            `pointer-events-none absolute right-0 top-[-0.5px] bottom-[-0.5px] w-[3px] forced-colors:[forced-color-adjust:none] ${
              gutterSide === "original" ? "bg-rose-500" : "bg-emerald-500"
            }`
          );
          gutter.appendChild(strip);
        }
        codeLine.appendChild(gutter);

        const contentCell = doc.createElement("div");
        const bgClass = isAdd
          ? "bg-diffEditor-insertedLineBackground bg-gradient-to-r from-diffEditor-insertedTextBackground to-diffEditor-insertedTextBackground"
          : isDel
            ? "bg-diffEditor-removedLineBackground bg-gradient-to-r from-diffEditor-removedTextBackground to-diffEditor-removedTextBackground"
            : "";
        contentCell.setAttribute(
          "class",
          bgClass
            ? `relative flex-1 pl-1.5 pr-8 whitespace-pre-wrap ${bgClass}`
            : "relative flex-1 pl-1.5 pr-8 whitespace-pre-wrap"
        );
        contentCell.setAttribute("style", "word-break:break-word");

        const lineContent = doc.createElement("div");
        lineContent.setAttribute("class", "line-content group/line overflow-y-clip");
        lineContent.setAttribute("style", "min-height:1.2rem");
        const textSpan = doc.createElement("span");
        textSpan.textContent = line.text;
        lineContent.appendChild(textSpan);
        contentCell.appendChild(lineContent);

        codeLine.appendChild(contentCell);
        rowWrap.appendChild(codeLine);
        diffBody.appendChild(rowWrap);
      }

      prevEndModLine = modLine;
    }

    fileGroup.appendChild(diffBody);
    listWrap.appendChild(fileGroup);
  }

  outer.appendChild(listWrap);
  container.appendChild(outer);
  return { files: files.length, hunks: totalHunks, lines: totalLines };
}
