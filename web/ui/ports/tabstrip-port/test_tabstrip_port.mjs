import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TABSTRIP_GLYPHS,
  TABSTRIP_RECTS,
  DEFAULT_TABS,
  renderTabstripPortHtml,
  renderWindowControlsHtml
} from './tabstrip_port.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../../..');

const css = fs.readFileSync(path.join(__dirname, 'tabstrip_port.css'), 'utf8');
const liveCss = fs.readFileSync(path.join(repoRoot, 'parity/css/stylesheets/live.css'), 'utf8');
const mainJs = fs.readFileSync(path.join(repoRoot, 'parity/reverse/bundles/main.js'), 'utf8');
const winCtrlJs = fs.readFileSync(path.join(repoRoot, 'parity/reverse/asar/dist/customWindowControls.js'), 'utf8');
const liveJsPath = path.join(process.env.HOME || '/home/dev', '.local/share/antigravity-patch/live.js');
const liveJs = fs.existsSync(liveJsPath) ? fs.readFileSync(liveJsPath, 'utf8') : '';
const geom = JSON.parse(fs.readFileSync(path.join(repoRoot, 'parity/dom/geometry.json'), 'utf8'));

/* 1. Verify verbatim SVG path data against captured reference bundles */
const verbatimChecks = [
  ['add', 'M7 2.5v9M2.5 7h9', liveJs],
  ['tabClose', 'M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5', liveJs],
  ['chevronLeft', 'M7.5 2.5L4 6l3.5 3.5', liveJs],
  ['chevronRight', 'M4.5 2.5L8 6l-3.5 3.5', liveJs],
  ['working', 'M14 8a6 6 0 0 0-6-6', liveJs],
  ['tasks', 'M3 5l3 3-3 3', liveJs],
  ['winMinimize', 'M1.5 6.5h10', winCtrlJs],
  ['winMaximize', 'x="1.5" y="1.5" width="10" height="10" rx="1.6"', winCtrlJs],
  ['winRestore', 'M3.5 3.5V2.7A1.2 1.2 0 0 1 4.7 1.5H10.3', mainJs],
  ['winClose', 'M2 2l9 9M11 2l-9 9', winCtrlJs]
];

for (const [key, fragment, refSource] of verbatimChecks) {
  assert.ok(TABSTRIP_GLYPHS[key].svg.includes(fragment), `glyph ${key} missing fragment`);
  if (refSource) {
    assert.ok(refSource.includes(fragment), `reference source missing fragment for ${key}`);
  }
}

/* 2. Verify captured CSS rules match live.css invariants */
for (const snippet of [
  '--agy-tabstrip-h: 36px;',
  'padding: 5px 10px;',
  'height: 24px;',
  'max-width: 132px;',
  'padding: 0 22px 0 8px;',
  'border-radius: 50%;',
  'width: 26px;',
  'height: 26px;',
  'width: 28px;',
  'background: #e81123;',
  'flex: 0 1 auto;'
]) {
  assert.ok(css.includes(snippet), `tabstrip_port.css missing ${snippet}`);
  assert.ok(liveCss.includes(snippet), `live.css missing ${snippet}`);
}

/* 3. Verify viewport and header separation against parity/dom/geometry.json */
assert.equal(TABSTRIP_RECTS.viewport.w, geom.viewport.w);
assert.equal(TABSTRIP_RECTS.viewport.h, geom.viewport.h);
assert.equal(TABSTRIP_RECTS.strip.y + TABSTRIP_RECTS.strip.h, TABSTRIP_RECTS.headerRowBelow.y);
assert.ok(TABSTRIP_RECTS.winControls.x >= 1700, 'window controls must sit hard right');

/* 4. Verify rendered SSR HTML structure */
const html = renderTabstripPortHtml();
assert.ok(html.includes('id="agy-browser-tabstrip"'));
assert.ok(html.includes('class="agy-tabstrip agy-tabstrip--top"'));
assert.ok(!html.includes('agy-tab-activity-dot'), 'real live.js tabs have no left dot');
assert.ok(html.includes('class="agy-tab-status agy-tab-status--working"'));
assert.ok(html.includes('class="agy-tab-title"'));
assert.ok(html.includes('class="agy-tab-age"'));
assert.ok(html.includes('class="agy-tab-close"'));
assert.ok(html.includes('class="agy-tabstrip-new"'));
assert.ok(html.includes('class="agy-tabstrip-actions"'));
assert.ok(html.includes('class="agy-tabstrip-wincontrols"'));
assert.ok(html.includes('id="agy-tabstrip-winbtn-minimize"'));
assert.ok(html.includes('id="agy-tabstrip-winbtn-maximize"'));
assert.ok(html.includes('id="agy-tabstrip-winbtn-close"'));
assert.ok(renderWindowControlsHtml(true).includes('aria-label="Restore"'));

/* 5. Verify every default tab has title + relative age and only active tab is marked active */
assert.equal(DEFAULT_TABS.length, 13);
const activeTabs = DEFAULT_TABS.filter((t) => t.active);
assert.equal(activeTabs.length, 1);
for (const tab of DEFAULT_TABS) {
  assert.ok(tab.title.length > 0);
  assert.ok(tab.active || tab.working || tab.age.length > 0);
}

console.log(
  `PASS test_tabstrip_port tabs=${DEFAULT_TABS.length} glyphs=${verbatimChecks.length} viewport=${geom.viewport.w}x${geom.viewport.h} wincontrols_x=${TABSTRIP_RECTS.winControls.x}`
);
