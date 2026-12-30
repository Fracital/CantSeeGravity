/*
 * Darkmatter Automations & Scheduled Runs surface controller.
 * Data-driven renderer matching parity/reverse/bundles/main.js
 * (L22877-22878, L23650-23890) and parity/screenshots/02_automations.png.
 * All SVG paths extracted unclipped from parity/assets/fetched/main.js.
 */

(function () {
const AB_COMPONENT_KEY = "plugins-auto";
const CSG_SURF_ID_AUTOMATIONS = 22;
const CSG_SURF_ID_PLUGINS = 23;
const J2W_AUTOMATIONS_NODE = Object.freeze({
  create: 701,
  connect: 702,
  setup: 703,
  toggle: 704
});
const J2W_EV_CLICK = 1 << 1;
const J2W_EV_SUBMIT = 1 << 3;

function shouldUseCustomPluginsAuto() {
  try {
    return typeof window !== "undefined" && Boolean(window.CSGVdomApplier?.shouldUseCustom?.(AB_COMPONENT_KEY));
  } catch (_) {
    return false;
  }
}

function dispatchAutomationsJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

const ICONS = {
  schedule: "M510-492.15V-650q0-12.75-8.63-21.37T479.99-680t-21.37,8.62T450-650v167.08q0,7.06 2.62,13.69T460.85-457l137,137q8.31,8.31 20.88,8.5T640-320t8.69-21.08T640-362.15l-130-130ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-480Zm0,320q133,0 226.5-93.5T800-480T706.5-706.5T480-800T253.5-706.5T160-480t93.5,226.5T480-160Z",
  add: "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z",
  auto_awesome: "M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z",
  play_arrow: "M340-236.16V-723.84L723.07-480L340-236.16ZM400-480Zm0,134L610.77-480L400-614v268Z",
  play_arrow_fill: "M340-236.16V-723.84L723.07-480L340-236.16Z",
  restart_alt: "M440-142.77q-112.54-14.62-186.27-99.15T180-440q0-61 24.08-116.88t67.46-98.19l42.77,42.77q-36.85,33.62-55.58,78.04T240-440q0,88 56.19,155.12T440-202.77v60ZM520-142v-60q86.62-17.54 143.31-83.96T720-440q0-100-70-170T480-680H465.85l54,54l-42.15,42.15L351.54-710L477.69-836.15L519.85-794l-54,54H480q125.54,0 212.77,87.23T780-440q0,112.92-73.92,197.08T520-142Z",
  more_vert: "M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z",
  edit: "M200-200h50.46L659.92-609.46l-50.46-50.46L200-250.46V-200Zm-60,60V-275.38L667.62-802.77q9.07-8.24 20.04-12.74T710.65-820t23.31,4.27t19.97,13.58l48.85,49.46q9.31,8.69 13.27,20T820-710.07q0,12.07-4.12,23.03T802.77-667L275.38-140H140ZM760.38-710.15l-50.23-50.23l50.23,50.23Zm-126.13,75.9l-24.79-25.67l50.46,50.46l-25.67-24.79Z",
  delete: "M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z",
  check: "M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z",
  warning: "M74.62-140L480-840L885.38-140H74.62ZM178-200H782L480-720L178-200Zm324.92-57.08q9.38-9.38 9.38-22.92t-9.38-22.92T480-312.31t-22.92,9.38T447.69-280t9.38,22.92T480-247.69t22.92-9.38ZM450-352.31h60v-200H450v200ZM480-460Z",
  error: "M502.92-300.15q9.38-9.38 9.38-22.92T502.92-346T480-355.38T457.08-346t-9.38,22.92t9.38,22.92T480-290.77t22.92-9.38ZM450-436.92h60v-240H450v240ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z",
  chevron_right: "M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z",
  close: "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z",
  arrow_back: "M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z",
  computer: "M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z",
  cloud: "M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Zm0-60H740q42,0 71-29t29-71t-29-71t-71-29H680v-80q0-83-58.5-141.5T480-720T338.5-661.5T280-520H260q-58,0-99,41t-41,99t41,99t99,41ZM480-480Z",
  bolt: "M422-232L629-480H469l29-227L313-440H452L422-232ZM343.08-102.31l40-277.69h-185L527.69-855.77h49.23L537.31-540h220l-365,437.69H343.08ZM471-470Z",
  terminal: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-640H160v387.69q0,4.62 3.85,8.46t8.46,3.85ZM300-294.23L258.23-336l103-104l-104-104L300-585.77L445.77-440L300-294.23ZM490-290v-60H710v60H490Z",
  article: "M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z",
  chat: "M250-410H550v-60H250v60Zm0-120H710v-60H250v60Zm0-120H710v-60H250v60ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
  search: "M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z",
  filter: "M441.15-260q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T441.15-320h77.31q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T518.46-260H441.15Zm-155-190q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T286.15-510H673.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T673.46-450H286.15ZM170-640q-12.75,0-21.37-8.63T140-670.01t8.62-21.37T170-700H790q12.75,0 21.37,8.63T820-669.99t-8.62,21.37T790-640H170Z",
  plugins: "M166.15-530q-15.37,0-25.76-10.39T130-566.15V-793.85q0-15.37 10.39-25.76T166.15-830H393.85q15.37,0 25.76,10.39T430-793.85v227.69q0,15.37-10.39,25.76T393.85-530H166.15ZM190-770v180V-770ZM566.15-530q-15.37,0-25.76-10.39T530-566.15V-793.85q0-15.37 10.39-25.76T566.15-830H793.85q15.37,0 25.76,10.39T830-793.85v227.69q0,15.37-10.39,25.76T793.85-530H566.15ZM590-770v180V-770ZM166.15-130q-15.37,0-25.76-10.39T130-166.15V-393.85q0-15.37 10.39-25.76T166.15-430H393.85q15.37,0 25.76,10.39T430-393.85v227.69q0,15.37-10.39,25.76T393.85-130H166.15ZM190-370v180V-370ZM679.99-130q-12.76,0-21.37-8.62T650-160v-90H559q-12.38,0-20.69-8.63T530-280.01t8.62-21.37T560-310h90v-91q0-12.38 8.63-20.69T680.01-430t21.37,8.62T710-400v90h91q12.38,0 20.69,8.63T830-279.99t-8.62,21.37T800-250H710v91q0,12.38-8.63,20.69T679.99-130ZM590-770v180H770V-770H590Zm-400,0v180H370V-770H190Zm0,400v180H370V-370H190Z"
};

function iconSvg(name, size = 16) {
  const d = ICONS[name] || ICONS.schedule;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/* Data-driven automations list: each entry maps 1:1 to main.js Sidecar / CloudTrigger */
const DEFAULT_AUTOMATIONS = [
  {
    id: "morning-bug-summary",
    name: "Morning bug summary",
    kind: "local",
    mode: "agent",
    triggerType: "cron",
    enabled: true,
    status: "RUNNING",
    projectName: "cantseegravity",
    model: "Gemini Neon Medium",
    modelUnavailable: "",
    conversationMode: "continue",
    untrusted: false,
    reads: ["Buganizer", "Calendar"],
    readOnly: true,
    schedule: { repeat: "weekdays", hour: 9, minute: 0, everyHours: 2, days: [1, 2, 3, 4, 5], dayOfMonth: 1, timeZone: "America/Los_Angeles" },
    nextRunLabel: "Tomorrow, 9:00 AM",
    prompt: "Every weekday morning, summarize new bugs assigned to me and anything that changed overnight in `cantseegravity`.",
    commandArgs: [],
    rawArgs: [],
    lastError: "",
    retryCount: 0,
    runs: [
      { key: "r1", timestamp: "Today, 9:00 AM", outcome: "ok", summary: "Summarized 4 new issues and 2 merged PRs", conversationId: "conv-101" },
      { key: "r2", timestamp: "Yesterday, 9:00 AM", outcome: "needsInput", summary: "Waiting for your input: Confirm triage priority", conversationId: "conv-100" },
      { key: "r3", timestamp: "Dec 22, 9:00 AM", outcome: "ok", summary: "No new critical bugs overnight", conversationId: "conv-099" },
      { key: "r4", timestamp: "Dec 19, 9:00 AM", outcome: "failed", summary: "Failed: Tool timeout querying issue tracker", error: "Tool timeout querying issue tracker", conversationId: "conv-098" },
      { key: "r5", timestamp: "Dec 18, 9:00 AM", outcome: "ok", summary: "Summarized 3 overnight regressions", conversationId: "conv-097" },
      { key: "r6", timestamp: "Dec 17, 9:00 AM", outcome: "ok", summary: "Weekly digest posted", conversationId: "conv-096" }
    ]
  },
  {
    id: "pr-review-watch",
    name: "PR review digest",
    kind: "cloud",
    mode: "agent",
    triggerType: "event",
    eventTriggerName: "On PR review requested",
    enabled: true,
    status: "RUNNING",
    projectName: "cantseegravity",
    model: "Gemini Flash (legacy)",
    modelUnavailable: "Gemini Flash (legacy) is unavailable.",
    conversationMode: "new",
    untrusted: false,
    reads: ["Critique"],
    readOnly: true,
    credentialStatus: "expiring_soon",
    schedule: { repeat: "hourly", hour: 9, minute: 0, everyHours: 2, days: [1], dayOfMonth: 1, timeZone: "UTC" },
    nextRunLabel: "On event",
    prompt: "Check incoming code reviews and flag security or C11 strict-compile regressions.",
    commandArgs: [],
    rawArgs: [],
    lastError: "",
    retryCount: 0,
    runs: [
      { key: "c1", timestamp: "12 min ago", outcome: "running", summary: "Scanning diff for PR #412", conversationId: "conv-201" }
    ]
  },
  {
    id: "repo-watcher-daemon",
    name: "Repo lint watcher",
    kind: "local",
    mode: "command",
    triggerType: "manual",
    enabled: true,
    status: "RUNNING",
    projectName: "cantseegravity",
    model: "",
    modelUnavailable: "",
    conversationMode: "new",
    untrusted: true,
    reads: [],
    readOnly: false,
    schedule: null,
    nextRunLabel: "",
    uptimeLabel: "Up 3h 14m",
    prompt: "",
    commandArgs: ["make", "lint", "--watch"],
    rawArgs: ["--mode=command", "--cwd=/home/dev/src/cantseegravity", "make", "lint", "--watch"],
    lastError: "",
    retryCount: 0,
    runs: []
  },
  {
    id: "nightly-release-check",
    name: "Nightly release verifier",
    kind: "local",
    mode: "raw",
    triggerType: "cron",
    enabled: false,
    status: "BACKOFF",
    projectName: "cantseegravity",
    model: "Gemini Neon Medium",
    modelUnavailable: "",
    conversationMode: "new",
    untrusted: false,
    reads: [],
    readOnly: false,
    schedule: { repeat: "daily", hour: 2, minute: 0, everyHours: 2, days: [1], dayOfMonth: 1, timeZone: "America/Los_Angeles" },
    nextRunLabel: "",
    prompt: "",
    commandArgs: [],
    rawArgs: ["0 2 * * *", "--retry-backoff=30s", "--target=wasm32-wasi", "ctest --output-on-failure"],
    lastError: "Exit code 1: ctest failed on release artifact check (retry 2/3 in backoff).",
    retryCount: 2,
    runs: [
      { key: "e1", timestamp: "Today, 2:00 AM", outcome: "failed", summary: "Failed: Exit code 1 in ctest", error: "Exit code 1: ctest failed on release artifact check", conversationId: "conv-301" }
    ]
  }
];

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function formatHourMinute(h, m) {
  const hh = ((h % 12) === 0) ? 12 : (h % 12);
  const mm = String(m).padStart(2, "0");
  const ampm = h < 12 ? "AM" : "PM";
  return `${hh}:${mm} ${ampm}`;
}

function scheduleToSummary(s) {
  if (!s) return "Always on";
  const t = formatHourMinute(s.hour, s.minute);
  switch (s.repeat) {
    case "hourly": return "Every hour";
    case "hours": return `Every ${s.everyHours} hours`;
    case "daily": return `Every day at ${t}`;
    case "weekdays": return `Every weekday at ${t}`;
    case "weekly": {
      const d = (s.days && s.days.length) ? s.days[0] : 1;
      return `Every ${WEEKDAY_NAMES[d] || "Monday"} at ${t}`;
    }
    case "days": {
      const ds = (s.days || [1]).map(d => WEEKDAY_NAMES[d]).join(", ");
      return `${ds} at ${t}`;
    }
    case "monthly": return `Monthly on day ${s.dayOfMonth} at ${t}`;
    default: return `Every day at ${t}`;
  }
}

function scheduleToCron(s) {
  if (!s) return "";
  let expr = `${s.minute} ${s.hour} * * *`;
  if (s.repeat === "hourly") expr = `${s.minute} * * * *`;
  else if (s.repeat === "hours") expr = `${s.minute} */${s.everyHours} * * *`;
  else if (s.repeat === "weekdays") expr = `${s.minute} ${s.hour} * * 1-5`;
  else if (s.repeat === "weekly") expr = `${s.minute} ${s.hour} * * ${(s.days && s.days.length) ? s.days[0] : 1}`;
  else if (s.repeat === "days") expr = `${s.minute} ${s.hour} * * ${(s.days || [1]).join(",")}`;
  else if (s.repeat === "monthly") expr = `${s.minute} ${s.hour} ${s.dayOfMonth} * *`;
  return s.timeZone ? `CRON_TZ=${s.timeZone} ${expr}` : expr;
}

function getGroup(item) {
  if (!item.enabled) return "paused";
  if (item.triggerType === "cron" || item.triggerType === "event") return "scheduled";
  return "live";
}

function resolveEnvApiBase() {
  if (typeof window !== "undefined") {
    const configured =
      (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (typeof window.CSG_ORCH_API_BASE === "string" && window.CSG_ORCH_API_BASE.trim()) ||
      (typeof window.CSG_ENV_API_BASE === "string" && window.CSG_ENV_API_BASE.trim()) ||
      (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      "";
    if (configured) return configured.replace(/\/+$/, "");
  }
  return "";
}

const state = {
  automations: JSON.parse(JSON.stringify(DEFAULT_AUTOMATIONS)),
  goals: [],
  schedules: [],
  apiBase: resolveEnvApiBase(),
  viewMode: new URLSearchParams(window.location.search).get("empty") === "1" ? "empty" : "list",
  selectedId: null,
  searchQuery: "",
  oauthConsentRequired: true,
  isAuthorizingCredentials: false,
  pendingOptionNames: [],
  showRemoteChatCard: true,
  editingSettings: false,
  editingInstructions: false,
  editingTitle: false,
  showAllRuns: false,
  draftSchedule: null,
  draftModel: "",
  draftConvMode: "continue",
  draftPrompt: "",
  createDraft: {
    name: "",
    kind: "local",
    triggerType: "cron",
    eventTriggerName: "On PR review requested",
    cronExpr: "CRON_TZ=America/Los_Angeles 0 9 * * *",
    projectName: "cantseegravity",
    enabled: true,
    prompt: "",
    schedule: { repeat: "daily", hour: 9, minute: 0, everyHours: 2, days: [1], dayOfMonth: 1, timeZone: "America/Los_Angeles" }
  }
};

function apiUrl(p) {
  const base = state.apiBase || resolveEnvApiBase();
  return `${String(base || "").replace(/\/+$/, "")}${p}`;
}

function normalizeServerAutomation(s) {
  const sid = s.id || s.schedule_id || `auto-${Date.now()}`;
  const isEnabled = s.enabled !== undefined
    ? Boolean(s.enabled)
    : (s.status !== "paused" && s.status !== "disabled" && s.status !== "cancelled" && s.status !== "canceled");
  const cronStr = s.cron || s.schedule_cron || "";
  const lastStatus = s.last_status || s.lastStatus || s.status || "";
  const runs = Array.isArray(s.runs) ? s.runs : [];
  if (!runs.length && (s.last_run || s.lastRun || lastStatus === "ok" || lastStatus === "failed")) {
    runs.push({
      key: `last-${sid}`,
      timestamp: s.last_run || s.lastRun || "Recent",
      outcome: lastStatus === "failed" || lastStatus === "error" ? "failed" : (lastStatus === "running" ? "running" : "ok"),
      summary: s.last_summary || lastStatus || "Completed",
      conversationId: s.conversation_id || ""
    });
  }
  return {
    id: sid,
    name: s.name || s.title || s.prompt || sid,
    kind: s.kind === "cloud" ? "cloud" : "local",
    mode: s.mode || "agent",
    triggerType: s.trigger_type || s.triggerType || "cron",
    enabled: isEnabled,
    status: lastStatus === "failed" || lastStatus === "error" ? "ERRORED" : (isEnabled ? "RUNNING" : "STOPPED"),
    projectName: s.project || s.workspace || s.projectName || "cantseegravity",
    model: s.model || "Gemini Neon Medium",
    modelUnavailable: "",
    conversationMode: s.conversation_mode || "new",
    untrusted: false,
    reads: [],
    readOnly: false,
    cronExpr: cronStr,
    schedule: s.schedule && typeof s.schedule === "object"
      ? s.schedule
      : { repeat: "daily", hour: 9, minute: 0, everyHours: 2, days: [1], dayOfMonth: 1, timeZone: "UTC" },
    nextRunLabel: s.next_run || s.nextRun || cronStr || (s.duration_seconds ? `In ${s.duration_seconds}s` : "Scheduled"),
    prompt: s.prompt || "",
    commandArgs: [],
    rawArgs: [],
    lastError: s.last_error || "",
    retryCount: Number(s.retry_count || 0),
    runs
  };
}

async function fetchLiveGoals() {
  try {
    const res = await fetch(apiUrl("/api/goals"), { credentials: "include" });
    if (!res.ok) return state.goals;
    const data = await res.json();
    state.goals = Array.isArray(data.goals) ? data.goals : (Array.isArray(data) ? data : []);
    render();
  } catch (_) {}
  return state.goals;
}

async function fetchLiveSchedules() {
  try {
    const res = await fetch(apiUrl("/api/automations"), { credentials: "include" });
    if (!res.ok) return state.schedules;
    const data = await res.json();
    if (typeof data.oauth_consent_required === "boolean") {
      state.oauthConsentRequired = data.oauth_consent_required;
    } else if (data.oauth_connected === true || data.offline_connected === true) {
      state.oauthConsentRequired = false;
    }
    if (Array.isArray(data.pending_option_names)) {
      state.pendingOptionNames = data.pending_option_names;
    }
    const raw = Array.isArray(data.schedules) ? data.schedules : (Array.isArray(data.automations) ? data.automations : (Array.isArray(data) ? data : []));
    state.schedules = raw;
    if (mountContainer) {
      /* Mounted inside live shell: render ONLY real devbox automations (zero demo rows) */
      state.automations = raw.map(normalizeServerAutomation);
      if (state.viewMode !== "create" && state.viewMode !== "detail") {
        state.viewMode = state.automations.length ? "list" : "empty";
      }
    } else {
      for (const s of raw) {
        const sid = s.id || s.schedule_id;
        if (!sid || state.automations.some(a => a.id === sid)) continue;
        state.automations.push(normalizeServerAutomation(s));
      }
    }
    render();
  } catch (_) {}
  return state.schedules;
}

async function createLiveGoal(title, steps = []) {
  const payload = { title, steps };
  try {
    const res = await fetch(apiUrl("/api/goals"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (res.ok) {
      await fetchLiveGoals();
      showToast(`Created goal "${title}"`);
      return true;
    }
  } catch (_) {}
  state.goals.unshift({
    id: `goal-${Date.now()}`,
    title,
    status: "active",
    focus: "Starting goal",
    iteration: 1,
    steps: steps.map((label, idx) => ({ id: `s-${idx}`, label, status: idx === 0 ? "in_progress" : "pending" }))
  });
  render();
  showToast(`Created goal "${title}"`);
  return true;
}

async function updateLiveGoal(id, patch) {
  try {
    const res = await fetch(apiUrl("/api/goals/update"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch })
    });
    if (res.ok) {
      await fetchLiveGoals();
      return true;
    }
  } catch (_) {}
  const g = state.goals.find(x => x.id === id);
  if (g) {
    Object.assign(g, patch);
    render();
  }
  return true;
}

async function cancelLiveGoal(id) {
  try {
    const res = await fetch(apiUrl("/api/goals/cancel"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id })
    });
    if (res.ok) {
      await fetchLiveGoals();
      showToast("Cancelled goal");
      return true;
    }
  } catch (_) {}
  state.goals = state.goals.filter(x => x.id !== id);
  render();
  showToast("Cancelled goal");
  return true;
}

async function postLiveAutomation(payload) {
  try {
    const res = await fetch(apiUrl("/api/automations"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return res.ok ? (await res.json().catch(() => ({ ok: true }))) : false;
  } catch (_) {
    return false;
  }
}

async function toggleLiveAutomation(id, enabled) {
  try {
    const res = await fetch(apiUrl("/api/automations/toggle"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, enabled: Boolean(enabled) })
    });
    if (res.ok) return true;
  } catch (_) {}
  return Boolean(await postLiveAutomation({ action: enabled ? "resume" : "pause", id, enabled: Boolean(enabled) }));
}

async function runLiveAutomation(id, prompt = "") {
  try {
    const res = await fetch(apiUrl("/api/automations/run"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, prompt })
    });
    if (res.ok) return await res.json().catch(() => ({ ok: true }));
  } catch (_) {}
  return await postLiveAutomation({ action: "run_now", id, prompt });
}

async function deleteLiveAutomation(id) {
  try {
    const res = await fetch(apiUrl(`/api/automations/${encodeURIComponent(id)}`), {
      method: "DELETE",
      credentials: "include"
    });
    if (res.ok) return true;
  } catch (_) {}
  await cancelLiveSchedule(id);
  return Boolean(await postLiveAutomation({ action: "delete", id }));
}

async function cancelLiveSchedule(id) {
  try {
    const res = await fetch(apiUrl("/api/schedules/cancel"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, schedule_id: id })
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

async function createLiveSchedule(cron, prompt, isDaemon = true, extra = {}) {
  const payload = {
    action: "create",
    cron,
    prompt,
    is_daemon: isDaemon,
    ...extra
  };
  const ok = await postLiveAutomation(payload);
  if (ok) return true;
  try {
    const res = await fetch(apiUrl("/api/schedules"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}

function renderGoalsSection() {
  if (!state.goals.length) return "";
  const cards = state.goals.map(g => {
    const steps = Array.isArray(g.steps) ? g.steps : [];
    const isPaused = g.status === "paused";
    return `
      <div class="agy-goal-card" data-goal-id="${esc(g.id)}" data-goal-status="${esc(g.status || "active")}">
        <div class="agy-goal-head">
          <div>
            <div class="agy-goal-title">${esc(g.title || g.id)}</div>
            <div class="agy-goal-focus">Focus: ${esc(g.focus || g.status || "active")} (iter ${esc(g.iteration || 0)})</div>
          </div>
          <div class="agy-header-actions">
            <button type="button" class="agy-btn agy-btn-secondary agy-btn-xs agy-btn-rect" data-action="goal-toggle-pause" data-id="${esc(g.id)}">${isPaused ? "Resume" : "Pause"}</button>
            <button type="button" class="agy-btn agy-btn-ghost agy-btn-xs" data-action="goal-cancel" data-id="${esc(g.id)}">Cancel</button>
          </div>
        </div>
        ${steps.length ? `
          <ul class="agy-goal-steps">
            ${steps.map(st => {
              const stStatus = st.status || "pending";
              const stLabel = st.label || st.title || st.text || String(st);
              return `<li class="agy-goal-step"><span class="agy-step-badge" data-step-status="${esc(stStatus)}"></span><span>${esc(stLabel)}</span><span class="agy-cell-muted">(${esc(stStatus)})</span></li>`;
            }).join("")}
          </ul>
        ` : ""}
      </div>
    `;
  }).join("");

  return `
    <section class="agy-goals-section" data-section="live-goals">
      <div class="agy-goals-bar">
        <h2 class="agy-section-heading">Active Goals (/goal) <span class="agy-group-count">${state.goals.length}</span></h2>
        <button type="button" class="agy-btn agy-btn-ghost agy-btn-xs" data-action="goals-refresh">Refresh</button>
      </div>
      ${cards || `<p class="agy-row-meta" style="margin:0;">No active goals.</p>`}
    </section>
  `;
}

/* Canonical action names mirrored 1:1 from src/uikit/automations/csg_uikit_automations.c */
const CSG_ACTIONS = {
  openView: "automations.open_view",
  createWithPrompt: "automations.create_with_prompt",
  openNewFlow: "automations.open_new_flow",
  search: "automations.search",
  openDetail: "automations.open_detail",
  toggleEnabled: "automations.toggle_enabled",
  runNow: "automations.run_now",
  restart: "automations.restart",
  settingsEdit: "automations.settings_edit",
  settingsSave: "automations.settings_save",
  settingsCancel: "automations.settings_cancel",
  scheduleChange: "automations.schedule_change",
  instructionsEdit: "automations.instructions_edit",
  instructionsSave: "automations.instructions_save",
  instructionsReset: "automations.instructions_reset",
  openRun: "automations.open_run",
  showAllRuns: "automations.show_all_runs",
  kindChange: "automations.kind_change",
  triggerSelect: "automations.trigger_select",
  createSubmit: "automations.create_submit",
  deleteAutomation: "automations.delete",
  closeDetail: "automations.close_detail"
};

let toastTimer = null;
function showToast(msg, type = "info") {
  const clean = String(msg || "").split(/\r?\n/)[0].trim();
  if (!clean) return;
  if (typeof window !== "undefined" && typeof window.csgToast === "function") {
    window.csgToast(clean, { type });
    return;
  }
  const el = document.querySelector('[data-role="toast"]');
  if (!el) return;
  el.textContent = clean;
  el.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2200);
}

function renderScheduleEditor(sched, onPrefix) {
  const isCustom = sched.repeat === "hours" || sched.repeat === "days" || sched.repeat === "monthly";
  const repeatVal = isCustom ? "custom" : sched.repeat;
  const customUnit = sched.repeat === "hours" ? "hours" : (sched.repeat === "monthly" ? "month" : "week");
  const showTime = sched.repeat !== "hourly" && sched.repeat !== "hours";
  const weeklyDay = (Array.isArray(sched.days) && sched.days.length) ? sched.days[0] : 1;

  let timeOpts = "";
  for (let h = 0; h < 24; h++) {
    for (const m of [0, 30]) {
      const val = `${h}:${m}`;
      const sel = (sched.hour === h && sched.minute === m) ? "selected" : "";
      timeOpts += `<option value="${val}" ${sel}>${formatHourMinute(h, m)}</option>`;
    }
  }

  return `
    <div class="agy-schedule-controls" data-testid="automation-schedule-editor" data-editor-scope="${onPrefix}">
      <div class="agy-inline-group">
        <select class="agy-select" data-testid="schedule-repeat" data-action="sched-repeat" data-scope="${onPrefix}" aria-label="How often">
          <option value="hourly" ${repeatVal === "hourly" ? "selected" : ""}>Every hour</option>
          <option value="daily" ${repeatVal === "daily" ? "selected" : ""}>Every day</option>
          <option value="weekdays" ${repeatVal === "weekdays" ? "selected" : ""}>Every weekday</option>
          <option value="weekly" ${repeatVal === "weekly" ? "selected" : ""}>Every week</option>
          <option value="custom" ${repeatVal === "custom" ? "selected" : ""}>Custom</option>
        </select>
        ${repeatVal === "weekly" ? `
          <span class="agy-cell-muted">on</span>
          <select class="agy-select" data-testid="schedule-weekday" data-action="sched-weekday" data-scope="${onPrefix}" aria-label="Day of week">
            ${DAY_ORDER.map(d => `<option value="${d}" ${weeklyDay === d ? "selected" : ""}>${WEEKDAY_NAMES[d]}</option>`).join("")}
          </select>
        ` : ""}
        ${showTime && !isCustom ? `
          <span class="agy-cell-muted">at</span>
          <select class="agy-select" data-testid="schedule-time" data-action="sched-time" data-scope="${onPrefix}" aria-label="Time">${timeOpts}</select>
          <span class="agy-cell-muted" data-testid="schedule-timezone">${esc(sched.timeZone || "UTC")}</span>
        ` : ""}
      </div>
      ${isCustom ? `
        <div class="agy-custom-box" data-testid="schedule-custom">
          <div class="agy-inline-group">
            <span class="agy-cell-muted">Repeat every</span>
            ${customUnit === "hours" ? `
              <select class="agy-select" data-testid="schedule-every-hours" data-action="sched-every-hours" data-scope="${onPrefix}" aria-label="Number of hours">
                ${[2, 3, 4, 6, 8, 12].map(n => `<option value="${n}" ${sched.everyHours === n ? "selected" : ""}>${n}</option>`).join("")}
              </select>
            ` : ""}
            <select class="agy-select" data-testid="schedule-custom-unit" data-action="sched-custom-unit" data-scope="${onPrefix}" aria-label="Repeat unit">
              <option value="hours" ${customUnit === "hours" ? "selected" : ""}>hours</option>
              <option value="week" ${customUnit === "week" ? "selected" : ""}>week</option>
              <option value="month" ${customUnit === "month" ? "selected" : ""}>month</option>
            </select>
            ${customUnit === "month" ? `
              <span class="agy-cell-muted">on the</span>
              <select class="agy-select" data-testid="schedule-day-of-month" data-action="sched-dom" data-scope="${onPrefix}" aria-label="Day of the month">
                ${Array.from({ length: 28 }, (_, i) => `<option value="${i + 1}" ${sched.dayOfMonth === i + 1 ? "selected" : ""}>${i + 1}</option>`).join("")}
              </select>
            ` : ""}
          </div>
          ${customUnit === "week" ? `
            <div class="agy-inline-group">
              <span class="agy-cell-muted">on</span>
              <div class="agy-day-pills">
                ${DAY_ORDER.map(d => {
                  const active = (sched.days || []).includes(d);
                  return `<button type="button" class="agy-day-pill ${active ? "is-active" : ""}" data-action="sched-toggle-day" data-scope="${onPrefix}" data-day="${d}" aria-label="${WEEKDAY_NAMES[d]}">${WEEKDAY_SHORT[d]}</button>`;
                }).join("")}
              </div>
              <span class="agy-cell-muted">at</span>
              <select class="agy-select" data-testid="schedule-time" data-action="sched-time" data-scope="${onPrefix}" aria-label="Time">${timeOpts}</select>
            </div>
          ` : ""}
        </div>
      ` : ""}
      <div class="agy-row-meta">Cron: <code>${esc(scheduleToCron(sched))}</code></div>
    </div>
  `;
}

function renderRunStatus(outcome) {
  let inner = "";
  if (outcome === "ok") inner = iconSvg("check", 16);
  else if (outcome === "running" || outcome === "starting") inner = `<span class="agy-spinner"></span>`;
  else if (outcome === "needsInput") inner = `<span class="agy-dot-needs-input"></span>`;
  else if (outcome === "failed") inner = `<span class="agy-dot-failed"></span>`;
  return `<span class="agy-run-status" data-testid="automation-status" data-status="${esc(outcome)}" aria-hidden="true">${inner}</span>`;
}

function renderOfflineConnectBanner() {
  if (!state.oauthConsentRequired) return "";
  if (typeof window !== "undefined" && window.CSGAstroSurfaces && typeof window.CSGAstroSurfaces.renderAutomationsConnectBanner === "function") {
    return window.CSGAstroSurfaces.renderAutomationsConnectBanner({
      oauthConsentRequired: state.oauthConsentRequired,
      pendingOptionNames: state.pendingOptionNames,
      isAuthorizingCredentials: state.isAuthorizingCredentials
    });
  }
  const names = Array.isArray(state.pendingOptionNames) ? state.pendingOptionNames.filter(Boolean) : [];
  const msg = names.length > 0
    ? `Connect an account for ${names.join(", ")} so the agent can run automations while you're offline.`
    : "Connect an account so the agent can run automations while you're offline.";
  const btnLabel = state.isAuthorizingCredentials ? "Refreshing credentials..." : "Connect";
  return `
    <div class="agy-pad-x">
      <div class="agy-oauth-callout" data-testid="remote-automation-oauth-consent-callout">
        <div class="agy-oauth-callout-text">
          <span class="agy-oauth-callout-icon">${iconSvg("warning", 16)}</span>
          <span>${esc(msg)}</span>
        </div>
        <button type="button" class="agy-btn agy-btn-secondary agy-btn-sm agy-btn-rect" data-testid="remote-automation-authorize-credentials" data-action="authorize-offline-credentials" ${state.isAuthorizingCredentials ? "disabled" : ""}>${esc(btnLabel)}</button>
      </div>
    </div>
  `;
}

function renderRemoteChatCard() {
  if (!state.showRemoteChatCard) return "";
  if (typeof window !== "undefined" && window.CSGAstroSurfaces && typeof window.CSGAstroSurfaces.renderAutomationsSetupChatCard === "function") {
    return window.CSGAstroSurfaces.renderAutomationsSetupChatCard({
      showRemoteChatCard: state.showRemoteChatCard
    });
  }
  return `
    <div class="agy-pad-x">
      <section class="agy-remote-chat-card" data-testid="remote-automation-chat-card" aria-label="Set up remote automation in chat">
        <div class="agy-remote-chat-lead">
          <span class="agy-remote-chat-icon" aria-hidden="true">${iconSvg("auto_awesome", 18)}</span>
          <div class="agy-remote-chat-copy">
            <p class="agy-remote-chat-title">Set up or change a remote automation in chat</p>
            <p class="agy-remote-chat-body">Describe what should run and when - the agent will ask any follow-up questions and configure the schedule for you.</p>
          </div>
        </div>
        <div class="agy-remote-chat-actions">
          <button type="button" class="agy-btn agy-btn-primary agy-btn-sm" data-testid="remote-automation-chat-setup" data-action="setup-remote-in-chat">
            <span class="shrink-0 flex items-center">${iconSvg("chat", 14)}</span>Set up in chat
          </button>
        </div>
      </section>
    </div>
  `;
}

function openChatWithPrefill(prefillText) {
  const newConvBtn = document.querySelector('[data-testid="new-conversation-button"]');
  if (newConvBtn && !newConvBtn.closest("#csg-automations-sidebar")) {
    newConvBtn.click();
  } else if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("csg:new-conversation", { detail: { prefill: prefillText } }));
  }
  const focusComposer = () => {
    const promptEl =
      document.getElementById("csg-shell-prompt") ||
      document.querySelector('#agent-input-box textarea, #agent-input-box [contenteditable="true"], textarea[aria-label*="Ask"]');
    if (!promptEl) return false;
    if ("value" in promptEl) {
      promptEl.value = prefillText;
      promptEl.focus();
      if (typeof promptEl.setSelectionRange === "function") {
        promptEl.setSelectionRange(promptEl.value.length, promptEl.value.length);
      }
    } else {
      promptEl.textContent = prefillText;
      promptEl.focus();
    }
    promptEl.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  };
  if (!focusComposer()) setTimeout(focusComposer, 60);
}

async function authorizeOfflineCredentials() {
  if (state.isAuthorizingCredentials) return false;
  state.isAuthorizingCredentials = true;
  render();
  let connected = false;
  try {
    const res = await fetch(apiUrl("/api/automations/authorize"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "offline" })
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({ ok: true }));
      if (data && data.ok !== false) {
        connected = true;
        state.oauthConsentRequired = false;
        showToast("Account connected for offline automations");
      }
    }
  } catch (_) {}
  state.isAuthorizingCredentials = false;
  render();
  if (!connected) {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "account", pane: "account", section: "account" } }));
    }
    showToast("Open Settings > Accounts to connect an account for offline automations");
  }
  return connected;
}

