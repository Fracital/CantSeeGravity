/*
 * Drop-in application-level menu, tray menu, logo chevron menu, and top-level
 * title menu bar helper. Mirrors src/uikit/ports/ctx-app/csg_uikit_ctx_app.c 1:1.
 *
 * Reference sources:
 * - parity/reverse/asar/dist/menu.js
 * - parity/reverse/asar/dist/tray.js
 * - parity/reverse/asar/dist/main.js
 * - parity/reverse/asar/dist/updater.js
 * - parity/reverse/asar/dist/debugConsole.js
 * - parity/reverse/asar/dist/hubZoom.js
 * - parity/reverse/asar/dist/customPatches.js
 * - parity/reverse/asar/dist/computer/desktopTrayController.js
 * - parity/reverse/bundles/main.js (EIe logo chevron menu, Che title menu bar)
 * - parity/dom/menus/diffs/13_header_more_menu.json
 */

export const CTX_APP_ABI_VERSION = 1;
export const CTX_APP_SURFACE_ID = 12;
export const CTX_APP_EVENT_MIN = 2300;
export const CTX_APP_EVENT_MAX = 2399;
export const CTX_APP_Z_INDEX = 2147482000;

export const CTX_APP_CLS_OVERLAY =
  "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border " +
  "shadow-md outline-none no-focus-ring min-w-[160px] flex flex-col p-1 gap-px";

export const CTX_APP_CLS_ITEM =
  "agy-overlay-item group w-full pr-2 pl-2 text-left text-compact cursor-pointer " +
  "outline-none flex items-center rounded-md py-1 gap-1.5 text-secondary-foreground";

export const CTX_APP_CLS_SEP = "h-px my-1 bg-border";
export const CTX_APP_CLS_HDR = "px-2 py-1 text-xs text-muted-foreground select-none";

