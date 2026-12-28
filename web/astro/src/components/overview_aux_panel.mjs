/*
 * Pure SSR HTML renderers and compact binary ArrayBuffer/DataView state codec
 * for the Overview pane and Aux launcher/search pane.
 *
 * Verbatim Antigravity 2.43.1 DOM tags, data-testid attributes, and Tailwind
 * classes extracted from parity/dom/live_rip/aux_panel.html and
 * parity/reverse/bundles/main.js (Hqe, uqe, xqe, Cqe, pGe, $Fe, uGe).
 * Zero JSON serialization on the hot path; strict HTML escaping on all
 * user-controlled text and attributes. Plain ASCII punctuation only.
 */

const MAGIC_0 = 0x43; /* C */
const MAGIC_1 = 0x53; /* S */
const MAGIC_2 = 0x47; /* G */
const MAGIC_3 = 0x4f; /* O */
const WIRE_VERSION = 1;
const FIXED_HEADER_BYTES = 26;

const F0_OVERVIEW_OPEN = 1 << 0;
const F0_AUX_OPEN = 1 << 1;
const F0_CUSTOMIZE_OPEN = 1 << 2;
const F0_PLUGINS_OPEN = 1 << 3;
const F0_SUBAGENTS_EXPANDED = 1 << 4;
const F0_TASKS_EXPANDED = 1 << 5;
const F0_GOALS_EXPANDED = 1 << 6;
const F0_ARTIFACTS_EXPANDED = 1 << 7;

const F1_SHOW_ALL_SUBAGENTS = 1 << 0;
const F1_SHOW_ALL_TASKS = 1 << 1;
const F1_SHOW_ALL_GOALS = 1 << 2;
const F1_SHOW_ALL_ARTIFACTS = 1 << 3;
const F1_LAUNCHER_IS_CHAT = 1 << 4;
const F1_LAUNCHER_AUTOFOCUS = 1 << 5;
const F1_LAUNCHER_HAS_STEPS = 1 << 6;

const SEC_REVIEW = 1 << 0;
const SEC_FILES = 1 << 1;
const SEC_TERMINAL = 1 << 2;
const SEC_PLUGINS = 1 << 3;
const SEC_SUBAGENTS = 1 << 4;
const SEC_TASKS = 1 << 5;
const SEC_GOALS = 1 << 6;
const SEC_ARTIFACTS = 1 << 7;
const SEC_ALL_MASK = 0xff;

const SUB_FLAG_RUNNING = 1 << 0;
const SUB_FLAG_WAITING = 1 << 1;

const TASK_FLAG_RUNNING = 1 << 0;
const TASK_FLAG_HAS_REMAINING = 1 << 1;

const GOAL_FLAG_ACTIVE = 1 << 0;

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: true });

export const OVERVIEW_SECTION_ITEMS = Object.freeze([
  { key: "review", label: "Review", bit: SEC_REVIEW },
  { key: "files", label: "Files", bit: SEC_FILES },
  { key: "terminal", label: "Terminal", bit: SEC_TERMINAL },
  { key: "plugins", label: "Plugins", bit: SEC_PLUGINS },
  { key: "subagents", label: "Subagents", bit: SEC_SUBAGENTS },
  { key: "backgroundTasks", label: "Background Tasks", bit: SEC_TASKS },
  { key: "goals", label: "Goals", bit: SEC_GOALS },
  { key: "artifacts", label: "Artifacts", bit: SEC_ARTIFACTS },
]);

const ROW_CLASS =
  "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring py-1.5 min-h-[calc(1lh+0.75rem)] group relative px-2 select-none bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground focus-visible:bg-secondary focus-visible:text-foreground has-[:focus-visible]:bg-secondary has-[:focus-visible]:text-foreground cursor-pointer";

const SECTION_BTN_CLASS =
  "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5 group cursor-pointer";

const SECTION_CHEVRON_CLASS =
  "shrink-0 text-muted-foreground group-hover:text-secondary-foreground transition-[color,opacity,transform] duration-150 can-hover:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 transition-opacity";

const LAUNCHER_CARD_BASE_CLASS =
  "flex py-1.5 w-full items-center gap-2 rounded-lg border-none bg-transparent px-3 text-left text-secondary-foreground outline-none";

const LAUNCHER_CARD_ENABLED_CLASS =
  `${LAUNCHER_CARD_BASE_CLASS} cursor-pointer hover:bg-muted hover:text-foreground`;

const LAUNCHER_CARD_DISABLED_CLASS =
  `${LAUNCHER_CARD_BASE_CLASS} cursor-default opacity-50`;

const SVG_CHEVRON_PATH =
  "M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z";

const SVG_MORE_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="outline-none"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path></svg>';

const SVG_MORE_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="outline-none"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path></svg>';

const SVG_SEARCH_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"><path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"></path></svg>';

const SVG_CLOSE_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

const SVG_REVIEW =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-280q0,0 0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85v180v367.69q0,4.62 0,8.46t0,3.85Z"></path></svg>';

const SVG_FILES =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z"></path></svg>';

const SVG_DESCRIPTION =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-75"><path d="M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z"></path></svg>';

const SVG_TERMINAL =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="shrink-0"><path fill-rule="evenodd" clip-rule="evenodd" d="M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z" fill="currentColor"></path><path d="M11.25 15.8122C11.0375 15.8122 10.8594 15.7403 10.7158 15.5965C10.5719 15.4526 10.5 15.2745 10.5 15.062C10.5 14.8493 10.5719 14.6712 10.7158 14.5277C10.8594 14.384 11.0375 14.3122 11.25 14.3122H15.25C15.4625 14.3122 15.6406 14.3841 15.7842 14.528C15.9281 14.6718 16 14.85 16 15.0625C16 15.2751 15.9281 15.4532 15.7842 15.5967C15.6406 15.7404 15.4625 15.8122 15.25 15.8122H11.25Z" fill="currentColor"></path><path d="M7.223 8.49222L8.72689 9.99995L7.22795 11.4915C7.07928 11.6401 7.00495 11.8167 7.00495 12.0212C7.00495 12.2257 7.07928 12.4023 7.22795 12.551C7.37661 12.6996 7.5517 12.774 7.7532 12.774C7.95453 12.774 8.1307 12.6996 8.2817 12.551L10.2076 10.6327C10.3883 10.4519 10.4786 10.2409 10.4786 9.99995C10.4786 9.75895 10.3883 9.54803 10.2076 9.3672L8.27675 7.43272C8.12575 7.28405 7.94959 7.20972 7.74825 7.20972C7.54675 7.20972 7.37166 7.28405 7.223 7.43272C7.07433 7.58138 7 7.75797 7 7.96247C7 8.16697 7.07433 8.34355 7.223 8.49222Z" fill="currentColor"></path></svg>';

const SVG_PLUGINS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z"></path></svg>';

const SVG_SIDE_QUESTION =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M120-160v-640q0-24.75 17.63-42.37T180-860h600q24.75,0 42.37,17.63T840-800v480q0,24.75-17.63,42.37T780-260H220L120-160Zm80-160h580v-480H180v500l20-20Z"></path></svg>';

const SVG_SCHEDULE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M582-298 440-440v-200h80v167l118 118-56 57ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Z"></path></svg>';

const SVG_STOP =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"></path></svg>';

const SVG_GOAL_RING =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 animate-spin opacity-50"><path d="M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z"></path></svg>';

const SVG_CHECK_SM =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M382-253.85L168.62-467.23l42.77-42.77L382-339.38L748.62-706l42.77,42.77L382-253.85Z"></path></svg>';

/* Verbatim SVG from parity/dom/live_rip/aux_panel.html [data-testid="toggle-aux-sidebar"] */
const SVG_AUX_TOGGLE_18 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Zm60,0H747.69q4.62,0 8.46,0t3.85,0t-3.85,0t-8.46,0H640Z"></path></svg>';

