const BINARY_MAGIC_0 = 0x43; /* C */
const BINARY_MAGIC_1 = 0x53; /* S */
const BINARY_MAGIC_2 = 0x47; /* G */
const BINARY_MAGIC_3 = 0x54; /* T */
const BINARY_VERSION = 1;

const THREAD_FLAG_RUNNING = 0x01;
const THREAD_FLAG_HAS_DIFF = 0x02;

const TURN_FLAG_COLLAPSIBLE = 0x01;
const TURN_FLAG_HAS_DIFF = 0x02;

const ROLE_TO_CODE = {
  user: 0,
  assistant: 1,
  tool: 2,
  system: 3,
  status: 4,
  thinking: 5,
};
const CODE_TO_ROLE = ["user", "assistant", "tool", "system", "status", "thinking"];

const KIND_TO_CODE = {
  "": 0,
  tool: 1,
  system: 2,
  status: 3,
  agent_message: 4,
  thinking: 5,
};
const CODE_TO_KIND = ["", "tool", "system", "status", "agent_message", "thinking"];

const STEP_STATUS_TO_CODE = {
  pending: 0,
  in_progress: 1,
  done: 2,
  failed: 3,
  skipped: 4,
};
const CODE_TO_STEP_STATUS = ["pending", "in_progress", "done", "failed", "skipped"];

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: true });

/* Exact 27-entry sticker filename table synced from /home/dev/NekoWaifu-gif/stickers.json */
export const STICKER_FILES = Object.freeze([
  "file_4486138.gif", "file_4486139.gif", "file_4486136.gif", "file_4486140.gif",
  "file_4486137.gif", "file_4486135.gif", "file_4486142.gif", "file_4486141.gif",
  "file_4486145.gif", "file_4486144.gif", "file_4486143.gif", "file_4486146.gif",
  "file_4486147.gif", "file_4486148.gif", "file_4486149.gif", "file_4486150.gif",
  "file_4486151.gif", "file_4486152.gif", "file_4486153.gif", "file_4486154.gif",
  "file_4486155.gif", "file_4486156.gif", "file_4486157.gif", "file_4486158.gif",
  "file_4486159.gif", "file_4486161.gif", "file_4486160.gif",
]);

const STICKER_FILE_TO_INDEX = new Map(STICKER_FILES.map((name, idx) => [name.toLowerCase(), idx]));

const STICKER_EMOJI_TO_ID = {
  "\uD83D\uDE02": 0, "\uD83E\uDD23": 0, "\uD83D\uDE18": 1, "\uD83D\uDC4D": 2,
  "\uD83D\uDE31": 3, "\uD83D\uDC4B": 4, "\uD83D\uDE22": 5, "\uD83E\uDD2A": 6,
  "\uD83D\uDE2E": 7, "\uD83D\uDE21": 8, "\uD83D\uDD95": 9, "\uD83E\uDD29": 10,
  "\uD83D\uDE43": 11, "\uD83C\uDF51": 12, "\uD83E\uDD11": 13, "\uD83D\uDE07": 14,
  "\uD83D\uDE35\u200D\uD83D\uDCAB": 15, "\uD83E\uDD70": 16, "\uD83D\uDE09": 17,
  "\uD83D\uDE0E": 18, "\uD83E\uDD74": 19, "\uD83D\uDE0D": 20, "\u270C\uFE0F": 21,
  "\u270C": 21, "\uD83E\uDD2D": 22, "\uD83E\uDD72": 23, "\uD83E\uDD73": 24,
  "\uD83D\uDE03": 25, "\uD83E\uDD79": 26,
};

const STICKER_ALIAS_TO_ID = {
  laugh: 0, lol: 0, lmao: 0, kiss: 1,
  ok: 2, okay: 2, yes: 2, done: 2, check: 2, good: 2, nice: 2, thumbsup: 2,
  thumbs_up: 2, approved: 2, ship: 2, green: 2, pass: 2,
  shock: 3, omg: 3, panic: 3, wave: 4, hi: 4, hello: 4, bye: 4, sad: 5, cry: 5,
  crazy: 6, silly: 6, goofy: 6, wow: 7, surprised: 7, angry: 8, mad: 8, rage: 8,
  star: 10, excited: 10, sparkle: 10, hype: 10, awesome: 10, upside: 11, fine: 11,
  peach: 12, money: 13, cash: 13, angel: 14, innocent: 14, dizzy: 15, confused: 15,
  love: 16, blush: 16, uwu: 16, cute: 16, aww: 16, hug: 16, wink: 17, flirt: 17,
  smug: 17, cool: 18, clean: 18, smooth: 18, woozy: 19, tired: 19, oof: 19,
  heart: 20, hearts: 20, heart_eyes: 20, adore: 20, peace: 21, victory: 21, gg: 21,
  giggle: 22, oops: 22, shy: 22, relief: 23, phew: 23, pain: 23, party: 24,
  celebrate: 24, yay: 24, win: 24, cheers: 24, happy: 25, smile: 25, grin: 25,
  glad: 25, pleading: 26, thanks: 26, thank: 26, grateful: 26,
};

const STICKER_PLACEHOLDER_WORDS = new Set(["n", "id", "num", "number", "index", "0-26"]);

/* Verbatim Antigravity SVG icons */
const CHEVRON_RIGHT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 transition-all duration-200 text-muted-foreground group-hover:text-secondary-foreground">' +
  '<path d="M517.85-480 354.92-642.92q-8.3-8.31-8.5-20.89-.19-12.57 8.5-21.27 8.7-8.69 21.08-8.69 12.38 0 21.08 8.69l179.77 179.77q5.61 5.62 7.92 11.85 2.31 6.23 2.31 13.46t-2.31 13.46q-2.31 6.23-7.92 11.85L397.08-274.92q-8.31 8.3-20.89 8.5-12.57.19-21.27-8.5-8.69-8.7-8.69-21.08 0-12.38 8.69-21.08L517.85-480Z"></path>' +
  "</svg>";

const COPY_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4">' +
  '<path d="M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z"></path>' +
  "</svg>";

const FORK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4">' +
  '<path d="M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z"></path>' +
  "</svg>";

const THUMB_UP_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4">' +
  '<path d="M709.23-140H288.46V-620L553.85-883.84L587.69-850q6.23,6.23 10.35,16.5t4.12,19.35V-804L559.69-620h268q28.54,0 50.42,21.88T900-547.69v64.61q0,6.23-1.62,13.46t-3.62,13.46L780.15-185.69q-8.62,19.23-28.85,32.46T709.23-140ZM348.46-200H709.23q4.23,0 8.65-2.31t6.73-7.69L840-480v-67.69q0-5.39-3.46-8.85T827.69-560H483.85L534-779.23L348.46-594.46V-200Zm0-394.46V-560q0,0 0,3.46t0,8.85V-480v270q0,5.39 0,7.69t0,2.31V-594.46Zm-60-25.54v60H160v360H288.46v60H100V-620H288.46Z"></path>' +
  "</svg>";

const THUMB_DOWN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-4 w-4">' +
  '<path d="M250.77-803.84H671.54v480L406.15-60L372.31-93.85q-6.23-6.23-10.35-16.5t-4.12-19.35v-10.15l42.46-184h-268q-28.54,0-50.42-21.88T60-396.15v-64.61q0-6.23 1.62-13.46t3.62-13.46L179.85-758.15q8.62-19.23 28.85-32.46t42.08-13.23Zm360.77,60H250.77q-4.23,0-8.65,2.31t-6.73,7.69L120-463.84v67.69q0,5.39 3.46,8.85t8.85,3.46H476.15L426-164.61L611.54-349.38V-743.84Zm0,394.46v-34.46q0,0 0-3.46t0-8.85v-67.69v-270q0-5.39 0-7.69t0-2.31v394.46Zm60,25.54v-60H800v-360H671.54v-60H860v480H671.54Z"></path>' +
  "</svg>";

const UNDO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4">' +
  '<path d="M280-200v-80h284q63 0 109.5-40T720-420q0-60-46.5-100T564-560H312l104 104-56 56-200-200 200-200 56 56-104 104h252q97 0 166.5 63T800-420q0 94-69.5 157T564-200H280Z"></path>' +
  "</svg>";

const DIFFERENCE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 opacity-70">' +
  '<path d="M500-520h80v-80h80v-80h-80v-80h-80v80h-80v80h80v80Zm-80 160h240v-80H420v80ZM320-200q-33 0-56.5-23.5T240-280v-560q0-33 23.5-56.5T320-920h280l240 240v400q0 33-23.5 56.5T760-200H320Zm0-80h440v-360L560-840H320v560ZM160-40q-33 0-56.5-23.5T80-120v-560h80v560h440v80H160Zm160-240v-560 560Z"></path>' +
  "</svg>";

const CHAT_BUBBLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">' +
  '<path d="M240-400h320v-80H240v80Zm0-120h480v-80H240v80Zm0-120h480v-80H240v80ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H240L80-80Zm126-240h594v-480H160v525l46-45Zm-46 0v-480 480Z"></path>' +
  "</svg>";

const SIDECAR_DASHBOARD_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">' +
  '<path d="M520-600v-240h320v240H520ZM120-440v-400h320v400H120Zm400 320v-400h320v400H520Zm-400 0v-240h320v240H120Zm80-400h160v-240H200v240Zm400 320h160v-240H600v240Zm0-480h160v-80H600v80ZM200-200h160v-80H200v80Z"></path>' +
  "</svg>";

const SIDECAR_EXTENSION_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">' +
  '<path d="M360-120H200q-33 0-56.5-23.5T120-200v-160q48 0 84-30t36-70q0-40-36-70t-84-30v-160q0-33 23.5-56.5T200-800h160q0-48 30-84t70-36q40 0 70 36t30 84h160q33 0 56.5 23.5T800-720v160q48 0 84 30t36 70q0-40-36 70t-84 30v160q0 33-23.5 56.5T720-120H560q0-48-30-84t-70-36q-40 0-70 36t-30 84Z"></path>' +
  "</svg>";

const SWARM_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">' +
  '<path d="M480-80 200-240v-320l280-160 280 160v320L480-80Zm0-92 200-114v-228L480-628 280-514v228l200 114Z"></path>' +
  "</svg>";

const GITHUB_LINK_SVG =
  '<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="shrink-0">' +
  '<path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0 0 16 8c0-4.42-3.58-8-8-8Z"></path>' +
  "</svg>";

const EXTERNAL_LINK_SVG =
  '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="shrink-0 opacity-75">' +
  '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>' +
  '<polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line>' +
  "</svg>";

const ARTIFACT_DOC_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 opacity-75">' +
  '<path d="M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z"></path>' +
  "</svg>";

const MD_BADGE_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">' +
  '<rect x="2" y="4" width="20" height="16" rx="2.5" stroke="#58a6ff" stroke-width="1.7"></rect>' +
  '<path d="M5.5 15V9l2.5 3 2.5-3v6M16 9v6m0 0-2-2m2 2 2-2" stroke="#58a6ff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"></path>' +
  "</svg>";

const CODE_FILE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">' +
  '<path d="M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z"></path>' +
  "</svg>";

const CMD_ERROR_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">' +
  '<path d="M480-280q17 0 28.5-11.5T520-320q0-17-11.5-28.5T480-360q-17 0-28.5 11.5T440-320q0 17 11.5 28.5T480-280Zm-40-160h80v-240h-80v240Zm40 360q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"></path>' +
  "</svg>";

