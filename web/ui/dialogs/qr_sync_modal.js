/*
 * Antigravity QR Sync Enrollment & Scanner Modal
 * StandardModal (max-w-lg, 512px) on bg-card grounded in docs/sync/qr-enrollment-spec.md,
 * parity/reverse/bundles/main.js, and parity/css/stylesheets/compiled_tailwind.css.
 *
 * Renders:
 *   - 240x240px crisp inline SVG QR (from C11 core via @orchestrator / @ui-assets)
 *     with >=4-module quiet zone (#ffffff bg, #0d0d11 modules)
 *   - 5x5 numbered grid of all 25 Brave-v2 compatible sync chain words
 *     (click any word to copy, plus "Copy all 25 words" with copied flash)
 *   - 7 real states: generating, ready, copied, expired, scanning, scanned, failed
 *   - Scanner tab: getUserMedia + BarcodeDetector (where supported), camera permission
 *     handling, graceful fallback message, and manual paste fallback feeding the
 *     exact POST /v1/trust/enroll + /v1/trust/approve flow.
 */

export const QR_MODAL_STATES = Object.freeze([
  "generating",
  "ready",
  "copied",
  "expired",
  "scanning",
  "scanned",
  "failed",
]);

export const QR_SPEC_LIMITS = Object.freeze({
  WORD_COUNT: 25,
  DEFAULT_TTL_SEC: 1800,
  MAX_TTL_SEC: 3600,
  MODAL_WIDTH_PX: 512,
  QR_SIZE_PX: 240,
  QUIET_ZONE_MODULES: 4,
});

const FOCUSABLE_SEL =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const QR_MODAL_SHELL_STYLE_ID = "qr-modal-shell-style";

const QR_MODAL_SHELL_CSS = `
@keyframes modalFadeIn {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes modalScaleIn {
  from { opacity: 0; transform: scale(0.95); }
  to { opacity: 1; transform: scale(1); }
}
.animate-modalFadeIn {
  animation: modalFadeIn 200ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.animate-backdropFadeIn {
  animation: modalFadeIn 200ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
.animate-modalScaleIn {
  animation: modalScaleIn 200ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}
[data-modal-shell][data-closed] {
  animation: none;
  transition: none;
  pointer-events: none;
}
`;

const BTN_PRIMARY_CLASS =
  "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 px-2.5";

const BTN_SECONDARY_CLASS =
  "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5";