const DEFAULT_OVERVIEW_PLUGINS = Object.freeze([
  { id: "android-compose-preview", title: "Android Compose Preview", auxKind: "" },
  { id: "android-device-hub", title: "Android Device Hub", auxKind: "" },
  { id: "hotbox", title: "Hotbox", auxKind: "Hotbox" },
  { id: "swarm", title: "Swarm", auxKind: "Swarm" },
]);

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  let out = "";
  let last = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    let rep = "";
    if (ch === 38) rep = "&amp;";
    else if (ch === 60) rep = "&lt;";
    else if (ch === 62) rep = "&gt;";
    else if (ch === 34) rep = "&quot;";
    else if (ch === 39) rep = "&#39;";
    else if (ch === 96) rep = "&#96;";
    else continue;
    if (i > last) out += str.slice(last, i);
    out += rep;
    last = i + 1;
  }
  return last === 0 ? str : (last < str.length ? out + str.slice(last) : out);
}

function clampUint16(value) {
  const n = Math.floor(Number(value) || 0);
  if (n <= 0) return 0;
  if (n >= 0xffff) return 0xffff;
  return n;
}

function clampUint32(value) {
  const n = Math.floor(Number(value) || 0);
  if (n <= 0) return 0;
  if (n >= 0xffffffff) return 0xffffffff;
  return n;
}

function defaultVisibleSections() {
  return {
    review: true,
    files: true,
    terminal: true,
    plugins: true,
    subagents: true,
    backgroundTasks: true,
    goals: true,
    artifacts: true,
  };
}

function normalizeVisibleSections(raw) {
  const base = defaultVisibleSections();
  if (!raw || typeof raw !== "object") return base;
  for (const item of OVERVIEW_SECTION_ITEMS) {
    if (typeof raw[item.key] === "boolean") {
      base[item.key] = raw[item.key];
    }
  }
  return base;
}

function normalizePlugin(p) {
  if (!p || typeof p !== "object") return null;
  const title = String(p.title ?? p.name ?? p.id ?? "").trim();
  const id = String(p.id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, "-")).trim() || "plugin";
  const auxKind = String(p.auxKind ?? "").trim();
  return { id, title: title || id, auxKind };
}

function normalizeSubagent(a) {
  if (!a || typeof a !== "object") return null;
  const id = String(a.id ?? a.cascadeId ?? "subagent").trim() || "subagent";
  const title = String(a.title ?? a.name ?? id).trim() || id;
  const state = String(a.state ?? a.status ?? (a.running ? "running" : "done")).trim().toLowerCase();
  const running = state === "working" || state === "running" || a.running === true;
  const waiting = !running && state === "waiting";
  return { id, title, state: running ? "running" : (waiting ? "waiting" : (state || "done")), running, waiting };
}

function normalizeBackgroundTask(t) {
  if (!t || typeof t !== "object") return null;
  const id = String(t.id ?? t.taskId ?? "task").trim() || "task";
  const label = String(t.label ?? t.title ?? t.command ?? t.name ?? id).trim() || id;
  const cronLabel = String(t.cronLabel ?? t.cron_label ?? t.cron ?? t.cronExpr ?? t.schedule_cron ?? "").trim();
  const kindRaw = String(t.kind ?? (cronLabel ? "cron" : "command")).trim().toLowerCase();
  const kind = kindRaw || (cronLabel ? "cron" : "command");
  const statusRaw = String(t.status ?? (t.running ? "running" : (cronLabel ? "scheduled" : "done"))).trim().toLowerCase();
  const running = t.running === true || statusRaw === "running";
  const remRaw = t.remainingSec ?? t.remaining_sec;
  const hasRemaining = typeof remRaw === "number" && Number.isFinite(remRaw) && remRaw >= 0;
  const remainingSec = hasRemaining ? clampUint32(Math.ceil(remRaw)) : 0;
  return {
    id,
    label,
    kind,
    status: statusRaw || (running ? "running" : "done"),
    cronLabel,
    running,
    hasRemaining,
    remainingSec,
  };
}

function normalizeGoal(g) {
  if (!g || typeof g !== "object") return null;
  const id = String(g.id ?? "goal").trim() || "goal";
  const text = String(g.text ?? g.goal ?? g.title ?? g.name ?? g.summary ?? id).trim() || id;
  const done =
    g.done === true ||
    g.completed === true ||
    g.status === "done" ||
    g.status === "completed" ||
    g.status === "cancelled" ||
    g.active === false;
  return { id, text, active: !done };
}

function normalizeArtifact(a) {
  if (!a || typeof a !== "object") return null;
  const uri = String(a.uri ?? a.path ?? "").trim();
  const id = String(a.id ?? a.name ?? uri ?? "artifact").trim() || "artifact";
  const title = String(a.title ?? a.name ?? a.displayName ?? id).trim() || id;
  const summary = String(a.summary ?? a.description ?? "").trim();
  return { id, title, uri, summary };
}

function normalizeSearchResult(r) {
  if (!r || typeof r !== "object") return null;
  const key = String(r.key ?? r.id ?? "result").trim() || "result";
  const group = String(r.group ?? "Files").trim() || "Files";
  const label = String(r.label ?? r.title ?? key).trim() || key;
  const detail = String(r.detail ?? r.path ?? "").trim();
  return { key, group, label, detail };
}

export function normalizeOverviewAuxState(raw = {}) {
  const s = raw && typeof raw === "object" ? raw : {};
  const rev = s.review && typeof s.review === "object" ? s.review : null;
  const reviewAdditions = clampUint32(rev ? (rev.additions ?? rev.added ?? 0) : (s.reviewAdditions ?? s.review_added ?? 0));
  const reviewDeletions = clampUint32(rev ? (rev.deletions ?? rev.deleted ?? rev.removed ?? 0) : (s.reviewDeletions ?? s.review_removed ?? 0));

  const plugins = (Array.isArray(s.plugins) ? s.plugins : []).map(normalizePlugin).filter(Boolean);
  const subagents = (Array.isArray(s.subagents) ? s.subagents : []).map(normalizeSubagent).filter(Boolean);
  const rawTasks = Array.isArray(s.backgroundTasks) ? s.backgroundTasks : (Array.isArray(s.background_tasks) ? s.background_tasks : []);
  const backgroundTasks = rawTasks.map(normalizeBackgroundTask).filter(Boolean);
  const goals = (Array.isArray(s.goals) ? s.goals : []).map(normalizeGoal).filter(Boolean);
  const artifacts = (Array.isArray(s.artifacts) ? s.artifacts : []).map(normalizeArtifact).filter(Boolean);
  const searchResults = (Array.isArray(s.searchResults) ? s.searchResults : []).map(normalizeSearchResult).filter(Boolean);

  const subagentsTotal = clampUint16(Math.max(Number(s.subagentsTotal ?? s.subagents_total ?? 0) || 0, subagents.length));
  const tasksTotal = clampUint16(Math.max(Number(s.backgroundTasksTotal ?? s.tasksTotal ?? s.background_tasks_total ?? 0) || 0, backgroundTasks.length));
  const goalsTotal = clampUint16(Math.max(Number(s.goalsTotal ?? s.goals_total ?? 0) || 0, goals.length));
  const artifactsTotal = clampUint16(Math.max(Number(s.artifactsTotal ?? s.artifacts_total ?? 0) || 0, artifacts.length));

  const launcherMode = String(s.launcherMode ?? (s.launcherIsChat ? "chat" : "home")).toLowerCase() === "chat" ? "chat" : "home";

  return {
    overviewOpen: s.overviewOpen !== undefined ? Boolean(s.overviewOpen) : (s.open !== undefined ? Boolean(s.open) : true),
    auxOpen: Boolean(s.auxOpen ?? false),
    customizeOpen: Boolean(s.customizeOpen ?? false),
    pluginsOpen: Boolean(s.pluginsOpen ?? false),
    subagentsExpanded: s.subagentsExpanded !== undefined ? Boolean(s.subagentsExpanded) : true,
    tasksExpanded: s.tasksExpanded !== undefined ? Boolean(s.tasksExpanded) : true,
    goalsExpanded: s.goalsExpanded !== undefined ? Boolean(s.goalsExpanded) : true,
    artifactsExpanded: s.artifactsExpanded !== undefined ? Boolean(s.artifactsExpanded) : true,
    showAllSubagents: Boolean(s.showAllSubagents ?? false),
    showAllTasks: Boolean(s.showAllTasks ?? false),
    showAllGoals: Boolean(s.showAllGoals ?? false),
    showAllArtifacts: Boolean(s.showAllArtifacts ?? false),
    visibleSections: normalizeVisibleSections(s.visibleSections),
    reviewAdditions,
    reviewDeletions,
    reviewDetail: String(s.reviewDetail ?? "").trim(),
    subagentsTotal,
    tasksTotal,
    goalsTotal,
    artifactsTotal,
    activeTabId: String(s.activeTabId ?? "newTab__empty").trim() || "newTab__empty",
    launcherMode,
    launcherAutoFocus: s.launcherAutoFocus !== undefined ? Boolean(s.launcherAutoFocus) : true,
    launcherHasSteps: s.launcherHasSteps !== undefined ? Boolean(s.launcherHasSteps) : true,
    searchQuery: String(s.searchQuery ?? ""),
    activeSearchIndex: clampUint16(s.activeSearchIndex ?? 0),
    plugins,
    subagents,
    backgroundTasks,
    goals,
    artifacts,
    searchResults,
  };
}

