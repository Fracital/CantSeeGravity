/*
 * Antigravity Browser, Webview & Computer Actuator runtime.
 * Pure vanilla ES module (zero npm, zero bundler).
 *
 * Grounded in:
 *   - parity/reverse/asar/dist/wcvIpcHandlers.js (26 wcv:* channels)
 *   - parity/reverse/asar/dist/wcvZOrderController.js (CDP mouse/key/text/capturePage)
 *   - parity/reverse/asar/dist/preload.js (window.agyComputerPreview, script-jail:*)
 *   - parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js (15 verbs, 5 outcomes)
 *   - parity/reverse/asar/dist/{scriptJailLockdown,guestPermissionPolicy,webviewPopupSecurity}.js
 */

/** Verbatim from parity/reverse/asar/dist/guestPermissionPolicy.js L16-21 */
export const AGENT_DENIED_PERMISSIONS = Object.freeze(new Set([
  'fullscreen',
  'automatic-fullscreen',
  'pointerLock',
  'keyboardLock',
]));

/** Verbatim from parity/reverse/asar/dist/webviewPopupSecurity.js L25-30 */
export const POPUP_TITLE_SECURITY_LABELS = Object.freeze({
  secure: '',
  insecure: 'Not secure',
  dangerous: '\u26A0 Not secure',
  neutral: '',
});

/** Verbatim from parity/reverse/asar/dist/scriptJailLockdown.js L22 */
export const SCRIPT_JAIL_LOCKDOWN_CSP =
  "default-src 'none'; script-src 'unsafe-eval'; worker-src blob:; connect-src 'none';";

/** Verbatim from parity/reverse/asar/dist/computerActuator/computerActuatorHandler.js L5124-5132 */
export const ACTUATOR_OUTCOMES = Object.freeze([
  'found',
  'denied',
  'blocked_by_user',
  'hosted_by_denied',
  'not_found',
]);

const DANGEROUS_SCHEMES = new Set(['javascript:', 'data:', 'vbscript:', 'file:']);

export function validateWebviewNavigationUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { allowed: false, dangerous: false, scheme: '', normalized: '' };
  if (trimmed === 'about:blank' || trimmed === 'about:srcdoc') {
    return { allowed: true, dangerous: false, scheme: 'about:', normalized: trimmed, security: 'neutral' };
  }
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    const scheme = parsed.protocol.toLowerCase();
    if (DANGEROUS_SCHEMES.has(scheme)) {
      return { allowed: false, dangerous: true, scheme, normalized: withScheme, security: 'dangerous' };
    }
    if (scheme !== 'http:' && scheme !== 'https:') {
      return { allowed: false, dangerous: true, scheme, normalized: withScheme, security: 'dangerous' };
    }
    const security = scheme === 'https:' ? 'secure' : 'insecure';
    return { allowed: true, dangerous: false, scheme, normalized: parsed.href, security };
  } catch {
    return { allowed: false, dangerous: false, scheme: '', normalized: withScheme, security: 'neutral' };
  }
}

export function shouldDenyGuestPermission(permission, isAgentControlled) {
  return Boolean(isAgentControlled) && AGENT_DENIED_PERMISSIONS.has(permission);
}

