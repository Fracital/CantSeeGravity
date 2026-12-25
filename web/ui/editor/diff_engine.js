/*
 * CantSeeGravity Diff Engine & Lightweight Syntax Tokenizer (web/ui/editor/diff_engine.js).
 *
 * Grounded directly in parity/reverse/bundles/main.js:
 *   - Myers O(ND) diffArrays algorithm & tie-breaking: main.js @2028755 (jsdiff)
 *   - 4000-line / 2 MiB threshold + prefix/suffix trimming (hkb/ikb/jkb/kkb): main.js @3548400
 *   - diffComputationApi.getStringDiff & getDiffStats: main.js @3549423
 *   - Adjacent removed+added pairing into modified rows with intra-line token diff (sec/eec): main.js @5631200, @5625035
 *   - Collapsed context expansion (top=3, bottom=3, +10 step) (wec): main.js @5633900
 *   - TrajectoryFileDiff / GetTurnDiffResponse payload adapter: cortex_pb.TrajectoryFileDiff & main.js @3737621
 *
 * Zero external dependencies: no npm, no Monaco, no highlight.js, no bundler.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CsgDiffEngine = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MAX_DIFF_LINES = 4000;
  var MAX_DIFF_BYTES = 2097152; /* 2 MiB, verbatim from main.js @3548400 ikb */
  var DEFAULT_CONTEXT = 3;      /* verbatim from main.js @5634190 wec {top:3, bottom:3} */
  var EXPAND_STEP = 10;         /* verbatim from main.js @5634190 wec +10 */

  /* --- 1. Exact helpers from main.js @3548400 (hkb, ikb, jkb, kkb) --- */

  function exceedsThreshold(a, b, totalBytes) {
    if (a.length + b.length > MAX_DIFF_LINES) return true;
    if (totalBytes !== undefined) return totalBytes > MAX_DIFF_BYTES;
    var bytes = 0;
    for (var i = 0; i < a.length; i++) {
      bytes += a[i].length + (a[i].endsWith('\n') ? 0 : 1);
      if (bytes > MAX_DIFF_BYTES) return true;
    }
    for (var j = 0; j < b.length; j++) {
      bytes += b[j].length + (b[j].endsWith('\n') ? 0 : 1);
      if (bytes > MAX_DIFF_BYTES) return true;
    }
    return false;
  }

  function linesEqual(a, b, ignoreWhitespace) {
    if (ignoreWhitespace) {
      return a.replace(/\s+/g, '') === b.replace(/\s+/g, '');
    }
    return a === b;
  }

  function trimCommonEnds(a, b, ignoreWhitespace) {
    var d = 0;
    while (d < a.length && d < b.length && linesEqual(a[d], b[d], ignoreWhitespace)) {
      d++;
    }
    var f = a.length - 1;
    var g = b.length - 1;
    while (f >= d && g >= d && linesEqual(a[f], b[g], ignoreWhitespace)) {
      f--;
      g--;
    }
    return {
      prefix: b.slice(0, d),
      middleOrig: a.slice(d, f + 1),
      middleMod: b.slice(d, g + 1),
      suffix: b.slice(g + 1)
    };
  }

  function mergePrefixSuffix(prefix, middle, suffix) {
    var out = [];
    function pushUnchanged(lines) {
      if (lines.length === 0) return;
      var prev = out[out.length - 1];
      if (!prev || prev.added || prev.removed) {
        out.push({ value: lines, count: lines.length, added: false, removed: false });
      } else {
        var merged = prev.value.concat(lines);
        out[out.length - 1] = { value: merged, count: merged.length, added: false, removed: false };
      }
    }
    pushUnchanged(prefix);
    for (var i = 0; i < middle.length; i++) {
      var chunk = middle[i];
      if (chunk.added || chunk.removed) out.push(chunk);
      else pushUnchanged(chunk.value);
    }
    pushUnchanged(suffix);
    return out;
  }

  /* --- 2. Myers O(ND) diffArrays (matching jsdiff in main.js @2028755) --- */

  function diffArrays(oldArr, newArr, opts) {
    var ignoreWhitespace = !!(opts && opts.ignoreWhitespace);
    var oldLen = oldArr.length;
    var newLen = newArr.length;
    if (oldLen === 0 && newLen === 0) return [];
    if (oldLen === 0) return [{ value: newArr.slice(), count: newLen, added: true, removed: false }];
    if (newLen === 0) return [{ value: oldArr.slice(), count: oldLen, added: false, removed: true }];

    var maxEdit = oldLen + newLen;
    var bestPath = [{ newPos: -1, components: [] }];

    function pushComponent(components, added, removed) {
      var last = components[components.length - 1];
      if (last && last.added === added && last.removed === removed) {
        var copy = components.slice(0, components.length - 1);
        copy.push({ count: last.count + 1, added: added, removed: removed });
        return copy;
      }
      var next = components.slice();
      next.push({ count: 1, added: added, removed: removed });
      return next;
    }

    function extractCommon(basePath, diagonalPath) {
      var newPos = basePath.newPos;
      var oldPos = newPos - diagonalPath;
      var commonCount = 0;
      while (newPos + 1 < newLen && oldPos + 1 < oldLen &&
             linesEqual(oldArr[oldPos + 1], newArr[newPos + 1], ignoreWhitespace)) {
        newPos++;
        oldPos++;
        commonCount++;
      }
      if (commonCount > 0) {
        var comps = basePath.components.slice();
        comps.push({ count: commonCount, added: false, removed: false });
        basePath.components = comps;
      }
      basePath.newPos = newPos;
      return oldPos;
    }

    var oldPos = extractCommon(bestPath[0], 0);
    if (bestPath[0].newPos + 1 >= newLen && oldPos + 1 >= oldLen) {
      return buildChunks(bestPath[0].components, oldArr, newArr);
    }

    for (var editLen = 1; editLen <= maxEdit; editLen++) {
      for (var diag = -editLen; diag <= editLen; diag += 2) {
        var addPath = bestPath[diag - 1];
        var remPath = bestPath[diag + 1];
        var oldP = (remPath ? remPath.newPos : 0) - diag;
        if (addPath) bestPath[diag - 1] = undefined;

        var canAdd = addPath && addPath.newPos + 1 < newLen;
        var canRem = remPath && oldP >= 0 && oldP < oldLen;
        if (!canAdd && !canRem) {
          bestPath[diag] = undefined;
          continue;
        }

        /* Tie-breaking matching jsdiff: compare resulting newPos (addPath.newPos + 1 vs remPath.newPos);
         * on ties, choose addPath (which extends the prior removal path so deletions precede insertions). */
        var basePath;
        if (!canAdd || (canRem && addPath.newPos + 1 < remPath.newPos)) {
          basePath = {
            newPos: remPath.newPos,
            components: pushComponent(remPath.components, false, true)
          };
        } else {
          basePath = {
            newPos: addPath.newPos + 1,
            components: pushComponent(addPath.components, true, false)
          };
        }

        oldPos = extractCommon(basePath, diag);
        if (basePath.newPos + 1 >= newLen && oldPos + 1 >= oldLen) {
          return buildChunks(basePath.components, oldArr, newArr);
        }
        bestPath[diag] = basePath;
      }
    }
    return [
      { value: oldArr.slice(), count: oldLen, added: false, removed: true },
      { value: newArr.slice(), count: newLen, added: true, removed: false }
    ];
  }

  function buildChunks(components, oldArr, newArr) {
    var out = [];
    var oldIdx = 0;
    var newIdx = 0;
    for (var i = 0; i < components.length; i++) {
      var c = components[i];
      if (c.added) {
        var valAdd = newArr.slice(newIdx, newIdx + c.count);
        newIdx += c.count;
        out.push({ value: valAdd, count: c.count, added: true, removed: false });
      } else if (c.removed) {
        var valRem = oldArr.slice(oldIdx, oldIdx + c.count);
        oldIdx += c.count;
        out.push({ value: valRem, count: c.count, added: false, removed: true });
      } else {
        var valEq = newArr.slice(newIdx, newIdx + c.count);
        oldIdx += c.count;
        newIdx += c.count;
        out.push({ value: valEq, count: c.count, added: false, removed: false });
      }
    }
    return out;
  }

  /* --- 3. getStringDiff (matches main.js @3549423 diffComputationApi) --- */

  function computeStringDiff(originalContents, modifiedContents, opts) {
    var orig = originalContents == null ? '' : String(originalContents);
    var mod = modifiedContents == null ? '' : String(modifiedContents);
    var ignoreWhitespace = !!(opts && opts.ignoreWhitespace);

    if (orig === mod) {
      var same = orig.split('\n');
      return [{ value: same, count: same.length, added: false, removed: false }];
    }
    if (orig === '' || mod === '') {
      var isAdded = orig === '';
      var lines = (isAdded ? mod : orig).split('\n');
      if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
      return [{ value: lines, count: lines.length, added: isAdded, removed: !isAdded }];
    }

    var origLines = orig.split('\n');
    var modLines = mod.split('\n');
    if (exceedsThreshold(origLines, modLines, orig.length + mod.length)) {
      var trimmed = trimCommonEnds(origLines, modLines, ignoreWhitespace);
      if (trimmed.middleOrig.length === 0 && trimmed.middleMod.length === 0) {
        return mergePrefixSuffix(trimmed.prefix, [], trimmed.suffix);
      }
      var mid;
      if (exceedsThreshold(trimmed.middleOrig, trimmed.middleMod)) {
        mid = [];
        if (trimmed.middleOrig.length > 0) {
          mid.push({ value: trimmed.middleOrig, count: trimmed.middleOrig.length, added: false, removed: true });
        }
        if (trimmed.middleMod.length > 0) {
          mid.push({ value: trimmed.middleMod, count: trimmed.middleMod.length, added: true, removed: false });
        }
      } else {
        mid = diffArrays(trimmed.middleOrig, trimmed.middleMod, { ignoreWhitespace: ignoreWhitespace });
      }
      return mergePrefixSuffix(trimmed.prefix, mid, trimmed.suffix);
    }

    return diffArrays(origLines, modLines, { ignoreWhitespace: ignoreWhitespace });
  }

  function computeDiffStats(chunks) {
    var additions = 0;
    var deletions = 0;
    for (var i = 0; i < chunks.length; i++) {
      if (chunks[i].added) additions += chunks[i].count;
      else if (chunks[i].removed) deletions += chunks[i].count;
    }
    return { additions: additions, deletions: deletions };
  }

  /* --- 4. Lightweight Prism-compatible syntax tokenizer (zero deps, uses jetbox.css .token.*) --- */

  var KEYWORDS = {
    c: /\b(auto|break|case|char|const|continue|default|do|double|else|enum|extern|float|for|goto|if|inline|int|long|register|restrict|return|short|signed|sizeof|static|struct|switch|typedef|union|unsigned|void|volatile|while|bool|true|false|NULL|uint8_t|uint16_t|uint32_t|uint64_t|size_t)\b/,
    js: /\b(async|await|break|case|catch|class|const|continue|debugger|default|delete|do|else|export|extends|false|finally|for|function|if|import|in|instanceof|let|new|null|of|return|static|super|switch|this|throw|true|try|typeof|undefined|var|void|while|yield)\b/,
    ts: /\b(async|await|break|case|catch|class|const|continue|default|delete|do|else|enum|export|extends|false|finally|for|function|if|implements|import|in|interface|let|new|null|of|private|protected|public|readonly|return|static|super|switch|this|throw|true|try|type|typeof|undefined|var|void|while)\b/,
    css: /\b(important|from|to|and|not|only|screen|print|light-dark|color-mix|var|calc|rgb|rgba|hsl|oklab|srgb)\b/,
    json: /\b(true|false|null)\b/
  };

  function detectLanguage(uri) {
    var ext = String(uri || '').split('.').pop().toLowerCase();
    if (ext === 'c' || ext === 'h') return 'c';
    if (ext === 'js' || ext === 'mjs' || ext === 'cjs') return 'js';
    if (ext === 'ts' || ext === 'tsx') return 'ts';
    if (ext === 'css') return 'css';
    if (ext === 'json') return 'json';
    if (ext === 'html' || ext === 'htm') return 'html';
    return 'text';
  }

  function tokenizeLine(line, lang) {
    if (!line) return [{ type: '', text: '' }];
    var tokens = [];
    var kwRe = KEYWORDS[lang] || KEYWORDS.js;
    var rx = /(\/\/.*$|\/\*.*?\*\/|#(?:include|define|ifndef|ifdef|endif|pragma)\b|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?[uUlLfF]?\b|\b[A-Za-z_][A-Za-z0-9_]*(?=\s*\()|--[a-zA-Z0-9_-]+|\b[A-Za-z_][A-Za-z0-9_]*\b|[{}()\[\];,.:]|[+\-*/%=!<>&|^~?]+)/g;
    var last = 0;
    var m;
    while ((m = rx.exec(line)) !== null) {
      if (m.index > last) {
        tokens.push({ type: '', text: line.slice(last, m.index) });
      }
      var s = m[0];
      var cls = '';
      if (s.startsWith('//') || s.startsWith('/*')) cls = 'token comment';
      else if (s.startsWith('#')) cls = 'token keyword';
      else if (s[0] === '"' || s[0] === "'" || s[0] === '`') cls = 'token string';
      else if (/^(?:0x|\d)/.test(s)) cls = 'token number';
      else if (s.startsWith('--')) cls = 'token property';
      else if (kwRe.test(s)) cls = 'token keyword';
      else if (/^[A-Za-z_]/.test(s) && line.slice(rx.lastIndex).match(/^\s*\(/)) cls = 'token function';
      else if (/^[{}()\[\];,.:]$/.test(s)) cls = 'token punctuation';
      else if (/^[+\-*/%=!<>&|^~?]+$/.test(s)) cls = 'token operator';
      tokens.push({ type: cls, text: s });
      last = rx.lastIndex;
    }
    if (last < line.length) {
      tokens.push({ type: '', text: line.slice(last) });
    }
    return tokens;
  }

  /* --- 5. Intra-line word/token diff (matches main.js @5625035 eec & @5631200 sec) --- */

  function splitInlinePieces(str) {
    return str.match(/[A-Za-z0-9_]+|\s+|[^\sA-Za-z0-9_]/g) || [];
  }

  function computeIntraLineDiff(origLine, modLine) {
    var a = splitInlinePieces(origLine);
    var b = splitInlinePieces(modLine);
    if (a.length > 1000 || b.length > 1000) return null;
    var diff = diffArrays(a, b, { ignoreWhitespace: false });
    var matchedChars = 0;
    var totalChars = Math.max(1, origLine.length + modLine.length);
    for (var i = 0; i < diff.length; i++) {
      if (!diff[i].added && !diff[i].removed) {
        matchedChars += diff[i].value.join('').length * 2;
      }
    }
    /* Match ratio >= 0.4 threshold from main.js @5632050 */
    if (matchedChars / totalChars < 0.4) return null;
    return diff.map(function (c) {
      return { text: c.value.join(''), added: c.added, removed: c.removed };
    });
  }

  /* --- 6. Build structured diff blocks + collapsed context rows (main.js @5631200 & @5633900) --- */

  function buildDiffBlocks(chunks, renderSideBySide) {
    var blocks = [];
    var origLine = 1;
    var modLine = 1;

    for (var i = 0; i < chunks.length; i++) {
      var cur = chunks[i];
      var next = chunks[i + 1];
      var isPair = next && ((cur.removed && next.added) || (cur.added && next.removed));

      if (isPair) {
        var remLines = cur.removed ? cur.value : next.value;
        var addLines = cur.removed ? next.value : cur.value;
        var pairCount = Math.min(remLines.length, addLines.length);

        if (renderSideBySide || (remLines.length === 1 && addLines.length === 1)) {
          for (var p = 0; p < pairCount; p++) {
            var intra = computeIntraLineDiff(remLines[p], addLines[p]);
            blocks.push({
              type: 'modified',
              originalLine: remLines[p],
              modifiedLine: addLines[p],
              originalLineNumber: origLine++,
              modifiedLineNumber: modLine++,
              intraDiff: intra
            });
          }
          if (remLines.length > pairCount) {
            blocks.push({ type: 'removed', lines: remLines.slice(pairCount), startOriginalLine: origLine });
            origLine += remLines.length - pairCount;
          }
          if (addLines.length > pairCount) {
            blocks.push({ type: 'added', lines: addLines.slice(pairCount), startModifiedLine: modLine });
            modLine += addLines.length - pairCount;
          }
          i++;
          continue;
        }
      }

      if (cur.added) {
        blocks.push({ type: 'added', lines: cur.value, startModifiedLine: modLine });
        modLine += cur.value.length;
      } else if (cur.removed) {
        blocks.push({ type: 'removed', lines: cur.value, startOriginalLine: origLine });
        origLine += cur.value.length;
      } else {
        blocks.push({
          type: 'unchanged',
          lines: cur.value,
          startOriginalLine: origLine,
          startModifiedLine: modLine
        });
        origLine += cur.value.length;
        modLine += cur.value.length;
      }
    }
    return blocks;
  }

  function buildVisibleRows(blocks, expansionState, expandAll) {
    var rows = [];
    var exp = expansionState || {};

    for (var b = 0; b < blocks.length; b++) {
      var blk = blocks[b];
      if (blk.type === 'unchanged') {
        var total = blk.lines.length;
        var isFirst = b === 0;
        var isLast = b === blocks.length - 1;
        var st = exp[b] || {
          top: isFirst ? 0 : DEFAULT_CONTEXT,
          bottom: isLast ? 0 : DEFAULT_CONTEXT
        };
        if (expandAll || st.top + st.bottom >= total) {
          for (var k = 0; k < total; k++) {
            rows.push({
              type: 'context',
              diffType: 2,
              originalLineNumber: blk.startOriginalLine + k,
              modifiedLineNumber: blk.startModifiedLine + k,
              text: blk.lines[k]
            });
          }
        } else {
          for (var t = 0; t < st.top; t++) {
            rows.push({
              type: 'context',
              diffType: 2,
              originalLineNumber: blk.startOriginalLine + t,
              modifiedLineNumber: blk.startModifiedLine + t,
              text: blk.lines[t]
            });
          }
          var hidden = total - st.top - st.bottom;
          rows.push({
            type: 'expansion_banner',
            blockIndex: b,
            collapsedCount: hidden,
            totalLines: total,
            startOriginalLine: blk.startOriginalLine + st.top,
            startModifiedLine: blk.startModifiedLine + st.top
          });
          for (var u = total - st.bottom; u < total; u++) {
            rows.push({
              type: 'context',
              diffType: 2,
              originalLineNumber: blk.startOriginalLine + u,
              modifiedLineNumber: blk.startModifiedLine + u,
              text: blk.lines[u]
            });
          }
        }
      } else if (blk.type === 'removed') {
        for (var r = 0; r < blk.lines.length; r++) {
          rows.push({
            type: 'removed',
            diffType: 1,
            originalLineNumber: blk.startOriginalLine + r,
            modifiedLineNumber: undefined,
            text: blk.lines[r]
          });
        }
      } else if (blk.type === 'added') {
        for (var a = 0; a < blk.lines.length; a++) {
          rows.push({
            type: 'added',
            diffType: 0,
            originalLineNumber: undefined,
            modifiedLineNumber: blk.startModifiedLine + a,
            text: blk.lines[a]
          });
        }
      } else if (blk.type === 'modified') {
        rows.push({
          type: 'modified',
          diffType: 3,
          originalLineNumber: blk.originalLineNumber,
          modifiedLineNumber: blk.modifiedLineNumber,
          originalLine: blk.originalLine,
          modifiedLine: blk.modifiedLine,
          intraDiff: blk.intraDiff
        });
      }
    }
    return rows;
  }

  /* Line number gutter width matching Udc in main.js @5619750 */
  function computeLineNumberWidth(chunks) {
    if (!chunks || chunks.length === 0) return '3ch';
    var maxOrig = 1;
    var maxMod = 1;
    var g = 1;
    var h = 1;
    for (var i = 0; i < chunks.length; i++) {
      var c = chunks[i];
      if (c.added) {
        h += c.value.length;
        maxMod = Math.max(maxMod, h - 1);
      } else if (c.removed) {
        g += c.value.length;
        maxOrig = Math.max(maxOrig, g - 1);
      } else {
        g += c.value.length;
        h += c.value.length;
        maxOrig = Math.max(maxOrig, g - 1);
        maxMod = Math.max(maxMod, h - 1);
      }
    }
    return Math.max(2, String(maxOrig).length, String(maxMod).length) + 'ch';
  }

  /* Adapter for cortex_pb.TrajectoryFileDiff / GetTurnDiffResponse payload */
  function fromTurnDiffPayload(payload, opts) {
    var uri = payload.uri || payload.fileUri || 'untitled';
    var orig = payload.originalContent != null ? payload.originalContent : (payload.originalContents || '');
    var mod = payload.modifiedContent != null ? payload.modifiedContent : (payload.modifiedContents || '');
    var chunks = computeStringDiff(orig, mod, opts);
    var stats = computeDiffStats(chunks);
    var status = orig === '' ? 'A' : (mod === '' ? 'D' : 'M');
    return {
      uri: uri,
      language: payload.language || detectLanguage(uri),
      status: status,
      originalContent: orig,
      modifiedContent: mod,
      isArtifactFile: !!payload.isArtifactFile,
      isKnowledgeFile: !!payload.isKnowledgeFile,
      hasModelEdited: !!payload.hasModelEdited,
      isNoop: stats.additions === 0 && stats.deletions === 0,
      chunks: chunks,
      stats: stats,
      lineNumberWidth: computeLineNumberWidth(chunks)
    };
  }

  return {
    MAX_DIFF_LINES: MAX_DIFF_LINES,
    MAX_DIFF_BYTES: MAX_DIFF_BYTES,
    DEFAULT_CONTEXT: DEFAULT_CONTEXT,
    EXPAND_STEP: EXPAND_STEP,
    diffArrays: diffArrays,
    computeStringDiff: computeStringDiff,
    computeDiffStats: computeDiffStats,
    buildDiffBlocks: buildDiffBlocks,
    buildVisibleRows: buildVisibleRows,
    computeLineNumberWidth: computeLineNumberWidth,
    computeIntraLineDiff: computeIntraLineDiff,
    detectLanguage: detectLanguage,
    tokenizeLine: tokenizeLine,
    fromTurnDiffPayload: fromTurnDiffPayload
  };
}));