function renderListView(forceEmpty) {
  const items = forceEmpty ? [] : state.automations;
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = q ? items.filter(a => a.name.toLowerCase().includes(q) || (a.prompt || "").toLowerCase().includes(q)) : items;

  const groups = [
    { id: "scheduled", label: "Scheduled" },
    { id: "live", label: "Always on" },
    { id: "paused", label: "Paused" }
  ];

  let listHtml = "";
  if (filtered.length === 0) {
    if (q && items.length > 0) {
      listHtml = `<p class="agy-empty-state agy-empty-body" data-testid="sidecar-list-empty">No automations match "${esc(state.searchQuery)}".</p>`;
    } else {
      listHtml = `
        <div class="agy-empty-state" data-testid="sidecar-list-empty">
          <p class="agy-empty-title">No automations yet</p>
          <p class="agy-empty-body">Run a prompt on a schedule, like a morning summary of yesterday's changes. Runs show up here.</p>
        </div>
      `;
    }
  } else {
    const sections = groups.map(g => {
      const rows = filtered.filter(a => getGroup(a) === g.id);
      if (rows.length === 0) return "";
      const headerCols = g.id === "scheduled"
        ? `<span class="agy-group-col">Next run</span><span class="agy-group-col">Last</span>`
        : "";
      const rowsHtml = rows.map(a => {
        const last = a.runs && a.runs[0];
        let lastHtml = `<span class="agy-cell-muted">-</span>`;
        if (a.mode === "command" && a.enabled && a.status === "RUNNING") {
          lastHtml = `<span class="agy-row-meta">${esc(a.uptimeLabel || "Running")}</span>`;
        } else if (last) {
          if (last.outcome === "starting") {
            lastHtml = `<span data-testid="automation-last-run-starting" class="agy-cell-last"><span class="agy-spinner"></span>Starting...</span>`;
          } else if (last.outcome === "failed") {
            lastHtml = `<span data-testid="automation-last-run-error" class="agy-badge-error">${iconSvg("error", 14)}<span>${esc(last.timestamp)}</span></span>`;
          } else {
            lastHtml = `<span>${esc(last.timestamp)}</span>`;
          }
        } else if (a.enabled && a.triggerType !== "manual") {
          lastHtml = `<span class="agy-row-meta">No runs yet</span>`;
        }

        const primaryAction = a.enabled && a.mode === "command"
          ? `<button type="button" class="agy-btn agy-btn-ghost agy-btn-icon" data-testid="automation-restart" data-action="restart-row" data-id="${esc(a.id)}" aria-label="Restart ${esc(a.name)}" title="Restart">${iconSvg("restart_alt", 18)}</button>`
          : (a.enabled
            ? `<button type="button" class="agy-btn agy-btn-ghost agy-btn-icon" data-testid="automation-run-now" data-action="run-now-row" data-id="${esc(a.id)}" aria-label="Run ${esc(a.name)} now" title="Run Now">${iconSvg("play_arrow", 18)}</button>`
            : "");

        const evRaw = (a.eventTriggerName || "event").trim();
        const evLabel = /^when\b/i.test(evRaw)
          ? evRaw
          : (/^on\b/i.test(evRaw) ? `When ${evRaw.replace(/^on\s+/i, "").toLowerCase()}` : `When ${evRaw.toLowerCase()}`);
        const metaParts = [
          a.triggerType === "event" ? evLabel : (a.cronExpr || scheduleToSummary(a.schedule)),
          a.kind === "cloud" ? "Cloud" : a.projectName
        ].filter(Boolean);

        return `
          <div role="button" tabindex="0" class="agy-row" data-testid="${a.kind === "cloud" ? "cloud-trigger-row" : "sidecar-row"}" data-sidecar-id="${esc(a.id)}" data-enabled="${String(a.enabled)}" data-group="${g.id}" data-action="open-detail" data-id="${esc(a.id)}">
            <div class="agy-row-main">
              <div class="agy-row-name-line">
                <div class="agy-row-name" data-testid="automation-name">${esc(a.name)}</div>
                ${a.untrusted ? `<span class="agy-badge-warning" data-testid="automation-untrusted-warning" title="Untrusted sidecar">${iconSvg("warning", 16)}</span>` : ""}
                ${(a.status === "ERRORED" || a.status === "BACKOFF") ? `<span class="agy-badge-error" data-testid="automation-error" title="${esc(a.lastError || "Sidecar error")}">${iconSvg("error", 16)}</span>` : ""}
              </div>
              <div class="agy-row-meta">${metaParts.map(esc).join('<span class="agy-meta-sep">&middot;</span>')}</div>
            </div>
            <span class="agy-cell-time" data-testid="automation-next-run">${a.enabled && a.nextRunLabel ? esc(a.nextRunLabel) : '<span class="agy-cell-muted">-</span>'}</span>
            <span class="agy-cell-last" data-testid="automation-last-run">${lastHtml}</span>
            <span class="agy-row-actions">
              <span class="agy-row-hover-actions">
                <button type="button" class="agy-btn agy-btn-ghost agy-btn-icon" data-action="edit-row" data-id="${esc(a.id)}" aria-label="Edit ${esc(a.name)}" title="Edit">${iconSvg("edit", 16)}</button>
                <button type="button" class="agy-btn agy-btn-ghost agy-btn-icon" data-action="delete-item" data-id="${esc(a.id)}" aria-label="Delete ${esc(a.name)}" title="Delete">${iconSvg("delete", 16)}</button>
                ${primaryAction}
              </span>
              <button type="button" role="switch" aria-checked="${String(a.enabled)}" class="agy-switch" data-testid="${a.kind === "cloud" ? "cloud-trigger-enable-toggle" : "sidecar-enable-toggle"}" data-action="toggle-row" data-id="${esc(a.id)}" aria-label="${a.enabled ? "Pause" : "Resume"} ${esc(a.name)}">
                <span class="agy-switch-thumb"></span>
              </button>
            </span>
          </div>
        `;
      }).join("");

      return `
        <h2 class="agy-group-header" data-testid="automation-group" data-group="${g.id}">
          <span class="agy-group-title">${g.label}<span class="agy-group-count">${rows.length}</span></span>
          ${headerCols}
        </h2>
        ${rowsHtml}
      `;
    }).join("");

    listHtml = `<section class="agy-list" data-testid="sidecar-list">${sections}</section>`;
  }

  return `
    <div class="agy-container">
      <div class="agy-header-row" id="automations-header">
        <div class="agy-pad-x">
          <h1 class="agy-page-title" id="automations-title">Automations</h1>
        </div>
        <div class="agy-header-actions agy-pad-x">
          <button type="button" class="agy-btn agy-btn-secondary" data-testid="sidecar-create-with-prompt" data-action="create-with-prompt">
            <span class="shrink-0 flex items-center">${iconSvg("auto_awesome", 14)}</span>Create with Prompt
          </button>
          <button type="button" class="agy-btn agy-btn-secondary" aria-label="Add automation" data-testid="sidecar-new-button" data-action="open-create">
            <span class="shrink-0 flex items-center">${iconSvg("add", 14)}</span>New
          </button>
        </div>
      </div>
      ${renderOfflineConnectBanner()}
      ${renderRemoteChatCard()}
      <div class="agy-search-wrap">
        ${items.length > 0 ? `
          <div class="agy-search-box">
            <span class="agy-search-icon">${iconSvg("search", 16)}</span>
            <input type="text" class="agy-search-input" data-testid="sidecars-search-input" placeholder="Search" value="${esc(state.searchQuery)}" />
          </div>
        ` : ""}
      </div>
      <div>${listHtml}</div>
      ${!forceEmpty ? renderGoalsSection() : ""}
    </div>
  `;
}