const DEFAULT_SANDBOX_SRCDOC = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; color: #111; line-height: 1.5; }
  .card { border: 1px solid #d4d4d8; border-radius: 10px; padding: 16px; margin-bottom: 16px; background: #fafafa; }
  input { padding: 8px 10px; border: 1px solid #a1a1aa; border-radius: 6px; width: 260px; }
  button { padding: 8px 14px; border-radius: 6px; border: 0; background: #111; color: #fff; cursor: pointer; }
  .spacer { height: 700px; background: linear-gradient(#f4f4f5, #e4e4e7); border-radius: 8px; padding: 16px; }
</style>
</head>
<body>
  <div class="card">
    <h2 style="margin-top:0;">Sandbox Preview Target</h2>
    <p data-click-status>Clicks: 0</p>
    <button data-demo-btn type="button">Click Target</button>
    <div style="margin-top:12px;">
      <input data-demo-input type="text" placeholder="Type target..." />
    </div>
  </div>
  <div class="spacer">Scrollable viewport region (for wcv:send-mouse wheel / axScroll)</div>
  <script>
    let clicks = 0;
    document.querySelector('[data-demo-btn]').addEventListener('click', () => {
      clicks++;
      document.querySelector('[data-click-status]').textContent = 'Clicks: ' + clicks;
    });
  </script>
</body>
</html>`;

export class BrowserActuatorController {
  constructor(opts) {
    this.iframe = opts.iframe;
    this.urlInput = opts.urlInput;
    this.dangerousSchemeEl = opts.dangerousSchemeEl;
    this.securityBadgeEl = opts.securityBadgeEl;
    this.cursorOverlay = opts.cursorOverlay;
    this.cursorPointer = opts.cursorPointer;
    this.cursorRipple = opts.cursorRipple;
    this.cursorPillLabel = opts.cursorPillLabel;
    this.onLog = opts.onLog || (() => {});

    this.tabs = new Map();
    this.activeTabKey = 'tab-1';
      this.tabs.set(this.activeTabKey, {
      url: 'about:srcdoc',
      history: ['about:srcdoc'],
      historyIndex: 0,
      agentControlling: false,
      muted: false,
    });
    this.activeJailWorker = null;
    this.panelEl = opts.panelEl || null;
    this.tabStripEl = opts.tabStripEl || null;
    const rawMode = opts.mode || 'local';
    this.mode = rawMode === 'remote' ? 'devbox-remote' : rawMode;
    this.remoteBaseUrl = (opts.remoteBaseUrl || 'https://cantseegravity.env.int.eli.gift').replace(/\/+$/, '');
    this.remoteSessionId = opts.remoteSessionId || 'devbox-default';
    this.stompBaseUrl = (opts.stompBaseUrl || '/stomp').replace(/\/+$/, '');
    this.stompRelayUrl = opts.stompRelayUrl || 'wss://wisp.baby/';
    this.stompController = null;
    this.stompTransport = null;
    this.stompReady = false;
    this.frameImgEl = opts.frameImgEl || null;
    this.frameCanvasEl = opts.frameCanvasEl || null;
    this.leaseIndicatorEl = opts.leaseIndicatorEl || null;
    this.leaseBtnEl = opts.leaseBtnEl || null;
    this.controlLease = { holder: 'user', active: false, expiresAt: 0 };
    this._eventSource = null;
    this._streamAbort = null;
    this._pendingFrameDataUrl = null;
    this._frameRafId = 0;
    this.paneState = {
      open: true,
      widthPx: 628.8,
      tabStripScrollLeft: 0,
      stageScrollTop: 0,
    };
    this._restorePaneState();
    this._renderControlLease();
  }

  _isDevboxRemote() {
    return this.mode === 'devbox-remote' || this.mode === 'remote';
  }

  _renderControlLease() {
    const isRemote = this._isDevboxRemote();
    const isStomp = this.mode === 'stomp-web';
    const holder = this.controlLease.holder || 'user';
    const active = Boolean(this.controlLease.active);
    const agentHeld = active && holder !== 'user';
    if (this.leaseIndicatorEl) {
      this.leaseIndicatorEl.dataset.browserMode = this.mode;
      this.leaseIndicatorEl.dataset.leaseHolder = holder;
      this.leaseIndicatorEl.dataset.leaseActive = active ? 'true' : 'false';
      if (isRemote) {
        this.leaseIndicatorEl.textContent = agentHeld
          ? 'SSH: devbox | Devbox / Agent'
          : 'SSH: devbox | User Control';
      } else if (isStomp) {
        this.leaseIndicatorEl.textContent = `STOMP Web | ${this.stompRelayUrl}`;
      } else {
        this.leaseIndicatorEl.textContent = active ? `Local | Lease: ${holder}` : 'Local | Interactive';
      }
    }
    if (this.leaseBtnEl) {
      this.leaseBtnEl.hidden = !isRemote;
      this.leaseBtnEl.textContent = agentHeld ? 'Take Control' : 'Devbox / Agent';
    }
  }

  setControlLease(lease = {}) {
    this.controlLease = {
      holder: String(lease.holder || 'user'),
      active: Boolean(lease.active),
      expiresAt: Number(lease.expiresAt || (lease.ttlMs ? Date.now() + Number(lease.ttlMs) : 0)),
    };
    const tab = this.tabs.get(this.activeTabKey);
    if (tab) {
      tab.agentControlling = this.controlLease.active && this.controlLease.holder !== 'user';
    }
    this._renderControlLease();
    this._log('browser:control-lease', this.controlLease);
    return { ok: true, lease: { ...this.controlLease } };
  }

  async requestControlLease(nextHolder) {
    const holder = nextHolder === 'agent' ? 'agent' : 'user';
    const res = await this._remoteApi('lease', {
      session_id: this.remoteSessionId,
      holder,
      action: holder === 'user' ? 'take_control' : 'release_to_agent',
    });
    this.setControlLease({ holder, active: holder === 'agent' });
    return { ok: res.ok, status: res.status, lease: { ...this.controlLease } };
  }

  async toggleControlLease() {
    const agentHeld = this.controlLease.active && this.controlLease.holder !== 'user';
    return this.requestControlLease(agentHeld ? 'user' : 'agent');
  }

  async initStompWeb(opts = {}) {
    if (opts.stompBaseUrl) this.stompBaseUrl = String(opts.stompBaseUrl).replace(/\/+$/, '');
    if (opts.stompRelayUrl) this.stompRelayUrl = String(opts.stompRelayUrl);
    if (this.stompReady && this.stompController) {
      return { ok: true, relay: this.stompRelayUrl, cached: true };
    }
    try {
      const [ctrlMod, wispMod] = await Promise.all([
        import(`${this.stompBaseUrl}/controller.mjs`).catch(() => null),
        import(`${this.stompBaseUrl}/holywisp.mjs`).catch(() => null),
      ]);
      const WispTransport = wispMod?.HolyWispTransport || wispMod?.default || null;
      if (typeof WispTransport === 'function') {
        this.stompTransport = new WispTransport(this.stompRelayUrl);
      }
      const StompController = ctrlMod?.Controller || ctrlMod?.default || null;
      if (typeof StompController === 'function') {
        this.stompController = new StompController({
          wisp: this.stompRelayUrl,
          transport: this.stompTransport || undefined,
          prefix: `${this.stompBaseUrl}/service/`,
        });
      }
      this.stompReady = true;
      this._renderControlLease();
      this._log('stomp-web:init', { ok: true, relay: this.stompRelayUrl, hasController: Boolean(this.stompController) });
      return { ok: true, relay: this.stompRelayUrl, hasController: Boolean(this.stompController) };
    } catch (err) {
      this._log('stomp-web:init', { ok: false, error: String(err) });
      return { ok: false, error: String(err) };
    }
  }

  resolveStompUrl(targetUrl) {
    if (this.stompController) {
      if (typeof this.stompController.encodeUrl === 'function') {
        return this.stompController.encodeUrl(targetUrl);
      }
      if (typeof this.stompController.url === 'function') {
        return this.stompController.url(targetUrl);
      }
    }
    return `${this.stompBaseUrl}/service/${encodeURIComponent(targetUrl)}?wisp=${encodeURIComponent(this.stompRelayUrl)}`;
  }

  setTransportMode(mode, opts = {}) {
    const normalized = mode === 'remote' ? 'devbox-remote' : mode;
    const prevRemote = this._isDevboxRemote();
    this.mode = normalized === 'devbox-remote' || normalized === 'stomp-web' ? normalized : 'local';
    if (opts.remoteBaseUrl) {
      this.remoteBaseUrl = String(opts.remoteBaseUrl).replace(/\/+$/, '');
    }
    if (opts.sessionId) {
      this.remoteSessionId = String(opts.sessionId);
    }
    if (opts.stompRelayUrl) {
      this.stompRelayUrl = String(opts.stompRelayUrl);
    }
    if (opts.stompBaseUrl) {
      this.stompBaseUrl = String(opts.stompBaseUrl).replace(/\/+$/, '');
    }
    const isRemote = this._isDevboxRemote();
    if (prevRemote && !isRemote) {
      this.stopRemoteStream();
    }
    if (this.panelEl) {
      this.panelEl.dataset.browserMode = this.mode;
    }
    if (this.iframe) {
      this.iframe.hidden = isRemote;
    }
    if (this.frameImgEl) {
      this.frameImgEl.hidden = !isRemote || Boolean(this.frameCanvasEl);
    }
    if (this.frameCanvasEl) {
      this.frameCanvasEl.hidden = !isRemote;
    }
    if (this.mode === 'stomp-web') {
      void this.initStompWeb();
    }
    this._renderControlLease();
    this._log('browser:transport-mode', {
      mode: this.mode,
      remoteBaseUrl: this.remoteBaseUrl,
      stompRelayUrl: this.stompRelayUrl,
      sessionId: this.remoteSessionId,
    });
    return { ok: true, mode: this.mode, remoteBaseUrl: this.remoteBaseUrl, stompRelayUrl: this.stompRelayUrl };
  }

  _scheduleRemoteFrame(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return;
    this._pendingFrameDataUrl = dataUrl;
    if (this._frameRafId) return;
    const flush = () => {
      this._frameRafId = 0;
      const next = this._pendingFrameDataUrl;
      this._pendingFrameDataUrl = null;
      if (next) this._applyRemoteFrame(next);
    };
    if (typeof requestAnimationFrame === 'function') {
      this._frameRafId = requestAnimationFrame(flush);
    } else {
      flush();
    }
  }

  _applyRemoteFrame(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return;
    if (this.frameImgEl) {
      this.frameImgEl.src = dataUrl;
    }
    if (this.frameCanvasEl && typeof Image !== 'undefined') {
      const ctx = this.frameCanvasEl.getContext?.('2d');
      if (ctx) {
        const img = new Image();
        img.onload = () => {
          this.frameCanvasEl.width = img.naturalWidth || this.frameCanvasEl.width || 1280;
          this.frameCanvasEl.height = img.naturalHeight || this.frameCanvasEl.height || 720;
          ctx.drawImage(img, 0, 0, this.frameCanvasEl.width, this.frameCanvasEl.height);
        };
        img.src = dataUrl;
      }
    }
  }

  _handleStreamPayload(rawPayload) {
    if (!rawPayload) return;
    let data = rawPayload;
    if (typeof rawPayload === 'string') {
      try {
        data = JSON.parse(rawPayload);
      } catch {
        if (rawPayload.startsWith('data:image/')) {
          this._scheduleRemoteFrame(rawPayload);
        }
        return;
      }
    }
    if (data && (data.dataUrl || data.frame)) {
      this._scheduleRemoteFrame(data.dataUrl || data.frame);
    }
    if (data && data.lease) {
      this.setControlLease(data.lease);
    }
    if (data && typeof data.url === 'string' && this.urlInput) {
      this.urlInput.value = data.url;
    }
  }

  stopRemoteStream() {
    if (this._eventSource) {
      try { this._eventSource.close(); } catch {}
      this._eventSource = null;
    }
    if (this._streamAbort) {
      try { this._streamAbort.abort(); } catch {}
      this._streamAbort = null;
    }
    if (this._frameRafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._frameRafId);
      this._frameRafId = 0;
    }
    this._pendingFrameDataUrl = null;
  }

  async startRemoteStream(tabKey = this.activeTabKey) {
    if (!this._isDevboxRemote()) return { ok: false, reason: 'not-devbox-remote' };
    this.stopRemoteStream();
    const streamUrl = `${this.remoteBaseUrl}/api/browser/stream?session_id=${encodeURIComponent(this.remoteSessionId)}&tab=${encodeURIComponent(tabKey)}`;
    if (typeof EventSource === 'function') {
      const es = new EventSource(streamUrl, { withCredentials: true });
      this._eventSource = es;
      es.onmessage = (ev) => this._handleStreamPayload(ev.data);
      es.addEventListener('frame', (ev) => this._handleStreamPayload(ev.data));
      es.addEventListener('lease', (ev) => this._handleStreamPayload(ev.data));
      es.onerror = () => {
        this._log('browser:remote-stream', { status: 'reconnecting', url: streamUrl });
      };
      this._log('browser:remote-stream', { transport: 'EventSource', url: streamUrl });
      return { ok: true, transport: 'EventSource', url: streamUrl };
    }
    if (typeof fetch === 'function') {
      const ac = typeof AbortController === 'function' ? new AbortController() : null;
      this._streamAbort = ac;
      try {
        const resp = await fetch(streamUrl, {
          method: 'GET',
          credentials: 'include',
          signal: ac ? ac.signal : undefined,
        });
        if (!resp.ok) return { ok: false, status: resp.status };
        if (resp.body && typeof resp.body.getReader === 'function') {
          const reader = resp.body.getReader();
          const dec = new TextDecoder();
          let buf = '';
          (async () => {
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buf += dec.decode(value, { stream: true });
                const lines = buf.split('\n');
                buf = lines.pop() || '';
                for (const line of lines) {
                  const trimmed = line.trim();
                  if (trimmed.startsWith('data:')) {
                    this._handleStreamPayload(trimmed.slice(5).trim());
                  } else if (trimmed.startsWith('{')) {
                    this._handleStreamPayload(trimmed);
                  }
                }
              }
            } catch {}
          })();
          return { ok: true, transport: 'ReadableStream', url: streamUrl };
        }
        const txt = await resp.text();
        this._handleStreamPayload(txt);
        return { ok: true, transport: 'fetch', url: streamUrl };
      } catch (err) {
        return { ok: false, error: String(err) };
      }
    }
    return { ok: false, reason: 'no-stream-transport' };
  }

  async _remoteApi(pathSuffix, payload = null, method = 'POST') {
    const url = `${this.remoteBaseUrl}/api/browser/${pathSuffix.replace(/^\/+/, '')}`;
    const init = {
      method,
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    };
    if (payload !== null && method !== 'GET') {
      init.body = JSON.stringify({ session_id: this.remoteSessionId, sessionId: this.remoteSessionId, ...payload });
    }
    try {
      const resp = await fetch(url, init);
      const text = await resp.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (_) {}
      if (data && (data.dataUrl || data.frame)) {
        this._scheduleRemoteFrame(data.dataUrl || data.frame);
      }
      if (data && data.lease) {
        this.setControlLease(data.lease);
      }
      return { ok: resp.ok, status: resp.status, data };
    } catch (err) {
      return { ok: false, status: 0, error: String(err) };
    }
  }

  async fetchRemoteFrame(tabKey = this.activeTabKey) {
    if (!this._isDevboxRemote()) return { ok: false, reason: 'not-remote-mode' };
    const q = `frame?session_id=${encodeURIComponent(this.remoteSessionId)}&tab=${encodeURIComponent(tabKey)}`;
    const res = await this._remoteApi(q, null, 'GET');
    this._log('browser:remote-frame', { ok: res.ok, status: res.status, tabKey });
    return res;
  }

  _restorePaneState() {
    try {
      const raw = globalThis.localStorage?.getItem('csg.browser.paneState');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (typeof parsed.open === 'boolean') this.paneState.open = parsed.open;
      if (typeof parsed.widthPx === 'number' && parsed.widthPx >= 360 && parsed.widthPx <= 1400) {
        this.paneState.widthPx = Math.round(parsed.widthPx * 10) / 10;
      }
      if (typeof parsed.tabStripScrollLeft === 'number' && parsed.tabStripScrollLeft >= 0) {
        this.paneState.tabStripScrollLeft = parsed.tabStripScrollLeft;
      }
      if (typeof parsed.stageScrollTop === 'number' && parsed.stageScrollTop >= 0) {
        this.paneState.stageScrollTop = parsed.stageScrollTop;
      }
    } catch {
      /* ignore storage errors */
    }
    this._applyPaneState();
  }

  _persistPaneState() {
    try {
      globalThis.localStorage?.setItem('csg.browser.paneState', JSON.stringify(this.paneState));
    } catch {
      /* ignore storage errors */
    }
  }

  _applyPaneState() {
    if (this.panelEl) {
      this.panelEl.hidden = !this.paneState.open;
      this.panelEl.style.width = `${this.paneState.widthPx}px`;
      this.panelEl.style.flexBasis = `${this.paneState.widthPx}px`;
    }
    if (this.tabStripEl) {
      this.tabStripEl.scrollLeft = this.paneState.tabStripScrollLeft;
    }
  }

  setPaneOpen(open) {
    this.paneState.open = Boolean(open);
    this._applyPaneState();
    this._persistPaneState();
    this._log('browser:pane-open', { open: this.paneState.open });
    return { ok: true, open: this.paneState.open };
  }

  resizePane(widthPx) {
    const clamped = Math.max(360, Math.min(1400, Math.round(Number(widthPx) * 10) / 10));
    if (!Number.isFinite(clamped)) return { ok: false };
    this.paneState.widthPx = clamped;
    this._applyPaneState();
    this._persistPaneState();
    this._log('browser:pane-resize', { widthPx: clamped });
    return { ok: true, widthPx: clamped };
  }

  setTabStripScroll(scrollLeft) {
    const val = Math.max(0, Math.round(Number(scrollLeft) || 0));
    this.paneState.tabStripScrollLeft = val;
    if (this.tabStripEl) this.tabStripEl.scrollLeft = val;
    this._persistPaneState();
    return { ok: true, scrollLeft: val };
  }

  _log(channel, detail) {
    this.onLog(`[${new Date().toISOString().slice(11, 23)}] ${channel} ${JSON.stringify(detail)}`);
  }

  _getDoc() {
    try { return this.iframe.contentDocument || null; } catch { return null; }
  }

  _getWin() {
    try { return this.iframe.contentWindow || null; } catch { return null; }
  }

  _showCursor(x, y, label, pulse = false) {
    if (!this.cursorOverlay) return;
    this.cursorOverlay.dataset.active = 'true';
    this.cursorPointer.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    if (label && this.cursorPillLabel) this.cursorPillLabel.textContent = label;
    if (this.cursorRipple) {
      this.cursorRipple.dataset.pulse = pulse ? 'true' : 'false';
      if (pulse) {
        setTimeout(() => { this.cursorRipple.dataset.pulse = 'false'; }, 260);
      }
    }
  }

  /** REAL: wcv:navigate */
  async navigate(tabKey, rawUrl) {
    const check = validateWebviewNavigationUrl(rawUrl);
    if (!check.allowed) {
      if (check.dangerous && this.dangerousSchemeEl) {
        this.dangerousSchemeEl.textContent = check.scheme;
        this.dangerousSchemeEl.hidden = false;
        if (this.dangerousSchemeEl.parentElement?.id === 'browser-url-display') {
          this.dangerousSchemeEl.parentElement.hidden = false;
        }
      }
      this._log('wcv:navigate', { status: 'blocked', reason: 'invalid-or-dangerous-scheme', rawUrl });
      return { ok: false, impl: 'REAL', blocked: true, scheme: check.scheme };
    }
    if (this.dangerousSchemeEl) {
      this.dangerousSchemeEl.hidden = true;
      if (this.dangerousSchemeEl.parentElement?.id === 'browser-url-display') {
        this.dangerousSchemeEl.parentElement.hidden = true;
      }
    }
    if (this.securityBadgeEl) {
      this.securityBadgeEl.dataset.state = check.security;
      this.securityBadgeEl.textContent = POPUP_TITLE_SECURITY_LABELS[check.security] || '';
    }
    const tab = this.tabs.get(tabKey);
    if (!tab) {
      this._log('wcv:navigate', { status: 'error', reason: 'tab-not-found', tabKey });
      return { ok: false, impl: 'REAL', error: 'tab_not_found' };
    }
    tab.url = check.normalized;
    tab.history = tab.history.slice(0, tab.historyIndex + 1);
    tab.history.push(check.normalized);
    tab.historyIndex = tab.history.length - 1;
    if (this.urlInput) this.urlInput.value = check.normalized;
    if (this._isDevboxRemote()) {
      const remoteRes = await this._remoteApi('navigate', { tabKey, url: check.normalized });
      this._log('wcv:navigate', { impl: 'REAL', mode: 'devbox-remote', tabKey, url: check.normalized, status: remoteRes.status });
      return { ok: remoteRes.ok, impl: 'REAL', mode: 'devbox-remote', url: check.normalized, status: remoteRes.status };
    }
    if (this.mode === 'stomp-web' && check.normalized !== 'about:srcdoc' && check.normalized !== 'about:blank') {
      await this.initStompWeb();
      const proxiedUrl = this.resolveStompUrl(check.normalized);
      this.iframe.removeAttribute('srcdoc');
      this.iframe.src = proxiedUrl;
      this._log('wcv:navigate', { impl: 'REAL', mode: 'stomp-web', tabKey, url: check.normalized, proxiedUrl });
      return { ok: true, impl: 'REAL', mode: 'stomp-web', url: check.normalized, proxiedUrl };
    }
    if (check.normalized === 'about:srcdoc') {
      this.iframe.removeAttribute('src');
      this.iframe.srcdoc = DEFAULT_SANDBOX_SRCDOC;
    } else {
      this.iframe.removeAttribute('srcdoc');
      this.iframe.src = check.normalized;
    }
    this._log('wcv:navigate', { impl: 'REAL', tabKey, url: check.normalized, security: check.security });
    return { ok: true, impl: 'REAL', url: check.normalized };
  }

  /** REAL: wcv:control */
  control(tabKey, action) {
    const tab = this.tabs.get(tabKey);
    if (!tab) {
      this._log('wcv:control', { impl: 'REAL', status: 'error', reason: 'tab-not-found', tabKey, action });
      return { ok: false, impl: 'REAL', error: 'tab_not_found' };
    }
    if (this._isDevboxRemote()) {
      if ((action === 'goBack' || action === 'back') && tab.historyIndex > 0) {
        tab.historyIndex--;
        tab.url = tab.history[tab.historyIndex];
        if (this.urlInput) this.urlInput.value = tab.url;
      } else if ((action === 'goForward' || action === 'forward') && tab.historyIndex + 1 < tab.history.length) {
        tab.historyIndex++;
        tab.url = tab.history[tab.historyIndex];
        if (this.urlInput) this.urlInput.value = tab.url;
      }
      const isNavAction = action === 'goBack' || action === 'back' || action === 'goForward' || action === 'forward' || action === 'reload';
      this._log('wcv:control', { impl: 'REAL', mode: 'devbox-remote', tabKey, action });
      if (isNavAction) {
        return this._remoteApi('navigate', { tabKey, action, url: tab.url });
      }
      return this._remoteApi('control', { tabKey, action });
    }
    const win = this._getWin();
    switch (action) {
      case 'goBack':
      case 'back':
        if (tab.historyIndex > 0) {
          tab.historyIndex--;
          return this.navigate(tabKey, tab.history[tab.historyIndex]);
        }
        break;
      case 'goForward':
      case 'forward':
        if (tab.historyIndex + 1 < tab.history.length) {
          tab.historyIndex++;
          return this.navigate(tabKey, tab.history[tab.historyIndex]);
        }
        break;
      case 'reload':
        if (tab.url === 'about:srcdoc') this.iframe.srcdoc = DEFAULT_SANDBOX_SRCDOC;
        else if (win) win.location.reload();
        break;
      case 'stop':
        win?.stop?.();
        break;
      case 'mute':
        tab.muted = true;
        break;
      case 'unmute':
        tab.muted = false;
        break;
      case 'paste':
        if (tab.agentControlling) {
          this._log('wcv:control', { impl: 'REAL', action, blocked: 'agent-owned-clipboard-policy' });
          return { ok: false, impl: 'REAL', blocked: true };
        }
        break;
      default:
        break;
    }
    this._log('wcv:control', { impl: 'REAL', tabKey, action });
    return { ok: true, impl: 'REAL', action };
  }

  _getTargetOrigin(tabKey) {
    const tab = this.tabs.get(tabKey);
    if (!tab || !tab.url) return null;
    try {
      const u = new URL(tab.url);
      if (u.protocol === 'http:' || u.protocol === 'https:') return u.origin;
    } catch {
      return null;
    }
    return null;
  }

  /** REAL: wcv:send-mouse (click, move, wheel/scroll) */
  async sendMouse(tabKey, params) {
    const { type = 'click', x = 60, y = 110, deltaX = 0, deltaY = 0, button = 0 } = params || {};
    this._showCursor(x, y, `wcv:send-mouse (${type})`, type === 'click' || type === 'mousePressed');
    if (this._isDevboxRemote()) {
      const remoteRes = await this._remoteApi('input', {
        tabKey,
        kind: type === 'mouseWheel' || type === 'wheel' ? 'wheel' : 'pointer',
        type,
        x,
        y,
        deltaX,
        deltaY,
        button,
      });
      this._log('wcv:send-mouse', { impl: 'REAL', mode: 'devbox-remote', type, x, y, status: remoteRes.status });
      return { ok: remoteRes.ok, impl: 'REAL', mode: 'devbox-remote', status: remoteRes.status };
    }
    const doc = this._getDoc();
    const win = this._getWin();
    if (!doc || !win) {
      const origin = this._getTargetOrigin(tabKey);
      if (!origin) return { ok: false, impl: 'REAL', reason: 'cross-origin-no-target-origin' };
      win?.postMessage({ channel: 'wcv:send-mouse', tabKey, params }, origin);
      this._log('wcv:send-mouse', { impl: 'REAL', transport: 'postMessage-cross-origin', ...params });
      return { ok: true, impl: 'REAL', transport: 'postMessage' };
    }
    const target = doc.elementFromPoint(x, y) || doc.body;
    if (type === 'mouseWheel' || type === 'wheel') {
      target.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaX, deltaY }));
      win.scrollBy({ left: deltaX, top: deltaY, behavior: 'smooth' });
      this._log('wcv:send-mouse', { impl: 'REAL', action: 'wheel', x, y, deltaX, deltaY, scrollY: Math.round(win.scrollY) });
      return { ok: true, impl: 'REAL', action: 'wheel', scrollY: win.scrollY };
    }
    const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, button };
    if (type === 'click') {
      target.dispatchEvent(new MouseEvent('mousemove', init));
      target.dispatchEvent(new MouseEvent('mousedown', init));
      target.focus?.();
      target.dispatchEvent(new MouseEvent('mouseup', init));
      target.dispatchEvent(new MouseEvent('click', init));
    } else {
      target.dispatchEvent(new MouseEvent(type, init));
    }
    this._log('wcv:send-mouse', { impl: 'REAL', action: type, x, y, targetTag: target.tagName });
    return { ok: true, impl: 'REAL', targetTag: target.tagName };
  }

  /** REAL: wcv:send-key (omits synthetic Meta+V paste per wcvZOrderController.js L149-151) */
  async sendKey(tabKey, params) {
    const { key = 'Enter', code = 'Enter', metaKey = false, ctrlKey = false } = params || {};
    if ((metaKey || ctrlKey) && (key.toLowerCase() === 'v' || code === 'KeyV')) {
      this._log('wcv:send-key', { impl: 'REAL', blocked: 'synthetic-paste-disallowed' });
      return { ok: false, impl: 'REAL', blocked: true };
    }
    if (this._isDevboxRemote()) {
      const remoteRes = await this._remoteApi('input', {
        tabKey,
        kind: 'keyboard',
        type: 'keyDown',
        key,
        code,
        metaKey,
        ctrlKey,
      });
      this._log('wcv:send-key', { impl: 'REAL', mode: 'devbox-remote', key, code, status: remoteRes.status });
      return { ok: remoteRes.ok, impl: 'REAL', mode: 'devbox-remote', key, status: remoteRes.status };
    }
    const doc = this._getDoc();
    if (!doc) {
      const origin = this._getTargetOrigin(tabKey);
      if (!origin) return { ok: false, impl: 'REAL', reason: 'cross-origin-no-target-origin' };
      this._getWin()?.postMessage({ channel: 'wcv:send-key', tabKey, params }, origin);
      return { ok: true, impl: 'REAL', transport: 'postMessage' };
    }
    const target = doc.activeElement || doc.body;
    const init = { key, code, metaKey, ctrlKey, bubbles: true, cancelable: true };
    target.dispatchEvent(new KeyboardEvent('keydown', init));
    target.dispatchEvent(new KeyboardEvent('keyup', init));
    this._log('wcv:send-key', { impl: 'REAL', key, code, targetTag: target.tagName });
    return { ok: true, impl: 'REAL', key, targetTag: target.tagName };
  }

  /** REAL: wcv:insert-text */
  async insertText(tabKey, text) {
    if (this._isDevboxRemote()) {
      const remoteRes = await this._remoteApi('input', {
        tabKey,
        kind: 'text',
        text: String(text || ''),
      });
      this._log('wcv:insert-text', { impl: 'REAL', mode: 'devbox-remote', len: String(text || '').length, status: remoteRes.status });
      return { ok: remoteRes.ok, impl: 'REAL', mode: 'devbox-remote', value: String(text || ''), status: remoteRes.status };
    }
    const doc = this._getDoc();
    if (!doc) {
      const origin = this._getTargetOrigin(tabKey);
      if (!origin) return { ok: false, impl: 'REAL', reason: 'cross-origin-no-target-origin' };
      this._getWin()?.postMessage({ channel: 'wcv:insert-text', tabKey, text }, origin);
      return { ok: true, impl: 'REAL', transport: 'postMessage' };
    }
    let target = doc.activeElement;
    if (!target || (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA' && !target.isContentEditable)) {
      target = doc.querySelector('input, textarea, [contenteditable="true"]');
      target?.focus?.();
    }
    if (!target) {
      this._log('wcv:insert-text', { impl: 'REAL', ok: false, reason: 'no-editable-target' });
      return { ok: false, impl: 'REAL', reason: 'no-editable-target' };
    }
    if ('value' in target) {
      target.value += String(text);
      target.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (target.isContentEditable) {
      target.textContent += String(text);
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    this._log('wcv:insert-text', { impl: 'REAL', text, targetTag: target.tagName });
    return { ok: true, impl: 'REAL', value: target.value ?? target.textContent };
  }

  /** REAL: wcv:capture-page */
  async capturePage(tabKey) {
    if (this._isDevboxRemote()) {
      const remoteRes = await this.fetchRemoteFrame(tabKey);
      const dataUrl = remoteRes.data?.dataUrl || remoteRes.data?.frame || null;
      return { ok: Boolean(remoteRes.ok && dataUrl), impl: 'REAL', mode: 'devbox-remote', dataUrl, status: remoteRes.status };
    }
    const doc = this._getDoc();
    const w = Math.max(320, Math.round(this.iframe.clientWidth || 620));
    const h = Math.max(240, Math.round(this.iframe.clientHeight || 480));
    if (!doc) {
      this._log('wcv:capture-page', { impl: 'DESIGN', reason: 'cross-origin iframe requires CDP Page.captureScreenshot' });
      return { ok: false, impl: 'DESIGN', reason: 'cross-origin-requires-cdp' };
    }
    const serialized = new XMLSerializer().serializeToString(doc.documentElement);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
      `<foreignObject width="100%" height="100%">${serialized}</foreignObject></svg>`;
    const dataSvgUrl = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataSvgUrl;
      });
      ctx.drawImage(img, 0, 0);
      const dataUrl = canvas.toDataURL('image/png');
      this._log('wcv:capture-page', { impl: 'REAL', tabKey, width: w, height: h, bytes: dataUrl.length });
      return { ok: true, impl: 'REAL', width: w, height: h, dataUrl };
    } catch {
      // Fallback: rasterize visible DOM boxes & text directly onto clean Canvas (never tainted)
      const rootRect = doc.documentElement.getBoundingClientRect();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      const els = doc.querySelectorAll('h1,h2,h3,p,button,input,div');
      for (const el of els) {
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const rx = r.left - rootRect.left;
        const ry = r.top - rootRect.top;
        const cs = doc.defaultView?.getComputedStyle(el);
        if (cs && cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)') {
          ctx.fillStyle = cs.backgroundColor;
          ctx.fillRect(rx, ry, r.width, r.height);
        }
        const label = el.tagName === 'INPUT' ? (el.value || el.placeholder || '') :
          (el.children.length === 0 ? (el.textContent || '').trim() : '');
        if (label) {
          ctx.fillStyle = (cs && cs.color) || '#111111';
          ctx.font = (cs && cs.font) || '14px sans-serif';
          ctx.fillText(label.slice(0, 80), rx + 4, ry + Math.min(r.height - 4, 18));
        }
      }
      const dataUrl = canvas.toDataURL('image/png');
      this._log('wcv:capture-page', { impl: 'REAL', mode: 'dom-canvas', tabKey, width: w, height: h, bytes: dataUrl.length });
      return { ok: true, impl: 'REAL', mode: 'dom-canvas', width: w, height: h, dataUrl };
    }
  }

  /** REAL: script-jail:run / abort */
  async runScriptInJail(code) {
    this.abortScriptJail();
    const workerSrc = `
      self.onmessage = async (ev) => {
        try {
          const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
          const fn = new AsyncFunction('console', ev.data.code);
          const frozenConsole = Object.freeze({ log(){}, warn(){}, error(){} });
          const result = await fn(frozenConsole);
          self.postMessage({ ok: true, result });
        } catch (err) {
          self.postMessage({ ok: false, error: String(err) });
        }
      };
    `;
    const blob = new Blob([workerSrc], { type: 'application/javascript' });
    const blobUrl = URL.createObjectURL(blob);
    const worker = new Worker(blobUrl);
    this.activeJailWorker = worker;
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.abortScriptJail();
        resolve({ ok: false, impl: 'REAL', error: 'SCRIPT_TIMEOUT' });
      }, 2000);
      worker.onmessage = (ev) => {
        clearTimeout(timer);
        URL.revokeObjectURL(blobUrl);
        this.abortScriptJail();
        this._log('script-jail:run', { impl: 'REAL', ...ev.data });
        resolve({ impl: 'REAL', ...ev.data });
      };
      worker.postMessage({ code });
    });
  }

  abortScriptJail() {
    if (this.activeJailWorker) {
      this.activeJailWorker.terminate();
      this.activeJailWorker = null;
    }
  }

  /** Honest DESIGN handler for native OS computer actuator verbs */
  invokeComputerVerb(verb, payload = {}) {
    const res = {
      ok: false,
      impl: 'DESIGN',
      verb,
      outcome: 'not_found',
      reason: 'Native OS ComputerSurfaceDriver / ComputerViewerService gRPC not attached in browser-only context',
      payload,
    };
    this._log(`computer:${verb}`, res);
    return res;
  }
}

function init() {
  const byId = (id) => document.getElementById(id);
  const iframe = byId('browser-webview-frame');
  if (!iframe) return;
  const urlInput = byId('browser-url-input');
  const dangerousSchemeEl = byId('browser-url-dangerous-scheme');
  const securityBadgeEl = document.querySelector('[data-security-badge]');
  const cursorOverlay = byId('webview-agent-cursor-overlay');
  const cursorPointer = byId('webview-agent-cursor-pointer');
  const cursorRipple = byId('webview-agent-cursor-ripple');
  const cursorPillLabel = document.querySelector('[data-cursor-pill-label]');
  const logEl = document.querySelector('[data-act-log]');
  const shotImg = document.querySelector('[data-act-shot-img]');
  const downloadDrawer = byId('webview-download-drawer');
  const certPanel = byId('browser-cert-advanced-panel');
  const computerPane = byId('computer-live-pane');
  const siteDataDialog = byId('browser-site-data-dialog');
  const deviceChooser = byId('webview-device-chooser-bubble');
  const promptCard = byId('webview-prompt-card');
  const pickedActions = byId('webview-picked-element-actions');

  const ctrl = new BrowserActuatorController({
    iframe,
    urlInput,
    dangerousSchemeEl,
    securityBadgeEl,
    cursorOverlay,
    cursorPointer,
    cursorRipple,
    cursorPillLabel,
    panelEl: byId('browser-panel-root'),
    tabStripEl: byId('agy-browser-tabstrip'),
    onLog: (line) => {
      if (!logEl) return;
      logEl.textContent += line + '\n';
      logEl.scrollTop = logEl.scrollHeight;
    },
  });

  byId('agy-browser-tabstrip')?.addEventListener('scroll', (ev) => {
    ctrl.paneState.tabStripScrollLeft = Math.round(ev.currentTarget.scrollLeft);
    ctrl._persistPaneState();
  });

  window.agyWcvBrowser = {
    navigate: (tabKey, url) => ctrl.navigate(tabKey, url),
    control: (tabKey, action) => ctrl.control(tabKey, action),
    sendMouse: (tabKey, params) => ctrl.sendMouse(tabKey, params),
    sendKey: (tabKey, params) => ctrl.sendKey(tabKey, params),
    insertText: (tabKey, text) => ctrl.insertText(tabKey, text),
    capturePage: (tabKey) => ctrl.capturePage(tabKey),
    runScriptInJail: (code) => ctrl.runScriptInJail(code),
    abortScriptJail: () => ctrl.abortScriptJail(),
    setPaneOpen: (open) => ctrl.setPaneOpen(open),
    resizePane: (widthPx) => ctrl.resizePane(widthPx),
    setTabStripScroll: (scrollLeft) => ctrl.setTabStripScroll(scrollLeft),
    getPaneState: () => ({ ...ctrl.paneState }),
  };

  window.agyComputerPreview = {
    open: (opts) => ctrl.invokeComputerVerb('computer-preview:open', opts),
    close: () => ctrl.invokeComputerVerb('computer-preview:close'),
    renew: () => ctrl.invokeComputerVerb('computer-preview:renew'),
    stopAll: () => ctrl.invokeComputerVerb('computer-preview:stop-all'),
    closeGuide: () => ctrl.invokeComputerVerb('computer-permissions:close-guide'),
    getPermissions: () => ctrl.invokeComputerVerb('computer-permissions:get'),
    getAppPolicies: () => ctrl.invokeComputerVerb('computer-permissions:get-app-policies'),
    revokeAllAlways: () => ctrl.invokeComputerVerb('computer-permissions:revoke-all-always'),
  };

  void ctrl.navigate('tab-1', 'about:srcdoc');

  const runScreenshot = async () => {
    const res = await ctrl.capturePage('tab-1');
    if (res.ok && res.dataUrl && shotImg) {
      shotImg.src = res.dataUrl;
      shotImg.style.display = 'block';
    }
  };

  // All 31 C-descriptor event bindings wired 1:1 to their canonical dom_ids
  const acDropdown = byId('browser-autocomplete-dropdown');
  const setDropdownOpen = (open) => {
    if (acDropdown) acDropdown.dataset.open = open ? 'true' : 'false';
    if (urlInput) urlInput.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  byId('browser-url-bar')?.addEventListener('submit', (e) => {
    e.preventDefault();
    setDropdownOpen(false);
    void ctrl.navigate('tab-1', urlInput.value);
  });
  byId('browser-url-input')?.addEventListener('focus', (e) => {
    e.currentTarget.select?.();
  });
  byId('browser-url-input')?.addEventListener('keydown', (e) => {
    const isOpen = acDropdown?.dataset.open === 'true';
    if (e.key === 'Enter') {
      e.preventDefault();
      setDropdownOpen(false);
      void ctrl.navigate('tab-1', urlInput.value);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setDropdownOpen(true);
    } else if (e.key === 'Delete' && e.shiftKey && isOpen) {
      e.preventDefault();
      ctrl._log('browser:history-delete', { ok: true, source: 'keyboard' });
      setDropdownOpen(false);
    } else if (e.key === 'Escape') {
      if (isOpen) {
        e.preventDefault();
        e.stopPropagation();
        setDropdownOpen(false);
      } else {
        urlInput.blur();
      }
    }
  });
  byId('browser-url-input')?.addEventListener('input', () => {
    setDropdownOpen(urlInput.value.trim().length > 0);
    ctrl._log('browser:omnibox-input', { value: urlInput.value });
  });
  byId('browser-autocomplete-option')?.addEventListener('click', () => {
    setDropdownOpen(false);
    ctrl._log('browser:autocomplete-select', { url: 'http://127.0.0.1:3000' });
    void ctrl.navigate('tab-1', 'http://127.0.0.1:3000');
  });
  byId('browser-history-delete-item')?.addEventListener('click', (e) => {
    e.stopPropagation();
    ctrl._log('browser:history-delete', { ok: true });
  });
  byId('webview-url-bar-downloads')?.addEventListener('click', () => {
    downloadDrawer.dataset.open = downloadDrawer.dataset.open === 'true' ? 'false' : 'true';
    ctrl._log('webview:downloads-toggle', { open: downloadDrawer.dataset.open });
  });
  byId('webview-url-bar-draft-reopen')?.addEventListener('click', () => {
    ctrl._log('webview:draft-reopen', { ok: true });
  });
  byId('webview-url-bar-draft-discard')?.addEventListener('click', () => {
    ctrl._log('webview:draft-discard', { ok: true });
  });
  byId('webview-url-bar-inspect-button')?.addEventListener('click', () => {
    pickedActions.dataset.open = pickedActions.dataset.open === 'true' ? 'false' : 'true';
    ctrl._log('webview:inspect-toggle', { open: pickedActions.dataset.open });
  });
  byId('webview-url-bar-open-external')?.addEventListener('click', () => {
    ctrl._log('shell:open-external', { url: urlInput.value });
  });
  byId('webview-url-bar-screenshot')?.addEventListener('click', runScreenshot);
  byId('browser-unembeddable-open-workspace')?.addEventListener('click', () => {
    ctrl._log('browser:unembeddable-open-workspace', { ok: true });
  });
  byId('browser-error-retry-button')?.addEventListener('click', () => {
    ctrl._log('wcv:control:reload', { ok: true });
    ctrl.control('tab-1', 'reload');
  });
  byId('browser-error-open-external-button')?.addEventListener('click', () => {
    ctrl._log('shell:open-external', { url: urlInput.value });
  });
  byId('browser-cert-advanced-button')?.addEventListener('click', () => {
    certPanel.hidden = !certPanel.hidden;
    ctrl._log('browser:cert-advanced-toggle', { open: !certPanel.hidden });
  });
  byId('browser-cert-back-button')?.addEventListener('click', () => {
    ctrl._log('wcv:control:goBack', { ok: true });
    ctrl.control('tab-1', 'goBack');
  });
  byId('browser-cert-proceed-button')?.addEventListener('click', () => {
    ctrl._log('webview:allow-certificate', { ok: true });
  });
  byId('webview-agent-cursor-stop-button')?.addEventListener('click', () => {
    cursorOverlay.dataset.active = 'false';
    ctrl._log('wcv:reclaim-remote-control', { impl: 'REAL', reason: 'local-reclaim' });
  });
  byId('webview-downloads-clear-all')?.addEventListener('click', () => {
    ctrl._log('webview:downloads-clear-all', { ok: true });
  });
  byId('webview-downloads-close')?.addEventListener('click', () => {
    downloadDrawer.dataset.open = 'false';
    ctrl._log('webview:downloads-close', { ok: true });
  });
  byId('webview-picked-element-add-to-chat')?.addEventListener('click', () => {
    ctrl._log('webview:picked-add-to-chat', { ok: true });
  });
  byId('webview-picked-element-comment')?.addEventListener('click', () => {
    ctrl._log('webview:picked-comment', { ok: true });
  });
  byId('webview-device-chooser-connect')?.addEventListener('click', () => {
    deviceChooser.dataset.open = 'false';
    ctrl._log('webview:device-chooser-response', { connected: true });
  });
  byId('webview-device-chooser-cancel')?.addEventListener('click', () => {
    deviceChooser.dataset.open = 'false';
    ctrl._log('webview:device-chooser-cancel', { ok: true });
  });
  byId('webview-prompt-ok')?.addEventListener('click', () => {
    promptCard.dataset.open = 'false';
    ctrl._log('webview:prompt-ok', { ok: true });
  });
  byId('webview-prompt-cancel')?.addEventListener('click', () => {
    promptCard.dataset.open = 'false';
    ctrl._log('webview:prompt-cancel', { ok: true });
  });
  byId('browser-clear-data-button')?.addEventListener('click', () => {
    ctrl._log('webview:clear-site-data', { ok: true });
  });
  byId('browser-clear-data-confirm')?.addEventListener('click', () => {
    siteDataDialog.dataset.open = 'false';
    ctrl._log('webview:clear-site-data-confirm', { ok: true });
  });
  byId('computer-live-window-tab')?.addEventListener('click', () => {
    window.agyComputerPreview.open({ tab: 'desktop' });
  });
  byId('computer-live-stop-button')?.addEventListener('click', () => {
    window.agyComputerPreview.stopAll();
  });
  byId('computer-live-reconnect-button')?.addEventListener('click', () => {
    window.agyComputerPreview.renew();
  });
  byId('computer-permissions-continue')?.addEventListener('click', () => {
    window.agyComputerPreview.closeGuide();
  });
  byId('computer-app-policies-revoke-all')?.addEventListener('click', () => {
    window.agyComputerPreview.revokeAllAlways();
  });

  // Nav & mode controls
  document.querySelector('[data-nav="back"]')?.addEventListener('click', () => ctrl.control('tab-1', 'goBack'));
  document.querySelector('[data-nav="forward"]')?.addEventListener('click', () => ctrl.control('tab-1', 'goForward'));
  document.querySelector('[data-nav="reload"]')?.addEventListener('click', () => ctrl.control('tab-1', 'reload'));

  const modeBrowser = document.querySelector('[data-mode="browser"]');
  const modeComputer = document.querySelector('[data-mode="computer"]');
  modeBrowser?.addEventListener('click', () => {
    modeBrowser.setAttribute('aria-pressed', 'true');
    modeComputer.setAttribute('aria-pressed', 'false');
    computerPane.dataset.active = 'false';
  });
  modeComputer?.addEventListener('click', () => {
    modeBrowser.setAttribute('aria-pressed', 'false');
    modeComputer.setAttribute('aria-pressed', 'true');
    computerPane.dataset.active = 'true';
  });

  // Actuator harness buttons
  document.querySelector('[data-act="click"]')?.addEventListener('click', async () => {
    const doc = ctrl._getDoc();
    const btn = doc?.querySelector('[data-demo-btn]');
    const r = btn?.getBoundingClientRect();
    await ctrl.sendMouse('tab-1', { type: 'click', x: r ? r.left + r.width / 2 : 80, y: r ? r.top + r.height / 2 : 120 });
  });
  document.querySelector('[data-act="scroll"]')?.addEventListener('click', () => {
    void ctrl.sendMouse('tab-1', { type: 'mouseWheel', x: 200, y: 200, deltaY: 220 });
  });
  document.querySelector('[data-act="type"]')?.addEventListener('click', () => {
    void ctrl.insertText('tab-1', 'hello antigravity ');
  });
  document.querySelector('[data-act="key"]')?.addEventListener('click', () => {
    void ctrl.sendKey('tab-1', { key: 'Enter', code: 'Enter' });
  });
  document.querySelector('[data-act="shot"]')?.addEventListener('click', runScreenshot);
  document.querySelector('[data-act="jail"]')?.addEventListener('click', () => {
    void ctrl.runScriptInJail('return { ok: true, sum: 21 + 21, hasEval: typeof eval };');
  });
  document.querySelector('[data-act="ax"]')?.addEventListener('click', () => {
    ctrl.invokeComputerVerb('axSnapshot', { app: 'com.apple.Finder' });
  });
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}

export function mountIntegratedBrowserWidget(container, opts = {}) {
  if (!container || typeof document === 'undefined') return null;
  const initialMode = opts.mode === 'remote' ? 'devbox-remote' : (opts.mode || 'stomp-web');
  const wrap = document.createElement('div');
  wrap.className = 'csg-integrated-browser-widget';
  wrap.dataset.browserMode = initialMode;
  wrap.style.cssText = 'display:flex;flex-direction:column;width:100%;height:100%;min-height:320px;background:var(--background);color:var(--foreground);font-family:"Google Sans Flex",system-ui,sans-serif;font-weight:350;';
  wrap.innerHTML =
    `<div style="display:flex;align-items:center;gap:4px;padding:4px 6px;border-bottom:1px solid var(--border,rgba(255,255,255,0.06));">` +
    `<button type="button" data-ibw-nav="back" aria-label="Back" style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;border:0;background:transparent;color:var(--secondary-foreground);cursor:pointer;"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z"/></svg></button>` +
    `<button type="button" data-ibw-nav="forward" aria-label="Forward" style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;border:0;background:transparent;color:var(--secondary-foreground);cursor:pointer;"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z"/></svg></button>` +
    `<button type="button" data-ibw-nav="reload" aria-label="Reload" style="display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:8px;border:0;background:transparent;color:var(--secondary-foreground);cursor:pointer;"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"/></svg></button>` +
    `<input type="text" data-ibw-url aria-label="Browser URL" placeholder="https://..." style="flex:1;min-width:0;height:28px;padding:0 10px;border-radius:9999px;border:1px solid var(--border,rgba(255,255,255,0.06));background:var(--secondary,rgba(255,255,255,0.075));color:var(--foreground);font-size:12px;font-weight:350;" />` +
    `<button type="button" data-ibw-mode="stomp-web" style="height:26px;padding:0 8px;border-radius:6px;border:1px solid var(--border,rgba(255,255,255,0.08));background:var(--secondary,rgba(255,255,255,0.08));color:var(--foreground);font-size:11px;font-weight:500;cursor:pointer;">STOMP Web</button>` +
    `<button type="button" data-ibw-mode="devbox-remote" style="height:26px;padding:0 8px;border-radius:6px;border:1px solid var(--border,rgba(255,255,255,0.08));background:transparent;color:var(--foreground);font-size:11px;font-weight:500;cursor:pointer;">SSH: devbox (Stream)</button>` +
    `<button type="button" data-ibw-lease-btn hidden style="height:26px;padding:0 8px;border-radius:6px;border:1px solid var(--primary,#2f71e3);background:color-mix(in srgb,var(--primary,#2f71e3) 18%,transparent);color:var(--foreground);font-size:11px;font-weight:500;cursor:pointer;">Take Control</button>` +
    `<span data-ibw-lease style="font-size:11px;color:var(--muted-foreground);white-space:nowrap;">STOMP Web</span>` +
    `</div>` +
    `<div data-ibw-stage tabindex="0" style="position:relative;flex:1;min-height:0;overflow:hidden;background:var(--background);">` +
    `<iframe data-ibw-iframe sandbox="allow-scripts allow-same-origin allow-forms allow-popups" style="width:100%;height:100%;border:0;background:var(--background);"></iframe>` +
    `<canvas data-ibw-canvas hidden style="width:100%;height:100%;display:block;object-fit:contain;cursor:default;"></canvas>` +
    `<img data-ibw-frame alt="Remote browser frame" hidden style="width:100%;height:100%;object-fit:contain;user-select:none;" />` +
    `</div>`;

  const iframe = wrap.querySelector('[data-ibw-iframe]');
  const urlInput = wrap.querySelector('[data-ibw-url]');
  const canvas = wrap.querySelector('[data-ibw-canvas]');
  const frameImg = wrap.querySelector('[data-ibw-frame]');
  const leaseEl = wrap.querySelector('[data-ibw-lease]');
  const leaseBtn = wrap.querySelector('[data-ibw-lease-btn]');
  const modeStompBtn = wrap.querySelector('[data-ibw-mode="stomp-web"]');
  const modeDevboxBtn = wrap.querySelector('[data-ibw-mode="devbox-remote"]');
  const stage = wrap.querySelector('[data-ibw-stage]');

  const ctrl = new BrowserActuatorController({
    iframe,
    urlInput,
    panelEl: wrap,
    frameCanvasEl: canvas,
    frameImgEl: frameImg,
    leaseIndicatorEl: leaseEl,
    leaseBtnEl: leaseBtn,
    mode: initialMode,
    remoteBaseUrl: opts.remoteBaseUrl || 'https://cantseegravity.env.int.eli.gift',
    remoteSessionId: opts.remoteSessionId || 'devbox-default',
    stompBaseUrl: opts.stompBaseUrl || '/stomp',
    stompRelayUrl: opts.stompRelayUrl || 'wss://wisp.baby/',
    onLog: opts.onLog,
  });

  const syncModeButtons = () => {
    const isRemote = ctrl._isDevboxRemote();
    if (modeStompBtn) modeStompBtn.style.background = isRemote ? 'transparent' : 'rgba(255,255,255,0.12)';
    if (modeDevboxBtn) modeDevboxBtn.style.background = isRemote ? 'rgba(255,255,255,0.12)' : 'transparent';
  };

  if (ctrl._isDevboxRemote()) {
    ctrl.setTransportMode('devbox-remote');
    void ctrl.startRemoteStream('tab-1');
  } else {
    ctrl.setTransportMode(ctrl.mode);
    iframe.srcdoc = DEFAULT_SANDBOX_SRCDOC;
  }
  syncModeButtons();

  wrap.querySelector('[data-ibw-nav="back"]')?.addEventListener('click', () => void ctrl.control('tab-1', 'goBack'));
  wrap.querySelector('[data-ibw-nav="forward"]')?.addEventListener('click', () => void ctrl.control('tab-1', 'goForward'));
  wrap.querySelector('[data-ibw-nav="reload"]')?.addEventListener('click', () => void ctrl.control('tab-1', 'reload'));
  urlInput?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      void ctrl.navigate('tab-1', urlInput.value);
    }
  });
  modeStompBtn?.addEventListener('click', () => {
    ctrl.setTransportMode('stomp-web');
    syncModeButtons();
  });
  modeDevboxBtn?.addEventListener('click', () => {
    ctrl.setTransportMode('devbox-remote');
    syncModeButtons();
    void ctrl.startRemoteStream('tab-1');
  });
  leaseBtn?.addEventListener('click', () => {
    void ctrl.toggleControlLease();
  });

  const forwardPointer = (ev, type) => {
    if (!ctrl._isDevboxRemote()) return;
    const rect = stage.getBoundingClientRect();
    const x = Math.max(0, Math.round(ev.clientX - rect.left));
    const y = Math.max(0, Math.round(ev.clientY - rect.top));
    void ctrl.sendMouse('tab-1', { type, x, y, deltaX: ev.deltaX || 0, deltaY: ev.deltaY || 0, button: ev.button || 0 });
  };
  stage.addEventListener('click', (ev) => {
    stage.focus();
    forwardPointer(ev, 'click');
  });
  stage.addEventListener('wheel', (ev) => forwardPointer(ev, 'mouseWheel'), { passive: true });
  stage.addEventListener('keydown', (ev) => {
    if (!ctrl._isDevboxRemote()) return;
    void ctrl.sendKey('tab-1', { key: ev.key, code: ev.code, metaKey: ev.metaKey, ctrlKey: ev.ctrlKey });
  });

  container.appendChild(wrap);
  return ctrl;
}
