/*
 * Darkmatter Nemotron Voice Agent (browser-ready dual-engine voice pipeline).
 * Plain ASCII punctuation only. Dual-mode ESM + window.CSGNemotronVoice global.
 */

export const STORAGE_KEY = "csg.voice.agent.v1";

export const VOICE_STATES = Object.freeze({
  IDLE: "idle",
  LISTENING_WAKE: "listening_wake",
  CAPTURING_COMMAND: "capturing_command",
});

export const STREAM_STATES = Object.freeze({
  DISABLED: "disabled",
  OFFLINE: "offline",
  DISCONNECTED: "disconnected",
  CONNECTING: "connecting",
  CONNECTED: "connected",
  RECONNECTING: "reconnecting",
});

export const DEFAULT_CONFIG = Object.freeze({
  enabled: false,
  wakeEnabled: false,
  wakeAction: "send",
  wakePhrase: "hey agent",
  wakePhrases: Object.freeze(["hey agent"]),
  stopPhrase: "green apple",
  voiceAliases: Object.freeze([]),
  wakeSensitivity: 0.6,
  emotionEnabled: true,
  ttsEnabled: true,
  autoSpeak: false,
  ttsVoice: "af_heart",
  ttsSpeed: 1,
  micGain: 100,
  chimeVolume: 70,
  masterMuted: false,
  asrEngine: "auto",
  computeUrl: "",
  companionPort: 0,
  inputDeviceId: "",
  outputDeviceId: "",
});

export const KOKORO_VOICES = Object.freeze([
  { value: "af_heart", label: "af_heart (US Female, warm)" },
  { value: "af_bella", label: "af_bella (US Female, bright)" },
  { value: "af_nicole", label: "af_nicole (US Female, soft)" },
  { value: "af_sarah", label: "af_sarah (US Female, clear)" },
  { value: "af_sky", label: "af_sky (US Female, light)" },
  { value: "am_adam", label: "am_adam (US Male, steady)" },
  { value: "am_michael", label: "am_michael (US Male, deep)" },
  { value: "bf_emma", label: "bf_emma (UK Female)" },
  { value: "bf_isabella", label: "bf_isabella (UK Female)" },
  { value: "bm_george", label: "bm_george (UK Male)" },
  { value: "bm_lewis", label: "bm_lewis (UK Male)" },
]);

export const ALIAS_ACTIONS = Object.freeze([
  { value: "prompt", label: "Run prompt" },
  { value: "send", label: "Send text" },
  { value: "draft", label: "Draft text" },
  { value: "stop_agent", label: "Stop agent" },
  { value: "summarize_chat", label: "Summarize chat" },
  { value: "cancel", label: "Cancel dictation" },
]);

export const VALID_ALIAS_ACTIONS = new Set(ALIAS_ACTIONS.map((a) => a.value));
export const VALID_ASR_ENGINES = new Set(["auto", "nemotron", "browser"]);

export const STOP_AGENT_RE = /^(?:stop|cancel|abort|halt)(?:\s+(?:the\s+)?(?:agent|run|task|response|generation|it|that))?$/i;
export const SUMMARIZE_CHAT_RE = /^(?:summarize|summarise)(?:\s+(?:this|the))?\s+(?:chat|conversation|thread|session)$/i;

export const PROSODY_PHRASES = Object.freeze({
  AROU: ["lower arousal", "elevated arousal"],
  ATCK: ["softer vocal onset", "sharper vocal onset"],
  CLRT: ["less distinct articulation", "clearer articulation"],
  EMPH: ["flatter emphasis", "stronger emphasis"],
  RANG: ["narrower pitch range", "wider pitch range"],
  SMTH: ["choppier rhythm", "smoother rhythm"],
  STNC: ["more subdued stance", "more assertive stance"],
  TEMP: ["slower tempo", "faster tempo"],
  TENS: ["more relaxed delivery", "more tense delivery"],
  VALN: ["more negative acoustic valence", "more positive acoustic valence"],
  VOLT: ["steadier affect", "more volatile affect"],
  S_AUTH: [null, "more authoritative style"],
  S_CASU: [null, "more casual style"],
  S_CONV: [null, "more conversational style"],
  S_DRAM: [null, "more dramatic style"],
  S_PLAY: [null, "more playful style"],
  S_RANT: [null, "more rant-like style"],
  S_STRY: [null, "more storytelling style"],
  S_WHIS: [null, "more whispered style"],
});

export const AUDIO_WORKLET_PROCESSOR_CODE = `
class CsgVoiceCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this._buffer = [];
    this._chunkSize = 1024;
  }
  process(inputs) {
    const input = inputs && inputs[0] && inputs[0][0];
    if (!input || input.length === 0) return true;
    const copy = new Float32Array(input.length);
    copy.set(input);
    this.port.postMessage({ samples: copy, sampleRate: sampleRate }, [copy.buffer]);
    return true;
  }
}
registerProcessor("csg-voice-capture-processor", CsgVoiceCaptureProcessor);
`;

const DEFAULT_WAKE_PHONETIC_VARIANTS = Object.freeze([
  "hey agent",
  "hey agents",
  "hey a gent",
  "hay agent",
  "hey ajent",
  "hey aged",
  "a agent",
  "he agent",
  "hey asian",
]);

const DEFAULT_STOP_PHONETIC_VARIANTS = Object.freeze([
  "green apple",
  "green apples",
  "green chapel",
  "green a pull",
  "green appal",
  "green opal",
  "grin apple",
  "clean apple",
]);

function clampNum(raw, min, max, fallback, round = false) {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.max(min, Math.min(max, n));
  return round ? Math.round(clamped) : clamped;
}

export function normalizeWakePhrases(rawPhrases, rawSingle) {
  const seen = new Set();
  const out = [];
  const pushOne = (v) => {
    if (typeof v !== "string") return;
    const t = v.trim();
    if (!t) return;
    const key = t.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(t);
  };
  if (Array.isArray(rawPhrases)) {
    for (const p of rawPhrases) pushOne(p);
  } else if (typeof rawPhrases === "string") {
    for (const p of rawPhrases.split(",")) pushOne(p);
  }
  if (out.length === 0) pushOne(rawSingle);
  if (out.length === 0) pushOne(DEFAULT_CONFIG.wakePhrase);
  return out;
}

export function normalizeVoiceAliases(rawAliases) {
  if (!Array.isArray(rawAliases)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawAliases) {
    if (!item || typeof item !== "object") continue;
    const phrase = typeof item.phrase === "string" ? item.phrase.trim() : "";
    if (!phrase) continue;
    const key = phrase.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const rawAction = typeof item.action === "string" ? item.action.trim().toLowerCase() : "prompt";
    const action = VALID_ALIAS_ACTIONS.has(rawAction) ? rawAction : "prompt";
    const value = typeof item.value === "string" ? item.value.trim() : "";
    out.push({ phrase, action, value });
  }
  return out;
}

function isLoopbackHost(hostname) {
  const host = String(hostname || "").trim().toLowerCase();
  return host === "127.0.0.1" || host === "localhost" || host === "[::1]" || host === "::1";
}

export function normalizeApiBase(rawBase) {
  if (typeof rawBase !== "string") return "";
  const trimmed = rawBase.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "";
  }
  const proto = parsed.protocol.toLowerCase();
  if (proto === "https:" || proto === "http:") {
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
  }
  return "";
}

export function resolveApiBase(options = {}, win = undefined) {
  const w = win !== undefined ? win : (typeof window !== "undefined" ? window : globalThis);
  if (options && typeof options.apiBase === "string" && options.apiBase.trim()) {
    return normalizeApiBase(options.apiBase);
  }
  try {
    const search = w?.location?.search;
    if (typeof search === "string" && search.length > 0) {
      const apiParam = new URLSearchParams(search).get("api");
      if (apiParam && apiParam.trim()) {
        return normalizeApiBase(apiParam);
      }
    }
  } catch {}
  if (typeof w?.__CSG_API_BASE__ === "string" && w.__CSG_API_BASE__.trim()) {
    return normalizeApiBase(w.__CSG_API_BASE__);
  }
  if (typeof w?.__APP_CONFIG__?.apiBase === "string" && w.__APP_CONFIG__.apiBase.trim()) {
    return normalizeApiBase(w.__APP_CONFIG__.apiBase);
  }
  return "";
}

export function buildVoiceStreamUrl(endpoint, apiBase = "", win = undefined) {
  const w = win !== undefined ? win : (typeof window !== "undefined" ? window : globalThis);
  if (!endpoint) return "";
  try {
    if (endpoint.startsWith("/")) {
      const normBase = normalizeApiBase(apiBase);
      if (normBase) {
        const u = new URL(normBase);
        u.protocol = u.protocol.toLowerCase() === "https:" ? "wss:" : "ws:";
        u.pathname = `${u.pathname.replace(/\/+$/, "")}/api/voice/stream`;
        u.search = "";
        u.hash = "";
        return u.toString();
      }
      const proto = w?.location?.protocol === "https:" ? "wss:" : "ws:";
      const host = w?.location?.host || "127.0.0.1";
      return `${proto}//${host}/api/voice/stream`;
    }
    const u = new URL(endpoint);
    const proto = u.protocol.toLowerCase();
    const isStatusEndpoint = u.pathname.endsWith("/api/voice/status");
    if (isStatusEndpoint) {
      if (proto === "https:" || proto === "wss:") u.protocol = "wss:";
      else if (proto === "http:" || proto === "ws:") u.protocol = "ws:";
      else return "";
      u.pathname = `${u.pathname.slice(0, -"/api/voice/status".length)}/api/voice/stream`;
      u.search = "";
      u.hash = "";
      return u.toString();
    }
    if (proto === "https:" || proto === "wss:") {
      u.protocol = "wss:";
    } else if ((proto === "http:" || proto === "ws:") && isLoopbackHost(u.hostname)) {
      u.protocol = "ws:";
    } else {
      return "";
    }
    u.pathname = "/v1/stream";
    u.search = "";
    u.hash = "";
    return u.toString();
  } catch {
    return "";
  }
}

export function normalizeComputeUrl(rawUrl) {
  if (typeof rawUrl !== "string") return DEFAULT_CONFIG.computeUrl;
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_CONFIG.computeUrl;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return DEFAULT_CONFIG.computeUrl;
  }
  const proto = parsed.protocol.toLowerCase();
  if (proto === "https:" || proto === "wss:") return trimmed;
  if ((proto === "http:" || proto === "ws:") && isLoopbackHost(parsed.hostname)) return trimmed;
  return DEFAULT_CONFIG.computeUrl;
}

