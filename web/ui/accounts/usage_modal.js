/*
 * 1:1 Antigravity Usage Matrix Renderer & Panel (Wave 51).
 *
 * Grounded verbatim in:
 *   - /home/dev/src/agentic-patches/patches/antigravity/live.js:11575-11685,14710-15750
 *   - /home/dev/src/agentic-patches/patches/antigravity/live.css:5876-6059,7704-7870
 *   - Live backend: GET /api/usage (antigravity/profiles + providers + legacy quotas fallback)
 *
 * Zero npm, zero bundler, plain ASCII, no invented DOM IDs.
 */
(function () {
  "use strict";

  let svgUidCounter = 0;
  function uniqueLogoSvg(svg) {
    if (!svg || typeof svg !== "string") return "";
    const uid = "u" + (++svgUidCounter);
    const idMap = new Map();
    let out = svg.replace(/\bid="([^"]+)"/g, (_m, id) => {
      const next = id + "-" + uid;
      idMap.set(id, next);
      return 'id="' + next + '"';
    });
    if (idMap.size > 0) {
      out = out.replace(/url\(#([^)]+)\)/g, (_m, id) => {
        const next = idMap.get(id);
        return next ? "url(#" + next + ")" : _m;
      });
    }
    return out;
  }

  /* Verbatim SVGs from /home/dev/src/agentic-patches/patches/antigravity/live.js */
  const USAGE_TOGGLE_SVG =
    '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M8 2a6 6 0 1 1-4.24 1.76"/>' +
    '<path d="M8 5v3.5l2.2 1.3"/>' +
    "</svg>";

  const USAGE_REFRESH_SVG =
    '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9L13.5 5.5"/><path d="M13.5 2.5v3h-3"/></svg>';

  const USAGE_CLOSE_SVG =
    '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">' +
    '<path d="M4 4l8 8M12 4l-8 8"/></svg>';

  const GEMINI_LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="gemini" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" class="shrink-0 select-none agy-gemini-logo" style="display:block;width:14px;height:14px;">' +
    "<defs>" +
    '<linearGradient id="agy-gem-base" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#EA4335"/><stop offset="35%" stop-color="#FBBC04"/><stop offset="68%" stop-color="#34A853"/><stop offset="100%" stop-color="#4285F4"/></linearGradient>' +
    '<radialGradient id="agy-gem-r" cx="50%" cy="6%" r="46%"><stop offset="0%" stop-color="#EA4335"/><stop offset="45%" stop-color="#EA4335" stop-opacity="0.85"/><stop offset="100%" stop-color="#EA4335" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="agy-gem-y" cx="6%" cy="50%" r="46%"><stop offset="0%" stop-color="#FBBC04"/><stop offset="45%" stop-color="#FBBC04" stop-opacity="0.85"/><stop offset="100%" stop-color="#FBBC04" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="agy-gem-g" cx="50%" cy="94%" r="46%"><stop offset="0%" stop-color="#34A853"/><stop offset="45%" stop-color="#34A853" stop-opacity="0.85"/><stop offset="100%" stop-color="#34A853" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="agy-gem-b" cx="94%" cy="50%" r="46%"><stop offset="0%" stop-color="#4285F4"/><stop offset="45%" stop-color="#4285F4" stop-opacity="0.85"/><stop offset="100%" stop-color="#4285F4" stop-opacity="0"/></radialGradient>' +
    "</defs>" +
    '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-base)"/>' +
    '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-r)"/>' +
    '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-y)"/>' +
    '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-g)"/>' +
    '<path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-gem-b)"/>' +
    "</svg>";

  const MINIMAX_LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="minimax" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" class="shrink-0 select-none" style="display:block;width:14px;height:14px;">' +
    '<defs><linearGradient id="agy-mm-g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="#ff6b6b"/><stop offset="50%" stop-color="#e23b7c"/><stop offset="100%" stop-color="#7c3aed"/>' +
    "</linearGradient></defs>" +
    '<rect x="0.5" y="0.5" width="23" height="23" rx="5" fill="#000000"/>' +
    '<rect x="3.5" y="9" width="2.4" height="6" rx="1.2" fill="url(#agy-mm-g)"/>' +
    '<rect x="7.1" y="6" width="2.4" height="12" rx="1.2" fill="url(#agy-mm-g)"/>' +
    '<rect x="10.7" y="8" width="2.4" height="8" rx="1.2" fill="url(#agy-mm-g)"/>' +
    '<rect x="14.3" y="4.5" width="2.4" height="15" rx="1.2" fill="url(#agy-mm-g)"/>' +
    '<rect x="17.9" y="8.5" width="2.4" height="7" rx="1.2" fill="url(#agy-mm-g)"/>' +
    "</svg>";

  const CLAUDE_LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="claude" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#d97757" class="shrink-0 select-none agy-claude-logo" style="display:block;width:14px;height:14px;color:#d97757;">' +
    '<path d="M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z"/>' +
    "</svg>";

  const OPENAI_LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="chatgpt" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#10a37f" class="shrink-0 select-none agy-openai-logo" style="display:block;width:14px;height:14px;color:#10a37f;">' +
    '<path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" fill="#10a37f"/>' +
    "</svg>";

  const DEEPSEEK_LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="deepseek" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#4d6bfe" class="shrink-0 select-none agy-deepseek-logo" style="display:block;width:14px;height:14px;color:#4d6bfe;">' +
    '<path d="M21.4 10.6c-.9-.2-1.8.1-2.5.7-.4.3-.8.3-1.1 0-1.2-1.1-2.9-1.9-5.1-2.2-.8-.1-1.3-.7-1.1-1.5.2-.6.7-1 1.3-1 .5 0 .9-.4.9-.9s-.4-.9-.9-.9c-1.5 0-2.8 1-3.1 2.5-.1.6-.7 1.1-1.3 1.1-3.1.2-5.7 2.2-6.6 5.2-.5 1.8-.3 3.7.7 5.2.9 1.4 2.4 2.4 4.2 2.7 1.2.2 2.5.3 3.8.3 4.3 0 8.1-2 10.2-5.5.4-.7.8-1.5 1-2.3.3-.9.7-1.5 1.3-2 .4-.3.4-1-.1-1.2-.5-.2-1-.2-1.6-.2zM9.2 14.3c-.7 0-1.2-.5-1.2-1.2s.5-1.2 1.2-1.2 1.2.5 1.2 1.2-.5 1.2-1.2 1.2zm6.8 2.4c-1.2 1.5-3.1 2.3-5.2 2.3-1.1 0-2.2-.1-3.2-.4-.4-.1-.6-.5-.5-.9.1-.4.5-.6.9-.5.9.2 1.8.3 2.8.3 1.7 0 3.2-.6 4.1-1.7.3-.3.7-.4 1-.1.3.3.4.7.1 1z" fill="#4d6bfe"/>' +
    "</svg>";

  const OPENCODE_LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="opencode" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#8b5cf6" fill-rule="evenodd" class="shrink-0 select-none agy-opencode-logo" style="display:block;width:14px;height:14px;color:#8b5cf6;"><path d="M16 6H8v12h8V6zm4 16H4V2h16v20z"/></svg>';

  const FREEBUFF_LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="freebuff" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#22c55e" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 select-none" style="display:block;width:14px;height:14px;"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg>';

  const PUTER_LOGO_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="puter" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" class="shrink-0 select-none" style="display:block;width:14px;height:14px;"><path d="M6.5 19a4.5 4.5 0 0 1-.42-8.98 6 6 0 0 1 11.73-1.4A4 4 0 0 1 18 19H6.5Z"/></svg>';

  function pickProviderIcon(key) {
    const k = String(key || "").toLowerCase();
    if (k.includes("minimax")) return MINIMAX_LOGO_SVG;
    if (k.includes("claude") || k.includes("anthropic")) return CLAUDE_LOGO_SVG;
    if (k.includes("chatgpt") || k.includes("openai") || k.includes("gpt")) return OPENAI_LOGO_SVG;
    if (k.includes("deepseek")) return DEEPSEEK_LOGO_SVG;
    if (k.includes("opencode")) return OPENCODE_LOGO_SVG;
    if (k.includes("puter")) return PUTER_LOGO_SVG;
    if (k.includes("freebuff")) return FREEBUFF_LOGO_SVG;
    return GEMINI_LOGO_SVG;
  }

  function ensureUsageModalStyles() {
    if (document.querySelector('style[data-csg-role="usage-modal-style"]')) return;
    const style = document.createElement("style");
    style.dataset.csgRole = "usage-modal-style";
    style.textContent =
      ".agy-menu-submenu.agy-menu-usage-submenu{min-width:340px;width:max-content;max-width:min(560px,calc(100vw - 24px));max-height:min(72vh,520px);padding:8px;}" +
      ".agy-menu-usage-loading{padding:8px 10px;font-size:12px;color:var(--muted-foreground);}" +
      ".agy-usage-matrix{display:flex;flex-direction:column;gap:2px;padding:4px 2px 2px;min-width:340px;max-width:min(560px,calc(100vw - 40px));}" +
      ".agy-usage-section-head{display:grid;align-items:center;gap:4px;padding:4px 6px 2px;font-size:10px;font-weight:600;letter-spacing:0.04em;text-transform:uppercase;color:var(--muted-foreground);user-select:none;}" +
      ".agy-usage-section-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}" +
      ".agy-usage-col-label{min-width:52px;text-align:right;white-space:nowrap;}" +
      ".agy-usage-cols-4{grid-template-columns:minmax(110px,1fr) repeat(4,minmax(52px,auto));}" +
      ".agy-usage-cols-3{grid-template-columns:minmax(110px,1fr) repeat(3,minmax(52px,auto));}" +
      ".agy-usage-cols-2{grid-template-columns:minmax(110px,1fr) repeat(2,minmax(52px,auto));}" +
      ".agy-usage-acct-row{display:grid;align-items:center;gap:4px;min-height:26px;padding:3px 6px;border-radius:var(--radius-md,6px);font-size:var(--text-sm,12px);line-height:1.25;color:var(--foreground);transition:background-color 120ms ease;}" +
      ".agy-usage-acct-row:hover{background:color-mix(in oklab,var(--foreground) 5%,transparent);}" +
      ".agy-usage-acct-row[data-excluded='true']{opacity:0.58;}" +
      ".agy-usage-acct-left{display:flex;align-items:center;gap:5px;min-width:0;overflow:hidden;}" +
      ".agy-usage-acct-icon{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex-shrink:0;}" +
      ".agy-usage-acct-icon svg{width:14px;height:14px;}" +
      ".agy-usage-acct-name{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500;}" +
      ".agy-usage-acct-dot{color:var(--muted-foreground);opacity:0.65;flex-shrink:0;user-select:none;}" +
      ".agy-usage-acct-plan{font-size:var(--text-sm,12px);color:var(--muted-foreground);opacity:0.85;white-space:nowrap;flex-shrink:0;}" +
      ".agy-usage-acct-tag{display:inline-flex;align-items:center;padding:1px 5px;border-radius:var(--radius-sm,4px);font-size:10px;font-weight:500;line-height:1.2;white-space:nowrap;flex-shrink:0;background:var(--secondary);color:var(--muted-foreground);}" +
      ".agy-usage-acct-tag--plan{color:var(--foreground);opacity:0.85;}" +
      ".agy-usage-cell{display:inline-flex;align-items:center;justify-content:flex-end;min-width:52px;max-width:100%;box-sizing:border-box;gap:4px;white-space:nowrap;font-variant-numeric:tabular-nums;}" +
      ".agy-usage-ring{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex-shrink:0;}" +
      ".agy-usage-pct{display:inline-block;width:28px;text-align:right;flex-shrink:0;font-size:11px;line-height:1;}" +
      ".agy-usage-pct--label{width:auto;max-width:100%;white-space:normal;overflow-wrap:anywhere;text-align:right;line-height:1.2;}" +
      ".agy-usage-ring-green{stroke:var(--color-green-600,#4e7c3d);}" +
      ".agy-usage-ring-yellow{stroke:var(--color-yellow-600,oklch(68.1% 0.162 75.834));}" +
      ".agy-usage-ring-red{stroke:var(--color-red-600,#cb3d3d);}" +
      ".agy-usage-ring-muted{stroke:currentColor;}" +
      "html.light .agy-usage-ring-green,html.agy-theme-light .agy-usage-ring-green{stroke:var(--color-green-500,#63984f);}" +
      "html.light .agy-usage-ring-yellow,html.agy-theme-light .agy-usage-ring-yellow{stroke:var(--color-yellow-500,oklch(79.5% 0.184 86.047));}" +
      "html.light .agy-usage-ring-red,html.agy-theme-light .agy-usage-ring-red{stroke:var(--color-red-500,#de5555);}" +
      ".agy-usage-pct-warn{color:var(--warning,#f3c949);font-weight:500;}" +
      ".agy-usage-pct-muted{color:var(--muted-foreground);}" +
      "[data-agy-usage-host='right-sidebar'] .agy-usage-matrix{padding:0;gap:2px;min-width:0;width:100%;max-width:100%;overflow-x:hidden;}" +
      "[data-agy-usage-host='right-sidebar'] .agy-usage-acct-row,[data-agy-usage-host='right-sidebar'] .agy-usage-section-head{padding-left:2px;padding-right:2px;gap:3px;}" +
      "[data-agy-usage-host='right-sidebar'] .agy-usage-cols-4{grid-template-columns:minmax(66px,1fr) repeat(4,minmax(48px,auto));}" +
      "[data-agy-usage-host='right-sidebar'] .agy-usage-cols-3{grid-template-columns:minmax(116px,1fr) repeat(3,minmax(44px,auto));}" +
      "[data-agy-usage-host='right-sidebar'] .agy-usage-cols-2{grid-template-columns:minmax(116px,1fr) repeat(2,minmax(44px,auto));}" +
      "[data-agy-usage-host='right-sidebar'] .agy-usage-col-label,[data-agy-usage-host='right-sidebar'] .agy-usage-cell{min-width:44px;}" +
      "[data-agy-usage-host='right-sidebar'] .agy-usage-pct{font-size:10px;width:26px;}" +
      "@keyframes csg-usage-fade-in{from{opacity:0;}to{opacity:1;}}" +
      "@keyframes csg-usage-fade-out{from{opacity:1;}to{opacity:0;}}" +
      "@keyframes csg-usage-modal-in{from{opacity:0;transform:translate3d(0,4px,0) scale(0.97);}to{opacity:1;transform:translate3d(0,0,0) scale(1);}}" +
      "@keyframes csg-usage-modal-out{from{opacity:1;transform:translate3d(0,0,0) scale(1);}to{opacity:0;transform:translate3d(0,4px,0) scale(0.97);}}" +
      "@keyframes agy-acct-spin{from{transform:rotate(0deg);}to{transform:rotate(360deg);}}" +
      "[data-agy-usage-backdrop='1']{position:fixed;inset:0;z-index:2147482200;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,0.55);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px);animation:csg-usage-fade-in 160ms ease;}" +
      "[data-agy-usage-backdrop='1'].is-closing,[data-agy-usage-backdrop='1'][data-closing='true']{pointer-events:none;animation:csg-usage-fade-out 140ms ease both;}" +
      "[data-agy-usage-backdrop='1'][hidden]{display:none;}" +
      "[data-agy-usage-modal='1']{width:min(520px,calc(100vw - 32px));max-height:80vh;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding:14px 16px 16px;border-radius:14px;background:var(--popover,var(--agy-theme-card,var(--card,#0e0e11)));backdrop-filter:none;-webkit-backdrop-filter:none;border:1px solid rgba(255,255,255,0.14);box-shadow:0 12px 32px rgba(0,0,0,0.36);color:var(--agy-theme-fg,var(--foreground,#f3f4f6));font-family:var(--font-sans,'Google Sans Flex','Google Sans',system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif);font-size:14px;box-sizing:border-box;will-change:transform,opacity;animation:csg-usage-modal-in 150ms cubic-bezier(0.16,1,0.3,1);}" +
      "[data-agy-usage-backdrop='1'].is-closing [data-agy-usage-modal='1'],[data-agy-usage-backdrop='1'][data-closing='true'] [data-agy-usage-modal='1']{animation:csg-usage-modal-out 140ms ease both;}" +
      ".agy-usage-modal-btn.is-spinning svg,.agy-sidebar-usage-refresh.is-spinning svg{animation:agy-acct-spin 700ms linear infinite;}" +
      "@media (prefers-reduced-motion:reduce){[data-agy-usage-backdrop='1'],[data-agy-usage-modal='1'],.agy-usage-modal-btn,.agy-usage-modal-btn.is-spinning svg,.agy-sidebar-usage-refresh.is-spinning svg,.agy-usage-acct-row{animation:none !important;transition:none !important;}}" +
      ".agy-usage-modal-top{display:flex;align-items:center;justify-content:space-between;gap:10px;}" +
      ".agy-usage-modal-actions{display:inline-flex;align-items:center;gap:6px;}" +
      ".agy-usage-modal-btn{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border-radius:6px;border:0;background:transparent;color:var(--muted-foreground);cursor:pointer;transition:background-color 140ms ease,color 140ms ease,transform 80ms ease;}" +
      ".agy-usage-modal-btn:hover{background:color-mix(in srgb,var(--foreground) 10%,transparent);color:var(--foreground);}" +
      ".agy-usage-modal-btn:active{background:color-mix(in srgb,var(--foreground) 16%,transparent);color:var(--foreground);transform:scale(0.93);}" +
      ".agy-usage-modal-btn:focus-visible{outline:1.5px solid var(--nux-focus-ring,color-mix(in srgb,var(--foreground) 26%,transparent));outline-offset:1px;}" +
      ".agy-usage-title-wrap{display:inline-flex;align-items:center;gap:6px;}";
    document.head.appendChild(style);
  }

  function formatResetShort(resetVal) {
    if (resetVal == null || resetVal === "") return "";
    let sec = 0;
    if (typeof resetVal === "number" && Number.isFinite(resetVal)) {
      if (resetVal > 1e12) {
        sec = Math.max(0, Math.floor((resetVal - Date.now()) / 1000));
      } else if (resetVal > 1e9) {
        sec = Math.max(0, Math.floor(resetVal - Date.now() / 1000));
      } else {
        sec = Math.max(0, Math.floor(resetVal));
      }
    } else if (typeof resetVal === "string") {
      const trimmed = resetVal.trim();
      if (!trimmed) return "";
      const parsed = Date.parse(trimmed);
      if (Number.isFinite(parsed)) {
        sec = Math.max(0, Math.floor((parsed - Date.now()) / 1000));
      } else if (/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) {
        return "";
      } else {
        return trimmed;
      }
    }
    if (sec <= 0) return "";
    const totalMinutes = Math.floor(sec / 60);
    if (totalMinutes < 1) return "<1m";
    const d = Math.floor(totalMinutes / 1440);
    const h = Math.floor((totalMinutes % 1440) / 60);
    const m = totalMinutes % 60;
    if (d > 0) return h > 0 ? d + "d " + h + "h" : d + "d";
    if (h > 0) return m > 0 ? h + "h " + m + "m" : h + "h";
    return m + "m";
  }

  function extractPct(win) {
    if (win == null) return null;
    if (typeof win === "number" && Number.isFinite(win)) {
      return Math.max(0, Math.min(100, Math.round(win > 0 && win <= 1 ? win * 100 : win)));
    }
    if (typeof win !== "object") return null;
    if (win.disabled === true) return null;
    if (typeof win.remainingFraction === "number" && Number.isFinite(win.remainingFraction)) {
      return Math.max(0, Math.min(100, Math.round(win.remainingFraction * 100)));
    }
    if (typeof win.remaining_fraction === "number" && Number.isFinite(win.remaining_fraction)) {
      return Math.max(0, Math.min(100, Math.round(win.remaining_fraction * 100)));
    }
    if (typeof win.remaining_pct === "number" && Number.isFinite(win.remaining_pct)) {
      return Math.max(0, Math.min(100, Math.round(win.remaining_pct)));
    }
    if (typeof win.remainingPct === "number" && Number.isFinite(win.remainingPct)) {
      return Math.max(0, Math.min(100, Math.round(win.remainingPct)));
    }
    if (typeof win.pct === "number" && Number.isFinite(win.pct)) {
      return Math.max(0, Math.min(100, Math.round(win.pct)));
    }
    return null;
  }

  function buildCircularRingSvg(pct) {
    const clamped = pct === null ? 0 : Math.max(0, Math.min(100, pct));
    const r = 13;
    const c = 2 * Math.PI * r;
    const offset = c * (1 - clamped / 100);
    const strokeClass =
      pct === null
        ? "stroke-current agy-usage-ring-muted"
        : pct < 10
          ? "stroke-red-500 dark:stroke-red-600 agy-usage-ring-red"
          : pct < 25
            ? "stroke-yellow-500 dark:stroke-yellow-600 agy-usage-ring-yellow"
            : "stroke-green-500 dark:stroke-green-600 agy-usage-ring-green";
    return (
      '<svg viewBox="0 0 32 32" width="14" height="14" class="w-3.5 h-3.5 shrink-0" shape-rendering="geometricPrecision" aria-hidden="true">' +
      '<circle cx="16" cy="16" r="' + r + '" fill="none" stroke="currentColor" stroke-opacity="0.32" stroke-width="3.2" class="text-muted-foreground"/>' +
      '<circle cx="16" cy="16" r="' + r + '" fill="none" class="' + strokeClass + '" stroke-width="4" stroke-linecap="butt" ' +
      'stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '" transform="rotate(-90 16 16)"/>' +
      "</svg>"
    );
  }

  function buildQuotaCell(win, titlePrefix, fallbackReset) {
    const cell = document.createElement("span");
    cell.className = "agy-usage-cell tabular-nums";
    const pct = extractPct(win);
    const rawReset =
      win && typeof win === "object"
        ? (win.resetTime || win.reset_time || win.reset_in_seconds || win.resetInSeconds || win.reset || fallbackReset)
        : fallbackReset;
    const resetShort = formatResetShort(rawReset);
    if (resetShort) cell.setAttribute("data-reset", resetShort);
    if (pct !== null) {
      const ringWrap = document.createElement("span");
      ringWrap.className = "agy-usage-ring";
      ringWrap.innerHTML = buildCircularRingSvg(pct);
      cell.appendChild(ringWrap);
      const pctEl = document.createElement("span");
      pctEl.className = pct <= 20 ? "agy-usage-pct font-medium text-warning agy-usage-pct-warn" : "agy-usage-pct text-muted-foreground agy-usage-pct-muted";
      pctEl.textContent = pct + "%";
      cell.appendChild(pctEl);
      cell.title = (titlePrefix ? titlePrefix + ": " : "") + pct + "% left" + (resetShort ? ", resets in " + resetShort : "");
    } else {
      let label = win && typeof win === "object" && win.label ? String(win.label) : "--";
      if (/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(label)) {
        label = formatResetShort(label) || "--";
      }
      const dashEl = document.createElement("span");
      dashEl.className = "agy-usage-pct agy-usage-pct--label agy-usage-pct-muted";
      dashEl.style.opacity = "0.55";
      dashEl.textContent = label;
      cell.appendChild(dashEl);
      cell.title = (titlePrefix ? titlePrefix + ": " : "") + (label !== "--" ? label : "quota unknown") + (resetShort ? ", resets in " + resetShort : "");
    }
    return cell;
  }

  function buildUsageSectionHead(titleText, colLabels, colsClass) {
    const head = document.createElement("div");
    head.className = "agy-usage-section-head " + colsClass;
    const titleEl = document.createElement("span");
    titleEl.className = "agy-usage-section-title";
    titleEl.textContent = titleText;
    head.appendChild(titleEl);
    for (const lbl of colLabels) {
      const c = document.createElement("span");
      c.className = "agy-usage-col-label";
      c.textContent = lbl;
      head.appendChild(c);
    }
    return head;
  }

  function buildUsageAcctRow(cfg) {
    const row = document.createElement("div");
    if (cfg.rowKey) row.setAttribute("data-agy-usage-key", String(cfg.rowKey));
    row.className = "agy-usage-acct-row agy-usage-row " + cfg.colsClass;
    if (cfg.active) row.setAttribute("data-active", "true");
    if (cfg.paused) row.setAttribute("data-excluded", "true");
    if (cfg.suspended) row.setAttribute("data-suspended", "true");

    const left = document.createElement("div");
    left.className = "agy-usage-acct-left";
    if (cfg.iconSvg) {
      const iconWrap = document.createElement("span");
      iconWrap.className = "agy-usage-acct-icon";
      iconWrap.setAttribute("aria-hidden", "true");
      iconWrap.innerHTML = uniqueLogoSvg(cfg.iconSvg);
      left.appendChild(iconWrap);
    }
    const labelText = String(cfg.brand || "Account").trim() || "Account";
    const nameEl = document.createElement("span");
    nameEl.className = "agy-usage-acct-name";
    nameEl.textContent = labelText;
    nameEl.title = cfg.plan ? labelText + " \u00b7 " + cfg.plan : labelText;
    left.appendChild(nameEl);

    if (cfg.plan) {
      const dotEl = document.createElement("span");
      dotEl.className = "agy-usage-acct-dot";
      dotEl.setAttribute("aria-hidden", "true");
      dotEl.textContent = "\u00b7";
      left.appendChild(dotEl);

      const planEl = document.createElement("span");
      planEl.className = "agy-usage-acct-plan";
      planEl.textContent = String(cfg.plan);
      left.appendChild(planEl);
    }

    if (cfg.suspended) {
      const sTag = document.createElement("span");
      sTag.className = "agy-usage-cooldown-badge";
      sTag.textContent = "Susp";
      left.appendChild(sTag);
    } else if (cfg.paused) {
      const offTag = document.createElement("span");
      offTag.className = "agy-usage-acct-tag";
      offTag.textContent = cfg.pausedLabel || "Off";
      left.appendChild(offTag);
    } else if (cfg.statusTag) {
      const stTag = document.createElement("span");
      stTag.className = "agy-usage-acct-tag";
      stTag.textContent = String(cfg.statusTag);
      left.appendChild(stTag);
    }

    const nowMs = Date.now();
    if (Number(cfg.cooldownUntilMs) > nowMs) {
      const cdBadge = document.createElement("span");
      cdBadge.className = "agy-usage-cooldown-badge";
      cdBadge.setAttribute("data-agy-usage-cooldown", "1");
      const cdShort = formatResetShort(Number(cfg.cooldownUntilMs));
      cdBadge.textContent = cdShort || "CD";
      left.appendChild(cdBadge);
    }

    row.appendChild(left);
    for (const cell of cfg.cells) {
      row.appendChild(cell);
    }
    return row;
  }

  function normalizeUsagePayload(data) {
    if (!data || typeof data !== "object") return { agyRows: [], providerRows: [], use4Cols: false };

    const agyRows = [];
    const providerRows = [];

    const rawAgy = Array.isArray(data.antigravity)
      ? data.antigravity
      : Array.isArray(data.profiles)
        ? data.profiles
        : Array.isArray(data.agy_accounts)
          ? data.agy_accounts
          : [];

    let hasCWk = false;
    for (const p of rawAgy) {
      if (!p || typeof p !== "object") continue;
      const g5h = p.g5h !== undefined ? p.g5h : (p.g_5h !== undefined ? p.g_5h : (p.gemini5h !== undefined ? p.gemini5h : p.gemini_5h));
      const gWk = p.gWk !== undefined ? p.gWk : (p.g_wk !== undefined ? p.g_wk : (p.geminiWk !== undefined ? p.geminiWk : p.gemini_wk));
      const c5h = p.c5h !== undefined ? p.c5h : (p.c_5h !== undefined ? p.c_5h : (p.claude5h !== undefined ? p.claude5h : p.claude_5h));
      const cWk = p.cWk !== undefined ? p.cWk : (p.c_wk !== undefined ? p.c_wk : (p.claudeWk !== undefined ? p.claudeWk : p.claude_wk));
      if (cWk !== undefined && cWk !== null) hasCWk = true;
      const statusStr = String(p.status || "").toLowerCase();
      const isDisabled = p.disabled === true || statusStr === "disabled";
      const isPaused = p.paused === true || p.inPool === false || p.in_pool === false || statusStr === "off" || statusStr === "paused";
      const paused = isDisabled || isPaused;
      const suspended = p.suspended === true || p.accountSuspended === true || statusStr === "suspended";
      const pausedLabel = isDisabled ? "Paused" : (statusStr === "paused" ? "Paused" : (p.pausedLabel || "Paused"));
      agyRows.push({
        rowKey: "agy:" + String(p.id || p.name || p.email || p.brand || "Gemini"),
        brand: p.brand || "Gemini",
        plan: p.plan || p.tier || "",
        active: Boolean(p.active && !paused && !suspended),
        paused,
        pausedLabel,
        suspended,
        cooldownUntilMs: Number(p.cooldownUntilMs || p.cooldown_until_ms || 0),
        g5h,
        gWk,
        c5h,
        cWk,
        g5hReset: p.g_5h_reset || p.g5hReset || "",
        gWkReset: p.g_wk_reset || p.gWkReset || "",
        c5hReset: p.c_5h_reset || p.c5hReset || "",
        cWkReset: p.c_wk_reset || p.cWkReset || ""
      });
    }

    const rawProv = data.providers;
    if (Array.isArray(rawProv)) {
      for (const pr of rawProv) {
        if (!pr || typeof pr !== "object") continue;
        const statusStr = String(pr.status || "").toLowerCase();
        const isDisabled = pr.disabled === true || statusStr === "disabled";
        const isPaused = pr.paused === true || pr.inPool === false || pr.in_pool === false || statusStr === "paused" || statusStr === "off";
        const paused = isDisabled || isPaused;
        const u = pr.quota || pr.usage || null;
        const provKey = String(pr.provider || pr.id || pr.brand || pr.name || "provider").toLowerCase();
        const isFreebuff = provKey.includes("freebuff") || String(pr.brand || "").toLowerCase().includes("freebuff");
        const suspended = pr.suspended === true || pr.accountSuspended === true || Boolean(u && u.accountSuspended) || statusStr === "suspended";
        const brand = pr.brand || pr.provider || pr.name || pr.label || "Provider";
        let planText = pr.plan || pr.tier || "";
        let h5 = pr.fiveHour !== undefined ? pr.fiveHour : (pr.five_hour !== undefined ? pr.five_hour : (pr.h5 !== undefined ? pr.h5 : pr.daily));
        let wk = pr.weekly !== undefined ? pr.weekly : (pr.wk !== undefined ? pr.wk : pr.wallet);
        if (isFreebuff && u) {
          const fbLastKnownDaily = u.lastKnownUsage && u.lastKnownUsage.daily ? u.lastKnownUsage.daily : null;
          if (u.accountSuspended) {
            planText = "Suspended";
            if (!h5) h5 = { remainingFraction: null, resetTime: null, label: "Suspended" };
            if (!wk) {
              wk = fbLastKnownDaily
                ? { remainingFraction: null, resetTime: fbLastKnownDaily.resetTime || null, label: fbLastKnownDaily.remaining + "/" + fbLastKnownDaily.limit + " FB" }
                : { remainingFraction: null, resetTime: null, label: "HTTP " + (u.statusCode || 403) };
            }
          } else if (u.authExpired) {
            planText = "Re-sign in";
            if (!h5) h5 = { remainingFraction: null, resetTime: null, label: "Re-sign in" };
            if (!wk) {
              wk = fbLastKnownDaily
                ? { remainingFraction: null, resetTime: fbLastKnownDaily.resetTime || null, label: fbLastKnownDaily.remaining + "/" + fbLastKnownDaily.limit + " FB" }
                : { remainingFraction: null, resetTime: null, label: "HTTP " + (u.statusCode || 401) };
            }
          } else {
            if (u.daily && u.daily.remaining != null && u.daily.limit != null) {
              const base = String(u.plan || planText || "Free").trim();
              planText = base + " \u00b7 " + u.daily.remaining + "/" + u.daily.limit + " FB";
            }
            if (!h5 && u.daily) h5 = u.daily;
            if ((!wk || wk === u.wallet) && u.wallet) {
              wk = { remainingFraction: null, resetTime: u.wallet.nextBonusAt || null, label: (u.wallet.balance != null ? u.wallet.balance : 0) + " FB" };
            }
          }
        }
        const pausedLabel = isDisabled ? "Paused" : (statusStr === "paused" ? "Paused" : (statusStr === "off" ? "Paused" : (pr.pausedLabel || "Paused")));
        providerRows.push({
          rowKey: "prov:" + provKey + ":" + String(pr.id || pr.email || pr.name || brand),
          provider: pr.provider || pr.id || pr.brand || brand,
          brand,
          plan: planText,
          active: Boolean(pr.active && !paused && !suspended),
          paused,
          pausedLabel,
          suspended,
          statusTag: !paused && !suspended && pr.tag ? pr.tag : "",
          cooldownUntilMs: Number(pr.cooldownUntilMs || pr.cooldown_until_ms || 0),
          h5: h5 !== null && h5 !== undefined ? h5 : (pr.five_hour_label ? { label: pr.five_hour_label } : null),
          wk: wk !== null && wk !== undefined ? wk : (pr.weekly_label ? { label: pr.weekly_label } : null),
          h5Reset: pr.five_hour_reset || pr.fiveHourReset || "",
          wkReset: pr.weekly_reset || pr.weeklyReset || ""
        });
      }
    } else if (rawProv && typeof rawProv === "object") {
      const order = [
        ["minimax", "MiniMax"],
        ["claude", "Claude"],
        ["chatgpt", "ChatGPT"],
        ["deepseek", "DeepSeek"],
        ["aistudio", "AI Studio"],
        ["opencode", "OpenCode"],
        ["puter", "Puter"],
        ["freebuff", "Freebuff"]
      ];
      for (const [key, defaultBrand] of order) {
        const entry = rawProv[key];
        if (!entry) continue;
        const list = Array.isArray(entry) ? entry : (Array.isArray(entry.accounts) ? entry.accounts : [entry]);
        for (const pr of list) {
          if (!pr || typeof pr !== "object") continue;
          const statusStr = String(pr.status || "").toLowerCase();
          const isDisabled = pr.disabled === true || statusStr === "disabled";
          const isPaused = pr.paused === true || pr.inPool === false || pr.in_pool === false || statusStr === "paused" || statusStr === "off";
          const paused = isDisabled || isPaused;
          const u = pr.quota || pr.usage || pr;
          const suspended = pr.suspended === true || pr.accountSuspended === true || Boolean(u && u.accountSuspended) || statusStr === "suspended";
          let planText = pr.plan || pr.planType || "";
          let h5 = u.fiveHour !== undefined && u.fiveHour !== null
            ? u.fiveHour
            : (u.five_hour !== undefined && u.five_hour !== null
              ? u.five_hour
              : (u.h5 !== undefined && u.h5 !== null
                ? u.h5
                : (u.daily !== undefined && u.daily !== null ? u.daily : null)));
          let wk = u.weekly !== undefined && u.weekly !== null
            ? u.weekly
            : (u.wk !== undefined && u.wk !== null
              ? u.wk
              : (u.wallet !== undefined && u.wallet !== null ? u.wallet : null));
          if (key === "freebuff" && u) {
            const fbLastKnownDaily = u.lastKnownUsage && u.lastKnownUsage.daily ? u.lastKnownUsage.daily : null;
            if (u.accountSuspended) {
              planText = "Suspended";
              if (!h5) h5 = { remainingFraction: null, resetTime: null, label: "Suspended" };
              if (!wk) {
                wk = fbLastKnownDaily
                  ? { remainingFraction: null, resetTime: fbLastKnownDaily.resetTime || null, label: fbLastKnownDaily.remaining + "/" + fbLastKnownDaily.limit + " FB" }
                  : { remainingFraction: null, resetTime: null, label: "HTTP " + (u.statusCode || 403) };
              }
            } else if (u.authExpired) {
              planText = "Re-sign in";
              if (!h5) h5 = { remainingFraction: null, resetTime: null, label: "Re-sign in" };
              if (!wk) {
                wk = fbLastKnownDaily
                  ? { remainingFraction: null, resetTime: fbLastKnownDaily.resetTime || null, label: fbLastKnownDaily.remaining + "/" + fbLastKnownDaily.limit + " FB" }
                  : { remainingFraction: null, resetTime: null, label: "HTTP " + (u.statusCode || 401) };
              }
            } else {
              if (u.daily && u.daily.remaining != null && u.daily.limit != null) {
                const base = String(u.plan || planText || "Free").trim();
                planText = base + " \u00b7 " + u.daily.remaining + "/" + u.daily.limit + " FB";
              }
              if ((!wk || wk === u.wallet) && u.wallet) {
                wk = { remainingFraction: null, resetTime: u.wallet.nextBonusAt || null, label: (u.wallet.balance != null ? u.wallet.balance : 0) + " FB" };
              }
            }
          }
          providerRows.push({
            rowKey: "prov:" + key + ":" + String(pr.id || pr.email || pr.name || defaultBrand),
            provider: key,
            brand: pr.brand || defaultBrand,
            plan: planText,
            active: Boolean(pr.active && !paused && !suspended),
            paused,
            pausedLabel: isDisabled ? "Paused" : (statusStr === "off" ? "Off" : "Paused"),
            suspended,
            statusTag: !paused && !suspended && pr.tag ? pr.tag : "",
            cooldownUntilMs: Number(pr.cooldownUntilMs || pr.cooldown_until_ms || 0),
            h5,
            wk,
            h5Reset: pr.five_hour_reset || pr.fiveHourReset || "",
            wkReset: pr.weekly_reset || pr.weeklyReset || ""
          });
        }
      }
    }

    /* Fallback for legacy { quotas: [...] } or { models: [...] } payloads */
    if (agyRows.length === 0 && providerRows.length === 0) {
      const legacy = Array.isArray(data.quotas) ? data.quotas : (Array.isArray(data.models) ? data.models : []);
      if (legacy.length > 0) {
        const gemQ = legacy.find((q) => /gemini/i.test(String(q.id || q.label || "")));
        const claudeQ = legacy.find((q) => /claude/i.test(String(q.id || q.label || "")));
        agyRows.push({
          brand: "Gemini",
          plan: String(data.plan || ""),
          active: true,
          paused: false,
          pausedLabel: "Off",
          suspended: false,
          cooldownUntilMs: 0,
          g5h: gemQ || legacy[0] || null,
          gWk: null,
          c5h: claudeQ || null,
          cWk: null
        });
      }
    }

    return { agyRows, providerRows, use4Cols: hasCWk };
  }

  function renderUsageMatrix(hostElOrData, maybeData) {
    ensureUsageModalStyles();
    const isDomHost = Boolean(hostElOrData && typeof hostElOrData.appendChild === "function");
    const hostEl = isDomHost ? hostElOrData : document.createElement("div");
    let data = isDomHost ? maybeData : hostElOrData;
    hostEl.textContent = "";

    if (!data || typeof data !== "object") {
      const msg = document.createElement("div");
      msg.className = "agy-menu-usage-loading";
      msg.textContent = "Usage unavailable";
      hostEl.appendChild(msg);
      return isDomHost ? hostEl : hostEl.innerHTML;
    }

    const norm = normalizeUsagePayload(data);
    if (norm.agyRows.length === 0 && norm.providerRows.length === 0) {
      const empty = document.createElement("div");
      empty.className = "agy-menu-usage-loading";
      empty.textContent = "No usage data yet";
      hostEl.appendChild(empty);
      return isDomHost ? hostEl : hostEl.innerHTML;
    }

    const matrix = document.createElement("div");
    matrix.className = "agy-usage-matrix";

    if (norm.agyRows.length > 0) {
      const show4Cols = true;
      const cols = ["G 5h", "G Wk", "C 5h", "C Wk"];
      const colsClass = "agy-usage-cols-4";
      matrix.appendChild(buildUsageSectionHead("Antigravity", cols, colsClass));
      for (const r of norm.agyRows) {
        const cells = [
          buildQuotaCell(r.g5h, "Gemini 5h", r.g5hReset),
          buildQuotaCell(r.gWk, "Gemini Weekly", r.gWkReset),
          buildQuotaCell(r.c5h, "Claude 5h", r.c5hReset)
        ];
        if (show4Cols) {
          cells.push(buildQuotaCell(r.cWk, "Claude Weekly", r.cWkReset));
        }
        matrix.appendChild(
          buildUsageAcctRow({
            rowKey: r.rowKey,
            iconSvg: GEMINI_LOGO_SVG,
            brand: r.brand,
            plan: r.plan,
            active: r.active,
            paused: r.paused,
            pausedLabel: r.pausedLabel,
            suspended: r.suspended,
            cooldownUntilMs: r.cooldownUntilMs,
            cells,
            colsClass
          })
        );
      }
    }

    if (norm.providerRows.length > 0) {
      matrix.appendChild(buildUsageSectionHead("Providers", ["5h", "Wk"], "agy-usage-cols-2"));
      for (const r of norm.providerRows) {
        matrix.appendChild(
          buildUsageAcctRow({
            rowKey: r.rowKey,
            iconSvg: pickProviderIcon(r.provider || r.brand),
            brand: r.brand,
            plan: r.plan,
            active: r.active,
            paused: r.paused,
            pausedLabel: r.pausedLabel,
            suspended: r.suspended,
            statusTag: r.statusTag,
            cooldownUntilMs: r.cooldownUntilMs,
            cells: [
              buildQuotaCell(r.h5, r.brand + " 5h", r.h5Reset),
              buildQuotaCell(r.wk, r.brand + " Weekly", r.wkReset)
            ],
            colsClass: "agy-usage-cols-2"
          })
        );
      }
    }

    hostEl.appendChild(matrix);
    return isDomHost ? hostEl : hostEl.innerHTML;
  }

  let cachedUsageData = null;
  let cachedUsageAt = 0;
  const mountedHosts = new Set();

  async function fetchUsage(force) {
    const now = Date.now();
    if (!force && cachedUsageData && now - cachedUsageAt < 15000) {
      return cachedUsageData;
    }
    const apiBase = (
      (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      ""
    ).replace(/\/+$/, "");
    const urls = apiBase ? Array.from(new Set([apiBase + "/api/usage", "/api/usage"])) : ["/api/usage"];
    for (const u of urls) {
      try {
        const res = await fetch(u, { credentials: "include", cache: "no-store" });
        if (!res.ok) continue;
        const json = await res.json();
        if (json && json.ok) {
          cachedUsageData = json;
          cachedUsageAt = Date.now();
          return json;
        }
      } catch (_e) {}
    }
    if (typeof window.csgFetchUsage === "function") {
      try {
        const fallback = await window.csgFetchUsage(force);
        if (fallback && typeof fallback === "object") {
          cachedUsageData = fallback;
          cachedUsageAt = Date.now();
          return fallback;
        }
      } catch (_e) {}
    }
    return cachedUsageData;
  }

  function renderInto(el, data) {
    if (!el || typeof el.appendChild !== "function") return null;
    mountedHosts.add(el);
    ensureUsageModalStyles();
    if (data && typeof data === "object") {
      return renderUsageMatrix(el, data);
    }
    if (cachedUsageData) {
      renderUsageMatrix(el, cachedUsageData);
    } else if (!el.querySelector(".agy-usage-matrix")) {
      el.innerHTML = '<div class="agy-menu-usage-loading">Loading usage...</div>';
    }
    fetchUsage(false).then((live) => {
      if (el.isConnected) renderUsageMatrix(el, live);
    });
    return el;
  }

  async function refresh(force) {
    const data = await fetchUsage(force !== false);
    const hosts = new Set(mountedHosts);
    for (const h of document.querySelectorAll('[data-agy-usage-host="right-sidebar"], [data-agy-usage-host="sidebar-menu"], [data-agy-usage-host="sidebar-modal"]')) {
      hosts.add(h);
    }
    for (const h of hosts) {
      if (!h.isConnected) {
        mountedHosts.delete(h);
        continue;
      }
      renderUsageMatrix(h, data);
    }
    return data;
  }

  function toggleUsagePanel(force) {
    if (window.CSGOverviewPanel && typeof window.CSGOverviewPanel.toggleUsageSection === "function") {
      window.CSGOverviewPanel.toggleUsageSection(force);
      void refresh(false);
      return true;
    }
    openUsageModal(false);
    return false;
  }

  function openUsageModal(forceRefresh) {
    if (window.CSGOverviewPanel && typeof window.CSGOverviewPanel.toggleUsageSection === "function") {
      window.CSGOverviewPanel.toggleUsageSection(true);
      void refresh(Boolean(forceRefresh));
      return null;
    }
    ensureUsageModalStyles();
    let backdrop = document.querySelector('[data-agy-usage-backdrop="1"]');
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.setAttribute("data-agy-usage-backdrop", "1");
      backdrop.hidden = true;

      const modal = document.createElement("div");
      modal.setAttribute("data-agy-usage-modal", "1");
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-label", "Usage");
      modal.tabIndex = -1;

      const top = document.createElement("div");
      top.className = "agy-usage-modal-top";
      const titleWrap = document.createElement("span");
      titleWrap.className = "agy-usage-title-wrap";
      titleWrap.innerHTML = USAGE_TOGGLE_SVG;
      const heading = document.createElement("span");
      heading.className = "agy-sidebar-usage-title";
      heading.textContent = "Usage";
      titleWrap.appendChild(heading);

      const actions = document.createElement("div");
      actions.className = "agy-usage-modal-actions";

      const refreshBtn = document.createElement("button");
      refreshBtn.type = "button";
      refreshBtn.className = "agy-usage-modal-btn agy-sidebar-usage-refresh";
      refreshBtn.title = "Refresh usage";
      refreshBtn.setAttribute("aria-label", "Refresh usage");
      refreshBtn.innerHTML = USAGE_REFRESH_SVG;
      refreshBtn.addEventListener("click", () => {
        refreshBtn.classList.add("is-spinning");
        refresh(true).finally(() => {
          refreshBtn.classList.remove("is-spinning");
        });
      });

      const onUsageKeyDown = (ev) => {
        if (backdrop.hidden) return;
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          closeUsageModal();
          return;
        }
        if (ev.key === "Tab") {
          const focusables = Array.from(
            modal.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
          ).filter((el) => el && !el.hidden && el.getBoundingClientRect().width > 0);
          if (!focusables.length) {
            ev.preventDefault();
            modal.focus();
            return;
          }
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (ev.shiftKey) {
            if (document.activeElement === first || !modal.contains(document.activeElement)) {
              ev.preventDefault();
              last.focus();
            }
          } else if (document.activeElement === last || !modal.contains(document.activeElement)) {
            ev.preventDefault();
            first.focus();
          }
        }
      };

      const finishCloseUsageModal = () => {
        if (backdrop._csgCloseTimer) {
          clearTimeout(backdrop._csgCloseTimer);
          backdrop._csgCloseTimer = null;
        }
        backdrop.classList.remove("is-closing");
        backdrop.removeAttribute("data-closing");
        backdrop.hidden = true;
        document.removeEventListener("keydown", onUsageKeyDown);
        const opener = backdrop._csgOpener;
        backdrop._csgOpener = null;
        if (opener && opener.isConnected && typeof opener.focus === "function") {
          try { opener.focus({ preventScroll: true }); } catch (_) { opener.focus(); }
        }
      };

      const closeUsageModal = () => {
        if (backdrop.hidden || backdrop.classList.contains("is-closing")) return;
        const reduced =
          typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        if (reduced) {
          finishCloseUsageModal();
          return;
        }
        backdrop.classList.add("is-closing");
        backdrop.setAttribute("data-closing", "true");
        if (backdrop._csgCloseTimer) clearTimeout(backdrop._csgCloseTimer);
        backdrop._csgCloseTimer = setTimeout(finishCloseUsageModal, 140);
      };
      backdrop._csgCloseUsageModal = closeUsageModal;
      backdrop._csgBindUsageKeyDown = () => {
        document.removeEventListener("keydown", onUsageKeyDown);
        document.addEventListener("keydown", onUsageKeyDown);
      };

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "agy-usage-modal-btn agy-add-modal-close";
      closeBtn.title = "Close";
      closeBtn.setAttribute("aria-label", "Close Usage dialog");
      closeBtn.innerHTML = USAGE_CLOSE_SVG;
      closeBtn.addEventListener("click", closeUsageModal);

      actions.appendChild(refreshBtn);
      actions.appendChild(closeBtn);
      top.appendChild(titleWrap);
      top.appendChild(actions);

      const host = document.createElement("div");
      host.setAttribute("data-agy-usage-host", "sidebar-modal");

      modal.appendChild(top);
      modal.appendChild(host);
      backdrop.appendChild(modal);

      backdrop.addEventListener("click", (ev) => {
        if (ev.target === backdrop) closeUsageModal();
      });

      document.body.appendChild(backdrop);
    }

    if (backdrop._csgCloseTimer) {
      clearTimeout(backdrop._csgCloseTimer);
      backdrop._csgCloseTimer = null;
    }
    backdrop.classList.remove("is-closing");
    backdrop.removeAttribute("data-closing");
    if (backdrop.hidden) {
      backdrop._csgOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    }
    backdrop.hidden = false;
    if (typeof backdrop._csgBindUsageKeyDown === "function") {
      backdrop._csgBindUsageKeyDown();
    }
    const closeBtnEl = backdrop.querySelector(".agy-add-modal-close");
    if (closeBtnEl && typeof closeBtnEl.focus === "function") {
      try { closeBtnEl.focus({ preventScroll: true }); } catch (_) { closeBtnEl.focus(); }
    }
    const host = backdrop.querySelector('[data-agy-usage-host="sidebar-modal"]');
    if (host) {
      renderInto(host, null);
      if (forceRefresh) void refresh(true);
    }
    return backdrop;
  }

  function closeUsageModal() {
    const backdrop = document.querySelector('[data-agy-usage-backdrop="1"]');
    if (backdrop) {
      if (typeof backdrop._csgCloseUsageModal === "function") backdrop._csgCloseUsageModal();
      else backdrop.hidden = true;
    }
  }

  window.CSGUsagePanel = {
    renderInto,
    refresh,
    fetchUsage,
    toggle: toggleUsagePanel,
    renderMatrix: renderUsageMatrix
  };
  window.csgUsageModal = {
    open: openUsageModal,
    close: closeUsageModal,
    fetchUsage,
    renderUsageCard: renderUsageMatrix
  };
  window.csgOpenUsageModal = openUsageModal;
  window.csgRenderUsageMatrix = renderUsageMatrix;
})();
