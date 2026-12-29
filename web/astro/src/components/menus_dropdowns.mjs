/*
 * Pure SSR HTML renderers and compact binary ArrayBuffer/DataView state codec
 * for Antigravity menus, dropdowns, slash typeahead, and context menus.
 *
 * Grounded verbatim in:
 *   - parity/dom/live_rip/profile_dropdown.html
 *   - parity/dom/live_rip/titlebar_more_menu.html
 *   - parity/dom/live_rip/context_menus.html
 *   - parity/dom/live_rip/dropdowns.html
 *   - parity/dom/live_rip/slash_menu.html
 *   - parity/dom/menus/05_model_picker.json
 *   - web/ui/ports/ctx-app/ctx_app_menus.js
 *   - web/ui/ports/ctx-chat/ctx_chat_menus.js
 *   - web/ui/menus/menu_registry.js
 *   - web/ui/menus/context_menus.js
 *
 * Zero JSON.parse/JSON.stringify on the hot path, zero invented csg- classes,
 * strict HTML escaping on all user-controlled strings and attributes.
 */

export const MENUS_STATE_MAGIC = 0x4353474d; /* "CSGM" */
export const MENUS_STATE_VERSION = 1;

export const MENU_SURFACE = Object.freeze({
  NONE: 0,
  PROFILE_DROPDOWN: 1,
  APP_LOGO: 2,
  TITLEBAR_MORE: 3,
  MODEL_PICKER: 4,
  PERMISSIONS: 5,
  ADD_CONTEXT: 6,
  SLASH_MENU: 7,
  SORT_BY: 8,
  CTX_TAB: 9,
  CTX_PROJECT: 10,
  CTX_CONVERSATION: 11,
  CTX_ASSISTANT: 12,
  CTX_USER: 13,
});

const SURFACE_NAME_TO_ID = Object.freeze({
  none: MENU_SURFACE.NONE,
  profile_dropdown: MENU_SURFACE.PROFILE_DROPDOWN,
  app_logo: MENU_SURFACE.APP_LOGO,
  titlebar_more: MENU_SURFACE.TITLEBAR_MORE,
  model_picker: MENU_SURFACE.MODEL_PICKER,
  permissions: MENU_SURFACE.PERMISSIONS,
  add_context: MENU_SURFACE.ADD_CONTEXT,
  slash_menu: MENU_SURFACE.SLASH_MENU,
  sort_by: MENU_SURFACE.SORT_BY,
  ctx_tab: MENU_SURFACE.CTX_TAB,
  ctx_project: MENU_SURFACE.CTX_PROJECT,
  ctx_conversation: MENU_SURFACE.CTX_CONVERSATION,
  ctx_assistant: MENU_SURFACE.CTX_ASSISTANT,
  ctx_user: MENU_SURFACE.CTX_USER,
});

const SURFACE_ID_TO_NAME = Object.freeze([
  "none",
  "profile_dropdown",
  "app_logo",
  "titlebar_more",
  "model_picker",
  "permissions",
  "add_context",
  "slash_menu",
  "sort_by",
  "ctx_tab",
  "ctx_project",
  "ctx_conversation",
  "ctx_assistant",
  "ctx_user",
]);

const PERMISSION_MODES = Object.freeze(["request-review", "auto", "turbo"]);
const SORT_MODES = Object.freeze(["last_updated", "last_prompt", "manual"]);
const EFFORT_LEVELS = Object.freeze(["Low", "Medium", "High", "Max"]);
const SLASH_TRIGGERS = Object.freeze(["/", "@"]);

const FLAG_OPEN = 1 << 0;
const FLAG_AUTHENTICATED = 1 << 1;
const FLAG_PINNED = 1 << 2;
const FLAG_UNREAD = 1 << 3;
const FLAG_RUNNING = 1 << 4;
const FLAG_ARCHIVED = 1 << 5;
const FLAG_SPLIT_ACTIVE = 1 << 6;
const FLAG_FEEDBACK_GOOD = 1 << 7;
const FLAG_FEEDBACK_BAD = 1 << 8;
const FLAG_SSH_REMOTE = 1 << 9;
const FLAG_DRIVE_LOGGED_IN = 1 << 10;

const MODEL_FLAG_NEW = 1 << 0;
const MODEL_FLAG_INFO = 1 << 1;
const MODEL_FLAG_SELECTED = 1 << 2;

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: false });

/* Verbatim Antigravity Tailwind classes from parity/dom/live_rip/*.html */
export const CLS_CTX_POPUP =
  "agy-overlay bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px scrollbar-none animate-slideIn origin-[var(--transform-origin)]";

export const CLS_CTX_ITEM =
  "agy-overlay-item w-full px-2 py-1 text-left text-compact pointer-coarse:min-h-10 pointer-coarse:py-2 pointer-coarse:text-base cursor-pointer data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 outline-none no-focus-ring transition-colors select-none flex items-center gap-1.5 rounded-md focus:bg-secondary focus:text-foreground";

export const CLS_CTX_SUBMENU_TRIGGER = CLS_CTX_ITEM + " justify-between";

export const CLS_CTX_SEP = "h-px my-1 bg-border -mx-1";

export const CLS_GLASS_POPUP =
  "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] scrollbar-none flex flex-col animate-slideIn origin-[var(--transform-origin)] p-1 gap-px";

export const CLS_GLASS_SCROLL_POPUP =
  "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] scrollbar-none flex flex-col animate-slideIn origin-[var(--transform-origin)] overflow-y-auto max-h-[min(var(--available-height,calc(100dvh-16px)),calc(100dvh-16px))] p-1 gap-px";

export const CLS_GLASS_ITEM =
  "agy-overlay-item group w-full pr-2 pl-2 [&amp;:has(&gt;svg:first-child)]:pl-1.5 [&amp;:has(&gt;[data-icon]:first-child)]:pl-1.5 [&amp;:has(&gt;.material-symbols-outlined:first-child)]:pl-1.5 text-left text-compact cursor-pointer data-[disabled]:cursor-not-allowed outline-none no-focus-ring transition-colors select-none flex items-center rounded-md pointer-coarse:min-h-11 data-[disabled]:opacity-50 py-1 gap-1.5 focus:bg-secondary focus:text-foreground data-[highlighted]:bg-secondary data-[highlighted]:text-foreground text-secondary-foreground";

export const CLS_GLASS_SUBMENU_TRIGGER =
  CLS_GLASS_ITEM +
  " [&amp;:has(&gt;span:first-child&gt;svg:first-child)]:pl-1.5 [&amp;:has(&gt;span:first-child&gt;[data-icon]:first-child)]:pl-1.5 [&amp;:has(&gt;span:first-child&gt;.material-symbols-outlined:first-child)]:pl-1.5 group text-secondary-foreground justify-between";

export const CLS_GLASS_RADIO_ITEM =
  CLS_GLASS_ITEM + " justify-between data-[checked]:text-foreground";

export const CLS_GLASS_SEP = "h-px bg-border my-1 -mx-1";

export const CLS_MENU_HEADER =
  "text-sm px-2 pb-1 text-muted-foreground font-medium select-none";

