/*
 * Drop-in context menu helper for ctx-files navigation, sidebar project rows,
 * conversation rows, aux/browser tabs, pins, group headers, customize sidebar,
 * workspace picker, plugin/agent rows, and Electron window menu.
 *
 * Mirrors src/uikit/ports/ctx-files/csg_uikit_ctx_files.c 1:1
 * (surface id 15, canonical event range 2600..2699).
 */

export const CTX_FILES_SURFACE_ID = 15;
export const CTX_FILES_EVENT_BASE = 2600;
export const CTX_FILES_EVENT_LAST = 2699;
export const CTX_FILES_Z_INDEX = 8000;

export const CTX_FILES_TOKENS = Object.freeze([
  { cssVar: "--card", value: "#191919" },
  { cssVar: "--border", value: "#191919" },
  { cssVar: "--foreground", value: "var(--foreground)" },
  { cssVar: "--muted-foreground", value: "#6e6e6e" },
  { cssVar: "--secondary", value: "#272727" },
  { cssVar: "--secondary-foreground", value: "#9d9d9d" },
  { cssVar: "--destructive", value: "var(--destructive)" },
  { cssVar: "--nux-radius-md", value: "12px" },
  { cssVar: "--nux-overlay-inset", value: "5px" }
]);

export const CTX_FILES_SURFACE_NODES = Object.freeze([
  { id: 15000, parentId: 0, tag: "div", domId: "csg-ctx-files-root", x: 0, y: 0, w: 1829, h: 983, eventId: 0 },
  { id: 15001, parentId: 15000, tag: "div", domId: "csg-ctx-sidebar-project-row", x: 220, y: 225, w: 224, h: 286, eventId: 2600 },
  { id: 15002, parentId: 15000, tag: "div", domId: "csg-ctx-conversation-row", x: 220, y: 225, w: 180, h: 278, eventId: 2610 },
  { id: 15003, parentId: 15000, tag: "div", domId: "csg-ctx-conv-submenus", x: 404, y: 350, w: 210, h: 160, eventId: 2629 },
  { id: 15004, parentId: 15000, tag: "div", domId: "csg-ctx-aux-tab", x: 960, y: 42, w: 200, h: 204, eventId: 2649 },
  { id: 15005, parentId: 15000, tag: "div", domId: "csg-ctx-browser-tab", x: 260, y: 36, w: 240, h: 360, eventId: 2656 },
  { id: 15006, parentId: 15000, tag: "div", domId: "csg-ctx-pinned-actions", x: 200, y: 195, w: 224, h: 113, eventId: 2670 },
  { id: 15007, parentId: 15000, tag: "div", domId: "csg-ctx-conv-group-header", x: 200, y: 240, w: 224, h: 226, eventId: 2673 },
  { id: 15008, parentId: 15000, tag: "div", domId: "csg-ctx-workspace-picker", x: 662, y: 456, w: 248, h: 378, eventId: 2680 },
  { id: 15009, parentId: 15000, tag: "div", domId: "csg-ctx-customize-sidebar", x: 224, y: 195, w: 240, h: 157, eventId: 2685 },
  { id: 15010, parentId: 15000, tag: "div", domId: "csg-ctx-sidebar-plugin-row", x: 220, y: 160, w: 180, h: 94, eventId: 2690 },
  { id: 15011, parentId: 15000, tag: "div", domId: "csg-ctx-sidebar-agent-row", x: 220, y: 120, w: 180, h: 94, eventId: 2693 },
  { id: 15012, parentId: 15000, tag: "div", domId: "csg-ctx-electron-window-menu", x: 8, y: 70, w: 200, h: 124, eventId: 2696 }
]);