const QR_MODAL_HTML = `<div id="qr-sync-modal" hidden data-qr-state="generating" data-qr-mode="present" aria-hidden="true">
  <div id="qr-sync-backdrop" role="presentation" data-modal-shell="" data-closed="" data-testid="modal-backdrop" hidden class="fixed inset-0 animate-backdropFadeIn bg-black/25 z-[5000]" style="user-select: none; -webkit-user-select: none;"></div>
  <div id="qr-sync-positioner" class="flex items-center justify-center p-4 animate-modalFadeIn z-[5000] fixed inset-0">
    <div id="qr-sync-frame" role="dialog" aria-modal="true" aria-labelledby="qr-sync-title" tabindex="-1" data-modal-shell="" data-closed="" data-base-ui-focusable="" hidden class="agy-dialog relative shadow-lg max-h-full bg-card border border-border rounded-xl flex flex-col outline-none w-full p-4 max-w-lg animate-modalScaleIn">
      <div id="qr-sync-header" class="flex items-center mb-4 justify-between">
        <h2 id="qr-sync-title" class="text-lg font-medium text-foreground">Link Device with Sync Chain</h2>
        <button id="qr-sync-close" type="button" data-autofocus="true" class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md" aria-label="Close"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg></button>
      </div>
      <div class="overflow-y-auto flex-1 min-h-0">
        <div role="tablist" class="flex items-center gap-2 mb-3">
          <button id="qr-tab-present" type="button" class="${BTN_PRIMARY_CLASS}" role="tab" aria-selected="true" aria-controls="qr-panel-present">Show QR &amp; Words</button>
          <button id="qr-tab-scan" type="button" class="${BTN_SECONDARY_CLASS}" role="tab" aria-selected="false" aria-controls="qr-panel-scan">Scan / Paste Code</button>
        </div>
        <div id="qr-sync-status-badge" class="text-sm text-muted-foreground mb-3" role="status" aria-live="polite">Generating enrollment code...</div>
        <div id="qr-panel-present" role="tabpanel" aria-labelledby="qr-tab-present" class="flex flex-col gap-3">
          <div id="qr-sync-svg-slot" class="mx-auto flex h-[240px] w-[240px] items-center justify-center overflow-hidden rounded-xl bg-white text-[#0d0d11] shadow-md" aria-label="Enrollment QR code"></div>
          <div id="qr-sync-ttl" class="text-center text-sm text-muted-foreground tabular-nums">Expires in 30:00</div>
          <div id="qr-sync-words-grid" class="grid grid-cols-5 gap-2 w-full" aria-label="25 sync chain words"></div>
          <div class="flex items-center justify-end gap-2">
            <button id="qr-sync-regenerate" type="button" class="${BTN_SECONDARY_CLASS}" hidden>Regenerate</button>
            <button id="qr-copy-all-words" type="button" class="${BTN_PRIMARY_CLASS}">Copy all 25 words</button>
          </div>
        </div>
        <div id="qr-panel-scan" role="tabpanel" aria-labelledby="qr-tab-scan" class="flex flex-col gap-3" hidden>
          <video id="qr-scan-video" class="mx-auto h-[240px] w-[240px] rounded-xl bg-black object-cover" playsinline muted></video>
          <div id="qr-scan-camera-status" class="text-center text-sm text-secondary-foreground">Point camera at the Antigravity enrollment QR code</div>
          <textarea id="qr-scan-manual-input" class="w-full h-24 p-3 rounded-md bg-muted text-foreground border border-border focus:outline-none focus:ring-1 resize-none font-mono text-sm" placeholder="Paste QR JSON payload or 25 space-separated sync chain words..." aria-label="Manual sync code or 25 words"></textarea>
          <div class="flex items-center justify-end gap-2">
            <button id="qr-scan-manual-submit" type="button" class="${BTN_PRIMARY_CLASS}">Link Device</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>`;

function ensureQrModalShellStyle() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById(QR_MODAL_SHELL_STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = QR_MODAL_SHELL_STYLE_ID;
  style.textContent = QR_MODAL_SHELL_CSS;
  document.head.appendChild(style);
}

export function ensureQrModalRoot(rootId = "qr-sync-modal") {
  if (typeof document === "undefined") return null;
  let root = document.getElementById(rootId);
  if (root) return root;
  ensureQrModalShellStyle();
  if (!document.body) return null;
  const tpl = document.createElement("template");
  tpl.innerHTML = QR_MODAL_HTML.trim();
  root = tpl.content.firstElementChild;
  if (root && rootId !== "qr-sync-modal") root.id = rootId;
  if (root) document.body.appendChild(root);
  return root;
}