function renderDetailView(item) {
  const runs = item.runs || [];
  const limit = state.showAllRuns ? runs.length : 5;
  const shownRuns = runs.slice(0, limit);
  const readsText = item.reads && item.reads.length
    ? (item.readOnly ? `Reads ${item.reads.join(" and ")}, read-only` : `Reads ${item.reads.join(" and ")}`)
    : "";

  return `
    <div class="agy-container" data-testid="automation-detail-page">
      <div data-testid="sidecar-detail" data-sidecar-id="${esc(item.id)}" style="display:flex;flex-direction:column;gap:20px;">
        <div class="agy-detail-top">
          <div class="agy-detail-title-wrap">
            <button type="button" class="agy-btn agy-btn-ghost agy-btn-icon" data-testid="sidecar-detail-close" data-action="back-to-list" aria-label="Back to Automations">${iconSvg("arrow_back", 16)}</button>
            ${state.editingTitle
              ? `<input type="text" class="agy-detail-title-input" data-role="title-input" value="${esc(item.name)}" />`
              : `<h1 class="agy-detail-title">${esc(item.name)}</h1>
                 <button type="button" class="agy-btn agy-btn-ghost agy-btn-icon" data-action="edit-title" aria-label="Edit task title">${iconSvg("edit", 16)}</button>`
            }
          </div>
          <div class="agy-header-actions">
            <button type="button" role="switch" aria-checked="${String(item.enabled)}" class="agy-switch" data-testid="sidecar-detail-enable-toggle" data-action="toggle-row" data-id="${esc(item.id)}" aria-label="${item.enabled ? "Pause" : "Resume"} ${esc(item.name)}">
              <span class="agy-switch-thumb"></span>
            </button>
            <button type="button" class="agy-btn agy-btn-secondary agy-btn-rect" data-testid="sidecar-detail-run-now" data-action="run-now-row" data-id="${esc(item.id)}" ${!item.enabled ? "disabled" : ""}>
              ${iconSvg("play_arrow_fill", 16)}<span>Run Now</span>
            </button>
            <button type="button" class="agy-btn agy-btn-ghost agy-btn-icon" data-action="delete-item" data-id="${esc(item.id)}" aria-label="Delete ${esc(item.name)}" title="Delete">${iconSvg("delete", 16)}</button>
          </div>
        </div>

        ${(item.status === "ERRORED" || item.status === "BACKOFF") ? `
          <div class="agy-backoff-banner">
            <p role="alert" class="agy-alert-error" style="margin:0;color:inherit;" data-testid="automation-detail-error">
              ${iconSvg("error", 16)}<span>${esc(item.lastError || "Could not start.")}</span>
            </p>
            <button type="button" class="agy-btn agy-btn-secondary agy-btn-xs agy-btn-rect" data-action="retry-item" data-id="${esc(item.id)}">Retry now</button>
          </div>
        ` : ""}

        <div data-testid="automation-settings">
          <div class="agy-section-header">
            <h2 class="agy-section-heading">Settings</h2>
          </div>
          <div role="button" tabindex="0" class="agy-pipeline ${readsText ? "has-reads" : ""}" data-testid="automation-settings-edit" data-action="toggle-settings-edit">
            <div class="agy-pipeline-cell" data-testid="automation-schedule-value">
              <span class="agy-pipeline-icon">${iconSvg(item.triggerType === "event" ? "bolt" : "schedule", 16)}</span>
              <span class="agy-pipeline-meta">
                <span class="agy-pipeline-label">Schedule</span>
                <span class="agy-pipeline-val">${esc(item.triggerType === "event" ? (item.eventTriggerName || "Event trigger") : scheduleToSummary(item.schedule))}</span>
              </span>
            </div>
            <span class="agy-pipeline-arrow">${iconSvg("chevron_right", 16)}</span>
            <div class="agy-pipeline-cell" data-testid="automation-model-value">
              <span class="agy-pipeline-icon">${iconSvg(item.mode === "agent" ? "auto_awesome" : "terminal", 16)}</span>
              <span class="agy-pipeline-meta">
                <span class="agy-pipeline-label">${item.mode === "agent" ? "Agent" : "Command"}</span>
                <span class="agy-pipeline-val">${esc(item.mode === "agent" ? `${item.model} - ${item.kind === "cloud" ? "Cloud" : "This computer"}` : "This computer")}</span>
              </span>
            </div>
            ${readsText ? `
              <span class="agy-pipeline-arrow">${iconSvg("chevron_right", 16)}</span>
              <div class="agy-pipeline-cell">
                <span class="agy-pipeline-icon">${iconSvg("article", 16)}</span>
                <span class="agy-pipeline-meta">
                  <span class="agy-pipeline-label">Reads</span>
                  <span class="agy-pipeline-val">${esc(item.reads.join(" and "))}</span>
                </span>
              </div>
            ` : ""}
          </div>

          ${item.modelUnavailable ? `
            <p class="agy-alert-warning" data-testid="automation-model-unavailable">
              ${iconSvg("warning", 14)}<span>${esc(item.modelUnavailable)} Pick a model to change it.</span>
            </p>
          ` : ""}

          ${item.status !== "ERRORED" ? `
            <p class="agy-row-meta" style="margin:8px 4px 0;" data-testid="automation-next-run">
              ${item.enabled ? (item.nextRunLabel ? `Next run: ${esc(item.nextRunLabel)}` : "No upcoming run.") : "Paused."}
            </p>
          ` : ""}

          ${state.editingSettings && state.draftSchedule ? `
            <div class="agy-editor-panel" data-testid="schedule-editor-panel">
              <div class="agy-editor-row">
                <span class="agy-editor-label">Schedule</span>
                ${renderScheduleEditor(state.draftSchedule, "detail")}
              </div>
              ${item.mode === "agent" ? `
                <div class="agy-editor-row">
                  <span class="agy-editor-label">Model</span>
                  <select class="agy-select" data-testid="schedule-editor-model" data-action="draft-model">
                    ${["Gemini Neon Medium", "Gemini Neon High", "Claude Sonnet 4.6", "Gemini Flash (legacy)"].map(m => `<option value="${m}" ${state.draftModel === m ? "selected" : ""}>${m}</option>`).join("")}
                  </select>
                </div>
                <div class="agy-editor-row">
                  <span class="agy-editor-label">Runs in</span>
                  <select class="agy-select" data-testid="schedule-editor-conversation-mode" data-action="draft-conv-mode">
                    <option value="continue" ${state.draftConvMode === "continue" ? "selected" : ""}>Same conversation</option>
                    <option value="new" ${state.draftConvMode === "new" ? "selected" : ""}>New conversation</option>
                  </select>
                </div>
              ` : ""}
              <div class="agy-inline-group">
                <button type="button" class="agy-btn agy-btn-primary" data-testid="automation-settings-save" data-action="save-settings">Save</button>
                <button type="button" class="agy-btn agy-btn-secondary agy-btn-rect" data-testid="automation-settings-cancel" data-action="cancel-settings">Cancel</button>
              </div>
            </div>
          ` : ""}
        </div>

        ${item.mode === "agent" ? `
          <section data-testid="automation-instructions">
            <div class="agy-section-header">
              <h2 class="agy-section-heading">Instructions</h2>
              ${!state.editingInstructions ? `<button type="button" class="agy-btn agy-btn-ghost agy-btn-xs" data-testid="automation-instructions-edit" data-action="edit-instructions">${iconSvg("edit", 14)}<span>Edit</span></button>` : ""}
            </div>
            <div class="agy-card">
              <div class="agy-card-body">
                ${readsText ? `<p class="agy-row-meta" style="margin:0;" data-testid="automation-instructions-reads">${esc(readsText)}</p>` : ""}
                ${state.editingInstructions ? `
                  <textarea class="agy-textarea" data-testid="schedule-editor-prompt" placeholder="What should the agent do on each run?">${esc(state.draftPrompt)}</textarea>
                  <div class="agy-inline-group">
                    <button type="button" class="agy-btn agy-btn-primary" data-testid="schedule-editor-save" data-action="save-instructions">Save</button>
                    <button type="button" class="agy-btn agy-btn-secondary agy-btn-rect" data-testid="schedule-editor-reset" data-action="cancel-instructions">Cancel</button>
                  </div>
                ` : `
                  <div data-testid="automation-instructions-text">
                    <div data-testid="automation-instructions-markdown">${esc(item.prompt || "No instructions.")}</div>
                  </div>
                `}
              </div>
            </div>
          </section>
        ` : ""}

        ${item.mode === "command" ? `
          <section data-testid="automation-command">
            <div class="agy-section-header">
              <h2 class="agy-section-heading">Command</h2>
            </div>
            <div class="agy-card">
              <div class="agy-card-body">
                <code class="agy-code-block" data-testid="automation-command-text">${esc((item.commandArgs || []).join(" "))}</code>
              </div>
            </div>
          </section>
        ` : ""}

        ${item.mode === "raw" ? `
          <section data-testid="automation-raw-args">
            <div class="agy-section-header">
              <h2 class="agy-section-heading">Arguments</h2>
            </div>
            <div class="agy-card">
              <div class="agy-card-body">
                <code class="agy-code-block" data-testid="automation-raw-args-text">${esc((item.rawArgs || []).join(" "))}</code>
              </div>
            </div>
          </section>
        ` : ""}

        <section data-testid="automation-runs">
          <div class="agy-section-header">
            <h2 class="agy-section-heading">Runs <span class="agy-group-count">${runs.length}</span></h2>
            ${runs.length > 5 && !state.showAllRuns ? `<button type="button" class="agy-btn agy-btn-ghost agy-btn-xs" data-testid="automation-runs-all" data-action="show-all-runs">All runs</button>` : ""}
          </div>
          <div class="agy-card">
            ${shownRuns.length === 0
              ? `<p class="agy-row-meta" style="margin:0;padding:12px;">No runs yet</p>`
              : shownRuns.map(r => `
                <button type="button" class="agy-run-row" data-testid="automation-run" data-outcome="${esc(r.outcome)}" data-action="open-run" data-conv="${esc(r.conversationId || "")}">
                  ${renderRunStatus(r.outcome)}
                  <span class="agy-cell-time">${esc(r.timestamp)}</span>
                  <span class="agy-run-summary ${r.outcome === "failed" ? "is-failed" : ""}">${esc(r.summary)}</span>
                  <span>${r.conversationId ? iconSvg("chevron_right", 16) : ""}</span>
                </button>
              `).join("")
            }
          </div>
        </section>
      </div>
    </div>
  `;
}

