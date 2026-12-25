import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PROVIDERS, translateAuditToolCall, verifyTargetScope, createKaliPaneController } from './kali.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '../../..');

const html = fs.readFileSync(path.join(here, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(here, 'kali.css'), 'utf8');
const js = fs.readFileSync(path.join(here, 'kali.js'), 'utf8');
const props = JSON.parse(fs.readFileSync(path.join(repoRoot, 'parity/css/custom_properties.json'), 'utf8')).resolved;

/* 1. Explicit DESIGN marking for all 4 rows */
for (const id of ['kali-security-0001', 'kali-security-0002', 'kali-security-0003', 'kali-security-0004']) {
  assert.ok(html.includes(id), `missing checklist id ${id} in index.html`);
}
assert.ok(html.includes('DESIGN (Mods Layer)'), 'missing DESIGN (Mods Layer) badge');

/* 2. Real 7 providers and real native tool routing */
assert.equal(PROVIDERS.length, 7);
assert.equal(translateAuditToolCall('claude-code', 'run_command', 'id').nativeTool, 'Bash');
assert.equal(translateAuditToolCall('gemini-cli', 'run_command', 'id').nativeTool, 'run_shell_command');
assert.equal(translateAuditToolCall('freebuff', 'run_command', 'id').nativeTool, 'run_terminal_command');
assert.equal(translateAuditToolCall('opencode', 'run_command', 'id').nativeTool, 'bash');
assert.equal(translateAuditToolCall('antigravity', 'run_command', 'id').nativeTool, 'run_command');
assert.equal(translateAuditToolCall('gemini-cli', 'edit_file', 'a.conf').nativeTool, 'replace');
assert.equal(translateAuditToolCall('freebuff', 'edit_file', 'a.conf').nativeTool, 'str_replace');

/* 3. Fail-closed scope verification gate */
assert.equal(verifyTargetScope('10.10.24.15', '10.10.24.0/24, *.lab.internal', 'ENG-1').state, 'VERIFIED_IN_SCOPE');
assert.equal(verifyTargetScope('https://api.lab.internal:8443/health', '*.lab.internal', 'ENG-1').state, 'VERIFIED_IN_SCOPE');
assert.equal(verifyTargetScope('10.10.25.15', '10.10.24.0/24', 'ENG-1').state, 'BLOCKED_OUT_OF_SCOPE');
assert.equal(verifyTargetScope('evil-lab.internal', '*.lab.internal', 'ENG-1').state, 'BLOCKED_OUT_OF_SCOPE');
assert.equal(verifyTargetScope('10.10.24.15', '10.10.24.0/24', '').state, 'INVALID_INPUT');

/* 4. CSS token parity against parity/css/custom_properties.json */
for (const key of ['--background', '--foreground', '--primary', '--error', '--warning', '--success', '--card', '--sidebar']) {
  assert.ok(css.includes(`${key}: ${props[key]};`), `CSS token mismatch for ${key}: want ${props[key]}`);
}

/* 5. Zero idle timers & zero prose hygiene violations (em/en dash, curly quotes) */
assert.ok(!js.includes('setInterval'), 'idle setInterval forbidden');
const proseRe = /\u2014|\u2013|[\u201C\u201D\u2018\u2019\u2026]/;
for (const [name, text] of [['index.html', html], ['kali.css', css], ['kali.js', js]]) {
  assert.ok(!proseRe.test(text), `prose hygiene violation in ${name}`);
}

/* 6. Side-pane controller: open, close, resize, scroll persistence */
const memStore = new Map();
const fakeStorage = {
  getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
  setItem: (k, v) => memStore.set(k, String(v))
};
const fakeEl = { hidden: true, style: {}, scrollTop: 0 };
const pane1 = createKaliPaneController({ storage: fakeStorage });
assert.equal(pane1.open(fakeEl).open, true);
assert.equal(fakeEl.hidden, false);
assert.equal(pane1.resize(512, fakeEl), 512);
assert.equal(fakeEl.style.width, '512px');
assert.equal(pane1.setScrollTop(148, fakeEl), 148);
assert.equal(pane1.selectTab('routing'), 'routing');
assert.equal(pane1.close(fakeEl).open, false);
assert.equal(fakeEl.hidden, true);
/* Reload from persisted storage */
const pane2 = createKaliPaneController({ storage: fakeStorage });
const restored = pane2.open(fakeEl);
assert.equal(restored.width, 512);
assert.equal(restored.scrollTop, 148);
assert.equal(restored.activeTab, 'routing');
assert.equal(fakeEl.scrollTop, 148);

console.log('PASS test_kali.mjs: 7 providers, real tool routing, fail-closed scope gate, pane open/close/resize/scroll persist, token parity, 0 prose violations');
