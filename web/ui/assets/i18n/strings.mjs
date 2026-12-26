/*
 * Single-source-of-truth i18n string lookup backed verbatim by
 * web/ui/assets/i18n/en.json (7,577 captured Chrome i18n entries from
 * parity/assets/fetched/i18n/en.json, sha256 1526c5bae6c99a96...).
 *
 * Pure Node.js standard library; zero npm/npx dependencies.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EN_JSON_PATH = path.join(__dirname, "en.json");
const RAW_TABLE = JSON.parse(fs.readFileSync(EN_JSON_PATH, "utf8"));

export const MESSAGE_COUNT = Object.keys(RAW_TABLE).length;

/* Named key index for core menu, submenu, tooltip, empty-state, error, and chat strings. */
export const I18N_KEYS = Object.freeze({
  WELCOME_BACK_NAMED: "2438941963566848969",
  WELCOME_BACK_ANON: "1586086206994559217",
  NEW_CONVERSATION: "163189672814572436",
  ARCHIVE_CONVERSATION: "4831124405810284070",
  ADD_CONTEXT: "8355091243860433758",
  LOCAL_PERMISSIONS: "2250290252752688729",
  THINKING_FOR: "5961430860466365337",
  THOUGHT_FOR: "184321626656491481",
  NO_CONVERSATIONS_YET: "1491031969268535381",
  NO_CONVERSATIONS_FOUND: "1206085012826704339",
  SOMETHING_WENT_WRONG: "1911056242038546145",
  ARCHIVE: "1013795757610258983",
  CHECKING: "1012085232131335022",
  COLLAPSE_QUEUED: "10128459085776862"
});

export function hasMessage(key) {
  return Object.prototype.hasOwnProperty.call(RAW_TABLE, String(key));
}

export function getRawMessage(key) {
  const entry = RAW_TABLE[String(key)];
  return entry && typeof entry.message === "string" ? entry.message : "";
}

/*
 * Chrome i18n $PLACEHOLDER$ interpolation.
 * Accepts a named map ({ FIRST_NAME: "User" }), positional array (["User"]), or single string ("User").
 * Falls back to empty string for missing keys (matching chrome.i18n.getMessage).
 */
export function getMessage(key, substitutions = null) {
  const entry = RAW_TABLE[String(key)];
  if (!entry || typeof entry.message !== "string") {
    return "";
  }
  let msg = entry.message;
  if (substitutions === null || substitutions === undefined) {
    return msg;
  }
  const subs = typeof substitutions === "string" ? [substitutions] : substitutions;
  if (Array.isArray(subs)) {
    const ph = entry.placeholders || {};
    for (const [name, spec] of Object.entries(ph)) {
      const m = String((spec && spec.content) || "").match(/^\$(\d+)$/);
      if (m) {
        const idx = Number(m[1]) - 1;
        if (idx >= 0 && idx < subs.length) {
          msg = msg.replace(new RegExp(`\\$${name}\\$`, "gi"), String(subs[idx]));
        }
      }
    }
    return msg;
  }
  if (typeof subs === "object") {
    for (const [name, val] of Object.entries(subs)) {
      msg = msg.replace(new RegExp(`\\$${name}\\$`, "gi"), String(val));
    }
  }
  return msg;
}
