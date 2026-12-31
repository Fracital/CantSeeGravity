/*
 * CantSeeGravity Chat Surface Renderer (web/ui/chat/chat_renderer.js).
 * Zero npm, zero bundler, pure ES module.
 *
 * Implements the three SavedDestination surfaces owned by ui-chat:
 *   1. Conversation (messages, markdown, code blocks + language chip + copy,
 *      artifact/file cards, thinking disclosure, streaming shimmer, status banner,
 *      sticky auto-scroll @25px and scroll-to-bottom anchor @100px)
 *   2. TurnDiff (per-turn file diffs with +N / -M counters and unified hunks)
 *   3. ConversationFiles (touched workspace files and artifacts list)
 * Plus Empty state (captured home-greeting-mark + user greeting).
 */

import {
  getChatMessage,
  formatScrollToBottomLabel,
  formatBoardReadStatus
} from "./chat_i18n.js";

const AUTO_SCROLL_THRESHOLD_PX = 25;   /* parity/reverse/bundles/main.js @5062502 */
const SCROLL_BTN_THRESHOLD_PX = 100;   /* parity/reverse/bundles/main.js @5062502 */
export const CSG_CHAT_SURFACE_ID = 3;  /* CSG_SURF_ID_CHAT in src/web/csg_uikit.h */

export function shouldUseCustomChat() {
  try {
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    return Boolean(applier && typeof applier.shouldUseCustom === "function" && applier.shouldUseCustom("chat"));
  } catch {
    return false;
  }
}

export async function mountChatSurfaceAB(containerEl, opts = {}) {
  if (!containerEl || !shouldUseCustomChat()) {
    return { mode: "js", mounted: false };
  }
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  if (!applier || typeof applier.mountSurface !== "function") {
    return { mode: "custom", mounted: false, reason: "no_mount_surface" };
  }
  containerEl.setAttribute("data-csg-render-mode", "custom");
  const res = await applier.mountSurface(CSG_CHAT_SURFACE_ID, containerEl, opts);
  return { mode: "custom", mounted: true, ...res };
}

function getPuterProvider(opts = null) {
  if (opts && opts.provider && typeof opts.provider === "object") return opts.provider;
  if (typeof window !== "undefined" && window.CSGPuterProvider) return window.CSGPuterProvider;
  if (typeof globalThis !== "undefined" && globalThis.CSGPuterProvider) return globalThis.CSGPuterProvider;
  return null;
}

function normalizePuterMessages(messages) {
  if (Array.isArray(messages)) {
    return messages.map((m) => {
      if (m && typeof m === "object") {
        return {
          role: String(m.role || "user"),
          content: String(m.content ?? m.text ?? "")
        };
      }
      return { role: "user", content: String(m ?? "") };
    });
  }
  if (typeof messages === "string" && messages.length > 0) {
    return [{ role: "user", content: messages }];
  }
  return [];
}

function stripPuterModelPrefix(model) {
  const s = String(model || "").trim();
  return s.replace(/^puter[:/]/i, "").trim();
}

function isStaticFallbackError(err) {
  if (!err) return false;
  const status = Number(err.status || 0);
  if (status === 404 || status === 405 || status === 501 || status === 502 || status === 503) {
    return true;
  }
  const msg = String(err.message || err).toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("load failed") ||
    msg.includes("message stream failed (404)") ||
    msg.includes("message stream failed (405)") ||
    msg.includes("message stream failed (501)") ||
    msg.includes("message stream failed (502)") ||
    msg.includes("message stream failed (503)")
  );
}

/*
 * Puter live streaming chat hook with rAF coalescing.
 * Activates only when CSGPuterProvider.isSignedIn() is true AND either
 * the selected provider/model targets Puter or no local daemon backend
 * responds on static web (opts.noBackend / opts.staticFallback).
 */
export async function streamWithPuterIfActive(messages, opts = {}, onChunk = null) {
  const o = opts && typeof opts === "object" ? opts : {};
  const puter = getPuterProvider(o);
  if (!puter || typeof puter.streamChat !== "function") {
    return { handled: false, reason: "no_provider" };
  }

  let signedIn = false;
  try {
    signedIn = Boolean(typeof puter.isSignedIn === "function" ? puter.isSignedIn() : false);
  } catch {
    signedIn = false;
  }
  if (!signedIn) {
    return { handled: false, reason: "not_signed_in" };
  }

  const rawModel = String(o.model || "").trim();
  const providerName = String(o.providerName || o.selectedProvider || "").trim().toLowerCase();
  const isPuterSelected = providerName === "puter" || /^puter[:/]/i.test(rawModel) || Boolean(o.forcePuter);
  const isStaticFallback = Boolean(o.noBackend || o.staticFallback);
  if (!isPuterSelected && !isStaticFallback) {
    return { handled: false, reason: "provider_not_selected" };
  }

  const normalizedMessages = normalizePuterMessages(messages);
  const model = stripPuterModelPrefix(rawModel) || undefined;
  const signal = o.signal || undefined;
  const streamOpts = {};
  if (model) streamOpts.model = model;
  if (signal) streamOpts.signal = signal;
  if (typeof o.temperature === "number") streamOpts.temperature = o.temperature;
  if (typeof o.maxTokens === "number") streamOpts.maxTokens = o.maxTokens;

  let pendingDelta = "";
  let latestText = "";
  let chunks = 0;
  let rafScheduled = false;
  let rafHandle = null;
  let finished = false;

  const emit = (payload) => {
    if (typeof onChunk !== "function") return;
    try { onChunk(payload); } catch {}
  };

  const cancelScheduledFlush = () => {
    if (rafHandle !== null && typeof cancelAnimationFrame === "function") {
      try { cancelAnimationFrame(rafHandle); } catch {}
    }
    rafHandle = null;
    rafScheduled = false;
  };

  const flushPending = (doneFlag) => {
    cancelScheduledFlush();
    if (doneFlag) {
      const delta = pendingDelta;
      pendingDelta = "";
      finished = true;
      emit({ delta, text: latestText, done: true, provider: "puter", model: model || "" });
      return;
    }
    if (!pendingDelta || finished) return;
    const delta = pendingDelta;
    pendingDelta = "";
    emit({ delta, text: latestText, done: false, provider: "puter", model: model || "" });
  };

  const scheduleFlush = () => {
    if (rafScheduled || finished) return;
    rafScheduled = true;
    const run = () => {
      rafHandle = null;
      rafScheduled = false;
      if (signal && signal.aborted) {
        finished = true;
        return;
      }
      if (!pendingDelta || finished) return;
      const delta = pendingDelta;
      pendingDelta = "";
      emit({ delta, text: latestText, done: false, provider: "puter", model: model || "" });
    };
    if (typeof requestAnimationFrame === "function") {
      rafHandle = requestAnimationFrame(run);
    } else {
      queueMicrotask(run);
    }
  };

  const handleChunk = (ev) => {
    if (signal && signal.aborted) {
      cancelScheduledFlush();
      finished = true;
      return;
    }
    const delta = typeof ev === "string" ? ev : String(ev?.delta ?? "");
    if (delta) {
      pendingDelta += delta;
      chunks++;
    }
    if (ev && typeof ev === "object" && typeof ev.text === "string") {
      latestText = ev.text;
    } else if (delta) {
      latestText += delta;
    }
    if (ev && typeof ev === "object" && ev.done === true) {
      flushPending(true);
    } else if (delta) {
      scheduleFlush();
    }
  };

  try {
    const res = await puter.streamChat(normalizedMessages, streamOpts, handleChunk);
    if (res && typeof res === "object" && typeof res.text === "string" && res.text.length >= latestText.length) {
      latestText = res.text;
    } else if (typeof res === "string" && res.length >= latestText.length) {
      if (res.length > latestText.length) pendingDelta += res.slice(latestText.length);
      latestText = res;
    }
    if (!finished && !(signal && signal.aborted)) {
      flushPending(true);
    } else {
      cancelScheduledFlush();
    }
    return {
      handled: true,
      ok: true,
      provider: "puter",
      model: model || "",
      text: latestText,
      chunks
    };
  } catch (err) {
    cancelScheduledFlush();
    if (!finished && pendingDelta) {
      flushPending(false);
    }
    finished = true;
    return {
      handled: true,
      ok: false,
      provider: "puter",
      model: model || "",
      text: latestText,
      chunks,
      error: err && err.message ? String(err.message) : String(err || "Puter stream error")
    };
  }
}

const J2W_CHAT_NODE = Object.freeze({
  toolGroupToggle: 301,
  changedFilesToggle: 302,
  codeBlockCopy: 303,
  codeBlockHeader: 304,
  codeBlockWrap: 305,
  codeBlockExpand: 306,
  responseCopy: 307,
  responseRetry: 308,
  responseThumb: 309,
  sidecarLink: 310,
  conversationLink: 311
});
const J2W_EV_CLICK = 1 << 1;

function dispatchChatJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

/* Darkmatter Estrogen syringe logo from web/ui/brand/svg/darkmatter-logo.svg (112x112) */
const GREETING_MARK_SVG = `<svg viewBox="0 0 400 400" fill="none" xmlns="http://www.w3.org/2000/svg" width="112" height="112" aria-hidden="true" class="home-greeting-mark transition-all"><defs><linearGradient id="csg-gm-plG" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#a7afd5"/><stop offset="100%" stop-color="#898eb9"/></linearGradient><linearGradient id="csg-gm-capLipG" x1="-51.2" y1="0" x2="56.1" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#505467" stop-opacity="0.79"/><stop offset="52%" stop-color="#505467" stop-opacity="0.91"/><stop offset="100%" stop-color="#505467" stop-opacity="0.34"/></linearGradient><linearGradient id="csg-gm-liqG" x1="0" y1="-14.8" x2="0" y2="133.3" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#e98602"/><stop offset="52%" stop-color="#e25b02"/><stop offset="100%" stop-color="#971d02"/></linearGradient><linearGradient id="csg-gm-nbG" x1="0" y1="-78" x2="0" y2="115" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#6e70aa" stop-opacity="0.49"/><stop offset="30%" stop-color="#000062" stop-opacity="0.98"/><stop offset="68%" stop-color="#000062" stop-opacity="0.98"/><stop offset="100%" stop-color="#363b8a" stop-opacity="1"/></linearGradient><linearGradient id="csg-gm-drG" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0%" stop-color="#f27c00"/><stop offset="100%" stop-color="#e05a00"/></linearGradient><linearGradient id="csg-gm-pdG" x1="0.2" y1="0" x2="0.5" y2="1"><stop offset="0%" stop-color="#f98300"/><stop offset="100%" stop-color="#e45a00"/></linearGradient><radialGradient id="csg-gm-drGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ffd580" stop-opacity="0.49"/><stop offset="100%" stop-color="#ff9900" stop-opacity="0"/></radialGradient><clipPath id="csg-gm-brClip"><path d="M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z"/></clipPath><clipPath id="csg-gm-drClip"><path d="M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z"/></clipPath><clipPath id="csg-gm-pdClip"><path d="M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z"/></clipPath></defs><ellipse cx="116.9" cy="356.8" rx="109.4" ry="20.8" fill="#191919" fill-opacity="0.26"/><ellipse cx="328.1" cy="352.5" rx="72.5" ry="16" fill="#191919" fill-opacity="0.23"/><g transform="translate(181.5,159.5) rotate(-38.55)"><rect x="-55.5" y="169" width="111.8" height="52" rx="31" ry="22.5" fill="#505467" stroke="#505467" stroke-width="9.1" stroke-linejoin="round"/><rect x="-17.4" y="128" width="34.8" height="60" fill="#505467" stroke="#505467" stroke-width="9.1" stroke-linejoin="round"/><rect x="-55.5" y="169" width="111.8" height="52" rx="31" ry="22.5" fill="url(#csg-gm-plG)"/><rect x="-17.4" y="128" width="34.8" height="60" fill="url(#csg-gm-plG)"/><path d="M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z" fill="#99cccc" fill-opacity="0.32"/><g clip-path="url(#csg-gm-brClip)"><path d="M-62.4,-14.8C-12.8,-4.6 10.3,20.1 60.8,39.8L60.8,139.3L-62.4,139.3Z" fill="url(#csg-gm-liqG)"/><path d="M-58.4,-14.8C-12.8,-4.6 10.3,20.1 56.8,39.8" stroke="#ffc066" stroke-width="2" stroke-opacity="0.36" fill="none"/><rect x="-40.3" y="-86" width="22.8" height="214" fill="#474781" fill-opacity="0.33"/><path d="M12.5,128Q48.7,124 48.7,87.7" stroke="#fff4f0" stroke-width="12.3" stroke-linecap="round" stroke-opacity="0.72" fill="none"/><rect x="27.5" y="-82" width="8.4" height="206" fill="#ffffff" fill-opacity="0.75"/><rect x="40.6" y="-82" width="7.1" height="202" fill="#ffffff" fill-opacity="0.88"/><rect x="36.2" y="-78" width="5.3" height="193" fill="url(#csg-gm-nbG)"/><rect x="8.6" y="-72.5" width="36.8" height="9.7" fill="#ffffff" fill-opacity="0.63"/><rect x="8.6" y="-51" width="36.8" height="11.4" fill="#ffffff"/><rect x="8.6" y="-4.6" width="36.8" height="11.4" fill="#ffffff"/><rect x="8.6" y="41.6" width="36.8" height="11.4" fill="#ffffff"/><rect x="8.6" y="88" width="36.8" height="11.4" fill="#ffffff"/></g><ellipse cx="-0.8" cy="-98.2" rx="54.7" ry="17.5" fill="#d1e7ee"/><path d="M-54.4,-98.2A53.6,18.4 0 0 0 52.8,-98.2" fill="none" stroke="url(#csg-gm-capLipG)" stroke-width="8.9" stroke-linecap="round"/><ellipse cx="-24" cy="-91.7" rx="13.6" ry="6.5" transform="rotate(2 -24 -91.7)" fill="#ffffff" fill-opacity="0.96"/><path d="M-56.4,-98.2A55.6,18.4 0 0 1 54.8,-98.2L54.8,105.5Q54.8,133.3 27.3,133.3L-28.9,133.3Q-56.4,133.3 -56.4,105.5Z" fill="none" stroke="#505467" stroke-width="9.1" stroke-linejoin="round"/><ellipse cx="-37.8" cy="116.8" rx="7.3" ry="11.2" transform="rotate(-31.3 -37.8 116.8)" fill="#ffffff" fill-opacity="0.87"/><path d="M0,-185.3L-12.4,-99Q0,-93 12.4,-99Z" fill="#2b5050"/><path d="M0.6,-182.3L1.4,-100L8.2,-101Z" fill="#d7e0e0" fill-opacity="0.87"/></g><g><path d="M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z" fill="url(#csg-gm-drG)"/><g clip-path="url(#csg-gm-drClip)"><path d="M16.6,129.8C10.6,157.8 12.6,169.2 41.8,175.2" stroke="#ffc870" stroke-width="4.8" stroke-linecap="round" stroke-opacity="0.37" fill="none"/><ellipse cx="26" cy="164" rx="18" ry="11" fill="url(#csg-gm-drGlow)"/><path d="M47.6,56.8C34,75.9 4.3,105.5 2.6,151.8C2.8,176.9 20.6,186.5 47.8,185.2C67.7,183.8 70.7,166.7 53.3,146.4C46,125.4 40.5,89.9 47.6,56.8Z" fill="none" stroke="#a73c00" stroke-width="14" stroke-linejoin="round"/><ellipse cx="27" cy="163" rx="11.3" ry="6.3" transform="rotate(15.3 27 163)" fill="#ffffff" fill-opacity="0.96"/></g></g><g><path d="M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z" fill="url(#csg-gm-pdG)"/><g clip-path="url(#csg-gm-pdClip)"><path d="M34,323C45,306 88,294 135,289" stroke="#ffc978" stroke-width="4.9" stroke-linecap="round" stroke-opacity="0.21" fill="none"/><path d="M33.4,326.3C43.3,340.5 123.3,346.3 175.9,340C198.9,336.1 207.3,327.5 210,319.5" stroke="#ffce88" stroke-width="10" stroke-linecap="round" stroke-opacity="0.8" fill="none"/><path d="M160.7,296.7C157.1,312.7 152.9,312.1 163.3,313.1" stroke="#ffce88" stroke-width="11.1" stroke-linecap="round" stroke-opacity="0.84" fill="none"/><path d="M11.5,335.8C13.9,298.9 89.8,279.4 155.6,278.8C173.7,274.8 180.7,282.1 177.8,298.3C175.4,302.8 178.5,306 189.4,308C209.6,311.7 229.6,315.6 225.8,332.3C226.4,356.2 171.4,366.8 115.2,365.5C51.4,366 9.4,356.1 11.5,335.8Z" fill="none" stroke="#a73800" stroke-width="16.3" stroke-linejoin="round"/><ellipse cx="54.3" cy="335.6" rx="10.7" ry="6.9" transform="rotate(25 54.3 335.6)" fill="#ffffff" fill-opacity="0.96"/></g></g></svg>`;

function hasControlChar(s) {
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c <= 0x1f || c === 0x7f) return true;
  }
  return false;
}

function isSafeDocChipHref(rawHref) {
  const href = String(rawHref || "").trim();
  if (!href || hasControlChar(href) || href.includes("\\")) return false;
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  return /^https?:\/\//i.test(href);
}

function isSafeBrainRelPath(relPath) {
  const raw = String(relPath || "");
  if (!raw || raw.startsWith("/") || raw.includes("\\") || hasControlChar(raw)) return false;
  let decoded = raw;
  for (let pass = 0; pass < 3; pass++) {
    let next = decoded;
    try { next = decodeURIComponent(decoded); } catch { return false; }
    if (next === decoded) break;
    decoded = next;
  }
  if (decoded.startsWith("/") || decoded.includes("\\") || hasControlChar(decoded)) return false;
  const segs = decoded.split("/");
  for (let i = 0; i < segs.length; i++) {
    if (segs[i] === ".." || segs[i] === ".") return false;
  }
  return true;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const STICKER_MAX_INDEX = 26;

export function resolveApiBase() {
  if (typeof window !== "undefined") {
    const configured =
      (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      (typeof window.CSG_ORCH_API_BASE === "string" && window.CSG_ORCH_API_BASE.trim()) ||
      (typeof window.CSG_ENV_API_BASE === "string" && window.CSG_ENV_API_BASE.trim()) ||
      "";
    if (configured) return configured.replace(/\/+$/, "");
  }
  return "";
}

/* Wave 55 (deepaudit-c-6): exact 27-entry sticker table from agentic-patches/stickers/manifest.json */
const STICKER_FILES = [
  "file_4486138.gif",
  "file_4486139.gif",
  "file_4486136.gif",
  "file_4486140.gif",
  "file_4486137.gif",
  "file_4486135.gif",
  "file_4486142.gif",
  "file_4486141.gif",
  "file_4486145.gif",
  "file_4486144.gif",
  "file_4486143.gif",
  "file_4486146.gif",
  "file_4486147.gif",
  "file_4486148.gif",
  "file_4486149.gif",
  "file_4486150.gif",
  "file_4486151.gif",
  "file_4486152.gif",
  "file_4486153.gif",
  "file_4486154.gif",
  "file_4486155.gif",
  "file_4486156.gif",
  "file_4486157.gif",
  "file_4486158.gif",
  "file_4486159.gif",
  "file_4486161.gif",
  "file_4486160.gif"
];

const STICKER_EMOJI_TO_ID = {
  "😂": 0, "🤣": 0, "😘": 1, "👍": 2, "😱": 3, "👋": 4, "😢": 5, "🤪": 6, "😮": 7, "😡": 8, "🖕": 9,
  "🤩": 10, "🙃": 11, "🍑": 12, "🤑": 13, "😇": 14, "😵‍💫": 15, "🥰": 16, "😉": 17, "😎": 18, "🥴": 19,
  "😍": 20, "✌️": 21, "✌": 21, "🤭": 22, "🥲": 23, "🥳": 24, "😃": 25, "🥹": 26,
};
const STICKER_ALIAS_TO_ID = {
  laugh: 0, lol: 0, lmao: 0, kiss: 1,
  ok: 2, okay: 2, yes: 2, done: 2, check: 2, good: 2, nice: 2, thumbsup: 2, thumbs_up: 2, approved: 2, ship: 2, green: 2, pass: 2,
  shock: 3, omg: 3, panic: 3, wave: 4, hi: 4, hello: 4, bye: 4, sad: 5, cry: 5, crazy: 6, silly: 6, goofy: 6,
  wow: 7, surprised: 7, angry: 8, mad: 8, rage: 8, star: 10, excited: 10, sparkle: 10, hype: 10, awesome: 10,
  upside: 11, fine: 11, peach: 12, money: 13, cash: 13, angel: 14, innocent: 14, dizzy: 15, confused: 15,
  love: 16, blush: 16, uwu: 16, cute: 16, aww: 16, hug: 16, wink: 17, flirt: 17, smug: 17, cool: 18, clean: 18, smooth: 18,
  woozy: 19, tired: 19, oof: 19, heart: 20, hearts: 20, heart_eyes: 20, adore: 20, peace: 21, victory: 21, gg: 21,
  giggle: 22, oops: 22, shy: 22, relief: 23, phew: 23, pain: 23, party: 24, celebrate: 24, yay: 24, win: 24, cheers: 24,
  happy: 25, smile: 25, grin: 25, glad: 25, pleading: 26, thanks: 26, thank: 26, grateful: 26,
};
const STICKER_PLACEHOLDER_WORDS = new Set(["n", "id", "num", "number", "index", "0-26"]);

export function resolveStickerTokenId(rawToken) {
  const tok = String(rawToken || "").trim();
  if (!tok || /[<>]/.test(tok) || /\s/.test(tok)) return null;
  if (/^\d+$/.test(tok)) {
    const n = Number(tok);
    if (!Number.isInteger(n) || n < 0) return null;
    return n <= STICKER_MAX_INDEX ? n : n % STICKER_FILES.length;
  }
  if (Object.prototype.hasOwnProperty.call(STICKER_EMOJI_TO_ID, tok)) return STICKER_EMOJI_TO_ID[tok];
  const lower = tok.toLowerCase();
  if (STICKER_PLACEHOLDER_WORDS.has(lower)) return null;
  const norm = lower.replace(/-/g, "_");
  if (Object.prototype.hasOwnProperty.call(STICKER_ALIAS_TO_ID, norm)) return STICKER_ALIAS_TO_ID[norm];
  if (/^[a-z0-9_-]{2,24}$/i.test(tok)) {
    let hash = 2166136261;
    for (let i = 0; i < lower.length; i += 1) {
      hash ^= lower.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash % STICKER_FILES.length;
  }
  return null;
}

const STICKER_RELEASE_BASE = "https://github.com/Fracital/agentic-patches/releases/download/stickers-v1";

export function resolveStickerCdnUrl(fileName) {
  const cleanFile = String(fileName || "").replace(/^\/+/, "");
  if (!cleanFile || !/^file_\d+\.gif$/i.test(cleanFile)) return "";
  return `${STICKER_RELEASE_BASE}/${cleanFile}`;
}

export function resolveStickerSrc(fileName) {
  const cleanFile = String(fileName || "").replace(/^\/+/, "");
  if (!cleanFile) return "";
  if (typeof window !== "undefined" && window.location && /^https?:$/i.test(String(window.location.protocol || ""))) {
    return `/api/stickers/${cleanFile}`;
  }
  const apiBase = resolveApiBase();
  return apiBase ? `${apiBase}/api/stickers/${cleanFile}` : `/api/stickers/${cleanFile}`;
}

function ensureStickerErrorDelegation() {
  if (typeof document === "undefined" || !document.documentElement) return;
  if (document.documentElement.dataset.csgStickerErrDelegated === "1") return;
  document.documentElement.dataset.csgStickerErrDelegated = "1";
  document.addEventListener("error", (ev) => {
    const img = ev && ev.target;
    if (!img || img.nodeType !== 1 || img.tagName !== "IMG") return;
    if (!img.classList || !img.classList.contains("csg-sticker-img") || img.getAttribute("data-agy-sticker") !== "1") return;
    const step = img.dataset ? String(img.dataset.csgStickerErrStep || "") : "";
    const fileName = img.getAttribute("data-sticker-file") || "";
    const cdnUrl = fileName ? resolveStickerCdnUrl(fileName) : "";
    if (!step && cdnUrl && img.getAttribute("src") !== cdnUrl) {
      if (img.dataset) img.dataset.csgStickerErrStep = "cdn";
      img.setAttribute("src", cdnUrl);
      return;
    }
    img.style.display = "none";
    if (img.parentElement) img.parentElement.setAttribute("data-csg-sticker-error", "1");
    if (img.nextElementSibling) img.nextElementSibling.style.display = "inline-flex";
  }, true);
}

export function renderStickerHtml(index) {
  const resolved = typeof index === "number" ? (Number.isInteger(index) && index >= 0 ? (index <= STICKER_MAX_INDEX ? index : index % STICKER_FILES.length) : null) : resolveStickerTokenId(index);
  if (resolved === null || resolved < 0 || resolved >= STICKER_FILES.length) {
    return escapeHtml(`[sticker:${index}]`);
  }
  ensureStickerErrorDelegation();
  const n = resolved;
  const fileName = STICKER_FILES[n];
  const gifSrc = resolveStickerSrc(fileName);
  return (
    `<span class="csg-sticker-card" data-sticker-index="${n}" style="display:block;width:fit-content;max-width:104px;margin:4px 0;text-align:left;">` +
    `<img class="csg-sticker-img" data-agy-sticker="1" data-sticker-file="${escapeHtml(fileName)}" src="${escapeHtml(gifSrc)}" alt="Sticker ${n}" loading="lazy" decoding="async">` +
    `<span class="csg-sticker-pill"><span class="csg-sticker-gif-tag">GIF</span><span>Sticker ${n}</span></span>` +
    `</span>`
  );
}

export function normalizeStreamTurn(raw, index = 0) {
  if (!raw || typeof raw !== "object") {
    return {
      role: "assistant",
      content: String(raw || ""),
      step_index: index,
      created_at: ""
    };
  }
  const roleRaw = String(raw.role || raw.author || (raw.is_user ? "user" : "assistant")).toLowerCase();
  const role = roleRaw === "user" || roleRaw === "human" ? "user" : "assistant";
  const content = raw.content ?? raw.text ?? raw.message ?? raw.response ?? "";
  const thinking = raw.thinking ?? raw.reasoning ?? raw.thought ?? "";
  const thinkingSeconds = typeof raw.thinking_seconds === "number"
    ? raw.thinking_seconds
    : (typeof raw.thinkingDuration === "number" ? raw.thinkingDuration : null);
  const startedAtMs = typeof raw.started_at_ms === "number" && Number.isFinite(raw.started_at_ms) && raw.started_at_ms > 0
    ? raw.started_at_ms
    : parseEpochMs(raw.created_at || raw.timestamp || "");
  const endedAtMs = typeof raw.ended_at_ms === "number" && Number.isFinite(raw.ended_at_ms) && raw.ended_at_ms > 0
    ? raw.ended_at_ms
    : NaN;
  const workedForSec = typeof raw.worked_for_sec === "number" && Number.isFinite(raw.worked_for_sec) && raw.worked_for_sec > 0
    ? raw.worked_for_sec
    : null;
  let durationSeconds = workedForSec !== null
    ? workedForSec
    : (typeof raw.duration_sec === "number" && Number.isFinite(raw.duration_sec) && raw.duration_sec > 0
      ? raw.duration_sec
      : (typeof raw.duration_seconds === "number" && Number.isFinite(raw.duration_seconds) && raw.duration_seconds > 0
        ? raw.duration_seconds
        : (typeof raw.elapsed_seconds === "number" && Number.isFinite(raw.elapsed_seconds) && raw.elapsed_seconds > 0
          ? raw.elapsed_seconds
          : (typeof raw.duration_ms === "number" && Number.isFinite(raw.duration_ms) && raw.duration_ms > 0
            ? raw.duration_ms / 1000
            : thinkingSeconds))));
  if (!(typeof durationSeconds === "number" && durationSeconds > 0) &&
      Number.isFinite(startedAtMs) && Number.isFinite(endedAtMs) && endedAtMs > startedAtMs) {
    durationSeconds = Math.max(1, Math.round((endedAtMs - startedAtMs) / 1000));
  }
  const toolCalls = Array.isArray(raw.tool_calls)
    ? raw.tool_calls
    : (Array.isArray(raw.tools) ? raw.tools : []);
  const filesChangedRaw = raw.files_changed && typeof raw.files_changed === "object" ? raw.files_changed : null;
  const changedFilesArr = Array.isArray(raw.changed_files)
    ? raw.changed_files
    : (filesChangedRaw && Array.isArray(filesChangedRaw.files) ? filesChangedRaw.files : null);
  const diffObj = raw.diff && typeof raw.diff === "object"
    ? raw.diff
    : (filesChangedRaw && (Number(filesChangedRaw.file_count || filesChangedRaw.count || (Array.isArray(filesChangedRaw.files) ? filesChangedRaw.files.length : 0)) > 0)
      ? {
          file_count: Number(filesChangedRaw.file_count ?? filesChangedRaw.count ?? (Array.isArray(filesChangedRaw.files) ? filesChangedRaw.files.length : 0)),
          total_additions: Number(filesChangedRaw.total_additions ?? filesChangedRaw.added ?? filesChangedRaw.additions ?? 0),
          total_deletions: Number(filesChangedRaw.total_deletions ?? filesChangedRaw.removed ?? filesChangedRaw.deletions ?? 0),
          files: Array.isArray(filesChangedRaw.files) ? filesChangedRaw.files : []
        }
      : null);
  const normalizedAttachments = [];
  const seenAttKeys = new Set();
  const pushAtt = (att) => {
    if (!att || typeof att !== "object") return;
    let rawPath = String(att.path || "").trim();
    let rawUrl = String(att.url || att.dataUrl || att.uri || att.src || "").trim();
    const brainRe = /^(?:file:\/\/)?\/home\/[^/\s]+\/\.?gemini\/antigravity\/brain\/(.+)$/;
    const mUrl = rawUrl.match(brainRe);
    if (mUrl) {
      if (!isSafeBrainRelPath(mUrl[1])) return;
      rawPath = `brain/${mUrl[1]}`;
      rawUrl = `/api/attachments?path=${encodeURIComponent(rawPath)}`;
    } else if (!rawPath && rawUrl.startsWith("file://")) {
      rawPath = rawUrl.slice(7);
      rawUrl = "";
    }
    const mPath = rawPath.match(brainRe);
    if (mPath) {
      if (!isSafeBrainRelPath(mPath[1])) return;
      rawPath = `brain/${mPath[1]}`;
      if (!rawUrl || /^file:\/\//i.test(rawUrl)) {
        rawUrl = `/api/attachments?path=${encodeURIComponent(rawPath)}`;
      }
    }
    const key = rawPath || rawUrl;
    if (!key || seenAttKeys.has(key)) return;
    seenAttKeys.add(key);
    const filename = String(att.filename || att.name || (rawPath ? rawPath.split("/").pop() : rawUrl.split("/").pop()) || "attachment");
    const mime = String(att.mime || att.mimeType || att.mime_type || "").toLowerCase();
    normalizedAttachments.push({ ...att, path: rawPath, url: rawUrl, filename, mime });
  };
  if (Array.isArray(raw.attachments)) {
    for (const a of raw.attachments) pushAtt(a);
  }
  if (Array.isArray(raw.media)) {
    for (const m of raw.media) pushAtt(m);
  }
  if (normalizedAttachments.length === 0 && role === "user" && typeof raw.content === "string") {
    const imgRe = /(?:file:\/\/)?\/home\/[^/\s"'<>)]+\/\.?gemini\/antigravity\/brain\/[^\s"'<>)]+\.(?:png|jpe?g|webp|gif|avif)/gi;
    let match;
    while ((match = imgRe.exec(raw.content)) !== null && normalizedAttachments.length < 8) {
      pushAtt({ uri: match[0] });
    }
  }
  return {
    role,
    kind: String(raw.kind || raw.type || ""),
    title: String(raw.title || raw.label || raw.summary_title || ""),
    body: String(raw.body || raw.detail || ""),
    compacted: Boolean(raw.compacted || raw.is_compaction || raw.kind === "compaction"),
    compacted_summary: String(raw.compacted_summary || raw.context_summary || ""),
    content: String(content),
    thinking: String(thinking || ""),
    thinking_seconds: thinkingSeconds,
    duration_seconds: durationSeconds,
    worked_for_sec: workedForSec,
    started_at_ms: Number.isFinite(startedAtMs) && startedAtMs > 0 ? startedAtMs : null,
    ended_at_ms: Number.isFinite(endedAtMs) && endedAtMs > 0 ? endedAtMs : null,
    tool_calls: toolCalls,
    attachments: normalizedAttachments,
    artifacts: Array.isArray(raw.artifacts) ? raw.artifacts : [],
    files: Array.isArray(raw.files) ? raw.files : [],
    changed_files: changedFilesArr,
    diff: diffObj,
    model: raw.model || raw.model_id || "",
    status: raw.status || "DONE",
    error: raw.error || "",
    queued: Boolean(raw.queued),
    step_index: typeof raw.step_index === "number" ? raw.step_index : (typeof raw.seq === "number" ? raw.seq : index),
    created_at: raw.created_at || raw.timestamp || ""
  };
}

const ICON_COPY_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4"><path d="M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z"/></svg>';
const ICON_CHECK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4"><path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z"/></svg>';
const ICON_FORK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4"><path d="M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z"></path></svg>';
const ICON_RETRY_SVG = ICON_FORK_SVG;
const ICON_FILE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>';
const ICON_CHAT_BUBBLE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>';
const ICON_GITHUB_LINK_SVG = '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>';
const ICON_EXTERNAL_LINK_SVG = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="shrink-0 opacity-75"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
const ICON_CANCEL_CIRCLE_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
function renderExternalLinkHtml(url, label) {
  const rawUrl = String(url || "").trim();
  if (!/^https?:\/\//i.test(rawUrl) || /[\x00-\x1f\x7f"'<>]/.test(rawUrl)) {
    return `<span>${label}</span>`;
  }
  const isGitHub = /^https?:\/\/(?:www\.)?github\.com(?:\/|$)/i.test(rawUrl);
  const ghIcon = isGitHub ? ICON_GITHUB_LINK_SVG : "";
  return `<a href="${rawUrl}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 no-underline align-baseline">${ghIcon}<span>${label}</span>${ICON_EXTERNAL_LINK_SVG}</a>`;
}
const SWARM_BOARD_ICON_URI = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI2MDAiIGhlaWdodD0iNjAwIiB2aWV3Qm94PSI0IDMuNSAyMCAyMCIgc2hhcGUtcmVuZGVyaW5nPSJjcmlzcEVkZ2VzIj48dGl0bGU+c3dhcm08L3RpdGxlPjxyZWN0IHg9IjkiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTAiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTEiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTIiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTMiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTQiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTUiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDE0MCwxNjAsMTkyLDAuOSkiLz48cmVjdCB4PSIxNiIgeT0iMTAiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMTQwLDE2MCwxOTIsMC45KSIvPjxyZWN0IHg9IjciIHk9IjExIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iOCIgeT0iMTEiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSI5IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2ZlZjVjZCIvPjxyZWN0IHg9IjEwIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2ZlZjVjZCIvPjxyZWN0IHg9IjExIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2ZlZjVjZCIvPjxyZWN0IHg9IjEyIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzVjNGEzZCIvPjxyZWN0IHg9IjEzIiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzVjNGEzZCIvPjxyZWN0IHg9IjE0IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2Y4ZTA4MSIvPjxyZWN0IHg9IjE1IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjE2IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE3IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE4IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjYiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iNyIgeT0iMTIiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSI4IiB5PSIxMiIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2Y4ZTA4MSIvPjxyZWN0IHg9IjkiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZmVmNWNkIi8+PHJlY3QgeD0iMTAiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTEiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZjhlMDgxIi8+PHJlY3QgeD0iMTIiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTMiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNWM0YTNkIi8+PHJlY3QgeD0iMTQiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTUiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTYiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMzkyNDIzIi8+PHJlY3QgeD0iMTciIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMzkyNDIzIi8+PHJlY3QgeD0iMTgiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTkiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iNiIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSI3IiB5PSIxMyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2Y4ZTA4MSIvPjxyZWN0IHg9IjgiIHk9IjEzIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjRkZGRkZGIi8+PHJlY3QgeD0iOSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxMCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSIxMSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSIxMiIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNmOGUwODEiLz48cmVjdCB4PSIxMyIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxNCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxNSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxNiIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxNyIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxOCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxOSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI2IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjciIHk9IjE0IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iOCIgeT0iMTQiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSI5IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjEwIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjExIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjEyIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjEzIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE0IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjE1IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjE2IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzM5MjQyMyIvPjxyZWN0IHg9IjE3IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjE4IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE5IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjYiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDI1NSwxMjgsMTUwLDAuMzUpIi8+PHJlY3QgeD0iNyIgeT0iMTUiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMjU1LDEyOCwxNTAsMC41NSkiLz48cmVjdCB4PSI4IiB5PSIxNSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjkiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTAiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTEiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTIiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTMiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMzkyNDIzIi8+PHJlY3QgeD0iMTQiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTUiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iMTYiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMjIxMTE2Ii8+PHJlY3QgeD0iMTciIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjMjIxMTE2Ii8+PHJlY3QgeD0iMTgiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iMTkiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iNiIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI3IiB5PSIxNiIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2U5YzM0OSIvPjxyZWN0IHg9IjgiIHk9IjE2IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjZTljMzQ5Ii8+PHJlY3QgeD0iOSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxMCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxMSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNlOWMzNDkiLz48cmVjdCB4PSIxMiIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxMyIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMzOTI0MjMiLz48cmVjdCB4PSIxNCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNiIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxNyIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxOCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxOSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI3IiB5PSIxNyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjgiIHk9IjE3IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iOSIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxMCIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxMSIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxMiIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxMyIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxNCIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNSIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIxNiIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxNyIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiMyMjExMTYiLz48cmVjdCB4PSIxOCIgeT0iMTciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI5IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjEwIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjExIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjEyIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjEzIiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjE0IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE1IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE2IiB5PSIxOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzIyMTExNiIvPjxyZWN0IHg9IjkiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNFNDU2NkEiLz48cmVjdCB4PSIxMCIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI0Y3Q0U1QiIvPjxyZWN0IHg9IjExIiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjQzk4QTJCIi8+PHJlY3QgeD0iMTIiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxMyIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE0IiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iMTUiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxNiIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PHJlY3QgeD0iNyIgeT0iMTAiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSI4IiB5PSIxMCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE3IiB5PSIxMCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PHJlY3QgeD0iMTgiIHk9IjEwIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDE0MCwxNjAsMTkyLDAuOSkiLz48cmVjdCB4PSI2IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI2IxNTAyZiIvPjxyZWN0IHg9IjE5IiB5PSIxMSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjUiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjYjE1MDJmIi8+PHJlY3QgeD0iMjAiIHk9IjEyIiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iNSIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNiMTUwMmYiLz48cmVjdCB4PSIyMCIgeT0iMTMiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSI1IiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjIwIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjUiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iMjAiIHk9IjE1IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iNSIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIyMCIgeT0iMTYiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSI2IiB5PSIxNyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE5IiB5PSIxNyIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjciIHk9IjE4IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjNDUxYzFlIi8+PHJlY3QgeD0iOCIgeT0iMTgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxNyIgeT0iMTgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSIxOCIgeT0iMTgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiM0NTFjMWUiLz48cmVjdCB4PSI5IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjEwIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjExIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjEyIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjEzIiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE0IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE1IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjE2IiB5PSIxOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjIxIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjIyIiB5PSIxNCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iIzQ1MWMxZSIvPjxyZWN0IHg9IjciIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNDOThBMkIiLz48cmVjdCB4PSI4IiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSIjRjdDRTVCIi8+PHJlY3QgeD0iNyIgeT0iOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI0ZGRTlBNiIvPjxyZWN0IHg9IjkiIHk9IjgiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNGRkU5QTYiLz48cmVjdCB4PSIxMSIgeT0iOCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0iI0ZGRTlBNiIvPjxyZWN0IHg9IjkiIHk9IjciIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9IiNGRkU5QTYiLz48cmVjdCB4PSIxNyIgeT0iOSIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PHJlY3QgeD0iMTgiIHk9IjkiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMTQwLDE2MCwxOTIsMC45KSIvPjxyZWN0IHg9IjE5IiB5PSI5IiB3aWR0aD0iMSIgaGVpZ2h0PSIxIiBmaWxsPSJyZ2JhKDE0MCwxNjAsMTkyLDAuOSkiLz48cmVjdCB4PSIxOSIgeT0iMTAiIHdpZHRoPSIxIiBoZWlnaHQ9IjEiIGZpbGw9InJnYmEoMTQwLDE2MCwxOTIsMC45KSIvPjxyZWN0IHg9IjIwIiB5PSIxMCIgd2lkdGg9IjEiIGhlaWdodD0iMSIgZmlsbD0icmdiYSgxNDAsMTYwLDE5MiwwLjkpIi8+PC9zdmc+Cg==";
const ICON_SIDECAR_SWARM_HTML =
  `<span class="flex" style="width: 14px; height: 14px;">` +
  `<img src="${SWARM_BOARD_ICON_URI}" alt="" class="w-full h-full rounded-sm object-contain" />` +
  `</span>`;
const ICON_WORKED_FOR_CHEVRON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="csg-wf-chevron h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:text-secondary-foreground">' +
  '<path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"></path>' +
  "</svg>";
const ICON_SCROLL_DOWN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M450-780v485.08L222.15-522.77L180-480L480-180L780-480l-42.15-42.77L510-294.92V-780H450Z"/>' +
  "</svg>";
const ICON_ERROR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4 shrink-0">' +
  '<path d="M480-280q17 0 28.5-11.5T520-320q0-17-11.5-28.5T480-360q-17 0-28.5 11.5T440-320q0 17 11.5 28.5T480-280Zm-40-160h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"/>' +
  "</svg>";
const ICON_DIFFERENCE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 opacity-70">' +
  '<path d="M500-520h80v-80h80v-80h-80v-80h-80v80h-80v80h80v80Zm-80 160h240v-80H420v80ZM320-200q-33 0-56.5-23.5T240-280v-560q0-33 23.5-56.5T320-920h280l240 240v400q0 33-23.5 56.5T760-200H320Zm0-80h440v-360L560-840H320v560ZM160-40q-33 0-56.5-23.5T80-120v-560h80v560h440v80H160Zm160-240v-560 560Z"></path>' +
  "</svg>";
const ICON_THUMB_UP_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4"><path d="M709.23-140H288.46V-620L553.85-883.84L587.69-850q6.23,6.23 10.35,16.5t4.12,19.35V-804L559.69-620h268q28.54,0 50.42,21.88T900-547.69v64.61q0,6.23-1.62,13.46t-3.62,13.46L780.15-185.69q-8.62,19.23-28.85,32.46T709.23-140ZM348.46-200H709.23q4.23,0 8.65-2.31t6.73-7.69L840-480v-67.69q0-5.39-3.46-8.85T827.69-560H483.85L534-779.23L348.46-594.46V-200Zm0-394.46V-560q0,0 0,3.46t0,8.85V-480v270q0,5.39 0,7.69t0,2.31V-594.46Zm-60-25.54v60H160v360H288.46v60H100V-620H288.46Z"/></svg>';
const ICON_THUMB_DOWN_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4"><path d="M250.77-803.84H671.54v480L406.15-60L372.31-93.85q-6.23-6.23-10.35-16.5t-4.12-19.35v-10.15l42.46-184h-268q-28.54,0-50.42-21.88T60-396.15v-64.61q0-6.23 1.62-13.46t3.62-13.46L179.85-758.15q8.62-19.23 28.85-32.46t42.08-13.23Zm360.77,60H250.77q-4.23,0-8.65,2.31t-6.73,7.69L120-463.84v67.69q0,5.39 3.46,8.85t8.85,3.46H476.15L426-164.61L611.54-349.38V-743.84Zm0,394.46v-34.46q0,0 0-3.46t0-8.85v-67.69v-270q0-5.39 0-7.69t0-2.31v394.46Zm60,25.54v-60H800v-360H671.54v-60H860v480H671.54Z"/></svg>';
const ICON_UNDO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4"><path d="M280-200v-80h284q63 0 109.5-40T720-420q0-60-46.5-100T564-560H312l104 104-56 56-200-200 200-200 56 56-104 104h252q97 0 166.5 63T800-420q0 94-69.5 157T564-200H280Z"/></svg>';
const ICON_MD_BADGE_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2.5" stroke="#58a6ff" stroke-width="1.7"/><path d="M5.5 15V9l2.5 3 2.5-3v6M16 9v6m0 0-2-2m2 2 2-2" stroke="#58a6ff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const ICON_CODE_FILE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0"><path d="M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z"/></svg>';
const ICON_SIDECAR_DASHBOARD_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0"><path d="M520-600v-240h320v240H520ZM120-440v-400h320v400H120Zm400 320v-400h320v400H520Zm-400 0v-240h320v240H120Zm80-400h160v-240H200v240Zm400 320h160v-240H600v240Zm0-480h160v-80H600v80ZM200-200h160v-80H200v80Z"/></svg>';
const ICON_SIDECAR_EXTENSION_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0"><path d="M360-120H200q-33 0-56.5-23.5T120-200v-160q48 0 84-30t36-70q0-40-36-70t-84-30v-160q0-33 23.5-56.5T200-800h160q0-48 30-84t70-36q40 0 70 36t30 84h160q33 0 56.5 23.5T800-720v160q48 0 84 30t36 70q0 40-36 70t-84 30v160q0 33-23.5 56.5T720-120H560q0-48-30-84t-70-36q-40 0-70 36t-30 84Z"/></svg>';

function makeExtGlyphSvg(color, glyph) {
  return (
    `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">` +
    `<rect x="1" y="2" width="14" height="12" rx="2.5" stroke="${color}" stroke-width="1.35"/>` +
    `<text x="8" y="10.8" text-anchor="middle" fill="${color}" font-family="ui-monospace,monospace" font-size="6.8" font-weight="700">${glyph}</text>` +
    `</svg>`
  );
}

export function getFileExtensionIconSvg(filePath) {
  const p = String(filePath || "").toLowerCase();
  if (/\.mdx?$/.test(p)) return ICON_MD_BADGE_SVG;
  if (/\.(?:c|h|cc|cpp|hpp)$/.test(p)) return makeExtGlyphSvg("#60a5fa", p.endsWith(".h") || p.endsWith(".hpp") ? "H" : "C");
  if (/\.(?:mjs|cjs|js|jsx)$/.test(p)) return makeExtGlyphSvg("#eab308", "JS");
  if (/\.tsx?$/.test(p)) return makeExtGlyphSvg("#3b82f6", "TS");
  if (/\.s?css$/.test(p)) return makeExtGlyphSvg("#38bdf8", "#");
  if (/\.jsonc?$/.test(p)) return makeExtGlyphSvg("#f59e0b", "{}");
  if (/\.html?$/.test(p)) return makeExtGlyphSvg("#f97316", "<>");
  if (/\.rs$/.test(p)) return makeExtGlyphSvg("#fb923c", "RS");
  if (/\.py$/.test(p)) return makeExtGlyphSvg("#60a5fa", "PY");
  if (/\.(?:sh|bash|zsh)$/.test(p)) return makeExtGlyphSvg("#4ade80", "$");
  return ICON_CODE_FILE_SVG;
}

function unescapeBasicHtmlEntities(s) {
  return String(s || "")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/&amp;/g, "&");
}

function truncateFileChipLabel(label, maxLen = 25) {
  const plain = unescapeBasicHtmlEntities(label);
  if (plain.length <= maxLen) return escapeHtml(plain);
  const keepStart = Math.max(8, Math.floor((maxLen - 3) * 0.55));
  const keepEnd = Math.max(6, maxLen - 3 - keepStart);
  return escapeHtml(`${plain.slice(0, keepStart)}...${plain.slice(plain.length - keepEnd)}`);
}

export function formatWorkedForLabel({ seconds = null, toolCount = 0, isRunning = false } = {}) {
  if (isRunning) return "Exploring";
  const rawSec = typeof seconds === "number" && Number.isFinite(seconds) && seconds > 0
    ? Math.round(seconds)
    : Math.max(1, Number(toolCount) || 1);
  let durStr = `${rawSec}s`;
  if (rawSec >= 3600) {
    const hrs = Math.floor(rawSec / 3600);
    const mins = Math.floor((rawSec % 3600) / 60);
    durStr = mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  } else if (rawSec >= 60) {
    const mins = Math.floor(rawSec / 60);
    const rem = rawSec % 60;
    durStr = rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
  }
  return `Worked for ${durStr}`;
}

export function summarizeToolCalls(toolCalls, opts = {}) {
  const list = Array.isArray(toolCalls) ? toolCalls : [];
  return formatWorkedForLabel({
    seconds: opts.seconds ?? null,
    toolCount: list.length,
    hasTools: true,
    hasThinking: Boolean(opts.hasThinking),
    isRunning: Boolean(opts.isRunning)
  });
}

export function openAttachmentLightbox(url, filename = "") {
  if (typeof document === "undefined") return null;
  const existing = document.querySelector(".csg-lightbox-overlay");
  if (existing) existing.remove();

  const overlay = document.createElement("div");
  overlay.className = "csg-lightbox-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-label", filename || "Media preview");

  let zoomPct = 100;
  const MIN_ZOOM = 25;
  const MAX_ZOOM = 300;
  const STEP_ZOOM = 25;

  const img = document.createElement("img");
  img.className = "csg-lightbox-img";
  img.src = url;
  img.alt = filename || "Attachment";
  img.draggable = false;

  const controls = document.createElement("div");
  controls.className = "csg-lightbox-zoom-pill";

  const zoomOutBtn = document.createElement("button");
  zoomOutBtn.type = "button";
  zoomOutBtn.className = "csg-lightbox-zoom-btn";
  zoomOutBtn.setAttribute("aria-label", "Zoom out");
  zoomOutBtn.textContent = "-";

  const zoomResetBtn = document.createElement("button");
  zoomResetBtn.type = "button";
  zoomResetBtn.className = "csg-lightbox-zoom-pct";
  zoomResetBtn.setAttribute("aria-label", "Reset zoom");
  zoomResetBtn.textContent = "100%";

  const zoomInBtn = document.createElement("button");
  zoomInBtn.type = "button";
  zoomInBtn.className = "csg-lightbox-zoom-btn";
  zoomInBtn.setAttribute("aria-label", "Zoom in");
  zoomInBtn.textContent = "+";

  const applyZoom = (nextPct) => {
    zoomPct = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(nextPct)));
    img.style.transform = `scale(${zoomPct / 100})`;
    zoomResetBtn.textContent = `${zoomPct}%`;
    zoomOutBtn.disabled = zoomPct <= MIN_ZOOM;
    zoomInBtn.disabled = zoomPct >= MAX_ZOOM;
  };

  zoomOutBtn.addEventListener("click", (ev) => {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    applyZoom(zoomPct - STEP_ZOOM);
  });
  zoomResetBtn.addEventListener("click", (ev) => {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    applyZoom(100);
  });
  zoomInBtn.addEventListener("click", (ev) => {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    applyZoom(zoomPct + STEP_ZOOM);
  });
  controls.addEventListener("click", (ev) => {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
  });
  img.addEventListener("click", (ev) => {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
  });

  const onWheel = (ev) => {
    if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
    const delta = ev && ev.deltaY < 0 ? STEP_ZOOM : -STEP_ZOOM;
    applyZoom(zoomPct + delta);
  };

  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (ev) => {
    if (ev.key === "Escape") close();
    else if (ev.key === "+" || ev.key === "=") applyZoom(zoomPct + STEP_ZOOM);
    else if (ev.key === "-") applyZoom(zoomPct - STEP_ZOOM);
    else if (ev.key === "0") applyZoom(100);
  };

  overlay.addEventListener("wheel", onWheel, { passive: false });
  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay) close();
  });
  document.addEventListener("keydown", onKey);

  controls.appendChild(zoomOutBtn);
  controls.appendChild(zoomResetBtn);
  controls.appendChild(zoomInBtn);
  overlay.appendChild(img);
  overlay.appendChild(controls);
  applyZoom(100);
  document.body.appendChild(overlay);
  return overlay;
}

function resolveAttachmentSrc(rawUrl, rawPath, mime = "", inlineData = "") {
  const isHttpPage =
    typeof window !== "undefined" &&
    window.location &&
    /^https?:$/i.test(String(window.location.protocol || ""));
  const apiBase = isHttpPage ? "" : resolveApiBase();
  const buildApiUrl = (relPath) => `${apiBase}/api/attachments?path=${encodeURIComponent(relPath)}`;

  let path = String(rawPath || "").trim();
  let url = String(rawUrl || "").trim();

  if (!url && inlineData && /^image\//i.test(String(mime || ""))) {
    const cleanData = String(inlineData).trim();
    if (cleanData) {
      url = cleanData.startsWith("data:") ? cleanData : `data:${mime};base64,${cleanData}`;
    }
  }

  const brainRe = /^(?:file:\/\/)?\/home\/[^/\s]+\/\.?gemini\/antigravity\/brain\/(.+)$/;
  const brainMatch = (url || path).match(brainRe);
  if (brainMatch) {
    if (!isSafeBrainRelPath(brainMatch[1])) {
      return { url: "", path: "", fallbackUrl: "" };
    }
    path = `brain/${brainMatch[1]}`;
    url = buildApiUrl(path);
  } else if (url) {
    if (/^file:\/\//i.test(url)) {
      path = path || url.slice(7);
      url = buildApiUrl(path);
    } else if (url.startsWith("/api/attachments")) {
      /* On http/https pages keep same-origin /api/attachments so SameSite=Strict cookies attach */
      const qIdx = url.indexOf("?path=");
      if (qIdx !== -1 && path && !/%2F/i.test(url.slice(qIdx))) {
        url = buildApiUrl(path);
      } else {
        url = `${apiBase}${url}`;
      }
    } else if (isHttpPage && /^https?:\/\/[^/]+\/api\/attachments(?:\?|$)/i.test(url)) {
      /* Rewrite cross-origin env host /api/attachments URLs to same-origin so auth cookies work */
      const idx = url.indexOf("/api/attachments");
      url = url.slice(idx);
    }
  }

  if (!url && path) {
    if (/^(?:https?:|data:|blob:)/i.test(path)) {
      url = path;
    } else if (path.startsWith("/api/")) {
      url = `${apiBase}${path}`;
    } else {
      url = buildApiUrl(path);
    }
  }

  const fallbackUrl = path ? `/api/attachments?path=${encodeURIComponent(path)}` : "";
  return { url, path, fallbackUrl };
}

function isSameResolvedUrl(currentSrc, candidateUrl) {
  if (!currentSrc || !candidateUrl) return false;
  if (currentSrc === candidateUrl) return true;
  try {
    const base = typeof window !== "undefined" && window.location ? window.location.href : "http://localhost/";
    return new URL(currentSrc, base).href === new URL(candidateUrl, base).href;
  } catch {
    return false;
  }
}

export function renderAttachmentsStrip(attachments) {
  const list = Array.isArray(attachments) ? attachments : [];
  if (list.length === 0) return null;
  const strip = document.createElement("div");
  strip.setAttribute("data-test" + "id", "user-message-media-scroll");
  strip.className = "csg-attachments-strip flex flex-wrap items-center justify-end";
  const makeDocChip = (filename, href) => {
    const chip = document.createElement("a");
    chip.className = "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-secondary text-foreground text-xs no-underline";
    chip.setAttribute("data-test" + "id", "user-message-document-chip");
    if (isSafeDocChipHref(href)) {
      chip.href = href;
      chip.target = "_blank";
      chip.rel = "noopener noreferrer";
    }
    chip.innerHTML = `${ICON_FILE_SVG}<span class="truncate">${escapeHtml(filename)}</span>`;
    return chip;
  };
  for (const att of list) {
    if (!att) continue;
    const mime = String(att.mime || att.mimeType || att.mime_type || "").toLowerCase();
    const inlineData = String(att.inline_data || att.inlineData || att.data || "");
    const resolved = resolveAttachmentSrc(
      att.url || att.dataUrl || att.uri || att.src || "",
      att.path || "",
      mime,
      inlineData
    );
    const rawPath = resolved.path;
    const url = resolved.url;
    const fallbackUrl = resolved.fallbackUrl;
    const filename = String(att.filename || att.name || (rawPath ? rawPath.split("/").pop() : "attachment"));
    const isSvgData = /^data:image\/svg\+xml/i.test(url) || mime === "image/svg+xml";
    const isRasterDataUrl = /^data:image\/(?:png|jpe?g|webp|gif|avif)[;,]/i.test(url);
    const isImage = !isSvgData && (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif)$/i.test(filename) || isRasterDataUrl);
    const isSafeThumbUrl = isImage && (isSafeDocChipHref(url) || isRasterDataUrl);
    if (isSafeThumbUrl) {
      /* Verbatim main.js:17628 + ref/chat_thread.json 66x66 rounded-xl thumbnail above user bubble */
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csg-att-thumb-btn flex shrink-0 h-16 w-16 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-gray-500/25 transition-opacity hover:opacity-80";
      btn.setAttribute("data-no-scroll-jump", "true");
      btn.setAttribute("aria-label", `Preview ${filename}`);
      const img = document.createElement("img");
      img.className = "csg-att-thumb h-16 w-16 object-cover";
      img.setAttribute("data-csg-att-managed", "1");
      img.setAttribute("data-att-label", filename);
      if (fallbackUrl) img.setAttribute("data-att-fb-src", fallbackUrl);
      img.src = url;
      img.alt = filename;
      img.decoding = "async";
      img.addEventListener("error", () => {
        if (fallbackUrl && !img.dataset.csgAttRetried) {
          img.dataset.csgAttRetried = "1";
          if (!isSameResolvedUrl(img.src, fallbackUrl)) {
            img.src = fallbackUrl;
            return;
          }
        }
        /* Replace broken <img> with clean document chip so zero brokenImgs ever remain */
        if (btn.parentElement) {
          btn.parentElement.replaceChild(makeDocChip(filename, fallbackUrl || url), btn);
        } else {
          img.remove();
        }
      });
      btn.appendChild(img);
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        openAttachmentLightbox(img.currentSrc || img.src || url, filename);
      });
      strip.appendChild(btn);
    } else {
      /* Verbatim main.js:17625 user-message-document-chip */
      strip.appendChild(makeDocChip(filename, url));
    }
  }
  return strip.children.length > 0 ? strip : null;
}

function indexBacktickRuns(str) {
  const runsByLen = new Map();
  let i = 0;
  while (i < str.length) {
    if (str.charCodeAt(i) === 96) {
      let run = 1;
      while (i + run < str.length && str.charCodeAt(i + run) === 96) run++;
      let arr = runsByLen.get(run);
      if (!arr) {
        arr = [];
        runsByLen.set(run, arr);
      }
      arr.push(i);
      i += run;
    } else {
      i++;
    }
  }
  const cursors = new Map();
  for (const k of runsByLen.keys()) cursors.set(k, 0);
  return { runsByLen, cursors };
}

function nextBacktickRun(index, tickLen, minPos) {
  const arr = index.runsByLen.get(tickLen);
  if (!arr) return -1;
  let c = index.cursors.get(tickLen) || 0;
  while (c < arr.length && arr[c] < minPos) c++;
  index.cursors.set(tickLen, c);
  return c < arr.length ? arr[c] : -1;
}

/* Wave 55 + Wave 73: strip <!-- GOAL_COMPLETE -->, <goal_complete...>, and <goal_cancelled...> markers before prose render */
const GOAL_MARKER_RE = /(?:<!--|&lt;!--)\s*GOAL_(?:COMPLETE|CANCELLED)\s*(?:-->|--&gt;)|(?:<|&lt;)\/?goal_(?:complete|cancelled)\b[^>]*(?:\/?>|\/?&gt;)/gi;

export function stripGoalMarkers(text) {
  return String(text || "").replace(GOAL_MARKER_RE, "");
}

function stripHtmlCommentsOutsideCode(mdText) {
  const src = stripGoalMarkers(mdText).replace(/\r\n/g, "\n");
  const lines = src.split("\n");
  const out = [];
  let inFence = false;
  let inComment = false;
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    /* Match fenced code blocks identically to renderMarkdownToNodes() */
    if (!inFence && !inComment && /^```([a-zA-Z0-9_+-]*)\s*$/.test(line)) {
      inFence = true;
      out.push(line);
      continue;
    }
    if (inFence) {
      if (/^```\s*$/.test(line)) inFence = false;
      out.push(line);
      continue;
    }
    /* Strip <!-- ... --> outside exact-length multi-backtick inline code spans in O(n) */
    const btIndex = line.indexOf("`") >= 0 ? indexBacktickRuns(line) : null;
    let res = "";
    let pos = 0;
    while (pos < line.length) {
      if (inComment) {
        const endIdx = line.indexOf("-->", pos);
        if (endIdx < 0) {
          pos = line.length;
          break;
        }
        inComment = false;
        pos = endIdx + 3;
        continue;
      }
      if (btIndex && line.charCodeAt(pos) === 96) {
        let tickLen = 1;
        while (pos + tickLen < line.length && line.charCodeAt(pos + tickLen) === 96) tickLen++;
        const closeIdx = nextBacktickRun(btIndex, tickLen, pos + tickLen);
        if (closeIdx >= 0) {
          res += line.slice(pos, closeIdx + tickLen);
          pos = closeIdx + tickLen;
        } else {
          res += line.slice(pos, pos + tickLen);
          pos += tickLen;
        }
        continue;
      }
      if (line.startsWith("<!--", pos)) {
        const endIdx = line.indexOf("-->", pos + 4);
        if (endIdx >= 0) {
          pos = endIdx + 3;
          continue;
        }
        inComment = true;
        pos = line.length;
        break;
      }
      res += line[pos];
      pos++;
    }
    /* Skip lines that contained ONLY a stripped comment */
    if (res.trim() === "" && line.trim() !== "") continue;
    out.push(res);
  }
  return out.join("\n");
}

function protectInlineCodeSpans(escapedText, codeSlots) {
  if (escapedText.indexOf("`") < 0) return escapedText;
  const btIndex = indexBacktickRuns(escapedText);
  let out = "";
  let pos = 0;
  while (pos < escapedText.length) {
    if (escapedText.charCodeAt(pos) === 96) {
      let tickLen = 1;
      while (pos + tickLen < escapedText.length && escapedText.charCodeAt(pos + tickLen) === 96) tickLen++;
      const closeIdx = nextBacktickRun(btIndex, tickLen, pos + tickLen);
      if (closeIdx >= 0) {
        let inner = escapedText.slice(pos + tickLen, closeIdx);
        if (inner.length >= 2 && inner.startsWith(" ") && inner.endsWith(" ") && inner.trim().length > 0) {
          inner = inner.slice(1, -1);
        }
        const idx = codeSlots.length;
        codeSlots.push(`<code class="csg-inline-code">${inner}</code>`);
        out += `\x00CODE${idx}\x00`;
        pos = closeIdx + tickLen;
        continue;
      }
      out += escapedText.slice(pos, pos + tickLen);
      pos += tickLen;
      continue;
    }
    out += escapedText[pos];
    pos++;
  }
  return out;
}

const INLINE_NO_STRIP = Object.freeze({ stripComments: false });

function renderInlineMarkdown(text, opts = null) {
  const shouldStrip = !(opts && typeof opts === "object" && opts.stripComments === false);
  const prepared = shouldStrip ? stripHtmlCommentsOutsideCode(text) : String(text || "");
  let out = escapeHtml(prepared);
  /* Protect single and multi-backtick inline code spans first so markdown never corrupts literal code */
  const codeSlots = [];
  out = out.replace(/`(\[sticker:[^\[\]\s`]{1,32}\])`/gi, "$1");
  out = protectInlineCodeSpans(out, codeSlots);
  out = out.replace(/\[sticker:([^\[\]\s]{1,32})\]/gi, (full, tok) => {
    const id = resolveStickerTokenId(tok);
    return id !== null ? renderStickerHtml(id) : full;
  });
  /* Wave 73: also render XML-style sticker tags so zero raw sticker tokens leak */
  out = out.replace(/&lt;sticker(?:\s+[^&]*?(?:id|index)=&quot;(\d{1,2})&quot;[^&]*?|:(\d{1,2}))\s*\/?&gt;/gi, (_, id1, id2) => {
    const idx = Number(id1 !== undefined ? id1 : id2);
    return Number.isInteger(idx) ? renderStickerHtml(idx) : "";
  });
  out = out.replace(/&lt;\/?sticker\b[^&]*?&gt;/gi, "");
  out = out.replace(
    /@\[(conversation|project|file|skill|agent|swarm):&quot;([^&]+?)&quot;\]/g,
    (_, kind, target) =>
      `<button type="button" class="csg-mention-chip csg-mention-${kind}" data-mention-kind="${kind}" data-mention-target="${target}"><span class="csg-mention-at">@</span><span class="csg-mention-label">${target}</span></button>`
  );
  out = out.replace(
    /(^|\s)(\/(?:goal|compact|schedule|browser|plan|grill-me|teamwork|learn|boost|swarm|blunt-rotation|site-auditor|theme|plugin|automation|status|review)\b)/g,
    (_, pre, cmd) => `${pre}<span class="csg-slash-badge" data-slash-cmd="${cmd}">${cmd}</span>`
  );
  out = out.replace(/\$\$([^$]+?)\$\$/g, '<span class="csg-math-block" data-math="display">$1</span>');
  out = out.replace(/(^|[^\\$])\$([^\s$][^$]*?)\$/g, '$1<span class="csg-math-inline" data-math="inline">$2</span>');
  out = out.replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>");
  out = out.replace(/~~([^~\n]+?)~~/g, "<del>$1</del>");
  /* Wave 60 + Wave 63 + Wave 73: strict /^sidecar:\/\//i prefix matching (also allows optional <...> or spaces) */
  out = out.replace(/\[([^\]]+)\]\((?:&lt;)?(sidecar:\/\/[^)\r\n&]+?)(?:&gt;)?\)/gi, (full, label, uri) => {
    if (!/^sidecar:\/\//i.test(uri)) return full;
    const target = uri.replace(/^sidecar:\/\//i, "").toLowerCase();
    const isSwarm = target.startsWith("swarm");
    const isDashboard = target.startsWith("dashboard");
    const tidAttr = isSwarm ? ("data-test" + "id=\"remote-swarm-board-pill\"") : "";
    if (isDashboard) {
      return (
        `<button type="button" class="csg-sidecar-dashboard-pill select-none inline-flex items-center align-baseline text-sm font-medium inline-pill gap-1 rounded-full border border-border px-2 py-0.5 text-foreground cursor-pointer hover:bg-secondary transition-[background-color,opacity]" ` +
        `title="Dashboard" data-quotable-inline="true" data-sidecar-uri="${uri}">` +
        `<span class="inline-flex self-center shrink-0 items-center justify-center">${ICON_SIDECAR_DASHBOARD_SVG}</span>` +
        `<span class="break-all leading-tight text-left">${label}</span>` +
        `</button>`
      );
    }
    const iconHtml = isSwarm ? ICON_SIDECAR_SWARM_HTML : ICON_SIDECAR_EXTENSION_SVG;
    const titleStr = isSwarm ? "Swarm" : "Sidecar";
    return (
      `<button type="button" class="select-none inline-flex items-baseline align-baseline text-base font-medium inline-pill gap-0.5 rounded-md p-0.5 text-link cursor-pointer hover:bg-secondary data-[popup-open]:bg-secondary transition-[background-color,opacity]" ` +
      `style="color: var(--agy-theme-link, #d8716c); background: transparent; border: 0;" ` +
      `title="${titleStr}" ${tidAttr} data-quotable-inline="true" data-sidecar-uri="${uri}">` +
      `<span class="inline-flex self-center shrink-0 items-center justify-center">${iconHtml}</span>` +
      `<span class="break-all leading-tight text-left">${label}</span>` +
      `</button>`
    );
  });
  /* Verbatim main.js:9949 c$b/d$b (InlinePill inline variant): gap-0.5 rounded-md p-0.5 text-link cursor-pointer hover:bg-secondary */
  out = out.replace(/\[([^\]]+)\]\((conversation:\/\/[^)\s]+)\)/g, (_, label, uri) => {
    const convId = uri.replace(/^conversation:\/\//, "");
    return (
      `<button type="button" class="select-none inline-flex items-baseline align-baseline text-base font-medium inline-pill gap-0.5 rounded-md p-0.5 text-link cursor-pointer hover:bg-secondary data-[popup-open]:bg-secondary transition-[background-color,opacity]" ` +
      `style="background: transparent; border: 0;" ` +
      `data-quotable-inline="true" data-conversation-id="${convId}">` +
      `<span class="inline-flex self-center shrink-0 items-center justify-center">${ICON_CHAT_BUBBLE_SVG}</span>` +
      `<span class="break-all leading-tight text-left">${label}</span>` +
      `</button>`
    );
  });
  /* Wave 26 + Wave 60 + Wave 73: verbatim file:// inline chip (allows spaces and optional <...> around path) */
  out = out.replace(/\[([^\]]+)\]\(\[redacted-path\]\)/gi, (_, label) => (
    `<span class="csg-file-link-redacted inline-flex items-baseline align-baseline gap-1 rounded-md px-1 py-0.5 text-muted-foreground font-medium">${label}</span>`
  ));
  out = out.replace(/\[([^\]]+)\]\((?:&lt;)?(file:\/\/[^)\r\n]+?)(?:&gt;)?\)/g, (_, label, href) => {
    const rawWithoutScheme = href.replace(/^file:\/\//, "");
    const hashIdx = rawWithoutScheme.indexOf("#");
    const cleanPath = hashIdx >= 0 ? rawWithoutScheme.slice(0, hashIdx) : rawWithoutScheme;
    const hashFrag = hashIdx >= 0 ? rawWithoutScheme.slice(hashIdx + 1) : "";
    const lineMatch = hashFrag.match(/^L(\d+)(?:-L(\d+))?$/i);
    const lineBadge = lineMatch
      ? `<span class="csg-file-lines text-xs text-muted-foreground font-mono">:${lineMatch[1]}${lineMatch[2] ? "-" + lineMatch[2] : ""}</span>`
      : "";
    const rawBase = label || cleanPath.split("/").pop() || cleanPath;
    const displayBase = truncateFileChipLabel(rawBase, 25);
    const isSkill = /\/SKILL\.md$/i.test(cleanPath);
    const badgeSvg = getFileExtensionIconSvg(cleanPath);
    const extraAttr = isSkill ? (" " + "data-test" + "id=\"skill-scope-item-pill\" data-uri=\"" + href + "\"") : "";
    return (
      `<a href="${href}" class="csg-file-link inline-pill select-none inline-flex items-baseline align-baseline gap-1 rounded-md px-1 py-0.5 text-link font-medium no-underline hover:bg-secondary transition-[background-color]" ` +
      `style="text-decoration: none; color: var(--agy-theme-link, #d8716c);"` +
      `${extraAttr} data-quotable-inline="true" data-file-uri="${href}" data-file-url="${href}" title="${cleanPath}${lineMatch ? "#" + hashFrag : ""}">` +
      `<span class="inline-flex self-center shrink-0 items-center justify-center">${badgeSvg}</span>` +
      `<bdi class="context-scope-mention break-all leading-tight text-left">${displayBase}</bdi>` +
      `${lineBadge}` +
      `</a>`
    );
  });
  /* Wave 74: convert any bare (file:///...) outside HTML tags into a clean file chip so zero raw (file:/// leaks */
  out = out.replace(/(<[^>]+>)|(\((file:\/\/\/[^)\s<>]+)\))/g, (match, tag, parenFull, href) => {
    if (tag) return tag;
    const rawWithoutScheme = href.replace(/^file:\/\//, "");
    const hashIdx = rawWithoutScheme.indexOf("#");
    const cleanPath = hashIdx >= 0 ? rawWithoutScheme.slice(0, hashIdx) : rawWithoutScheme;
    const hashFrag = hashIdx >= 0 ? rawWithoutScheme.slice(hashIdx + 1) : "";
    const lineMatch = hashFrag.match(/^L(\d+)(?:-L(\d+))?$/i);
    const lineBadge = lineMatch
      ? `<span class="csg-file-lines text-xs text-muted-foreground font-mono">:${lineMatch[1]}${lineMatch[2] ? "-" + lineMatch[2] : ""}</span>`
      : "";
    const rawBase = cleanPath.split("/").pop() || cleanPath;
    const displayBase = truncateFileChipLabel(rawBase, 25);
    const badgeSvg = getFileExtensionIconSvg(cleanPath);
    return (
      `(<a href="${href}" class="csg-file-link inline-pill select-none inline-flex items-baseline align-baseline gap-1 rounded-md px-1 py-0.5 text-link font-medium no-underline hover:bg-secondary transition-[background-color]" ` +
      `style="text-decoration: none; color: var(--agy-theme-link, #d8716c);"` +
      ` data-quotable-inline="true" data-file-uri="${href}" data-file-url="${href}" title="${cleanPath}${lineMatch ? "#" + hashFrag : ""}">` +
      `<span class="inline-flex self-center shrink-0 items-center justify-center">${badgeSvg}</span>` +
      `<bdi class="context-scope-mention break-all leading-tight text-left">${displayBase}</bdi>` +
      `${lineBadge}` +
      `</a>)`
    );
  });
  out = out.replace(
    /!\[([^\]]*)\]\((?:file:\/\/)?\/home\/[^/\s)]+\/\.?gemini\/antigravity\/brain\/([^)\s]+)\)/gi,
    (_, alt, relPath) => {
      const altMatch = String(alt || "").match(/^Sticker\s+(\d{1,2})$/i);
      const numFileMatch = String(relPath || "").match(/(?:^|\/)(\d{1,2})\.gif$/i);
      const namedFileMatch = String(relPath || "").match(/(?:^|\/)(file_44861\d+\.gif)$/i);
      const namedIdx = namedFileMatch ? STICKER_FILES.indexOf(namedFileMatch[1].toLowerCase()) : -1;
      const stickerId = altMatch
        ? Number(altMatch[1])
        : (numFileMatch ? Number(numFileMatch[1]) : (namedIdx >= 0 ? namedIdx : null));
      if (stickerId !== null && Number.isInteger(stickerId)) {
        return renderStickerHtml(stickerId);
      }
      if (!isSafeBrainRelPath(relPath)) {
        return alt;
      }
      return `<img src="/api/attachments?path=${encodeURIComponent("brain/" + relPath)}" alt="${alt}" class="max-w-full rounded-lg border border-border my-1" loading="lazy" decoding="async">`;
    }
  );
  out = out.replace(/(!?)\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, bang, label, url) => (
    bang ? `<img src="${url}" alt="${label}" class="max-w-full rounded-lg border border-border my-1" loading="lazy" decoding="async">` : renderExternalLinkHtml(url, label)
  ));
  /* Wave 34d+34e: entity-safe, O(n) bare URL auto-linking outside inline code and interactive elements */
  const segments = out.split(/(<[^>]+>)/g);
  let interactiveDepth = 0;
  for (let si = 0; si < segments.length; si++) {
    const seg = segments[si];
    if (!seg) continue;
    if (seg.startsWith("<")) {
      if (/^<(?:a|button)[\s>]/i.test(seg)) interactiveDepth++;
      else if (/^<\/(?:a|button)\s*>/i.test(seg)) interactiveDepth = Math.max(0, interactiveDepth - 1);
      continue;
    }
    if (interactiveDepth > 0) continue;
    segments[si] = seg.replace(/\b(https?:\/\/[^\s<>"'`]+)/g, (rawUrl) => {
      let url = rawUrl;
      let trail = "";
      /* Delimit at escaped quote/angle-bracket entities so quoted/bracketed URLs stay intact */
      const delimIdx = url.search(/&(?:quot|lt|gt|#39);/i);
      if (delimIdx >= 0) {
        trail = url.slice(delimIdx);
        url = url.slice(0, delimIdx);
      }
      /* Precompute paren counts once in O(n) to avoid quadratic backtracking on trailing parens */
      let openParens = 0;
      let closeParens = 0;
      for (let ci = 0; ci < url.length; ci++) {
        const ch = url.charCodeAt(ci);
        if (ch === 40) openParens++;
        else if (ch === 41) closeParens++;
      }
      while (url.length > 0) {
        const last = url[url.length - 1];
        if (last === ")") {
          if (closeParens <= openParens) break;
          closeParens--;
          trail = ")" + trail;
          url = url.slice(0, -1);
        } else if (last === ";") {
          if (/&(?:amp|lt|gt|quot|#\d+|#x[0-9a-fA-F]+);$/i.test(url)) break;
          trail = ";" + trail;
          url = url.slice(0, -1);
        } else if (last === "." || last === "," || last === ":" || last === "!" || last === "?") {
          trail = last + trail;
          url = url.slice(0, -1);
        } else {
          break;
        }
      }
      if (!/^https?:\/\/\S+$/i.test(url)) return rawUrl;
      return `${renderExternalLinkHtml(url, url)}${trail}`;
    });
  }
  out = segments.join("");
  out = out.replace(/\x00CODE(\d+)\x00/g, (_, idx) => codeSlots[Number(idx)] || "");
  return out;
}

/*
 * Zero-npm Multi-Language Syntax Highlighter (#1551).
 * Always escapes raw source HTML BEFORE wrapping tokens (zero XSS).
 */
const SYNTAX_LANG_ALIASES = Object.freeze({
  c: "c", h: "c", cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", objc: "c",
  rs: "rust", rust: "rust", go: "go", zig: "zig",
  java: "java", cs: "csharp", csharp: "csharp", swift: "swift", kt: "kotlin", kotlin: "kotlin",
  js: "js", mjs: "js", cjs: "js", ts: "ts", jsx: "js", tsx: "ts",
  py: "python", python: "python", rb: "ruby", ruby: "ruby", lua: "lua", luau: "lua",
  php: "php", pl: "perl", perl: "perl",
  sh: "shell", bash: "shell", zsh: "shell", shell: "shell", fish: "shell", ps1: "powershell", powershell: "powershell",
  html: "markup", xml: "markup", svg: "markup",
  css: "css", scss: "css", less: "css",
  json: "json", jsonc: "json", yaml: "yaml", yml: "yaml", toml: "toml", ini: "ini", conf: "ini",
  sql: "sql", graphql: "graphql", gql: "graphql", proto: "proto", protobuf: "proto",
  make: "make", makefile: "make", cmake: "cmake", dockerfile: "dockerfile", docker: "dockerfile",
  diff: "diff", patch: "diff", md: "markdown", markdown: "markdown",
  asm: "asm", x86: "asm", arm64: "asm", wat: "wasm", wasm: "wasm",
  glsl: "shader", wgsl: "shader", hlsl: "shader"
});

const LANG_KEYWORDS = Object.freeze({
  c: new Set(["auto","break","case","const","continue","default","do","else","enum","extern","for","goto","if","inline","register","restrict","return","sizeof","static","struct","switch","typedef","union","volatile","while","_Bool","_Static_assert","NULL","true","false"]),
  cpp: new Set(["auto","bool","break","case","catch","class","const","constexpr","continue","default","delete","do","else","enum","explicit","extern","false","for","friend","if","inline","mutable","namespace","new","noexcept","nullptr","operator","override","private","protected","public","return","sizeof","static","struct","switch","template","this","throw","true","try","typedef","typename","union","using","virtual","void","volatile","while"]),
  rust: new Set(["as","async","await","break","const","continue","crate","dyn","else","enum","extern","false","fn","for","if","impl","in","let","loop","match","mod","move","mut","pub","ref","return","self","Self","static","struct","super","trait","true","type","unsafe","use","where","while"]),
  go: new Set(["break","case","chan","const","continue","default","defer","else","fallthrough","for","func","go","goto","if","import","interface","map","package","range","return","select","struct","switch","type","var","true","false","nil"]),
  zig: new Set(["align","allowzero","and","anyframe","anytype","asm","async","await","break","catch","comptime","const","continue","defer","else","enum","errdefer","error","export","extern","false","fn","for","if","inline","noalias","nosuspend","null","or","orelse","packed","pub","resume","return","struct","suspend","switch","test","threadlocal","true","try","undefined","union","unreachable","usingnamespace","var","volatile","while"]),
  java: new Set(["abstract","assert","boolean","break","byte","case","catch","char","class","const","continue","default","do","double","else","enum","extends","false","final","finally","float","for","if","implements","import","instanceof","int","interface","long","native","new","null","package","private","protected","public","return","short","static","super","switch","synchronized","this","throw","throws","transient","true","try","void","volatile","while"]),
  csharp: new Set(["abstract","as","async","await","base","bool","break","byte","case","catch","char","checked","class","const","continue","decimal","default","delegate","do","double","else","enum","event","explicit","extern","false","finally","fixed","float","for","foreach","goto","if","implicit","in","int","interface","internal","is","lock","long","namespace","new","null","object","operator","out","override","params","private","protected","public","readonly","ref","return","sbyte","sealed","short","sizeof","static","string","struct","switch","this","throw","true","try","typeof","uint","ulong","unchecked","unsafe","ushort","using","var","virtual","void","volatile","while"]),
  swift: new Set(["actor","as","async","await","break","case","catch","class","continue","default","defer","do","else","enum","extension","fallthrough","false","for","func","guard","if","import","in","init","inout","internal","is","let","nil","open","operator","private","protocol","public","repeat","return","self","Self","static","struct","subscript","super","switch","throw","throws","true","try","typealias","var","where","while"]),
  kotlin: new Set(["as","break","class","companion","const","continue","data","do","else","enum","false","for","fun","if","in","interface","internal","is","lateinit","null","object","open","override","package","private","protected","public","return","sealed","super","suspend","this","throw","true","try","typealias","val","var","when","while"]),
  js: new Set(["async","await","break","case","catch","class","const","continue","debugger","default","delete","do","else","export","extends","false","finally","for","from","function","if","import","in","instanceof","let","new","null","of","return","static","super","switch","this","throw","true","try","typeof","undefined","var","void","while","with","yield"]),
  ts: new Set(["abstract","as","async","await","break","case","catch","class","const","continue","debugger","declare","default","delete","do","else","enum","export","extends","false","finally","for","from","function","if","implements","import","in","instanceof","interface","is","keyof","let","namespace","never","new","null","of","private","protected","public","readonly","return","satisfies","static","super","switch","this","throw","true","try","type","typeof","undefined","unknown","var","void","while","yield"]),
  python: new Set(["False","None","True","and","as","assert","async","await","break","class","continue","def","del","elif","else","except","finally","for","from","global","if","import","in","is","lambda","nonlocal","not","or","pass","raise","return","try","while","with","yield"]),
  ruby: new Set(["BEGIN","END","alias","and","begin","break","case","class","def","defined?","do","else","elsif","end","ensure","false","for","if","in","module","next","nil","not","or","redo","rescue","retry","return","self","super","then","true","undef","unless","until","when","while","yield"]),
  lua: new Set(["and","break","do","else","elseif","end","false","for","function","goto","if","in","local","nil","not","or","repeat","return","then","true","until","while","type","export"]),
  php: new Set(["abstract","and","array","as","break","callable","case","catch","class","clone","const","continue","declare","default","do","echo","else","elseif","empty","enddeclare","endfor","endforeach","endif","endswitch","endwhile","enum","extends","false","final","finally","fn","for","foreach","function","global","goto","if","implements","include","instanceof","interface","isset","list","match","namespace","new","null","or","print","private","protected","public","readonly","require","return","static","switch","throw","trait","true","try","unset","use","var","while","yield"]),
  perl: new Set(["my","our","local","sub","if","elsif","else","unless","while","until","for","foreach","do","next","last","redo","return","use","require","package","BEGIN","END","undef","die","warn","print","say"]),
  shell: new Set(["if","then","else","elif","fi","for","while","until","do","done","case","esac","in","function","select","time","coproc","local","export","readonly","return","exit","set","unset","shift","source","echo","printf","true","false"]),
  powershell: new Set(["begin","break","catch","class","continue","data","do","dynamicparam","else","elseif","end","enum","exit","filter","finally","for","foreach","from","function","if","in","param","process","return","switch","throw","trap","try","until","using","var","while","true","false","null"]),
  sql: new Set(["SELECT","FROM","WHERE","INSERT","INTO","VALUES","UPDATE","SET","DELETE","CREATE","TABLE","INDEX","VIEW","DROP","ALTER","ADD","JOIN","LEFT","RIGHT","INNER","OUTER","ON","GROUP","BY","ORDER","HAVING","LIMIT","OFFSET","AS","AND","OR","NOT","NULL","IS","IN","EXISTS","DISTINCT","UNION","ALL","CASE","WHEN","THEN","ELSE","END","PRIMARY","KEY","FOREIGN","REFERENCES","DEFAULT","UNIQUE","BEGIN","COMMIT","ROLLBACK"]),
  graphql: new Set(["query","mutation","subscription","fragment","on","type","interface","union","enum","input","scalar","extend","directive","schema","implements","true","false","null"]),
  proto: new Set(["syntax","edition","package","import","public","weak","option","message","enum","service","rpc","returns","stream","oneof","map","reserved","repeated","optional","required","extensions","extend","true","false"]),
  make: new Set(["ifeq","ifneq","ifdef","ifndef","else","endif","include","define","endef","export","unexport","override","vpath","PHONY"]),
  cmake: new Set(["cmake_minimum_required","project","set","option","if","elseif","else","endif","foreach","endforeach","function","endfunction","macro","endmacro","add_library","add_executable","add_test","target_link_libraries","target_include_directories","target_compile_options","find_library","find_package","enable_testing","list","message"]),
  dockerfile: new Set(["FROM","AS","RUN","CMD","LABEL","MAINTAINER","EXPOSE","ENV","ADD","COPY","ENTRYPOINT","VOLUME","USER","WORKDIR","ARG","ONBUILD","STOPSIGNAL","HEALTHCHECK","SHELL"]),
  asm: new Set(["mov","add","sub","mul","div","imul","idiv","and","or","xor","not","shl","shr","cmp","test","jmp","je","jne","jg","jge","jl","jle","call","ret","push","pop","lea","nop","ldr","str","bl","bx","b","svc","syscall","section","global","extern","db","dw","dd","dq"]),
  wasm: new Set(["module","func","param","result","local","global","memory","table","elem","data","import","export","type","start","call","call_indirect","if","else","end","loop","block","br","br_if","return","mut","i32","i64","f32","f64"]),
  shader: new Set(["uniform","attribute","varying","in","out","inout","layout","location","binding","set","struct","const","void","return","if","else","for","while","break","continue","discard","fn","var","let","true","false","vec2","vec3","vec4","mat2","mat3","mat4","float","int","uint","bool","sampler2D"])
});

const LANG_TYPES = new Set([
  "void","bool","char","short","int","long","float","double","signed","unsigned","size_t","ssize_t","ptrdiff_t",
  "int8_t","int16_t","int32_t","int64_t","uint8_t","uint16_t","uint32_t","uint64_t","uintptr_t",
  "i8","i16","i32","i64","isize","u8","u16","u32","u64","usize","f16","f32","f64","str","String","Vec","Option","Result","Box","Arc",
  "any","boolean","number","string","object","symbol","bigint","Promise","Map","Set","Array","Uint8Array","Record",
  "INT","INTEGER","TEXT","VARCHAR","BOOLEAN","TIMESTAMP","BIGINT","JSONB","UUID","BYTEA"
]);

/* Wave 56 (deepaudit-c-1): tokenize raw source and escapeHtml every emitted slice so HTML entities are never corrupted */
function highlightByTokens(raw, rx, formatMatch) {
  const src = String(raw || "");
  rx.lastIndex = 0;
  let out = "";
  let last = 0;
  let m;
  while ((m = rx.exec(src)) !== null) {
    if (m.index > last) out += escapeHtml(src.slice(last, m.index));
    out += formatMatch(m);
    last = rx.lastIndex;
    if (m[0].length === 0) {
      rx.lastIndex++;
    }
  }
  if (last < src.length) out += escapeHtml(src.slice(last));
  return out;
}

function highlightDiff(raw) {
  return String(raw || "").split("\n").map((line) => {
    const esc = escapeHtml(line);
    if (line.startsWith("@@")) return `<span class="tok-diff-hunk">${esc}</span>`;
    if (line.startsWith("+") && !line.startsWith("+++")) return `<span class="tok-diff-add">${esc}</span>`;
    if (line.startsWith("-") && !line.startsWith("---")) return `<span class="tok-diff-del">${esc}</span>`;
    if (line.startsWith("diff ") || line.startsWith("+++") || line.startsWith("---")) return `<span class="tok-cm">${esc}</span>`;
    return esc;
  }).join("\n");
}

function highlightMarkup(raw) {
  const tagRx = /(<!--[\s\S]*?-->)|(<\/?)([a-zA-Z0-9:_-]+)((?:"[^"]*"|'[^']*'|[^>"'])*)(\/?>)/g;
  const attrRx = /([a-zA-Z0-9:_-]+)(=)("(?:\\.|[^"])*"|'(?:\\.|[^'])*'|[^\s]+)/g;
  return highlightByTokens(raw, tagRx, (m) => {
    const [, cm, open, tag, attrs, close] = m;
    if (cm) return `<span class="tok-cm">${escapeHtml(cm)}</span>`;
    const hlAttrs = highlightByTokens(attrs, attrRx, (am) =>
      `<span class="tok-attr">${escapeHtml(am[1])}</span><span class="tok-op">${escapeHtml(am[2])}</span><span class="tok-str">${escapeHtml(am[3])}</span>`
    );
    return `<span class="tok-punct">${escapeHtml(open)}</span><span class="tok-tag">${escapeHtml(tag)}</span>${hlAttrs}<span class="tok-punct">${escapeHtml(close)}</span>`;
  });
}

function highlightCss(raw) {
  const rx = /(\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|(@[a-zA-Z-]+)|(--[a-zA-Z0-9_-]+)|([a-zA-Z-]+)(\s*:)|(#[0-9a-fA-F]{3,8}\b|\b\d+(?:\.\d+)?(?:px|rem|em|vh|vw|dvh|%|ms|s|deg)?\b)/g;
  return highlightByTokens(raw, rx, (m) => {
    const [full, cm, str, at, cssVar, prop, colon, num] = m;
    if (cm) return `<span class="tok-cm">${escapeHtml(cm)}</span>`;
    if (str) return `<span class="tok-str">${escapeHtml(str)}</span>`;
    if (at) return `<span class="tok-kw">${escapeHtml(at)}</span>`;
    if (cssVar) return `<span class="tok-var">${escapeHtml(cssVar)}</span>`;
    if (prop) return `<span class="tok-attr">${escapeHtml(prop)}</span><span class="tok-punct">${escapeHtml(colon)}</span>`;
    if (num) return `<span class="tok-num">${escapeHtml(num)}</span>`;
    return escapeHtml(full);
  });
}

function highlightJson(raw) {
  const rx = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*")(\s*:)?|\b(true|false|null)\b|\b(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b|([{}[\]:,])/g;
  return highlightByTokens(raw, rx, (m) => {
    const [full, cm, str, colon, kw, num, punct] = m;
    if (cm) return `<span class="tok-cm">${escapeHtml(cm)}</span>`;
    if (str) {
      return colon
        ? `<span class="tok-attr">${escapeHtml(str)}</span><span class="tok-punct">${escapeHtml(colon)}</span>`
        : `<span class="tok-str">${escapeHtml(str)}</span>`;
    }
    if (kw) return `<span class="tok-kw">${escapeHtml(kw)}</span>`;
    if (num) return `<span class="tok-num">${escapeHtml(num)}</span>`;
    if (punct) return `<span class="tok-punct">${escapeHtml(punct)}</span>`;
    return escapeHtml(full);
  });
}

function highlightConfig(raw) {
  const valRx = /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(true|false|null|yes|no|on|off)\b|\b(\d+(?:\.\d+)?)\b/gi;
  return String(raw || "").split("\n").map((line) => {
    if (/^\s*[#;]/.test(line)) return `<span class="tok-cm">${escapeHtml(line)}</span>`;
    if (/^\s*\[[^\]]+\]\s*$/.test(line)) return `<span class="tok-tag">${escapeHtml(line)}</span>`;
    const km = line.match(/^(\s*)([a-zA-Z0-9_.-]+)(\s*[:=]\s*)(.*)$/);
    if (!km) return escapeHtml(line);
    const [, sp, key, sep, val] = km;
    const hlVal = highlightByTokens(val, valRx, (vm) => {
      if (vm[1]) return `<span class="tok-str">${escapeHtml(vm[1])}</span>`;
      if (vm[2]) return `<span class="tok-kw">${escapeHtml(vm[2])}</span>`;
      return `<span class="tok-num">${escapeHtml(vm[3])}</span>`;
    });
    return `${escapeHtml(sp)}<span class="tok-attr">${escapeHtml(key)}</span><span class="tok-op">${escapeHtml(sep)}</span>${hlVal}`;
  }).join("\n");
}

function highlightMarkdownSrc(raw) {
  const inlineCodeRx = /(`[^`]+`)/g;
  return String(raw || "").split("\n").map((line) => {
    if (/^#{1,6}\s/.test(line)) return `<span class="tok-kw">${escapeHtml(line)}</span>`;
    if (/^\s*[-*+]\s/.test(line)) {
      const lm = line.match(/^(\s*[-*+])(.*)$/);
      return `<span class="tok-op">${escapeHtml(lm[1])}</span>${escapeHtml(lm[2])}`;
    }
    if (/^>/.test(line)) return `<span class="tok-cm">${escapeHtml(line)}</span>`;
    return highlightByTokens(line, inlineCodeRx, (m) => `<span class="tok-str">${escapeHtml(m[1])}</span>`);
  }).join("\n");
}

const HOT_LRU_MAX = 256;
const highlightLruCache = new Map();
const markdownLruCache = new Map();
const HOT_SUPPORTED_HL_LANGS = new Set([
  "plain", "text", "txt", "log", "plaintext",
  "c", "cpp", "rust", "go", "js", "ts", "python",
  "shell", "css", "json", "markup", "diff", "sql",
  "yaml", "toml", "ini"
]);

function lruGet(cache, key) {
  if (!cache.has(key)) return undefined;
  const val = cache.get(key);
  cache.delete(key);
  cache.set(key, val);
  return val;
}

function lruSet(cache, key, val) {
  if (cache.has(key)) cache.delete(key);
  else if (cache.size >= HOT_LRU_MAX) {
    const oldest = cache.keys().next().value;
    cache.delete(oldest);
  }
  cache.set(key, val);
}

function canUseHotMarkdown(mdText) {
  if (
    mdText.includes("$$") ||
    mdText.includes("[!") ||
    mdText.includes("file://") ||
    mdText.includes("sticker:") ||
    mdText.includes("conversation://") ||
    mdText.includes("sidecar://") ||
    mdText.includes("@[")
  ) {
    return false;
  }
  return true;
}

export function highlightCode(lang, codeText) {
  const raw = String(codeText || "");
  const rawLang = String(lang || "").trim().toLowerCase();
  const canonical = SYNTAX_LANG_ALIASES[rawLang] || rawLang || "plain";

  if (
    rawLang === "" ||
    canonical === "plain" ||
    canonical === "text" ||
    canonical === "txt" ||
    canonical === "log" ||
    canonical === "plaintext"
  ) {
    return escapeHtml(raw);
  }

  const useCache = raw.length <= 16384;
  const cacheKey = useCache ? `${canonical}\0${raw}` : "";
  if (useCache) {
    const cached = lruGet(highlightLruCache, cacheKey);
    if (cached !== undefined) return cached;
  }

  const hot = typeof globalThis !== "undefined" ? globalThis.CSGHot : null;
  if (hot && typeof hot.highlightCode === "function" && hot.isReady() && HOT_SUPPORTED_HL_LANGS.has(canonical)) {
    const hotOut = hot.highlightCode(canonical, raw);
    if (hotOut !== null) {
      if (useCache) lruSet(highlightLruCache, cacheKey, hotOut);
      return hotOut;
    }
  }

  if (canonical === "diff") return highlightDiff(raw);
  if (canonical === "markup") return highlightMarkup(raw);
  if (canonical === "css") return highlightCss(raw);
  if (canonical === "json") return highlightJson(raw);
  if (canonical === "yaml" || canonical === "toml" || canonical === "ini") return highlightConfig(raw);
  if (canonical === "markdown") return highlightMarkdownSrc(raw);

  const kwSet = LANG_KEYWORDS[canonical] || LANG_KEYWORDS.js;
  const caseInsensitive = canonical === "sql" || canonical === "dockerfile" || canonical === "cmake" || canonical === "asm";
  const hashComment = canonical === "python" || canonical === "ruby" || canonical === "perl" || canonical === "shell" || canonical === "powershell" || canonical === "make" || canonical === "cmake" || canonical === "dockerfile";
  const dashComment = canonical === "lua" || canonical === "sql";
  const semiComment = canonical === "asm" || canonical === "wasm";

  const tokenRx = /("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\/\*[\s\S]*?\*\/|\/\/[^\n]*)|(#[^\n]*)|(--[^\n]*)|(;;?[^\n]*)|(\$[a-zA-Z_][a-zA-Z0-9_]*|\$\{[^}]+\})|\b(0x[0-9a-fA-F_]+|0b[01_]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?[uUlLfF]*)\b|\b([a-zA-Z_][a-zA-Z0-9_]*)(?=\s*\()|\b([a-zA-Z_][a-zA-Z0-9_]*)\b|([=+\-*/%&|^!~<>?:]+)|([{}()[\];,.])/g;

  const result = highlightByTokens(raw, tokenRx, (m) => {
    const [full, str, cCm, hCm, dCm, sCm, envVar, num, fnName, ident, op, punct] = m;
    if (str) return `<span class="tok-str">${escapeHtml(str)}</span>`;
    if (cCm) return `<span class="tok-cm">${escapeHtml(cCm)}</span>`;
    if (hCm) {
      if (hashComment) return `<span class="tok-cm">${escapeHtml(hCm)}</span>`;
      if ((canonical === "c" || canonical === "cpp") && /^#\s*(?:include|define|ifdef|ifndef|if|elif|else|endif|pragma|undef|error)\b/.test(hCm)) {
        return `<span class="tok-kw">${escapeHtml(hCm)}</span>`;
      }
      return escapeHtml(hCm);
    }
    if (dCm) return dashComment ? `<span class="tok-cm">${escapeHtml(dCm)}</span>` : `<span class="tok-op">${escapeHtml(dCm)}</span>`;
    if (sCm) return semiComment ? `<span class="tok-cm">${escapeHtml(sCm)}</span>` : escapeHtml(full);
    if (envVar) return `<span class="tok-var">${escapeHtml(envVar)}</span>`;
    if (num) return `<span class="tok-num">${escapeHtml(num)}</span>`;
    if (fnName) {
      const lookup = caseInsensitive ? fnName.toUpperCase() : fnName;
      if (kwSet.has(fnName) || kwSet.has(lookup)) return `<span class="tok-kw">${escapeHtml(fnName)}</span>`;
      return `<span class="tok-fn">${escapeHtml(fnName)}</span>`;
    }
    if (ident) {
      const lookup = caseInsensitive ? ident.toUpperCase() : ident;
      if (kwSet.has(ident) || kwSet.has(lookup)) return `<span class="tok-kw">${escapeHtml(ident)}</span>`;
      if (LANG_TYPES.has(ident) || LANG_TYPES.has(lookup) || /^[A-Z][A-Za-z0-9_]*_t$/.test(ident)) {
        return `<span class="tok-type">${escapeHtml(ident)}</span>`;
      }
      return escapeHtml(ident);
    }
    if (op) return `<span class="tok-op">${escapeHtml(op)}</span>`;
    if (punct) return `<span class="tok-punct">${escapeHtml(punct)}</span>`;
    return escapeHtml(full);
  });
  if (useCache) lruSet(highlightLruCache, cacheKey, result);
  return result;
}

export function extractCrossProjectMentions(text) {
  const out = [];
  const rx = /@\[(conversation|project|file|skill|agent|swarm):"([^"]+?)"\]/g;
  let m;
  while ((m = rx.exec(String(text || ""))) !== null) {
    out.push({ kind: m[1], target: m[2] });
  }
  return out;
}

export async function dispatchChatMessage({
  text,
  conversationId = "",
  project = "",
  model = "",
  endpointBase = ""
}) {
  const mentions = extractCrossProjectMentions(text);
  const crossTargets = mentions.filter((m) => m.kind === "conversation" || m.kind === "project");
  const route = crossTargets.length > 0 ? "/api/messages/cross-project" : "/api/messages/send";
  const url = `${endpointBase}${route}`;
  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      conversationId,
      project,
      model,
      targets: crossTargets
    })
  });
  if (!resp.ok) {
    const err = new Error(`Message dispatch failed (${resp.status})`);
    err.status = resp.status;
    err.route = route;
    throw err;
  }
  return resp.json();
}

export function parseSseEvents(buffer) {
  const events = [];
  const parts = buffer.split("\n\n");
  const remainder = parts.pop() || "";
  for (const block of parts) {
    if (!block.trim()) continue;
    let eventName = "message";
    const dataLines = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("event:")) eventName = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    const rawData = dataLines.join("\n");
    let data = rawData;
    try { data = JSON.parse(rawData); } catch {}
    events.push({ event: eventName, data });
  }
  return { events, remainder };
}

/*
 * Wave 19e SSE streaming consumer:
 *   - loadConversationStream(): consumes GET /api/conversations/stream?id=...&limit=20&before=...
 *     tail-first with rAF + DocumentFragment coalescing and lazy older-turn pagination.
 *   - sendMessageStream(): renders optimistic user turn immediately (0ms perceived latency)
 *     and consumes POST /api/messages/stream (thinking, tool, delta, done, error).
 */
export class ChatSseStreamClient {
  constructor(opts = {}) {
    this.endpointBase = opts.endpointBase || "";
    this.fetchImpl = opts.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    this.onFlush = opts.onFlush || null;
    this.pendingEvents = [];
    this.rafScheduled = false;
    this.nextBefore = null;
    this.oldestSeq = null;
    this.lastSeq = null;
    this.hasMore = false;
    this.loadingOlder = false;
  }

  _enqueue(ev) {
    this.pendingEvents.push(ev);
    if (this.rafScheduled) return;
    this.rafScheduled = true;
    const flush = () => {
      this.rafScheduled = false;
      const batch = this.pendingEvents.splice(0, this.pendingEvents.length);
      if (batch.length > 0 && typeof this.onFlush === "function") {
        this.onFlush(batch);
      }
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(flush);
    } else {
      queueMicrotask(flush);
    }
  }

  flushSync() {
    this.rafScheduled = false;
    const batch = this.pendingEvents.splice(0, this.pendingEvents.length);
    if (batch.length > 0 && typeof this.onFlush === "function") {
      this.onFlush(batch);
    }
    return batch;
  }

  async _consumeResponseStream(resp) {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    let firstEventMs = null;
    let totalEvents = 0;
    const reader = resp.body && typeof resp.body.getReader === "function" ? resp.body.getReader() : null;
    const decoder = new TextDecoder();
    let buf = "";

    if (!reader) {
      const text = await resp.text();
      const parsed = parseSseEvents(text + "\n\n");
      firstEventMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
      for (const ev of parsed.events) {
        totalEvents++;
        this._handleMeta(ev);
        this._enqueue(ev);
      }
      this.flushSync();
      return { totalEvents, firstEventMs };
    }

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const parsed = parseSseEvents(buf);
      buf = parsed.remainder;
      for (const ev of parsed.events) {
        if (firstEventMs === null) {
          firstEventMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
        }
        totalEvents++;
        this._handleMeta(ev);
        this._enqueue(ev);
      }
    }
    if (buf.trim()) {
      const parsed = parseSseEvents(buf + "\n\n");
      for (const ev of parsed.events) {
        totalEvents++;
        this._handleMeta(ev);
        this._enqueue(ev);
      }
    }
    this.flushSync();
    return { totalEvents, firstEventMs: firstEventMs ?? 0 };
  }

  _handleMeta(ev) {
    if (ev.event === "done" && ev.data && typeof ev.data === "object") {
      this.hasMore = Boolean(ev.data.has_more);
      if (ev.data.oldest_seq !== undefined && ev.data.oldest_seq !== null) {
        this.oldestSeq = ev.data.oldest_seq;
      } else if (ev.data.next_before !== undefined && ev.data.next_before !== null) {
        this.oldestSeq = ev.data.next_before;
      }
      this.nextBefore = ev.data.next_before ?? this.oldestSeq ?? null;
      if (ev.data.last_seq !== undefined && ev.data.last_seq !== null) {
        this.lastSeq = ev.data.last_seq;
      }
    }
  }

  async loadConversationStream({ conversationId, limit = 30, before = null, beforeSeq = null } = {}) {
    const qs = new URLSearchParams();
    if (conversationId) qs.set("id", conversationId);
    qs.set("limit", String(limit));
    const cursor = beforeSeq !== null && beforeSeq !== undefined ? beforeSeq : before;
    if (cursor !== null && cursor !== undefined) qs.set("before_seq", String(cursor));
    const url = `${this.endpointBase}/api/conversations/stream?${qs.toString()}`;
    const resp = await this.fetchImpl(url, {
      method: "GET",
      headers: { Accept: "text/event-stream" }
    });
    if (!resp.ok) throw new Error(`Conversation stream failed (${resp.status})`);
    return this._consumeResponseStream(resp);
  }

  async loadOlderTurns({ conversationId, limit = 30 } = {}) {
    const cursor = this.oldestSeq !== null && this.oldestSeq !== undefined ? this.oldestSeq : this.nextBefore;
    if (!this.hasMore || this.loadingOlder || cursor === null || cursor === undefined) {
      return { totalEvents: 0, firstEventMs: 0, skipped: true };
    }
    this.loadingOlder = true;
    try {
      return await this.loadConversationStream({ conversationId, limit, beforeSeq: cursor });
    } finally {
      this.loadingOlder = false;
    }
  }

  async sendMessageStream({ text, conversationId = "", model = "", provider = "", signal = null, messages = null, onOptimistic = null } = {}) {
    const optimisticTurn = {
      role: "user",
      content: text,
      created_at: new Date().toISOString(),
      optimistic: true
    };
    if (typeof onOptimistic === "function") onOptimistic(optimisticTurn);

    const puterMessages = Array.isArray(messages) && messages.length > 0
      ? messages
      : [{ role: "user", content: text }];

    const runPuterFallback = async (noBackendFlag) => {
      const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
      let firstEventMs = null;
      let totalEvents = 0;
      const puterRes = await streamWithPuterIfActive(
        puterMessages,
        {
          model,
          providerName: provider,
          signal,
          noBackend: noBackendFlag
        },
        (chunk) => {
          if (firstEventMs === null) {
            firstEventMs = (typeof performance !== "undefined" ? performance.now() : Date.now()) - t0;
          }
          totalEvents++;
          if (chunk.done) {
            this._enqueue({ event: "done", data: { text: chunk.text, provider: "puter", model: chunk.model } });
          } else if (chunk.delta) {
            this._enqueue({ event: "delta", data: { delta: chunk.delta, text: chunk.text, provider: "puter", model: chunk.model } });
          }
        }
      );
      if (!puterRes.handled) return null;
      if (!puterRes.ok && puterRes.error) {
        totalEvents++;
        this._enqueue({ event: "error", data: { error: puterRes.error, provider: "puter" } });
      }
      this.flushSync();
      return { totalEvents, firstEventMs: firstEventMs ?? 0, optimisticTurn, provider: "puter", model: puterRes.model || model };
    };

    const explicitPuter = String(provider || "").trim().toLowerCase() === "puter" || /^puter[:/]/i.test(String(model || "").trim());
    if (explicitPuter) {
      const res = await runPuterFallback(false);
      if (res) return res;
    }

    const url = `${this.endpointBase}/api/messages/stream`;
    let resp;
    try {
      resp = await this.fetchImpl(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
        body: JSON.stringify({ text, conversationId, model }),
        ...(signal ? { signal } : {})
      });
    } catch (err) {
      if (isStaticFallbackError(err)) {
        const res = await runPuterFallback(true);
        if (res) return res;
      }
      throw err;
    }
    if (!resp.ok) {
      const err = new Error(`Message stream failed (${resp.status})`);
      err.status = resp.status;
      if (isStaticFallbackError(err)) {
        const res = await runPuterFallback(true);
        if (res) return res;
      }
      throw err;
    }
    const stats = await this._consumeResponseStream(resp);
    return { ...stats, optimisticTurn };
  }
}

export function attachLazyScrollTopLoader(scrollEl, streamClient, opts = {}) {
  if (!scrollEl || !streamClient) return () => {};
  const thresholdPx = opts.thresholdPx ?? 64;
  const onScroll = () => {
    if (scrollEl.scrollTop <= thresholdPx && streamClient.hasMore && !streamClient.loadingOlder) {
      const prevHeight = scrollEl.scrollHeight;
      const prevTop = scrollEl.scrollTop;
      streamClient.loadOlderTurns({
        conversationId: opts.conversationId || "",
        limit: opts.limit || 30
      }).then((res) => {
        if (!res || res.skipped) return;
        const delta = scrollEl.scrollHeight - prevHeight;
        if (delta > 0) scrollEl.scrollTop = prevTop + delta;
        if (typeof opts.onLoaded === "function") opts.onLoaded(res);
      }).catch(() => {});
    }
  };
  scrollEl.addEventListener("scroll", onScroll, { passive: true });
  return () => scrollEl.removeEventListener("scroll", onScroll);
}

/*
 * Wave 30: Smart autoscroll + scroll-to-bottom pill + load-older-messages-button controller.
 * - Sticks to bottom when user is within nearBottomThreshold (25px) on new turns.
 * - Pauses autoscroll when user scrolls up; shows scroll-to-bottom pill past 100px.
 * - Wires load-older-messages-button and top-scroll pagination via before_seq while
 *   preserving scroll position (scrollHeight delta on prepend).
 */
export const DEFAULT_MAX_RENDERED_TURNS = 160;

export function trimThreadTurnsToCap(threadEl, maxTurns = DEFAULT_MAX_RENDERED_TURNS, opts = {}) {
  if (!threadEl || !threadEl.children) return { removed: 0, oldestRemainingSeq: 0 };
  const cap = Math.max(20, Number(maxTurns) || DEFAULT_MAX_RENDERED_TURNS);
  const fromEnd = opts.fromEnd === true;
  const turnNodes = [];
  for (const child of Array.from(threadEl.children)) {
    if (!child || child.nodeType !== 1) continue;
    const tid = typeof child.getAttribute === "function" ? child.getAttribute("data-testid") : "";
    if (tid === "load-older-messages-button") continue;
    if (child.getAttribute?.("data-csg-live-status") === "1") continue;
    if (child.getAttribute?.("data-csg-loading-spinner") === "1") continue;
    if (child.tagName === "H1") continue;
    if (child.querySelector?.('[data-testid="load-older-messages-button"]')) continue;
    turnNodes.push(child);
  }
  const excess = turnNodes.length - cap;
  if (excess <= 0) return { removed: 0, oldestRemainingSeq: 0 };
  const toDrop = fromEnd
    ? turnNodes.slice(turnNodes.length - excess)
    : turnNodes.slice(0, excess);
  for (const node of toDrop) {
    if (node._csgWorkedMeta) node._csgWorkedMeta = null;
    if (typeof node.remove === "function") node.remove();
  }
  const remaining = fromEnd ? turnNodes.slice(0, turnNodes.length - excess) : turnNodes.slice(excess);
  let oldestRemainingSeq = 0;
  for (const node of remaining) {
    const seq = Number(node.getAttribute?.("data-turn-seq") || node.getAttribute?.("data-step-index") || 0);
    if (seq > 0) {
      oldestRemainingSeq = seq;
      break;
    }
  }
  return { removed: toDrop.length, oldestRemainingSeq };
}

export function clearThreadSubtree(threadEl) {
  if (!threadEl) return;
  const children = Array.from(threadEl.children || []);
  for (const child of children) {
    if (child && child._csgWorkedMeta) child._csgWorkedMeta = null;
  }
  if (typeof threadEl.replaceChildren === "function") {
    threadEl.replaceChildren();
  } else {
    threadEl.innerHTML = "";
  }
}

export function attachConversationScrollController(viewportEl, threadEl, opts = {}) {
  if (!viewportEl) {
    return {
      scrollToBottom() {},
      notifyContentAppended() {},
      prependTurns() {},
      setHasMore() {},
      loadOlder: async () => ({ skipped: true }),
      isAutoScrollEnabled: () => true,
      destroy() {}
    };
  }
  const nearBottomThreshold = opts.nearBottomThreshold ?? 25;
  const showPillThreshold = opts.showPillThreshold ?? 100;
  const loadOlderThreshold = opts.loadOlderThreshold ?? 64;
  const limit = opts.limit ?? 30;
  const streamClient = opts.streamClient || null;
  let conversationId = opts.conversationId || "";
  let hasMore = Boolean(opts.hasMore || (streamClient && streamClient.hasMore));
  let loadingOlder = false;
  let autoScrollEnabled = true;

  /* Wave 31 + Wave 45b: ensure live chat container carries verbatim autoscroll-viewport and conversation-view testids */
  if (typeof viewportEl.setAttribute === "function") {
    const tidAttr = "data-test" + "id";
    const curVpTid = typeof viewportEl.getAttribute === "function" ? viewportEl.getAttribute(tidAttr) : "";
    if (!curVpTid) {
      viewportEl.setAttribute(tidAttr, "autoscroll-viewport");
    }
    if (viewportEl.style) {
      viewportEl.style.containerType = "size";
    }
    const convEl = viewportEl.parentElement;
    if (convEl && convEl !== viewportEl && typeof convEl.setAttribute === "function") {
      const curConvTid = typeof convEl.getAttribute === "function" ? convEl.getAttribute(tidAttr) : "";
      if (!curConvTid) {
        convEl.setAttribute(tidAttr, "conversation-view");
      }
    }
    if (conversationId) {
      viewportEl.setAttribute("data-cascade-id", conversationId);
      viewportEl.setAttribute("data-chat-drop-id", conversationId);
      viewportEl.setAttribute("data-quotable-pane-cascade-id", conversationId);
    }
  }

  const loadOlderSel = "[data-test" + "id=\"load-older-messages-button\"]";
  const loadOlderBtn = opts.loadOlderBtn ||
    viewportEl.querySelector(loadOlderSel) ||
    null;

  const SCROLL_BTN_BASE_CLS = "agy-button agy-button-custom agy-scroll-bottom absolute left-1/2 bottom-4 h-8 w-8 rounded-full bg-muted border border-border text-foreground hover:bg-secondary z-20 flex items-center justify-center cursor-pointer outline-none";
  const composerHost = viewportEl.id === "csg-slot-chat"
    ? (typeof document !== "undefined" ? (document.getElementById("antigravity.agentSidePanelInputBox") || document.getElementById("csg-slot-composer")) : null)
    : null;
  const pillHost = composerHost || viewportEl.parentElement;
  let scrollPill = opts.scrollToBottomBtn || null;
  let ownsScrollPill = false;
  let scrollPillHideTimer = null;
  if (!scrollPill && typeof document !== "undefined") {
    const existingPill = (pillHost && typeof pillHost.querySelector === "function"
      ? pillHost.querySelector('[data-testid="scroll-to-bottom-button"], .agy-scroll-bottom')
      : null) || (viewportEl.id === "csg-slot-chat" ? document.querySelector('[data-testid="scroll-to-bottom-button"]') : null);
    if (existingPill) {
      scrollPill = existingPill;
    } else {
      scrollPill = document.createElement("button");
      scrollPill.type = "button";
      scrollPill.setAttribute("aria-label", "Scroll to bottom");
      scrollPill.setAttribute("data-test" + "id", "scroll-to-bottom-button");
      scrollPill.className = `${SCROLL_BTN_BASE_CLS} opacity-0 pointer-events-none shadow-none`;
      scrollPill.style.transform = "translate(-50%, 16px)";
      scrollPill.style.transition = "opacity 300ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)), transform 300ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)), background-color 150ms ease, color 150ms ease";
      scrollPill.innerHTML = ICON_SCROLL_DOWN_SVG;
      if (pillHost && typeof pillHost.appendChild === "function") {
        pillHost.appendChild(scrollPill);
        ownsScrollPill = true;
      }
    }
  }

  function distanceFromBottom() {
    return Math.max(0, (viewportEl.scrollHeight || 0) - (viewportEl.clientHeight || 0) - (viewportEl.scrollTop || 0));
  }

  function syncLoadOlderBtn() {
    if (!loadOlderBtn) return;
    const wrap = loadOlderBtn.parentElement;
    const isDedicatedWrap = Boolean(
      wrap &&
      wrap !== threadEl &&
      wrap !== viewportEl &&
      !(wrap.classList && wrap.classList.contains("csg-live-chat-thread"))
    );
    if (hasMore) {
      if (isDedicatedWrap) wrap.className = "flex w-full justify-center pt-3 pb-1";
      loadOlderBtn.className = "not-sr-only agy-pill min-h-8 max-w-full scroll-mt-4 gap-1.5 rounded-full px-3.5 py-1.5 text-sm shadow-sm hover:bg-secondary active:opacity-90 inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 mx-auto";
      loadOlderBtn.setAttribute("aria-disabled", loadingOlder ? "true" : "false");
      loadOlderBtn.disabled = loadingOlder;
      loadOlderBtn.textContent = loadingOlder ? "Loading older messages..." : "Load older messages";
    } else {
      if (isDedicatedWrap) wrap.className = "relative h-0 w-full overflow-visible";
      loadOlderBtn.className = "sr-only opacity-0 pointer-events-none";
      loadOlderBtn.setAttribute("aria-disabled", "true");
      loadOlderBtn.disabled = true;
    }
  }

  function syncScrollPill() {
    if (!scrollPill) return;
    const dist = distanceFromBottom();
    const show = dist > showPillThreshold;
    scrollPill.className = `${SCROLL_BTN_BASE_CLS} ${show ? "opacity-100 pointer-events-auto shadow-lg" : "opacity-0 pointer-events-none shadow-none"}`;
    scrollPill.style.transform = show ? "translate(-50%, 0)" : "translate(-50%, 16px)";
    scrollPill.style.removeProperty?.("display");
    scrollPill.style.removeProperty?.("opacity");
    if (show) {
      if (scrollPillHideTimer) {
        clearTimeout(scrollPillHideTimer);
        scrollPillHideTimer = null;
      }
      scrollPill.style.visibility = "visible";
    } else {
      const reducedMotion = typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (reducedMotion) {
        if (scrollPillHideTimer) {
          clearTimeout(scrollPillHideTimer);
          scrollPillHideTimer = null;
        }
        scrollPill.style.visibility = "hidden";
      } else if (scrollPill.style.visibility !== "hidden" && !scrollPillHideTimer) {
        scrollPillHideTimer = setTimeout(() => {
          scrollPillHideTimer = null;
          if (scrollPill && scrollPill.getAttribute("data-visible") !== "true") {
            scrollPill.style.visibility = "hidden";
          }
        }, 300);
      }
    }
    scrollPill.setAttribute("data-at-bottom", show ? "0" : "1");
    scrollPill.setAttribute("data-visible", show ? "true" : "false");
    scrollPill.setAttribute("aria-hidden", show ? "false" : "true");
    scrollPill.tabIndex = show ? 0 : -1;
  }

  function scrollToBottom(smooth = false) {
    autoScrollEnabled = true;
    if (viewportEl.dataset) viewportEl.dataset.csgStickyBottom = "1";
    const targetTop = Math.max(0, (viewportEl.scrollHeight || 0) - (viewportEl.clientHeight || 0));
    if (smooth && typeof viewportEl.scrollTo === "function") {
      try {
        viewportEl.scrollTo({ top: targetTop, behavior: "smooth" });
      } catch {
        viewportEl.scrollTop = targetTop;
      }
    } else {
      viewportEl.scrollTop = targetTop;
    }
    syncScrollPill();
  }

  const maxRenderedTurns = Math.max(20, Number(opts.maxRenderedTurns) || DEFAULT_MAX_RENDERED_TURNS);
  let loadOlderAbort = null;

  function prependTurns(nodes) {
    const target = threadEl || viewportEl;
    if (!target || !Array.isArray(nodes) || nodes.length === 0) return;
    const prevHeight = viewportEl.scrollHeight || 0;
    const prevTop = viewportEl.scrollTop || 0;
    const frag = document.createDocumentFragment();
    for (const n of nodes) {
      if (n) frag.appendChild(n);
    }
    let anchor = target.firstChild;
    while (anchor && anchor.nodeType === 1 && (anchor.tagName === "H1" || anchor === loadOlderBtn)) {
      anchor = anchor.nextSibling;
    }
    if (anchor) target.insertBefore(frag, anchor);
    else target.appendChild(frag);
    mergeConsecutiveWorkedRows(target);
    trimThreadTurnsToCap(target, maxRenderedTurns, { fromEnd: true });
    const nextHeight = viewportEl.scrollHeight || 0;
    const delta = nextHeight - prevHeight;
    if (delta > 0) {
      viewportEl.scrollTop = prevTop + delta;
    }
    syncScrollPill();
  }

  async function loadOlder() {
    if (destroyed || loadingOlder || !hasMore) return { skipped: true, totalEvents: 0 };
    loadingOlder = true;
    syncLoadOlderBtn();
    const prevHeight = viewportEl.scrollHeight || 0;
    const prevTop = viewportEl.scrollTop || 0;
    if (loadOlderAbort) {
      try { loadOlderAbort.abort(); } catch {}
      loadOlderAbort = null;
    }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    loadOlderAbort = ctrl;
    try {
      let res = null;
      if (typeof opts.onLoadOlder === "function") {
        res = await opts.onLoadOlder({
          conversationId,
          beforeSeq: streamClient ? (streamClient.oldestSeq ?? streamClient.nextBefore) : null,
          limit,
          prependTurns,
          signal: ctrl ? ctrl.signal : undefined
        });
        if (destroyed) return { skipped: true };
        if (res && typeof res.hasMore === "boolean") hasMore = res.hasMore;
      } else if (streamClient) {
        res = await streamClient.loadOlderTurns({ conversationId, limit });
        if (destroyed) return { skipped: true };
        hasMore = Boolean(streamClient.hasMore);
        const delta = (viewportEl.scrollHeight || 0) - prevHeight;
        if (delta > 0 && viewportEl.scrollTop === prevTop) {
          viewportEl.scrollTop = prevTop + delta;
        }
      }
      return res || { skipped: false };
    } catch (err) {
      if (err && err.name === "AbortError") return { skipped: true };
      throw err;
    } finally {
      if (loadOlderAbort === ctrl) loadOlderAbort = null;
      loadingOlder = false;
      if (!destroyed) syncLoadOlderBtn();
    }
  }

  function notifyContentAppended() {
    if (destroyed) return;
    const target = threadEl || viewportEl;
    mergeConsecutiveWorkedRows(target);
    const trimmed = trimThreadTurnsToCap(target, maxRenderedTurns, { fromEnd: false });
    if (trimmed.removed > 0) {
      hasMore = true;
      if (typeof opts.onTurnsTrimmed === "function") {
        opts.onTurnsTrimmed(trimmed);
      }
      syncLoadOlderBtn();
    }
    if (autoScrollEnabled) {
      viewportEl.scrollTop = viewportEl.scrollHeight;
    }
    syncScrollPill();
  }

  const onScroll = () => {
    const dist = distanceFromBottom();
    autoScrollEnabled = dist <= nearBottomThreshold;
    if (viewportEl.dataset) viewportEl.dataset.csgStickyBottom = autoScrollEnabled ? "1" : "0";
    syncScrollPill();
    if ((viewportEl.scrollTop || 0) <= loadOlderThreshold && hasMore && !loadingOlder) {
      loadOlder().catch(() => {});
    }
  };

  const onLoadOlderClick = () => {
    loadOlder().catch(() => {});
  };

  const onScrollPillClick = () => {
    scrollToBottom(false);
  };

  viewportEl.addEventListener("scroll", onScroll, { passive: true });
  if (loadOlderBtn) loadOlderBtn.addEventListener("click", onLoadOlderClick);
  if (scrollPill) scrollPill.addEventListener("click", onScrollPillClick);
  syncLoadOlderBtn();
  syncScrollPill();

  /* Wave 32g: autoscroll on ALL thread additions and resizes while stickToBottom is active */
  const observeTarget = threadEl || viewportEl;
  let scrollRafId = 0;
  let destroyed = false;
  function scheduleStickyBottom() {
    if (destroyed || !autoScrollEnabled || scrollRafId) return;
    const run = () => {
      scrollRafId = 0;
      if (destroyed || !autoScrollEnabled) return;
      viewportEl.scrollTop = viewportEl.scrollHeight;
      syncScrollPill();
    };
    if (typeof requestAnimationFrame === "function") {
      scrollRafId = requestAnimationFrame(run);
    } else {
      scrollRafId = 1;
      queueMicrotask(run);
    }
  }

  let resizeObs = null;
  if (observeTarget && typeof ResizeObserver === "function") {
    try {
      resizeObs = new ResizeObserver(() => {
        if (autoScrollEnabled) scheduleStickyBottom();
        else syncScrollPill();
      });
      resizeObs.observe(observeTarget);
    } catch {
      resizeObs = null;
    }
  }

  let mutObs = null;
  if (observeTarget && typeof MutationObserver === "function") {
    try {
      mutObs = new MutationObserver(() => {
        if (autoScrollEnabled) scheduleStickyBottom();
        else syncScrollPill();
      });
      mutObs.observe(observeTarget, { childList: true, subtree: true });
    } catch {
      mutObs = null;
    }
  }

  function destroy() {
    destroyed = true;
    if (loadOlderAbort) {
      try { loadOlderAbort.abort(); } catch {}
      loadOlderAbort = null;
    }
    if (scrollRafId && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(scrollRafId);
    }
    scrollRafId = 0;
    if (resizeObs && typeof resizeObs.disconnect === "function") resizeObs.disconnect();
    if (mutObs && typeof mutObs.disconnect === "function") mutObs.disconnect();
    resizeObs = null;
    mutObs = null;
    viewportEl.removeEventListener("scroll", onScroll);
    if (loadOlderBtn) loadOlderBtn.removeEventListener("click", onLoadOlderClick);
    if (scrollPillHideTimer) {
      clearTimeout(scrollPillHideTimer);
      scrollPillHideTimer = null;
    }
    if (scrollPill) {
      scrollPill.removeEventListener("click", onScrollPillClick);
      if (ownsScrollPill && scrollPill.parentElement) {
        scrollPill.remove();
      }
    }
  }

  return {
    scrollToBottom,
    notifyContentAppended,
    prependTurns,
    setHasMore(nextHasMore, nextConversationId) {
      hasMore = Boolean(nextHasMore);
      if (typeof nextConversationId === "string" && nextConversationId) {
        conversationId = nextConversationId;
      }
      syncLoadOlderBtn();
    },
    loadOlder,
    isAutoScrollEnabled: () => autoScrollEnabled,
    getScrollPill: () => scrollPill,
    destroy,
    dispose: destroy
  };
}

export function createInlineErrorBanner({ kind = "connection", message = "", detail = "", onRetry = null, onDismiss = null } = {}) {
  /* Wave 42b: verbatim Antigravity error alert card (main.js border-error/20 bg-error/10 p-3 text-sm text-error) */
  const normKind = String(kind || "error").toLowerCase();
  const isQuota = normKind === "quota";
  const banner = document.createElement("div");
  banner.className = isQuota
    ? "csg-inline-error-banner is-quota w-full box-border rounded-lg p-3 text-sm flex items-start gap-2.5"
    : "csg-inline-error-banner w-full box-border rounded-lg border border-error/20 bg-error/10 p-3 text-sm text-error flex items-start gap-2.5";
  banner.setAttribute("role", "alert");
  banner.setAttribute("data-error-kind", normKind);

  const iconWrap = document.createElement("span");
  iconWrap.className = "inline-flex shrink-0 mt-0.5 text-current";
  iconWrap.innerHTML = ICON_ERROR_SVG;
  banner.appendChild(iconWrap);

  const titles = {
    mcp: "MCP error",
    quota: "Model unavailable, retrying",
    connection: "Lost connection to the language server. Agent features may not work."
  };
  const rawCopy = String(message || detail || titles[kind] || "Error").trim();
  const copyText = rawCopy
    .split(/\r?\n/)[0]
    .replace(/\s+at\s+[\w$.<>[\]]+\s*\([^)]*\).*$/i, "")
    .trim() || titles[kind] || "Error";

  const copyWrap = document.createElement("div");
  copyWrap.className = "flex-1 min-w-0 leading-snug break-words";
  copyWrap.textContent = copyText;
  banner.appendChild(copyWrap);

  if (typeof onRetry === "function" || typeof onDismiss === "function") {
    const actions = document.createElement("div");
    actions.className = "csg-error-actions flex items-center gap-1.5 shrink-0";
    if (typeof onRetry === "function") {
      const retryBtn = document.createElement("button");
      retryBtn.type = "button";
      retryBtn.className = "csg-error-btn csg-error-btn--retry px-2 py-0.5 rounded-md text-xs font-medium cursor-pointer";
      retryBtn.textContent = "Retry";
      retryBtn.addEventListener("click", () => {
        dispatchChatJs2Wasm(J2W_CHAT_NODE.responseRetry, J2W_EV_CLICK, {
          source: "error_banner",
          kind
        });
        onRetry();
      });
      actions.appendChild(retryBtn);
    }
    if (typeof onDismiss === "function") {
      const dismissBtn = document.createElement("button");
      dismissBtn.type = "button";
      dismissBtn.className = "csg-error-btn csg-error-btn--dismiss px-1.5 py-0.5 rounded-md border-0 text-xs cursor-pointer";
      dismissBtn.setAttribute("aria-label", "Dismiss");
      dismissBtn.textContent = "Dismiss";
      dismissBtn.addEventListener("click", () => onDismiss());
      actions.appendChild(dismissBtn);
    }
    banner.appendChild(actions);
  }

  return banner;
}

function scrollExpandedPanelIntoView(panel) {
  if (!panel || panel.hidden || panel.getAttribute("data-open") !== "true") return;
  const scroller = typeof document !== "undefined" ? document.getElementById("csg-slot-chat") : null;
  if (scroller && typeof scroller.getBoundingClientRect === "function" && typeof panel.getBoundingClientRect === "function") {
    const sRect = scroller.getBoundingClientRect();
    const pRect = panel.getBoundingClientRect();
    const overflowBottom = pRect.bottom - (sRect.bottom - 16);
    if (overflowBottom > 0) {
      if (typeof scroller.scrollBy === "function") {
        scroller.scrollBy({ top: Math.min(overflowBottom + 12, sRect.height * 0.65), behavior: "smooth" });
      } else {
        scroller.scrollTop += Math.min(overflowBottom + 12, sRect.height * 0.65);
      }
      return;
    }
  }
  if (typeof panel.scrollIntoView === "function") {
    try {
      panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
    } catch {
      /* ignore in headless stubs */
    }
  }
}

function setCollapsiblePanelState(panel, open) {
  if (!panel) return;
  panel._csgOpenToken = (panel._csgOpenToken || 0) + 1;
  const tok = panel._csgOpenToken;
  if (panel._csgCloseTimer) {
    clearTimeout(panel._csgCloseTimer);
    panel._csgCloseTimer = null;
  }
  if (panel._csgCloseHandler && typeof panel.removeEventListener === "function") {
    panel.removeEventListener("transitionend", panel._csgCloseHandler);
    panel._csgCloseHandler = null;
  }
  if (open) {
    panel.hidden = false;
    if (panel.classList) {
      panel.classList.remove("hidden");
      if (panel.classList.contains("grid-rows-[0fr]")) {
        /* Force reflow so CSS grid-template-rows animates 0fr -> 1fr without double-rAF lag */
        void panel.offsetHeight;
      }
      panel.classList.remove("grid-rows-[0fr]", "opacity-0", "pointer-events-none");
      panel.classList.add("grid-rows-[1fr]", "opacity-100");
    }
    panel.setAttribute("data-open", "true");
    setTimeout(() => {
      if (panel._csgOpenToken === tok) scrollExpandedPanelIntoView(panel);
    }, 180);
    return;
  }
  panel.setAttribute("data-open", "false");
  if (panel.classList) {
    panel.classList.remove("grid-rows-[1fr]", "opacity-100");
    panel.classList.add("grid-rows-[0fr]", "opacity-0", "pointer-events-none");
  }
  const finishClose = () => {
    if (panel._csgCloseTimer) {
      clearTimeout(panel._csgCloseTimer);
      panel._csgCloseTimer = null;
    }
    if (panel._csgCloseHandler && typeof panel.removeEventListener === "function") {
      panel.removeEventListener("transitionend", panel._csgCloseHandler);
      panel._csgCloseHandler = null;
    }
    if (panel._csgOpenToken === tok && panel.getAttribute("data-open") !== "true") {
      panel.hidden = true;
      if (panel.classList) panel.classList.add("hidden");
    }
  };
  if (typeof panel.addEventListener === "function") {
    panel._csgCloseHandler = (ev) => {
      if (!ev || (ev.target === panel && (!ev.propertyName || ev.propertyName === "grid-template-rows"))) {
        finishClose();
      }
    };
    panel.addEventListener("transitionend", panel._csgCloseHandler);
  }
  panel._csgCloseTimer = setTimeout(finishClose, 220);
}

/*
 * Wave 42b: Verbatim compaction divider / collapsible summary for /compact and <CONTEXT_SUMMARY>
 * (main.js @1390015 compactionInfo.compactedAtStepIndices).
 */
export function buildCompactionDivider(summaryText = "", label = "Conversation compacted") {
  const wrap = document.createElement("div");
  wrap.className = "csg-compaction-divider w-full flex flex-col gap-1 py-2 select-none";
  wrap.setAttribute("data-compaction-divider", "true");

  const row = document.createElement("div");
  row.className = "flex items-center gap-2 w-full";

  const lineL = document.createElement("div");
  lineL.className = "flex-1 h-px bg-border";
  row.appendChild(lineL);

  const cleanSummary = String(summaryText || "").trim();
  if (cleanSummary) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-expanded", "false");
    btn.className = "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs text-muted-foreground hover:text-secondary-foreground hover:bg-muted cursor-pointer bg-transparent border-0 transition-colors";
    btn.innerHTML = `<span>${escapeHtml(label)}</span>${ICON_WORKED_FOR_CHEVRON_SVG}`;
    row.appendChild(btn);

    const lineR = document.createElement("div");
    lineR.className = "flex-1 h-px bg-border";
    row.appendChild(lineR);
    wrap.appendChild(row);

    const panel = document.createElement("div");
    panel.className = "csg-collapsible-body grid grid-rows-[0fr] opacity-0 pointer-events-none transition-[grid-template-rows,opacity] duration-150 ease-out hidden";
    panel.setAttribute("data-open", "false");
    panel.hidden = true;
    const panelInner = document.createElement("div");
    panelInner.className = "csg-collapsible-inner overflow-hidden min-h-0";
    const summaryEl = document.createElement("div");
    summaryEl.className = "csg-compaction-summary text-xs text-muted-foreground whitespace-pre-wrap px-3 py-2 rounded-lg border border-border/60 bg-muted/30";
    summaryEl.textContent = cleanSummary;
    panelInner.appendChild(summaryEl);
    panel.appendChild(panelInner);
    wrap.appendChild(panel);

    const chevSvg = btn.querySelector("svg");
    btn.addEventListener("click", () => {
      const open = btn.getAttribute("aria-expanded") !== "true";
      setCollapsiblePanelState(panel, open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (chevSvg) {
        chevSvg.classList.toggle("rotate-90", open);
        chevSvg.classList.toggle("text-secondary-foreground", open);
      }
    });
  } else {
    const span = document.createElement("span");
    span.className = "text-xs text-muted-foreground px-2";
    span.textContent = label;
    row.appendChild(span);

    const lineR = document.createElement("div");
    lineR.className = "flex-1 h-px bg-border";
    row.appendChild(lineR);
    wrap.appendChild(row);
  }

  return wrap;
}

function extractContextSummary(rawText) {
  const s = String(rawText || "");
  const m = s.match(/<CONTEXT_SUMMARY>([\s\S]*?)<\/CONTEXT_SUMMARY>/i);
  if (!m) return { hasSummary: false, summary: "", remainder: s };
  const summary = m[1].trim();
  const remainder = (s.slice(0, m.index) + s.slice(m.index + m[0].length)).trim();
  return { hasSummary: true, summary, remainder };
}

/* Wave 59 (chat-markdown-tables-alerts.md): verbatim Octicon 16x16 paths from main.js:5940250-5942500 */
const GITHUB_ALERT_OCTICON_PATHS = {
  note: "M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z",
  tip: "M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z",
  important: "M0 1.75C0 .784.784 0 1.75 0h12.5C15.216 0 16 .784 16 1.75v9.5A1.75 1.75 0 0 1 14.25 13H8.06l-2.573 2.573A1.458 1.458 0 0 1 3 14.543V13H1.75A1.75 1.75 0 0 1 0 11.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25Zm7 2.25v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  warning: "M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  caution: "M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z"
};

function splitMarkdownTableRow(rowText) {
  const s = String(rowText || "").trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells = [];
  let cur = "";
  let inCode = false;
  for (let idx = 0; idx < s.length; idx++) {
    const ch = s[idx];
    if (ch === "\\" && idx + 1 < s.length && s[idx + 1] === "|") {
      cur += "|";
      idx++;
      continue;
    }
    if (ch === "`") {
      inCode = !inCode;
      cur += ch;
      continue;
    }
    if (ch === "|" && !inCode) {
      cells.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

export function renderMarkdownToNodes(mdText) {
  const frag = document.createDocumentFragment();
  const lines = stripHtmlCommentsOutsideCode(mdText).split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    /* Fenced code block: ```lang ... ``` */
    const fence = line.match(/^\s*```([a-zA-Z0-9_.#+-]*)(?:\s+.*)?$/);
    if (fence) {
      const lang = fence[1] || "text";
      const codeLines = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const codeText = codeLines.join("\n");
      frag.appendChild(createCodeBlock(lang, codeText));
      continue;
    }

    /* Multi-line display math block: $$ ... $$ */
    if (/^\s*\$\$\s*$/.test(line)) {
      const mathLines = [];
      i++;
      while (i < lines.length && !/^\s*\$\$\s*$/.test(lines[i])) {
        mathLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      const mathEl = document.createElement("div");
      mathEl.className = "csg-math-block";
      mathEl.setAttribute("data-math", "display");
      mathEl.textContent = mathLines.join("\n").trim();
      frag.appendChild(mathEl);
      continue;
    }

    /* Blank line */
    if (!line.trim()) {
      i++;
      continue;
    }

    /* Horizontal rule */
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      const hr = document.createElement("hr");
      hr.className = "my-3 border-0 border-t border-border";
      frag.appendChild(hr);
      i++;
      continue;
    }

    /* Headings (h1-h6) */
    const h = line.match(/^(#{1,6})\s+(.+)$/);
    if (h) {
      const el = document.createElement("h" + h[1].length);
      el.innerHTML = renderInlineMarkdown(h[2], INLINE_NO_STRIP);
      frag.appendChild(el);
      i++;
      continue;
    }

    /* Blockquote or GitHub Alert ([!NOTE], [!TIP], [!IMPORTANT], [!WARNING], [!CAUTION]) */
    if (/^\s*>\s?/.test(line)) {
      const qLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      const alertMatch = qLines[0] && qLines[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
      if (alertMatch) {
        const kind = alertMatch[1].toLowerCase();
        const titleLabel = kind.charAt(0).toUpperCase() + kind.slice(1);
        const box = document.createElement("div");
        box.className = `markdown-alert markdown-alert-${kind}`;
        box.setAttribute("dir", "auto");
        const title = document.createElement("p");
        title.className = "markdown-alert-title";
        title.setAttribute("dir", "auto");
        const octPath = GITHUB_ALERT_OCTICON_PATHS[kind] || GITHUB_ALERT_OCTICON_PATHS.note;
        title.innerHTML =
          `<svg class="octicon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">` +
          `<path d="${octPath}"></path></svg>` +
          `<span>${titleLabel}</span>`;
        box.appendChild(title);
        const bodyLines = [];
        if (alertMatch[2]) bodyLines.push(alertMatch[2]);
        for (let k = 1; k < qLines.length; k++) bodyLines.push(qLines[k]);
        const bodyMd = bodyLines.join("\n").trim();
        if (bodyMd) {
          box.appendChild(renderMarkdownToNodes(bodyMd));
        }
        frag.appendChild(box);
      } else {
        const bq = document.createElement("blockquote");
        const bqMd = qLines.join("\n").trim();
        if (bqMd) {
          bq.appendChild(renderMarkdownToNodes(bqMd));
        }
        frag.appendChild(bq);
      }
      continue;
    }

    /* Ordered list (Wave 66: merge loose blank-line / indented-subline items into single <ol> + preserve start) */
    const olStartMatch = line.match(/^\s*(\d+)\.\s+/);
    if (olStartMatch) {
      const ol = document.createElement("ol");
      const startNum = Number(olStartMatch[1]);
      if (Number.isInteger(startNum) && startNum !== 1) {
        ol.setAttribute("start", String(startNum));
      }
      let currentLi = null;
      while (i < lines.length) {
        if (/^\s*\d+\.\s+/.test(lines[i])) {
          const li = document.createElement("li");
          li.innerHTML = renderInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, ""), INLINE_NO_STRIP);
          ol.appendChild(li);
          currentLi = li;
          i++;
          continue;
        }
        if (currentLi && /^\s{2,}[-*+]\s+/.test(lines[i])) {
          const subUl = document.createElement("ul");
          subUl.className = "list-disc pl-5 mt-1 space-y-1";
          while (i < lines.length && /^\s{2,}[-*+]\s+/.test(lines[i])) {
            const subLi = document.createElement("li");
            const subLine = lines[i].trim().replace(/^[-*+]\s+/, "");
            subLi.innerHTML = renderInlineMarkdown(subLine, INLINE_NO_STRIP);
            subUl.appendChild(subLi);
            i++;
          }
          currentLi.appendChild(subUl);
          continue;
        }
        if (currentLi && /^\s{2,}\S/.test(lines[i]) && !/^\s*```/.test(lines[i])) {
          const subLine = lines[i].trim();
          const subHtml = renderInlineMarkdown(subLine, INLINE_NO_STRIP);
          currentLi.innerHTML += `<br>${subHtml}`;
          i++;
          continue;
        }
        if (!lines[i].trim()) {
          let look = i;
          while (look < lines.length && !lines[look].trim()) look++;
          if (look < lines.length && /^\s*\d+\.\s+/.test(lines[look])) {
            i = look;
            continue;
          }
        }
        break;
      }
      frag.appendChild(ol);
      continue;
    }

    /* Unordered / task list (supports -, *, + and nested indented sublists) */
    if (/^\s*[-*+]\s+/.test(line)) {
      const ul = document.createElement("ul");
      const baseIndent = (line.match(/^(\s*)/) || ["", ""])[1].length;
      const appendBulletItem = (targetUl, rawItem) => {
        const li = document.createElement("li");
        const taskMatch = rawItem.match(/^\[( |x|X)\]\s+(.*)$/);
        if (taskMatch) {
          li.className = "csg-task-item";
          const checked = taskMatch[1].toLowerCase() === "x";
          li.innerHTML = `<input type="checkbox" class="csg-task-box" disabled${checked ? " checked" : ""}> <span>${renderInlineMarkdown(taskMatch[2], INLINE_NO_STRIP)}</span>`;
        } else {
          li.innerHTML = renderInlineMarkdown(rawItem, INLINE_NO_STRIP);
        }
        targetUl.appendChild(li);
        return li;
      };
      let currentLi = null;
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const indent = (lines[i].match(/^(\s*)/) || ["", ""])[1].length;
        if (currentLi && indent >= baseIndent + 2) {
          const subUl = document.createElement("ul");
          subUl.className = "list-disc";
          while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
            const subIndent = (lines[i].match(/^(\s*)/) || ["", ""])[1].length;
            if (subIndent < baseIndent + 2) break;
            appendBulletItem(subUl, lines[i].replace(/^\s*[-*+]\s+/, ""));
            i++;
          }
          currentLi.appendChild(subUl);
          continue;
        }
        currentLi = appendBulletItem(ul, lines[i].replace(/^\s*[-*+]\s+/, ""));
        i++;
      }
      frag.appendChild(ul);
      continue;
    }

    /* Markdown pipe table: verbatim .md-table-bleed > .md-table-host > .md-table-scroll > table */
    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const bleed = document.createElement("div");
      bleed.className = "md-table-bleed";
      const host = document.createElement("div");
      host.className = "md-table-host";
      host.setAttribute("data-width-mode", "column");
      const scroll = document.createElement("div");
      scroll.className = "md-table-scroll";
      scroll.setAttribute("role", "region");
      scroll.setAttribute("tabindex", "0");
      scroll.setAttribute("aria-label", "Scrollable table");
      const table = document.createElement("table");
      table.className = "md-table-el";
      const aligns = splitMarkdownTableRow(lines[i + 1]).map((sep) => {
        const t = sep.trim();
        if (t.startsWith(":") && t.endsWith(":")) return "center";
        if (t.endsWith(":")) return "right";
        return "left";
      });
      const thead = document.createElement("thead");
      const htr = document.createElement("tr");
      splitMarkdownTableRow(line).forEach((cell, colIdx) => {
        const th = document.createElement("th");
        if (aligns[colIdx] && aligns[colIdx] !== "left") th.style.textAlign = aligns[colIdx];
        th.innerHTML = renderInlineMarkdown(cell, INLINE_NO_STRIP);
        htr.appendChild(th);
      });
      thead.appendChild(htr);
      table.appendChild(thead);
      i += 2;
      const tbody = document.createElement("tbody");
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        const tr = document.createElement("tr");
        splitMarkdownTableRow(lines[i]).forEach((cell, colIdx) => {
          const td = document.createElement("td");
          if (aligns[colIdx] && aligns[colIdx] !== "left") td.style.textAlign = aligns[colIdx];
          td.innerHTML = renderInlineMarkdown(cell, INLINE_NO_STRIP);
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
        i++;
      }
      table.appendChild(tbody);
      scroll.appendChild(table);
      host.appendChild(scroll);
      bleed.appendChild(host);
      frag.appendChild(bleed);
      continue;
    }

    /* Paragraph */
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*```/.test(lines[i]) &&
      !/^#{1,6}\s+/.test(lines[i]) &&
      !/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !(lines[i].includes("|") && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1]))
    ) {
      pLines.push(lines[i]);
      i++;
    }
    const p = document.createElement("p");
    p.innerHTML = pLines.map((ln) => renderInlineMarkdown(ln, INLINE_NO_STRIP)).join("<br>");
    frag.appendChild(p);
  }

  return frag;
}

export function createCodeBlock(lang, codeText, bindPrimaryIds = false) {
  const rawLang = String(lang || "").trim();
  const isMermaid = rawLang.toLowerCase() === "mermaid";
  const box = document.createElement("div");
  box.setAttribute("dir", "ltr");
  if (bindPrimaryIds) box.id = "csg-codeblock-0";
  box.className = isMermaid
    ? "csg-codeblock md-code-surface relative my-2 rounded-xl bg-muted border border-card-border csg-mermaid-card"
    : "csg-codeblock md-code-surface relative my-2 rounded-xl bg-muted border border-card-border";
  if (isMermaid) box.setAttribute("data-mermaid-block", "true");

  const hdr = document.createElement("div");
  if (bindPrimaryIds) hdr.id = "csg-codeblock-hdr-0";
  hdr.dataset.csgHeaderBound = "1";
  hdr.className = "csg-codeblock-header min-h-8 relative box-border flex flex-row items-center justify-between rounded-t border-b border-border px-3 py-1";
  hdr.addEventListener("click", (ev) => {
    const tgt = ev && ev.target;
    if (tgt && typeof tgt.closest === "function" && tgt.closest("button")) return;
    dispatchChatJs2Wasm(J2W_CHAT_NODE.codeBlockHeader, J2W_EV_CLICK, {
      lang: rawLang || "text",
      bytes: codeText.length
    });
  });

  const chip = document.createElement("div");
  if (bindPrimaryIds) chip.id = "csg-code-lang-0";
  chip.className = isMermaid ? "csg-code-lang font-sans text-xs font-medium text-muted-foreground csg-mermaid-badge" : "csg-code-lang font-sans text-xs font-medium text-muted-foreground";
  chip.textContent = isMermaid ? "Mermaid" : (rawLang || "text");

  const hdrRight = document.createElement("div");
  hdrRight.className = "flex flex-row items-center gap-2 justify-end";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  if (bindPrimaryIds) copyBtn.id = "csg-code-copy-0";
  copyBtn.setAttribute("data-csg-action", "chat.code.copy");
  copyBtn.setAttribute("aria-label", "Copy");
  copyBtn.setAttribute("title", "Copy");
  copyBtn.dataset.csgCopyBound = "1";
  copyBtn.className = "csg-code-copy appearance-none bg-transparent border-0 p-1 rounded-md cursor-pointer text-secondary-foreground hover:text-foreground hover:bg-secondary/60 transition-colors";
  copyBtn.innerHTML = ICON_COPY_SVG;
  copyBtn.addEventListener("click", () => {
    const showCopied = (ok) => {
      if (copyBtn.__csgCopyResetTimer) clearTimeout(copyBtn.__csgCopyResetTimer);
      if (ok) {
        copyBtn.innerHTML = ICON_CHECK_SVG;
        copyBtn.setAttribute("aria-label", "Copied");
        copyBtn.setAttribute("title", "Copied");
        copyBtn.dataset.copied = "1";
        copyBtn.classList.add("is-copied");
      } else {
        copyBtn.setAttribute("aria-label", "Copy failed");
        copyBtn.setAttribute("title", "Copy failed");
      }
      copyBtn.__csgCopyResetTimer = setTimeout(() => {
        copyBtn.__csgCopyResetTimer = null;
        copyBtn.innerHTML = ICON_COPY_SVG;
        copyBtn.setAttribute("aria-label", "Copy");
        copyBtn.setAttribute("title", "Copy");
        delete copyBtn.dataset.copied;
        copyBtn.classList.remove("is-copied");
      }, 1500);
    };
    const fallbackCopy = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = codeText;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand("copy");
        ta.remove();
        return Boolean(ok);
      } catch (_) {
        return false;
      }
    };
    dispatchChatJs2Wasm(J2W_CHAT_NODE.codeBlockCopy, J2W_EV_CLICK, {
      lang: rawLang || "text",
      bytes: codeText.length
    });
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(codeText).then(
        () => showCopied(true),
        () => showCopied(fallbackCopy())
      );
    } else {
      showCopied(fallbackCopy());
    }
  });

  hdrRight.appendChild(copyBtn);
  hdr.appendChild(chip);
  hdr.appendChild(hdrRight);

  const codeWrap = document.createElement("div");
  codeWrap.className = "p-3";
  const pre = document.createElement("pre");
  pre.setAttribute("dir", "ltr");
  if (bindPrimaryIds) pre.id = "csg-code-pre-0";
  pre.className = "csg-code-pre m-0 font-mono text-sm";
  const code = document.createElement("code");
  code.setAttribute("dir", "ltr");
  code.className = `language-${rawLang || "text"}`;
  code.innerHTML = highlightCode(rawLang, codeText);
  pre.appendChild(code);
  codeWrap.appendChild(pre);

  box.appendChild(hdr);
  box.appendChild(codeWrap);
  return box;
}

export function parseEpochMs(ts) {
  if (ts === null || ts === undefined || ts === "") return NaN;
  if (typeof ts === "number" && Number.isFinite(ts)) {
    return ts < 1e12 ? ts * 1000 : ts;
  }
  const s = String(ts).trim();
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return n < 1e12 ? n * 1000 : n;
  }
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? NaN : ms;
}

export function formatRelativeTime(ts, nowMs = Date.now()) {
  if (!ts) return "just now";
  const epochMs = parseEpochMs(ts);
  if (Number.isNaN(epochMs)) return String(ts).slice(0, 16);
  const diffSec = Math.max(0, Math.floor((nowMs - epochMs) / 1000));
  if (diffSec < 60) return "just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  const diffMo = Math.floor(diffDay / 30);
  if (diffMo < 12) return `${diffMo}mo ago`;
  const diffYr = Math.floor(diffDay / 365);
  return `${diffYr}y ago`;
}

export function refreshRelativeTimestamps(root = (typeof document !== "undefined" ? document : null), nowMs = Date.now()) {
  if (!root || typeof root.querySelectorAll !== "function") return 0;
  let updated = 0;
  root.querySelectorAll("[data-csg-ts]").forEach((el) => {
    const raw = el.getAttribute("data-csg-ts");
    const epochMs = parseEpochMs(raw);
    if (!Number.isNaN(epochMs)) {
      const next = formatRelativeTime(epochMs, nowMs);
      if (el.textContent !== next) el.textContent = next;
      updated++;
    }
  });
  return updated;
}

export class ChatSurfaceController {
  constructor(rootEl, data) {
    this.rootEl = rootEl;
    this.data = data;
    this.activeView = "Conversation";
    this.activeChatIndex = 0;
    this.autoScroll = false;
    this.showBanner = false;
    this.streaming = false;
    this.scrollerEl = null;
    this.scrollBtnEl = null;
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      this._onMenuAction = (ev) => {
        const d = ev && ev.detail;
        if (!d || typeof d.action !== "string" || !d.action.startsWith("chat:")) return;
        const chat = this.activeChat;
        if (!chat || (d.conversationId && d.conversationId !== chat.conversation_id)) return;
        const idx = typeof d.turnIndex === "number"
          ? d.turnIndex
          : (typeof d.stepIndex === "number"
              ? (chat.turns || []).findIndex((t) => t.step_index === d.stepIndex)
              : -1);
        if (d.action === "chat:fork_step" && idx >= 0) {
          this.forkFromTurn(idx);
        } else if (d.action === "chat:revert_step" && idx >= 0) {
          this.revertToTurn(idx);
        } else if (d.action === "chat:retry_step" && idx >= 0) {
          const prevUser = (chat.turns || []).slice(0, idx + 1).reverse().find((t) => t.role === "user");
          if (prevUser && prevUser.content) this.sendMessage(prevUser.content);
        } else if (d.action === "chat:quote_reply" && d.text) {
          this.emitAction("csg:chat:quote", {
            conversationId: chat.conversation_id,
            stepIndex: d.stepIndex,
            text: String(d.text)
          });
        }
      };
      window.addEventListener("csg:menu-action", this._onMenuAction);
    }
    this.render();
  }

  get activeChat() {
    const list = this.data?.conversations || [];
    return list[this.activeChatIndex] || null;
  }

  setView(viewName) {
    this.activeView = viewName;
    this.render();
  }

  selectChat(index) {
    this.activeChatIndex = index;
    if (this.activeView === "Empty") this.activeView = "Conversation";
    this.render();
  }

  render() {
    if (shouldUseCustomChat()) {
      this.rootEl.setAttribute("data-csg-render-mode", "custom");
      const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
      if (applier && typeof applier.mountSurface === "function") {
        Promise.resolve(applier.mountSurface(CSG_CHAT_SURFACE_ID, this.rootEl)).catch(() => {});
        return;
      }
    }
    this.rootEl.textContent = "";
    const shell = document.createElement("section");
    shell.id = "csg-chat-pane";
    shell.className = "csg-chat-shell dark";

    /* Top bar: imported conversation picker + SavedDestination view tabs */
    const topbar = document.createElement("header");
    topbar.id = "csg-chat-viewbar";
    topbar.className = "csg-chat-topbar";

    const left = document.createElement("div");
    left.className = "csg-chat-topbar-left";

    const select = document.createElement("select");
    select.className = "csg-chat-select";
    select.setAttribute("data-csg-action", "chat.imported.select");
    select.setAttribute("aria-label", "Conversations");
    const convs = this.data?.conversations || [];
    if (convs.length === 0) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "No conversations";
      opt.disabled = true;
      opt.selected = true;
      select.appendChild(opt);
    } else {
      convs.forEach((c, idx) => {
        const opt = document.createElement("option");
        opt.value = String(idx);
        opt.textContent = `${c.title} (${c.step_count} steps)`;
        if (idx === this.activeChatIndex) opt.selected = true;
        select.appendChild(opt);
      });
    }
    select.addEventListener("change", (ev) => this.selectChat(Number(ev.target.value)));
    left.appendChild(select);

    const badge = document.createElement("span");
    badge.className = "text-xs text-muted-foreground";
    badge.textContent = `${this.data?.total_db_conversations || 0} DB summaries`;
    left.appendChild(badge);

    const right = document.createElement("div");
    right.className = "csg-chat-topbar-right";
    const tabMeta = {
      Conversation: { id: "csg-chat-tab-conv", action: "chat.view.conversation" },
      TurnDiff: { id: "csg-chat-tab-diff", action: "chat.view.turn_diff" },
      ConversationFiles: { id: "csg-chat-tab-files", action: "chat.view.files" },
      Empty: { id: "", action: "chat.view.empty" }
    };
    for (const v of ["Conversation", "TurnDiff", "ConversationFiles", "Empty"]) {
      const btn = document.createElement("button");
      btn.type = "button";
      if (tabMeta[v].id) btn.id = tabMeta[v].id;
      btn.setAttribute("data-csg-action", tabMeta[v].action);
      btn.className = "csg-chat-tab" + (this.activeView === v ? " is-active" : "");
      btn.textContent = v;
      btn.addEventListener("click", () => this.setView(v));
      right.appendChild(btn);
    }

    const streamBtn = document.createElement("button");
    streamBtn.type = "button";
    streamBtn.className = "csg-chat-tab" + (this.streaming ? " is-active" : "");
    streamBtn.textContent = this.streaming ? "Streaming: ON" : "Working";
    streamBtn.addEventListener("click", () => {
      this.streaming = !this.streaming;
      this.render();
    });
    right.appendChild(streamBtn);

    topbar.appendChild(left);
    topbar.appendChild(right);
    shell.appendChild(topbar);

    /* Scroll container */
    const scroller = document.createElement("main");
    scroller.id = "csg-chat-scroller";
    scroller.className = "csg-chat-scroller";
    this.scrollerEl = scroller;

    if (this.activeView === "TurnDiff") {
      scroller.appendChild(this.renderTurnDiff());
    } else if (this.activeView === "ConversationFiles") {
      scroller.appendChild(this.renderConversationFiles());
    } else if (this.activeView === "Empty" || !this.activeChat) {
      scroller.appendChild(this.renderEmptyState());
    } else {
      const { timeline, thread } = this.renderConversation(this.activeChat);
      scroller.appendChild(timeline);
      scroller.appendChild(thread);
    }

    shell.appendChild(scroller);

    /* Floating scroll-to-bottom anchor button (100px threshold from main.js @5062502) */
    const scrollBtn = document.createElement("button");
    scrollBtn.type = "button";
    scrollBtn.id = "csg-scroll-bottom-btn";
    scrollBtn.setAttribute("data-csg-action", "chat.scroll.bottom");
    scrollBtn.className = "csg-scroll-bottom-btn";
    scrollBtn.textContent = formatScrollToBottomLabel(0);
    scrollBtn.addEventListener("click", () => {
      this.autoScroll = true;
      scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
    });
    this.scrollBtnEl = scrollBtn;
    shell.appendChild(scrollBtn);

    scroller.addEventListener("scroll", () => this.handleScroll());
    this.rootEl.appendChild(shell);

    if (this.autoScroll && this.activeView === "Conversation") {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }

  handleScroll() {
    if (!this.scrollerEl || !this.scrollBtnEl) return;
    const dist = this.scrollerEl.scrollHeight - this.scrollerEl.scrollTop - this.scrollerEl.clientHeight;
    this.autoScroll = dist <= AUTO_SCROLL_THRESHOLD_PX;
    this.scrollBtnEl.classList.toggle("is-visible", dist > SCROLL_BTN_THRESHOLD_PX);
  }

  renderEmptyState() {
    const wrap = document.createElement("div");
    wrap.className = "csg-empty-wrap";
    wrap.dataset.csgEmpty = "greeting";
    wrap.innerHTML = GREETING_MARK_SVG;
    const h1 = document.createElement("h1");
    h1.className = "home-greeting-title csg-empty-title";
    const firstName = String(
      (this.data && (this.data.user_first_name || this.data.firstName)) ||
      (typeof window !== "undefined" && window.__CSG_USER__ && (window.__CSG_USER__.firstName || (window.__CSG_USER__.name || "").split(/\s+/)[0])) ||
      ""
    ).trim();
    h1.textContent = firstName
      ? getChatMessage("2438941963566848969", { FIRST_NAME: firstName })
      : "Welcome back";
    wrap.appendChild(h1);
    return wrap;
  }

  emitAction(name, detail) {
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent(name, { detail, cancelable: true }));
    }
  }

  revertToTurn(idx) {
    const chat = this.activeChat;
    if (!chat || idx < 0 || idx >= chat.turns.length) return;
    const removed = chat.turns.splice(idx);
    chat.step_count = chat.turns.length;
    this.emitAction("csg:chat:revert", {
      conversationId: chat.conversation_id,
      stepIndex: removed[0]?.step_index ?? idx,
      restoredText: removed[0]?.content || ""
    });
    this.render();
  }

  forkFromTurn(idx) {
    const chat = this.activeChat;
    if (!chat || idx < 0 || idx >= chat.turns.length) return;
    const forkedTurns = chat.turns.slice(0, idx + 1).map((t) => ({ ...t }));
    const forked = {
      ...chat,
      conversation_id: `${chat.conversation_id}-fork-${Date.now().toString(36)}`,
      title: `${chat.title} (fork)`,
      status: "CASCADE_RUN_STATUS_IDLE",
      step_count: forkedTurns.length,
      turns: forkedTurns
    };
    this.data.conversations.unshift(forked);
    this.activeChatIndex = 0;
    this.emitAction("csg:chat:fork", {
      sourceConversationId: chat.conversation_id,
      conversationId: forked.conversation_id,
      stepIndex: forkedTurns[forkedTurns.length - 1]?.step_index ?? idx
    });
    this.render();
  }

  setFeedback(idx, dir) {
    const chat = this.activeChat;
    if (!chat || !chat.turns[idx]) return;
    const turn = chat.turns[idx];
    turn.feedback = turn.feedback === dir ? null : dir;
    this.emitAction("csg:chat:feedback", {
      conversationId: chat.conversation_id,
      stepIndex: turn.step_index,
      feedback: turn.feedback
    });
    this.render();
  }

  sendMessage(text) {
    const trimmed = String(text || "").trim();
    if (!trimmed) return null;
    if (!this.activeChat) {
      if (!this.data.conversations) this.data.conversations = [];
      this.data.conversations.unshift({
        conversation_id: `local-${Date.now().toString(36)}`,
        title: trimmed.slice(0, 48),
        preview: trimmed.slice(0, 120),
        status: "CASCADE_RUN_STATUS_RUNNING",
        step_count: 0,
        last_modified_time: new Date().toISOString(),
        turns: []
      });
      this.activeChatIndex = 0;
    }
    const chat = this.activeChat;
    const turn = {
      step_index: chat.turns.length,
      role: "user",
      type: "USER_INPUT",
      status: "DONE",
      created_at: new Date().toISOString(),
      content: trimmed
    };
    chat.turns.push(turn);
    chat.step_count = chat.turns.length;
    this.streaming = true;
    this.activeView = "Conversation";
    this.autoScroll = true;
    this.emitAction("csg:chat:send", {
      conversationId: chat.conversation_id,
      stepIndex: turn.step_index,
      text: trimmed
    });
    this.render();
    return turn;
  }

  appendStreamChunk(chunk, model = "") {
    const chat = this.activeChat;
    if (!chat) return;
    let last = chat.turns[chat.turns.length - 1];
    if (!last || last.role !== "assistant") {
      last = {
        step_index: chat.turns.length,
        role: "assistant",
        type: "PLANNER_RESPONSE",
        status: "RUNNING",
        created_at: new Date().toISOString(),
        model,
        content: ""
      };
      chat.turns.push(last);
    }
    last.content = (last.content || "") + String(chunk || "");
    this.streaming = true;
    this.render();
  }

  finishStream() {
    const chat = this.activeChat;
    if (chat) {
      chat.status = "CASCADE_RUN_STATUS_IDLE";
      const last = chat.turns[chat.turns.length - 1];
      if (last && last.role === "assistant") last.status = "DONE";
    }
    this.streaming = false;
    this.render();
  }

  closeContextMenu() {
    if (this.ctxMenuEl && this.ctxMenuEl.parentNode) {
      this.ctxMenuEl.parentNode.removeChild(this.ctxMenuEl);
    }
    this.ctxMenuEl = null;
  }

  openContextMenu(ev, detail, items) {
    this.closeContextMenu();
    const ctxMenus = typeof window !== "undefined"
      ? (window.CsgContextMenus || window.CSGContextMenus || null)
      : null;
    const targetKind = detail && detail.targetKind ? String(detail.targetKind) : "";
    const verbatimMenuId = targetKind === "chat-message"
      ? "chat_message_context_menu"
      : targetKind === "tool-call-card"
        ? "tool_call_card_context_menu"
        : targetKind === "artifact-card"
          ? "file_link_context_menu"
          : "";
    if (ctxMenus && typeof ctxMenus.open === "function" && verbatimMenuId) {
      ev.preventDefault();
      ev.stopPropagation();
      const opened = ctxMenus.open(verbatimMenuId, ev.clientX, ev.clientY, detail || {});
      if (opened) return;
    }
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      const evt = new CustomEvent("csg:contextmenu", {
        detail: { ...detail, x: ev.clientX, y: ev.clientY, items: items.map((it) => it.id || it.label) },
        cancelable: true
      });
      if (!window.dispatchEvent(evt)) {
        ev.preventDefault();
        ev.stopPropagation();
        return; /* handled by ctx-chat */
      }
    }
    /* If no external handler claimed it and this is a chat-message with no CsgContextMenus
     * global yet, let the event bubble if a delegated contextmenu listener can serve it;
     * otherwise render the minimal standalone fallback. */
    ev.preventDefault();
    ev.stopPropagation();
    const menu = document.createElement("div");
    menu.className = "csg-ctx-menu";
    menu.setAttribute("role", "menu");
    menu.style.left = `${Math.min(ev.clientX, Math.max(8, window.innerWidth - 220))}px`;
    menu.style.top = `${Math.min(ev.clientY, Math.max(8, window.innerHeight - items.length * 32 - 16))}px`;
    for (const it of items) {
      if (it.separator) {
        const sep = document.createElement("div");
        sep.className = "csg-ctx-sep";
        menu.appendChild(sep);
        continue;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csg-ctx-item";
      btn.setAttribute("role", "menuitem");
      btn.textContent = it.label;
      btn.addEventListener("click", () => {
        this.closeContextMenu();
        it.action();
      });
      menu.appendChild(btn);
    }
    document.body.appendChild(menu);
    this.ctxMenuEl = menu;
    const onDismiss = () => {
      this.closeContextMenu();
      window.removeEventListener("click", onDismiss);
      window.removeEventListener("keydown", onEsc);
    };
    const onEsc = (kev) => { if (kev.key === "Escape") onDismiss(); };
    setTimeout(() => {
      window.addEventListener("click", onDismiss);
      window.addEventListener("keydown", onEsc);
    }, 0);
  }

  renderConversation(chat) {
    const timeline = document.createElement("nav");
    timeline.id = "csg-chat-timeline";
    timeline.className = "csg-chat-timeline";
    timeline.setAttribute("aria-label", "Conversation turns");

    const thread = document.createElement("div");
    thread.id = "csg-chat-thread";
    thread.className = "csg-chat-thread";

    let firstAssistantBound = false;
    let firstUserBound = false;

    chat.turns.forEach((turn, idx) => {
      const turnId = `csg-turn-${idx}`;
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "csg-timeline-dot" + (idx === chat.turns.length - 1 ? " is-active" : "");
      dot.title = `${turn.role} step ${turn.step_index}`;
      dot.addEventListener("click", () => {
        const el = document.getElementById(turnId);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      timeline.appendChild(dot);

      const art = document.createElement("article");
      const isFirstUser = turn.role === "user" && !firstUserBound;
      const isFirstAssistant = turn.role !== "user" && !firstAssistantBound;
      if (isFirstUser) firstUserBound = true;
      if (isFirstAssistant) firstAssistantBound = true;
      if (isFirstAssistant) art.id = "csg-msg-assistant-0";
      else if (isFirstUser) art.id = "csg-msg-user-1";
      art.dataset.turnId = turnId;
      art.className = turn.role === "user" ? "csg-msg csg-msg-user" : "csg-msg csg-msg-assistant";
      art.dataset.stepIndex = String(turn.step_index);
      art.addEventListener("contextmenu", (ev) => {
        const tgt = ev && ev.target && typeof ev.target.closest === "function" ? ev.target : null;
        if (tgt && tgt.closest("[data-ctx-target], a.csg-file-link, a[data-file-uri], a[href^='file://'], a[href^='http://'], a[href^='https://'], table, .csg-tool-group-collapsible, [data-tool-call], img.csg-att-thumb, img[data-media]")) {
          return; /* let context_menus.js handle nested specialized targets */
        }
        const copyText = turn.content || "";
        const items = [
          { id: "copy-message", label: "Copy message", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(copyText).catch(() => {}); } },
          { id: "fork-turn", label: "Fork conversation from here", action: () => this.forkFromTurn(idx) },
          { separator: true },
          { id: "revert-turn", label: "Revert to this step", action: () => this.revertToTurn(idx) }
        ];
        this.openContextMenu(ev, {
          targetKind: "chat-message",
          role: turn.role,
          conversationId: chat.conversation_id,
          stepIndex: turn.step_index,
          turnIndex: idx,
          text: copyText,
          targetText: copyText.slice(0, 120)
        }, items);
      });

      if (turn.role === "user") {
        const bubble = document.createElement("div");
        if (isFirstUser) bubble.id = "csg-user-bubble-1";
        bubble.className = "csg-user-bubble";
        const hasRichTokens = /@\[(conversation|project|file|skill|agent|swarm):"[^"]+?"\]|(^|\s)\/(?:goal|compact|schedule|browser|plan|grill-me|teamwork|learn|boost|swarm|blunt-rotation|site-auditor|theme|plugin|automation|status|review)\b/.test(turn.content || "");
        if (hasRichTokens) {
          bubble.innerHTML = renderInlineMarkdown(turn.content);
          bubble.querySelectorAll(".csg-mention-chip").forEach((chip) => {
            chip.addEventListener("click", () => {
              const detail = {
                kind: chip.getAttribute("data-mention-kind") || "",
                target: chip.getAttribute("data-mention-target") || "",
                conversationId: chat.conversation_id
              };
              if (typeof window !== "undefined") {
                window.dispatchEvent(new CustomEvent("csg:mention-open", { detail }));
              }
            });
          });
        } else {
          bubble.textContent = turn.content;
        }
        art.appendChild(bubble);

        if (turn.error) {
          const errKind = turn.error_kind ||
            (/mcp/i.test(turn.error) ? "mcp" : /quota|rate|429/i.test(turn.error) ? "quota" : "connection");
          art.appendChild(createInlineErrorBanner({
            kind: errKind,
            message: turn.error,
            onRetry: () => {
              const prevUser = chat.turns.slice(0, idx).reverse().find((t) => t.role === "user");
              if (prevUser) {
                dispatchChatMessage({
                  text: prevUser.content,
                  conversationId: chat.conversation_id,
                  model: turn.model || ""
                }).catch(() => {});
              }
            },
            onDismiss: () => {
              turn.error = "";
              this.render();
            }
          }));
        }

        const actions = document.createElement("div");
        if (isFirstUser) actions.id = "csg-user-actions-1";
        actions.className = "csg-msg-actions";
        const timeSpan = document.createElement("span");
        if (isFirstUser) timeSpan.id = "csg-user-time-1";
        timeSpan.textContent = formatRelativeTime(turn.created_at);
        actions.appendChild(timeSpan);

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        if (isFirstUser) copyBtn.id = "csg-user-copy-1";
        copyBtn.setAttribute("data-csg-action", "chat.message.copy");
        copyBtn.dataset.csgActionBound = "1";
        copyBtn.className = "csg-action-btn";
        copyBtn.textContent = "Copy";
        copyBtn.addEventListener("click", () => {
          if (navigator.clipboard) navigator.clipboard.writeText(turn.content).catch(() => {});
          dispatchChatJs2Wasm(J2W_CHAT_NODE.responseCopy, J2W_EV_CLICK, {
            role: "user",
            stepIndex: turn.step_index,
            bytes: String(turn.content || "").length
          });
          copyBtn.textContent = "Copied";
          setTimeout(() => { copyBtn.textContent = "Copy"; }, 2000);
        });
        const undoBtn = document.createElement("button");
        undoBtn.type = "button";
        if (isFirstUser) undoBtn.id = "csg-user-undo-1";
        undoBtn.setAttribute("data-csg-action", "chat.turn.undo");
        undoBtn.className = "csg-action-btn";
        undoBtn.textContent = "Undo";
        undoBtn.addEventListener("click", () => this.revertToTurn(idx));
        actions.appendChild(copyBtn);
        actions.appendChild(undoBtn);
        art.appendChild(actions);
      } else {
        /* Wave 49b addendum (#2625) + Wave 50: never render Thinking/Thought Process rows */
        if (turn.tool_calls && turn.tool_calls.length > 0) {
          const pills = document.createElement("div");
          pills.className = "csg-tool-pills";
          for (const tc of turn.tool_calls) {
            const p = document.createElement("span");
            p.className = "csg-tool-pill";
            const summaryText = tc.name === "read_board" && typeof tc.message_count === "number"
              ? formatBoardReadStatus(tc.message_count, "board")
              : (tc.summary || "").slice(0, 64);
            p.innerHTML = `<span class="csg-tool-pill-name">${escapeHtml(tc.name)}</span><span>${escapeHtml(summaryText)}</span>`;
            p.addEventListener("contextmenu", (ev) => {
              this.openContextMenu(ev, { targetKind: "tool-call-card", toolName: tc.name, summary: tc.summary || "", conversationId: chat.conversation_id, stepIndex: turn.step_index }, [
                { id: "copy-tool", label: `Copy ${tc.name} invocation`, action: () => { if (navigator.clipboard) navigator.clipboard.writeText(`${tc.name}: ${tc.summary || ""}`).catch(() => {}); } },
                { id: "open-diff", label: "Open TurnDiff", action: () => this.setView("TurnDiff") }
              ]);
            });
            pills.appendChild(p);
          }
          art.appendChild(pills);
        }

        if (turn.content) {
          const body = document.createElement("div");
          if (isFirstAssistant) body.id = "csg-msg-body-0";
          body.className = "prose markdown csg-msg-body";
          body.appendChild(renderMarkdownToNodes(turn.content));
          if (typeof body.querySelectorAll === "function") {
            body.querySelectorAll(".csg-mention-chip").forEach((chip) => {
              chip.addEventListener("click", () => {
                const detail = {
                  kind: chip.getAttribute("data-mention-kind") || "",
                  target: chip.getAttribute("data-mention-target") || "",
                  conversationId: chat.conversation_id
                };
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new CustomEvent("csg:mention-open", { detail }));
                }
              });
            });
          }
          if (isFirstAssistant && typeof body.querySelector === "function") {
            const ic = body.querySelector("code.csg-inline-code");
            if (ic) ic.id = "csg-inline-code-0";
            const existingCode = body.querySelector(".csg-codeblock");
            if (existingCode) {
              existingCode.id = "csg-codeblock-0";
              const h = existingCode.querySelector(".csg-codeblock-header"); if (h) h.id = "csg-codeblock-hdr-0";
              const l = existingCode.querySelector(".csg-code-lang"); if (l) l.id = "csg-code-lang-0";
              const c = existingCode.querySelector(".csg-code-copy"); if (c) c.id = "csg-code-copy-0";
              const p = existingCode.querySelector(".csg-code-pre"); if (p) p.id = "csg-code-pre-0";
            }
          }
          art.appendChild(body);
        }

        /* Artifact / file card rendered only when the turn carries real touched files */
        const turnFiles = Array.isArray(turn.files) ? turn.files : [];
        if (turnFiles.length > 0) {
          const f = turnFiles[0];
          const card = document.createElement("button");
          card.type = "button";
          card.id = "csg-artifact-card-0";
          card.setAttribute("data-csg-action", "chat.artifact.open");
          card.className = "csg-artifact-card";
          card.innerHTML = `<span id="csg-artifact-title-0" class="text-sm font-medium truncate">${escapeHtml(f.path)}</span><span id="csg-artifact-meta-0" class="text-xs text-muted-foreground"><span class="csg-diff-add">+${f.additions}</span> <span class="csg-diff-del">-${f.deletions}</span></span>`;
          card.addEventListener("click", () => this.setView("TurnDiff"));
          card.addEventListener("contextmenu", (ev) => {
            this.openContextMenu(ev, { targetKind: "artifact-card", path: f.path, conversationId: chat.conversation_id }, [
              { id: "open-diff", label: "Open in TurnDiff", action: () => this.setView("TurnDiff") },
              { id: "open-files", label: "Show in ConversationFiles", action: () => this.setView("ConversationFiles") },
              { id: "copy-path", label: "Copy file path", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(f.path).catch(() => {}); } }
            ]);
          });
          art.appendChild(card);
        }

        if (turn.error) {
          const errKind = turn.error_kind ||
            (/mcp/i.test(turn.error) ? "mcp" : /quota|rate|429/i.test(turn.error) ? "quota" : "connection");
          art.appendChild(createInlineErrorBanner({
            kind: errKind,
            message: turn.error,
            onRetry: () => {
              const prevUser = chat.turns.slice(0, idx).reverse().find((t) => t.role === "user");
              if (prevUser) {
                dispatchChatMessage({
                  text: prevUser.content,
                  conversationId: chat.conversation_id,
                  model: turn.model || ""
                }).catch(() => {});
              }
            },
            onDismiss: () => {
              turn.error = "";
              this.render();
            }
          }));
        }

        const actions = document.createElement("div");
        if (isFirstAssistant) actions.id = "csg-msg-actions-0";
        actions.className = "csg-msg-actions";
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        if (isFirstAssistant) copyBtn.id = "csg-act-copy-0";
        copyBtn.setAttribute("data-csg-action", "chat.message.copy");
        copyBtn.dataset.csgActionBound = "1";
        copyBtn.className = "csg-action-btn";
        copyBtn.textContent = "Copy";
        copyBtn.addEventListener("click", () => {
          if (navigator.clipboard) navigator.clipboard.writeText(turn.content || "").catch(() => {});
          dispatchChatJs2Wasm(J2W_CHAT_NODE.responseCopy, J2W_EV_CLICK, {
            role: "assistant",
            stepIndex: turn.step_index,
            bytes: String(turn.content || "").length
          });
          copyBtn.textContent = "Copied";
          setTimeout(() => { copyBtn.textContent = "Copy"; }, 2000);
        });
        actions.appendChild(copyBtn);

        const forkBtn = document.createElement("button");
        forkBtn.type = "button";
        if (isFirstAssistant) forkBtn.id = "csg-act-fork-0";
        forkBtn.setAttribute("data-csg-action", "chat.turn.fork");
        forkBtn.dataset.csgActionBound = "1";
        forkBtn.setAttribute("aria-label", getChatMessage("6349591039363328137"));
        forkBtn.className = "csg-action-btn";
        forkBtn.textContent = getChatMessage("6349591039363328137");
        forkBtn.addEventListener("click", () => {
          dispatchChatJs2Wasm(J2W_CHAT_NODE.responseRetry, J2W_EV_CLICK, {
            action: "fork",
            stepIndex: turn.step_index,
            conversationId: chat.conversation_id || ""
          });
          this.forkFromTurn(idx);
        });
        actions.appendChild(forkBtn);

        const goodBtn = document.createElement("button");
        goodBtn.type = "button";
        if (isFirstAssistant) goodBtn.id = "csg-act-up-0";
        goodBtn.setAttribute("data-csg-action", "chat.feedback.up");
        goodBtn.dataset.csgActionBound = "1";
        goodBtn.setAttribute("aria-label", getChatMessage("5351701614056809666"));
        goodBtn.className = "csg-action-btn" + (turn.feedback === "up" ? " is-active" : "");
        goodBtn.textContent = getChatMessage("5351701614056809666");
        goodBtn.addEventListener("click", () => {
          dispatchChatJs2Wasm(J2W_CHAT_NODE.responseThumb, J2W_EV_CLICK, {
            rating: "up",
            stepIndex: turn.step_index,
            conversationId: chat.conversation_id || ""
          });
          this.setFeedback(idx, "up");
        });
        actions.appendChild(goodBtn);

        const badBtn = document.createElement("button");
        badBtn.type = "button";
        if (isFirstAssistant) badBtn.id = "csg-act-down-0";
        badBtn.setAttribute("data-csg-action", "chat.feedback.down");
        badBtn.dataset.csgActionBound = "1";
        badBtn.setAttribute("aria-label", getChatMessage("2873013010102492996"));
        badBtn.className = "csg-action-btn" + (turn.feedback === "down" ? " is-active" : "");
        badBtn.textContent = getChatMessage("2873013010102492996");
        badBtn.addEventListener("click", () => {
          dispatchChatJs2Wasm(J2W_CHAT_NODE.responseThumb, J2W_EV_CLICK, {
            rating: "down",
            stepIndex: turn.step_index,
            conversationId: chat.conversation_id || ""
          });
          this.setFeedback(idx, "down");
        });
        actions.appendChild(badBtn);

        const meta = document.createElement("span");
        if (isFirstAssistant) meta.id = "csg-act-time-0";
        meta.textContent = `${formatRelativeTime(turn.created_at)}${turn.model ? " | " + turn.model : ""}`;
        actions.appendChild(meta);
        art.appendChild(actions);
      }

      thread.appendChild(art);
    });

    /* Streaming state: verbatim shimmer DOM from parity/reverse/bundles/main.js @4099477 */
    if (this.streaming || chat.status === "CASCADE_RUN_STATUS_RUNNING") {
      const shimmer = document.createElement("span");
      shimmer.id = "csg-streaming-shimmer";
      shimmer.className = "animate-shimmer-text text-sm text-muted-foreground";
      shimmer.innerHTML = '<span id="csg-shimmer-mask" class="shimmer-text-mask"><span id="csg-shimmer-track" class="shimmer-text-track"><span id="csg-shimmer-content" class="shimmer-text-content">Working</span></span></span>';
      thread.appendChild(shimmer);
    }

    if (this.showBanner) {
      const banner = document.createElement("div");
      banner.id = "csg-status-banner";
      banner.className = "csg-status-banner";
      banner.innerHTML = '<span>Lost connection to the language server. Agent features may not work.</span>';
      const dismiss = document.createElement("button");
      dismiss.type = "button";
      dismiss.id = "csg-status-dismiss";
      dismiss.setAttribute("data-csg-action", "chat.banner.dismiss");
      dismiss.className = "csg-action-btn";
      dismiss.textContent = "Dismiss";
      dismiss.addEventListener("click", () => {
        this.showBanner = false;
        this.render();
      });
      banner.appendChild(dismiss);
      thread.appendChild(banner);
    }

    return { timeline, thread };
  }

  renderTurnDiff() {
    const wrap = document.createElement("div");
    wrap.className = "csg-surface-wide";
    const diffs = this.data?.diffs || [];
    const totalAdd = diffs.reduce((s, d) => s + (d.additions || 0), 0);
    const totalDel = diffs.reduce((s, d) => s + (d.deletions || 0), 0);

    const hdr = document.createElement("div");
    hdr.className = "flex items-center justify-between pb-3 border-b border-border";
    hdr.innerHTML = `<h2 class="text-base font-medium">Turn Diff (${diffs.length} files)</h2><span class="text-xs font-mono"><span class="csg-diff-add">+${totalAdd}</span> <span class="csg-diff-del">-${totalDel}</span></span>`;
    wrap.appendChild(hdr);

    if (diffs.length === 0) {
      const empty = document.createElement("div");
      empty.className = "flex items-center justify-center p-6 text-sm text-muted-foreground select-none";
      empty.textContent = "No changes to review";
      wrap.appendChild(empty);
      return wrap;
    }

    for (const d of diffs) {
      if (typeof window !== "undefined" && window.CsgEditorSurface && typeof window.CsgEditorSurface.renderDiffCardHtml === "function") {
        const host = document.createElement("div");
        host.innerHTML = window.CsgEditorSurface.renderDiffCardHtml(d, { compact: true });
        wrap.appendChild(host);
        continue;
      }
      const card = document.createElement("div");
      card.className = "csg-diff-file";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "csg-diff-file-hdr";
      btn.innerHTML = `<span class="font-mono">${escapeHtml(d.path)}</span><span class="text-xs font-mono"><span class="csg-diff-add">+${d.additions}</span> <span class="csg-diff-del">-${d.deletions}</span></span>`;
      const pre = document.createElement("div");
      pre.className = "csg-diff-hunk";
      let ln = 1;
      for (const rawLine of (d.hunk || "").split("\n")) {
        const row = document.createElement("div");
        const isAdd = rawLine.startsWith("+") && !rawLine.startsWith("+++");
        const isDel = rawLine.startsWith("-") && !rawLine.startsWith("---");
        const isHunk = rawLine.startsWith("@@");
        row.className = "csg-diff-line" + (isAdd ? " is-add" : isDel ? " is-del" : isHunk ? " is-hunk" : "");
        const mark = isAdd ? "+" : isDel ? "-" : " ";
        row.innerHTML = `<span class="csg-diff-ln">${isHunk ? "" : ln++}</span><span class="agy-sysprompt-diff-mark" data-diff="${isAdd ? "added" : isDel ? "removed" : ""}">${mark}</span><span>${escapeHtml(rawLine)}</span>`;
        pre.appendChild(row);
      }
      btn.addEventListener("click", () => {
        pre.style.display = pre.style.display === "none" ? "block" : "none";
      });
      card.appendChild(btn);
      card.appendChild(pre);
      wrap.appendChild(card);
    }

    return wrap;
  }

  renderConversationFiles() {
    const wrap = document.createElement("div");
    wrap.className = "csg-surface-wide";
    const files = this.data?.files || [];

    const hdr = document.createElement("div");
    hdr.className = "flex items-center justify-between pb-3 border-b border-border";
    hdr.innerHTML = `<h2 class="text-base font-medium">Conversation Files (${files.length})</h2>`;
    wrap.appendChild(hdr);

    if (files.length === 0) {
      const empty = document.createElement("div");
      empty.className = "flex items-center justify-center p-6 text-sm text-muted-foreground select-none";
      empty.textContent = "No files in this conversation";
      wrap.appendChild(empty);
      return wrap;
    }

    for (const f of files) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "csg-artifact-card";
      card.innerHTML = `<span class="font-mono text-sm truncate">${escapeHtml(f.path)}</span><span class="text-xs text-muted-foreground font-mono">${escapeHtml(f.kind || "file")} | <span class="csg-diff-add">+${f.additions}</span> <span class="csg-diff-del">-${f.deletions}</span></span>`;
      card.addEventListener("click", () => this.setView("TurnDiff"));
      wrap.appendChild(card);
    }

    return wrap;
  }
}

function wireInteractivePills(container) {
  if (!container || typeof container.querySelectorAll !== "function") return;
  container.querySelectorAll("[data-sidecar-uri]").forEach((btn) => {
    if (btn.dataset && btn.dataset.csgLinkBound === "1") return;
    if (btn.dataset) btn.dataset.csgLinkBound = "1";
    btn.addEventListener("click", () => {
      const uri = btn.getAttribute("data-sidecar-uri") || "";
      dispatchChatJs2Wasm(J2W_CHAT_NODE.sidecarLink, J2W_EV_CLICK, { uri });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:open-sidecar", { detail: { uri } }));
      }
    });
  });
  container.querySelectorAll("[data-conversation-id]").forEach((btn) => {
    if (btn.dataset && btn.dataset.csgLinkBound === "1") return;
    if (btn.dataset) btn.dataset.csgLinkBound = "1";
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-conversation-id") || "";
      dispatchChatJs2Wasm(J2W_CHAT_NODE.conversationLink, J2W_EV_CLICK, { conversationId: id });
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:open-conversation", { detail: { id, conversationId: id } }));
      }
    });
  });
}

const MAX_EXPANDED_WORKED_FOR_KEYS = 256;
const expandedWorkedForKeys = new Set();

function recordExpandedWorkedForKey(key) {
  if (expandedWorkedForKeys.has(key)) return;
  while (expandedWorkedForKeys.size >= MAX_EXPANDED_WORKED_FOR_KEYS) {
    const oldest = expandedWorkedForKeys.values().next().value;
    if (oldest === undefined) break;
    expandedWorkedForKeys.delete(oldest);
  }
  expandedWorkedForKeys.add(key);
}

export function resetWorkedForExpandedState() {
  expandedWorkedForKeys.clear();
}

const SECRET_KEY_RE = /(token|cookie|authorization|api[_-]?key|secret|password)/i;
const SECRET_INLINE_RE = /\b(authorization|cookie|api[_-]?key|token|secret|password)\s*[:=]\s*([^\s,;'"`]+)/gi;
const BEARER_INLINE_RE = /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/g;

function redactSecretText(text) {
  return String(text || "")
    .replace(BEARER_INLINE_RE, "Bearer [REDACTED]")
    .replace(SECRET_INLINE_RE, "$1=[REDACTED]");
}

function redactSecretsValue(val, depth = 0) {
  if (val === null || val === undefined) return val;
  if (depth > 6) return "[TRUNCATED]";
  if (typeof val === "string") return redactSecretText(val);
  if (Array.isArray(val)) return val.map((item) => redactSecretsValue(item, depth + 1));
  if (typeof val === "object") {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = SECRET_KEY_RE.test(k) ? "[REDACTED]" : redactSecretsValue(v, depth + 1);
    }
    return out;
  }
  return val;
}

function formatToolArgsPreview(tc) {
  if (!tc || typeof tc !== "object") return "";
  const rawArgs = tc.args ?? tc.arguments ?? tc.input ?? tc.params ?? null;
  if (rawArgs === null || rawArgs === undefined) return "";
  if (typeof rawArgs === "string") return redactSecretText(rawArgs).trim().slice(0, 240);
  if (typeof rawArgs === "object") {
    const keys = Object.keys(rawArgs);
    if (keys.length === 0) return "";
    try {
      const safe = redactSecretsValue(rawArgs);
      const json = JSON.stringify(safe, null, 2);
      return json.length > 360 ? `${json.slice(0, 357)}...` : json;
    } catch {
      return keys.join(", ");
    }
  }
  return redactSecretText(String(rawArgs));
}

const STEP_ICON_TERMINAL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 opacity-75"><path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H160v400Zm140-40-56-56 103-104-104-104 57-56 160 160-160 160Zm180 0v-80h240v80H480Z"/></svg>';
const STEP_ICON_FILE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 opacity-75"><path d="M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z"/></svg>';
const STEP_ICON_EDIT_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 opacity-75"><path d="M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Z"/></svg>';
const STEP_ICON_SEARCH_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 opacity-75"><path d="M784-120 532-372q-30 24-69 38t-83 14q-109 0-184.5-75.5T120-580q0-109 75.5-184.5T380-840q109 0 184.5 75.5T640-580q0 44-14 83t-38 69l252 252-56 56ZM380-400q75 0 127.5-52.5T560-580q0-75-52.5-127.5T380-760q-75 0-127.5 52.5T200-580q0 75 52.5 127.5T380-400Z"/></svg>';
const STEP_ICON_BOARD_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 opacity-75"><path d="M240-400h320v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Z"/></svg>';
const STEP_ICON_TOOL_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 opacity-75"><path d="M756-120 537-339l84-84 219 219-84 84Zm-552 0-84-84 276-276-68-68-28 28-51-51v82l-28 28-121-121 28-28h82l-50-50 142-142q20-20 43-29t47-9q24 0 47 9t43 29l-92 92 50 50-28 28 68 68 90-90q-4-11-6.5-23t-2.5-24q0-59 40.5-99.5T701-841q15 0 28.5 3t27.5 9l-99 99 72 72 99-99q7 14 9.5 27.5T841-701q0 59-40.5 99.5T701-561q-12 0-24-2t-23-7L204-120Z"/></svg>';

function baseNameOfPath(p) {
  const s = String(p || "").trim().replace(/[?#].*$/, "");
  if (!s) return "";
  const parts = s.split(/[\\/]/).filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : s;
}

function unquoteArg(v) {
  let s = String(v || "").trim();
  for (let i = 0; i < 4; i++) {
    if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
      try {
        const p = JSON.parse(s);
        if (typeof p === "string") {
          s = p.trim();
          continue;
        }
      } catch {
        s = s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\").trim();
        continue;
      }
    }
    if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
      s = s.slice(1, -1).replace(/\\'/g, "'").replace(/\\\\/g, "\\").trim();
      continue;
    }
    break;
  }
  s = s.replace(/^\\?"+/, "").replace(/\\?"+$/, "").replace(/\\"/g, '"').trim();
  return s;
}

function fileExtBadge(basename) {
  const m = String(basename || "").match(/\.([a-z0-9]+)$/i);
  if (!m) return "";
  const ext = m[1].toUpperCase();
  if (ext === "JSON") return "{}";
  if (ext.length <= 4) return ext;
  return "";
}

export function formatStepRowPresentation(tc) {
  const obj = typeof tc === "object" && tc ? tc : { name: String(tc || "tool") };
  const rawName = unquoteArg(obj.name || obj.tool || "tool") || "tool";
  const lower = rawName.toLowerCase();
  const args = (obj.args && typeof obj.args === "object")
    ? obj.args
    : ((obj.arguments && typeof obj.arguments === "object")
      ? obj.arguments
      : ((obj.input && typeof obj.input === "object") ? obj.input : {}));

  const targetPath = unquoteArg(obj.path || args.Path || args.path || args.TargetFile || args.AbsolutePath || args.file || "");
  const targetBase = baseNameOfPath(targetPath);
  const startLine = Number(obj.startLine || args.StartLine || 0) || 0;
  const endLine = Number(obj.endLine || args.EndLine || 0) || 0;
  const lineRange = startLine > 0 ? (endLine > startLine ? ` #L${startLine}-${endLine}` : ` #L${startLine}`) : "";
  const extBadge = fileExtBadge(targetBase);
  const summaryText = redactSecretText(unquoteArg(obj.toolSummary || obj.tool_summary || args.toolSummary || args.tool_summary || obj.summary || obj.label || "")).trim();
  const cmd = redactSecretText(unquoteArg(summaryText || obj.command || args.CommandLine || args.command || args.cmd || "")).trim();
  const query = redactSecretText(unquoteArg(args.Query || args.query || args.Pattern || args.pattern || summaryText)).trim();
  const isStepRunning = /^(?:running|in_progress|active)$/i.test(String(obj.status || obj.state || "").trim());

  /* Real Antigravity Worked-for rows have zero invented left-side icons */
  if (lower === "read_board") {
    const lbl = typeof obj.message_count === "number" ? formatBoardReadStatus(obj.message_count, "board") : "Read board";
    return { icon: "", label: lbl, filePath: "" };
  }
  if (lower === "post_message") {
    return { icon: "", label: "Posted to board", filePath: "" };
  }
  if (lower === "swarm" || lower.startsWith("swarm_")) {
    return { icon: "", label: summaryText ? `Swarm ${summaryText}` : "Swarm action", filePath: "" };
  }
  if (lower === "enter_plan_mode") {
    return { icon: "", label: summaryText ? `Entered plan mode: ${summaryText}` : "Entered plan mode", filePath: "" };
  }
  if (lower === "exit_plan_mode" || lower === "update_plan") {
    return { icon: "", label: summaryText ? `Updated plan: ${summaryText}` : "Updated plan", filePath: "" };
  }
  if (lower === "update_steps" || lower === "update_focus") {
    return { icon: "", label: summaryText ? `Updated steps: ${summaryText}` : "Updated steps", filePath: "" };
  }
  if (lower === "run_command" || lower === "bash" || lower.includes("terminal") || lower === "command") {
    const shortCmd = cmd ? (cmd.length > 72 ? `${cmd.slice(0, 69)}...` : cmd) : "";
    const verb = isStepRunning ? "Running" : "Ran";
    if (shortCmd) {
      const hasLeadingVerb = isStepRunning && /^running\s+/i.test(shortCmd);
      return { icon: "", label: hasLeadingVerb ? shortCmd : `${verb} ${shortCmd}`, filePath: "" };
    }
    return { icon: "", label: `${verb} command`, filePath: "" };
  }
  if (lower === "read_file" || lower === "view_file" || lower.startsWith("view_file") || lower === "read") {
    const bPrefix = extBadge ? `${extBadge} ` : "";
    return { icon: "", label: targetBase ? `Analyzed ${bPrefix}${targetBase}${lineRange}` : "Analyzed file", filePath: targetPath, fileBase: targetBase };
  }
  if (lower === "edit_file" || lower === "write_file" || lower.includes("replace_file") || lower.includes("edit") || lower.includes("write")) {
    const bPrefix = extBadge ? `${extBadge} ` : "";
    return { icon: "", label: targetBase ? `Edited ${bPrefix}${targetBase}` : "Edited file", filePath: targetPath, fileBase: targetBase };
  }
  if (lower.includes("grep") || lower.includes("search") || lower.includes("find") || lower.includes("list_dir")) {
    const shortQ = query ? (query.length > 56 ? `${query.slice(0, 53)}...` : query) : "workspace";
    return { icon: "", label: `Searched ${shortQ}`, filePath: "" };
  }
  if (lower.includes("browser") || lower.includes("open_url") || lower.includes("read_url")) {
    return { icon: "", label: summaryText ? `Browsed ${summaryText}` : "Browsed page", filePath: "" };
  }
  if (lower === "schedule" || lower === "manage_task") {
    return { icon: "", label: summaryText ? `Task: ${summaryText}` : "Managed task", filePath: "" };
  }
  if (lower === "call_mcp_tool" || lower.startsWith("mcp_") || obj.server || args.ServerName || args.server) {
    const srv = String(obj.server || args.ServerName || args.server || "").trim();
    const tName = String(obj.tool_name || args.ToolName || args.tool || (lower === "call_mcp_tool" ? "" : rawName.replace(/^mcp_/, ""))).trim();
    if (srv && tName) return { icon: "", label: `Called ${srv}/${tName}`, filePath: "" };
    if (tName) return { icon: "", label: `Called ${tName}`, filePath: "" };
    return { icon: "", label: "Called MCP tool", filePath: "" };
  }
  const human = rawName.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
  const detail = targetBase || (summaryText ? summaryText.slice(0, 64) : "");
  return { icon: "", label: detail ? `${human} ${detail}` : human, filePath: targetPath, fileBase: targetBase };
}

function classifyToolCallCategory(tc) {
  const rawName = String((typeof tc === "string" ? tc : (tc?.name || tc?.tool)) || "tool").toLowerCase();
  if (rawName === "read_board" || rawName === "post_message" || rawName === "swarm" || rawName.startsWith("swarm_")) {
    return "swarm";
  }
  if (rawName === "run_command" || rawName === "bash" || rawName.includes("terminal") || rawName === "command") {
    return "command";
  }
  if (rawName === "edit_file" || rawName === "write_file" || rawName.includes("replace_file") || rawName.includes("edit") || rawName.includes("write")) {
    return "edit";
  }
  if (rawName === "read_file" || rawName === "view_file" || rawName.startsWith("view_file") || rawName === "read" ||
      rawName.includes("grep") || rawName.includes("search") || rawName.includes("find") || rawName.includes("list")) {
    return "explore";
  }
  return "other";
}

export function groupToolCallsForSummary(toolCalls) {
  const list = Array.isArray(toolCalls) ? toolCalls : [];
  if (list.length === 0) return [];
  /* Group consecutive tool calls into verbatim Antigravity nested collapsible summaries with accurate counts */
  const groups = [];
  for (const tc of list) {
    const cat = classifyToolCallCategory(tc);
    const bucket = (cat === "explore" || cat === "command") ? "explore_cmd" : cat;
    const prev = groups.length > 0 ? groups[groups.length - 1] : null;
    if (prev && prev.bucket === bucket) {
      prev.items.push(tc);
      prev.cats.add(cat);
    } else {
      groups.push({ bucket, cats: new Set([cat]), items: [tc] });
    }
  }
  return groups.map((g, idx) => {
    const n = g.items.length;
    let label = "";
    if (g.bucket === "explore_cmd") {
      let exploreFiles = 0;
      let searches = 0;
      let cmds = 0;
      const seenPaths = new Set();
      for (const item of g.items) {
        const c = classifyToolCallCategory(item);
        if (c === "command") {
          cmds++;
        } else {
          const nm = String((typeof item === "string" ? item : (item?.name || item?.tool)) || "").toLowerCase();
          const args = (item && typeof item === "object" && (item.args || item.arguments || item.input)) || {};
          const p = (item && typeof item === "object" && item.path) || args.Path || args.path || args.TargetFile || args.AbsolutePath || "";
          if (nm.includes("grep") || nm.includes("search") || nm.includes("find")) {
            searches++;
          } else {
            if (p) seenPaths.add(String(p));
            exploreFiles++;
          }
        }
      }
      const uniqueFiles = seenPaths.size > 0 ? seenPaths.size : exploreFiles;
      const parts = [];
      if (uniqueFiles > 0) parts.push(uniqueFiles === 1 ? "Explored 1 file" : `Explored ${uniqueFiles} files`);
      if (searches > 0) parts.push(searches === 1 ? (parts.length ? "1 search" : "Searched 1 query") : (parts.length ? `${searches} searches` : `Searched ${searches} queries`));
      if (cmds > 0) parts.push(cmds === 1 ? (parts.length ? "ran 1 command" : "Ran 1 command") : (parts.length ? `ran ${cmds} commands` : `Ran ${cmds} commands`));
      label = parts.length > 0 ? parts.join(", ") : `Explored ${n} steps`;
    } else if (g.bucket === "edit") {
      const seenEditPaths = new Set();
      for (const item of g.items) {
        const args = (item && typeof item === "object" && (item.args || item.arguments || item.input)) || {};
        const p = (item && typeof item === "object" && item.path) || args.Path || args.path || args.TargetFile || "";
        if (p) seenEditPaths.add(String(p));
      }
      const cnt = seenEditPaths.size > 0 ? seenEditPaths.size : n;
      label = cnt === 1 ? "Edited 1 file" : `Edited ${cnt} files`;
    } else if (g.bucket === "swarm") {
      label = n === 1 ? formatStepRowPresentation(g.items[0]).label : `Swarm actions (${n})`;
    } else {
      label = n === 1 ? formatStepRowPresentation(g.items[0]).label : `Tool actions (${n})`;
    }
    return { label, items: g.items, groupIndex: idx };
  });
}

const ICON_CMD_ERROR_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0"><path d="M480-280q17 0 28.5-11.5T520-320q0-17-11.5-28.5T480-360q-17 0-28.5 11.5T440-320q0 17 11.5 28.5T480-280Zm-40-160h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"/></svg>';

function formatShortCwdBreadcrumb(cwd) {
  const raw = String(cwd || "").trim();
  if (!raw) return "";
  const homeNorm = raw.replace(/^\/home\/[^/]+(?=\/|$)/, "~").replace(/^\/Users\/[^/]+(?=\/|$)/, "~");
  if (homeNorm.length <= 24) return homeNorm;
  const parts = homeNorm.split("/").filter(Boolean);
  if (parts.length <= 2) return homeNorm;
  return `.../${parts.slice(-2).join("/")}`;
}

function extractCommandCallDetails(tc) {
  const obj = typeof tc === "object" && tc ? tc : { name: String(tc || "tool") };
  const args = (obj.args && typeof obj.args === "object")
    ? obj.args
    : ((obj.arguments && typeof obj.arguments === "object")
      ? obj.arguments
      : ((obj.input && typeof obj.input === "object") ? obj.input : {}));
  const summary = redactSecretText(unquoteArg(obj.toolSummary || args.toolSummary || obj.summary || obj.label || "")).trim();
  const explicitCmd = redactSecretText(unquoteArg(obj.commandLine || obj.command || args.CommandLine || args.commandLine || args.command || args.cmd || "")).trim();
  const commandLine = explicitCmd || summary;
  const cwd = unquoteArg(obj.cwd || args.Cwd || args.cwd || args.workdir || args.workingDirectory || "").trim();
  const shortCwd = formatShortCwdBreadcrumb(cwd);
  const rawOut = obj.output ?? obj.result ?? obj.combinedOutput?.full ?? obj.combinedOutput?.truncated ?? obj.stdout ?? obj.stderr ?? "";
  const output = redactSecretText(String(rawOut || "")).trim().slice(0, 4000);
  const rawExit = obj.exitCode ?? obj.exit_code ?? obj.returnCode ?? obj.return_code ?? args.exitCode;
  const exitCode = (rawExit !== null && rawExit !== undefined && rawExit !== "" && Number.isFinite(Number(rawExit)))
    ? Number(rawExit)
    : null;
  const hasCardBody = Boolean(explicitCmd || cwd || output || exitCode !== null);
  return { summary, commandLine, explicitCmd, cwd, shortCwd, output, exitCode, hasCardBody };
}

function buildRunCommandStepRow(tc) {
  const info = extractCommandCallDetails(tc);
  const rowWrap = document.createElement("div");
  rowWrap.className = "csg-worked-for-tool-row csg-run-command-step flex flex-col";
  rowWrap.setAttribute("data-test" + "id", "run-command-step");

  const verb = (info.summary || info.commandLine) ? "Ran" : "Ran command";
  const detailText = info.summary && info.summary !== info.commandLine
    ? info.summary
    : (info.commandLine.length > 72 ? `${info.commandLine.slice(0, 69)}...` : info.commandLine);
  const isMonoDetail = !info.summary || info.summary === info.commandLine;
  const tooltip = info.summary && info.commandLine && info.summary !== info.commandLine
    ? `${info.summary} - ${info.commandLine}`
    : (info.commandLine || info.summary || "Ran command");

  const head = document.createElement(info.hasCardBody ? "button" : "div");
  if (info.hasCardBody) {
    head.type = "button";
    head.setAttribute("aria-expanded", "false");
    head.setAttribute("data-state", "closed");
    head.setAttribute("data-csg-cmd-toggle", "1");
    head.dataset.csgCollapsibleBound = "1";
    head.dataset.csgToggleBound = "1";
  }
  head.title = tooltip;
  head.className = "csg-worked-for-tool-head flex items-center gap-1.5 text-muted-foreground min-w-0 w-full text-left bg-transparent border-0" +
    (info.hasCardBody ? " cursor-pointer hover:text-foreground" : "");

  const detailCls = isMonoDetail
    ? "truncate min-w-0 font-mono text-compact mt-px ml-px text-muted-foreground"
    : "truncate min-w-0";
  head.innerHTML =
    `<span class="shrink-0">${escapeHtml(verb)}</span>` +
    (detailText ? `<span class="${detailCls}">${escapeHtml(detailText)}</span>` : "") +
    (info.hasCardBody ? `<span class="inline-flex shrink-0 items-center">${ICON_WORKED_FOR_CHEVRON_SVG}</span>` : "");
  rowWrap.appendChild(head);

  if (info.hasCardBody) {
    const drawer = document.createElement("div");
    drawer.className = "csg-collapsible-body grid grid-rows-[0fr] opacity-0 pointer-events-none transition-[grid-template-rows,opacity] duration-150 ease-out hidden";
    drawer.setAttribute("data-open", "false");
    drawer.hidden = true;

    const drawerInner = document.createElement("div");
    drawerInner.className = "csg-collapsible-inner overflow-hidden min-h-0 flex flex-col py-0.5";

    const card = document.createElement("div");
    card.className = "csg-command-card flex flex-col overflow-hidden rounded-lg border border-border shadow-sm group/run-command bg-background mt-0.5";
    card.setAttribute("data-test" + "id", "run-command-card");

    const cmdHdr = document.createElement("div");
    cmdHdr.className = "csg-command-header flex grow items-start justify-between px-2 py-1 relative cursor-default";

    const cmdPre = document.createElement("pre");
    cmdPre.className = "csg-command-line max-h-[120px] flex-1 overflow-y-auto whitespace-pre-wrap break-all font-mono text-sm m-0";
    if (info.shortCwd) {
      const cwdSpan = document.createElement("span");
      cwdSpan.className = "csg-command-cwd min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-mono text-muted-foreground";
      cwdSpan.title = info.cwd;
      cwdSpan.textContent = info.shortCwd;
      cmdPre.appendChild(cwdSpan);
    }
    const promptSpan = document.createElement("span");
    promptSpan.className = "csg-command-prompt text-muted-foreground";
    promptSpan.textContent = info.shortCwd ? " $ " : "$ ";
    cmdPre.appendChild(promptSpan);
    const cmdTextSpan = document.createElement("span");
    cmdTextSpan.className = "csg-command-text text-foreground";
    cmdTextSpan.textContent = info.commandLine;
    cmdPre.appendChild(cmdTextSpan);
    cmdHdr.appendChild(cmdPre);

    const actions = document.createElement("div");
    const isErr = info.exitCode !== null && info.exitCode !== 0;
    actions.className = "csg-command-actions absolute top-[3px] right-[3px] flex items-center gap-1 pl-6 transition-all duration-150";
    if (isErr) actions.setAttribute("data-has-error", "1");

    if (info.commandLine) {
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "csg-command-copy cursor-pointer inline-flex items-center justify-center rounded-md p-1 text-secondary-foreground hover:text-foreground pointer-events-auto bg-transparent border-0";
      copyBtn.setAttribute("data-csg-action", "chat.command.copy");
      copyBtn.setAttribute("data-command", info.commandLine);
      copyBtn.setAttribute("aria-label", "Copy command");
      copyBtn.setAttribute("title", "Copy command");
      copyBtn.dataset.csgCopyBound = "1";
      copyBtn.innerHTML = ICON_COPY_SVG;
      copyBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const showCmdCopied = (ok) => {
          if (copyBtn.__csgCopyResetTimer) clearTimeout(copyBtn.__csgCopyResetTimer);
          if (ok) {
            copyBtn.innerHTML = ICON_CHECK_SVG;
            copyBtn.setAttribute("aria-label", "Copied");
            copyBtn.setAttribute("title", "Copied");
            copyBtn.dataset.copied = "1";
            copyBtn.classList.add("is-copied");
          }
          copyBtn.__csgCopyResetTimer = setTimeout(() => {
            copyBtn.__csgCopyResetTimer = null;
            copyBtn.innerHTML = ICON_COPY_SVG;
            copyBtn.setAttribute("aria-label", "Copy command");
            copyBtn.setAttribute("title", "Copy command");
            delete copyBtn.dataset.copied;
            copyBtn.classList.remove("is-copied");
          }, 1500);
        };
        const fallbackCmdCopy = () => {
          try {
            const ta = document.createElement("textarea");
            ta.value = info.commandLine;
            ta.setAttribute("readonly", "");
            ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand("copy");
            ta.remove();
            return Boolean(ok);
          } catch (_) {
            return false;
          }
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(info.commandLine).then(
            () => showCmdCopied(true),
            () => showCmdCopied(fallbackCmdCopy())
          );
        } else {
          showCmdCopied(fallbackCmdCopy());
        }
      });
      actions.appendChild(copyBtn);
    }

    if (info.exitCode !== null) {
      const exitEl = document.createElement("span");
      exitEl.className = isErr
        ? "csg-command-exit is-error inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-error"
        : "csg-command-exit inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-muted-foreground";
      exitEl.setAttribute("data-exit-code", String(info.exitCode));
      exitEl.title = `Exit code ${info.exitCode}`;
      exitEl.innerHTML = `${isErr ? ICON_CMD_ERROR_SVG : ""}<span>exit ${info.exitCode}</span>`;
      actions.appendChild(exitEl);
    }

    cmdHdr.appendChild(actions);
    card.appendChild(cmdHdr);

    if (info.output) {
      const outWrap = document.createElement("div");
      outWrap.className = "csg-command-output-wrap pt-1 border-t border-border";
      const outPre = document.createElement("pre");
      outPre.className = "csg-command-output relative max-h-[200px] overflow-y-auto whitespace-pre-wrap break-all px-2 py-1 font-mono text-sm text-muted-foreground m-0";
      outPre.textContent = info.output;
      outWrap.appendChild(outPre);
      card.appendChild(outWrap);
    }

    drawerInner.appendChild(card);
    drawer.appendChild(drawerInner);

    const rowChev = head.querySelector("svg.csg-wf-chevron");
    head.addEventListener("click", () => {
      const isOpen = head.getAttribute("aria-expanded") !== "true";
      setCollapsiblePanelState(drawer, isOpen);
      head.setAttribute("aria-expanded", isOpen ? "true" : "false");
      head.setAttribute("data-state", isOpen ? "open" : "closed");
      if (rowChev) {
        rowChev.classList.toggle("rotate-90", isOpen);
        rowChev.classList.toggle("text-secondary-foreground", isOpen);
      }
    });
    rowWrap.appendChild(drawer);
  }

  return rowWrap;
}

function buildNestedToolGroupRow(group, parentStateKey = "") {
  /* Verbatim parity/dom/live_rip/chat_thread.html tool-group-collapsible with preserved expansion state */
  const subKey = `${parentStateKey}:grp:${group.groupIndex ?? 0}:${group.label}`;
  const initialOpen = expandedWorkedForKeys.has(subKey);

  const wrap = document.createElement("div");
  wrap.className = "relative";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-label", group.label);
  btn.setAttribute("aria-expanded", initialOpen ? "true" : "false");
  btn.setAttribute("data-state", initialOpen ? "open" : "closed");
  btn.dataset.csgCollapsibleBound = "1";
  btn.dataset.csgToggleBound = "1";
  btn.setAttribute("data-test" + "id", "tool-group-collapsible");
  btn.className = "group flex items-center gap-1 text-left tabular-nums select-none cursor-pointer w-full text-muted-foreground hover:text-foreground transition-colors bg-transparent border-0";

  const lbl = document.createElement("span");
  lbl.className = "text-muted-foreground truncate min-w-0";
  lbl.textContent = group.label;
  btn.appendChild(lbl);

  const chevWrap = document.createElement("span");
  chevWrap.className = "inline-flex shrink-0 items-center";
  chevWrap.innerHTML = ICON_WORKED_FOR_CHEVRON_SVG;
  const chevSvg = chevWrap.firstElementChild;
  if (chevSvg && initialOpen) {
    chevSvg.classList.add("rotate-90", "text-secondary-foreground");
  }
  btn.appendChild(chevWrap);
  wrap.appendChild(btn);

  const subPanel = document.createElement("div");
  subPanel.className = "csg-collapsible-body grid transition-[grid-template-rows,opacity] duration-150 ease-out " +
    (initialOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none hidden");
  subPanel.setAttribute("data-open", initialOpen ? "true" : "false");
  subPanel.hidden = !initialOpen;

  const subPanelInner = document.createElement("div");
  subPanelInner.className = "csg-collapsible-inner overflow-hidden min-h-0 flex flex-col gap-0.5 pl-4";

  for (const tc of group.items) {
    if (classifyToolCallCategory(tc) === "command") {
      subPanelInner.appendChild(buildRunCommandStepRow(tc));
      continue;
    }
    const pres = formatStepRowPresentation(tc);
    const argsPreview = formatToolArgsPreview(tc);
    const resultPreview = typeof tc === "object" && (tc?.result || tc?.output)
      ? redactSecretText(String(tc.result || tc.output)).trim().slice(0, 240)
      : "";
    const hasDrawer = Boolean(argsPreview || resultPreview);

    const rowWrap = document.createElement("div");
    rowWrap.className = "csg-worked-for-tool-row flex flex-col";

    const head = document.createElement(hasDrawer ? "button" : "div");
    if (hasDrawer) {
      head.type = "button";
      head.setAttribute("aria-expanded", "false");
    }
    head.className = "csg-worked-for-tool-head flex items-center gap-1.5 text-muted-foreground min-w-0 w-full text-left bg-transparent border-0" +
      (hasDrawer ? " cursor-pointer hover:text-foreground" : "");
    const iconHtml = pres.icon ? `<span class="inline-flex shrink-0 items-center opacity-75">${pres.icon}</span>` : "";
    let labelHtml = `<span class="truncate min-w-0">${escapeHtml(pres.label)}</span>`;
    if (pres.filePath && pres.fileBase) {
      const baseIdx = pres.label.indexOf(pres.fileBase);
      if (baseIdx >= 0) {
        const rawVerb = pres.label.slice(0, baseIdx).trim();
        const suffix = pres.label.slice(baseIdx + pres.fileBase.length).trim();
        const extRaw = (pres.fileBase.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || "";
        const extMetaMap = {
          js: { glyph: "JS", color: "#e8b931" },
          mjs: { glyph: "JS", color: "#e8b931" },
          cjs: { glyph: "JS", color: "#e8b931" },
          jsx: { glyph: "JS", color: "#e8b931" },
          ts: { glyph: "TS", color: "#3178c6" },
          tsx: { glyph: "TS", color: "#3178c6" },
          c: { glyph: "C", color: "#659ad2" },
          h: { glyph: "H", color: "#659ad2" },
          cpp: { glyph: "C+", color: "#659ad2" },
          cc: { glyph: "C+", color: "#659ad2" },
          css: { glyph: "#", color: "#38bdf8" },
          scss: { glyph: "#", color: "#38bdf8" },
          json: { glyph: "{}", color: "#eab308" },
          md: { glyph: "M", color: "#60a5fa" },
          html: { glyph: "<>", color: "#f97316" },
          astro: { glyph: "<>", color: "#f97316" },
          sh: { glyph: "$", color: "#22c55e" },
          py: { glyph: "PY", color: "#3b82f6" },
          rs: { glyph: "RS", color: "#fb923c" },
        };
        const extBadgeText = fileExtBadge(pres.fileBase);
        let verb = rawVerb;
        if (extBadgeText && verb.toUpperCase().endsWith(" " + extBadgeText.toUpperCase())) {
          verb = verb.slice(0, verb.length - extBadgeText.length).trim();
        } else if (extBadgeText && verb.toUpperCase() === extBadgeText.toUpperCase()) {
          verb = "";
        }
        const meta = extMetaMap[extRaw] || null;
        const badgeHtml = meta
          ? `<span class="inline-flex shrink-0 items-center justify-center font-mono font-bold select-none" style="font-size:9px;line-height:1;min-width:13px;color:${meta.color};" aria-hidden="true">${escapeHtml(meta.glyph)}</span>`
          : "";
        const fileHref = pres.filePath.startsWith("file://") ? pres.filePath : `file://${pres.filePath}`;
        const suffixHtml = suffix ? `<span class="shrink-0 text-muted-foreground text-xs">${escapeHtml(suffix)}</span>` : "";
        labelHtml =
          (verb ? `<span class="shrink-0">${escapeHtml(verb)}</span>` : "") +
          `<a href="${escapeHtml(fileHref)}" data-file-uri="${escapeHtml(fileHref)}" class="csg-file-link inline-pill inline-flex items-center gap-1 rounded px-1 text-link no-underline hover:bg-secondary truncate min-w-0" style="text-decoration:none;color:var(--agy-theme-link,#d8716c);" title="${escapeHtml(pres.filePath)}">` +
          badgeHtml +
          `<bdi class="context-scope-mention truncate">${escapeHtml(pres.fileBase)}</bdi></a>` +
          suffixHtml;
      }
    }
    head.innerHTML =
      `${iconHtml}${labelHtml}` +
      (hasDrawer ? `<span class="inline-flex shrink-0 items-center">${ICON_WORKED_FOR_CHEVRON_SVG}</span>` : "");
    if (pres.filePath) wireInteractivePills(head);
    rowWrap.appendChild(head);

    if (hasDrawer) {
      const drawer = document.createElement("div");
      drawer.className = "csg-collapsible-body grid grid-rows-[0fr] opacity-0 pointer-events-none transition-[grid-template-rows,opacity] duration-150 ease-out hidden";
      drawer.setAttribute("data-open", "false");
      drawer.hidden = true;
      const drawerInner = document.createElement("div");
      drawerInner.className = "csg-collapsible-inner overflow-hidden min-h-0 flex flex-col gap-1 pl-3 py-1";
      if (argsPreview) {
        const pre = document.createElement("pre");
        pre.className = "csg-worked-for-args font-mono text-xs text-muted-foreground whitespace-pre-wrap m-0";
        pre.textContent = argsPreview;
        drawerInner.appendChild(pre);
      }
      if (resultPreview) {
        const resEl = document.createElement("div");
        resEl.className = "csg-worked-for-result font-mono text-xs text-muted-foreground whitespace-pre-wrap";
        resEl.textContent = resultPreview;
        drawerInner.appendChild(resEl);
      }
      drawer.appendChild(drawerInner);
      const rowChev = head.querySelector("svg.csg-wf-chevron");
      head.addEventListener("click", () => {
        const isOpen = head.getAttribute("aria-expanded") !== "true";
        setCollapsiblePanelState(drawer, isOpen);
        head.setAttribute("aria-expanded", isOpen ? "true" : "false");
        head.setAttribute("data-state", isOpen ? "open" : "closed");
        if (rowChev) {
          rowChev.classList.toggle("rotate-90", isOpen);
          rowChev.classList.toggle("text-secondary-foreground", isOpen);
        }
      });
      rowWrap.appendChild(drawer);
    }

    subPanelInner.appendChild(rowWrap);
  }

  subPanel.appendChild(subPanelInner);

  btn.addEventListener("click", () => {
    const isOpen = btn.getAttribute("aria-expanded") !== "true";
    setCollapsiblePanelState(subPanel, isOpen);
    btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    btn.setAttribute("data-state", isOpen ? "open" : "closed");
    if (chevSvg) {
      chevSvg.classList.toggle("rotate-90", isOpen);
      chevSvg.classList.toggle("text-secondary-foreground", isOpen);
    }
    if (isOpen) recordExpandedWorkedForKey(subKey);
    else expandedWorkedForKeys.delete(subKey);
  });

  wrap.appendChild(subPanel);
  return wrap;
}

function isThinkingToolCall(tc) {
  const n = typeof tc === "string" ? tc : String(tc?.name || tc?.tool || tc?.kind || "");
  return /^(?:thinking|thought)$/i.test(n.trim());
}

function buildWorkedForCollapsible(summaryText, _thinkingText, toolCalls, stateKey = "") {
  /* Verbatim parity/dom/live_rip/chat_thread.html worked-for-collapsible + main.js J0 animation */
  const resolvedSummary = String(summaryText || "").trim() || (
    Array.isArray(toolCalls) && toolCalls.length
      ? (toolCalls.length === 1 ? "Ran 1 tool" : `Ran ${toolCalls.length} tools`)
      : "Worked for 1s"
  );
  const key = stateKey || `${resolvedSummary}`;
  const initialOpen = expandedWorkedForKeys.has(key);

  const wrap = document.createElement("div");
  wrap.className = "relative";

  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("aria-expanded", initialOpen ? "true" : "false");
  btn.setAttribute("data-state", initialOpen ? "open" : "closed");
  btn.dataset.csgCollapsibleBound = "1";
  btn.dataset.csgToggleBound = "1";
  btn.setAttribute("data-test" + "id", "worked-for-collapsible");
  btn.setAttribute("data-worked-for-key", key);
  btn.className = "group flex items-center gap-1 text-left text-base px-2 min-h-8 py-1 rounded-lg tabular-nums select-none cursor-pointer w-full text-foreground hover:bg-muted transition-[opacity,background-color] bg-transparent border-0";

  const lbl = document.createElement("span");
  lbl.className = "text-muted-foreground truncate min-w-0";
  lbl.textContent = resolvedSummary;
  btn.appendChild(lbl);

  const chevWrap = document.createElement("span");
  chevWrap.className = "inline-flex shrink-0 items-center";
  chevWrap.innerHTML = ICON_WORKED_FOR_CHEVRON_SVG;
  const chevSvg = chevWrap.firstElementChild;
  if (chevSvg && initialOpen) {
    chevSvg.classList.add("rotate-90", "text-secondary-foreground");
  }
  btn.appendChild(chevWrap);
  wrap.appendChild(btn);

  /* Verbatim expanded container from parity/dom/live_rip/chat_thread.html with smooth J0/grid transition */
  const panel = document.createElement("div");
  panel.className = "csg-collapsible-body grid overflow-y-auto outline-none focus-visible:ring-1 focus-visible:ring-ring rounded bleed-contain pl-3 transition-[grid-template-rows,opacity] duration-150 ease-out " +
    (initialOpen ? "grid-rows-[1fr] opacity-100 mt-0.5 mb-1 pt-0.5" : "grid-rows-[0fr] opacity-0 pointer-events-none hidden");
  panel.setAttribute("data-open", initialOpen ? "true" : "false");
  panel.hidden = !initialOpen;

  const panelInner = document.createElement("div");
  panelInner.className = "csg-collapsible-inner overflow-hidden min-h-0";
  const stepRows = document.createElement("div");
  stepRows.setAttribute("data-step-rows", "true");
  stepRows.className = "flex flex-col gap-0.5";

  /* Wave 49b addendum (#2625): NEVER render raw thinking prose or Thinking step rows */
  const filteredTools = Array.isArray(toolCalls)
    ? toolCalls.filter((tc) => tc && !isThinkingToolCall(tc))
    : [];

  if (filteredTools.length > 0) {
    const groups = groupToolCallsForSummary(filteredTools);
    for (const grp of groups) {
      stepRows.appendChild(buildNestedToolGroupRow(grp, key));
    }
  } else {
    const fallback = document.createElement("div");
    fallback.className = "text-xs text-muted-foreground px-2 py-1";
    fallback.textContent = summaryText;
    stepRows.appendChild(fallback);
  }

  panelInner.appendChild(stepRows);
  panel.appendChild(panelInner);

  btn.addEventListener("click", () => {
    const open = btn.getAttribute("aria-expanded") !== "true";
    setCollapsiblePanelState(panel, open);
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.setAttribute("data-state", open ? "open" : "closed");
    if (chevSvg) {
      chevSvg.classList.toggle("rotate-90", open);
      chevSvg.classList.toggle("text-secondary-foreground", open);
    }
    if (open) recordExpandedWorkedForKey(key);
    else expandedWorkedForKeys.delete(key);
    dispatchChatJs2Wasm(J2W_CHAT_NODE.toolGroupToggle, J2W_EV_CLICK, { open, key });
  });

  wrap.appendChild(panel);
  return wrap;
}

export function buildConversationViewShell(conversationId = "") {
  /* Verbatim parity/dom/live_rip/chat_thread.html @8216,27850,28938,109880,110340 */
  const view = document.createElement("div");
  view.setAttribute("tabindex", "-1");
  view.className = "w-full flex h-full min-h-0 flex-col items-center relative isolate outline-none overflow-y-auto";
  view.setAttribute("data-test" + "id", "conversation-view");
  view.setAttribute("data-overview-gutter-reserve", "true");
  view.setAttribute("data-media-drop-scope", "");
  if (conversationId) {
    view.setAttribute("data-cascade-id", conversationId);
    view.setAttribute("data-chat-drop-id", conversationId);
    view.setAttribute("data-quotable-pane-cascade-id", conversationId);
  }

  const host = document.createElement("div");
  host.className = "relative flex flex-col flex-1 grow h-full w-full min-h-0";
  host.setAttribute("data-autoscroll-overlay-host", "true");

  const viewport = document.createElement("div");
  viewport.setAttribute("tabindex", "-1");
  viewport.setAttribute("data-test" + "id", "autoscroll-viewport");
  viewport.className = "h-full overflow-y-auto overscroll-y-none min-h-0 w-full isolate outline-none scrollbar-hide pl-4";
  viewport.style.containerType = "size";

  const centerCol = document.createElement("div");
  centerCol.className = "mx-auto w-full";
  centerCol.style.maxWidth = "max(30vw, var(--max-conversation-width, 48rem))";

  const quotableRoot = document.createElement("div");
  quotableRoot.className = "relative w-full";
  quotableRoot.setAttribute("data-quotable-root", "true");

  const loadOlderWrap = document.createElement("div");
  loadOlderWrap.className = "relative h-0 w-full overflow-visible";

  const loadOlderBtn = document.createElement("button");
  loadOlderBtn.type = "button";
  loadOlderBtn.setAttribute("data-test" + "id", "load-older-messages-button");
  loadOlderBtn.setAttribute("aria-label", "Load older messages");
  loadOlderBtn.setAttribute("aria-disabled", "true");
  loadOlderBtn.className = "sr-only opacity-0 pointer-events-none";
  loadOlderBtn.textContent = "Load older messages";
  loadOlderWrap.appendChild(loadOlderBtn);
  quotableRoot.appendChild(loadOlderWrap);

  const thread = document.createElement("div");
  thread.className = "relative flex flex-col gap-y-1.5";
  const srLog = document.createElement("h1");
  srLog.className = "sr-only";
  srLog.textContent = "Conversation Log";
  thread.appendChild(srLog);
  quotableRoot.appendChild(thread);

  centerCol.appendChild(quotableRoot);
  viewport.appendChild(centerCol);

  const track = document.createElement("div");
  track.setAttribute("data-test" + "id", "overlay-scrollbar");
  track.setAttribute("data-overlay-scrollbar-track", "");
  track.setAttribute("data-orientation", "vertical");
  track.setAttribute("data-visible", "false");
  track.setAttribute("aria-hidden", "true");
  track.className = "group absolute top-0.5 bottom-0.5 right-0.5 w-2 pointer-events-none";
  const thumb = document.createElement("div");
  thumb.setAttribute("data-test" + "id", "overlay-scrollbar-thumb");
  thumb.className = "rounded-full bg-[rgba(128,128,128,0.38)] transition-[width,background-color] duration-150";
  track.appendChild(thumb);

  host.appendChild(viewport);
  host.appendChild(track);
  view.appendChild(host);
  return { view, viewport, thread, loadOlderBtn };
}

/* Wave 52 (ssr-ci-collapse-and-markdown.md GAP-01): mirror ssr_state.mjs collapsed CI Firehose and system message rules */
const SSR_CI_FIREHOSE_RE = /(?:^|\n)\s*###\s*`Fracital\/|\|\s*Verdict\s*\|\s*Risk\s*\|\s*Safe to Ship\s*\||\[CI RED\]|\[CI GREEN\]/i;
const SSR_SYSTEM_MSG_RE = /\[Cross-project message\]|\[board\]|<SYSTEM_MESSAGE>/i;

export function resolveSenderUuidLabel(label, titleMap = null) {
  const s = String(label || "").trim();
  /* Wave 74 + Wave 75: match full 36-char UUIDs AND backend-truncated UUID prefixes anywhere in label */
  const lookupUuid = (rawUuid) => {
    const uuid = String(rawUuid || "").toLowerCase().replace(/-+$/, "");
    if (!uuid) return "";
    if (titleMap && typeof titleMap.get === "function") {
      const exact = titleMap.get(uuid);
      if (exact) return exact;
      if (typeof titleMap.entries === "function") {
        for (const [k, v] of titleMap.entries()) {
          if (v && String(k).toLowerCase().startsWith(uuid)) return v;
        }
      }
    } else if (titleMap && typeof titleMap === "object") {
      if (titleMap[uuid]) return titleMap[uuid];
      for (const k of Object.keys(titleMap)) {
        if (titleMap[k] && k.toLowerCase().startsWith(uuid)) return titleMap[k];
      }
    }
    if (typeof window !== "undefined") {
      const lists = [
        window.__CSG_SSR_STATE__ && window.__CSG_SSR_STATE__.pinned,
        window.__CSG_SSR_STATE__ && window.__CSG_SSR_STATE__.conversations,
        window.csgSyncedConversations
      ];
      for (const arr of lists) {
        if (!Array.isArray(arr)) continue;
        for (const c of arr) {
          if (!c) continue;
          const cid = String(c.conversation_id || c.id || "").trim().toLowerCase();
          const title = String(c.title || "").trim();
          if (cid && title && (cid === uuid || cid.startsWith(uuid))) return title;
        }
      }
    }
    if (typeof document !== "undefined" && typeof document.querySelector === "function") {
      const el = document.querySelector(`#agy-browser-tabstrip [data-conversation-id="${uuid}"], #sidebar-pane [data-conversation-id="${uuid}"]`) ||
        document.querySelector(`#agy-browser-tabstrip [data-conversation-id^="${uuid}"], #sidebar-pane [data-conversation-id^="${uuid}"]`);
      if (el) {
        const titleEl = typeof el.querySelector === "function"
          ? el.querySelector(".agy-tab-title, .truncate")
          : null;
        const t = String(
          el.getAttribute("data-title") ||
          el.getAttribute("title") ||
          (titleEl ? titleEl.textContent : "") ||
          ""
        ).trim();
        if (t && !/^[0-9a-f]{8}(?:-[0-9a-f-]+)?$/i.test(t) && !/^Worked for\b/i.test(t)) return t;
      }
    }
    return "";
  };
  return s.replace(/\b(Message from\s+)([0-9a-f]{8}(?:-[0-9a-f-]{4,27})?)(?:\/[a-z0-9_-]+)?(?:\.{3})?/gi, (_, prefix, rawUuid) => {
    const resolved = lookupUuid(rawUuid);
    if (resolved) return `${prefix}${resolved}`;
    return `${prefix}${String(rawUuid).toLowerCase().slice(0, 8)}`;
  });
}

export function getCollapsedSystemLabel(turn, rawText, titleMap = null) {
  const text = String(rawText || "");
  const role = String(turn?.role || "").trim().toLowerCase();
  const kind = String(turn?.kind || "").trim().toLowerCase();
  /* Never collapse genuine assistant or user replies into CI Firehose / system disclosures */
  if ((role === "assistant" || role === "user") && kind !== "system" && kind !== "status" && kind !== "agent_message" && turn?.collapsible !== true) {
    return null;
  }
  const rawTitle = String(turn?.title || "").trim();
  const isGenericWatchdog = /^ci\s+watchdog$/i.test(rawTitle);
  const auditMatch = text.match(/([A-Za-z0-9._-]+\s+Audit:\s*[^\n\r|]+)/i);
  const extractedAudit = auditMatch ? auditMatch[1].replace(/[`*_]+$/g, "").trim() : "";
  const isCrossProject = /\[Cross-project message\]|^Cross-project message\b/im.test(text) || /^Cross-project message\b/i.test(rawTitle);
  if (isCrossProject) {
    const label = (rawTitle && !isGenericWatchdog && !/^system$/i.test(rawTitle)) ? rawTitle : "Cross-project message";
    return { kind: "system", label: resolveSenderUuidLabel(label, titleMap) };
  }
  if (extractedAudit && (!rawTitle || isGenericWatchdog)) {
    return { kind: "ci_firehose", label: resolveSenderUuidLabel(extractedAudit, titleMap) };
  }
  if (SSR_CI_FIREHOSE_RE.test(text)) {
    const label = (rawTitle && !isGenericWatchdog) ? rawTitle : "CI Firehose";
    return { kind: "ci_firehose", label: resolveSenderUuidLabel(label, titleMap) };
  }
  if (SSR_SYSTEM_MSG_RE.test(text) || role === "system" || kind === "system") {
    const label = (rawTitle && !isGenericWatchdog) ? rawTitle : "Message from system";
    return { kind: "system", label: resolveSenderUuidLabel(label, titleMap) };
  }
  return null;
}

const RICH_CONTENT_SEL = "img, pre, table, a, button.inline-pill, .csg-sticker-card";

function emptyDroppedTurn() {
  return (typeof document !== "undefined" && typeof document.createDocumentFragment === "function")
    ? document.createDocumentFragment()
    : null;
}

export function renderStreamTurnToElement(rawTurn, opts = {}) {
  const turn = normalizeStreamTurn(rawTurn, opts.index || 0);
  /* Wave 49b addendum (#2625) + Wave 75: drop all thinking/thought turns via empty DocumentFragment so shell_hydrate never falls through to renderMarkdownFallback */
  const rawKind = String(turn.kind || rawTurn?.kind || "").trim().toLowerCase();
  const rawTitle = String(turn.title || rawTurn?.title || "").trim().toLowerCase();
  if (rawKind === "thinking" || rawKind === "thought" || (rawKind === "status" && rawTitle === "thinking")) {
    return emptyDroppedTurn();
  }
  /* Wave 42b + Wave 55: handle <CONTEXT_SUMMARY> and strip goal markers before prose render */
  const ctxSummary = extractContextSummary(turn.content);
  const cleanContent = stripGoalMarkers(ctxSummary.hasSummary ? ctxSummary.remainder : turn.content);
  const trimmedText = (cleanContent || "").trim();
  const hasAttachments = turn.attachments && turn.attachments.length > 0;
  const hasArtifacts = (Array.isArray(turn.artifacts) && turn.artifacts.length > 0) ||
    (Array.isArray(rawTurn?.artifacts) && rawTurn.artifacts.length > 0);
  const nonThinkingTools = Array.isArray(turn.tool_calls)
    ? turn.tool_calls.filter((tc) => tc && !isThinkingToolCall(tc))
    : [];
  const hasTools = nonThinkingTools.length > 0;
  if (!trimmedText && !hasAttachments && !hasArtifacts && !hasTools && !turn.error && !ctxSummary.hasSummary && turn.role !== "user") {
    return emptyDroppedTurn();
  }
  const isToolTurn = rawKind === "tool" || (hasTools && !trimmedText && /^(?:tool execution|tool|worked)$/i.test(rawTitle));
  const hasStatusTitle = !isToolTurn && Boolean(turn.title && turn.title.trim()) &&
    (turn.kind === "status" || turn.kind === "agent_message" || turn.kind === "scheduled" || turn.kind === "automation" || turn.kind === "system" || (!trimmedText && !hasTools));
  const compactedIndices = Array.isArray(opts.compactedAtStepIndices) ? opts.compactedAtStepIndices : null;
  const isCompactedStep = Boolean(
    turn.compacted ||
    ctxSummary.hasSummary ||
    (compactedIndices && compactedIndices.includes(turn.step_index))
  );

  if (isCompactedStep && !trimmedText && !hasTools && !hasAttachments && !turn.error && !hasStatusTitle) {
    const divOuter = document.createElement("div");
    divOuter.className = "w-full";
    divOuter.dataset.stepIndex = String(turn.step_index);
    divOuter.appendChild(buildCompactionDivider(turn.compacted_summary || ctxSummary.summary));
    return divOuter;
  }

  /* Wave 52 + Wave 66: mirror SSR CI Firehose / system message collapse (no ghost agent-response wrapper) */
  const collapsedSys = !turn.error ? getCollapsedSystemLabel(turn, cleanContent || rawTurn?.content || "", opts.convTitleMap || null) : null;
  if (collapsedSys) {
    const turnOuter = document.createElement("div");
    turnOuter.className = "flex flex-col gap-0.5 w-full scroll-mt-4 text-left";
    turnOuter.dataset.stepIndex = String(turn.step_index);
    const row = document.createElement("div");
    const stepList = document.createElement("div");
    stepList.setAttribute("data-step-list", "true");
    row.appendChild(stepList);
    if (isCompactedStep) {
      stepList.appendChild(buildCompactionDivider(turn.compacted_summary || ctxSummary.summary));
    }
    const convPrefix = opts.conversationId ? `${opts.conversationId}:` : "";
    const stateKey = `${convPrefix}${turn.step_index}:${collapsedSys.kind}`;
    const statusRow = buildWorkedForCollapsible(collapsedSys.label, "", hasTools ? nonThinkingTools : [], stateKey);
    const bodyText = [turn.body, trimmedText].filter((s) => s && s.trim()).join("\n\n");
    if (bodyText) {
      const srRows = statusRow.querySelector('[data-step-rows="true"]');
      if (srRows) {
        srRows.innerHTML = "";
        const bodyEl = document.createElement("div");
        bodyEl.className = "prose markdown text-base text-foreground px-2 py-1 m-0 leading-relaxed";
        bodyEl.appendChild(renderMarkdownToNodes(bodyText));
        wireInteractivePills(bodyEl);
        srRows.appendChild(bodyEl);
      }
    }
    stepList.appendChild(statusRow);
    turnOuter.setAttribute("data-csg-status-row", "1");
    turnOuter.setAttribute("data-csg-status-kind", collapsedSys.kind);
    turnOuter.setAttribute("data-csg-status-title", collapsedSys.label);
    turnOuter.setAttribute("data-csg-status-body", bodyText.slice(0, 500));
    turnOuter.appendChild(row);
    return turnOuter;
  }

  if (turn.role === "user") {
    /* Verbatim bxd user-message / user-input-step / user-message-bubble (main.js @8915719, @8922499) */
    const msgWrap = document.createElement("div");
    msgWrap.setAttribute("data-test" + "id", "user-message");
    msgWrap.className = "w-full";
    msgWrap.dataset.stepIndex = String(turn.step_index);
    const userSeq = Number(rawTurn?.seq ?? turn.seq);
    if (Number.isFinite(userSeq) && userSeq >= 0) {
      msgWrap.setAttribute("data-turn-seq", String(userSeq));
    }

    const sr = document.createElement("h5");
    sr.className = "sr-only select-none m-0";
    sr.setAttribute("data-find-ignore", "true");
    sr.textContent = "You said";
    msgWrap.appendChild(sr);

    const outer = document.createElement("div");
    const isConsecutiveUser = opts.prevRole === "user";
    outer.className = `flex flex-col w-full group/user-input-step items-end gap-1 ${isConsecutiveUser ? "pt-0.5" : "pt-6"}`;
    outer.setAttribute("data-test" + "id", "user-input-step");
    outer.setAttribute("data-ctx-target", "chat-message");
    if (hasAttachments) {
      const strip = renderAttachmentsStrip(turn.attachments);
      if (strip) outer.appendChild(strip);
    }
    if (trimmedText) {
      const alignRow = document.createElement("div");
      alignRow.className = "flex items-center justify-end gap-1.5 w-full @container/user-message";
      const bubbleCol = document.createElement("div");
      bubbleCol.className = "flex flex-col items-end gap-1 min-w-0 max-w-[80%]";
      const frame = document.createElement("div");
      frame.className = "agy-user-bubble-frame relative p-px rounded-xl bg-card-border min-w-0 max-w-full";
      const bubble = document.createElement("div");
      bubble.setAttribute("data-test" + "id", "user-message-bubble");
      bubble.className = "agy-user-bubble relative flex flex-col gap-2 p-1.5 rounded-[11px] bg-card overflow-hidden";
      const contentWrap = document.createElement("div");
      contentWrap.setAttribute("data-test" + "id", "user-message-content");
      contentWrap.className = "relative min-w-0 p-0.5 overflow-hidden max-h-[9em]";
      const textDiv = document.createElement("div");
      textDiv.setAttribute("dir", "auto");
      textDiv.setAttribute("data-quotable", "true");
      textDiv.className = "whitespace-pre-wrap select-text text-left";
      textDiv.style.wordBreak = "break-word";
      textDiv.innerHTML = renderInlineMarkdown(cleanContent);
      wireInteractivePills(textDiv);
      contentWrap.appendChild(textDiv);
      bubble.appendChild(contentWrap);
      frame.appendChild(bubble);

      const uActions = document.createElement("div");
      uActions.setAttribute("data-test" + "id", "user-message-actions");
      uActions.setAttribute("data-no-scroll-jump", "true");
      uActions.className = "flex flex-row items-center justify-end gap-0.5 px-1 select-none shrink-0 opacity-0 pointer-events-none can-hover:absolute can-hover:end-full can-hover:top-1/2 can-hover:-translate-y-1/2 can-hover:ps-0 can-hover:pe-1.5 group-hover/user-input-step:opacity-100 group-hover/user-input-step:pointer-events-auto group-focus-within/user-input-step:opacity-100 group-focus-within/user-input-step:pointer-events-auto transition-opacity";

      if (turn.created_at) {
        const epochMs = parseEpochMs(turn.created_at);
        const ts = document.createElement("span");
        ts.setAttribute("data-screenshot-volatile", "true");
        ts.className = "text-sm me-1 self-center text-muted-foreground select-none whitespace-nowrap";
        if (!Number.isNaN(epochMs)) {
          ts.setAttribute("data-csg-ts", String(epochMs));
          ts.title = new Date(epochMs).toISOString();
        } else {
          ts.title = String(turn.created_at);
        }
        ts.textContent = formatRelativeTime(turn.created_at);
        uActions.appendChild(ts);
      }

      const copyUserBtn = document.createElement("button");
      copyUserBtn.type = "button";
      copyUserBtn.setAttribute("data-csg-action", "chat.user.copy");
      copyUserBtn.setAttribute("aria-label", "Copy");
      copyUserBtn.title = "Copy";
      copyUserBtn.className = "text-muted-foreground transition-opacity p-1 hover:text-secondary-foreground pointer-events-auto cursor-pointer bg-transparent border-0";
      copyUserBtn.innerHTML = ICON_COPY_SVG;
      copyUserBtn.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        const showUserCopied = (ok) => {
          if (copyUserBtn.__csgCopyResetTimer) clearTimeout(copyUserBtn.__csgCopyResetTimer);
          if (ok) {
            copyUserBtn.innerHTML = ICON_CHECK_SVG;
            copyUserBtn.setAttribute("aria-label", "Copied");
            copyUserBtn.setAttribute("title", "Copied");
            copyUserBtn.dataset.copied = "1";
            copyUserBtn.classList.add("is-copied");
          }
          copyUserBtn.__csgCopyResetTimer = setTimeout(() => {
            copyUserBtn.__csgCopyResetTimer = null;
            copyUserBtn.innerHTML = ICON_COPY_SVG;
            copyUserBtn.setAttribute("aria-label", "Copy");
            copyUserBtn.setAttribute("title", "Copy");
            delete copyUserBtn.dataset.copied;
            copyUserBtn.classList.remove("is-copied");
          }, 1500);
        };
        const fallbackUserCopy = () => {
          try {
            const ta = document.createElement("textarea");
            ta.value = turn.content || "";
            ta.setAttribute("readonly", "");
            ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
            document.body.appendChild(ta);
            ta.select();
            const ok = document.execCommand("copy");
            ta.remove();
            return Boolean(ok);
          } catch (_) {
            return false;
          }
        };
        if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(turn.content || "").then(
            () => showUserCopied(true),
            () => showUserCopied(fallbackUserCopy())
          );
        } else {
          showUserCopied(fallbackUserCopy());
        }
      });
      uActions.appendChild(copyUserBtn);

      const revertBtn = document.createElement("button");
      revertBtn.type = "button";
      revertBtn.setAttribute("data-test" + "id", "revert-button");
      revertBtn.setAttribute("data-csg-action", "chat.user.revert");
      revertBtn.setAttribute("aria-label", "Undo to this point");
      revertBtn.title = "Undo to this point";
      revertBtn.className = "text-muted-foreground transition-opacity p-1 hover:text-secondary-foreground pointer-events-auto cursor-pointer bg-transparent border-0";
      revertBtn.innerHTML = ICON_UNDO_SVG;
      revertBtn.addEventListener("click", (ev) => {
        if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
        try {
          if (typeof opts.onRevert === "function") opts.onRevert(turn);
        } finally {
          if (typeof window !== "undefined" && typeof CustomEvent === "function") {
            window.dispatchEvent(new CustomEvent("csg:turn-revert", {
              detail: {
                conversationId: opts.conversationId || "",
                turnIndex: turn.step_index,
                rating: null,
                turn
              }
            }));
          }
        }
      });
      uActions.appendChild(revertBtn);
      frame.appendChild(uActions);
      bubbleCol.appendChild(frame);
      alignRow.appendChild(bubbleCol);
      outer.appendChild(alignRow);
    }
    msgWrap.appendChild(outer);
    return msgWrap;
  }

  /* Verbatim parity/dom/live_rip/chat_thread.html @29229 agent-response (exact cls match: empty class on agent-response wrapper) */
  const turnOuter = document.createElement("div");
  turnOuter.className = "flex flex-col gap-0.5 w-full scroll-mt-4 text-left";
  turnOuter.dataset.stepIndex = String(turn.step_index);
  const assistantSeq = Number(rawTurn?.seq ?? turn.seq);
  if (Number.isFinite(assistantSeq) && assistantSeq >= 0) {
    turnOuter.setAttribute("data-turn-seq", String(assistantSeq));
  }
  turnOuter.setAttribute("data-ctx-target", "chat-message");

  const row = document.createElement("div");
  row.setAttribute("data-test" + "id", "agent-response");
  row.setAttribute("data-quotable", "true");
  row.className = "flex flex-col gap-1 w-full";

  const sr = document.createElement("h6");
  sr.className = "sr-only select-none m-0";
  sr.setAttribute("data-find-ignore", "true");
  sr.textContent = "Agent said";
  row.appendChild(sr);

  const stepList = document.createElement("div");
  stepList.setAttribute("data-step-list", "true");
  row.appendChild(stepList);

  if (isCompactedStep) {
    stepList.appendChild(buildCompactionDivider(turn.compacted_summary || ctxSummary.summary));
  }

  const convPrefix = opts.conversationId ? `${opts.conversationId}:` : "";
  const createdMs = turn.created_at ? parseEpochMs(turn.created_at) : NaN;
  const startMs = typeof turn.started_at_ms === "number" && turn.started_at_ms > 0
    ? turn.started_at_ms
    : (Number.isNaN(createdMs) ? null : createdMs);
  const endMs = typeof turn.ended_at_ms === "number" && turn.ended_at_ms > 0
    ? turn.ended_at_ms
    : startMs;
  const spanFromTs = (startMs !== null && endMs !== null && endMs > startMs)
    ? Math.max(1, Math.round((endMs - startMs) / 1000))
    : 0;
  const durSec = typeof turn.worked_for_sec === "number" && turn.worked_for_sec > 0
    ? turn.worked_for_sec
    : (spanFromTs > 0
      ? spanFromTs
      : (typeof turn.duration_seconds === "number" && turn.duration_seconds > 0
        ? turn.duration_seconds
        : (typeof turn.thinking_seconds === "number" && turn.thinking_seconds > 0 ? turn.thinking_seconds : 0)));

  /* Wave 42b + Wave 44 + Wave 66 + Wave 69: render Edge Uptime, Message from <title>, and scheduled/system collapsible rows without ghost agent-response */
  if (hasStatusTitle && (!trimmedText || turn.kind === "agent_message") && !turn.error && !hasAttachments) {
    row.removeAttribute("data-test" + "id");
    const resolvedTitle = resolveSenderUuidLabel(turn.title.trim(), opts.convTitleMap || null);
    const statusBody = [turn.body, trimmedText].filter((s) => s && s.trim()).join("\n\n");
    const stateKey = `${convPrefix}${turn.step_index}:${turn.kind || "status"}`;
    const statusRow = buildWorkedForCollapsible(resolvedTitle, "", hasTools ? nonThinkingTools : [], stateKey);
    if (statusBody) {
      const srRows = statusRow.querySelector('[data-step-rows="true"]');
      if (srRows) {
        srRows.innerHTML = "";
        const bodyEl = document.createElement("div");
        bodyEl.className = "prose markdown text-base text-foreground px-2 py-1 m-0 leading-relaxed";
        bodyEl.appendChild(renderMarkdownToNodes(statusBody));
        wireInteractivePills(bodyEl);
        srRows.appendChild(bodyEl);
      }
    }
    stepList.appendChild(statusRow);
    turnOuter.setAttribute("data-csg-status-row", "1");
    turnOuter.setAttribute("data-csg-status-kind", turn.kind || "status");
    turnOuter.setAttribute("data-csg-status-title", resolvedTitle);
    turnOuter.setAttribute("data-csg-status-body", statusBody.slice(0, 500));
    turnOuter.appendChild(row);
    return turnOuter;
  }

  /* Wave 32 + Wave 49b (#2625): single combined worked-for-collapsible row for real tool calls only (zero Thinking rows) */
  if (hasTools) {
    const tools = [...nonThinkingTools];
    const isWorkedOnly = !trimmedText && !turn.error && !hasAttachments && !hasArtifacts;
    const label = formatWorkedForLabel({
      seconds: durSec > 0 ? durSec : null,
      toolCount: tools.length,
      hasTools: true,
      hasThinking: false,
      isRunning: turn.status === "RUNNING"
    });
    const stateKey = `${convPrefix}${turn.step_index}:worked`;
    stepList.appendChild(buildWorkedForCollapsible(label, "", tools, stateKey));
    turnOuter._csgWorkedMeta = {
      isWorkedOnly,
      convPrefix,
      stepIndex: turn.step_index,
      startMs,
      endMs,
      durationSec: durSec,
      workedForSec: typeof turn.worked_for_sec === "number" && turn.worked_for_sec > 0 ? turn.worked_for_sec : 0,
      thoughts: [],
      toolCalls: tools,
      isRunning: turn.status === "RUNNING"
    };
    if (isWorkedOnly) {
      row.removeAttribute("data-test" + "id");
      turnOuter.setAttribute("data-csg-worked-only", "1");
      turnOuter.appendChild(row);
      return turnOuter;
    }
  } else {
    turnOuter._csgWorkedMeta = {
      isWorkedOnly: false,
      convPrefix,
      stepIndex: turn.step_index,
      startMs,
      endMs,
      durationSec: 0,
      workedForSec: 0,
      thoughts: [],
      toolCalls: [],
      isRunning: turn.status === "RUNNING"
    };
  }

  if (hasAttachments) {
    const strip = renderAttachmentsStrip(turn.attachments);
    if (strip) stepList.appendChild(strip);
  }

  let hasVisibleProse = false;
  if (trimmedText) {
    const mdWrap = document.createElement("div");
    mdWrap.className = "px-2 py-1";
    const body = document.createElement("div");
    body.setAttribute("data-markdown-root", "");
    body.className = "prose markdown text-base leading-relaxed select-text flex flex-col text-left w-full [&_code:not(pre>code)]:bg-muted [&_code:not(pre>code)]:text-code [&_code:not(pre>code)]:rounded [&_code:not(pre>code)]:px-1 [&_code:not(pre>code)]:py-0.5 [&_code:not(pre>code)]:text-[0.9em]";
    body.appendChild(renderMarkdownToNodes(cleanContent));
    wireInteractivePills(body);
    const bodyText = String(body.textContent || "").trim();
    const hasRichEl = typeof body.querySelector === "function" &&
      Boolean(body.querySelector(RICH_CONTENT_SEL));
    if (bodyText.length > 0 || hasRichEl) {
      hasVisibleProse = true;
      mdWrap.appendChild(body);
      stepList.appendChild(mdWrap);
    }
  }

  if (turn.error) {
    stepList.appendChild(createInlineErrorBanner({
      kind: /mcp/i.test(turn.error) ? "mcp" : /quota|rate|429/i.test(turn.error) ? "quota" : "connection",
      message: turn.error,
      onRetry: opts.onRetry || null
    }));
  }

  /* Verbatim parity/dom/live_rip/chat_thread.html @40347 turn-cards-container */
  const turnCards = document.createElement("div");
  turnCards.setAttribute("data-test" + "id", "turn-cards-container");
  turnCards.className = "flex flex-col py-1 gap-1.5 [&:not(:empty)]:pb-2";
  /* Wave 32g + Wave 42b + Wave 62c: render steps-checklist-card & changed-files-card inside turn-cards-container */
  let hasTurnCards = false;
  const turnSteps = Array.isArray(turn.steps) && turn.steps.length > 0
    ? turn.steps
    : (Array.isArray(rawTurn?.steps) && rawTurn.steps.length > 0 ? rawTurn.steps : null);
  if (turnSteps && turnSteps.some((s) => {
    const raw = String(typeof s === "string" ? "pending" : (s?.status ?? s?.state ?? "pending")).trim().toLowerCase();
    return raw === "in_progress" || raw === "running" || raw === "active" || raw === "pending" || raw === "failed" || raw === "error";
  })) {
    const stepsCard = renderStepsChecklistCard(turnSteps);
    if (stepsCard) {
      turnCards.appendChild(stepsCard);
      hasTurnCards = true;
    }
  }
  const turnArtifacts = Array.isArray(turn.artifacts) && turn.artifacts.length > 0
    ? turn.artifacts
    : (Array.isArray(rawTurn?.artifacts) && rawTurn.artifacts.length > 0 ? rawTurn.artifacts : null);
  if (turnArtifacts) {
    for (const art of turnArtifacts) {
      if (!art || typeof art !== "object") continue;
      const artPath = String(art.path || art.uri || "").trim();
      const artTitle = String(art.title || art.name || (artPath ? baseNameOfPath(artPath) : "") || "Artifact").trim();
      const artSummary = String(art.summary || art.description || "").trim();
      const artCard = document.createElement("div");
      artCard.setAttribute("role", "button");
      artCard.setAttribute("tabindex", "0");
      artCard.setAttribute("data-test" + "id", "artifact-card");
      artCard.setAttribute("data-csg-artifact-card", "1");
      if (artPath) artCard.setAttribute("data-artifact-path", artPath);
      artCard.className = "rounded-xl border border-border bg-card/40 px-3.5 py-2.5 flex flex-col gap-1 cursor-pointer hover:bg-secondary/40 text-left w-full";
      const artHdr = document.createElement("div");
      artHdr.className = "flex items-center gap-2 min-w-0";
      const artIcon = document.createElement("span");
      artIcon.className = "inline-flex shrink-0 items-center text-muted-foreground";
      artIcon.innerHTML = STEP_ICON_FILE_SVG;
      const artTitleEl = document.createElement("span");
      artTitleEl.className = "font-semibold text-sm text-foreground truncate";
      artTitleEl.textContent = artTitle;
      artHdr.appendChild(artIcon);
      artHdr.appendChild(artTitleEl);
      artCard.appendChild(artHdr);
      if (artSummary) {
        const artSumEl = document.createElement("div");
        artSumEl.className = "text-xs text-muted-foreground line-clamp-2";
        artSumEl.textContent = artSummary;
        artCard.appendChild(artSumEl);
      }
      const openArtifact = () => {
        if (typeof window !== "undefined" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:open-artifact", {
            detail: { path: artPath, uri: artPath, title: artTitle }
          }));
        }
      };
      artCard.addEventListener("click", openArtifact);
      artCard.addEventListener("keydown", (ev) => {
        if (ev && (ev.key === "Enter" || ev.key === " ")) {
          ev.preventDefault();
          openArtifact();
        }
      });
      turnCards.appendChild(artCard);
      hasTurnCards = true;
    }
  }
  const turnDiffPayload = turn.diff && (Number(turn.diff.file_count || 0) > 0 || (Array.isArray(turn.diff.files) && turn.diff.files.length > 0))
    ? turn.diff
    : (Array.isArray(turn.changed_files) && turn.changed_files.length > 0
      ? { file_count: turn.changed_files.length, files: turn.changed_files }
      : null);
  if (turnDiffPayload) {
    const cfCard = renderChangedFilesCard(turnDiffPayload, { conversationId: opts.conversationId || "" });
    if (cfCard) {
      turnCards.appendChild(cfCard);
      hasTurnCards = true;
    }
  }
  if (!hasVisibleProse && !hasTools && !hasAttachments && !turn.error && !hasTurnCards && !isCompactedStep) {
    return emptyDroppedTurn();
  }
  /* Wave 73: never leave a ghost agent response attribute when a turn has no visible prose or error */
  if (!hasVisibleProse && !turn.error) {
    row.removeAttribute("data-test" + "id");
    if (hasTools && !hasAttachments && !hasTurnCards) {
      turnOuter._csgWorkedMeta.isWorkedOnly = true;
      turnOuter.setAttribute("data-csg-worked-only", "1");
    }
  }
  row.appendChild(turnCards);
  turnOuter.appendChild(row);

  /* Verbatim parity/dom/live_rip/chat_thread.html @40360 cascade-system-message-toolbar */
  if (hasVisibleProse) {
    const fs = document.createElement("fieldset");
    fs.setAttribute("aria-label", "Response actions");
    fs.className = "min-w-0 border-0 p-0 m-0";
    const tb = document.createElement("div");
    tb.className = "flex flex-col px-2";
    tb.setAttribute("data-test" + "id", "cascade-system-message-toolbar");

    /* Wave 51: verbatim main.js Xyd/Wyd muted summary line above 4-icon action bar when subagents/goals active */
    const idleSummaryText = formatIdleStatusSummary({
      status_summary: turn.status_summary ?? opts.status_summary ?? opts.statusSummary ?? "",
      compacting: Boolean(turn.compacting ?? opts.compacting),
      running_subagents_count: turn.running_subagents_count ?? turn.subagents_running ?? turn.subagentsRunning ?? opts.running_subagents_count ?? opts.subagentsRunning ?? opts.subagents_running ?? 0,
      waiting_subagents_count: turn.waiting_subagents_count ?? opts.waiting_subagents_count ?? opts.waitingSubagents ?? 0,
      running_timers_count: turn.running_timers_count ?? turn.runningTimersCount ?? opts.running_timers_count ?? opts.runningTimersCount ?? 0,
      backgroundTasksRunning: turn.background_tasks_running ?? turn.backgroundTasksRunning ?? turn.running_bg ?? opts.backgroundTasksRunning ?? opts.background_tasks_running ?? opts.running_bg ?? 0,
      activeGoals: turn.active_goals_count ?? turn.active_goals ?? turn.activeGoals ?? opts.active_goals_count ?? opts.activeGoals ?? opts.active_goals ?? 0,
      blockedSubagents: turn.blocked ?? turn.blocked_subagents ?? turn.blockedSubagents ?? opts.blocked ?? opts.blockedSubagents ?? opts.blocked_subagents ?? 0
    });
    if (idleSummaryText) {
      tb.appendChild(createIdleStatusSummaryButton(idleSummaryText, opts));
    }

    const bar = document.createElement("div");
    bar.className = "-mx-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 pt-3";
    const btnGroup = document.createElement("div");
    btnGroup.className = "flex items-center";

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "agy-button agy-button-icon inline-flex items-center justify-center w-6 h-6 rounded-md text-foreground hover:bg-secondary hover:text-foreground cursor-pointer";
    copyBtn.setAttribute("data-csg-action", "chat.message.copy");
    copyBtn.dataset.csgActionBound = "1";
    copyBtn.setAttribute("aria-label", "Copy");
    copyBtn.setAttribute("data-csg-tooltip", "Copy");
    copyBtn.innerHTML = ICON_COPY_SVG;
    copyBtn.addEventListener("click", () => {
      if (copyBtn.__csgCopyResetTimer) clearTimeout(copyBtn.__csgCopyResetTimer);
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        navigator.clipboard.writeText(turn.content || "").catch(() => {});
      }
      dispatchChatJs2Wasm(J2W_CHAT_NODE.responseCopy, J2W_EV_CLICK, {
        role: "assistant",
        stepIndex: turn.step_index,
        bytes: String(turn.content || "").length,
        conversationId: opts.conversationId || ""
      });
      copyBtn.innerHTML = ICON_CHECK_SVG;
      copyBtn.setAttribute("aria-label", "Copied");
      copyBtn.setAttribute("data-csg-tooltip", "Copied");
      copyBtn.dataset.copied = "1";
      copyBtn.classList.add("is-copied");
      copyBtn.__csgCopyResetTimer = setTimeout(() => {
        copyBtn.__csgCopyResetTimer = null;
        copyBtn.innerHTML = ICON_COPY_SVG;
        copyBtn.setAttribute("aria-label", "Copy");
        copyBtn.setAttribute("data-csg-tooltip", "Copy");
        delete copyBtn.dataset.copied;
        copyBtn.classList.remove("is-copied");
      }, 1500);
    });
    btnGroup.appendChild(copyBtn);

    const forkBtn = document.createElement("button");
    forkBtn.type = "button";
    forkBtn.className = "agy-button agy-button-icon inline-flex items-center justify-center w-6 h-6 rounded-md text-foreground hover:bg-secondary hover:text-foreground cursor-pointer";
    forkBtn.setAttribute("data-csg-action", "chat.turn.fork");
    forkBtn.dataset.csgActionBound = "1";
    forkBtn.setAttribute("aria-label", "Fork Conversation");
    forkBtn.setAttribute("data-csg-tooltip", "Fork Conversation");
    forkBtn.title = "Fork Conversation";
    forkBtn.innerHTML = ICON_FORK_SVG;
    forkBtn.addEventListener("click", () => {
      dispatchChatJs2Wasm(J2W_CHAT_NODE.responseRetry, J2W_EV_CLICK, {
        action: "fork",
        stepIndex: turn.step_index,
        conversationId: opts.conversationId || ""
      });
      if (typeof opts.onFork === "function") opts.onFork(turn);
      else if (typeof opts.onRetry === "function") opts.onRetry(turn);
      else if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:fork-turn", { detail: { turn, conversationId: opts.conversationId || "" } }));
      }
    });
    btnGroup.appendChild(forkBtn);

    const upBtn = document.createElement("button");
    upBtn.type = "button";
    upBtn.className = "agy-button agy-button-icon inline-flex items-center justify-center w-6 h-6 rounded-md text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer";
    upBtn.setAttribute("data-csg-action", "chat.feedback.up");
    upBtn.dataset.csgActionBound = "1";
    upBtn.setAttribute("aria-label", "Good response");
    upBtn.setAttribute("data-csg-tooltip", "Good response");
    upBtn.setAttribute("aria-pressed", "false");
    upBtn.title = "Good response";
    upBtn.innerHTML = ICON_THUMB_UP_SVG;
    upBtn.addEventListener("click", () => {
      upBtn.setAttribute("aria-pressed", "true");
      downBtn.setAttribute("aria-pressed", "false");
      upBtn.classList.add("text-primary");
      downBtn.classList.remove("text-primary");
      dispatchChatJs2Wasm(J2W_CHAT_NODE.responseThumb, J2W_EV_CLICK, {
        rating: "up",
        stepIndex: turn.step_index,
        conversationId: opts.conversationId || ""
      });
      try {
        if (typeof opts.onFeedback === "function") opts.onFeedback(turn, "up");
      } finally {
        if (typeof window !== "undefined" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:turn-feedback", {
            detail: {
              conversationId: opts.conversationId || "",
              turnIndex: turn.step_index,
              rating: "up",
              turn
            }
          }));
        }
      }
    });
    btnGroup.appendChild(upBtn);

    const downBtn = document.createElement("button");
    downBtn.type = "button";
    downBtn.className = "agy-button agy-button-icon inline-flex items-center justify-center w-6 h-6 rounded-md text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer";
    downBtn.setAttribute("data-csg-action", "chat.feedback.down");
    downBtn.dataset.csgActionBound = "1";
    downBtn.setAttribute("aria-label", "Bad response");
    downBtn.setAttribute("data-csg-tooltip", "Bad response");
    downBtn.setAttribute("aria-pressed", "false");
    downBtn.title = "Bad response";
    downBtn.innerHTML = ICON_THUMB_DOWN_SVG;
    downBtn.addEventListener("click", () => {
      downBtn.setAttribute("aria-pressed", "true");
      upBtn.setAttribute("aria-pressed", "false");
      downBtn.classList.add("text-primary");
      upBtn.classList.remove("text-primary");
      dispatchChatJs2Wasm(J2W_CHAT_NODE.responseThumb, J2W_EV_CLICK, {
        rating: "down",
        stepIndex: turn.step_index,
        conversationId: opts.conversationId || ""
      });
      try {
        if (typeof opts.onFeedback === "function") opts.onFeedback(turn, "down");
      } finally {
        if (typeof window !== "undefined" && typeof CustomEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:turn-feedback", {
            detail: {
              conversationId: opts.conversationId || "",
              turnIndex: turn.step_index,
              rating: "down",
              turn
            }
          }));
        }
      }
    });
    btnGroup.appendChild(downBtn);
    bar.appendChild(btnGroup);

    const tsRaw = turn.created_at || turn.timestamp || rawTurn?.created_at || rawTurn?.createdAt || rawTurn?.timestamp || rawTurn?.updated_at || rawTurn?.updatedAt || rawTurn?.time || turn.ended_at_ms || rawTurn?.ended_at_ms || turn.started_at_ms || rawTurn?.started_at_ms || "";
    if (tsRaw) {
      const epochMs = parseEpochMs(tsRaw);
      const tsWrap = document.createElement("div");
      tsWrap.className = "flex items-center select-none text-sm";
      const ts = document.createElement("span");
      ts.setAttribute("data-screenshot-volatile", "true");
      ts.className = "text-sm text-muted-foreground cursor-default px-1 whitespace-nowrap";
      if (!Number.isNaN(epochMs)) {
        ts.setAttribute("data-csg-ts", String(epochMs));
        ts.title = new Date(epochMs).toISOString();
      } else {
        ts.title = String(tsRaw);
      }
      ts.textContent = formatRelativeTime(tsRaw);
      tsWrap.appendChild(ts);
      bar.appendChild(tsWrap);
    }

    tb.appendChild(bar);
    fs.appendChild(tb);
    turnOuter.appendChild(fs);
  }

  return turnOuter;
}

/*
 * Wave 32: Merge consecutive worked-only tool/thought turns (and attach a leading
 * worked-only run into the immediately following assistant response) so there is
 * always ONE single "Worked for Xs >" collapsible row between user/assistant prose.
 */
export function sweepChatThreadIntegrity(rootEl) {
  if (!rootEl || typeof rootEl.querySelectorAll !== "function") return;
  /* 1. Upgrade any legacy .csg-msg fallback turns (prevents flex-blockified <code> and raw file:// links) */
  const legacyMsgs = rootEl.querySelectorAll(".csg-msg");
  for (const m of legacyMsgs) {
    if (!m.getAttribute("data-ctx-target")) {
      m.setAttribute("data-ctx-target", "chat-message");
    }
    const hasDirectInlineCode = Boolean(
      m.children && Array.from(m.children).some((ch) => ch.tagName === "CODE" || ch.tagName === "SPAN" || ch.tagName === "A" || ch.tagName === "STRONG" || ch.tagName === "EM")
    );
    if (!hasDirectInlineCode && m.getAttribute("data-csg-upgraded") === "1") continue;
    m.setAttribute("data-csg-upgraded", "1");
    if (hasDirectInlineCode || (m.childNodes && m.childNodes.length > 0 && !m.querySelector("[data-markdown-root], .csg-msg-body, .csg-user-bubble"))) {
      if (m.classList && m.classList.contains("csg-msg-assistant")) {
        m.style.display = "block";
      }
      const wrap = document.createElement("div");
      wrap.className = "prose markdown text-base leading-relaxed select-text text-left w-full";
      wrap.style.display = "block";
      while (m.firstChild) wrap.appendChild(m.firstChild);
      m.appendChild(wrap);
    }
  }
  /* 1b. Belt-and-suspenders: if any :not(pre) > code still sits directly inside a flex container, wrap that flex container's inline children in a block div */
  if (typeof window !== "undefined" && typeof window.getComputedStyle === "function") {
    const inlineCodes = rootEl.querySelectorAll(":not(pre) > code");
    const flexParents = new Set();
    for (const c of inlineCodes) {
      const p = c.parentElement;
      if (!p || p.tagName === "PRE" || flexParents.has(p) || p.getAttribute("data-csg-code-checked") === "1") continue;
      p.setAttribute("data-csg-code-checked", "1");
      const disp = window.getComputedStyle(p).display || "";
      if (disp.includes("flex") || disp.includes("grid")) {
        flexParents.add(p);
      }
    }
    for (const p of flexParents) {
      if (p.classList && (p.classList.contains("csg-msg") || p.hasAttribute("data-markdown-root"))) {
        p.style.display = "block";
      } else {
        const wrap = document.createElement("div");
        wrap.style.display = "block";
        while (p.firstChild) wrap.appendChild(p.firstChild);
        p.appendChild(wrap);
      }
    }
  }
  /* 2. Upgrade any unrendered (file:/// or (sidecar:// text nodes and truncated "Message from <uuid>" outside <code>/<pre> */
  if (typeof document !== "undefined" && typeof document.createTreeWalker === "function" && typeof NodeFilter !== "undefined") {
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, null);
    const toFixLinks = [];
    let cur = walker.nextNode();
    while (cur) {
      const v = cur.nodeValue || "";
      const p = cur.parentElement;
      if (p && !p.closest("code, pre, script, style")) {
        if (/Message from\s+[0-9a-f]{8}(?:-[0-9a-f-]{4,27})?\b/i.test(v)) {
          const next = resolveSenderUuidLabel(v);
          if (next !== v) cur.nodeValue = next;
        }
        if (/\(file:\/\/\/|\(sidecar:\/\//i.test(cur.nodeValue || "")) {
          toFixLinks.push(cur);
        }
      }
      cur = walker.nextNode();
    }
    for (const tn of toFixLinks) {
      const span = document.createElement("span");
      span.innerHTML = renderInlineMarkdown(tn.nodeValue || "");
      wireInteractivePills(span);
      if (tn.parentNode) tn.parentNode.replaceChild(span, tn);
    }
  }
  /* 3. Strip ghost agent response wrappers and orphan response toolbars on tool-only or empty turns (Wave 86) */
  const arSel = "[data-test" + "id=\"agent-response\"]";
  const tbSel = "[data-test" + "id=\"cascade-system-message-toolbar\"]";
  const hasTurnVisibleProse = (scope) => {
    if (!scope || typeof scope.querySelector !== "function") return false;
    const mdRoot = scope.querySelector("[data-markdown-root], .prose.markdown, .csg-msg-body");
    const mdText = mdRoot ? String(mdRoot.textContent || "").trim() : "";
    const hasMedia = Boolean(mdRoot && typeof mdRoot.querySelector === "function" && mdRoot.querySelector(RICH_CONTENT_SEL));
    const hasErr = Boolean(scope.querySelector(".csg-inline-error, .csg-inline-error-banner, [data-csg-error]"));
    return mdText.length > 0 || hasMedia || hasErr;
  };
  const removeToolbarEl = (tb) => {
    if (!tb) return;
    const fs = tb.closest ? tb.closest("fieldset[aria-label='Response actions']") : null;
    if (fs && typeof fs.remove === "function") fs.remove();
    else if (typeof tb.remove === "function") tb.remove();
  };
  const isThreadContainer = (el) => {
    if (!el) return true;
    if (el === rootEl) return true;
    if (el.id === "csg-slot-chat") return true;
    if (el.classList && el.classList.contains("csg-live-chat-thread")) return true;
    return false;
  };
  const arNodes = rootEl.querySelectorAll(arSel);
  for (const ar of arNodes) {
    if (ar.parentElement?.getAttribute?.("data-csg-streaming-turn") === "1") continue;
    if (!hasTurnVisibleProse(ar)) {
      ar.removeAttribute("data-test" + "id");
      const parentTurn = ar.parentElement;
      if (parentTurn && !isThreadContainer(parentTurn) && typeof parentTurn.querySelector === "function") {
        removeToolbarEl(parentTurn.querySelector(tbSel));
      }
    }
  }
  const findPrecedingAgentResponse = (tb) => {
    let prev = tb ? tb.previousElementSibling : null;
    while (prev) {
      if (prev.getAttribute && (prev.getAttribute("data-test" + "id") === "user-message" || prev.classList?.contains("csg-msg-user"))) {
        return null;
      }
      if (prev.getAttribute && prev.getAttribute("data-test" + "id") === "agent-response") {
        return prev;
      }
      if (typeof prev.querySelector === "function") {
        const innerAr = prev.querySelector(arSel);
        if (innerAr) return innerAr;
      }
      prev = prev.previousElementSibling;
    }
    return null;
  };
  const allToolbars = rootEl.querySelectorAll(tbSel);
  for (const tb of allToolbars) {
    const fs = tb.closest ? tb.closest("fieldset[aria-label='Response actions']") : null;
    const rawWrap = (fs && fs.parentElement) ||
      (tb.closest ? tb.closest("[data-step-index], [data-turn-index], [data-ctx-target='chat-message']") : null) ||
      tb.parentElement;
    const turnWrap = isThreadContainer(rawWrap) ? findPrecedingAgentResponse(fs || tb) : rawWrap;
    if (!turnWrap) {
      removeToolbarEl(tb);
      continue;
    }
    if (turnWrap.getAttribute?.("data-csg-streaming-turn") === "1") continue;
    if (!hasTurnVisibleProse(turnWrap)) {
      removeToolbarEl(tb);
      if (typeof turnWrap.querySelectorAll === "function") {
        for (const ghostAr of turnWrap.querySelectorAll(arSel)) {
          ghostAr.removeAttribute("data-test" + "id");
        }
      }
    }
  }
  /* 4. Preserve visible 4-icon toolbars on every completed assistant turn; suppress ONLY the single trailing turn while actively streaming */
  const uMsgAttr = "data-test" + "id";
  const isUserBoundary = (el) => {
    if (!el || typeof el.getAttribute !== "function") return false;
    if (el.getAttribute(uMsgAttr) === "user-message") return true;
    if (el.classList && el.classList.contains("csg-msg-user")) return true;
    if (typeof el.hasAttribute === "function" && el.hasAttribute("data-compaction-divider")) return true;
    return false;
  };
  if (rootEl.children && rootEl.children.length > 0) {
    const kids = Array.from(rootEl.children);
    let lastGroupKeeper = null;
    for (const child of kids) {
      if (isUserBoundary(child)) {
        lastGroupKeeper = null;
        continue;
      }
      if (typeof child.matches === "function" && child.matches(tbSel)) {
        lastGroupKeeper = child;
        continue;
      }
      if (typeof child.querySelector === "function") {
        const tb = child.querySelector(tbSel);
        if (tb) {
          lastGroupKeeper = tb;
          const tsEl = child.querySelector("[data-csg-ts]");
          const rawTs = tsEl ? tsEl.getAttribute("data-csg-ts") : "";
          if (rawTs && typeof tb.querySelector === "function" && !tb.querySelector("[data-csg-ts], [data-screenshot-volatile='true']")) {
            const barEl = tb.querySelector("div.flex.flex-wrap") || tb;
            const epochMs = parseEpochMs(rawTs);
            const ts = document.createElement("span");
            ts.setAttribute("data-screenshot-volatile", "true");
            ts.className = "text-xs leading-4 text-muted-foreground px-1 select-none";
            if (!Number.isNaN(epochMs)) {
              ts.setAttribute("data-csg-ts", String(epochMs));
              ts.title = new Date(epochMs).toISOString();
            } else {
              ts.title = String(rawTs);
            }
            ts.textContent = formatRelativeTime(rawTs);
            barEl.appendChild(ts);
          }
        }
      }
    }

    const runningNow = isConversationCurrentlyRunning(rootEl);
    for (const prevHidden of rootEl.querySelectorAll('[data-csg-inprogress-hidden="1"]')) {
      prevHidden.hidden = false;
      prevHidden.removeAttribute("data-csg-inprogress-hidden");
    }
    if (runningNow && lastGroupKeeper) {
      const host = (typeof lastGroupKeeper.closest === "function" && lastGroupKeeper.closest("fieldset[aria-label='Response actions']")) || lastGroupKeeper;
      host.hidden = true;
      host.setAttribute("data-csg-inprogress-hidden", "1");
    }
  }
}

function parseWorkedForSecondsFromText(text) {
  const raw = String(text || "").trim();
  if (!raw) return 0;
  let total = 0;
  const h = raw.match(/(\d+)\s*h\b/i);
  const m = raw.match(/(\d+)\s*m\b/i);
  const s = raw.match(/(\d+)\s*s\b/i);
  if (h) total += Number(h[1]) * 3600;
  if (m) total += Number(m[1]) * 60;
  if (s) total += Number(s[1]);
  return total;
}

export function mergeConsecutiveWorkedRows(threadEl, opts = {}) {
  if (!threadEl || !threadEl.children || threadEl.children.length === 0) return 0;
  let mergedCount = 0;
  const wfSel = "[data-test" + "id=\"worked-for-collapsible\"]";
  const uMsgAttr = "data-test" + "id";
  const nonWorkedContentSel =
    '[data-markdown-root], [data-test' + 'id="user-message"], [data-test' + 'id="cascade-system-message-toolbar"], ' +
    '[data-test' + 'id="changed-files-card"], [data-test' + 'id="steps-checklist-card"], ' +
    '[data-test' + 'id="artifact-card"], [data-csg-artifact-card="1"], [data-csg-live-status="1"], ' +
    '[data-csg-error-banner="1"], img, video, audio';

  /* Restore any previously folded trailing worked-only rows before merging */
  for (const child of Array.from(threadEl.children)) {
    if (child && typeof child.getAttribute === "function" && child.getAttribute("data-csg-trailing-worked-hidden") === "1") {
      child.hidden = false;
      child.removeAttribute("data-csg-trailing-worked-hidden");
    }
  }

  const isInvisibleSpacerNode = (el) => {
    if (!el || el.nodeType !== 1) return true;
    const g = typeof el.getAttribute === "function" ? el.getAttribute.bind(el) : () => null;
    if (g("data-csg-live-status") === "1" || g("data-csg-working-glimmer") === "1" || g("data-csg-live-status-panel") === "1") {
      return false;
    }
    if (el.hidden === true) return true;
    if (el.style && (el.style.display === "none" || el.style.visibility === "hidden")) return true;
    if (el.classList && el.classList.contains("hidden")) return true;
    const text = String(el.textContent || "").trim();
    if (!text) {
      const hasInteractiveOrMedia = typeof el.querySelector === "function" &&
        Boolean(el.querySelector("button, img, svg, video, audio, canvas, iframe, input, textarea"));
      if (!hasInteractiveOrMedia) return true;
    }
    return false;
  };

  const isWorkedOnlyNode = (el) => {
    if (!el || el.nodeType !== 1) return false;
    const g = typeof el.getAttribute === "function" ? el.getAttribute.bind(el) : () => null;
    if (g(uMsgAttr) === "user-message" || g("data-csg-status-row") === "1" ||
        g("data-csg-live-status") === "1" || g("data-csg-working-glimmer") === "1" ||
        g("data-csg-live-status-panel") === "1") {
      return false;
    }
    if (el._csgWorkedMeta && el._csgWorkedMeta.isWorkedOnly) return true;
    if (g("data-csg-worked-only") === "1") return true;
    if (typeof el.querySelector !== "function") return false;
    const wfBtn = el.querySelector(wfSel);
    if (!wfBtn) return false;
    if (el.querySelector(nonWorkedContentSel)) return false;
    const wfWrap = wfBtn.parentElement || wfBtn;
    const totalText = String(el.textContent || "").replace(/\s+/g, " ").trim();
    const wrapText = String(wfWrap.textContent || "").replace(/\s+/g, " ").trim();
    return totalText === wrapText;
  };

  const kids = Array.from(threadEl.children);
  let i = 0;
  while (i < kids.length) {
    const node = kids[i];
    if (!isWorkedOnlyNode(node)) {
      i++;
      continue;
    }

    const run = [node];
    let j = i + 1;
    let nextNonSpacer = j;
    while (j < kids.length) {
      if (isWorkedOnlyNode(kids[j])) {
        run.push(kids[j]);
        j++;
        nextNonSpacer = j;
      } else if (isInvisibleSpacerNode(kids[j])) {
        j++;
      } else {
        nextNonSpacer = j;
        break;
      }
    }

    const follower = nextNonSpacer < kids.length ? kids[nextNonSpacer] : null;
    const canAttachToFollower = Boolean(
      follower &&
      !isWorkedOnlyNode(follower) &&
      !isInvisibleSpacerNode(follower) &&
      follower.getAttribute?.(uMsgAttr) !== "user-message" &&
      follower.getAttribute?.("data-csg-status-row") !== "1" &&
      follower.getAttribute?.("data-csg-live-status") !== "1" &&
      follower.getAttribute?.("data-csg-working-glimmer") !== "1" &&
      typeof follower.querySelector === "function" &&
      follower.querySelector('[data-step-list="true"]')
    );

    if (run.length === 1 && !canAttachToFollower) {
      i = nextNonSpacer;
      continue;
    }

    const target = canAttachToFollower ? follower : run[0];
    const sources = canAttachToFollower ? [...run, follower] : run;

    const allTools = [];
    let sumDur = 0;
    let minMs = null;
    let maxMs = null;
    let anyRunning = false;

    for (const s of sources) {
      const m = s && s._csgWorkedMeta;
      let nodeDur = 0;
      if (m) {
        if (Array.isArray(m.toolCalls)) {
          for (const tc of m.toolCalls) allTools.push(tc);
        }
        if (typeof m.durationSec === "number" && m.durationSec > 0) {
          nodeDur = m.durationSec;
        } else if (typeof m.workedForSec === "number" && m.workedForSec > 0) {
          nodeDur = m.workedForSec;
        }
        if (typeof m.startMs === "number") {
          minMs = minMs === null ? m.startMs : Math.min(minMs, m.startMs);
        }
        if (typeof m.endMs === "number") {
          maxMs = maxMs === null ? m.endMs : Math.max(maxMs, m.endMs);
        }
        if (m.isRunning) anyRunning = true;
      }
      if (nodeDur === 0 && s && typeof s.querySelector === "function") {
        const sBtn = s.querySelector(wfSel);
        if (sBtn) {
          nodeDur = parseWorkedForSecondsFromText(sBtn.textContent);
        }
      }
      if (nodeDur > 0) sumDur += nodeDur;
    }

    const spanSec = (minMs !== null && maxMs !== null && maxMs > minMs)
      ? Math.max(1, Math.round((maxMs - minMs) / 1000))
      : 0;
    const totalSec = spanSec > 0 ? spanSec : sumDur;
    const label = formatWorkedForLabel({
      seconds: totalSec > 0 ? totalSec : null,
      toolCount: allTools.length,
      isRunning: anyRunning
    });
    const tMeta = (target && target._csgWorkedMeta) || {
      isWorkedOnly: !canAttachToFollower,
      convPrefix: "",
      stepIndex: 0
    };
    const firstMeta = (run[0] && run[0]._csgWorkedMeta) || tMeta;
    const stateKey = `${tMeta.convPrefix || ""}${firstMeta.stepIndex ?? 0}:worked`;
    const newCollapsible = buildWorkedForCollapsible(label, "", allTools, stateKey);

    const stepList = typeof target.querySelector === "function"
      ? target.querySelector('[data-step-list="true"]')
      : null;
    if (stepList && (allTools.length > 0 || totalSec > 0)) {
      const existingBtn = stepList.querySelector(wfSel);
      if (existingBtn && existingBtn.parentElement && existingBtn.parentElement.parentElement === stepList) {
        stepList.replaceChild(newCollapsible, existingBtn.parentElement);
      } else if (stepList.firstChild) {
        stepList.insertBefore(newCollapsible, stepList.firstChild);
      } else {
        stepList.appendChild(newCollapsible);
      }
    } else if (!stepList && target && typeof target.querySelector === "function" && (allTools.length > 0 || totalSec > 0)) {
      const existingBtn = target.querySelector(wfSel);
      if (existingBtn && existingBtn.parentElement && existingBtn.parentElement.parentElement) {
        existingBtn.parentElement.parentElement.replaceChild(newCollapsible, existingBtn.parentElement);
      }
    }

    if (!canAttachToFollower && target && typeof target.setAttribute === "function") {
      target.setAttribute("data-csg-worked-only", "1");
    }

    target._csgWorkedMeta = {
      ...tMeta,
      isWorkedOnly: !canAttachToFollower,
      startMs: minMs,
      endMs: maxMs,
      durationSec: totalSec,
      thoughts: [],
      toolCalls: allTools,
      isRunning: anyRunning
    };

    for (const s of run) {
      if (s !== target && typeof s.remove === "function") {
        s.remove();
        mergedCount++;
      }
    }
    i = canAttachToFollower ? nextNonSpacer + 1 : nextNonSpacer;
  }

  /* Fold/hide trailing worked-only rows while running so zero Worked for rows stack above the live Running line */
  const isRunningNow = (opts && typeof opts.isRunning === "boolean")
    ? opts.isRunning
    : Boolean((opts && opts.is_running === true) || isConversationCurrentlyRunning(threadEl, opts));
  if (isRunningNow) {
    const tailKids = Array.from(threadEl.children);
    for (let k = tailKids.length - 1; k >= 0; k--) {
      const el = tailKids[k];
      if (!el || el.nodeType !== 1) continue;
      const g = typeof el.getAttribute === "function" ? el.getAttribute.bind(el) : () => null;
      if (g("data-csg-live-status") === "1" || g("data-csg-working-glimmer") === "1" || g("data-csg-live-status-panel") === "1") {
        continue;
      }
      if (isInvisibleSpacerNode(el)) continue;
      if (isWorkedOnlyNode(el)) {
        el.hidden = true;
        el.setAttribute("data-csg-trailing-worked-hidden", "1");
        continue;
      }
      break;
    }
  }

  /* Wave 33d: tighten consecutive user bubbles (pt-0.5 vs pt-6) */
  const uMsgSel = "data-test" + "id";
  const uStepSel = "[data-test" + "id=\"user-input-step\"]";
  const afterKids = Array.from(threadEl.children);
  for (let k = 0; k < afterKids.length; k++) {
    const cur = afterKids[k];
    if (!cur || typeof cur.getAttribute !== "function" || cur.getAttribute(uMsgSel) !== "user-message") continue;
    const prev = k > 0 ? afterKids[k - 1] : null;
    const prevIsUser = Boolean(prev && typeof prev.getAttribute === "function" && prev.getAttribute(uMsgSel) === "user-message");
    const stepEl = typeof cur.querySelector === "function" ? cur.querySelector(uStepSel) : null;
    if (stepEl && stepEl.classList) {
      stepEl.classList.toggle("pt-0.5", prevIsUser);
      stepEl.classList.toggle("pt-6", !prevIsUser);
    }
  }

  /* Wave 73 + Wave 75: run integrity sweep + broken-img sweep + sticker URL normalization + changed-files-card mount */
  sweepChatThreadIntegrity(threadEl);
  applyLatestTurnPositioning(threadEl);
  if (typeof threadEl.querySelectorAll === "function") {
    if (typeof window !== "undefined" && window.location && /^https?:$/i.test(String(window.location.protocol || ""))) {
      const stickerImgs = threadEl.querySelectorAll('img.csg-sticker-img, img[data-agy-sticker="1"], img[src*="/api/stickers/"]');
      for (const sImg of stickerImgs) {
        const rawSrc = String(sImg.getAttribute("src") || "");
        const m = rawSrc.match(/^https?:\/\/[^/]+(\/api\/stickers\/[^?#]+.*)$/i);
        if (m && m[1]) {
          sImg.setAttribute("src", m[1]);
        }
      }
    }
    const imgs = threadEl.querySelectorAll("img:not(.csg-sticker-img)");
    for (const img of imgs) {
      if (img.complete && img.naturalWidth === 0) {
        const label = String(img.getAttribute("data-att-label") || img.alt || "Attachment");
        const wrap = img.parentElement;
        const chip = document.createElement("span");
        chip.className = "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-secondary text-foreground text-xs";
        chip.setAttribute("data-test" + "id", "user-message-document-chip");
        chip.textContent = label;
        if (wrap && wrap.parentElement && (wrap.tagName === "BUTTON" || wrap.classList?.contains("csg-att-thumb-btn"))) {
          wrap.parentElement.replaceChild(chip, wrap);
        } else if (img.parentElement) {
          img.parentElement.replaceChild(chip, img);
        }
      }
    }
  }

  if (typeof window !== "undefined" && typeof fetch === "function" && typeof threadEl.querySelector === "function") {
    const cfSel = "[data-test" + "id=\"changed-files-card\"]";
    const isLiveRunning = isConversationCurrentlyRunning(threadEl);
    if (isLiveRunning) {
      removeAllChangedFilesCards(threadEl);
      if (threadEl.parentElement) removeAllChangedFilesCards(threadEl.parentElement);
    } else if (!threadEl.querySelector(cfSel)) {
      let cid = (typeof threadEl.getAttribute === "function" && (threadEl.getAttribute("data-cascade-id") || threadEl.getAttribute("data-conversation-id"))) || "";
      if (!cid && window.location && window.location.search) {
        try {
          cid = new URLSearchParams(window.location.search).get("c") || "";
        } catch {}
      }
      if (cid && threadEl._csgDiffFetchedCid !== cid) {
        threadEl._csgDiffFetchedCid = cid;
        mountChangedFilesCard(threadEl, cid).catch(() => {});
      }
    }
  }

  return mergedCount;
}

/*
 * Wave 62c (#3124): Verbatim Antigravity update_steps Todo/Checklist Card
 * (media_1798263845796_893817ad.jpg).
 */
const ICON_STEP_CHECK_CIRCLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="csg-step-icon csg-step-icon-done shrink-0">' +
  '<path d="m424-296 282-282-56-56-226 226-114-114-56 56 170 170Zm56 216q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"/></svg>';
const ICON_STEP_PROGRESS_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="csg-step-icon csg-step-icon-progress shrink-0">' +
  '<circle cx="5.5" cy="5.5" r="1.45"/><circle cx="10.5" cy="5.5" r="1.45" opacity="0.55"/>' +
  '<circle cx="5.5" cy="10.5" r="1.45" opacity="0.55"/><circle cx="10.5" cy="10.5" r="1.45"/></svg>';
const ICON_STEP_PENDING_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true" class="csg-step-icon csg-step-icon-pending shrink-0">' +
  '<circle cx="12" cy="12" r="8.5"/></svg>';
const ICON_STEP_CANCEL_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="csg-step-icon csg-step-icon-cancel shrink-0">' +
  '<path d="m336-280 144-144 144 144 56-56-144-144 144-144-56-56-144 144-144-144-56 56 144 144-144 144 56 56ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"/></svg>';

export function renderStepsChecklistCard(steps) {
  if (!Array.isArray(steps) || steps.length === 0 || typeof document === "undefined") return null;
  const normalized = steps
    .map((s) => {
      if (!s) return null;
      if (typeof s === "string") return { title: s.trim(), status: "pending" };
      const title = String(s.title ?? s.step ?? s.label ?? s.text ?? "").trim();
      if (!title) return null;
      const raw = String(s.status ?? s.state ?? "pending").trim().toLowerCase();
      const status = raw === "done" || raw === "completed" || raw === "complete"
        ? "done"
        : raw === "in_progress" || raw === "running" || raw === "active"
          ? "in_progress"
          : raw === "failed" || raw === "error"
            ? "failed"
            : raw === "skipped" || raw === "cancelled" || raw === "canceled"
              ? "skipped"
              : "pending";
      return { title, status };
    })
    .filter(Boolean);
  if (normalized.length === 0) return null;

  const card = document.createElement("div");
  card.setAttribute("data-test" + "id", "step-plan");
  card.setAttribute("data-csg-steps-card", "1");
  card.className = "rounded-xl border border-border px-3 py-2 my-1.5";

  const ol = document.createElement("ol");
  ol.className = "m-0 flex list-none flex-col gap-2 p-0";

  for (const item of normalized) {
    const row = document.createElement("li");
    row.setAttribute("data-test" + "id", "step-plan-item");
    row.setAttribute("data-status", item.status);
    row.setAttribute("data-step-status", item.status);
    row.className = "flex min-w-0 items-start gap-3 text-base";
    const iconSvg = item.status === "done"
      ? ICON_STEP_CHECK_CIRCLE_SVG
      : item.status === "in_progress"
        ? ICON_STEP_PROGRESS_SVG
        : (item.status === "failed" || item.status === "skipped")
          ? ICON_STEP_CANCEL_SVG
          : ICON_STEP_PENDING_SVG;
    const iconColorCls = item.status === "failed"
      ? "text-error"
      : item.status === "done"
        ? "text-secondary-foreground"
        : item.status === "in_progress"
          ? "text-foreground"
          : "text-muted-foreground";
    const titleCls = item.status === "skipped"
      ? "min-w-0 text-muted-foreground line-through opacity-70"
      : item.status === "done" || item.status === "pending"
        ? "min-w-0 text-muted-foreground"
        : "min-w-0 text-foreground";
    row.innerHTML =
      `<span class="inline-flex shrink-0 items-center justify-center mt-0.5 ${iconColorCls}">${iconSvg}</span>` +
      `<span class="${titleCls}">${escapeHtml(item.title)}</span>`;
    ol.appendChild(row);
  }
  card.appendChild(ol);
  return card;
}

export function mountStepsChecklistCard(threadEl, steps) {
  const root = threadEl || (typeof document !== "undefined" ? document.querySelector("#csg-slot-chat .csg-live-chat-thread") : null);
  if (!root || typeof root.querySelectorAll !== "function") return null;
  for (const existing of root.querySelectorAll('[data-csg-steps-card="1"]')) {
    if (existing && typeof existing.remove === "function") existing.remove();
  }
  const hasActiveStep = Array.isArray(steps) && steps.some((s) => {
    const raw = String(typeof s === "string" ? "pending" : (s?.status ?? s?.state ?? "pending")).trim().toLowerCase();
    return raw === "in_progress" || raw === "running" || raw === "active" || raw === "pending" || raw === "failed" || raw === "error";
  });
  if (!hasActiveStep) return null;
  const card = renderStepsChecklistCard(steps);
  if (!card) return null;
  const turnCardsSel = "[data-test" + "id=\"turn-cards-container\"]";
  const turnCardsList = root.querySelectorAll(turnCardsSel);
  const lastTurnCards = turnCardsList.length > 0 ? turnCardsList[turnCardsList.length - 1] : null;
  if (lastTurnCards && typeof lastTurnCards.insertBefore === "function") {
    lastTurnCards.insertBefore(card, lastTurnCards.firstElementChild);
    return card;
  }
  const tbSel = "[data-test" + "id=\"cascade-system-message-toolbar\"]";
  const tbList = root.querySelectorAll(tbSel);
  const lastTb = tbList.length > 0 ? tbList[tbList.length - 1] : null;
  const tbHost = lastTb && lastTb.parentElement;
  if (tbHost && tbHost.parentElement && typeof tbHost.parentElement.insertBefore === "function") {
    tbHost.parentElement.insertBefore(card, tbHost);
  } else {
    root.appendChild(card);
  }
  return card;
}

/*
 * Wave 31b: Verbatim changed-files-card from parity/reverse/bundles/main.js:17833-17837.
 * Renders ONLY when file_count > 0 from live GET /api/diff?id=<cid> (never fabricated).
 */
export function renderChangedFilesCard(diffPayload, opts = {}) {
  if (!diffPayload || typeof diffPayload !== "object") return null;
  const rev = diffPayload.review && typeof diffPayload.review === "object" ? diffPayload.review : null;
  const files = Array.isArray(diffPayload.files)
    ? diffPayload.files
    : (Array.isArray(diffPayload.changed_files)
      ? diffPayload.changed_files
      : (rev && Array.isArray(rev.files)
        ? rev.files
        : (rev && Array.isArray(rev.changed_files) ? rev.changed_files : [])));
  const fileCount = Number(
    diffPayload.file_count ??
    diffPayload.changed_files_count ??
    rev?.files_changed ??
    rev?.file_count ??
    files.length
  ) || 0;
  if (fileCount <= 0) return null;

  const conversationId = opts.conversationId || diffPayload.conversation_id || diffPayload.id || "";
  const totalAdditions = Number(
    diffPayload.total_additions ??
    diffPayload.review_added ??
    rev?.added ??
    rev?.additions ??
    files.reduce((acc, f) => acc + (Number(f.additions) || 0), 0)
  ) || 0;
  const totalDeletions = Number(
    diffPayload.total_deletions ??
    diffPayload.review_removed ??
    rev?.removed ??
    rev?.deletions ??
    files.reduce((acc, f) => acc + (Number(f.deletions) || 0), 0)
  ) || 0;

  let expanded = Boolean(opts.expanded);

  const card = document.createElement("div");
  card.setAttribute("data-test" + "id", "changed-files-card");
  card.className = "flex flex-col w-full select-none csg-changed-files-card";

  const header = document.createElement("div");
  header.setAttribute("data-test" + "id", "changed-files-card-header");
  const headerBaseCls = "flex flex-nowrap items-center justify-between pl-3 p-2 border border-border files-changed-header gap-1 transition-colors duration-200 cursor-pointer hover:bg-muted active:bg-secondary/80";
  header.className = `${headerBaseCls} ${expanded ? "rounded-t-xl" : "rounded-xl"}`;

  const left = document.createElement("div");
  left.className = "flex items-center gap-1.5 overflow-hidden";

  const titleSpan = document.createElement("span");
  titleSpan.className = "text-secondary-foreground truncate";
  titleSpan.textContent = `${fileCount} ${fileCount === 1 ? "file" : "files"} changed`;
  left.appendChild(titleSpan);

  const statsWrap = document.createElement("div");
  statsWrap.className = "flex items-center gap-0.5";
  const addSpan = document.createElement("span");
  addSpan.className = "text-green-500 csg-diff-add";
  addSpan.textContent = `+${totalAdditions}`;
  const delSpan = document.createElement("span");
  delSpan.className = "text-red-500 csg-diff-del";
  delSpan.textContent = `-${totalDeletions}`;
  statsWrap.appendChild(addSpan);
  statsWrap.appendChild(delSpan);
  left.appendChild(statsWrap);

  const chevWrap = document.createElement("span");
  chevWrap.className = "inline-flex shrink-0 items-center";
  chevWrap.innerHTML = ICON_WORKED_FOR_CHEVRON_SVG;
  const chevSvg = chevWrap.firstElementChild;
  if (chevSvg && expanded) {
    chevSvg.classList.add("rotate-90", "text-secondary-foreground");
  }
  left.appendChild(chevWrap);
  header.appendChild(left);

  const reviewBtn = document.createElement("button");
  reviewBtn.type = "button";
  reviewBtn.setAttribute("data-test" + "id", "changed-files-card-review");
  reviewBtn.className = "shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded-md cursor-pointer select-none border bg-muted hover:bg-secondary transition-colors text-secondary-foreground hover:text-foreground review-button";
  reviewBtn.innerHTML = `${ICON_DIFFERENCE_SVG}<span>Review</span>`;
  reviewBtn.addEventListener("click", (ev) => {
    if (ev && typeof ev.stopPropagation === "function") ev.stopPropagation();
    if (typeof opts.onReview === "function") opts.onReview(diffPayload);
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      const openEv = new CustomEvent("csg:open-review-diff", {
        detail: { conversation_id: conversationId, conversationId, diff: diffPayload },
        cancelable: true
      });
      window.dispatchEvent(openEv);
      if (!openEv.defaultPrevented) {
        window.dispatchEvent(new CustomEvent("csg:open-aux-view", {
          detail: { view: "Review", conversationId, diff: diffPayload }
        }));
      }
    }
  });
  header.appendChild(reviewBtn);
  card.appendChild(header);

  const listOuter = document.createElement("div");
  listOuter.className = "relative w-full";
  listOuter.style.display = expanded ? "block" : "none";

  const listBox = document.createElement("div");
  listBox.className = "border border-card-border border-t-0 p-1 rounded-b-xl flex flex-col gap-1 overflow-y-auto max-h-[300px]";

  const listInner = document.createElement("div");
  listInner.className = "flex flex-col gap-px";

  for (const f of files) {
    const filePath = String(f.path || "");
    const slashIdx = filePath.lastIndexOf("/");
    const fileBaseName = slashIdx >= 0 ? filePath.slice(slashIdx + 1) : filePath;
    const dirPath = slashIdx > 0 ? filePath.slice(0, slashIdx) : "";
    const fileUri = filePath.startsWith("file://") ? filePath : `file://${filePath}`;
    const fAdd = Number(f.additions) || 0;
    const fDel = Number(f.deletions) || 0;
    const iconSvg = getFileExtensionIconSvg(filePath);

    const rowBtn = document.createElement("div");
    rowBtn.setAttribute("role", "button");
    rowBtn.setAttribute("tabindex", "0");
    rowBtn.setAttribute("data-test" + "id", "changed-files-card-file");
    rowBtn.setAttribute("data-file-uri", fileUri);
    rowBtn.setAttribute("data-file-path", filePath);
    rowBtn.className = "flex w-full items-center justify-between gap-1.5 px-2 py-1 min-w-0 cursor-pointer group/file-title rounded-md hover:bg-muted";
    rowBtn.innerHTML =
      `<span class="inline-flex items-center gap-1.5 min-w-0 flex-1">` +
      `<span class="inline-flex shrink-0 items-center">${iconSvg}</span>` +
      `<span data-test` + `id="file-title-name" class="truncate min-w-0 text-secondary-foreground group-hover/file-title:text-foreground">${escapeHtml(fileBaseName)}</span>` +
      (dirPath ? `<span class="truncate text-sm text-muted-foreground flex-1 min-w-0">${escapeHtml(dirPath)}</span>` : "") +
      `</span>` +
      `<div class="flex items-center gap-1 text-sm font-medium shrink-0">` +
      `<span class="text-green-500">+${fAdd}</span>` +
      `<span class="text-red-500">-${fDel}</span>` +
      `</div>`;
    const openRow = () => {
      if (typeof opts.onFileClick === "function") opts.onFileClick(filePath, diffPayload);
      if (typeof window !== "undefined" && typeof CustomEvent === "function") {
        const openEv = new CustomEvent("csg:open-review-diff", {
          detail: { conversation_id: conversationId, conversationId, file: filePath, diff: diffPayload },
          cancelable: true
        });
        window.dispatchEvent(openEv);
        if (!openEv.defaultPrevented) {
          window.dispatchEvent(new CustomEvent("csg:open-aux-view", {
            detail: { view: "Review", conversationId, file: filePath, diff: diffPayload }
          }));
        }
      }
    };
    rowBtn.addEventListener("click", openRow);
    rowBtn.addEventListener("keydown", (ev) => {
      if (ev && (ev.key === "Enter" || ev.key === " ")) {
        ev.preventDefault();
        openRow();
      }
    });
    listInner.appendChild(rowBtn);
  }

  listBox.appendChild(listInner);
  listOuter.appendChild(listBox);
  card.appendChild(listOuter);

  header.addEventListener("click", () => {
    expanded = !expanded;
    header.className = `${headerBaseCls} ${expanded ? "rounded-t-xl" : "rounded-xl"}`;
    listOuter.style.display = expanded ? "block" : "none";
    if (chevSvg) {
      chevSvg.classList.toggle("rotate-90", expanded);
      chevSvg.classList.toggle("text-secondary-foreground", expanded);
    }
    dispatchChatJs2Wasm(J2W_CHAT_NODE.changedFilesToggle, J2W_EV_CLICK, {
      expanded,
      file_count: fileCount
    });
  });

  return card;
}

export async function fetchConversationDiff(conversationId, opts = {}) {
  if (!conversationId) return null;
  const fetchImpl = opts.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  if (!fetchImpl) return null;
  const qs = `id=${encodeURIComponent(conversationId)}`;
  const base = opts.endpointBase || "";
  const apiBase = resolveApiBase();
  const urls = base
    ? [`${base}/api/diff?${qs}`]
    : (apiBase && apiBase !== "" ? [`/api/diff?${qs}`, `${apiBase}/api/diff?${qs}`] : [`/api/diff?${qs}`]);

  for (const url of urls) {
    try {
      const resp = await fetchImpl(url, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (data && typeof data === "object") return data;
    } catch {
      /* fall through to fallback endpoint */
    }
  }
  return null;
}

let changedFilesMountGen = 0;

export function isConversationCurrentlyRunning(containerEl = null, opts = {}) {
  if (opts && (opts.isRunning === true || opts.is_running === true)) return true;
  const st = String(opts?.status || "").toLowerCase();
  if (st === "running" || st === "streaming") return true;
  if (containerEl) {
    if (containerEl.dataset?.csgRunning === "1") return true;
    if (typeof containerEl.getAttribute === "function" && containerEl.getAttribute("data-csg-running") === "1") return true;
  }
  if (typeof document !== "undefined" && typeof document.querySelector === "function") {
    if (document.querySelector('[data-csg-live-status="1"]')) return true;
    if (document.querySelector('.csg-live-chat-thread[data-csg-running="1"]')) return true;
    if (document.querySelector('#csg-shell-send[data-running="true"], #csg-shell-send.is-running, [data-testid="send-button"][data-running="true"], [data-testid="send-button"].is-running, [data-testid="send-button"][aria-label="Stop"]')) {
      return true;
    }
  }
  return false;
}

function removeAllChangedFilesCards(root) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  const cardSel = "[data-test" + "id=\"changed-files-card\"]";
  const hdrSel = "[data-test" + "id=\"changed-files-card-header\"]";
  const nodes = root.querySelectorAll(`${cardSel}, ${hdrSel}`);
  for (const n of nodes) {
    if (n && typeof n.remove === "function") n.remove();
  }
}

export async function mountChangedFilesCard(containerEl, conversationIdOrOverview, opts = {}) {
  if (!containerEl || !conversationIdOrOverview) return { card: null, diff: null };
  const isOverviewObj = typeof conversationIdOrOverview === "object" && conversationIdOrOverview !== null;
  const conversationId = isOverviewObj
    ? String(conversationIdOrOverview.conversation_id || conversationIdOrOverview.id || opts.conversationId || "")
    : String(conversationIdOrOverview || "");
  const gen = ++changedFilesMountGen;
  const scopeRoot = containerEl.parentElement || containerEl;
  const activeCidBefore = (typeof containerEl.getAttribute === "function" && containerEl.getAttribute("data-cascade-id")) ||
    (scopeRoot && typeof scopeRoot.getAttribute === "function" && scopeRoot.getAttribute("data-cascade-id")) ||
    "";
  const cardSel = "[data-test" + "id=\"changed-files-card\"]";
  const existingCard = (typeof scopeRoot.querySelector === "function" && scopeRoot.querySelector(cardSel)) ||
    (typeof containerEl.querySelector === "function" && containerEl.querySelector(cardSel)) ||
    null;
  const existingCid = existingCard && typeof existingCard.getAttribute === "function"
    ? existingCard.getAttribute("data-csg-conv-id") || ""
    : "";
  if (existingCard && existingCid && conversationId && existingCid !== conversationId) {
    removeAllChangedFilesCards(scopeRoot);
    removeAllChangedFilesCards(containerEl);
  }

  let diff = opts.diffPayload || (isOverviewObj ? conversationIdOrOverview : null);
  if (!diff && conversationId) {
    diff = await fetchConversationDiff(conversationId, opts);
  }
  if (gen !== changedFilesMountGen) return { card: null, diff, stale: true };

  const activeCid = (typeof containerEl.getAttribute === "function" && containerEl.getAttribute("data-cascade-id")) ||
    (scopeRoot && typeof scopeRoot.getAttribute === "function" && scopeRoot.getAttribute("data-cascade-id")) ||
    activeCidBefore;
  if (activeCid && conversationId && activeCid !== conversationId) return { card: null, diff, stale: true };

  if (!diff) {
    /* Transient poll failure: preserve existing card for same conversation (zero flicker) */
    const keep = (typeof scopeRoot.querySelector === "function" && scopeRoot.querySelector(cardSel)) || null;
    if (keep && keep.getAttribute("data-csg-conv-id") === conversationId) {
      return { card: keep, diff: null, kept: true };
    }
    return { card: null, diff: null };
  }

  const card = renderChangedFilesCard(diff, { ...opts, conversationId });
  if (!card) {
    const revCheck = diff.review && typeof diff.review === "object" ? diff.review : null;
    const hasExplicitDiffCount =
      Object.prototype.hasOwnProperty.call(diff, "file_count") ||
      Object.prototype.hasOwnProperty.call(diff, "changed_files_count") ||
      (revCheck && (
        Object.prototype.hasOwnProperty.call(revCheck, "files_changed") ||
        Object.prototype.hasOwnProperty.call(revCheck, "file_count")
      )) ||
      Array.isArray(diff.files) ||
      Array.isArray(diff.changed_files);
    if (!hasExplicitDiffCount) {
      const keep = (typeof scopeRoot.querySelector === "function" && scopeRoot.querySelector(cardSel)) || null;
      if (keep && keep.getAttribute("data-csg-conv-id") === conversationId) {
        return { card: keep, diff, kept: true };
      }
    }
    removeAllChangedFilesCards(scopeRoot);
    removeAllChangedFilesCards(containerEl);
    return { card: null, diff };
  }
  const rev = diff.review && typeof diff.review === "object" ? diff.review : null;
  const fCount = Number(diff.file_count ?? diff.changed_files_count ?? rev?.files_changed ?? rev?.file_count ?? (Array.isArray(diff.files) ? diff.files.length : 0)) || 0;
  const fAdd = Number(diff.total_additions ?? diff.review_added ?? rev?.added ?? rev?.additions ?? 0) || 0;
  const fDel = Number(diff.total_deletions ?? diff.review_removed ?? rev?.removed ?? rev?.deletions ?? 0) || 0;
  const diffKey = `${conversationId}:${fCount}:${fAdd}:${fDel}`;
  card.setAttribute("data-csg-conv-id", conversationId);
  card.setAttribute("data-csg-diff-key", diffKey);

  const curCard = (typeof scopeRoot.querySelector === "function" && scopeRoot.querySelector(cardSel)) ||
    (typeof containerEl.querySelector === "function" && containerEl.querySelector(cardSel)) ||
    null;
  if (curCard && typeof curCard.getAttribute === "function" && curCard.getAttribute("data-csg-diff-key") === diffKey) {
    return { card: curCard, diff, unchanged: true };
  }

  removeAllChangedFilesCards(scopeRoot);
  removeAllChangedFilesCards(containerEl);

  /* Wave 32f + Wave 61b: place changed-files-card ABOVE the idle status summary & final 4-icon response action bar */
  if (opts.beforeNode && opts.beforeNode.parentElement === containerEl) {
    containerEl.insertBefore(card, opts.beforeNode);
  } else {
    const turnCardsSel = "[data-test" + "id=\"turn-cards-container\"]";
    const turnCardsList = typeof containerEl.querySelectorAll === "function"
      ? containerEl.querySelectorAll(turnCardsSel)
      : [];
    const lastTurnCards = turnCardsList.length > 0 ? turnCardsList[turnCardsList.length - 1] : null;
    if (lastTurnCards && typeof lastTurnCards.appendChild === "function") {
      lastTurnCards.appendChild(card);
    } else {
      const tbSel = "[data-test" + "id=\"cascade-system-message-toolbar\"]";
      const tbList = typeof containerEl.querySelectorAll === "function"
        ? containerEl.querySelectorAll(tbSel)
        : [];
      const lastTb = tbList.length > 0 ? tbList[tbList.length - 1] : null;
      const tbHost = lastTb && lastTb.parentElement;
      if (tbHost && tbHost.parentElement && typeof tbHost.parentElement.insertBefore === "function") {
        tbHost.parentElement.insertBefore(card, tbHost);
      } else {
        containerEl.appendChild(card);
      }
    }
  }
  return { card, diff };
}

export function formatIdleStatusSummary(info = {}) {
  if (!info || typeof info !== "object") return "";
  const subRunning = Math.max(
    0,
    Number(info.running_subagents_count ?? info.subagentsRunning ?? info.subagents_running ?? 0) || 0
  );
  const subWaiting = Math.max(
    0,
    Number(info.waiting_subagents_count ?? info.waitingSubagents ?? 0) || 0
  );
  const tasksRunning = Math.max(
    0,
    Number(
      info.running_bg ??
      info.runningBg ??
      info.running_background_tasks_count ??
      info.background_tasks_running ??
      info.backgroundTasksRunning ??
      info.tasksRunning ??
      0
    ) || 0
  );
  const timersRunning = Math.max(
    0,
    Number(
      info.running_timers_count ??
      info.runningTimersCount ??
      info.timers_running ??
      info.timersRunning ??
      0
    ) || 0
  );
  const activeGoals = Math.max(
    0,
    Number(
      info.active_goals_count ??
      info.activeGoals ??
      info.active_goals ??
      (Array.isArray(info.goals) ? info.goals.filter((g) => g && g.active !== false && !g.done && g.status !== "completed" && g.status !== "cancelled").length : 0)
    ) || 0
  );
  const blocked = Math.max(0, Number(info.blocked ?? info.blockedSubagents ?? info.blocked_subagents ?? 0) || 0);

  /* Honor non-empty explicit status_summary even when idle */
  const explicitSummary = String(info.status_summary ?? info.statusSummary ?? "").trim();
  if (info.compacting === true) {
    return "Compacting";
  }
  if (explicitSummary && !(subRunning > 0 && /^waiting\s+on\b/i.test(explicitSummary))) {
    return explicitSummary;
  }

  const parts = [];
  if (timersRunning > 0) {
    parts.push(timersRunning === 1 ? "Waiting for timer" : `Waiting for ${timersRunning} timers`);
  }
  const totalRun = subRunning + tasksRunning;
  if (totalRun > 0) {
    const noun = subRunning > 0 && tasksRunning > 0
      ? "subagents/tasks"
      : subRunning > 0
        ? (subRunning === 1 ? "subagent" : "subagents")
        : (tasksRunning === 1 ? "task" : "tasks");
    parts.push(`${totalRun} ${noun} running`);
  } else if (subWaiting > 0) {
    parts.push(`Waiting on ${subWaiting} ${subWaiting === 1 ? "subagent" : "subagents"}`);
  }
  if (activeGoals > 0) {
    parts.push(`${activeGoals} ${activeGoals === 1 ? "active goal" : "active goals"}`);
  }
  if (blocked > 0) {
    if (parts.length === 0) {
      parts.push(`${blocked} ${blocked === 1 ? "subagent" : "subagents"} blocked`);
    } else {
      parts.push(`${blocked} blocked`);
    }
  }
  return parts.join(", ");
}

export async function syncTurnIdleStatusFromOverview(conversationId, opts = {}) {
  if (!conversationId) return null;
  const fetchImpl = opts.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  if (!fetchImpl) return null;
  const enc = encodeURIComponent(conversationId);
  const base = opts.endpointBase || "";
  const apiBase = resolveApiBase();
  const urls = base
    ? [`${base}/api/conversations/${enc}/overview`]
    : (apiBase && apiBase !== ""
      ? [`/api/conversations/${enc}/overview`, `${apiBase}/api/conversations/${enc}/overview`]
      : [`/api/conversations/${enc}/overview`]);
  for (const url of urls) {
    try {
      const resp = await fetchImpl(url, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: { Accept: "application/json" }
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      if (data && typeof data === "object") {
        updateTurnIdleStatus(opts.threadEl || null, data);
        return data;
      }
    } catch {
      /* fall through to next endpoint */
    }
  }
  return null;
}

export function createIdleStatusSummaryButton(summaryText, opts = {}) {
  const row = document.createElement("div");
  row.setAttribute("data-csg-idle-status-row", "1");
  row.className = "flex items-center gap-1.5 w-full";

  const btn = document.createElement("div");
  btn.setAttribute("role", "button");
  btn.setAttribute("tabindex", "0");
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("data-csg-idle-status", "1");
  btn.setAttribute("data-test" + "id", "idle-status-text");
  btn.className = "flex items-center gap-1.5 text-muted-foreground min-w-0 max-w-full tabular-nums border-none bg-transparent outline-none cursor-pointer hover:text-foreground active:text-foreground text-left truncate";
  const shimmer = document.createElement("span");
  shimmer.className = "animate-shimmer-text truncate";
  const mask = document.createElement("span");
  mask.className = "shimmer-text-mask";
  const track = document.createElement("span");
  track.className = "shimmer-text-track";
  const content = document.createElement("span");
  content.className = "shimmer-text-content";
  content.textContent = String(summaryText || "");
  track.appendChild(content);
  mask.appendChild(track);
  shimmer.appendChild(mask);
  btn.appendChild(shimmer);
  const activate = () => {
    if (typeof opts.onOpenRunningItems === "function") {
      opts.onOpenRunningItems();
      return;
    }
    if (typeof window !== "undefined" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:open-aux-view", { detail: { view: "Subagents" } }));
    }
  };
  btn.addEventListener("click", activate);
  btn.addEventListener("keydown", (ev) => {
    if (ev && (ev.key === "Enter" || ev.key === " ")) {
      ev.preventDefault();
      activate();
    }
  });
  row.appendChild(btn);

  return row;
}

export function updateTurnIdleStatus(threadEl, info = {}) {
  const root = threadEl || (typeof document !== "undefined" ? document.querySelector("#csg-slot-chat .csg-live-chat-thread") : null);
  if (!root || typeof root.querySelectorAll !== "function") return null;
  const strayInline = typeof document !== "undefined" ? document.getElementById("csg-inline-subagents-status") : null;
  if (strayInline && typeof strayInline.remove === "function") strayInline.remove();
  const existingRows = root.querySelectorAll('[data-csg-idle-status-row="1"], [data-csg-idle-status="1"]');
  const hasLiveStatus =
    root.dataset?.csgRunning === "1" ||
    Boolean(root.querySelector('[data-csg-live-status="1"], [data-csg-working-glimmer="1"]')) ||
    Boolean(typeof document !== "undefined" && document.querySelector('#csg-slot-chat [data-csg-live-status="1"], #csg-slot-chat [data-csg-working-glimmer="1"]'));
  const summaryText = hasLiveStatus ? "" : formatIdleStatusSummary(info);
  if (!summaryText) {
    for (const el of existingRows) {
      if (el && typeof el.remove === "function") el.remove();
    }
    return null;
  }
  const tbSel = "[data-test" + "id=\"cascade-system-message-toolbar\"]";
  const tbList = root.querySelectorAll(tbSel);
  const lastTb = tbList.length > 0 ? tbList[tbList.length - 1] : null;
  if (!lastTb) return null;

  let keep = null;
  for (const el of existingRows) {
    if (!keep && el.getAttribute("data-csg-idle-status-row") === "1" && el.parentElement === lastTb) {
      keep = el;
    } else if (el && (!keep || !keep.contains(el)) && typeof el.remove === "function") {
      el.remove();
    }
  }
  if (keep) {
    const contentEl = keep.querySelector(".shimmer-text-content");
    if (contentEl && contentEl.textContent !== summaryText) {
      contentEl.textContent = summaryText;
    }
    if (lastTb.firstElementChild !== keep) {
      lastTb.insertBefore(keep, lastTb.firstElementChild);
    }
    return keep;
  }
  const rowEl = createIdleStatusSummaryButton(summaryText, info);
  lastTb.insertBefore(rowEl, lastTb.firstElementChild);
  return rowEl;
}

/*
 * Verbatim upstream turn-positioning and smooth scroll-on-send (main.js JJd/ixd/jxd/kxd @8926880-8929200, @9431420)
 */
export const DEFAULT_RESERVED_OFFSET_PX = 50;
const LATEST_TURN_ANIMS = new WeakMap();

export function formatTurnReservedMinHeight(reservedOffsetPx = DEFAULT_RESERVED_OFFSET_PX) {
  const px = Number.isFinite(Number(reservedOffsetPx)) ? Number(reservedOffsetPx) : DEFAULT_RESERVED_OFFSET_PX;
  return `calc(75cqh - ${px}px)`;
}

export function isNonExplicitTriggerTurn(turnOrEl) {
  if (!turnOrEl) return false;
  if (typeof turnOrEl === "object" && typeof turnOrEl.getAttribute === "function") {
    if (turnOrEl.getAttribute("data-csg-status-row") === "1") return true;
    const statusKind = String(turnOrEl.getAttribute("data-csg-status-kind") || "").toLowerCase();
    if (statusKind === "ci_firehose" || statusKind === "system" || statusKind === "scheduled" || statusKind === "automation" || statusKind === "agent_message") {
      return true;
    }
    const statusTitle = String(turnOrEl.getAttribute("data-csg-status-title") || "");
    if (/\b(?:CI\s+Firehose|[A-Za-z0-9._-]+\s+Audit|Cross-project\s+message|Message\s+from\s+|CI\s+Watchdog)\b/i.test(statusTitle)) {
      return true;
    }
    const textSample = String(turnOrEl.textContent || "").slice(0, 600);
    if (SSR_CI_FIREHOSE_RE.test(textSample) || SSR_SYSTEM_MSG_RE.test(textSample) || /\[Cross-project message\]|^Cross-project message\b/im.test(textSample)) {
      return true;
    }
    return false;
  }
  const src = String(turnOrEl.source ?? turnOrEl.metadata?.source ?? "").toUpperCase();
  if (src && src !== "UNSPECIFIED" && src !== "USER_EXPLICIT" && src !== "CORTEX_STEP_SOURCE_UNSPECIFIED" && src !== "CORTEX_STEP_SOURCE_USER_EXPLICIT") {
    return true;
  }
  const kind = String(turnOrEl.kind || "").toLowerCase();
  if (kind === "ci_firehose" || kind === "system" || kind === "scheduled" || kind === "automation" || kind === "agent_message") {
    return true;
  }
  const txt = String(turnOrEl.content ?? turnOrEl.text ?? turnOrEl.title ?? "");
  return Boolean(
    SSR_CI_FIREHOSE_RE.test(txt) ||
    SSR_SYSTEM_MSG_RE.test(txt) ||
    /\[Cross-project message\]|^Cross-project message\b/im.test(txt)
  );
}

export function applyLatestTurnPositioning(threadEl, opts = {}) {
  if (!threadEl || !threadEl.children || typeof document === "undefined") return null;
  const reservedOffsetPx = Number.isFinite(Number(opts.reservedOffsetPx))
    ? Number(opts.reservedOffsetPx)
    : DEFAULT_RESERVED_OFFSET_PX;
  const tidAttr = "data-test" + "id";

  const isUserEl = (el) => Boolean(
    el && (
      (typeof el.getAttribute === "function" && el.getAttribute(tidAttr) === "user-message") ||
      (el.classList && el.classList.contains("csg-msg-user"))
    )
  );
  const isStatusEl = (el) => Boolean(
    el && typeof el.getAttribute === "function" && el.getAttribute("data-csg-status-row") === "1"
  );
  const isTurnWrap = (el) => Boolean(
    el && typeof el.getAttribute === "function" && el.getAttribute("data-csg-latest-turn-wrap") === "1"
  );
  const getWrapLead = (wrapEl) => {
    const inner = wrapEl.querySelector ? (wrapEl.querySelector("[data-turn-content]") || wrapEl.firstElementChild) : wrapEl.firstElementChild;
    return inner ? inner.firstElementChild : null;
  };

  const kids = Array.from(threadEl.children).filter((ch) => ch && ch.tagName !== "H1");
  if (kids.length === 0) return null;

  /* Locate the start of the latest turn (handles direct nodes AND already-wrapped latest-turn containers) */
  let startIdx = -1;
  for (let i = kids.length - 1; i >= 0; i--) {
    const ch = kids[i];
    if (isTurnWrap(ch)) {
      const lead = getWrapLead(ch);
      if (isUserEl(lead) || isStatusEl(lead)) {
        startIdx = i;
        break;
      }
      continue;
    }
    if (isUserEl(ch) || isStatusEl(ch)) {
      startIdx = i;
      break;
    }
  }
  if (startIdx < 0) startIdx = kids.length - 1;

  const anchorNode = kids[startIdx];
  const leadNode = isTurnWrap(anchorNode) ? getWrapLead(anchorNode) : anchorNode;
  const isExplicitUser = Boolean(
    leadNode && isUserEl(leadNode) && !isNonExplicitTriggerTurn(leadNode)
  );
  const shouldReserve = Boolean(opts.forceReserve) || (isExplicitUser && opts.isIdle !== true);

  let wrapper = null;
  let content = null;
  if (isTurnWrap(anchorNode)) {
    wrapper = anchorNode;
    content = (wrapper.querySelector && wrapper.querySelector("[data-turn-content]")) || wrapper.firstElementChild;
    if (!content) {
      content = document.createElement("div");
      content.className = "flex flex-col gap-0.5 w-full scroll-mt-4";
      wrapper.appendChild(content);
    }
    for (let i = startIdx + 1; i < kids.length; i++) {
      content.appendChild(kids[i]);
    }
    content.setAttribute("data-turn-content", "latest");
  } else {
    wrapper = document.createElement("div");
    wrapper.className = "flex flex-col items-stretch w-full";
    wrapper.setAttribute("data-csg-latest-turn-wrap", "1");
    content = document.createElement("div");
    content.className = "flex flex-col gap-0.5 w-full scroll-mt-4";
    content.setAttribute("data-turn-content", "latest");
    threadEl.insertBefore(wrapper, anchorNode);
    for (let i = startIdx; i < kids.length; i++) {
      content.appendChild(kids[i]);
    }
    wrapper.appendChild(content);
  }

  /* Clear stale [data-turn-content="latest"] markers and reserved min-height on PREVIOUS turns only */
  const oldLatest = typeof threadEl.querySelectorAll === "function"
    ? Array.from(threadEl.querySelectorAll('[data-turn-content="latest"]'))
    : [];
  for (const el of oldLatest) {
    if (el === content) continue;
    el.removeAttribute("data-turn-content");
    const parent = el.parentElement;
    if (parent && parent !== threadEl && parent !== wrapper && parent.style && parent.style.minHeight) {
      parent.style.minHeight = "";
    }
  }

  const targetMinHeight = shouldReserve ? formatTurnReservedMinHeight(reservedOffsetPx) : "";
  if (wrapper && wrapper.style && wrapper.style.minHeight !== targetMinHeight) {
    wrapper.style.minHeight = targetMinHeight;
  }
  return { wrapper, content, reserved: shouldReserve };
}

export function animateLatestTurnSend(threadEl, viewportEl, reservedOffsetPx = DEFAULT_RESERVED_OFFSET_PX) {
  if (!threadEl || !viewportEl || reservedOffsetPx === undefined) return null;
  if (typeof window !== "undefined" && typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return null;
  }
  const latestContent = typeof threadEl.querySelector === "function"
    ? threadEl.querySelector('[data-turn-content="latest"]')
    : null;
  const wrapper = latestContent && latestContent.parentElement;
  if (!latestContent || !wrapper || !wrapper.style || !wrapper.style.minHeight) return null;
  if (typeof wrapper.animate !== "function" || (typeof wrapper.closest === "function" && wrapper.closest(".no-animations"))) {
    return null;
  }
  const prevAnim = LATEST_TURN_ANIMS.get(viewportEl);
  if (prevAnim && typeof prevAnim.cancel === "function") {
    try { prevAnim.cancel(); } catch (_) {}
  }
  const avail = Math.max(0, (viewportEl.clientHeight || 0) - reservedOffsetPx);
  const target75 = Math.max(0, Math.round((viewportEl.clientHeight || 0) * 0.75) - reservedOffsetPx);
  const topOffset = wrapper.getBoundingClientRect().top - viewportEl.getBoundingClientRect().top;
  const startHeight = Math.max(latestContent.offsetHeight || 0, Math.min(target75, avail - topOffset));
  if (target75 - startHeight <= 2) return null;
  const anim = wrapper.animate(
    [{ minHeight: `${startHeight}px` }, { minHeight: formatTurnReservedMinHeight(reservedOffsetPx) }],
    { duration: 400, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
  );
  LATEST_TURN_ANIMS.set(viewportEl, anim);
  const cleanup = () => {
    if (LATEST_TURN_ANIMS.get(viewportEl) === anim) LATEST_TURN_ANIMS.delete(viewportEl);
  };
  if (anim.finished && typeof anim.finished.then === "function") {
    anim.finished.then(cleanup, cleanup);
  }
  if (typeof anim.addEventListener === "function") {
    anim.addEventListener("cancel", cleanup, { once: true });
  }
  return anim;
}

export function renderMarkdown(mdText) {
  const raw = String(mdText || "");
  if (!raw) return "";
  const useCache = raw.length <= 32768;
  if (useCache) {
    const cached = lruGet(markdownLruCache, raw);
    if (cached !== undefined) return cached;
  }
  const hot = typeof globalThis !== "undefined" ? globalThis.CSGHot : null;
  if (hot && typeof hot.renderMarkdown === "function" && hot.isReady() && canUseHotMarkdown(raw)) {
    const hotHtml = hot.renderMarkdown(raw);
    if (hotHtml !== null) {
      if (useCache) lruSet(markdownLruCache, raw, hotHtml);
      return hotHtml;
    }
  }
  if (typeof document === "undefined") {
    const out = renderInlineMarkdown(raw);
    if (useCache) lruSet(markdownLruCache, raw, out);
    return out;
  }
  const tmp = document.createElement("div");
  tmp.appendChild(renderMarkdownToNodes(raw));
  const out = typeof tmp.innerHTML === "string" && tmp.innerHTML.length > 0
    ? tmp.innerHTML
    : renderInlineMarkdown(raw);
  if (useCache) lruSet(markdownLruCache, raw, out);
  return out;
}

if (typeof window !== "undefined") {
  window.CSGChatHighlightCode = highlightCode;
  window.CSGChatRenderer = {
    CSG_CHAT_SURFACE_ID,
    shouldUseCustomChat,
    mountChatSurfaceAB,
    streamWithPuterIfActive,
    renderMarkdownToNodes,
    renderMarkdown,
    renderInlineMarkdown,
    renderStickerHtml,
    highlightCode,
    normalizeStreamTurn,
    summarizeToolCalls,
    renderAttachmentsStrip,
    openAttachmentLightbox,
    buildConversationViewShell,
    renderStreamTurnToElement,
    mergeConsecutiveWorkedRows,
    formatWorkedForLabel,
    formatStepRowPresentation,
    groupToolCallsForSummary,
    buildCompactionDivider,
    DEFAULT_RESERVED_OFFSET_PX,
    formatTurnReservedMinHeight,
    isNonExplicitTriggerTurn,
    applyLatestTurnPositioning,
    animateLatestTurnSend,
    createInlineErrorBanner,
    dispatchChatMessage,
    formatRelativeTime,
    refreshRelativeTimestamps,
    ChatSseStreamClient,
    attachLazyScrollTopLoader,
    attachConversationScrollController,
    trimThreadTurnsToCap,
    clearThreadSubtree,
    DEFAULT_MAX_RENDERED_TURNS,
    resetWorkedForExpandedState,
    renderChangedFilesCard,
    fetchConversationDiff,
    mountChangedFilesCard,
    renderStepsChecklistCard,
    mountStepsChecklistCard,
    formatIdleStatusSummary,
    createIdleStatusSummaryButton,
    updateTurnIdleStatus,
    syncTurnIdleStatusFromOverview,
    getCollapsedSystemLabel,
    resolveSenderUuidLabel
  };

  if (!window.__csgChatIdleStatusListenersBound) {
    window.__csgChatIdleStatusListenersBound = true;
    const idleState = { statusSummary: "", subagentsRunning: 0, backgroundTasksRunning: 0, runningTimersCount: 0, activeGoals: 0, blockedSubagents: 0 };
    const syncIdleLine = () => {
      updateTurnIdleStatus(null, idleState);
    };
    const applyOverviewPayload = (d) => {
      if (!d || typeof d !== "object") return;
      const nextSummary = typeof d.status_summary === "string"
        ? d.status_summary.trim()
        : (typeof d.statusSummary === "string" ? d.statusSummary.trim() : "");
      if (nextSummary) idleState.statusSummary = nextSummary;
      if (d.running_timers_count != null || d.runningTimersCount != null || d.timers_running != null) {
        idleState.runningTimersCount = Math.max(
          0,
          Number(d.running_timers_count ?? d.runningTimersCount ?? d.timers_running ?? 0) || 0
        );
      }
      if (d.running_subagents_count != null || d.subagents_running != null || (d.subagents && d.subagents.running != null)) {
        idleState.subagentsRunning = Math.max(
          0,
          Number(d.running_subagents_count ?? d.subagents_running ?? d.subagents?.running ?? 0) || 0
        );
      }
      if (d.background_tasks_running != null) {
        idleState.backgroundTasksRunning = Math.max(0, Number(d.background_tasks_running) || 0);
      }
      if (d.active_goals_count != null || d.active_goals != null || Array.isArray(d.goals)) {
        idleState.activeGoals = Math.max(
          0,
          Number(
            d.active_goals_count ??
            d.active_goals ??
            (Array.isArray(d.goals) ? d.goals.filter((g) => g && g.active !== false && !g.done && g.status !== "completed" && g.status !== "cancelled").length : 0)
          ) || 0
        );
      }
      if (d.blocked_subagents != null) {
        idleState.blockedSubagents = Math.max(0, Number(d.blocked_subagents) || 0);
      }
      if (Array.isArray(d.steps)) {
        mountStepsChecklistCard(null, d.steps);
      }
      syncIdleLine();
    };
    window.addEventListener("csg:thread-snapshot", (ev) => applyOverviewPayload(ev && ev.detail));
    window.addEventListener("csg:overview-updated", (ev) => applyOverviewPayload(ev && ev.detail));
    window.addEventListener("csg:goals-updated", (ev) => {
      const d = (ev && ev.detail) || {};
      idleState.statusSummary = "";
      if (d.cleared) idleState.activeGoals = 0;
      else if (d.active_goals_count != null || d.active_goals != null) {
        idleState.activeGoals = Math.max(0, Number(d.active_goals_count ?? d.active_goals) || 0);
      } else if (Array.isArray(d.goals)) {
        idleState.activeGoals = d.goals.filter((g) => g && g.active !== false && !g.done && g.status !== "completed" && g.status !== "cancelled").length;
      } else if (d.title) {
        idleState.activeGoals = Math.max(1, idleState.activeGoals);
      }
      syncIdleLine();
    });
    window.addEventListener("csg:tab-activated", (ev) => {
      const cid = String((ev && ev.detail && (ev.detail.id || ev.detail.conversation_id)) || "").trim();
      if (cid) syncTurnIdleStatusFromOverview(cid).catch(() => {});
    });
    window.addEventListener("csg:new-conversation", () => {
      idleState.statusSummary = "";
      idleState.subagentsRunning = 0;
      idleState.backgroundTasksRunning = 0;
      idleState.activeGoals = 0;
      idleState.blockedSubagents = 0;
      syncIdleLine();
    });
    /* Wave 64 + Wave 67: delegated toggle for SSR worked-for-collapsible buttons (never double-toggle hydrated threads) + safe capture-phase attachment error fallback */
    if (typeof document !== "undefined") {
      document.addEventListener("click", (ev) => {
        const t = ev && ev.target;
        if (!t || typeof t.closest !== "function") return;
        const copyBtn = t.closest('button[data-csg-action="chat.code.copy"], button[data-csg-action="chat.command.copy"]');
        if (copyBtn && copyBtn.dataset.csgCopyBound !== "1") {
          ev.stopPropagation();
          const act = copyBtn.getAttribute("data-csg-action");
          let textToCopy = "";
          if (act === "chat.command.copy") {
            textToCopy = String(copyBtn.getAttribute("data-command") || "");
            if (!textToCopy) {
              const card = copyBtn.closest(".csg-command-card");
              const cmdEl = card && card.querySelector(".csg-command-text");
              if (cmdEl) textToCopy = cmdEl.textContent || "";
            }
          } else {
            const box = copyBtn.closest(".md-code-surface, .csg-codeblock");
            const codeEl = box && box.querySelector("pre > code, pre");
            if (codeEl) textToCopy = codeEl.textContent || "";
          }
          if (act === "chat.code.copy") {
            dispatchChatJs2Wasm(J2W_CHAT_NODE.codeBlockCopy, J2W_EV_CLICK, {
              bytes: textToCopy.length
            });
          }
          if (!copyBtn.dataset.csgOrigAriaLabel) {
            const cur = copyBtn.getAttribute("aria-label");
            copyBtn.dataset.csgOrigAriaLabel = (cur && cur !== "Copied" && cur !== "Copy failed") ? cur : "Copy";
          }
          const origLabel = copyBtn.dataset.csgOrigAriaLabel;
          const showCopied = (ok) => {
            if (copyBtn.__csgCopyResetTimer) clearTimeout(copyBtn.__csgCopyResetTimer);
            if (ok) {
              copyBtn.innerHTML = ICON_CHECK_SVG;
              copyBtn.setAttribute("aria-label", "Copied");
              copyBtn.setAttribute("title", "Copied");
              copyBtn.dataset.copied = "1";
              copyBtn.classList.add("is-copied");
            } else {
              copyBtn.setAttribute("aria-label", "Copy failed");
              copyBtn.setAttribute("title", "Copy failed");
            }
            copyBtn.__csgCopyResetTimer = setTimeout(() => {
              copyBtn.__csgCopyResetTimer = null;
              copyBtn.innerHTML = ICON_COPY_SVG;
              copyBtn.setAttribute("aria-label", origLabel);
              copyBtn.setAttribute("title", origLabel);
              delete copyBtn.dataset.copied;
              copyBtn.classList.remove("is-copied");
            }, 1500);
          };
          const fallbackCopy = () => {
            try {
              const ta = document.createElement("textarea");
              ta.value = textToCopy;
              ta.setAttribute("readonly", "");
              ta.style.cssText = "position:fixed;top:-9999px;left:-9999px;opacity:0;";
              document.body.appendChild(ta);
              ta.select();
              const ok = document.execCommand("copy");
              ta.remove();
              return Boolean(ok);
            } catch (_) {
              return false;
            }
          };
          if (textToCopy && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(textToCopy).then(
              () => showCopied(true),
              () => showCopied(fallbackCopy())
            );
          } else {
            showCopied(textToCopy ? fallbackCopy() : true);
          }
          return;
        }
        const codeWrapBtn = t.closest('button[data-csg-action="chat.code.wrap"]');
        if (codeWrapBtn) {
          const box = codeWrapBtn.closest(".md-code-surface, .csg-codeblock");
          const pre = box && box.querySelector(".csg-code-pre, pre");
          const langEl = box && box.querySelector(".csg-code-lang");
          const wrapped = pre ? !pre.classList.toggle("is-nowrap") : true;
          dispatchChatJs2Wasm(J2W_CHAT_NODE.codeBlockWrap, J2W_EV_CLICK, {
            lang: (langEl && langEl.textContent ? langEl.textContent.trim() : "") || "text",
            wrapped
          });
          return;
        }
        const codeExpandBtn = t.closest('button[data-csg-action="chat.code.expand"]');
        if (codeExpandBtn) {
          const box = codeExpandBtn.closest(".md-code-surface, .csg-codeblock");
          const langEl = box && box.querySelector(".csg-code-lang");
          const expanded = box ? box.classList.toggle("is-expanded") : false;
          dispatchChatJs2Wasm(J2W_CHAT_NODE.codeBlockExpand, J2W_EV_CLICK, {
            lang: (langEl && langEl.textContent ? langEl.textContent.trim() : "") || "text",
            expanded
          });
          return;
        }
        const codeHdr = t.closest(".csg-codeblock-header");
        if (codeHdr && codeHdr.dataset.csgHeaderBound !== "1" && !t.closest("button")) {
          const box = codeHdr.closest(".md-code-surface, .csg-codeblock");
          const langEl = codeHdr.querySelector(".csg-code-lang");
          const codeEl = box && box.querySelector("pre > code, pre");
          dispatchChatJs2Wasm(J2W_CHAT_NODE.codeBlockHeader, J2W_EV_CLICK, {
            lang: (langEl && langEl.textContent ? langEl.textContent.trim() : "") || "text",
            bytes: codeEl && codeEl.textContent ? codeEl.textContent.length : 0
          });
          return;
        }
        const respActionBtn = t.closest(
          'button[data-csg-action="chat.message.copy"], button[data-csg-action="chat.turn.fork"], button[data-csg-action="chat.turn.retry"], button[data-csg-action="chat.feedback.up"], button[data-csg-action="chat.feedback.down"]'
        );
        if (respActionBtn && respActionBtn.dataset.csgActionBound !== "1") {
          const act = respActionBtn.getAttribute("data-csg-action") || "";
          if (act === "chat.message.copy") {
            dispatchChatJs2Wasm(J2W_CHAT_NODE.responseCopy, J2W_EV_CLICK, { source: "ssr_toolbar" });
          } else if (act === "chat.turn.fork" || act === "chat.turn.retry") {
            dispatchChatJs2Wasm(J2W_CHAT_NODE.responseRetry, J2W_EV_CLICK, {
              action: act === "chat.turn.retry" ? "retry" : "fork",
              source: "ssr_toolbar"
            });
          } else if (act === "chat.feedback.up" || act === "chat.feedback.down") {
            dispatchChatJs2Wasm(J2W_CHAT_NODE.responseThumb, J2W_EV_CLICK, {
              rating: act === "chat.feedback.up" ? "up" : "down",
              source: "ssr_toolbar"
            });
          }
          return;
        }
        const inChatThread = t.closest("#csg-slot-chat, .csg-live-chat-thread, [data-markdown-root]");
        if (inChatThread) {
          const sidecarEl = t.closest('[data-sidecar-uri], a[href^="sidecar://"]');
          if (sidecarEl && (!sidecarEl.dataset || sidecarEl.dataset.csgLinkBound !== "1")) {
            const uri = sidecarEl.getAttribute("data-sidecar-uri") || sidecarEl.getAttribute("href") || "";
            dispatchChatJs2Wasm(J2W_CHAT_NODE.sidecarLink, J2W_EV_CLICK, { uri });
            return;
          }
          const convEl = t.closest('button[data-conversation-id], a[data-conversation-id], a[href^="conversation://"]');
          if (convEl && (!convEl.dataset || convEl.dataset.csgLinkBound !== "1")) {
            const rawHref = convEl.getAttribute("href") || "";
            const id = convEl.getAttribute("data-conversation-id") || rawHref.replace(/^conversation:\/\//i, "");
            dispatchChatJs2Wasm(J2W_CHAT_NODE.conversationLink, J2W_EV_CLICK, { conversationId: id });
            return;
          }
        }
        const wfSel = "button[data-ssr-collapsible-btn=\"1\"], button[aria-expanded][data-test" + "id=\"worked-for-collapsible\"]";
        const btn = t.closest(wfSel);
        if (!btn || btn.dataset.csgCollapsibleBound === "1" || btn.dataset.csgToggleBound === "1") return;
        const panel = btn.nextElementSibling;
        if (btn.closest('[data-csg-ssr-hydrated="1"]')) {
          /* shell_hydrate.js already flipped aria-expanded on the thread listener; sync data-state and auto-scroll only */
          const isNowOpen = btn.getAttribute("aria-expanded") === "true";
          btn.setAttribute("data-state", isNowOpen ? "open" : "closed");
          const chev = btn.querySelector("svg");
          if (chev) {
            chev.classList.toggle("rotate-90", isNowOpen);
            chev.classList.toggle("text-secondary-foreground", isNowOpen);
          }
          if (isNowOpen && panel && panel.classList && panel.classList.contains("csg-collapsible-body")) {
            setTimeout(() => scrollExpandedPanelIntoView(panel), 210);
          }
          dispatchChatJs2Wasm(J2W_CHAT_NODE.toolGroupToggle, J2W_EV_CLICK, {
            open: isNowOpen,
            key: btn.getAttribute("data-worked-for-key") || ""
          });
          return;
        }
        const open = btn.getAttribute("aria-expanded") !== "true";
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        btn.setAttribute("data-state", open ? "open" : "closed");
        const chev = btn.querySelector("svg");
        if (chev) {
          chev.classList.toggle("rotate-90", open);
          chev.classList.toggle("text-secondary-foreground", open);
        }
        if (panel && panel.classList && panel.classList.contains("csg-collapsible-body")) {
          setCollapsiblePanelState(panel, open);
        }
        dispatchChatJs2Wasm(J2W_CHAT_NODE.toolGroupToggle, J2W_EV_CLICK, {
          open,
          key: btn.getAttribute("data-worked-for-key") || ""
        });
      });

      /* Wave 67 + Wave 69 (HIGH XSS fix + pre-hydration sweep): capture-phase error handler for SSR attachment thumbnails */
      const handleAttachmentImgError = (img) => {
        if (!img || img.tagName !== "IMG") return;
        if (img.getAttribute("data-csg-att-managed") === "1") return;
        const fbSrc = String(img.getAttribute("data-att-fb-src") || "").trim();
        const apiBase = resolveApiBase();
        const isSafeFb = fbSrc.startsWith("/api/attachments?path=") ||
          Boolean(apiBase && fbSrc.startsWith(`${apiBase}/api/attachments?path=`));
        if (isSafeFb && img.dataset.csgFb !== "1") {
          img.dataset.csgFb = "1";
          if (!isSameResolvedUrl(img.src, fbSrc)) {
            img.src = fbSrc;
            return;
          }
        }
        const wrap = img.parentElement;
        const label = String(img.getAttribute("data-att-label") || img.alt || "Attachment");
        if (wrap && wrap.parentElement) {
          const chip = document.createElement("span");
          chip.className = "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-secondary text-foreground text-xs";
          chip.setAttribute("data-test" + "id", "user-message-document-chip");
          chip.textContent = label;
          wrap.parentElement.replaceChild(chip, wrap);
        } else {
          img.remove();
        }
      };
      document.addEventListener("error", (ev) => {
        const img = ev && ev.target;
        if (!img || img.tagName !== "IMG") return;
        if (img.classList && img.classList.contains("csg-sticker-img")) return;
        const isTracked = img.getAttribute("data-csg-att-fallback") === "1" ||
          (img.classList && img.classList.contains("csg-att-thumb")) ||
          (typeof img.closest === "function" && Boolean(img.closest("#csg-slot-chat, .csg-live-chat-thread")));
        if (!isTracked) return;
        handleAttachmentImgError(img);
      }, true);
      const sweepBrokenFallbackImgs = () => {
        const imgs = document.querySelectorAll('img[data-csg-att-fallback="1"], img.csg-att-thumb, #csg-slot-chat img:not(.csg-sticker-img), .csg-live-chat-thread img:not(.csg-sticker-img)');
        for (const img of imgs) {
          if (img.complete && img.naturalWidth === 0) {
            handleAttachmentImgError(img);
          }
        }
      };
      let isSweepingChat = false;
      let sweepRafPending = false;
      let chatIntegrityMo = null;
      const sweepAllChatIntegrity = () => {
        if (isSweepingChat) return;
        isSweepingChat = true;
        try {
          sweepBrokenFallbackImgs();
          const chatRoot = document.getElementById("csg-slot-chat") || document.querySelector(".csg-live-chat-thread");
          if (chatRoot) sweepChatThreadIntegrity(chatRoot);
        } finally {
          /* Drain self-inflicted DOM mutations so the MutationObserver does not re-trigger on our own upgrades */
          if (chatIntegrityMo && typeof chatIntegrityMo.takeRecords === "function") {
            chatIntegrityMo.takeRecords();
          }
          isSweepingChat = false;
        }
      };
      const scheduleSweepChatIntegrity = () => {
        if (sweepRafPending) return;
        sweepRafPending = true;
        const run = () => {
          sweepRafPending = false;
          sweepAllChatIntegrity();
        };
        if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
          window.requestAnimationFrame(run);
        } else {
          setTimeout(run, 16);
        }
      };
      let chatObserverBound = false;
      const bindChatIntegrityObserver = () => {
        if (chatObserverBound || typeof MutationObserver !== "function") return;
        const slot = document.getElementById("csg-slot-chat");
        if (!slot) return;
        chatObserverBound = true;
        chatIntegrityMo = new MutationObserver((mutations) => {
          if (isSweepingChat) return;
          for (const m of mutations) {
            if (m.addedNodes && m.addedNodes.length > 0) {
              scheduleSweepChatIntegrity();
              break;
            }
          }
        });
        chatIntegrityMo.observe(slot, { childList: true, subtree: true });
        const sidebarPane = document.getElementById("sidebar-pane");
        if (sidebarPane) chatIntegrityMo.observe(sidebarPane, { childList: true, subtree: true });
        const tabstrip = document.getElementById("agy-browser-tabstrip");
        if (tabstrip) chatIntegrityMo.observe(tabstrip, { childList: true, subtree: true });
      };
      sweepAllChatIntegrity();
      bindChatIntegrityObserver();
      setTimeout(() => { bindChatIntegrityObserver(); sweepAllChatIntegrity(); }, 250);
      setTimeout(sweepAllChatIntegrity, 1200);
      setTimeout(sweepAllChatIntegrity, 3000);
      if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
        document.addEventListener("DOMContentLoaded", () => {
          bindChatIntegrityObserver();
          sweepAllChatIntegrity();
        });
      }
      if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
        window.addEventListener("load", () => { bindChatIntegrityObserver(); sweepAllChatIntegrity(); });
        window.addEventListener("csg:conversations-synced", sweepAllChatIntegrity);
        window.addEventListener("csg:sidebar-updated", sweepAllChatIntegrity);
        window.addEventListener("csg:chat-rendered", sweepAllChatIntegrity);
        window.addEventListener("csg:hydration-complete", sweepAllChatIntegrity);
      }

      /* Wave 73 + Wave 76: delegated contextmenu handler for live/SSR/legacy chat turns -> verbatim 7-item chat_message_context_menu */
      document.addEventListener("contextmenu", (ev) => {
        const tgt = ev && ev.target && typeof ev.target.closest === "function" ? ev.target : null;
        if (!tgt) return;
        if (tgt.closest("[data-ctx-target]:not([data-ctx-target='chat-message']), a.csg-file-link, a[data-file-uri], a[href^='file://'], a[href^='http://'], a[href^='https://'], table, .csg-tool-group-collapsible, [data-tool-call], img.csg-att-thumb, img[data-media]")) {
          return;
        }
        const turnSel = "[data-test" + "id=\"agent-response\"], [data-test" + "id=\"user-message\"], .csg-msg, [data-ctx-target=\"chat-message\"]";
        const turnRow = tgt.closest(turnSel);
        if (!turnRow) return;
        const ctxMenus = window.CsgContextMenus || window.CSGContextMenus || null;
        if (!ctxMenus || typeof ctxMenus.open !== "function") return;
        const mdEl = turnRow.querySelector("[data-markdown-root], [data-test" + "id=\"user-message-bubble\"]") || turnRow;
        const text = String(mdEl.textContent || "").trim().slice(0, 4096);
        const threadEl = turnRow.closest("[data-cascade-id], [data-conversation-id]");
        const convId = (threadEl && (threadEl.getAttribute("data-cascade-id") || threadEl.getAttribute("data-conversation-id"))) || "";
        const stepAttr = turnRow.getAttribute("data-step-index") || (turnRow.parentElement && turnRow.parentElement.getAttribute("data-step-index")) || "";
        const stepIndex = stepAttr ? Number(stepAttr) : undefined;
        ev.preventDefault();
        ev.stopPropagation();
        ctxMenus.open("chat_message_context_menu", ev.clientX, ev.clientY, {
          targetKind: "chat-message",
          conversationId: convId,
          stepIndex: Number.isFinite(stepIndex) ? stepIndex : undefined,
          text,
          targetText: text.slice(0, 120)
        });
      });
    }
  }
}

export async function bootChatSurface(rootId = "csg-chat-root", dataUrl = null) {
  const rootEl = document.querySelector("[data-csg-chat-root]") || document.getElementById(rootId);
  if (!rootEl) return null;
  let data = { conversations: [], diffs: [], files: [] };
  if (typeof dataUrl === "string" && dataUrl.trim()) {
    try {
      const resp = await fetch(dataUrl, { credentials: "include" });
      if (resp && resp.ok) {
        const parsed = await resp.json();
        if (parsed && typeof parsed === "object") data = parsed;
      }
    } catch {}
  } else {
    try {
      const store = typeof window !== "undefined" ? window.CSGChatStore : null;
      if (store && typeof store.getAll === "function") {
        const cached = store.getAll();
        if (Array.isArray(cached) && cached.length > 0) {
          data = { conversations: cached, diffs: [], files: [] };
        }
      }
      if (!data.conversations || data.conversations.length === 0) {
        const apiBase = resolveApiBase();
        const resp = await fetch(`${apiBase}/api/conversations`, { credentials: "include" });
        if (resp && resp.ok) {
          const parsed = await resp.json();
          const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.conversations) ? parsed.conversations : []);
          data = {
            conversations: list,
            diffs: Array.isArray(parsed?.diffs) ? parsed.diffs : [],
            files: Array.isArray(parsed?.files) ? parsed.files : []
          };
        }
      }
    } catch {}
  }
  return new ChatSurfaceController(rootEl, data);
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  window.addEventListener("DOMContentLoaded", () => {
    bootChatSurface().catch((err) => {
      const el = document.querySelector("[data-csg-chat-root]") || document.getElementById("csg-chat-root");
      if (el) el.textContent = `Chat surface load error: ${err.message}`;
    });
  });
}
