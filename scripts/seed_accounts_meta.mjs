#!/usr/bin/env node
// seed_accounts_meta.mjs
// Discovers strictly non-secret account metadata from local provider files
// and optionally writes $HOME/.config/darkmatter/accounts.json (mode 0600).
// Never reads into output, copies, logs, or stores any token, cookie, or key.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const HOME = process.env.HOME || os.homedir();
const DEFAULT_OUT = path.join(HOME, ".config", "darkmatter", "accounts.json");
const AGENTIC_PATCHES_DIR = path.join(HOME, ".config", "agentic-patches");
const GEMINI_ACCOUNTS_PATH = path.join(HOME, ".gemini", "google_accounts.json");

function parseArgs(argv) {
  const opts = {
    write: false,
    out: DEFAULT_OUT,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") {
      opts.write = false;
    } else if (a === "--write") {
      opts.write = true;
    } else if (a === "--out" && i + 1 < argv.length) {
      opts.out = path.resolve(argv[++i]);
    } else if (a === "--help" || a === "-h") {
      console.log(
        "Usage: seed_accounts_meta.mjs [--dry-run | --write] [--out <path>]"
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return opts;
}

function asNonEmptyString(v) {
  if (typeof v !== "string") return "";
  const s = v.trim();
  return s;
}

function projectAgenticAccount(raw, provider) {
  if (!raw || typeof raw !== "object") return null;
  const id = asNonEmptyString(raw.id);
  const email = asNonEmptyString(raw.email);
  if (!id || !email) return null;

  const displayName =
    asNonEmptyString(raw.displayName) ||
    asNonEmptyString(raw.name) ||
    asNonEmptyString(raw.userName) ||
    asNonEmptyString(raw.login) ||
    asNonEmptyString(raw.label) ||
    email;

  const label = asNonEmptyString(raw.label);
  const planTier =
    asNonEmptyString(raw.planTier) ||
    asNonEmptyString(raw.planType) ||
    asNonEmptyString(raw.plan) ||
    asNonEmptyString(raw.subscriptionType);

  let state = "active";
  if (typeof raw.cooldownUntilMs === "number" && raw.cooldownUntilMs > Date.now()) {
    state = "cooldown";
  }

  const entry = {
    id: `${provider}:${id}`,
    email,
    displayName,
    provider,
    role: "rotation",
    state,
  };
  if (label) entry.label = label;
  if (planTier) entry.planTier = planTier;
  return entry;
}

function loadAgenticPatchesAccounts(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;

  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith("-accounts.json"))
    .sort();

  for (const file of files) {
    const provider = file.replace(/-accounts\.json$/, "");
    const fullPath = path.join(dir, file);
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(fullPath, "utf8"));
    } catch {
      continue;
    }
    const list = Array.isArray(parsed?.accounts) ? parsed.accounts : [];
    const activeId = asNonEmptyString(parsed?.activeId);
    for (const raw of list) {
      const projected = projectAgenticAccount(raw, provider);
      if (!projected) continue;
      if (activeId && asNonEmptyString(raw.id) === activeId) {
        projected.role = "primary";
      }
      results.push(projected);
    }
  }
  return results;
}

function loadGeminiAccounts(filePath) {
  const results = [];
  if (!fs.existsSync(filePath)) return results;

  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return results;
  }

  const seen = new Set();
  const pushEmail = (emailRaw, isPrimary) => {
    const email = asNonEmptyString(emailRaw);
    if (!email || seen.has(email)) return;
    seen.add(email);
    results.push({
      id: `google:${email}`,
      email,
      displayName: email,
      provider: "google",
      role: isPrimary ? "primary" : "rotation",
      state: "active",
    });
  };

  if (parsed && typeof parsed === "object") {
    if (typeof parsed.active === "string") {
      pushEmail(parsed.active, true);
    }
    if (Array.isArray(parsed.old)) {
      for (const item of parsed.old) {
        pushEmail(item, false);
      }
    }
    if (Array.isArray(parsed.accounts)) {
      for (const raw of parsed.accounts) {
        const projected = projectAgenticAccount(raw, "google");
        if (projected && !seen.has(projected.email)) {
          seen.add(projected.email);
          results.push(projected);
        }
      }
    }
  }
  return results;
}

function dedupeAccounts(entries) {
  const seenIds = new Set();
  const out = [];
  for (const entry of entries) {
    if (seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    out.push(entry);
  }
  return out;
}

function buildPayload(accounts) {
  const primaryIndex = accounts.findIndex((a) => a.role === "primary");
  return {
    primaryIndex: primaryIndex >= 0 ? primaryIndex : accounts.length > 0 ? 0 : -1,
    quotaFloorPct: 5.0,
    accounts,
  };
}

function writeMode0600(outPath, jsonText) {
  const dir = path.dirname(outPath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmpPath = `${outPath}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, jsonText, { encoding: "utf8", mode: 0o600 });
  fs.chmodSync(tmpPath, 0o600);
  fs.renameSync(tmpPath, outPath);
  fs.chmodSync(outPath, 0o600);
}

function main() {
  const opts = parseArgs(process.argv);
  const discovered = dedupeAccounts([
    ...loadAgenticPatchesAccounts(AGENTIC_PATCHES_DIR),
    ...loadGeminiAccounts(GEMINI_ACCOUNTS_PATH),
  ]);

  const byProvider = {};
  for (const acct of discovered) {
    byProvider[acct.provider] = (byProvider[acct.provider] || 0) + 1;
  }

  const payload = buildPayload(discovered);
  const summary = {
    mode: opts.write ? "write" : "dry-run",
    target: opts.out,
    count: discovered.length,
    primaryIndex: payload.primaryIndex,
    providers: byProvider,
    fields: ["id", "email", "displayName", "provider", "role", "state", "planTier"],
  };

  if (opts.write) {
    writeMode0600(opts.out, `${JSON.stringify(payload, null, 2)}\n`);
    summary.wroteMode = "0600";
  }

  console.log(JSON.stringify(summary));
}

main();
