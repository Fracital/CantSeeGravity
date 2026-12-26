/*
 * CantSeeGravity Web QR Renderer and Remote Control Pairing Modal Helpers.
 *
 * Matches upstream Antigravity 2.43.1 (hMc, iMc, jMc, kMc, lMc, mMc, nMc, oMc, pMc)
 * using verbatim Tailwind classes, data-testid attributes, rounded QR modules,
 * separate 7x7 finder-eye <rect> pairs, and Remote Control pairing phases.
 *
 * Zero npm dependencies; pure browser + Node ES module.
 */

export const QR_STATES = Object.freeze([
  "initializing",
  "loading",
  "error",
  "ready",
  "fallback"
]);

export const QR_DEFAULTS = Object.freeze({
  SIZE_PX: 200,
  QUIET_ZONE_MODULES: 4,
  MODULE_ROUNDING: 0.35,
  ERROR_CORRECTION_LEVEL: 0,
  BACKGROUND: "transparent",
  FILL: "currentColor"
});

const ICON_PATHS = Object.freeze({
  close:
    "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z",
  content_copy:
    "M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
  check:
    "M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z",
  refresh:
    "M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z",
  warning:
    "M74.62-140L480-840L885.38-140H74.62ZM178-200H782L480-720L178-200Zm324.92-57.08q9.38-9.38 9.38-22.92t-9.38-22.92T480-312.31t-22.92,9.38T447.69-280t9.38,22.92T480-247.69t22.92-9.38ZM450-352.31h60v-200H450v200ZM480-460Z",
  error:
    "M502.92-300.15q9.38-9.38 9.38-22.92T502.92-346T480-355.38T457.08-346t-9.38,22.92t9.38,22.92T480-290.77t22.92-9.38ZM450-436.92h60v-240H450v240ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z",
  progress_activity:
    "M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z"
});

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderIconSvg(name, size = 16, className = "") {
  const pathD = ICON_PATHS[name];
  if (!pathD) {
    return "";
  }
  const clsAttr = className ? ` class="${escapeHtml(className)}"` : "";
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"${clsAttr}>` +
    `<path d="${pathD}"/></svg>`
  );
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

function getFinderEyes(size, quietZone) {
  return [
    { x: quietZone, y: quietZone, r: 0, c: 0 },
    { x: size - 7 + quietZone, y: quietZone, r: 0, c: size - 7 },
    { x: quietZone, y: size - 7 + quietZone, r: size - 7, c: 0 }
  ];
}

function isInFinderEye(row, col, size) {
  return (
    (row >= 0 && row < 7 && col >= 0 && col < 7) ||
    (row >= 0 && row < 7 && col >= size - 7 && col < size) ||
    (row >= size - 7 && row < size && col >= 0 && col < 7)
  );
}

/**
 * Convert a QR module matrix into an upstream hMc rounded dataPath string,
 * excluding the three 7x7 finder eyes (which are rendered as separate <rect> pairs).
 */
export function buildQrSvgPath(qrMatrix, offset = 0, moduleRounding = QR_DEFAULTS.MODULE_ROUNDING) {
  if (!qrMatrix || typeof qrMatrix !== "object") {
    throw new TypeError("buildQrSvgPath requires a { size, modules } object");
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

  const l = Math.max(0, Math.min(0.5, Number(moduleRounding ?? QR_DEFAULTS.MODULE_ROUNDING)));
  const isActiveData = (r, c) =>
    r >= 0 &&
    c >= 0 &&
    r < size &&
    c < size &&
    Boolean(getModuleBit(modules, size, c, r, bitPacked)) &&
    !isInFinderEye(r, c, size);

  const parts = [];
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (!isActiveData(row, col)) {
        continue;
      }
      const gx = col + offset;
      const gy = row + offset;
      const top = isActiveData(row - 1, col);
      const bottom = isActiveData(row + 1, col);
      const left = isActiveData(row, col - 1);
      const right = isActiveData(row, col + 1);

      const tl = !top && !left;
      const tr = !top && !right;
      const br = !bottom && !right;
      const bl = !bottom && !left;

      let d = `M${gx + (tl ? l : 0)},${gy}`;
      d += `L${gx + 1 - (tr ? l : 0)},${gy}`;
      if (tr) d += `A${l},${l} 0 0 1 ${gx + 1},${gy + l}`;
      d += `L${gx + 1},${gy + 1 - (br ? l : 0)}`;
      if (br) d += `A${l},${l} 0 0 1 ${gx + 1 - l},${gy + 1}`;
      d += `L${gx + (bl ? l : 0)},${gy + 1}`;
      if (bl) d += `A${l},${l} 0 0 1 ${gx},${gy + 1 - l}`;
      d += `L${gx},${gy + (tl ? l : 0)}`;
      if (tl) d += `A${l},${l} 0 0 1 ${gx + l},${gy}`;
      d += "Z";
      parts.push(d);
    }
  }
  return parts.join("");
}