function renderCreateView() {
  const d = state.createDraft;
  const missingName = !d.name.trim();
  const missingPrompt = !d.prompt.trim();

  return `
    <div class="agy-container agy-container-create" data-testid="new-sidecar-modal" data-kind="${esc(d.kind)}">
      <div class="agy-detail-top">
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;align-items:center;gap:10px;">
            <input type="text" class="agy-input-title" data-testid="new-sidecar-name" placeholder="Automation title" value="${esc(d.name)}" />
            <span class="agy-pill-required" data-testid="new-sidecar-title-required" style="${missingName ? "" : "display:none;"}"><span class="agy-pill-required-dot"></span>Required</span>
          </div>
          <div class="agy-inline-group">
            <button type="button" class="agy-select" style="display:inline-flex;align-items:center;gap:6px;" data-testid="automation-kind-toggle" data-action="toggle-create-kind" aria-label="Where it runs">
              ${iconSvg(d.kind === "local" ? "computer" : "cloud", 14)}
              <span>${d.kind === "local" ? "This computer" : "Cloud"}</span>
            </button>
            <span class="agy-row-meta">${d.kind === "local" ? "Uses your local files and tools. Schedules only." : "Runs even when your computer is off. Schedules and events."}</span>
          </div>
        </div>
        <div class="agy-header-actions">
          <button type="button" class="agy-btn agy-btn-secondary agy-btn-rect" data-action="back-to-list">Cancel</button>
          <button type="button" class="agy-btn agy-btn-primary" data-testid="new-sidecar-submit" data-action="submit-create" ${(missingName || missingPrompt) ? "disabled" : ""}>Create</button>
        </div>
      </div>

      <section style="display:flex;flex-direction:column;gap:8px;">
        <h2 class="agy-section-heading">Trigger</h2>
        <div class="agy-trigger-card">
          <div class="agy-trigger-picker-row">
            <button type="button" class="agy-trigger-choice ${d.triggerType === "cron" ? "is-selected" : ""}" data-testid="new-sidecar-trigger-scheduled" data-action="create-trigger-type" data-trigger="cron">
              ${iconSvg("schedule", 16)}<span>Scheduled</span>
            </button>
            <button type="button" class="agy-trigger-choice ${d.triggerType === "event" ? "is-selected" : ""}" data-testid="new-sidecar-trigger-event" data-action="create-trigger-type" data-trigger="event" ${d.kind === "local" ? "disabled" : ""}>
              ${iconSvg("bolt", 16)}<span>Event trigger</span>
            </button>
          </div>
          ${d.triggerType === "cron"
            ? renderScheduleEditor(d.schedule, "create")
            : `<select class="agy-select" data-action="create-event-name">
                ${["On PR review requested", "On Buganizer issue assigned", "On CI workflow failed"].map(ev => `<option value="${ev}" ${d.eventTriggerName === ev ? "selected" : ""}>${ev}</option>`).join("")}
               </select>`
          }
        </div>
      </section>

      <section style="display:flex;flex-direction:column;gap:8px;">
        <h2 class="agy-section-heading">Schedule &amp; Workspace</h2>
        <div class="agy-inline-group" style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <input type="text" class="agy-input" data-role="new-sidecar-cron" placeholder="Cron expression (e.g. 0 9 * * *)" value="${esc(d.cronExpr || scheduleToCron(d.schedule))}" aria-label="Cron expression" style="flex:1.4;min-width:240px;font-family:var(--font-mono);" />
          <input type="text" class="agy-input" data-role="new-sidecar-project" placeholder="Workspace / project" value="${esc(d.projectName || "cantseegravity")}" aria-label="Workspace or project" style="flex:1;min-width:160px;" />
          <div style="display:inline-flex;align-items:center;gap:8px;font-size:13px;color:var(--secondary-foreground);">
            <button type="button" role="switch" aria-checked="${String(d.enabled !== false)}" class="agy-switch" data-role="new-sidecar-enabled" data-action="toggle-create-enabled" aria-label="Enable automation on creation">
              <span class="agy-switch-thumb"></span>
            </button>
            <span>Enabled</span>
          </div>
        </div>
      </section>

      <section style="display:flex;flex-direction:column;gap:8px;">
        <h2 class="agy-section-heading">
          Instructions
          <span class="agy-pill-required" data-testid="new-sidecar-instructions-required" style="${missingPrompt ? "" : "display:none;"}"><span class="agy-pill-required-dot"></span>Required</span>
        </h2>
        <textarea class="agy-textarea" data-testid="new-sidecar-prompt" placeholder="What should the agent do on each run? For example: summarize new bugs assigned to me and anything that changed overnight.">${esc(d.prompt)}</textarea>
      </section>
    </div>
  `;
}

