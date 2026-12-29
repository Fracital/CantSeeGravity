#!/usr/bin/env node
/*
 * Tests for Darkmatter Onboarding flow, runtime desktop gating, Puter sign-in
 * wiring, QR/Sync session linking, profile/avatar/theme persistence, API key
 * storage, calm guest skip, brand/palette hygiene, and C11 capability parity.
 * Pure Node.js standard library (zero npm/npx).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(String(k), String(v));
    },
    removeItem(k) {
      map.delete(String(k));
    },
    clear() {
      map.clear();
    },
    dump() {
      return Object.fromEntries(map.entries());
    }
  };
}

function createClassList() {
  const set = new Set();
  return {
    add(...names) {
      for (const n of names) set.add(n);
    },
    remove(...names) {
      for (const n of names) set.delete(n);
    },
    toggle(name, force) {
      if (force === undefined) {
        if (set.has(name)) {
          set.delete(name);
          return false;
        }
        set.add(name);
        return true;
      }
      if (force) set.add(name);
      else set.delete(name);
      return Boolean(force);
    },
    contains(name) {
      return set.has(name);
    }
  };
}

function createFakeStyle() {
  const props = new Map();
  return {
    colorScheme: "",
    display: "",
    setProperty(k, v) {
      props.set(k, String(v));
    },
    getPropertyValue(k) {
      return props.get(k) || "";
    }
  };
}

function createFakeElement(tag = "div") {
  const attrs = new Map();
  const listeners = new Map();
  const el = {
    tagName: tag.toUpperCase(),
    id: "",
    className: "",
    hidden: false,
    innerHTML: "",
    textContent: "",
    value: "",
    files: null,
    style: createFakeStyle(),
    classList: createClassList(),
    children: [],
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.has(k) ? attrs.get(k) : null;
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    dispatch(type, event) {
      const list = listeners.get(type) || [];
      for (const fn of list) fn(event);
    },
    querySelector(sel) {
      if (sel === "[data-testid='onboarding-avatar-file']") {
        return { click() { el._fileClicked = true; } };
      }
      return null;
    },
    querySelectorAll(sel) {
      if (!el._liveNodes) el._liveNodes = new Map();
      if (!el._liveNodes.has(sel)) {
        const node = {
          textContent: "",
          _attrs: new Map(),
          setAttribute(k, v) { this._attrs.set(k, String(v)); },
          getAttribute(k) { return this._attrs.get(k) || null; }
        };
        el._liveNodes.set(sel, [node]);
      }
      return el._liveNodes.get(sel);
    }
  };
  return el;
}

function makeActionEvent(action, val = "", extra = {}) {
  const target = {
    value: extra.value ?? "",
    files: extra.files ?? null,
    getAttribute(k) {
      if (k === "data-action") return action;
      if (k === "data-val") return val;
      return null;
    },
    closest(sel) {
      return sel === "[data-action]" ? target : null;
    }
  };
  return { target };
}

function setupFakeDom({ search = "", storage = createMemoryStorage(), isDesktop = false, clipboard = [] } = {}) {
  const docEl = createFakeElement("html");
  const body = createFakeElement("body");
  const mount = createFakeElement("div");
  mount.id = "csg-onboarding-root";
  const events = [];

  const win = {
    location: { search },
    localStorage: storage,
    navigator: {
      userAgent: isDesktop ? "Mozilla/5.0 Electron/31.0 DarkmatterDesktop" : "Mozilla/5.0 Chrome/130.0",
      clipboard: {
        async writeText(text) {
          clipboard.push(text);
        }
      }
    },
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    dispatchEvent(ev) {
      events.push(ev);
      return true;
    },
    CSGPuterProvider: null
  };

  const doc = {
    documentElement: docEl,
    body,
    getElementById(id) {
      return id === "csg-onboarding-root" ? mount : null;
    },
    createElement: createFakeElement
  };

  globalThis.window = win;
  globalThis.document = doc;
  globalThis.localStorage = storage;
  globalThis.CustomEvent = win.CustomEvent;
  return { win, doc, docEl, body, mount, storage, events, clipboard };
}

const flush = () => new Promise((r) => setTimeout(r, 10));

// 1. Static hygiene checks across all 5 owned files
const ownedFiles = [
  "web/ui/onboarding/onboarding_flow.js",
  "web/ui/onboarding/onboarding_append.css",
  "src/uikit/onboarding/csg_uikit_onboarding.h",
  "src/uikit/onboarding/csg_uikit_onboarding.c",
  "tests/test_onboarding_flow.mjs"
];

for (const rel of ownedFiles) {
  const txt = fs.readFileSync(path.join(ROOT, rel), "utf8");
  for (let i = 0; i < txt.length; i++) {
    assert.ok(txt.charCodeAt(i) <= 0x7f, `Non-ASCII char in ${rel} at offset ${i}`);
  }
  if (rel !== "tests/test_onboarding_flow.mjs") {
    assert.ok(!/antigravity/i.test(txt), `Unexpected "Antigravity" string in ${rel}`);
  }
}

const jsSrc = fs.readFileSync(path.join(ROOT, "web/ui/onboarding/onboarding_flow.js"), "utf8");
const cssSrc = fs.readFileSync(path.join(ROOT, "web/ui/onboarding/onboarding_append.css"), "utf8");

// Gemini palette purity (no muddy #EA4335/#FBBC04/#34A853/#4285F4 inside Gemini renderer)
for (const c of ["#b668a4", "#994b75", "#caaa6f", "#4cbd9f", "#3990f9", "#3884f4"]) {
  assert.ok(jsSrc.includes(c), `Missing real Gemini stop ${c}`);
}
const gemFnMatch = jsSrc.match(/function renderGeminiSvg[\s\S]*?\n\}/);
assert.ok(gemFnMatch, "renderGeminiSvg missing");
for (const bad of ["#EA4335", "#FBBC04", "#34A853", "#4285F4"]) {
  assert.ok(!gemFnMatch[0].toUpperCase().includes(bad), `Muddy Gemini stop ${bad} found`);
}
// Clean AI Studio gradient
assert.ok(jsSrc.includes("#4285f4") && jsSrc.includes("#9b72cb"), "AI Studio gradient stops missing");
// Syringe logo URL & padded card CSS
assert.ok(jsSrc.includes("/brand/svg/darkmatter-logo.svg"), "Must reference darkmatter-logo.svg");
assert.ok(jsSrc.includes("/assets/images/darcy-avatar.png"), "Must reference darcy-avatar.png");
assert.ok(cssSrc.includes("padding: 14px 16px") && cssSrc.includes("width: 40px") && cssSrc.includes("opacity: 0.62"), "CSS card padding / dimming missing");
assert.ok(cssSrc.includes("max-width: 640px") && cssSrc.includes("min-height: 44px"), "Mobile 390x844 responsive rules missing");

// Import module with initial fake DOM
const env1 = setupFakeDom({ search: "" });
const mod = await import("../web/ui/onboarding/onboarding_flow.js");

// 2. ?onboarding=1 trigger even after completed flag
env1.storage.setItem(mod.ONBOARDING_COMPLETED_KEY, "1");
assert.equal(mod.shouldAutoOpenOnboarding(env1.win), false, "Should not auto-open after completion");
env1.win.location.search = "?onboarding=1";
assert.equal(mod.shouldAutoOpenOnboarding(env1.win), true, "Must auto-open with ?onboarding=1");
assert.ok(env1.win.CSGOnboarding && typeof env1.win.CSGOnboarding.open === "function", "window.CSGOnboarding missing");

// 3. Name & avatar live persistence
env1.storage.clear();
const env2 = setupFakeDom({ search: "?onboarding=1" });
let completedPayload = null;
const ctrl = mod.createOnboardingController(env2.mount, {
  isDesktop: false,
  onOnboardingComplete: (info) => { completedPayload = info; }
});
assert.ok(env2.mount.innerHTML.includes("How do you want to use Darkmatter?"));
assert.ok(env2.mount.innerHTML.includes("Darcy Reed"));
assert.ok(env2.mount.innerHTML.includes("/brand/svg/darkmatter-logo.svg"));

env2.mount.dispatch("input", makeActionEvent("profile.name_input", "", { value: "Nova Skye" }));
const savedProfile1 = JSON.parse(env2.storage.getItem("csg.profile.v1"));
assert.equal(savedProfile1.displayName, "Nova Skye");
assert.equal(env2.mount.querySelectorAll("[data-testid='onboarding-greeting-name']")[0].textContent, "Nova Skye");
assert.ok(env2.events.some((e) => e.type === "csg:profile-identity-changed" && e.detail.displayName === "Nova Skye"));

env2.mount.dispatch("click", makeActionEvent("profile.select_avatar", "syringe"));
const savedProfile2 = JSON.parse(env2.storage.getItem("csg.profile.v1"));
assert.equal(savedProfile2.avatarDataUrl, "/brand/svg/darkmatter-logo.svg");
assert.equal(savedProfile2.presetId, "syringe");

// Safe image upload (via FileReader stub)
globalThis.FileReader = class {
  readAsDataURL() {
    this.result = "data:image/png;base64,iVBORw0KGgo=";
    if (this.onload) this.onload();
  }
};
env2.mount.dispatch("change", makeActionEvent("profile.avatar_file", "", {
  files: [{ type: "image/png", size: 128 }]
}));
await flush();
const savedProfile3 = JSON.parse(env2.storage.getItem("csg.profile.v1"));
assert.equal(savedProfile3.avatarDataUrl, "data:image/png;base64,iVBORw0KGgo=");
assert.equal(savedProfile3.presetId, "custom");

// 4. Theme swatch + Festive December toggle persistence
env2.mount.dispatch("click", makeActionEvent("theme.select", "light"));
assert.equal(env2.docEl.getAttribute("data-csg-theme"), "light");
assert.equal(env2.body.getAttribute("data-agy-theme"), "light");
assert.equal(env2.docEl.style.colorScheme, "light");
assert.equal(JSON.parse(env2.storage.getItem("csg.settings.state.v1")).theme, "light");

env2.mount.dispatch("click", makeActionEvent("theme.select", "tmobile-card"));
assert.equal(env2.docEl.getAttribute("data-csg-theme"), "tmobile-card");
assert.equal(env2.docEl.style.getPropertyValue("--background"), "#05000a");
assert.equal(JSON.parse(env2.storage.getItem("csg.settings.state.v1")).wallpaper, "tmobile-velvet");

env2.mount.dispatch("click", makeActionEvent("theme.toggle_festive"));
const festive1 = JSON.parse(env2.storage.getItem("agy.festive.v1"));
assert.equal(festive1.userConfigured, true);
assert.equal(festive1.snow, ctrl.state.festiveEnabled);

// 5. QR Scan event + Sync Chain code / URI linking
env2.mount.dispatch("click", makeActionEvent("sync.scan_qr"));
assert.ok(env2.events.some((e) => e.type === "csg:open-qr-sync" && e.detail.mode === "scan"));

const badSync = mod.parseSyncLinkInput("javascript:alert(1)");
assert.equal(badSync.ok, false);

const words25 = Array.from({ length: 25 }, (_, i) => `word${i}`).join(" ");
env2.mount.dispatch("input", makeActionEvent("sync.input", "", { value: words25 }));
env2.mount.dispatch("click", makeActionEvent("sync.connect"));
const syncSessions = JSON.parse(env2.storage.getItem("csg.sync.sessions.v1"));
assert.equal(syncSessions.length, 1);
assert.equal(syncSessions[0].enrolled, true);
assert.equal(syncSessions[0].zeroNag, true);
assert.equal(syncSessions[0].hasPhrase, true);
assert.equal("token" in syncSessions[0], false, "Must strip token from csg.sync.sessions.v1");
assert.equal("enrolledToken" in syncSessions[0], false, "Must strip enrolledToken from csg.sync.sessions.v1");
assert.equal(env2.storage.getItem("csg.sync.token.v1"), words25, "Must store enrolled token in csg.sync.token.v1");

env2.mount.dispatch("input", makeActionEvent("sync.input", "", { value: "darkmatter://sync?code=tok_abc123&hub=http://127.0.0.1:29415&name=Workbox" }));
env2.mount.dispatch("click", makeActionEvent("sync.connect"));
const syncSessions2 = JSON.parse(env2.storage.getItem("csg.sync.sessions.v1"));
assert.equal(syncSessions2[0].name, "Workbox");
assert.equal(syncSessions2[0].hubUrl, "http://127.0.0.1:29415");
assert.equal("token" in syncSessions2[0], false, "Must strip token from URI session metadata");
assert.equal("enrolledToken" in syncSessions2[0], false, "Must strip enrolledToken from URI session metadata");
assert.equal(env2.storage.getItem("csg.sync.token.v1"), "tok_abc123", "Must update csg.sync.token.v1 from darkmatter://sync URI");

// 6. Puter signIn() wiring
let puterCalls = 0;
env2.win.CSGPuterProvider = {
  async signIn() {
    puterCalls += 1;
    return { ok: true, account: { provider: "puter", username: "darcy-puter" } };
  }
};
assert.ok(env2.mount.innerHTML.includes("Free in browser"));
env2.mount.dispatch("click", makeActionEvent("provider.connect", "puter"));
await flush();
assert.equal(puterCalls, 1, "Must call window.CSGPuterProvider.signIn()");
assert.ok(env2.mount.innerHTML.includes("Signed in: darcy-puter"));

// 7. Web mode dimmed desktop-required cards + Download Darkmatter button
assert.ok(env2.mount.innerHTML.includes('data-testid="onboarding-provider-claude-cli" data-desktop-required="true" data-desktop-locked="true"'));
assert.ok(env2.mount.innerHTML.includes("dm-provider-card--dimmed"));
assert.ok(env2.mount.innerHTML.includes('data-testid="onboarding-download-claude-cli"'));
assert.ok(env2.mount.innerHTML.includes("Download Darkmatter"));
env2.mount.dispatch("click", makeActionEvent("provider.download_desktop", "claude-cli"));
await flush();
assert.equal(env2.clipboard[0], mod.INSTALL_COMMAND);

// 8. Desktop mode unlocks all desktop-required cards at full brightness
const envDesk = setupFakeDom({ search: "", isDesktop: true });
assert.equal(mod.isDesktopRuntime(envDesk.win), true);
mod.createOnboardingController(envDesk.mount, { isDesktop: true });
assert.ok(envDesk.mount.innerHTML.includes('data-testid="onboarding-provider-claude-cli" data-desktop-required="true" data-desktop-locked="false"'));
assert.ok(!envDesk.mount.innerHTML.includes("dm-provider-card--dimmed"));
assert.ok(!envDesk.mount.innerHTML.includes('data-testid="onboarding-download-claude-cli"'));
assert.ok(envDesk.mount.innerHTML.includes("Desktop ready"));

// 9. API key save (with zero secret in event detail)
globalThis.window = env2.win;
globalThis.document = env2.doc;
globalThis.localStorage = env2.storage;
env2.mount.dispatch("click", makeActionEvent("apikey.toggle"));
env2.mount.dispatch("change", makeActionEvent("apikey.provider", "", { value: "openrouter" }));
env2.mount.dispatch("input", makeActionEvent("apikey.input", "", { value: "sk-or-test-key-000" }));
env2.mount.dispatch("click", makeActionEvent("apikey.save"));
const savedKeys = JSON.parse(env2.storage.getItem("csg.apikeys.v1"));
assert.equal(savedKeys.openrouter.apiKey, "sk-or-test-key-000");
const keyEvt = env2.events.find((e) => e.type === "csg:apikeys-changed");
assert.ok(keyEvt && keyEvt.detail.provider === "openrouter" && !("apiKey" in keyEvt.detail));

// 10. Calm Guest skip
env2.mount.dispatch("click", makeActionEvent("onboarding.guest"));
assert.equal(JSON.parse(env2.storage.getItem("csg.profile.v1")).guest, true);
assert.equal(env2.storage.getItem(mod.ONBOARDING_COMPLETED_KEY), "1");
assert.equal(completedPayload.guest, true);

// 11. C11 capability constants check
const cHdr = fs.readFileSync(path.join(ROOT, "src/uikit/onboarding/csg_uikit_onboarding.h"), "utf8");
for (const cap of [
  "CSG_ONB_CAP_PUTER",
  "CSG_ONB_CAP_WEB_OAUTH",
  "CSG_ONB_CAP_DESKTOP_REQUIRED",
  "CSG_ONB_CAP_API_KEY",
  "CSG_ONB_CAP_GUEST",
  "CSG_ONB_CAP_QR_SCAN"
]) {
  assert.ok(cHdr.includes(cap), `Missing C11 cap flag ${cap}`);
}

console.log("[PASS] test_onboarding_flow.mjs: trigger+profile+avatar+theme+festive+qrSync+puter+desktopGate+apiKey+guest+c11Caps+hygiene=ok");