export const CTX_APP_TOKENS = Object.freeze([
  Object.freeze({ cssVar: "--background", value: "#070708" }),
  Object.freeze({ cssVar: "--foreground", value: "#FFFFFF" }),
  Object.freeze({ cssVar: "--secondary-foreground", value: "#BCBDC6" }),
  Object.freeze({ cssVar: "--muted-foreground", value: "#87888F" }),
  Object.freeze({ cssVar: "--card", value: "#131317" }),
  Object.freeze({ cssVar: "--card-border", value: "rgb(255 255 255 / 0.08)" }),
  Object.freeze({ cssVar: "--border", value: "rgb(255 255 255 / 0.06)" }),
  Object.freeze({ cssVar: "--glass-border", value: "rgb(255 255 255 / 0.085)" }),
  Object.freeze({ cssVar: "--muted", value: "rgb(255 255 255 / 0.042)" }),
  Object.freeze({ cssVar: "--sidebar-muted", value: "rgb(255 255 255 / 0.048)" }),
  Object.freeze({ cssVar: "--focus-ring-color", value: "rgb(0 0 0 / 0.10)" }),
  Object.freeze({ cssVar: "--focus-ring-offset-color", value: "rgb(0 0 0 / 0.20)" }),
  Object.freeze({ cssVar: "--font-sans", value: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif' }),
  Object.freeze({ cssVar: "--font-weight-normal", value: "400" }),
  Object.freeze({ cssVar: "--font-weight-medium", value: "500" }),
  Object.freeze({ cssVar: "--font-weight-semibold", value: "600" }),
  Object.freeze({ cssVar: "--nux-overlay-inset", value: "5px" }),
  Object.freeze({ cssVar: "--nux-radius-md", value: "12px" })
]);

export const CTX_APP_ICONS = Object.freeze({
  brand: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 0 180 180\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M144.248 149.062C151.748 154.688 162.998 150.938 152.685 140.625C121.748 110.625 128.31 28.125 89.8727 28.125C51.4352 28.125 57.9977 110.625 27.0602 140.625C15.8102 151.875 27.9977 154.688 35.4977 149.062C64.5602 129.375 62.6852 94.6875 89.8727 94.6875C117.06 94.6875 115.185 129.375 144.248 149.062Z\"></path></svg>",
  folder: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z\"></path></svg>",
  folder_plus: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M4 18V6V10.3672V10V18ZM4.30775 19.5C3.80258 19.5 3.375 19.325 3.025 18.975C2.675 18.625 2.5 18.1974 2.5 17.6922V6.30775C2.5 5.80258 2.675 5.375 3.025 5.025C3.375 4.675 3.80258 4.5 4.30775 4.5H9.05C9.291 4.5 9.52275 4.54683 9.74525 4.6405C9.96758 4.734 10.1608 4.86283 10.325 5.027L11.798 6.5H19.6923C20.1974 6.5 20.625 6.675 20.975 7.025C21.325 7.375 21.5 7.80258 21.5 8.30775V10.3172C21.5 10.5301 21.4282 10.7083 21.2845 10.852C21.141 10.9955 20.9628 11.0672 20.75 11.0672C20.5372 11.0672 20.359 10.9955 20.2155 10.852C20.0718 10.7083 20 10.5301 20 10.3172V8.30775C20 8.21792 19.9712 8.14417 19.9135 8.0865C19.8558 8.02883 19.7821 8 19.6923 8H11.1845L9.1845 6H4.30775C4.21792 6 4.14417 6.02883 4.0865 6.0865C4.02883 6.14417 4 6.21792 4 6.30775V17.6922C4 17.7821 4.02883 17.8558 4.0865 17.9135C4.14417 17.9712 4.21792 18 4.30775 18H11.3942C11.6071 18 11.7853 18.0718 11.9288 18.2155C12.0724 18.359 12.1442 18.5372 12.1442 18.75C12.1442 18.9628 12.0724 19.141 11.9288 19.2845C11.7853 19.4282 11.6071 19.5 11.3942 19.5H4.30775Z\"></path><path d=\"M17.5 20V17.75H15.25C15.0372 17.75 14.859 17.6782 14.7155 17.5345C14.5718 17.391 14.5 17.2128 14.5 17C14.5 16.7872 14.5718 16.609 14.7155 16.4655C14.859 16.3218 15.0372 16.25 15.25 16.25H17.5V14C17.5 13.7872 17.5718 13.609 17.7155 13.4655C17.859 13.3218 18.0372 13.25 18.25 13.25C18.4628 13.25 18.641 13.3218 18.7845 13.4655C18.9282 13.609 19 13.7872 19 14V16.25H21.25C21.4628 16.25 21.641 16.3218 21.7845 16.4655C21.9282 16.609 22 16.7872 22 17C22 17.2128 21.9282 17.391 21.7845 17.5345C21.641 17.6782 21.4628 17.75 21.25 17.75H19V20C19 20.2128 18.9282 20.391 18.7845 20.5345C18.641 20.6782 18.4628 20.75 18.25 20.75C18.0372 20.75 17.859 20.6782 17.7155 20.5345C17.5718 20.391 17.5 20.2128 17.5 20Z\"></path></svg>",
  plus: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z\"></path></svg>",
  slash_square: "<svg width=\"14\" height=\"14\" viewBox=\"0 0 96 96\" fill=\"none\" xmlns=\"http://www.w3.org/2000/svg\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M34.8076 65.435L65.4348 34.8076C66.0368 34.2056 66.3375 33.4985 66.3371 32.6863C66.3375 31.8741 66.0368 31.167 65.4348 30.565C64.8328 29.963 64.1257 29.6622 63.3135 29.6627C62.5012 29.6622 61.7941 29.963 61.1921 30.565L30.565 61.1924C29.963 61.7944 29.6622 62.5015 29.6627 63.3137C29.6622 64.1259 29.963 64.833 30.565 65.435C31.167 66.037 31.8741 66.3378 32.6863 66.3373C33.4985 66.3378 34.2056 66.037 34.8076 65.435ZM21.2308 82C19.2101 82 17.4998 81.3 16.0998 79.9C14.6998 78.5 13.9998 76.7897 13.9998 74.769V21.231C13.9998 19.2103 14.6998 17.5 16.0998 16.1C17.4998 14.7 19.2101 14 21.2308 14H74.7688C76.7894 14 78.4997 14.7 79.8997 16.1C81.2997 17.5 81.9997 19.2103 81.9997 21.231V74.769C81.9997 76.7897 81.2997 78.5 79.8997 79.9C78.4997 81.3 76.7894 82 74.7688 82H21.2308ZM21.2308 76H74.7688C75.0768 76 75.3588 75.8717 75.6148 75.615C75.8714 75.359 75.9998 75.077 75.9998 74.769V21.231C75.9998 20.923 75.8714 20.641 75.6148 20.385C75.3588 20.1283 75.0768 20 74.7688 20H21.2308C20.9228 20 20.6408 20.1283 20.3848 20.385C20.1281 20.641 19.9998 20.923 19.9998 21.231V74.769C19.9998 75.077 20.1281 75.359 20.3848 75.615C20.6408 75.8717 20.9228 76 21.2308 76Z\" fill=\"currentColor\"></path></svg>",
  zoom_in: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M781.69-136.92L530.46-388.16q-30,24.77-69,38.77t-80.69,14q-102.55,0-173.58-71.01T136.16-579.94t71.01-173.6t173.54-71.08t173.6,71.03T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L823.84-179.08l-42.15,42.15ZM380.77-395.38q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Zm-30-76.92V-550H273.08v-60h77.69v-77.69h60V-610h77.69v60H410.77v77.69h-60Z\"></path></svg>",
  zoom_out: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M781.69-136.92L530.46-388.16q-30,24.77-69,38.77t-80.69,14q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L823.84-179.08l-42.15,42.15ZM380.77-395.38q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65ZM285.39-550v-60H476.15v60H285.39Z\"></path></svg>",
  zoom_reset: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M140-140V-360h60v117.85l134-134L376.15-334l-134,134H360v60H140Zm460,0v-60H717.85l-134-134L626-376.15l134,134V-360h60v220H600ZM334-583.85l-134-134V-600H140V-820H360v60H242.15l134,134L334-583.85Zm292,0L583.85-626l134-134H600v-60H820v220H760V-717.85l-134,134Z\"></path></svg>",
  refresh: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"\"><path d=\"M481.54-180q-125.62,0-212.81-87.17T181.54-479.94t87.19-212.83T481.54-780q70.15,0 132.77,31.19t104.15,88.04V-780h60v244.61H533.85v-60h158q-31.62-57.92-87.69-91.27T481.54-720q-100,0-170,70t-70,170t70,170t170,70q77,0 139-44t87-116h63.23Q743.54-302.08 663.5-241.04T481.54-180Z\"></path></svg>",
  info: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M450-290h60V-520H450v230Zm52.92-307.75q9.38-9.29 9.38-23.02t-9.29-23.02T480-653.07t-23.02,9.29t-9.29,23.02t9.38,23.02T480-588.46t22.92-9.29ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z\"></path></svg>",
  window_new: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H464.61v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-464.61h60v252.31Q820-182 799-161t-51.31,21H212.31ZM388.77-346.62l-42.15-42.15L717.85-760H560v-60H820v260H760V-717.85L388.77-346.62Z\"></path></svg>",
  window_focus: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M172.31-103.85q-30.31,0-51.31-21t-21-51.31V-511.54q0-30.31 21-51.31t51.31-21H260v-200q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v335.38q0,30.31-21,51.31t-51.31,21H700v200q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H627.69q4.62,0 8.46-3.85t3.85-8.46V-443.85H160v267.69q0,4.62 3.85,8.46t8.46,3.85ZM700-436.15h87.69q4.62,0 8.46-3.85t3.85-8.46V-716.15H320v132.31H627.69q30.31,0 51.31,21t21,51.31v75.38Z\"></path></svg>",
  terminal: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-640H160v387.69q0,4.62 3.85,8.46t8.46,3.85ZM300-294.23L258.23-336l103-104l-104-104L300-585.77L445.77-440L300-294.23ZM490-290v-60H710v60H490Z\"></path></svg>",
  home: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M240-200H373.85V-437.69H586.15V-200H720V-560L480-740.77L240-560v360Zm-60,60V-590L480-815.77L780-590v450H526.15V-377.69H433.85V-140H180ZM480-470.38Z\"></path></svg>",
  close: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z\"></path></svg>",
  power: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H480.38v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H480.38v60H212.31ZM649.23-309.23l-41.54-43.38L705.08-450H363.85v-60H705.08l-97.38-97.38l41.54-43.38L820-480L649.23-309.23Z\"></path></svg>",
  undo: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M288.08-220v-60H575.15q62.62,0 107.77-41.35t45.15-102.12T682.92-525.39T575.15-566.54H294.31L405.61-455.23l-42.15,42.15L180-596.54L363.46-780l42.15,42.15L294.31-626.54H575.15q87.77,0 150.34,58.58t62.58,144.5T725.5-278.77T575.15-220H288.08Z\"></path></svg>",
  redo: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5 -scale-x-100\"><path d=\"M288.08-220v-60H575.15q62.62,0 107.77-41.35t45.15-102.12T682.92-525.39T575.15-566.54H294.31L405.61-455.23l-42.15,42.15L180-596.54L363.46-780l42.15,42.15L294.31-626.54H575.15q87.77,0 150.34,58.58t62.58,144.5T725.5-278.77T575.15-220H288.08Z\"></path></svg>",
  cut: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z\"></path></svg>",
  copy: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z\"></path></svg>",
  paste: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M747.69-220H332.31Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21ZM580-660V-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-660H580ZM172.31-60Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-840v180V-840v180v367.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85Z\"></path></svg>",
  trash: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z\"></path></svg>",
  select_all: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M172.31-240H787.69q4.62,0 8.46-3.85t3.85-8.46V-560H520V-720H172.31q-4.62,0-8.46,3.85T160-707.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm0,60Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31ZM160-240q0,0 0-3.85t0-8.46V-707.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z\"></path></svg>",
  code: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M320-253.85L93.85-480L320-706.15l42.77,42.77l-184,184L362.15-296L320-253.85Zm320,0l-42.77-42.77l184-184L597.85-664L640-706.15L866.15-480L640-253.85Z\"></path></svg>",
  minimize: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M250-450q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H250Z\"></path></svg>",
  maximize: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M140-140V-440h60v198.23L718.23-760H520v-60H820v300H760V-718.23L241.77-200H440v60H140Z\"></path></svg>",
  globe: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\" stroke-width=\"1.5\"><path d=\"M375.46-372.46Q418.62-329.31 480-329.31t104.54-43.15T627.69-477T584.54-581.54T480-624.69T375.46-581.54T332.31-477t43.15,104.54ZM480-255.46q11.85,0 23.08-1.19t22.08-3.81L438.46-110.77Q299-126.62 204.89-230.08t-94.11-246.8q0-38.84 7.42-75.37t22.27-69.82l147.62,255.8q28.6,49.87 79.35,80.34T480-255.46Zm0.09-443.07q-73.82,0-131.04,42.92T269.69-546.23L183-695.92q50.77-68.61 127.78-109.46t169.23-40.85q91.3,0 167.76,40.23T775.38-698.54H480.09Zm337.83,73.85q15.46,33.92 23.38,71.04t7.92,76.78q0,142.99-93.61,246.31T524.15-110.77L671.97-366.3q13.86-23.98 21.71-52.12T701.54-477q0-43.33-15.15-80.66t-41.85-67.03H817.92Z\"></path></svg>",
  stop: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"shrink-0 text-secondary-foreground w-3.5 h-3.5\"><path d=\"M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z\"></path></svg>",
  plugins: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"16\" height=\"16\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\" class=\"text-secondary-foreground shrink-0\"><path d=\"M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z\"></path></svg>",
  chevron_right: "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"14\" height=\"14\" viewBox=\"0 -960 960 960\" fill=\"currentColor\" aria-hidden=\"true\"><path d=\"M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z\"></path></svg>"
});

export const CTX_APP_MENUS = Object.freeze([
  Object.freeze({
    id: "app_logo_menu",
    title: "Application Menu",
    role: "menu",
    anchorDomId: "app-logo-menu-trigger",
    panelDomId: "app-logo-menu",
    refSource: "parity/reverse/bundles/main.js:23555",
    rootNodeId: 5001,
    triggerEventId: 2300,
    triggerRect: Object.freeze({ x: 8, y: 42, w: 44, h: 28 }),
    panelRect: Object.freeze({ x: 8, y: 70, w: 192, h: 122 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "logo_file", label: "File", accelerator: "", iconId: "folder", role: "menuitem", submenuId: "app_logo_file_submenu", channel: "menu:open-submenu", payload: "app_logo_file_submenu", refSource: "parity/reverse/bundles/main.js:23557", nodeId: 5002, eventId: 2301, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 12, y: 74, w: 180, h: 27 }) }),
      Object.freeze({ id: "logo_zoom", label: "Zoom", accelerator: "", iconId: "zoom_in", role: "menuitem", submenuId: "app_logo_zoom_submenu", channel: "menu:open-submenu", payload: "app_logo_zoom_submenu", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5003, eventId: 2302, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 12, y: 102, w: 180, h: 27 }) }),
      Object.freeze({ id: "logo_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5004, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 12, y: 132, w: 180, h: 1 }) }),
      Object.freeze({ id: "logo_version", label: "Version 1.24.0", accelerator: "", iconId: "info", role: "presentation", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5005, eventId: 0, kind: "header", dispatchKind: "none", disabled: true, rect: Object.freeze({ x: 12, y: 136, w: 180, h: 22 }) }),
      Object.freeze({ id: "logo_check_updates", label: "Check for Updates", accelerator: "", iconId: "refresh", role: "menuitem", submenuId: "", channel: "updater:check-for-updates", payload: "manual=true", refSource: "parity/reverse/bundles/main.js:23560", nodeId: 5006, eventId: 2303, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 12, y: 159, w: 180, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_logo_file_submenu",
    title: "File",
    role: "menu",
    anchorDomId: "app-logo-menu-file-trigger",
    panelDomId: "app-logo-menu-file-submenu",
    refSource: "parity/reverse/bundles/main.js:23557",
    rootNodeId: 5007,
    triggerEventId: 2301,
    triggerRect: Object.freeze({ x: 12, y: 74, w: 180, h: 27 }),
    panelRect: Object.freeze({ x: 192, y: 70, w: 248, h: 92 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "logo_file_new_convo", label: "New Conversation", accelerator: "CmdOrCtrl+N", iconId: "plus", role: "menuitem", submenuId: "", channel: "command:openNewConversation", payload: "", refSource: "parity/reverse/bundles/main.js:23557", nodeId: 5008, eventId: 2304, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 196, y: 74, w: 240, h: 27 }) }),
      Object.freeze({ id: "logo_file_create_project", label: "Create Project", accelerator: "", iconId: "folder_plus", role: "menuitem", submenuId: "", channel: "dialog:open-workspace", payload: "create=true", refSource: "parity/reverse/bundles/main.js:23558", nodeId: 5009, eventId: 2305, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 196, y: 102, w: 240, h: 27 }) }),
      Object.freeze({ id: "logo_file_cmd_palette", label: "Open Command Palette", accelerator: "CmdOrCtrl+Shift+P", iconId: "slash_square", role: "menuitem", submenuId: "", channel: "command:openCommandPaletteWithPrefix", payload: "", refSource: "parity/reverse/bundles/main.js:23558", nodeId: 5010, eventId: 2306, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 196, y: 130, w: 240, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_logo_zoom_submenu",
    title: "Zoom",
    role: "menu",
    anchorDomId: "app-logo-menu-zoom-trigger",
    panelDomId: "app-logo-menu-zoom-submenu",
    refSource: "parity/reverse/bundles/main.js:23559",
    rootNodeId: 5011,
    triggerEventId: 2302,
    triggerRect: Object.freeze({ x: 12, y: 102, w: 180, h: 27 }),
    panelRect: Object.freeze({ x: 192, y: 98, w: 188, h: 92 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "logo_zoom_in", label: "Zoom In", accelerator: "CmdOrCtrl+Plus", iconId: "zoom_in", role: "menuitem", submenuId: "", channel: "window:zoom-in", payload: "step=0.5", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5012, eventId: 2307, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 196, y: 102, w: 180, h: 27 }) }),
      Object.freeze({ id: "logo_zoom_out", label: "Zoom Out", accelerator: "CmdOrCtrl+-", iconId: "zoom_out", role: "menuitem", submenuId: "", channel: "window:zoom-out", payload: "step=-0.5", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5013, eventId: 2308, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 196, y: 130, w: 180, h: 27 }) }),
      Object.freeze({ id: "logo_zoom_reset", label: "Reset Zoom", accelerator: "CmdOrCtrl+0", iconId: "zoom_reset", role: "menuitem", submenuId: "", channel: "window:reset-zoom", payload: "level=0", refSource: "parity/reverse/bundles/main.js:23559", nodeId: 5014, eventId: 2309, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 196, y: 158, w: 180, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "title_menu_bar",
    title: "Title Menu Bar",
    role: "menubar",
    anchorDomId: "title-menu-bar",
    panelDomId: "title-menu-bar",
    refSource: "parity/reverse/bundles/main.js:21165",
    rootNodeId: 5015,
    triggerEventId: 2360,
    triggerRect: Object.freeze({ x: 0, y: 0, w: 300, h: 36 }),
    panelRect: Object.freeze({ x: 0, y: 0, w: 300, h: 36 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "tmb_app", label: "Antigravity", accelerator: "", iconId: "brand", role: "menuitem", submenuId: "app_menu_antigravity", channel: "menu:open-submenu", payload: "app_menu_antigravity", refSource: "parity/reverse/bundles/main.js:21170", nodeId: 5016, eventId: 2310, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 11, y: 4, w: 84, h: 28 }) }),
      Object.freeze({ id: "tmb_workspace", label: "Workspace", accelerator: "", iconId: "folder", role: "menuitem", submenuId: "app_menu_workspace", channel: "menu:open-submenu", payload: "app_menu_workspace", refSource: "parity/reverse/bundles/main.js:21170", nodeId: 5017, eventId: 2311, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 97, y: 4, w: 78, h: 28 }) }),
      Object.freeze({ id: "tmb_view", label: "View", accelerator: "", iconId: "zoom_in", role: "menuitem", submenuId: "app_menu_view", channel: "menu:open-submenu", payload: "app_menu_view", refSource: "parity/reverse/bundles/main.js:21170", nodeId: 5018, eventId: 2312, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 177, y: 4, w: 48, h: 28 }) }),
      Object.freeze({ id: "tmb_window", label: "Window", accelerator: "", iconId: "window_new", role: "menuitem", submenuId: "app_menu_window_help", channel: "menu:open-submenu", payload: "app_menu_window_help", refSource: "parity/reverse/bundles/main.js:21170", nodeId: 5019, eventId: 2313, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 227, y: 4, w: 64, h: 28 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_antigravity",
    title: "Antigravity",
    role: "menu",
    anchorDomId: "tmb-app-trigger",
    panelDomId: "app-menu-antigravity",
    refSource: "parity/reverse/bundles/main.js:21167",
    rootNodeId: 5020,
    triggerEventId: 2310,
    triggerRect: Object.freeze({ x: 11, y: 4, w: 84, h: 28 }),
    panelRect: Object.freeze({ x: 11, y: 32, w: 208, h: 150 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "ag_version", label: "Version 1.24.0", accelerator: "", iconId: "info", role: "presentation", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/bundles/main.js:21167", nodeId: 5021, eventId: 0, kind: "header", dispatchKind: "none", disabled: true, rect: Object.freeze({ x: 11, y: 36, w: 200, h: 22 }) }),
      Object.freeze({ id: "ag_check_updates", label: "Check for Updates", accelerator: "", iconId: "refresh", role: "menuitem", submenuId: "", channel: "updater:check-for-updates", payload: "manual=true", refSource: "parity/reverse/asar/dist/menu.js:278", nodeId: 5022, eventId: 2314, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 59, w: 200, h: 27 }) }),
      Object.freeze({ id: "ag_restart_update", label: "Restart to Update", accelerator: "", iconId: "refresh", role: "menuitem", submenuId: "", channel: "updater:quit-and-install", payload: "", refSource: "parity/reverse/asar/dist/updater.js:61", nodeId: 5023, eventId: 2315, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 87, w: 200, h: 27 }) }),
      Object.freeze({ id: "ag_relaunch", label: "Relaunch", accelerator: "", iconId: "refresh", role: "menuitem", submenuId: "", channel: "app:relaunch", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:631", nodeId: 5024, eventId: 2316, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 115, w: 200, h: 27 }) }),
      Object.freeze({ id: "ag_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:285", nodeId: 5025, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 11, y: 145, w: 200, h: 1 }) }),
      Object.freeze({ id: "ag_quit", label: "Quit Antigravity", accelerator: "CmdOrCtrl+Q", iconId: "power", role: "menuitem", submenuId: "", channel: "app:quit", payload: "", refSource: "parity/reverse/asar/dist/keybindings.js:18", nodeId: 5026, eventId: 2317, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 149, w: 200, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_workspace",
    title: "Workspace",
    role: "menu",
    anchorDomId: "tmb-workspace-trigger",
    panelDomId: "app-menu-workspace",
    refSource: "parity/reverse/bundles/main.js:21168",
    rootNodeId: 5027,
    triggerEventId: 2311,
    triggerRect: Object.freeze({ x: 97, y: 4, w: 78, h: 28 }),
    panelRect: Object.freeze({ x: 97, y: 32, w: 248, h: 150 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "ws_new_convo", label: "New Conversation", accelerator: "CmdOrCtrl+N", iconId: "plus", role: "menuitem", submenuId: "", channel: "command:openNewConversation", payload: "", refSource: "parity/reverse/bundles/main.js:21168", nodeId: 5028, eventId: 2318, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 97, y: 36, w: 240, h: 27 }) }),
      Object.freeze({ id: "ws_create_project", label: "Create Project", accelerator: "", iconId: "folder_plus", role: "menuitem", submenuId: "", channel: "dialog:open-workspace", payload: "create=true", refSource: "parity/reverse/bundles/main.js:21168", nodeId: 5029, eventId: 2319, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 97, y: 64, w: 240, h: 27 }) }),
      Object.freeze({ id: "ws_stop_ssh", label: "Stop SSH Server...", accelerator: "", iconId: "stop", role: "menuitem", submenuId: "", channel: "command:sshRemote.stopServer", payload: "", refSource: "parity/reverse/bundles/main.js:21168", nodeId: 5030, eventId: 2320, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 97, y: 92, w: 240, h: 27 }) }),
      Object.freeze({ id: "ws_switch_local", label: "Switch to This Computer", accelerator: "", iconId: "home", role: "menuitem", submenuId: "", channel: "command:sshRemote.switchToThisComputer", payload: "", refSource: "parity/reverse/bundles/main.js:21169", nodeId: 5031, eventId: 2321, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 97, y: 120, w: 240, h: 27 }) }),
      Object.freeze({ id: "ws_cmd_palette", label: "Command Palette", accelerator: "CmdOrCtrl+Shift+P", iconId: "slash_square", role: "menuitem", submenuId: "", channel: "command:openCommandPaletteWithPrefix", payload: "", refSource: "parity/reverse/bundles/main.js:21169", nodeId: 5032, eventId: 2322, kind: "action", dispatchKind: "route", rect: Object.freeze({ x: 97, y: 148, w: 240, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_file",
    title: "File",
    role: "menu",
    anchorDomId: "app-menu-file-trigger",
    panelDomId: "app-menu-file",
    refSource: "parity/reverse/asar/dist/menu.js:256",
    rootNodeId: 5033,
    triggerEventId: 2361,
    triggerRect: Object.freeze({ x: 11, y: 4, w: 50, h: 28 }),
    panelRect: Object.freeze({ x: 11, y: 32, w: 228, h: 156 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "file_new_window", label: "New Window", accelerator: "CmdOrCtrl+Shift+N", iconId: "window_new", role: "menuitem", submenuId: "", channel: "window:new", payload: "cascade=true", refSource: "parity/reverse/asar/dist/menu.js:261", nodeId: 5034, eventId: 2323, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 36, w: 220, h: 27 }) }),
      Object.freeze({ id: "file_connect_wsl", label: "Connect to WSL", accelerator: "", iconId: "terminal", role: "menuitem", submenuId: "app_menu_wsl_submenu", channel: "menu:open-submenu", payload: "app_menu_wsl_submenu", refSource: "parity/reverse/asar/dist/menu.js:338", nodeId: 5035, eventId: 2324, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 11, y: 64, w: 220, h: 27 }) }),
      Object.freeze({ id: "file_reopen_locally", label: "Reopen Locally", accelerator: "", iconId: "home", role: "menuitem", submenuId: "", channel: "wsl:relaunch-distro", payload: "", refSource: "parity/reverse/asar/dist/menu.js:345", nodeId: 5036, eventId: 2325, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 92, w: 220, h: 27 }) }),
      Object.freeze({ id: "file_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:354", nodeId: 5037, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 11, y: 122, w: 220, h: 1 }) }),
      Object.freeze({ id: "file_close_window", label: "Close Window", accelerator: "CmdOrCtrl+W", iconId: "close", role: "menuitem", submenuId: "", channel: "window:close", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:514", nodeId: 5038, eventId: 2326, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 126, w: 220, h: 27 }) }),
      Object.freeze({ id: "file_quit", label: "Quit", accelerator: "CmdOrCtrl+Q", iconId: "power", role: "menuitem", submenuId: "", channel: "app:quit", payload: "", refSource: "parity/reverse/asar/dist/keybindings.js:18", nodeId: 5039, eventId: 2327, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 11, y: 154, w: 220, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_edit",
    title: "Edit",
    role: "menu",
    anchorDomId: "app-menu-edit-trigger",
    panelDomId: "app-menu-edit",
    refSource: "parity/reverse/asar/dist/menu.js:144",
    rootNodeId: 5040,
    triggerEventId: 2362,
    triggerRect: Object.freeze({ x: 65, y: 4, w: 50, h: 28 }),
    panelRect: Object.freeze({ x: 65, y: 32, w: 228, h: 246 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "edit_undo", label: "Undo", accelerator: "CmdOrCtrl+Z", iconId: "undo", role: "menuitem", submenuId: "", channel: "page:undo", payload: "", refSource: "parity/reverse/asar/dist/menu.js:85", nodeId: 5041, eventId: 2328, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 36, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_redo", label: "Redo", accelerator: "CmdOrCtrl+Shift+Z", iconId: "redo", role: "menuitem", submenuId: "", channel: "page:redo", payload: "", refSource: "parity/reverse/asar/dist/menu.js:86", nodeId: 5042, eventId: 2329, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 64, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:87", nodeId: 5043, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 65, y: 94, w: 220, h: 1 }) }),
      Object.freeze({ id: "edit_cut", label: "Cut", accelerator: "CmdOrCtrl+X", iconId: "cut", role: "menuitem", submenuId: "", channel: "page:cut", payload: "", refSource: "parity/reverse/asar/dist/menu.js:87", nodeId: 5044, eventId: 2330, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 98, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_copy", label: "Copy", accelerator: "CmdOrCtrl+C", iconId: "copy", role: "menuitem", submenuId: "", channel: "page:copy", payload: "", refSource: "parity/reverse/asar/dist/menu.js:88", nodeId: 5045, eventId: 2331, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 126, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_paste", label: "Paste", accelerator: "CmdOrCtrl+V", iconId: "paste", role: "menuitem", submenuId: "", channel: "page:paste", payload: "", refSource: "parity/reverse/asar/dist/menu.js:89", nodeId: 5046, eventId: 2332, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 154, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_paste_match", label: "Paste and Match Style", accelerator: "CmdOrCtrl+Shift+V", iconId: "paste", role: "menuitem", submenuId: "", channel: "page:pasteAndMatchStyle", payload: "", refSource: "parity/reverse/asar/dist/menu.js:90", nodeId: 5047, eventId: 2333, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 182, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_delete", label: "Delete", accelerator: "", iconId: "trash", role: "menuitem", submenuId: "", channel: "page:delete", payload: "", refSource: "parity/reverse/asar/dist/menu.js:91", nodeId: 5048, eventId: 2334, kind: "action", dispatchKind: "page", destructive: true, rect: Object.freeze({ x: 65, y: 210, w: 220, h: 27 }) }),
      Object.freeze({ id: "edit_sep_2", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:92", nodeId: 5049, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 65, y: 240, w: 220, h: 1 }) }),
      Object.freeze({ id: "edit_select_all", label: "Select All", accelerator: "CmdOrCtrl+A", iconId: "select_all", role: "menuitem", submenuId: "", channel: "page:selectAll", payload: "", refSource: "parity/reverse/asar/dist/menu.js:92", nodeId: 5050, eventId: 2335, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 65, y: 244, w: 220, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_view",
    title: "View",
    role: "menu",
    anchorDomId: "tmb-view-trigger",
    panelDomId: "app-menu-view",
    refSource: "parity/reverse/asar/dist/menu.js:161",
    rootNodeId: 5051,
    triggerEventId: 2312,
    triggerRect: Object.freeze({ x: 177, y: 4, w: 48, h: 28 }),
    panelRect: Object.freeze({ x: 177, y: 32, w: 238, h: 220 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "view_reload", label: "Reload", accelerator: "CmdOrCtrl+R", iconId: "refresh", role: "menuitem", submenuId: "", channel: "page:reload", payload: "", refSource: "parity/reverse/asar/dist/menu.js:93", nodeId: 5052, eventId: 2336, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 177, y: 36, w: 230, h: 27 }) }),
      Object.freeze({ id: "view_force_reload", label: "Force Reload", accelerator: "CmdOrCtrl+Shift+R", iconId: "refresh", role: "menuitem", submenuId: "", channel: "page:reloadIgnoringCache", payload: "", refSource: "parity/reverse/asar/dist/menu.js:94", nodeId: 5053, eventId: 2337, kind: "action", dispatchKind: "page", rect: Object.freeze({ x: 177, y: 64, w: 230, h: 27 }) }),
      Object.freeze({ id: "view_toggle_devtools", label: "Toggle Developer Tools", accelerator: "Ctrl+Shift+I", iconId: "code", role: "menuitem", submenuId: "", channel: "window:toggle-devtools", payload: "", refSource: "parity/reverse/asar/dist/menu.js:68", nodeId: 5054, eventId: 2338, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 92, w: 230, h: 27 }) }),
      Object.freeze({ id: "view_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:186", nodeId: 5055, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 177, y: 122, w: 230, h: 1 }) }),
      Object.freeze({ id: "hub-reset-zoom", label: "Actual Size", accelerator: "CmdOrCtrl+0", iconId: "zoom_reset", role: "menuitem", submenuId: "", channel: "window:reset-zoom", payload: "level=0", refSource: "parity/reverse/asar/dist/menu.js:187", nodeId: 5056, eventId: 2339, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 126, w: 230, h: 27 }) }),
      Object.freeze({ id: "hub-zoom-in", label: "Zoom In", accelerator: "CmdOrCtrl+Plus", iconId: "zoom_in", role: "menuitem", submenuId: "", channel: "window:zoom-in", payload: "step=0.5", refSource: "parity/reverse/asar/dist/menu.js:198", nodeId: 5057, eventId: 2340, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 154, w: 230, h: 27 }) }),
      Object.freeze({ id: "hub-zoom-in-equal", label: "Zoom In", accelerator: "CmdOrCtrl+=", iconId: "zoom_in", role: "menuitem", submenuId: "", channel: "window:zoom-in", payload: "step=0.5", refSource: "parity/reverse/asar/dist/menu.js:209", nodeId: 5058, eventId: 2341, kind: "action", dispatchKind: "ipc", hiddenAccel: true, rect: Object.freeze({ x: 177, y: 154, w: 0, h: 0 }) }),
      Object.freeze({ id: "hub-zoom-out", label: "Zoom Out", accelerator: "CmdOrCtrl+-", iconId: "zoom_out", role: "menuitem", submenuId: "", channel: "window:zoom-out", payload: "step=-0.5", refSource: "parity/reverse/asar/dist/menu.js:221", nodeId: 5059, eventId: 2342, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 182, w: 230, h: 27 }) }),
      Object.freeze({ id: "view_sep_2", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:239", nodeId: 5060, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 177, y: 212, w: 230, h: 1 }) }),
      Object.freeze({ id: "view_toggle_fullscreen", label: "Toggle Full Screen", accelerator: "F11", iconId: "maximize", role: "menuitem", submenuId: "", channel: "window:toggle-fullscreen", payload: "", refSource: "parity/reverse/asar/dist/customWindowControls.js:107", nodeId: 5061, eventId: 2343, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 177, y: 216, w: 230, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_window_help",
    title: "Window",
    role: "menu",
    anchorDomId: "tmb-window-trigger",
    panelDomId: "app-menu-window-help",
    refSource: "parity/reverse/asar/dist/menu.js:290",
    rootNodeId: 5062,
    triggerEventId: 2313,
    triggerRect: Object.freeze({ x: 227, y: 4, w: 64, h: 28 }),
    panelRect: Object.freeze({ x: 227, y: 32, w: 208, h: 156 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "win_minimize", label: "Minimize", accelerator: "CmdOrCtrl+M", iconId: "minimize", role: "menuitem", submenuId: "", channel: "window:minimize", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:492", nodeId: 5063, eventId: 2344, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 36, w: 200, h: 27 }) }),
      Object.freeze({ id: "win_maximize", label: "Maximize", accelerator: "", iconId: "maximize", role: "menuitem", submenuId: "", channel: "window:maximize", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:498", nodeId: 5064, eventId: 2345, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 64, w: 200, h: 27 }) }),
      Object.freeze({ id: "win_close", label: "Close", accelerator: "CmdOrCtrl+W", iconId: "close", role: "menuitem", submenuId: "", channel: "window:close", payload: "", refSource: "parity/reverse/asar/dist/ipcHandlers.js:514", nodeId: 5065, eventId: 2346, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 92, w: 200, h: 27 }) }),
      Object.freeze({ id: "win_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/menu.js:290", nodeId: 5066, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 227, y: 122, w: 200, h: 1 }) }),
      Object.freeze({ id: "help_docs", label: "Docs", accelerator: "", iconId: "globe", role: "menuitem", submenuId: "", channel: "shell:open-external", payload: "https://antigravity.google/docs", refSource: "parity/reverse/asar/dist/menu.js:291", nodeId: 5067, eventId: 2347, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 126, w: 200, h: 27 }) }),
      Object.freeze({ id: "dock_new_window", label: "Dock: New Window", accelerator: "", iconId: "window_new", role: "menuitem", submenuId: "", channel: "window:new", payload: "cascade=true", refSource: "parity/reverse/asar/dist/main.js:797", nodeId: 5068, eventId: 2348, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 227, y: 154, w: 200, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "tray_menu",
    title: "System Tray",
    role: "menu",
    anchorDomId: "csg-tray-trigger",
    panelDomId: "csg-tray-menu",
    refSource: "parity/reverse/asar/dist/tray.js:78",
    rootNodeId: 5069,
    triggerEventId: 2363,
    triggerRect: Object.freeze({ x: 1790, y: 4, w: 28, h: 28 }),
    panelRect: Object.freeze({ x: 1576, y: 36, w: 248, h: 240 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "computer-stop-all", label: "Stop all desktop agents", accelerator: "", iconId: "stop", role: "menuitem", submenuId: "", channel: "computer:stop-all", payload: "reason=tray", refSource: "parity/reverse/asar/dist/computer/desktopTrayController.js:141", nodeId: 5070, eventId: 2349, kind: "action", dispatchKind: "ipc", destructive: true, rect: Object.freeze({ x: 1580, y: 40, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_review_in_hub", label: "Review in Hub", accelerator: "", iconId: "window_focus", role: "menuitem", submenuId: "", channel: "computer:review-in-hub", payload: "", refSource: "parity/reverse/asar/dist/computer/desktopTrayController.js:126", nodeId: 5071, eventId: 2350, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 1580, y: 68, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_deny_stop", label: "Deny & Stop", accelerator: "", iconId: "stop", role: "menuitem", submenuId: "", channel: "computer:stop-agent", payload: "", refSource: "parity/reverse/asar/dist/computer/desktopTrayController.js:129", nodeId: 5072, eventId: 2351, kind: "action", dispatchKind: "ipc", destructive: true, rect: Object.freeze({ x: 1580, y: 96, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_sep_computer", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/tray.js:162", nodeId: 5073, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 1580, y: 126, w: 240, h: 1 }) }),
      Object.freeze({ id: "running-agents", label: "No agents running", accelerator: "", iconId: "info", role: "presentation", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/main.js:825", nodeId: 5074, eventId: 0, kind: "header", dispatchKind: "none", disabled: true, rect: Object.freeze({ x: 1580, y: 130, w: 240, h: 22 }) }),
      Object.freeze({ id: "tray_sep_1", label: "", accelerator: "", iconId: "", role: "separator", submenuId: "", channel: "", payload: "", refSource: "parity/reverse/asar/dist/main.js:829", nodeId: 5075, eventId: 0, kind: "separator", dispatchKind: "none", rect: Object.freeze({ x: 1580, y: 155, w: 240, h: 1 }) }),
      Object.freeze({ id: "tray_connect_wsl", label: "Connect to WSL", accelerator: "", iconId: "terminal", role: "menuitem", submenuId: "app_menu_wsl_submenu", channel: "menu:open-submenu", payload: "app_menu_wsl_submenu", refSource: "parity/reverse/asar/dist/main.js:850", nodeId: 5076, eventId: 2352, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 1580, y: 159, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_reopen_locally", label: "Reopen Locally", accelerator: "", iconId: "home", role: "menuitem", submenuId: "", channel: "wsl:relaunch-distro", payload: "", refSource: "parity/reverse/asar/dist/main.js:853", nodeId: 5077, eventId: 2353, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 1580, y: 187, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_toggle_app", label: "Toggle Antigravity", accelerator: "", iconId: "window_focus", role: "menuitem", submenuId: "", channel: "tray:toggle-window", payload: "", refSource: "parity/reverse/asar/dist/main.js:831", nodeId: 5078, eventId: 2354, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 1580, y: 215, w: 240, h: 27 }) }),
      Object.freeze({ id: "tray_quit", label: "Quit", accelerator: "CmdOrCtrl+Q", iconId: "power", role: "menuitem", submenuId: "", channel: "app:quit", payload: "", refSource: "parity/reverse/asar/dist/main.js:835", nodeId: 5079, eventId: 2355, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 1580, y: 243, w: 240, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "app_menu_wsl_submenu",
    title: "Connect to WSL",
    role: "menu",
    anchorDomId: "file-connect-wsl-trigger",
    panelDomId: "app-menu-wsl-submenu",
    refSource: "parity/reverse/asar/dist/menu.js:318",
    rootNodeId: 5080,
    triggerEventId: 2324,
    triggerRect: Object.freeze({ x: 11, y: 64, w: 220, h: 27 }),
    panelRect: Object.freeze({ x: 231, y: 60, w: 188, h: 92 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "wsl_distro_ubuntu", label: "Ubuntu", accelerator: "", iconId: "terminal", role: "menuitemcheckbox", submenuId: "", channel: "wsl:relaunch-distro", payload: "Ubuntu", refSource: "parity/reverse/asar/dist/menu.js:332", nodeId: 5081, eventId: 2356, kind: "checkbox", dispatchKind: "ipc", rect: Object.freeze({ x: 235, y: 64, w: 180, h: 27 }) }),
      Object.freeze({ id: "wsl_distro_debian", label: "Debian", accelerator: "", iconId: "terminal", role: "menuitemcheckbox", submenuId: "", channel: "wsl:relaunch-distro", payload: "Debian", refSource: "parity/reverse/asar/dist/menu.js:332", nodeId: 5082, eventId: 2357, kind: "checkbox", dispatchKind: "ipc", rect: Object.freeze({ x: 235, y: 92, w: 180, h: 27 }) }),
      Object.freeze({ id: "wsl_reopen_local", label: "Reopen Locally", accelerator: "", iconId: "home", role: "menuitem", submenuId: "", channel: "wsl:relaunch-distro", payload: "", refSource: "parity/reverse/asar/dist/menu.js:345", nodeId: 5083, eventId: 2358, kind: "action", dispatchKind: "ipc", rect: Object.freeze({ x: 235, y: 120, w: 180, h: 27 }) })
    ])
  }),
  Object.freeze({
    id: "header_more_menu",
    title: "More actions",
    role: "menu",
    anchorDomId: "csg-header-more-btn",
    panelDomId: "header-more-menu",
    refSource: "parity/dom/menus/diffs/13_header_more_menu.json:1",
    rootNodeId: 5084,
    triggerEventId: 2364,
    triggerRect: Object.freeze({ x: 1743, y: 20, w: 28, h: 28 }),
    panelRect: Object.freeze({ x: 1577, y: 38, w: 180, h: 37 }),
    zIndex: CTX_APP_Z_INDEX,
    items: Object.freeze([
      Object.freeze({ id: "hdr_more_plugins", label: "Plugins", accelerator: "", iconId: "plugins", role: "menuitem", submenuId: "plugins_submenu", channel: "menu:open-submenu", payload: "plugins_submenu", refSource: "parity/dom/menus/diffs/13_header_more_menu.json:35", nodeId: 5085, eventId: 2359, kind: "submenu", dispatchKind: "submenu", hasSubmenu: true, rect: Object.freeze({ x: 1582, y: 43, w: 170, h: 27 }) })
    ])
  })
]);

const MENU_BY_ID = new Map(CTX_APP_MENUS.map((m) => [m.id, m]));
const ITEM_BY_EVENT = new Map();
for (const menu of CTX_APP_MENUS) {
  for (const item of menu.items) {
    if (item.eventId > 0) {
      ITEM_BY_EVENT.set(item.eventId, { menu, item });
    }
  }
}

export function getCtxAppMenu(menuId) {
  return MENU_BY_ID.get(menuId) || null;
}

export function getCtxAppItemByEvent(eventId) {
  return ITEM_BY_EVENT.get(eventId) || null;
}

export function formatShortcutHint(accelerator, isMac = false) {
  if (!accelerator) return "";
  return accelerator
    .replace(/CmdOrCtrl/g, isMac ? "Cmd" : "Ctrl")
    .replace(/Plus/g, "+");
}

const HUB_ZOOM_STEP = 0.5;
const HUB_ZOOM_MIN = -3.0;
const HUB_ZOOM_MAX = 3.0;
const HUB_ZOOM_KEY = "zoomLevel";

function readHubZoomLevel(win) {
  try {
    const raw = win && win.localStorage ? win.localStorage.getItem(HUB_ZOOM_KEY) : null;
    if (raw !== null && raw !== undefined) {
      const parsed = parseFloat(raw);
      if (Number.isFinite(parsed)) {
        return Math.max(HUB_ZOOM_MIN, Math.min(HUB_ZOOM_MAX, parsed));
      }
    }
  } catch (_err) {
    /* ignore storage errors */
  }
  return 0;
}

function applyZoomStep(win, action) {
  if (win && win.CSGZoom && typeof win.CSGZoom.apply === "function") {
    return win.CSGZoom.apply(action);
  }
  const cur = readHubZoomLevel(win);
  let next = 0;
  if (action === "in") next = Math.min(HUB_ZOOM_MAX, cur + HUB_ZOOM_STEP);
  else if (action === "out") next = Math.max(HUB_ZOOM_MIN, cur - HUB_ZOOM_STEP);
  else if (action === "restore") next = cur;
  else next = 0;
  const factor = Math.pow(1.2, next);
  if (action !== "restore") {
    try {
      if (win && win.localStorage) {
        win.localStorage.setItem(HUB_ZOOM_KEY, String(next));
      }
    } catch (_err) {
      /* ignore storage errors */
    }
  }
  if (win && win.document && win.document.documentElement) {
    const root = win.document.documentElement;
    root.style.zoom = "";
    root.style.setProperty("--csg-zoom-level", String(next));
    root.style.setProperty("--csg-zoom-factor", String(factor));
    root.style.setProperty("--app-font-scale", String(factor));
    root.dataset.zoomLevel = String(next);
  }
  if (win && typeof win.dispatchEvent === "function" && typeof win.CustomEvent === "function") {
    win.dispatchEvent(new win.CustomEvent("csg:zoom-change", {
      detail: { action, zoomLevel: next, zoomFactor: factor }
    }));
  }
  return { action, zoomLevel: next, zoomFactor: factor };
}

function invokeNativeIpc(win, channel, payload) {
  const api = win && (win.electronAPI || win.antigravity || win.csgIpc);
  if (api && typeof api.invoke === "function") {
    return api.invoke(channel, payload);
  }
  if (api && typeof api.send === "function") {
    return api.send(channel, payload);
  }
  return null;
}

/**
 * Dispatches any interactive ctx-app menu item to the exact reference IPC
 * channel, page command, renderer command bus, or submenu. Never a no-op.
 */
export function dispatchCtxAppAction(itemOrEventId, opts = {}) {
  const entry = typeof itemOrEventId === "number"
    ? getCtxAppItemByEvent(itemOrEventId)
    : { menu: opts.menu || null, item: itemOrEventId };
  const item = entry && entry.item;
  if (!item || !item.channel || item.dispatchKind === "none") {
    return { ok: false, dispatched: false, channel: "", payload: "" };
  }

  const win = opts.window || (typeof window !== "undefined" ? window : null);
  const doc = (win && win.document) || null;
  const channel = item.channel;
  const payload = item.payload || "";
  let effect = "dispatched";

  if (item.dispatchKind === "submenu") {
    effect = "open-submenu:" + payload;
    if (opts.onOpenSubmenu) {
      opts.onOpenSubmenu(payload, item);
    }
  } else if (item.dispatchKind === "page") {
    const cmd = channel.slice("page:".length);
    if (cmd === "reload" || cmd === "reloadIgnoringCache") {
      effect = "location-reload:" + cmd;
      if (win && win.location && typeof win.location.reload === "function" && !opts.dryRun) {
        win.location.reload();
      }
    } else {
      effect = "page-command:" + cmd;
      if (doc && typeof doc.execCommand === "function" && !opts.dryRun) {
        try {
          doc.execCommand(cmd === "pasteAndMatchStyle" ? "paste" : cmd);
        } catch (_err) {
          /* Clipboard permissions handled via IPC bridge below */
        }
      }
      invokeNativeIpc(win, channel, payload);
    }
  } else if (item.dispatchKind === "route") {
    const cmdName = channel.slice("command:".length);
    effect = "command:" + cmdName;
    if (win && win.csgCommandBus && typeof win.csgCommandBus.executeCommand === "function") {
      win.csgCommandBus.executeCommand(cmdName, payload);
    }
  } else if (item.dispatchKind === "ipc") {
    effect = "ipc:" + channel;
    invokeNativeIpc(win, channel, payload);
    if (channel === "window:zoom-in") {
      applyZoomStep(win, "in");
    } else if (channel === "window:zoom-out") {
      applyZoomStep(win, "out");
    } else if (channel === "window:reset-zoom") {
      applyZoomStep(win, "reset");
    } else if (channel === "shell:open-external" && payload && win && typeof win.open === "function" && !opts.dryRun) {
      win.open(payload, "_blank", "noopener,noreferrer");
    } else if (channel === "window:toggle-fullscreen" && doc && !opts.dryRun) {
      if (doc.fullscreenElement && typeof doc.exitFullscreen === "function") {
        doc.exitFullscreen().catch(() => {});
      } else if (doc.documentElement && typeof doc.documentElement.requestFullscreen === "function") {
        doc.documentElement.requestFullscreen().catch(() => {});
      }
    }
  }

  const detail = {
    surfaceId: CTX_APP_SURFACE_ID,
    menuId: entry.menu ? entry.menu.id : "",
    itemId: item.id,
    eventId: item.eventId,
    dispatchKind: item.dispatchKind,
    channel,
    payload,
    effect
  };

  if (win && typeof win.dispatchEvent === "function" && typeof win.CustomEvent === "function") {
    win.dispatchEvent(new win.CustomEvent("csg:ctx-app:dispatch", { detail }));
  }
  if (typeof opts.onDispatch === "function") {
    opts.onDispatch(detail);
  }
  return { ok: true, dispatched: true, ...detail };
}

export function normalizeKeyboardEvent(ev) {
  const parts = [];
  if (ev.ctrlKey || ev.metaKey) parts.push("CmdOrCtrl");
  if (ev.altKey) parts.push("Alt");
  if (ev.shiftKey) parts.push("Shift");
  const k = String(ev.key || "");
  if (k === "+" || k === "Add") parts.push("Plus");
  else if (k === "=") parts.push("=");
  else if (k === "-" || k === "_") parts.push("-");
  else if (k.length === 1) parts.push(k.toUpperCase());
  else parts.push(k);
  return parts.join("+");
}

export function matchCtxAppAccelerator(accelerator) {
  if (!accelerator) return null;
  for (const menu of CTX_APP_MENUS) {
    for (const item of menu.items) {
      if (item.accelerator && item.accelerator === accelerator) {
        return { menu, item };
      }
    }
  }
  return null;
}

export function installCtxAppMenus(win = typeof window !== "undefined" ? window : null) {
  if (!win || !win.document) return null;
  const doc = win.document;
  if (win.CsgCtxAppMenus && win.CsgCtxAppMenus.__installed) {
    return win.CsgCtxAppMenus;
  }
  let activeMenuEl = null;
  let activeMenuId = null;
  let activeTriggerEl = null;
  let activeSubmenuEl = null;
  let trayAgentCount = 0;

  function closeAll() {
    if (activeSubmenuEl) {
      activeSubmenuEl.remove();
      activeSubmenuEl = null;
    }
    if (activeMenuEl) {
      activeMenuEl.remove();
      activeMenuEl = null;
    }
    if (activeTriggerEl) {
      activeTriggerEl.setAttribute("aria-expanded", "false");
      activeTriggerEl.removeAttribute("data-popup-open");
      activeTriggerEl = null;
    }
    activeMenuId = null;
  }

  function clampPosition(left, top, panelEl) {
    const vw = win.innerWidth || 1829;
    const vh = win.innerHeight || 983;
    const rect = panelEl.getBoundingClientRect();
    const w = rect.width || 180;
    const h = rect.height || 120;
    const pad = 8;
    const clampedLeft = Math.max(pad, Math.min(left, vw - w - pad));
    const clampedTop = Math.max(pad, Math.min(top, vh - h - pad));
    panelEl.style.left = Math.round(clampedLeft) + "px";
    panelEl.style.top = Math.round(clampedTop) + "px";
  }

  function renderPanel(menuId, anchorRect, isSubmenu, triggerEl) {
    const menu = getCtxAppMenu(menuId);
    if (!menu) return null;
    if (!isSubmenu && activeMenuId === menuId && activeMenuEl) {
      closeAll();
      return null;
    }
    if (isSubmenu) {
      if (activeSubmenuEl) activeSubmenuEl.remove();
    } else {
      closeAll();
    }

    const panel = doc.createElement("div");
    panel.id = menu.panelDomId;
    panel.setAttribute("data-testid", menu.panelDomId);
    panel.setAttribute("role", menu.role);
    panel.className = CTX_APP_CLS_OVERLAY;
    panel.style.position = "fixed";
    panel.style.zIndex = String(menu.zIndex);
    panel.style.padding = "4px";
    panel.style.gap = "1px";
    panel.style.borderRadius = "12px";
    panel.style.backgroundColor = "color-mix(in srgb, var(--agy-theme-card, var(--card, #131317)) 84%, transparent)";
    panel.style.backdropFilter = "blur(20px) saturate(1.6)";
    panel.style.webkitBackdropFilter = "blur(20px) saturate(1.6)";
    panel.style.border = "1px solid var(--glass-border, rgba(255, 255, 255, 0.086))";
    panel.style.boxShadow =
      "inset 0 1px 0 rgba(255, 255, 255, 0.086), " +
      "0 20px 44px -12px rgba(0, 0, 0, 0.375), " +
      "0 3px 10px -2px rgba(0, 0, 0, 0.275)";
    panel.style.isolation = "isolate";
    const initLeft = Math.round(anchorRect ? anchorRect.left : menu.panelRect.x);
    const initTop = Math.round(anchorRect ? anchorRect.bottom + 4 : menu.panelRect.y);
    panel.style.left = initLeft + "px";
    panel.style.top = initTop + "px";

    for (const item of menu.items) {
      if (item.hiddenAccel) continue;
      if (item.kind === "separator") {
        const sep = doc.createElement("div");
        sep.setAttribute("role", "separator");
        sep.className = CTX_APP_CLS_SEP;
        panel.appendChild(sep);
        continue;
      }
      if (item.kind === "header") {
        const hdr = doc.createElement("div");
        hdr.setAttribute("role", "presentation");
        hdr.className = CTX_APP_CLS_HDR;
        hdr.textContent = item.id === "running-agents"
          ? (trayAgentCount > 0 ? `${trayAgentCount} agent${trayAgentCount === 1 ? "" : "s"} running` : "No agents running")
          : item.label;
        panel.appendChild(hdr);
        continue;
      }
      const row = doc.createElement("button");
      row.type = "button";
      row.id = item.id;
      row.setAttribute("role", item.role);
      row.setAttribute("data-event-id", String(item.eventId));
      row.className = CTX_APP_CLS_ITEM;
      row.style.position = "static";
      row.style.width = "100%";
      row.style.minHeight = "27px";
      row.style.padding = "4px 8px";
      row.style.gap = "6px";
      row.style.borderRadius = "6px";
      const iconHtml = item.iconId && CTX_APP_ICONS[item.iconId] ? CTX_APP_ICONS[item.iconId] : "";
      const shortcutHtml = item.accelerator
        ? `<span class="ml-auto pl-4 text-xs text-muted-foreground">${formatShortcutHint(item.accelerator)}</span>`
        : "";
      const subHtml = item.hasSubmenu ? `<span class="ml-auto pl-2">${CTX_APP_ICONS.chevron_right}</span>` : "";
      row.innerHTML = `${iconHtml}<span class="whitespace-nowrap">${item.label}</span>${shortcutHtml}${subHtml}`;

      row.addEventListener("click", (ev) => {
        ev.stopPropagation();
        dispatchCtxAppAction(item, {
          window: win,
          menu,
          onOpenSubmenu: (subId) => {
            const r = row.getBoundingClientRect();
            renderPanel(subId, { left: r.right + 2, bottom: r.top - 4 }, true, null);
          }
        });
        if (!item.hasSubmenu) closeAll();
      });

      if (item.hasSubmenu) {
        row.addEventListener("pointerenter", () => {
          const r = row.getBoundingClientRect();
          renderPanel(item.submenuId, { left: r.right + 2, bottom: r.top - 4 }, true, null);
        });
      }
      panel.appendChild(row);
    }

    doc.body.appendChild(panel);
    clampPosition(initLeft, initTop, panel);
    if (isSubmenu) {
      activeSubmenuEl = panel;
    } else {
      activeMenuEl = panel;
      activeMenuId = menuId;
      if (triggerEl) {
        activeTriggerEl = triggerEl;
        triggerEl.setAttribute("aria-expanded", "true");
        triggerEl.setAttribute("data-popup-open", "");
      }
    }
    return panel;
  }

  const onClickOutside = (ev) => {
    if (activeMenuEl && !activeMenuEl.contains(ev.target) &&
        (!activeSubmenuEl || !activeSubmenuEl.contains(ev.target))) {
      closeAll();
    }
  };
  const onKeyDown = (ev) => {
    if (ev.key === "Escape") {
      closeAll();
      return;
    }
    const norm = normalizeKeyboardEvent(ev);
    const match = matchCtxAppAccelerator(norm);
    if (match) {
      const ch = match.item.channel;
      if (win.CSGZoom &&
          (ch === "window:zoom-in" ||
           ch === "window:zoom-out" ||
           ch === "window:reset-zoom")) {
        return;
      }
      /* Never intercept browser-reserved reload/devtools shortcuts in web mode. */
      const isElectron = Boolean(win.electron || win.electronAPI || win.electronNative);
      if (!isElectron &&
          (ch === "page:reload" ||
           ch === "page:reloadIgnoringCache" ||
           ch === "window:toggle-devtools")) {
        return;
      }
      ev.preventDefault();
      dispatchCtxAppAction(match.item, { window: win, menu: match.menu });
    }
  };

  doc.addEventListener("click", onClickOutside);
  doc.addEventListener("keydown", onKeyDown);

  const logoMenu = getCtxAppMenu("app_logo_menu");
  const logoTrigger = logoMenu ? doc.getElementById(logoMenu.anchorDomId) : null;
  if (logoTrigger) {
    logoTrigger.addEventListener("click", (ev) => {
      ev.stopPropagation();
      renderPanel("app_logo_menu", logoTrigger.getBoundingClientRect(), false, logoTrigger);
    });
    logoTrigger.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      renderPanel("app_logo_menu", { left: ev.clientX, bottom: ev.clientY }, false, logoTrigger);
    });
  }

  const moreMenu = getCtxAppMenu("header_more_menu");
  const moreTrigger =
    (moreMenu ? doc.getElementById(moreMenu.anchorDomId) : null) ||
    doc.querySelector('[aria-label="More actions"]');
  if (moreTrigger) {
    moreTrigger.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const r = moreTrigger.getBoundingClientRect();
      renderPanel("header_more_menu", { left: r.right - 180, bottom: r.bottom }, false, moreTrigger);
    });
    moreTrigger.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      renderPanel("header_more_menu", { left: ev.clientX - 180, bottom: ev.clientY }, false, moreTrigger);
    });
  }

  const trayMenu = getCtxAppMenu("tray_menu");
  const trayTrigger = trayMenu ? doc.getElementById(trayMenu.anchorDomId) : null;
  if (trayTrigger) {
    const openTray = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const r = trayTrigger.getBoundingClientRect();
      renderPanel("tray_menu", { left: r.right - 248, bottom: r.bottom }, false, trayTrigger);
    };
    trayTrigger.addEventListener("click", openTray);
    trayTrigger.addEventListener("contextmenu", openTray);
  }

  const onContextMenu = (ev) => {
    const t = ev.target && ev.target.closest
      ? ev.target.closest("[data-ctx-app-menu]")
      : null;
    if (!t) return;
    const menuId = t.getAttribute("data-ctx-app-menu");
    if (!menuId || !getCtxAppMenu(menuId)) return;
    ev.preventDefault();
    ev.stopPropagation();
    renderPanel(menuId, { left: ev.clientX, bottom: ev.clientY }, false, t);
  };
  doc.addEventListener("contextmenu", onContextMenu);

  const api = Object.freeze({
    __installed: true,
    surfaceId: CTX_APP_SURFACE_ID,
    menus: CTX_APP_MENUS,
    tokens: CTX_APP_TOKENS,
    openMenu: (id, rect) => renderPanel(id, rect || null, false, null),
    closeAll,
    getActiveMenuId: () => activeMenuId,
    dispatchAction: (idOrItem, opts) => dispatchCtxAppAction(idOrItem, { window: win, ...opts }),
    matchAccelerator: matchCtxAppAccelerator,
    updateTrayAgentCount: (n) => { trayAgentCount = Number(n) || 0; },
    dispose: () => {
      closeAll();
      doc.removeEventListener("click", onClickOutside);
      doc.removeEventListener("keydown", onKeyDown);
      doc.removeEventListener("contextmenu", onContextMenu);
    }
  });
  win.CsgCtxAppMenus = api;
  return api;
}