export function validateQrPayload(raw) {
  let obj = raw;
  if (typeof raw === "string") {
    try {
      obj = JSON.parse(raw.trim());
    } catch {
      return { ok: false, error: "Payload is not valid JSON" };
    }
  }
  if (!obj || typeof obj !== "object") {
    return { ok: false, error: "Payload must be a JSON object" };
  }
  if (obj.v !== 2) {
    return { ok: false, error: `Unsupported QR version: ${String(obj.v)}` };
  }
  if (typeof obj.host !== "string" || !obj.host.trim()) {
    return { ok: false, error: "Missing host" };
  }
  if (typeof obj.chain_seed !== "string" || !/^[0-9a-f]{64}$/.test(obj.chain_seed)) {
    return { ok: false, error: "chain_seed must be 64 lowercase hex chars" };
  }
  if (typeof obj.enroll_code !== "string" || !/^[0-9a-f]{32}$/.test(obj.enroll_code)) {
    return { ok: false, error: "enroll_code must be 32 lowercase hex chars" };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(obj.exp);
  if (!Number.isFinite(exp) || exp <= 0) {
    return { ok: false, error: "Missing or invalid exp timestamp" };
  }
  if (nowSec > exp) {
    return { ok: false, error: "Enrollment QR code has expired", expired: true };
  }
  if (exp - nowSec > QR_SPEC_LIMITS.MAX_TTL_SEC) {
    return { ok: false, error: "Enrollment QR TTL exceeds 3600s cap" };
  }
  return { ok: true, payload: obj };
}

export function parseSyncWordsInput(raw) {
  const words = String(raw || "")
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length !== QR_SPEC_LIMITS.WORD_COUNT) {
    return {
      ok: false,
      error: `Expected ${QR_SPEC_LIMITS.WORD_COUNT} sync chain words, got ${words.length}`,
    };
  }
  for (let i = 0; i < words.length; i++) {
    if (!/^[a-z]+$/.test(words[i])) {
      return { ok: false, error: `Word #${i + 1} must be lowercase ASCII letters` };
    }
  }
  return { ok: true, words };
}

export class QrSyncModalController {
  constructor(opts = {}) {
    this.rootId = opts.rootId || "qr-sync-modal";
    this.state = "generating";
    this.mode = "present"; // "present" | "scan"
    this.payload = null;
    this.words = [];
    this.expiresAt = 0;
    this.errorMessage = "";
    this.cameraStatus = "idle"; // "idle" | "requesting" | "active" | "denied" | "unsupported"
    this.mediaStream = null;
    this.scanRaf = 0;
    this.countdownTimer = 0;
    this.copiedTimer = 0;
    this.returnFocusEl = null;

    // Injectable hooks for @Main Worker (edge routes) and @ui-assets / @orchestrator (C11 QR renderer)
    this.onMintEnrollment = opts.onMintEnrollment || null;
    this.onRenderQrSvg = opts.onRenderQrSvg || null;
    this.onApprovePayload = opts.onApprovePayload || null;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onBackdropClick = this._onBackdropClick.bind(this);
  }

  getRoot() {
    return ensureQrModalRoot(this.rootId);
  }