/* Verbatim Material Symbols and brand SVGs extracted from live_rip/*.html and menu_icons.js */
const SVG = Object.freeze({
  pencil:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M200-200h50.46L659.92-609.46l-50.46-50.46L200-250.46V-200Zm-60,60V-275.38L667.62-802.77q9.07-8.24 20.04-12.74T710.65-820t23.31,4.27t19.97,13.58l48.85,49.46q9.31,8.69 13.27,20T820-710.07q0,12.07-4.12,23.03T802.77-667L275.38-140H140ZM760.38-710.15l-50.23-50.23l50.23,50.23Zm-126.13,75.9l-24.79-25.67l50.46,50.46l-25.67-24.79Z"></path></svg>',
  unpin:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M660-820v60H620v307l-60-60V-760H400v87l-64.31-64.31l-20.31-43H300V-820H660ZM480-90l-30-30V-340H268.46v-60L340-471.54v-62.92l-254.77-256l42.15-42.15L817.23-142.77l-43.38,42.15L534.46-340H510v220L480-90ZM354-400H475.23l-74-73.23L400-446l-46,46ZM480-593ZM401.23-473.23Z"></path></svg>',
  mark_unread:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M100-118.46V-787.69Q100-818 121-839t51.31-21H574q-3.23,15-3.42,29.81T572.46-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-635.15Q817.23-639 832.04-645T860-660.77v328.46Q860-302 839-281t-51.31,21H241.54L100-118.46Zm60-669.23v455.38q0,5.39 0,8.85t0,3.46v27.69V-787.69q0-5.39 0-8.85t0-3.46q0,9.23 0,10.77t0,1.54Zm522.12,44.81Q650-775 650-820.77t32.12-77.88T760-930.77t77.88,32.12T870-820.77t-32.12,77.88T760-710.77t-77.88-32.12Z"></path></svg>',
  open_new_tab:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H464.61v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-464.61h60v252.31Q820-182 799-161t-51.31,21H212.31ZM388.77-346.62l-42.15-42.15L717.85-760H560v-60H820v260H760V-717.85L388.77-346.62Z"></path></svg>',
  copy:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z"></path></svg>',
  fork:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z"></path></svg>',
  split:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M760-760h-0.62q-73.62,0-122.96,0t-49.35,0t0.92,0t2.15,0h-2.46q0,0 3.46,0t8.85,0H747.69q5.39,0 8.85,0t3.46,0ZM527.69-747.69q0-30.31 21-51.31T600-820H747.69Q778-820 799-799t21,51.31v375.38q-8.08,0-16.15,0t-16.15,0q-7.54,0-14.46,0t-13.23,0V-747.69q0-5.39-3.46-8.85T747.69-760H600q-5.39,0-8.85,3.46t-3.46,8.85v604.61q-25.69-3.08-42.85-22.73t-17.15-46.5V-747.69ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H360.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H212.31ZM372.69-747.69q0-5.39-3.46-8.85T360.38-760H212.31q-5.39,0-8.85,3.46T200-747.69v535.38q0,5.39 3.46,8.85t8.85,3.46H360.38q5.39,0 8.85-3.46t3.46-8.85V-747.69Zm0-12.31q0,0-3.46,0t-8.85,0H212.31q-5.39,0-8.85,0T200-760t3.46,0t8.85,0H360.38q5.39,0 8.85,0t3.46,0ZM760-55.39V-140H675.38v-60H760v-84.62h60V-200h84.62v60H820v84.62H760Z"></path></svg>',
  stop:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"></path></svg>',
  archive:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z"></path></svg>',
  trash:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z"></path></svg>',
  plugins:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z"></path></svg>',
  chevron_right_16:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground ml-auto"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"></path></svg>',
  chevron_right_14:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"></path></svg>',
  check_14:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z"></path></svg>',
  profile_chevron:
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>',
  paperclip:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-secondary-foreground w-3.5 h-3.5"><path d="M706.92-334.23q0,97.46-67.81,165.85T474.23-100q-97.46,0-165.46-68.38t-68-165.85V-693.85q0-69.23 48.08-117.69T406.15-860t117.31,48.46t48.08,117.69v340.38q0,40.61-28.35,69.35t-68.96,28.73t-69.35-28.54t-28.73-69.54V-704.61h60v351.15q0,16.08 10.81,27.08t26.89,11t26.89-11t10.81-27.08V-694.23q-0.62-44.31-30.85-75.04T406.15-800t-74.85,30.92t-30.54,75.23v359.61q-0.62,72.54 50.15,123.38T474.23-160q71.54,0 121.5-50.85t51.19-123.38V-704.61h60v370.38Z"></path></svg>',
  folder:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-secondary-foreground w-3.5 h-3.5"><path d="M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"></path></svg>',
  at_sign:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-secondary-foreground w-3.5 h-3.5"><path d="M480-100q-78.77,0-148.11-29.96T211.23-211.23T129.96-331.89T100-480t29.96-148.11t81.27-120.65t120.65-81.27T480-860t148.11,29.96t120.65,81.27t81.27,120.65T860-480v48.77q0,54.77-37.62,93T730-300q-35.38,0-65.62-17.31t-47.77-47.62Q590.69-334 555.35-317T480-300q-74.92,0-127.46-52.54T300-480t52.54-127.46T480-660t127.46,52.54T660-480v48.77q0,29.46 20.27,50.35T730-360t49.73-20.88T800-431.23V-480q0-134-93-227T480-800T253-707T160-480t93,227t227,93H680v60H480Zm85-295q35-35 35-85t-35-85t-85-35t-85,35t-35,85t35,85t85,35t85-35Z"></path></svg>',
  slash_square:
    '<svg width="14" height="14" viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0 text-secondary-foreground w-3.5 h-3.5"><path d="M34.8076 65.435L65.4348 34.8076C66.0368 34.2056 66.3375 33.4985 66.3371 32.6863C66.3375 31.8741 66.0368 31.167 65.4348 30.565C64.8328 29.963 64.1257 29.6622 63.3135 29.6627C62.5012 29.6622 61.7941 29.963 61.1921 30.565L30.565 61.1924C29.963 61.7944 29.6622 62.5015 29.6627 63.3137C29.6622 64.1259 29.963 64.833 30.565 65.435C31.167 66.037 31.8741 66.3378 32.6863 66.3373C33.4985 66.3378 34.2056 66.037 34.8076 65.435ZM21.2308 82C19.2101 82 17.4998 81.3 16.0998 79.9C14.6998 78.5 13.9998 76.7897 13.9998 74.769V21.231C13.9998 19.2103 14.6998 17.5 16.0998 16.1C17.4998 14.7 19.2101 14 21.2308 14H74.7688C76.7894 14 78.4997 14.7 79.8997 16.1C81.2997 17.5 81.9997 19.2103 81.9997 21.231V74.769C81.9997 76.7897 81.2997 78.5 79.8997 79.9C78.4997 81.3 76.7894 82 74.7688 82H21.2308ZM21.2308 76H74.7688C75.0768 76 75.3588 75.8717 75.6148 75.615C75.8714 75.359 75.9998 75.077 75.9998 74.769V21.231C75.9998 20.923 75.8714 20.641 75.6148 20.385C75.3588 20.1283 75.0768 20 74.7688 20H21.2308C20.9228 20 20.6408 20.1283 20.3848 20.385C20.1281 20.641 19.9998 20.923 19.9998 21.231V74.769C19.9998 75.077 20.1281 75.359 20.3848 75.615C20.6408 75.8717 20.9228 76 21.2308 76Z" fill="currentColor"></path></svg>',
  globe:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-secondary-foreground w-3.5 h-3.5"><path d="M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z"></path></svg>',
  drive:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-secondary-foreground w-3.5 h-3.5"><path d="M276.39-140q-45.54,0-84.27-22.08t-61.19-60.61t-22.46-82.69t22.46-82.69L335.54-736.92q22.46-38.54 61.19-60.81T480-820t83.08,22.27t61,60.81L828.69-388.08q22.46,38.54 22.46,82.69t-22.46,82.69T767.5-162.08T683.61-140H276.39Zm0-60H483.77L338.85-450H237.77l-54.15,92.54q-14.77,24.54-14.27,52.58t14.27,52.19q13.77,24.54 38.81,38.62T276.39-200ZM480-326.54L552.23-450H407.77L480-326.54ZM553.69-200H683.61q28.92,0 53.27-14.08T776-252.69q14.77-24.15 14.77-52.19T776-357.46L671-536.77L514.46-266.54L553.69-200ZM272.23-510H586.69l49.85-85.77L571.39-706.92Q557-731.08 532.77-745.54T480-760q-28.92,0-53.46,14.27t-39.31,38.81L272.23-510Z"></path></svg>',
  shield_lock:
    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M252.31-100q-29.92,0-51.11-21.19T180-172.31V-547.69q0-29.92 21.19-51.11T252.31-620H300v-80q0-74.92 52.54-127.46T480-880t127.46,52.54T660-700v80h47.69q29.92,0 51.11,21.19T780-547.69v375.38q0,29.92-21.19,51.11T707.69-100H252.31Zm0-60H707.69q5.39,0 8.85-3.46t3.46-8.85V-547.69q0-5.39-3.46-8.85T707.69-560H252.31q-5.39,0-8.85,3.46T240-547.69v375.38q0,5.39 3.46,8.85t8.85,3.46ZM529.58-310.42Q550-330.85 550-360t-20.42-49.58T480-430t-49.58,20.42T410-360t20.42,49.58T480-290t49.58-20.42ZM360-620H600v-80q0-50-35-85t-85-35t-85,35t-35,85v80ZM240-160q0,0 0-3.46t0-8.85V-547.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"></path></svg>',
  shield_auto:
    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M480-100.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"></path></svg>',
  shield_turbo:
    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M502.92-344.77q9.38-9.38 9.38-22.92t-9.38-22.92T480-400t-22.92,9.38t-9.38,22.92t9.38,22.92T480-335.39t22.92-9.38ZM450-471.54h60V-664.61H450v193.08Zm30,370.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"></path></svg>',
  refresh:
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z"></path></svg>',
  usage:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M479.04-325.92q33.58-1.08 49.27-24.23L689.64-583.84q8.59-12.93-1.95-23.47t-23.49-1.97L430.15-448.31q-23.54,15.69-25.42,48.27t19.42,53.88t54.88,20.23ZM480-780q39.46,0 75.42,7.15t70.12,22.08q12.15,4.85 24.19,17.31t6.15,23.61t-25.42,14.81t-32.31-1.19q-28.08-12.08-57.23-17.92T480-720q-133,0-226.5,93.5T160-400q0,42 11.5,83T204-240H756q23-38 33.5-79T800-404q0-28.31-5.65-58.12t-17.73-57.27q-4.85-12.77-2-24.92t13.46-20.13q9.85-7.25 21.51-4.02t16.5,14.15q17.31,37.69 25.31,74.19T860-405.23q0.62,54.31-12.23,102.65T809.08-208q-7.92,13-22.31,20.5T756-180H204q-16,0-30.19-7.69t-22.88-21.85Q128-249.54 114-296.77T100-400q0-78.38 29.74-147.37t81.19-120.85t120.99-81.82T480-780Zm4.31,295.69Z"></path></svg>',
  info:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3 w-3 flex-none text-muted-foreground"><path d="M450-290h60V-520H450v230Zm52.92-307.75q9.38-9.29 9.38-23.02t-9.29-23.02T480-653.07t-23.02,9.29t-9.29,23.02t9.38,23.02T480-588.46t22.92-9.29ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"></path></svg>',
  undo:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M288.08-220v-60H575.15q62.62,0 107.77-41.35t45.15-102.12T682.92-525.39T575.15-566.54H294.31L405.61-455.23l-42.15,42.15L180-596.54L363.46-780l42.15,42.15L294.31-626.54H575.15q87.77,0 150.34,58.58t62.58,144.5T725.5-278.77T575.15-220H288.08Z"></path></svg>',
  thumb_up:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M720-120H280v-520l280-280 50 50q7 7 11.5 19t4.5 23v14l-44 174h258q32 0 56 24t24 56v80q0 7-2 15t-4 15L794-168q-9 20-30 34t-44 14Zm-360-80h360l120-280v-80H480l54-220-174 174v406Zm0-406v406-406Zm-80-34v80H160v360h120v80H80v-520h200Z"></path></svg>',
  thumb_down:
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-secondary-foreground shrink-0"><path d="M240-840h440v520L400-40l-50-50q-7-7-11.5-19t-4.5-23v-14l44-174H120q-32 0-56-24t-24-56v-80q0-7 2-15t4-15l120-282q9-20 30-34t44-14Zm360 80H240L120-480v80h360l-54 220 174-174v-406Zm0 406v-406 406Zm80 34v-80h120v-360H680v-80h200v520H680Z"></path></svg>',
  gemini_family:
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="gemini" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" class="shrink-0 select-none agy-gemini-logo agy-model-logo"><defs><linearGradient id="agy-md-gem-base" x1="15%" y1="15%" x2="85%" y2="85%"><stop offset="0%" stop-color="#b668a4"/><stop offset="48%" stop-color="#3884f4"/><stop offset="100%" stop-color="#4cbd9f"/></linearGradient><radialGradient id="agy-md-gem-top" cx="50%" cy="6%" r="52%"><stop offset="0%" stop-color="#b668a4"/><stop offset="45%" stop-color="#994b75" stop-opacity="0.72"/><stop offset="100%" stop-color="#994b75" stop-opacity="0"/></radialGradient><radialGradient id="agy-md-gem-left" cx="6%" cy="50%" r="50%"><stop offset="0%" stop-color="#caaa6f"/><stop offset="48%" stop-color="#c8af6c" stop-opacity="0.78"/><stop offset="100%" stop-color="#c8af6c" stop-opacity="0"/></radialGradient><radialGradient id="agy-md-gem-bot" cx="50%" cy="94%" r="52%"><stop offset="0%" stop-color="#4cbd9f"/><stop offset="48%" stop-color="#3eaf91" stop-opacity="0.78"/><stop offset="100%" stop-color="#3eaf91" stop-opacity="0"/></radialGradient><radialGradient id="agy-md-gem-right" cx="94%" cy="50%" r="54%"><stop offset="0%" stop-color="#3990f9"/><stop offset="52%" stop-color="#3884f4" stop-opacity="0.82"/><stop offset="100%" stop-color="#3884f4" stop-opacity="0"/></radialGradient></defs><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-gem-base)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-gem-top)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-gem-left)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-gem-bot)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-gem-right)"/></svg>',
  claude_family:
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="claude" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="#d97757" class="shrink-0 select-none agy-claude-logo agy-model-logo"><path d="M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z"></path></svg>',
  orchestrator_family:
    '<svg xmlns="http://www.w3.org/2000/svg" data-icon="" data-agy-model-logo="orchestrator" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" class="shrink-0 select-none agy-gemini-logo agy-model-logo"><defs><linearGradient id="agy-md-orch-base" x1="15%" y1="15%" x2="85%" y2="85%"><stop offset="0%" stop-color="#b668a4"/><stop offset="48%" stop-color="#3884f4"/><stop offset="100%" stop-color="#4cbd9f"/></linearGradient><radialGradient id="agy-md-orch-top" cx="50%" cy="6%" r="52%"><stop offset="0%" stop-color="#b668a4"/><stop offset="45%" stop-color="#994b75" stop-opacity="0.72"/><stop offset="100%" stop-color="#994b75" stop-opacity="0"/></radialGradient><radialGradient id="agy-md-orch-left" cx="6%" cy="50%" r="50%"><stop offset="0%" stop-color="#caaa6f"/><stop offset="48%" stop-color="#c8af6c" stop-opacity="0.78"/><stop offset="100%" stop-color="#c8af6c" stop-opacity="0"/></radialGradient><radialGradient id="agy-md-orch-bot" cx="50%" cy="94%" r="52%"><stop offset="0%" stop-color="#4cbd9f"/><stop offset="48%" stop-color="#3eaf91" stop-opacity="0.78"/><stop offset="100%" stop-color="#3eaf91" stop-opacity="0"/></radialGradient><radialGradient id="agy-md-orch-right" cx="94%" cy="50%" r="54%"><stop offset="0%" stop-color="#3990f9"/><stop offset="52%" stop-color="#3884f4" stop-opacity="0.82"/><stop offset="100%" stop-color="#3884f4" stop-opacity="0"/></radialGradient></defs><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-orch-base)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-orch-top)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-orch-left)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-orch-bot)"/><path d="M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z" fill="url(#agy-md-orch-right)"/></svg>',
});

