/*
 * Unit tests for Nemotron Voice Agent (JS dual-engine pipeline, DSP, settings panel, composer pill).
 * Plain ASCII punctuation only.
 */
import assert from "node:assert/strict";
import {
  DEFAULT_CONFIG,
  STORAGE_KEY,
  VOICE_STATES,
  STOP_AGENT_RE,
  SUMMARIZE_CHAT_RE,
  sanitizeConfig,
  loadConfig,
  saveConfig,
  stripWakePhrase,
  stripStopPhrase,
  matchWakeInAlternatives,
  matchStopInAlternatives,
  classifyCommand,
  formatAcousticNote,
  downsampleToPcm16,
  computeRmsEnergy,
  computeZeroCrossingRate,
  createVadDetector,
  createPreRollBuffer,
  createVoiceAgent,
  renderSettingsPanel,
} from "../web/ui/voice/nemotron_voice_agent.js";
import {
  CsgComposerVoiceDock,
  formatVoicePillText,
  mountNemotronVoicePill,
} from "../web/ui/composer/composer_voice_ext.js";

/* Minimal in-memory localStorage mock */
function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

/* Minimal DOM mock sufficient for renderSettingsPanel and mountNemotronVoicePill */
class MockEl {
  constructor(tag, doc) {
    this.tagName = String(tag || "div").toUpperCase();
    this.ownerDocument = doc;
    this.className = "";
    this.attrs = new Map();
    this.children = [];
    this.listeners = new Map();
    this.style = {};
    this.value = "";
    this.textContent = "";
    this.type = "";
    this.selected = false;
    this.disabled = false;
    this.hidden = false;
    this.parentNode = null;
  }
  setAttribute(k, v) {
    this.attrs.set(k, String(v));
    if (k === "class") this.className = String(v);
    if (k === "type") this.type = String(v);
  }
  getAttribute(k) {
    if (k === "class") return this.className;
    if (k === "type") return this.type;
    return this.attrs.has(k) ? this.attrs.get(k) : null;
  }
  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  replaceChildren(...nodes) {
    this.children.length = 0;
    for (const n of nodes) this.appendChild(n);
  }
  remove() {
    if (this.parentNode) {
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
    }
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type);
    if (!list) return;
    const idx = list.indexOf(fn);
    if (idx >= 0) list.splice(idx, 1);
  }
  click() {
    const list = this.listeners.get("click") || [];
    for (const fn of list) fn({ target: this, type: "click" });
  }
  dispatchEvent(ev) {
    const list = this.listeners.get(ev.type) || [];
    for (const fn of list) fn(ev);
  }
  querySelectorAll(sel) {
    const out = [];
    const matchOne = (node) => {
      if (sel.startsWith(".")) {
        const cls = sel.slice(1);
        return node.className.split(/\s+/).includes(cls);
      }
      const attrMatch = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(sel);
      if (attrMatch) {
        const val = node.getAttribute(attrMatch[1]);
        if (attrMatch[2] === undefined) return val !== null;
        return val === attrMatch[2];
      }
      return node.tagName.toLowerCase() === sel.toLowerCase();
    };
    const walk = (node) => {
      for (const ch of node.children) {
        if (matchOne(ch)) out.push(ch);
        walk(ch);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) {
    return this.querySelectorAll(sel)[0] || null;
  }
}

function createMockDocument() {
  const doc = {
    createElement(tag) {
      return new MockEl(tag, doc);
    },
  };
  return doc;
}

/* 1. Default config exact parity & localStorage persistence */
assert.equal(STORAGE_KEY, "csg.voice.agent.v1");
assert.equal(DEFAULT_CONFIG.enabled, false);
assert.equal(DEFAULT_CONFIG.wakeEnabled, false);
assert.equal(DEFAULT_CONFIG.wakeAction, "send");
assert.equal(DEFAULT_CONFIG.wakePhrase, "hey agent");
assert.deepEqual(DEFAULT_CONFIG.wakePhrases, ["hey agent"]);
assert.equal(DEFAULT_CONFIG.stopPhrase, "green apple");
assert.deepEqual(DEFAULT_CONFIG.voiceAliases, []);
assert.equal(DEFAULT_CONFIG.wakeSensitivity, 0.6);
assert.equal(DEFAULT_CONFIG.emotionEnabled, true);
assert.equal(DEFAULT_CONFIG.ttsEnabled, true);
assert.equal(DEFAULT_CONFIG.autoSpeak, false);
assert.equal(DEFAULT_CONFIG.ttsVoice, "af_heart");
assert.equal(DEFAULT_CONFIG.ttsSpeed, 1);
assert.equal(DEFAULT_CONFIG.micGain, 100);
assert.equal(DEFAULT_CONFIG.chimeVolume, 70);
assert.equal(DEFAULT_CONFIG.masterMuted, false);
assert.equal(DEFAULT_CONFIG.asrEngine, "auto");
assert.equal(DEFAULT_CONFIG.computeUrl, "");
assert.equal(DEFAULT_CONFIG.companionPort, 0);
assert.equal(DEFAULT_CONFIG.inputDeviceId, "");
assert.equal(DEFAULT_CONFIG.outputDeviceId, "");

const mem = createMemoryStorage();
saveConfig({ wakeAction: "draft", wakeSensitivity: 99, ttsSpeed: 0.1, asrEngine: "bogus" }, mem);
const loaded = loadConfig(mem);
assert.equal(loaded.wakeAction, "draft");
assert.equal(loaded.wakeSensitivity, 1.0);
assert.equal(loaded.ttsSpeed, 0.5);
assert.equal(loaded.asrEngine, "auto");
assert.equal(loaded.wakePhrase, "hey agent");
assert.equal(loaded.stopPhrase, "green apple");

const sanitized = sanitizeConfig({ wakePhrases: ["hey box", "HEY BOX", "yo lab"], micGain: 500, chimeVolume: -5 });
assert.deepEqual(sanitized.wakePhrases, ["hey box", "yo lab"]);
assert.equal(sanitized.wakePhrase, "hey box");
assert.equal(sanitized.micGain, 200);
assert.equal(sanitized.chimeVolume, 0);

/* 2. Fuzzy phonetic wake/stop matching across 5 alternatives & stripping */
const wakeHit1 = matchWakeInAlternatives([
  "play ancient music",
  "paid aged",
  "hay a gent",
  "hey agent, Run the Tests!",
  "something else",
], DEFAULT_CONFIG);
assert.equal(wakeHit1.matched, true);
assert.equal(wakeHit1.originalCommand, "Run the Tests!");

const wakeHit2 = matchWakeInAlternatives(["hey agents open README.md"], DEFAULT_CONFIG);
assert.equal(wakeHit2.matched, true);
assert.equal(wakeHit2.originalCommand, "open README.md");

const wakeHit3 = matchWakeInAlternatives(["Hey a gent: Fix bug #42."], DEFAULT_CONFIG);
assert.equal(wakeHit3.matched, true);
assert.equal(wakeHit3.originalCommand, "Fix bug #42.");

const wakeMiss = matchWakeInAlternatives(["completely unrelated sentence"], DEFAULT_CONFIG);
assert.equal(wakeMiss.matched, false);

const stopHit1 = matchStopInAlternatives([
  "run the build green chapel",
  "run the build green a bowl",
  "run the build green apple",
], DEFAULT_CONFIG);
assert.equal(stopHit1.matched, true);
assert.equal(stopHit1.originalCommand, "run the build");

const stopHit2 = matchStopInAlternatives(["Check git status, green apples."], DEFAULT_CONFIG);
assert.equal(stopHit2.matched, true);
assert.equal(stopHit2.originalCommand, "Check git status");

const stopHit3 = matchStopInAlternatives(["Show diff green chapel"], DEFAULT_CONFIG);
assert.equal(stopHit3.matched, true);
assert.equal(stopHit3.originalCommand, "Show diff");

assert.equal(stripWakePhrase("Hey, Agent! List all C files.", "hey agent", 0.6), "List all C files.");
assert.equal(stripStopPhrase("Refactor AuthService.js; Green Apple!", "green apple", 0.6), "Refactor AuthService.js");

/* 3. STOP_AGENT_RE, SUMMARIZE_CHAT_RE, and voiceAliases */
assert.ok(STOP_AGENT_RE.test("stop agent"));
assert.ok(STOP_AGENT_RE.test("stop the agent"));
assert.ok(STOP_AGENT_RE.test("cancel"));
assert.ok(STOP_AGENT_RE.test("abort"));
assert.ok(STOP_AGENT_RE.test("halt"));
assert.ok(!STOP_AGENT_RE.test("please stop talking about apples"));
assert.ok(SUMMARIZE_CHAT_RE.test("summarize this chat"));

const aliasCfg = sanitizeConfig({
  voiceAliases: [
    { phrase: "run checks", action: "send", value: "Run all unit tests now" },
    { phrase: "draft note", action: "draft", value: "Draft release notes" },
    { phrase: "panic", action: "stop_agent", value: "" },
    { phrase: "recap", action: "summarize_chat", value: "" },
    { phrase: "nevermind", action: "cancel", value: "" },
  ],
});
assert.equal(classifyCommand("run checks", aliasCfg).action, "send");
assert.equal(classifyCommand("run checks", aliasCfg).command, "Run all unit tests now");
assert.equal(classifyCommand("draft note", aliasCfg).action, "draft");
assert.equal(classifyCommand("panic", aliasCfg).kind, "stop_agent");
assert.equal(classifyCommand("recap", aliasCfg).kind, "summarize_chat");
assert.equal(classifyCommand("nevermind", aliasCfg).kind, "cancel");

/* 4. State machine: chunked wake/command/stop across interim + final boundaries */
const dispatched = [];
const drafted = [];
const stoppedRuns = [];
const agent = createVoiceAgent({
  storage: createMemoryStorage(),
  silenceTimeoutMs: 5000,
  onCommand: (cmd) => dispatched.push(cmd),
  onDraft: (txt, meta) => drafted.push({ txt, meta }),
  onStopAgent: (cls) => stoppedRuns.push(cls),
});

assert.equal(agent.getState().state, VOICE_STATES.IDLE);
agent.simulateTranscript("hey", { isFinal: true });
assert.equal(agent.getState().state, VOICE_STATES.IDLE);
agent.simulateTranscript("agent", { isFinal: true });
assert.equal(agent.getState().state, VOICE_STATES.CAPTURING_COMMAND);

agent.simulateTranscript("Check the logs", { isFinal: false });
assert.equal(agent.getState().interimTranscript, "Check the logs");
agent.simulateTranscript("Check the logs for errors", { isFinal: true });
assert.equal(agent.getState().interimTranscript, "Check the logs for errors");

agent.simulateTranscript("green", { isFinal: true });
assert.equal(agent.getState().state, VOICE_STATES.CAPTURING_COMMAND);
agent.simulateTranscript("apple", { isFinal: true });
assert.equal(dispatched.length, 1);
assert.equal(dispatched[0].text, "Check the logs for errors");
assert.equal(dispatched[0].action, "send");
assert.equal(dispatched[0].shouldSubmit, true);

/* Single-utterance wake + command + stop preserving case/punctuation */
agent.updateConfig({ wakeAction: "draft" });
agent.simulateTranscript("Hey, Agent! Fix `Parser.c`, green apple.", { isFinal: true });
assert.equal(dispatched.length, 2);
assert.equal(dispatched[1].text, "Fix `Parser.c`");
assert.equal(dispatched[1].action, "draft");
assert.equal(dispatched[1].shouldSubmit, false);

/* Prosody/emotion metadata helper */
const note = formatAcousticNote({
  prosody: { status: "ready", coverage: 0.9, profile: { TEMP: { z: 1.5 }, S_AUTH: { z: 1.4 } } },
  emotion: { reliable: true, label: "confident", confidence: 0.87 },
});
assert.ok(note.includes("<local_voice_context>"));
assert.ok(note.includes("faster tempo"));
assert.ok(note.includes("confident"));

/* 5. DSP: PCM16 downsampler, RMS energy, ZCR, VAD, and 1.5s pre-roll buffer */
const inRate = 48000;
const durationSamples = inRate / 2; // 0.5s
const sine440 = new Float32Array(durationSamples);
for (let i = 0; i < durationSamples; i += 1) {
  sine440[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / inRate);
}
const pcm16 = downsampleToPcm16(sine440, inRate, 16000);
assert.ok(pcm16 instanceof Int16Array);
assert.equal(pcm16.length, 8000);
const rmsSine = computeRmsEnergy(pcm16);
assert.ok(rmsSine > 0.3 && rmsSine < 0.4, `Unexpected sine RMS ${rmsSine}`);
const zcrSine = computeZeroCrossingRate(pcm16);
assert.ok(zcrSine > 0.04 && zcrSine < 0.07, `Unexpected sine ZCR ${zcrSine}`);

const silence = new Float32Array(1600);
const vad = createVadDetector({ energyThreshold: 0.02, hangoverFrames: 1 });
assert.equal(vad.analyze(silence).speech, false);
assert.equal(vad.analyze(pcm16.subarray(0, 1600)).speech, true);
assert.equal(vad.analyze(silence).speech, true); // hangover
assert.equal(vad.analyze(silence).speech, false);

const preRoll = createPreRollBuffer(1.5, 16000);
assert.equal(preRoll.capacity, 24000);
const chunk1 = new Int16Array(20000);
chunk1.fill(111);
const chunk2 = new Int16Array(10000);
chunk2.fill(222);
preRoll.push(chunk1);
preRoll.push(chunk2);
assert.equal(preRoll.length, 24000);
const drained = preRoll.drain();
assert.equal(drained.length, 24000);
assert.equal(drained[0], 111);
assert.equal(drained[23999], 222);
assert.equal(preRoll.length, 0);

/* 6. renderSettingsPanel DOM output (.csg-settings-card, .csg-settings-row, .csg-switch) */
const mockDoc = createMockDocument();
const host = mockDoc.createElement("div");
const panel = renderSettingsPanel(host, { agent, document: mockDoc });
assert.ok(panel && panel.element);
const cards = host.querySelectorAll(".csg-settings-card");
const rows = host.querySelectorAll(".csg-settings-row");
const switches = host.querySelectorAll(".csg-switch");
assert.ok(cards.length >= 4, `Expected >= 4 settings cards, got ${cards.length}`);
assert.ok(rows.length >= 12, `Expected >= 12 settings rows, got ${rows.length}`);
assert.ok(switches.length >= 5, `Expected >= 5 switches, got ${switches.length}`);
for (const sw of switches) {
  assert.equal(sw.getAttribute("role"), "switch");
}
assert.ok(host.querySelector('[data-testid="voice-sim-wake-btn"]'));
assert.ok(host.querySelector('[data-testid="voice-sim-stop-btn"]'));

/* Toggle switch updates agent config */
const enabledSwitch = switches.find((s) => s.getAttribute("data-voice-key") === "enabled");
assert.ok(enabledSwitch);
assert.equal(enabledSwitch.getAttribute("aria-checked"), "false");
enabledSwitch.click();
assert.equal(enabledSwitch.getAttribute("aria-checked"), "true");
assert.equal(agent.getConfig().enabled, true);
enabledSwitch.click();
assert.equal(enabledSwitch.getAttribute("aria-checked"), "false");
assert.equal(agent.getConfig().enabled, false);

/* 7. Composer live pill integration */
assert.equal(
  formatVoicePillText({ state: "listening_wake", config: { wakePhrase: "hey agent", stopPhrase: "green apple" } }),
  "Listening: hey agent"
);
assert.equal(
  formatVoicePillText({ state: "capturing_command", config: { wakePhrase: "hey agent", stopPhrase: "green apple" } }),
  "Capturing... say green apple"
);
const composerHost = mockDoc.createElement("div");
const dock = new CsgComposerVoiceDock(composerHost);
const pill = dock.attachNemotronVoice({ agent, document: mockDoc });
assert.ok(pill.element);
assert.equal(pill.element.getAttribute("data-testid"), "voice-live-pill");
assert.ok(pill.element.querySelector('[data-voice-rms-bar="1"]'));
agent.simulateTranscript("hey agent", { mode: "wake" });
assert.equal(pill.element.getAttribute("data-voice-state"), "capturing_command");
dock.detachNemotronVoice();

panel.destroy();
agent.destroy();

console.log("[test_nemotron_voice] PASS: config=ok fuzzy=ok aliases=ok state_machine=ok dsp=ok settings_ui=ok composer_pill=ok");
