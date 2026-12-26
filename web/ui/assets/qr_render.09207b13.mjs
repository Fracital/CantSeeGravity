/*
 * CantSeeGravity Web QR Renderer and Remote Control Pairing Modal Helpers.
 *
 * Consumes the module matrix or SVG path produced by the C11 QR core
 * (src/uikit/qr/ and src/qr/) and renders upstream Antigravity hMc SVG
 * and iMc/kMc/lMc/mMc/nMc/oMc/pMc pairing modal markup.
 *
 * Zero npm dependencies; pure browser + Node ES module.
 */

export const QR_STATES = Object.freeze([
  "generating",
  "initializing",
  "ready",
  "expired",
  "failed"
]);

export const QR_DEFAULTS = Object.freeze({
  size: 200,
  quietZone: 4,
  moduleRounding: 0.35,
  background: "transparent",
  fill: "currentColor",
  ariaLabel: "QR code",
  sizes: Object.freeze({
    default: 200,
    fallback: 220,
    pairing: 160,
    thumbnail: 84
  })
});

const ICON_PATHS = Object.freeze({
  check:
    "M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z",
  close:
    "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z",
  content_copy:
    "M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
  error:
    "M502.92-300.15q9.38-9.38 9.38-22.92T502.92-346T480-355.38T457.08-346t-9.38,22.92t9.38,22.92T480-290.77t22.92-9.38ZM450-436.92h60v-240H450v240ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z",
  progress_activity:
    "M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z",
  refresh:
    "M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z",
  warning:
    "M74.62-140L480-840L885.38-140H74.62ZM178-200H782L480-720L178-200Zm324.92-57.08q9.38-9.38 9.38-22.92t-9.38-22.92T480-312.31t-22.92,9.38T447.69-280t9.38,22.92T480-247.69t22.92-9.38ZM450-352.31h60v-200H450v200ZM480-460Z"
});

const BUTTON_BASE =
  "inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50";

const BUTTON_VARIANTS = Object.freeze({
  primary: "bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none",
  secondary: "bg-secondary text-secondary-foreground hover:text-foreground border-none",
  outline:
    "border border-border bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary",
  ghost:
    "bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary"
});

const BUTTON_SIZES = Object.freeze({
  sm: "h-7 text-base rounded-md gap-1.5",
  "icon-sm": "h-5 w-5 shrink-0 flex items-center justify-center rounded-md"
});

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderIconSvg(name, size = 16, className = "", ariaHidden = true) {
  const path = ICON_PATHS[name];
  if (!path) return "";
  const clsAttr = className ? ` class="${escapeHtml(className)}"` : "";
  const hiddenAttr = ariaHidden ? ' aria-hidden="true"' : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 -960 960 960" fill="currentColor"${clsAttr}${hiddenAttr}>` +
    `<path d="${path}"/></svg>`
  );
}

function buildButtonClass(variant, size, hasIcon = false, extraClass = "") {
  const isIcon = size === "icon-sm";
  const padding = isIcon ? "" : hasIcon ? "pl-1.5 pr-2" : "px-2.5";
  return [
    `agy-button agy-button-${size}`,
    BUTTON_BASE,
    BUTTON_VARIANTS[variant] || BUTTON_VARIANTS.secondary,
    BUTTON_SIZES[size] || BUTTON_SIZES.sm,
    padding,
    extraClass
  ]
    .filter(Boolean)
    .join(" ");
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
 * Convert a C-provided QR module matrix into upstream hMc rounded-module data path
 * (excluding the 3 7x7 finder eye regions) and finder eye coordinates.
 */
export function buildQrSvgPath(
  qrMatrix,
  offset = QR_DEFAULTS.quietZone,
  moduleRounding = QR_DEFAULTS.moduleRounding
) {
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

  const l = Math.max(0, Math.min(0.5, Number(moduleRounding)));
  const eyeOrigins = [
    { r: 0, c: 0 },
    { r: 0, c: size - 7 },
    { r: size - 7, c: 0 }
  ];
  const inEye = (r, c) =>
    eyeOrigins.some((e) => r >= e.r && r < e.r + 7 && c >= e.c && c < e.c + 7);
  const isDataDark = (r, c) =>
    r >= 0 &&
    c >= 0 &&
    r < size &&
    c < size &&
    Boolean(getModuleBit(modules, size, c, r, bitPacked)) &&
    !inEye(r, c);

  let dataPath = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isDataDark(r, c)) continue;
      const gx = c + offset;
      const gy = r + offset;
      const up = isDataDark(r - 1, c);
      const down = isDataDark(r + 1, c);
      const left = isDataDark(r, c - 1);
      const right = isDataDark(r, c + 1);
      const tl = !up && !left;
      const tr = !up && !right;
      const br = !down && !right;
      const bl = !down && !left;

      dataPath += `M${gx + (tl ? l : 0)},${gy}`;
      dataPath += `L${gx + 1 - (tr ? l : 0)},${gy}`;
      if (tr) dataPath += `A${l},${l} 0 0 1 ${gx + 1},${gy + l}`;
      dataPath += `L${gx + 1},${gy + 1 - (br ? l : 0)}`;
      if (br) dataPath += `A${l},${l} 0 0 1 ${gx + 1 - l},${gy + 1}`;
      dataPath += `L${gx + (bl ? l : 0)},${gy + 1}`;
      if (bl) dataPath += `A${l},${l} 0 0 1 ${gx},${gy + 1 - l}`;
      dataPath += `L${gx},${gy + (tl ? l : 0)}`;
      if (tl) dataPath += `A${l},${l} 0 0 1 ${gx + l},${gy}`;
      dataPath += "Z";
    }
  }
  return dataPath;
}