const DEFAULT_MODELS = Object.freeze([
  Object.freeze({ id: "gemini-neon", label: "Gemini Neon", family: "gemini", inlineSub: "Medium", isNew: true, hasInfo: true, selected: false }),
  Object.freeze({ id: "orchestrator-neon", label: "Orchestrator", family: "orchestrator", inlineSub: "Gemini Neon Medium", isNew: true, hasInfo: true, selected: true }),
  Object.freeze({ id: "claude-sonnet-55", label: "Claude Sonnet 5.5", family: "claude", inlineSub: "Medium", isNew: false, hasInfo: false, selected: false }),
  Object.freeze({ id: "gemini-helium", label: "Gemini Helium", family: "gemini", inlineSub: "Medium", isNew: true, hasInfo: true, selected: false }),
  Object.freeze({ id: "gemini-hydrogen", label: "Gemini Hydrogen", family: "gemini", inlineSub: "Medium", isNew: false, hasInfo: true, selected: false }),
]);

const DEFAULT_SLASH_COMMANDS = Object.freeze([
  Object.freeze({ name: "/btw", description: "Ask a quick side question without interrupting" }),
  Object.freeze({ name: "/goal", description: "Start or update a long-running goal" }),
  Object.freeze({ name: "/compact", description: "Compact conversation context" }),
  Object.freeze({ name: "/schedule", description: "Schedule an automated task" }),
  Object.freeze({ name: "/browser", description: "Open or control the integrated browser" }),
  Object.freeze({ name: "/plan", description: "Draft an implementation plan before editing" }),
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

function clampInt(val, min, max, fallback = 0) {
  const n = Math.trunc(Number(val));
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

function normalizeSurface(raw) {
  if (typeof raw === "number") {
    return raw >= 0 && raw < SURFACE_ID_TO_NAME.length ? SURFACE_ID_TO_NAME[raw] : "none";
  }
  const key = String(raw || "none").trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(SURFACE_NAME_TO_ID, key) ? key : "none";
}

function normalizePermissionMode(raw) {
  const key = String(raw || "turbo").trim().toLowerCase();
  if (key === "request-review" || key === "review" || key === "ask") return "request-review";
  if (key === "auto") return "auto";
  return "turbo";
}

function normalizeSortMode(raw) {
  const key = String(raw || "manual").trim().toLowerCase();
  if (key === "last_updated" || key === "updated") return "last_updated";
  if (key === "last_prompt" || key === "prompt") return "last_prompt";
  return "manual";
}

function normalizeEffort(raw) {
  const key = String(raw || "Medium").trim().toLowerCase();
  for (const lvl of EFFORT_LEVELS) {
    if (lvl.toLowerCase() === key) return lvl;
  }
  return "Medium";
}

function normalizeFamily(raw) {
  const key = String(raw || "gemini").trim().toLowerCase();
  if (key === "claude" || key === "anthropic") return "claude";
  if (key === "orchestrator" || key === "antigravity") return "orchestrator";
  return "gemini";
}

function familySvg(family) {
  const f = normalizeFamily(family);
  if (f === "claude") return SVG.claude_family;
  if (f === "orchestrator") return SVG.orchestrator_family;
  return SVG.gemini_family;
}

export function normalizeMenusState(input) {
  const src = input && typeof input === "object" ? input : {};
  const models = Array.isArray(src.models) && src.models.length > 0
    ? src.models.map((m, idx) => ({
        id: String(m && m.id ? m.id : `model-${idx}`),
        label: String(m && m.label ? m.label : ""),
        family: normalizeFamily(m && m.family),
        inlineSub: String(m && m.inlineSub ? m.inlineSub : ""),
        isNew: Boolean(m && m.isNew),
        hasInfo: Boolean(m && m.hasInfo),
        selected: Boolean(m && m.selected),
      }))
    : DEFAULT_MODELS.map((m) => ({ ...m }));

  const slashItems = Array.isArray(src.slashItems)
    ? src.slashItems.map((it) => ({
        name: String(it && it.name ? it.name : ""),
        description: String(it && it.description ? it.description : ""),
      }))
    : DEFAULT_SLASH_COMMANDS.map((it) => ({ ...it }));

  const folderGroups = Array.isArray(src.folderGroups)
    ? src.folderGroups.map((g) => String(g || ""))
    : [];

  return {
    surface: normalizeSurface(src.surface),
    open: Boolean(src.open),
    authenticated: src.authenticated !== false,
    x: clampInt(src.x, 0, 8192, 0),
    y: clampInt(src.y, 0, 8192, 0),
    highlightedIndex: clampInt(src.highlightedIndex, -1, 1024, 0),
    activeSubmenu: String(src.activeSubmenu || ""),
    targetId: String(src.targetId || ""),
    targetLabel: String(src.targetLabel || ""),
    userName: String(src.userName || "Darcy Reed"),
    planLabel: String(src.planLabel || "Ultra"),
    tabPositionLabel: String(src.tabPositionLabel || "Top"),
    appVersion: String(src.appVersion || "2.43.1"),
    permissionMode: normalizePermissionMode(src.permissionMode),
    sortMode: normalizeSortMode(src.sortMode),
    effortLevel: normalizeEffort(src.effortLevel),
    slashTrigger: src.slashTrigger === "@" ? "@" : "/",
    slashQuery: String(src.slashQuery || ""),
    timestampLabel: String(src.timestampLabel || "Just now"),
    pinned: Boolean(src.pinned),
    unread: Boolean(src.unread),
    running: Boolean(src.running),
    archived: Boolean(src.archived),
    splitActive: Boolean(src.splitActive),
    feedbackGood: Boolean(src.feedbackGood),
    feedbackBad: Boolean(src.feedbackBad),
    sshRemote: Boolean(src.sshRemote),
    driveLoggedIn: Boolean(src.driveLoggedIn),
    models,
    slashItems,
    folderGroups,
  };
}

function posStyle(x, y, extra = "") {
  const parts = [];
  if (x > 0 || y > 0) {
    parts.push(`position: fixed; left: ${clampInt(x, 0, 8192, 0)}px; top: ${clampInt(y, 0, 8192, 0)}px;`);
  }
  if (extra) parts.push(extra);
  return parts.join(" ");
}

function renderSubmenuPopupShell(open, testId, id, itemsHtml, extraClass = "") {
  const stateAttr = open ? 'data-open=""' : 'data-closed=""';
  const hiddenAttr = open ? "" : ' hidden=""';
  const wrapStyle = open
    ? "position: fixed; left: 0px; top: 0px; opacity: 1; pointer-events: auto; transform: translate(0px, 0px);"
    : "position: fixed; left: 0px; top: 0px; opacity: 0; pointer-events: none; transform: translate(0px, 0px);";
  const cls = extraClass ? `${CLS_CTX_POPUP} ${extraClass}` : CLS_CTX_POPUP;
  return (
    `<div ${stateAttr} data-side="right" data-align="start" data-nested="" role="presentation"${hiddenAttr} class="z-[8000]" style="${wrapStyle}">` +
    `<div data-side="right" data-align="start" ${stateAttr} data-nested="" data-testid="${escapeHtml(testId)}" data-rootownerid=":rt:" class="${cls}" tabindex="-1" data-base-ui-focusable="" id="${escapeHtml(id)}" role="menu" aria-orientation="vertical">` +
    itemsHtml +
    `</div></div>`
  );
}

/* 1. Profile trigger button + Profile dropdown (#agy-sidebar-profile-bar, #agy-account-menu) */
export function renderProfileTriggerHtml(input) {
  const st = normalizeMenusState(input);
  const name = st.authenticated ? st.userName : "Darcy Reed";
  const plan = st.authenticated && st.planLabel ? `\u00b7 ${st.planLabel}` : "\u00b7 Guest";
  const ariaLabel = `${name} ${plan} account menu`;
  const expanded = st.open ? "true" : "false";
  return (
    `<button type="button" id="agy-sidebar-profile-bar" aria-haspopup="menu" aria-expanded="${expanded}" aria-label="${escapeHtml(ariaLabel)}">` +
    `<span class="agy-sidebar-profile-left"><span class="agy-sidebar-profile-text">` +
    `<span class="agy-sidebar-profile-name">${escapeHtml(name)}</span>` +
    (plan ? `<span class="agy-sidebar-profile-plan">${escapeHtml(plan)}</span>` : "") +
    `</span></span>` +
    `<span class="agy-sidebar-profile-chevron" aria-hidden="true">${SVG.profile_chevron}</span>` +
    `</button>`
  );
}

export function renderProfileDropdownHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  if (!st.authenticated) {
    return (
      `<div id="agy-account-menu" role="menu" aria-label="Account menu" style="position: fixed; left: 8px; bottom: 52px;">` +
      `<div class="agy-menu-compact-head"><span class="agy-menu-title">Darcy Reed</span><span class="agy-menu-plan" data-plan="guest">&middot; Guest</span></div>` +
      `<div class="agy-m3-divider"></div>` +
      `<div class="agy-menu-compact-list">` +
      `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Accounts</span></span></button>` +
      `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Settings</span></span></button>` +
      `</div></div>`
    );
  }
  const planKey = escapeHtml(st.planLabel.toLowerCase());
  const planText = st.planLabel ? `\u00b7 ${st.planLabel}` : "";
  const usageOpen = st.activeSubmenu === "View Usage";
  const mmOpen = st.activeSubmenu === "Multi-Monitor";
  const tabsOpen = st.activeSubmenu === "Tabs & Sidebar";

  const mmSubHtml = mmOpen
    ? `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Open Secondary Window</span></span></button>` +
      `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Sync Layout Across Monitors</span></span></button>`
    : "";

  const tabsSubHtml = tabsOpen
    ? `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Top</span></span></button>` +
      `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Bottom</span></span></button>` +
      `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Left Sidebar</span></span></button>` +
      `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Right Sidebar</span></span></button>`
    : "";

  return (
    `<div id="agy-account-menu" role="menu" aria-label="Account menu" style="position: fixed; left: 8px; bottom: 52px;">` +
    `<div class="agy-menu-compact-head">` +
    `<span class="agy-menu-title">${escapeHtml(st.userName)}</span>` +
    `<span class="agy-menu-plan" data-plan="${planKey}">${escapeHtml(planText)}</span>` +
    `</div>` +
    `<div class="agy-m3-divider"></div>` +
    `<div class="agy-menu-compact-list">` +
    `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Accounts</span></span></button>` +
    `<div class="agy-menu-item-wrap" data-submenu-key="View Usage"${usageOpen ? ' data-open="1"' : ""}>` +
    `<button type="button" class="agy-menu-item" aria-haspopup="menu" aria-expanded="${usageOpen ? "true" : "false"}">` +
    `<span class="agy-menu-item-left"><span>View Usage</span></span>` +
    `<span class="agy-menu-item-right"><span class="agy-menu-item-chev">\u203a</span></span>` +
    `</button>` +
    `<div class="agy-menu-submenu agy-menu-usage-submenu" role="menu" data-side="right">` +
    `<div data-agy-usage-host="sidebar-menu"><div class="agy-menu-usage-loading">Loading usage...</div></div>` +
    `</div></div>` +
    `<div class="agy-menu-item-wrap" data-submenu-key="Multi-Monitor"${mmOpen ? ' data-open="1"' : ""}>` +
    `<button type="button" class="agy-menu-item" aria-haspopup="menu" aria-expanded="${mmOpen ? "true" : "false"}">` +
    `<span class="agy-menu-item-left"><span>Multi-Monitor</span></span>` +
    `<span class="agy-menu-item-right"><span class="agy-menu-item-chev">\u203a</span></span>` +
    `</button>` +
    `<div class="agy-menu-submenu" role="menu" data-side="right">${mmSubHtml}</div></div>` +
    `<div class="agy-menu-item-wrap" data-submenu-key="Tabs &amp; Sidebar"${tabsOpen ? ' data-open="1"' : ""}>` +
    `<button type="button" class="agy-menu-item" aria-haspopup="menu" aria-expanded="${tabsOpen ? "true" : "false"}">` +
    `<span class="agy-menu-item-left"><span>Tabs &amp; Sidebar</span></span>` +
    `<span class="agy-menu-item-right"><span>${escapeHtml(st.tabPositionLabel)}</span><span class="agy-menu-item-chev">\u203a</span></span>` +
    `</button>` +
    `<div class="agy-menu-submenu" role="menu" data-side="right">${tabsSubHtml}</div></div>` +
    `</div>` +
    `<div class="agy-m3-divider"></div>` +
    `<div class="agy-menu-compact-list">` +
    `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Appearance</span></span></button>` +
    `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>Settings</span></span></button>` +
    `<button type="button" class="agy-menu-item"><span class="agy-menu-item-left"><span>SSH / Remote</span></span></button>` +
    `</div></div>`
  );
}

/* 2a. App Logo menu + File & Zoom submenus */
export function renderAppLogoMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  const fileOpen = st.activeSubmenu === "file";
  const zoomOpen = st.activeSubmenu === "zoom";
  const versionText = st.appVersion ? `Version ${st.appVersion}` : "Version";

  const fileItems =
    `<div role="menuitem" tabindex="-1" data-testid="app-logo-new-conversation" class="${CLS_GLASS_ITEM} justify-between"><span class="truncate">New Conversation</span><span class="text-muted-foreground ml-auto">Ctrl+N</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="app-logo-create-project" class="${CLS_GLASS_ITEM}"><span class="truncate">Create Project</span></div>` +
    (st.sshRemote
      ? `<div role="menuitem" tabindex="-1" data-testid="app-logo-stop-ssh" class="${CLS_GLASS_ITEM}"><span class="truncate">Stop SSH Server...</span></div>`
      : "") +
    `<div role="menuitem" tabindex="-1" data-testid="app-logo-command-palette" class="${CLS_GLASS_ITEM} justify-between"><span class="truncate">Open Command Palette</span><span class="text-muted-foreground ml-auto">Ctrl+Shift+P</span></div>`;

  const zoomItems =
    `<div role="menuitem" tabindex="-1" data-testid="app-logo-zoom-in" class="${CLS_GLASS_ITEM} justify-between"><span class="truncate">Zoom In</span><span class="text-muted-foreground ml-auto">Ctrl++</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="app-logo-zoom-out" class="${CLS_GLASS_ITEM} justify-between"><span class="truncate">Zoom Out</span><span class="text-muted-foreground ml-auto">Ctrl+-</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="app-logo-zoom-reset" class="${CLS_GLASS_ITEM} justify-between"><span class="truncate">Reset Zoom</span><span class="text-muted-foreground ml-auto">Ctrl+0</span></div>`;

  return (
    `<div data-side="bottom" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id="app-logo-menu" role="menu" aria-label="Application Menu" aria-orientation="vertical" data-testid="app-logo-menu" class="${CLS_GLASS_POPUP}" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    `<div role="menuitem" tabindex="${st.highlightedIndex === 0 ? "0" : "-1"}" data-testid="app-logo-file-submenu" class="${CLS_GLASS_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${fileOpen ? "true" : "false"}"${st.highlightedIndex === 0 ? ' data-highlighted=""' : ""}>` +
    `<span class="flex items-center gap-1.5 min-w-0 flex-1 truncate"><span>File</span></span>` +
    `<span class="flex shrink-0 pl-1 opacity-50">${SVG.chevron_right_14}</span>` +
    `</div>` +
    renderSubmenuPopupShell(fileOpen, "app-logo-file-submenu-popup", "app-logo-menu-file-submenu", fileItems, "min-w-[240px]") +
    `<div role="menuitem" tabindex="${st.highlightedIndex === 1 ? "0" : "-1"}" data-testid="app-logo-zoom-submenu" class="${CLS_GLASS_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${zoomOpen ? "true" : "false"}"${st.highlightedIndex === 1 ? ' data-highlighted=""' : ""}>` +
    `<span class="flex items-center gap-1.5 min-w-0 flex-1 truncate"><span>Zoom</span></span>` +
    `<span class="flex shrink-0 pl-1 opacity-50">${SVG.chevron_right_14}</span>` +
    `</div>` +
    renderSubmenuPopupShell(zoomOpen, "app-logo-zoom-submenu-popup", "app-logo-menu-zoom-submenu", zoomItems) +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_GLASS_SEP}"></div>` +
    `<div role="presentation" class="${CLS_MENU_HEADER}" data-testid="app-logo-version">${escapeHtml(versionText)}</div>` +
    `<div role="menuitem" tabindex="${st.highlightedIndex === 2 ? "0" : "-1"}" data-testid="app-logo-check-updates" class="${CLS_GLASS_ITEM}"${st.highlightedIndex === 2 ? ' data-highlighted=""' : ""}><span class="truncate">Check for Updates</span></div>` +
    `</div>`
  );
}

/* 2b. Titlebar More menu (parity/dom/live_rip/titlebar_more_menu.html verbatim) */
export function renderTitlebarMoreMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  const pinLabel = st.pinned ? "Unpin" : "Pin";
  const readLabel = st.unread ? "Mark Read" : "Mark Unread";
  const splitOpen = st.activeSubmenu === "split";
  const copyOpen = st.activeSubmenu === "copy";
  const forkOpen = st.activeSubmenu === "fork";
  const pluginsOpen = st.activeSubmenu === "plugins";

  const splitItems =
    `<div role="menuitem" tabindex="-1" data-testid="titlebar-split-right" class="${CLS_GLASS_ITEM}"><span class="truncate">Split Right</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="titlebar-split-down" class="${CLS_GLASS_ITEM}"><span class="truncate">Split Down</span></div>`;

  const copyItems =
    `<div role="menuitem" tabindex="-1" data-testid="titlebar-copy-name" class="${CLS_GLASS_ITEM}"><span class="truncate">Conversation Name</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="titlebar-copy-id" class="${CLS_GLASS_ITEM}"><span class="truncate">Conversation ID</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="titlebar-copy-project" class="${CLS_GLASS_ITEM}"><span class="truncate">Project Name</span></div>`;

  const forkItems =
    `<div role="menuitem" tabindex="-1" data-testid="titlebar-fork-current" class="${CLS_GLASS_ITEM}"><span class="truncate">Fork in Current Folder</span></div>`;

  const pluginsItems =
    `<div role="menuitem" tabindex="-1" data-testid="titlebar-plugins-manage" class="${CLS_GLASS_ITEM}"><span class="truncate">Manage Plugins</span></div>`;

  return (
    `<div data-side="bottom" data-align="end" data-open="" tabindex="-1" data-base-ui-focusable="" id=":r28g:" role="menu" aria-labelledby="base-ui-:r28i:" aria-orientation="vertical" data-rootownerid=":r28f:" class="${CLS_GLASS_POPUP} min-w-[180px]" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    `<div role="group" class="flex flex-col gap-px">` +
    `<div role="menuitem" id="base-ui-:r2k6:" tabindex="${st.highlightedIndex === 0 ? "0" : "-1"}" class="${CLS_GLASS_ITEM}"${st.highlightedIndex === 0 ? ' data-highlighted=""' : ""}>${SVG.pencil}<span class="truncate">Rename</span></div>` +
    `<div role="menuitem" id="base-ui-:r2k7:" tabindex="${st.highlightedIndex === 1 ? "0" : "-1"}" class="${CLS_GLASS_ITEM}"${st.highlightedIndex === 1 ? ' data-highlighted=""' : ""}>${SVG.unpin}<span class="truncate">${pinLabel}</span></div>` +
    `<div role="menuitem" id="base-ui-:r2k8:" tabindex="${st.highlightedIndex === 2 ? "0" : "-1"}" data-testid="titlebar-mark-read-menu-item" class="${CLS_GLASS_ITEM}"${st.highlightedIndex === 2 ? ' data-highlighted=""' : ""}>${SVG.mark_unread}<span class="truncate">${readLabel}</span></div>` +
    `<div role="menuitem" id="base-ui-:r2k9:" tabindex="${st.highlightedIndex === 3 ? "0" : "-1"}" class="${CLS_GLASS_ITEM}"${st.highlightedIndex === 3 ? ' data-highlighted=""' : ""}>${SVG.archive}<span class="truncate">Archive</span></div>` +
    `</div>` +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_GLASS_SEP}"></div>` +
    `<div role="menuitem" id="base-ui-:r2ke:" tabindex="-1" class="${CLS_GLASS_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${splitOpen ? "true" : "false"}">` +
    `<span class="flex items-center gap-1.5 min-w-0 flex-1 truncate">${SVG.split}<span>Split</span></span>` +
    `<span class="flex shrink-0 pl-1 opacity-50">${SVG.chevron_right_14}</span>` +
    `</div>` +
    renderSubmenuPopupShell(splitOpen, "titlebar-split-submenu-popup", "titlebar-split-submenu", splitItems) +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_GLASS_SEP}"></div>` +
    `<div role="menuitem" id="base-ui-:r2kj:" tabindex="-1" class="${CLS_GLASS_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${copyOpen ? "true" : "false"}">` +
    `<span class="flex items-center gap-1.5 min-w-0 flex-1 truncate">${SVG.copy}<span>Copy</span></span>` +
    `<span class="flex shrink-0 pl-1 opacity-50">${SVG.chevron_right_14}</span>` +
    `</div>` +
    renderSubmenuPopupShell(copyOpen, "titlebar-copy-submenu-popup", "titlebar-copy-submenu", copyItems) +
    `<div role="menuitem" id="base-ui-:r2ko:" tabindex="-1" class="${CLS_GLASS_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${forkOpen ? "true" : "false"}">` +
    `<span class="flex items-center gap-1.5 min-w-0 flex-1 truncate">${SVG.fork}<span>Fork</span></span>` +
    `<span class="flex shrink-0 pl-1 opacity-50">${SVG.chevron_right_14}</span>` +
    `</div>` +
    renderSubmenuPopupShell(forkOpen, "titlebar-fork-submenu-popup", "titlebar-fork-submenu", forkItems) +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_GLASS_SEP}"></div>` +
    `<div role="group" class="flex flex-col gap-px">` +
    `<div role="menuitem" id="base-ui-:r2kt:" tabindex="-1" data-testid="plugins-submenu-trigger" class="${CLS_GLASS_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${pluginsOpen ? "true" : "false"}">` +
    `<span class="flex items-center gap-1.5 min-w-0 flex-1 truncate">${SVG.plugins}<span>Plugins</span></span>` +
    `<span class="flex shrink-0 pl-1 opacity-50">${SVG.chevron_right_14}</span>` +
    `</div>` +
    renderSubmenuPopupShell(pluginsOpen, "titlebar-plugins-submenu-popup", "titlebar-plugins-submenu", pluginsItems) +
    `</div></div>`
  );
}

