import assert from "node:assert/strict";
import {
  KNOWN_MODS,
  DEFAULT_MODS,
  MOD_DEFINITIONS,
  ASAR_HOOK_SITES,
  SEASONAL_ANCHORS,
  KALI_SURFACES,
  SURFACE_TOKENS,
  SURFACE_EVENTS,
  getPatchesGate,
  isPatchesDisabled,
  resetPatchesGateForTests,
  stripPersonaCustomModels,
  createStockAuthRestorer,
  applyLanguageServerGoEnv,
  buildOnboardingSuppressionPatch,
  isPatchableHubUrl,
  extractSafeHubPath,
  sanitizeModsObject,
  isSeasonalDateActive,
  isSeasonalFeatureActive,
  decodeSeasonalTouchesEnabled,
  validateKaliScope
} from "./mods_port.js";

// 1. 15 KNOWN_MODS exact order and defaults (14 true, modelFallback false)
assert.equal(KNOWN_MODS.length, 15);
assert.equal(MOD_DEFINITIONS.length, 15);
assert.equal(KNOWN_MODS[0], "accountSwitcher");
assert.equal(KNOWN_MODS[11], "modelFallback");
assert.equal(KNOWN_MODS[14], "voiceAgent");
assert.equal(DEFAULT_MODS.accountSwitcher, true);
assert.equal(DEFAULT_MODS.modelFallback, false);
assert.equal(DEFAULT_MODS.voiceAgent, true);

// 2. 12 ASAR hook sites
assert.equal(ASAR_HOOK_SITES.length, 12);
assert.equal(ASAR_HOOK_SITES[0].line, 434);
assert.equal(ASAR_HOOK_SITES[3].line, 253);
assert.equal(ASAR_HOOK_SITES[5].line, 1386);

// 3. getPatchesGate exact semantics
resetPatchesGateForTests();
assert.deepEqual(getPatchesGate({ envFlag: "1" }), { disabled: true, reason: "AGY_PATCHES_DISABLED=1" });
// Cached until reset
assert.equal(isPatchesDisabled({ envFlag: "0" }), true);
resetPatchesGateForTests();
assert.deepEqual(getPatchesGate({ envFlag: "0", config: { patchesEnabled: false } }), { disabled: false, reason: "" });
resetPatchesGateForTests();
assert.deepEqual(getPatchesGate({ config: { patchesEnabled: false } }), { disabled: true, reason: "patchesEnabled is false" });
resetPatchesGateForTests();
const allOff = Object.fromEntries(KNOWN_MODS.map((k) => [k, false]));
assert.deepEqual(getPatchesGate({ config: { mods: allOff } }), { disabled: true, reason: "all mods are off" });
resetPatchesGateForTests();
assert.deepEqual(getPatchesGate({ config: { mods: { ...allOff, voiceAgent: true } } }), { disabled: false, reason: "" });

// 4. stripPersonaCustomModels exact semantics
const pbPersona = 'version: 1\ncustom_models_config: {\n  models: { id: "persona:darcy" note: "escaped \\"brace }\\"" }\n}\ntheme: "dark"\n';
assert.equal(stripPersonaCustomModels(pbPersona), 'version: 1\ntheme: "dark"\n');
assert.equal(stripPersonaCustomModels('custom_models_config: { id: "gemini-pro" }\n'), null);
assert.equal(stripPersonaCustomModels('custom_models_config: { id: "minimax" '), null);

// 5. restoreStockAuthOnce idempotency
const restorer = createStockAuthRestorer();
let tokenCalls = 0;
const r1 = restorer.restoreStockAuthOnce({ pbtxt: pbPersona, restoreSessionToken: () => { tokenCalls += 1; return true; } });
assert.equal(r1.executed, true);
assert.equal(r1.scrubbed, true);
assert.equal(r1.tokenRestored, true);
assert.equal(tokenCalls, 1);
const r2 = restorer.restoreStockAuthOnce({ pbtxt: pbPersona, restoreSessionToken: () => { tokenCalls += 1; return true; } });
assert.equal(r2.executed, false);
assert.equal(tokenCalls, 1);

// 6. applyLanguageServerGoEnv
const env1 = applyLanguageServerGoEnv({}, {});
assert.equal(env1.GOMEMLIMIT, "12GiB");
assert.equal(env1.GOGC, "50");
const env2 = applyLanguageServerGoEnv({}, { GOMEMLIMIT: "8GiB", GOGC: "80" });
assert.equal(env2.GOMEMLIMIT, "8GiB");
assert.equal(env2.GOGC, "80");

// 7. buildOnboardingSuppressionPatch
const patch = buildOnboardingSuppressionPatch("darcy@example.com", { "agy.onboarding.lastLoginIsGcpTos": "true" });
assert.equal(patch["agy.onboarding.welcomeModalSeen"], "true");
assert.equal(patch["agy.onboarding.lastLoginIsGcpTos"], "true");
assert.equal(patch.runInBackground, "true");
assert.equal(patch["agy.onboarding.lastLoginUsername"], "darcy@example.com");

// 8. extractSafeHubPath & isPatchableHubUrl
assert.equal(extractSafeHubPath("http://127.0.0.1:4123/chat/abc?tab=1#top"), "/chat/abc?tab=1");
assert.equal(extractSafeHubPath("http://127.0.0.1:4123/onboarding/step1"), null);
assert.equal(extractSafeHubPath("https://example.com/chat"), null);
assert.equal(isPatchableHubUrl("http://127.0.0.1:4123/"), true);
assert.equal(isPatchableHubUrl("about:blank"), false);

// 9. sanitizeModsObject
const sanitized = sanitizeModsObject({ modelFallback: true, unknownKey: true });
assert.equal(sanitized.modelFallback, true);
assert.equal(sanitized.accountSwitcher, true);
assert.equal("unknownKey" in sanitized, false);

// 10. Seasonal date window, 14 anchors, and 4 Kali (OURS) surfaces
assert.equal(isSeasonalDateActive(new Date(2026, 11, 25)), true);
assert.equal(isSeasonalDateActive(new Date(2027, 0, 1)), true);
assert.equal(isSeasonalDateActive(new Date(2027, 0, 2)), false);
assert.equal(isSeasonalFeatureActive({ featureEnabled: true, ignoreDate: true, now: new Date(2025, 5, 10) }), true);
assert.equal(decodeSeasonalTouchesEnabled(undefined), true);
assert.equal(decodeSeasonalTouchesEnabled("false"), false);
assert.equal(SEASONAL_ANCHORS.length, 14);
assert.equal(KALI_SURFACES.length, 4);
for (const k of KALI_SURFACES) {
  assert.equal(k.isStock, false);
  assert.equal(k.originTag, "OURS (DESIGN)");
}
assert.equal(validateKaliScope("api.staging.local", "staging.local"), true);
assert.equal(validateKaliScope("evil.com", "staging.local"), false);
assert.equal(Object.keys(SURFACE_TOKENS).length, 10);
assert.equal(Object.keys(SURFACE_EVENTS).length, 12);

console.log(
  `PASS test_mods_port_js mods=${KNOWN_MODS.length} hooks=${ASAR_HOOK_SITES.length} seasonal=${SEASONAL_ANCHORS.length} kali=${KALI_SURFACES.length} tokens=${Object.keys(SURFACE_TOKENS).length} events=${Object.keys(SURFACE_EVENTS).length}`
);