let mountContainer = null;

function resolveMount() {
  return mountContainer || document.querySelector('[data-role="automations-mount"]');
}

function renderCustomSurface(root) {
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  if (!applier || typeof applier.mountSurface !== "function") {
    return false;
  }
  const surfaceRef =
    (applier.SURFACE_IDS && applier.SURFACE_IDS.automations != null
      ? Number(applier.SURFACE_IDS.automations)
      : (typeof window !== "undefined" && window.CSG_SURFACE_IDS && window.CSG_SURFACE_IDS.automations != null
        ? Number(window.CSG_SURFACE_IDS.automations)
        : CSG_SURF_ID_AUTOMATIONS));
  root.setAttribute("data-ab-mode", "custom");
  root.setAttribute("data-ab-component", AB_COMPONENT_KEY);
  if (!Number.isInteger(surfaceRef) || surfaceRef <= 0) {
    root.setAttribute("data-ab-fallback", "js");
    renderJsSurface(root);
    return true;
  }
  let slot = root.querySelector('[data-role="csg-vdom-slot"]');
  if (!slot) {
    slot = document.createElement("div");
    slot.setAttribute("data-role", "csg-vdom-slot");
    slot.className = "agy-container";
    root.innerHTML = "";
    root.appendChild(slot);
  }
  Promise.resolve(applier.mountSurface(surfaceRef, slot)).then((res) => {
    if (!shouldUseCustomPluginsAuto()) return;
    if (!res || !res.opsApplied) {
      root.setAttribute("data-ab-fallback", "js");
      renderJsSurface(root);
    }
  }).catch(() => {
    if (!shouldUseCustomPluginsAuto()) return;
    root.setAttribute("data-ab-fallback", "js");
    renderJsSurface(root);
  });
  return true;
}