const STEP_CHECK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-green-500">' +
  '<path d="m424-296 282-282-56-56-226 226-114-114-56 56 170 170Zm56 216q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"></path>' +
  "</svg>";

const STEP_PROGRESS_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="shrink-0 text-foreground">' +
  '<circle cx="5.5" cy="5.5" r="1.45"></circle><circle cx="10.5" cy="5.5" r="1.45" opacity="0.55"></circle>' +
  '<circle cx="5.5" cy="10.5" r="1.45" opacity="0.55"></circle><circle cx="10.5" cy="10.5" r="1.45"></circle>' +
  "</svg>";

const STEP_PENDING_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true" class="shrink-0 text-muted-foreground">' +
  '<circle cx="12" cy="12" r="8.5"></circle>' +
  "</svg>";

const STEP_CANCEL_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground">' +
  '<path d="m336-280 144-144 144 144 56-56-144-144 144-144-56-56-144 144-144-144-56 56 144 144-144 144 56 56ZM480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z"></path>' +
  "</svg>";

/* Verbatim 2x2 dot loading spinner from parity/dom/live_rip/chat_thread.html */
const STATUS_LOADING_SPINNER_HTML =
  '<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-70" data-testid="status-loading-spinner" style="width: 16px; height: 16px; grid-template-columns: repeat(2, 4px); gap: 2px;">' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out 0s infinite normal none running agentStateDot;"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -1.05s infinite normal none running agentStateDot;"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.7s infinite normal none running agentStateDot;"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.35s infinite normal none running agentStateDot;"></span>' +
  "</span>";

const ACTION_BTN_CLS =
  "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 rounded-md";

const WORKED_BTN_CLS =
  "group flex items-center gap-1 text-left text-base px-2 min-h-8 py-1 rounded-lg tabular-nums select-none cursor-pointer w-full text-foreground hover:bg-muted transition-[opacity,background-color] bg-transparent border-0";