function mergeOverviewPlugins(plugins) {
  const seen = new Set();
  const merged = [];
  const addItem = (p) => {
    if (!p || typeof p !== "object") return;
    const title = String(p.title || p.id || "").trim();
    const id = String(p.id || title.toLowerCase().replace(/[^a-z0-9]+/g, "-")).trim() || "plugin";
    const key = title.toLowerCase() || id.toLowerCase();
    if (!key || seen.has(key)) return;
    seen.add(key);
    merged.push({ id, title: title || id, auxKind: p.auxKind || "" });
  };
  for (const d of DEFAULT_OVERVIEW_PLUGINS) addItem(d);
  if (Array.isArray(plugins)) {
    for (const p of plugins) addItem(p);
  }
  return merged;
}

function renderCollapsibleWrap(key, expanded, innerHtml) {
  return (
    `<div data-overview-collapse="${escapeHtml(key)}" data-expanded="${expanded ? "true" : "false"}" aria-hidden="${expanded ? "false" : "true"}" ` +
    `style="display: grid; grid-template-rows: ${expanded ? "1fr" : "0fr"}; opacity: ${expanded ? "1" : "0"}; transition: grid-template-rows 200ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)), opacity 180ms ease; overflow: hidden;">` +
    `<div style="min-height: 0; overflow: hidden;">${innerHtml}</div>` +
    "</div>"
  );
}

export function renderReviewDiffStatsHtml(additions, deletions) {
  const add = clampUint32(additions);
  const del = clampUint32(deletions);
  if (!add && !del) return "";
  const aria = `${add} lines added, ${del} lines removed`;
  const addSpan = add ? `<span aria-hidden="true" class="text-green-500">+${add}</span>` : "";
  const delSpan = del ? `<span aria-hidden="true" class="text-red-500">-${del}</span>` : "";
  return `<span data-testid="overview-panel-row-review-diff-stats" role="img" aria-label="${escapeHtml(aria)}" class="inline-flex items-center gap-1 tabular-nums whitespace-nowrap text-sm">${addSpan}${delSpan}</span>`;
}

export function renderSubagentRowHtml(rawAgent) {
  const agent = normalizeSubagent(rawAgent);
  if (!agent) return "";
  const id = escapeHtml(agent.id);
  const label = agent.title.startsWith("Swarm Worker") ? agent.title : `Swarm Worker (${agent.title})`;
  const active = agent.running || agent.waiting;

  const dotGrid = agent.running
    ? '<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-70" data-testid="status-loading-spinner" style="width: 16px; height: 16px; grid-template-columns: repeat(2, 4px); gap: 2px;">' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out 0s infinite normal none running agentStateDot;"></span>' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -1.05s infinite normal none running agentStateDot;"></span>' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.35s infinite normal none running agentStateDot;"></span>' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.7s infinite normal none running agentStateDot;"></span>' +
      "</span>"
    : `<span aria-hidden="true" class="grid place-content-center shrink-0 ${active ? "opacity-60" : "opacity-45"}" data-agent-state-grid="idle" style="width: 16px; height: 16px; grid-template-columns: repeat(2, 4px); gap: 2px;">` +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px;"></span>' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px;"></span>' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px;"></span>' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px;"></span>' +
      "</span>";

  const stopAction = active
    ? '<div class="shrink-0 ml-auto flex items-center gap-0.5 pl-2 z-10">' +
      `<button type="button" data-testid="subagent-stop" data-subagent-id="${id}" aria-label="Stop Subagent" class="flex items-center justify-center cursor-pointer transition-colors rounded-md text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground hover:bg-border/50 p-1">${SVG_STOP}</button>` +
      "</div>"
    : "";

  return (
    '<div class="flex flex-col w-full">' +
    '<div class="flex w-full items-center gap-0.5">' +
    `<div data-cascade-id="${id}" data-testid="subagent-node" class="${ROW_CLASS} agy-hover-row min-w-0 overflow-hidden flex-1" role="button" tabindex="0">` +
    dotGrid +
    `<span class="agy-hover-label min-w-0 truncate flex-1">${escapeHtml(label)}</span>` +
    stopAction +
    "</div></div></div>"
  );
}

export function renderBackgroundTaskRowHtml(rawTask) {
  const task = normalizeBackgroundTask(rawTask);
  if (!task) return "";
  const id = escapeHtml(task.id);
  const title = escapeHtml(task.label);
  const kind = escapeHtml(task.kind);
  const isCron = task.kind === "cron" || task.cronLabel.length > 0;
  const iconSvg = isCron ? SVG_SCHEDULE : SVG_TERMINAL;

  const cronBadgeHtml = task.cronLabel
    ? `<span data-testid="task-cron-label" class="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground whitespace-nowrap leading-none">${escapeHtml(task.cronLabel)}</span>`
    : "";

  const trailingText = task.hasRemaining
    ? `${task.remainingSec}s left`
    : escapeHtml(task.status || (task.running ? "running" : "done"));

  const deadlineHtml = (task.running && task.hasRemaining)
    ? `<span data-testid="task-deadline-remaining" class="text-muted-foreground whitespace-nowrap tabular-nums shrink-0" data-task-remaining="${task.remainingSec}">${trailingText}</span>`
    : `<span class="text-muted-foreground whitespace-nowrap tabular-nums shrink-0">${trailingText}</span>`;

  const cancelBtn = (task.running || isCron)
    ? '<div class="can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100 agy-hover-actions absolute top-0 bottom-0 right-0 flex items-center pr-2 pl-4 rounded-r-lg z-10" style="background: linear-gradient(to right, transparent 0%, var(--secondary) 25%);">' +
      `<button type="button" data-task-cancel-id="${id}" title="Cancel Background Task" aria-label="Cancel Background Task" class="flex items-center justify-center cursor-pointer transition-colors rounded-md text-muted-foreground hover:text-foreground hover:bg-border/50 p-1">${SVG_STOP}</button>` +
      "</div>"
    : "";

  return (
    `<div data-testid="background-task-row" data-task-id="${id}" data-task-kind="${kind}" role="button" tabindex="0" class="${ROW_CLASS} agy-hover-row">` +
    `<span class="shrink-0 opacity-70">${iconSvg}</span>` +
    `<span class="agy-hover-label truncate flex-1 min-w-0 font-mono text-xs">${title}</span>` +
    cronBadgeHtml +
    deadlineHtml +
    cancelBtn +
    "</div>"
  );
}

