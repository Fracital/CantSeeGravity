/*
 * CantSeeGravity Web QR Renderer, 25-Word 5x5 Grid, and 7-State Surface Helpers.
 *
 * Single source of truth: this module NEVER encodes QR codes in JS.
 * It consumes the module matrix or SVG path produced by the C11 QR core
 * (src/uikit/qr/ and src/qr/) and renders crisp inline SVG at any DPR
 * inside the captured Antigravity glass token system.
 *
 * Zero npm dependencies; pure browser + Node ES module.
 */

export const QR_STATES = Object.freeze([
  "generating",
  "ready",
  "copied",
  "expired",
  "scanning",
  "scanned",
  "failed"
]);

export const QR_DEFAULTS = Object.freeze({
  SIZE_PX: 240,
  BG_COLOR: "#ffffff",
  FG_COLOR: "#0d0d11",
  QUIET_ZONE_MODULES: 4,
  MIN_QUIET_ZONE_MODULES: 4,
  MARK_SIZE_PX: 44,
  MIN_MARK_MATRIX_SIZE: 33, // QR Version 4 (33x33) or higher at ECC H
  WORD_COUNT: 25
});

/*
 * Verbatim Antigravity A-mark path (parity/assets/svg_icons.json[72], AntigravityIcon@3309279,
 * hash cbc9e89e57b6, viewBox 0 0 180 180) on a crisp #FFFFFF rounded plate from
 * web/ui/brand/svg/qr-center-badge.svg. Only rendered when centerMarkVerified === true.
 */
export const QR_CENTER_MARK_PATH =
  "M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625" +
  "C121.748 110.625 128.31 28.125 89.8727 28.125" +
  "C51.4352 28.125 57.9977 110.625 27.0602 140.625" +
  "C15.8102 151.875 27.9977 154.688 35.4977 149.062" +
  "C64.5602 129.375 62.6852 94.6875 89.8727 94.6875" +
  "C117.06 94.6875 115.185 129.375 144.248 149.062Z";

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Read a contiguous row-major uint8_t[size * size] QR module matrix from
 * WASM linear memory exported by the C11 QR core.
 */
export function readMatrixFromWasm(memory, ptr, size) {
  if (!memory || !(memory.buffer instanceof ArrayBuffer)) {
    throw new TypeError("readMatrixFromWasm requires a WebAssembly.Memory instance");
  }
  const n = Number(size);
  if (!Number.isInteger(n) || n < 21 || n > 177 || (n - 21) % 4 !== 0) {
    throw new RangeError(`Invalid QR matrix size: ${size}`);
  }
  const len = n * n;
  const view = new Uint8Array(memory.buffer, ptr >>> 0, len);
  return { size: n, modules: new Uint8Array(view) };
}

function getModuleBit(modules, size, x, y, bitPacked) {
  if (Array.isArray(modules) && Array.isArray(modules[0])) {
    return modules[y][x] ? 1 : 0;
  }
  const idx = y * size + x;
  if (bitPacked) {
    return (modules[idx >> 3] >> (idx & 7)) & 1;
  }
  return modules[idx] ? 1 : 0;
}

/**
 * Convert a C-provided QR module matrix into a run-length merged SVG path string.
 * Merges consecutive dark modules on each row into a single rectangle subpath so
 * coordinates stay exact integers and render crisply at any device pixel ratio.
 */
export function buildQrSvgPath(qrMatrix, offset = 0) {
  if (!qrMatrix || typeof qrMatrix !== "object") {
    throw new TypeError("buildQrSvgPath requires a { size, modules } object from the C11 QR core");
  }
  const size = Number(qrMatrix.size);
  if (!Number.isInteger(size) || size < 21 || size > 177 || (size - 21) % 4 !== 0) {
    throw new RangeError(`Invalid QR matrix size: ${qrMatrix.size}`);
  }
  const modules = qrMatrix.modules;
  const bitPacked = Boolean(qrMatrix.bitPacked);
  if (!modules) {
    throw new TypeError("QR matrix is missing modules buffer");
  }

  const parts = [];
  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x < size) {
      if (!getModuleBit(modules, size, x, y, bitPacked)) {
        x++;
        continue;
      }
      const startX = x;
      while (x < size && getModuleBit(modules, size, x, y, bitPacked)) {
        x++;
      }
      const runLen = x - startX;
      parts.push(`M${startX + offset} ${y + offset}h${runLen}v1h-${runLen}z`);
    }
  }
  return parts.join("");
}

