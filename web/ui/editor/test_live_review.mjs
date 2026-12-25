import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawn } from 'node:child_process';
import assert from 'node:assert/strict';

const ROOT = process.cwd();
const CHROME = ['/usr/bin/google-chrome-stable', '/usr/bin/brave-browser', '/home/dev/.cache/ms-playwright/chromium-1243/chrome-linux64/chrome'].find((p) => fs.existsSync(p));

/* 1. Read two REAL files from this repo on disk + real git HEAD vs working tree */
const realFiles = [
  'src/uikit/editor/csg_uikit_editor.h',
  'web/ui/editor/editor_append.css'
];

function readGitHead(relPath) {
  try {
    return execSync(`git show HEAD:${relPath}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

const realPayloads = realFiles.map((rel) => {
  const modifiedContent = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const originalContent = readGitHead(rel);
  return {
    uri: rel,
    originalContent,
    modifiedContent,
    hasModelEdited: true
  };
});

/* Also include a real two-file comparison between two actual repo files on disk */
const pairOrig = fs.readFileSync(path.join(ROOT, 'src/web/csg_uikit.h'), 'utf8');
const pairMod = fs.readFileSync(path.join(ROOT, 'src/uikit/editor/csg_uikit_editor.h'), 'utf8');
realPayloads.push({
  uri: 'src/web/csg_uikit.h -> src/uikit/editor/csg_uikit_editor.h',
  originalContent: pairOrig,
  modifiedContent: pairMod,
  hasModelEdited: false
});

/* 2. Serve web/ui/editor/ + real repo tree over loopback HTTP */
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json' };
const srv = http.createServer((req, res) => {
  const urlPath = req.url.split('?')[0];
  if (urlPath === '/api/real-review') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(realPayloads));
    return;
  }
  const p = path.join(ROOT, urlPath);
  if (fs.existsSync(p) && fs.statSync(p).isFile()) {
    res.writeHead(200, { 'Content-Type': mime[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(res);
  } else {
    res.writeHead(404);
    res.end();
  }
});

await new Promise((r) => srv.listen(0, '127.0.0.1', r));
const port = srv.address().port;

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=0',
  '--user-data-dir=/tmp/csg-ed-review', '--window-size=1829,983', 'about:blank'
], { stdio: ['ignore', 'pipe', 'pipe'] });

let wsUrl = '';
await new Promise((resolve) => {
  chrome.stderr.on('data', (d) => {
    const m = d.toString().match(/DevTools listening on (ws:\/\/[^\s]+)/);
    if (m) { wsUrl = m[1]; resolve(); }
  });
});

const base = wsUrl.replace('ws://', 'http://').split('/devtools/')[0];
const pages = await (await fetch(base + '/json/list')).json();
const ws = new WebSocket(pages[0].webSocketDebuggerUrl);
let seq = 1;
const send = (method, params = {}) => new Promise((res) => {
  const id = seq++;
  const fn = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id === id) { ws.removeEventListener('message', fn); res(msg.result); }
  };
  ws.addEventListener('message', fn);
  ws.send(JSON.stringify({ id, method, params }));
});

await new Promise((r) => ws.addEventListener('open', r));
await send('Emulation.setDeviceMetricsOverride', { width: 1829, height: 983, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: `http://127.0.0.1:${port}/web/ui/editor/index.html` });
await new Promise((r) => setTimeout(r, 600));

/* 3. Mount real repo files via CsgEditorSurface.mountFromRealFiles and prove live unified diff, split toggle, file viewer open */
const res = await send('Runtime.evaluate', {
  awaitPromise: true,
  returnByValue: true,
  expression: `(async () => {
    const payloads = await (await fetch('/api/real-review')).json();
    const root = document.getElementById('csg-editor-diff-panel');
    window.CsgEditorSurface.mountFromRealFiles(root, payloads);

    const cards = Array.from(document.querySelectorAll('article.csg-diff-card'));
    const cardSummary = cards.map((c) => ({
      uri: c.getAttribute('data-file-uri'),
      addRows: c.querySelectorAll('.code-line[data-diff-type="0"]').length,
      delRows: c.querySelectorAll('.code-line[data-diff-type="1"]').length,
      ctxRows: c.querySelectorAll('.code-line[data-diff-type="2"]').length,
      banners: c.querySelectorAll('.csg-expand-banner').length,
      lineCountText: c.querySelector('[data-testid="diff-line-count"]')?.textContent || ''
    }));

    /* Real click on Split toggle */
    document.getElementById('csg-diff-btn-split').click();
    const splitRows = document.querySelectorAll('.csg-split-row').length;

    /* Real click on file tree row to open actual file in code viewer */
    const openBtn = document.querySelector('[data-action="editor.tree.open_file"][data-uri="src/uikit/editor/csg_uikit_editor.h"]');
    openBtn.click();
    const codeLines = document.querySelectorAll('.csg-codeblock .code-line').length;
    const breadcrumb = document.querySelector('nav[aria-label="Breadcrumb"]')?.textContent || '';

    return {
      cards: cardSummary,
      splitRows,
      codeViewerLines: codeLines,
      breadcrumb
    };
  })()`
});

const out = res.result.value;
assert.equal(out.cards.length, 3);
assert.ok(out.cards[2].addRows > 0 && out.cards[2].delRows > 0, 'expected real hunks between csg_uikit.h and csg_uikit_editor.h');
assert.ok(out.splitRows > 0, 'expected split diff rows after clicking Split');
assert.ok(out.codeViewerLines >= 80, 'expected full csg_uikit_editor.h opened in file viewer');

console.log('LIVE_REVIEW_PROOF PASS:', JSON.stringify(out));

ws.close();
chrome.kill();
srv.close();
fs.rmSync('/tmp/csg-ed-review', { recursive: true, force: true });
process.exit(0);