export function renderGoalRowHtml(rawGoal) {
  const goal = normalizeGoal(rawGoal);
  if (!goal) return "";
  const id = escapeHtml(goal.id);
  const title = escapeHtml(goal.text);
  return (
    `<button type="button" data-testid="accumulated-item-all_goals" data-goal-id="${id}" data-goal-active="${goal.active ? "true" : "false"}" title="${title}" class="${ROW_CLASS}">` +
    (goal.active ? SVG_GOAL_RING : `<span class="shrink-0 opacity-70 inline-flex items-center">${SVG_CHECK_SM}</span>`) +
    `<span class="agy-hover-label truncate flex-1 min-w-0">${title}</span>` +
    "</button>"
  );
}

export function renderArtifactRowHtml(rawArtifact) {
  const art = normalizeArtifact(rawArtifact);
  if (!art) return "";
  const id = escapeHtml(art.id);
  const title = escapeHtml(art.title);
  const uri = escapeHtml(art.uri);
  return (
    `<button type="button" data-testid="artifact-row" data-artifact-id="${id}" data-artifact-uri="${uri}" data-artifact-title="${title}" title="${title}" class="${ROW_CLASS}">` +
    SVG_DESCRIPTION +
    `<span class="agy-hover-label truncate flex-1 min-w-0">${title}</span>` +
    "</button>"
  );
}