const CI_FIREHOSE_RE =
  /(?:^|\n)\s*(?:###\s*`Fracital\/|\|\s*Verdict\s*\|\s*Risk\s*\|\s*Safe to Ship\s*\||\[CI (?:RED|GREEN)\])/i;
const SYSTEM_MSG_RE = /\[Cross-project message\]|\[board\]|<SYSTEM_MESSAGE>/i;
const GENERIC_TITLE_RE =
  /^(?:ci\s+watchdog|ci\s+firehose|system|status|message|notification|agent\s+message|message\s+from\s+system)$/i;

const STICKER_LINE_RE =
  /^\s*(?:\[sticker:([^\[\]\s]{1,32})\]|<sticker(?:\s+[^>]*(?:id|index)="(\d{1,2})"[^>]*|:(\d{1,2}))\s*\/?>)\s*$/i;

const BRAIN_IMAGE_PATH_RE =
  /^(?:file:\/\/)?\/(?:home|Users)\/[^/\s]+\/\.gemini\/antigravity\/brain\/(.+)$/i;

const NEKO_STICKER_PATH_RE =
  /^(?:file:\/\/)?(?:\/(?:home|Users)\/[^/\s]+\/(?:NekoWaifu-gif|\.gemini\/antigravity\/brain\/[^/\s]+)|\/api\/stickers)\/(file_\d+\.gif)$/i;

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHref(rawUrl) {
  const u = String(rawUrl ?? "").trim();
  if (!u) return "";
  if (/^(https?:|file:|sidecar:|conversation:)\/\//i.test(u) || u.startsWith("/")) {
    return escapeHtml(u);
  }
  return "";
}

function unquoteArg(value) {
  if (value === null || value === undefined) return "";
  let s = String(value).trim();
  for (let pass = 0; pass < 4; pass++) {
    const prev = s;
    if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
      s = s.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\").trim();
    } else if (s.length >= 2 && s.startsWith("'") && s.endsWith("'")) {
      s = s.slice(1, -1).replace(/\\'/g, "'").trim();
    } else {
      if (s.startsWith('\\"')) s = s.slice(2).trim();
      if (s.endsWith('\\"')) s = s.slice(0, -2).trim();
      while (s.startsWith('"')) s = s.slice(1).trim();
      while (s.endsWith('"')) s = s.slice(0, -1).trim();
    }
    if (s === prev) break;
  }
  return s.replace(/\\"/g, '"').replace(/^"+|"+$/g, "").trim();
}

export function parseTimestampMs(raw) {
  if (typeof raw === "number") {
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    return raw < 1e12 ? Math.round(raw * 1000) : Math.round(raw);
  }
  const s = String(raw ?? "").trim();
  if (!s) return 0;
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n < 1e12 ? Math.round(n * 1000) : Math.round(n);
  }
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function formatRelativeTime(raw, nowMs = Date.now()) {
  const tsMs = parseTimestampMs(raw);
  if (!tsMs) return "";
  const diffSec = Math.max(0, Math.floor((nowMs - tsMs) / 1000));
  if (diffSec < 60) return "just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  return `${months}mo ago`;
}

function makeExtGlyphSvg(color, glyph) {
  return (
    '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" class="h-3.5 w-3.5 shrink-0">' +
    `<rect x="1" y="2" width="14" height="12" rx="2.5" stroke="${color}" stroke-width="1.35"></rect>` +
    `<text x="8" y="10.8" text-anchor="middle" fill="${color}" font-family="ui-monospace,monospace" font-size="6.8" font-weight="700">${glyph}</text>` +
    "</svg>"
  );
}

function getFileExtensionIconSvg(filePath) {
  const p = String(filePath ?? "").toLowerCase();
  if (/\.mdx?$/.test(p)) return MD_BADGE_SVG;
  if (/\.(?:c|h|cc|cpp|hpp)$/.test(p)) return makeExtGlyphSvg("#60a5fa", p.endsWith(".h") || p.endsWith(".hpp") ? "H" : "C");
  if (/\.(?:mjs|cjs|js|jsx)$/.test(p)) return makeExtGlyphSvg("#eab308", "JS");
  if (/\.tsx?$/.test(p)) return makeExtGlyphSvg("#3b82f6", "TS");
  if (/\.s?css$/.test(p)) return makeExtGlyphSvg("#38bdf8", "#");
  if (/\.jsonc?$/.test(p)) return makeExtGlyphSvg("#f59e0b", "{}");
  if (/\.html?$/.test(p)) return makeExtGlyphSvg("#f97316", "&lt;&gt;");
  if (/\.rs$/.test(p)) return makeExtGlyphSvg("#fb923c", "RS");
  if (/\.py$/.test(p)) return makeExtGlyphSvg("#60a5fa", "PY");
  if (/\.(?:sh|bash|zsh)$/.test(p)) return makeExtGlyphSvg("#4ade80", "$");
  return CODE_FILE_SVG;
}

export function resolveStickerTokenId(rawToken) {
  const tok = String(rawToken ?? "").trim();
  if (!tok || /[<>]/.test(tok) || /\s/.test(tok)) return null;
  if (/^\d+$/.test(tok)) {
    const n = Number(tok);
    if (!Number.isInteger(n) || n < 0) return null;
    return n < STICKER_FILES.length ? n : n % STICKER_FILES.length;
  }
  if (Object.prototype.hasOwnProperty.call(STICKER_EMOJI_TO_ID, tok)) {
    return STICKER_EMOJI_TO_ID[tok];
  }
  const lower = tok.toLowerCase();
  if (STICKER_PLACEHOLDER_WORDS.has(lower)) return null;
  const norm = lower.replace(/-/g, "_");
  if (Object.prototype.hasOwnProperty.call(STICKER_ALIAS_TO_ID, norm)) {
    return STICKER_ALIAS_TO_ID[norm];
  }
  if (/^[a-z0-9_-]{2,24}$/i.test(tok)) {
    let hash = 2166136261;
    for (let i = 0; i < lower.length; i += 1) {
      hash ^= lower.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash % STICKER_FILES.length;
  }
  return null;
}

export function resolveLocalStickerOrBrainUrl(rawHref) {
  const decoded = String(rawHref ?? "").trim();
  if (!decoded) return null;
  const stickerMatch = decoded.match(NEKO_STICKER_PATH_RE);
  if (stickerMatch) {
    const fileName = stickerMatch[1].toLowerCase();
    const idx = STICKER_FILE_TO_INDEX.get(fileName);
    if (idx !== undefined) {
      return { kind: "sticker", index: idx, src: `/api/stickers/${STICKER_FILES[idx]}` };
    }
  }
  const brainMatch = decoded.match(BRAIN_IMAGE_PATH_RE);
  if (brainMatch) {
    const relPath = `brain/${brainMatch[1]}`;
    const baseName = relPath.split("/").pop()?.toLowerCase() || "";
    const idx = STICKER_FILE_TO_INDEX.get(baseName);
    if (idx !== undefined) {
      return { kind: "sticker", index: idx, src: `/api/stickers/${STICKER_FILES[idx]}` };
    }
    return { kind: "brain_image", src: `/api/attachments?path=${encodeURIComponent(relPath)}` };
  }
  return null;
}

export function renderAnimatedStickerHtml(indexOrToken, altOverride = "") {
  const n = resolveStickerTokenId(indexOrToken);
  if (n === null || n < 0 || n >= STICKER_FILES.length) return "";
  const fileName = STICKER_FILES[n];
  const alt = escapeHtml(String(altOverride || `Sticker ${n}`).trim() || `Sticker ${n}`);
  return (
    `<span class="block my-1.5" data-testid="animated-sticker" data-sticker-index="${n}">` +
    `<img class="block h-28 w-28 object-contain rounded-lg" data-agy-sticker="1" src="/api/stickers/${fileName}" alt="${alt}" decoding="async" />` +
    "</span>"
  );
}

function applyInlineEmphasis(s) {
  let out = s;
  out = out.replace(/\*\*\*([^*]+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  out = out.replace(/\*\*([^*]+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/~~([^~]+?)~~/g, "<del>$1</del>");
  out = out.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\*)/g, "$1<em>$2</em>");
  return out;
}

function renderExternalLinkHtml(safeHref, labelHtml, decodedHref) {
  const isGitHub = /^https?:\/\/(?:www\.)?github\.com(?:\/|$)/i.test(String(decodedHref || ""));
  const ghIcon = isGitHub ? GITHUB_LINK_SVG : "";
  return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 no-underline align-baseline">${ghIcon}<span>${labelHtml}</span>${EXTERNAL_LINK_SVG}</a>`;
}

export function renderInlineMarkdownHtml(raw) {
  let out = escapeHtml(String(raw ?? ""));
  const htmlSlots = [];
  const stashHtml = (snippet) => {
    const idx = htmlSlots.length;
    htmlSlots.push(snippet);
    return `\x00SLOT${idx}\x00`;
  };

  out = out.replace(/`(\[sticker:[^\[\]\s`]{1,32}\])`/gi, "$1");

  /* Protect backtick inline code spans first so emphasis never corrupts code */
  out = out.replace(/(`+)([^`]+?)\1/g, (_, _ticks, inner) =>
    stashHtml(
      `<code class="inline bg-muted text-code rounded px-1 py-0.5 text-[0.9em] font-mono">${inner.trim()}</code>`
    )
  );

  /* Animated sticker shorthand tokens */
  out = out.replace(/\[sticker:([^\[\]\s]{1,32})\]/gi, (full, tok) => {
    const html = renderAnimatedStickerHtml(tok);
    return html ? stashHtml(html) : full;
  });
  out = out.replace(
    /&lt;sticker(?:\s+[^&]*?(?:id|index)=&quot;(\d{1,2})&quot;[^&]*?|:(\d{1,2}))\s*\/?&gt;/gi,
    (_, id1, id2) => {
      const html = renderAnimatedStickerHtml(id1 !== undefined ? id1 : id2);
      return html ? stashHtml(html) : "";
    }
  );
  out = out.replace(/&lt;\/?sticker\b[^&]*?&gt;/gi, "");

  /* Markdown images and links: animated stickers, sidecar://, conversation://, file://, external */
  out = out.replace(/(!?)\[([^\]]+)\]\((?:&lt;)?([^)\r\n<>]+?)(?:&gt;)?\)/g, (_, bang, label, rawHref) => {
    const decodedHref = rawHref.replace(/&amp;/g, "&").trim();
    const formattedLabel = applyInlineEmphasis(label);

    if (bang === "!") {
      const localMedia = resolveLocalStickerOrBrainUrl(decodedHref);
      if (localMedia && localMedia.kind === "sticker") {
        return stashHtml(renderAnimatedStickerHtml(localMedia.index, label));
      }
      if (localMedia && localMedia.kind === "brain_image") {
        return stashHtml(
          `<span class="block my-1.5" data-testid="animated-sticker"><img class="block max-h-48 max-w-full rounded-lg object-contain" src="${escapeHtml(localMedia.src)}" alt="${label}" decoding="async" /></span>`
        );
      }
      const safeImgHref = sanitizeHref(decodedHref);
      if (safeImgHref && /^(?:https?:\/\/|\/)/i.test(decodedHref)) {
        return stashHtml(
          `<img class="block my-1.5 max-h-48 max-w-full rounded-lg object-contain" src="${safeImgHref}" alt="${label}" decoding="async" />`
        );
      }
      return formattedLabel;
    }

    if (decodedHref === "[redacted-path]") {
      return stashHtml(
        `<span class="inline-pill select-none inline-flex items-baseline align-baseline gap-1 rounded-md px-1 py-0.5 text-muted-foreground font-medium" title="Local path redacted">${formattedLabel}</span>`
      );
    }

    const safeHref = sanitizeHref(decodedHref);
    if (!safeHref) return formattedLabel;

    if (/^sidecar:\/\//i.test(decodedHref)) {
      const target = decodedHref.replace(/^sidecar:\/\//i, "").toLowerCase();
      const isSwarm = target.startsWith("swarm");
      const isDashboard = target.startsWith("dashboard");
      if (isDashboard) {
        return stashHtml(
          `<button type="button" data-testid="sidecar-dashboard-pill" class="select-none inline-flex items-center align-baseline text-sm font-medium inline-pill gap-1 rounded-full border border-border px-2 py-0.5 text-foreground cursor-pointer hover:bg-secondary transition-[background-color,opacity]" ` +
          `title="Dashboard" data-quotable-inline="true" data-sidecar-uri="${safeHref}">` +
          `<span class="inline-flex self-center shrink-0 items-center justify-center">${SIDECAR_DASHBOARD_SVG}</span>` +
          `<span class="break-all leading-tight text-left">${formattedLabel}</span>` +
          "</button>"
        );
      }
      const iconHtml = isSwarm ? SWARM_ICON_SVG : SIDECAR_EXTENSION_SVG;
      const titleStr = isSwarm ? "Swarm" : "Sidecar";
      const tidAttr = isSwarm ? ' data-testid="remote-swarm-board-pill"' : ' data-testid="sidecar-pill"';
      return stashHtml(
        `<button type="button"${tidAttr} class="select-none inline-flex items-baseline align-baseline text-base font-medium inline-pill gap-0.5 rounded-md p-0.5 text-link cursor-pointer hover:bg-secondary transition-[background-color,opacity] bg-transparent border-0" ` +
        `style="color: var(--agy-theme-link, #d8716c); background: transparent; border: 0;" ` +
        `title="${titleStr}" data-quotable-inline="true" data-sidecar-uri="${safeHref}">` +
        `<span class="inline-flex self-center shrink-0 items-center justify-center">${iconHtml}</span>` +
        `<span class="break-all leading-tight text-left">${formattedLabel}</span>` +
        "</button>"
      );
    }

    if (/^file:\/\//i.test(decodedHref)) {
      const rawWithoutScheme = decodedHref.replace(/^file:\/\//i, "");
      const hashIdx = rawWithoutScheme.indexOf("#");
      const cleanPath = hashIdx >= 0 ? rawWithoutScheme.slice(0, hashIdx) : rawWithoutScheme;
      const hashFrag = hashIdx >= 0 ? rawWithoutScheme.slice(hashIdx + 1) : "";
      const lineMatch = hashFrag.match(/^L(\d+)(?:-L(\d+))?$/i);
      const lineBadge = lineMatch
        ? `<span class="text-xs text-muted-foreground font-mono">:${lineMatch[1]}${lineMatch[2] ? "-" + lineMatch[2] : ""}</span>`
        : "";
      const badgeSvg = getFileExtensionIconSvg(cleanPath);
      const titleVal = escapeHtml(`${cleanPath}${lineMatch ? "#" + hashFrag : ""}`);
      return stashHtml(
        `<a href="${safeHref}" data-testid="file-pill" class="inline-pill select-none inline-flex items-baseline align-baseline gap-1 rounded-md px-1 py-0.5 text-link font-medium no-underline hover:bg-secondary transition-[background-color]" ` +
        `style="text-decoration: none; color: var(--agy-theme-link, #d8716c);" ` +
        `data-quotable-inline="true" data-file-uri="${safeHref}" title="${titleVal}">` +
        `<span class="inline-flex self-center shrink-0 items-center justify-center">${badgeSvg}</span>` +
        `<bdi class="context-scope-mention break-all leading-tight text-left">${formattedLabel}</bdi>` +
        `${lineBadge}` +
        "</a>"
      );
    }

    if (/^conversation:\/\//i.test(decodedHref)) {
      const convId = escapeHtml(decodedHref.replace(/^conversation:\/\//i, ""));
      return stashHtml(
        `<button type="button" data-testid="conversation-pill" class="select-none inline-flex items-baseline align-baseline text-base font-medium inline-pill gap-0.5 rounded-md p-0.5 text-link cursor-pointer hover:bg-secondary transition-[background-color,opacity] bg-transparent border-0" ` +
        `data-quotable-inline="true" data-conversation-id="${convId}">` +
        `<span class="inline-flex self-center shrink-0 items-center justify-center">${CHAT_BUBBLE_SVG}</span>` +
        `<span class="break-all leading-tight text-left">${formattedLabel}</span>` +
        "</button>"
      );
    }

    return stashHtml(renderExternalLinkHtml(safeHref, formattedLabel, decodedHref));
  });

  out = applyInlineEmphasis(out);
  out = out.replace(/\x00SLOT(\d+)\x00/g, (_, idx) => htmlSlots[Number(idx)] || "");
  out = out.replace(/\x00SLOT(\d+)\x00/g, (_, idx) => htmlSlots[Number(idx)] || "");
  return out;
}

export function renderMarkdownHtml(rawText) {
  const src = String(rawText ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/<!--\s*GOAL_(?:COMPLETE|CANCELLED)\s*-->/gi, "")
    .trim();
  if (!src) return "";

  const lines = src.split("\n");
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    /* Fenced code block */
    const fenceM = line.match(/^\s*```([a-zA-Z0-9_+-]*)\s*$/);
    if (fenceM) {
      const lang = escapeHtml(fenceM[1] || "text");
      const codeLines = [];
      i++;
      while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) {
        codeLines.push(lines[i]);
        i++;
      }
      if (i < lines.length) i++;
      blocks.push(
        '<div dir="ltr" class="md-code-surface relative whitespace-pre-wrap my-2 rounded-xl bg-muted border border-border">' +
        '<div class="min-h-7 relative box-border flex flex-row items-center justify-between rounded-t border-b border-border px-2 py-0.5">' +
        `<div class="font-sans text-base text-muted-foreground">${lang}</div>` +
        '<div class="flex flex-row items-center gap-2 justify-end">' +
        `<button type="button" class="appearance-none bg-transparent border-0 p-0 cursor-pointer text-secondary-foreground hover:text-foreground transition-colors" aria-label="Copy" title="Copy">${COPY_SVG}</button>` +
        "</div></div>" +
        `<div class="p-3"><pre dir="ltr" class="m-0 whitespace-pre-wrap break-words font-mono text-sm"><code dir="ltr" class="language-${lang}">${escapeHtml(codeLines.join("\n"))}</code></pre></div>` +
        "</div>"
      );
      continue;
    }

    /* Heading */
    const headM = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*$/);
    if (headM) {
      const lvl = headM[1].length;
      blocks.push(`<h${lvl} class="font-semibold text-foreground">${renderInlineMarkdownHtml(headM[2])}</h${lvl}>`);
      i++;
      continue;
    }

    /* Horizontal rule */
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      blocks.push('<hr class="border-t border-border my-2 w-full" />');
      i++;
      continue;
    }

    /* Table */
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const splitRow = (r) =>
        r.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        bodyRows.push(splitRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInlineMarkdownHtml(h)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${bodyRows.map((r) => `<tr>${r.map((c) => `<td>${renderInlineMarkdownHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
      blocks.push(`<div class="md-table-bleed"><div class="md-table-host"><div class="md-table-scroll"><table>${thead}${tbody}</table></div></div></div>`);
      continue;
    }

    /* Blockquote or GitHub alert */
    if (/^\s*>\s?/.test(line)) {
      const qLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^\s*>\s?/, ""));
        i++;
      }
      const alertMatch = qLines[0] && qLines[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(.*)$/i);
      if (alertMatch) {
        const kind = alertMatch[1].toLowerCase();
        const bodyLines = [];
        if (alertMatch[2]) bodyLines.push(alertMatch[2]);
        for (let k = 1; k < qLines.length; k++) bodyLines.push(qLines[k]);
        blocks.push(
          `<div class="markdown-alert markdown-alert-${kind}">` +
          `<p class="markdown-alert-title">${alertMatch[1].toUpperCase()}</p>` +
          `<p>${bodyLines.map((ln) => renderInlineMarkdownHtml(ln)).join("<br />")}</p>` +
          "</div>"
        );
      } else {
        blocks.push(`<blockquote class="border-l-2 border-border pl-3 text-muted-foreground">${renderInlineMarkdownHtml(qLines.join("\n")).replace(/\n/g, "<br />")}</blockquote>`);
      }
      continue;
    }

    /* Unordered / task list */
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const rawItem = lines[i].replace(/^\s*[-*+]\s+/, "");
        const taskMatch = rawItem.match(/^\[( |x|X)\]\s+(.*)$/);
        if (taskMatch) {
          const checked = taskMatch[1].toLowerCase() === "x";
          items.push(
            `<li class="flex items-center gap-2"><input type="checkbox" disabled${checked ? " checked" : ""} />` +
            `<span>${renderInlineMarkdownHtml(taskMatch[2])}</span></li>`
          );
        } else {
          items.push(`<li>${renderInlineMarkdownHtml(rawItem)}</li>`);
        }
        i++;
      }
      blocks.push(`<ul class="list-disc pl-5">${items.join("")}</ul>`);
      continue;
    }

    /* Ordered list */
    const olStartMatch = line.match(/^\s*(\d+)\.\s+/);
    if (olStartMatch) {
      const startNum = Number(olStartMatch[1]);
      const startAttr = Number.isInteger(startNum) && startNum !== 1 ? ` start="${startNum}"` : "";
      const items = [];
      while (i < lines.length) {
        if (/^\s*\d+\.\s+/.test(lines[i])) {
          items.push(renderInlineMarkdownHtml(lines[i].replace(/^\s*\d+\.\s+/, "")));
          i++;
          continue;
        }
        if (items.length > 0 && /^\s{2,}[-*+]\s+/.test(lines[i])) {
          const subItems = [];
          while (i < lines.length && /^\s{2,}[-*+]\s+/.test(lines[i])) {
            const subLine = lines[i].trim().replace(/^[-*+]\s+/, "");
            subItems.push(`<li>${renderInlineMarkdownHtml(subLine)}</li>`);
            i++;
          }
          items[items.length - 1] += `<ul class="list-disc pl-5 mt-1 space-y-1">${subItems.join("")}</ul>`;
          continue;
        }
        if (items.length > 0 && /^\s{2,}\S/.test(lines[i]) && !/^\s*```/.test(lines[i])) {
          const subLine = lines[i].trim();
          items[items.length - 1] += `<br />${renderInlineMarkdownHtml(subLine)}`;
          i++;
          continue;
        }
        break;
      }
      blocks.push(`<ol class="list-decimal pl-5"${startAttr}>${items.map((x) => `<li>${x}</li>`).join("")}</ol>`);
      continue;
    }

    /* Standalone sticker line */
    const stickerLineM = line.match(STICKER_LINE_RE);
    if (stickerLineM) {
      const idx = stickerLineM[1] ?? stickerLineM[2] ?? stickerLineM[3];
      const stickerHtml = renderAnimatedStickerHtml(idx);
      if (stickerHtml) blocks.push(stickerHtml);
      i++;
      continue;
    }

    /* Standalone local brain/sticker markdown image line */
    const mdImgLineM = line.match(/^\s*!\[([^\]]*)\]\(([^)\r\n<>]+)\)\s*$/);
    if (mdImgLineM) {
      const localMedia = resolveLocalStickerOrBrainUrl(mdImgLineM[2]);
      if (localMedia && localMedia.kind === "sticker") {
        blocks.push(renderAnimatedStickerHtml(localMedia.index, mdImgLineM[1]));
        i++;
        continue;
      }
    }

    /* Paragraph */
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^\s*```/.test(lines[i]) &&
      !/^\s*#{1,6}\s+/.test(lines[i]) &&
      !/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !STICKER_LINE_RE.test(lines[i]) &&
      !(lines[i].includes("|") && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1]))
    ) {
      pLines.push(lines[i]);
      i++;
    }
    blocks.push(`<p>${renderInlineMarkdownHtml(pLines.join("\n")).replace(/\n/g, "<br />")}</p>`);
  }

  return blocks.join("");
}