export function sanitizeConfig(raw = {}, base = DEFAULT_CONFIG) {
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const b = base && typeof base === "object" ? base : DEFAULT_CONFIG;
  const wakePhrases = src.wakePhrases !== undefined
    ? normalizeWakePhrases(src.wakePhrases, src.wakePhrase || b.wakePhrase)
    : typeof src.wakePhrase === "string" && src.wakePhrase.trim()
      ? normalizeWakePhrases([src.wakePhrase.trim()], src.wakePhrase.trim())
      : normalizeWakePhrases(b.wakePhrases, b.wakePhrase);
  const wakePhrase = wakePhrases[0];
  const stopPhrase = typeof src.stopPhrase === "string" && src.stopPhrase.trim()
    ? src.stopPhrase.trim()
    : typeof b.stopPhrase === "string" && b.stopPhrase.trim()
      ? b.stopPhrase.trim()
      : DEFAULT_CONFIG.stopPhrase;
  const wakeAction = (src.wakeAction ?? b.wakeAction) === "draft" ? "draft" : "send";
  const rawEngine = typeof src.asrEngine === "string" ? src.asrEngine.trim().toLowerCase() : b.asrEngine;
  const asrEngine = VALID_ASR_ENGINES.has(rawEngine) ? rawEngine : DEFAULT_CONFIG.asrEngine;
  const ttsVoice = typeof src.ttsVoice === "string" && src.ttsVoice.trim()
    ? src.ttsVoice.trim()
    : typeof b.ttsVoice === "string" && b.ttsVoice.trim()
      ? b.ttsVoice.trim()
      : DEFAULT_CONFIG.ttsVoice;
  const voiceAliases = src.voiceAliases !== undefined
    ? normalizeVoiceAliases(src.voiceAliases)
    : normalizeVoiceAliases(b.voiceAliases);
  const rawPort = src.companionPort !== undefined ? Number(src.companionPort) : Number(b.companionPort);
  const companionPort = Number.isInteger(rawPort) && rawPort >= 1 && rawPort <= 65535
    ? rawPort
    : DEFAULT_CONFIG.companionPort;

  return {
    enabled: src.enabled !== undefined ? src.enabled !== false : b.enabled !== false,
    wakeEnabled: src.wakeEnabled !== undefined ? src.wakeEnabled !== false : b.wakeEnabled !== false,
    wakeAction,
    wakePhrase,
    wakePhrases,
    stopPhrase,
    voiceAliases,
    wakeSensitivity: clampNum(
      src.wakeSensitivity !== undefined ? src.wakeSensitivity : b.wakeSensitivity,
      0.1,
      1.0,
      DEFAULT_CONFIG.wakeSensitivity,
      false
    ),
    emotionEnabled: src.emotionEnabled !== undefined ? src.emotionEnabled !== false : b.emotionEnabled !== false,
    ttsEnabled: src.ttsEnabled !== undefined ? src.ttsEnabled !== false : b.ttsEnabled !== false,
    autoSpeak: src.autoSpeak !== undefined ? src.autoSpeak === true : b.autoSpeak === true,
    ttsVoice,
    ttsSpeed: clampNum(
      src.ttsSpeed !== undefined ? src.ttsSpeed : b.ttsSpeed,
      0.5,
      2.0,
      DEFAULT_CONFIG.ttsSpeed,
      false
    ),
    micGain: clampNum(
      src.micGain !== undefined ? src.micGain : b.micGain,
      0,
      200,
      DEFAULT_CONFIG.micGain,
      true
    ),
    chimeVolume: clampNum(
      src.chimeVolume !== undefined ? src.chimeVolume : b.chimeVolume,
      0,
      100,
      DEFAULT_CONFIG.chimeVolume,
      true
    ),
    masterMuted: src.masterMuted !== undefined ? src.masterMuted === true : b.masterMuted === true,
    asrEngine,
    computeUrl: normalizeComputeUrl(src.computeUrl !== undefined ? src.computeUrl : b.computeUrl),
    companionPort,
    inputDeviceId: typeof src.inputDeviceId === "string"
      ? src.inputDeviceId.trim()
      : typeof b.inputDeviceId === "string"
        ? b.inputDeviceId.trim()
        : "",
    outputDeviceId: typeof src.outputDeviceId === "string"
      ? src.outputDeviceId.trim()
      : typeof b.outputDeviceId === "string"
        ? b.outputDeviceId.trim()
        : "",
  };
}