  setState(nextState, detail = "") {
    if (!QR_MODAL_STATES.includes(nextState)) {
      throw new Error(`Invalid QR modal state: ${nextState}`);
    }
    this.state = nextState;
    if (nextState === "failed") {
      this.errorMessage = detail || "Enrollment failed";
    } else if (nextState !== "copied") {
      this.errorMessage = "";
    }
    this._syncDomState();
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("csg:qr-modal-state", {
          detail: { state: this.state, mode: this.mode, error: this.errorMessage },
        })
      );
    }
  }

  async open(openerEl = null) {
    const root = this.getRoot();
    if (!root) return false;
    const alreadyOpen = root.hasAttribute("data-open") && !root.hidden;
    if (!alreadyOpen || !this.returnFocusEl) {
      const candidate =
        openerEl instanceof HTMLElement
          ? openerEl
          : typeof document !== "undefined" && document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
      if (candidate && !root.contains(candidate)) {
        this.returnFocusEl = candidate;
      }
    }

    const backdrop = root.querySelector("#qr-sync-backdrop");
    const dialog = root.querySelector("#qr-sync-frame");
    root.hidden = false;
    root.removeAttribute("data-closed");
    root.setAttribute("data-open", "");
    root.setAttribute("aria-hidden", "false");
    for (const el of [backdrop, dialog]) {
      if (!el) continue;
      el.hidden = false;
      el.removeAttribute("data-closed");
      el.setAttribute("data-open", "");
    }

    document.addEventListener("keydown", this._onKeyDown, true);
    backdrop?.addEventListener("click", this._onBackdropClick);

    this.switchMode("present");
    const firstFocusable = root.querySelector('[data-autofocus="true"]') || root.querySelector(FOCUSABLE_SEL);
    if (firstFocusable instanceof HTMLElement) firstFocusable.focus({ preventScroll: true });

    if (this.onMintEnrollment) {
      await this.generate();
    } else {
      this.setState("generating");
    }
    return true;
  }

  close() {
    const root = this.getRoot();
    this.stopScanner();
    this._clearTimers();
    if (root) {
      const backdrop = root.querySelector("#qr-sync-backdrop");
      const dialog = root.querySelector("#qr-sync-frame");
      for (const el of [backdrop, dialog]) {
        if (!el) continue;
        el.setAttribute("data-closed", "");
        el.removeAttribute("data-open");
        el.hidden = true;
      }
      root.setAttribute("data-closed", "");
      root.removeAttribute("data-open");
      root.setAttribute("aria-hidden", "true");
      root.hidden = true;
      backdrop?.removeEventListener("click", this._onBackdropClick);
    }
    if (typeof document !== "undefined") {
      document.removeEventListener("keydown", this._onKeyDown, true);
    }
    if (this.returnFocusEl && this.returnFocusEl.isConnected) {
      this.returnFocusEl.focus({ preventScroll: true });
    }
    this.returnFocusEl = null;
    return true;
  }

  switchMode(mode) {
    this.mode = mode === "scan" ? "scan" : "present";
    if (this.mode !== "scan") {
      this.stopScanner();
    }
    const root = this.getRoot();
    if (!root) return;
    root.setAttribute("data-qr-mode", this.mode);
    const isPresent = this.mode === "present";
    const presentTab = root.querySelector("#qr-tab-present");
    const scanTab = root.querySelector("#qr-tab-scan");
    if (presentTab) {
      presentTab.setAttribute("aria-selected", isPresent ? "true" : "false");
      presentTab.className = isPresent ? BTN_PRIMARY_CLASS : BTN_SECONDARY_CLASS;
    }
    if (scanTab) {
      scanTab.setAttribute("aria-selected", !isPresent ? "true" : "false");
      scanTab.className = !isPresent ? BTN_PRIMARY_CLASS : BTN_SECONDARY_CLASS;
    }
    const presentPanel = root.querySelector("#qr-panel-present");
    const scanPanel = root.querySelector("#qr-panel-scan");
    if (presentPanel) presentPanel.hidden = !isPresent;
    if (scanPanel) scanPanel.hidden = isPresent;
    const showRegen = this.state === "expired" || this.state === "failed";
    const regenBtn = root.querySelector("#qr-sync-regenerate");
    if (regenBtn) regenBtn.hidden = !isPresent || !showRegen;
  }

  async generate() {
    this.setState("generating");
    if (!this.onMintEnrollment) {
      this.setState("failed", "Enrollment route handler not wired");
      return false;
    }
    try {
      const minted = await this.onMintEnrollment();
      return this.presentEnrollment(minted);
    } catch (err) {
      this.setState("failed", err instanceof Error ? err.message : String(err));
      return false;
    }
  }

  presentEnrollment({ payload, words, svgMarkup }) {
    const check = validateQrPayload(payload);
    if (!check.ok) {
      this.setState(check.expired ? "expired" : "failed", check.error);
      return false;
    }
    if (!Array.isArray(words) || words.length !== QR_SPEC_LIMITS.WORD_COUNT) {
      this.setState("failed", `Expected ${QR_SPEC_LIMITS.WORD_COUNT} sync words`);
      return false;
    }
    this.payload = check.payload;
    this.words = words.slice();
    this.expiresAt = check.payload.exp;

    this._renderQrSurface(svgMarkup);
    this._renderWordsGrid();
    this._startCountdown();
    this.setState("ready");
    return true;
  }

  _renderQrSurface(svgMarkup) {
    const root = this.getRoot();
    const box = root?.querySelector("#qr-sync-svg-slot");
    if (!box) return;
    if (typeof svgMarkup === "string" && svgMarkup.trim().startsWith("<svg")) {
      box.innerHTML = svgMarkup;
      return;
    }
    if (this.onRenderQrSvg && this.payload) {
      const rendered = this.onRenderQrSvg(JSON.stringify(this.payload));
      if (typeof rendered === "string" && rendered.trim().startsWith("<svg")) {
        box.innerHTML = rendered;
        return;
      }
    }
    box.textContent = "Awaiting C11 QR SVG renderer";
  }

  _renderWordsGrid() {
    const root = this.getRoot();
    const grid = root?.querySelector("#qr-sync-words-grid");
    if (!grid) return;
    grid.innerHTML = "";
    this.words.forEach((word, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-border bg-muted text-foreground hover:bg-secondary text-sm font-mono cursor-pointer transition-colors";
      btn.setAttribute("data-word-index", String(idx + 1));
      btn.setAttribute("data-word-value", word);
      btn.setAttribute("aria-label", `Copy word ${idx + 1}: ${word}`);
      const num = document.createElement("span");
      num.className = "text-xs text-muted-foreground tabular-nums";
      num.textContent = String(idx + 1);
      const txt = document.createElement("span");
      txt.className = "truncate";
      txt.textContent = word;
      btn.append(num, txt);
      btn.addEventListener("click", () => this.copyWord(idx, btn));
      grid.append(btn);
    });
  }

  async copyWord(index, cellEl = null) {
    const word = this.words[index];
    if (!word) return false;
    const ok = await this._writeClipboard(word);
    if (cellEl) {
      cellEl.setAttribute("data-copied", "true");
      setTimeout(() => cellEl.removeAttribute("data-copied"), 1200);
    }
    this._flashCopiedState(`Copied word #${index + 1}`);
    return ok;
  }

  async copyAllWords() {
    if (this.words.length !== QR_SPEC_LIMITS.WORD_COUNT) return false;
    const text = this.words.join(" ");
    const ok = await this._writeClipboard(text);
    this._flashCopiedState("Copied all 25 sync chain words");
    return ok;
  }

  _flashCopiedState(msg) {
    const prev = this.state;
    this.setState("copied", msg);
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => {
      if (this.state === "copied") {
        this.setState(prev === "expired" ? "expired" : "ready");
      }
    }, 1800);
  }

  async _writeClipboard(text) {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    return false;
  }

  _startCountdown() {
    clearInterval(this.countdownTimer);
    const tick = () => {
      const root = this.getRoot();
      const ttlEl = root?.querySelector("#qr-sync-ttl");
      const nowSec = Math.floor(Date.now() / 1000);
      const rem = Math.max(0, this.expiresAt - nowSec);
      const mm = String(Math.floor(rem / 60)).padStart(2, "0");
      const ss = String(rem % 60).padStart(2, "0");
      if (ttlEl) ttlEl.textContent = rem > 0 ? `Expires in ${mm}:${ss}` : "Code expired";
      if (rem === 0 && this.state !== "expired" && this.state !== "scanned") {
        clearInterval(this.countdownTimer);
        this.setState("expired");
      }
    };
    tick();
    this.countdownTimer = setInterval(tick, 1000);
  }

  async startScanner() {
    this.switchMode("scan");
    this.setState("scanning");
    const root = this.getRoot();
    const statusEl = root?.querySelector("#qr-scan-camera-status");
    const videoEl = root?.querySelector("#qr-scan-video");

    const hasCamera = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
    const hasDetector = typeof window !== "undefined" && "BarcodeDetector" in window;

    if (!hasCamera || !hasDetector) {
      this.cameraStatus = "unsupported";
      if (statusEl) {
        statusEl.textContent = !hasCamera
          ? "Camera unavailable in this context. Paste the QR JSON or 25 sync chain words below."
          : "BarcodeDetector API is not supported by this browser. Paste the QR JSON or 25 sync chain words below.";
      }
      return false;
    }

    this.cameraStatus = "requesting";
    if (statusEl) statusEl.textContent = "Requesting camera permission...";
    try {
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      this.cameraStatus = "active";
      if (statusEl) statusEl.textContent = "Point camera at the Antigravity enrollment QR code";
      if (videoEl) {
        videoEl.srcObject = this.mediaStream;
        await videoEl.play();
      }
      const detector = new window.BarcodeDetector({ formats: ["qr_code"] });
      const loop = async () => {
        if (this.state !== "scanning" || !this.mediaStream) return;
        try {
          const codes = videoEl ? await detector.detect(videoEl) : [];
          if (codes && codes.length > 0 && codes[0].rawValue) {
            this.stopScanner();
            await this.submitScannedRaw(codes[0].rawValue);
            return;
          }
        } catch {}
        this.scanRaf = requestAnimationFrame(loop);
      };
      this.scanRaf = requestAnimationFrame(loop);
      return true;
    } catch (err) {
      this.cameraStatus = "denied";
      const msg =
        err && err.name === "NotAllowedError"
          ? "Camera permission denied. Use the manual paste fallback below."
          : "Unable to access camera. Use the manual paste fallback below.";
      if (statusEl) statusEl.textContent = msg;
      this.setState("failed", msg);
      return false;
    }
  }

  stopScanner() {
    if (this.scanRaf) {
      cancelAnimationFrame(this.scanRaf);
      this.scanRaf = 0;
    }
    if (this.mediaStream) {
      for (const track of this.mediaStream.getTracks()) track.stop();
      this.mediaStream = null;
    }
    const videoEl = this.getRoot()?.querySelector("#qr-scan-video");
    if (videoEl) videoEl.srcObject = null;
  }

  async submitScannedRaw(rawText) {
    const trimmed = String(rawText || "").trim();
    if (!trimmed) {
      this.setState("failed", "Paste a QR payload JSON or 25 sync chain words");
      return false;
    }
    let validated;
    if (trimmed.startsWith("{")) {
      validated = validateQrPayload(trimmed);
      if (!validated.ok) {
        this.setState(validated.expired ? "expired" : "failed", validated.error);
        return false;
      }
    } else {
      const wordsRes = parseSyncWordsInput(trimmed);
      if (!wordsRes.ok) {
        this.setState("failed", wordsRes.error);
        return false;
      }
      validated = { ok: true, words: wordsRes.words };
    }

    this.setState("scanned");
    if (this.onApprovePayload) {
      try {
        await this.onApprovePayload(validated.payload || { words: validated.words });
      } catch (err) {
        this.setState("failed", err instanceof Error ? err.message : String(err));
        return false;
      }
    }
    return true;
  }

  _syncDomState() {
    const root = this.getRoot();
    if (!root) return;
    root.setAttribute("data-qr-state", this.state);
    const badge = root.querySelector("#qr-sync-status-badge");
    if (badge) {
      const labels = {
        generating: "Generating enrollment code...",
        ready: "Ready to scan",
        copied: "Copied to clipboard",
        expired: "Code expired",
        scanning: "Scanning for QR code",
        scanned: "Device approved",
        failed: this.errorMessage || "Enrollment failed",
      };
      badge.textContent = labels[this.state] || this.state;
    }
    const copyBtn = root.querySelector("#qr-copy-all-words");
    if (copyBtn) {
      copyBtn.textContent = this.state === "copied" ? "Copied 25 words" : "Copy all 25 words";
    }
    const regenBtn = root.querySelector("#qr-sync-regenerate");
    if (regenBtn) {
      regenBtn.hidden =
        this.mode !== "present" || (this.state !== "expired" && this.state !== "failed");
    }
  }

  _clearTimers() {
    clearInterval(this.countdownTimer);
    clearTimeout(this.copiedTimer);
    this.countdownTimer = 0;
    this.copiedTimer = 0;
  }

  _onBackdropClick() {
    this.close();
  }

  _onKeyDown(ev) {
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      this.close();
      return;
    }
    if (ev.key === "Tab") {
      const root = this.getRoot();
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll(FOCUSABLE_SEL)).filter(
        (n) =>
          n.getClientRects().length > 0 &&
          !n.closest("[hidden]") &&
          (typeof getComputedStyle !== "function" ||
            (getComputedStyle(n).visibility !== "hidden" && getComputedStyle(n).display !== "none"))
      );
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (ev.shiftKey && document.activeElement === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && document.activeElement === last) {
        ev.preventDefault();
        first.focus();
      }
    }
  }
}