function formatShortCwdBreadcrumb(cwd) {
  const raw = String(cwd ?? "").trim();
  if (!raw) return "";
  const homeNorm = raw.replace(/^\/home\/[^/]+(?=\/|$)/, "~").replace(/^\/Users\/[^/]+(?=\/|$)/, "~");
  if (homeNorm.length <= 24) return homeNorm;
  const parts = homeNorm.split("/").filter(Boolean);
  if (parts.length <= 2) return homeNorm;
  return `.../${parts.slice(-2).join("/")}`;
}

function fileExtBadge(basename) {
  const m = String(basename ?? "").match(/\.([a-z0-9]+)$/i);
  if (!m) return "";
  const ext = m[1].toUpperCase();
  if (ext === "JSON") return "{}";
  return ext.length <= 4 ? ext : "";
}

function renderRunCommandRowHtml(obj) {
  const summary = unquoteArg(obj.summary || obj.toolSummary || "");
  const explicitCmd = unquoteArg(obj.command || obj.commandLine || "");
  const commandLine = explicitCmd || summary;
  const cwd = unquoteArg(obj.cwd || "");
  const shortCwd = formatShortCwdBreadcrumb(cwd);
  const output = String(obj.output ?? "").trim().slice(0, 4000);
  const exitCode = Number.isFinite(obj.exitCode) ? obj.exitCode : null;
  const hasCardBody = Boolean(explicitCmd || cwd || output || exitCode !== null);

  const verb = (summary || commandLine) ? "Ran" : "Ran command";
  const detailText = summary && summary !== commandLine
    ? summary
    : (commandLine.length > 72 ? `${commandLine.slice(0, 69)}...` : commandLine);
  const isMonoDetail = !summary || summary === commandLine;
  const tooltip = summary && commandLine && summary !== commandLine
    ? `${summary} - ${commandLine}`
    : (commandLine || summary || "Ran command");
  const detailCls = isMonoDetail
    ? "truncate min-w-0 font-mono text-sm text-muted-foreground"
    : "truncate min-w-0";

  const headInner =
    `<span class="shrink-0">${escapeHtml(verb)}</span>` +
    (detailText ? `<span class="${detailCls}">${escapeHtml(detailText)}</span>` : "") +
    (hasCardBody ? `<span class="inline-flex shrink-0 items-center">${CHEVRON_RIGHT_SVG}</span>` : "");

  if (!hasCardBody) {
    return (
      '<div class="flex flex-col" data-testid="run-command-step">' +
      `<div class="flex items-center gap-1.5 text-muted-foreground min-w-0 w-full text-left bg-transparent border-0" title="${escapeHtml(tooltip)}">${headInner}</div>` +
      "</div>"
    );
  }

  const isErr = exitCode !== null && exitCode !== 0;
  const cwdHtml = shortCwd
    ? `<span class="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap font-mono text-muted-foreground" title="${escapeHtml(cwd)}">${escapeHtml(shortCwd)}</span>`
    : "";
  const promptText = shortCwd ? " $ " : "$ ";
  const copyBtnHtml = commandLine
    ? `<button type="button" class="cursor-pointer inline-flex items-center justify-center rounded-md p-1 text-secondary-foreground hover:text-foreground pointer-events-auto bg-transparent border-0" data-command="${escapeHtml(commandLine)}" aria-label="Copy command" title="Copy command">${COPY_SVG}</button>`
    : "";
  const exitHtml = exitCode !== null
    ? `<span class="${isErr ? "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-error" : "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-xs text-muted-foreground"}" data-exit-code="${exitCode}" title="Exit code ${exitCode}">${isErr ? CMD_ERROR_SVG : ""}<span>exit ${exitCode}</span></span>`
    : "";
  const outputHtml = output
    ? `<div class="pt-1 border-t border-border"><pre class="relative max-h-[200px] overflow-y-auto whitespace-pre-wrap break-all px-2 py-1 font-mono text-sm text-muted-foreground m-0">${escapeHtml(output)}</pre></div>`
    : "";

  return (
    '<div class="flex flex-col" data-testid="run-command-step">' +
    `<button type="button" class="flex items-center gap-1.5 text-muted-foreground min-w-0 w-full text-left bg-transparent border-0 cursor-pointer hover:text-foreground" aria-expanded="false" data-state="closed" title="${escapeHtml(tooltip)}">${headInner}</button>` +
    '<div class="hidden" data-open="false" hidden>' +
    '<div class="overflow-hidden min-h-0 flex flex-col py-0.5">' +
    '<div class="flex flex-col overflow-hidden rounded-lg border border-border shadow-sm bg-background mt-0.5" data-testid="run-command-card">' +
    '<div class="flex grow items-start justify-between px-2 py-1 relative cursor-default">' +
    `<pre class="max-h-[120px] flex-1 overflow-y-auto whitespace-pre-wrap break-all font-mono text-sm m-0">${cwdHtml}<span class="text-muted-foreground">${promptText}</span><span class="text-foreground">${escapeHtml(commandLine)}</span></pre>` +
    `<div class="absolute top-1 right-1 flex items-center gap-1 pl-6 transition-all duration-150">${copyBtnHtml}${exitHtml}</div>` +
    "</div>" +
    outputHtml +
    "</div></div></div></div>"
  );
}

function formatToolActionRowHtml(tc) {
  const obj = typeof tc === "object" && tc ? tc : { name: String(tc || "tool") };
  const rawName = unquoteArg(obj.name || obj.tool || "tool") || "tool";
  const lower = rawName.toLowerCase();
  if (/^(?:thinking|thought)$/i.test(lower)) return "";

  if (lower === "run_command" || lower === "bash" || lower.includes("terminal") || lower === "command") {
    return renderRunCommandRowHtml(obj);
  }

  const targetPath = unquoteArg(obj.path || "");
  const targetBase = targetPath ? targetPath.split("/").pop() : "";
  const startLine = Number(obj.startLine) || 0;
  const endLine = Number(obj.endLine) || 0;
  const lineRange = startLine > 0 ? (endLine > startLine ? ` #L${startLine}-${endLine}` : ` #L${startLine}`) : "";
  const extBadge = fileExtBadge(targetBase);
  const summary = unquoteArg(obj.summary || obj.toolSummary || "");

  let verb = "";
  let detail = "";
  let linkPath = "";

  if (lower === "read_file" || lower === "view_file" || lower.startsWith("view_file") || lower === "read") {
    verb = targetBase ? "Analyzed" : "Analyzed file";
    detail = targetBase ? `${extBadge ? `${extBadge} ` : ""}${targetBase}${lineRange}` : "";
    linkPath = targetPath;
  } else if (lower === "edit_file" || lower === "write_file" || lower.includes("replace_file") || lower.includes("edit") || lower.includes("write")) {
    verb = targetBase ? "Edited" : "Edited file";
    detail = targetBase ? `${extBadge ? `${extBadge} ` : ""}${targetBase}` : "";
    linkPath = targetPath;
  } else if (lower.includes("grep") || lower.includes("search") || lower.includes("find") || lower.includes("list_dir")) {
    verb = "Searched";
    detail = summary ? (summary.length > 56 ? `${summary.slice(0, 53)}...` : summary) : "workspace";
  } else if (lower === "read_board") {
    verb = "Read board";
  } else if (lower === "post_message") {
    verb = "Posted to board";
  } else if (lower === "swarm" || lower.startsWith("swarm_")) {
    verb = "Swarm";
    detail = summary || "action";
  } else {
    verb = rawName.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
    detail = targetBase || summary.slice(0, 64);
    linkPath = targetPath;
  }

  let bodyHtml = `<span class="shrink-0">${escapeHtml(verb)}</span>`;
  if (detail) {
    if (linkPath) {
      const href = linkPath.startsWith("file://") ? linkPath : `file://${linkPath}`;
      bodyHtml +=
        `<a href="${escapeHtml(href)}" data-file-uri="${escapeHtml(href)}" class="inline-pill inline-flex items-center gap-1 rounded px-1 text-link no-underline hover:bg-secondary truncate min-w-0" title="${escapeHtml(linkPath)}">` +
        `<bdi class="context-scope-mention truncate">${escapeHtml(detail)}</bdi></a>`;
    } else {
      bodyHtml += `<span class="truncate min-w-0 opacity-85">${escapeHtml(detail)}</span>`;
    }
  }
  return `<div class="flex items-center gap-1.5 text-muted-foreground min-w-0">${bodyHtml}</div>`;
}

export function isToolOnlyTurn(turn) {
  if (!turn || typeof turn !== "object") return false;
  const role = String(turn.role ?? "").toLowerCase();
  if (role === "user") return false;
  const text = String(turn.text ?? "").replace(/<!--\s*GOAL_(?:COMPLETE|CANCELLED)\s*-->/gi, "").trim();
  if (text) return false;
  const kind = String(turn.kind ?? "").toLowerCase();
  const title = String(turn.title ?? "").trim().toLowerCase();
  const hasTools = Array.isArray(turn.toolCalls) && turn.toolCalls.length > 0;
  return role === "tool" || kind === "tool" || hasTools || title === "tool execution" || title === "tool" || title === "worked";
}

