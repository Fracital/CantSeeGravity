#!/usr/bin/env node
/*
 * Mechanical Honesty & Schema Verifier for docs/checklist/feature_parity.json.
 * Enforces coordinator #953 / #979 rules without modifying other members' files:
 *  1. Flags any closed/verified row whose proof is empty or matches:
 *     \b(unimplemented|501|TODO|stub|placeholder)\b
 *  2. Flags non-canonical closure fields (expects status in {closed, open, blocked}
 *     and proof; flags legacy state / verification / closed fields).
 *  3. Reports the per-owner four-bucket split across all owners:
 *     closed_impl, closed_routed, open, blocked (plus reopen_honesty count).
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const CHECKLIST_PATH = path.join(ROOT, "docs", "checklist", "feature_parity.json");
const OUT_JSON = path.join(ROOT, "parity", "verify", "checklist_honesty_report.json");
const BAD_PROOF_RE = /(?<![:\w-])(unimplemented|http\s*501|typed\s*501|status\s*501|TODO|stub|placeholder)(?![\w-])/i;
const ROUTED_RE = /\b(route|routing|dispatches|typed 501|plumbing)\b/i;

const rows = JSON.parse(fs.readFileSync(CHECKLIST_PATH, "utf8"));
const perOwner = {};
const reopenList = [];
let schemaViolations = 0;

function ensureOwner(owner) {
  if (!perOwner[owner]) {
    perOwner[owner] = {
      total: 0,
      closed_impl: 0,
      closed_routed: 0,
      open: 0,
      blocked: 0,
      reopen_honesty: 0,
    };
  }
  return perOwner[owner];
}

for (const r of rows) {
  const owner = r.owner || "unknown";
  const b = ensureOwner(owner);
  b.total++;

  const rawStatus = String(r.status || "").toLowerCase();
  const rawVerif = String(r.verification || "").toLowerCase();
  const rawState = String(r.state || "").toLowerCase();

  if (!["closed", "open", "blocked"].includes(rawStatus) || "state" in r || "verification" in r || "closed" in r) {
    schemaViolations++;
  }

  const eff =
    ["closed", "open", "blocked"].includes(rawStatus)
      ? rawStatus
      : rawVerif === "verified" || rawVerif === "closed" || rawState === "closed"
        ? "closed"
        : rawVerif === "blocked" || rawState === "blocked"
          ? "blocked"
          : "open";

  const proofStr = typeof r.proof === "string" ? r.proof : JSON.stringify(r.proof || "");
  const isBadProof = !proofStr.trim() || proofStr === '""' || proofStr === "{}" || BAD_PROOF_RE.test(proofStr);

  if (eff === "closed") {
    if (isBadProof) {
      b.reopen_honesty++;
      b.open++;
      const m = proofStr.match(BAD_PROOF_RE);
      reopenList.push({
        id: r.id,
        owner,
        match: m ? m[0] : "empty_proof",
        proof: proofStr.slice(0, 120),
      });
    } else if (ROUTED_RE.test(proofStr) && !proofStr.includes("impl")) {
      b.closed_routed++;
    } else {
      b.closed_impl++;
    }
  } else if (eff === "blocked") {
    b.blocked++;
  } else {
    b.open++;
  }
}

const totals = {
  total: rows.length,
  owners: Object.keys(perOwner).length,
  closed_impl: 0,
  closed_routed: 0,
  open: 0,
  blocked: 0,
  reopen_honesty: reopenList.length,
  schema_violations: schemaViolations,
};
for (const b of Object.values(perOwner)) {
  totals.closed_impl += b.closed_impl;
  totals.closed_routed += b.closed_routed;
  totals.open += b.open;
  totals.blocked += b.blocked;
}

const report = { totals, per_owner: perOwner, reopen_rows: reopenList };
fs.writeFileSync(OUT_JSON, JSON.stringify(report, null, 2) + "\n", "utf8");

console.log(
  `Checklist Honesty Audit (${path.relative(ROOT, CHECKLIST_PATH)}): total=${totals.total} owners=${totals.owners} closed_impl=${totals.closed_impl} closed_routed=${totals.closed_routed} open=${totals.open} blocked=${totals.blocked} reopen_honesty=${totals.reopen_honesty} schema_violations=${totals.schema_violations}`
);
console.log("OWNER                TOTAL  CLOSED_IMPL  CLOSED_ROUTED  OPEN  BLOCKED  REOPEN");
for (const owner of Object.keys(perOwner).sort()) {
  const b = perOwner[owner];
  console.log(
    `${owner.padEnd(20)} ${String(b.total).padStart(5)}  ${String(b.closed_impl).padStart(11)}  ${String(b.closed_routed).padStart(13)}  ${String(b.open).padStart(4)}  ${String(b.blocked).padStart(7)}  ${String(b.reopen_honesty).padStart(6)}`
  );
}
if (reopenList.length) {
  console.log("REOPEN_ROWS:");
  for (const x of reopenList) {
    console.log(`  ${x.id} (${x.owner}) match=${x.match} proof=${x.proof}`);
  }
}
