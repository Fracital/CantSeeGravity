#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

const shellHydrate = read("web/ui/shell/shell_hydrate.js");
const shellAppend = read("web/ui/shell/shell_append.css");
const buildShell = read("web/ui/shell/build_shell.mjs");
const contextMenus = read("web/ui/menus/context_menus.js");
const menusAppend = read("web/ui/menus/menus_append.css");
const composer = read("web/ui/composer/composer.js");
const settingsModal = read("web/ui/settings/settings_modal.js");
const settingsAppend = read("web/ui/settings/settings_append.css");
const sidebar = read("web/ui/sidebar/sidebar.js");
const holidaySnow = read("web/ui/motion/holiday_snow.js");

assert.ok(shellHydrate.includes("Search Jails"), "Jails picker must have Search Jails input");
assert.ok(shellHydrate.includes("JAIL_SHIELD_OFF_SVG"), "No Jail must use shield-slash SVG icon");
assert.ok(shellHydrate.includes("New Jail"), "Jails picker must have New Jail action");
assert.ok(shellHydrate.includes("Jail settings"), "Jail row must have hover settings gear button");
assert.ok(!shellHydrate.includes("Manage Firejail Sandboxes"), "Manage Firejail Sandboxes must be removed");
assert.ok(!buildShell.includes("This Computer"), "build_shell.mjs must not hardcode This Computer");

assert.ok(contextMenus.includes("repositionOpenSubmenus"), "context_menus.js must reposition open submenus on resize");
assert.ok(contextMenus.includes("ResizeObserver"), "context_menus.js must observe layout resizes");
assert.ok(composer.includes("ResizeObserver"), "composer.js must observe layout resizes");
assert.ok(shellHydrate.includes("ResizeObserver"), "shell_hydrate.js must observe layout resizes for pickers");
assert.ok(menusAppend.includes("csgMenuSlideIn"), "menus_append.css must define dropdown open animation");
assert.ok(menusAppend.includes("prefers-reduced-motion"), "menus_append.css must respect reduced motion");

assert.ok(settingsModal.includes("jail:__new__"), "Settings sidebar must include + New Jail row");
assert.ok(settingsModal.includes("renderJailDetailPane"), "Settings must render dedicated jail detail pane");
assert.ok(settingsAppend.includes("font-weight: 350"), "Settings active tab must keep steady font-weight 350");
assert.ok(shellAppend.includes("font-weight: 350"), "Main sidebar active tab must keep steady font-weight 350");
assert.ok(sidebar.includes("syncActiveNavButtons"), "sidebar.js must keep active nav button state synced");

assert.ok(shellAppend.includes("--dm-text-xs: 11px"), "shell_append.css must define canonical --dm-text-xs: 11px");
assert.ok(shellAppend.includes("--dm-text-sm: 12px"), "shell_append.css must define canonical --dm-text-sm: 12px");
assert.ok(shellAppend.includes("--dm-text-base: 14px"), "shell_append.css must define canonical --dm-text-base: 14px");
assert.ok(!/font-size\s*:\s*[^;]*!important/.test(shellAppend), "shell_append.css must not use hardcoded font-size !important");

assert.ok(buildShell.includes("data-csg-prepaint"), "build_shell.mjs must set data-csg-prepaint for zero-CLS reload");
assert.ok(buildShell.includes("No conversations"), "build_shell.mjs must SSR No conversations on byte 1");
assert.ok(buildShell.includes("toggle-fullscreen-btn"), "build_shell.mjs must include top-right Fullscreen button");
assert.ok(buildShell.includes("padding-right: 72px"), "#agy-header must leave 72px for Usage + Fullscreen + Side Panel buttons without overlap");
assert.ok(shellAppend.includes("gap: 4px !important"), "tabstrip actions must share exact 4px gap");
assert.ok(!shellAppend.includes('body[data-font-loaded="google-sans-flex"]'), "post-load font-weight shift must be removed");

assert.ok(holidaySnow.includes("ResizeObserver") || holidaySnow.includes("schedule"), "holiday_snow.js must stay active");

console.log("[PASS] test_ui_parity_invariants.mjs: all parity invariants verified");