export function formatWorkedForLabel(groupTurns, nextTurn = null) {
  let explicitSec = 0;
  let totalTools = 0;
  let minMs = Infinity;
  let maxMs = -Infinity;

  for (const gt of groupTurns) {
    const wf = Number(gt.workedForSec || 0);
    if (Number.isFinite(wf) && wf > 0) explicitSec += wf;
    if (Array.isArray(gt.toolCalls) && gt.toolCalls.length > 0) {
      totalTools += gt.toolCalls.length;
    } else {
      totalTools += 1;
    }
    const tsMs = parseTimestampMs(gt.timestampMs);
    if (tsMs > 0) {
      if (tsMs < minMs) minMs = tsMs;
      if (tsMs > maxMs) maxMs = tsMs;
    }
  }

  if (nextTurn && String(nextTurn.role ?? "").toLowerCase() === "assistant") {
    const nextMs = parseTimestampMs(nextTurn.timestampMs);
    if (nextMs > 0 && Number.isFinite(minMs) && nextMs >= minMs && (nextMs - minMs) < 86400000) {
      if (nextMs > maxMs) maxMs = nextMs;
    }
  }

  let totalSec = 0;
  if (explicitSec > 0) {
    totalSec = Math.round(explicitSec);
  } else if (Number.isFinite(minMs) && Number.isFinite(maxMs) && maxMs > minMs) {
    totalSec = Math.max(1, Math.round((maxMs - minMs) / 1000));
  }

  const sec = Math.max(1, totalSec > 0 ? totalSec : totalTools);
  if (sec >= 3600) {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    return mins > 0 ? `Worked for ${hrs}h ${mins}m` : `Worked for ${hrs}h`;
  }
  if (sec < 60) return `Worked for ${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `Worked for ${mins}m ${rem}s` : `Worked for ${mins}m`;
}

export function renderWorkedForRowHtml(groupTurns, nextTurn = null) {
  const list = Array.isArray(groupTurns) ? groupTurns.filter(Boolean) : [];
  if (list.length === 0) return "";
  const label = formatWorkedForLabel(list, nextTurn);
  const safeLabel = escapeHtml(label);
  const toolRows = [];
  for (const gt of list) {
    const calls = Array.isArray(gt.toolCalls) ? gt.toolCalls : [];
    for (const tc of calls) {
      const rowHtml = formatToolActionRowHtml(tc);
      if (rowHtml) toolRows.push(rowHtml);
    }
  }
  const firstStep = Number(list[0].stepIndex) || 0;
  const maxSeq = list.reduce((m, g) => Math.max(m, Number(g.seq ?? g.stepIndex ?? 0)), 0);
  const inner = toolRows.length > 0
    ? toolRows.join("")
    : `<div class="text-xs text-muted-foreground px-2 py-1">${safeLabel}</div>`;

  return (
    `<div class="relative" data-step-index="${firstStep}" data-turn-seq="${maxSeq}" data-worked-merged-count="${list.length}">` +
    `<button type="button" class="${WORKED_BTN_CLS}" data-testid="worked-for-collapsible" aria-expanded="false">` +
    `<span class="text-muted-foreground truncate min-w-0">${safeLabel}</span>` +
    `${CHEVRON_RIGHT_SVG}` +
    "</button>" +
    '<div class="overflow-y-auto outline-none focus-visible:ring-1 focus-visible:ring-ring rounded pl-3 pt-0.5 hidden" data-open="false" hidden>' +
    `<div class="flex flex-col gap-0.5">${inner}</div>` +
    "</div>" +
    "</div>"
  );
}

export function getSystemNotificationLabel(turn) {
  if (!turn || typeof turn !== "object") return "";
  const role = String(turn.role ?? "").toLowerCase();
  const kind = String(turn.kind ?? "").toLowerCase();
  const raw = String(turn.text ?? "").trim();

  if (
    (role === "assistant" || role === "user") &&
    kind !== "system" &&
    kind !== "status" &&
    kind !== "agent_message" &&
    turn.collapsible !== true
  ) {
    return "";
  }

  const rawTitle = String(turn.title ?? "").trim();
  const specificTitle = rawTitle && !GENERIC_TITLE_RE.test(rawTitle) ? rawTitle : "";

  if (CI_FIREHOSE_RE.test(raw)) {
    const repoM = raw.match(/(?:^|\n)\s*###\s*`?(Fracital\/[^\s`]+)`?/i);
    return specificTitle || (repoM ? repoM[1].trim() : "") || rawTitle || "CI Firehose";
  }

  if (SYSTEM_MSG_RE.test(raw) || role === "system" || kind === "system") {
    const senderM = raw.match(/sender=([0-9a-f]{8}(?:-[0-9a-f-]{4,27})?|[a-zA-Z0-9._-]+)/i);
    if (specificTitle) return specificTitle;
    if (senderM) {
      const rawSender = senderM[1].trim();
      const shortSender = /^[0-9a-f-]{12,}$/i.test(rawSender) ? rawSender.slice(0, 8) : rawSender;
      return `Message from ${shortSender}`;
    }
    return rawTitle || "Message from system";
  }

  if (role === "status" || kind === "status" || kind === "agent_message" || turn.collapsible === true) {
    return specificTitle || rawTitle || (kind === "agent_message" ? "Agent message" : "Status");
  }

  return "";
}

export function renderCiFirehoseNotificationHtml(turn) {
  const label = getSystemNotificationLabel(turn);
  if (!label) return "";
  const raw = String(turn.text ?? "").trim();
  const isCi = CI_FIREHOSE_RE.test(raw);
  const statusKind = isCi ? "ci" : "system";
  const stepIndex = Number(turn.stepIndex) || 0;
  const seq = Number(turn.seq ?? stepIndex) || 0;
  const safeLabel = escapeHtml(label);
  const bodyHtml = raw
    ? `<div class="text-xs text-muted-foreground whitespace-pre-wrap px-2 py-1" data-step-rows="true">${escapeHtml(raw.slice(0, 1200))}</div>`
    : `<div class="text-xs text-muted-foreground px-2 py-1">${safeLabel}</div>`;

  return (
    `<div class="relative" data-testid="ci-firehose-notification" data-notification-kind="${statusKind}" data-step-index="${stepIndex}" data-turn-seq="${seq}">` +
    `<button type="button" class="${WORKED_BTN_CLS}" data-testid="worked-for-collapsible" aria-expanded="false">` +
    `<span class="text-muted-foreground truncate min-w-0">${safeLabel}</span>` +
    `${CHEVRON_RIGHT_SVG}` +
    "</button>" +
    '<div class="overflow-y-auto outline-none focus-visible:ring-1 focus-visible:ring-ring rounded pl-3 pt-0.5 hidden" data-open="false" hidden>' +
    `<div class="flex flex-col gap-0.5">${bodyHtml}</div>` +
    "</div>" +
    "</div>"
  );
}

export function renderChangedFilesCardHtml(diff) {
  if (!diff || typeof diff !== "object") return "";
  const fileCount = Math.max(0, Math.floor(Number(diff.fileCount ?? diff.file_count ?? 0) || 0));
  if (fileCount <= 0) return "";
  const additions = Math.max(0, Math.floor(Number(diff.additions ?? diff.total_additions ?? 0) || 0));
  const deletions = Math.max(0, Math.floor(Number(diff.deletions ?? diff.total_deletions ?? 0) || 0));
  const label = `${fileCount} ${fileCount === 1 ? "file" : "files"} changed`;

  return (
    '<div data-testid="changed-files-card" class="flex flex-col w-full select-none">' +
    '<div data-testid="changed-files-card-header" class="flex flex-nowrap items-center justify-between pl-3 p-2 border border-border files-changed-header gap-1 transition-colors duration-200 cursor-pointer hover:bg-muted active:bg-secondary/80 rounded-xl">' +
    '<div class="flex items-center gap-1.5 overflow-hidden">' +
    `<span class="text-secondary-foreground truncate">${escapeHtml(label)}</span>` +
    '<div class="flex items-center gap-0.5">' +
    `<span class="text-green-500">+${additions}</span>` +
    `<span class="text-red-500">-${deletions}</span>` +
    "</div>" +
    `${CHEVRON_RIGHT_SVG}` +
    "</div>" +
    '<button type="button" data-testid="changed-files-card-review" class="shrink-0 flex items-center gap-1 px-1.5 py-0.5 rounded-md cursor-pointer select-none border bg-muted hover:bg-secondary transition-colors text-secondary-foreground hover:text-foreground review-button">' +
    `${DIFFERENCE_SVG}<span>Review</span>` +
    "</button>" +
    "</div>" +
    "</div>"
  );
}

export function renderStepsChecklistHtml(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return "";
  const normalized = [];
  let hasActive = false;

  for (const s of steps) {
    if (!s) continue;
    const title = String(typeof s === "string" ? s : (s.title ?? s.step ?? s.label ?? "")).trim();
    if (!title) continue;
    const raw = String(typeof s === "string" ? "pending" : (s.status ?? s.state ?? "pending")).trim().toLowerCase();
    const status = raw === "done" || raw === "completed" || raw === "complete"
      ? "done"
      : raw === "in_progress" || raw === "running" || raw === "active"
        ? "in_progress"
        : raw === "failed" || raw === "error"
          ? "failed"
          : raw === "skipped" || raw === "cancelled" || raw === "canceled"
            ? "skipped"
            : "pending";
    if (status === "in_progress" || status === "pending" || status === "failed") {
      hasActive = true;
    }
    normalized.push({ title, status });
  }

  if (!hasActive || normalized.length === 0) return "";

  const rows = normalized.map(({ title, status }) => {
    const iconSvg = status === "done"
      ? STEP_CHECK_SVG
      : status === "in_progress"
        ? STEP_PROGRESS_SVG
        : (status === "failed" || status === "skipped")
          ? STEP_CANCEL_SVG
          : STEP_PENDING_SVG;
    const iconColorCls = status === "failed"
      ? "text-error"
      : status === "done"
        ? "text-secondary-foreground"
        : status === "in_progress"
          ? "text-foreground"
          : "text-muted-foreground";
    const titleCls = status === "skipped"
      ? "min-w-0 text-muted-foreground line-through opacity-70"
      : status === "done" || status === "pending"
        ? "min-w-0 text-muted-foreground"
        : "min-w-0 text-foreground";
    return (
      `<li data-testid="step-plan-item" class="flex min-w-0 items-center gap-3 text-base" data-status="${status}">` +
      `<span class="inline-flex shrink-0 items-center justify-center ${iconColorCls}">${iconSvg}</span>` +
      `<span class="${titleCls}">${escapeHtml(title)}</span>` +
      "</li>"
    );
  });

  return (
    '<div data-testid="step-plan" class="rounded-xl border border-border px-3 py-2 my-1.5">' +
    `<ol class="m-0 flex list-none flex-col gap-2 p-0">${rows.join("")}</ol>` +
    "</div>"
  );
}

