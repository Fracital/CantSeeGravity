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
/* Verify focused/active tab uses live.js:1580,2389 --agy-theme-selected-bg (18% accent tint) + 42% accent border */
assert.ok(css.includes('var(--agy-theme-selected-bg,'), 'active tab must use --agy-theme-selected-bg');
assert.ok(css.includes('color-mix(in srgb, var(--agy-tabstrip-accent) 42%, var(--agy-tabstrip-border))'), 'active tab must use 42% accent border');

/* 3. Verify viewport and top-flow separation (Row 1 tabstrip y=0..36 above Row 2 header y=36..76 per live.css:4966-4994) */
assert.equal(TABSTRIP_RECTS.viewport.w, geom.viewport.w);
assert.equal(TABSTRIP_RECTS.viewport.h, geom.viewport.h);
assert.equal(TABSTRIP_RECTS.strip.y + TABSTRIP_RECTS.strip.h, TABSTRIP_RECTS.headerRowBelow.y);
assert.ok(css.includes('position: fixed;'), 'tabstrip must use position: fixed per live.css:4669');
assert.ok(css.includes('padding-top: var(--agy-tabstrip-h) !important;'), 'body must clear 36px tabstrip so Row 2 titlebar is clickable');
assert.ok(TABSTRIP_RECTS.winControls.x >= 1700, 'window controls must sit hard right');

/* 4. Verify zero hardcoded tabs by default, and real close/working/age markup when tabs exist */
assert.equal(DEFAULT_TABS.length, 0, 'DEFAULT_TABS must be empty (no hardcoded conversations)');
const emptyHtml = renderTabstripPortHtml();
assert.ok(emptyHtml.includes('id="agy-browser-tabstrip"'));
assert.ok(emptyHtml.includes('class="agy-tabstrip agy-tabstrip--top"'));
assert.ok(!emptyHtml.includes('class="agy-tab"'), 'empty state must not emit hardcoded tabs');
assert.ok(emptyHtml.includes('class="agy-tabstrip-new"'));
assert.ok(emptyHtml.includes('class="agy-tabstrip-actions"'));
assert.ok(emptyHtml.includes('class="agy-tabstrip-wincontrols"'));
assert.ok(emptyHtml.includes('id="agy-tabstrip-winbtn-minimize"'));
assert.ok(emptyHtml.includes('id="agy-tabstrip-winbtn-maximize"'));
assert.ok(emptyHtml.includes('id="agy-tabstrip-winbtn-close"'));
assert.ok(renderWindowControlsHtml(true).includes('aria-label="Restore"'));

/* 5. Verify live-state tab rendering (truncated title, working spinner or age, real X close button, no left dot) */
const liveTabs = [
  { id: 'conv-1', title: 'Session Alpha', age: '5m', active: false, working: false },
  { id: 'conv-2', title: 'Session Beta', age: '', active: true, working: false },
  { id: 'conv-3', title: 'Session Gamma', age: '', active: false, working: true }
];
const html = renderTabstripPortHtml({ tabs: liveTabs });
assert.ok(!html.includes('agy-tab-activity-dot'), 'real live.js tabs have no left dot');
assert.ok(html.includes('class="agy-tab-status agy-tab-status--working"'));
assert.ok(html.includes('class="agy-tab-title"'));
assert.ok(html.includes('class="agy-tab-age"'));
assert.ok(html.includes('class="agy-tab-close"'));
assert.ok(html.includes('M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5'));

console.log(
  `PASS test_tabstrip_port default_tabs=${DEFAULT_TABS.length} live_tabs=${liveTabs.length} glyphs=${verbatimChecks.length} viewport=${geom.viewport.w}x${geom.viewport.h} wincontrols_x=${TABSTRIP_RECTS.winControls.x}`
);