/* 3. Model Picker + Effort & Usage flyouts */
export function renderModelPickerHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  const usageOpen = st.activeSubmenu === "usage";

  const rowsHtml = st.models
    .map((m, idx) => {
      const flyoutOpen = st.activeSubmenu === m.id;
      const checkedAttr = m.selected ? ' data-checked="" aria-checked="true"' : ' data-unchecked="" aria-checked="false"';
      const hlAttr = st.highlightedIndex === idx ? ' data-highlighted=""' : "";
      const effortItems = EFFORT_LEVELS.map((lvl) => {
        const isLvl = lvl === st.effortLevel;
        return (
          `<div role="menuitemradio" tabindex="-1" data-testid="model-effort-${lvl.toLowerCase()}" ${isLvl ? 'data-checked="" aria-checked="true"' : 'data-unchecked="" aria-checked="false"'} class="${CLS_GLASS_RADIO_ITEM}">` +
          `<span class="min-w-0 truncate">${lvl}</span>` +
          (isLvl ? `<span data-checked="" aria-hidden="true">${SVG.check_14}</span>` : "") +
          `</div>`
        );
      }).join("");

      return (
        `<div role="menuitem" tabindex="${st.highlightedIndex === idx ? "0" : "-1"}" data-testid="model-selector-item-${escapeHtml(m.id)}" class="${CLS_GLASS_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${flyoutOpen ? "true" : "false"}"${checkedAttr}${hlAttr}>` +
        `<span class="flex items-center gap-1.5 min-w-0 flex-1 truncate">` +
        familySvg(m.family) +
        `<span class="truncate text-foreground">${escapeHtml(m.label)}</span>` +
        (m.inlineSub ? `<span class="truncate text-muted-foreground">${escapeHtml(m.inlineSub)}</span>` : "") +
        (m.isNew ? `<span class="text-xs px-1.5 py-0.5 rounded bg-secondary text-foreground">New</span>` : "") +
        (m.hasInfo ? SVG.info : "") +
        `</span>` +
        `<span class="flex items-center gap-1 shrink-0 pl-1">` +
        (m.selected ? `<span data-checked="" aria-hidden="true">${SVG.check_14}</span>` : "") +
        `<span class="flex shrink-0 opacity-50">${SVG.chevron_right_14}</span>` +
        `</span>` +
        `</div>` +
        renderSubmenuPopupShell(flyoutOpen, "model-effort-submenu-popup", `model-effort-${m.id}`, effortItems)
      );
    })
    .join("");

  const usageFlyoutItems =
    `<div role="presentation" class="${CLS_MENU_HEADER}">Quota &amp; Usage</div>` +
    `<div role="menuitem" tabindex="-1" data-testid="model-usage-open" class="${CLS_GLASS_ITEM}"><span class="truncate">Open Usage Dashboard</span></div>`;

  return (
    `<div data-side="top" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id="model-picker-menu" role="menu" aria-label="Model" aria-orientation="vertical" data-testid="model-selector-menu" class="${CLS_GLASS_POPUP} min-w-64 max-w-[min(24rem,calc(100vw-16px))] !w-max max-h-[min(var(--available-height,calc(100dvh-16px)),calc(100dvh-16px))]" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    `<div class="flex items-center justify-between px-2 pb-1">` +
    `<div role="presentation" class="text-sm text-muted-foreground font-medium select-none">Model</div>` +
    `<button type="button" aria-label="Refresh plan and quota" data-testid="model-picker-refresh" class="inline-flex items-center justify-center rounded-md p-1 text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer">${SVG.refresh}</button>` +
    `</div>` +
    `<div role="group" class="flex flex-col gap-px">${rowsHtml}</div>` +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_GLASS_SEP}"></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="model-picker-view-usage" class="${CLS_GLASS_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${usageOpen ? "true" : "false"}">` +
    `<span class="flex items-center gap-1.5 min-w-0 flex-1 truncate">${SVG.usage}<span>View Usage</span></span>` +
    `<span class="flex shrink-0 pl-1 opacity-50">${SVG.chevron_right_14}</span>` +
    `</div>` +
    renderSubmenuPopupShell(usageOpen, "model-usage-submenu-popup", "model-usage-submenu", usageFlyoutItems) +
    `</div>`
  );
}