function renderJsSurface(root) {
  if (state.viewMode === "create") {
    root.innerHTML = renderCreateView();
  } else if (state.viewMode === "detail") {
    const item = state.automations.find(a => a.id === state.selectedId);
    root.innerHTML = item ? renderDetailView(item) : renderListView(false);
  } else {
    root.innerHTML = renderListView(state.viewMode === "empty");
  }
}

function render() {
  const root = resolveMount();
  if (!root) return;

  const hasExpiring = state.automations.some(a => a.credentialStatus === "expiring_soon" || a.credentialStatus === "expired");
  const dot = document.querySelector('[data-testid="automations-status-dot"]');
  if (dot) {
    dot.style.display = hasExpiring && state.viewMode !== "empty" ? "block" : "none";
  }

  document.querySelectorAll(".agy-mode-chip").forEach(btn => {
    btn.classList.toggle("is-active", btn.dataset.mode === state.viewMode || (state.viewMode === "detail" && btn.dataset.mode === "list"));
  });

  if (shouldUseCustomPluginsAuto() && renderCustomSurface(root)) {
    return;
  }
  renderJsSurface(root);
}

function getScheduleRef(scope) {
  return scope === "create" ? state.createDraft.schedule : state.draftSchedule;
}

function isInAutomationsScope(target) {
  if (!(target instanceof Element)) return false;
  const mount = resolveMount();
  if (!mount) return false;
  return mount.contains(target) || Boolean(target.closest("#csg-automations-sidebar"));
}

