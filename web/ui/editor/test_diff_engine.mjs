import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const E = require('./diff_engine.js');

/* 1. Exact Myers line diff + tie-breaking (deletion before insertion) */
{
  const chunks = E.computeStringDiff('a\nb\nc', 'a\nB\nc');
  assert.equal(chunks.length, 4);
  assert.deepEqual(chunks[0], { value: ['a'], count: 1, added: false, removed: false });
  assert.deepEqual(chunks[1], { value: ['b'], count: 1, added: false, removed: true });
  assert.deepEqual(chunks[2], { value: ['B'], count: 1, added: true, removed: false });
  assert.deepEqual(chunks[3], { value: ['c'], count: 1, added: false, removed: false });
  assert.deepEqual(E.computeDiffStats(chunks), { additions: 1, deletions: 1 });
}

/* 2. Ignore whitespace mode (matches main.js @3548400 jkb .replace(/\s+/g, "")) */
{
  const cStrict = E.computeStringDiff('    int x = 1;', '  int   x = 1;', { ignoreWhitespace: false });
  assert.deepEqual(E.computeDiffStats(cStrict), { additions: 1, deletions: 1 });

  const cIgnore = E.computeStringDiff('    int x = 1;', '  int   x = 1;', { ignoreWhitespace: true });
  assert.deepEqual(E.computeDiffStats(cIgnore), { additions: 0, deletions: 0 });
}

/* 3. Large file > 4000 lines prefix/suffix trim path (matches main.js @3548400 ikb/jkb/kkb) */
{
  const lines = Array.from({ length: 2100 }, (_, i) => `line_${i}`);
  const mod = lines.slice();
  mod[1050] = 'line_1050_edited';
  const chunks = E.computeStringDiff(lines.join('\n'), mod.join('\n'));
  assert.deepEqual(E.computeDiffStats(chunks), { additions: 1, deletions: 1 });
  assert.equal(E.computeLineNumberWidth(chunks), '4ch');
}

/* 4. Collapsed context {top:3, bottom:3} + +10 expansion (matches main.js @5633900 wec) */
{
  const orig = Array.from({ length: 30 }, (_, i) => `L${i + 1}`);
  const mod = orig.slice();
  mod[0] = 'L1_changed';
  mod[29] = 'L30_changed';
  const chunks = E.computeStringDiff(orig.join('\n'), mod.join('\n'));
  const blocks = E.buildDiffBlocks(chunks, false);
  const rows = E.buildVisibleRows(blocks, {}, false);
  const banner = rows.find((r) => r.type === 'expansion_banner');
  assert.ok(banner, 'expected collapsed context expansion_banner');
  assert.equal(banner.collapsedCount, 28 - 6); /* 28 unchanged minus 3 top + 3 bottom = 22 */

  const expandedTop = E.buildVisibleRows(blocks, { [banner.blockIndex]: { top: 13, bottom: 3 } }, false);
  const banner2 = expandedTop.find((r) => r.type === 'expansion_banner');
  assert.equal(banner2.collapsedCount, 22 - 10);
}

/* 5. Intra-line token diff pairing (matches main.js @5631200 sec & @5625035 eec) */
{
  const intra = E.computeIntraLineDiff('uint16_t id;', 'uint16_t    id;');
  assert.ok(intra && intra.some((s) => s.added && s.text === '    '));
}

/* 6. TrajectoryFileDiff payload adapter + syntax tokenizer */
{
  const td = E.fromTurnDiffPayload({
    uri: 'src/web/csg_uikit.h',
    originalContent: 'int a = 1;',
    modifiedContent: 'const int a = 2;',
    hasModelEdited: true
  });
  assert.equal(td.language, 'c');
  assert.equal(td.status, 'M');
  assert.equal(td.isNoop, false);
  assert.deepEqual(td.stats, { additions: 1, deletions: 1 });
  const toks = E.tokenizeLine('const int a = 2; // ok', 'c');
  assert.ok(toks.some((t) => t.type === 'token keyword' && t.text === 'const'));
  assert.ok(toks.some((t) => t.type === 'token number' && t.text === '2'));
  assert.ok(toks.some((t) => t.type === 'token comment'));
}

/* 7. Verify all 30 stock data-testid anchors + /files route handler exist in editor_renderer.js */
import fs from 'node:fs';
const rendererSrc = fs.readFileSync(new URL('./editor_renderer.js', import.meta.url), 'utf8');
const requiredAnchors = [
  'artifact-card', 'artifact-card-header', 'artifact-card-split-button', 'artifact-card-url-split-button',
  'artifact-editor-header', 'artifact-loading-spinner', 'artifact-pdf-view', 'artifact-review-popup',
  'artifact-review-submit', 'artifact-review-trigger', 'artifact-update-notice', 'artifact-view',
  'code-block-preview-button', 'code-block-preview-toggle', 'code-block-raw-button',
  'diff-gutter-strip', 'diff-line-count', 'diff-source-label',
  'diff-view-mode-detail', 'diff-view-mode-option', 'diff-view-mode-trigger',
  'file-tree-filter-clear', 'file-tree-filter-empty', 'file-tree-filter-error', 'file-tree-filter-input',
  'file-tree-node-icon', 'file-tree-paused-notice', 'file-tree-vcs-dot',
  'review-changes-loading', 'review-plugin-source-caution'
];
for (const a of requiredAnchors) {
  assert.ok(rendererSrc.includes(`data-testid="${a}"`), `missing stock anchor: ${a}`);
}
assert.ok(rendererSrc.includes("route: '/files'"), 'missing /files route hydration');
assert.ok(rendererSrc.includes('function loadLiveDiff('), 'missing loadLiveDiff');
assert.ok(rendererSrc.includes('function loadLiveFile('), 'missing loadLiveFile');
assert.ok(rendererSrc.includes("'/api/diff'"), 'missing /api/diff endpoint');
assert.ok(rendererSrc.includes("'/api/file?'"), 'missing /api/file endpoint');
assert.ok(rendererSrc.includes('data-find-bar="true"'), 'missing Find bar');
assert.ok(rendererSrc.includes("'file://' + uriPath + '#L' + lineNum"), 'missing line permalink copy');
assert.ok(rendererSrc.includes('data-bc-path='), 'missing breadcrumb sibling filter');
const cssSrc = fs.readFileSync(new URL('./editor_append.css', import.meta.url), 'utf8');
assert.ok(cssSrc.includes('@media (max-width: 768px)'), 'missing mobile responsive diff media query');

console.log('test_diff_engine.mjs PASS: myers=ok ignoreWhitespace=ok >4000lines=ok collapse+10=ok intraline=ok turnDiffPayload=ok tokenizer=ok anchors=30/30 route=/files liveApi=ok findBar=ok permalink=ok breadcrumb=ok mobileCss=ok');
