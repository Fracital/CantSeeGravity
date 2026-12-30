/*
 * Darkmatter Browser, Webview & Computer Actuator runtime.
 * Pure vanilla ES module (zero npm, zero bundler).
 *
 * Wired to:
 *   - window.CSGDusk.stomp (web/ui/dusk/dusk_stomp.js) with graceful offline fallback
 *   - window.CSGVdomApplier (web/ui/vdom/csg_vdom_applier.js) for ?ab=browser&mode=js|custom
 *   - src/uikit/browser/csg_uikit_browser.{h,c} (zero-malloc C11/WASM surface descriptor)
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

export const BROWSER_SURFACE_ID = 31;
export const CHROME_ICON_PATH = '/brand/svg/chrome-product-icon.svg';
export const DEFAULT_STOMP_DIRECTORY = '/stomp/';
export const DEFAULT_STOMP_RELAY = 'wss://vibeos.fracit.al/wisp/';

const DANGEROUS_SCHEMES = new Set([
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'filesystem:',
  'blob:',
]);

function getDuskApi() {
  if (typeof window !== 'undefined' && window.CSGDusk) return window.CSGDusk;
  if (typeof globalThis !== 'undefined' && globalThis.CSGDusk) return globalThis.CSGDusk;
  return null;
}

function getDuskStomp() {
  const api = getDuskApi();
  return api && api.stomp ? api.stomp : null;
}

function getVdomApplier() {
  if (typeof window !== 'undefined' && window.CSGVdomApplier) return window.CSGVdomApplier;
  if (typeof globalThis !== 'undefined' && globalThis.CSGVdomApplier) return globalThis.CSGVdomApplier;
  return null;
}

function resolveBrowserSurfaceId(override) {
  if (Number.isInteger(override) && override > 0) return override;
  const globalIds =
    (typeof window !== 'undefined' && window.CSG_SURFACE_IDS) ||
    (typeof globalThis !== 'undefined' && globalThis.CSG_SURFACE_IDS) ||
    null;
  const fromGlobal = globalIds && globalIds.browser;
  if (Number.isInteger(fromGlobal) && fromGlobal > 0) return fromGlobal;
  return BROWSER_SURFACE_ID;
}

export function shouldUseCustomBrowser() {
  try {
    const applier = getVdomApplier();
    return Boolean(applier && typeof applier.shouldUseCustom === 'function' && applier.shouldUseCustom('browser'));
  } catch {
    return false;
  }
}

export async function mountBrowserSurfaceAB(containerEl, options = {}) {
  if (!containerEl || !shouldUseCustomBrowser()) return null;
  const applier = getVdomApplier();
  if (!applier || typeof applier.mountSurface !== 'function') {
    if (containerEl.dataset) containerEl.dataset.abFallback = 'js';
    return null;
  }
  const surfaceId = resolveBrowserSurfaceId(options.surfaceId);
  try {
    const res = await applier.mountSurface(surfaceId, containerEl, options);
    if (!res || !(res.patchLen > 0 || res.opsApplied > 0)) {
      if (containerEl.dataset) containerEl.dataset.abFallback = 'js';
      return null;
    }
    if (containerEl.dataset) {
      containerEl.dataset.abMode = 'custom';
      containerEl.dataset.abSurfaceId = String(surfaceId);
      delete containerEl.dataset.abFallback;
    }
    return res;
  } catch {
    if (containerEl.dataset) containerEl.dataset.abFallback = 'js';
    return null;
  }
}

/*
 * Remove ASCII whitespace and control characters before checking a scheme
 * prefix so inputs like " java\tscript:alert(1)" cannot bypass validation.
 */
function stripSchemeObfuscation(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) continue;
    out += raw[i];
  }
  return out;
}