/**
 * Render upstream hMc inline SVG markup for a C11-encoded QR code.
 *
 * Accepts either:
 *   - { size, svgPath, quietZone?, pathIncludesQuietZone? }
 *   - { size, modules, bitPacked?, quietZone? }
 */
export function renderQrSvg(qrData, options = {}) {
  if (!qrData || typeof qrData !== "object") {
    throw new TypeError("renderQrSvg requires C11 QR output ({ size, modules | svgPath })");
  }
  const size = Number(qrData.size);
  if (!Number.isInteger(size) || size < 21 || size > 177 || (size - 21) % 4 !== 0) {
    throw new RangeError(`Invalid QR matrix size: ${qrData.size}`);
  }

  const quietZone = Number.isInteger(options.quietZone) && options.quietZone >= 0
    ? options.quietZone
    : Number.isInteger(qrData.quietZone) && qrData.quietZone >= 0
      ? qrData.quietZone
      : QR_DEFAULTS.quietZone;

  const widthPx = Number(options.size ?? options.sizePx ?? QR_DEFAULTS.size);
  const rounding = Math.max(
    0,
    Math.min(0.5, Number(options.moduleRounding ?? QR_DEFAULTS.moduleRounding))
  );
  const background = String(options.background ?? QR_DEFAULTS.background);
  const className = options.className ? String(options.className) : "";
  const ariaLabel = String(options.ariaLabel ?? QR_DEFAULTS.ariaLabel);
  const dimension = size + quietZone * 2;

  let innerMarkup = "";
  if (qrData.modules) {
    const dataPath = buildQrSvgPath(qrData, quietZone, rounding);
    const eyes = [
      { x: quietZone, y: quietZone },
      { x: size - 7 + quietZone, y: quietZone },
      { x: quietZone, y: size - 7 + quietZone }
    ];
    const outerRx = 7 * rounding * 0.9;
    const innerRx = 3 * rounding;
    const eyesMarkup = eyes
      .map(
        (eye) =>
          `<rect x="${eye.x + 0.5}" y="${eye.y + 0.5}" width="6" height="6" rx="${outerRx}" ry="${outerRx}" fill="none" stroke="currentColor" stroke-width="1"/>` +
          `<rect x="${eye.x + 2}" y="${eye.y + 2}" width="3" height="3" rx="${innerRx}" ry="${innerRx}"/>`
      )
      .join("");
    innerMarkup = `<g fill="currentColor"><path d="${dataPath}"/>${eyesMarkup}</g>`;
  } else if (typeof qrData.svgPath === "string" && qrData.svgPath.trim().length > 0) {
    const pathD = qrData.svgPath.trim();
    const pathEl = qrData.pathIncludesQuietZone
      ? `<path d="${escapeHtml(pathD)}"/>`
      : `<path d="${escapeHtml(pathD)}" transform="translate(${quietZone} ${quietZone})"/>`;
    innerMarkup = `<g fill="currentColor">${pathEl}</g>`;
  } else {
    throw new TypeError("renderQrSvg requires either qrData.svgPath or qrData.modules from C11 QR core");
  }

  const classAttr = className ? ` class="${escapeHtml(className)}"` : "";
  const bgRect =
    background !== "transparent"
      ? `<rect width="${dimension}" height="${dimension}" fill="${escapeHtml(background)}"/>`
      : "";

  return (
    `<svg${classAttr} width="${widthPx}" height="${widthPx}" ` +
    `viewBox="0 0 ${dimension} ${dimension}" role="img" ` +
    `aria-label="${escapeHtml(ariaLabel)}" xmlns="http://www.w3.org/2000/svg">` +
    `${bgRect}${innerMarkup}</svg>`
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
 * Render upstream kMc copy-link row.
 */
export function renderCopyLinkRowHtml(url = "", options = {}) {
  const copied = Boolean(options.copied);
  const label = copied ? "Copied" : "Copy link";
  const icon = renderIconSvg(copied ? "check" : "content_copy", 16);
  const btnCls = buildButtonClass("ghost", "icon-sm", false, "shrink-0");
  return (
    `<div class="flex items-center gap-2 rounded-lg border p-1 pl-3">` +
    `<span class="flex-1 truncate font-mono text-sm text-muted-foreground">${escapeHtml(url)}</span>` +
    `<button type="button" data-action="copy-link" aria-label="${label}" title="${label}" class="${btnCls}">` +
    `${icon}</button></div>`
  );
}

/**
 * Render upstream nMc 10-digit pairing code card.
 */
export function renderPairingCodeCardHtml(data = {}) {
  const code = String(data.formattedPairingCode ?? data.pairingCode ?? "");
  const expiryText = data.expiryText || data.ttlText || "";
  const codeCopied = Boolean(data.codeCopied);
  const refreshing = Boolean(data.refreshing);
  const codeReplaced = Boolean(data.codeReplaced);

  const copyBtnCls = buildButtonClass("secondary", "sm", true);
  const newBtnCls = buildButtonClass("outline", "sm", true);
  const copyIcon = renderIconSvg(codeCopied ? "check" : "content_copy", 14);
  const newIcon = refreshing
    ? renderIconSvg("progress_activity", 14, "animate-spin")
    : renderIconSvg("refresh", 14);

  const expiryHtml = expiryText
    ? `<span data-testid="rc-pairing-code-expiry" data-screenshot-volatile="" class="text-sm tabular-nums text-muted-foreground">${escapeHtml(expiryText)}</span>`
    : "";

  const replacedHtml = codeReplaced
    ? `<p data-testid="rc-pairing-code-replaced-note" class="text-sm text-muted-foreground">Previous 10-digit code was replaced. Earlier unused QR links stay valid until they expire.</p>`
    : "";

  return (
    `<div class="flex flex-col gap-2 rounded-lg border bg-background p-3">` +
    `<div class="flex items-center justify-between gap-2">` +
    `<span class="text-sm font-medium text-muted-foreground">10-digit pairing code</span>` +
    `${expiryHtml}</div>` +
    `<div data-testid="rc-pairing-code" class="font-mono text-3xl font-medium tracking-wider tabular-nums text-foreground">${escapeHtml(code)}</div>` +
    `<div class="flex flex-wrap items-center gap-2">` +
    `<button type="button" data-testid="rc-pairing-copy-code-button" class="${copyBtnCls}"${code ? "" : " disabled"}>` +
    `<span class="shrink-0 flex items-center">${copyIcon}</span>${codeCopied ? "Copied" : "Copy code"}</button>` +
    `<button type="button" data-testid="rc-pairing-new-code-button" class="${newBtnCls}"${refreshing ? " disabled" : ""}>` +
    `<span class="shrink-0 flex items-center">${newIcon}</span>New code</button>` +
    `</div>${replacedHtml}</div>`
  );
}

/**
 * Render upstream oMc / nMc pairing modal body for the given state:
 * generating (loading), initializing, ready, expired, failed (error).
 */
export function renderQrStateHtml(state, data = {}) {
  if (!QR_STATES.includes(state)) {
    throw new RangeError(`Unknown QR modal state: ${state}`);
  }
  const title = escapeHtml(data.title || "Pair a new device");
  const svgMarkup = typeof data.svgMarkup === "string" ? data.svgMarkup : "";
  const url = String(data.url || "");

  switch (state) {
    case "generating":
      return (
        `<div data-testid="rc-pairing-loading" role="status" class="flex items-center gap-2 self-center py-12 text-base text-foreground opacity-80">` +
        `${renderIconSvg("progress_activity", 16, "animate-spin")}` +
        `<span>Preparing pairing code...</span></div>`
      );
    case "initializing": {
      const retryBtnCls = buildButtonClass("secondary", "sm", false);
      return (
        `<div data-testid="rc-pairing-initializing" class="flex flex-col gap-3 p-6 pr-10">` +
        `<h2 class="text-lg font-medium text-foreground">${title}</h2>` +
        `<p class="text-base leading-relaxed text-muted-foreground">Remote Control is still starting up. Try again in a moment.</p>` +
        `<div><button type="button" data-testid="rc-pairing-retry-button" class="${retryBtnCls}">Retry</button></div>` +
        `</div>`
      );
    }
    case "ready": {
      const codeCard = renderPairingCodeCardHtml(data);
      const copyRow = renderCopyLinkRowHtml(url, { copied: Boolean(data.linkCopied) });
      return (
        `<div class="flex flex-col gap-4 p-5">` +
        `<div class="flex flex-col gap-1 pr-8">` +
        `<h2 class="text-lg font-medium text-foreground">${title}</h2>` +
        `<p class="text-sm leading-relaxed text-muted-foreground">Scan the QR code or enter the one-time code on your other device to pair automatically.</p>` +
        `</div>` +
        `${codeCard}` +
        `<div data-testid="rc-pairing-qr-section" class="flex flex-col gap-2">` +
        `<div class="flex justify-center rounded-lg border bg-background p-3 text-foreground">${svgMarkup}</div>` +
        `<p data-testid="rc-pairing-one-time-warning" class="flex items-center gap-1.5 text-sm text-warning">` +
        `${renderIconSvg("warning", 14, "shrink-0")}<span>One-time link - don't share in chat</span></p>` +
        `<div data-testid="rc-pairing-copy-link-row">${copyRow}</div>` +
        `</div>` +
        `<p class="text-sm leading-relaxed text-muted-foreground">Single-use for one device; using either the code or QR link expires both. Requests without a valid code or link are automatically denied.</p>` +
        `</div>`
      );
    }
    case "expired": {
      const refreshing = Boolean(data.refreshing);
      const genBtnCls = buildButtonClass("primary", "sm", refreshing);
      const genIcon = refreshing
        ? `<span class="shrink-0 flex items-center">${renderIconSvg("progress_activity", 14, "animate-spin")}</span>`
        : "";
      return (
        `<div class="flex flex-col gap-4 p-5">` +
        `<div class="flex flex-col gap-1 pr-8">` +
        `<h2 class="text-lg font-medium text-foreground">${title}</h2>` +
        `<p class="text-sm leading-relaxed text-muted-foreground">Scan the QR code or enter the one-time code on your other device to pair automatically.</p>` +
        `</div>` +
        `<div data-testid="rc-pairing-expired-banner" role="status" class="flex flex-col items-center gap-3 rounded-lg border border-warning/30 bg-warning/10 px-4 py-6 text-center">` +
        `<span class="flex items-center gap-1.5 text-base font-medium text-warning">` +
        `${renderIconSvg("warning", 18, "shrink-0")}Pairing code expired</span>` +
        `<button type="button" data-testid="rc-pairing-generate-new-code-button" class="${genBtnCls}"${refreshing ? " disabled" : ""}>` +
        `${genIcon}Generate new code</button></div>` +
        `<p class="text-sm leading-relaxed text-muted-foreground">Single-use for one device; using either the code or QR link expires both. Requests without a valid code or link are automatically denied.</p>` +
        `</div>`
      );
    }
    case "failed": {
      const retryBtnCls = buildButtonClass("secondary", "sm", false);
      const errText = escapeHtml(data.error || "Couldn't prepare a pairing code. Try again.");
      return (
        `<div data-testid="rc-pairing-error" class="flex flex-col gap-3 p-6 pr-10">` +
        `<h2 class="text-lg font-medium text-foreground">${title}</h2>` +
        `<div role="alert" class="flex items-start gap-2 text-base text-error">` +
        `${renderIconSvg("error", 18, "mt-0.5 shrink-0")}<span>${errText}</span></div>` +
        `<div><button type="button" data-testid="rc-pairing-retry-button" class="${retryBtnCls}">Retry</button></div>` +
        `</div>`
      );
    }
  }
}

/**
 * Render upstream iMc/mMc pairing dialog surface markup.
 */
export function renderQrSurfaceHtml(state = "ready", data = {}) {
  const safeState = QR_STATES.includes(state) ? state : "ready";
  const ariaLabel = escapeHtml(data.ariaLabel || data.title || "Pair a new device");
  const bodyHtml = renderQrStateHtml(safeState, data);
  return (
    `<div role="dialog" aria-label="${ariaLabel}" class="border-border max-w-[420px] !p-0 min-h-[200px]">` +
    `<div class="relative flex flex-col">` +
    `<button type="button" aria-label="Close" class="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground">` +
    `${renderIconSvg("close", 16)}</button>` +
    `<div data-testid="rc-pairing-modal" class="flex flex-col">${bodyHtml}</div>` +
    `</div></div>`
  );
}