/* 4. Local Permissions menu (execution_mode_menu) */
export function renderPermissionsMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  const modes = [
    {
      id: "request-review",
      label: "Request Review",
      sublabel: "Run commands in sandbox; ask before sensitive operations.",
      icon: SVG.shield_lock,
      badge: "",
    },
    {
      id: "auto",
      label: "Auto",
      sublabel: "Automatically decide if commands run.",
      icon: SVG.shield_auto,
      badge: "",
    },
    {
      id: "turbo",
      label: "Turbo",
      sublabel: "Run all commands without restrictions.",
      icon: SVG.shield_turbo,
      badge: "From settings",
    },
  ];

  const itemsHtml = modes
    .map((m, idx) => {
      const checked = st.permissionMode === m.id;
      const hlAttr = st.highlightedIndex === idx ? ' data-highlighted=""' : "";
      return (
        `<div role="menuitemradio" tabindex="${st.highlightedIndex === idx ? "0" : "-1"}" data-testid="permission-mode-${m.id}" ${checked ? 'data-checked="" aria-checked="true"' : 'data-unchecked="" aria-checked="false"'} class="${CLS_GLASS_RADIO_ITEM} items-start py-1.5"${hlAttr}>` +
        `<div class="flex items-start gap-2 min-w-0">` +
        `<span class="shrink-0 flex items-center pt-0.5">${m.icon}</span>` +
        `<div class="flex flex-col min-w-0">` +
        `<div class="flex items-center gap-1.5">` +
        `<span class="truncate text-foreground font-medium">${m.label}</span>` +
        (m.badge ? `<span class="text-xs px-1.5 py-0.5 rounded bg-secondary text-muted-foreground">${m.badge}</span>` : "") +
        `</div>` +
        `<span class="text-xs text-muted-foreground">${m.sublabel}</span>` +
        `</div></div>` +
        (checked ? `<span data-checked="" aria-hidden="true" class="shrink-0 pl-2">${SVG.check_14}</span>` : "") +
        `</div>`
      );
    })
    .join("");

  return (
    `<div data-side="top" data-align="end" data-open="" tabindex="-1" data-base-ui-focusable="" id="permissions-menu" role="menu" aria-label="Local Permissions" aria-orientation="vertical" data-testid="permissions-menu" class="${CLS_GLASS_SCROLL_POPUP} max-w-[calc(100vw-16px)]" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    `<div role="group" class="flex flex-col gap-px">` +
    `<div role="presentation" class="${CLS_MENU_HEADER}">Local Permissions</div>` +
    itemsHtml +
    `</div></div>`
  );
}

/* 5. Add Context menu (composer_plus_menu) */
export function renderAddContextMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  const items = [
    { id: "files", label: "Files", icon: SVG.paperclip, badge: "" },
    { id: "folder", label: "Folder", icon: SVG.folder, badge: "" },
    { id: "mentions", label: "Mentions", icon: SVG.at_sign, badge: "" },
    { id: "actions", label: "Actions", icon: SVG.slash_square, badge: "" },
    { id: "browser", label: "Browser", icon: SVG.globe, badge: "" },
    { id: "drive", label: "Drive", icon: SVG.drive, badge: st.driveLoggedIn ? "" : "Log in" },
  ];

  const itemsHtml = items
    .map((it, idx) => {
      const hlAttr = st.highlightedIndex === idx ? ' data-highlighted=""' : "";
      return (
        `<div role="menuitem" tabindex="${st.highlightedIndex === idx ? "0" : "-1"}" data-testid="add-context-${it.id}" class="${CLS_GLASS_ITEM} justify-between"${hlAttr}>` +
        `<span class="flex items-center gap-1.5 min-w-0 truncate">${it.icon}<span class="truncate">${it.label}</span></span>` +
        (it.badge ? `<span class="text-xs px-1.5 py-0.5 rounded bg-secondary text-primary font-medium shrink-0">${it.badge}</span>` : "") +
        `</div>`
      );
    })
    .join("");

  return (
    `<div data-side="top" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id="add-context-menu" role="menu" aria-label="Add Context" aria-orientation="vertical" data-testid="add-context-menu" class="${CLS_GLASS_SCROLL_POPUP} w-max" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    `<div role="group" class="flex flex-col gap-px">` +
    `<div role="presentation" class="${CLS_MENU_HEADER}">Add Context</div>` +
    itemsHtml +
    `</div></div>`
  );
}