export function renderOverviewPanelHtml(rawState = {}) {
  const s = normalizeOverviewAuxState(rawState);
  const sec = s.visibleSections;

  const activeRealSubs = s.subagents.filter((a) => {
    const isActive = a.running || a.waiting;
    return isActive && !a.title.toLowerCase().includes("(self)");
  });
  const visibleSubs = s.showAllSubagents ? s.subagents : activeRealSubs.slice(0, 6);
  const subagentRows = visibleSubs.length > 0
    ? visibleSubs.map(renderSubagentRowHtml).join("")
    : '<div class="text-muted-foreground text-sm px-2">No active subagents</div>';
  const seeAllSubsBtn = (s.subagents.length > visibleSubs.length || s.subagentsTotal > visibleSubs.length)
    ? `<button type="button" data-overview-see-all="true" aria-expanded="${s.showAllSubagents ? "true" : "false"}" class="inline-flex min-h-7 items-center py-1 text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none text-left transition-colors pl-2 pr-2">${s.showAllSubagents ? "Show less" : "See all"}</button>`
    : "";

  const runningTasks = s.backgroundTasks.filter((t) => t && (t.running === true || String(t.status || "").toLowerCase() === "running"));
  const visibleTasks = s.showAllTasks
    ? s.backgroundTasks
    : (runningTasks.length > 0 ? runningTasks.slice(0, 3) : s.backgroundTasks.slice(0, 2));
  const taskRows = visibleTasks.length > 0
    ? visibleTasks.map(renderBackgroundTaskRowHtml).join("")
    : '<div class="text-muted-foreground text-sm px-2">No background tasks</div>';
  const seeAllTasksBtn = (s.backgroundTasks.length > visibleTasks.length || s.tasksTotal > visibleTasks.length)
    ? `<button type="button" data-overview-tasks-see-all="true" aria-expanded="${s.showAllTasks ? "true" : "false"}" class="inline-flex min-h-7 items-center py-1 text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none text-left transition-colors pl-2 pr-2">${s.showAllTasks ? "Show less" : "See all"}</button>`
    : "";

  const sortedGoals = s.goals.slice().sort((a, b) => (a.active && !b.active ? -1 : (!a.active && b.active ? 1 : 0)));
  const visibleGoals = s.showAllGoals ? sortedGoals : sortedGoals.slice(0, 1);
  const seeAllGoalsBtn = (sortedGoals.length > 1 || s.goalsTotal > visibleGoals.length)
    ? `<button type="button" data-overview-goals-see-all="true" aria-expanded="${s.showAllGoals ? "true" : "false"}" class="inline-flex min-h-7 items-center py-1 text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none text-left transition-colors pl-2 pr-2">${s.showAllGoals ? "Show less" : "See all"}</button>`
    : "";

  const visibleArtifacts = s.showAllArtifacts ? s.artifacts : s.artifacts.slice(0, 5);
  const seeAllArtifactsBtn = (s.artifacts.length > 5 || s.artifactsTotal > visibleArtifacts.length)
    ? `<button type="button" data-overview-artifacts-see-all="true" aria-expanded="${s.showAllArtifacts ? "true" : "false"}" class="inline-flex min-h-7 items-center py-1 text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none text-left transition-colors pl-2 pr-2">${s.showAllArtifacts ? "Show less" : "See all"}</button>`
    : "";

  const diffStatsHtml = renderReviewDiffStatsHtml(s.reviewAdditions, s.reviewDeletions);
  const detailHtml = diffStatsHtml || escapeHtml(s.reviewDetail);

  const subChevron = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${SECTION_CHEVRON_CLASS}${s.subagentsExpanded ? " rotate-90" : ""}"><path d="${SVG_CHEVRON_PATH}"></path></svg>`;
  const taskChevron = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${SECTION_CHEVRON_CLASS}${s.tasksExpanded ? " rotate-90" : ""}"><path d="${SVG_CHEVRON_PATH}"></path></svg>`;
  const goalsChevron = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${SECTION_CHEVRON_CLASS}${s.goalsExpanded ? " rotate-90" : ""}"><path d="${SVG_CHEVRON_PATH}"></path></svg>`;
  const artifactsChevron = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="${SECTION_CHEVRON_CLASS}${s.artifactsExpanded ? " rotate-90" : ""}"><path d="${SVG_CHEVRON_PATH}"></path></svg>`;
  const pluginsChevron = `<div class="ml-auto flex items-center justify-center shrink-0 text-muted-foreground transition-transform duration-150${s.pluginsOpen ? " rotate-90" : ""}" style="width: 14px; height: 14px;"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="${SVG_CHEVRON_PATH}"></path></svg></div>`;

  const navRows = [
    sec.review
      ? `<button data-testid="overview-panel-row-review" data-overview-nav="Review" class="${ROW_CLASS}" type="button">${SVG_REVIEW}<span class="agy-hover-label min-w-0 flex-1 truncate">Review</span><span data-testid="overview-panel-row-review-detail" class="empty:hidden min-w-0 flex-1 basis-0 truncate text-muted-foreground">${detailHtml}</span></button>`
      : "",
    sec.files
      ? `<button data-testid="overview-panel-row-files" data-overview-nav="Files" class="${ROW_CLASS}" type="button">${SVG_FILES}<span class="agy-hover-label min-w-0 flex-1 truncate">Files</span></button>`
      : "",
    sec.terminal
      ? `<button data-testid="overview-panel-row-terminal" data-overview-nav="Terminal" class="${ROW_CLASS}" type="button">${SVG_TERMINAL}<span class="agy-hover-label min-w-0 flex-1 truncate">Terminal</span></button>`
      : "",
    sec.plugins
      ? `<button type="button" tabindex="0" aria-haspopup="menu" data-no-drag="" data-testid="overview-panel-row-plugins" data-overview-nav="Plugins" class="${ROW_CLASS}" aria-expanded="${s.pluginsOpen ? "true" : "false"}">${SVG_PLUGINS}<span class="agy-hover-label min-w-0 flex-1 truncate">Plugins</span>${pluginsChevron}</button>`
      : "",
  ].join("");

  const subagentsSection = sec.subagents
    ? '<div class="p-1" data-overview-subagents-section="true">' +
      `<button type="button" data-overview-subagents-toggle="true" aria-expanded="${s.subagentsExpanded ? "true" : "false"}" class="${SECTION_BTN_CLASS}"><span class="agy-hover-label text-sm opacity-50 font-medium select-none group-hover:opacity-100 transition-opacity">Subagents</span><span class="text-[10px] font-medium opacity-50 bg-border rounded-full px-1.5 py-0.5 leading-none group-hover:opacity-100 transition-opacity" data-overview-subagents-count="">${s.subagentsTotal}</span>${subChevron}</button>` +
      renderCollapsibleWrap("subagents", s.subagentsExpanded, `<div class="flex flex-col gap-px" data-overview-subagents="true">${subagentRows}</div>${seeAllSubsBtn}`) +
      "</div>"
    : "";

  const tasksSection = sec.backgroundTasks
    ? '<div class="p-1" data-overview-tasks-section="true">' +
      `<button type="button" data-overview-tasks-toggle="true" aria-expanded="${s.tasksExpanded ? "true" : "false"}" class="${SECTION_BTN_CLASS}"><span class="agy-hover-label text-sm opacity-50 font-medium select-none group-hover:opacity-100 transition-opacity">Background Tasks</span><span class="text-[10px] font-medium opacity-50 bg-border rounded-full px-1.5 py-0.5 leading-none group-hover:opacity-100 transition-opacity" data-overview-tasks-count="">${s.tasksTotal}</span>${taskChevron}</button>` +
      renderCollapsibleWrap("backgroundTasks", s.tasksExpanded, `<div class="flex flex-col gap-px" data-overview-tasks-list="true">${taskRows}</div>${seeAllTasksBtn}`) +
      "</div>"
    : "";

  const goalsSection = sec.goals && (sortedGoals.length > 0 || s.goalsTotal > 0)
    ? '<div class="p-1" data-overview-goals-section="true">' +
      `<button type="button" data-overview-goals-toggle="true" aria-expanded="${s.goalsExpanded ? "true" : "false"}" class="${SECTION_BTN_CLASS}"><span class="agy-hover-label text-sm opacity-50 font-medium select-none group-hover:opacity-100 transition-opacity">Goals</span><span class="text-[10px] font-medium opacity-50 bg-border rounded-full px-1.5 py-0.5 leading-none group-hover:opacity-100 transition-opacity" data-overview-goals-count="">${s.goalsTotal}</span>${goalsChevron}</button>` +
      renderCollapsibleWrap("goals", s.goalsExpanded, `<div data-testid="overview-goals-body"><div class="flex flex-col gap-px" data-overview-goals-list="true">${visibleGoals.map(renderGoalRowHtml).join("")}</div>${seeAllGoalsBtn}</div>`) +
      "</div>"
    : "";

  const artifactsSection = sec.artifacts && (s.artifacts.length > 0 || s.artifactsTotal > 0)
    ? '<div class="p-1" data-overview-artifacts-section="true">' +
      `<button type="button" data-overview-artifacts-toggle="true" aria-expanded="${s.artifactsExpanded ? "true" : "false"}" class="${SECTION_BTN_CLASS}"><span class="agy-hover-label text-sm opacity-50 font-medium select-none group-hover:opacity-100 transition-opacity">Artifacts</span><span class="text-[10px] font-medium opacity-50 bg-border rounded-full px-1.5 py-0.5 leading-none group-hover:opacity-100 transition-opacity" data-overview-artifacts-count="">${s.artifactsTotal}</span>${artifactsChevron}</button>` +
      renderCollapsibleWrap("artifacts", s.artifactsExpanded, `<div class="flex flex-col gap-px" data-overview-artifacts-list="true">${visibleArtifacts.map(renderArtifactRowHtml).join("")}</div>${seeAllArtifactsBtn}`) +
      "</div>"
    : "";

  const customizeMenu = s.customizeOpen
    ? '<div role="menu" data-overview-customize-menu="true" class="rounded-xl p-1 gap-px border border-border bg-card shadow-md flex flex-col min-w-[180px]" style="position: absolute; top: 36px; right: 8px; z-index: 40;">' +
      OVERVIEW_SECTION_ITEMS.map((item) => {
        const checked = Boolean(sec[item.key]);
        return `<button type="button" role="menuitemcheckbox" aria-checked="${checked ? "true" : "false"}" data-overview-section-toggle="${item.key}" class="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-xs text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left"><span>${item.label}</span><span class="inline-flex items-center justify-center w-4 h-4 text-foreground">${checked ? SVG_CHECK_SM : ""}</span></button>`;
      }).join("") +
      "</div>"
    : "";

  const allPlugins = mergeOverviewPlugins(s.plugins);
  const pluginsSubmenu = s.pluginsOpen
    ? '<div role="menu" aria-label="Plugins" data-overview-plugins-menu="true" class="rounded-xl p-1 gap-px border border-border bg-card shadow-md flex flex-col min-w-[200px] pointer-events-auto" style="position: absolute; top: 144px; right: 336px; z-index: 60;">' +
      allPlugins.map((p) => {
        const pid = escapeHtml(p.id);
        const pname = escapeHtml(p.title);
        const auxAttr = p.auxKind ? ` data-overview-plugin-aux="${escapeHtml(p.auxKind)}"` : "";
        return `<button type="button" role="menuitem" data-testid="plugins-submenu-item" data-overview-plugin-id="${pid}"${auxAttr} class="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left transition-colors"><span class="truncate">${pname}</span></button>`;
      }).join("") +
      '<div role="separator" class="my-1 h-px bg-border"></div>' +
      '<button type="button" role="menuitem" data-overview-plugins-manage="true" class="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm text-secondary-foreground hover:bg-secondary hover:text-foreground cursor-pointer border-0 bg-transparent text-left transition-colors"><span>Manage Plugins</span></button>' +
      "</div>"
    : "";

  return (
    '<div data-testid="overview-panel-host" tabindex="-1" class="relative flex h-full w-full min-h-0 min-w-0 outline-none">' +
    '<div aria-hidden="true" class="pointer-events-none absolute left-0 top-0 h-0 w-0 overflow-hidden">' +
    '<div data-testid="overview-panel-settled-sentinel" class="agy-layout-vars invisible h-0" style="width: var(--settled-content-width);"></div>' +
    "</div>" +
    `<div data-testid="overview-panel-host-gutter" role="region" aria-label="Overview" data-open="${s.overviewOpen ? "true" : "false"}" aria-hidden="${s.overviewOpen ? "false" : "true"}" class="${s.overviewOpen ? "pointer-events-auto" : "pointer-events-none"} origin-top-right absolute top-2 right-2 flex flex-col overflow-hidden max-h-[calc(100%-1rem)] rounded-xl border border-border bg-card z-30 shadow-md" style="width: 320px; max-width: calc(100% - 16px); opacity: ${s.overviewOpen ? "1" : "0"}; visibility: ${s.overviewOpen ? "visible" : "hidden"};">` +
    '<div data-testid="overview-panel" data-layout="single" class="flex flex-auto w-full min-h-0 flex-col">' +
    '<div class="flex shrink-0 flex-col px-1 pt-1 pb-px">' +
    '<div class="flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5">' +
    '<span class="agy-hover-label text-sm opacity-50 font-medium select-none">Overview</span>' +
    '<span class="ml-auto flex items-center -my-1 pointer-coarse:-my-2">' +
    `<button type="button" aria-label="Customize Sections" title="Customize Sections" data-testid="overview-panel-customize-trigger" class="group flex items-center justify-center border-none bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-ring text-muted-foreground hover:text-foreground disabled:pointer-events-none transition-colors cursor-pointer h-5 w-5 rounded-md hover:bg-secondary pointer-coarse:h-7 pointer-coarse:w-7" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="${s.customizeOpen ? "true" : "false"}">${SVG_MORE_14}</button>` +
    "</span></div></div>" +
    customizeMenu +
    '<div tabindex="-1" class="flex flex-col overflow-y-auto scrollbar-none w-full outline-none flex-grow min-h-0 divide-y divide-border empty:hidden" style="scrollbar-width: none;">' +
    `<div class="flex flex-col gap-px px-1 pb-1 empty:hidden">${navRows}</div>` +
    subagentsSection +
    tasksSection +
    goalsSection +
    artifactsSection +
    "</div></div></div>" +
    pluginsSubmenu +
    "</div>"
  );
}

function buildLauncherActionCards(s) {
  const cards = [
    { id: "open-file", action: "Files", title: "Open File", icon: SVG_FILES, disabled: false },
    { id: "new-terminal", action: "Terminal", title: "Terminal", icon: SVG_TERMINAL, disabled: false },
    { id: "extensions", action: "Plugins", title: "Plugins", icon: SVG_PLUGINS, disabled: false },
  ];
  if (s.launcherMode === "chat") {
    cards.push(
      { id: "review", action: "Review", title: "Review", icon: SVG_REVIEW, disabled: false },
      { id: "side-question", action: "SideQuestion", title: "Side Question", icon: SVG_SIDE_QUESTION, disabled: !s.launcherHasSteps }
    );
  }
  return cards;
}

export function renderAuxLauncherPaneHtml(rawState = {}) {
  const s = normalizeOverviewAuxState(rawState);
  const query = s.searchQuery;
  const trimmed = query.trim();
  const hasQuery = trimmed.length > 0;
  const normQuery = trimmed.toLowerCase();
  const cards = buildLauncherActionCards(s);

  const autoFocusAttr = s.launcherAutoFocus ? ' autofocus=""' : "";
  const inputPadRight = query.length > 0 ? "pr-9" : "pr-3";
  const clearBtnHtml = query.length > 0
    ? `<button type="button" data-testid="new-tab-search-clear" aria-label="Clear search" class="absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center h-7 w-7 rounded-full border-none bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer outline-none">${SVG_CLOSE_14}</button>`
    : "";

  const moreBtnHtml = s.launcherMode === "chat"
    ? `<button type="button" data-testid="overview-panel-customize-trigger" aria-label="Side panel options" aria-haspopup="menu" aria-expanded="${s.customizeOpen ? "true" : "false"}" class="inline-flex shrink-0 items-center justify-center h-8 w-8 rounded-full border-none bg-transparent text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer outline-none">${SVG_MORE_16}</button>`
    : "";

  let bodyHtml = "";
  if (hasQuery) {
    const combined = [];
    for (const card of cards) {
      if (card.title.toLowerCase().includes(normQuery)) {
        combined.push({
          key: `action__${card.id}`,
          group: "Actions",
          label: card.title,
          detail: "",
          icon: card.icon,
        });
      }
    }
    for (const r of s.searchResults) {
      if (r.label.toLowerCase().includes(normQuery) || r.detail.toLowerCase().includes(normQuery)) {
        combined.push({
          key: r.key,
          group: r.group,
          label: r.label,
          detail: r.detail,
          icon: r.group === "Plugins" ? SVG_PLUGINS : (r.group === "Background Tasks" ? SVG_TERMINAL : SVG_FILES),
        });
      }
    }
    if (combined.length === 0) {
      bodyHtml = '<div data-testid="new-tab-search-empty" class="text-muted-foreground px-3 text-sm">No results found</div>';
    } else {
      const selectedIdx = Math.min(s.activeSearchIndex, combined.length - 1);
      const rows = [];
      let prevGroup = "";
      for (let i = 0; i < combined.length; i++) {
        const item = combined[i];
        if (item.group !== prevGroup) {
          prevGroup = item.group;
          rows.push(
            `<div data-testid="new-tab-group-${escapeHtml(item.group)}" class="px-3 pt-2 pb-1 text-sm text-muted-foreground select-none">${escapeHtml(item.group)}</div>`
          );
        }
        const isSelected = i === selectedIdx;
        const rowCls = isSelected
          ? "flex py-1.5 items-center gap-2 rounded-md border-none px-3 text-left cursor-pointer outline-none bg-secondary text-foreground"
          : "flex py-1.5 items-center gap-2 rounded-md border-none px-3 text-left cursor-pointer outline-none bg-transparent text-secondary-foreground hover:bg-muted hover:text-foreground";
        const detailSpan = item.detail
          ? `<span class="flex-1 truncate text-muted-foreground text-xs font-mono">${escapeHtml(item.detail)}</span>`
          : "";
        rows.push(
          `<button type="button" role="option" aria-selected="${isSelected ? "true" : "false"}" data-testid="new-tab-result-${escapeHtml(item.key)}" class="${rowCls}">` +
          `<span class="shrink-0 flex items-center">${item.icon}</span>` +
          `<span class="${item.detail ? "shrink-0 max-w-[60%] truncate" : "truncate"}">${escapeHtml(item.label)}</span>` +
          detailSpan +
          "</button>"
        );
      }
      bodyHtml = `<div class="flex flex-col gap-px" role="listbox" aria-label="Search results">${rows.join("")}</div>`;
    }
  } else {
    /* Plugins row intentionally has NO trailing > chevron in the aux launcher pane. */
    const cardButtons = cards.map((card) => {
      const disabledAttr = card.disabled ? ' aria-disabled="true"' : "";
      const cls = card.disabled ? LAUNCHER_CARD_DISABLED_CLASS : LAUNCHER_CARD_ENABLED_CLASS;
      const reviewDiffBadge = (card.id === "review" && (s.reviewAdditions > 0 || s.reviewDeletions > 0))
        ? `<span class="ml-auto shrink-0">${renderReviewDiffStatsHtml(s.reviewAdditions, s.reviewDeletions)}</span>`
        : "";
      return (
        `<button type="button" data-testid="new-tab-card-${card.id}" data-aux-action="${card.action}"${disabledAttr} class="${cls}">` +
        `<span class="shrink-0 flex items-center">${card.icon}</span>` +
        `<span class="truncate">${card.title}</span>` +
        reviewDiffBadge +
        "</button>"
      );
    }).join("");
    bodyHtml = `<div class="flex flex-col gap-4"><div class="flex flex-col">${cardButtons}</div></div>`;
  }

  return (
    `<div data-testid="side-panel-new-tab-view" data-aux-launcher-mode="${s.launcherMode}" class="h-full w-full flex flex-col items-center px-4 pt-3 pb-5 min-h-0 overflow-hidden">` +
    '<div class="w-full max-w-xl flex flex-col min-h-0 h-full gap-4">' +
    '<div class="flex shrink-0 items-center gap-1.5">' +
    '<div class="relative min-w-0 flex-1">' +
    SVG_SEARCH_16 +
    `<input type="text" value="${escapeHtml(query)}" placeholder="Search tabs, files and more" aria-label="Search tabs, files and more" data-testid="new-tab-search-input"${autoFocusAttr} class="w-full py-[5px] rounded-full border border-border bg-transparent pl-9 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary ${inputPadRight}">` +
    clearBtnHtml +
    "</div>" +
    moreBtnHtml +
    "</div>" +
    `<div class="flex-grow min-h-0 overflow-y-auto scrollbar-none" style="scrollbar-width: none;">${bodyHtml}</div>` +
    "</div></div>"
  );
}

/* Verbatim right-sidepane wrapper matching parity/dom/live_rip/aux_panel.html */
export function renderAuxSidePanelShellHtml(rawState = {}) {
  const s = normalizeOverviewAuxState(rawState);
  const openStr = s.auxOpen ? "true" : "false";
  const bodyContent = s.activeTabId === "newTab__empty"
    ? renderAuxLauncherPaneHtml(s)
    : "";

  return (
    `<div class="h-full w-full" data-aux-pane-open="${openStr}" data-side-panel-open="${openStr}">` +
    '<div class="h-full w-full flex flex-col browser-hole-ancestor" data-side-panel-focus-scope="true">' +
    `<div data-side-panel-strip="true" class="agy-layout-vars shrink-0 flex items-center gap-0.5 border-b pl-1.5" data-active-tab-id="${escapeHtml(s.activeTabId)}" style="height: 40px; padding-top: 0px; --strip-top-padding: 0px; --strip-row-height: 40px; transition: padding-left 500ms var(--ease-expo-out); padding-right: max(8px, var(--right-cluster-width, 76px));">` +
    '<div data-testid="side-panel-tab-strip-scroller" class="flex items-center overflow-x-auto select-none scrollbar-none min-w-0 gap-px py-1" style="scrollbar-width: none; overscroll-behavior-y: none;"></div>' +
    "</div>" +
    `<div class="flex-grow basis-0 overflow-hidden" data-side-panel-body="true">${bodyContent}</div>` +
    "</div></div>"
  );
}

/* Verbatim toggle button matching parity/dom/live_rip/aux_panel.html */
export function renderAuxToggleButtonHtml(expanded = false) {
  return (
    `<button class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary" aria-label="Toggle Side Panel" data-testid="toggle-aux-sidebar" aria-expanded="${expanded ? "true" : "false"}" type="button" style="app-region: no-drag;">` +
    '<span class="relative flex items-center justify-center" style="width: 18px; height: 18px;">' +
    `<span class="absolute inset-0 flex items-center justify-center">${SVG_AUX_TOGGLE_18}</span>` +
    "</span></button>"
  );
}