const ICON_PATHS = Object.freeze({
  keep: "M620-471.54L691.54-400v60H510v220L480-90l-30-30V-340H268.46v-60L340-471.54V-760H300v-60H660v60H620v288.46ZM354-400H606l-46-46V-760H400v314l-46,46Zm126,0Z",
  keep_off: "M660-820v60H620v307l-60-60V-760H400v87l-64.31-64.31l-20.31-43H300V-820H660ZM480-90l-30-30V-340H268.46v-60L340-471.54v-62.92l-254.77-256l42.15-42.15L817.23-142.77l-43.38,42.15L534.46-340H510v220L480-90ZM354-400H475.23l-74-73.23L400-446l-46,46ZM480-593ZM401.23-473.23Z",
  content_copy: "M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
  settings: "M387.69-100L372.46-221.85q-16.08-5.38-32.96-15.08t-30.19-20.77L196.46-210L104.16-370l97.61-73.77q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27L104.16-590l92.31-159.23l112.46,47.31q14.46-11.46 30.89-20.96t32.27-15.27L387.69-860H572.31l15.23,122.23q18,6.54 32.58,15.27t29.42,20.58l114-47.31L855.84-590l-99.15,74.92q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27L854.46-370L762.15-210L649.54-258.08q-14.85,11.85-30.31,20.96t-31.69,14.88L572.31-100H387.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z",
  folder_open: "M170-180q-29.15,0-49.58-20.42T100-250V-707.69q0-29.15 21.58-50.73T172.31-780H391.92l80,80H787.69q26.85,0 46.31,17.35T856.54-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,4.23 2.12,6.92t5.58,4.62L261-552.31H927.31L830.46-229.69q-6.85,22.54-25.65,36.11T763.08-180H170Zm60.54-60H770.77l75.46-252.31H306L230.54-240Zm0,0L306-492.31L230.54-240ZM160-640v-67.69q0-5.39 0-8.85t0-3.46v80Z",
  open_in_new: "M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H464.61v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-464.61h60v252.31Q820-182 799-161t-51.31,21H212.31ZM388.77-346.62l-42.15-42.15L717.85-760H560v-60H820v260H760V-717.85L388.77-346.62Z",
  edit: "M200-200h50.46L659.92-609.46l-50.46-50.46L200-250.46V-200Zm-60,60V-275.38L667.62-802.77q9.07-8.24 20.04-12.74T710.65-820t23.31,4.27t19.97,13.58l48.85,49.46q9.31,8.69 13.27,20T820-710.07q0,12.07-4.12,23.03T802.77-667L275.38-140H140ZM760.38-710.15l-50.23-50.23l50.23,50.23Zm-126.13,75.9l-24.79-25.67l50.46,50.46l-25.67-24.79Z",
  arrow_upward: "M450-180V-665.08L222.15-437.23L180-480L480-780L780-480l-42.15,42.77L510-665.08V-180H450Z",
  arrow_downward: "M450-780v485.08L222.15-522.77L180-480L480-180L780-480l-42.15-42.77L510-294.92V-780H450Z",
  archive: "M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z",
  delete: "M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z",
  mark_chat_unread: "M100-118.46V-787.69Q100-818 121-839t51.31-21H574q-3.23,15-3.42,29.81T572.46-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-635.15Q817.23-639 832.04-645T860-660.77v328.46Q860-302 839-281t-51.31,21H241.54L100-118.46Zm60-669.23v455.38q0,5.39 0,8.85t0,3.46v27.69V-787.69q0-5.39 0-8.85t0-3.46q0,9.23 0,10.77t0,1.54Zm522.12,44.81Q650-775 650-820.77t32.12-77.88T760-930.77t77.88,32.12T870-820.77t-32.12,77.88T760-710.77t-77.88-32.12Z",
  mark_chat_read: "M694-174.23L567.23-302L609-343.77l85,85l170-170L905.77-386L694-174.23ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31V-510H800V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320H490v60H241.54L100-118.46ZM160-320v27.69V-800v480Z",
  folder: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H391.92l80,80H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46v80q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z",
  cloud: "M260-180q-82.92,0-141.46-57.61T60-378.15q0-73.38 47-130.54t119.92-67.61Q246.15-666 317.12-723T480-780q108.54,0 184.27,75.73T740-520v20h12.31q63.23,4.92 105.46,50.85T900-340q0,66.92-46.54,113.46T740-180H260Zm0-60H740q42,0 71-29t29-71t-29-71t-71-29H680v-80q0-83-58.5-141.5T480-720T338.5-661.5T280-520H260q-58,0-99,41t-41,99t41,99t99,41ZM480-480Z",
  link: "M432.31-298.46H281.54q-75.34,0-128.44-53.09T100-479.98t53.1-128.44t128.44-53.11H432.31v60H281.54q-50.38,0-85.96,35.58T160-480t35.58,85.96t85.96,35.58H432.31v60ZM330-450v-60H630v60H330ZM527.69-298.46v-60H678.46q50.38,0 85.96-35.58T800-480t-35.58-85.96t-85.96-35.58H527.69v-60H678.46q75.34,0 128.44,53.09T860-480.02T806.9-351.58T678.46-298.46H527.69Z",
  fork_left: "M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z",
  splitscreen_vertical_add: "M760-760h-0.62q-73.62,0-122.96,0t-49.35,0t0.92,0t2.15,0h-2.46q0,0 3.46,0t8.85,0H747.69q5.39,0 8.85,0t3.46,0ZM527.69-747.69q0-30.31 21-51.31T600-820H747.69Q778-820 799-799t21,51.31v375.38q-8.08,0-16.15,0t-16.15,0q-7.54,0-14.46,0t-13.23,0V-747.69q0-5.39-3.46-8.85T747.69-760H600q-5.39,0-8.85,3.46t-3.46,8.85v604.61q-25.69-3.08-42.85-22.73t-17.15-46.5V-747.69ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H360.38q30.31,0 51.31,21t21,51.31v535.38q0,30.31-21,51.31t-51.31,21H212.31ZM372.69-747.69q0-5.39-3.46-8.85T360.38-760H212.31q-5.39,0-8.85,3.46T200-747.69v535.38q0,5.39 3.46,8.85t8.85,3.46H360.38q5.39,0 8.85-3.46t3.46-8.85V-747.69Zm0-12.31q0,0-3.46,0t-8.85,0H212.31q-5.39,0-8.85,0T200-760t3.46,0t8.85,0H360.38q5.39,0 8.85,0t3.46,0ZM760-55.39V-140H675.38v-60H760v-84.62h60V-200h84.62v60H820v84.62H760Z",
  link_2: "M323-140q-75.85,0-129.42-53.58T140-323q0-36.92 13.65-70.23t39.73-59.38L320.85-579.08L363-536.92L235.54-409.85q-17.77,17.77-26.85,40.23T199.62-323q0,51.31 36.04,87.15T323-200q24.15,0 46.92-9.08t40.54-26.85L537.31-363l42.77,42.77L452.61-193.77q-26.08,26.08-59.38,39.92T323-140Zm76.31-216.92l-42.38-42.77L560.69-603.46l42.77,42.77L399.31-356.92Zm239.85-23.38L597-422.69L724.46-549.54q17.38-17.38 26.15-39.35T759.38-635q0-51.92-35.73-88.46T636-760q-24.15,0-46.62,9.08t-39.85,26.46L422.69-597l-42.38-42.15L507.39-766.23q26.08-26.08 59.38-39.92T637-820q75.85,0 129.11,53.77T819.38-636q0,36.31-13.35,69.42t-39.42,59.19L639.15-380.31Z",
  stop_circle: "M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z",
  unarchive: "M480-548.46L333.85-402.31L376-360.16l74-74v178h60v-178l74,74l42.15-42.15L480-548.46ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z",
  check: "M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z",
  schedule: "M618.92-298.92l42.15-42.15L510-492.16V-680H450v212.15L618.92-298.92ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-480Zm0,320q133,0 226.5-93.5T800-480T706.5-706.5T480-800T253.5-706.5T160-480t93.5,226.5T480-160Z",
  close: "M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z",
  add: "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z",
  remove: "M250-450q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H250Z",
  volume_off: "M658.31-195.08q-9.85,6.23-20.08,11.85T617.15-173q-11.15,5.08-23.19,0t-16.5-16.85Q573-201 578.77-212.04t16.92-16.11q5.15-2.38 9.81-4.77t9.42-5.54L471.54-381.85V-282q0,20.46-18.73,28.27t-33.11-6.58L300-380H187.69q-15.46,0-25.81-10.35t-10.35-25.81V-543.84q0-15.46 10.35-25.81T187.69-580h85.69L100.92-752.46q-8.31-8.31-8.5-20.88t8.5-21.27T122-803.31t21.08,8.69L800-137.69q8.31,8.31 8.5,20.88T800-95.54t-21.08,8.69t-21.08-8.69l-99.54-99.54ZM759.23-481q0-82.23-44.19-150.54T596.46-733.46q-11.54-5.46-17-16.31t-1.23-22q4.85-12.15 17.08-16.85t24.77,0.77q90.46,41.08 144.81,123.31T819.23-481q0,38.39-8.88,74.73t-25.65,69.04q-6.85,16.23-19.11,20t-22.81-0.08t-16.35-13.77t0.27-22.31q16.39-29.46 24.46-60.96T759.23-481ZM594.46-609.15q28,21.38 42.54,58T651.54-480q0,8.85-0.96,17.5t-3.5,17.12q-2.77,11.46-13.81,14.5t-19.88-5.81l-35.61-35.61q-5.62-5.62-8.23-12.15t-2.62-13.77v-96.62q0-10.46 9.54-15.19t18,0.88ZM397.69-652.38q-5.62-5.62-5.42-12.85t5.81-12.85l21.62-21.62q14.38-14.38 33.11-6.58T471.54-678v55.69q0,12.46-11.04,17.27t-19.88-4.42l-42.92-42.92ZM411.54-354v-87.85L333.39-520H211.54v80h114l86,86ZM372.46-480.92Z",
  arrow_back: "M294.92-450L522.77-222.15L480-180L180-480L480-780l42.77,42.15L294.92-510H780v60H294.92Z",
  arrow_forward: "M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z",
  monitor: "M263.85-140v-70.77l35.38-35.38H172.31q-30.31,0-51.31-21t-21-51.31V-747.69Q100-778 121-799t51.31-21H787.69Q818-820 839-799t21,51.31v429.23q0,30.31-21,51.31t-51.31,21H660.77l35.38,35.38V-140H263.85ZM172.31-306.15H787.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T787.69-760H172.31q-4.62,0-8.46,3.85T160-747.69v429.23q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-747.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v429.23q0,4.62 0,8.46t0,3.85Z",
  search: "M781.69-136.92L530.46-388.16q-30,24.77-69,38.77t-80.69,14q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L823.84-179.08l-42.15,42.15ZM380.77-395.38q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z",
  folder_off: "M852.92-220.08L800-273V-627.69q0-5.39-3.46-8.85T787.69-640H434l-80-80l-60-60h85.54l80,80H787.69Q818-700 839-679t21,51.31v375.38q0,9.08-1.62,17.23t-5.46,15ZM825.54-49.54L695.08-180H172.31Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H180l60,60H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46H635.08L64.93-810.77l42.15-42.15L868.31-91.69L825.54-49.54ZM395.69-480ZM577-497Z",
  create_new_folder: "M570-330h60v-80h80v-60H630v-80H570v80H490v60h80v80ZM172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H391.92l80,80H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46v80q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z",
  visibility: "M595.58-384.51q47.5-47.59 47.5-115.58T595.49-615.58t-115.58-47.5T364.42-615.49t-47.5,115.58t47.59,115.49t115.58,47.5t115.49-47.59ZM403.5-423.5Q372-455 372-500t31.5-76.5T480-608t76.5,31.5T588-500t-31.5,76.5T480-392t-76.5-31.5ZM228.62-296.12Q115.16-372.23 61.54-500q53.62-127.77 167.02-203.88T479.95-780t251.44,76.11T898.46-500Q844.84-372.23 731.44-296.12T480.05-220T228.62-296.12ZM480-500ZM687.5-339.5Q782-399 832-500Q782-601 687.5-660.5T480-720T272.5-660.5T128-500q50,101 144.5,160.5T480-280t207.5-59.5Z",
  visibility_off: "M630.92-441.08L586-486q9-49.69-28.35-89.35T466-606l-44.92-44.92q13.54-6.08 27.77-9.12T480-663.08q68.08,0 115.58,47.5T643.08-500q0,16.92-3.04,31.54t-9.12,27.38ZM758.15-316.62L714-358q38-29 67.5-63.5T832-500Q782-601 688.5-660.5T480-720q-29,0-57,4t-55,12l-46.61-46.61q37.92-15.08 77.46-22.23T480-780q140.61,0 253.61,77.54T898.46-500q-22.23,53.61-57.42,100.08t-82.88,83.31ZM790.46-85.23L628.62-245.85q-30.77,11.38-68.19,18.62T480-220q-141,0-253.61-77.54T61.54-500q22.15-53 57.23-98.88T196-678.46l-110.77-112l42.15-42.15L832.61-127.39L790.46-85.23ZM238.16-636.31q-31.69,25.23-61.65,60.65T128-500q50,101 143.5,160.5T480-280q27.31,0 54.39-4.62t45.92-9.54L529.69-346q-10.23,4.15-23.69,6.62t-26,2.46q-68.08,0-115.58-47.5T316.92-500q0-12.15 2.46-25.42T326-549.69l-87.85-86.62ZM541-531ZM409.23-465.23Z",
  terminal: "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H787.69Q818-780 839-759t21,51.31v455.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-640H160v387.69q0,4.62 3.85,8.46t8.46,3.85ZM300-294.23L258.23-336l103-104l-104-104L300-585.77L445.77-440L300-294.23ZM490-290v-60H710v60H490Z",
  computer: "M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z",
  help: "M508.5-267.21q11.81-11.83 11.81-28.96t-11.83-28.94t-28.96-11.81t-28.94,11.83t-11.81,28.96t11.83,28.94t28.96,11.81t28.94-11.83Zm-57.27-131.4h56.31q0.77-29.54 8.65-47.19t38.27-46.81q26.38-26.38 40.42-48.73t14.04-52.78q0-51.64-37.11-80.68T484-703.84q-50.08,0-82.88,26.73t-46.81,62.96l51.38,20.61q7.31-19.92 25-38.81t52.54-18.88q35.46,0 52.42,19.42t16.96,42.73q0,20.38-11.62,37.31t-29.62,32.69Q472-483.54 461.62-462.38t-10.38,63.77ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z",
  chevron_right: "M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z",
  keyboard_arrow_down: "M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z",
  inbox: "M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q5.39,0 8.85-3.46t3.46-8.85V-327.69H628.46q-26.15,38-64.96,59t-83.5,21t-83.5-21t-64.96-59H200v115.38q0,5.39 3.46,8.85t8.85,3.46ZM549-329.69q31-22 43-58H760v-360q0-5.39-3.46-8.85T747.69-760H212.31q-5.39,0-8.85,3.46T200-747.69v360H368q12,36 43,58t69,22t69-22ZM212.31-200q-5.39,0-8.85,0T200-200H331.54q26.15,0 64.96,0t83.5,0t83.5,0t64.96,0H760q0,0-3.46,0t-8.85,0H212.31Z"
});

const SVG_NS = "http://www.w3.org/2000/svg";

function createIconSvg(iconId, size = 16, className = "text-secondary-foreground shrink-0") {
  const pathData = ICON_PATHS[iconId];
  if (!pathData) return null;
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("xmlns", SVG_NS);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 -960 960 960");
  svg.setAttribute("fill", "currentColor");
  svg.setAttribute("aria-hidden", "true");
  if (className) svg.setAttribute("class", className);
  const path = document.createElementNS(SVG_NS, "path");
  path.setAttribute("d", pathData);
  svg.appendChild(path);
  return svg;
}

const selTestId = (v) => `[data-${"testid"}="${v}"]`;

const POPUP_BASE_CLASS = "agy-overlay bg-card text-foreground rounded-[12px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px scrollbar-none animate-slideIn origin-[var(--transform-origin)]";
const ITEM_BASE_CLASS = "agy-overlay-item w-full px-2 py-1 text-left text-compact pointer-coarse:min-h-10 pointer-coarse:py-2 pointer-coarse:text-base cursor-pointer data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 outline-none no-focus-ring transition-colors select-none flex items-center gap-1.5 rounded-md";

