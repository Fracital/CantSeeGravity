#!/usr/bin/env node
/*
 * Headless Chrome in-the-loop pure-vector SVG optimizer for the Darkmatter
 * syringe mark (recreating /home/user/src/estrogen/docs/assets/estrogen.png)
 * and generator for all Darkmatter SVG, PNG, and ICO brand/PWA assets.
 *
 * Pure Node.js + system Chrome CDP + ImageMagick/Pillow fallback. Zero npm deps.
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, execFileSync } from "node:child_process";

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

const REPO_ROOT = path.resolve(getArg("--repo", "/home/user/src/CantSeeGravity"));
const TARGET_PNG = path.resolve(getArg("--target", "/home/user/src/estrogen/docs/assets/estrogen.png"));
const OUT_DIR = path.resolve(
  getArg("--out-dir", "/home/user/.gemini/antigravity/brain/d024214d-1dac-4eb5-b261-a7bc95db6f06"),
);
const SKIP_OPT = args.includes("--skip-opt");
const SA_STEPS = Number(getArg("--sa-steps", "220"));
const MAX_ITERS = Number(getArg("--max-iters", "0")); // 0 = run all passes
const COMPARISON_PATH = path.join(OUT_DIR, "syringe_svg_comparison.png");

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.join(REPO_ROOT, "web/ui/brand/svg"), { recursive: true });
fs.mkdirSync(path.join(REPO_ROOT, "web/ui/brand/icons"), { recursive: true });
fs.mkdirSync(path.join(REPO_ROOT, "web/ui/pwa/icons"), { recursive: true });

// ---------------------------------------------------------------------------
// Helpers for formatting clean, compact SVG primitives
// ---------------------------------------------------------------------------
const f1 = (v) => Number(v.toFixed(1));
const f2 = (v) => Number(v.toFixed(2));
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
const hex = (r, g, b) =>
  "#" + [clamp255(r), clamp255(g), clamp255(b)].map((c) => c.toString(16).padStart(2, "0")).join("");

// ---------------------------------------------------------------------------
// Initial parameter dictionary seeded from exact pixel measurements of
// /home/user/src/estrogen/docs/assets/estrogen.png (400x400 RGBA).
//
// Syringe local frame: origin (sx, sy), rotate(sAng) degrees.
//   local x = perpendicular right across barrel (u)
//   local y = down along barrel axis toward plunger (s)
// ---------------------------------------------------------------------------
const INIT = {
  // Cast shadows (global 400x400 coords)
  pshX: 121.0, pshY: 360.5, pshRx: 112.0, pshRy: 17.5, pshOp: 0.225,
  plshX: 333.0, plshY: 353.0, plshRx: 73.0, plshRy: 15.0, plshOp: 0.225,
  shR: 25, shG: 25, shB: 25,

  // Syringe frame transform
  sx: 180.9, sy: 160.0, sAng: -37.8,

  // Shared slate outline color and width
  olR: 85, olG: 89, olB: 112,
  olW: 9.5,

  // Plunger stem and thumb pad (local coords; drawn continuous fill-over-stroke)
  stemW: 31.0, stemY: 126.0, stemH: 58.0,
  plX: -56.0, plY: 171.0, plW: 112.0, plH: 52.0, plRx: 28.0, plRy: 24.0,
  plR1: 186, plG1: 194, plB1: 232,
  plR2: 148, plG2: 156, plB2: 206,

  // Barrel capsule (local coords)
  brX: -57.0, brY: -115.0, brW: 114.0, brH: 251.0, brRx: 46.0, brRy: 24.0,
  glassR: 153, glassG: 204, glassB: 204, glassOp: 0.30,

  // Liquid fill inside barrel (local coords, clipped to inner barrel)
  liqLeftY: -12.0, liqRightY: 36.0,
  liqCtrl1X: -18.0, liqCtrl1Y: -3.0,
  liqCtrl2X: 16.0, liqCtrl2Y: 16.0,
  liqR1: 250, liqG1: 138, liqB1: 2,
  liqR2: 226, liqG2: 88, liqB2: 2,
  liqR3: 170, liqG3: 44, liqB3: 2,
  // Liquid bottom white oval specular (exact measured target: u=-40, s=115.7)
  liqSpecX: -39.5, liqSpecY: 114.5, liqSpecRx: 9.5, liqSpecRy: 12.5, liqSpecRot: -20.0, liqSpecOp: 0.98,
  // Liquid bottom-right curved pale reflection (exact measured target: u=13, s=126)
  liqRimX: 12.0, liqRimY: 102.0, liqRimRx: 32.0, liqRimRy: 24.0, liqRimOp: 0.85, liqRimW: 11.0,
  // Meniscus subtle bright ellipse edge
  menOp: 0.30, menW: 2.0,

  // Glass cylindrical overlays (clipped to inner barrel)
  lbX: -40.5, lbY: -86.0, lbW: 26.5, lbH: 214.0, lbOp: 0.42,
  lbR: 66, lbG: 90, lbB: 148,

  // Right white inner highlight bar (behind ticks & navy bar)
  rw1X: 27.5, rw1Y: -82.0, rw1W: 9.0, rw1H: 206.0, rw1Op: 0.90,
  rw2X: 41.5, rw2Y: -82.0, rw2W: 6.5, rw2H: 202.0, rw2Op: 0.95,

  // Navy graduation bar (linearGradient top->bottom)
  nbX: 38.0, nbY: -78.0, nbW: 6.5, nbH: 196.0,
  nbR1: 110, nbG1: 112, nbB1: 170, nbOp1: 0.35,
  nbR2: 0, nbG2: 0, nbB2: 98, nbOp2: 0.98,
  nbR3: 75, nbG3: 68, nbB3: 138, nbOp3: 0.88,

  // 5 white graduation ticks (measured centers: -67, -46, 0, +47, +93)
  tkX: 12.0, tkW: 39.0, tkH: 10.5,
  tk0Y: -72.0, tk0Op: 0.82,
  tk1Y: -51.0,
  tk2Y: -5.0,
  tk3Y: 42.0,
  tk4Y: 88.0,

  // Top glass cap ellipse + fading lower lip + white specular oval
  capX: 0.0, capY: -98.0, capRx: 52.5, capRy: 19.0,
  capR: 216, capG: 234, capB: 244,
  capLipW: 8.5, capLipOpL: 0.98, capLipOpR: 0.20, capLipMidOp: 0.88,
  capSpecX: -27.0, capSpecY: -91.5, capSpecRx: 14.0, capSpecRy: 6.5, capSpecRot: -4.0, capSpecOp: 0.96,

  // Needle (local coords)
  ndlTipX: 0.0, ndlTipY: -183.0,
  ndlBaseY: -102.0, ndlHalfW: 11.5,
  ndlR: 28, ndlG: 68, ndlB: 68,
  ndlBevL: 1.8, ndlBevR: 7.2, ndlBevTipOff: 0.6, ndlBevOp: 0.88,
  ndlBevRCol: 215, ndlBevGCol: 224, ndlBevBCol: 224,

  // Floating teardrop (global coords, 4 cubic Bezier segments)
  drTipX: 46.5, drTipY: 56.0,
  drL1x: 34.0, drL1y: 74.0, drL2x: 4.0, drL2y: 108.0, drLX: 5.5, drLY: 148.0,
  drB1x: 6.5, drB1y: 175.0, drB2x: 24.0, drB2y: 185.0, drBX: 44.0, drBY: 182.5,
  drR1x: 63.0, drR1y: 180.0, drR2x: 66.0, drR2y: 162.0, drRX: 56.0, drRY: 142.0,
  drT1x: 46.0, drT1y: 122.0, drT2x: 40.5, drT2y: 88.0,
  drOlW: 8.5,
  drOlR: 172, drOlG: 56, drOlB: 0,
  drF1R: 252, drF1G: 134, drF1B: 0,
  drF2R: 236, drF2G: 102, drF2B: 0,
  drSpecX: 25.5, drSpecY: 161.5, drSpecRx: 12.2, drSpecRy: 6.8, drSpecRot: 13.0, drSpecOp: 0.96,
  drGlowOp: 0.35, drGlowX: 26.0, drGlowY: 164.0, drGlowRx: 18.0, drGlowRy: 11.0,
  // Subtle inner bright crescent inside drop left edge
  drRimOp: 0.52, drRimW: 5.5,

  // Bottom-left orange puddle (global coords, organic notched lobe)
  // Clockwise starting at left tip p0
  pd0x: 15.0, pd0y: 332.0,
  pd0c1x: 15.0, pd0c1y: 300.0, pd0c2x: 88.0, pd0c2y: 280.0, pd1x: 154.0, pd1y: 277.0,
  pd1c1x: 169.0, pd1c1y: 276.0, pd1c2x: 176.0, pd1c2y: 283.0, pd2x: 174.0, pd2y: 298.0,
  pd2c1x: 173.0, pd2c1y: 306.0, pd2c2x: 176.0, pd2c2y: 309.0, pd3x: 186.0, pd3y: 310.0,
  pd3c1x: 207.0, pd3c1y: 312.0, pd3c2x: 224.0, pd3c2y: 319.0, pd4x: 225.0, pd4y: 334.0,
  pd4c1x: 226.0, pd4c1y: 354.0, pd4c2x: 174.0, pd4c2y: 363.0, pd5x: 118.0, pd5y: 363.0,
  pd5c1x: 58.0, pd5c1y: 363.0, pd5c2x: 15.0, pd5c2y: 352.0,
  pdOlW: 9.0,
  pdOlR: 174, pdOlG: 56, pdOlB: 0,
  pdF1R: 250, pdF1G: 132, pdF1B: 0,
  pdF2R: 236, pdF2G: 106, pdF2B: 0,
  // Main golden-yellow lower highlight ribbon inside puddle
  rib0x: 34.0, rib0y: 325.0,
  rib1x: 42.0, rib1y: 343.0, rib2x: 118.0, rib2y: 348.0, rib3x: 180.0, rib3y: 342.0,
  rib4x: 202.0, rib4y: 338.0, rib5x: 211.0, rib5y: 330.0, rib6x: 210.0, rib6y: 322.0,
  ribW: 11.5, ribR: 255, ribG: 216, ribB: 146, ribOp: 0.90,
  // Left-upper orange-gold highlight edge on ribbon
  ribL0x: 34.0, ribL0y: 323.0, ribL1x: 45.0, ribL1y: 306.0, ribL2x: 88.0, ribL2y: 294.0, ribL3x: 135.0, ribL3y: 289.0,
  ribLOp: 0.36, ribLW: 7.0,
  // Upper-right notch golden inner highlight
  nr0x: 156.0, nr0y: 292.0, nr1x: 153.0, nr1y: 308.0, nr2x: 157.0, nr2y: 313.0, nr3x: 168.0, nr3y: 314.0,
  nrW: 10.0, nrOp: 0.85,
  // Puddle crisp white lower-left specular oval
  pdSpecX: 54.5, pdSpecY: 333.5, pdSpecRx: 13.5, pdSpecRy: 7.5, pdSpecRot: 40.0, pdSpecOp: 0.96,
};

// Optimization spec: [key, baseStep, min, max]
const OPT_SPEC = [
  // Shadows
  ["pshX", 3, 95, 145], ["pshY", 2, 345, 372], ["pshRx", 3, 90, 130], ["pshRy", 2, 10, 28], ["pshOp", 0.03, 0.08, 0.45],
  ["plshX", 3, 300, 365], ["plshY", 2, 340, 366], ["plshRx", 4, 48, 95], ["plshRy", 2, 8, 25], ["plshOp", 0.03, 0.08, 0.45],

  // Syringe frame
  ["sx", 1.0, 170, 192], ["sy", 1.0, 150, 170], ["sAng", 0.5, -43, -33],
  ["olW", 0.8, 5.5, 14.0],
  ["olR", 8, 45, 120], ["olG", 8, 50, 125], ["olB", 8, 70, 145],

  // Plunger
  ["stemW", 2.0, 20, 48], ["stemY", 2.0, 114, 142], ["stemH", 2.0, 36, 72],
  ["plX", 2.0, -70, -40], ["plY", 2.0, 158, 192], ["plW", 2.0, 92, 138], ["plH", 2.0, 34, 68],
  ["plRx", 2.0, 12, 38], ["plRy", 2.0, 12, 36],
  ["plR1", 10, 145, 225], ["plG1", 10, 155, 232], ["plB1", 10, 195, 255],
  ["plR2", 10, 110, 190], ["plG2", 10, 118, 198], ["plB2", 10, 160, 240],

  // Barrel & glass
  ["brX", 1.5, -66, -42], ["brY", 2.0, -132, -98], ["brW", 2.0, 92, 132], ["brH", 2.0, 226, 276],
  ["brRx", 2.5, 36, 66], ["brRy", 2.0, 12, 46],
  ["glassOp", 0.05, 0.12, 0.55],

  // Liquid
  ["liqLeftY", 2.0, -28, 6], ["liqRightY", 2.0, 22, 66],
  ["liqCtrl1X", 3.0, -35, 10], ["liqCtrl1Y", 2.5, -24, 18],
  ["liqCtrl2X", 3.0, 0, 42], ["liqCtrl2Y", 2.5, -10, 42],
  ["liqR1", 10, 215, 255], ["liqG1", 10, 95, 180],
  ["liqR2", 10, 185, 255], ["liqG2", 10, 55, 130],
  ["liqR3", 10, 120, 210], ["liqG3", 10, 15, 80],
  ["liqSpecX", 2.0, -52, -16], ["liqSpecY", 2.0, 96, 132],
  ["liqSpecRx", 1.2, 4, 16], ["liqSpecRy", 1.2, 5, 18], ["liqSpecRot", 6, -55, 55], ["liqSpecOp", 0.06, 0.5, 1.0],
  ["liqRimX", 2.5, 0, 48], ["liqRimY", 2.5, 78, 132], ["liqRimRx", 2.5, 10, 48], ["liqRimRy", 2.5, 10, 48],
  ["liqRimOp", 0.08, 0.0, 1.0], ["liqRimW", 1.5, 4, 22],
  ["menOp", 0.08, 0.0, 0.9],

  // Glass overlays
  ["lbX", 1.5, -52, -28], ["lbW", 2.0, 16, 40], ["lbOp", 0.05, 0.18, 0.72],
  ["lbR", 10, 35, 105], ["lbG", 10, 55, 130], ["lbB", 10, 110, 185],
  ["rw1X", 1.5, 18, 38], ["rw1W", 1.2, 4, 18], ["rw1Op", 0.08, 0.3, 1.0],
  ["rw2X", 1.5, 36, 52], ["rw2W", 1.0, 2, 12], ["rw2Op", 0.08, 0.3, 1.0],

  // Navy bar & ticks
  ["nbX", 1.2, 28, 48], ["nbY", 2.5, -94, -62], ["nbW", 0.8, 3.0, 12], ["nbH", 3.0, 164, 220],
  ["nbOp1", 0.08, 0.10, 1.0], ["nbOp3", 0.08, 0.4, 1.0],
  ["nbR3", 12, 20, 140], ["nbG3", 12, 15, 130], ["nbB3", 12, 100, 185],
  ["tkX", 1.8, 2, 26], ["tkW", 2.0, 22, 54], ["tkH", 1.0, 6.0, 16],
  ["tk0Y", 2.0, -86, -60], ["tk0Op", 0.10, 0.2, 1.0],
  ["tk1Y", 1.5, -62, -38], ["tk2Y", 1.5, -16, 6], ["tk3Y", 1.5, 30, 54], ["tk4Y", 1.5, 76, 102],

  // Top cap
  ["capX", 1.5, -8, 8], ["capY", 1.5, -114, -84], ["capRx", 1.5, 42, 66], ["capRy", 1.5, 12, 30],
  ["capR", 8, 190, 240], ["capG", 8, 210, 252], ["capB", 8, 225, 255],
  ["capLipW", 1.0, 3.5, 12.0], ["capLipOpL", 0.10, 0.4, 1.0], ["capLipMidOp", 0.10, 0.15, 1.0], ["capLipOpR", 0.10, 0.0, 0.9],
  ["capSpecX", 2.0, -38, -14], ["capSpecY", 1.5, -100, -80],
  ["capSpecRx", 1.5, 7, 22], ["capSpecRy", 1.0, 3, 12], ["capSpecRot", 6, -35, 35],

  // Needle
  ["ndlTipX", 1.0, -4, 4], ["ndlTipY", 2.0, -194, -172],
  ["ndlBaseY", 2.0, -112, -92], ["ndlHalfW", 1.2, 6, 17],
  ["ndlR", 8, 10, 58], ["ndlG", 8, 45, 95], ["ndlB", 8, 45, 95],
  ["ndlBevL", 1.0, -2, 6], ["ndlBevR", 1.0, 3, 12], ["ndlBevOp", 0.08, 0.4, 1.0],

  // Teardrop
  ["drTipX", 1.5, 40, 53], ["drTipY", 2.0, 48, 65],
  ["drL1x", 2.5, 20, 45], ["drL1y", 2.5, 62, 92],
  ["drL2x", 2.5, -4, 18], ["drL2y", 2.5, 92, 130],
  ["drLX", 1.8, -1, 14], ["drLY", 2.5, 132, 165],
  ["drB1x", 2.5, -2, 16], ["drB1y", 2.5, 162, 190],
  ["drB2x", 2.5, 12, 36], ["drB2y", 2.0, 176, 192],
  ["drBX", 2.0, 30, 56], ["drBY", 1.8, 174, 190],
  ["drR1x", 2.5, 52, 72], ["drR1y", 2.0, 170, 188],
  ["drR2x", 2.5, 56, 74], ["drR2y", 2.5, 146, 176],
  ["drRX", 2.0, 44, 68], ["drRY", 2.5, 126, 158],
  ["drT1x", 2.5, 36, 58], ["drT1y", 2.5, 102, 138],
  ["drT2x", 2.5, 32, 52], ["drT2y", 2.5, 72, 106],
  ["drOlW", 1.0, 4.5, 14],
  ["drOlR", 10, 135, 205], ["drOlG", 8, 32, 85],
  ["drF1R", 8, 225, 255], ["drF1G", 10, 100, 175],
  ["drF2R", 8, 200, 255], ["drF2G", 10, 75, 145],
  ["drSpecX", 1.5, 14, 38], ["drSpecY", 1.5, 150, 172],
  ["drSpecRx", 1.2, 6, 18], ["drSpecRy", 1.0, 3.5, 11], ["drSpecRot", 6, -30, 40],
  ["drGlowOp", 0.08, 0.0, 0.75], ["drRimOp", 0.08, 0.0, 0.85], ["drRimW", 1.0, 2.5, 10],

  // Puddle outer contour
  ["pd0x", 2.0, 4, 26], ["pd0y", 2.0, 318, 346],
  ["pd0c1x", 3.0, 4, 36], ["pd0c1y", 3.0, 286, 318],
  ["pd0c2x", 3.5, 60, 115], ["pd0c2y", 2.5, 268, 294],
  ["pd1x", 2.5, 136, 174], ["pd1y", 2.0, 264, 290],
  ["pd1c1x", 2.5, 156, 186], ["pd1c1y", 2.0, 264, 288],
  ["pd1c2x", 2.5, 162, 190], ["pd1c2y", 2.5, 272, 298],
  ["pd2x", 2.0, 160, 188], ["pd2y", 2.5, 284, 314],
  ["pd2c1x", 2.5, 160, 186], ["pd2c1y", 2.0, 296, 318],
  ["pd2c2x", 2.5, 164, 192], ["pd2c2y", 2.0, 298, 320],
  ["pd3x", 2.5, 174, 208], ["pd3y", 2.0, 300, 322],
  ["pd3c1x", 3.0, 192, 228], ["pd3c1y", 2.5, 300, 324],
  ["pd3c2x", 3.0, 208, 240], ["pd3c2y", 2.5, 308, 334],
  ["pd4x", 2.0, 212, 242], ["pd4y", 2.0, 322, 348],
  ["pd4c1x", 3.0, 212, 242], ["pd4c1y", 2.5, 342, 368],
  ["pd4c2x", 3.5, 148, 198], ["pd4c2y", 2.0, 350, 372],
  ["pd5x", 2.5, 96, 142], ["pd5y", 2.0, 350, 374],
  ["pd5c1x", 3.5, 34, 86], ["pd5c1y", 2.0, 350, 374],
  ["pd5c2x", 3.0, 6, 32], ["pd5c2y", 2.5, 340, 364],
  ["pdOlW", 1.0, 4.5, 14],
  ["pdOlR", 10, 135, 205], ["pdOlG", 8, 32, 85],
  ["pdF1R", 8, 225, 255], ["pdF1G", 10, 100, 175],
  ["pdF2R", 8, 200, 255], ["pdF2G", 10, 75, 145],

  // Puddle highlights
  ["rib0x", 2.5, 22, 50], ["rib0y", 2.5, 310, 338],
  ["rib1x", 2.5, 28, 62], ["rib1y", 2.5, 330, 355],
  ["rib2x", 3.0, 95, 145], ["rib2y", 2.0, 334, 356],
  ["rib3x", 3.0, 155, 202], ["rib3y", 2.0, 330, 352],
  ["rib4x", 2.5, 186, 218], ["rib4y", 2.5, 326, 348],
  ["rib5x", 2.5, 198, 224], ["rib5y", 2.5, 316, 340],
  ["rib6x", 2.5, 196, 222], ["rib6y", 2.5, 310, 334],
  ["ribW", 1.5, 5, 18], ["ribOp", 0.08, 0.35, 1.0],
  ["ribG", 10, 180, 240], ["ribB", 12, 95, 190],
  ["ribLOp", 0.08, 0.0, 0.8], ["ribLW", 1.2, 3, 12],
  ["nr0x", 2.5, 142, 168], ["nr0y", 2.5, 282, 304],
  ["nr1x", 2.5, 140, 166], ["nr1y", 2.5, 296, 320],
  ["nr2x", 2.5, 145, 172], ["nr2y", 2.5, 302, 326],
  ["nr3x", 2.5, 154, 180], ["nr3y", 2.5, 302, 326],
  ["nrW", 1.5, 4, 16], ["nrOp", 0.08, 0.15, 1.0],
  ["pdSpecX", 1.5, 40, 68], ["pdSpecY", 1.5, 322, 346],
  ["pdSpecRx", 1.5, 7, 20], ["pdSpecRy", 1.0, 4, 13], ["pdSpecRot", 8, -20, 75],
];

// ---------------------------------------------------------------------------
// Build pure-vector SVG from parameter object
// ---------------------------------------------------------------------------
function buildSvg(p, opts = {}) {
  const vb = opts.viewBox || "0 0 400 400";
  const widthAttr = opts.width ? ` width="${opts.width}"` : "";
  const heightAttr = opts.height ? ` height="${opts.height}"` : "";
  const shCol = hex(p.shR, p.shG, p.shB);
  const olCol = hex(p.olR, p.olG, p.olB);
  const plC1 = hex(p.plR1, p.plG1, p.plB1);
  const plC2 = hex(p.plR2, p.plG2, p.plB2);
  const glassCol = hex(p.glassR, p.glassG, p.glassB);
  const liqC1 = hex(p.liqR1, p.liqG1, p.liqB1);
  const liqC2 = hex(p.liqR2, p.liqG2, p.liqB2);
  const liqC3 = hex(p.liqR3, p.liqG3, p.liqB3);
  const lbCol = hex(p.lbR, p.lbG, p.lbB);
  const nbC1 = hex(p.nbR1, p.nbG1, p.nbB1);
  const nbC2 = hex(p.nbR2, p.nbG2, p.nbB2);
  const nbC3 = hex(p.nbR3, p.nbG3, p.nbB3);
  const capCol = hex(p.capR, p.capG, p.capB);
  const ndlCol = hex(p.ndlR, p.ndlG, p.ndlB);
  const ndlBevCol = hex(p.ndlBevRCol, p.ndlBevGCol, p.ndlBevBCol);
  const drOlCol = hex(p.drOlR, p.drOlG, p.drOlB);
  const drF1 = hex(p.drF1R, p.drF1G, p.drF1B);
  const drF2 = hex(p.drF2R, p.drF2G, p.drF2B);
  const pdOlCol = hex(p.pdOlR, p.pdOlG, p.pdOlB);
  const pdF1 = hex(p.pdF1R, p.pdF1G, p.pdF1B);
  const pdF2 = hex(p.pdF2R, p.pdF2G, p.pdF2B);
  const ribCol = hex(p.ribR, p.ribG, p.ribB);

  const brL = p.brX;
  const brR = p.brX + p.brW;
  const brB = p.brY + p.brH;

  // Inner barrel clip slightly inset from outer dark slate stroke
  const inX = p.brX + p.olW * 0.42;
  const inY = p.brY + p.olW * 0.35;
  const inW = p.brW - p.olW * 0.84;
  const inH = p.brH - p.olW * 0.7;
  const inRx = Math.max(8, p.brRx - p.olW * 0.4);
  const inRy = Math.max(8, p.brRy - p.olW * 0.35);

  const dropD =
    `M${f1(p.drTipX)},${f1(p.drTipY)}` +
    `C${f1(p.drL1x)},${f1(p.drL1y)} ${f1(p.drL2x)},${f1(p.drL2y)} ${f1(p.drLX)},${f1(p.drLY)}` +
    `C${f1(p.drB1x)},${f1(p.drB1y)} ${f1(p.drB2x)},${f1(p.drB2y)} ${f1(p.drBX)},${f1(p.drBY)}` +
    `C${f1(p.drR1x)},${f1(p.drR1y)} ${f1(p.drR2x)},${f1(p.drR2y)} ${f1(p.drRX)},${f1(p.drRY)}` +
    `C${f1(p.drT1x)},${f1(p.drT1y)} ${f1(p.drT2x)},${f1(p.drT2y)} ${f1(p.drTipX)},${f1(p.drTipY)}Z`;

  const puddleD =
    `M${f1(p.pd0x)},${f1(p.pd0y)}` +
    `C${f1(p.pd0c1x)},${f1(p.pd0c1y)} ${f1(p.pd0c2x)},${f1(p.pd0c2y)} ${f1(p.pd1x)},${f1(p.pd1y)}` +
    `C${f1(p.pd1c1x)},${f1(p.pd1c1y)} ${f1(p.pd1c2x)},${f1(p.pd1c2y)} ${f1(p.pd2x)},${f1(p.pd2y)}` +
    `C${f1(p.pd2c1x)},${f1(p.pd2c1y)} ${f1(p.pd2c2x)},${f1(p.pd2c2y)} ${f1(p.pd3x)},${f1(p.pd3y)}` +
    `C${f1(p.pd3c1x)},${f1(p.pd3c1y)} ${f1(p.pd3c2x)},${f1(p.pd3c2y)} ${f1(p.pd4x)},${f1(p.pd4y)}` +
    `C${f1(p.pd4c1x)},${f1(p.pd4c1y)} ${f1(p.pd4c2x)},${f1(p.pd4c2y)} ${f1(p.pd5x)},${f1(p.pd5y)}` +
    `C${f1(p.pd5c1x)},${f1(p.pd5c1y)} ${f1(p.pd5c2x)},${f1(p.pd5c2y)} ${f1(p.pd0x)},${f1(p.pd0y)}Z`;

  const liqD =
    `M${f1(brL - 6)},${f1(p.liqLeftY)}` +
    `C${f1(p.liqCtrl1X)},${f1(p.liqCtrl1Y)} ${f1(p.liqCtrl2X)},${f1(p.liqCtrl2Y)} ${f1(brR + 6)},${f1(p.liqRightY)}` +
    `L${f1(brR + 6)},${f1(brB + 6)}L${f1(brL - 6)},${f1(brB + 6)}Z`;

  const menD =
    `M${f1(brL - 2)},${f1(p.liqLeftY)}` +
    `C${f1(p.liqCtrl1X)},${f1(p.liqCtrl1Y)} ${f1(p.liqCtrl2X)},${f1(p.liqCtrl2Y)} ${f1(brR + 2)},${f1(p.liqRightY)}`;

  const ndlD =
    `M${f1(p.ndlTipX)},${f1(p.ndlTipY)}` +
    `L${f1(p.ndlTipX - p.ndlHalfW)},${f1(p.ndlBaseY)}` +
    `Q${f1(p.ndlTipX)},${f1(p.ndlBaseY + 6)} ${f1(p.ndlTipX + p.ndlHalfW)},${f1(p.ndlBaseY)}Z`;

  const ndlBevD =
    `M${f1(p.ndlTipX + p.ndlBevTipOff)},${f1(p.ndlTipY + 3)}` +
    `L${f1(p.ndlTipX + p.ndlBevL)},${f1(p.ndlBaseY - 1)}` +
    `L${f1(p.ndlTipX + p.ndlBevR)},${f1(p.ndlBaseY - 2)}Z`;

  const ribD =
    `M${f1(p.rib0x)},${f1(p.rib0y)}` +
    `C${f1(p.rib1x)},${f1(p.rib1y)} ${f1(p.rib2x)},${f1(p.rib2y)} ${f1(p.rib3x)},${f1(p.rib3y)}` +
    `C${f1(p.rib4x)},${f1(p.rib4y)} ${f1(p.rib5x)},${f1(p.rib5y)} ${f1(p.rib6x)},${f1(p.rib6y)}`;

  const ribLD =
    `M${f1(p.ribL0x)},${f1(p.ribL0y)}` +
    `C${f1(p.ribL1x)},${f1(p.ribL1y)} ${f1(p.ribL2x)},${f1(p.ribL2y)} ${f1(p.ribL3x)},${f1(p.ribL3y)}`;

  const nrD =
    `M${f1(p.nr0x)},${f1(p.nr0y)}` +
    `C${f1(p.nr1x)},${f1(p.nr1y)} ${f1(p.nr2x)},${f1(p.nr2y)} ${f1(p.nr3x)},${f1(p.nr3y)}`;

  const drRimD =
    `M${f1(p.drLX + 14)},${f1(p.drLY - 22)}` +
    `C${f1(p.drLX + 8)},${f1(p.drLY + 6)} ${f1(p.drLX + 10)},${f1(p.drBY - 16)} ${f1(p.drBX - 6)},${f1(p.drBY - 10)}`;

  const capLipD =
    `M${f1(p.brX + 2)},${f1(p.capY)}` +
    `A${f1(p.brW / 2 - 2)},${f1(p.capRy)} 0 0 0 ${f1(p.brX + p.brW - 2)},${f1(p.capY)}`;
  // Continuous outer barrel silhouette: flat sides with rounded bottom and top cap arc matching capRy
  const brTopY = p.capY;
  const brBotY = p.brY + p.brH;
  const brOuterD =
    `M${f1(p.brX)},${f1(brTopY)}` +
    `A${f1(p.brW / 2)},${f1(p.capRy)} 0 0 1 ${f1(p.brX + p.brW)},${f1(brTopY)}` +
    `L${f1(p.brX + p.brW)},${f1(brBotY - p.brRy)}` +
    `Q${f1(p.brX + p.brW)},${f1(brBotY)} ${f1(p.brX + p.brW - p.brRx * 0.55)},${f1(brBotY)}` +
    `L${f1(p.brX + p.brRx * 0.55)},${f1(brBotY)}` +
    `Q${f1(p.brX)},${f1(brBotY)} ${f1(p.brX)},${f1(brBotY - p.brRy)}Z`;

  return `<svg xmlns="http://www.w3.org/2000/svg"${widthAttr}${heightAttr} viewBox="${vb}" fill="none">` +
    `<defs>` +
      `<linearGradient id="plG" x1="0" y1="0" x2="1" y2="0">` +
        `<stop offset="0%" stop-color="${plC1}"/>` +
        `<stop offset="100%" stop-color="${plC2}"/>` +
      `</linearGradient>` +
      `<linearGradient id="capLipG" x1="${f1(p.capX - p.capRx)}" y1="0" x2="${f1(p.capX + p.capRx)}" y2="0" gradientUnits="userSpaceOnUse">` +
        `<stop offset="0%" stop-color="${olCol}" stop-opacity="${f2(p.capLipOpL)}"/>` +
        `<stop offset="52%" stop-color="${olCol}" stop-opacity="${f2(p.capLipMidOp)}"/>` +
        `<stop offset="100%" stop-color="${olCol}" stop-opacity="${f2(p.capLipOpR)}"/>` +
      `</linearGradient>` +
      `<linearGradient id="liqG" x1="0" y1="${f1(p.liqLeftY)}" x2="0" y2="${f1(brB)}" gradientUnits="userSpaceOnUse">` +
        `<stop offset="0%" stop-color="${liqC1}"/>` +
        `<stop offset="52%" stop-color="${liqC2}"/>` +
        `<stop offset="100%" stop-color="${liqC3}"/>` +
      `</linearGradient>` +
      `<linearGradient id="nbG" x1="0" y1="${f1(p.nbY)}" x2="0" y2="${f1(p.nbY + p.nbH)}" gradientUnits="userSpaceOnUse">` +
        `<stop offset="0%" stop-color="${nbC1}" stop-opacity="${f2(p.nbOp1)}"/>` +
        `<stop offset="30%" stop-color="${nbC2}" stop-opacity="${f2(p.nbOp2)}"/>` +
        `<stop offset="68%" stop-color="${nbC2}" stop-opacity="${f2(p.nbOp2)}"/>` +
        `<stop offset="100%" stop-color="${nbC3}" stop-opacity="${f2(p.nbOp3)}"/>` +
      `</linearGradient>` +
      `<linearGradient id="drG" x1="0.2" y1="0" x2="0.8" y2="1">` +
        `<stop offset="0%" stop-color="${drF1}"/>` +
        `<stop offset="100%" stop-color="${drF2}"/>` +
      `</linearGradient>` +
      `<linearGradient id="pdG" x1="0.2" y1="0" x2="0.5" y2="1">` +
        `<stop offset="0%" stop-color="${pdF1}"/>` +
        `<stop offset="100%" stop-color="${pdF2}"/>` +
      `</linearGradient>` +
      `<radialGradient id="drGlow" cx="50%" cy="50%" r="50%">` +
        `<stop offset="0%" stop-color="#ffd580" stop-opacity="${f2(p.drGlowOp)}"/>` +
        `<stop offset="100%" stop-color="#ff9900" stop-opacity="0"/>` +
      `</radialGradient>` +
      `<clipPath id="brClip">` +
        `<path d="${brOuterD}"/>` +
      `</clipPath>` +
      `<clipPath id="drClip"><path d="${dropD}"/></clipPath>` +
      `<clipPath id="pdClip"><path d="${puddleD}"/></clipPath>` +
    `</defs>` +
    // 1. Cast shadows
    `<ellipse cx="${f1(p.pshX)}" cy="${f1(p.pshY)}" rx="${f1(p.pshRx)}" ry="${f1(p.pshRy)}" fill="${shCol}" fill-opacity="${f2(p.pshOp)}"/>` +
    `<ellipse cx="${f1(p.plshX)}" cy="${f1(p.plshY)}" rx="${f1(p.plshRx)}" ry="${f1(p.plshRy)}" fill="${shCol}" fill-opacity="${f2(p.plshOp)}"/>` +
    // 2. Syringe assembly
    `<g transform="translate(${f1(p.sx)},${f1(p.sy)}) rotate(${f2(p.sAng)})">` +
      // Continuous T-joint plunger: outer slate strokes first, then clean lavender fills on top
      `<rect x="${f1(p.plX)}" y="${f1(p.plY)}" width="${f1(p.plW)}" height="${f1(p.plH)}" rx="${f1(p.plRx)}" ry="${f1(p.plRy)}" fill="${olCol}" stroke="${olCol}" stroke-width="${f1(p.olW)}" stroke-linejoin="round"/>` +
      `<rect x="${f1(-p.stemW / 2)}" y="${f1(p.stemY)}" width="${f1(p.stemW)}" height="${f1(p.stemH)}" fill="${olCol}" stroke="${olCol}" stroke-width="${f1(p.olW)}" stroke-linejoin="round"/>` +
      `<rect x="${f1(p.plX)}" y="${f1(p.plY)}" width="${f1(p.plW)}" height="${f1(p.plH)}" rx="${f1(p.plRx)}" ry="${f1(p.plRy)}" fill="url(#plG)"/>` +
      `<rect x="${f1(-p.stemW / 2)}" y="${f1(p.stemY)}" width="${f1(p.stemW)}" height="${f1(p.stemH)}" fill="url(#plG)"/>` +
      // Barrel translucent glass body (continuous capsule with top cap arc)
      `<path d="${brOuterD}" fill="${glassCol}" fill-opacity="${f2(p.glassOp)}"/>` +
      // Clipped interior layers
      `<g clip-path="url(#brClip)">` +
        // Liquid fill + curved meniscus
        `<path d="${liqD}" fill="url(#liqG)"/>` +
        `<path d="${menD}" stroke="#ffc066" stroke-width="${f1(p.menW)}" stroke-opacity="${f2(p.menOp)}" fill="none"/>` +
        // Left inner translucent blue cylindrical shading band (sits over glass + liquid)
        `<rect x="${f1(p.lbX)}" y="${f1(p.lbY)}" width="${f1(p.lbW)}" height="${f1(p.lbH)}" fill="${lbCol}" fill-opacity="${f2(p.lbOp)}"/>` +
        // Bottom-right liquid rim reflection (white-pink curved inner wall glow)
        `<path d="M${f1(p.liqRimX - 2)},${f1(p.liqRimY + 26)}Q${f1(p.liqRimX + p.liqRimRx)},${f1(p.liqRimY + 22)} ${f1(p.liqRimX + p.liqRimRx)},${f1(p.liqRimY - p.liqRimRy * 0.5)}" stroke="#fff4f0" stroke-width="${f1(p.liqRimW)}" stroke-linecap="round" stroke-opacity="${f2(p.liqRimOp)}" fill="none"/>` +
        // Right inner white specular vertical bars
        `<rect x="${f1(p.rw1X)}" y="${f1(p.rw1Y)}" width="${f1(p.rw1W)}" height="${f1(p.rw1H)}" fill="#ffffff" fill-opacity="${f2(p.rw1Op)}"/>` +
        `<rect x="${f1(p.rw2X)}" y="${f1(p.rw2Y)}" width="${f1(p.rw2W)}" height="${f1(p.rw2H)}" fill="#ffffff" fill-opacity="${f2(p.rw2Op)}"/>` +
        // Dark navy graduation bar
        `<rect x="${f1(p.nbX)}" y="${f1(p.nbY)}" width="${f1(p.nbW)}" height="${f1(p.nbH)}" fill="url(#nbG)"/>` +
        // 5 crisp white graduation tick marks
        `<rect x="${f1(p.tkX)}" y="${f1(p.tk0Y)}" width="${f1(p.tkW)}" height="${f1(p.tkH * 0.85)}" fill="#ffffff" fill-opacity="${f2(p.tk0Op)}"/>` +
        `<rect x="${f1(p.tkX)}" y="${f1(p.tk1Y)}" width="${f1(p.tkW)}" height="${f1(p.tkH)}" fill="#ffffff"/>` +
        `<rect x="${f1(p.tkX)}" y="${f1(p.tk2Y)}" width="${f1(p.tkW)}" height="${f1(p.tkH)}" fill="#ffffff"/>` +
        `<rect x="${f1(p.tkX)}" y="${f1(p.tk3Y)}" width="${f1(p.tkW)}" height="${f1(p.tkH)}" fill="#ffffff"/>` +
        `<rect x="${f1(p.tkX)}" y="${f1(p.tk4Y)}" width="${f1(p.tkW)}" height="${f1(p.tkH)}" fill="#ffffff"/>` +
        // Bottom-left white specular oval inside liquid (drawn after brClip so never shaved by tight corner)
      `</g>` +
      // Top glass ellipse cap matching barrel width + fading lower lip + white specular oval highlight
      `<ellipse cx="${f1(p.brX + p.brW / 2)}" cy="${f1(p.capY)}" rx="${f1(p.brW / 2 - p.olW * 0.1)}" ry="${f1(p.capRy - p.olW * 0.1)}" fill="${capCol}"/>` +
      `<path d="${capLipD}" fill="none" stroke="url(#capLipG)" stroke-width="${f1(p.capLipW)}" stroke-linecap="round"/>` +
      `<ellipse cx="${f1(p.capSpecX)}" cy="${f1(p.capSpecY)}" rx="${f1(p.capSpecRx)}" ry="${f1(p.capSpecRy)}" transform="rotate(${f1(p.capSpecRot)} ${f1(p.capSpecX)} ${f1(p.capSpecY)})" fill="#ffffff" fill-opacity="${f2(p.capSpecOp)}"/>` +
      // Outer barrel dark slate stroke tracing exact top cap arc and rounded bottom
      `<path d="${brOuterD}" fill="none" stroke="${olCol}" stroke-width="${f1(p.olW)}" stroke-linejoin="round"/>` +
      `<ellipse cx="${f1(p.liqSpecX)}" cy="${f1(p.liqSpecY)}" rx="${f1(p.liqSpecRx)}" ry="${f1(p.liqSpecRy)}" transform="rotate(${f1(p.liqSpecRot)} ${f1(p.liqSpecX)} ${f1(p.liqSpecY)})" fill="#ffffff" fill-opacity="${f2(p.liqSpecOp)}"/>` +
      // Beveled dark-teal needle + white bevel highlight wedge
      `<path d="${ndlD}" fill="${ndlCol}"/>` +
      `<path d="${ndlBevD}" fill="${ndlBevCol}" fill-opacity="${f2(p.ndlBevOp)}"/>` +
    `</g>` +
    // 3. Floating glossy orange teardrop (upper-left)
    `<g>` +
      `<path d="${dropD}" fill="url(#drG)"/>` +
      `<g clip-path="url(#drClip)">` +
        `<path d="${drRimD}" stroke="#ffc870" stroke-width="${f1(p.drRimW)}" stroke-linecap="round" stroke-opacity="${f2(p.drRimOp)}" fill="none"/>` +
        `<ellipse cx="${f1(p.drGlowX)}" cy="${f1(p.drGlowY)}" rx="${f1(p.drGlowRx)}" ry="${f1(p.drGlowRy)}" fill="url(#drGlow)"/>` +
        `<path d="${dropD}" fill="none" stroke="${drOlCol}" stroke-width="${f1(p.drOlW * 1.45)}" stroke-linejoin="round"/>` +
        `<ellipse cx="${f1(p.drSpecX)}" cy="${f1(p.drSpecY)}" rx="${f1(p.drSpecRx)}" ry="${f1(p.drSpecRy)}" transform="rotate(${f1(p.drSpecRot)} ${f1(p.drSpecX)} ${f1(p.drSpecY)})" fill="#ffffff" fill-opacity="${f2(p.drSpecOp)}"/>` +
      `</g>` +
    `</g>` +
    // 4. Glossy bottom-left orange puddle with notched upper-right lobe
    `<g>` +
      `<path d="${puddleD}" fill="url(#pdG)"/>` +
      `<g clip-path="url(#pdClip)">` +
        `<path d="${ribLD}" stroke="#ffc978" stroke-width="${f1(p.ribLW)}" stroke-linecap="round" stroke-opacity="${f2(p.ribLOp)}" fill="none"/>` +
        `<path d="${ribD}" stroke="${ribCol}" stroke-width="${f1(p.ribW)}" stroke-linecap="round" stroke-opacity="${f2(p.ribOp)}" fill="none"/>` +
        `<path d="${nrD}" stroke="${ribCol}" stroke-width="${f1(p.nrW)}" stroke-linecap="round" stroke-opacity="${f2(p.nrOp)}" fill="none"/>` +
        `<path d="${puddleD}" fill="none" stroke="${pdOlCol}" stroke-width="${f1(p.pdOlW * 1.5)}" stroke-linejoin="round"/>` +
        `<ellipse cx="${f1(p.pdSpecX)}" cy="${f1(p.pdSpecY)}" rx="${f1(p.pdSpecRx)}" ry="${f1(p.pdSpecRy)}" transform="rotate(${f1(p.pdSpecRot)} ${f1(p.pdSpecX)} ${f1(p.pdSpecY)})" fill="#ffffff" fill-opacity="${f2(p.pdSpecOp)}"/>` +
      `</g>` +
    `</g>` +
  `</svg>`;
}

// ---------------------------------------------------------------------------
// Local HTTP server hosting estrogen.png + Chrome canvas evaluation harness
// ---------------------------------------------------------------------------
const targetBuf = fs.readFileSync(TARGET_PNG);
const HARNESS_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><title>syringe-opt</title></head>
<body style="margin:0;background:#fff">
<script>
const W = 400, H = 400;
const refCanvas = document.createElement('canvas');
refCanvas.width = W; refCanvas.height = H;
const refCtx = refCanvas.getContext('2d', { willReadFrequently: true });

const candCanvas = document.createElement('canvas');
candCanvas.width = W; candCanvas.height = H;
const candCtx = candCanvas.getContext('2d', { willReadFrequently: true });

let refData = null;
let refPre = null;
let invisibleWithRgb = 0;

window.initRef = async function() {
  const img = new Image();
  img.src = '/estrogen.png';
  await img.decode();
  refCtx.clearRect(0, 0, W, H);
  refCtx.drawImage(img, 0, 0, W, H);
  refData = refCtx.getImageData(0, 0, W, H).data;
  refPre = new Float32Array(W * H * 4);
  for (let i = 0; i < refData.length; i += 4) {
    const a = refData[i + 3] / 255;
    if (refData[i + 3] === 0 && (refData[i] || refData[i + 1] || refData[i + 2])) {
      invisibleWithRgb++;
    }
    refPre[i] = refData[i] * a;
    refPre[i + 1] = refData[i + 1] * a;
    refPre[i + 2] = refData[i + 2] * a;
    refPre[i + 3] = refData[i + 3];
  }
  return { ok: true, invisibleWithRgb };
};

window.evalSvg = async function(svgStr) {
  const img = new Image();
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  const loaded = new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
  });
  img.src = url;
  await loaded;
  candCtx.clearRect(0, 0, W, H);
  candCtx.drawImage(img, 0, 0, W, H);
  const d = candCtx.getImageData(0, 0, W, H).data;
  let ssePre = 0, saePre = 0;
  let sseRaw = 0, saeRaw = 0;
  let sseWhite = 0, saeWhite = 0;
  for (let i = 0; i < d.length; i += 4) {
    const ra = refData[i + 3], ca = d[i + 3];
    const da = ca - ra;
    const raf = ra / 255, caf = ca / 255;
    const rr = refData[i], rg = refData[i + 1], rb = refData[i + 2];
    const cr = d[i], cg = d[i + 1], cb = d[i + 2];
    // Premultiplied RGBA (canonical alpha-weighted visual error)
    const pr = cr * caf - refPre[i];
    const pg = cg * caf - refPre[i + 1];
    const pb = cb * caf - refPre[i + 2];
    ssePre += pr * pr + pg * pg + pb * pb + da * da;
    saePre += Math.abs(pr) + Math.abs(pg) + Math.abs(pb) + Math.abs(da);
    // Straight RGBA
    const dr = cr - rr, dg = cg - rg, db = cb - rb;
    sseRaw += dr * dr + dg * dg + db * db + da * da;
    saeRaw += Math.abs(dr) + Math.abs(dg) + Math.abs(db) + Math.abs(da);
    // Composited over white (RGB)
    const wr = (cr * caf + 255 * (1 - caf)) - (rr * raf + 255 * (1 - raf));
    const wg = (cg * caf + 255 * (1 - caf)) - (rg * raf + 255 * (1 - raf));
    const wb = (cb * caf + 255 * (1 - caf)) - (rb * raf + 255 * (1 - raf));
    sseWhite += wr * wr + wg * wg + wb * wb;
    saeWhite += Math.abs(wr) + Math.abs(wg) + Math.abs(wb);
  }
  const n4 = W * H * 4;
  const n3 = W * H * 3;
  const rmsePre = Math.sqrt(ssePre / n4);
  const maePre = saePre / n4;
  const psnrPre = rmsePre === 0 ? 99 : 20 * Math.log10(255 / rmsePre);
  const rmseRaw = Math.sqrt(sseRaw / n4);
  const maeRaw = saeRaw / n4;
  const psnrRaw = rmseRaw === 0 ? 99 : 20 * Math.log10(255 / rmseRaw);
  const rmseW = Math.sqrt(sseWhite / n3);
  const maeW = saeWhite / n3;
  const psnrW = rmseW === 0 ? 99 : 20 * Math.log10(255 / rmseW);
  return {
    rmse: rmsePre, mae: maePre, psnr: psnrPre,
    rmseRaw, maeRaw, psnrRaw,
    rmseWhite: rmseW, maeWhite: maeW, psnrWhite: psnrW,
  };
};

window.evalSvgBatch = async function(svgList) {
  const out = [];
  for (let i = 0; i < svgList.length; i++) {
    out.push(await window.evalSvg(svgList[i]));
  }
  return out;
};

window.renderSvgPng = async function(svgStr, size, opts = {}) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (opts.bg) {
    ctx.fillStyle = opts.bg;
    ctx.fillRect(0, 0, size, size);
  } else {
    ctx.clearRect(0, 0, size, size);
  }
  const img = new Image();
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const scale = opts.scale || 1.0;
  const drawSize = size * scale;
  const off = (size - drawSize) / 2;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, off, off, drawSize, drawSize);
  if (opts.monochromeBlack) {
    const id = ctx.getImageData(0, 0, size, size);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 0) {
        d[i] = 0; d[i + 1] = 0; d[i + 2] = 0;
        // Boost thin transparent glass strokes slightly so tray silhouette reads clearly
        d[i + 3] = Math.min(255, Math.round(Math.pow(d[i + 3] / 255, 0.7) * 255));
      }
    }
    ctx.putImageData(id, 0, 0);
  }
  return c.toDataURL('image/png').split(',')[1];
};

window.getAlphaBbox = async function(svgStr) {
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = res; img.onerror = rej;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  });
  candCtx.clearRect(0, 0, W, H);
  candCtx.drawImage(img, 0, 0, W, H);
  const d = candCtx.getImageData(0, 0, W, H).data;
  let minX = W, minY = H, maxX = -1, maxY = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (d[(y * W + x) * 4 + 3] > 2) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, minY, maxX: maxX + 1, maxY: maxY + 1 };
};

window.buildComparison = async function(svgStr, stats) {
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = res; img.onerror = rej;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  });
  candCtx.clearRect(0, 0, W, H);
  candCtx.drawImage(img, 0, 0, W, H);
  const d = candCtx.getImageData(0, 0, W, H).data;

  // Build 4x amplified diff canvas (on dark background for clarity)
  const diffC = document.createElement('canvas');
  diffC.width = W; diffC.height = H;
  const diffCtx = diffC.getContext('2d');
  const diffId = diffCtx.createImageData(W, H);
  const dd = diffId.data;
  for (let i = 0; i < d.length; i += 4) {
    const raf = refData[i + 3] / 255, caf = d[i + 3] / 255;
    const dr = Math.abs(d[i] * caf - refPre[i]);
    const dg = Math.abs(d[i + 1] * caf - refPre[i + 1]);
    const db = Math.abs(d[i + 2] * caf - refPre[i + 2]);
    const da = Math.abs(d[i + 3] - refData[i + 3]);
    const mag = (dr + dg + db + da) / 4;
    dd[i] = Math.min(255, Math.round(mag * 6));
    dd[i + 1] = Math.min(255, Math.round(Math.max(0, mag * 4 - 40)));
    dd[i + 2] = Math.min(255, Math.round(da * 3 + dr * 0.5));
    dd[i + 3] = 255;
  }
  diffCtx.putImageData(diffId, 0, 0);

  // Compose sheet: 3 panels (400x400 each + gaps) + header + multi-size preview row
  const pad = 24, gap = 20;
  const totalW = pad * 2 + W * 3 + gap * 2;
  const topH = 68;
  const panelY = topH;
  const rowY = panelY + H + 52;
  const rowH = 190;
  const totalH = rowY + rowH + pad;
  const out = document.createElement('canvas');
  out.width = totalW; out.height = totalH;
  const ctx = out.getContext('2d');

  ctx.fillStyle = '#0e0b14';
  ctx.fillRect(0, 0, totalW, totalH);

  // Title + metrics
  ctx.fillStyle = '#f2eef8';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Darkmatter Syringe SVG Optimization Report', pad, 30);
  ctx.fillStyle = '#c8c0d8';
  ctx.font = '14px monospace';
  ctx.fillText(
    'iters=' + stats.iters +
    '  PSNR(pre)=' + stats.psnr.toFixed(2) + ' dB  RMSE=' + stats.rmse.toFixed(2) + '  MAE=' + stats.mae.toFixed(2) +
    '  PSNR(white)=' + stats.psnrWhite.toFixed(2) + ' dB  bytes=' + stats.bytes,
    pad, 54
  );

  function drawChecker(x, y, w, h, cell) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#e4e4ea';
    for (let cy = 0; cy < h; cy += cell) {
      for (let cx = 0; cx < w; cx += cell) {
        if (((cx / cell) + (cy / cell)) % 2 === 1) {
          ctx.fillRect(x + cx, y + cy, Math.min(cell, w - cx), Math.min(cell, h - cy));
        }
      }
    }
  }

  // Panel labels
  const labels = [
    'Target: estrogen.png (400x400 RGBA)',
    'Chrome SVG: darkmatter-logo.svg (pure vector)',
    '4x Amplified Diff Heatmap (R=RGB err, B=Alpha err)'
  ];
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#dcd4eb';
  for (let i = 0; i < 3; i++) {
    ctx.fillText(labels[i], pad + i * (W + gap), panelY + H + 22);
  }

  // Panel 1: target
  drawChecker(pad, panelY, W, H, 16);
  ctx.drawImage(refCanvas, pad, panelY);

  // Panel 2: candidate
  drawChecker(pad + W + gap, panelY, W, H, 16);
  ctx.drawImage(candCanvas, pad + W + gap, panelY);

  // Panel 3: diff
  ctx.drawImage(diffC, pad + 2 * (W + gap), panelY);

  // Multi-size preview row (light and dark cards)
  ctx.fillStyle = '#dcd4eb';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('Multi-size Preview Row (400px scaled 140px | 128px | 48px | 32px | 16px) over light and #05000a backgrounds', pad, rowY - 12);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(pad, rowY, (totalW - pad * 2 - 20) / 2, rowH);
  ctx.fillStyle = '#05000a';
  ctx.fillRect(pad + (totalW - pad * 2 - 20) / 2 + 20, rowY, (totalW - pad * 2 - 20) / 2, rowH);

  const sizes = [
    { label: '400px', draw: 140 },
    { label: '128px', draw: 128 },
    { label: '48px', draw: 48 },
    { label: '32px', draw: 32 },
    { label: '16px', draw: 16 },
  ];
  for (let side = 0; side < 2; side++) {
    let cx = pad + side * ((totalW - pad * 2 - 20) / 2 + 20) + 28;
    const baseLine = rowY + 152;
    ctx.fillStyle = side === 0 ? '#333333' : '#cccccc';
    ctx.font = '12px monospace';
    for (const s of sizes) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, cx, baseLine - s.draw, s.draw, s.draw);
      ctx.fillText(s.label, cx, baseLine + 20);
      cx += s.draw + (s.draw >= 100 ? 32 : 28);
    }
  }

  return out.toDataURL('image/png').split(',')[1];
};
</script>
</body>
</html>`;

const server = http.createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  if (url === "/estrogen.png") {
    res.writeHead(200, { "Content-Type": "image/png" });
    res.end(targetBuf);
    return;
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(HARNESS_HTML);
});

await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const baseUrl = `http://127.0.0.1:${port}/harness.html`;

const chromeBin = [
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((p) => fs.existsSync(p));
if (!chromeBin) throw new Error("No headless Chrome binary found");

const dbgPort = 19200 + Math.floor(Math.random() * 500);
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "syringe-opt-"));
const chrome = spawn(
  chromeBin,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-extensions",
    "--disable-dev-shm-usage",
    "--no-first-run",
    `--user-data-dir=${tmpDir}`,
    `--remote-debugging-port=${dbgPort}`,
    baseUrl,
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);

let chromeStderr = "";
chrome.stderr.on("data", (d) => { chromeStderr += d.toString(); });

async function waitForWsUrl() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${dbgPort}/json/list`);
      if (r.ok) {
        const list = await r.json();
        const page = list.find((t) => t.type === "page" && t.url.includes("harness.html")) || list.find((t) => t.type === "page");
        if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Chrome CDP not ready: ${chromeStderr}`);
}

let ws;
let msgId = 1;
const pending = new Map();

function cdp(method, params = {}) {
  const id = msgId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalJs(expression) {
  const res = await cdp("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    throw new Error(`JS error: ${res.exceptionDetails.text} ${JSON.stringify(res.exceptionDetails.exception || {})}`);
  }
  return res.result?.value;
}

function cleanup() {
  try { if (ws) ws.close(); } catch {}
  try { chrome.kill("SIGKILL"); } catch {}
  try { server.close(); } catch {}
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}

process.on("exit", cleanup);

try {
  const wsUrl = await waitForWsUrl();
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.addEventListener("open", res, { once: true });
    ws.addEventListener("error", rej, { once: true });
  });
  ws.addEventListener("message", (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });

  await cdp("Runtime.enable");
  // Wait for page load + initRef
  let initRes = null;
  for (let i = 0; i < 40; i++) {
    try {
      initRes = await evalJs("window.initRef ? window.initRef() : null");
      if (initRes && initRes.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  if (!initRes || !initRes.ok) throw new Error("Failed to initialize reference canvas");
  console.log(`[init] target=${TARGET_PNG} invisibleWithRgb=${initRes.invisibleWithRgb}`);

  const paramsPath = path.join(OUT_DIR, "scratch/syringe_params.json");
  let best = { ...INIT };
  if (SKIP_OPT && fs.existsSync(paramsPath)) {
    best = { ...INIT, ...JSON.parse(fs.readFileSync(paramsPath, "utf8")) };
  }

  let iters = 0;
  let bestScore = await evalJs(`window.evalSvg(${JSON.stringify(buildSvg(best))})`);
  iters++;
  console.log(
    `[iter ${iters}] BASELINE RMSE=${bestScore.rmse.toFixed(3)} MAE=${bestScore.mae.toFixed(3)} PSNR=${bestScore.psnr.toFixed(2)} dB (white PSNR=${bestScore.psnrWhite.toFixed(2)} dB, raw PSNR=${bestScore.psnrRaw.toFixed(2)} dB)`,
  );

  // Fast deterministic PRNG for simulated annealing reproducibility
  let seed = 0x51a72e11;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  async function tryParam(key, step, lo, hi) {
    const cur = best[key];
    const up = clamp(cur + step, lo, hi);
    const dn = clamp(cur - step, lo, hi);
    const candidates = [];
    const vals = [];
    if (up !== cur) {
      candidates.push(buildSvg({ ...best, [key]: up }));
      vals.push(up);
    }
    if (dn !== cur) {
      candidates.push(buildSvg({ ...best, [key]: dn }));
      vals.push(dn);
    }
    if (!candidates.length) return false;
    const scores = await evalJs(`window.evalSvgBatch(${JSON.stringify(candidates)})`);
    iters += scores.length;
    let improved = false;
    for (let i = 0; i < scores.length; i++) {
      if (scores[i].rmse < bestScore.rmse - 1e-4) {
        best[key] = vals[i];
        bestScore = scores[i];
        improved = true;
      }
    }
    return improved;
  }

  if (!SKIP_OPT) {
    const t0 = Date.now();
    const passScales = [1.0, 0.5, 0.25, 0.125];
    for (let pi = 0; pi < passScales.length; pi++) {
      const sc = passScales[pi];
      let improvements = 0;
      for (const [key, baseStep, lo, hi] of OPT_SPEC) {
        if (MAX_ITERS > 0 && iters >= MAX_ITERS) break;
        const ok = await tryParam(key, baseStep * sc, lo, hi);
        if (ok) improvements++;
      }
      const dt = ((Date.now() - t0) / 1000).toFixed(1);
      console.log(
        `[pass ${pi + 1} scale=${sc}] iters=${iters} improved=${improvements}/${OPT_SPEC.length} RMSE=${bestScore.rmse.toFixed(3)} MAE=${bestScore.mae.toFixed(3)} PSNR=${bestScore.psnr.toFixed(2)} dB (white=${bestScore.psnrWhite.toFixed(2)} dB) [${dt}s]`,
      );
    }

    // Simulated annealing joint multi-parameter fine tuning
    let saAccepts = 0;
    let curParams = { ...best };
    let curScore = { ...bestScore };
    const batchSize = 8;
    const batches = Math.ceil(SA_STEPS / batchSize);
    for (let b = 0; b < batches; b++) {
      if (MAX_ITERS > 0 && iters >= MAX_ITERS) break;
      const t = 1 - b / Math.max(1, batches);
      const temp = 0.25 * Math.pow(0.05, 1 - t);
      const cands = [];
      const svgs = [];
      for (let j = 0; j < batchSize; j++) {
        const next = { ...curParams };
        const nMut = 1 + Math.floor(rand() * 3);
        for (let m = 0; m < nMut; m++) {
          const [key, baseStep, lo, hi] = OPT_SPEC[Math.floor(rand() * OPT_SPEC.length)];
          const delta = (rand() * 2 - 1) * baseStep * (0.15 + 0.65 * t);
          next[key] = clamp(next[key] + delta, lo, hi);
        }
        cands.push(next);
        svgs.push(buildSvg(next));
      }
      const scores = await evalJs(`window.evalSvgBatch(${JSON.stringify(svgs)})`);
      iters += scores.length;
      for (let j = 0; j < scores.length; j++) {
        const sc = scores[j];
        if (sc.rmse < bestScore.rmse - 1e-4) {
          best = cands[j];
          bestScore = sc;
          curParams = cands[j];
          curScore = sc;
          saAccepts++;
        } else if (sc.rmse < curScore.rmse || rand() < Math.exp((curScore.rmse - sc.rmse) / temp)) {
          curParams = cands[j];
          curScore = sc;
          saAccepts++;
        }
      }
    }
    const dt = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(
      `[SA] iters=${iters} accepts=${saAccepts} FINAL RMSE=${bestScore.rmse.toFixed(3)} MAE=${bestScore.mae.toFixed(3)} PSNR=${bestScore.psnr.toFixed(2)} dB (white=${bestScore.psnrWhite.toFixed(2)} dB, raw=${bestScore.psnrRaw.toFixed(2)} dB) [${dt}s]`,
    );

    fs.mkdirSync(path.dirname(paramsPath), { recursive: true });
    fs.writeFileSync(paramsPath, JSON.stringify(best, null, 2));
  }

  // Build final pure-vector SVGs
  const logoSvg = buildSvg(best, { viewBox: "0 0 400 400" });
  const logoBytes = Buffer.byteLength(logoSvg, "utf8");

  // Safety check: ZERO <image> tags and ZERO data:image embeddings
  if (/<image\b/i.test(logoSvg) || /data:image/i.test(logoSvg)) {
    throw new Error("Pure-vector check failed: forbidden raster tag found in SVG");
  }

  // Compute tight square-padded viewBox from actual Chrome-rendered alpha bbox
  const bbox = await evalJs(`window.getAlphaBbox(${JSON.stringify(logoSvg)})`);
  const bx0 = Math.max(0, bbox.minX - 2);
  const by0 = Math.max(0, bbox.minY - 2);
  const bx1 = Math.min(400, bbox.maxX + 2);
  const by1 = Math.min(400, bbox.maxY + 2);
  const tightBboxVb = `${bx0} ${by0} ${bx1 - bx0} ${by1 - by0}`;
  // Square-padded viewBox for crisp 1:1 icons and QR badge
  const pad = 4;
  const sx0 = Math.max(0, bbox.minX - pad);
  const sy0 = Math.max(0, bbox.minY - pad);
  const sx1 = Math.min(400, bbox.maxX + pad);
  const sy1 = Math.min(400, bbox.maxY + pad);
  const sq = Math.max(sx1 - sx0, sy1 - sy0);
  const cx = (sx0 + sx1) / 2;
  const cy = (sy0 + sy1) / 2;
  const tightSqVb = `${Math.max(0, Math.floor(cx - sq / 2))} ${Math.max(0, Math.floor(cy - sq / 2))} ${Math.min(400, Math.ceil(sq))} ${Math.min(400, Math.ceil(sq))}`;
  console.log(`[bbox] raw=(${bbox.minX},${bbox.minY},${bbox.maxX},${bbox.maxY}) tightViewBox="${tightBboxVb}" squareViewBox="${tightSqVb}"`);

  const markTightSvg = buildSvg(best, { viewBox: tightBboxVb });
  const faviconSvg = buildSvg(best, { viewBox: tightSqVb });

  // QR center badge: white rounded ECC-H plate with #05000a border and centered darkmatter syringe vector
  // Map tight square viewBox cleanly into inner 132x132 area inside 180x180 plate (24px margin)
  const [tvx, tvy, tvw, tvh] = tightSqVb.split(/\s+/).map(Number);
  const innerSize = 132;
  const innerScale = innerSize / Math.max(tvw, tvh);
  const tx = (180 - tvw * innerScale) / 2 - tvx * innerScale;
  const ty = (180 - tvh * innerScale) / 2 - tvy * innerScale;
  const innerSvgBody = logoSvg
    .replace(/^<svg[^>]*>/, "")
    .replace(/<\/svg>$/, "");
  const qrBadgeSvg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 180 180" fill="none">` +
      `<rect x="4" y="4" width="172" height="172" rx="34" fill="#FFFFFF" stroke="#05000a" stroke-width="6"/>` +
      `<g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${innerScale.toFixed(4)})">` +
        innerSvgBody +
      `</g>` +
    `</svg>`;

  const svgOutputs = [
    ["web/ui/brand/svg/darkmatter-logo.svg", logoSvg],
    ["web/ui/brand/svg/darkmatter-mark.svg", logoSvg],
    ["web/ui/brand/svg/darkmatter-mark-tight.svg", markTightSvg],
    ["web/ui/brand/svg/favicon.svg", faviconSvg],
    ["web/ui/brand/svg/qr-center-badge.svg", qrBadgeSvg],
  ];
  for (const [rel, content] of svgOutputs) {
    if (/<image\b/i.test(content) || /data:image/i.test(content)) {
      throw new Error(`Pure-vector check failed for ${rel}`);
    }
    fs.writeFileSync(path.join(REPO_ROOT, rel), content + "\n", "utf8");
  }
  console.log(`[svg] wrote 5 pure-vector SVGs (darkmatter-logo.svg=${logoBytes} bytes)`);

  // Save 3-panel + multi-size comparison PNG into artifact dir
  const compB64 = await evalJs(
    `window.buildComparison(${JSON.stringify(logoSvg)}, ${JSON.stringify({
      iters,
      psnr: bestScore.psnr,
      rmse: bestScore.rmse,
      mae: bestScore.mae,
      psnrWhite: bestScore.psnrWhite,
      bytes: logoBytes,
    })})`,
  );
  fs.writeFileSync(COMPARISON_PATH, Buffer.from(compB64, "base64"));
  console.log(`[comparison] wrote ${COMPARISON_PATH}`);

  // Render high-res base PNGs directly from Chrome (using square-padded mark so icons stay 1:1!)
  async function savePng(rel, size, opts = {}) {
    const b64 = await evalJs(`window.renderSvgPng(${JSON.stringify(opts.useFull ? logoSvg : faviconSvg)}, ${size}, ${JSON.stringify(opts)})`);
    const outPath = path.join(REPO_ROOT, rel);
    fs.writeFileSync(outPath, Buffer.from(b64, "base64"));
    return outPath;
  }

  // Standard transparent brand icons
  await savePng("web/ui/brand/icons/darkmatter-32x32.png", 32);
  await savePng("web/ui/brand/icons/darkmatter-48x48.png", 48);
  await savePng("web/ui/brand/icons/darkmatter-128x128.png", 128);
  await savePng("web/ui/brand/icons/darkmatter-192x192.png", 192);
  await savePng("web/ui/brand/icons/darkmatter-256x256.png", 256);
  await savePng("web/ui/brand/icons/darkmatter-512x512.png", 512);
  await savePng("web/ui/brand/icons/icon.png", 512);

  // Safe-zone #05000a icons (80% safe zone)
  await savePng("web/ui/brand/icons/darkmatter-maskable-512x512.png", 512, { bg: "#05000a", scale: 0.80 });
  await savePng("web/ui/brand/icons/apple-touch-icon.png", 180, { bg: "#05000a", scale: 0.80 });

  // Monochrome black alpha tray templates (matching existing 22x22 and 44x44)
  await savePng("web/ui/brand/icons/trayTemplate.png", 22, { monochromeBlack: true });
  await savePng("web/ui/brand/icons/trayTemplate@2x.png", 44, { monochromeBlack: true });

  // PWA icons
  await savePng("web/ui/pwa/icons/favicon-32x32.png", 32);
  await savePng("web/ui/pwa/icons/favicon-48x48.png", 48);
  await savePng("web/ui/pwa/icons/icon-192x192.png", 192);
  await savePng("web/ui/pwa/icons/icon-512x512.png", 512);
  await savePng("web/ui/pwa/icons/icon-maskable-192x192.png", 192, { bg: "#05000a", scale: 0.80 });
  await savePng("web/ui/pwa/icons/icon-maskable-512x512.png", 512, { bg: "#05000a", scale: 0.80 });
  await savePng("web/ui/pwa/icons/apple-touch-icon.png", 180, { bg: "#05000a", scale: 0.80 });

  // Convert apple-touch-icon.png to RGB (matching existing mode=RGB) and pack multi-size ICOs via Pillow
  const icon1024 = path.join(tmpDir, "darkmatter-1024.png");
  const icon1024B64 = await evalJs(`window.renderSvgPng(${JSON.stringify(faviconSvg)}, 1024, {})`);
  fs.writeFileSync(icon1024, Buffer.from(icon1024B64, "base64"));

  const pyScript = `
from PIL import Image
src = Image.open(${JSON.stringify(icon1024)}).convert("RGBA")
# Strip alpha on apple-touch-icon.png to RGB (#05000a background already baked)
for p in [
    ${JSON.stringify(path.join(REPO_ROOT, "web/ui/brand/icons/apple-touch-icon.png"))},
    ${JSON.stringify(path.join(REPO_ROOT, "web/ui/pwa/icons/apple-touch-icon.png"))},
]:
    im = Image.open(p).convert("RGB")
    im.save(p, "PNG", optimize=True)
# Save crisp multi-size ICOs
src.save(
    ${JSON.stringify(path.join(REPO_ROOT, "web/ui/brand/icons/icon.ico"))},
    format="ICO",
    sizes=[(16,16),(20,20),(24,24),(32,32),(40,40),(48,48),(64,64),(96,96),(128,128),(256,256)],
)
src.save(
    ${JSON.stringify(path.join(REPO_ROOT, "web/ui/pwa/icons/favicon.ico"))},
    format="ICO",
    sizes=[(16,16),(32,32),(48,48)],
)
print("ICOs and RGB apple-touch-icons written ok")
`;
  execFileSync("python3", ["-c", pyScript], { stdio: "inherit" });
  console.log("[done] all SVGs, PNGs, ICOs, and comparison sheet generated.");
} finally {
  cleanup();
}