export function renderProjectTrackerCardHtml(artifact) {
  if (!artifact || typeof artifact !== "object") return "";
  const rawPath = String(artifact.path ?? artifact.uri ?? "").trim();
  const fallbackTitle = rawPath ? rawPath.split(/[\\/]/).filter(Boolean).pop() || "Artifact" : "Artifact";
  const title = String(artifact.title ?? artifact.name ?? fallbackTitle).trim() || "Artifact";
  const summary = String(artifact.summary ?? artifact.description ?? "").trim();
  const pathAttr = rawPath ? ` data-artifact-path="${escapeHtml(rawPath)}"` : "";
  const summaryHtml = summary
    ? `<div class="text-xs text-muted-foreground line-clamp-2">${escapeHtml(summary)}</div>`
    : "";

  return (
    `<div role="button" tabindex="0" data-testid="artifact-card"${pathAttr} class="rounded-xl border border-border bg-card/40 px-3.5 py-2.5 flex flex-col gap-1 cursor-pointer hover:bg-secondary/40 text-left w-full">` +
    '<div class="flex items-center gap-2 min-w-0">' +
    `<span class="inline-flex shrink-0 items-center text-muted-foreground">${ARTIFACT_DOC_ICON_SVG}</span>` +
    `<span class="font-semibold text-sm text-foreground truncate">${escapeHtml(title)}</span>` +
    "</div>" +
    summaryHtml +
    "</div>"
  );
}

export function renderActionBarHtml(timestampMs = 0, opts = {}) {
  const suppressInProgress = Boolean(opts.suppressInProgress);
  const nowMs = Number(opts.nowMs) > 0 ? Number(opts.nowMs) : Date.now();
  const relAge = timestampMs ? formatRelativeTime(timestampMs, nowMs) : "";
  const ageHtml = relAge
    ? `<span data-screenshot-volatile="true" class="text-sm text-muted-foreground select-none px-1 whitespace-nowrap" title="${escapeHtml(new Date(timestampMs).toISOString())}">${escapeHtml(relAge)}</span>`
    : "";
  const hiddenAttr = suppressInProgress ? " hidden" : "";

  return (
    `<fieldset aria-label="Response actions" class="min-w-0 border-0 p-0 m-0"${hiddenAttr}>` +
    '<div class="flex flex-col px-2" data-testid="cascade-system-message-toolbar">' +
    '<div class="-mx-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 pt-3">' +
    '<div class="flex shrink-0 items-center">' +
    `<button type="button" class="${ACTION_BTN_CLS}" data-testid="action-copy" aria-label="Copy" title="Copy">${COPY_SVG}</button>` +
    `<button type="button" class="${ACTION_BTN_CLS}" data-testid="action-fork" aria-label="Fork Conversation" title="Fork Conversation">${FORK_SVG}</button>` +
    `<button type="button" class="${ACTION_BTN_CLS}" data-testid="action-thumb-up" aria-label="Good response" title="Good response">${THUMB_UP_SVG}</button>` +
    `<button type="button" class="${ACTION_BTN_CLS}" data-testid="action-thumb-down" aria-label="Bad response" title="Bad response">${THUMB_DOWN_SVG}</button>` +
    `</div>${ageHtml}</div></div></fieldset>`
  );
}

export function renderUserBubbleHtml(turn, opts = {}) {
  if (!turn || typeof turn !== "object") return "";
  const raw = String(turn.text ?? "").trim();
  const attachments = Array.isArray(turn.attachments) ? turn.attachments : [];
  if (!raw && attachments.length === 0) return "";

  const nowMs = Number(opts.nowMs) > 0 ? Number(opts.nowMs) : Date.now();
  const tsMs = parseTimestampMs(turn.timestampMs);
  const relAge = tsMs ? formatRelativeTime(tsMs, nowMs) : "";
  const ageHtml = relAge
    ? `<span data-screenshot-volatile="true" class="text-sm me-1 self-center text-muted-foreground select-none whitespace-nowrap" title="${escapeHtml(new Date(tsMs).toISOString())}">${escapeHtml(relAge)}</span>`
    : "";

  const seenAtt = new Set();
  const attItems = attachments
    .map((a) => {
      if (!a) return "";
      let rawPath = String(a.path ?? "").trim();
      let rawUrl = String(a.url ?? "").trim();
      const brainMatch = (rawUrl || rawPath).match(BRAIN_IMAGE_PATH_RE);
      if (brainMatch) {
        rawPath = `brain/${brainMatch[1]}`;
        rawUrl = `/api/attachments?path=${encodeURIComponent(rawPath)}`;
      }
      const dedupKey = rawPath || rawUrl || String(a.name ?? "");
      if (!dedupKey || seenAtt.has(dedupKey)) return "";
      seenAtt.add(dedupKey);
      const filename = String(a.name || (rawPath ? rawPath.split("/").pop() : "Attachment"));
      const mime = String(a.mime ?? "").toLowerCase();
      const isImg = mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif)$/i.test(filename);
      const src = rawUrl || (rawPath ? `/api/attachments?path=${encodeURIComponent(rawPath)}` : "");
      if (!isImg || !src || !/^(?:https?:\/\/|\/)/i.test(src)) {
        return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-border bg-secondary text-foreground text-xs" data-testid="user-message-document-chip">${escapeHtml(filename)}</span>`;
      }
      return (
        `<button type="button" class="flex shrink-0 h-16 w-16 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-border transition-opacity hover:opacity-80" data-no-scroll-jump="true" aria-label="Preview ${escapeHtml(filename)}">` +
        `<img class="h-16 w-16 object-cover" src="${escapeHtml(src)}" alt="${escapeHtml(filename)}" decoding="async" />` +
        "</button>"
      );
    })
    .filter(Boolean)
    .join("");

  const attHtml = attItems
    ? `<div class="flex flex-wrap items-center justify-end gap-1.5" data-testid="user-message-media-scroll">${attItems}</div>`
    : "";

  const userActionsHtml =
    '<div data-testid="user-message-actions" data-no-scroll-jump="true" class="flex flex-row items-center justify-end gap-0.5 px-1 select-none shrink-0 opacity-0 pointer-events-none group-hover/user-input-step:opacity-100 group-hover/user-input-step:pointer-events-auto transition-opacity">' +
    `${ageHtml}` +
    `<button type="button" aria-label="Copy" title="Copy" class="text-muted-foreground transition-opacity p-1 hover:text-secondary-foreground pointer-events-auto cursor-pointer bg-transparent border-0">${COPY_SVG}</button>` +
    `<button type="button" data-testid="revert-button" aria-label="Undo to this point" title="Undo to this point" class="text-muted-foreground transition-opacity p-1 hover:text-secondary-foreground pointer-events-auto cursor-pointer bg-transparent border-0">${UNDO_SVG}</button>` +
    "</div>";

  const userHtml = raw ? renderInlineMarkdownHtml(raw).replace(/\n/g, "<br />") : "";
  const bubbleHtml = userHtml
    ? '<div class="flex items-center justify-end gap-1.5 w-full">' +
      '<div class="flex flex-col items-end gap-1 min-w-0 max-w-[80%] relative">' +
      '<div class="agy-user-bubble-frame relative p-px rounded-xl bg-card-border min-w-0 max-w-full">' +
      '<div class="agy-user-bubble relative flex flex-col gap-2 p-1.5 rounded-[calc(theme(borderRadius.xl)-1px)] bg-card overflow-hidden" data-testid="user-message-bubble">' +
      `<div data-testid="user-message-content" class="relative min-w-0 p-0.5">${userHtml}</div>` +
      "</div>" +
      "</div>" +
      userActionsHtml +
      "</div>" +
      "</div>"
    : "";

  const stepIndex = Number(turn.stepIndex) || 0;
  const seq = Number(turn.seq ?? stepIndex) || 0;

  return (
    `<div class="mb-1 w-full" data-testid="user-message" data-step-index="${stepIndex}" data-turn-seq="${seq}">` +
    '<div class="flex flex-col w-full group/user-input-step items-end gap-1 pt-6" data-testid="user-input-step">' +
    attHtml +
    bubbleHtml +
    "</div>" +
    "</div>"
  );
}

export function renderAssistantTurnHtml(turn, opts = {}) {
  if (!turn || typeof turn !== "object") return "";
  const raw = String(turn.text ?? "").replace(/<!--\s*GOAL_(?:COMPLETE|CANCELLED)\s*-->/gi, "").trim();
  const artifacts = Array.isArray(turn.artifacts) ? turn.artifacts : [];
  const mdHtml = raw ? renderMarkdownHtml(raw) : "";
  const visibleText = mdHtml.replace(/<[^>]+>/g, "").replace(/&nbsp;/gi, " ").trim();
  const hasVisibleRich = /<(?:img|svg|pre|table|button|a|hr)\b/i.test(mdHtml);

  const artifactCardsHtml = artifacts.map((a) => renderProjectTrackerCardHtml(a)).filter(Boolean).join("");
  const diffCardHtml = renderChangedFilesCardHtml(turn.diff);

  if (!visibleText && !hasVisibleRich && !artifactCardsHtml && !diffCardHtml) return "";

  const cards = [];
  if (artifactCardsHtml) cards.push(artifactCardsHtml);
  if (diffCardHtml) cards.push(diffCardHtml);
  const turnCardsHtml = cards.length > 0
    ? `<div data-testid="turn-cards-container" class="flex flex-col py-1 gap-1.5">${cards.join("")}</div>`
    : "";

  const stepIndex = Number(turn.stepIndex) || 0;
  const seq = Number(turn.seq ?? stepIndex) || 0;
  const bodyHtml = mdHtml
    ? '<div class="px-2 py-1">' +
      '<div class="prose markdown text-base leading-relaxed select-text flex flex-col text-left w-full [&_code:not(pre>code)]:bg-muted [&_code:not(pre>code)]:text-code [&_code:not(pre>code)]:rounded [&_code:not(pre>code)]:px-1 [&_code:not(pre>code)]:py-0.5 [&_code:not(pre>code)]:text-[0.9em]" data-markdown-root="">' +
      mdHtml +
      "</div>" +
      "</div>"
    : "";

  const actionBarHtml = opts.includeActionBar === false
    ? ""
    : renderActionBarHtml(parseTimestampMs(turn.timestampMs), {
        suppressInProgress: Boolean(opts.suppressActionBar),
        nowMs: opts.nowMs,
      });

  return (
    `<div class="flex flex-col gap-0.5 w-full scroll-mt-4 text-left" data-step-index="${stepIndex}" data-turn-seq="${seq}">` +
    `<div data-testid="agent-response" data-quotable="true">${bodyHtml}</div>` +
    turnCardsHtml +
    actionBarHtml +
    "</div>"
  );
}

export function renderTimelineNavigatorHtml(turns, activeTurnIndex = -1) {
  const list = Array.isArray(turns) ? turns : [];
  const userTurns = list.filter((t) => t && String(t.role ?? "").toLowerCase() === "user" && String(t.text ?? "").trim());
  /* Hidden when fewer than 3 user turns */
  if (userTurns.length < 3) return "";

  const dots = userTurns.map((t, idx) => {
    const seq = Number(t.seq ?? t.stepIndex ?? idx) || idx;
    const isActive = idx === activeTurnIndex;
    const snippet = String(t.text ?? "").trim().replace(/\s+/g, " ").slice(0, 64);
    const dotCls = isActive
      ? "h-2 w-2 rounded-full bg-foreground transition-all"
      : "h-1.5 w-1.5 rounded-full bg-muted-foreground/60 hover:bg-foreground transition-all";
    return (
      `<li data-testid="conversation-navigator-dot" data-turn-index="${idx}" data-turn-seq="${seq}">` +
      `<button type="button" aria-label="Jump to turn ${idx + 1}: ${escapeHtml(snippet)}"${isActive ? ' aria-current="true"' : ""} class="flex h-4 w-4 items-center justify-center rounded-full cursor-pointer border-0 bg-transparent p-0 outline-none focus-visible:ring-1 focus-visible:ring-ring">` +
      `<span class="${dotCls}"></span>` +
      "</button>" +
      "</li>"
    );
  });

  return (
    `<nav aria-label="Conversation timeline" data-testid="conversation-navigator" data-turn-count="${userTurns.length}" class="group/rail pointer-events-none absolute inset-y-0 left-0 z-[5] flex w-7 flex-col items-center justify-center">` +
    `<ol class="pointer-events-auto m-0 flex list-none flex-col items-center gap-1.5 p-0 transition-opacity duration-300 opacity-55 group-hover/rail:opacity-100 group-focus-within/rail:opacity-100">${dots.join("")}</ol>` +
    "</nav>"
  );
}