/**
 * Mounts the full 86-node ctx-app VDOM surface at 1829x983 with exact 1:1
 * DOM IDs, tags, rects, and event bindings matching src/uikit/ports/ctx-app/csg_uikit_ctx_app.c.
 */
export function mountCtxAppSurface(container) {
  const doc = container.ownerDocument;
  const root = doc.createElement("div");
  root.id = "csg-ctx-app-root";
  root.className = "fixed inset-0 pointer-events-none";
  root.style.position = "fixed";
  root.style.left = "0px";
  root.style.top = "0px";
  root.style.width = "1829px";
  root.style.height = "983px";

  for (const menu of CTX_APP_MENUS) {
    const panel = doc.createElement("div");
    panel.id = menu.panelDomId;
    panel.setAttribute("role", menu.role);
    panel.setAttribute("data-event-id", String(menu.triggerEventId));
    panel.className = menu.id === "title_menu_bar"
      ? "flex items-center gap-0.5 pl-[11px] pr-1.5 h-full w-full"
      : CTX_APP_CLS_OVERLAY;
    panel.style.position = "fixed";
    panel.style.left = menu.panelRect.x + "px";
    panel.style.top = menu.panelRect.y + "px";
    panel.style.width = menu.panelRect.w + "px";
    panel.style.height = menu.panelRect.h + "px";

    for (const item of menu.items) {
      const tag = menu.id === "title_menu_bar" ? "button" : "div";
      const el = doc.createElement(tag);
      el.id = item.id;
      el.setAttribute("role", item.role);
      if (item.eventId > 0) {
        el.setAttribute("data-event-id", String(item.eventId));
      }
      if (item.hiddenAccel) {
        el.className = "hidden";
      } else if (item.kind === "separator") {
        el.className = CTX_APP_CLS_SEP;
      } else if (item.kind === "header") {
        el.className = CTX_APP_CLS_HDR;
      } else {
        el.className = CTX_APP_CLS_ITEM;
      }
      const borderInset = menu.id === "title_menu_bar" ? 0 : 1;
      el.style.position = "absolute";
      el.style.left = (item.rect.x - menu.panelRect.x - borderInset) + "px";
      el.style.top = (item.rect.y - menu.panelRect.y - borderInset) + "px";
      el.style.width = item.rect.w + "px";
      el.style.height = item.rect.h + "px";
      if (item.label) {
        el.textContent = item.label;
      }
      if (item.dispatchKind !== "none") {
        el.addEventListener("click", () => {
          dispatchCtxAppAction(item, { window: doc.defaultView, menu });
        });
      }
      panel.appendChild(el);
    }
    root.appendChild(panel);
  }

  container.appendChild(root);
  return root;
}