function encodeUtf8(str) {
  const bytes = TEXT_ENCODER.encode(str);
  if (bytes.length > 0xffff) {
    throw new RangeError(`String exceeds uint16 byte limit (${bytes.length})`);
  }
  return bytes;
}

export function encodeBinaryOverviewAuxState(rawState = {}) {
  const s = normalizeOverviewAuxState(rawState);

  const activeTabBytes = encodeUtf8(s.activeTabId);
  const reviewDetailBytes = encodeUtf8(s.reviewDetail);
  const searchQueryBytes = encodeUtf8(s.searchQuery);

  const pluginEnc = s.plugins.map((p) => ({
    id: encodeUtf8(p.id),
    title: encodeUtf8(p.title),
    auxKind: encodeUtf8(p.auxKind),
  }));

  const subEnc = s.subagents.map((a) => ({
    flags: (a.running ? SUB_FLAG_RUNNING : 0) | (a.waiting ? SUB_FLAG_WAITING : 0),
    id: encodeUtf8(a.id),
    title: encodeUtf8(a.title),
    state: encodeUtf8(a.state),
  }));

  const taskEnc = s.backgroundTasks.map((t) => ({
    flags: (t.running ? TASK_FLAG_RUNNING : 0) | (t.hasRemaining ? TASK_FLAG_HAS_REMAINING : 0),
    remainingSec: t.remainingSec,
    id: encodeUtf8(t.id),
    label: encodeUtf8(t.label),
    kind: encodeUtf8(t.kind),
    status: encodeUtf8(t.status),
    cronLabel: encodeUtf8(t.cronLabel),
  }));

  const goalEnc = s.goals.map((g) => ({
    flags: g.active ? GOAL_FLAG_ACTIVE : 0,
    id: encodeUtf8(g.id),
    text: encodeUtf8(g.text),
  }));

  const artEnc = s.artifacts.map((a) => ({
    id: encodeUtf8(a.id),
    title: encodeUtf8(a.title),
    uri: encodeUtf8(a.uri),
    summary: encodeUtf8(a.summary),
  }));

  const resEnc = s.searchResults.map((r) => ({
    key: encodeUtf8(r.key),
    group: encodeUtf8(r.group),
    label: encodeUtf8(r.label),
    detail: encodeUtf8(r.detail),
  }));

  let totalBytes =
    FIXED_HEADER_BYTES +
    2 + activeTabBytes.length +
    2 + reviewDetailBytes.length +
    2 + searchQueryBytes.length +
    12; /* 6 array uint16 lengths */

  for (const p of pluginEnc) totalBytes += 6 + p.id.length + p.title.length + p.auxKind.length;
  for (const a of subEnc) totalBytes += 7 + a.id.length + a.title.length + a.state.length;
  for (const t of taskEnc) totalBytes += 15 + t.id.length + t.label.length + t.kind.length + t.status.length + t.cronLabel.length;
  for (const g of goalEnc) totalBytes += 5 + g.id.length + g.text.length;
  for (const a of artEnc) totalBytes += 8 + a.id.length + a.title.length + a.uri.length + a.summary.length;
  for (const r of resEnc) totalBytes += 8 + r.key.length + r.group.length + r.label.length + r.detail.length;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const out = new Uint8Array(buffer);

  view.setUint8(0, MAGIC_0);
  view.setUint8(1, MAGIC_1);
  view.setUint8(2, MAGIC_2);
  view.setUint8(3, MAGIC_3);
  view.setUint8(4, WIRE_VERSION);

  let flags0 = 0;
  if (s.overviewOpen) flags0 |= F0_OVERVIEW_OPEN;
  if (s.auxOpen) flags0 |= F0_AUX_OPEN;
  if (s.customizeOpen) flags0 |= F0_CUSTOMIZE_OPEN;
  if (s.pluginsOpen) flags0 |= F0_PLUGINS_OPEN;
  if (s.subagentsExpanded) flags0 |= F0_SUBAGENTS_EXPANDED;
  if (s.tasksExpanded) flags0 |= F0_TASKS_EXPANDED;
  if (s.goalsExpanded) flags0 |= F0_GOALS_EXPANDED;
  if (s.artifactsExpanded) flags0 |= F0_ARTIFACTS_EXPANDED;
  view.setUint8(5, flags0);

  let flags1 = 0;
  if (s.showAllSubagents) flags1 |= F1_SHOW_ALL_SUBAGENTS;
  if (s.showAllTasks) flags1 |= F1_SHOW_ALL_TASKS;
  if (s.showAllGoals) flags1 |= F1_SHOW_ALL_GOALS;
  if (s.showAllArtifacts) flags1 |= F1_SHOW_ALL_ARTIFACTS;
  if (s.launcherMode === "chat") flags1 |= F1_LAUNCHER_IS_CHAT;
  if (s.launcherAutoFocus) flags1 |= F1_LAUNCHER_AUTOFOCUS;
  if (s.launcherHasSteps) flags1 |= F1_LAUNCHER_HAS_STEPS;
  view.setUint8(6, flags1);

  let secMask = 0;
  for (const item of OVERVIEW_SECTION_ITEMS) {
    if (s.visibleSections[item.key]) secMask |= item.bit;
  }
  view.setUint8(7, secMask & SEC_ALL_MASK);

  view.setUint32(8, s.reviewAdditions, false);
  view.setUint32(12, s.reviewDeletions, false);
  view.setUint16(16, s.subagentsTotal, false);
  view.setUint16(18, s.tasksTotal, false);
  view.setUint16(20, s.goalsTotal, false);
  view.setUint16(22, s.artifactsTotal, false);
  view.setUint16(24, s.activeSearchIndex, false);

  let offset = FIXED_HEADER_BYTES;
  const writeBytes = (arr) => {
    view.setUint16(offset, arr.length, false);
    offset += 2;
    out.set(arr, offset);
    offset += arr.length;
  };

  writeBytes(activeTabBytes);
  writeBytes(reviewDetailBytes);
  writeBytes(searchQueryBytes);

  view.setUint16(offset, pluginEnc.length, false);
  offset += 2;
  for (const p of pluginEnc) {
    writeBytes(p.id);
    writeBytes(p.title);
    writeBytes(p.auxKind);
  }

  view.setUint16(offset, subEnc.length, false);
  offset += 2;
  for (const a of subEnc) {
    view.setUint8(offset, a.flags);
    offset += 1;
    writeBytes(a.id);
    writeBytes(a.title);
    writeBytes(a.state);
  }

  view.setUint16(offset, taskEnc.length, false);
  offset += 2;
  for (const t of taskEnc) {
    view.setUint8(offset, t.flags);
    offset += 1;
    view.setUint32(offset, t.remainingSec, false);
    offset += 4;
    writeBytes(t.id);
    writeBytes(t.label);
    writeBytes(t.kind);
    writeBytes(t.status);
    writeBytes(t.cronLabel);
  }

  view.setUint16(offset, goalEnc.length, false);
  offset += 2;
  for (const g of goalEnc) {
    view.setUint8(offset, g.flags);
    offset += 1;
    writeBytes(g.id);
    writeBytes(g.text);
  }

  view.setUint16(offset, artEnc.length, false);
  offset += 2;
  for (const a of artEnc) {
    writeBytes(a.id);
    writeBytes(a.title);
    writeBytes(a.uri);
    writeBytes(a.summary);
  }

  view.setUint16(offset, resEnc.length, false);
  offset += 2;
  for (const r of resEnc) {
    writeBytes(r.key);
    writeBytes(r.group);
    writeBytes(r.label);
    writeBytes(r.detail);
  }

  return buffer;
}