function renderRunningRowHtml(summary, elapsed) {
  const segs = ["Running"];
  if (summary) segs.push(summary);
  if (elapsed) segs.push(elapsed);
  segs.push(">");
  return (
    '<div data-testid="live-status-row" class="group/typing flex items-center gap-2 select-none w-full px-2 py-1">' +
    STATUS_LOADING_SPINNER_HTML +
    '<button type="button" data-testid="idle-status-text" class="flex items-center gap-1.5 text-muted-foreground min-w-0 max-w-full tabular-nums border-none bg-transparent outline-none cursor-pointer hover:text-foreground text-left truncate">' +
    `<span class="animate-shimmer-text truncate">${escapeHtml(segs.join(" "))}</span>` +
    "</button>" +
    "</div>"
  );
}

function normalizeDiff(diff) {
  if (!diff || typeof diff !== "object") return null;
  const fileCount = Math.max(0, Math.floor(Number(diff.fileCount ?? diff.file_count ?? 0) || 0));
  if (fileCount <= 0) return null;
  return {
    fileCount,
    additions: Math.max(0, Math.floor(Number(diff.additions ?? diff.total_additions ?? 0) || 0)),
    deletions: Math.max(0, Math.floor(Number(diff.deletions ?? diff.total_deletions ?? 0) || 0)),
  };
}

function normalizeArtifact(a) {
  if (!a || typeof a !== "object") return null;
  const title = String(a.title ?? a.name ?? "").trim();
  const summary = String(a.summary ?? a.description ?? "").trim();
  const path = String(a.path ?? a.uri ?? "").trim();
  if (!title && !path) return null;
  return { title, summary, path };
}

function normalizeToolCall(tc) {
  if (!tc || typeof tc !== "object") {
    return {
      name: String(tc ?? "tool"),
      summary: "",
      command: "",
      path: "",
      cwd: "",
      output: "",
      exitCode: null,
      startLine: 0,
      endLine: 0,
    };
  }
  const rawExit = tc.exitCode ?? tc.exit_code;
  const exitCode = (rawExit !== null && rawExit !== undefined && rawExit !== "" && Number.isFinite(Number(rawExit)))
    ? Math.trunc(Number(rawExit))
    : null;
  return {
    name: String(tc.name ?? tc.tool ?? "tool"),
    summary: String(tc.summary ?? tc.toolSummary ?? ""),
    command: String(tc.command ?? tc.commandLine ?? ""),
    path: String(tc.path ?? ""),
    cwd: String(tc.cwd ?? ""),
    output: String(tc.output ?? ""),
    exitCode,
    startLine: Math.max(0, Math.trunc(Number(tc.startLine ?? 0) || 0)),
    endLine: Math.max(0, Math.trunc(Number(tc.endLine ?? 0) || 0)),
  };
}

function normalizeAttachment(a) {
  if (!a || typeof a !== "object") return null;
  return {
    name: String(a.name ?? a.filename ?? ""),
    path: String(a.path ?? ""),
    url: String(a.url ?? a.uri ?? a.src ?? ""),
    mime: String(a.mime ?? a.mimeType ?? a.mime_type ?? ""),
  };
}

function normalizeStep(s) {
  if (!s) return null;
  if (typeof s === "string") {
    const title = s.trim();
    return title ? { title, status: "pending" } : null;
  }
  const title = String(s.title ?? s.step ?? s.label ?? "").trim();
  if (!title) return null;
  const raw = String(s.status ?? s.state ?? "pending").trim().toLowerCase();
  const status = raw === "done" || raw === "completed" || raw === "complete"
    ? "done"
    : raw === "in_progress" || raw === "running" || raw === "active"
      ? "in_progress"
      : raw === "failed" || raw === "error"
        ? "failed"
        : raw === "skipped" || raw === "cancelled" || raw === "canceled"
          ? "skipped"
          : "pending";
  return { title, status };
}

function normalizeTurn(t) {
  if (!t || typeof t !== "object") return null;
  const rawRole = String(t.role ?? "assistant").toLowerCase();
  const role = Object.prototype.hasOwnProperty.call(ROLE_TO_CODE, rawRole) ? rawRole : "assistant";
  const rawKind = String(t.kind ?? "").toLowerCase();
  const kind = Object.prototype.hasOwnProperty.call(KIND_TO_CODE, rawKind) ? rawKind : "";
  const toolCalls = Array.isArray(t.toolCalls ?? t.tool_calls)
    ? (t.toolCalls ?? t.tool_calls).map(normalizeToolCall)
    : [];
  const attachments = Array.isArray(t.attachments)
    ? t.attachments.map(normalizeAttachment).filter(Boolean)
    : [];
  const artifacts = Array.isArray(t.artifacts)
    ? t.artifacts.map(normalizeArtifact).filter(Boolean)
    : [];
  return {
    role,
    kind,
    collapsible: Boolean(t.collapsible),
    stepIndex: Math.max(0, Math.trunc(Number(t.stepIndex ?? t.step_index ?? 0) || 0)),
    seq: Math.max(0, Math.trunc(Number(t.seq ?? t.stepIndex ?? t.step_index ?? 0) || 0)),
    workedForSec: Math.max(0, Math.trunc(Number(t.workedForSec ?? t.worked_for_sec ?? 0) || 0)),
    timestampMs: parseTimestampMs(t.timestampMs ?? t.created_at ?? t.timestamp ?? 0),
    title: String(t.title ?? ""),
    text: String(t.text ?? t.content ?? t.message ?? t.response ?? ""),
    toolCalls,
    attachments,
    artifacts,
    diff: normalizeDiff(t.diff),
  };
}

export function normalizeChatThreadState(rawState = {}) {
  const s = rawState && typeof rawState === "object" ? rawState : {};
  const turns = Array.isArray(s.turns) ? s.turns.map(normalizeTurn).filter(Boolean) : [];
  const steps = Array.isArray(s.steps) ? s.steps.map(normalizeStep).filter(Boolean) : [];
  const artifacts = Array.isArray(s.artifacts) ? s.artifacts.map(normalizeArtifact).filter(Boolean) : [];
  const rawActiveIdx = Number(s.activeTurnIndex ?? -1);
  return {
    conversationId: String(s.conversationId ?? s.conversation_id ?? ""),
    isRunning: Boolean(s.isRunning ?? s.is_running ?? false),
    runningSummary: String(s.runningSummary ?? s.running_summary ?? "").trim(),
    runningElapsed: String(s.runningElapsed ?? s.running_elapsed ?? "").trim(),
    activeTurnIndex: Number.isFinite(rawActiveIdx) ? Math.trunc(rawActiveIdx) : -1,
    turns,
    steps,
    artifacts,
    diff: normalizeDiff(s.diff),
  };
}

export function renderChatThreadTurnsHtml(rawState = {}, opts = {}) {
  const state = normalizeChatThreadState(rawState);
  const turns = state.turns;
  const blocks = [];
  let hasTurnDiffCard = false;
  let lastAssistantBlockIdx = -1;
  let lastAssistantTurn = null;

  for (let i = 0; i < turns.length; i++) {
    const t = turns[i];
    if (t.role === "thinking" || t.kind === "thinking" || t.title === "Thinking") {
      continue;
    }

    /* Collapse consecutive tool-only turns into a single merged Worked for row */
    if (isToolOnlyTurn(t)) {
      const group = [t];
      while (i + 1 < turns.length) {
        const next = turns[i + 1];
        if (next.role === "thinking" || next.kind === "thinking" || next.title === "Thinking") {
          i++;
          continue;
        }
        if (!isToolOnlyTurn(next)) break;
        group.push(next);
        i++;
      }
      const nextTurn = i + 1 < turns.length ? turns[i + 1] : null;
      blocks.push(renderWorkedForRowHtml(group, nextTurn));
      continue;
    }

    /* CI Firehose and system notifications */
    const notifHtml = renderCiFirehoseNotificationHtml(t);
    if (notifHtml) {
      blocks.push(notifHtml);
      continue;
    }

    if (t.role === "user") {
      lastAssistantBlockIdx = -1;
      lastAssistantTurn = null;
      const bubbleHtml = renderUserBubbleHtml(t, opts);
      if (bubbleHtml) blocks.push(bubbleHtml);
      continue;
    }

    if (t.diff) hasTurnDiffCard = true;
    const assistHtml = renderAssistantTurnHtml(t, {
      includeActionBar: true,
      suppressActionBar: false,
      nowMs: opts.nowMs,
    });
    if (assistHtml) {
      blocks.push(assistHtml);
      lastAssistantBlockIdx = blocks.length - 1;
      lastAssistantTurn = t;
    }
  }

  /* Suppress action bar on the final assistant turn while actively streaming */
  if (state.isRunning && lastAssistantBlockIdx >= 0 && lastAssistantTurn) {
    blocks[lastAssistantBlockIdx] = renderAssistantTurnHtml(lastAssistantTurn, {
      includeActionBar: true,
      suppressActionBar: true,
      nowMs: opts.nowMs,
    });
  }

  /* Thread-level inline Project Tracker artifact cards */
  if (state.artifacts.length > 0) {
    const artHtml = state.artifacts.map((a) => renderProjectTrackerCardHtml(a)).filter(Boolean).join("");
    if (artHtml) {
      blocks.push(`<div data-testid="turn-cards-container" class="flex flex-col py-1 gap-1.5">${artHtml}</div>`);
    }
  }

  /* Thread-level changed-files card */
  if (!hasTurnDiffCard && state.diff) {
    const diffHtml = renderChangedFilesCardHtml(state.diff);
    if (diffHtml) {
      blocks.push(`<div data-testid="turn-cards-container" class="flex flex-col py-1 gap-1.5">${diffHtml}</div>`);
    }
  }

  /* Steps checklist */
  const stepsHtml = renderStepsChecklistHtml(state.steps);
  if (stepsHtml) blocks.push(stepsHtml);

  /* Live running status row */
  if (state.isRunning) {
    blocks.push(renderRunningRowHtml(state.runningSummary, state.runningElapsed));
  }

  /* Timeline navigator (hidden when <3 user turns) */
  const navHtml = renderTimelineNavigatorHtml(turns, state.activeTurnIndex);

  const cidAttr = state.conversationId
    ? ` data-conversation-id="${escapeHtml(state.conversationId)}" data-cascade-id="${escapeHtml(state.conversationId)}"`
    : "";

  return (
    `<div class="relative w-full mx-auto py-6" style="max-width: max(30vw, var(--max-conversation-width, 48rem));" data-testid="chat-thread-turns" data-turn-count="${turns.length}"${cidAttr}>` +
    navHtml +
    blocks.join("") +
    "</div>"
  );
}