export function validateWebviewNavigationUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { allowed: false, dangerous: false, scheme: '', normalized: '' };
  if (trimmed === 'about:blank' || trimmed === 'about:srcdoc') {
    return { allowed: true, dangerous: false, scheme: 'about:', normalized: trimmed, security: 'neutral' };
  }
  const duskApi = getDuskApi();
  if (duskApi && typeof duskApi.validateNavigationUrl === 'function') {
    const res = duskApi.validateNavigationUrl(trimmed);
    if (res && res.ok) {
      const scheme = String(res.protocol || '').toLowerCase();
      return {
        allowed: true,
        dangerous: false,
        scheme,
        normalized: res.url,
        security: scheme === 'https:' ? 'secure' : 'insecure',
      };
    }
    return {
      allowed: false,
      dangerous: Boolean(res ? res.blocked : true),
      scheme: String((res && res.protocol) || '').toLowerCase(),
      normalized: trimmed,
      security: 'dangerous',
      error: res && res.error ? res.error : undefined,
    };
  }
  const compact = stripSchemeObfuscation(trimmed).toLowerCase();
  for (const scheme of DANGEROUS_SCHEMES) {
    if (compact.startsWith(scheme)) {
      return { allowed: false, dangerous: true, scheme, normalized: trimmed, security: 'dangerous' };
    }
  }
  let withScheme = trimmed;
  if (/^localhost(?::\d+)?(?:\/|$)/i.test(trimmed) || /^127\.0\.0\.1(?::\d+)?(?:\/|$)/.test(trimmed)) {
    withScheme = `http://${trimmed}`;
  } else if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    withScheme = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(withScheme);
    const scheme = parsed.protocol.toLowerCase();
    if (DANGEROUS_SCHEMES.has(scheme) || (scheme !== 'http:' && scheme !== 'https:')) {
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
      url: 'about:blank',
      history: ['about:blank'],
      historyIndex: 0,
      agentControlling: false,
      muted: false,
    });
    this.activeJailWorker = null;
    this.panelEl = opts.panelEl || null;
    this.tabStripEl = opts.tabStripEl || null;
    const duskApi = getDuskApi();
    const duskStomp = opts.duskStomp || getDuskStomp();
    const rawMode = opts.mode || 'local';
    this.mode = rawMode === 'remote' ? 'remote' : rawMode;
    const defaultRemoteBase =
      (typeof window !== 'undefined' && typeof window.__CSG_API_BASE__ === 'string' && window.__CSG_API_BASE__.trim()) ||
      (typeof window !== 'undefined' && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === 'string' && window.__APP_CONFIG__.apiBase.trim()) ||
      (typeof window !== 'undefined' && window.location && window.location.origin && /^https?:/i.test(window.location.origin) ? window.location.origin : '');
    this.remoteBaseUrl = (opts.remoteBaseUrl || defaultRemoteBase).replace(/\/+$/, '');
    this.remoteSessionId = opts.remoteSessionId ? String(opts.remoteSessionId) : '';
    const defaultDir = (duskStomp && duskStomp.directory) || (duskApi && duskApi.STOMP_DEFAULT_DIRECTORY) || DEFAULT_STOMP_DIRECTORY;
    const defaultRelay =
      (duskApi && typeof duskApi.getRelayUrl === 'function' && duskApi.getRelayUrl()) ||
      (duskApi && duskApi.PRIMARY_RELAY) ||
      DEFAULT_STOMP_RELAY;
    this.stompBaseUrl = (opts.stompBaseUrl || defaultDir).replace(/\/+$/, '');
    this.stompRelayUrl = opts.stompRelayUrl || defaultRelay;
    this._explicitRelayUrl = Boolean(opts.stompRelayUrl);
    this.duskStomp = opts.duskStomp || null;
    this.stompController = null;
    this.stompTransport = null;
    this.stompStatus = 'idle';
    this.stompReady = false;
    this.frameImgEl = opts.frameImgEl || null;
    this.frameCanvasEl = opts.frameCanvasEl || null;
    this.leaseContainerEl = opts.leaseContainerEl || null;
    this.leaseBtnEl = opts.leaseBtnEl || null;
    this.controlLease = { holder: 'user', active: false, expiresAt: 0 };
    this._eventSource = null;
    this._streamAbort = null;
    this._pendingFrameDataUrl = null;
    this._frameRafId = 0;
    this.paneState = {
      open: true,
      defaultAuxPaneWidth: 50,
      auxPaneWidth: 50,
      auxPaneWidthUnit: '%',
      sidePanelWidth: 360,
      tabStripScrollLeft: 0,
      stageScrollTop: 0,
    };
    this._restorePaneState();
    this._renderControlLease();
  }

  _getDuskStomp() {
    return this.duskStomp || getDuskStomp();
  }

  _isRemoteMode() {
    return this.mode === 'remote';
  }

  _renderControlLease() {
    const isRemote = this._isRemoteMode();
    const holder = this.controlLease.holder || 'user';
    const active = Boolean(this.controlLease.active);
    const agentHeld = active && holder !== 'user';
    const showTakeControl = isRemote && agentHeld;
    if (this.leaseContainerEl) {
      this.leaseContainerEl.hidden = !showTakeControl;
      this.leaseContainerEl.dataset.visible = showTakeControl ? 'true' : 'false';
    }
    if (this.leaseBtnEl) {
      this.leaseBtnEl.hidden = !showTakeControl;
      if (showTakeControl) {
        this.leaseBtnEl.textContent = 'Take control';
      }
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
    if (opts.stompRelayUrl) {
      this.stompRelayUrl = String(opts.stompRelayUrl);
      this._explicitRelayUrl = true;
    }
    if (this.stompReady && this.stompController) {
      return { ok: true, relay: this.stompRelayUrl, status: this.stompStatus, cached: true };
    }
    const duskApi = getDuskApi();
    const duskStomp = opts.duskStomp || this._getDuskStomp();
    if (duskStomp && typeof duskStomp.load === 'function') {
      try {
        if (!this._explicitRelayUrl && duskApi && typeof duskApi.resolveRelayUrl === 'function') {
          const resolved = await duskApi.resolveRelayUrl();
          if (resolved) this.stompRelayUrl = resolved;
        }
        const loadOpts = { ...opts };
        if (this.stompRelayUrl && !loadOpts.relayUrl) {
          loadOpts.relayUrl = this.stompRelayUrl;
        }
        const controller = await duskStomp.load(loadOpts);
        this.stompController = controller || duskStomp.controller || null;
        this.stompTransport =
          (this.stompController && this.stompController.transport) ||
          duskStomp.holywisp ||
          null;
        this.stompStatus = duskStomp.status || (this.stompController ? 'ready' : 'offline');
        this.stompReady = true;
        this._renderControlLease();
        const detail = {
          ok: true,
          source: 'CSGDusk.stomp',
          status: this.stompStatus,
          relay: this.stompRelayUrl,
          hasController: Boolean(this.stompController),
          message: duskStomp.message || '',
        };
        this._log('stomp-web:init', detail);
        return detail;
      } catch (err) {
        this.stompStatus = 'offline';
        this.stompReady = true;
        const detail = { ok: false, source: 'CSGDusk.stomp', status: 'offline', error: String(err) };
        this._log('stomp-web:init', detail);
        return detail;
      }
    }
    // Graceful fallback when window.CSGDusk is not mounted yet.
    try {
      const [ctrlMod, wispMod] = await Promise.all([
        import(`${this.stompBaseUrl}/controller.mjs`).catch(() => null),
        import(`${this.stompBaseUrl}/holywisp.mjs`).catch(() => null),
      ]);
      const WispTransport = wispMod?.HolyWispTransport || wispMod?.default || null;
      if (typeof WispTransport === 'function') {
        this.stompTransport = new WispTransport(this.stompRelayUrl);
      }
      const StompController = ctrlMod?.Controller || ctrlMod?.StompController || ctrlMod?.default || null;
      if (typeof StompController === 'function') {
        this.stompController = new StompController({
          wisp: this.stompRelayUrl,
          transport: this.stompTransport || undefined,
          prefix: `${this.stompBaseUrl}/service/`,
        });
      }
      this.stompStatus = this.stompController ? 'ready' : 'offline';
      this.stompReady = true;
      this._renderControlLease();
      const detail = {
        ok: true,
        source: 'direct-fallback',
        status: this.stompStatus,
        relay: this.stompRelayUrl,
        hasController: Boolean(this.stompController),
      };
      this._log('stomp-web:init', detail);
      return detail;
    } catch (err) {
      this.stompStatus = 'offline';
      this._log('stomp-web:init', { ok: false, source: 'direct-fallback', status: 'offline', error: String(err) });
      return { ok: false, source: 'direct-fallback', status: 'offline', error: String(err) };
    }
  }

  resolveStompUrl(targetUrl) {
    const check = validateWebviewNavigationUrl(targetUrl);
    if (!check.allowed || check.scheme === 'about:') {
      return '';
    }
    const safeUrl = check.normalized;
    const duskStomp = this._getDuskStomp();
    const ctrl = this.stompController || (duskStomp && duskStomp.controller) || null;
    if (ctrl) {
      if (typeof ctrl.encodeUrl === 'function') {
        return ctrl.encodeUrl(safeUrl);
      }
      if (typeof ctrl.url === 'function') {
        return ctrl.url(safeUrl);
      }
    }
    return `${this.stompBaseUrl}/service/${encodeURIComponent(safeUrl)}?wisp=${encodeURIComponent(this.stompRelayUrl)}`;
  }

  async stompFetch(targetUrl, init = {}) {
    const check = validateWebviewNavigationUrl(targetUrl);
    if (!check.allowed || check.scheme === 'about:') {
      return new Response(
        JSON.stringify({ ok: false, blocked: true, error: check.error || 'Blocked navigation URL' }),
        { status: 400, headers: { 'content-type': 'application/json' } },
      );
    }
    const duskStomp = this._getDuskStomp();
    if (duskStomp && typeof duskStomp.fetch === 'function') {
      return duskStomp.fetch(check.normalized, init);
    }
    if (typeof fetch !== 'function') {
      return new Response(
        JSON.stringify({ ok: false, offline: true, error: 'STOMP unavailable and fetch not supported', url: check.normalized }),
        { status: 503, statusText: 'Service Unavailable', headers: { 'content-type': 'application/json' } },
      );
    }
    try {
      return await fetch(check.normalized, init);
    } catch (err) {
      return new Response(
        JSON.stringify({ ok: false, offline: true, error: err?.message || String(err), url: check.normalized }),
        { status: 503, statusText: 'Service Unavailable', headers: { 'content-type': 'application/json' } },
      );
    }
  }

  getSiteFrameConfig(targetUrl, opts = {}) {
    const check = validateWebviewNavigationUrl(targetUrl);
    if (!check.allowed || check.scheme === 'about:') return null;
    const duskStomp = this._getDuskStomp();
    if (duskStomp && typeof duskStomp.createSiteFrameConfig === 'function') {
      return duskStomp.createSiteFrameConfig(check.normalized, opts);
    }
    const dir = this.stompBaseUrl.endsWith('/') ? this.stompBaseUrl : `${this.stompBaseUrl}/`;
    return Object.freeze({
      url: check.normalized,
      directory: dir,
      siteFrameScript: `${dir}siteFrame.js`,
      rewriteWorkerScript: `${dir}rewriteWorker.js`,
      serviceWorkerScript: `${dir}serviceWorker.js`,
      codec: opts.codec || 'xor',
      sandbox: 'allow-scripts allow-forms allow-popups',
      referrerPolicy: 'no-referrer',
      offline: this.stompStatus !== 'ready',
    });
  }

  setTransportMode(mode, opts = {}) {
    const prevRemote = this._isRemoteMode();
    this.mode = mode === 'remote' || mode === 'stomp-web' ? mode : 'local';
    if (opts.remoteBaseUrl) {
      this.remoteBaseUrl = String(opts.remoteBaseUrl).replace(/\/+$/, '');
    }
    if (opts.sessionId !== undefined) {
      this.remoteSessionId = opts.sessionId ? String(opts.sessionId) : '';
    }
    if (opts.stompRelayUrl) {
      this.stompRelayUrl = String(opts.stompRelayUrl);
      this._explicitRelayUrl = true;
    }
    if (opts.stompBaseUrl) {
      this.stompBaseUrl = String(opts.stompBaseUrl).replace(/\/+$/, '');
    }
    const isRemote = this._isRemoteMode();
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
    if (!this._isRemoteMode()) return { ok: false, reason: 'not-remote-mode' };
    this.stopRemoteStream();
    const sidPart = this.remoteSessionId ? `session_id=${encodeURIComponent(this.remoteSessionId)}&` : '';
    const streamUrl = `${this.remoteBaseUrl}/api/browser/stream?${sidPart}tab=${encodeURIComponent(tabKey)}`;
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
      const base = this.remoteSessionId
        ? { session_id: this.remoteSessionId, sessionId: this.remoteSessionId }
        : {};
      init.body = JSON.stringify({ ...base, ...payload });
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
    if (!this._isRemoteMode()) return { ok: false, reason: 'not-remote-mode' };
    const sidPart = this.remoteSessionId ? `session_id=${encodeURIComponent(this.remoteSessionId)}&` : '';
    const q = `frame?${sidPart}tab=${encodeURIComponent(tabKey)}`;
    const res = await this._remoteApi(q, null, 'GET');
    this._log('browser:remote-frame', { ok: res.ok, status: res.status, tabKey });
    return res;
  }

  _restorePaneState() {
    try {
      const raw = globalThis.localStorage?.getItem('auxPaneWidth');
      if (raw !== null && raw !== '') {
        const num = Number(raw);
        if (!Number.isNaN(num) && num > 0 && num <= 100) {
          this.paneState.auxPaneWidth = num;
          this.paneState.auxPaneWidthUnit = '%';
        } else if (!Number.isNaN(num) && num >= 360) {
          this.paneState.sidePanelWidth = Math.round(num * 10) / 10;
          this.paneState.auxPaneWidthUnit = 'px';
        }
      }
    } catch {
      /* ignore storage errors */
    }
    this._applyPaneState();
  }

  _persistPaneState() {
    try {
      const val = this.paneState.auxPaneWidthUnit === '%'
        ? this.paneState.auxPaneWidth
        : this.paneState.sidePanelWidth;
      globalThis.localStorage?.setItem('auxPaneWidth', String(val));
    } catch {
      /* ignore storage errors */
    }
  }

  _applyPaneState() {
    if (this.panelEl) {
      this.panelEl.hidden = !this.paneState.open;
      const widthValue = this.paneState.auxPaneWidthUnit === '%'
        ? `${this.paneState.auxPaneWidth}%`
        : `${Math.max(360, this.paneState.sidePanelWidth)}px`;
      this.panelEl.style.width = widthValue;
      this.panelEl.style.flexBasis = widthValue;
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

  resizePane(widthValue) {
    const num = Number(widthValue);
    if (!Number.isFinite(num) || num <= 0) return { ok: false };
    if (num <= 100) {
      const pct = Math.max(1, Math.min(100, Math.round(num * 10) / 10));
      this.paneState.auxPaneWidth = pct;
      this.paneState.auxPaneWidthUnit = '%';
    } else {
      const px = Math.max(360, Math.round(num * 10) / 10);
      this.paneState.sidePanelWidth = px;
      this.paneState.auxPaneWidthUnit = 'px';
    }
    this._applyPaneState();
    this._persistPaneState();
    this._log('browser:pane-resize', {
      auxPaneWidth: this.paneState.auxPaneWidth,
      auxPaneWidthUnit: this.paneState.auxPaneWidthUnit,
      sidePanelWidth: this.paneState.sidePanelWidth,
    });
    return {
      ok: true,
      auxPaneWidth: this.paneState.auxPaneWidth,
      auxPaneWidthUnit: this.paneState.auxPaneWidthUnit,
      sidePanelWidth: this.paneState.sidePanelWidth,
    };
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

  _showCursor(x, y, label, pulse = false, opts = {}) {
    if (!this.cursorOverlay) return;
    const rx = Math.round(x);
    const ry = Math.round(y);
    this.cursorOverlay.dataset.cursorActive = 'true';
    this.cursorOverlay.dataset.cursorPhase = opts.phase || 'idle';
    if (this.cursorPointer) {
      this.cursorPointer.style.transform = `translate3d(${rx}px, ${ry}px, 0)`;
      const isDark = typeof document !== 'undefined' && document.documentElement?.classList?.contains('dark');
      this.cursorPointer.dataset.theme = opts.theme || (isDark ? 'dark' : 'light');
      this.cursorPointer.dataset.state = opts.state || 'idle';
      this.cursorPointer.dataset.pill = label ? 'on' : 'off';
      const overlayWidth = this.cursorOverlay.clientWidth || 0;
      this.cursorPointer.dataset.pillSide =
        overlayWidth > 0 && rx > overlayWidth - 150 && rx > overlayWidth / 2 ? 'left' : 'right';
    }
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
        if (this.dangerousSchemeEl.parentElement?.dataset?.testid === 'browser-url-display') {
          this.dangerousSchemeEl.parentElement.hidden = false;
        }
      }
      this._log('wcv:navigate', { status: 'blocked', reason: 'invalid-or-dangerous-scheme', rawUrl });
      return { ok: false, impl: 'REAL', blocked: true, scheme: check.scheme };
    }
    if (this.dangerousSchemeEl) {
      this.dangerousSchemeEl.hidden = true;
      if (this.dangerousSchemeEl.parentElement?.dataset?.testid === 'browser-url-display') {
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
    if (this._isRemoteMode()) {
      const remoteRes = await this._remoteApi('navigate', { tabKey, url: check.normalized });
      this._log('wcv:navigate', { impl: 'REAL', mode: 'remote', tabKey, url: check.normalized, status: remoteRes.status });
      return { ok: remoteRes.ok, impl: 'REAL', mode: 'remote', url: check.normalized, status: remoteRes.status };
    }
    if (this.mode === 'stomp-web' && check.normalized !== 'about:srcdoc' && check.normalized !== 'about:blank') {
      await this.initStompWeb();
      const proxiedUrl = this.resolveStompUrl(check.normalized);
      if (!proxiedUrl) {
        return { ok: false, impl: 'REAL', blocked: true, mode: 'stomp-web', url: check.normalized };
      }
      this.iframe.removeAttribute('srcdoc');
      this.iframe.src = proxiedUrl;
      this._log('wcv:navigate', { impl: 'REAL', mode: 'stomp-web', tabKey, url: check.normalized, proxiedUrl, status: this.stompStatus });
      return { ok: true, impl: 'REAL', mode: 'stomp-web', url: check.normalized, proxiedUrl, stompStatus: this.stompStatus };
    }
    this.iframe.removeAttribute('srcdoc');
    this.iframe.src = check.normalized;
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
    if (this._isRemoteMode()) {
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
      this._log('wcv:control', { impl: 'REAL', mode: 'remote', tabKey, action });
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
        if (tab.url === 'about:blank') {
          this.iframe.removeAttribute('srcdoc');
          this.iframe.src = 'about:blank';
        } else if (win) {
          win.location.reload();
        }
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
    if (this._isRemoteMode()) {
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
      this._log('wcv:send-mouse', { impl: 'REAL', mode: 'remote', type, x, y, status: remoteRes.status });
      return { ok: remoteRes.ok, impl: 'REAL', mode: 'remote', status: remoteRes.status };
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
    if (this._isRemoteMode()) {
      const remoteRes = await this._remoteApi('input', {
        tabKey,
        kind: 'keyboard',
        type: 'keyDown',
        key,
        code,
        metaKey,
        ctrlKey,
      });
      this._log('wcv:send-key', { impl: 'REAL', mode: 'remote', key, code, status: remoteRes.status });
      return { ok: remoteRes.ok, impl: 'REAL', mode: 'remote', key, status: remoteRes.status };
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
    if (this._isRemoteMode()) {
      const remoteRes = await this._remoteApi('input', {
        tabKey,
        kind: 'text',
        text: String(text || ''),
      });
      this._log('wcv:insert-text', { impl: 'REAL', mode: 'remote', len: String(text || '').length, status: remoteRes.status });
      return { ok: remoteRes.ok, impl: 'REAL', mode: 'remote', value: String(text || ''), status: remoteRes.status };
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
    if (this._isRemoteMode()) {
      const remoteRes = await this.fetchRemoteFrame(tabKey);
      const dataUrl = remoteRes.data?.dataUrl || remoteRes.data?.frame || null;
      return { ok: Boolean(remoteRes.ok && dataUrl), impl: 'REAL', mode: 'remote', dataUrl, status: remoteRes.status };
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
  const byTestId = (id) => document.querySelector(`[data-testid="${id}"]`);
  const iframe = document.querySelector('[data-testid="builtin-browser-webview-pool"] iframe, iframe[title]');
  if (!iframe) return;
  const urlInput = byTestId('browser-url-input');
  const dangerousSchemeEl = byTestId('browser-url-dangerous-scheme');
  const securityBadgeEl = document.querySelector('[data-security-badge]');
  const cursorOverlay = byTestId('webview-agent-cursor-overlay');
  const cursorPointer = byTestId('webview-agent-cursor-pointer');
  const cursorRipple = byTestId('webview-agent-cursor-ripple');
  const cursorPillLabel = byTestId('webview-agent-cursor-pill-label') || document.querySelector('[data-cursor-pill-label]');
  const logEl = document.querySelector('[data-act-log]');
  const shotImg = document.querySelector('[data-act-shot-img]');
  const downloadDrawer = byTestId('webview-download-drawer');
  const certPanel = byTestId('browser-cert-advanced-panel');
  const computerPane = byTestId('computer-live-pane');
  const siteDataDialog = byTestId('browser-site-data-dialog');
  const deviceChooser = byTestId('webview-device-chooser-bubble');
  const promptCard = byTestId('webview-prompt-card');
  const pickedActions = byTestId('webview-picked-element-actions');
  const panelEl = computerPane || document.querySelector('[data-side-panel-docked], .browser-aux-panel');
  const tabStripEl = byTestId('agy-browser-tabstrip') || document.querySelector('[role="tablist"][aria-label="Browser tabs"]');

  const ctrl = new BrowserActuatorController({
    iframe,
    urlInput,
    dangerousSchemeEl,
    securityBadgeEl,
    cursorOverlay,
    cursorPointer,
    cursorRipple,
    cursorPillLabel,
    leaseContainerEl: byTestId('remote-stream-take-control-container'),
    leaseBtnEl: byTestId('remote-stream-take-control-button'),
    panelEl,
    tabStripEl,
    onLog: (line) => {
      if (!logEl) return;
      logEl.textContent += line + '\n';
      logEl.scrollTop = logEl.scrollHeight;
    },
  });

  tabStripEl?.addEventListener('scroll', (ev) => {
    ctrl.paneState.tabStripScrollLeft = Math.round(ev.currentTarget.scrollLeft);
    ctrl._persistPaneState();
  });

  window.agyWcvBrowser = {
    surfaceId: BROWSER_SURFACE_ID,
    navigate: (tabKey, url) => ctrl.navigate(tabKey, url),
    control: (tabKey, action) => ctrl.control(tabKey, action),
    sendMouse: (tabKey, params) => ctrl.sendMouse(tabKey, params),
    sendKey: (tabKey, params) => ctrl.sendKey(tabKey, params),
    insertText: (tabKey, text) => ctrl.insertText(tabKey, text),
    capturePage: (tabKey) => ctrl.capturePage(tabKey),
    runScriptInJail: (code) => ctrl.runScriptInJail(code),
    abortScriptJail: () => ctrl.abortScriptJail(),
    initStompWeb: (opts) => ctrl.initStompWeb(opts),
    resolveStompUrl: (url) => ctrl.resolveStompUrl(url),
    stompFetch: (url, init) => ctrl.stompFetch(url, init),
    getSiteFrameConfig: (url, opts) => ctrl.getSiteFrameConfig(url, opts),
    setTransportMode: (mode, opts) => ctrl.setTransportMode(mode, opts),
    setPaneOpen: (open) => ctrl.setPaneOpen(open),
    resizePane: (widthVal) => ctrl.resizePane(widthVal),
    setTabStripScroll: (scrollLeft) => ctrl.setTabStripScroll(scrollLeft),
    getPaneState: () => ({ ...ctrl.paneState }),
    shouldUseCustom: shouldUseCustomBrowser,
    mountSurfaceAB: (containerEl, opts) => mountBrowserSurfaceAB(containerEl, opts),
  };

  if (shouldUseCustomBrowser() && panelEl) {
    const abSlot = document.createElement('div');
    abSlot.dataset.csgSlot = 'browser-vdom';
    panelEl.appendChild(abSlot);
    void mountBrowserSurfaceAB(abSlot);
  }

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

  void ctrl.navigate('tab-1', 'about:blank');

  const runScreenshot = async () => {
    const res = await ctrl.capturePage('tab-1');
    if (res.ok && res.dataUrl && shotImg) {
      shotImg.src = res.dataUrl;
      shotImg.style.display = 'block';
    }
  };

  // All 31 C-descriptor event bindings wired 1:1 to their canonical data-testid attributes
  const acDropdown = byTestId('browser-autocomplete-dropdown');
  const setDropdownOpen = (open) => {
    if (acDropdown) acDropdown.dataset.open = open ? 'true' : 'false';
    if (urlInput) urlInput.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  byTestId('browser-url-bar')?.addEventListener('submit', (e) => {
    e.preventDefault();
    setDropdownOpen(false);
    void ctrl.navigate('tab-1', urlInput.value);
  });
  urlInput?.addEventListener('focus', (e) => {
    e.currentTarget.select?.();
  });
  urlInput?.addEventListener('keydown', (e) => {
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
  urlInput?.addEventListener('input', () => {
    setDropdownOpen(urlInput.value.trim().length > 0);
    ctrl._log('browser:omnibox-input', { value: urlInput.value });
  });
  byTestId('browser-autocomplete-option')?.addEventListener('click', (e) => {
    setDropdownOpen(false);
    const chosen = (e.currentTarget && (e.currentTarget.dataset.url || e.currentTarget.textContent) || '').trim();
    const fallbackUrl = (typeof window !== 'undefined' && window.location && /^https?:/i.test(window.location.origin)) ? window.location.origin : '';
    const targetUrl = chosen || fallbackUrl;
    if (!targetUrl) return;
    ctrl._log('browser:autocomplete-select', { url: targetUrl });
    void ctrl.navigate('tab-1', targetUrl);
  });
  byTestId('browser-history-delete-item')?.addEventListener('click', (e) => {
    e.stopPropagation();
    ctrl._log('browser:history-delete', { ok: true });
  });
  byTestId('webview-url-bar-downloads')?.addEventListener('click', () => {
    if (downloadDrawer) {
      downloadDrawer.dataset.open = downloadDrawer.dataset.open === 'true' ? 'false' : 'true';
      ctrl._log('webview:downloads-toggle', { open: downloadDrawer.dataset.open });
    }
  });
  byTestId('webview-url-bar-draft-reopen')?.addEventListener('click', () => {
    ctrl._log('webview:draft-reopen', { ok: true });
  });
  byTestId('webview-url-bar-draft-discard')?.addEventListener('click', () => {
    ctrl._log('webview:draft-discard', { ok: true });
  });
  byTestId('webview-url-bar-inspect-button')?.addEventListener('click', () => {
    if (pickedActions) {
      pickedActions.dataset.open = pickedActions.dataset.open === 'true' ? 'false' : 'true';
      ctrl._log('webview:inspect-toggle', { open: pickedActions.dataset.open });
    }
  });
  byTestId('webview-url-bar-open-external')?.addEventListener('click', () => {
    ctrl._log('shell:open-external', { url: urlInput?.value || '' });
  });
  byTestId('webview-url-bar-screenshot')?.addEventListener('click', runScreenshot);
  byTestId('browser-unembeddable-open-workspace')?.addEventListener('click', () => {
    ctrl._log('browser:unembeddable-open-workspace', { ok: true });
  });
  byTestId('browser-error-retry-button')?.addEventListener('click', () => {
    ctrl._log('wcv:control:reload', { ok: true });
    ctrl.control('tab-1', 'reload');
  });
  byTestId('browser-error-open-external-button')?.addEventListener('click', () => {
    ctrl._log('shell:open-external', { url: urlInput?.value || '' });
  });
  byTestId('browser-cert-advanced-button')?.addEventListener('click', () => {
    if (certPanel) {
      certPanel.hidden = !certPanel.hidden;
      ctrl._log('browser:cert-advanced-toggle', { open: !certPanel.hidden });
    }
  });
  byTestId('browser-cert-back-button')?.addEventListener('click', () => {
    ctrl._log('wcv:control:goBack', { ok: true });
    ctrl.control('tab-1', 'goBack');
  });
  byTestId('browser-cert-proceed-button')?.addEventListener('click', () => {
    ctrl._log('webview:allow-certificate', { ok: true });
  });
  byTestId('webview-agent-cursor-stop-button')?.addEventListener('click', () => {
    if (cursorOverlay) cursorOverlay.dataset.cursorActive = 'false';
    ctrl._log('wcv:reclaim-remote-control', { impl: 'REAL', reason: 'local-reclaim' });
  });
  byTestId('webview-downloads-clear-all')?.addEventListener('click', () => {
    ctrl._log('webview:downloads-clear-all', { ok: true });
  });
  byTestId('webview-downloads-close')?.addEventListener('click', () => {
    if (downloadDrawer) downloadDrawer.dataset.open = 'false';
    ctrl._log('webview:downloads-close', { ok: true });
  });
  byTestId('webview-picked-element-add-to-chat')?.addEventListener('click', () => {
    ctrl._log('webview:picked-add-to-chat', { ok: true });
  });
  byTestId('webview-picked-element-comment')?.addEventListener('click', () => {
    ctrl._log('webview:picked-comment', { ok: true });
  });
  byTestId('webview-device-chooser-connect')?.addEventListener('click', () => {
    if (deviceChooser) deviceChooser.dataset.open = 'false';
    ctrl._log('webview:device-chooser-response', { connected: true });
  });
  byTestId('webview-device-chooser-cancel')?.addEventListener('click', () => {
    if (deviceChooser) deviceChooser.dataset.open = 'false';
    ctrl._log('webview:device-chooser-cancel', { ok: true });
  });
  byTestId('webview-prompt-ok')?.addEventListener('click', () => {
    if (promptCard) promptCard.dataset.open = 'false';
    ctrl._log('webview:prompt-ok', { ok: true });
  });
  byTestId('webview-prompt-cancel')?.addEventListener('click', () => {
    if (promptCard) promptCard.dataset.open = 'false';
    ctrl._log('webview:prompt-cancel', { ok: true });
  });
  byTestId('browser-clear-data-button')?.addEventListener('click', () => {
    ctrl._log('webview:clear-site-data', { ok: true });
  });
  byTestId('browser-clear-data-confirm')?.addEventListener('click', () => {
    if (siteDataDialog) siteDataDialog.dataset.open = 'false';
    ctrl._log('webview:clear-site-data-confirm', { ok: true });
  });
  byTestId('computer-live-window-tab')?.addEventListener('click', () => {
    window.agyComputerPreview.open({ tab: 'desktop' });
  });
  byTestId('computer-live-stop-button')?.addEventListener('click', () => {
    window.agyComputerPreview.stopAll();
  });
  byTestId('computer-live-reconnect-button')?.addEventListener('click', () => {
    window.agyComputerPreview.renew();
  });
  byTestId('computer-permissions-continue')?.addEventListener('click', () => {
    window.agyComputerPreview.closeGuide();
  });
  byTestId('computer-app-policies-revoke-all')?.addEventListener('click', () => {
    window.agyComputerPreview.revokeAllAlways();
  });

  // Nav & mode controls
  (byTestId('builtin-browser-back') || document.querySelector('[data-nav="back"]'))?.addEventListener('click', () => ctrl.control('tab-1', 'goBack'));
  (byTestId('builtin-browser-forward') || document.querySelector('[data-nav="forward"]'))?.addEventListener('click', () => ctrl.control('tab-1', 'goForward'));
  (byTestId('builtin-browser-reload') || document.querySelector('[data-nav="reload"]'))?.addEventListener('click', () => ctrl.control('tab-1', 'reload'));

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
    void ctrl.insertText('tab-1', 'hello darkmatter ');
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
  const duskApi = getDuskApi();
  const duskStomp = opts.duskStomp || getDuskStomp();
  const initialMode = opts.mode === 'remote' ? 'remote' : (opts.mode || 'stomp-web');
  const navBtnClass =
    'flex items-center justify-center rounded p-1 pointer-coarse:p-2 text-secondary-foreground hover:bg-muted transition-colors shrink-0 disabled:opacity-40 disabled:pointer-events-none';
  const wrap = document.createElement('div');
  wrap.className = 'flex h-full min-h-0 w-full flex-col overflow-hidden bg-background text-foreground';
  wrap.dataset.testid = 'computer-live-pane';
  wrap.dataset.browserMode = initialMode;
  wrap.dataset.chromeIcon = CHROME_ICON_PATH;
  wrap.innerHTML =
    `<div class="flex items-center gap-1 w-full min-w-0">` +
    `<button type="button" data-testid="builtin-browser-back" aria-label="Back" title="Back" class="${navBtnClass}"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z"/></svg></button>` +
    `<button type="button" data-testid="builtin-browser-forward" aria-label="Forward" title="Forward" class="${navBtnClass}"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z"/></svg></button>` +
    `<button type="button" data-testid="builtin-browser-reload" aria-label="Reload" title="Reload" class="${navBtnClass}"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"/></svg></button>` +
    `<form data-testid="browser-url-bar" class="flex items-center gap-1 w-full min-w-0">` +
    `<div data-testid="browser-omnibox-pill" class="relative flex-1 min-w-0 h-7 pl-1 pr-7 rounded-full bg-secondary/50 border border-border focus-within:bg-background focus-within:border-transparent focus-within:ring-2 focus-within:ring-focusBorder flex items-center gap-1 transition-colors">` +
    `<span class="relative flex-1 min-w-0 h-full flex items-center">` +
    `<input type="text" role="combobox" aria-autocomplete="list" spellcheck="false" autocomplete="off" data-testid="browser-url-input" class="w-full min-w-0 bg-transparent border-0 no-focus-ring focus:outline-none px-1 text-foreground" />` +
    `</span>` +
    `</div>` +
    `<button type="button" data-testid="webview-url-bar-downloads" aria-label="Downloads" title="Downloads" class="${navBtnClass} relative"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M466.54-345.85q-6.23-2.31-11.85-7.92L330.31-478.15q-8.92-8.92-8.81-20.88t8.81-21.27q9.31-9.31 21.38-9.62t21.38,9L450-444V-750q0-12.77 8.62-21.38T480-780t21.38,8.62T510-750v306l76.92-76.92q8.92-8.92 21.19-8.81t21.58,9.42q8.69,9.31 9,21.08t-9,21.08L505.31-353.77q-5.62,5.62-11.85,7.92T480-343.54t-13.46-2.31ZM252.31-180Q222-180 201-201t-21-51.31v-78.46q0-12.77 8.62-21.38T210-360.77t21.38,8.62T240-330.77v78.46q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46v-78.46q0-12.77 8.62-21.38T750-360.77t21.38,8.62T780-330.77v78.46Q780-222 759-201t-51.31,21H252.31Z"/></svg></button>` +
    `<button type="button" data-testid="webview-url-bar-inspect-button" aria-label="Inspect element" title="Inspect element" class="${navBtnClass}"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M462.23-260.77q-85.61-7.31-143.92-69.77T260-480q0-91.67 64.17-155.83T480-700q87,0 149.46,58.11t69.77,143.73L635.62-517q-12.97-54-55.86-88.5T480-640q-66,0-113,47T320-480q0,57 34.69,100T443-324l19.23,63.23Zm48,159.15Q502.67-100 495.12-100T480-100q-78.85,0-148.2-29.92T211.15-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.22T830.07-628.2T860-480q0,7.46 0,14.92t-1.62,14.92L800-468v-12q0-134-93-227T480-800T253-707T160-480t93,227t227,93q3,0 6,0t6,0l18.23,58.38Zm295.38,7.38L624.23-276L580.77-144.62L480-480L815.38-379.23L684-335.77L865.77-154.39L805.61-94.23Z"/></svg></button>` +
    `<button type="button" data-testid="webview-url-bar-screenshot" aria-label="Capture screenshot" title="Capture screenshot" class="${navBtnClass}"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-275.39q68.85,0 116.73-47.88T644.61-440T596.73-556.73T480-604.61T363.27-556.73T315.39-440t47.88,116.73T480-275.39Zm0-60q-44.31,0-74.46-30.15T375.38-440t30.15-74.46T480-544.62t74.46,30.15T584.62-440t-30.15,74.46T480-335.38ZM172.31-140Q142-140 121-161t-21-51.31V-667.69Q100-698 121-719t51.31-21H294.46l74-80H591.54l74,80H787.69Q818-740 839-719t21,51.31v455.38Q860-182 839-161t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-667.69q0-5.39-3.46-8.85T787.69-680H638.77l-73.38-80H394.62l-73.38,80H172.31q-5.39,0-8.85,3.46T160-667.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM480-440Z"/></svg></button>` +
    `<button type="button" data-testid="webview-url-bar-open-external" aria-label="Open externally" title="Open externally" class="${navBtnClass}"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H464.61v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-464.61h60v252.31Q820-182 799-161t-51.31,21H212.31ZM388.77-346.62l-42.15-42.15L717.85-760H560v-60H820v260H760V-717.85L388.77-346.62Z"/></svg></button>` +
    `</form>` +
    `</div>` +
    `<div data-testid="computer-live-stage" tabindex="-1" class="no-focus-ring relative min-h-0 flex-1 overflow-hidden bg-computer-live-stage outline-none">` +
    `<div data-testid="builtin-browser-webview-pool" class="w-full h-full">` +
    `<iframe sandbox="allow-scripts allow-forms allow-popups" class="w-full h-full border-0 bg-background"></iframe>` +
    `</div>` +
    `<canvas hidden class="w-full h-full block object-contain cursor-default"></canvas>` +
    `<img alt="Remote browser frame" hidden class="w-full h-full object-contain select-none" />` +
    `<div class="agc-stop-wrap" data-testid="remote-stream-take-control-container" data-visible="false" hidden>` +
    `<button type="button" data-testid="remote-stream-take-control-button" class="shadow-lg backdrop-blur-sm">Take control</button>` +
    `</div>` +
    `</div>`;

  if (shouldUseCustomBrowser()) {
    const abSlot = document.createElement('div');
    abSlot.dataset.csgSlot = 'browser-vdom';
    wrap.dataset.abMode = 'custom';
    wrap.appendChild(abSlot);
    void mountBrowserSurfaceAB(abSlot, { surfaceId: opts.surfaceId }).then((res) => {
      if (!res) wrap.dataset.abFallback = 'js';
    });
  }

  const iframe = wrap.querySelector('[data-testid="builtin-browser-webview-pool"] iframe');
  const urlForm = wrap.querySelector('[data-testid="browser-url-bar"]');
  const urlInput = wrap.querySelector('[data-testid="browser-url-input"]');
  const canvas = wrap.querySelector('canvas');
  const frameImg = wrap.querySelector('img');
  const leaseContainer = wrap.querySelector('[data-testid="remote-stream-take-control-container"]');
  const leaseBtn = wrap.querySelector('[data-testid="remote-stream-take-control-button"]');
  const stage = wrap.querySelector('[data-testid="computer-live-stage"]');

  const ctrl = new BrowserActuatorController({
    iframe,
    urlInput,
    panelEl: wrap,
    frameCanvasEl: canvas,
    frameImgEl: frameImg,
    leaseContainerEl: leaseContainer,
    leaseBtnEl: leaseBtn,
    mode: initialMode,
    remoteBaseUrl: opts.remoteBaseUrl ||
      (typeof window !== 'undefined' && typeof window.__CSG_API_BASE__ === 'string' && window.__CSG_API_BASE__.trim()) ||
      (typeof window !== 'undefined' && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === 'string' && window.__APP_CONFIG__.apiBase.trim()) ||
      (typeof window !== 'undefined' && window.location && window.location.origin && /^https?:/i.test(window.location.origin) ? window.location.origin : ''),
    remoteSessionId: opts.remoteSessionId ? String(opts.remoteSessionId) : '',
    stompBaseUrl: opts.stompBaseUrl || (duskStomp && duskStomp.directory) || DEFAULT_STOMP_DIRECTORY,
    stompRelayUrl:
      opts.stompRelayUrl ||
      (duskApi && typeof duskApi.getRelayUrl === 'function' && duskApi.getRelayUrl()) ||
      DEFAULT_STOMP_RELAY,
    duskStomp: opts.duskStomp || null,
    onLog: opts.onLog,
  });

  if (ctrl._isRemoteMode()) {
    ctrl.setTransportMode('remote');
    void ctrl.startRemoteStream('tab-1');
  } else {
    ctrl.setTransportMode(ctrl.mode);
    void ctrl.navigate('tab-1', 'about:blank');
  }

  wrap.querySelector('[data-testid="builtin-browser-back"]')?.addEventListener('click', () => void ctrl.control('tab-1', 'goBack'));
  wrap.querySelector('[data-testid="builtin-browser-forward"]')?.addEventListener('click', () => void ctrl.control('tab-1', 'goForward'));
  wrap.querySelector('[data-testid="builtin-browser-reload"]')?.addEventListener('click', () => void ctrl.control('tab-1', 'reload'));
  urlForm?.addEventListener('submit', (ev) => {
    ev.preventDefault();
    void ctrl.navigate('tab-1', urlInput?.value || '');
  });
  urlInput?.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      void ctrl.navigate('tab-1', urlInput.value);
    }
  });
  wrap.querySelector('[data-testid="webview-url-bar-downloads"]')?.addEventListener('click', () => {
    ctrl._log('webview:downloads-toggle', {});
  });
  wrap.querySelector('[data-testid="webview-url-bar-inspect-button"]')?.addEventListener('click', () => {
    ctrl._log('webview:inspect-toggle', {});
  });
  wrap.querySelector('[data-testid="webview-url-bar-screenshot"]')?.addEventListener('click', () => {
    void ctrl.capturePage('tab-1');
  });
  wrap.querySelector('[data-testid="webview-url-bar-open-external"]')?.addEventListener('click', () => {
    ctrl._log('shell:open-external', { url: urlInput?.value || '' });
  });
  leaseBtn?.addEventListener('click', () => {
    void ctrl.toggleControlLease();
  });

  const forwardPointer = (ev, type) => {
    if (!ctrl._isRemoteMode()) return;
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
    if (!ctrl._isRemoteMode()) return;
    void ctrl.sendKey('tab-1', { key: ev.key, code: ev.code, metaKey: ev.metaKey, ctrlKey: ev.ctrlKey });
  });

  container.appendChild(wrap);
  return ctrl;
}