/* 6. Slash / At-Mention Typeahead menu (parity/dom/live_rip/slash_menu.html verbatim) */
export function renderSlashMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) {
    return `<div aria-label="Typeahead menu" role="listbox" style="display: block; position: absolute;"></div>`;
  }
  const q = st.slashQuery.trim().toLowerCase();
  const filtered = st.slashItems.filter((item) => {
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });

  const optionsHtml = filtered
    .map((item, idx) => {
      const active = idx === st.highlightedIndex;
      return (
        `<div role="option" aria-selected="${active ? "true" : "false"}"${active ? ' data-highlighted=""' : ""} data-testid="typeahead-option-${idx}" class="${CLS_GLASS_ITEM} justify-between">` +
        `<span class="flex items-center gap-1.5 min-w-0 truncate">` +
        (st.slashTrigger === "@" ? SVG.at_sign : SVG.slash_square) +
        `<span class="truncate text-foreground font-medium">${escapeHtml(item.name)}</span>` +
        `</span>` +
        (item.description ? `<span class="truncate text-xs text-muted-foreground ml-2">${escapeHtml(item.description)}</span>` : "") +
        `</div>`
      );
    })
    .join("");

  const inner =
    filtered.length > 0
      ? `<div class="${CLS_GLASS_SCROLL_POPUP} min-w-[260px] max-w-[380px]">${optionsHtml}</div>`
      : `<div class="${CLS_GLASS_POPUP} min-w-[220px]"><div role="presentation" class="px-2 py-1.5 text-xs text-muted-foreground select-none">No matching ${st.slashTrigger === "@" ? "mentions" : "commands"}</div></div>`;

  return `<div aria-label="Typeahead menu" role="listbox" data-trigger="${escapeHtml(st.slashTrigger)}" style="display: block; position: absolute;">${inner}</div>`;
}

/* 7. Sort By dropdown (parity/dom/live_rip/dropdowns.html verbatim) */
export function renderSortByDropdownHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  const opts = [
    { id: "last_updated", domId: "base-ui-:rsd:", label: "Last Updated" },
    { id: "last_prompt", domId: "base-ui-:rse:", label: "Last Prompt" },
    { id: "manual", domId: "base-ui-:rsf:", label: "Manual Order" },
  ];
  const rowsHtml = opts
    .map((opt, idx) => {
      const checked = st.sortMode === opt.id;
      const hlAttr = st.highlightedIndex === idx ? ' data-highlighted=""' : "";
      return (
        `<div ${checked ? 'data-checked=""' : 'data-unchecked=""'} role="menuitemradio" id="${opt.domId}" tabindex="${st.highlightedIndex === idx ? "0" : "-1"}" aria-checked="${checked ? "true" : "false"}" class="${CLS_GLASS_RADIO_ITEM}"${hlAttr}>` +
        `<span class="min-w-0 truncate">${opt.label}</span>` +
        (checked ? `<span data-checked="" aria-hidden="true">${SVG.check_14}</span>` : "") +
        `</div>`
      );
    })
    .join("");

  return (
    `<div data-side="bottom" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id=":rj:" role="menu" aria-labelledby="base-ui-:rl:" aria-orientation="vertical" data-rootownerid=":ri:" class="${CLS_GLASS_SCROLL_POPUP} !w-56 origin-top-left" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    `<div role="group" class="flex flex-col gap-px" aria-labelledby="base-ui-:rsc:">` +
    `<div id="base-ui-:rsc:" role="presentation" class="${CLS_MENU_HEADER}">Sort By</div>` +
    `<div role="group" class="flex flex-col gap-px">${rowsHtml}</div>` +
    `</div></div>`
  );
}

/* 8a. Conversation Context Menu (parity/dom/live_rip/context_menus.html verbatim) */
export function renderConversationContextMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";

  if (st.archived) {
    return (
      `<div data-side="bottom" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id=":rv:" role="menu" aria-orientation="vertical" data-testid="context-menu-popup" data-rootownerid=":rt:" class="${CLS_CTX_POPUP}" style="${escapeHtml(posStyle(st.x, st.y))}">` +
      `<div role="menuitem" tabindex="-1" data-testid="conversation-restore-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.archive}</span><span class="truncate">Restore</span></div>` +
      `<div role="menuitem" tabindex="-1" data-testid="conversation-delete-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.trash}</span><span class="truncate">Delete Permanently</span></div>` +
      `</div>`
    );
  }

  const pinLabel = st.pinned ? "Unpin" : "Pin";
  const readLabel = st.unread ? "Mark Read" : "Mark Unread";
  const copyOpen = st.activeSubmenu === "copy";
  const forkOpen = st.activeSubmenu === "fork";
  const splitOpen = st.activeSubmenu === "split";

  const copySubItems =
    `<div role="menuitem" id="base-ui-:r1eu:" tabindex="-1" data-testid="conversation-copy-conversation-name" class="${CLS_CTX_ITEM}"><span class="truncate">Conversation Name</span></div>` +
    `<div role="menuitem" id="base-ui-:r1ev:" tabindex="-1" data-testid="conversation-copy-conversation-id" class="${CLS_CTX_ITEM}"><span class="truncate">Conversation ID</span></div>` +
    `<div role="menuitem" id="base-ui-:r1f0:" tabindex="-1" data-testid="conversation-copy-project-name" class="${CLS_CTX_ITEM}"><span class="truncate">Project Name</span></div>`;

  const forkSubItems =
    `<div role="menuitem" id="base-ui-:r1f6:" tabindex="-1" data-testid="conversation-fork-fork-in-current-folder" class="${CLS_CTX_ITEM}"><span class="truncate">Fork in Current Folder</span></div>`;

  const splitSubItems =
    `<div role="menuitem" id="base-ui-:r1fc:" tabindex="-1" data-testid="conversation-split-split-right" class="${CLS_CTX_ITEM}"><span class="truncate">Split Right</span></div>` +
    `<div role="menuitem" id="base-ui-:r1fd:" tabindex="-1" data-testid="conversation-split-split-down" class="${CLS_CTX_ITEM}"><span class="truncate">Split Down</span></div>`;

  return (
    `<div data-side="bottom" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id=":rv:" role="menu" aria-orientation="vertical" data-testid="context-menu-popup" data-rootownerid=":rt:" class="${CLS_CTX_POPUP}" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    `<div role="menuitem" id="base-ui-:r1el:" tabindex="-1" data-testid="conversation-rename-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.pencil}</span><span class="truncate">Rename</span></div>` +
    `<div role="menuitem" id="base-ui-:r1em:" tabindex="-1" data-testid="conversation-pin-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.unpin}</span><span class="truncate">${pinLabel}</span></div>` +
    `<div role="menuitem" id="base-ui-:r1en:" tabindex="-1" data-testid="conversation-mark-read-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.mark_unread}</span><span class="truncate">${readLabel}</span></div>` +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>` +
    `<div role="menuitem" id="base-ui-:r1eo:" tabindex="-1" data-testid="conversation-open-in-new-tab-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.open_new_tab}</span><span class="truncate">Open in New Tab</span></div>` +
    `<div role="menuitem" id="base-ui-:r1es:" tabindex="-1" data-testid="conversation-copy-submenu" class="${CLS_CTX_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${copyOpen ? "true" : "false"}">` +
    `<div class="flex items-center gap-1.5 min-w-0"><span class="shrink-0 flex items-center">${SVG.copy}</span><span class="truncate">Copy</span></div>` +
    SVG.chevron_right_16 +
    `</div>` +
    renderSubmenuPopupShell(copyOpen, "context-menu-submenu-popup", ":r1eq:", copySubItems) +
    `<div role="menuitem" id="base-ui-:r1f4:" tabindex="-1" class="${CLS_CTX_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${forkOpen ? "true" : "false"}">` +
    `<div class="flex items-center gap-1.5 min-w-0"><span class="shrink-0 flex items-center">${SVG.fork}</span><span class="truncate">Fork</span></div>` +
    SVG.chevron_right_16 +
    `</div>` +
    renderSubmenuPopupShell(forkOpen, "context-menu-submenu-popup", ":r1f2:", forkSubItems) +
    `<div role="menuitem" id="base-ui-:r1fa:" tabindex="-1" data-testid="conversation-split-submenu" class="${CLS_CTX_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${splitOpen ? "true" : "false"}">` +
    `<div class="flex items-center gap-1.5 min-w-0"><span class="shrink-0 flex items-center">${SVG.split}</span><span class="truncate">Split</span></div>` +
    SVG.chevron_right_16 +
    `</div>` +
    renderSubmenuPopupShell(splitOpen, "context-menu-submenu-popup", ":r1f8:", splitSubItems) +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>` +
    `<div role="menuitem" id="base-ui-:r1fe:" tabindex="-1" data-testid="conversation-stop-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.stop}</span><span class="truncate">Stop</span></div>` +
    `<div role="menuitem" id="base-ui-:r1ff:" tabindex="-1" data-testid="conversation-archive-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.archive}</span><span class="truncate">Archive</span></div>` +
    `<div role="menuitem" id="base-ui-:r1fg:" tabindex="-1" data-testid="conversation-delete-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.trash}</span><span class="truncate">Delete</span></div>` +
    `</div>`
  );
}