/* Compact binary ArrayBuffer/DataView state codec (zero JSON on hot path) */

class BinaryWriter {
  constructor(initialCapacity = 512) {
    this.buf = new Uint8Array(initialCapacity);
    this.view = new DataView(this.buf.buffer);
    this.offset = 0;
  }

  ensure(extra) {
    const needed = this.offset + extra;
    if (needed <= this.buf.byteLength) return;
    let nextCap = this.buf.byteLength * 2;
    while (nextCap < needed) nextCap *= 2;
    const nextBuf = new Uint8Array(nextCap);
    nextBuf.set(this.buf.subarray(0, this.offset), 0);
    this.buf = nextBuf;
    this.view = new DataView(this.buf.buffer);
  }

  writeUint8(v) {
    this.ensure(1);
    this.view.setUint8(this.offset, v & 0xff);
    this.offset += 1;
  }

  writeUint16(v) {
    this.ensure(2);
    this.view.setUint16(this.offset, v & 0xffff, false);
    this.offset += 2;
  }

  writeUint32(v) {
    this.ensure(4);
    this.view.setUint32(this.offset, v >>> 0, false);
    this.offset += 4;
  }

  writeInt32(v) {
    this.ensure(4);
    this.view.setInt32(this.offset, v | 0, false);
    this.offset += 4;
  }

  writeFloat64(v) {
    this.ensure(8);
    this.view.setFloat64(this.offset, Number(v) || 0, false);
    this.offset += 8;
  }

  writeStr16(str) {
    const encoded = TEXT_ENCODER.encode(String(str ?? ""));
    if (encoded.byteLength > 0xffff) {
      throw new RangeError("String exceeds uint16 byte length limit (65535)");
    }
    this.writeUint16(encoded.byteLength);
    this.ensure(encoded.byteLength);
    this.buf.set(encoded, this.offset);
    this.offset += encoded.byteLength;
  }

  writeStr32(str) {
    const encoded = TEXT_ENCODER.encode(String(str ?? ""));
    this.writeUint32(encoded.byteLength);
    this.ensure(encoded.byteLength);
    this.buf.set(encoded, this.offset);
    this.offset += encoded.byteLength;
  }

  toArrayBuffer() {
    return this.buf.buffer.slice(0, this.offset);
  }
}

class BinaryReader {
  constructor(input) {
    if (input instanceof ArrayBuffer) {
      this.bytes = new Uint8Array(input);
    } else if (ArrayBuffer.isView(input)) {
      this.bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    } else {
      throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
    }
    this.view = new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength);
    this.offset = 0;
  }

  requireBytes(n) {
    if (this.offset + n > this.bytes.byteLength) {
      throw new RangeError(`Truncated binary chat thread buffer at offset ${this.offset}`);
    }
  }

  readUint8() {
    this.requireBytes(1);
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  readUint16() {
    this.requireBytes(2);
    const v = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  readUint32() {
    this.requireBytes(4);
    const v = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return v;
  }

  readInt32() {
    this.requireBytes(4);
    const v = this.view.getInt32(this.offset, false);
    this.offset += 4;
    return v;
  }

  readFloat64() {
    this.requireBytes(8);
    const v = this.view.getFloat64(this.offset, false);
    this.offset += 8;
    return v;
  }

  readStr16() {
    const len = this.readUint16();
    this.requireBytes(len);
    const s = TEXT_DECODER.decode(this.bytes.subarray(this.offset, this.offset + len));
    this.offset += len;
    return s;
  }

  readStr32() {
    const len = this.readUint32();
    this.requireBytes(len);
    const s = TEXT_DECODER.decode(this.bytes.subarray(this.offset, this.offset + len));
    this.offset += len;
    return s;
  }
}

export function encodeBinaryChatThreadState(rawState = {}) {
  const s = normalizeChatThreadState(rawState);
  const w = new BinaryWriter(512);

  w.writeUint8(BINARY_MAGIC_0);
  w.writeUint8(BINARY_MAGIC_1);
  w.writeUint8(BINARY_MAGIC_2);
  w.writeUint8(BINARY_MAGIC_3);
  w.writeUint8(BINARY_VERSION);

  let flags = 0;
  if (s.isRunning) flags |= THREAD_FLAG_RUNNING;
  if (s.diff) flags |= THREAD_FLAG_HAS_DIFF;
  w.writeUint8(flags);

  w.writeInt32(s.activeTurnIndex);
  w.writeStr16(s.conversationId);
  w.writeStr16(s.runningSummary);
  w.writeStr16(s.runningElapsed);

  if (s.diff) {
    w.writeUint32(s.diff.fileCount);
    w.writeUint32(s.diff.additions);
    w.writeUint32(s.diff.deletions);
  }

  w.writeUint16(s.steps.length);
  for (const step of s.steps) {
    w.writeUint8(STEP_STATUS_TO_CODE[step.status] ?? 0);
    w.writeStr16(step.title);
  }

  w.writeUint16(s.artifacts.length);
  for (const art of s.artifacts) {
    w.writeStr16(art.title);
    w.writeStr16(art.summary);
    w.writeStr16(art.path);
  }

  w.writeUint32(s.turns.length);
  for (const t of s.turns) {
    w.writeUint8(ROLE_TO_CODE[t.role] ?? 1);
    w.writeUint8(KIND_TO_CODE[t.kind] ?? 0);
    let tFlags = 0;
    if (t.collapsible) tFlags |= TURN_FLAG_COLLAPSIBLE;
    if (t.diff) tFlags |= TURN_FLAG_HAS_DIFF;
    w.writeUint8(tFlags);
    w.writeUint32(t.stepIndex);
    w.writeUint32(t.seq);
    w.writeUint32(t.workedForSec);
    w.writeFloat64(t.timestampMs);
    w.writeStr16(t.title);
    w.writeStr32(t.text);

    w.writeUint16(t.toolCalls.length);
    for (const tc of t.toolCalls) {
      w.writeStr16(tc.name);
      w.writeStr16(tc.summary);
      w.writeStr16(tc.command);
      w.writeStr16(tc.path);
      w.writeStr16(tc.cwd);
      w.writeStr32(tc.output);
      w.writeUint8(tc.exitCode !== null ? 1 : 0);
      w.writeInt32(tc.exitCode !== null ? tc.exitCode : 0);
      w.writeUint32(tc.startLine);
      w.writeUint32(tc.endLine);
    }

    w.writeUint16(t.attachments.length);
    for (const att of t.attachments) {
      w.writeStr16(att.name);
      w.writeStr16(att.path);
      w.writeStr16(att.url);
      w.writeStr16(att.mime);
    }

    w.writeUint16(t.artifacts.length);
    for (const art of t.artifacts) {
      w.writeStr16(art.title);
      w.writeStr16(art.summary);
      w.writeStr16(art.path);
    }

    if (t.diff) {
      w.writeUint32(t.diff.fileCount);
      w.writeUint32(t.diff.additions);
      w.writeUint32(t.diff.deletions);
    }
  }

  return w.toArrayBuffer();
}

export function decodeBinaryChatThreadState(input) {
  const r = new BinaryReader(input);
  if (r.bytes.byteLength < 10) {
    throw new RangeError(`Binary chat thread buffer too short: ${r.bytes.byteLength} < 10`);
  }

  const m0 = r.readUint8();
  const m1 = r.readUint8();
  const m2 = r.readUint8();
  const m3 = r.readUint8();
  if (m0 !== BINARY_MAGIC_0 || m1 !== BINARY_MAGIC_1 || m2 !== BINARY_MAGIC_2 || m3 !== BINARY_MAGIC_3) {
    throw new Error("Invalid binary chat thread magic header");
  }

  const version = r.readUint8();
  if (version !== BINARY_VERSION) {
    throw new Error(`Unsupported binary chat thread version: ${version}`);
  }

  const flags = r.readUint8();
  const isRunning = (flags & THREAD_FLAG_RUNNING) !== 0;
  const hasDiff = (flags & THREAD_FLAG_HAS_DIFF) !== 0;

  const activeTurnIndex = r.readInt32();
  const conversationId = r.readStr16();
  const runningSummary = r.readStr16();
  const runningElapsed = r.readStr16();

  let diff = null;
  if (hasDiff) {
    diff = {
      fileCount: r.readUint32(),
      additions: r.readUint32(),
      deletions: r.readUint32(),
    };
  }

  const stepsCount = r.readUint16();
  const steps = [];
  for (let i = 0; i < stepsCount; i++) {
    const statusCode = r.readUint8();
    const title = r.readStr16();
    steps.push({ title, status: CODE_TO_STEP_STATUS[statusCode] ?? "pending" });
  }

  const artifactsCount = r.readUint16();
  const artifacts = [];
  for (let i = 0; i < artifactsCount; i++) {
    artifacts.push({
      title: r.readStr16(),
      summary: r.readStr16(),
      path: r.readStr16(),
    });
  }

  const turnsCount = r.readUint32();
  const turns = [];
  for (let i = 0; i < turnsCount; i++) {
    const roleCode = r.readUint8();
    const kindCode = r.readUint8();
    const tFlags = r.readUint8();
    const stepIndex = r.readUint32();
    const seq = r.readUint32();
    const workedForSec = r.readUint32();
    const timestampMs = r.readFloat64();
    const title = r.readStr16();
    const text = r.readStr32();

    const toolCallsCount = r.readUint16();
    const toolCalls = [];
    for (let j = 0; j < toolCallsCount; j++) {
      const name = r.readStr16();
      const summary = r.readStr16();
      const command = r.readStr16();
      const path = r.readStr16();
      const cwd = r.readStr16();
      const output = r.readStr32();
      const hasExit = r.readUint8() !== 0;
      const exitVal = r.readInt32();
      const startLine = r.readUint32();
      const endLine = r.readUint32();
      toolCalls.push({
        name,
        summary,
        command,
        path,
        cwd,
        output,
        exitCode: hasExit ? exitVal : null,
        startLine,
        endLine,
      });
    }

    const attachmentsCount = r.readUint16();
    const attachments = [];
    for (let j = 0; j < attachmentsCount; j++) {
      attachments.push({
        name: r.readStr16(),
        path: r.readStr16(),
        url: r.readStr16(),
        mime: r.readStr16(),
      });
    }

    const turnArtifactsCount = r.readUint16();
    const turnArtifacts = [];
    for (let j = 0; j < turnArtifactsCount; j++) {
      turnArtifacts.push({
        title: r.readStr16(),
        summary: r.readStr16(),
        path: r.readStr16(),
      });
    }

    let turnDiff = null;
    if ((tFlags & TURN_FLAG_HAS_DIFF) !== 0) {
      turnDiff = {
        fileCount: r.readUint32(),
        additions: r.readUint32(),
        deletions: r.readUint32(),
      };
    }

    turns.push({
      role: CODE_TO_ROLE[roleCode] ?? "assistant",
      kind: CODE_TO_KIND[kindCode] ?? "",
      collapsible: (tFlags & TURN_FLAG_COLLAPSIBLE) !== 0,
      stepIndex,
      seq,
      workedForSec,
      timestampMs,
      title,
      text,
      toolCalls,
      attachments,
      artifacts: turnArtifacts,
      diff: turnDiff,
    });
  }

  return {
    conversationId,
    isRunning,
    runningSummary,
    runningElapsed,
    activeTurnIndex,
    turns,
    steps,
    artifacts,
    diff,
  };
}