/**
 * Render inline SVG markup matching upstream hMc (main.js:14664-14667):
 * rounded data modules, 3 finder-eye <rect> pairs, transparent background by default,
 * and currentColor fill.
 */
export function renderQrSvg(qrData, options = {}) {
  if (!qrData || typeof qrData !== "object") {
    throw new TypeError("renderQrSvg requires QR matrix or path data ({ size, modules | svgPath })");
  }
  const size = Number(qrData.size);
  if (!Number.isInteger(size) || size < 21 || size > 177 || (size - 21) % 4 !== 0) {
    throw new RangeError(`Invalid QR matrix size: ${qrData.size}`);
  }

  const quietZone = Number.isInteger(options.quietZone) && options.quietZone >= 0
    ? options.quietZone
    : Number.isInteger(qrData.quietZone) && qrData.quietZone >= 0
      ? qrData.quietZone
      : QR_DEFAULTS.QUIET_ZONE_MODULES;

  const widthPx = Number(options.size ?? options.sizePx ?? QR_DEFAULTS.SIZE_PX);
  const background = String(options.background ?? options.bgColor ?? QR_DEFAULTS.BACKGROUND);
  const className = options.className ? String(options.className) : "";
  const ariaLabel = String(options.ariaLabel ?? "QR code");
  const l = Math.max(
    0,
    Math.min(0.5, Number(options.moduleRounding ?? QR_DEFAULTS.MODULE_ROUNDING))
  );
  const dimension = size + quietZone * 2;
  const q = 7 * l * 0.9;
  const r = 3 * l;

  let dataPath;
  let needsTranslate = false;
  if (typeof qrData.svgPath === "string" && qrData.svgPath.trim().length > 0) {
    dataPath = qrData.svgPath.trim();
    needsTranslate = !qrData.pathIncludesQuietZone;
  } else if (qrData.modules) {
    dataPath = buildQrSvgPath(qrData, quietZone, l);
    needsTranslate = false;
  } else {
    throw new TypeError("renderQrSvg requires either qrData.svgPath or qrData.modules");
  }

  const eyes = getFinderEyes(size, quietZone);
  const eyesMarkup = eyes
    .map(
      (eye) =>
        `<rect x="${eye.x + 0.5}" y="${eye.y + 0.5}" width="6" height="6" rx="${q}" ry="${q}" fill="none" stroke="currentColor" stroke-width="1"/>` +
        `<rect x="${eye.x + 2}" y="${eye.y + 2}" width="3" height="3" rx="${r}" ry="${r}"/>`
    )
    .join("");

  const bgRect =
    background !== "transparent"
      ? `<rect width="${dimension}" height="${dimension}" fill="${escapeHtml(background)}"/>`
      : "";
  const pathEl = needsTranslate
    ? `<path d="${escapeHtml(dataPath)}" transform="translate(${quietZone} ${quietZone})"/>`
    : `<path d="${escapeHtml(dataPath)}"/>`;
  const classAttr = className ? ` class="${escapeHtml(className)}"` : "";

  return (
    `<svg${classAttr} width="${widthPx}" height="${widthPx}" ` +
    `viewBox="0 0 ${dimension} ${dimension}" role="img" ` +
    `aria-label="${escapeHtml(ariaLabel)}" xmlns="http://www.w3.org/2000/svg">` +
    `${bgRect}<g fill="currentColor">${pathEl}${eyesMarkup}</g></svg>`
  );
}

function renderCopyLinkRowHtml(url, copied = false) {
  const safeUrl = escapeHtml(url || "");
  const label = copied ? "Copied" : "Copy link";
  const icon = renderIconSvg(copied ? "check" : "content_copy", 16);
  return (
    `<div class="flex items-center gap-2 rounded-lg border p-1 pl-3">` +
    `<span class="flex-1 truncate font-mono text-sm text-muted-foreground">${safeUrl}</span>` +
    `<button type="button" class="agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md shrink-0" ` +
    `aria-label="${label}" title="${label}">${icon}</button>` +
    `</div>`
  );
}

/**
 * Render pairing modal body markup matching upstream oMc, nMc, pMc, and lMc
 * (main.js:14670-14685) for phases: initializing, loading, error, ready, fallback.
 */