export function decodeBinaryOverviewAuxState(input) {
  let bytes;
  if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }

  if (bytes.byteLength < FIXED_HEADER_BYTES) {
    throw new RangeError(`Binary overview/aux buffer too short: ${bytes.byteLength} < ${FIXED_HEADER_BYTES}`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    view.getUint8(0) !== MAGIC_0 ||
    view.getUint8(1) !== MAGIC_1 ||
    view.getUint8(2) !== MAGIC_2 ||
    view.getUint8(3) !== MAGIC_3
  ) {
    throw new Error("Invalid binary overview/aux magic header");
  }

  const version = view.getUint8(4);
  if (version !== WIRE_VERSION) {
    throw new Error(`Unsupported binary overview/aux version: ${version}`);
  }

  const flags0 = view.getUint8(5);
  const flags1 = view.getUint8(6);
  const secMask = view.getUint8(7);
  const reviewAdditions = view.getUint32(8, false);
  const reviewDeletions = view.getUint32(12, false);
  const subagentsTotal = view.getUint16(16, false);
  const tasksTotal = view.getUint16(18, false);
  const goalsTotal = view.getUint16(20, false);
  const artifactsTotal = view.getUint16(22, false);
  const activeSearchIndex = view.getUint16(24, false);

  let offset = FIXED_HEADER_BYTES;
  const need = (n) => {
    if (offset + n > bytes.byteLength) {
      throw new RangeError("Truncated binary overview/aux buffer");
    }
  };
  const readUint8 = () => {
    need(1);
    const v = view.getUint8(offset);
    offset += 1;
    return v;
  };
  const readUint16 = () => {
    need(2);
    const v = view.getUint16(offset, false);
    offset += 2;
    return v;
  };
  const readUint32 = () => {
    need(4);
    const v = view.getUint32(offset, false);
    offset += 4;
    return v;
  };
  const readString = () => {
    const len = readUint16();
    need(len);
    const str = TEXT_DECODER.decode(bytes.subarray(offset, offset + len));
    offset += len;
    return str;
  };

  const activeTabId = readString();
  const reviewDetail = readString();
  const searchQuery = readString();

  const pluginCount = readUint16();
  const plugins = [];
  for (let i = 0; i < pluginCount; i++) {
    plugins.push({ id: readString(), title: readString(), auxKind: readString() });
  }

  const subCount = readUint16();
  const subagents = [];
  for (let i = 0; i < subCount; i++) {
    const fl = readUint8();
    subagents.push({
      id: readString(),
      title: readString(),
      state: readString(),
      running: (fl & SUB_FLAG_RUNNING) !== 0,
      waiting: (fl & SUB_FLAG_WAITING) !== 0,
    });
  }

  const taskCount = readUint16();
  const backgroundTasks = [];
  for (let i = 0; i < taskCount; i++) {
    const fl = readUint8();
    const remainingSec = readUint32();
    backgroundTasks.push({
      id: readString(),
      label: readString(),
      kind: readString(),
      status: readString(),
      cronLabel: readString(),
      running: (fl & TASK_FLAG_RUNNING) !== 0,
      hasRemaining: (fl & TASK_FLAG_HAS_REMAINING) !== 0,
      remainingSec,
    });
  }

  const goalCount = readUint16();
  const goals = [];
  for (let i = 0; i < goalCount; i++) {
    const fl = readUint8();
    goals.push({
      id: readString(),
      text: readString(),
      active: (fl & GOAL_FLAG_ACTIVE) !== 0,
    });
  }

  const artCount = readUint16();
  const artifacts = [];
  for (let i = 0; i < artCount; i++) {
    artifacts.push({
      id: readString(),
      title: readString(),
      uri: readString(),
      summary: readString(),
    });
  }

  const resCount = readUint16();
  const searchResults = [];
  for (let i = 0; i < resCount; i++) {
    searchResults.push({
      key: readString(),
      group: readString(),
      label: readString(),
      detail: readString(),
    });
  }

  const visibleSections = {};
  for (const item of OVERVIEW_SECTION_ITEMS) {
    visibleSections[item.key] = (secMask & item.bit) !== 0;
  }

  return {
    overviewOpen: (flags0 & F0_OVERVIEW_OPEN) !== 0,
    auxOpen: (flags0 & F0_AUX_OPEN) !== 0,
    customizeOpen: (flags0 & F0_CUSTOMIZE_OPEN) !== 0,
    pluginsOpen: (flags0 & F0_PLUGINS_OPEN) !== 0,
    subagentsExpanded: (flags0 & F0_SUBAGENTS_EXPANDED) !== 0,
    tasksExpanded: (flags0 & F0_TASKS_EXPANDED) !== 0,
    goalsExpanded: (flags0 & F0_GOALS_EXPANDED) !== 0,
    artifactsExpanded: (flags0 & F0_ARTIFACTS_EXPANDED) !== 0,
    showAllSubagents: (flags1 & F1_SHOW_ALL_SUBAGENTS) !== 0,
    showAllTasks: (flags1 & F1_SHOW_ALL_TASKS) !== 0,
    showAllGoals: (flags1 & F1_SHOW_ALL_GOALS) !== 0,
    showAllArtifacts: (flags1 & F1_SHOW_ALL_ARTIFACTS) !== 0,
    visibleSections,
    reviewAdditions,
    reviewDeletions,
    reviewDetail,
    subagentsTotal,
    tasksTotal,
    goalsTotal,
    artifactsTotal,
    activeTabId,
    launcherMode: (flags1 & F1_LAUNCHER_IS_CHAT) !== 0 ? "chat" : "home",
    launcherAutoFocus: (flags1 & F1_LAUNCHER_AUTOFOCUS) !== 0,
    launcherHasSteps: (flags1 & F1_LAUNCHER_HAS_STEPS) !== 0,
    searchQuery,
    activeSearchIndex,
    plugins,
    subagents,
    backgroundTasks,
    goals,
    artifacts,
    searchResults,
  };
}
