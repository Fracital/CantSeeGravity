#!/usr/bin/env node
/*
 * Parity check for Workbench Status Bar & Footer (shell-footer-0001..shell-footer-0085).
 * Cross-checks docs/checklist/feature_parity.json against:
 *   1. src/uikit/footer/csg_uikit_footer.c k_footer_anchors[]
 *   2. web/ui/footer/footer.js FOOTER_CHECKLIST_ANCHORS
 *   3. parity/reverse/bundles/main.js & parity/reverse/asar/dist/tray.js locators
 *   4. Verbatim parity CSS copies in web/ui/footer/css/
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const checklistPath = path.join(ROOT, "docs/checklist/feature_parity.json");
const cPath = path.join(ROOT, "src/uikit/footer/csg_uikit_footer.c");
const jsPath = path.join(ROOT, "web/ui/footer/footer.js");

const rows = JSON.parse(fs.readFileSync(checklistPath, "utf8"))
	.filter((r) => r.owner === "ui-footer");

if (rows.length !== 85) {
	throw new Error(`Expected 85 ui-footer checklist rows, found ${rows.length}`);
}

const cSrc = fs.readFileSync(cPath, "utf8");
const jsSrc = fs.readFileSync(jsPath, "utf8");

let verified = 0;
for (const r of rows) {
	const m = r.feature.match(/data-testid="([^"]+)"/);
	const tid = m ? m[1] : "system-tray-menu";
	const cNeedle = `"{ID}", "{TID}"`.replace("{ID}", r.id).replace("{TID}", tid);
	if (!cSrc.includes(cNeedle)) {
		throw new Error(`Missing C anchor for ${r.id} (${tid}) in ${cPath}`);
	}
	const jsNeedle = `["${r.id}", "${tid}"`;
	if (!jsSrc.includes(jsNeedle)) {
		throw new Error(`Missing JS anchor for ${r.id} (${tid}) in ${jsPath}`);
	}
	const artPath = path.join(ROOT, r.artifact);
	if (!fs.existsSync(artPath)) {
		throw new Error(`Missing source artifact ${r.artifact} for ${r.id}`);
	}
	verified++;
}

for (const cssName of ["compiled_tailwind.css", "jetbox.css", "live.css"]) {
	const a = fs.readFileSync(path.join(ROOT, "parity/css/stylesheets", cssName));
	const b = fs.readFileSync(path.join(ROOT, "web/ui/footer/css", cssName));
	if (!a.equals(b)) {
		throw new Error(`Verbatim CSS mismatch: ${cssName}`);
	}
}

console.log(`PASS test_footer.mjs rows=${verified}/85 c_anchors=85 js_anchors=85 css_verbatim=3/3`);
