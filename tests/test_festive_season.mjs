import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  CSG_DEFAULT_APPEARANCE,
  isFestiveSeason,
  resolveDefaultFestiveState,
  resolveFestivePrefs,
} from "../web/ui/settings/theme_presets.js";
import { normalizeSettingsDialogState } from "../web/astro/src/components/settings_dialog.mjs";

const require = createRequire(import.meta.url);
const holidaySnow = require("../web/ui/motion/holiday_snow.js");

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    raw() {
      return Object.fromEntries(map.entries());
    },
  };
}

function withMockClockAndStorage(isoDate, storage, fn) {
  const RealDate = globalThis.Date;
  const fixedMs = new RealDate(isoDate).getTime();
  class MockDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(fixedMs);
      else super(...args);
    }
    static now() {
      return fixedMs;
    }
  }
  const prevDesc = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  globalThis.Date = MockDate;
  if (storage === undefined) {
    delete globalThis.localStorage;
  } else {
    Object.defineProperty(globalThis, "localStorage", {
      value: storage,
      configurable: true,
      writable: true,
    });
  }
  try {
    return fn();
  } finally {
    globalThis.Date = RealDate;
    if (prevDesc) {
      Object.defineProperty(globalThis, "localStorage", prevDesc);
    } else {
      delete globalThis.localStorage;
    }
  }
}

const DEC_2026 = new Date("2026-12-15T12:00:00Z");
const JAN_2027 = new Date("2027-01-15T12:00:00Z");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

test("default theme is tmobile-card with tmobile-velvet wallpaper", () => {
  assert.equal(CSG_DEFAULT_APPEARANCE.theme, "tmobile-card");
  assert.equal(CSG_DEFAULT_APPEARANCE.wallpaper, "tmobile-velvet");
  assert.equal(CSG_DEFAULT_APPEARANCE.accent, "#d6006c");
  assert.equal(CSG_DEFAULT_APPEARANCE.bg, "#05000a");
  assert.equal(CSG_DEFAULT_APPEARANCE.fg, "#ececef");
  assert.equal(CSG_DEFAULT_APPEARANCE.ribbon, "#7a003f");
});

test("Dec 2026 defaults festive effects ON with userConfigured false", () => {
  assert.equal(isFestiveSeason(DEC_2026), true);
  assert.deepEqual(resolveDefaultFestiveState(DEC_2026), {
    snow: true,
    frost: true,
    christmasHat: true,
  });
  assert.deepEqual(resolveFestivePrefs(makeStorage(), DEC_2026), {
    snow: true,
    frost: true,
    christmasHat: true,
    userConfigured: false,
  });
});

test("Jan 2027 defaults festive effects OFF with userConfigured false", () => {
  assert.equal(isFestiveSeason(JAN_2027), false);
  for (let month = 0; month < 11; month++) {
    assert.equal(isFestiveSeason(new Date(2027, month, 15, 12, 0, 0)), false);
  }
  assert.equal(isFestiveSeason(new Date(2027, 11, 15, 12, 0, 0)), true);
  assert.deepEqual(resolveDefaultFestiveState(JAN_2027), {
    snow: false,
    frost: false,
    christmasHat: false,
  });
  assert.deepEqual(resolveFestivePrefs(makeStorage(), JAN_2027), {
    snow: false,
    frost: false,
    christmasHat: false,
    userConfigured: false,
  });
});

test("legacy unconfigured all-true object auto-OFF in Jan 2027", () => {
  const storage = makeStorage({
    "agy.festive.v1": JSON.stringify({
      snow: true,
      frost: true,
      christmasHat: true,
    }),
  });
  assert.deepEqual(resolveFestivePrefs(storage, JAN_2027), {
    snow: false,
    frost: false,
    christmasHat: false,
    userConfigured: false,
  });
  assert.deepEqual(resolveFestivePrefs(storage, DEC_2026), {
    snow: true,
    frost: true,
    christmasHat: true,
    userConfigured: false,
  });
});

test("userConfigured true all-true stays ON in Jan 2027", () => {
  const storage = makeStorage({
    "agy.festive.v1": JSON.stringify({
      snow: true,
      frost: true,
      christmasHat: true,
      userConfigured: true,
    }),
  });
  assert.deepEqual(resolveFestivePrefs(storage, JAN_2027), {
    snow: true,
    frost: true,
    christmasHat: true,
    userConfigured: true,
  });
});

test("userConfigured true disabled stays OFF in Dec 2026", () => {
  const storage = makeStorage({
    "agy.festive.v1": JSON.stringify({
      snow: false,
      frost: false,
      christmasHat: false,
      userConfigured: true,
    }),
  });
  assert.deepEqual(resolveFestivePrefs(storage, DEC_2026), {
    snow: false,
    frost: false,
    christmasHat: false,
    userConfigured: true,
  });

  const legacyPartialOff = makeStorage({
    "agy.festive.v1": JSON.stringify({
      snow: true,
      frost: false,
      christmasHat: true,
    }),
  });
  assert.deepEqual(resolveFestivePrefs(legacyPartialOff, DEC_2026), {
    snow: true,
    frost: false,
    christmasHat: true,
    userConfigured: true,
  });
});

test("holiday_snow and settings_dialog respect seasonal defaults and user overrides", () => {
  withMockClockAndStorage("2026-12-15T12:00:00Z", makeStorage(), () => {
    assert.equal(holidaySnow.isSnowDismissed(), false);
    assert.equal(normalizeSettingsDialogState({}).seasonalTouches, true);
    assert.equal(normalizeSettingsDialogState({ seasonalTouches: false }).seasonalTouches, false);
  });

  const janStorage = makeStorage();
  withMockClockAndStorage("2027-01-15T12:00:00Z", janStorage, () => {
    assert.equal(holidaySnow.isSnowDismissed(), true);
    assert.equal(normalizeSettingsDialogState({}).seasonalTouches, false);
    assert.equal(normalizeSettingsDialogState({ seasonalTouches: true }).seasonalTouches, true);

    janStorage.setItem("agy.festive.v1", JSON.stringify({ snow: true, frost: true, christmasHat: true }));
    assert.equal(holidaySnow.isSnowDismissed(), true);

    janStorage.setItem("agy.festive.v1", JSON.stringify({ snow: true, frost: true, christmasHat: true, userConfigured: true }));
    assert.equal(holidaySnow.isSnowDismissed(), false);

    holidaySnow.setSnowDismissed(true);
    assert.equal(holidaySnow.isSnowDismissed(), true);
    assert.deepEqual(JSON.parse(janStorage.getItem("agy.festive.v1")), {
      snow: false,
      frost: false,
      christmasHat: true,
      userConfigured: true,
    });

    holidaySnow.setSnowDismissed(false);
    assert.equal(holidaySnow.isSnowDismissed(), false);
    assert.deepEqual(JSON.parse(janStorage.getItem("agy.festive.v1")), {
      snow: true,
      frost: true,
      christmasHat: true,
      userConfigured: true,
    });
  });

  const decDismissed = makeStorage({ "csg_snow_dismissed": "1" });
  withMockClockAndStorage("2026-12-15T12:00:00Z", decDismissed, () => {
    assert.equal(holidaySnow.isSnowDismissed(), true);
  });
});

console.log(`ALL ${passed} FESTIVE SEASON TESTS PASSED`);