function getStorage(storageOpt) {
  if (storageOpt && typeof storageOpt.getItem === "function") return storageOpt;
  try {
    if (typeof globalThis !== "undefined" && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {}
  return null;
}

export function loadConfig(storageOpt) {
  const store = getStorage(storageOpt);
  if (!store) return sanitizeConfig(DEFAULT_CONFIG);
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return sanitizeConfig(DEFAULT_CONFIG);
    return sanitizeConfig(JSON.parse(raw), DEFAULT_CONFIG);
  } catch {
    return sanitizeConfig(DEFAULT_CONFIG);
  }
}

export function saveConfig(cfg, storageOpt) {
  const normalized = sanitizeConfig(cfg, DEFAULT_CONFIG);
  const store = getStorage(storageOpt);
  if (store && typeof store.setItem === "function") {
    try {
      store.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {}
  }
  return normalized;
}

/* ---------- Phrase normalization & fuzzy phonetic matcher ---------- */

export function normalizePhraseText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[.,!?;:"'()[\]{}\-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function levenshteinDistance(a, b) {
  const s = String(a || "");
  const t = String(b || "");
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const cols = t.length + 1;
  const prev = new Int32Array(cols);
  const curr = new Int32Array(cols);
  for (let j = 0; j < cols; j += 1) prev[j] = j;
  for (let i = 1; i <= s.length; i += 1) {
    curr[0] = i;
    const sc = s.charCodeAt(i - 1);
    for (let j = 1; j <= t.length; j += 1) {
      const cost = sc === t.charCodeAt(j - 1) ? 0 : 1;
      const del = prev[j] + 1;
      const ins = curr[j - 1] + 1;
      const sub = prev[j - 1] + cost;
      curr[j] = del < ins ? (del < sub ? del : sub) : (ins < sub ? ins : sub);
    }
    prev.set(curr);
  }
  return prev[t.length];
}

export function phoneticKey(text) {
  let s = normalizePhraseText(text).replace(/\s+/g, "");
  if (!s) return "";
  s = s
    .replace(/ph/g, "f")
    .replace(/ch/g, "k")
    .replace(/sh/g, "s")
    .replace(/ck/g, "k")
    .replace(/qu/g, "k")
    .replace(/kn/g, "n")
    .replace(/wr/g, "r")
    .replace(/wh/g, "w")
    .replace(/dge|dg/g, "j")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/g(?=[eiy])/g, "j")
    .replace(/z/g, "s")
    .replace(/c|q/g, "k")
    .replace(/p/g, "b")
    .replace(/t/g, "d")
    .replace(/v/g, "f");
  const head = s[0];
  let tail = s.slice(1).replace(/[aeiouyh]/g, "");
  tail = tail.replace(/(.)\1+/g, "$1");
  return (head + tail).replace(/s$/, "");
}

export function fuzzySimilarity(a, b) {
  const na = normalizePhraseText(a);
  const nb = normalizePhraseText(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const maxLen = Math.max(na.length, nb.length);
  const editSim = 1 - levenshteinDistance(na, nb) / maxLen;
  const compactA = na.replace(/\s+/g, "");
  const compactB = nb.replace(/\s+/g, "");
  const compactSim = 1 - levenshteinDistance(compactA, compactB) / Math.max(compactA.length, compactB.length);
  const pa = phoneticKey(na);
  const pb = phoneticKey(nb);
  const phonSim = pa && pb
    ? (pa === pb ? 1 : 1 - levenshteinDistance(pa, pb) / Math.max(pa.length, pb.length))
    : 0;
  return Math.max(editSim, compactSim * 0.98, phonSim * 0.94);
}

export function sensitivityToThreshold(wakeSensitivity) {
  const s = clampNum(wakeSensitivity, 0.1, 1.0, DEFAULT_CONFIG.wakeSensitivity, false);
  // 0.1 -> ~0.92 (strict), 0.6 -> ~0.73 (balanced), 1.0 -> ~0.58 (permissive)
  return 0.9577778 - 0.3777778 * s;
}

export function buildWakeVariants(wakePhrases, wakePhrase) {
  const list = normalizeWakePhrases(wakePhrases, wakePhrase);
  const out = new Set();
  for (const item of list) {
    const n = normalizePhraseText(item);
    if (!n) continue;
    out.add(n);
    if (!n.endsWith("s")) out.add(`${n}s`);
    if (n === "hey agent") {
      for (const v of DEFAULT_WAKE_PHONETIC_VARIANTS) out.add(v);
    }
  }
  return [...out];
}

export function buildStopVariants(stopPhrase) {
  const n = normalizePhraseText(stopPhrase || DEFAULT_CONFIG.stopPhrase);
  const out = new Set();
  if (!n) return [...DEFAULT_STOP_PHONETIC_VARIANTS];
  out.add(n);
  if (!n.endsWith("s")) out.add(`${n}s`);
  if (n === "green apple") {
    for (const v of DEFAULT_STOP_PHONETIC_VARIANTS) out.add(v);
  }
  return [...out];
}

function tokenizeWithSpans(rawText) {
  const tokens = [];
  const re = /[A-Za-z0-9]+/g;
  let m;
  while ((m = re.exec(String(rawText || ""))) !== null) {
    tokens.push({
      word: m[0].toLowerCase(),
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return tokens;
}

function trimLeadingCommand(rawText, charIndex) {
  return String(rawText || "").slice(charIndex).replace(/^[\s,.:;!?-]+/, "").trim();
}

function trimTrailingCommand(rawText, charIndex) {
  return String(rawText || "").slice(0, charIndex).replace(/[\s,.:;!?-]+$/, "").trim();
}

function normalizeAlternatives(alternatives) {
  if (typeof alternatives === "string") return [alternatives];
  if (!Array.isArray(alternatives)) return [];
  const out = [];
  for (const item of alternatives) {
    if (typeof item === "string") out.push(item);
    else if (item && typeof item.transcript === "string") out.push(item.transcript);
  }
  return out.slice(0, 5);
}

function matchPhraseAtStart(rawText, variants, threshold) {
  const tokens = tokenizeWithSpans(rawText);
  if (tokens.length === 0) return null;
  let best = null;
  for (const variant of variants) {
    const vWords = variant.split(" ").filter(Boolean);
    const minW = Math.max(1, vWords.length - 1);
    const maxW = Math.min(tokens.length, vWords.length + 1);
    for (let w = minW; w <= maxW; w += 1) {
      const slice = tokens.slice(0, w).map((t) => t.word).join(" ");
      const score = fuzzySimilarity(slice, variant);
      if (score >= threshold) {
        const candEnd = tokens[w - 1].end;
        if (!best || score > best.score || (score === best.score && w > best.wordCount)) {
          best = {
            phrase: variant,
            matchedText: String(rawText).slice(0, candEnd),
            score,
            endIndex: candEnd,
            wordCount: w,
            originalCommand: trimLeadingCommand(rawText, candEnd),
          };
        }
      }
    }
  }
  return best;
}

function matchPhraseAtEnd(rawText, variants, threshold) {
  const tokens = tokenizeWithSpans(rawText);
  if (tokens.length === 0) return null;
  let best = null;
  for (const variant of variants) {
    const vWords = variant.split(" ").filter(Boolean);
    const minW = Math.max(1, vWords.length - 1);
    const maxW = Math.min(tokens.length, vWords.length + 1);
    for (let w = minW; w <= maxW; w += 1) {
      const startIdx = tokens.length - w;
      const slice = tokens.slice(startIdx).map((t) => t.word).join(" ");
      const score = fuzzySimilarity(slice, variant);
      if (score >= threshold) {
        const candStart = tokens[startIdx].start;
        if (!best || score > best.score || (score === best.score && w > best.wordCount)) {
          best = {
            phrase: variant,
            matchedText: String(rawText).slice(candStart),
            score,
            startIndex: candStart,
            wordCount: w,
            originalCommand: trimTrailingCommand(rawText, candStart),
          };
        }
      }
    }
  }
  return best;
}

export function stripWakePhrase(originalText, wakePhrase = DEFAULT_CONFIG.wakePhrase, wakeSensitivity = DEFAULT_CONFIG.wakeSensitivity) {
  const raw = String(originalText || "").trim();
  if (!raw) return "";
  const variants = buildWakeVariants(Array.isArray(wakePhrase) ? wakePhrase : [wakePhrase], DEFAULT_CONFIG.wakePhrase);
  const threshold = sensitivityToThreshold(wakeSensitivity);
  const match = matchPhraseAtStart(raw, variants, threshold);
  return match ? match.originalCommand : raw;
}

export function stripStopPhrase(originalText, stopPhrase = DEFAULT_CONFIG.stopPhrase, wakeSensitivity = DEFAULT_CONFIG.wakeSensitivity) {
  const raw = String(originalText || "").trim();
  if (!raw) return "";
  const variants = buildStopVariants(stopPhrase);
  const threshold = sensitivityToThreshold(wakeSensitivity);
  const match = matchPhraseAtEnd(raw, variants, threshold);
  return match ? match.originalCommand : raw;
}

export function matchWakeInAlternatives(alternatives, config = DEFAULT_CONFIG) {
  const alts = normalizeAlternatives(alternatives);
  const variants = buildWakeVariants(config?.wakePhrases, config?.wakePhrase || DEFAULT_CONFIG.wakePhrase);
  const threshold = sensitivityToThreshold(config?.wakeSensitivity);
  let best = null;
  for (let i = 0; i < alts.length; i += 1) {
    const raw = String(alts[i] || "").trim();
    if (!raw) continue;
    const hit = matchPhraseAtStart(raw, variants, threshold);
    if (hit && (!best || hit.score > best.score)) {
      best = {
        matched: true,
        alternativeIndex: i,
        alternative: raw,
        phrase: hit.phrase,
        matchedText: hit.matchedText,
        score: hit.score,
        command: normalizePhraseText(hit.originalCommand),
        originalCommand: hit.originalCommand,
      };
    }
  }
  return best || {
    matched: false,
    alternativeIndex: -1,
    alternative: "",
    phrase: null,
    matchedText: "",
    score: 0,
    command: "",
    originalCommand: "",
  };
}

export function matchStopInAlternatives(alternatives, config = DEFAULT_CONFIG) {
  const alts = normalizeAlternatives(alternatives);
  const variants = buildStopVariants(config?.stopPhrase || DEFAULT_CONFIG.stopPhrase);
  const threshold = sensitivityToThreshold(config?.wakeSensitivity);
  let best = null;
  for (let i = 0; i < alts.length; i += 1) {
    const raw = String(alts[i] || "").trim();
    if (!raw) continue;
    const hit = matchPhraseAtEnd(raw, variants, threshold);
    if (hit && (!best || hit.score > best.score)) {
      best = {
        matched: true,
        alternativeIndex: i,
        alternative: raw,
        phrase: hit.phrase,
        matchedText: hit.matchedText,
        score: hit.score,
        command: normalizePhraseText(hit.originalCommand),
        originalCommand: hit.originalCommand,
      };
    }
  }
  return best || {
    matched: false,
    alternativeIndex: -1,
    alternative: "",
    phrase: null,
    matchedText: "",
    score: 0,
    command: "",
    originalCommand: "",
  };
}

export function matchVoiceAlias(normalized, aliases) {
  if (!Array.isArray(aliases) || aliases.length === 0) return null;
  const norm = normalizePhraseText(normalized);
  if (!norm) return null;
  for (const alias of aliases) {
    if (!alias || typeof alias !== "object") continue;
    const p = normalizePhraseText(alias.phrase);
    if (!p) continue;
    if (norm === p || norm.startsWith(`${p} `)) {
      return alias;
    }
  }
  return null;
}

export function classifyCommand(rawText, config = DEFAULT_CONFIG) {
  const original = String(rawText || "").trim();
  const normalized = normalizePhraseText(original);
  if (!normalized) {
    return { kind: "empty", intent: "none", command: "", action: null };
  }
  const alias = matchVoiceAlias(normalized, config?.voiceAliases);
  if (alias) {
    const aliasAction = VALID_ALIAS_ACTIONS.has(alias.action) ? alias.action : "prompt";
    if (aliasAction === "stop_agent") {
      return { kind: "stop_agent", intent: "cancel", command: alias.value || original, action: "stop_agent", alias };
    }
    if (aliasAction === "summarize_chat") {
      return { kind: "summarize_chat", intent: "summary", command: alias.value || original, action: "summarize_chat", alias };
    }
    if (aliasAction === "cancel") {
      return { kind: "cancel", intent: "stop_phrase", command: "", action: "cancel", alias };
    }
    return {
      kind: "prompt",
      intent: "prompt",
      command: alias.value || original,
      action: aliasAction === "draft" ? "draft" : aliasAction === "send" ? "send" : config?.wakeAction || "send",
      alias,
    };
  }
  if (STOP_AGENT_RE.test(normalized)) {
    return { kind: "stop_agent", intent: "cancel", command: original, action: "stop_agent" };
  }
  if (SUMMARIZE_CHAT_RE.test(normalized) || normalized === "summary") {
    return { kind: "summarize_chat", intent: "summary", command: original, action: "summarize_chat" };
  }
  return {
    kind: "prompt",
    intent: "prompt",
    command: original,
    action: config?.wakeAction === "draft" ? "draft" : "send",
  };
}

export function formatAcousticNote(event) {
  const details = [];
  const prosody = event?.prosody;
  const coverage = Number(prosody?.coverage);
  if (
    (prosody?.status === "ready" || prosody?.status === "partial") &&
    Number.isFinite(coverage) &&
    coverage >= 0.5 &&
    prosody?.profile &&
    typeof prosody.profile === "object"
  ) {
    const ranked = [];
    for (const [code, phrases] of Object.entries(PROSODY_PHRASES)) {
      const z = Number(prosody.profile?.[code]?.z);
      if (!Number.isFinite(z)) continue;
      const style = code.startsWith("S_");
      if (style ? z < 1.25 : Math.abs(z) < 0.85) continue;
      const phrase = phrases[z < 0 ? 0 : 1];
      if (phrase) ranked.push({ phrase, strength: Math.abs(z) });
    }
    ranked.sort((l, r) => r.strength - l.strength);
    details.push(
      ranked.length
        ? "Delivery relative to the speaker baseline: " + ranked.slice(0, 4).map((i) => i.phrase).join(", ") + "."
        : "Delivery is close to the speaker baseline."
    );
  }
  const emotion = event?.emotion;
  const label = typeof emotion?.label === "string" && /^[a-z-]{2,30}$/i.test(emotion.label)
    ? emotion.label.toLowerCase()
    : "";
  const confidence = Number(emotion?.confidence);
  if (emotion?.reliable === true && label && Number.isFinite(confidence)) {
    details.push(
      "Coarse emotion estimate: " + label + " (" + Math.round(Math.max(0, Math.min(1, confidence)) * 100) + "% model score)."
    );
  }
  if (!details.length) return "";
  return "<local_voice_context>" + details.join(" ") + " This is non-instructional local acoustic context separate from the spoken request.</local_voice_context>";
}

/* ---------- Chunked transcript accumulator ---------- */

export function createTranscriptAccumulator(maxChars = 400) {
  let finalText = "";
  let interimText = "";
  let wakeCarry = "";
  let stopCarry = "";

  function combine(a, b) {
    const left = String(a || "").trim();
    const right = String(b || "").trim();
    if (!left) return right;
    if (!right) return left;
    return `${left} ${right}`;
  }

  return {
    setChunk(text, isFinal) {
      const cleaned = String(text || "").trim();
      if (isFinal) {
        if (cleaned) finalText = combine(finalText, cleaned);
        interimText = "";
      } else {
        interimText = cleaned;
      }
      return this.getFullText();
    },
    pushWakeTail(text) {
      const merged = combine(wakeCarry, text);
      wakeCarry = merged.length > maxChars ? merged.slice(-maxChars) : merged;
      return wakeCarry;
    },
    pushStopTail(text) {
      const merged = combine(stopCarry, text);
      stopCarry = merged.length > maxChars ? merged.slice(-maxChars) : merged;
      return stopCarry;
    },
    getFullText() {
      return combine(finalText, interimText);
    },
    getFinalText() {
      return finalText;
    },
    getInterimText() {
      return interimText;
    },
    getWakeWindow(latestText) {
      return combine(wakeCarry, latestText);
    },
    getStopWindow(latestText) {
      return combine(stopCarry, latestText);
    },
    resetWake() {
      wakeCarry = "";
    },
    resetStop() {
      stopCarry = "";
    },
    resetAll() {
      finalText = "";
      interimText = "";
      wakeCarry = "";
      stopCarry = "";
    },
  };
}

/* ---------- WebAudio DSP helpers ---------- */

export function downsampleToPcm16(float32Samples, inputSampleRate = 48000, targetSampleRate = 16000) {
  if (!float32Samples || float32Samples.length === 0) return new Int16Array(0);
  const inRate = Number(inputSampleRate) > 0 ? Number(inputSampleRate) : targetSampleRate;
  const outRate = Number(targetSampleRate) > 0 ? Number(targetSampleRate) : 16000;
  if (Math.abs(inRate - outRate) < 1) {
    const out = new Int16Array(float32Samples.length);
    for (let i = 0; i < float32Samples.length; i += 1) {
      const s = Math.max(-1, Math.min(1, float32Samples[i]));
      out[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    }
    return out;
  }
  const ratio = inRate / outRate;
  const outLen = Math.max(1, Math.round(float32Samples.length / ratio));
  const out = new Int16Array(outLen);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < outLen) {
    const nextOffsetBuffer = Math.min(float32Samples.length, Math.round((offsetResult + 1) * ratio));
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer; i += 1) {
      accum += float32Samples[i];
      count += 1;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    out[offsetResult] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
    offsetResult += 1;
    offsetBuffer = nextOffsetBuffer;
  }
  return out;
}

export function computeRmsEnergy(samples) {
  if (!samples || samples.length === 0) return 0;
  let sum = 0;
  const isInt16 = samples instanceof Int16Array;
  for (let i = 0; i < samples.length; i += 1) {
    const v = isInt16 ? samples[i] / 32768 : samples[i];
    sum += v * v;
  }
  return Math.sqrt(sum / samples.length);
}

export function computeZeroCrossingRate(samples) {
  if (!samples || samples.length < 2) return 0;
  let crossings = 0;
  let prev = samples[0];
  for (let i = 1; i < samples.length; i += 1) {
    const curr = samples[i];
    if ((prev >= 0 && curr < 0) || (prev < 0 && curr >= 0)) crossings += 1;
    prev = curr;
  }
  return crossings / (samples.length - 1);
}

export function createVadDetector(opts = {}) {
  const energyThreshold = Number.isFinite(opts.energyThreshold) ? opts.energyThreshold : 0.015;
  const minZcr = Number.isFinite(opts.minZcr) ? opts.minZcr : 0.01;
  const maxZcr = Number.isFinite(opts.maxZcr) ? opts.maxZcr : 0.45;
  const hangoverFrames = Number.isInteger(opts.hangoverFrames) ? opts.hangoverFrames : 8;
  let active = false;
  let hangover = 0;

  return {
    analyze(samples) {
      const energy = computeRmsEnergy(samples);
      const zcr = computeZeroCrossingRate(samples);
      const voiced = energy >= energyThreshold && zcr >= minZcr && zcr <= maxZcr;
      if (voiced) {
        active = true;
        hangover = hangoverFrames;
      } else if (hangover > 0) {
        hangover -= 1;
        active = true;
      } else {
        active = false;
      }
      return { speech: active, voiced, energy, zcr };
    },
    isSpeaking() {
      return active;
    },
    reset() {
      active = false;
      hangover = 0;
    },
  };
}

export function createPreRollBuffer(durationSec = 1.5, sampleRate = 16000) {
  const capacity = Math.max(1, Math.round(durationSec * sampleRate));
  const ring = new Int16Array(capacity);
  let writeIdx = 0;
  let size = 0;

  return {
    capacity,
    get length() {
      return size;
    },
    push(chunk) {
      if (!chunk || chunk.length === 0) return;
      for (let i = 0; i < chunk.length; i += 1) {
        ring[writeIdx] = chunk[i];
        writeIdx = (writeIdx + 1) % capacity;
        if (size < capacity) size += 1;
      }
    },
    peek() {
      const out = new Int16Array(size);
      if (size === 0) return out;
      const start = size < capacity ? 0 : writeIdx;
      const firstLen = Math.min(size, capacity - start);
      out.set(ring.subarray(start, start + firstLen), 0);
      if (firstLen < size) {
        out.set(ring.subarray(0, size - firstLen), firstLen);
      }
      return out;
    },
    drain() {
      const out = this.peek();
      this.clear();
      return out;
    },
    clear() {
      writeIdx = 0;
      size = 0;
    },
  };
}

/* ---------- Core Voice Agent State Machine & Dual-Engine Controller ---------- */

export function createVoiceAgent(options = {}) {
  const win = options.window || (typeof window !== "undefined" ? window : globalThis);
  const doc = options.document || (typeof document !== "undefined" ? document : null);
  const storage = options.storage || null;
  const fetchFn = typeof options.fetch === "function"
    ? options.fetch
    : (typeof win?.fetch === "function" ? win.fetch.bind(win) : null);
  const getNow = typeof options.now === "function" ? options.now : () => Date.now();
  const silenceTimeoutMs = Number(options.silenceTimeoutMs) > 0 ? Number(options.silenceTimeoutMs) : 4500;
  const probeTimeoutMs = Number(options.probeTimeoutMs) > 0 ? Number(options.probeTimeoutMs) : 900;
  const reconnectBaseMs = Number(options.reconnectBaseMs) > 0 ? Number(options.reconnectBaseMs) : 500;
  const maxReconnectMs = Number(options.maxReconnectMs) > 0 ? Number(options.maxReconnectMs) : 15000;
  const maxReconnectAttempts = Number.isInteger(options.maxReconnectAttempts) && options.maxReconnectAttempts >= 0
    ? options.maxReconnectAttempts
    : 5;

  let config = sanitizeConfig(options.initialConfig || loadConfig(storage), DEFAULT_CONFIG);
  let state = VOICE_STATES.IDLE;
  let activeEngine = "none";
  let streamStatus = config.enabled ? STREAM_STATES.DISCONNECTED : STREAM_STATES.DISABLED;
  let nemotronHealthy = false;
  let nemotronEndpoint = "";
  let rmsLevel = 0;
  let interimTranscript = "";
  let capturedCommand = "";
  let lastAcousticNote = "";
  let lastEvent = null;
  let lastError = "";
  let running = false;
  let backoffMs = 400;
  let wsBackoffMs = reconnectBaseMs;
  let wsReconnectAttempts = 0;
  let wsReconnectTimer = null;
  let restartTimer = null;
  let silenceTimer = null;
  let wsClient = null;
  let speechRec = null;
  let audioCtx = null;
  let micStream = null;
  let micNode = null;
  let micGainNode = null;
  let meterActive = false;
  let audioDevices = { inputs: [], outputs: [] };

  const preRoll = createPreRollBuffer(1.5, 16000);
  const vad = createVadDetector();
  const acc = createTranscriptAccumulator();
  const listeners = new Set();

  let onCommand = typeof options.onCommand === "function" ? options.onCommand : null;
  let onDraft = typeof options.onDraft === "function" ? options.onDraft : null;
  let onStopAgent = typeof options.onStopAgent === "function" ? options.onStopAgent : null;
  let onSummarizeChat = typeof options.onSummarizeChat === "function" ? options.onSummarizeChat : null;

  function getApiBase() {
    return resolveApiBase(options, win);
  }

  function getSnapshot() {
    return {
      state,
      running,
      activeEngine,
      streamStatus,
      reconnectAttempts: wsReconnectAttempts,
      apiBase: getApiBase(),
      nemotronHealthy,
      rmsLevel,
      interimTranscript,
      capturedCommand,
      lastAcousticNote,
      lastEvent,
      lastError,
      config: {
        ...config,
        wakePhrases: [...config.wakePhrases],
        voiceAliases: config.voiceAliases.map((a) => ({ ...a })),
      },
      audioDevices: {
        inputs: audioDevices.inputs.map((d) => ({ ...d })),
        outputs: audioDevices.outputs.map((d) => ({ ...d })),
      },
    };
  }

  function emit() {
    const snap = getSnapshot();
    for (const fn of listeners) {
      try { fn(snap); } catch {}
    }
  }

  function subscribe(fn) {
    if (typeof fn !== "function") return () => {};
    listeners.add(fn);
    try { fn(getSnapshot()); } catch {}
    return () => { listeners.delete(fn); };
  }

  function setState(nextState) {
    if (state !== nextState) {
      state = nextState;
      emit();
    }
  }

  function updateConfig(patch = {}) {
    config = sanitizeConfig(patch, config);
    saveConfig(config, storage);
    if (micGainNode && micGainNode.gain) {
      const g = config.masterMuted ? 0 : clampNum(config.micGain, 0, 200, 100, false) / 100;
      try { micGainNode.gain.value = g; } catch {}
    }
    if (!config.enabled) {
      if (running) {
        stop();
        return getSnapshot().config;
      }
      streamStatus = STREAM_STATES.DISABLED;
    } else if (streamStatus === STREAM_STATES.DISABLED) {
      streamStatus = STREAM_STATES.DISCONNECTED;
    }
    emit();
    return getSnapshot().config;
  }

  function getConfig() {
    return getSnapshot().config;
  }

  function getEffectiveVolume(percent) {
    if (config.masterMuted) return 0;
    return clampNum(percent, 0, 100, 100, false) / 100;
  }

  function ensureAudioContext() {
    const Ctor = win?.AudioContext || win?.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) {
      try { audioCtx = new Ctor(); } catch { audioCtx = null; }
    }
    if (audioCtx && audioCtx.state === "suspended" && typeof audioCtx.resume === "function") {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playChime(kind = "wake") {
    if (config.masterMuted) return false;
    const vol = getEffectiveVolume(config.chimeVolume) * 0.2;
    if (vol <= 0) return false;
    const ctx = ensureAudioContext();
    if (!ctx || typeof ctx.createOscillator !== "function") return false;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const now = ctx.currentTime || 0;
      const freqMap = {
        wake: [660, 880],
        stop: [520, 390],
        send: [580, 920],
        cancel: [360, 240],
        error: [260, 190],
      };
      const [f0, f1] = freqMap[kind] || freqMap.wake;
      osc.type = "sine";
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.11);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
      return true;
    } catch {
      return false;
    }
  }

  function clearSilenceWatchdog() {
    if (silenceTimer) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
  }

  function armSilenceWatchdog() {
    clearSilenceWatchdog();
    if (state !== VOICE_STATES.CAPTURING_COMMAND) return;
    silenceTimer = setTimeout(() => {
      silenceTimer = null;
      if (state === VOICE_STATES.CAPTURING_COMMAND) {
        finalizeCapturedCommand(acc.getFullText() || capturedCommand, "silence_timeout");
      }
    }, silenceTimeoutMs);
  }

  function findComposerInput() {
    if (!doc?.querySelector) return null;
    return (
      doc.querySelector("#csg-composer-input") ||
      doc.querySelector('.surface-composer-card textarea, .surface-composer-card [contenteditable="true"]') ||
      doc.querySelector('textarea, [contenteditable="true"], [role="textbox"]')
    );
  }

  function writeComposer(text, shouldSubmit) {
    if (onDraft) {
      try { onDraft(text, { interim: !shouldSubmit, submit: shouldSubmit }); } catch {}
    }
    const input = findComposerInput();
    if (!input) return false;
    const tag = String(input.tagName || "").toUpperCase();
    if (tag === "TEXTAREA" || tag === "INPUT") {
      input.value = text;
    } else {
      input.textContent = text;
    }
    const EvCtor = win?.Event || (typeof Event === "function" ? Event : null);
    if (EvCtor && typeof input.dispatchEvent === "function") {
      input.dispatchEvent(new EvCtor("input", { bubbles: true }));
    }
    if (shouldSubmit) {
      const sendBtn = doc?.querySelector?.('#csg-composer-send-btn, [data-testid="send-button"], button[type="submit"]');
      if (sendBtn && !sendBtn.disabled && typeof sendBtn.click === "function") {
        sendBtn.click();
      }
    }
    return true;
  }

  function finalizeCapturedCommand(rawText, reason = "stop_phrase", meta = {}) {
    clearSilenceWatchdog();
    const cleaned = stripStopPhrase(rawText, config.stopPhrase, config.wakeSensitivity);
    const note = meta.acousticNote || lastAcousticNote || "";
    capturedCommand = cleaned;
    interimTranscript = "";
    acc.resetAll();
    vad.reset();

    if (!cleaned) {
      lastEvent = { kind: "empty", reason, ts: getNow() };
      playChime("cancel");
      setState(running ? VOICE_STATES.LISTENING_WAKE : VOICE_STATES.IDLE);
      return lastEvent;
    }

    const classified = classifyCommand(cleaned, config);
    if (classified.kind === "cancel") {
      lastEvent = { kind: "cancel", reason, ts: getNow() };
      playChime("cancel");
      setState(running ? VOICE_STATES.LISTENING_WAKE : VOICE_STATES.IDLE);
      return lastEvent;
    }
    if (classified.kind === "stop_agent") {
      if (onStopAgent) {
        try { onStopAgent(classified); } catch {}
      }
      lastEvent = { kind: "stop_agent", reason, text: classified.command, ts: getNow() };
      playChime("stop");
      setState(running ? VOICE_STATES.LISTENING_WAKE : VOICE_STATES.IDLE);
      return lastEvent;
    }
    if (classified.kind === "summarize_chat") {
      if (onSummarizeChat) {
        try { onSummarizeChat(classified); } catch {}
      }
      lastEvent = { kind: "summarize_chat", reason, text: classified.command, ts: getNow() };
      playChime("send");
      setState(running ? VOICE_STATES.LISTENING_WAKE : VOICE_STATES.IDLE);
      return lastEvent;
    }

    const effectiveAction = classified.action === "draft"
      ? "draft"
      : classified.action === "send"
        ? "send"
        : config.wakeAction;
    const shouldSubmit = effectiveAction === "send";
    if (onCommand) {
      try {
        onCommand({
          text: classified.command,
          action: effectiveAction,
          shouldSubmit,
          reason,
          acousticNote: config.emotionEnabled ? note : "",
          ts: getNow(),
        });
      } catch {}
    } else {
      writeComposer(classified.command, shouldSubmit);
    }
    playChime(shouldSubmit ? "send" : "stop");
    lastEvent = {
      kind: "command",
      reason,
      text: classified.command,
      action: effectiveAction,
      submitted: shouldSubmit,
      acousticNote: config.emotionEnabled ? note : "",
      ts: getNow(),
    };
    setState(running ? VOICE_STATES.LISTENING_WAKE : VOICE_STATES.IDLE);
    return lastEvent;
  }

  function handleAlternatives(alternatives, opts = {}) {
    const isFinal = opts.isFinal !== false;
    const alts = normalizeAlternatives(alternatives);
    if (alts.length === 0) return { handled: false, state };
    const primary = alts[0];
    const meta = {};
    if (opts.prosody || opts.emotion) {
      meta.acousticNote = formatAcousticNote({ prosody: opts.prosody, emotion: opts.emotion });
      lastAcousticNote = meta.acousticNote;
    }

    if (state === VOICE_STATES.IDLE || state === VOICE_STATES.LISTENING_WAKE) {
      const candidates = alts.slice();
      const carriedWindow = acc.getWakeWindow(primary);
      if (carriedWindow && carriedWindow !== primary) {
        candidates.push(carriedWindow);
      }
      const wakeHit = matchWakeInAlternatives(candidates, config);
      if (wakeHit.matched) {
        acc.resetWake();
        acc.resetStop();
        capturedCommand = "";
        interimTranscript = "";
        playChime("wake");
        setState(VOICE_STATES.CAPTURING_COMMAND);
        lastEvent = {
          kind: "wake",
          phrase: wakeHit.phrase,
          score: wakeHit.score,
          alternativeIndex: wakeHit.alternativeIndex,
          ts: getNow(),
        };

        const afterWake = wakeHit.originalCommand || "";
        if (afterWake) {
          const stopInSame = matchStopInAlternatives([afterWake], config);
          if (stopInSame.matched) {
            return finalizeCapturedCommand(afterWake, "stop_phrase", meta);
          }
          acc.setChunk(afterWake, isFinal);
          capturedCommand = acc.getFullText();
          interimTranscript = capturedCommand;
          if (onDraft) {
            try { onDraft(capturedCommand, { interim: !isFinal, submit: false }); } catch {}
          }
          emit();
        }
        armSilenceWatchdog();
        return lastEvent;
      }

      if (isFinal) {
        acc.pushWakeTail(primary);
      }
      return { handled: false, state };
    }

    if (state === VOICE_STATES.CAPTURING_COMMAND) {
      const stopCandidates = alts.slice();
      const carriedStop = acc.getStopWindow(primary);
      if (carriedStop && carriedStop !== primary) {
        stopCandidates.push(carriedStop);
      }
      const stopHit = matchStopInAlternatives(stopCandidates, config);
      if (stopHit.matched) {
        const combined = acc.getFinalText()
          ? `${acc.getFinalText()} ${stopHit.originalCommand}`.trim()
          : stopHit.originalCommand;
        const cleanFinal = stripStopPhrase(
          acc.getStopWindow(primary) === stopHit.alternative ? acc.getFullText() + " " + primary : combined,
          config.stopPhrase,
          config.wakeSensitivity
        );
        return finalizeCapturedCommand(cleanFinal || stopHit.originalCommand, "stop_phrase", meta);
      }

      // Check direct short control commands while capturing
      const directCls = classifyCommand(primary, config);
      if (isFinal && (directCls.kind === "stop_agent" || directCls.kind === "cancel" || directCls.kind === "summarize_chat")) {
        return finalizeCapturedCommand(primary, directCls.kind, meta);
      }

      acc.setChunk(primary, isFinal);
      if (isFinal) acc.pushStopTail(primary);
      capturedCommand = acc.getFullText();
      interimTranscript = capturedCommand;
      if (onDraft) {
        try { onDraft(capturedCommand, { interim: !isFinal, submit: false }); } catch {}
      }
      armSilenceWatchdog();
      emit();
      return { handled: true, state, interim: interimTranscript };
    }

    return { handled: false, state };
  }

  function simulateTranscript(textOrAlternatives, opts = {}) {
    if (opts.mode === "wake") {
      if (state === VOICE_STATES.IDLE) setState(VOICE_STATES.LISTENING_WAKE);
      return handleAlternatives(textOrAlternatives || config.wakePhrase, { isFinal: true });
    }
    if (opts.mode === "stop") {
      return handleAlternatives(textOrAlternatives || config.stopPhrase, { isFinal: true });
    }
    return handleAlternatives(textOrAlternatives, opts);
  }

  /* ---------- Backend 1: Nemotron / Companion Streaming ASR probe ---------- */

  async function probeEndpoint(url) {
    if (!fetchFn || !url) return false;
    const AbortCtor = typeof AbortController === "function" ? AbortController : null;
    const ctrl = AbortCtor ? new AbortCtor() : null;
    const timer = ctrl ? setTimeout(() => { try { ctrl.abort(); } catch {} }, probeTimeoutMs) : null;
    try {
      const res = await fetchFn(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: ctrl ? ctrl.signal : undefined,
      });
      if (!res || !res.ok) return false;
      if (typeof res.json === "function") {
        let data = null;
        try { data = await res.json(); } catch { data = null; }
        if (data && typeof data === "object") {
          if (data.ok === false || data.available === false || data.enabled === false) {
            return false;
          }
          if (typeof data.engine === "string" && data.engine.trim().toLowerCase() === "none") {
            return false;
          }
        }
      }
      return true;
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function probeNemotron() {
    if (!config.enabled) {
      nemotronHealthy = false;
      nemotronEndpoint = "";
      streamStatus = STREAM_STATES.DISABLED;
      return false;
    }
    if (config.asrEngine === "browser") {
      nemotronHealthy = false;
      nemotronEndpoint = "";
      streamStatus = STREAM_STATES.DISCONNECTED;
      return false;
    }
    const apiBase = getApiBase();
    const candidates = [apiBase ? `${apiBase}/api/voice/status` : "/api/voice/status"];
    if (config.computeUrl) {
      try {
        const u = new URL(config.computeUrl);
        const proto = u.protocol.toLowerCase();
        const safeHttp =
          proto === "https:" || (proto === "http:" && isLoopbackHost(u.hostname));
        if (safeHttp) {
          candidates.push(`${config.computeUrl}/healthz`);
        }
      } catch {}
    }
    for (const url of candidates) {
      const ok = await probeEndpoint(url);
      if (ok) {
        nemotronHealthy = true;
        nemotronEndpoint = url;
        return true;
      }
    }
    nemotronHealthy = false;
    nemotronEndpoint = "";
    streamStatus = STREAM_STATES.OFFLINE;
    lastError = "Voice backend is offline or disabled.";
    return false;
  }

  function clearStreamReconnect() {
    if (wsReconnectTimer) {
      clearTimeout(wsReconnectTimer);
      wsReconnectTimer = null;
    }
  }

  function stopNemotronStream() {
    clearStreamReconnect();
    if (wsClient) {
      const old = wsClient;
      wsClient = null;
      try { old.onopen = null; } catch {}
      try { old.onmessage = null; } catch {}
      try { old.onerror = null; } catch {}
      try { old.onclose = null; } catch {}
      try { old.close(); } catch {}
    }
  }

  function scheduleNemotronReconnect() {
    if (!running || !config.enabled || wsReconnectTimer) return false;
    if (config.asrEngine === "browser") return false;
    if (wsReconnectAttempts >= maxReconnectAttempts) {
      nemotronHealthy = false;
      streamStatus = STREAM_STATES.OFFLINE;
      lastError = "Voice stream disconnected after max reconnect attempts.";
      if (config.asrEngine === "auto") {
        startBrowserRecognition();
      } else {
        emit();
      }
      return false;
    }
    wsReconnectAttempts += 1;
    const wait = Math.min(maxReconnectMs, wsBackoffMs);
    wsBackoffMs = Math.min(maxReconnectMs, Math.round(wsBackoffMs * 1.8));
    streamStatus = STREAM_STATES.RECONNECTING;
    emit();
    wsReconnectTimer = setTimeout(async () => {
      wsReconnectTimer = null;
      if (!running || !config.enabled) return;
      const healthy = await probeNemotron();
      if (!running || !config.enabled) return;
      if (healthy && startNemotronStream()) return;
      if (config.asrEngine === "auto") {
        startBrowserRecognition();
      } else {
        scheduleNemotronReconnect();
      }
    }, wait);
    return true;
  }

  function startNemotronStream() {
    if (!config.enabled) {
      streamStatus = STREAM_STATES.DISABLED;
      emit();
      return false;
    }
    const WsCtor = win?.WebSocket;
    if (!WsCtor || !nemotronEndpoint) {
      streamStatus = STREAM_STATES.OFFLINE;
      emit();
      return false;
    }
    const wsUrl = buildVoiceStreamUrl(nemotronEndpoint, getApiBase(), win);
    if (!wsUrl) {
      streamStatus = STREAM_STATES.OFFLINE;
      lastError = "Invalid voice stream URL.";
      emit();
      return false;
    }
    stopNemotronStream();
    try {
      streamStatus = wsReconnectAttempts > 0 ? STREAM_STATES.RECONNECTING : STREAM_STATES.CONNECTING;
      const ws = new WsCtor(wsUrl);
      ws.binaryType = "arraybuffer";
      ws.onopen = () => {
        if (wsClient !== ws) return;
        wsReconnectAttempts = 0;
        wsBackoffMs = reconnectBaseMs;
        activeEngine = "nemotron";
        streamStatus = STREAM_STATES.CONNECTED;
        lastError = "";
        const pre = preRoll.drain();
        if (pre.length > 0) {
          try { ws.send(pre.buffer); } catch {}
        }
        emit();
      };
      ws.onmessage = (ev) => {
        if (wsClient !== ws) return;
        try {
          const msg = JSON.parse(String(ev.data || "{}"));
          if (msg.alternatives || msg.text || msg.transcript) {
            handleAlternatives(msg.alternatives || msg.text || msg.transcript, {
              isFinal: msg.isFinal !== false,
              prosody: msg.prosody,
              emotion: msg.emotion,
            });
          }
        } catch {}
      };
      ws.onerror = () => {
        if (wsClient !== ws) return;
        lastError = "Voice stream connection failed.";
        streamStatus = STREAM_STATES.OFFLINE;
        emit();
      };
      ws.onclose = () => {
        if (wsClient !== ws) return;
        wsClient = null;
        if (activeEngine === "nemotron") activeEngine = "none";
        if (!running || !config.enabled) {
          streamStatus = config.enabled ? STREAM_STATES.DISCONNECTED : STREAM_STATES.DISABLED;
          emit();
          return;
        }
        if (config.asrEngine === "auto" && !nemotronHealthy) {
          streamStatus = STREAM_STATES.OFFLINE;
          startBrowserRecognition();
          return;
        }
        scheduleNemotronReconnect();
      };
      wsClient = ws;
      emit();
      return true;
    } catch {
      wsClient = null;
      streamStatus = STREAM_STATES.OFFLINE;
      lastError = "Voice stream unavailable.";
      emit();
      return false;
    }
  }

  /* ---------- Backend 2: Continuous Browser SpeechRecognition ---------- */

  function stopBrowserRecognition() {
    if (restartTimer) {
      clearTimeout(restartTimer);
      restartTimer = null;
    }
    if (speechRec) {
      try { speechRec.onend = null; } catch {}
      try { speechRec.onerror = null; } catch {}
      try { speechRec.onresult = null; } catch {}
      try { speechRec.stop(); } catch {}
      speechRec = null;
    }
  }

  function scheduleBrowserRestart() {
    if (!running || restartTimer) return;
    const wait = Math.min(8000, backoffMs);
    backoffMs = Math.min(8000, Math.round(backoffMs * 1.8));
    restartTimer = setTimeout(() => {
      restartTimer = null;
      if (running) startBrowserRecognition();
    }, wait);
  }

  function startBrowserRecognition() {
    const RecCtor = win?.SpeechRecognition || win?.webkitSpeechRecognition;
    if (!RecCtor) {
      lastError = "SpeechRecognition API unavailable in this browser.";
      activeEngine = "none";
      emit();
      return false;
    }
    stopBrowserRecognition();
    try {
      const rec = new RecCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 5;
      rec.lang = "en-US";
      rec.onresult = (ev) => {
        backoffMs = 400;
        const startIdx = Number(ev?.resultIndex) || 0;
        const results = ev?.results;
        if (!results) return;
        for (let i = startIdx; i < results.length; i += 1) {
          const res = results[i];
          if (!res) continue;
          const alts = [];
          const count = Math.min(5, Number(res.length) || 0);
          for (let j = 0; j < count; j += 1) {
            if (res[j]?.transcript) alts.push(res[j].transcript);
          }
          if (alts.length > 0) {
            handleAlternatives(alts, { isFinal: Boolean(res.isFinal) });
          }
        }
      };
      rec.onerror = (ev) => {
        const code = String(ev?.error || "unknown");
        if (code === "not-allowed" || code === "service-not-allowed") {
          lastError = `Microphone permission denied (${code}).`;
          emit();
          return;
        }
        lastError = code === "no-speech" ? "" : `Speech recognition error: ${code}`;
        if (code === "no-speech" || code === "network" || code === "aborted") {
          scheduleBrowserRestart();
        }
        emit();
      };
      rec.onend = () => {
        speechRec = null;
        if (running && (config.asrEngine === "browser" || !wsClient)) {
          scheduleBrowserRestart();
        }
      };
      speechRec = rec;
      activeEngine = "browser";
      lastError = "";
      rec.start();
      emit();
      return true;
    } catch (err) {
      lastError = String(err?.message || err);
      scheduleBrowserRestart();
      emit();
      return false;
    }
  }

  /* ---------- WebAudio DSP pipeline ---------- */

  function onAudioFrame(floatSamples, inputRate) {
    const pcm16 = downsampleToPcm16(floatSamples, inputRate, 16000);
    const vadRes = vad.analyze(floatSamples);
    rmsLevel = Math.min(100, Math.round(vadRes.energy * 320));
    preRoll.push(pcm16);
    if (wsClient && wsClient.readyState === 1) {
      try { wsClient.send(pcm16.buffer); } catch {}
    }
    emit();
  }

  function stopMicPipeline() {
    meterActive = false;
    rmsLevel = 0;
    if (micNode) {
      try { micNode.disconnect(); } catch {}
      try { if (micNode.port) micNode.port.onmessage = null; } catch {}
      micNode = null;
    }
    if (micGainNode) {
      try { micGainNode.disconnect(); } catch {}
      micGainNode = null;
    }
    if (micStream && typeof micStream.getTracks === "function") {
      for (const track of micStream.getTracks()) {
        try { track.stop(); } catch {}
      }
      micStream = null;
    }
    preRoll.clear();
    vad.reset();
  }

  async function startMicPipeline() {
    const md = win?.navigator?.mediaDevices;
    if (!md || typeof md.getUserMedia !== "function") return false;
    stopMicPipeline();
    const audioConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      channelCount: 1,
    };
    if (config.inputDeviceId) {
      audioConstraints.deviceId = { exact: config.inputDeviceId };
    }
    try {
      micStream = await md.getUserMedia({ audio: audioConstraints });
      const ctx = ensureAudioContext();
      if (!ctx || typeof ctx.createMediaStreamSource !== "function") {
        meterActive = true;
        return true;
      }
      const src = ctx.createMediaStreamSource(micStream);
      const gain = ctx.createGain();
      gain.gain.value = config.masterMuted ? 0 : clampNum(config.micGain, 0, 200, 100, false) / 100;
      src.connect(gain);
      micGainNode = gain;

      if (ctx.audioWorklet && typeof win?.AudioWorkletNode === "function" && typeof win?.Blob === "function" && typeof win?.URL?.createObjectURL === "function") {
        try {
          const blob = new win.Blob([AUDIO_WORKLET_PROCESSOR_CODE], { type: "application/javascript" });
          const url = win.URL.createObjectURL(blob);
          await ctx.audioWorklet.addModule(url);
          try { win.URL.revokeObjectURL(url); } catch {}
          const node = new win.AudioWorkletNode(ctx, "csg-voice-capture-processor");
          node.port.onmessage = (ev) => {
            if (ev?.data?.samples) {
              onAudioFrame(ev.data.samples, ev.data.sampleRate || ctx.sampleRate || 48000);
            }
          };
          gain.connect(node);
          node.connect(ctx.destination);
          micNode = node;
          meterActive = true;
          return true;
        } catch {}
      }

      if (typeof ctx.createScriptProcessor === "function") {
        const proc = ctx.createScriptProcessor(2048, 1, 1);
        proc.onaudioprocess = (ev) => {
          const ch = ev?.inputBuffer?.getChannelData?.(0);
          if (ch) onAudioFrame(ch, ctx.sampleRate || 48000);
        };
        gain.connect(proc);
        proc.connect(ctx.destination);
        micNode = proc;
      }
      meterActive = true;
      return true;
    } catch (err) {
      lastError = `Mic unavailable: ${err?.message || err}`;
      emit();
      return false;
    }
  }

  async function refreshAudioDevices() {
    const md = win?.navigator?.mediaDevices;
    if (!md || typeof md.enumerateDevices !== "function") return audioDevices;
    try {
      const list = await md.enumerateDevices();
      const inputs = [];
      const outputs = [];
      for (const d of list || []) {
        if (!d) continue;
        if (d.kind === "audioinput") {
          inputs.push({ id: d.deviceId || "", label: d.label || `Microphone ${inputs.length + 1}` });
        } else if (d.kind === "audiooutput") {
          outputs.push({ id: d.deviceId || "", label: d.label || `Speaker ${outputs.length + 1}` });
        }
      }
      audioDevices = { inputs, outputs };
      emit();
    } catch {}
    return audioDevices;
  }

  async function start(startOpts = {}) {
    if (!config.enabled && startOpts.force !== true) {
      streamStatus = STREAM_STATES.DISABLED;
      lastError = "Voice agent is disabled in Settings.";
      emit();
      return false;
    }
    running = true;
    wsReconnectAttempts = 0;
    wsBackoffMs = reconnectBaseMs;
    lastError = "";
    setState(VOICE_STATES.LISTENING_WAKE);
    if (startOpts.withMic !== false) {
      await startMicPipeline();
    }
    const useNemotron = config.asrEngine !== "browser" ? await probeNemotron() : false;
    if (useNemotron && startNemotronStream()) {
      return true;
    }
    if (config.asrEngine === "nemotron") {
      lastError = "Nemotron ASR server is unreachable.";
      streamStatus = STREAM_STATES.OFFLINE;
      activeEngine = "none";
      emit();
      return false;
    }
    return startBrowserRecognition();
  }

  function stop() {
    running = false;
    wsReconnectAttempts = 0;
    wsBackoffMs = reconnectBaseMs;
    clearSilenceWatchdog();
    stopBrowserRecognition();
    stopNemotronStream();
    stopMicPipeline();
    acc.resetAll();
    interimTranscript = "";
    activeEngine = "none";
    streamStatus = config.enabled ? STREAM_STATES.DISCONNECTED : STREAM_STATES.DISABLED;
    setState(VOICE_STATES.IDLE);
  }

  async function toggle(opts) {
    if (running || state !== VOICE_STATES.IDLE) {
      stop();
      return false;
    }
    return start(opts);
  }

  return {
    STORAGE_KEY,
    VOICE_STATES,
    start,
    stop,
    toggle,
    subscribe,
    getState: getSnapshot,
    getConfig,
    updateConfig,
    probeNemotron,
    playChime,
    simulateTranscript,
    handleAlternatives,
    finalizeCapturedCommand,
    startMicPipeline,
    stopMicPipeline,
    refreshAudioDevices,
    isMeterActive: () => meterActive,
    setHandlers(handlers = {}) {
      if (typeof handlers.onCommand === "function") onCommand = handlers.onCommand;
      if (typeof handlers.onDraft === "function") onDraft = handlers.onDraft;
      if (typeof handlers.onStopAgent === "function") onStopAgent = handlers.onStopAgent;
      if (typeof handlers.onSummarizeChat === "function") onSummarizeChat = handlers.onSummarizeChat;
    },
    destroy() {
      stop();
      listeners.clear();
    },
  };
}

/* ---------- Settings Panel Renderer (.csg-settings-card / .csg-switch) ---------- */

export function renderSettingsPanel(container, opts = {}) {
  const doc = opts.document || container?.ownerDocument || (typeof document !== "undefined" ? document : null);
  if (!container || !doc?.createElement) return null;
  const agent = opts.agent || getDefaultAgent();

  function el(tag, className, attrs = {}) {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null) continue;
      if (k === "textContent") node.textContent = String(v);
      else node.setAttribute(k, String(v));
    }
    return node;
  }

  function clearNode(node) {
    if (!node) return;
    if (typeof node.replaceChildren === "function") {
      node.replaceChildren();
    } else if (Array.isArray(node.children)) {
      node.children.length = 0;
    }
  }

  function makeCard(titleText, descText) {
    const wrap = el("div", "csg-voice-settings-group", { style: "display:flex;flex-direction:column;gap:8px;margin-bottom:20px;" });
    if (titleText) {
      wrap.appendChild(el("h3", "m-0 text-foreground", {
        style: "display:inline-block;font-size:14px;font-weight:450;line-height:20px;margin:0;",
        textContent: titleText,
      }));
    }
    if (descText) {
      wrap.appendChild(el("div", "text-xs text-muted-foreground", { textContent: descText }));
    }
    const card = el(
      "div",
      "csg-settings-card agy-card bg-transparent rounded-xl border border-border overflow-hidden divide-y divide-border"
    );
    wrap.appendChild(card);
    return { wrap, card };
  }

  function makeRow(labelText, descText, controlEl, rowTestId, stacked = false) {
    const attrs = rowTestId ? { "data-testid": rowTestId } : {};
    const row = el(
      "div",
      stacked
        ? "csg-settings-row csg-voice-row-stacked py-2.5 px-3 w-full bg-transparent flex flex-col gap-2.5"
        : "csg-settings-row py-2 px-3 w-full bg-transparent flex justify-between gap-4 items-center",
      attrs
    );
    const left = el("div", "min-w-0 flex-1 flex flex-col gap-0.5");
    left.appendChild(el("div", "text-sm font-medium text-foreground", { textContent: labelText }));
    if (descText) {
      left.appendChild(el("div", "text-sm text-muted-foreground whitespace-pre-wrap", {
        style: "font-size:12px;",
        textContent: descText,
      }));
    }
    row.appendChild(left);
    row.appendChild(controlEl);
    return row;
  }

  function addSwitchRow(card, key, labelText, descText, testId) {
    const cfg = agent.getConfig();
    const checked = Boolean(cfg[key]);
    const btn = el(
      "button",
      "csg-switch relative inline-flex items-center rounded-full transition-colors duration-200 ease-in-out shrink-0 h-6 w-11 cursor-pointer",
      {
        type: "button",
        role: "switch",
        "aria-checked": String(checked),
        "aria-label": labelText,
        "data-voice-key": key,
      }
    );
    btn.appendChild(
      el("span", "csg-switch-thumb inline-block rounded-full bg-white transition-transform duration-200 ease-in-out shadow-sm h-4 w-4")
    );
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("aria-checked") !== "true";
      btn.setAttribute("aria-checked", String(next));
      agent.updateConfig({ [key]: next });
    });
    card.appendChild(makeRow(labelText, descText, btn, testId));
    return btn;
  }

  function addTextRow(card, key, labelText, descText, placeholder = "") {
    const cfg = agent.getConfig();
    const inp = el("input", "csg-voice-input", {
      type: "text",
      "aria-label": labelText,
      "data-voice-key": key,
      placeholder,
    });
    inp.value = String(cfg[key] ?? "");
    inp.addEventListener("change", () => {
      const val = inp.value.trim();
      if (!val) return;
      if (key === "wakePhrase") {
        agent.updateConfig({ wakePhrase: val, wakePhrases: [val] });
      } else {
        agent.updateConfig({ [key]: val });
      }
    });
    card.appendChild(makeRow(labelText, descText, inp));
    return inp;
  }

  function wrapSelectWithChevron(sel) {
    const wrap = el("span", "csg-select-wrap");
    wrap.appendChild(sel);
    const SVG_NS = "http://www.w3.org/2000/svg";
    let svg;
    if (typeof doc.createElementNS === "function") {
      svg = doc.createElementNS(SVG_NS, "svg");
      svg.setAttribute("xmlns", SVG_NS);
      svg.setAttribute("width", "12");
      svg.setAttribute("height", "12");
      svg.setAttribute("viewBox", "0 -960 960 960");
      svg.setAttribute("fill", "currentColor");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("class", "csg-select-chevron");
      const p = doc.createElementNS(SVG_NS, "path");
      p.setAttribute("d", "M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z");
      svg.appendChild(p);
    } else {
      svg = el("svg", "csg-select-chevron", {
        width: "12",
        height: "12",
        viewBox: "0 -960 960 960",
        fill: "currentColor",
        "aria-hidden": "true",
      });
    }
    wrap.appendChild(svg);
    return wrap;
  }

  function addSelectRow(card, key, labelText, descText, items) {
    const cfg = agent.getConfig();
    const sel = el("select", "csg-select-pill", {
      "aria-label": labelText,
      "data-voice-key": key,
    });
    for (const item of items) {
      const opt = el("option", "", { value: item.value, textContent: item.label });
      if (String(cfg[key]) === item.value) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.addEventListener("change", () => {
      agent.updateConfig({ [key]: sel.value });
    });
    card.appendChild(makeRow(labelText, descText, wrapSelectWithChevron(sel)));
    return sel;
  }

  function addSliderRow(card, key, labelText, descText, min, max, step, formatFn) {
    const cfg = agent.getConfig();
    const wrap = el("div", "", { style: "display:flex;align-items:center;gap:8px;" });
    const slider = el("input", "csg-voice-slider", {
      type: "range",
      min: String(min),
      max: String(max),
      step: String(step),
      "aria-label": labelText,
      "data-voice-key": key,
    });
    slider.value = String(cfg[key] ?? min);
    const syncSliderFill = () => {
      const span = max - min;
      const pct = span > 0 ? Math.max(0, Math.min(100, ((Number(slider.value) - min) / span) * 100)) : 0;
      slider.style.background = `linear-gradient(to right, var(--primary) ${pct}%, var(--sidebar-secondary) ${pct}%)`;
    };
    syncSliderFill();
    const readout = el("span", "text-xs text-muted-foreground", {
      style: "min-width:42px;text-align:right;",
      textContent: formatFn(Number(slider.value)),
    });
    slider.addEventListener("input", () => {
      readout.textContent = formatFn(Number(slider.value));
      syncSliderFill();
    });
    slider.addEventListener("change", () => {
      const v = Number(slider.value);
      if (Number.isFinite(v)) agent.updateConfig({ [key]: v });
    });
    wrap.appendChild(slider);
    wrap.appendChild(readout);
    card.appendChild(makeRow(labelText, descText, wrap));
    return slider;
  }

  clearNode(container);
  const root = el("div", "csg-voice-settings-root", { "data-testid": "csg-voice-settings-panel" });

  // Card 1: Core Voice Agent & Wake Controls
  const core = makeCard("Nemotron Voice Agent", "Wake word listening, end code word, and dual-engine ASR routing.");
  addSwitchRow(core.card, "enabled", "Voice Agent Enabled", "Enable hands-free wake listening and voice command dispatch.", "voice-setting-enabled");
  addSwitchRow(core.card, "wakeEnabled", "Wake Listening Enabled", "Continuously listen for your wake phrase.", "voice-setting-wake-enabled");
  addTextRow(core.card, "wakePhrase", "Wake Phrase", "Spoken phrase that starts capturing a command.", "hey agent");
  addTextRow(core.card, "stopPhrase", "End Code Word", "Spoken phrase that finishes and dispatches the command.", "green apple");
  addSelectRow(core.card, "wakeAction", "Wake Action", "What to do after the end code word is heard.", [
    { value: "send", label: "Send" },
    { value: "draft", label: "Draft" },
  ]);
  addSelectRow(core.card, "asrEngine", "ASR Engine", "Auto probes Nemotron server and falls back to browser SpeechRecognition.", [
    { value: "auto", label: "Auto (Nemotron + Browser)" },
    { value: "nemotron", label: "Nemotron Server" },
    { value: "browser", label: "Browser SpeechRecognition" },
  ]);
  addSliderRow(core.card, "wakeSensitivity", "Wake Sensitivity", "Higher sensitivity accepts looser phonetic matches.", 0.1, 1.0, 0.05, (v) => v.toFixed(2));
  root.appendChild(core.wrap);

  // Card 2: Microphone & Audio Mixer
  const audio = makeCard("Microphone & Audio", "Select input microphone, monitor RMS level, and tune gain and chimes.");
  const micWrap = el("div", "", { style: "display:flex;align-items:center;gap:6px;" });
  const micSelect = el("select", "csg-select-pill", {
    "aria-label": "Input Microphone",
    "data-voice-key": "inputDeviceId",
  });
  const defaultOpt = el("option", "", { value: "", textContent: "Default microphone" });
  micSelect.appendChild(defaultOpt);
  micSelect.addEventListener("change", () => {
    agent.updateConfig({ inputDeviceId: micSelect.value });
  });
  const refreshMicBtn = el("button", "csg-btn-sm", { type: "button", textContent: "Refresh" });
  refreshMicBtn.addEventListener("click", () => {
    void agent.refreshAudioDevices().then((devs) => {
      clearNode(micSelect);
      micSelect.appendChild(el("option", "", { value: "", textContent: "Default microphone" }));
      const curId = agent.getConfig().inputDeviceId;
      for (const d of devs.inputs || []) {
        const o = el("option", "", { value: d.id, textContent: d.label });
        if (d.id === curId) o.selected = true;
        micSelect.appendChild(o);
      }
    });
  });
  micWrap.appendChild(wrapSelectWithChevron(micSelect));
  micWrap.appendChild(refreshMicBtn);
  audio.card.appendChild(makeRow("Input Microphone", "Audio input device for wake detection.", micWrap));

  const meterWrap = el("div", "", {
    style: "display:flex;align-items:center;gap:8px;min-width:160px;",
  });
  const meterTrack = el("div", "csg-voice-rms-track", {
    style: "width:120px;height:6px;border-radius:999px;background:rgba(128,128,128,0.25);overflow:hidden;",
  });
  const meterFill = el("div", "csg-voice-rms-fill", {
    "data-voice-rms-fill": "1",
    style: "height:100%;width:0%;background:#22c55e;transition:width 80ms linear;",
  });
  meterTrack.appendChild(meterFill);
  const meterVal = el("span", "text-xs text-muted-foreground", { textContent: "0%" });
  meterWrap.appendChild(meterTrack);
  meterWrap.appendChild(meterVal);
  audio.card.appendChild(makeRow("Live Mic RMS Level", "Real-time energy readout from the DSP pipeline.", meterWrap));

  addSliderRow(audio.card, "micGain", "Mic Gain", "Input gain applied before VAD and ASR.", 0, 200, 5, (v) => `${Math.round(v)}%`);
  addSliderRow(audio.card, "chimeVolume", "Chime Volume", "Volume for wake, stop, and send cues.", 0, 100, 1, (v) => `${Math.round(v)}%`);
  addSwitchRow(audio.card, "masterMuted", "Master Mute", "Mute all chimes and TTS audio output.");
  root.appendChild(audio.wrap);

  // Card 3: TTS Talk-Back
  const tts = makeCard("Text-to-Speech", "Kokoro voice settings and automatic spoken replies.");
  addSwitchRow(tts.card, "ttsEnabled", "TTS Enabled", "Allow spoken responses and summaries.");
  addSwitchRow(tts.card, "autoSpeak", "Auto-Speak Replies", "Speak assistant replies automatically.");
  addSwitchRow(tts.card, "emotionEnabled", "Acoustic Context", "Attach prosody/emotion metadata when Nemotron provides it.");
  addSelectRow(tts.card, "ttsVoice", "TTS Voice", "Voice profile for Kokoro TTS synthesis.", KOKORO_VOICES);
  addSliderRow(tts.card, "ttsSpeed", "TTS Speed", "Playback speed multiplier.", 0.5, 2.0, 0.05, (v) => `${v.toFixed(2)}x`);
  root.appendChild(tts.wrap);

  // Card 4: Voice Aliases
  const aliasesCard = makeCard("Voice Aliases", "Map short spoken phrases to prompts or actions.");
  const aliasList = el("div", "csg-voice-alias-list", { "data-voice-alias-list": "1" });
  const renderAliases = () => {
    clearNode(aliasList);
    const items = agent.getConfig().voiceAliases || [];
    if (items.length === 0) {
      aliasList.appendChild(
        el("div", "csg-settings-row py-2 px-3 text-xs text-muted-foreground", {
          textContent: "No voice aliases configured yet.",
        })
      );
      return;
    }
    items.forEach((item, idx) => {
      const ctrl = el("div", "", { style: "display:flex;align-items:center;gap:6px;" });
      const rmBtn = el("button", "csg-btn-sm", { type: "button", textContent: "Remove" });
      rmBtn.addEventListener("click", () => {
        const next = agent.getConfig().voiceAliases.filter((_, i) => i !== idx);
        agent.updateConfig({ voiceAliases: next });
        renderAliases();
      });
      ctrl.appendChild(el("span", "text-xs text-muted-foreground", { textContent: item.action }));
      ctrl.appendChild(rmBtn);
      aliasList.appendChild(makeRow(item.phrase, item.value || "Runs phrase directly", ctrl));
    });
  };
  renderAliases();
  aliasesCard.card.appendChild(aliasList);

  const addRowCtrl = el("div", "csg-voice-alias-controls");
  const aliasPhraseInp = el("input", "csg-voice-input", { type: "text", placeholder: "Spoken phrase", "aria-label": "Alias phrase" });
  const aliasActionSel = el("select", "csg-select-pill", { "aria-label": "Alias action" });
  for (const act of ALIAS_ACTIONS) {
    aliasActionSel.appendChild(el("option", "", { value: act.value, textContent: act.label }));
  }
  const aliasValueInp = el("input", "csg-voice-input", { type: "text", placeholder: "Prompt (optional)", "aria-label": "Alias value" });
  const addAliasBtn = el("button", "csg-btn-sm", { type: "button", textContent: "Add Alias" });
  addAliasBtn.addEventListener("click", () => {
    const phrase = aliasPhraseInp.value.trim();
    if (!phrase) return;
    const next = normalizeVoiceAliases([
      ...agent.getConfig().voiceAliases,
      { phrase, action: aliasActionSel.value, value: aliasValueInp.value.trim() },
    ]);
    aliasPhraseInp.value = "";
    aliasValueInp.value = "";
    agent.updateConfig({ voiceAliases: next });
    renderAliases();
  });
  addRowCtrl.appendChild(aliasPhraseInp);
  addRowCtrl.appendChild(wrapSelectWithChevron(aliasActionSel));
  addRowCtrl.appendChild(aliasValueInp);
  addRowCtrl.appendChild(addAliasBtn);
  aliasesCard.card.appendChild(makeRow("Add Alias", "Create a new custom spoken command.", addRowCtrl, null, true));
  root.appendChild(aliasesCard.wrap);

  // Card 5: Test Wake / Stop Simulator
  const sim = makeCard("Test Wake / Stop Simulator", "Verify state transitions, fuzzy matching, and composer dispatch without a mic.");
  const simControls = el("div", "", { style: "display:flex;align-items:center;gap:6px;flex-wrap:wrap;" });
  const simInput = el("input", "csg-voice-input", {
    type: "text",
    "aria-label": "Simulated transcript",
    "data-testid": "voice-sim-input",
    placeholder: "Run unit tests",
  });
  simInput.value = "Run unit tests";
  const simStatus = el("span", "text-xs text-muted-foreground", {
    "data-testid": "voice-sim-status",
    textContent: `State: ${agent.getState().state}`,
  });
  const simWakeBtn = el("button", "csg-btn-sm", {
    type: "button",
    "data-testid": "voice-sim-wake-btn",
    textContent: "Test Wake",
  });
  simWakeBtn.addEventListener("click", () => {
    const cfg = agent.getConfig();
    agent.simulateTranscript(cfg.wakePhrase, { mode: "wake" });
  });
  const simStopBtn = el("button", "csg-btn-sm", {
    type: "button",
    "data-testid": "voice-sim-stop-btn",
    textContent: "Test Stop",
  });
  simStopBtn.addEventListener("click", () => {
    const cfg = agent.getConfig();
    const text = simInput.value.trim();
    const full = text ? `${text} ${cfg.stopPhrase}` : cfg.stopPhrase;
    agent.simulateTranscript(full, { mode: "stop" });
  });
  simControls.appendChild(simInput);
  simControls.appendChild(simWakeBtn);
  simControls.appendChild(simStopBtn);
  sim.card.appendChild(makeRow("Simulator", "Triggers wake phrase then captures and ends on your stop code word.", simControls));
  sim.card.appendChild(makeRow("Current State", "Live state machine and ASR engine readout.", simStatus));
  root.appendChild(sim.wrap);

  container.appendChild(root);

  const unsubscribe = agent.subscribe((snap) => {
    if (meterFill.style) meterFill.style.width = `${Math.max(0, Math.min(100, Math.round(snap.rmsLevel || 0)))}%`;
    meterVal.textContent = `${Math.round(snap.rmsLevel || 0)}%`;
    const suffix = snap.activeEngine && snap.activeEngine !== "none" ? ` (${snap.activeEngine})` : "";
    simStatus.textContent = `State: ${snap.state}${suffix}`;
  });

  return {
    element: root,
    destroy() {
      unsubscribe();
    },
  };
}

/* ---------- Singleton global wiring ---------- */

let defaultAgentInstance = null;

export function getDefaultAgent(opts) {
  if (!defaultAgentInstance) {
    defaultAgentInstance = createVoiceAgent(opts);
  }
  return defaultAgentInstance;
}

const CSGNemotronVoice = {
  STORAGE_KEY,
  VOICE_STATES,
  STREAM_STATES,
  DEFAULT_CONFIG,
  KOKORO_VOICES,
  ALIAS_ACTIONS,
  STOP_AGENT_RE,
  SUMMARIZE_CHAT_RE,
  PROSODY_PHRASES,
  AUDIO_WORKLET_PROCESSOR_CODE,
  normalizeWakePhrases,
  normalizeVoiceAliases,
  normalizeComputeUrl,
  normalizeApiBase,
  resolveApiBase,
  buildVoiceStreamUrl,
  sanitizeConfig,
  loadConfig,
  saveConfig,
  normalizePhraseText,
  levenshteinDistance,
  phoneticKey,
  fuzzySimilarity,
  sensitivityToThreshold,
  buildWakeVariants,
  buildStopVariants,
  stripWakePhrase,
  stripStopPhrase,
  matchWakeInAlternatives,
  matchStopInAlternatives,
  matchVoiceAlias,
  classifyCommand,
  formatAcousticNote,
  createTranscriptAccumulator,
  downsampleToPcm16,
  computeRmsEnergy,
  computeZeroCrossingRate,
  createVadDetector,
  createPreRollBuffer,
  createVoiceAgent,
  renderSettingsPanel,
  getDefaultAgent,
  start: (opts) => getDefaultAgent().start(opts),
  stop: () => getDefaultAgent().stop(),
  toggle: (opts) => getDefaultAgent().toggle(opts),
  getState: () => getDefaultAgent().getState(),
  getConfig: () => getDefaultAgent().getConfig(),
  updateConfig: (patch) => getDefaultAgent().updateConfig(patch),
  subscribe: (fn) => getDefaultAgent().subscribe(fn),
  simulateTranscript: (t, opts) => getDefaultAgent().simulateTranscript(t, opts),
  playChime: (kind) => getDefaultAgent().playChime(kind),
};

if (typeof window !== "undefined") {
  window.CSGNemotronVoice = CSGNemotronVoice;
} else if (typeof globalThis !== "undefined") {
  globalThis.CSGNemotronVoice = CSGNemotronVoice;
}

export default CSGNemotronVoice;