/* 8b. Tab Context Menu (tabstrip_context_menu) */
export function renderTabContextMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  const pinLabel = st.pinned ? "Unpin" : "Pin";
  const foldersOpen = st.activeSubmenu === "folder_groups";

  const folderItems =
    `<div role="menuitem" tabindex="-1" data-testid="tab-new-folder-group" class="${CLS_CTX_ITEM}"><span class="truncate">New Folder Group</span></div>` +
    st.folderGroups
      .map(
        (name, idx) =>
          `<div role="menuitem" tabindex="-1" data-testid="tab-folder-group-${idx}" class="${CLS_CTX_ITEM}"><span class="truncate">${escapeHtml(name)}</span></div>`
      )
      .join("");

  const splitSection = st.splitActive
    ? `<div role="menuitem" tabindex="-1" data-testid="tab-unsplit-only-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.split}</span><span class="truncate">Unsplit to Only This Tab</span></div>` +
      `<div role="menuitem" tabindex="-1" data-testid="tab-unsplit-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.split}</span><span class="truncate">Unsplit</span></div>` +
      `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>`
    : "";

  return (
    `<div data-side="bottom" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id="tab-context-menu" role="menu" aria-orientation="vertical" data-testid="context-menu-popup" data-rootownerid=":rt:" class="${CLS_CTX_POPUP}" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    splitSection +
    `<div role="menuitem" tabindex="-1" data-testid="conversation-rename-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.pencil}</span><span class="truncate">Rename</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="conversation-pin-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.unpin}</span><span class="truncate">${pinLabel}</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="conversation-archive-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.archive}</span><span class="truncate">Archive</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="tab-open-split-pane-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.split}</span><span class="truncate">Open in Split Pane</span></div>` +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="tab-move-monitor-1-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.open_new_tab}</span><span class="truncate">Move to Monitor 1</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="tab-move-monitor-2-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.open_new_tab}</span><span class="truncate">Move to Monitor 2</span></div>` +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="tab-folder-groups-submenu" class="${CLS_CTX_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${foldersOpen ? "true" : "false"}">` +
    `<div class="flex items-center gap-1.5 min-w-0"><span class="shrink-0 flex items-center">${SVG.folder}</span><span class="truncate">Folder Groups</span></div>` +
    SVG.chevron_right_16 +
    `</div>` +
    renderSubmenuPopupShell(foldersOpen, "context-menu-submenu-popup", "tab-folder-groups-popup", folderItems) +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="conversation-delete-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.trash}</span><span class="truncate">Delete</span></div>` +
    `</div>`
  );
}

/* 8c. Project Context Menu */
export function renderProjectContextMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  const sortOpen = st.activeSubmenu === "sort";

  const sortSubItems =
    `<div role="menuitemradio" tabindex="-1" data-testid="group-header-sort-last_updated-item" ${st.sortMode === "last_updated" ? 'data-checked="" aria-checked="true"' : 'data-unchecked="" aria-checked="false"'} class="${CLS_CTX_ITEM} justify-between"><span class="truncate">Last Updated</span>${st.sortMode === "last_updated" ? SVG.check_14 : ""}</div>` +
    `<div role="menuitemradio" tabindex="-1" data-testid="group-header-sort-last_user_prompt-item" ${st.sortMode === "last_prompt" ? 'data-checked="" aria-checked="true"' : 'data-unchecked="" aria-checked="false"'} class="${CLS_CTX_ITEM} justify-between"><span class="truncate">Last Prompt</span>${st.sortMode === "last_prompt" ? SVG.check_14 : ""}</div>` +
    `<div role="menuitemradio" tabindex="-1" data-testid="group-header-sort-custom-item" ${st.sortMode === "manual" ? 'data-checked="" aria-checked="true"' : 'data-unchecked="" aria-checked="false"'} class="${CLS_CTX_ITEM} justify-between"><span class="truncate">Manual Order</span>${st.sortMode === "manual" ? SVG.check_14 : ""}</div>`;

  const headerHtml = st.targetLabel
    ? `<div role="presentation" class="${CLS_MENU_HEADER} truncate">${escapeHtml(st.targetLabel)}</div>`
    : "";

  return (
    `<div data-side="bottom" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id="project-context-menu" role="menu" aria-orientation="vertical" data-testid="context-menu-popup" data-rootownerid=":rt:" class="${CLS_CTX_POPUP}" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    headerHtml +
    `<div role="menuitem" tabindex="-1" data-testid="project-new-conversation-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.open_new_tab}</span><span class="truncate">New Conversation</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="project-folder-trust-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.shield_lock}</span><span class="truncate">Folder Trust Settings</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="project-sort-submenu" class="${CLS_CTX_SUBMENU_TRIGGER}" aria-haspopup="menu" aria-expanded="${sortOpen ? "true" : "false"}">` +
    `<div class="flex items-center gap-1.5 min-w-0"><span class="shrink-0 flex items-center">${SVG.folder}</span><span class="truncate">Sort By</span></div>` +
    SVG.chevron_right_16 +
    `</div>` +
    renderSubmenuPopupShell(sortOpen, "context-menu-submenu-popup", "project-sort-popup", sortSubItems) +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="project-remove-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.trash}</span><span class="truncate">Remove Project</span></div>` +
    `</div>`
  );
}

/* 8d. Assistant Message Context Menu (agent_message) */
export function renderAssistantContextMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  return (
    `<div data-side="bottom" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id="assistant-context-menu" role="menu" aria-orientation="vertical" data-testid="context-menu-popup" data-rootownerid=":rt:" class="${CLS_CTX_POPUP}" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    `<div role="menuitem" tabindex="-1" data-testid="assistant-copy-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.copy}</span><span class="truncate">Copy</span></div>` +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="assistant-fork-current-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.fork}</span><span class="truncate">Fork in Current Workspace</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="assistant-fork-shared-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.fork}</span><span class="truncate">Fork in Shared Workspace</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="assistant-fork-new-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.fork}</span><span class="truncate">Fork in New Workspace</span></div>` +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>` +
    `<div role="menuitemcheckbox" tabindex="-1" aria-checked="${st.feedbackGood ? "true" : "false"}" ${st.feedbackGood ? 'data-checked=""' : 'data-unchecked=""'} data-testid="assistant-feedback-good-menu-item" class="${CLS_CTX_ITEM} justify-between"><div class="flex items-center gap-1.5 min-w-0"><span class="shrink-0 flex items-center">${SVG.thumb_up}</span><span class="truncate">Good Response</span></div>${st.feedbackGood ? SVG.check_14 : ""}</div>` +
    `<div role="menuitemcheckbox" tabindex="-1" aria-checked="${st.feedbackBad ? "true" : "false"}" ${st.feedbackBad ? 'data-checked=""' : 'data-unchecked=""'} data-testid="assistant-feedback-bad-menu-item" class="${CLS_CTX_ITEM} justify-between"><div class="flex items-center gap-1.5 min-w-0"><span class="shrink-0 flex items-center">${SVG.thumb_down}</span><span class="truncate">Bad Response</span></div>${st.feedbackBad ? SVG.check_14 : ""}</div>` +
    `</div>`
  );
}

/* 8e. User Message Context Menu (user_message) */
export function renderUserContextMenuHtml(input) {
  const st = normalizeMenusState(input);
  if (!st.open) return "";
  return (
    `<div data-side="bottom" data-align="start" data-open="" tabindex="-1" data-base-ui-focusable="" id="user-context-menu" role="menu" aria-orientation="vertical" data-testid="context-menu-popup" data-rootownerid=":rt:" class="${CLS_CTX_POPUP}" style="${escapeHtml(posStyle(st.x, st.y))}">` +
    `<div role="menuitem" tabindex="-1" data-testid="user-message-copy-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.copy}</span><span class="truncate">Copy Message</span></div>` +
    `<div role="menuitem" tabindex="-1" data-testid="user-message-undo-menu-item" class="${CLS_CTX_ITEM}"><span class="shrink-0 flex items-center">${SVG.undo}</span><span class="truncate">Undo to Here</span></div>` +
    `<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="${CLS_CTX_SEP}"></div>` +
    `<div role="presentation" data-testid="user-message-timestamp" class="${CLS_MENU_HEADER}">${escapeHtml(st.timestampLabel)}</div>` +
    `</div>`
  );
}

/* Unified dispatcher */
export function renderMenuOverlayHtml(input) {
  const st = normalizeMenusState(input);
  switch (st.surface) {
    case "profile_dropdown":
      return renderProfileDropdownHtml(st);
    case "app_logo":
      return renderAppLogoMenuHtml(st);
    case "titlebar_more":
      return renderTitlebarMoreMenuHtml(st);
    case "model_picker":
      return renderModelPickerHtml(st);
    case "permissions":
      return renderPermissionsMenuHtml(st);
    case "add_context":
      return renderAddContextMenuHtml(st);
    case "slash_menu":
      return renderSlashMenuHtml(st);
    case "sort_by":
      return renderSortByDropdownHtml(st);
    case "ctx_tab":
      return renderTabContextMenuHtml(st);
    case "ctx_project":
      return renderProjectContextMenuHtml(st);
    case "ctx_conversation":
      return renderConversationContextMenuHtml(st);
    case "ctx_assistant":
      return renderAssistantContextMenuHtml(st);
    case "ctx_user":
      return renderUserContextMenuHtml(st);
    default:
      return "";
  }
}