function rerenderSearchInput(target, selStart, selEnd) {
  const root = resolveMount();
  state.searchQuery = target.value;
  render();
  const inp = root ? root.querySelector('[data-testid="sidecars-search-input"]') : null;
  if (inp) {
    inp.focus();
    const len = inp.value.length;
    const s = typeof selStart === "number" ? Math.min(selStart, len) : len;
    const e = typeof selEnd === "number" ? Math.min(selEnd, len) : s;
    inp.setSelectionRange(s, e);
  }
}

document.addEventListener("click", (ev) => {
  if (!(ev.target instanceof Element)) return;
  const target = ev.target.closest("[data-action]");
  if (!target || !isInAutomationsScope(target)) return;
  const action = target.dataset.action;
  const id = target.dataset.id;

  if (action === "open-detail") {
    if (ev.target.closest("button")) return;
    state.selectedId = id;
    state.viewMode = "detail";
    state.editingSettings = false;
    state.editingInstructions = false;
    state.editingTitle = false;
    state.showAllRuns = false;
    render();
    return;
  }
  if (action === "back-to-list") {
    state.viewMode = state.automations.length ? "list" : "empty";
    state.selectedId = null;
    render();
    return;
  }
  if (action === "switch-mode") {
    state.viewMode = target.dataset.mode;
    state.selectedId = null;
    render();
    return;
  }
  if (action === "open-create") {
    dispatchAutomationsJs2Wasm(J2W_AUTOMATIONS_NODE.create, J2W_EV_CLICK, { action: "open_create" });
    state.viewMode = "create";
    render();
    return;
  }
  if (action === "create-with-prompt") {
    dispatchAutomationsJs2Wasm(J2W_AUTOMATIONS_NODE.create, J2W_EV_CLICK, { action: "create_with_prompt" });
    openChatWithPrefill("/automation ");
    return;
  }
  if (action === "setup-remote-in-chat") {
    dispatchAutomationsJs2Wasm(J2W_AUTOMATIONS_NODE.setup, J2W_EV_CLICK, { action: "setup_remote_in_chat" });
    openChatWithPrefill("/schedule Help me set up a remote automation to ");
    return;
  }
  if (action === "authorize-offline-credentials") {
    dispatchAutomationsJs2Wasm(J2W_AUTOMATIONS_NODE.connect, J2W_EV_CLICK, { action: "authorize_offline_credentials" });
    authorizeOfflineCredentials();
    return;
  }
  if (action === "edit-row") {
    ev.stopPropagation();
    state.selectedId = id;
    state.viewMode = "detail";
    state.editingSettings = true;
    const item = state.automations.find(a => a.id === id);
    if (item) {
      state.draftSchedule = JSON.parse(JSON.stringify(item.schedule || { repeat: "daily", hour: 9, minute: 0, everyHours: 2, days: [1], dayOfMonth: 1, timeZone: "America/Los_Angeles" }));
      state.draftModel = item.model || "Gemini Neon Medium";
      state.draftConvMode = item.conversationMode || "continue";
    }
    render();
    return;
  }
  if (action === "toggle-row") {
    ev.stopPropagation();
    const item = state.automations.find(a => a.id === id);
    if (item) {
      item.enabled = !item.enabled;
      if (item.enabled && item.status === "STOPPED") item.status = "RUNNING";
      dispatchAutomationsJs2Wasm(J2W_AUTOMATIONS_NODE.toggle, J2W_EV_CLICK, {
        action: "toggle_row",
        id: item.id,
        enabled: Boolean(item.enabled)
      });
      toggleLiveAutomation(item.id, item.enabled).then(() => fetchLiveSchedules());
      render();
    }
    return;
  }
  if (action === "run-now-row") {
    ev.stopPropagation();
    const item = state.automations.find(a => a.id === id);
    if (item) {
      item.runs.unshift({ key: `run-${Date.now()}`, timestamp: "Just now", outcome: "starting", summary: "Starting...", conversationId: `conv-${Date.now()}` });
      runLiveAutomation(item.id, item.prompt || "").then(() => fetchLiveSchedules());
      render();
    }
    return;
  }
  if (action === "restart-row") {
    ev.stopPropagation();
    const item = state.automations.find(a => a.id === id);
    if (item) {
      item.status = "RUNNING";
      item.uptimeLabel = "Up 0m";
      runLiveAutomation(item.id, item.prompt || "").then(() => fetchLiveSchedules());
      render();
    }
    return;
  }
  if (action === "retry-item") {
    const item = state.automations.find(a => a.id === id);
    if (item) {
      item.status = "RUNNING";
      item.enabled = true;
      item.lastError = "";
      item.retryCount = 0;
      item.runs.unshift({ key: `retry-${Date.now()}`, timestamp: "Just now", outcome: "running", summary: "Retrying run...", conversationId: `conv-${Date.now()}` });
      runLiveAutomation(item.id, item.prompt || "").then(() => fetchLiveSchedules());
      render();
    }
    return;
  }
  if (action === "delete-item") {
    ev.stopPropagation();
    state.automations = state.automations.filter(a => a.id !== id);
    if (state.selectedId === id) {
      state.viewMode = state.automations.length ? "list" : "empty";
      state.selectedId = null;
    } else if (state.automations.length === 0) {
      state.viewMode = "empty";
    }
    deleteLiveAutomation(id).then(() => fetchLiveSchedules());
    render();
    return;
  }
  if (action === "toggle-settings-edit") {
    const item = state.automations.find(a => a.id === state.selectedId);
    if (!item) return;
    state.editingSettings = !state.editingSettings;
    if (state.editingSettings) {
      state.draftSchedule = JSON.parse(JSON.stringify(item.schedule || { repeat: "daily", hour: 9, minute: 0, everyHours: 2, days: [1], dayOfMonth: 1, timeZone: "America/Los_Angeles" }));
      state.draftModel = item.model || "Gemini Neon Medium";
      state.draftConvMode = item.conversationMode || "continue";
    }
    render();
    return;
  }
  if (action === "save-settings") {
    const item = state.automations.find(a => a.id === state.selectedId);
    if (item && state.draftSchedule) {
      item.schedule = JSON.parse(JSON.stringify(state.draftSchedule));
      item.cronExpr = scheduleToCron(item.schedule);
      item.model = state.draftModel;
      item.modelUnavailable = "";
      item.conversationMode = state.draftConvMode;
      state.editingSettings = false;
      postLiveAutomation({
        action: "update",
        id: item.id,
        name: item.name,
        cron: item.cronExpr,
        prompt: item.prompt || "",
        project: item.projectName || "cantseegravity",
        enabled: item.enabled
      }).then(() => fetchLiveSchedules());
      render();
    }
    return;
  }
  if (action === "cancel-settings") {
    state.editingSettings = false;
    render();
    return;
  }
  if (action === "edit-instructions") {
    const item = state.automations.find(a => a.id === state.selectedId);
    if (item) {
      state.editingInstructions = true;
      state.draftPrompt = item.prompt || "";
      render();
    }
    return;
  }
  if (action === "save-instructions") {
    const item = state.automations.find(a => a.id === state.selectedId);
    const ta = document.querySelector('[data-testid="schedule-editor-prompt"]');
    if (item && ta) {
      item.prompt = ta.value.trim();
      state.editingInstructions = false;
      postLiveAutomation({
        action: "update",
        id: item.id,
        name: item.name,
        cron: item.cronExpr || (item.schedule ? scheduleToCron(item.schedule) : ""),
        prompt: item.prompt,
        project: item.projectName || "cantseegravity",
        enabled: item.enabled
      }).then(() => fetchLiveSchedules());
      render();
    }
    return;
  }
  if (action === "cancel-instructions") {
    state.editingInstructions = false;
    render();
    return;
  }
  if (action === "edit-title") {
    state.editingTitle = true;
    render();
    const inp = document.querySelector('[data-role="title-input"]');
    if (inp) inp.focus();
    return;
  }
  if (action === "show-all-runs") {
    state.showAllRuns = true;
    render();
    return;
  }
  if (action === "open-run") {
    const conv = target.dataset.conv;
    if (conv) showToast(`Opening run conversation ${conv}`);
    return;
  }
  if (action === "toggle-create-kind") {
    state.createDraft.kind = state.createDraft.kind === "local" ? "cloud" : "local";
    if (state.createDraft.kind === "local") state.createDraft.triggerType = "cron";
    dispatchAutomationsJs2Wasm(J2W_AUTOMATIONS_NODE.toggle, J2W_EV_CLICK, {
      action: "toggle_create_kind",
      kind: state.createDraft.kind
    });
    render();
    return;
  }
  if (action === "toggle-create-enabled") {
    state.createDraft.enabled = !(state.createDraft.enabled !== false);
    render();
    return;
  }
  if (action === "create-trigger-type") {
    state.createDraft.triggerType = target.dataset.trigger;
    render();
    return;
  }
  if (action === "sched-toggle-day") {
    const s = getScheduleRef(target.dataset.scope);
    const day = Number(target.dataset.day);
    if (s) {
      const set = new Set(s.days || []);
      if (set.has(day) && set.size > 1) set.delete(day);
      else set.add(day);
      s.days = Array.from(set).sort((a, b) => a - b);
      if (target.dataset.scope === "create") {
        state.createDraft.cronExpr = scheduleToCron(s);
      }
      render();
    }
    return;
  }
  if (action === "goals-refresh") {
    fetchLiveGoals();
    fetchLiveSchedules();
    return;
  }
  if (action === "goal-toggle-pause") {
    const g = state.goals.find(x => x.id === id);
    if (g) {
      const nextStatus = g.status === "paused" ? "active" : "paused";
      dispatchAutomationsJs2Wasm(J2W_AUTOMATIONS_NODE.toggle, J2W_EV_CLICK, {
        action: "goal_toggle_pause",
        id,
        status: nextStatus
      });
      updateLiveGoal(id, { status: nextStatus });
    }
    return;
  }
  if (action === "goal-cancel") {
    if (id) cancelLiveGoal(id);
    return;
  }
  if (action === "submit-create") {
    const d = state.createDraft;
    if (!d.name.trim() || !d.prompt.trim()) return;
    const cronVal = (d.cronExpr && d.cronExpr.trim()) || (d.triggerType === "cron" && d.schedule ? scheduleToCron(d.schedule) : "");
    const projVal = (d.projectName && d.projectName.trim()) || "cantseegravity";
    const enabledVal = d.enabled !== false;
    const baseId = d.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `automation-${Date.now()}`;
    let uniqueId = baseId;
    let suffix = 2;
    while (state.automations.some(a => a.id === uniqueId)) {
      uniqueId = `${baseId}-${suffix++}`;
    }
    const newItem = {
      id: uniqueId,
      name: d.name.trim(),
      kind: d.kind,
      mode: "agent",
      triggerType: d.triggerType,
      eventTriggerName: d.eventTriggerName,
      enabled: enabledVal,
      status: enabledVal ? "RUNNING" : "STOPPED",
      projectName: projVal,
      model: "Gemini Neon Medium",
      modelUnavailable: "",
      conversationMode: "new",
      untrusted: false,
      reads: [],
      readOnly: false,
      cronExpr: cronVal,
      schedule: d.triggerType === "cron" ? JSON.parse(JSON.stringify(d.schedule)) : null,
      nextRunLabel: d.triggerType === "cron" ? (cronVal || "Scheduled") : "On event",
      prompt: d.prompt.trim(),
      commandArgs: [],
      rawArgs: [],
      lastError: "",
      retryCount: 0,
      runs: []
    };
    state.automations.unshift(newItem);
    dispatchAutomationsJs2Wasm(J2W_AUTOMATIONS_NODE.create, J2W_EV_SUBMIT, {
      action: "submit_create",
      id: newItem.id,
      kind: newItem.kind,
      triggerType: newItem.triggerType,
      enabled: enabledVal
    });
    createLiveSchedule(
      cronVal,
      newItem.prompt,
      true,
      {
        id: newItem.id,
        name: newItem.name,
        title: newItem.name,
        project: projVal,
        workspace: projVal,
        kind: newItem.kind,
        trigger_type: newItem.triggerType,
        enabled: enabledVal
      }
    ).then(() => fetchLiveSchedules());
    state.createDraft.name = "";
    state.createDraft.prompt = "";
    state.createDraft.cronExpr = scheduleToCron(state.createDraft.schedule);
    state.createDraft.enabled = true;
    state.selectedId = newItem.id;
    state.viewMode = "list";
    render();
  }
});