export function renderQrStateHtml(state, data = {}) {
  if (!QR_STATES.includes(state)) {
    throw new RangeError(`Unknown QR pairing phase: ${state}`);
  }
  const title = escapeHtml(data.title || "Pair a new device");
  const svgMarkup = typeof data.svgMarkup === "string" ? data.svgMarkup : "";

  switch (state) {
    case "initializing":
      return (
        `<div data-testid="rc-pairing-initializing" class="flex flex-col gap-3 p-6 pr-10">` +
        `<h2 class="text-lg font-medium text-foreground">${title}</h2>` +
        `<p class="text-base leading-relaxed text-muted-foreground">Remote Control is still starting up. Try again in a moment.</p>` +
        `<div>` +
        `<button type="button" data-testid="rc-pairing-retry-button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5">Retry</button>` +
        `</div>` +
        `</div>`
      );
    case "loading":
      return (
        `<div data-testid="rc-pairing-loading" role="status" class="flex items-center gap-2 self-center py-12 text-base text-foreground opacity-80">` +
        `${renderIconSvg("progress_activity", 16, "animate-spin")}` +
        `<span>Preparing pairing code...</span>` +
        `</div>`
      );
    case "error":
      return (
        `<div data-testid="rc-pairing-error" class="flex flex-col gap-3 p-6 pr-10">` +
        `<h2 class="text-lg font-medium text-foreground">${title}</h2>` +
        `<div role="alert" class="flex items-start gap-2 text-base text-error">` +
        `${renderIconSvg("error", 18, "mt-0.5 shrink-0")}` +
        `<span>${escapeHtml(data.error || "Couldn't prepare a pairing code. Try again.")}</span>` +
        `</div>` +
        `<div>` +
        `<button type="button" data-testid="rc-pairing-retry-button" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5">Retry</button>` +
        `</div>` +
        `</div>`
      );
    case "fallback": {
      const fbTitle = escapeHtml(data.fallbackTitle || "Open in Remote Control");
      const fbDesc = escapeHtml(
        data.fallbackDescription ||
          "Continue your work from another device with Remote Control. Scan the QR code or open the link below."
      );
      return (
        `<div data-testid="rc-pairing-fallback-panel">` +
        `<div class="flex justify-center rounded-t-xl bg-background px-4 pb-4 pt-6 text-foreground">${svgMarkup}</div>` +
        `<div class="flex flex-col gap-3 p-4">` +
        `<div class="flex flex-col gap-1">` +
        `<h2 class="text-lg font-medium text-foreground">${fbTitle}</h2>` +
        `<p class="leading-relaxed text-muted-foreground">${fbDesc}</p>` +
        `</div>` +
        `${renderCopyLinkRowHtml(data.url, Boolean(data.linkCopied))}` +
        `</div>` +
        `</div>`
      );
    }
    case "ready": {
      const refreshErrorHtml = data.refreshError
        ? `<div data-testid="rc-pairing-refresh-error" role="alert" class="flex items-start gap-2 rounded-lg border border-error/30 bg-error/10 px-3 py-2 text-sm text-error">` +
          `${renderIconSvg("error", 16, "mt-0.5 shrink-0")}` +
          `<span class="min-w-0 flex-1 break-words leading-relaxed">${escapeHtml(data.refreshError)}</span>` +
          `<button type="button" data-testid="rc-pairing-refresh-error-dismiss" aria-label="Dismiss" class="agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md shrink-0">${renderIconSvg("close", 14)}</button>` +
          `</div>`
        : "";

      let bodyHtml;
      if (data.isExpired) {
        const disabledAttr = data.refreshing ? " disabled" : "";
        const spinnerHtml = data.refreshing
          ? `<span class="shrink-0 flex items-center">${renderIconSvg("progress_activity", 14, "animate-spin")}</span>`
          : "";
        bodyHtml =
          `<div data-testid="rc-pairing-expired-banner" role="status" class="flex flex-col items-center gap-3 rounded-lg border border-warning/30 bg-warning/10 px-4 py-6 text-center">` +
          `<span class="flex items-center gap-1.5 text-base font-medium text-warning">` +
          `${renderIconSvg("warning", 18, "shrink-0")}Pairing code expired` +
          `</span>` +
          `<button type="button" data-testid="rc-pairing-generate-new-code-button"${disabledAttr} class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 ${data.refreshing ? "pl-1.5 pr-2" : "px-2.5"}">${spinnerHtml}Generate new code</button>` +
          `</div>`;
      } else {
        const copied = Boolean(data.copied);
        const formattedCode = escapeHtml(data.formattedPairingCode || data.pairingCode || "");
        const expiryHtml = data.expiryText
          ? `<span data-testid="rc-pairing-code-expiry" data-screenshot-volatile="" class="text-sm tabular-nums text-muted-foreground">${escapeHtml(data.expiryText)}</span>`
          : "";
        const copyDisabled = !data.pairingCode && !data.formattedPairingCode ? " disabled" : "";
        const refreshDisabled = data.refreshing ? " disabled" : "";
        const copyIcon = renderIconSvg(copied ? "check" : "content_copy", 14);
        const refreshIcon = data.refreshing
          ? renderIconSvg("progress_activity", 14, "animate-spin")
          : renderIconSvg("refresh", 14);
        const replacedHtml = data.codeReplaced
          ? `<p data-testid="rc-pairing-code-replaced-note" class="text-sm text-muted-foreground">Previous 10-digit code was replaced. Earlier unused QR links stay valid until they expire.</p>`
          : "";

        bodyHtml =
          `<div class="flex flex-col gap-2 rounded-lg border bg-background p-3">` +
          `<div class="flex items-center justify-between gap-2">` +
          `<span class="text-sm font-medium text-muted-foreground">10-digit pairing code</span>` +
          `${expiryHtml}` +
          `</div>` +
          `<div data-testid="rc-pairing-code" class="font-mono text-3xl font-medium tracking-wider tabular-nums text-foreground">${formattedCode}</div>` +
          `<div class="flex flex-wrap items-center gap-2">` +
          `<button type="button" data-testid="rc-pairing-copy-code-button"${copyDisabled} class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 pl-1.5 pr-2"><span class="shrink-0 flex items-center">${copyIcon}</span>${copied ? "Copied" : "Copy code"}</button>` +
          `<button type="button" data-testid="rc-pairing-new-code-button"${refreshDisabled} class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 border border-border bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary h-7 text-base rounded-md gap-1.5 pl-1.5 pr-2"><span class="shrink-0 flex items-center">${refreshIcon}</span>New code</button>` +
          `</div>` +
          `${replacedHtml}` +
          `</div>` +
          `<div data-testid="rc-pairing-qr-section" class="flex flex-col gap-2">` +
          `<div class="flex justify-center rounded-lg border bg-background p-3 text-foreground">${svgMarkup}</div>` +
          `<p data-testid="rc-pairing-one-time-warning" class="flex items-center gap-1.5 text-sm text-warning">` +
          `${renderIconSvg("warning", 14, "shrink-0")}` +
          `<span>One-time link - don't share in chat</span>` +
          `</p>` +
          `<div data-testid="rc-pairing-copy-link-row">${renderCopyLinkRowHtml(data.url, Boolean(data.linkCopied))}</div>` +
          `</div>`;
      }

      return (
        `<div class="flex flex-col gap-4 p-5">` +
        `<div class="flex flex-col gap-1 pr-8">` +
        `<h2 class="text-lg font-medium text-foreground">${title}</h2>` +
        `<p class="text-sm leading-relaxed text-muted-foreground">Scan the QR code or enter the one-time code on your other device to pair automatically.</p>` +
        `</div>` +
        `${refreshErrorHtml}` +
        `${bodyHtml}` +
        `<p class="text-sm leading-relaxed text-muted-foreground">Single-use for one device; using either the code or QR link expires both. Requests without a valid code or link are automatically denied.</p>` +
        `</div>`
      );
    }
  }
}

/**
 * Render the Remote Control pairing modal shell matching upstream iMc and mMc
 * (main.js:14667, 14671-14672).
 */
export function renderQrSurfaceHtml(state = "ready", data = {}) {
  const safeState = QR_STATES.includes(state) ? state : "loading";
  const modalAriaLabel =
    safeState === "fallback"
      ? data.fallbackTitle || "Open in Remote Control"
      : data.title || "Pair a new device";
  const innerHtml = renderQrStateHtml(safeState, data);
  return (
    `<div role="dialog" aria-label="${escapeHtml(modalAriaLabel)}" class="border-border max-w-[420px] !p-0 min-h-[200px]">` +
    `<div class="relative flex flex-col">` +
    `<button type="button" aria-label="Close" class="absolute right-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-secondary hover:text-foreground">` +
    `${renderIconSvg("close", 16)}` +
    `</button>` +
    `<div data-testid="rc-pairing-modal" class="flex flex-col">${innerHtml}</div>` +
    `</div>` +
    `</div>`
  );
}