/**
 * Render crisp inline SVG markup for a C11-encoded QR code.
 *
 * Accepts either:
 *   - { size, svgPath, quietZone?, pathIncludesQuietZone?, centerMarkVerified? }
 *   - { size, modules, bitPacked?, quietZone?, centerMarkVerified? }
 */
export function renderQrSvg(qrData, options = {}) {
  if (!qrData || typeof qrData !== "object") {
    throw new TypeError("renderQrSvg requires C11 QR output ({ size, modules | svgPath })");
  }
  const size = Number(qrData.size);
  if (!Number.isInteger(size) || size < 21 || size > 177 || (size - 21) % 4 !== 0) {
    throw new RangeError(`Invalid QR matrix size: ${qrData.size}`);
  }

  const quietZone = Math.max(
    QR_DEFAULTS.MIN_QUIET_ZONE_MODULES,
    Number.isInteger(options.quietZone)
      ? options.quietZone
      : Number.isInteger(qrData.quietZone)
        ? qrData.quietZone
        : QR_DEFAULTS.QUIET_ZONE_MODULES
  );

  const widthPx = Number(options.sizePx || QR_DEFAULTS.SIZE_PX);
  const bg = String(options.bgColor || QR_DEFAULTS.BG_COLOR);
  const fg = String(options.fgColor || QR_DEFAULTS.FG_COLOR);
  const label = String(options.ariaLabel || "Sync chain enrollment QR code");
  const totalModules = size + quietZone * 2;

  let pathD;
  let needsTranslate = false;
  if (typeof qrData.svgPath === "string" && qrData.svgPath.trim().length > 0) {
    pathD = qrData.svgPath.trim();
    needsTranslate = !qrData.pathIncludesQuietZone;
  } else if (qrData.modules) {
    pathD = buildQrSvgPath(qrData, quietZone);
    needsTranslate = false;
  } else {
    throw new TypeError("renderQrSvg requires either qrData.svgPath or qrData.modules from C11 QR core");
  }

  const centerMarkVerified = Boolean(
    options.centerMarkVerified ??
      qrData.centerMarkVerified ??
      qrData.has_center_hole ??
      false
  );
  const includeMark = centerMarkVerified && size >= QR_DEFAULTS.MIN_MARK_MATRIX_SIZE;

  let markMarkup = "";
  if (includeMark) {
    const markPx = Number(options.markSizePx || QR_DEFAULTS.MARK_SIZE_PX);
    const markModules =
      Number.isInteger(qrData.hole_size) && qrData.hole_size > 0
        ? qrData.hole_size
        : (markPx / widthPx) * totalModules;
    const markOrigin = (totalModules - markModules) / 2;
    const scale = markModules / 180;
    markMarkup =
      `<g class="csg-qr-center-badge" transform="translate(${markOrigin.toFixed(3)} ${markOrigin.toFixed(3)}) scale(${scale.toFixed(5)})" shape-rendering="geometricPrecision">` +
      `<rect x="4" y="4" width="172" height="172" rx="34" fill="#FFFFFF" stroke="#0c1f17" stroke-width="6"/>` +
      `<path d="${QR_CENTER_MARK_PATH}" fill="#0c1f17"/>` +
      `</g>`;
  }

  const pathEl = needsTranslate
    ? `<path d="${escapeHtml(pathD)}" fill="${escapeHtml(fg)}" transform="translate(${quietZone} ${quietZone})"/>`
    : `<path d="${escapeHtml(pathD)}" fill="${escapeHtml(fg)}"/>`;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="csg-qr-svg" ` +
    `width="${widthPx}" height="${widthPx}" ` +
    `viewBox="0 0 ${totalModules} ${totalModules}" ` +
    `shape-rendering="crispEdges" role="img" aria-label="${escapeHtml(label)}" ` +
    `data-qr-size="${size}" data-qr-quiet-zone="${quietZone}" ` +
    `data-qr-center-mark="${includeMark ? "1" : "0"}">` +
    `<rect x="0" y="0" width="${totalModules}" height="${totalModules}" fill="${escapeHtml(bg)}"/>` +
    `${pathEl}${markMarkup}</svg>`
  );
}

/**
 * Create an onRenderQrSvg(payloadJson) bridge compatible with QrSyncModalController
 * using a C11/WASM encoder callback that returns { size, modules | svgPath }.
 */
export function createC11QrSvgRenderer(encodeFn, defaultOptions = {}) {
  if (typeof encodeFn !== "function") {
    throw new TypeError("createC11QrSvgRenderer requires a C11/WASM encode function");
  }
  return function onRenderQrSvg(payloadJson, overrideOptions = {}) {
    const qrData = encodeFn(payloadJson);
    return renderQrSvg(qrData, { ...defaultOptions, ...overrideOptions });
  };
}

/**
 * Validate and format the 25 Brave-v2 sync chain words into space-separated clipboard text.
 */
export function formatWordsClipboardText(words) {
  if (!Array.isArray(words) || words.length !== QR_DEFAULTS.WORD_COUNT) {
    throw new RangeError(`Expected ${QR_DEFAULTS.WORD_COUNT} sync chain words`);
  }
  const clean = words.map((w, i) => {
    const s = String(w || "").trim().toLowerCase();
    if (!/^[a-z]+$/.test(s)) {
      throw new TypeError(`Invalid sync word at index ${i + 1}: "${w}"`);
    }
    return s;
  });
  return clean.join(" ");
}

/**
 * Render the 5x5 numbered grid of all 25 sync chain words plus the Copy all 25 words button.
 */
export function renderWordGridHtml(words, options = {}) {
  const joined = formatWordsClipboardText(words);
  const cleanWords = joined.split(" ");
  const copiedIndex = Number(options.copiedIndex || 0);
  const copiedAll = Boolean(options.copiedAll);

  const cells = cleanWords
    .map((word, idx) => {
      const ordinal = idx + 1;
      const isCopied = copiedIndex === ordinal;
      return (
        `<button type="button" class="csg-qr-word-chip agy-qr-word-cell" ` +
        `data-word-index="${ordinal}" data-word="${escapeHtml(word)}" ` +
        `${isCopied ? 'data-copied="1" ' : ""}` +
        `aria-label="Copy word ${ordinal}: ${escapeHtml(word)}">` +
        `<span class="csg-qr-word-idx agy-qr-word-num">${ordinal}</span>` +
        `<span class="csg-qr-word-text">${escapeHtml(word)}</span>` +
        `</button>`
      );
    })
    .join("");

  return (
    `<div class="csg-qr-words-wrap">` +
    `<div class="csg-qr-words-grid" role="group" aria-label="25 sync chain words">${cells}</div>` +
    `<div class="csg-qr-words-actions">` +
    `<button type="button" class="csg-qr-copy-all" data-action="copy-all-words" ` +
    `${copiedAll ? 'data-copied="1" ' : ""}>` +
    `${copiedAll ? "Copied 25 words" : "Copy all 25 words"}` +
    `</button>` +
    `</div>` +
    `</div>`
  );
}

/**
 * Wire per-word click-to-copy and Copy all 25 words on a rendered word grid element.
 */
export function bindWordGridCopy(rootEl, words, writeClipboard) {
  if (!rootEl || typeof rootEl.addEventListener !== "function") {
    return () => {};
  }
  const allText = formatWordsClipboardText(words);
  const copyFn =
    typeof writeClipboard === "function"
      ? writeClipboard
      : async (text) => {
          if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
          }
        };

  const flashCopied = (el) => {
    if (!el) return;
    el.setAttribute("data-copied", "1");
    setTimeout(() => {
      el.removeAttribute("data-copied");
    }, 1200);
  };

  const onClick = async (ev) => {
    const target = ev.target?.closest?.("[data-word-index], [data-action='copy-all-words']");
    if (!target) return;
    if (target.getAttribute("data-action") === "copy-all-words") {
      await copyFn(allText);
      flashCopied(target);
      return;
    }
    const word = target.getAttribute("data-word");
    if (word) {
      await copyFn(word);
      flashCopied(target);
    }
  };

  rootEl.addEventListener("click", onClick);
  return () => rootEl.removeEventListener("click", onClick);
}

/**
 * Render state body markup for any of the 7 canonical QR sync modal states:
 * generating, ready, copied, expired, scanning, scanned, failed.
 */
export function renderQrStateHtml(state, data = {}) {
  if (!QR_STATES.includes(state)) {
    throw new RangeError(`Unknown QR modal state: ${state}`);
  }
  const ttlText = escapeHtml(data.ttlText || "Expires in 30:00");
  const svgMarkup = typeof data.svgMarkup === "string" ? data.svgMarkup : "";
  const wordsHtml = Array.isArray(data.words) && data.words.length === QR_DEFAULTS.WORD_COUNT
    ? renderWordGridHtml(data.words, { copiedAll: state === "copied", copiedIndex: data.copiedIndex })
    : "";

  switch (state) {
    case "generating":
      return (
        `<div class="csg-qr-state csg-qr-state-generating" data-state="generating">` +
        `<div class="csg-qr-frame"><div class="csg-qr-skeleton" aria-label="Generating QR code"></div></div>` +
        `<p class="csg-qr-status-text">Generating one-time enrollment code...</p>` +
        `</div>`
      );
    case "ready":
      return (
        `<div class="csg-qr-state csg-qr-state-ready" data-state="ready">` +
        `<div class="csg-qr-frame">${svgMarkup}</div>` +
        `<p class="csg-qr-ttl">${ttlText}</p>` +
        `${wordsHtml}` +
        `</div>`
      );
    case "copied":
      return (
        `<div class="csg-qr-state csg-qr-state-copied" data-state="copied">` +
        `<div class="csg-qr-frame">${svgMarkup}</div>` +
        `<p class="csg-qr-status-badge csg-qr-status-copied">Copied to clipboard</p>` +
        `${wordsHtml}` +
        `</div>`
      );
    case "expired":
      return (
        `<div class="csg-qr-state csg-qr-state-expired" data-state="expired">` +
        `<div class="csg-qr-frame csg-qr-frame-expired">${svgMarkup}` +
        `<div class="csg-qr-expired-overlay">` +
        `<span>Code expired</span>` +
        `<button type="button" class="csg-qr-regenerate" data-action="regenerate-qr">Generate new code</button>` +
        `</div></div>` +
        `</div>`
      );
    case "scanning":
      return (
        `<div class="csg-qr-state csg-qr-state-scanning" data-state="scanning">` +
        `<div class="csg-qr-scan-viewport">` +
        `<video class="csg-qr-scan-video" playsinline muted></video>` +
        `<div class="csg-qr-scan-line" aria-hidden="true"></div>` +
        `</div>` +
        `<p class="csg-qr-status-text">${escapeHtml(data.cameraStatus || "Point camera at sync QR code or paste below")}</p>` +
        `</div>`
      );
    case "scanned":
      return (
        `<div class="csg-qr-state csg-qr-state-scanned" data-state="scanned">` +
        `<p class="csg-qr-status-badge csg-qr-status-scanned">${escapeHtml(data.message || "Device trusted and sync chain linked")}</p>` +
        `</div>`
      );
    case "failed":
      return (
        `<div class="csg-qr-state csg-qr-state-failed" data-state="failed">` +
        `<p class="csg-qr-status-badge csg-qr-status-failed">${escapeHtml(data.error || "Enrollment failed")}</p>` +
        `<button type="button" class="csg-qr-retry" data-action="retry-qr">Try again</button>` +
        `</div>`
      );
  }
}

/**
 * Render the 8-node QR surface markup matching src/uikit/qr/csg_uikit_qr.c
 * 1:1 (IDs: csg-qr-surface-root, csg-qr-frame, csg-qr-svg-host,
 * csg-qr-status-badge, csg-qr-word-grid, csg-qr-copy-all, csg-qr-scan-btn,
 * csg-qr-refresh-btn; events: qr.copy_all_words, qr.start_scan, qr.refresh_code).
 */
export function renderQrSurfaceHtml(state = "ready", data = {}) {
  const safeState = QR_STATES.includes(state) ? state : "ready";
  const svgMarkup = typeof data.svgMarkup === "string" ? data.svgMarkup : "";
  const wordsInner =
    Array.isArray(data.words) && data.words.length === QR_DEFAULTS.WORD_COUNT
      ? data.words
          .map((w, idx) => {
            const word = escapeHtml(String(w || "").trim().toLowerCase());
            const n = idx + 1;
            return (
              `<button type="button" class="csg-qr-word-chip agy-qr-word-cell" ` +
              `data-word-index="${n}" data-word="${word}">` +
              `<span class="csg-qr-word-idx agy-qr-word-num">${n}</span>` +
              `<span class="csg-qr-word-text">${word}</span>` +
              `</button>`
            );
          })
          .join("")
      : "";
  return (
    `<div id="csg-qr-surface-root" class="csg-qr-root" data-state="${safeState}">` +
    `<span id="csg-qr-status-badge" class="csg-qr-status">${safeState}</span>` +
    `<div id="csg-qr-frame" class="csg-qr-frame">` +
    `<div id="csg-qr-svg-host" class="csg-qr-svg-host">${svgMarkup}</div>` +
    `</div>` +
    `<div id="csg-qr-word-grid" class="csg-qr-words csg-qr-words-grid">${wordsInner}</div>` +
    `<button type="button" id="csg-qr-copy-all" class="csg-qr-btn csg-qr-copy-all" data-action="qr.copy_all_words">Copy all</button>` +
    `<button type="button" id="csg-qr-scan-btn" class="csg-qr-btn" data-action="qr.start_scan">Scan QR</button>` +
    `<button type="button" id="csg-qr-refresh-btn" class="csg-qr-btn" data-action="qr.refresh_code">Refresh</button>` +
    `</div>`
  );
}