export const CTX_FILES_MENUS = Object.freeze([
  Object.freeze({
    id: "sidebar_project_row",
    title: "Project options",
    targetSelector: selTestId("project-header"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22792,
    panelRect: Object.freeze({ x: 220, y: 225, w: 224, h: 286 }),
    items: Object.freeze([
      { id: "proj_pin", label: "Pin Project", shortcut: "", iconId: "keep", testId: "group-header-pin-item", actionName: "ctx_files:project.toggle_pin", refAnchor: "main.js:22561,22798", eventId: 2600, kind: "action" },
      { id: "proj_copy_name", label: "Copy Project Name", shortcut: "", iconId: "content_copy", testId: "group-header-copy-item", actionName: "ctx_files:project.copy_name", refAnchor: "main.js:22561,22799", eventId: 2601, kind: "action" },
      { id: "proj_settings", label: "Project Settings", shortcut: "", iconId: "settings", testId: "group-header-settings-item", actionName: "ctx_files:project.open_settings", refAnchor: "main.js:22561,22799", eventId: 2602, kind: "action" },
      { id: "proj_reveal", label: "Reveal in File Manager", shortcut: "", iconId: "folder_open", testId: "group-header-reveal-item", actionName: "ctx_files:project.reveal_in_file_manager", refAnchor: "main.js:22561,22797", eventId: 2603, kind: "action" },
      { id: "proj_open_ide", label: "Open in IDE", shortcut: "", iconId: "open_in_new", testId: "group-header-cider-item", actionName: "ctx_files:project.open_in_ide", refAnchor: "main.js:22562,22797", eventId: 2604, kind: "action" },
      { id: "proj_rename", label: "Rename", shortcut: "", iconId: "edit", testId: "group-header-rename-item", actionName: "ctx_files:project.rename", refAnchor: "main.js:22562", eventId: 2605, kind: "action" },
      { id: "proj_move_up", label: "Move Up", shortcut: "", iconId: "arrow_upward", testId: "group-header-move-up-item", actionName: "ctx_files:project.move_up", refAnchor: "main.js:22562", eventId: 2606, kind: "action" },
      { id: "proj_move_down", label: "Move Down", shortcut: "", iconId: "arrow_downward", testId: "group-header-move-down-item", actionName: "ctx_files:project.move_down", refAnchor: "main.js:22563", eventId: 2607, kind: "action" },
      { id: "proj_archive", label: "Archive Project", shortcut: "", iconId: "archive", testId: "group-header-archive-item", actionName: "ctx_files:project.archive", refAnchor: "main.js:22563,22800", eventId: 2608, kind: "action" },
      { id: "proj_delete", label: "Delete Project", shortcut: "", iconId: "delete", testId: "group-header-delete-item", actionName: "ctx_files:project.delete", refAnchor: "main.js:22563,22800", eventId: 2609, kind: "action", destructive: true }
    ])
  }),

  Object.freeze({
    id: "conversation_row",
    title: "More options",
    targetSelector: '[data-testid^="conversation-row-"]',
    refFile: "parity/reverse/bundles/main.js",
    refLine: 20135,
    panelRect: Object.freeze({ x: 220, y: 225, w: 180, h: 278 }),
    items: Object.freeze([
      { id: "conv_unsnooze", label: "Unsnooze", shortcut: "", iconId: "inbox", testId: "conversation-unsnooze-menu-item", actionName: "ctx_files:conversation.unsnooze", refAnchor: "main.js:20140", eventId: 2700, kind: "action", inboxOnly: true, snoozedOnly: true },
      { id: "conv_resolve", label: "Resolve", shortcut: "", iconId: "check", testId: "conversation-resolve-menu-item", actionName: "ctx_files:conversation.resolve", refAnchor: "main.js:20140", eventId: 2627, kind: "action", inboxOnly: true },
      { id: "conv_snooze", label: "Snooze", shortcut: "", iconId: "schedule", testId: "conversation-snooze-submenu", submenuId: "conv_snooze_submenu", actionName: "ctx_files:conversation.snooze_submenu", refAnchor: "main.js:20140", eventId: 2628, kind: "submenu", inboxOnly: true, hasSubmenu: true },
      { id: "conv_rename", label: "Rename", shortcut: "", iconId: "edit", testId: "conversation-rename-menu-item", actionName: "ctx_files:conversation.rename", refAnchor: "main.js:20144", eventId: 2610, kind: "action" },
      { id: "conv_pin", label: "Pin", shortcut: "Alt+Shift+P", iconId: "keep", testId: "conversation-pin-menu-item", actionName: "ctx_files:conversation.toggle_pin", refAnchor: "main.js:20141", eventId: 2611, kind: "action" },
      { id: "conv_pin_workspace", label: "Pin Entire Project", shortcut: "", iconId: "keep", testId: "conversation-pin-workspace-menu-item", actionName: "ctx_files:conversation.toggle_pin_workspace", refAnchor: "main.js:20141", eventId: 2612, kind: "action" },
      { id: "conv_mark_unread", label: "Mark Unread", shortcut: "", iconId: "mark_chat_unread", testId: "conversation-mark-read-menu-item", actionName: "ctx_files:conversation.toggle_unread", refAnchor: "main.js:20141", eventId: 2613, kind: "action" },
      { id: "conv_move_to_group", label: "Move to Group", shortcut: "", iconId: "folder", testId: "conversation-groups-submenu", submenuId: "conv_group_submenu", actionName: "ctx_files:conversation.move_to_group", refAnchor: "main.js:20116,20144", eventId: 2614, kind: "submenu", hasSubmenu: true },
      { id: "conv_move_to_project", label: "Move to Project", shortcut: "", iconId: "cloud", testId: "conversation-projects-submenu", submenuId: "conv_project_submenu", actionName: "ctx_files:conversation.move_to_project", refAnchor: "main.js:20124,20144", eventId: 2615, kind: "submenu", hasSubmenu: true },
      { id: "conv_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:20144" },
      { id: "conv_open_new_tab", label: "Open in New Tab", shortcut: "", iconId: "open_in_new", testId: "conversation-open-in-new-tab-menu-item", actionName: "ctx_files:conversation.open_in_new_tab", refAnchor: "main.js:20143", eventId: 2616, kind: "action" },
      { id: "conv_copy_link", label: "Copy Link", shortcut: "", iconId: "link", testId: "conversation-copy-link-menu-item", actionName: "ctx_files:conversation.copy_link", refAnchor: "main.js:20142", eventId: 2617, kind: "action" },
      { id: "conv_copy", label: "Copy", shortcut: "", iconId: "content_copy", testId: "conversation-copy-submenu", submenuId: "conv_copy_submenu", actionName: "ctx_files:conversation.copy_submenu", refAnchor: "main.js:20130,20142", eventId: 2618, kind: "submenu", hasSubmenu: true },
      { id: "conv_fork", label: "Fork", shortcut: "", iconId: "fork_left", submenuId: "conv_fork_submenu", actionName: "ctx_files:conversation.fork_submenu", refAnchor: "main.js:20115,20142-20143", eventId: 2619, kind: "submenu", hasSubmenu: true },
      { id: "conv_split", label: "Split", shortcut: "", iconId: "splitscreen_vertical_add", testId: "conversation-split-submenu", submenuId: "conv_split_submenu", actionName: "ctx_files:conversation.split_submenu", refAnchor: "main.js:20127,20143", eventId: 2620, kind: "submenu", hasSubmenu: true },
      { id: "conv_share", label: "Share", shortcut: "", iconId: "link_2", testId: "conversation-share-menu-item", actionName: "ctx_files:conversation.share", refAnchor: "main.js:20143", eventId: 2621, kind: "action" },
      { id: "conv_sep_2", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:20144" },
      { id: "conv_stop", label: "Stop", shortcut: "", iconId: "stop_circle", testId: "conversation-stop-menu-item", actionName: "ctx_files:conversation.stop", refAnchor: "main.js:20144", eventId: 2622, kind: "action" },
      { id: "conv_archive", label: "Archive", shortcut: "Ctrl+Shift+A", iconId: "archive", testId: "conversation-archive-menu-item", actionName: "ctx_files:conversation.archive", refAnchor: "main.js:20144", eventId: 2623, kind: "action" },
      { id: "conv_delete", label: "Delete", shortcut: "", iconId: "delete", testId: "conversation-delete-menu-item", actionName: "ctx_files:conversation.delete", refAnchor: "main.js:20145", eventId: 2624, kind: "action", destructive: true },
      { id: "conv_sep_3", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:20145" },
      { id: "conv_telemetry", label: "Telemetry", shortcut: "", iconId: "visibility", testId: "conversation-telemetry-toggle-row", actionName: "ctx_files:conversation.toggle_telemetry", refAnchor: "main.js:20133-20134,20145", eventId: 2701, kind: "checkbox" },
      { id: "conv_restore", label: "Restore", shortcut: "", iconId: "unarchive", testId: "conversation-restore-menu-item", actionName: "ctx_files:conversation.restore", refAnchor: "main.js:20139", eventId: 2625, kind: "action", archivedOnly: true },
      { id: "conv_delete_perm", label: "Delete", shortcut: "", iconId: "delete", testId: "conversation-delete-menu-item", actionName: "ctx_files:conversation.delete_permanently", refAnchor: "main.js:20139", eventId: 2626, kind: "action", archivedOnly: true, destructive: true }
    ])
  }),

  Object.freeze({
    id: "conv_submenus",
    title: "Conversation Submenus",
    targetSelector: '[data-testid^="conversation-row-"]',
    refFile: "parity/reverse/bundles/main.js",
    refLine: 20115,
    panelRect: Object.freeze({ x: 404, y: 350, w: 210, h: 160 }),
    items: Object.freeze([
      { id: "copy_link", label: "Conversation Link", shortcut: "", testId: "conversation-copy-link", actionName: "ctx_files:copy.conversation_link", refAnchor: "main.js:20130", eventId: 2629, kind: "action" },
      { id: "copy_name", label: "Conversation Name", shortcut: "", testId: "conversation-copy-conversation-name", actionName: "ctx_files:copy.conversation_name", refAnchor: "main.js:20131", eventId: 2630, kind: "action" },
      { id: "copy_id", label: "Conversation ID", shortcut: "", testId: "conversation-copy-conversation-id", actionName: "ctx_files:copy.conversation_id", refAnchor: "main.js:20131", eventId: 2631, kind: "action" },
      { id: "copy_workspace_name", label: "Workspace Name", shortcut: "", testId: "conversation-copy-workspace-name", actionName: "ctx_files:copy.workspace_name", refAnchor: "main.js:20131", eventId: 2632, kind: "action" },
      { id: "copy_project_name", label: "Project Name", shortcut: "", testId: "conversation-copy-project-name", actionName: "ctx_files:copy.project_name", refAnchor: "main.js:20131", eventId: 2633, kind: "action" },
      { id: "fork_current", label: "Fork in Current Folder", shortcut: "", testId: "conversation-fork-fork-in-current-folder", actionName: "ctx_files:fork.current_workspace", refAnchor: "main.js:17674,20115", eventId: 2634, kind: "action" },
      { id: "fork_shared", label: "Fork in Shared Workspace", shortcut: "", testId: "conversation-fork-shared", actionName: "ctx_files:fork.shared_workspace", refAnchor: "main.js:17674,20115", eventId: 2635, kind: "action" },
      { id: "fork_new_workspace", label: "Fork in New Workspace", shortcut: "", testId: "conversation-fork-new-workspace", actionName: "ctx_files:fork.new_workspace", refAnchor: "main.js:17674,20115", eventId: 2636, kind: "action" },
      { id: "split_right", label: "Split Right", shortcut: "Ctrl+\\", testId: "conversation-split-split-right", actionName: "ctx_files:split.right", refAnchor: "main.js:20127", eventId: 2637, kind: "action" },
      { id: "split_down", label: "Split Down", shortcut: "Ctrl+Shift+\\", testId: "conversation-split-split-down", actionName: "ctx_files:split.down", refAnchor: "main.js:20127", eventId: 2638, kind: "action" },
      { id: "split_replace_new", label: "Replace with New", shortcut: "", testId: "conversation-split-replace-with-new", actionName: "ctx_files:split.replace_with_new", refAnchor: "main.js:20128", eventId: 2639, kind: "action" },
      { id: "split_remove", label: "Remove from Split", shortcut: "", testId: "conversation-split-remove-from-split", actionName: "ctx_files:split.remove_from_split", refAnchor: "main.js:20128", eventId: 2640, kind: "action", splitOnly: true },
      { id: "group_new", label: "New Group", shortcut: "", iconId: "add", testId: "conversation-groups-new", actionName: "ctx_files:group_sub.new_group", refAnchor: "main.js:20116", eventId: 2641, kind: "action" },
      { id: "group_remove", label: "Remove from Group", shortcut: "", iconId: "remove", testId: "conversation-groups-remove", actionName: "ctx_files:group_sub.remove_from_group", refAnchor: "main.js:20116", eventId: 2642, kind: "action" },
      { id: "move_proj_new", label: "New Project...", shortcut: "", iconId: "add", testId: "conversation-projects-new", actionName: "ctx_files:proj_sub.new_project", refAnchor: "main.js:20125", eventId: 2643, kind: "action" },
      { id: "move_proj_remove", label: "Remove from Project", shortcut: "", iconId: "remove", testId: "conversation-projects-remove", actionName: "ctx_files:proj_sub.remove_from_project", refAnchor: "main.js:20125", eventId: 2644, kind: "action" },
      { id: "snooze_1h", label: "In 1 hour", shortcut: "", testId: "conversation-snooze-menu-one_hour", actionName: "ctx_files:snooze.one_hour", refAnchor: "main.js:16746", eventId: 2645, kind: "action" },
      { id: "snooze_3h", label: "In 3 hours", shortcut: "", testId: "conversation-snooze-menu-three_hours", actionName: "ctx_files:snooze.three_hours", refAnchor: "main.js:16746", eventId: 2646, kind: "action" },
      { id: "snooze_tomorrow", label: "Tomorrow", shortcut: "", trailing: "9:00 AM", testId: "conversation-snooze-menu-tomorrow", actionName: "ctx_files:snooze.tomorrow", refAnchor: "main.js:16747", eventId: 2647, kind: "action" },
      { id: "snooze_next_week", label: "Next week", shortcut: "", trailing: "Mon 9:00 AM", testId: "conversation-snooze-menu-next_week", actionName: "ctx_files:snooze.next_week", refAnchor: "main.js:16747", eventId: 2648, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "aux_tab",
    title: "Tab Actions",
    targetSelector: ".agy-aux-tab",
    refFile: "parity/reverse/bundles/main.js",
    refLine: 23354,
    panelRect: Object.freeze({ x: 960, y: 42, w: 200, h: 204 }),
    items: Object.freeze([
      { id: "tab_keep_open", label: "Keep Open", shortcut: "", iconId: "keep", testId: "keep-open-tab", actionName: "ctx_files:tab.keep_open", refAnchor: "main.js:23357", eventId: 2649, kind: "action" },
      { id: "tab_pin", label: "Pin Tab", shortcut: "", iconId: "keep", testId: "pin-tab", actionName: "ctx_files:tab.toggle_pin", refAnchor: "main.js:23358", eventId: 2650, kind: "action" },
      { id: "tab_mute", label: "Mute Tab", shortcut: "", iconId: "volume_off", testId: "toggle-mute-tab", actionName: "ctx_files:tab.toggle_mute", refAnchor: "main.js:23358", eventId: 2651, kind: "action" },
      { id: "tab_close", label: "Close Tab", shortcut: "Ctrl+W", iconId: "close", testId: "close-tab", actionName: "ctx_files:tab.close", refAnchor: "main.js:23358", eventId: 2652, kind: "action" },
      { id: "tab_close_others", label: "Close Other Tabs", shortcut: "", iconId: "close", testId: "close-other-tabs", actionName: "ctx_files:tab.close_others", refAnchor: "main.js:23358", eventId: 2653, kind: "action" },
      { id: "tab_close_left", label: "Close Tabs to the Left", shortcut: "", iconId: "arrow_back", testId: "close-tabs-to-the-left", actionName: "ctx_files:tab.close_left", refAnchor: "main.js:23358", eventId: 2654, kind: "action" },
      { id: "tab_close_right", label: "Close Tabs to the Right", shortcut: "", iconId: "arrow_forward", testId: "close-tabs-to-the-right", actionName: "ctx_files:tab.close_right", refAnchor: "main.js:23359", eventId: 2655, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "browser_tab",
    title: "Browser Tab Actions",
    targetSelector: "#agy-browser-tabstrip .agy-tab",
    refFile: "live.js",
    refLine: 11804,
    panelRect: Object.freeze({ x: 260, y: 36, w: 240, h: 360 }),
    items: Object.freeze([
      { id: "btab_unsplit_only", label: "Unsplit to Only This Tab", shortcut: "", iconId: "splitscreen_vertical_add", testId: "btab-unsplit-only", actionName: "ctx_files:browser_tab.unsplit_only", refAnchor: "live.js:11834", eventId: 2656, kind: "action", splitOnly: true },
      { id: "btab_unsplit", label: "Unsplit", shortcut: "", iconId: "splitscreen_vertical_add", testId: "btab-unsplit", actionName: "ctx_files:browser_tab.unsplit", refAnchor: "live.js:11845", eventId: 2657, kind: "action", splitOnly: true },
      { id: "btab_sep_split", label: "", kind: "separator", eventId: 0, refAnchor: "live.js:11852" },
      { id: "btab_rename", label: "Rename", shortcut: "", iconId: "edit", testId: "btab-rename", actionName: "ctx_files:browser_tab.rename", refAnchor: "live.js:11856", eventId: 2658, kind: "action" },
      { id: "btab_unpin", label: "Unpin", shortcut: "", iconId: "keep_off", testId: "btab-unpin", actionName: "ctx_files:browser_tab.unpin", refAnchor: "live.js:11865", eventId: 2659, kind: "action" },
      { id: "btab_duplicate", label: "Duplicate Tab", shortcut: "", iconId: "content_copy", testId: "btab-duplicate", actionName: "ctx_files:browser_tab.duplicate", refAnchor: "live.js:11870", eventId: 2660, kind: "action" },
      { id: "btab_archive", label: "Archive", shortcut: "", iconId: "archive", testId: "btab-archive", actionName: "ctx_files:browser_tab.archive", refAnchor: "live.js:11874", eventId: 2661, kind: "action" },
      { id: "btab_split", label: "Open in Split Pane", shortcut: "", iconId: "splitscreen_vertical_add", testId: "btab-split", actionName: "ctx_files:browser_tab.open_split", refAnchor: "live.js:11885", eventId: 2662, kind: "action" },
      { id: "btab_sep_mon", label: "", kind: "separator", eventId: 0, refAnchor: "live.js:11899" },
      { id: "btab_monitor_1", label: "Move to Monitor 1", shortcut: "", iconId: "monitor", testId: "btab-monitor-1", actionName: "ctx_files:browser_tab.move_monitor_1", refAnchor: "live.js:11901", eventId: 2663, kind: "action" },
      { id: "btab_monitor_2", label: "Move to Monitor 2", shortcut: "", iconId: "monitor", testId: "btab-monitor-2", actionName: "ctx_files:browser_tab.move_monitor_2", refAnchor: "live.js:11914", eventId: 2664, kind: "action" },
      { id: "btab_move_first", label: "Move Active Session First on Type", shortcut: "", iconId: "", testId: "btab-move-first", actionName: "ctx_files:browser_tab.toggle_move_first", refAnchor: "live.js:11930", eventId: 2665, kind: "checkbox" },
      { id: "btab_sep_grp", label: "", kind: "separator", eventId: 0, refAnchor: "live.js:11940" },
      { id: "btab_new_group", label: "New Folder Group...", shortcut: "", iconId: "folder", testId: "btab-new-group", actionName: "ctx_files:browser_tab.new_group", refAnchor: "live.js:11965", eventId: 2666, kind: "action" },
      { id: "btab_ungroup", label: "Ungroup", shortcut: "", iconId: "close", testId: "btab-ungroup", actionName: "ctx_files:browser_tab.ungroup", refAnchor: "live.js:11955", eventId: 2667, kind: "action" },
      { id: "btab_sep_del", label: "", kind: "separator", eventId: 0, refAnchor: "live.js:11988" },
      { id: "btab_delete", label: "Delete", shortcut: "", iconId: "delete", testId: "btab-delete", actionName: "ctx_files:browser_tab.delete", refAnchor: "live.js:11990", eventId: 2668, kind: "action", destructive: true },
      { id: "btab_close_others", label: "Close Other Tabs", shortcut: "", iconId: "close", testId: "btab-close-others", actionName: "ctx_files:browser_tab.close_others", refAnchor: "live.js:11928", eventId: 2669, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "pinned_actions",
    title: "Pinned Actions",
    targetSelector: selTestId("pinned-section-header"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22575,
    panelClass: "surface-glass !w-56",
    panelRect: Object.freeze({ x: 200, y: 195, w: 224, h: 113 }),
    items: Object.freeze([
      { id: "pin_hdr", label: "Sort By", kind: "header", testId: "group-header-sort-label", actionName: "ctx_files:pins.header", refAnchor: "main.js:22566", eventId: 0 },
      { id: "pin_sort_updated", label: "Last Updated", kind: "radio", testId: "group-header-sort-last_updated-item", actionName: "ctx_files:pins.sort_last_updated", refAnchor: "main.js:22560", eventId: 2670 },
      { id: "pin_sort_prompt", label: "Last Prompt", kind: "radio", testId: "group-header-sort-last_user_prompt-item", actionName: "ctx_files:pins.sort_last_prompt", refAnchor: "main.js:22560", eventId: 2671 },
      { id: "pin_sort_manual", label: "Manual Order", kind: "radio", checked: true, testId: "group-header-sort-custom-item", actionName: "ctx_files:pins.sort_manual", refAnchor: "main.js:22560", eventId: 2672 }
    ])
  }),

  Object.freeze({
    id: "conversation_group_header",
    title: "Group Actions",
    targetSelector: selTestId("conversation-group-header"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22569,
    panelClass: "surface-glass !w-56",
    panelRect: Object.freeze({ x: 200, y: 240, w: 224, h: 226 }),
    items: Object.freeze([
      { id: "grp_hdr", label: "Sort By", kind: "header", testId: "group-header-sort-label", actionName: "ctx_files:group.header", refAnchor: "main.js:22566", eventId: 0 },
      { id: "grp_sort_updated", label: "Last Updated", kind: "radio", checked: true, testId: "group-header-sort-last_updated-item", actionName: "ctx_files:group.sort_last_updated", refAnchor: "main.js:22566", eventId: 2673 },
      { id: "grp_sort_prompt", label: "Last Prompt", kind: "radio", testId: "group-header-sort-last_user_prompt-item", actionName: "ctx_files:group.sort_last_prompt", refAnchor: "main.js:22566", eventId: 2674 },
      { id: "grp_sort_manual", label: "Manual Order", kind: "radio", testId: "group-header-sort-custom-item", actionName: "ctx_files:group.sort_manual", refAnchor: "main.js:22566", eventId: 2675 },
      { id: "grp_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:22566" },
      { id: "grp_rename", label: "Rename Group", iconId: "edit", testId: "group-header-rename-item", actionName: "ctx_files:group.rename", refAnchor: "main.js:22569", eventId: 2676, kind: "action" },
      { id: "grp_move_up", label: "Move Up", iconId: "arrow_upward", testId: "group-header-move-up-item", actionName: "ctx_files:group.move_up", refAnchor: "main.js:22569", eventId: 2677, kind: "action" },
      { id: "grp_move_down", label: "Move Down", iconId: "arrow_downward", testId: "group-header-move-down-item", actionName: "ctx_files:group.move_down", refAnchor: "main.js:22569", eventId: 2678, kind: "action" },
      { id: "grp_delete", label: "Delete Group", iconId: "delete", testId: "group-header-delete-item", actionName: "ctx_files:group.delete", refAnchor: "main.js:22569", eventId: 2679, kind: "action", destructive: true }
    ])
  }),

  Object.freeze({
    id: "workspace_picker",
    title: "Search Projects",
    targetSelector: "#csg-composer-workspace-btn",
    refFile: "parity/dom/menus/diffs/11_workspace_picker.json",
    refLine: 1,
    panelRect: Object.freeze({ x: 662, y: 456, w: 248, h: 378 }),
    items: Object.freeze([
      { id: "ws_search", label: "Search Projects", iconId: "search", testId: "workspace-picker-search", actionName: "ctx_files:workspace.search", refAnchor: "11_workspace_picker.json:28", eventId: 2680, kind: "search" },
      { id: "ws_select_project", label: "Current Project", iconId: "folder", checked: true, testId: "workspace-picker-item", actionName: "ctx_files:workspace.select", refAnchor: "11_workspace_picker.json:45", eventId: 2681, kind: "action" },
      { id: "ws_project_settings", label: "Project Settings", iconId: "settings", testId: "workspace-picker-settings", actionName: "ctx_files:workspace.open_settings", refAnchor: "11_workspace_picker.json:55", eventId: 2682, kind: "action" },
      { id: "ws_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "11_workspace_picker.json:271" },
      { id: "ws_new_project", label: "New Project", iconId: "create_new_folder", testId: "workspace-picker-new", actionName: "ctx_files:workspace.new_project", refAnchor: "main.js:20288", eventId: 2683, kind: "action" },
      { id: "ws_sep_2", label: "", kind: "separator", eventId: 0, refAnchor: "11_workspace_picker.json:271" },
      { id: "ws_no_project", label: "No Project", iconId: "folder_off", testId: "workspace-picker-none", actionName: "ctx_files:workspace.no_project", refAnchor: "main.js:20325", eventId: 2684, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "customize_sidebar",
    title: "Customize Sidebar",
    targetSelector: selTestId("customize-sidebar-button"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22611,
    popupTestId: "customize-sidebar-menu",
    panelClass: "surface-glass !w-60",
    panelRect: Object.freeze({ x: 224, y: 195, w: 240, h: 157 }),
    items: Object.freeze([
      { id: "sb_inbox_mode", label: "Inbox Mode", testId: "customize-inbox-mode", actionName: "ctx_files:sidebar.toggle_inbox_mode", refAnchor: "main.js:22614", eventId: 2702, kind: "checkbox" },
      { id: "sb_group_by", label: "Group By", shortcut: "Status", testId: "customize-group-by", submenuId: "sb_group_by_sub", actionName: "ctx_files:sidebar.group_by", refAnchor: "main.js:22614", eventId: 2685, kind: "submenu", hasSubmenu: true },
      { id: "sb_sort_by", label: "Sort By", shortcut: "Last Updated", testId: "filter-sort-by", submenuId: "sb_sort_by_sub", actionName: "ctx_files:sidebar.sort_by", refAnchor: "main.js:22615", eventId: 2686, kind: "submenu", hasSubmenu: true },
      { id: "sb_filters", label: "Filters", testId: "customize-advanced-filters", submenuId: "sb_filters_sub", actionName: "ctx_files:sidebar.filters", refAnchor: "main.js:22598", eventId: 2687, kind: "submenu", hasSubmenu: true },
      { id: "sb_archived_only", label: "Archived Only", testId: "customize-archived-only", actionName: "ctx_files:sidebar.toggle_archived_only", refAnchor: "main.js:22616", eventId: 2688, kind: "checkbox" },
      { id: "sb_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:22616" },
      { id: "sb_advanced", label: "Advanced", testId: "customize-advanced-trigger", actionName: "ctx_files:sidebar.advanced", refAnchor: "main.js:22616-22617", eventId: 2689, kind: "action", isAccordion: true }
    ])
  }),

  Object.freeze({
    id: "sidebar_plugin_row",
    title: "Plugin Actions",
    targetSelector: selTestId("plugin-sidebar-sortable-item"),
    refFile: "parity/reverse/bundles/main.js",
    refLine: 22491,
    panelRect: Object.freeze({ x: 220, y: 160, w: 180, h: 94 }),
    items: Object.freeze([
      { id: "plug_hide", label: "Hide", iconId: "visibility_off", testId: "plugin-sidebar-hide-menu-item", actionName: "ctx_files:plugin.hide", refAnchor: "main.js:22491", eventId: 2690, kind: "action" },
      { id: "plug_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:22492" },
      { id: "plug_move_up", label: "Move Up", iconId: "arrow_upward", testId: "plugin-sidebar-move-up-menu-item", actionName: "ctx_files:plugin.move_up", refAnchor: "main.js:22492", eventId: 2691, kind: "action" },
      { id: "plug_move_down", label: "Move Down", iconId: "arrow_downward", testId: "plugin-sidebar-move-down-menu-item", actionName: "ctx_files:plugin.move_down", refAnchor: "main.js:22492", eventId: 2692, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "sidebar_agent_row",
    title: "Agent Actions",
    targetSelector: '[data-testid^="sidebar-agent-row-"]',
    refFile: "parity/reverse/bundles/main.js",
    refLine: 20234,
    panelRect: Object.freeze({ x: 220, y: 120, w: 180, h: 94 }),
    items: Object.freeze([
      { id: "agent_hide", label: "Hide from Sidebar", iconId: "visibility_off", testId: "sidebar-agent-hide", actionName: "ctx_files:agent.hide", refAnchor: "main.js:20236", eventId: 2693, kind: "action" },
      { id: "agent_sep_1", label: "", kind: "separator", eventId: 0, refAnchor: "main.js:20236" },
      { id: "agent_move_up", label: "Move Up", iconId: "arrow_upward", testId: "sidebar-agent-move-up", actionName: "ctx_files:agent.move_up", refAnchor: "main.js:20236", eventId: 2694, kind: "action" },
      { id: "agent_move_down", label: "Move Down", iconId: "arrow_downward", testId: "sidebar-agent-move-down", actionName: "ctx_files:agent.move_down", refAnchor: "main.js:20237", eventId: 2695, kind: "action" }
    ])
  }),

  Object.freeze({
    id: "electron_window_menu",
    title: "Application Menu",
    targetSelector: "#app-logo-menu-trigger",
    refFile: "parity/reverse/asar/dist/menu.js",
    refLine: 244,
    panelRect: Object.freeze({ x: 8, y: 70, w: 200, h: 124 }),
    items: Object.freeze([
      { id: "file_new_window", label: "New Window", shortcut: "CmdOrCtrl+Shift+N", iconId: "open_in_new", testId: "electron-file-new-window", actionName: "ctx_files:window.new_window", refAnchor: "menu.js:250", eventId: 2696, kind: "action" },
      { id: "file_connect_wsl", label: "Connect to WSL", iconId: "terminal", testId: "electron-file-connect-wsl", submenuId: "wsl_distros", actionName: "ctx_files:window.connect_wsl", refAnchor: "menu.js:319", eventId: 2697, kind: "submenu", hasSubmenu: true },
      { id: "file_reopen_locally", label: "Reopen Locally", iconId: "computer", testId: "electron-file-reopen-locally", actionName: "ctx_files:window.reopen_locally", refAnchor: "menu.js:343", eventId: 2698, kind: "action" },
      { id: "help_docs", label: "Docs", iconId: "help", testId: "electron-help-docs", actionName: "ctx_files:window.open_docs", refAnchor: "menu.js:285", eventId: 2699, kind: "action" }
    ])
  })
]);

export function findCtxFilesMenu(id) {
  return CTX_FILES_MENUS.find((m) => m.id === id) || null;
}

export function findCtxFilesItem(eventId) {
  for (const m of CTX_FILES_MENUS) {
    for (const item of m.items) {
      if (item.eventId === eventId) return item;
    }
  }
  return null;
}

export function createCtxFilesState() {
  return {
    openMenuId: null,
    activeTargetId: "",
    activeWorkspace: "",
    searchQuery: "",
    renameBuffer: "",
    clipboardText: "",
    activeGroup: "",
    activeWslDistro: "",
    lastRoute: "",
    inboxMode: false,
    projectPinned: false,
    projectArchived: false,
    projectDeleted: false,
    projectOrder: 1,
    convPinned: false,
    convWorkspacePinned: false,
    convUnread: false,
    convArchived: false,
    convDeleted: 0,
    convStopped: false,
    convResolved: false,
    convInboxSnoozed: false,
    convSnoozeHours: 0,
    convSplitCount: 1,
    convForkMode: 0,
    convShared: false,
    convTelemetryEnabled: true,
    tabCount: 5,
    tabActiveIndex: 2,
    tabPinned: false,
    tabMuted: false,
    tabKeepOpen: false,
    tabMonitor: 1,
    tabMoveFirstOnType: false,
    tabGrouped: false,
    pinsSortMode: "manual",
    groupSortMode: "last_updated",
    groupOrder: 1,
    groupDeleted: false,
    sidebarInboxMode: false,
    sidebarGroupBy: "status",
    sidebarSortBy: "last_updated",
    sidebarFilterMask: 0,
    sidebarArchivedOnly: false,
    sidebarAdvancedOpen: false,
    pluginHidden: false,
    pluginOrder: 1,
    agentHidden: false,
    agentOrder: 1,
    newWindowCount: 0,
    newTabCount: 0,
    openSubmenuId: null,
    lastEventId: 0,
    lastAction: "",
    dispatchCount: 0
  };
}

const GROUP_BY_CYCLE = ["project", "repo", "env", "status", "none"];
const SORT_BY_CYCLE = ["last_updated", "last_prompt", "manual"];

function buildConversationUrl(id) {
  const origin =
    typeof window !== "undefined" &&
    window.location &&
    (window.location.protocol === "https:" || window.location.protocol === "http:") &&
    window.location.origin &&
    window.location.origin !== "null"
      ? window.location.origin
      : "";
  return `${origin}/c/${encodeURIComponent(id)}`;
}

export function dispatchCtxFilesAction(state, eventId, payload = "") {
  const item = findCtxFilesItem(eventId);
  if (!state || !item) return null;
  const p = payload || state.activeTargetId || "default";

  switch (eventId) {
    case 2600: state.projectPinned = !state.projectPinned; break;
    case 2601: state.clipboardText = p; break;
    case 2602: state.lastRoute = "/settings/project"; break;
    case 2603: state.lastRoute = "ipc:reveal-in-file-manager"; break;
    case 2604: state.lastRoute = "ipc:open-in-ide"; break;
    case 2605: state.renameBuffer = p; break;
    case 2606: if (state.projectOrder > 0) state.projectOrder--; break;
    case 2607: state.projectOrder++; break;
    case 2608: state.projectArchived = true; break;
    case 2609: state.projectDeleted = true; break;

    case 2610: state.renameBuffer = p; break;
    case 2611: state.convPinned = !state.convPinned; break;
    case 2612: state.convWorkspacePinned = !state.convWorkspacePinned; break;
    case 2613: state.convUnread = !state.convUnread; break;
    case 2614: state.openSubmenuId = "conv_group_submenu"; state.activeGroup = p; break;
    case 2615: state.openSubmenuId = "conv_project_submenu"; state.activeWorkspace = p; break;
    case 2616: state.newTabCount++; state.lastRoute = "/c/new-tab"; break;
    case 2617: state.clipboardText = buildConversationUrl(p); break;
    case 2618: state.openSubmenuId = "conv_copy_submenu"; break;
    case 2619: state.openSubmenuId = "conv_fork_submenu"; break;
    case 2620: state.openSubmenuId = "conv_split_submenu"; break;
    case 2621: state.convShared = true; state.lastRoute = "ipc:conversation.share"; break;
    case 2622: state.convStopped = true; break;
    case 2623: state.convArchived = true; break;
    case 2624: state.convDeleted = 1; break;
    case 2625: state.convArchived = false; break;
    case 2626: state.convDeleted = 2; break;
    case 2627: state.convResolved = !state.convResolved; break;
    case 2628: state.openSubmenuId = "conv_snooze_submenu"; break;

    case 2629: state.clipboardText = buildConversationUrl(p); break;
    case 2630: state.clipboardText = p; break;
    case 2631: state.clipboardText = p; break;
    case 2632: state.clipboardText = state.activeWorkspace; break;
    case 2633: state.clipboardText = state.activeWorkspace; break;
    case 2634: state.convForkMode = 1; state.lastRoute = "ipc:conversation.fork.current"; break;
    case 2635: state.convForkMode = 2; state.lastRoute = "ipc:conversation.fork.shared"; break;
    case 2636: state.convForkMode = 3; state.lastRoute = "ipc:conversation.fork.new"; break;
    case 2637: state.convSplitCount++; state.lastRoute = "split:horizontal"; break;
    case 2638: state.convSplitCount++; state.lastRoute = "split:vertical"; break;
    case 2639: state.lastRoute = "split:replace_new"; break;
    case 2640: if (state.convSplitCount > 1) state.convSplitCount--; break;
    case 2641: state.activeGroup = p; break;
    case 2642: state.activeGroup = ""; break;
    case 2643: state.lastRoute = "ipc:project.create"; break;
    case 2644: state.activeWorkspace = "outside-of-project"; break;
    case 2645: state.convSnoozeHours = 1; state.convInboxSnoozed = true; break;
    case 2646: state.convSnoozeHours = 3; state.convInboxSnoozed = true; break;
    case 2647: state.convSnoozeHours = 24; state.convInboxSnoozed = true; break;
    case 2648: state.convSnoozeHours = 168; state.convInboxSnoozed = true; break;

    case 2649: state.tabKeepOpen = true; break;
    case 2650: state.tabPinned = !state.tabPinned; break;
    case 2651: state.tabMuted = !state.tabMuted; break;
    case 2652: if (state.tabCount > 0) state.tabCount--; break;
    case 2653: state.tabCount = 1; state.tabActiveIndex = 0; break;
    case 2654:
      if (state.tabActiveIndex > 0 && state.tabCount > state.tabActiveIndex) {
        state.tabCount -= state.tabActiveIndex;
        state.tabActiveIndex = 0;
      }
      break;
    case 2655:
      if (state.tabCount > state.tabActiveIndex + 1) {
        state.tabCount = state.tabActiveIndex + 1;
      }
      break;

    case 2656: state.convSplitCount = 1; state.lastRoute = "/c/focus-only"; break;
    case 2657: if (state.convSplitCount > 1) state.convSplitCount--; break;
    case 2658: state.renameBuffer = p; break;
    case 2659: state.convPinned = false; break;
    case 2660: if (state.tabCount < 16) state.tabCount++; break;
    case 2661: state.convArchived = true; break;
    case 2662: state.convSplitCount++; break;
    case 2663: state.tabMonitor = 1; break;
    case 2664: state.tabMonitor = 2; break;
    case 2665: state.tabMoveFirstOnType = !state.tabMoveFirstOnType; break;
    case 2666: state.tabGrouped = true; state.activeGroup = p; break;
    case 2667: state.tabGrouped = false; state.activeGroup = ""; break;
    case 2668: state.convDeleted = 1; if (state.tabCount > 0) state.tabCount--; break;
    case 2669: state.tabCount = 1; state.tabActiveIndex = 0; break;

    case 2670: state.pinsSortMode = "last_updated"; break;
    case 2671: state.pinsSortMode = "last_prompt"; break;
    case 2672: state.pinsSortMode = "manual"; break;

    case 2673: state.groupSortMode = "last_updated"; break;
    case 2674: state.groupSortMode = "last_prompt"; break;
    case 2675: state.groupSortMode = "manual"; break;
    case 2676: state.renameBuffer = p; break;
    case 2677: if (state.groupOrder > 0) state.groupOrder--; break;
    case 2678: state.groupOrder++; break;
    case 2679: state.groupDeleted = true; break;

    case 2680: state.searchQuery = p; break;
    case 2681: state.activeWorkspace = p; break;
    case 2682: state.lastRoute = "/settings/project"; break;
    case 2683: state.lastRoute = "ipc:dialog.open-folder"; break;
    case 2684: state.activeWorkspace = "outside-of-project"; break;

    case 2685: {
      const idx = GROUP_BY_CYCLE.indexOf(state.sidebarGroupBy);
      state.sidebarGroupBy = GROUP_BY_CYCLE[(idx + 1) % GROUP_BY_CYCLE.length];
      break;
    }
    case 2686: {
      const idx = SORT_BY_CYCLE.indexOf(state.sidebarSortBy);
      state.sidebarSortBy = SORT_BY_CYCLE[(idx + 1) % SORT_BY_CYCLE.length];
      break;
    }
    case 2687: state.sidebarFilterMask ^= 1; break;
    case 2688: state.sidebarArchivedOnly = !state.sidebarArchivedOnly; break;
    case 2689: state.sidebarAdvancedOpen = !state.sidebarAdvancedOpen; break;

    case 2690: state.pluginHidden = true; break;
    case 2691: if (state.pluginOrder > 0) state.pluginOrder--; break;
    case 2692: state.pluginOrder++; break;

    case 2693: state.agentHidden = true; break;
    case 2694: if (state.agentOrder > 0) state.agentOrder--; break;
    case 2695: state.agentOrder++; break;

    case 2696: state.newWindowCount++; state.lastRoute = "ipc:menu:new-window"; break;
    case 2697: state.activeWslDistro = p; state.lastRoute = "ipc:wsl:connect"; break;
    case 2698: state.activeWslDistro = ""; state.lastRoute = "ipc:wsl:reopen-local"; break;
    case 2699: state.lastRoute = "https://antigravity.google/docs"; break;
    case 2700: state.convInboxSnoozed = false; state.convSnoozeHours = 0; break;
    case 2701: state.convTelemetryEnabled = !state.convTelemetryEnabled; break;
    case 2702: state.sidebarInboxMode = !state.sidebarInboxMode; state.inboxMode = state.sidebarInboxMode; break;
    default:
      return null;
  }

  state.lastEventId = eventId;
  state.lastAction = item.actionName;
  state.dispatchCount++;

  if (typeof window !== "undefined") {
    if (typeof window.CsgCtxFilesDispatch === "function") {
      window.CsgCtxFilesDispatch({ eventId, actionName: item.actionName, payload: p, state });
    }
    if (typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:ctx-files-action", {
        detail: { eventId, actionName: item.actionName, payload: p }
      }));
    }
  }
  return { eventId, actionName: item.actionName, payload: p };
}

export function attachCtxFilesMenus(rootEl, state = createCtxFilesState()) {
  if (typeof document === "undefined" || !rootEl) return () => {};
  let activePortal = null;
  let activeSubPortal = null;

  const SUBMENU_ITEMS = {
    conv_copy_submenu: [2629, 2630, 2631, 2632, 2633],
    conv_fork_submenu: [2634],
    conv_split_submenu: [2637, 2638, 2639, 2640],
    conv_group_submenu: [2641, 2642],
    conv_project_submenu: [2643, 2644],
    conv_snooze_submenu: [2645, 2646, 2647, 2648],
    sb_group_by_sub: [2685],
    sb_sort_by_sub: [2686],
    sb_filters_sub: [2687],
    wsl_distros: [2697, 2698]
  };

  function closeSubPanel() {
    if (activeSubPortal) {
      activeSubPortal.remove();
      activeSubPortal = null;
    }
    state.openSubmenuId = null;
  }

  function closePanel() {
    closeSubPanel();
    if (activePortal) {
      activePortal.remove();
      activePortal = null;
    }
    state.openMenuId = null;
  }

  function resolveItemChecked(item) {
    switch (item.id) {
      case "pin_sort_updated": return state.pinsSortMode === "last_updated";
      case "pin_sort_prompt": return state.pinsSortMode === "last_prompt";
      case "pin_sort_manual": return state.pinsSortMode === "manual";
      case "grp_sort_updated": return state.groupSortMode === "last_updated";
      case "grp_sort_prompt": return state.groupSortMode === "last_prompt";
      case "grp_sort_manual": return state.groupSortMode === "manual";
      case "btab_move_first": return Boolean(state.tabMoveFirstOnType);
      case "sb_archived_only": return Boolean(state.sidebarArchivedOnly);
      case "sb_inbox_mode": return Boolean(state.sidebarInboxMode);
      case "conv_telemetry": return Boolean(state.convTelemetryEnabled);
      default: return Boolean(item.checked);
    }
  }

  function resolveItemLabel(item) {
    if (item.id === "conv_pin") {
      return state.convPinned ? "Unpin" : "Pin";
    }
    if (item.id === "ws_select_project") {
      return state.activeWorkspace || item.label;
    }
    return item.label;
  }

  function resolveItemIcon(item) {
    if (item.id === "conv_pin") {
      return state.convPinned ? "keep_off" : "keep";
    }
    if (item.id === "conv_telemetry") {
      return state.convTelemetryEnabled ? "visibility" : "visibility_off";
    }
    return item.iconId || "";
  }

  function isItemVisible(menuId, item) {
    if (menuId === "conversation_row" && state.convArchived) {
      return Boolean(item.archivedOnly);
    }
    if (item.archivedOnly) return false;
    if (item.inboxOnly && !state.inboxMode) return false;
    if (item.snoozedOnly && !state.convInboxSnoozed) return false;
    if (item.id === "conv_snooze" && state.convInboxSnoozed) return false;
    if (item.splitOnly && !(state.convSplitCount > 1)) return false;
    return true;
  }

  function filterMenuItems(menuId, items) {
    const visible = items.filter((item) => isItemVisible(menuId, item));
    const cleaned = [];
    for (const item of visible) {
      if (item.kind === "separator") {
        if (cleaned.length === 0 || cleaned[cleaned.length - 1].kind === "separator") continue;
      }
      cleaned.push(item);
    }
    while (cleaned.length > 0 && cleaned[cleaned.length - 1].kind === "separator") {
      cleaned.pop();
    }
    return cleaned;
  }

  function createPortalWrapper(x, y, extraAttrs = {}) {
    const portal = document.createElement("div");
    portal.className = "z-[8000]";
    portal.setAttribute("role", "presentation");
    portal.style.position = "fixed";
    portal.style.left = `${x}px`;
    portal.style.top = `${y}px`;
    for (const [k, v] of Object.entries(extraAttrs)) {
      portal.setAttribute(k, v);
    }
    return portal;
  }

  function renderMenuItem(item, { isSubmenu = false } = {}) {
    if (item.kind === "separator") {
      const sep = document.createElement("div");
      sep.setAttribute("data-orientation", "horizontal");
      sep.setAttribute("role", "separator");
      sep.setAttribute("aria-orientation", "horizontal");
      sep.className = "h-px my-1 bg-border -mx-1";
      return sep;
    }

    if (item.kind === "header") {
      const hdr = document.createElement("div");
      hdr.setAttribute("role", "presentation");
      hdr.className = "text-sm px-2 pb-1 text-muted-foreground font-medium select-none";
      hdr.textContent = item.label;
      return hdr;
    }

    if (item.kind === "search") {
      const wrap = document.createElement("div");
      wrap.className = "px-2 py-1.5 border-b border-border";
      const inp = document.createElement("input");
      inp.type = "text";
      inp.placeholder = item.label;
      inp.className = "w-full bg-transparent text-compact text-foreground placeholder:text-muted-foreground outline-none";
      if (item.testId) inp.setAttribute("data-testid", item.testId);
      inp.addEventListener("input", () => {
        dispatchCtxFilesAction(state, item.eventId, inp.value);
      });
      wrap.appendChild(inp);
      return wrap;
    }

    const isCheckable = item.kind === "radio" || item.kind === "checkbox";
    const isChecked = isCheckable ? resolveItemChecked(item) : false;
    const isSubmenuTrigger = Boolean(item.hasSubmenu && item.submenuId);
    const isAccordion = Boolean(item.isAccordion);

    const el = document.createElement("div");
    el.setAttribute("role", item.kind === "radio" ? "menuitemradio" : item.kind === "checkbox" ? "menuitemcheckbox" : "menuitem");
    el.setAttribute("tabindex", "-1");
    if (item.testId) el.setAttribute("data-testid", item.testId);
    if (isSubmenuTrigger) {
      el.setAttribute("aria-haspopup", "menu");
      el.setAttribute("aria-expanded", "false");
    }
    if (isAccordion) {
      el.setAttribute("aria-expanded", String(Boolean(state.sidebarAdvancedOpen)));
    }
    if (isCheckable) {
      el.setAttribute("aria-checked", String(isChecked));
      el.setAttribute(isChecked ? "data-checked" : "data-unchecked", "");
    }

    const variantClass = item.destructive
      ? "text-destructive focus:bg-destructive/10 focus:text-destructive"
      : "focus:bg-secondary focus:text-foreground";
    const layoutClass = isSubmenuTrigger || isAccordion || isCheckable ? "justify-between" : "";
    el.className = [ITEM_BASE_CLASS, variantClass, layoutClass].filter(Boolean).join(" ");

    const iconId = resolveItemIcon(item);
    const labelText = resolveItemLabel(item);

    if (isSubmenuTrigger) {
      const inner = document.createElement("div");
      inner.className = "flex items-center gap-1.5 min-w-0";
      if (iconId) {
        const iconSpan = document.createElement("span");
        iconSpan.className = "shrink-0 flex items-center";
        const svg = createIconSvg(iconId, 16, "text-secondary-foreground shrink-0");
        if (svg) iconSpan.appendChild(svg);
        inner.appendChild(iconSpan);
      }
      const lbl = document.createElement("span");
      lbl.className = "truncate";
      lbl.textContent = labelText;
      inner.appendChild(lbl);
      el.appendChild(inner);

      const chevron = createIconSvg("chevron_right", 16, "shrink-0 text-muted-foreground ml-auto");
      if (chevron) el.appendChild(chevron);
    } else if (isAccordion) {
      const lbl = document.createElement("span");
      lbl.className = "truncate";
      lbl.textContent = labelText;
      el.appendChild(lbl);

      const arrowWrap = document.createElement("span");
      arrowWrap.className = "ml-auto flex shrink-0 pl-1 opacity-60";
      const arrowClass = state.sidebarAdvancedOpen
        ? "transition-transform duration-150 rotate-180"
        : "transition-transform duration-150";
      const arrowSvg = createIconSvg("keyboard_arrow_down", 14, arrowClass);
      if (arrowSvg) arrowWrap.appendChild(arrowSvg);
      el.appendChild(arrowWrap);
    } else {
      if (iconId) {
        const iconSpan = document.createElement("span");
        iconSpan.className = "shrink-0 flex items-center";
        const iconColor = item.destructive ? "text-destructive shrink-0" : "text-secondary-foreground shrink-0";
        const svg = createIconSvg(iconId, 16, iconColor);
        if (svg) iconSpan.appendChild(svg);
        el.appendChild(iconSpan);
      }

      const lbl = document.createElement("span");
      lbl.className = "truncate";
      lbl.textContent = labelText;
      el.appendChild(lbl);

      if (item.trailing) {
        const tr = document.createElement("span");
        tr.className = "ml-auto pl-4 text-sm text-muted-foreground shrink-0 tabular-nums";
        tr.textContent = item.trailing;
        el.appendChild(tr);
      } else if (item.shortcut) {
        const sc = document.createElement("span");
        sc.className = "ml-auto pl-4 text-sm text-muted-foreground shrink-0";
        sc.textContent = item.shortcut;
        el.appendChild(sc);
      }

      if (isCheckable && isChecked) {
        const chkWrap = document.createElement("span");
        chkWrap.setAttribute("data-checked", "");
        chkWrap.setAttribute("aria-hidden", "true");
        chkWrap.className = "ml-auto shrink-0";
        const chkSvg = createIconSvg("check", 14, "shrink-0");
        if (chkSvg) chkWrap.appendChild(chkSvg);
        el.appendChild(chkWrap);
      }
    }

    if (isSubmenuTrigger && !isSubmenu) {
      el.addEventListener("pointerenter", () => {
        openSubmenu(item.submenuId, el);
      });
    }

    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      dispatchCtxFilesAction(state, item.eventId, state.activeTargetId);
      if (isSubmenuTrigger && !isSubmenu) {
        openSubmenu(item.submenuId, el);
      } else if (isAccordion) {
        el.setAttribute("aria-expanded", String(Boolean(state.sidebarAdvancedOpen)));
      } else {
        closePanel();
      }
    });

    return el;
  }

  function renderMenuItems(container, items, opts = {}) {
    for (const item of items) {
      container.appendChild(renderMenuItem(item, opts));
    }
  }

  function openSubmenu(submenuId, anchorEl) {
    closeSubPanel();
    const ids = SUBMENU_ITEMS[submenuId];
    if (!ids || !ids.length) return;
    state.openSubmenuId = submenuId;

    const r = anchorEl.getBoundingClientRect();
    const rawSubLeft = r.right - 4;
    const rawSubTop = r.top - 4;
    const left = Math.max(4, Math.min(rawSubLeft, (window.innerWidth || 1280) - 216));
    const top = Math.max(4, Math.min(rawSubTop, (window.innerHeight || 720) - 180));
    const subSide = left < rawSubLeft - 8 ? "left" : "right";
    const subOrigin = (subSide === "left" ? "right " : "left ") + (top < rawSubTop - 8 ? "bottom" : "top");
    const portal = createPortalWrapper(left, top, {
      "data-side": subSide,
      "data-align": top < rawSubTop - 8 ? "end" : "start",
      "data-nested": ""
    });

    const sub = document.createElement("div");
    sub.setAttribute("role", "menu");
    sub.setAttribute("aria-orientation", "vertical");
    sub.setAttribute("tabindex", "-1");
    sub.setAttribute("data-side", subSide);
    sub.setAttribute("data-align", top < rawSubTop - 8 ? "end" : "start");
    sub.setAttribute("data-nested", "");
    sub.setAttribute("data-open", "");
    sub.setAttribute("data-testid", "context-menu-submenu-popup");
    sub.style.setProperty("--transform-origin", subOrigin);
    sub.style.transformOrigin = subOrigin;
    sub.className = POPUP_BASE_CLASS;
    sub.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });

    const subItems = filterMenuItems(
      submenuId,
      ids.map((evId) => findCtxFilesItem(evId)).filter(Boolean)
    );
    renderMenuItems(sub, subItems, { isSubmenu: true });

    portal.appendChild(sub);
    document.body.appendChild(portal);
    activeSubPortal = portal;
  }

  function openMenu(menuDef, x, y, targetId) {
    closePanel();
    state.openMenuId = menuDef.id;
    state.activeTargetId = targetId || "";

    const left = Math.max(4, Math.min(x, (window.innerWidth || 1280) - menuDef.panelRect.w - 8));
    const top = Math.max(4, Math.min(y, (window.innerHeight || 720) - menuDef.panelRect.h - 8));
    const rootSide = top < y - 8 ? "top" : "bottom";
    const rootOrigin = (rootSide === "top" ? "bottom " : "top ") + (left < x - 8 ? "right" : "left");
    const portal = createPortalWrapper(left, top, {
      "data-side": rootSide,
      "data-align": left < x - 8 ? "end" : "start"
    });

    const panel = document.createElement("div");
    panel.setAttribute("role", "menu");
    panel.setAttribute("aria-orientation", "vertical");
    panel.setAttribute("tabindex", "-1");
    panel.setAttribute("data-side", rootSide);
    panel.setAttribute("data-align", left < x - 8 ? "end" : "start");
    panel.setAttribute("data-open", "");
    panel.setAttribute("data-testid", menuDef.popupTestId || "context-menu-popup");
    panel.style.setProperty("--transform-origin", rootOrigin);
    panel.style.transformOrigin = rootOrigin;
    panel.className = menuDef.panelClass ? `${POPUP_BASE_CLASS} ${menuDef.panelClass}` : POPUP_BASE_CLASS;
    panel.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    });

    const filteredItems = filterMenuItems(menuDef.id, menuDef.items);
    renderMenuItems(panel, filteredItems, { isSubmenu: false });

    portal.appendChild(panel);
    document.body.appendChild(portal);
    activePortal = portal;
  }

  function onContextMenu(ev) {
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    for (const menuDef of CTX_FILES_MENUS) {
      if (menuDef.id === "conv_submenus") continue;
      const match = target.closest(menuDef.targetSelector);
      if (match) {
        ev.preventDefault();
        ev.stopPropagation();
        const tid = match.getAttribute("data-cascade-id") || match.getAttribute("data-tab-id") || match.getAttribute("data-project-id") || match.id || "";
        openMenu(menuDef, ev.clientX, ev.clientY, tid);
        return;
      }
    }
  }

  function onDocPointerDown(ev) {
    const insideMain = activePortal && ev.target instanceof Node && activePortal.contains(ev.target);
    const insideSub = activeSubPortal && ev.target instanceof Node && activeSubPortal.contains(ev.target);
    if (activePortal && !insideMain && !insideSub) {
      closePanel();
    }
  }

  function matchAccelerator(ev) {
    const mod = ev.ctrlKey || ev.metaKey;
    const key = (ev.key || "").toLowerCase();
    if (ev.altKey && ev.shiftKey && !mod && key === "p") return 2611;
    if (mod && ev.shiftKey && !ev.altKey && key === "a") return 2623;
    if (mod && !ev.shiftKey && !ev.altKey && (ev.key === "\\" || ev.code === "Backslash")) return 2637;
    if (mod && ev.shiftKey && !ev.altKey && (ev.key === "|" || ev.key === "\\" || ev.code === "Backslash")) return 2638;
    return 0;
  }

  function onDocKeyDown(ev) {
    if (ev.key === "Escape" && activePortal) {
      closePanel();
      return;
    }
    const accelEventId = matchAccelerator(ev);
    if (accelEventId) {
      ev.preventDefault();
      dispatchCtxFilesAction(state, accelEventId, state.activeTargetId || "accelerator");
      if (activePortal) closePanel();
    }
  }

  const CLICK_TRIGGER_MENU_IDS = new Set([
    "workspace_picker",
    "customize_sidebar",
    "pinned_actions",
    "electron_window_menu"
  ]);

  function onTriggerClick(ev) {
    const target = ev.target instanceof Element ? ev.target : null;
    if (!target) return;
    for (const menuDef of CTX_FILES_MENUS) {
      if (!CLICK_TRIGGER_MENU_IDS.has(menuDef.id)) continue;
      const match = target.closest(menuDef.targetSelector);
      if (match) {
        ev.preventDefault();
        ev.stopPropagation();
        if (state.openMenuId === menuDef.id) {
          closePanel();
          return;
        }
        const rect = match.getBoundingClientRect();
        openMenu(menuDef, rect.left, rect.bottom + 4, match.id || menuDef.id);
        return;
      }
    }
  }

  rootEl.addEventListener("contextmenu", onContextMenu);
  rootEl.addEventListener("click", onTriggerClick);
  document.addEventListener("pointerdown", onDocPointerDown);
  document.addEventListener("keydown", onDocKeyDown);

  return () => {
    closePanel();
    rootEl.removeEventListener("contextmenu", onContextMenu);
    rootEl.removeEventListener("click", onTriggerClick);
    document.removeEventListener("pointerdown", onDocPointerDown);
    document.removeEventListener("keydown", onDocKeyDown);
  };
}

if (typeof window !== "undefined") {
  window.CsgCtxFiles = {
    CTX_FILES_SURFACE_ID,
    CTX_FILES_EVENT_BASE,
    CTX_FILES_EVENT_LAST,
    CTX_FILES_Z_INDEX,
    CTX_FILES_TOKENS,
    CTX_FILES_SURFACE_NODES,
    CTX_FILES_MENUS,
    findCtxFilesMenu,
    findCtxFilesItem,
    createCtxFilesState,
    dispatchCtxFilesAction,
    attachCtxFilesMenus
  };
}