document.addEventListener("change", (ev) => {
  const t = ev.target;
  if (!(t instanceof Element) || !isInAutomationsScope(t)) return;
  const action = t.dataset.action;
  if (!action) return;
  const s = getScheduleRef(t.dataset.scope);
  const syncCreateCron = () => {
    if (t.dataset.scope === "create" && s) {
      state.createDraft.cronExpr = scheduleToCron(s);
    }
  };
  if (action === "sched-repeat" && s) {
    if (t.value === "custom") { s.repeat = "days"; s.days = s.days && s.days.length ? s.days : [1, 3, 5]; }
    else if (t.value === "weekly") { s.repeat = "weekly"; s.days = [Array.isArray(s.days) && s.days.length ? s.days[0] : 1]; }
    else { s.repeat = t.value; }
    syncCreateCron();
    render();
  } else if (action === "sched-weekday" && s) {
    s.days = [Number(t.value)];
    syncCreateCron();
    render();
  } else if (action === "sched-time" && s) {
    const [h, m] = t.value.split(":").map(Number);
    s.hour = h;
    s.minute = m;
    syncCreateCron();
    render();
  } else if (action === "sched-every-hours" && s) {
    s.everyHours = Number(t.value);
    syncCreateCron();
    render();
  } else if (action === "sched-custom-unit" && s) {
    s.repeat = t.value === "hours" ? "hours" : (t.value === "month" ? "monthly" : "days");
    syncCreateCron();
    render();
  } else if (action === "sched-dom" && s) {
    s.dayOfMonth = Number(t.value);
    syncCreateCron();
    render();
  } else if (action === "draft-model") {
    state.draftModel = t.value;
  } else if (action === "draft-conv-mode") {
    state.draftConvMode = t.value;
  } else if (action === "create-event-name") {
    state.createDraft.eventTriggerName = t.value;
  }
});

document.addEventListener("input", (ev) => {
  const t = ev.target;
  if (!(t instanceof Element) || !isInAutomationsScope(t)) return;
  if (t.dataset.testid === "sidecars-search-input") {
    state.searchQuery = t.value;
    if (ev.isComposing) return;
    rerenderSearchInput(t, t.selectionStart, t.selectionEnd);
  } else if (t.dataset.testid === "new-sidecar-name") {
    state.createDraft.name = t.value;
    const mount = resolveMount();
    const btn = mount?.querySelector('[data-testid="new-sidecar-submit"]');
    if (btn) btn.disabled = !state.createDraft.name.trim() || !state.createDraft.prompt.trim();
    const pill = mount?.querySelector('[data-testid="new-sidecar-title-required"]');
    if (pill) pill.style.display = state.createDraft.name.trim() ? "none" : "";
  } else if (t.dataset.testid === "new-sidecar-prompt") {
    state.createDraft.prompt = t.value;
    const mount = resolveMount();
    const btn = mount?.querySelector('[data-testid="new-sidecar-submit"]');
    if (btn) btn.disabled = !state.createDraft.name.trim() || !state.createDraft.prompt.trim();
    const pill = mount?.querySelector('[data-testid="new-sidecar-instructions-required"]');
    if (pill) pill.style.display = state.createDraft.prompt.trim() ? "none" : "";
  } else if (t.dataset.role === "new-sidecar-cron") {
    state.createDraft.cronExpr = t.value;
  } else if (t.dataset.role === "new-sidecar-project") {
    state.createDraft.projectName = t.value;
  } else if (t.dataset.role === "new-sidecar-enabled") {
    state.createDraft.enabled = Boolean(t.checked);
  }
});

document.addEventListener("compositionend", (ev) => {
  const t = ev.target;
  if (!(t instanceof Element) || !isInAutomationsScope(t)) return;
  if (t.dataset.testid === "sidecars-search-input") {
    rerenderSearchInput(t, t.selectionStart, t.selectionEnd);
  }
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && state.viewMode === "create") {
    ev.preventDefault();
    state.viewMode = state.automations.length ? "list" : "empty";
    render();
    return;
  }
  const t = ev.target;
  if (!(t instanceof Element) || !isInAutomationsScope(t)) return;
  if (t.dataset.role === "title-input" && ev.key === "Enter") {
    const item = state.automations.find(a => a.id === state.selectedId);
    if (item && t.value.trim()) {
      item.name = t.value.trim();
      state.editingTitle = false;
      render();
    }
    return;
  }
  if ((ev.key === "Enter" || ev.key === " ") && t.dataset.action === "open-detail" && !t.closest("button")) {
    ev.preventDefault();
    state.selectedId = t.dataset.id;
    state.viewMode = "detail";
    state.editingSettings = false;
    state.editingInstructions = false;
    state.editingTitle = false;
    state.showAllRuns = false;
    render();
  } else if ((ev.key === "Enter" || ev.key === " ") && t.dataset.action === "toggle-settings-edit") {
    ev.preventDefault();
    t.click();
  }
});

function isStylesheetLoaded() {
  if (typeof document === "undefined") return true;
  const link = document.querySelector('link[href*="automations.css"]');
  if (link && link.sheet) return true;
  try {
    return Array.from(document.styleSheets || []).some(
      s => typeof s.href === "string" && s.href.includes("automations.css")
    );
  } catch (_) {
    return Boolean(link && link.sheet);
  }
}

let stylesheetLoadPromise = null;
function ensureStylesheetLoaded() {
  if (typeof document === "undefined" || !document.head) return Promise.resolve();
  if (isStylesheetLoaded()) return Promise.resolve();
  if (stylesheetLoadPromise) return stylesheetLoadPromise;
  let link = document.querySelector('link[href*="automations.css"]');
  if (!link) {
    link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/ui/automations/automations.css";
    document.head.appendChild(link);
  }
  if (link.sheet) return Promise.resolve();
  stylesheetLoadPromise = new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    link.addEventListener("load", done, { once: true });
    link.addEventListener("error", done, { once: true });
    setTimeout(done, 2000);
  });
  return stylesheetLoadPromise;
}

/* Host / Orchestrator integration hook */
window.CSGAutomations = {
  abComponentKey: AB_COMPONENT_KEY,
  surfaceIds: Object.freeze({ automations: CSG_SURF_ID_AUTOMATIONS, plugins: CSG_SURF_ID_PLUGINS }),
  shouldUseCustom: shouldUseCustomPluginsAuto,
  actions: CSG_ACTIONS,
  ensureStylesheetLoaded,
  mount: (el) => {
    mountContainer = el || null;
    const finishMount = () => {
      if (mountContainer) {
        mountContainer.classList.add("csg-automations-root");
        mountContainer.innerHTML = "";
        mountContainer.setAttribute("data-testid", "sidecars-view");
        mountContainer.setAttribute("data-sidecar-type", "automation");
        /* Match live_rip/automations.html empty state until live /api/automations responds */
        state.automations = [];
        state.viewMode = "empty";
      }
      render();
      if (mountContainer && mountContainer.style.visibility === "hidden") {
        mountContainer.style.visibility = "";
      }
      fetchLiveGoals();
      fetchLiveSchedules();
    };
    if (mountContainer && !isStylesheetLoaded()) {
      mountContainer.style.visibility = "hidden";
      ensureStylesheetLoaded().then(finishMount);
      return;
    }
    ensureStylesheetLoaded();
    finishMount();
  },
  unmount: () => {
    mountContainer = null;
  },
  getState: () => state,
  setApiBase: (base) => {
    state.apiBase = base;
  },
  refreshGoalsAndSchedules: async () => {
    await Promise.all([fetchLiveGoals(), fetchLiveSchedules()]);
    return { goals: state.goals, schedules: state.schedules };
  },
  createGoal: createLiveGoal,
  updateGoal: updateLiveGoal,
  cancelGoal: cancelLiveGoal,
  createSchedule: createLiveSchedule,
  cancelSchedule: cancelLiveSchedule,
  postAutomation: postLiveAutomation,
  setAutomations: (list) => {
    state.automations = Array.isArray(list) ? list : [];
    state.viewMode = state.automations.length ? "list" : "empty";
    render();
  },
  onOrchestratorEvent: (evt) => {
    if (!evt || !evt.automationId) return;
    const item = state.automations.find(a => a.id === evt.automationId);
    if (!item) return;
    if (evt.sidecarStatus) item.status = evt.sidecarStatus;
    if (evt.run) item.runs.unshift(evt.run);
    render();
  }
};

render();
})();
