#!/usr/bin/env node
/*
 * Verification suite for Darkmatter brand purge, Estrogen syringe logo,
 * real Antigravity Gemini logo palette, calm signed-out footer,
 * unified Downloads dropdown, and canonical verbatim icon registry.
 * Pure Node.js standard library (zero npm/npx).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AISTUDIO_LOGO_SVG,
  GEMINI_LOGO_SVG,
  PROFILE_CHEVRON_SVG,
  VERBATIM_ICONS,
  renderVerbatimIconSvg
} from "../web/ui/icons/verbatim_icons.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(ROOT, rel));

// 1. Darkmatter Estrogen syringe logo and icon files exist; stale antigravity-*.png are gone
assert.ok(exists("web/ui/brand/svg/darkmatter-logo.svg"), "Missing darkmatter-logo.svg");
const dmLogo = read("web/ui/brand/svg/darkmatter-logo.svg");
assert.ok(dmLogo.includes('viewBox="0 0 400 400"'), "darkmatter-logo.svg must have 400x400 viewBox");
assert.ok(dmLogo.includes("liqG") && dmLogo.includes("brClip"), "darkmatter-logo.svg must be the syringe vector");

for (const f of fs.readdirSync(path.join(ROOT, "web/ui/brand/icons"))) {
  assert.ok(!/^antigravity-.*\.png$/.test(f), `Stale icon still present: ${f}`);
}
for (const size of ["32x32", "48x48", "128x128", "192x192", "256x256", "512x512", "maskable-512x512"]) {
  assert.ok(exists(`web/ui/brand/icons/darkmatter-${size}.png`), `Missing darkmatter-${size}.png`);
}

// 2. icon-72.svg, svg_icons.json idx 72, and sprite*.svg symbol csg-icon-72 use syringe vector
const icon72 = read("web/ui/assets/icons/svg/icon-72.svg");
assert.ok(icon72.includes("liqG") && !icon72.includes("M144.248"), "icon-72.svg must use syringe logo");
const svgJson = JSON.parse(read("web/ui/assets/icons/svg_icons.json"));
const idx72 = svgJson.svgs.find((s) => s.idx === 72);
assert.ok(idx72 && idx72.outerHTML.includes("liqG") && !idx72.outerHTML.includes("M144.248"), "svg_icons.json idx 72 must use syringe logo");
const mainSprite = read("web/ui/assets/sprite.svg");
assert.ok(mainSprite.includes('id="csg-icon-72" viewBox="0 0 400 400"') && !mainSprite.includes("M144.248"), "sprite.svg csg-icon-72 must use syringe logo");

// 3. Canonical verbatim icon registry completeness & exact live_rip paths
assert.ok(Object.keys(VERBATIM_ICONS).length >= 50, "Expected at least 50 verbatim icons");
assert.ok(VERBATIM_ICONS.computer.path.startsWith("M85.39-150.77"), "computer must use live_rip M85.39 path with stand");
assert.ok(VERBATIM_ICONS.shield_auto.path.startsWith("M480-100.77"), "shield_auto must be verbatim weight-300");
assert.ok(VERBATIM_ICONS.shield_lock.path.startsWith("M252.31-100"), "shield_lock must be verbatim from 10_execution_mode_menu.json");
assert.ok(VERBATIM_ICONS.send.path.startsWith("M665.08-450H180"), "send must be verbatim arrow_forward");
assert.ok(VERBATIM_ICONS.check.path.startsWith("M382-339.38"), "check must be verbatim");
assert.ok(VERBATIM_ICONS.folder.path.startsWith("M172.31-180"), "folder must be verbatim");
assert.ok(renderVerbatimIconSvg("computer", { size: 14 }).includes("M85.39-150.77"));
assert.ok(PROFILE_CHEVRON_SVG.includes('points="6 9 12 15 18 9"'));

// 4. Real Antigravity Gemini logo palette + clean AI Studio gradient
for (const c of ["#b668a4", "#994b75", "#caaa6f", "#c8af6c", "#4cbd9f", "#3eaf91", "#3884f4", "#3990f9"]) {
  assert.ok(GEMINI_LOGO_SVG.includes(c), `GEMINI_LOGO_SVG missing sampled real color ${c}`);
}
for (const bad of ["#EA4335", "#FBBC04", "#34A853", "#4285F4"]) {
  assert.ok(!GEMINI_LOGO_SVG.includes(bad), `GEMINI_LOGO_SVG still contains muddy color ${bad}`);
}
assert.ok(AISTUDIO_LOGO_SVG.includes("#4285f4") && AISTUDIO_LOGO_SVG.includes("#9b72cb"), "AI Studio must use clean #4285f4 -> #9b72cb gradient");

// 5. Zero M144.248 A-marks, zero muddy 4-color Gemini SVGs, zero bad user-visible copy in owned files
const ownedFiles = [
  "web/ui/modelpop/brand_family_svgs.js",
  "web/ui/modelpop/modelpop.js",
  "web/ui/menus/menu_icons.js",
  "web/ui/menus/menu_strings.js",
  "web/ui/brand/svg/family-gemini.svg",
  "web/ui/brand/svg/family-aistudio.svg",
  "web/ui/brand/svg/antigravity-mark.svg",
  "web/ui/brand/brand-sprite.svg",
  "web/ui/brand/delivery.mjs",
  "web/ui/brand/surfaces.html",
  "web/ui/brand/manifest.webmanifest",
  "web/ui/shell/build_shell.mjs",
  "web/ui/shell/index.html",
  "web/ui/shell/shell_hydrate.js",
  "web/ui/accounts/accounts.js",
  "web/ui/accounts/usage_modal.js",
  "web/ui/accounts/index.html",
  "web/ui/accounts/sidebar_footer.html",
  "web/ui/agents/agents.js",
  "web/ui/agents/index.html",
  "web/ui/header/header_ssr.mjs",
  "web/ui/header/index.html",
  "web/ui/chrome/index.html",
  "web/ui/footer/index.html",
  "web/ui/grid-a/index.html",
  "web/ui/grid-b/index.html",
  "web/ui/onboarding/onboarding_flow.js",
  "web/ui/dialogs/index.html",
  "web/ui/dialogs/qr_sync_modal.js",
  "web/astro/src/components/menus_dropdowns.mjs",
  "web/astro/src/components/tabstrip_header.mjs",
  "web/astro/src/components/usage_dialogs.mjs",
  "src/mobile/android/app/src/main/AndroidManifest.xml"
];

for (const rel of ownedFiles) {
  const txt = read(rel);
  assert.ok(!txt.includes("M144.248") && !txt.includes("M175.277"), `Leftover A-mark in ${rel}`);
  assert.ok(!txt.includes("M55.39-150.77"), `Wrong computer icon M55.39 in ${rel}`);
  assert.ok(!/agy-gem-base[\s\S]{0,200}#EA4335/.test(txt), `Muddy #EA4335 Gemini SVG in ${rel}`);
  assert.ok(!/csg-gem-sparkle[\s\S]{0,200}#EA4335/.test(txt), `Muddy #EA4335 sparkle Gemini SVG in ${rel}`);
  assert.ok(!/grad_gem_base[\s\S]{0,200}#EA4335/.test(txt), `Muddy #EA4335 grad_gem Gemini SVG in ${rel}`);
  assert.ok(!txt.includes("Welcome to Antigravity"), `Leftover "Welcome to Antigravity" in ${rel}`);
  assert.ok(!txt.includes("Install Antigravity"), `Leftover "Install Antigravity" in ${rel}`);
  assert.ok(!txt.includes("<title>Antigravity"), `Leftover "<title>Antigravity" in ${rel}`);
  assert.ok(!txt.includes("Sign in Guest"), `Leftover "Sign in Guest" in ${rel}`);
}

// 6. Verify calm signed-out footer in sidebar_footer.html and shell/index.html
const footerHtml = read("web/ui/accounts/sidebar_footer.html");
assert.ok(footerHtml.includes("Darcy Reed") && footerHtml.includes("&middot; Guest"), "sidebar_footer.html must render Darcy Reed . Guest");
assert.ok(!footerHtml.includes(">?<") && !footerHtml.includes(">Sign in<"), "sidebar_footer.html must not contain ? or Sign in");

// 7. Verify shell wiring for /csg_hot.wasm, nemotron voice agent, vdom applier, and unified Downloads dropdown
const shellHtml = read("web/ui/shell/index.html");
assert.ok(shellHtml.includes('href="/csg_hot.wasm"'), "shell/index.html must preload /csg_hot.wasm");
assert.ok(shellHtml.includes('src="/ui/hot/csg_hot_bridge.js"'), "shell/index.html must load csg_hot_bridge.js");
assert.ok(shellHtml.includes('src="/ui/voice/nemotron_voice_agent.js"'), "shell/index.html must load nemotron_voice_agent.js");
assert.ok(shellHtml.includes('src="/ui/vdom/csg_vdom_applier.js"'), "shell/index.html must load csg_vdom_applier.js");
assert.ok(shellHtml.includes('viewBox="0 0 400 400"'), "shell/index.html logo must use 400x400 viewBox for syringe");

const shellHydrate = read("web/ui/shell/shell_hydrate.js");
assert.ok(shellHydrate.includes('const DROPDOWN_ID = "csg-downloads-dropdown"'), "shell_hydrate.js must use unified downloads dropdown");
assert.ok(shellHydrate.includes("https://github.com/Fracital/Darkmatter/releases"), "downloads dropdown must include GitHub Releases link");

// 8. Verify PWA SW cache bump & precache wiring
const sw = read("web/ui/pwa/sw.js");
assert.ok(sw.includes('CSG_CACHE_NAME = "csg-pwa-v8"'), "sw.js must be bumped to csg-pwa-v8");
assert.ok(sw.includes('"/csg_hot.wasm"') && sw.includes('"/brand/svg/darkmatter-logo.svg"'), "sw.js must precache csg_hot.wasm and darkmatter-logo.svg");

// 9. Verify C11 verbatim icon header/source exist
assert.ok(exists("src/uikit/icons/csg_verbatim_icons.h"), "Missing csg_verbatim_icons.h");
assert.ok(exists("src/uikit/icons/csg_verbatim_icons.c"), "Missing csg_verbatim_icons.c");

console.log(`[PASS] test_darkmatter_brand.mjs: ownedFiles=${ownedFiles.length} verbatimIcons=${Object.keys(VERBATIM_ICONS).length} syringe=ok geminiColors=ok signedOutCalm=ok downloadsDropdown=ok hotWasm+voice+vdom=ok sw=v8`);
