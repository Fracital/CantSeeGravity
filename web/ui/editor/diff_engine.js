/*
 * CantSeeGravity Diff Engine & Lightweight Syntax Tokenizer (web/ui/editor/diff_engine.js).
 *
 * Grounded directly in parity/reverse/bundles/main.js:
 *   - Myers O(ND) diffArrays algorithm & tie-breaking (Ge.prototype.diff / Od): main.js @2014723, @2024532
 *   - 4000-line / 2 MiB threshold + prefix/suffix trimming (hkb/ikb/jkb/kkb): main.js @3548400
 *   - diffComputationApi.getStringDiff & getDiffStats: main.js @3549423
 *   - Intra-line token diff ($cc/Zcc/adc/VP) & multi-line matching (hdc/jdc): main.js @5575500..@5586500
 *   - Diff blocks (sec) & visible rows (kdc) & line number width (Udc): main.js @5631200, @5586569, @5619750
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
  var DEFAULT_CONTEXT = 3;      /* verbatim from main.js @5586569 kdc {top:3, bottom:3} */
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

  /* --- 2. Myers O(ND) diffArrays (matching jsdiff Ge.prototype.diff / Od in main.js @2014723, @2024532) --- */

  function diffArrays(oldArr, newArr, opts) {
    var ignoreWhitespace = !!(opts && opts.ignoreWhitespace);
    var oldLen = oldArr.length;
    var newLen = newArr.length;
    if (oldLen === 0 && newLen === 0) return [];
    if (oldLen === 0) return [{ value: newArr.slice(), count: newLen, added: true, removed: false }];
    if (newLen === 0) return [{ value: oldArr.slice(), count: oldLen, added: false, removed: true }];

    var hot = typeof globalThis !== 'undefined' ? globalThis.CSGHot : null;
    if (hot && typeof hot.diffLines === 'function' && hot.isReady()) {
      var hotChunks = hot.diffLines(oldArr, newArr, { ignoreWhitespace: ignoreWhitespace });
      if (hotChunks !== null) return hotChunks;
    }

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

        /* Tie-breaking matching jsdiff Ge.prototype.diff (main.js @2024532):
         * !canAdd || (canRem && addPath.newPos < remPath.newPos). */
        var basePath;
        if (!canAdd || (canRem && addPath.newPos < remPath.newPos)) {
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
        /* Match Od in main.js @2014723: swap adjacent added+removed so removed precedes added. */
        if (out.length >= 2 && out[out.length - 2].added) {
          var tmp = out[out.length - 2];
          out[out.length - 2] = out[out.length - 1];
          out[out.length - 1] = tmp;
        }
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
    var hot = typeof globalThis !== 'undefined' ? globalThis.CSGHot : null;
    if (hot && typeof hot.tokenizeLine === 'function' && hot.isReady()) {
      var hotToks = hot.tokenizeLine(line, lang || 'text');
      if (hotToks !== null) return hotToks;
    }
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

  /* --- 5. Intra-line Prism token diff & similarity (matches main.js @5572500..@5586500) --- */

  var Bcc = null;
  var Ccc = null;
  var Dcc = false;
  var Mcc = new Int32Array(0);
  var RP = new Map();
  var Ncc = /[^\S\r\n]+|[\r\n]|[()[\]{}'"]|[A-Za-z0-9_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02C6\u02C8-\u02D7\u02DE-\u02FF\u1E00-\u1EFF]+|[^\s()[\]{}'"A-Za-z0-9_\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u02C6\u02C8-\u02D7\u02DE-\u02FF\u1E00-\u1EFF]+/gu;
  var bdc = /[A-Z]?[a-z0-9]+|[A-Z0-9]+(?![a-z])|[^\sA-Za-z0-9]/gu;

  function Ecc(a) { return a >= 55296 && a <= 56319; }
  function Fcc(a) { return a >= 56320 && a <= 57343; }
  function Gcc(a) {
    for (var b = 0; b < a.length; b++) {
      var c = a.charCodeAt(b);
      if (c >= 55296 && c <= 57343) return true;
    }
    return false;
  }
  function Hcc(a) {
    var b = [];
    for (var c = 0; c < a.length; c++) {
      if (Ecc(a.charCodeAt(c)) && c + 1 < a.length && Fcc(a.charCodeAt(c + 1))) {
        b.push(a.slice(c, c + 2));
        c++;
      } else {
        b.push(a[c]);
      }
    }
    return b;
  }
  function Icc(a) {
    var b = [];
    var c = '';
    var d = '';
    function flush() {
      if (c.length > 0) { b.push({ value: c, removed: true, added: false }); c = ''; }
      if (d.length > 0) { b.push({ value: d, removed: false, added: true }); d = ''; }
    }
    for (var g = 0; g < a.length; g++) {
      var h = a[g];
      if (h.value) {
        if (h.removed) c += h.value;
        else if (h.added) d += h.value;
        else {
          flush();
          var k = b[b.length - 1];
          if (!k || k.added || k.removed) b.push({ value: h.value, removed: false, added: false });
          else k.value += h.value;
        }
      }
    }
    flush();
    return b;
  }
  function Jcc(a, b, c, d) {
    c = Math.floor(c);
    if (c < 0 || Math.abs(a - b) > c) return undefined;
    var f = 0;
    while (f < a && f < b && d(f, f)) f++;
    if (f === a && f === b) return f > 0 ? [{ type: 0, start: 0, count: f }] : [];
    var g = Math.min(c, a + b);
    if (g === 0) return undefined;
    var h = g + 1;
    var useScratch = g <= 256 && !Dcc;
    var k, l;
    if (useScratch) {
      if (Bcc === null || Ccc === null) {
        Bcc = new Int32Array(515);
        Ccc = new Int32Array(33153);
      }
      k = Bcc;
      l = Ccc;
      Dcc = true;
    } else {
      k = new Int32Array(2 * g + 3);
      l = new Int32Array((g + 1) * (g + 2) / 2);
    }
    try {
      k[h] = f;
      l[0] = f;
      f = -1;
      for (var r = 1; r <= g; r++) {
        var t = (r * (r + 1)) >> 1;
        var u = 0;
        for (var v = -r; v <= r; v += 2, u++) {
          var m = v !== -r ? k[h + v - 1] : -1;
          var n = v !== r ? k[h + v + 1] : -1;
          var p = m >= 0 && m < a;
          var x = n >= 0 && n - (v + 1) < b;
          var q = (p || x) ? ((!p || (x && m < n)) ? n : m + 1) : -1;
          if (q >= 0) {
            p = q - v;
            while (q < a && p < b && d(q, p)) { q++; p++; }
            k[h + v] = q;
            l[t + u] = q;
            if (q === a && p === b) { f = r; break; }
          } else {
            k[h + v] = -1;
            l[t + u] = -1;
          }
        }
        if (f >= 0) break;
      }
      if (f < 0) return undefined;
      var ops = [];
      m = a;
      n = b;
      for (; f >= 1; f--) {
        q = m - n;
        g = (q + f) >> 1;
        h = ((f - 1) * f) >> 1;
        var r2 = g > 0 ? l[h + g - 1] : -1;
        var t2 = g < f ? l[h + g] : -1;
        var canR = t2 >= 0 && t2 - (q + 1) < b;
        var u2, v2, x2, y2;
        if (!(r2 >= 0 && r2 < a) || (canR && r2 < t2)) {
          u2 = t2; v2 = u2 - (q + 1); x2 = u2; y2 = true;
        } else {
          u2 = r2; v2 = u2 - (q - 1); x2 = u2 + 1; y2 = false;
        }
        q = m - x2;
        if (q > 0) ops.push({ type: 0, start: x2, count: q });
        if (y2) ops.push({ type: 2, start: v2, count: 1 });
        else ops.push({ type: 1, start: u2, count: 1 });
        m = u2;
        n = v2;
      }
      if (m > 0) ops.push({ type: 0, start: 0, count: m });
      ops.reverse();
      return ops;
    } finally {
      if (useScratch) Dcc = false;
    }
  }
  function Kcc(a, b, c) {
    var d = Math.floor(c);
    if (d < 0) return undefined;
    var f = 0;
    var alen = a.length;
    var g = b.length;
    var h = alen < g ? alen : g;
    while (f < h && a[f] === b[f]) f++;
    var hi = alen - 1;
    var k = g - 1;
    while (hi >= f && k >= f && a[hi] === b[k]) { hi--; k--; }
    var l = hi - f + 1;
    var m = k - f + 1;
    if (l === 0 && m === 0) {
      var joined = a.join('');
      return joined.length > 0 ? [{ value: joined, added: false, removed: false }] : [];
    }
    var out = [];
    if (f > 0) out.push({ value: a.slice(0, f).join(''), added: false, removed: false });
    if (l === 0) {
      if (m > d) return undefined;
      out.push({ value: b.slice(f, k + 1).join(''), added: true, removed: false });
    } else if (m === 0) {
      if (l > d) return undefined;
      out.push({ value: a.slice(f, hi + 1).join(''), added: false, removed: true });
    } else if (l === 1 && m === 1) {
      if (d < 2) return undefined;
      out.push({ value: a[f], added: false, removed: true });
      out.push({ value: b[f], added: true, removed: false });
    } else {
      var ops = Jcc(l, m, d, function (n, p) { return a[f + n] === b[f + p]; });
      if (!ops) return undefined;
      for (var i = 0; i < ops.length; i++) {
        var op = ops[i];
        if (op.type === 0) out.push({ value: a.slice(f + op.start, f + op.start + op.count).join(''), added: false, removed: false });
        else if (op.type === 1) out.push({ value: a[f + op.start], added: false, removed: true });
        else out.push({ value: b[f + op.start], added: true, removed: false });
      }
    }
    if (hi + 1 < alen) out.push({ value: a.slice(hi + 1).join(''), added: false, removed: false });
    return out;
  }
  function Lcc(a, b, c) {
    var d = Math.floor(c);
    if (d < 0) return undefined;
    if (a === b) return a.length > 0 ? [{ value: a, added: false, removed: false }] : [];
    var alen = a.length;
    var f = b.length;
    var g = alen < f ? alen : f;
    var h = 0;
    while (h < g && a.charCodeAt(h) === b.charCodeAt(h)) h++;
    if (h > 0 && Ecc(a.charCodeAt(h - 1))) h--;
    var k = g - h;
    var g2 = 0;
    while (g2 < k && a.charCodeAt(alen - 1 - g2) === b.charCodeAt(f - 1 - g2)) g2++;
    if (g2 > 0 && Fcc(a.charCodeAt(alen - g2))) g2--;
    var l = h;
    var m = alen - g2;
    var n = h;
    var p = f - g2;
    k = m - l;
    var q = p - n;
    var out = [];
    if (h > 0) out.push({ value: a.slice(0, h), added: false, removed: false });
    if (k === 0) {
      var sAdd = b.slice(n, p);
      if ((Gcc(sAdd) ? Hcc(sAdd).length : q) > d) return undefined;
      if (q > 0) out.push({ value: sAdd, added: true, removed: false });
    } else if (q === 0) {
      var sRem = a.slice(l, m);
      if ((Gcc(sRem) ? Hcc(sRem).length : k) > d) return undefined;
      if (k > 0) out.push({ value: sRem, added: false, removed: true });
    } else {
      var sA = a.slice(l, m);
      var sB = b.slice(n, p);
      if (Gcc(sA) || Gcc(sB)) {
        var kd = Kcc(Hcc(sA), Hcc(sB), d);
        if (!kd) return undefined;
        for (var i = 0; i < kd.length; i++) out.push(kd[i]);
      } else {
        var jd = Jcc(k, q, d, function (r, t) { return a.charCodeAt(l + r) === b.charCodeAt(n + t); });
        if (!jd) return undefined;
        for (var qi = 0; qi < jd.length;) {
          var jm = jd[qi];
          var jh = jm.type;
          var jk = jm.start;
          var jcnt = jm.count;
          qi += 1;
          while (qi < jd.length && jd[qi].type === jh && jd[qi].start === jk + jcnt) {
            jcnt += jd[qi].count;
            qi++;
          }
          if (jh === 0) out.push({ value: a.slice(l + jk, l + jk + jcnt), added: false, removed: false });
          else if (jh === 1) out.push({ value: a.slice(l + jk, l + jk + jcnt), added: false, removed: true });
          else out.push({ value: b.slice(n + jk, n + jk + jcnt), added: true, removed: false });
        }
      }
    }
    if (g2 > 0) out.push({ value: a.slice(alen - g2), added: false, removed: false });
    return Icc(out);
  }
  function SP(a) {
    return a <= 32 ? (a === 32 || (a >= 9 && a <= 13)) : (a < 160 ? false : (a === 160 || a === 5760 || (a >= 8192 && a <= 8202) || a === 8232 || a === 8233 || a === 8239 || a === 8287 || a === 12288 || a === 65279));
  }
  function Occ(a) {
    return (a === 40 || a === 41 || a === 91 || a === 93 || a === 123 || a === 125 || a === 39 || a === 34 || a === 10 || a === 13) ? 0
      : ((a >= 97 && a <= 122) || (a >= 65 && a <= 90) || (a >= 48 && a <= 57) || a === 95) ? 2
      : SP(a) ? 1
      : (a >= 192 && ((a <= 710 && a !== 215 && a !== 247) || (a >= 712 && a <= 727) || (a >= 734 && a <= 767) || (a >= 7680 && a <= 7935))) ? 2
      : 3;
  }
  function Pcc(a, b) {
    if (b <= 0 || b >= a.length) return true;
    var c = a.charCodeAt(b - 1);
    var d = a.charCodeAt(b);
    if (Ecc(c) && Fcc(d)) return false;
    c = Occ(c);
    if (c === 0) return true;
    d = Occ(d);
    return d === 0 ? true : c !== d;
  }
  function Qcc(a, b) {
    var c = a.length;
    var d = b.length;
    var f = c < d ? c : d;
    var g = 0;
    while (g < f && a.charCodeAt(g) === b.charCodeAt(g)) g++;
    while (g > 0 && (!Pcc(a, g) || !Pcc(b, g))) g--;
    f -= g;
    var h = 0;
    while (h < f && a.charCodeAt(c - 1 - h) === b.charCodeAt(d - 1 - h)) h++;
    while (h > 0 && (!Pcc(a, c - h) || !Pcc(b, d - h))) h--;
    return { prefixLen: g, suffixLen: h };
  }
  function Rcc(a, b, c) {
    var d = 0;
    for (; b < c; b++) { if (!SP(a.charCodeAt(b))) d++; }
    return d;
  }
  function TP(a) {
    if (a.length === 1) return a[0].text;
    var b = '';
    for (var c = 0; c < a.length; c++) b += a[c].text;
    return b;
  }
  function UP(a) {
    var b = 0;
    for (var c = 0; c < a.length; c++) b += a[c].text.length;
    return b;
  }
  function Scc(a, b) {
    var c = [];
    if (a.length > 0) c.push({ value: a, count: a.length, added: false, removed: true });
    if (b.length > 0) c.push({ value: b, count: b.length, added: true, removed: false });
    return c;
  }
  function Tcc(a, b) {
    if (b <= 0) return [];
    var c = [];
    var d = a.tokens;
    while (b > 0 && a.tokenIndex < d.length) {
      var g = d[a.tokenIndex];
      var h = g.text.length;
      var f = h - a.offsetInToken;
      if (f <= 0) {
        a.tokenIndex++;
        a.offsetInToken = 0;
      } else if (a.offsetInToken === 0 && f <= b) {
        c.push(g);
        b -= f;
        a.tokenIndex++;
      } else {
        f = f < b ? f : b;
        var k = a.offsetInToken;
        c.push({ type: g.type, text: g.text.slice(k, k + f) });
        b -= f;
        a.offsetInToken = k + f;
        if (a.offsetInToken >= h) {
          a.tokenIndex++;
          a.offsetInToken = 0;
        }
      }
    }
    return c;
  }
  function Ucc(a, b) {
    var c = 0;
    while (c < a.length && SP(a.charCodeAt(c))) c++;
    if (c === a.length) {
      return b ? { leadWs: '', core: '', trailWs: a } : { leadWs: a, core: '', trailWs: '' };
    }
    var end = a.length;
    while (end > c && SP(a.charCodeAt(end - 1))) end--;
    return {
      leadWs: c > 0 ? a.slice(0, c) : '',
      core: a.slice(c, end),
      trailWs: end < a.length ? a.slice(end) : ''
    };
  }
  function Vcc(a, b) {
    var c = Lcc(a, b, 200);
    if (c) return c;
    c = [];
    if (a.length > 0) c.push({ value: a, removed: true, added: false });
    if (b.length > 0) c.push({ value: b, removed: false, added: true });
    return c;
  }
  function Wcc(a, b) {
    if (a.length === 0 && b.length === 0) return [];
    if (a.length === 0) return [{ value: b, removed: false, added: true }];
    if (b.length === 0) return [{ value: a, removed: true, added: false }];
    if (a.length > 200 || b.length > 200) return [{ value: a, removed: true, added: false }, { value: b, removed: false, added: true }];
    var c = Lcc(a, b, Math.max(a.length, b.length));
    if (!c) return [{ value: a, removed: true, added: false }, { value: b, removed: false, added: true }];
    var d = 0;
    var f = 0;
    for (var g = 0; g < c.length; g++) {
      var h = c[g];
      if (!h.added && !h.removed) {
        f += h.value.length;
        var k = g === 0 || g === c.length - 1;
        if (h.value.length >= 3 || k) d += h.value.length;
      }
    }
    var minLen = Math.min(a.length, b.length);
    if (f < 3 || d < 3 || d / minLen < 0.5) {
      return [{ value: a, removed: true, added: false }, { value: b, removed: false, added: true }];
    }
    var out = [];
    for (var i = 0; i < c.length; i++) {
      var seg = c[i];
      var mid = i > 0 && i < c.length - 1;
      if (!seg.added && !seg.removed && mid && seg.value.length < 3) {
        out.push({ value: seg.value, removed: true, added: false });
        out.push({ value: seg.value, removed: false, added: true });
      } else {
        out.push(seg);
      }
    }
    return out;
  }
  function Xcc(a, b) {
    var c = a.trim().length;
    var d = b.trim().length;
    if (c === 0 && d === 0) return Vcc(a, b);
    var f = a.length > 0 && !SP(a.charCodeAt(0)) && SP(a.charCodeAt(a.length - 1));
    var g = b.length > 0 && !SP(b.charCodeAt(0)) && SP(b.charCodeAt(b.length - 1));
    var ua = Ucc(a, c === 0 && g);
    var ub = Ucc(b, d === 0 && f);
    var out = [];
    if (ua.leadWs.length > 0 || ub.leadWs.length > 0) Array.prototype.push.apply(out, Vcc(ua.leadWs, ub.leadWs));
    Array.prototype.push.apply(out, Wcc(ua.core, ub.core));
    if (ua.trailWs.length > 0 || ub.trailWs.length > 0) Array.prototype.push.apply(out, Vcc(ua.trailWs, ub.trailWs));
    return out;
  }
  function Ycc(a, b, c) {
    var d = [];
    var sa = { tokens: a, tokenIndex: 0, offsetInToken: 0 };
    var sb = { tokens: b, tokenIndex: 0, offsetInToken: 0 };
    for (var h = 0; h < c.length; h++) {
      var f = c[h];
      var g = f.value.length;
      if (g === 0) continue;
      if (f.removed) {
        var rToks = Tcc(sa, g);
        d.push({ value: rToks, count: rToks.length, added: false, removed: true });
      } else if (f.added) {
        var aToks = Tcc(sb, g);
        d.push({ value: aToks, count: aToks.length, added: true, removed: false });
      } else {
        var rem = g;
        var toks = sa.tokens;
        while (rem > 0 && sa.tokenIndex < toks.length) {
          var l = toks[sa.tokenIndex].text.length - sa.offsetInToken;
          if (l <= rem) {
            rem -= l;
            sa.tokenIndex++;
            sa.offsetInToken = 0;
          } else {
            sa.offsetInToken += rem;
            rem = 0;
          }
        }
        var uToks = Tcc(sb, g);
        d.push({ value: uToks, count: uToks.length, added: false, removed: false });
      }
    }
    return d;
  }
  function Zcc(a, b, c, d, f, g) {
    var h = c.length - f - g;
    var k = d.length - f - g;
    if (h === 0 || k === 0) {
      var l = [];
      if (f > 0) l.push({ value: c.slice(0, f), added: false, removed: false });
      if (h > 0) l.push({ value: c.slice(f, c.length - g), added: false, removed: true });
      if (k > 0) l.push({ value: d.slice(f, d.length - g), added: true, removed: false });
      if (g > 0) l.push({ value: c.slice(c.length - g), added: false, removed: false });
      return Ycc(a, b, l);
    }
    var midA = c.slice(f, c.length - g);
    var midB = d.slice(f, d.length - g);
    var piecesA = midA.match(Ncc) || [];
    var piecesB = midB.match(Ncc) || [];
    var diff = Kcc(piecesA, piecesB, 256);
    if (!diff) return Scc(a, b);
    diff = Icc(diff);
    var out = [];
    if (f > 0) out.push({ value: c.slice(0, f), added: false, removed: false });
    for (var fi = 0; fi < diff.length; fi++) {
      var cur = diff[fi];
      var nxt = diff[fi + 1];
      if (cur.removed && nxt && nxt.added) {
        Array.prototype.push.apply(out, Xcc(cur.value, nxt.value));
        fi++;
      } else if (cur.added && nxt && nxt.removed) {
        Array.prototype.push.apply(out, Xcc(nxt.value, cur.value));
        fi++;
      } else {
        out.push(cur);
      }
    }
    if (g > 0) out.push({ value: c.slice(c.length - g), added: false, removed: false });
    return Ycc(a, b, Icc(out));
  }
  function $cc(a, b) {
    var ta = a.tokens;
    var tb = b.tokens;
    var c = TP(ta);
    var d = TP(tb);
    if (c === d) return [{ value: tb, count: tb.length, added: false, removed: false }];
    if (c.length > 1000 || d.length > 1000) return Scc(ta, tb);
    var ps = Qcc(c, d);
    return Zcc(ta, tb, c, d, ps.prefixLen, ps.suffixLen);
  }
  function VP(a, b, c, d, f, g) {
    if (b === 0 && c === 0) return f + g > 0 ? (2 * d) / (f + g) : 1;
    if (b === 0 || c === 0) return 0;
    var ratio = (2 * a) / (b + c);
    var mn = Math.min(b, c);
    var mx = Math.max(b, c);
    return (a >= 4 && a / mn >= 0.6 && a / mx >= 0.25) ? Math.max(ratio, 0.4) : ratio;
  }
  function adc(a) {
    var b = 0, c = 0, d = 0, f = 0, g = 0, h = 0;
    for (var k = 0; k < a.length; k++) {
      var l = a[k];
      var m = l.value;
      var n = 0;
      var p = 0;
      for (var q = 0; q < m.length; q++) {
        var r = m[q].text;
        n += Rcc(r, 0, r.length);
        p += r.length;
      }
      if (l.removed) { c += n; g += p; }
      else if (l.added) { d += n; h += p; }
      else { b += n; c += n; d += n; f += p; g += p; h += p; }
    }
    return VP(b, c, d, f, g, h);
  }
  function cdc(a, b) {
    var c = 0;
    var matches = a.match(bdc);
    if (!matches) return 0;
    for (var f = 0; f < matches.length; f++) {
      var g = matches[f];
      var d = g.length;
      c += d;
      if (d >= 12) {
        b('^' + g.slice(0, 4), 4);
        d -= 4;
        var h = 4;
        while (h + 8 <= d) { b('~' + g.slice(h, h + 4), 4); h += 4; }
        b('~' + g.slice(h, d), d - h);
        b('$' + g.slice(d), 4);
      } else if (d >= 8) {
        b('^' + g.slice(0, 4), 4);
        if (d > 8) b('~' + g.slice(4, -4), d - 8);
        b('$' + g.slice(-4), 4);
      } else if (d >= 6) {
        b('^' + g.slice(0, 4), 4);
        b('$' + g.slice(4), d - 4);
      } else {
        b(g, d);
      }
    }
    return c;
  }
  function ddc(a, b) {
    var c = a.tokens;
    var d = UP(c);
    if (d > 1000) return { line: a, text: undefined, tooLong: true, nonWsChars: 0, totalChars: d, tokenIds: Mcc, tokenCounts: Mcc };
    var text = TP(c);
    var f = new Map();
    var g = cdc(text, function (m, n) {
      var p = b.get(m);
      if (p === undefined) { p = b.size; b.set(m, p); }
      f.set(p, (f.get(p) || 0) + n);
    });
    var h = new Int32Array(f.size);
    var k = new Int32Array(f.size);
    var l = 0;
    f.forEach(function (n, m) { h[l] = m; k[l] = n; l++; });
    return { line: a, text: text, tooLong: false, nonWsChars: g, totalChars: d, tokenIds: h, tokenCounts: k };
  }
  function edc(a, b, c) {
    if (a.tooLong || b.tooLong) {
      if (a.totalChars !== b.totalChars) return 0;
      if (a.text === undefined) a.text = TP(a.line.tokens);
      if (b.text === undefined) b.text = TP(b.line.tokens);
      return a.text === b.text ? 1 : 0;
    }
    if (a.text === b.text) return 1;
    if (a.nonWsChars === 0 && b.nonWsChars === 0) {
      return VP(0, 0, 0, Math.min(a.totalChars, b.totalChars), a.totalChars, b.totalChars);
    }
    if (a.nonWsChars === 0 || b.nonWsChars === 0) return 0;
    var d = 0;
    var f = b.tokenIds;
    var g = b.tokenCounts;
    for (var h = 0; h < f.length; h++) {
      var k = c[f[h]];
      if (k > 0) {
        var l = g[h];
        d += k < l ? k : l;
      }
    }
    return d === 0 ? 0 : VP(d, a.nonWsChars, b.nonWsChars, d, a.totalChars, b.totalChars);
  }
  function fdc(a, b) {
    if (a === b) return 1;
    var c = a.length;
    var d = b.length;
    if (c > 1000 || d > 1000) return 0;
    RP.clear();
    var wa = cdc(a, function (g, h) { RP.set(g, (RP.get(g) || 0) + h); });
    if (wa === 0) {
      RP.clear();
      return Rcc(b, 0, b.length) === 0 ? VP(0, 0, 0, Math.min(c, d), c, d) : 0;
    }
    var f = 0;
    var wb = cdc(b, function (g, h) {
      var k = RP.get(g);
      if (k !== undefined && k > 0) {
        var m = k < h ? k : h;
        f += m;
        RP.set(g, k - m);
      }
    });
    RP.clear();
    return (wb === 0 || f === 0) ? 0 : VP(f, wa, wb, f, c, d);
  }
  function gdc(a) {
    var b = 0;
    for (var d = 0; d < a.length; d++) {
      var c = a[d];
      if (c.added || c.removed) {
        var val = c.value;
        for (var f = 0; f < val.length; f++) b += val[f].text.length;
      }
    }
    return b;
  }
  function hdc(a, b) {
    var c = Math.min(a.length, b.length);
    var d = new Array(c);
    var f = false;
    var g = 0;
    var h = 0;
    for (var n = 0; n < c && !(g >= 100000 || h >= 1000000); n++) {
      var k = a[n];
      var l = b[n];
      var m = UP(k.tokens);
      var p = UP(l.tokens);
      h += m + p;
      if (m > 1000 || p > 1000) {
        if (m === p && TP(k.tokens) === TP(l.tokens)) {
          d[n] = [{ value: l.tokens, count: l.tokens.length, added: false, removed: false }];
          f = true;
        }
        continue;
      }
      var kt = k.tokens;
      var lt = l.tokens;
      var q = TP(kt);
      var r = TP(lt);
      if (q === r) {
        d[n] = [{ value: lt, count: lt.length, added: false, removed: false }];
        f = true;
        continue;
      }
      var ps = Qcc(q, r);
      var t = ps.prefixLen;
      var u = ps.suffixLen;
      var v = (t > 0 ? Rcc(q, 0, t) : 0) + (u > 0 ? Rcc(q, q.length - u, q.length) : 0);
      if (!(v > 0 && 2 * v >= 0.3 * (m + p)) && fdc(q, r) < 0.3) continue;
      var td = Zcc(kt, lt, q, r, t, u);
      g += gdc(td);
      if (adc(td) >= 0.4) {
        d[n] = td;
        f = true;
      }
    }
    return { hasMatches: f, matchedTokenDiffs: d };
  }
  function idc(a, b) {
    var c = a.length;
    var d = b.length;
    if (c * d > 2500) return true;
    var f = 0;
    for (var g = 0; g < c; g++) f += UP(a[g].tokens);
    var totB = 0;
    for (var g2 = 0; g2 < d; g2++) totB += UP(b[g2].tokens);
    return c * totB + d * f > 500000;
  }
  function jdc(a, b) {
    var c = a.length;
    var d = b.length;
    var f = new Array(c);
    var g = new Array(d);
    if (c === 0 || d === 0) return { hasMatches: false, originalTokenDiffs: f, modifiedTokenDiffs: g };
    if (idc(a, b)) {
      var hres = hdc(a, b);
      for (var ai = 0; ai < hres.matchedTokenDiffs.length; ai++) {
        var td = hres.matchedTokenDiffs[ai];
        if (td) { f[ai] = td; g[ai] = td; }
      }
      return { hasMatches: hres.hasMatches, originalTokenDiffs: f, modifiedTokenDiffs: g };
    }
    var h = false;
    var k = new Map();
    var l = new Array(c);
    for (var m = 0; m < c; m++) l[m] = ddc(a[m], k);
    var n = new Array(d);
    for (var m2 = 0; m2 < d; m2++) n[m2] = ddc(b[m2], k);
    var sim = [];
    for (var si = 0; si < c; si++) sim.push(new Array(d).fill(0));
    var counts = new Int32Array(k.size);
    for (var p = 0; p < c; p++) {
      var q = l[p];
      var r = q.tokenIds;
      var t = q.tokenCounts;
      for (var u = 0; u < r.length; u++) counts[r[u]] = t[u];
      for (var tj = 0; tj < d; tj++) {
        var score = edc(q, n[tj], counts);
        if (score >= 0.3) sim[p][tj] = score;
      }
      for (var qi = 0; qi < r.length; qi++) counts[r[qi]] = 0;
    }
    var dp = [];
    for (var di = 0; di <= c; di++) dp.push(new Array(d + 1).fill(0));
    for (var ni = 1; ni <= c; ni++) {
      for (var ki = 1; ki <= d; ki++) {
        var best = Math.max(dp[ni - 1][ki], dp[ni][ki - 1]);
        if (sim[ni - 1][ki - 1] > 0) {
          var cand = dp[ni - 1][ki - 1] + sim[ni - 1][ki - 1];
          if (cand >= best) best = cand;
        }
        dp[ni][ki] = best;
      }
    }
    var pairs = [];
    var ci = c;
    var kj = d;
    while (ci > 0 && kj > 0) {
      var pscore = sim[ci - 1][kj - 1];
      if (pscore > 0 && Math.abs(dp[ci][kj] - (dp[ci - 1][kj - 1] + pscore)) < 1e-9) {
        pairs.push([ci - 1, kj - 1]);
        ci--;
        kj--;
      } else if (dp[ci - 1][kj] >= dp[ci][kj - 1]) {
        ci--;
      } else {
        kj--;
      }
    }
    var changedBudget = 0;
    for (var pi = pairs.length - 1; pi >= 0 && !(changedBudget >= 100000); pi--) {
      var v = pairs[pi][0];
      var x = pairs[pi][1];
      var td2 = $cc(a[v], b[x]);
      changedBudget += gdc(td2);
      if (adc(td2) >= 0.4) {
        f[v] = td2;
        g[x] = td2;
        h = true;
      }
    }
    return { hasMatches: h, originalTokenDiffs: f, modifiedTokenDiffs: g };
  }

  function toLineObj(line, lang) {
    if (line && typeof line === 'object' && Array.isArray(line.tokens)) return line;
    var str = line == null ? '' : String(line);
    return { text: str, tokens: tokenizeLine(str, lang || 'text') };
  }

  function toLineObjs(lines, lang) {
    var out = new Array(lines.length);
    for (var i = 0; i < lines.length; i++) out[i] = toLineObj(lines[i], lang);
    return out;
  }

  function computeIntraLineDiff(origLine, modLine, lang) {
    var a = toLineObj(origLine, lang);
    var b = toLineObj(modLine, lang);
    var sa = TP(a.tokens);
    var sb = TP(b.tokens);
    if (sa.length > 1000 || sb.length > 1000) return null;
    var tokenDiff = $cc(a, b);
    if (adc(tokenDiff) < 0.4) return null;
    return tokenDiff.map(function (c) {
      return { text: TP(c.value), tokens: c.value, added: c.added, removed: c.removed };
    });
  }

  /* --- 6. Build structured diff blocks & visible rows (sec @5631200, kdc @5586569) --- */

  function buildDiffBlocks(chunks, renderSideBySide, lang) {
    var blocks = [];
    var origLine = 1;
    var modLine = 1;
    var isSbs = !!renderSideBySide;
    var resolvedLang = lang || 'text';

    for (var i = 0; i < chunks.length; i++) {
      var cur = chunks[i];
      var next = chunks[i + 1];
      var isPair = next && ((cur.removed && next.added) || (cur.added && next.removed));

      if (isSbs && isPair) {
        var sbsRem = toLineObjs(cur.removed ? cur.value : next.value, resolvedLang);
        var sbsAdd = toLineObjs(cur.removed ? next.value : cur.value, resolvedLang);
        var hres = hdc(sbsRem, sbsAdd);
        var q = hres.matchedTokenDiffs.length;
        for (var r = 0; r < q; r++) {
          var t = sbsRem[r];
          var y = sbsAdd[r];
          var aTok = hres.matchedTokenDiffs[r];
          blocks.push({
            type: 'modified',
            pair: {
              originalLine: t,
              modifiedLine: y,
              tokenDiff: aTok || Scc(t.tokens, y.tokens),
              originalLineNumber: origLine++,
              modifiedLineNumber: modLine++,
              renderTokenHighlights: aTok !== undefined
            }
          });
        }
        var remTail = sbsRem.slice(q);
        var addTail = sbsAdd.slice(q);
        if (remTail.length > 0) {
          blocks.push({ type: 'removed', lines: remTail, startOriginalLine: origLine });
          origLine += remTail.length;
        }
        if (addTail.length > 0) {
          blocks.push({ type: 'added', lines: addTail, startModifiedLine: modLine });
          modLine += addTail.length;
        }
        i++;
        continue;
      }

      if (!isSbs && isPair) {
        var uniRem = toLineObjs(cur.removed ? cur.value : next.value, resolvedLang);
        var uniAdd = toLineObjs(cur.removed ? next.value : cur.value, resolvedLang);
        if (uniRem.length === 1 && uniAdd.length === 1) {
          var oLine = uniRem[0];
          var mLine = uniAdd[0];
          var oToks = oLine.tokens;
          var mToks = mLine.tokens;
          var oLen = UP(oToks);
          var mLen = UP(mToks);
          var sim = (oLen > 1000 || mLen > 1000)
            ? (oLen !== mLen ? 0 : (TP(oToks) === TP(mToks) ? 1 : 0))
            : fdc(TP(oToks), TP(mToks));
          if (sim >= 0.3) {
            var qDiff = $cc(oLine, mLine);
            if (adc(qDiff) >= 0.4) {
              blocks.push({
                type: 'modified',
                pair: {
                  originalLine: oLine,
                  modifiedLine: mLine,
                  tokenDiff: qDiff,
                  originalLineNumber: origLine++,
                  modifiedLineNumber: modLine++,
                  renderTokenHighlights: true
                }
              });
              i++;
              continue;
            }
          }
        } else {
          var jres = jdc(uniRem, uniAdd);
          if (jres.hasMatches) {
            var remBlk = { type: 'removed', lines: uniRem, startOriginalLine: origLine, tokenDiffs: jres.originalTokenDiffs };
            var addBlk = { type: 'added', lines: uniAdd, startModifiedLine: modLine, tokenDiffs: jres.modifiedTokenDiffs };
            if (cur.removed) {
              blocks.push(remBlk, addBlk);
            } else {
              blocks.push(addBlk, remBlk);
            }
            origLine += uniRem.length;
            modLine += uniAdd.length;
            i++;
            continue;
          }
        }
      }

      if (cur.added) {
        var addLines = toLineObjs(cur.value, resolvedLang);
        blocks.push({ type: 'added', lines: addLines, startModifiedLine: modLine });
        modLine += addLines.length;
      } else if (cur.removed) {
        var remLines = toLineObjs(cur.value, resolvedLang);
        blocks.push({ type: 'removed', lines: remLines, startOriginalLine: origLine });
        origLine += remLines.length;
      } else {
        var uncLines = toLineObjs(cur.value, resolvedLang);
        blocks.push({
          type: 'unchanged',
          lines: uncLines,
          startOriginalLine: origLine,
          startModifiedLine: modLine
        });
        origLine += uncLines.length;
        modLine += uncLines.length;
      }
    }

    Object.defineProperty(blocks, '_renderSideBySide', { value: isSbs, enumerable: false });
    return blocks;
  }

  function buildVisibleRows(blocks, expansionState, expandAll, renderSideBySide) {
    var rows = [];
    var exp = expansionState || {};
    var isSbs = renderSideBySide !== undefined ? !!renderSideBySide : !!(blocks && blocks._renderSideBySide);

    for (var b = 0; b < blocks.length; b++) {
      var blk = blocks[b];
      var blockKey = 'block-' + b;
      if (blk.type === 'added') {
        for (var a = 0; a < blk.lines.length; a++) {
          var addLine = blk.lines[a];
          var addTd = blk.tokenDiffs && blk.tokenDiffs[a];
          if (isSbs) {
            rows.push({
              type: 'side_by_side_row',
              key: blockKey + '-add-' + a,
              diffType: 0,
              modifiedLineNumber: blk.startModifiedLine + a,
              tokens: addLine.tokens
            });
          } else if (addTd) {
            rows.push({
              type: 'unified_row',
              key: blockKey + '-add-' + a,
              diffType: 0,
              modifiedLineNumber: blk.startModifiedLine + a,
              isModifiedUnified: true,
              showRemovedTokens: false,
              tokenDiff: addTd,
              renderTokenHighlights: true
            });
          } else {
            rows.push({
              type: 'unified_row',
              key: blockKey + '-add-' + a,
              diffType: 0,
              modifiedLineNumber: blk.startModifiedLine + a,
              tokens: addLine.tokens
            });
          }
        }
      } else if (blk.type === 'removed') {
        for (var r = 0; r < blk.lines.length; r++) {
          var remLine = blk.lines[r];
          var remTd = blk.tokenDiffs && blk.tokenDiffs[r];
          if (isSbs) {
            rows.push({
              type: 'side_by_side_row',
              key: blockKey + '-rem-' + r,
              diffType: 1,
              originalLineNumber: blk.startOriginalLine + r,
              tokens: remLine.tokens
            });
          } else if (remTd) {
            rows.push({
              type: 'unified_row',
              key: blockKey + '-rem-' + r,
              diffType: 1,
              originalLineNumber: blk.startOriginalLine + r,
              isModifiedUnified: true,
              showRemovedTokens: true,
              tokenDiff: remTd,
              renderTokenHighlights: true
            });
          } else {
            rows.push({
              type: 'unified_row',
              key: blockKey + '-rem-' + r,
              diffType: 1,
              originalLineNumber: blk.startOriginalLine + r,
              tokens: remLine.tokens
            });
          }
        }
      } else if (blk.type === 'modified') {
        var g = blk.pair;
        if (isSbs) {
          rows.push({
            type: 'side_by_side_modified',
            key: blockKey + '-mod-sbs',
            originalLineNumber: g.originalLineNumber,
            modifiedLineNumber: g.modifiedLineNumber,
            tokenDiff: g.tokenDiff,
            renderTokenHighlights: g.renderTokenHighlights
          });
        } else {
          rows.push({
            type: 'unified_row',
            key: blockKey + '-mod-orig',
            diffType: 1,
            originalLineNumber: g.originalLineNumber,
            isModifiedUnified: true,
            showRemovedTokens: true,
            tokenDiff: g.tokenDiff,
            renderTokenHighlights: g.renderTokenHighlights
          });
          rows.push({
            type: 'unified_row',
            key: blockKey + '-mod-mod',
            diffType: 0,
            modifiedLineNumber: g.modifiedLineNumber,
            isModifiedUnified: true,
            showRemovedTokens: false,
            tokenDiff: g.tokenDiff,
            renderTokenHighlights: g.renderTokenHighlights
          });
        }
      } else if (blk.type === 'unchanged') {
        var total = blk.lines.length;
        var st = exp[b] || { top: DEFAULT_CONTEXT, bottom: DEFAULT_CONTEXT };
        if (expandAll || st.top + st.bottom >= total) {
          for (var k = 0; k < total; k++) {
            var unc = blk.lines[k];
            rows.push({
              type: isSbs ? 'side_by_side_row' : 'unified_row',
              key: blockKey + '-unc-' + k,
              diffType: 2,
              originalLineNumber: blk.startOriginalLine + k,
              modifiedLineNumber: blk.startModifiedLine + k,
              tokens: unc.tokens
            });
          }
        } else {
          for (var t = 0; t < st.top; t++) {
            var topLine = blk.lines[t];
            rows.push({
              type: isSbs ? 'side_by_side_row' : 'unified_row',
              key: blockKey + '-unc-top-' + t,
              diffType: 2,
              originalLineNumber: blk.startOriginalLine + t,
              modifiedLineNumber: blk.startModifiedLine + t,
              tokens: topLine.tokens
            });
          }
          var hidden = total - st.top - st.bottom;
          rows.push({
            type: 'expansion_banner',
            key: blockKey + '-banner',
            blockIndex: b,
            collapsedCount: hidden,
            totalLines: total,
            startOriginalLine: blk.startOriginalLine + st.top,
            startModifiedLine: blk.startModifiedLine + st.top
          });
          for (var u = total - st.bottom; u < total; u++) {
            var botLine = blk.lines[u];
            rows.push({
              type: isSbs ? 'side_by_side_row' : 'unified_row',
              key: blockKey + '-unc-bot-' + (u - (total - st.bottom)),
              diffType: 2,
              originalLineNumber: blk.startOriginalLine + u,
              modifiedLineNumber: blk.startModifiedLine + u,
              tokens: botLine.tokens
            });
          }
        }
      }
    }
    return rows;
  }

  /* Line number gutter width matching Udc in main.js @5619750 */
  function computeLineNumberWidth(chunks, startOrig, startMod) {
    if (!chunks) return '10ch';
    var maxOrig = 0;
    var maxMod = 0;
    var g = startOrig === undefined ? 1 : startOrig;
    var h = startMod === undefined ? 1 : startMod;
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
    return Math.max(String(maxOrig).length, String(maxMod).length) + 'ch';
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