export function createEdgeQrHandlers({ baseUrl = "", getOwnerBearer = null, renderQrSvg = null } = {}) {
  return {
    async onMintEnrollment() {
      const headers = { "Content-Type": "application/json" };
      const bearer = typeof getOwnerBearer === "function" ? await getOwnerBearer() : null;
      if (bearer) headers.Authorization = `Bearer ${bearer}`;
      const res = await fetch(`${baseUrl}/v1/trust/qr-code`, {
        method: "POST",
        credentials: "include",
        headers,
        body: JSON.stringify({ ttl_sec: QR_SPEC_LIMITS.DEFAULT_TTL_SEC }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.payload) {
        throw new Error(data.error || `POST /v1/trust/qr-code failed (${res.status})`);
      }
      const payload = typeof data.payload === "string" ? JSON.parse(data.payload) : data.payload;
      const words = Array.isArray(data.words) ? data.words : [];
      const svgMarkup =
        typeof data.svg === "string"
          ? data.svg
          : typeof renderQrSvg === "function"
            ? renderQrSvg(JSON.stringify(payload))
            : null;
      return { payload, words, svgMarkup };
    },
    onRenderQrSvg: renderQrSvg,
    async onApprovePayload(payloadOrWords) {
      const res = await fetch(`${baseUrl}/v1/trust/qr-redeem`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadOrWords),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || `POST /v1/trust/qr-redeem failed (${res.status})`);
      }
      return data;
    },
  };
}