/*
 * Compact binary ArrayBuffer/DataView state codec (zero JSON.parse/stringify).
 *
 * Wire layout (little-endian):
 *   0..3   uint32  magic (0x4353474D "CSGM")
 *   4      uint8   version (1)
 *   5      uint8   surfaceId (0..13)
 *   6..7   uint16  flags bitmask
 *   8..9   uint16  x
 *   10..11 uint16  y
 *   12..13 int16   highlightedIndex
 *   14     uint8   packedEnums: bits 0..1 permissionMode, 2..3 sortMode, 4..5 effortLevel, 6 slashTrigger
 *   15     uint8   reserved (0)
 *   Strings (each uint16 byteLen + UTF-8 bytes):
 *     activeSubmenu, targetId, targetLabel, userName, planLabel,
 *     tabPositionLabel, appVersion, slashQuery, timestampLabel
 *   Models: uint16 count, then per model:
 *     uint8 modelFlags, str(id), str(label), str(family), str(inlineSub)
 *   SlashItems: uint16 count, then per item:
 *     str(name), str(description)
 *   FolderGroups: uint16 count, then per group:
 *     str(name)
 */
export function encodeMenusState(input) {
  const st = normalizeMenusState(input);
  const surfaceId = SURFACE_NAME_TO_ID[st.surface] ?? 0;

  let flags = 0;
  if (st.open) flags |= FLAG_OPEN;
  if (st.authenticated) flags |= FLAG_AUTHENTICATED;
  if (st.pinned) flags |= FLAG_PINNED;
  if (st.unread) flags |= FLAG_UNREAD;
  if (st.running) flags |= FLAG_RUNNING;
  if (st.archived) flags |= FLAG_ARCHIVED;
  if (st.splitActive) flags |= FLAG_SPLIT_ACTIVE;
  if (st.feedbackGood) flags |= FLAG_FEEDBACK_GOOD;
  if (st.feedbackBad) flags |= FLAG_FEEDBACK_BAD;
  if (st.sshRemote) flags |= FLAG_SSH_REMOTE;
  if (st.driveLoggedIn) flags |= FLAG_DRIVE_LOGGED_IN;

  const permIdx = Math.max(0, PERMISSION_MODES.indexOf(st.permissionMode));
  const sortIdx = Math.max(0, SORT_MODES.indexOf(st.sortMode));
  const effortIdx = Math.max(0, EFFORT_LEVELS.indexOf(st.effortLevel));
  const triggerIdx = st.slashTrigger === "@" ? 1 : 0;
  const packedEnums =
    (permIdx & 0x03) |
    ((sortIdx & 0x03) << 2) |
    ((effortIdx & 0x03) << 4) |
    ((triggerIdx & 0x01) << 6);

  const encStr = (s) => TEXT_ENCODER.encode(String(s || ""));
  const fixedStrs = [
    encStr(st.activeSubmenu),
    encStr(st.targetId),
    encStr(st.targetLabel),
    encStr(st.userName),
    encStr(st.planLabel),
    encStr(st.tabPositionLabel),
    encStr(st.appVersion),
    encStr(st.slashQuery),
    encStr(st.timestampLabel),
  ];

  const encModels = st.models.map((m) => ({
    flags:
      (m.isNew ? MODEL_FLAG_NEW : 0) |
      (m.hasInfo ? MODEL_FLAG_INFO : 0) |
      (m.selected ? MODEL_FLAG_SELECTED : 0),
    id: encStr(m.id),
    label: encStr(m.label),
    family: encStr(m.family),
    inlineSub: encStr(m.inlineSub),
  }));

  const encSlash = st.slashItems.map((it) => ({
    name: encStr(it.name),
    description: encStr(it.description),
  }));

  const encFolders = st.folderGroups.map((g) => encStr(g));

  let totalBytes = 16;
  for (const b of fixedStrs) totalBytes += 2 + b.byteLength;
  totalBytes += 2;
  for (const m of encModels) {
    totalBytes += 1 + 2 + m.id.byteLength + 2 + m.label.byteLength + 2 + m.family.byteLength + 2 + m.inlineSub.byteLength;
  }
  totalBytes += 2;
  for (const it of encSlash) {
    totalBytes += 2 + it.name.byteLength + 2 + it.description.byteLength;
  }
  totalBytes += 2;
  for (const g of encFolders) {
    totalBytes += 2 + g.byteLength;
  }

  const buf = new ArrayBuffer(totalBytes);
  const view = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let off = 0;

  view.setUint32(off, MENUS_STATE_MAGIC, true); off += 4;
  view.setUint8(off, MENUS_STATE_VERSION); off += 1;
  view.setUint8(off, surfaceId); off += 1;
  view.setUint16(off, flags, true); off += 2;
  view.setUint16(off, st.x, true); off += 2;
  view.setUint16(off, st.y, true); off += 2;
  view.setInt16(off, st.highlightedIndex, true); off += 2;
  view.setUint8(off, packedEnums); off += 1;
  view.setUint8(off, 0); off += 1;

  const writeBytes = (b) => {
    if (b.byteLength > 0xffff) {
      throw new RangeError(`String exceeds 65535 UTF-8 bytes (${b.byteLength})`);
    }
    view.setUint16(off, b.byteLength, true);
    off += 2;
    u8.set(b, off);
    off += b.byteLength;
  };

  for (const b of fixedStrs) writeBytes(b);

  view.setUint16(off, encModels.length, true); off += 2;
  for (const m of encModels) {
    view.setUint8(off, m.flags); off += 1;
    writeBytes(m.id);
    writeBytes(m.label);
    writeBytes(m.family);
    writeBytes(m.inlineSub);
  }

  view.setUint16(off, encSlash.length, true); off += 2;
  for (const it of encSlash) {
    writeBytes(it.name);
    writeBytes(it.description);
  }

  view.setUint16(off, encFolders.length, true); off += 2;
  for (const g of encFolders) {
    writeBytes(g);
  }

  return buf;
}

export function decodeMenusState(input) {
  let buf;
  let byteOffset = 0;
  let byteLength = 0;
  if (input instanceof ArrayBuffer) {
    buf = input;
    byteLength = input.byteLength;
  } else if (ArrayBuffer.isView(input)) {
    buf = input.buffer;
    byteOffset = input.byteOffset;
    byteLength = input.byteLength;
  } else {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }

  if (byteLength < 16) {
    throw new RangeError(`Truncated menus state buffer (${byteLength} bytes)`);
  }

  const view = new DataView(buf, byteOffset, byteLength);
  const u8 = new Uint8Array(buf, byteOffset, byteLength);
  let off = 0;

  const magic = view.getUint32(off, true); off += 4;
  if (magic !== MENUS_STATE_MAGIC) {
    throw new Error(`Invalid menus state magic: 0x${magic.toString(16)}`);
  }
  const version = view.getUint8(off); off += 1;
  if (version !== MENUS_STATE_VERSION) {
    throw new Error(`Unsupported menus state version: ${version}`);
  }

  const surfaceId = view.getUint8(off); off += 1;
  const flags = view.getUint16(off, true); off += 2;
  const x = view.getUint16(off, true); off += 2;
  const y = view.getUint16(off, true); off += 2;
  const highlightedIndex = view.getInt16(off, true); off += 2;
  const packedEnums = view.getUint8(off); off += 1;
  off += 1; /* reserved */

  const readStr = () => {
    if (off + 2 > byteLength) throw new RangeError("Truncated string length");
    const len = view.getUint16(off, true);
    off += 2;
    if (off + len > byteLength) throw new RangeError("Truncated string payload");
    const out = TEXT_DECODER.decode(u8.subarray(off, off + len));
    off += len;
    return out;
  };

  const activeSubmenu = readStr();
  const targetId = readStr();
  const targetLabel = readStr();
  const userName = readStr();
  const planLabel = readStr();
  const tabPositionLabel = readStr();
  const appVersion = readStr();
  const slashQuery = readStr();
  const timestampLabel = readStr();

  if (off + 2 > byteLength) throw new RangeError("Truncated model count");
  const modelCount = view.getUint16(off, true); off += 2;
  const models = new Array(modelCount);
  for (let i = 0; i < modelCount; i++) {
    if (off + 1 > byteLength) throw new RangeError("Truncated model flags");
    const mFlags = view.getUint8(off); off += 1;
    models[i] = {
      id: readStr(),
      label: readStr(),
      family: normalizeFamily(readStr()),
      inlineSub: readStr(),
      isNew: Boolean(mFlags & MODEL_FLAG_NEW),
      hasInfo: Boolean(mFlags & MODEL_FLAG_INFO),
      selected: Boolean(mFlags & MODEL_FLAG_SELECTED),
    };
  }

  if (off + 2 > byteLength) throw new RangeError("Truncated slash item count");
  const slashCount = view.getUint16(off, true); off += 2;
  const slashItems = new Array(slashCount);
  for (let i = 0; i < slashCount; i++) {
    slashItems[i] = {
      name: readStr(),
      description: readStr(),
    };
  }

  if (off + 2 > byteLength) throw new RangeError("Truncated folder group count");
  const folderCount = view.getUint16(off, true); off += 2;
  const folderGroups = new Array(folderCount);
  for (let i = 0; i < folderCount; i++) {
    folderGroups[i] = readStr();
  }

  return {
    surface: normalizeSurface(surfaceId),
    open: Boolean(flags & FLAG_OPEN),
    authenticated: Boolean(flags & FLAG_AUTHENTICATED),
    x,
    y,
    highlightedIndex,
    activeSubmenu,
    targetId,
    targetLabel,
    userName,
    planLabel,
    tabPositionLabel,
    appVersion,
    permissionMode: PERMISSION_MODES[packedEnums & 0x03] || "turbo",
    sortMode: SORT_MODES[(packedEnums >> 2) & 0x03] || "manual",
    effortLevel: EFFORT_LEVELS[(packedEnums >> 4) & 0x03] || "Medium",
    slashTrigger: SLASH_TRIGGERS[(packedEnums >> 6) & 0x01] || "/",
    slashQuery,
    timestampLabel,
    pinned: Boolean(flags & FLAG_PINNED),
    unread: Boolean(flags & FLAG_UNREAD),
    running: Boolean(flags & FLAG_RUNNING),
    archived: Boolean(flags & FLAG_ARCHIVED),
    splitActive: Boolean(flags & FLAG_SPLIT_ACTIVE),
    feedbackGood: Boolean(flags & FLAG_FEEDBACK_GOOD),
    feedbackBad: Boolean(flags & FLAG_FEEDBACK_BAD),
    sshRemote: Boolean(flags & FLAG_SSH_REMOTE),
    driveLoggedIn: Boolean(flags & FLAG_DRIVE_LOGGED_IN),
    models,
    slashItems,
    folderGroups,
  };
}