export function wireQrSyncModal(opts = {}) {
  const merged =
    opts.onMintEnrollment || opts.onApprovePayload
      ? opts
      : { ...createEdgeQrHandlers(opts), ...opts };
  const ctrl = new QrSyncModalController(merged);
  const root = ctrl.getRoot();
  if (root && root.getAttribute("data-qr-wired") !== "1") {
    root.setAttribute("data-qr-wired", "1");
    root.querySelector("#qr-sync-close")?.addEventListener("click", () => ctrl.close());
    root.querySelector("#qr-tab-present")?.addEventListener("click", () => ctrl.switchMode("present"));
    root.querySelector("#qr-tab-scan")?.addEventListener("click", () => ctrl.startScanner());
    root.querySelector("#qr-copy-all-words")?.addEventListener("click", () => ctrl.copyAllWords());
    root.querySelector("#qr-sync-regenerate")?.addEventListener("click", () => ctrl.generate());
    root.querySelector("#qr-scan-manual-submit")?.addEventListener("click", () => {
      const input = root.querySelector("#qr-scan-manual-input");
      ctrl.submitScannedRaw(input?.value || "");
    });
  }
  if (typeof window !== "undefined") {
    window.csgQrSyncModal = ctrl;
  }
  return ctrl;
}

export async function openQrSyncModal(opts = {}) {
  const existing = typeof window !== "undefined" ? window.csgQrSyncModal : null;
  const ctrl = existing && typeof existing.open === "function" ? existing : wireQrSyncModal(opts);
  const opener = opts && opts.openerEl ? opts.openerEl : null;
  await ctrl.open(opener);
  if (opts && opts.mode === "scan") {
    await ctrl.startScanner();
  }
  return ctrl;
}

if (typeof window !== "undefined") {
  window.csgOpenQrSync = (openerEl = null, opts = {}) => {
    const merged = opts && typeof opts === "object" ? { ...opts } : {};
    if (openerEl && !merged.openerEl) merged.openerEl = openerEl;
    return openQrSyncModal(merged);
  };
  if (!window.__csgQrSyncEventBound) {
    window.__csgQrSyncEventBound = true;
    window.addEventListener("csg:open-qr-sync", (ev) => {
      const detail = ev && ev.detail && typeof ev.detail === "object" ? ev.detail : {};
      openQrSyncModal(detail);
    });
  }
}
