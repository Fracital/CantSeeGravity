/*
 * Data-driven Workbench Sidebar & Activity Rail controller for web/ui/sidebar/.
 * Grounded in parity/dom/{live_dom.json,geometry.json,controls.json},
 * parity/css/custom_properties.json, and parity/reverse/bundles/main.js.
 * Zero npm/npx, zero idle timers, coordinates with @ui-shell (shell_hydrate.js).
 */

export const SIDEBAR_EVENTS = {
  toggleSidebar: 2101,
  openSearch: 2102,
  newConversation: 2103,
  navAutomations: 2104,
  navPlugins: 2105,
  togglePinned: 2106,
  pinnedActions: 2107,
  customizeMenu: 2108,
  toggleUnread: 2109,
  addProject: 2110,
  selectRow: 2111,
  archiveRow: 2112,
  rowMoreOptions: 2113,
  openSettings: 2114,
  resizeSash: 2115,
  toggleAuxSidebar: 2116,
  sortLastUpdated: 2117,
  sortLastPrompt: 2118,
  sortCustom: 2119,
  filterActivity: 2120,
  toggleAgentsShow: 2121,
  manageAgents: 2122,
  dismissOverlay: 2123,
  toggleOverview: 2124,
  selectProject: 2125,
  conversationsAdd: 2126,
  toggleProfileMenu: 2127,
  switchAccount: 2128,
  addProjectFolder: 2129,
  confirmNewProject: 2130,
};

const J2W_SIDEBAR_NODE = Object.freeze({
  projectToggle: 401,
  conversationSelect: 402,
  projectShowMore: 403,
  newConversation: 404,
});
const J2W_EV_CLICK = 1 << 1;

export const SIDEBAR_SURFACE_ID = 6; /* CSG_SURF_ID_SIDEBAR in src/web/csg_uikit.h */

export function shouldUseCustomSidebar() {
  try {
    return (
      typeof window !== "undefined" &&
      Boolean(window.CSGVdomApplier?.shouldUseCustom?.("sidebar"))
    );
  } catch (_) {
    return false;
  }
}

function mountCustomSidebarSlot(hostEl, options = {}) {
  if (!hostEl || typeof document === "undefined") return;
  const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
  if (!applier || typeof applier.mountSurface !== "function") return;
  let slot = document.getElementById("csg-vdom-sidebar-slot");
  if (!slot) {
    slot = document.createElement("div");
    slot.id = "csg-vdom-sidebar-slot";
    slot.setAttribute("data-csg-vdom-slot", "sidebar");
    slot.setAttribute("aria-hidden", "true");
    slot.hidden = true;
    (document.body || hostEl).appendChild(slot);
  }
  const mountRoot =
    slot.shadowRoot ||
    (typeof slot.attachShadow === "function"
      ? slot.attachShadow({ mode: "open" })
      : slot);
  hostEl.dataset.csgRenderMode = "custom";
  Promise.resolve(
    applier.mountSurface(SIDEBAR_SURFACE_ID, mountRoot, {
      bindEvents: false,
      ...options,
    })
  )
    .then((res) => {
      if (slot && res && typeof res.opsApplied === "number") {
        slot.dataset.csgVdomOps = String(res.opsApplied);
        slot.dataset.csgVdomIsolated = res.usedIsolatedExport ? "1" : "0";
      }
    })
    .catch(() => {
      if (slot) slot.dataset.csgVdomOps = "0";
    });
}

function dispatchSidebarJs2Wasm(nodeId, eventMask, payload) {
  try {
    const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
    if (!client || typeof client.dispatchEvent !== "function") return;
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
    Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
  } catch {}
}

/* Complete untruncated SVG paths extracted verbatim from parity/reverse/bundles/main.js */
export const SIDEBAR_ICONS = {
  add: {
    viewBox: "0 -960 960 960",
    paths: [
      "M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z",
    ],
  },
  schedule: {
    viewBox: "0 -960 960 960",
    paths: [
      "M510-492.15V-650q0-12.75-8.63-21.37T479.99-680t-21.37,8.62T450-650v167.08q0,7.06 2.62,13.69T460.85-457l137,137q8.31,8.31 20.88,8.5T640-320t8.69-21.08T640-362.15l-130-130ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-480Zm0,320q133,0 226.5-93.5T800-480T706.5-706.5T480-800T253.5-706.5T160-480t93.5,226.5T480-160Z",
    ],
  },
  plugins: {
    viewBox: "0 -960 960 960",
    paths: [
      "M166.15-530q-15.37,0-25.76-10.39T130-566.15V-793.85q0-15.37 10.39-25.76T166.15-830H393.85q15.37,0 25.76,10.39T430-793.85v227.69q0,15.37-10.39,25.76T393.85-530H166.15ZM190-770v180V-770ZM566.15-530q-15.37,0-25.76-10.39T530-566.15V-793.85q0-15.37 10.39-25.76T566.15-830H793.85q15.37,0 25.76,10.39T830-793.85v227.69q0,15.37-10.39,25.76T793.85-530H566.15ZM590-770v180V-770ZM166.15-130q-15.37,0-25.76-10.39T130-166.15V-393.85q0-15.37 10.39-25.76T166.15-430H393.85q15.37,0 25.76,10.39T430-393.85v227.69q0,15.37-10.39,25.76T393.85-130H166.15ZM190-370v180V-370ZM679.99-130q-12.76,0-21.37-8.62T650-160v-90H559q-12.38,0-20.69-8.63T530-280.01t8.62-21.37T560-310h90v-91q0-12.38 8.63-20.69T680.01-430t21.37,8.62T710-400v90h91q12.38,0 20.69,8.63T830-279.99t-8.62,21.37T800-250H710v91q0,12.38-8.63,20.69T679.99-130ZM590-770v180H770V-770H590Zm-400,0v180H370V-770H190Zm0,400v180H370V-370H190Z",
    ],
  },
  mcp: {
    viewBox: "0 -960 960 960",
    paths: [
      "M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z",
    ],
  },
  chevronDown: {
    viewBox: "0 -960 960 960",
    paths: [
      "M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z",
    ],
  },
  moreVert: {
    viewBox: "0 -960 960 960",
    paths: [
      "M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z",
    ],
  },
  tune: {
    viewBox: "0 -960 960 960",
    paths: [
      "M458.62-138.63Q450-147.25 450-160V-320q0-12.75 8.63-21.37T480.01-350t21.37,8.62T510-320v50H800q12.75,0 21.37,8.63T830-239.99t-8.62,21.37T800-210H510v50q0,12.75-8.63,21.37T479.99-130t-21.37-8.62ZM160-210q-12.75,0-21.37-8.63T130-240.01t8.62-21.37T160-270H320q12.75,0 21.37,8.63T350-239.99t-8.62,21.37T320-210H160ZM298.62-378.63Q290-387.25 290-400v-50H160q-12.75,0-21.37-8.63T130-480.01t8.62-21.37T160-510H290v-50q0-12.75 8.63-21.37T320.01-590t21.37,8.62T350-560v160q0,12.75-8.63,21.37T319.99-370t-21.37-8.62ZM480-450q-12.75,0-21.37-8.63T450-480.01t8.62-21.37T480-510H800q12.75,0 21.37,8.63T830-479.99t-8.62,21.37T800-450H480ZM618.62-618.63Q610-627.25 610-640V-800q0-12.75 8.63-21.37T640.01-830t21.37,8.62T670-800v50H800q12.75,0 21.37,8.63T830-719.99t-8.62,21.37T800-690H670v50q0,12.75-8.63,21.37T639.99-610t-21.37-8.62ZM160-690q-12.75,0-21.37-8.63T130-720.01t8.62-21.37T160-750H480q12.75,0 21.37,8.63T510-719.99t-8.62,21.37T480-690H160Z",
    ],
  },
  archive: {
    viewBox: "0 -960 960 960",
    paths: [
      "M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z",
    ],
  },
  settings: {
    viewBox: "0 -960 960 960",
    paths: [
      "M435.69-100q-20.46,0-35.35-13.58T382.23-147l-9.77-74.85q-16.08-5.38-32.96-15.08t-30.19-20.77L240-228.23q-18.85,8.31-37.88,1.62t-29.58-24.31l-45.08-78.15q-10.54-17.61-6.08-37.27t20.46-32.42l59.92-45q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27l-59.92-45q-16-12.77-20.27-32.61t6.27-37.46l44.69-77q10.54-17.23 29.58-24.11T240-731l68.92,29.08q14.46-11.46 30.89-20.96t32.27-15.27L382.23-813q3.23-19.85 18.11-33.42T435.69-860h88.61q20.46,0 35.35,13.58T577.77-813l9.77,75.23q18,6.54 32.58,15.27t29.42,20.58L720.39-731q18.85-8.31 37.88-1.42t29.58,24.11l44.69,77.38q10.54,17.61 6.08,37.27t-20.46,32.42l-61.46,46.15q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27l60.31,45.39q16,12.77 20.65,32.42t-5.88,37.27l-45.31,77.77Q775.31-233.69 756.08-227T718-228.62l-68.46-29.46q-14.85,11.85-30.31,20.96t-31.69,14.88L577.77-147q-3.23,19.85-18.11,33.42T524.31-100H435.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z",
    ],
  },
  leftPanel: {
    viewBox: "0 -960 960 960",
    paths: [
      "M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM380-200H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H380v560Z",
    ],
  },
  search: {
    viewBox: "0 -960 960 960",
    paths: [
      "M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z",
    ],
  },
  rightPanel: {
    viewBox: "0 -960 960 960",
    paths: [
      "M212.31-140q-29.92,0-51.11-21.19T140-212.31V-747.69q0-29.92 21.19-51.11T212.31-820H747.69q29.92,0 51.11,21.19T820-747.69v535.38q0,29.92-21.19,51.11T747.69-140H212.31ZM640-200H747.69q4.62,0 8.46,0t3.85,0V-747.69q0-4.62-3.85-8.46T747.69-760H640v560Zm-60,0V-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H580Zm60,0H747.69q4.62,0 8.46,0t3.85,0t-3.85,0t-8.46,0H640Z",
    ],
  },
  folder: {
    viewBox: "0 -960 960 960",
    paths: [
      "M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H391.92l80,80H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46v80q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z",
    ],
  },
  folderOpen: {
    viewBox: "0 -960 960 960",
    paths: [
      "M170-180q-29.15,0-49.58-20.42T100-250V-707.69q0-29.15 21.58-50.73T172.31-780H391.92l80,80H787.69q26.85,0 46.31,17.35T856.54-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,4.23 2.12,6.92t5.58,4.62L261-552.31H927.31L830.46-229.69q-6.85,22.54-25.65,36.11T763.08-180H170Zm60.54-60H770.77l75.46-252.31H306L230.54-240Zm0,0L306-492.31L230.54-240ZM160-640v-67.69q0-5.39 0-8.85t0-3.46v80Z",
    ],
  },
  createFolder: {
    viewBox: "0 0 24 24",
    paths: [
      "M4 18V6V10.3672V10V18ZM4.30775 19.5C3.80258 19.5 3.375 19.325 3.025 18.975C2.675 18.625 2.5 18.1974 2.5 17.6922V6.30775C2.5 5.80258 2.675 5.375 3.025 5.025C3.375 4.675 3.80258 4.5 4.30775 4.5H9.05C9.291 4.5 9.52275 4.54683 9.74525 4.6405C9.96758 4.734 10.1608 4.86283 10.325 5.027L11.798 6.5H19.6923C20.1974 6.5 20.625 6.675 20.975 7.025C21.325 7.375 21.5 7.80258 21.5 8.30775V10.3172C21.5 10.5301 21.4282 10.7083 21.2845 10.852C21.141 10.9955 20.9628 11.0672 20.75 11.0672C20.5372 11.0672 20.359 10.9955 20.2155 10.852C20.0718 10.7083 20 10.5301 20 10.3172V8.30775C20 8.21792 19.9712 8.14417 19.9135 8.0865C19.8558 8.02883 19.7821 8 19.6923 8H11.1845L9.1845 6H4.30775C4.21792 6 4.14417 6.02883 4.0865 6.0865C4.02883 6.14417 4 6.21792 4 6.30775V17.6922C4 17.7821 4.02883 17.8558 4.0865 17.9135C4.14417 17.9712 4.21792 18 4.30775 18H11.3942C11.6071 18 11.7853 18.0718 11.9288 18.2155C12.0724 18.359 12.1442 18.5372 12.1442 18.75C12.1442 18.9628 12.0724 19.141 11.9288 19.2845C11.7853 19.4282 11.6071 19.5 11.3942 19.5H4.30775Z",
      "M17.5 20V17.75H15.25C15.0372 17.75 14.859 17.6782 14.7155 17.5345C14.5718 17.391 14.5 17.2128 14.5 17C14.5 16.7872 14.5718 16.609 14.7155 16.4655C14.859 16.3218 15.0372 16.25 15.25 16.25H17.5V14C17.5 13.7872 17.5718 13.609 17.7155 13.4655C17.859 13.3218 18.0372 13.25 18.25 13.25C18.4628 13.25 18.641 13.3218 18.7845 13.4655C18.9282 13.609 19 13.7872 19 14V16.25H21.25C21.4628 16.25 21.641 16.3218 21.7845 16.4655C21.9282 16.609 22 16.7872 22 17C22 17.2128 21.9282 17.391 21.7845 17.5345C21.641 17.6782 21.4628 17.75 21.25 17.75H19V20C19 20.2128 18.9282 20.391 18.7845 20.5345C18.641 20.6782 18.4628 20.75 18.25 20.75C18.0372 20.75 17.859 20.6782 17.7155 20.5345C17.5718 20.391 17.5 20.2128 17.5 20Z",
    ],
  },
};

/* No hardcoded projects, conversations, agents, or trust folders.
 * All rows are driven exclusively from real runtime state. */
export const DEFAULT_SIDEBAR_PROJECTS = [];
export const DEFAULT_SIDEBAR_ROWS = [];
export const DEFAULT_AGENT_ROWS = [];
export const DEFAULT_TRUST_FOLDERS = [];

/* Verbatim Tailwind/component class strings from parity/dom/live_dom.json */
const AGY_NAV_BTN_BASE =
  "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden";
const AGY_NAV_BTN_RAISED =
  `${AGY_NAV_BTN_BASE} agy-sidebar-raised bg-background text-foreground shadow-sm ring-1 ring-inset ring-border hover:bg-card`;
const AGY_NAV_BTN_GHOST =
  `${AGY_NAV_BTN_BASE} bg-transparent text-foreground hover:bg-sidebar-muted`;
const AGY_ICON_BTN_LG =
  "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 h-7 w-7 shrink-0 flex items-center justify-center rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary";
const AGY_ICON_BTN_MD =
  "agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-full";
const AGY_ICON_BTN_SM =
  "agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-full hover:bg-sidebar-secondary";
const AGY_SECTION_HEADER =
  "group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar";
const AGY_SECTION_TOGGLE =
  "flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5";
const AGY_SIDEBAR_ROW =
  "relative w-full select-none [-webkit-touch-callout:none] cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group rounded-[7px] px-2 py-1.5 items-center hover:bg-sidebar-muted hover:![--row-bg:var(--sidebar-muted)]";
const AGY_ROW_OVERLAY_LINK =
  "agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 no-underline focus-visible:![--tw-ring-inset:inset] rounded-lg";
const AGY_ROW_ACTIONS =
  "agy-row-actions flex items-center justify-end gap-0.5 z-10 absolute top-0 bottom-0 -right-1 pl-6 [&>*]:pointer-events-auto can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100";
const AGY_ROW_STATUS =
  "agy-row-status items-center gap-1.5 flex group-hover:opacity-0 group-has-[:focus-visible]:opacity-0 has-[:focus-visible]:opacity-0";

const AGY_STATUS_TASK_RUNNING_SVG =
  '<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 opacity-70" data-testid="status-task-running"><path d="M3.7 5.2L6.7 8L3.7 10.8"></path><path data-agent-state-caret="" d="M8.3 10.8H12.3" style="animation: 2.8s ease-in-out 0s infinite normal none running agentStateCaret;"></path></svg>';
const AGY_STATUS_LOADING_SPINNER_HTML =
  '<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-70" data-testid="status-loading-spinner" style="width:16px;height:16px;grid-template-columns:repeat(2,4px);gap:2px;"><span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:1.4s ease-in-out 0s infinite normal none running agentStateDot;"></span><span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:1.4s ease-in-out -1.05s infinite normal none running agentStateDot;"></span><span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:1.4s ease-in-out -0.35s infinite normal none running agentStateDot;"></span><span data-agent-state-dot="" class="rounded-full bg-current" style="width:4px;height:4px;animation:1.4s ease-in-out -0.7s infinite normal none running agentStateDot;"></span></span>';
const AGY_STATUS_UNREAD_DOT_HTML =
  '<div data-testid="status-unread-dot" data-tone="primary" class="relative flex items-center justify-center" style="width:16px;height:16px;"><div class="absolute h-3.5 w-3.5 bg-primary rounded-full opacity-10" style="position:absolute;display:block;width:14px;height:14px;opacity:0.1;pointer-events:none;background-color:var(--primary);border-radius:9999px;"></div><div class="h-1.5 w-1.5 bg-primary rounded-full" style="display:block;width:6px;height:6px;background-color:var(--primary);border-radius:9999px;"></div></div>';

function svgHtml(iconKey, size = 16) {
  const icon = SIDEBAR_ICONS[iconKey];
  if (!icon) return "";
  const paths = icon.paths.map((d) => `<path d="${d}" fill="currentColor"></path>`).join("");
  return `<svg viewBox="${icon.viewBox}" width="${size}" height="${size}" style="width:${size}px;height:${size}px;min-width:${size}px;flex-shrink:0;" aria-hidden="true">${paths}</svg>`;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHref(raw, fallback = "/") {
  const s = String(raw == null ? "" : raw).trim();
  if (!s || /[\x00-\x1f\x7f]/.test(s)) return fallback;
  if (/^\/(?!\/|\\)/.test(s) || /^#/.test(s) || /^https?:\/\//i.test(s)) return s;
  return fallback;
}

function sanitizeAvatarSrc(raw) {
  const s = String(raw == null ? "" : raw).trim();
  if (!s || /[\x00-\x1f\x7f"'<>]/.test(s)) return "";
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return s;
  if (/^\/(?!\/|\\)[^\s"'<>]*$/.test(s)) return s;
  if (/^data:image\/(?:png|jpe?g|gif|webp|avif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return s;
  return "";
}

const SIDEBAR_ORDER_STORAGE_KEY = "agy.sidebar.order.v1";
const SIDEBAR_ARCHIVED_STORAGE_KEY = "agy.sidebar.archived.v1";
const SIDEBAR_PINNED_STORAGE_KEY = "agy.sidebar.pinned.v1";
const SIDEBAR_PREFS_STORAGE_KEY = "agy.sidebar.prefs.v1";

function loadStoredJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (parsed === null || parsed === undefined) return fallback;
    if (Array.isArray(fallback) && !Array.isArray(parsed)) return fallback;
    if (fallback && typeof fallback === "object" && !Array.isArray(fallback)) {
      if (typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
    }
    return parsed;
  } catch (_) {
    return fallback;
  }
}

function saveStoredJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) {}
}

function sortAndFilterRows(rows, sortMode, filterMode, manualOrder) {
  let out = rows.slice();
  const f = String(filterMode || "all").toLowerCase();
  if (f === "pinned") {
    out = out.filter((r) => Boolean(r.pinned || r.section === "pinned"));
  } else if (f === "unread") {
    out = out.filter((r) => Boolean(r.has_unread || r.hasUnread || r.unread));
  } else if (f === "24h" || f === "7d" || f === "30d") {
    const days = f === "24h" ? 1 : f === "7d" ? 7 : 30;
    const cutoff = Date.now() - days * 86400 * 1000;
    out = out.filter((r) => !r.tsMs || r.tsMs >= cutoff);
  }
  const s = String(sortMode || "last_updated").toLowerCase();
  if (s === "custom" && Array.isArray(manualOrder) && manualOrder.length > 0) {
    const idxMap = new Map(manualOrder.map((id, i) => [id, i]));
    out.sort((a, b) => {
      const ia = idxMap.has(a.id) ? idxMap.get(a.id) : Number.MAX_SAFE_INTEGER;
      const ib = idxMap.has(b.id) ? idxMap.get(b.id) : Number.MAX_SAFE_INTEGER;
      if (ia !== ib) return ia - ib;
      return (b.tsMs || 0) - (a.tsMs || 0);
    });
  } else if (s === "last_user_prompt") {
    out.sort((a, b) => (b.lastPromptMs || b.tsMs || 0) - (a.lastPromptMs || a.tsMs || 0));
  } else {
    out.sort((a, b) => (b.tsMs || 0) - (a.tsMs || 0));
  }
  return out;
}

function moveIdInOrder(currentIds, draggedId, targetId, insertAfter) {
  if (!draggedId || !targetId || draggedId === targetId) return currentIds.slice();
  const next = currentIds.filter((id) => id !== draggedId);
  const targetIdx = next.indexOf(targetId);
  if (targetIdx === -1) {
    next.push(draggedId);
  } else {
    next.splice(insertAfter ? targetIdx + 1 : targetIdx, 0, draggedId);
  }
  return next;
}

function bindCtrlHeldShortcutReveal() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.__csgSidebarCtrlHeldBound) return;
  window.__csgSidebarCtrlHeldBound = true;
  const setCtrlHeld = (held) => {
    if (!document.body) return;
    if (held) document.body.dataset.ctrlHeld = "1";
    else delete document.body.dataset.ctrlHeld;
  };
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Control" || ev.ctrlKey) setCtrlHeld(true);
  }, true);
  window.addEventListener("keyup", (ev) => {
    if (!ev.ctrlKey) setCtrlHeld(false);
  }, true);
  window.addEventListener("blur", () => setCtrlHeld(false));
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) setCtrlHeld(false);
  });
}

function notifyCore(eventId, detail = "") {
  const rt = window.csgRuntime;
  if (rt && typeof rt.dispatchEvent === "function") {
    rt.dispatchEvent(eventId, 1, detail);
  }
  window.dispatchEvent(new CustomEvent("csg:sidebar-action", { detail: { eventId, detail } }));
}

export function mountSidebar(container, initialData = {}) {
  if (!container) return null;
  bindCtrlHeldShortcutReveal();

  const state = {
    projects: (initialData.projects || DEFAULT_SIDEBAR_PROJECTS).map((p) => ({ ...p })),
    rows: (initialData.rows || DEFAULT_SIDEBAR_ROWS).map((r) => ({ ...r })),
    agents: (initialData.agents || DEFAULT_AGENT_ROWS).map((a) => ({ ...a })),
    folders: (initialData.folders || DEFAULT_TRUST_FOLDERS).map((f) => ({ ...f })),
    accounts: Array.isArray(initialData.accounts)
      ? initialData.accounts.map((a) => ({ ...a }))
      : (typeof window !== "undefined" && window.csgAccountsApi && typeof window.csgAccountsApi.list === "function"
          ? window.csgAccountsApi.list().map((a) => ({ ...a }))
          : []),
    activeAccountId: initialData.activeAccountId || null,
    profileMenuOpen: false,
    activeId: initialData.activeId || null,
    activeProjectId: initialData.activeProjectId || null,
    projectsOpen: true,
    conversationsOpen: true,
    inboxMode: Boolean(initialData.inboxMode),
    pinnedOpen: true,
    unreadOpen: true,
    showAgents: false,
    sortMode: "last_updated",
    filterActivity: "all",
    manualOrder: loadStoredJson(SIDEBAR_ORDER_STORAGE_KEY, []),
    badgeTone: "primary",
    customizeOpen: false,
    projectModalOpen: false,
    projectDraftName: "",
    projectDraftPath: "",
    projectDraftBranch: "main",
    contextMenu: null, /* { kind: 'row'|'project', id, x, y } */
    loadingSkeleton: false,
    wslDistro: initialData.wslDistro || "",
    sidebarWidth: 256,
  };

  function isValidWorkspaceProjectName(name) {
    const s = String(name || "").trim();
    return Boolean(s) && !s.includes("/");
  }

  function renderProjectList() {
    const visibleProjects = state.projects.filter((p) => p && isValidWorkspaceProjectName(p.name));
    if (visibleProjects.length === 0) {
      return `<div class="flex items-center justify-between gap-2 px-2 py-1.5 text-xs text-muted-foreground select-none" data-empty-section="projects"><span>No projects yet</span><button type="button" data-action="open-project-modal" class="csg-mobile-only-add-project px-1.5 py-0.5 rounded text-xs text-foreground hover:bg-sidebar-muted cursor-pointer border-0 bg-transparent">Add Project</button></div>`;
    }
    return visibleProjects
      .map((proj) => {
        const active = proj.id === state.activeProjectId ? ' data-active="true" data-selected="true"' : "";
        return `
          <div class="pb-[1px]" data-project-row="true" data-project-id="${escapeHtml(proj.id)}">
            <div class="${AGY_SIDEBAR_ROW}" style="--row-bg: var(--sidebar);"${active}>
              <a href="${escapeHtml(sanitizeHref(proj.href, "/"))}" class="${AGY_ROW_OVERLAY_LINK}" aria-label="${escapeHtml(proj.name)}" draggable="false"></a>
              <div class="relative flex gap-2 grow min-w-0 items-center pointer-events-none">
                <span class="shrink-0 flex items-center text-muted-foreground opacity-72">${svgHtml("folder", 14)}</span>
                <span class="truncate text-sm leading-5 text-secondary-foreground group-hover:text-foreground flex-1 min-w-0">${escapeHtml(proj.name)}</span>
              </div>
              <div class="relative flex items-center shrink-0 ml-2 pointer-events-none">
                <div class="relative flex items-center min-h-[1lh]">
                  <div class="${AGY_ROW_ACTIONS}" style="background: linear-gradient(to right, transparent 0%, var(--row-bg) 25%);">
                    <button type="button" class="${AGY_ICON_BTN_MD} agy-row-action-btn" style="width:24px;height:24px;min-width:24px;padding:0;border-radius:9999px;flex-shrink:0;color:var(--agy-theme-link,#ea7873);" data-action="project-new-conv" data-project-id="${escapeHtml(proj.id)}" aria-label="New conversation in ${escapeHtml(proj.name)}" title="New conversation">${svgHtml("add", 16)}</button>
                    <button type="button" class="${AGY_ICON_BTN_MD} agy-row-action-btn" style="width:24px;height:24px;min-width:24px;padding:0;border-radius:9999px;flex-shrink:0;" data-action="project-kebab" data-project-id="${escapeHtml(proj.id)}" aria-label="More options" title="More options" aria-haspopup="menu" aria-expanded="false">${svgHtml("moreVert", 16)}</button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  const STANDALONE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  function renderRowList(sectionKey) {
    const baseItems = state.rows.filter(
      (r) =>
        r &&
        r.section === sectionKey &&
        !r.archived &&
        !r.is_subagent &&
        !r.isSubagent &&
        !r.parent_conversation_id &&
        !r.parentConversationId &&
        r.title &&
        !STANDALONE_UUID_RE.test(String(r.title).trim())
    );
    const items = sortAndFilterRows(baseItems, state.sortMode, state.filterActivity, state.manualOrder);
    if (items.length === 0) {
      const emptyLabel = sectionKey === "conversations" ? "No conversations" : `No ${sectionKey} conversations`;
      return `<div class="px-2 py-1 text-xs text-muted-foreground select-none" data-empty-section="${sectionKey}">${emptyLabel}</div>`;
    }
    return items
      .map((row) => {
        const active = row.id === state.activeId ? ' data-active="true" data-selected="true"' : "";
        const statusIndicator = row.taskRunning || row.status === "task_running"
          ? `<div class="${AGY_ROW_STATUS}">${AGY_STATUS_TASK_RUNNING_SVG}</div>`
          : row.loading || row.is_running
            ? `<div class="${AGY_ROW_STATUS}">${AGY_STATUS_LOADING_SPINNER_HTML}</div>`
            : row.has_unread === true && !row.pinned && !row.loading && !row.is_running
              ? `<div class="${AGY_ROW_STATUS}"><div data-testid="status-unread-dot" data-tone="${state.badgeTone}" class="relative flex items-center justify-center" style="width:16px;height:16px;"><div class="absolute h-3.5 w-3.5 bg-primary rounded-full opacity-10"></div><div class="h-1.5 w-1.5 bg-primary rounded-full"></div></div></div>`
              : row.timestamp
                ? `<div class="${AGY_ROW_STATUS}"><span data-screenshot-volatile="true"${row.tsMs ? ` data-csg-ts="${escapeHtml(String(row.tsMs))}"` : ""} class="text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums">${escapeHtml(row.timestamp)}</span></div>`
                : "";
        const shortcutBadge = row.shortcut
          ? `<div data-testid="sidebar-row-shortcut-badge" class="agy-row-shortcut-badge absolute top-0 bottom-0 right-0 pl-7 flex items-center justify-end z-20 opacity-0 pointer-events-none" style="background:linear-gradient(to right, transparent 0%, var(--row-bg) 25%);"><kbd class="agy-shortcut-keycap rounded border border-border bg-card px-1 text-[11px] text-muted-foreground">${escapeHtml(row.shortcut)}</kbd></div>`
          : "";
        return `
          <div class="pb-[1px]">
            <div draggable="true" data-testid="conversation-row-sidebar" data-row-id="${escapeHtml(row.id)}" data-section="${sectionKey}" class="${AGY_SIDEBAR_ROW}" style="--row-bg: var(--sidebar);"${active}>
              <a href="${escapeHtml(sanitizeHref(row.href, "/"))}" class="${AGY_ROW_OVERLAY_LINK}" aria-label="${escapeHtml(row.title)}"></a>
              <div class="relative flex gap-2 grow min-w-0 items-center pointer-events-none">
                <div class="flex flex-col items-start min-w-0 transition-opacity w-full text-sm leading-5 text-secondary-foreground group-hover:text-foreground">
                  <div class="flex items-center gap-1.5 min-w-0 w-full">
                    <span class="truncate inline-block text-left w-full">${escapeHtml(row.title)}</span>
                  </div>
                </div>
              </div>
              <div class="relative flex items-center shrink-0 ml-2 pointer-events-none">
                <div class="relative flex items-center min-h-[1lh]">
                  <div class="${AGY_ROW_ACTIONS}" style="background: linear-gradient(to right, transparent 0%, var(--row-bg) 25%);">
                    <button type="button" class="${AGY_ICON_BTN_MD} agy-row-action-btn" style="width:24px;height:24px;min-width:24px;padding:0;border-radius:9999px;flex-shrink:0;" data-testid="conversation-archive-button" data-action="archive" data-row-id="${escapeHtml(row.id)}" aria-label="Archive conversation" title="Archive">${svgHtml("archive", 16)}</button>
                    <button type="button" class="${AGY_ICON_BTN_MD} agy-row-action-btn" style="width:24px;height:24px;min-width:24px;padding:0;border-radius:9999px;flex-shrink:0;" data-testid="conversation-kebab" data-action="kebab" data-row-id="${escapeHtml(row.id)}" aria-label="More options" title="More options" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false">${svgHtml("moreVert", 16)}</button>
                  </div>
                  ${statusIndicator}
                </div>
              </div>
              ${shortcutBadge}
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderAgentsSection() {
    if (!state.showAgents) return "";
    const rows = state.agents
      .map(
        (ag) => `
      <div class="${AGY_SIDEBAR_ROW}" style="--row-bg: var(--sidebar);" data-agent-id="${escapeHtml(ag.id)}">
        <span class="truncate flex-1 min-w-0 text-secondary-foreground group-hover:text-foreground">${escapeHtml(ag.title)}</span>
        <div data-testid="sidebar-agent-row-trailing" class="flex items-center gap-1 shrink-0">
          ${ag.shared ? `<span data-testid="sidebar-agent-shared-icon" class="inline-flex items-center justify-center text-muted-foreground" title="Shared"><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></span>` : ""}
          ${ag.mentions > 0 ? `<span data-testid="sidebar-agent-mention-badge" class="rounded-full bg-primary px-1.5 text-[11px] text-primary-foreground">@${ag.mentions}</span>` : ""}
          ${ag.backlog > 0 ? `<span data-testid="sidebar-agent-backlog-badge" class="rounded-full bg-sidebar-secondary px-1.5 text-[11px] text-muted-foreground">${ag.backlog}</span>` : ""}
          ${ag.provisioning ? `<span data-testid="sidebar-agent-provisioning-spinner" class="inline-flex items-center justify-center text-muted-foreground" title="Provisioning">${AGY_STATUS_LOADING_SPINNER_HTML}</span>` : ""}
        </div>
      </div>`
      )
      .join("");
    return `
      <div class="mt-2">
        <div class="${AGY_SECTION_HEADER}">
          <div class="flex min-w-0 flex-1 items-center gap-1.5">
            <h2 class="text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium">Agents</h2>
          </div>
          <div class="flex items-center justify-end shrink-0 gap-1 -my-1">
            <button type="button" class="${AGY_ICON_BTN_SM}" data-testid="sidebar-agents-manage-action" aria-label="Manage Agents">${svgHtml("moreVert", 14)}</button>
          </div>
        </div>
        ${rows}
      </div>
    `;
  }

  function render() {
    const projectsHtml = state.loadingSkeleton
      ? `<div data-testid="sidebar-list-skeleton" class="flex flex-col gap-1.5 px-2 py-1"><span role="status" class="sr-only">Loading projects</span><div aria-hidden="true" class="flex flex-col gap-2"><div class="skeleton-shimmer h-6 rounded-md"></div><div class="skeleton-shimmer h-6 rounded-md"></div><div class="skeleton-shimmer h-6 rounded-md"></div></div></div>`
      : state.projectsOpen
        ? renderProjectList()
        : "";
    const convItems = sortAndFilterRows(
      state.rows.filter(
        (r) =>
          r &&
          r.section === "conversations" &&
          !r.archived &&
          !r.is_subagent &&
          !r.isSubagent &&
          !r.parent_conversation_id &&
          !r.parentConversationId &&
          r.title &&
          !STANDALONE_UUID_RE.test(String(r.title).trim())
      ),
      state.sortMode,
      state.filterActivity,
      state.manualOrder
    );
    const showConversationsSection = state.loadingSkeleton || convItems.length > 0;
    const conversationsHtml = state.loadingSkeleton ? "" : state.conversationsOpen && convItems.length > 0 ? renderRowList("conversations") : "";
    const pinnedHtml = state.inboxMode && !state.loadingSkeleton && state.pinnedOpen ? renderRowList("pinned") : "";
    const unreadHtml = state.inboxMode && !state.loadingSkeleton && state.unreadOpen ? renderRowList("unread") : "";
    const wslBadge = state.wslDistro
      ? `<span data-testid="sidebar-wsl-label" class="shrink-0 max-w-[50%] truncate px-2 text-sm text-muted-foreground select-none">${escapeHtml(state.wslDistro)}</span>`
      : "";

    container.innerHTML = `
      <div class="agy-layout-vars relative flex w-full h-full outline-none" data-testid="sidebar-split">
        <div data-testid="sidebar-peek-hot-zone" class="absolute inset-y-0 left-0 w-3 z-40 pointer-events-none"></div>
        <div data-testid="sidebar-popover-backdrop" class="csg-hidden absolute inset-0 z-40" style="background:var(--scrim);" aria-hidden="true"></div>
        <div data-testid="in-tab-sidebar-scrim" class="csg-hidden absolute inset-0 z-40" style="background:var(--scrim);" aria-hidden="true"></div>
        <div data-testid="in-tab-sidebar-overlay" class="csg-hidden absolute inset-y-0 left-0 z-50 flex flex-col bg-background border-r border-border shadow-xl" style="width:256px;"></div>

        <div class="csg-sidebar-wrap">
          <div id="sidebar-pane" class="h-full w-full flex flex-col pb-2 bg-sidebar" role="navigation" aria-label="Sidebar">
            <div id="sidebar-top-spacer" class="shrink-0 flex items-center justify-between pl-4 pr-2" style="height:40px;">
              <div class="flex items-center gap-2 min-w-0">
                <span id="sidebar-header-wordmark" data-testid="sidebar-header-wordmark" class="sr-only">Darkmatter</span>
                ${wslBadge}
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button type="button" id="sidebar-toggle" data-testid="sidebar-toggle" class="${AGY_ICON_BTN_LG}" style="app-region: no-drag;" aria-label="Toggle Sidebar" title="Toggle Sidebar (Ctrl+B)" aria-expanded="true">${svgHtml("leftPanel", 18)}</button>
                <button type="button" id="sidebar-search-button" data-testid="sidebar-search-button" class="${AGY_ICON_BTN_LG}" style="app-region: no-drag;" aria-label="Search Conversations">${svgHtml("search", 18)}</button>
              </div>
            </div>

            <div class="px-2">
              <div class="flex flex-col gap-1" data-testid="sidebar-navigation-items">
                <a href="/" id="new-conversation-button" data-testid="new-conversation-button" class="${AGY_NAV_BTN_RAISED}">${svgHtml("add", 16)}<span class="truncate">New Conversation</span><kbd aria-hidden="true" data-testid="new-conversation-shortcut" class="agy-sidebar-shortcut-hint agy-shortcut-keycap font-sans ml-auto -mr-0.5 shrink-0 items-center justify-center hidden group-hover/sidebar-button:inline-flex group-focus-visible/sidebar-button:inline-flex">Ctrl+Shift+O</kbd></a>
                <button type="button" id="automations-button" data-testid="automations-button" class="${AGY_NAV_BTN_GHOST}">${svgHtml("schedule", 16)}<span class="truncate">Automations</span></button>
                <a href="/customizations" id="plugins-button" data-testid="plugins-button" class="${AGY_NAV_BTN_GHOST}">${svgHtml("plugins", 16)}<span class="truncate">Plugins</span></a>
                <a href="/mcp" id="mcp-button" data-testid="mcp-button" class="${AGY_NAV_BTN_GHOST}">${svgHtml("mcp", 16)}<span class="truncate">MCP</span></a>
              </div>
            </div>

            <div id="sidebar-divider-top" class="mt-3 h-px shrink-0" style="background:var(--border);"></div>

            <div class="relative flex-1 min-h-0 flex flex-col py-3">
              <div data-testid="conversation-list-sidebar" class="relative w-full h-full overflow-y-auto overscroll-none outline-none px-2">
                <div data-testid="sidebar-section-highlight" class="csg-hidden absolute left-0 w-full pointer-events-none rounded-md"></div>
                <div data-testid="sidebar-drop-preview" class="csg-hidden pointer-events-none h-0.5 rounded-full bg-primary"></div>
                <div data-testid="sidebar-agent-drag-placeholder" class="csg-hidden h-8 rounded-md border border-dashed border-border"></div>

                <div data-testid="section-header">
                  <div data-testid="projects-section-header" class="${AGY_SECTION_HEADER}">
                    <div class="flex min-w-0 flex-1 items-center gap-1.5">
                      <h2 class="text-xs select-none m-0 min-w-0 flex items-center text-foreground/50 font-[450] leading-4" style="font-size:12px;font-weight:450;line-height:16px;">
                        <button type="button" class="${AGY_SECTION_TOGGLE}" data-action="toggle-projects" aria-expanded="${state.projectsOpen ? "true" : "false"}">
                          <span class="truncate">Projects</span>
                        </button>
                      </h2>
                    </div>
                    <div class="flex items-center justify-end shrink-0 gap-1 -my-1">
                      <span data-testid="section-hover-reveal" data-section-active="false" class="flex items-center gap-1 transition-opacity duration-100 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100">
                        <button type="button" class="${AGY_ICON_BTN_SM}" data-testid="sidebar-add-project-button" data-action="open-project-modal" aria-label="Create New Project" title="Create New Project">${svgHtml("createFolder", 16)}</button>
                      </span>
                      <button type="button" class="${AGY_ICON_BTN_SM}" data-testid="customize-sidebar-button" data-action="toggle-customize" aria-label="Customize Sidebar" title="Customize Sidebar" aria-expanded="${state.customizeOpen ? "true" : "false"}">${svgHtml("tune", 16)}</button>
                    </div>
                  </div>
                </div>
                <div data-testid="sidebar-projects-rows" class="flex flex-col gap-px mt-1.5">${projectsHtml}</div>

                <div data-testid="conversations-section-header" class="${AGY_SECTION_HEADER} mt-3"${showConversationsSection ? "" : ' style="display:none;"'}>
                  <div class="flex min-w-0 flex-1 items-center gap-1.5">
                    <h2 class="text-xs select-none m-0 min-w-0 flex items-center text-foreground/50 font-[450] leading-4" style="font-size:12px;font-weight:450;line-height:16px;">
                      <button type="button" class="${AGY_SECTION_TOGGLE}" data-action="toggle-conversations" aria-expanded="${state.conversationsOpen ? "true" : "false"}">
                        <span class="truncate">Conversations</span>
                      </button>
                    </h2>
                  </div>
                  <div class="flex items-center justify-end shrink-0 gap-1 -my-1">
                    <button type="button" class="${AGY_ICON_BTN_SM}" data-testid="conversations-add-button" data-action="conversations-add" aria-label="New Conversation" title="New Conversation (Ctrl+N)">${svgHtml("add", 14)}</button>
                  </div>
                </div>
                <div data-testid="sidebar-conversations-rows" class="flex flex-col gap-px"${showConversationsSection ? "" : ' style="display:none;"'}>${conversationsHtml}</div>

                <div class="${state.inboxMode ? "" : "csg-hidden"}" data-sidebar-section-drop-id="pinned">
                  <div data-testid="pinned-section-header" class="${AGY_SECTION_HEADER} mt-3 bg-sidebar">
                    <div class="flex min-w-0 flex-1 items-center gap-1.5">
                      <h2 class="text-xs select-none m-0 min-w-0 flex items-center text-foreground/50 font-[450] leading-4" style="font-size:12px;font-weight:450;line-height:16px;">
                        <button type="button" id="pinned-toggle-btn" class="${AGY_SECTION_TOGGLE}" data-action="toggle-pinned" aria-expanded="${state.pinnedOpen ? "true" : "false"}">
                          <span class="truncate">Pinned</span>
                          <span class="inline-flex shrink-0 transition-[opacity,transform] duration-150 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100">${svgHtml("chevronDown", 12)}</span>
                        </button>
                      </h2>
                    </div>
                    <div class="flex items-center justify-end shrink-0 gap-1 -my-1">
                      <span class="flex items-center gap-1 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100 transition-opacity duration-150">
                        <button type="button" id="pinned-actions-btn" class="${AGY_ICON_BTN_SM}" data-action="pinned-actions" aria-label="Pinned Actions" title="Pinned Actions">${svgHtml("moreVert", 14)}</button>
                      </span>
                    </div>
                  </div>
                  <div data-testid="sidebar-pinned-rows" class="flex flex-col gap-px">${pinnedHtml}</div>
                  <div data-testid="sidebar-pinned-divider" class="mx-2 my-1.5 h-px shrink-0" style="background:var(--border);"></div>

                  <div data-testid="unread-section-header" class="${AGY_SECTION_HEADER} mt-3">
                    <div class="flex min-w-0 flex-1 items-center gap-1.5">
                      <h2 class="text-xs select-none m-0 min-w-0 flex items-center text-foreground/50 font-[450] leading-4" style="font-size:12px;font-weight:450;line-height:16px;">
                        <button type="button" id="unread-toggle-btn" class="${AGY_SECTION_TOGGLE}" data-action="toggle-unread" aria-expanded="${state.unreadOpen ? "true" : "false"}">
                          <span class="truncate">Unread</span>
                          ${svgHtml("chevronDown", 12)}
                        </button>
                      </h2>
                    </div>
                  </div>
                  <div data-testid="sidebar-unread-rows" class="flex flex-col gap-px">${unreadHtml}</div>
                </div>

                ${renderAgentsSection()}
              </div>
              <button type="button" data-testid="scroll-to-bottom-unread-badge" class="csg-hidden absolute bottom-2 right-3 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">Unread</button>
            </div>

            <div id="sidebar-divider-bottom" class="mx-2 h-px shrink-0" style="background:var(--border);"></div>
            <div id="sidebar-footer" class="flex items-center gap-1 pt-2 px-2 relative">
              ${renderProfileBar()}
              <button type="button" id="settings-button" data-testid="settings-button" class="${AGY_ICON_BTN_LG}" aria-label="Settings" title="Settings (Ctrl+,)">${svgHtml("settings", 16)}</button>
              ${renderAccountMenu()}
            </div>
          </div>
        </div>

        <div class="relative w-px h-full shrink-0 z-30">
          <div id="sidebar-sash" data-testid="sidebar-sash" class="absolute z-10 bg-transparent flex items-center justify-center touch-none flex-row top-0 h-full cursor-col-resize transition-all shrink-0 group" style="left: calc(50% - 4px); width: 8px;" role="separator" aria-orientation="vertical" aria-label="Resize Sidebar">
            <div class="bg-transparent flex group w-fit h-full">
              <div class="bg-border transition-all opacity-0 group-hover:opacity-50 w-[1px] h-full group-hover:w-[7px]"></div>
            </div>
          </div>
        </div>

        <div class="relative flex-1 flex flex-col min-w-0 h-full bg-background">
          <div class="shrink-0 flex items-center justify-end px-2" style="height:40px;border-bottom:1px solid var(--border);">
            <button type="button" id="toggle-aux-sidebar" data-testid="toggle-aux-sidebar" class="${AGY_ICON_BTN_LG}" style="app-region: no-drag;" aria-label="Toggle Side Panel" title="Toggle Side Panel (Ctrl+Shift+B)" aria-expanded="false">${svgHtml("rightPanel", 18)}</button>
          </div>
          <div class="flex-1 flex items-center justify-center text-sm text-muted-foreground select-none">
            Workbench Stage (mounted by @ui-shell)
          </div>
        </div>

        <aside class="csg-aux-panel flex flex-col" id="aux-side-panel" aria-label="Auxiliary Side Panel">
          <div data-testid="overview-panel-host" class="flex flex-col flex-1 min-h-0">
            <div data-testid="overview-panel-overlay-backdrop" class="csg-hidden"></div>
            <div data-testid="overview-panel-settled-sentinel" class="csg-hidden"></div>
            <div data-testid="overview-panel-overview-card" class="p-3 border-b border-border">
              <div class="flex items-center justify-between">
                <button type="button" data-testid="overview-panel-overview-toggle" class="${AGY_SECTION_TOGGLE} text-sm text-foreground/50 font-medium" aria-expanded="true">Overview</button>
                <button type="button" data-testid="overview-panel-customize-trigger" class="${AGY_ICON_BTN_SM}" aria-label="Customize Overview">${svgHtml("tune", 14)}</button>
              </div>
              <div data-testid="battle-overview-dropdown" class="csg-hidden"></div>
              <div data-testid="github-overview-auth-secondary" class="csg-hidden"></div>
            </div>
            <div data-testid="overview-panel" class="p-3 flex-1 overflow-y-auto">
              <div data-testid="overview-goals-body" class="text-xs text-muted-foreground">Active goals and workspace files</div>
              <div data-testid="tab-file-tree-sidebar" class="mt-3 flex flex-col gap-1 text-xs text-secondary-foreground"></div>
              <div data-testid="bottom-terminal-panel-sidebar" class="mt-3 flex flex-col gap-1 text-xs text-secondary-foreground"></div>
            </div>
          </div>
        </aside>

        <div data-testid="customize-sidebar-menu" class="csg-popover-card ${state.customizeOpen ? "" : "csg-hidden"}" style="top:min(196px, calc(100vh - 240px));left:clamp(8px, calc(100vw - 248px), 224px);max-width:calc(100vw - 16px);" role="menu">
          <div class="px-2 py-1 text-xs font-medium text-muted-foreground">Sort conversations</div>
          <button type="button" class="csg-menu-item" role="menuitemradio" aria-checked="${state.sortMode === "last_updated"}" data-testid="folder-sort-option-last_updated" data-sort="last_updated">Last updated</button>
          <button type="button" class="csg-menu-item" role="menuitemradio" aria-checked="${state.sortMode === "last_user_prompt"}" data-testid="folder-sort-option-last_user_prompt" data-sort="last_user_prompt">Last user prompt</button>
          <button type="button" class="csg-menu-item" role="menuitemradio" aria-checked="${state.sortMode === "custom"}" data-testid="folder-sort-option-custom" data-sort="custom">Custom order</button>
          <div class="my-1 h-px" style="background:var(--border);"></div>
          <button type="button" class="csg-menu-item" data-testid="filter-last-activity" data-action="cycle-filter"><span>Last activity</span><span class="text-xs text-muted-foreground">${escapeHtml(state.filterActivity)}</span></button>
          <button type="button" class="csg-menu-item" role="switch" aria-checked="${state.showAgents ? "true" : "false"}" data-testid="sidebar-agents-show-item" data-action="toggle-agents"><span>Show Agents</span><span class="csg-switch" aria-hidden="true"><span class="csg-switch-thumb"></span></span></button>
          <div data-testid="sidebar-notification-badge-color-setting-row" class="px-2 py-1 text-xs text-muted-foreground flex items-center justify-between">
            <span>Unread dot tone</span><span>${escapeHtml(state.badgeTone)}</span>
          </div>
        </div>

        <div data-testid="project-folder-selection-step" class="csg-popover-card ${state.projectModalOpen ? "" : "csg-hidden"}" style="top:min(120px, calc(100vh - 360px));left:clamp(8px, calc(50vw - 170px), 280px);width:min(340px, calc(100vw - 16px));max-width:calc(100vw - 16px);">
          <div class="flex items-center justify-between px-2 py-1">
            <span class="text-sm font-medium">Create New Project</span>
            <button type="button" class="${AGY_ICON_BTN_MD}" data-action="close-project-modal" aria-label="Close">x</button>
          </div>
          <div class="flex flex-col gap-2 px-2 py-1">
            <input type="text" data-testid="project-folder-name-input" placeholder="Project name (e.g. my-app)" value="${escapeHtml(state.projectDraftName)}" class="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none" />
            <input type="text" data-testid="project-folder-path-input" placeholder="Folder path (e.g. /home/dev/src/my-app)" value="${escapeHtml(state.projectDraftPath)}" class="w-full rounded-md border border-border bg-background px-2 py-1 text-xs text-foreground outline-none" />
          </div>
          <ul data-testid="workspace-trust-folder-list" aria-label="Trusted folders" class="max-h-60 overflow-y-auto rounded border border-border bg-muted p-2 text-xs m-0 list-none flex flex-col gap-2">
            ${state.folders
              .map(
                (f, idx) => `
              <li data-testid="workspace-trust-folder" class="flex items-center justify-between gap-2">
                <div class="min-w-0">
                  <div class="truncate text-foreground">${escapeHtml(f.path)}</div>
                  <span data-testid="configure-branches-folder-label" class="text-muted-foreground">Branch: ${escapeHtml(f.branch)}</span>
                </div>
                <div data-testid="folder-trust-control" class="flex items-center gap-1 shrink-0">
                  <span data-testid="folder-trust-badge" class="text-xs ${f.trusted ? "text-muted-foreground" : "text-warning"}">${f.trusted ? "Trusted" : "Untrusted"}</span>
                  ${
                    f.trusted
                      ? `<button type="button" class="csg-menu-item" style="width:auto;" data-testid="folder-untrust-btn" data-folder-idx="${idx}">Untrust</button>`
                      : `<button type="button" class="csg-menu-item" style="width:auto;" data-testid="folder-trust-btn" data-folder-idx="${idx}">Trust</button>`
                  }
                </div>
              </li>`
              )
              .join("")}
          </ul>
          <div class="flex items-center justify-between gap-2 pt-2">
            <button type="button" class="csg-menu-item" style="width:auto;" data-testid="project-add-folder-button" data-action="add-folder">Add Folder</button>
            <button type="button" class="csg-menu-item" style="width:auto;" data-testid="declared-permissions-arg-folder" data-action="add-folder">Permissions Folder</button>
            <button type="button" class="csg-menu-item" style="width:auto;" data-testid="project-folder-selection-next" data-action="confirm-new-project">Create</button>
          </div>
        </div>

        <div data-testid="sidebar-agent-hover-card" class="csg-popover-card csg-hidden">
          <div data-testid="sidebar-agent-hover-card-title" class="text-sm font-medium"></div>
          <div data-testid="sidebar-agent-hover-card-status" class="text-xs text-muted-foreground"></div>
          <div data-testid="sidebar-agent-hover-card-description" class="text-xs text-secondary-foreground mt-1"></div>
          <div data-testid="sidebar-agent-hover-card-backlog" class="text-xs text-muted-foreground mt-1"></div>
        </div>
        <div data-testid="sidebar-agent-drag-overlay" class="csg-hidden pointer-events-none"></div>
        ${renderContextMenu()}
      </div>
    `;

    bindEvents();
  }

  function getActiveAccount() {
    if (!state.accounts.length) return null;
    if (state.activeAccountId) {
      const found = state.accounts.find((a) => a.id === state.activeAccountId);
      if (found) return found;
    }
    return state.accounts.find((a) => a.primary || a.active) || state.accounts[0];
  }

  function renderProfileBar() {
    const acc = getActiveAccount();
    const name = acc ? (acc.name || acc.email || "Account") : "Darcy Reed";
    const plan = acc ? (acc.plan || "") : "Guest";
    const safeAvatar = acc ? sanitizeAvatarSrc(acc.avatar) : "";
    const avatarHtml = safeAvatar
      ? `<img class="agy-sidebar-profile-avatar" src="${escapeHtml(safeAvatar)}" alt="${escapeHtml(name)}" draggable="false" width="24" height="24" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/ui/accounts/avatar.png';}" />`
      : `<span class="agy-sidebar-profile-avatar" aria-hidden="true">${escapeHtml(name.slice(0, 1).toUpperCase())}</span>`;
    const ariaLabel = plan ? `${escapeHtml(name)} &middot; ${escapeHtml(plan)} account menu` : `${escapeHtml(name)} account menu`;
    return `
      <button type="button" id="agy-sidebar-profile-bar" data-testid="agy-sidebar-profile-bar" aria-label="${ariaLabel}" aria-haspopup="menu" aria-expanded="${state.profileMenuOpen ? "true" : "false"}">
        <span class="agy-sidebar-profile-left">
          ${avatarHtml}
          <span class="agy-sidebar-profile-text">
            <span class="agy-sidebar-profile-name">${escapeHtml(name)}</span>
            ${plan ? `<span class="agy-sidebar-profile-plan">&middot; ${escapeHtml(plan)}</span>` : ""}
          </span>
          <span class="agy-sidebar-profile-chevron" aria-hidden="true">${svgHtml("chevronDown", 12)}</span>
        </span>
      </button>
    `;
  }

  function renderAccountMenu() {
    const active = getActiveAccount();
    const itemsHtml = state.accounts.length
      ? state.accounts
          .map((acc) => {
            const isCurrent = active && acc.id === active.id;
            const safeAccAvatar = sanitizeAvatarSrc(acc.avatar);
            const avatar = safeAccAvatar
              ? `<img class="agy-sidebar-profile-avatar" src="${escapeHtml(safeAccAvatar)}" alt="${escapeHtml(acc.name || acc.email || "")}" draggable="false" width="24" height="24" onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='/ui/accounts/avatar.png';}" />`
              : `<span class="agy-sidebar-profile-avatar" aria-hidden="true">${escapeHtml((acc.name || acc.email || "A").slice(0, 1).toUpperCase())}</span>`;
            return `
              <button type="button" class="agy-account-menu-item" role="menuitemradio" aria-checked="${isCurrent ? "true" : "false"}" data-account-id="${escapeHtml(acc.id)}">
                ${avatar}
                <span class="min-w-0 flex-1 truncate">
                  <span class="block truncate text-foreground">${escapeHtml(acc.name || acc.email || "Account")}</span>
                  ${acc.email && acc.name ? `<span class="block truncate text-xs text-muted-foreground">${escapeHtml(acc.email)}</span>` : ""}
                </span>
                ${acc.plan ? `<span class="text-xs text-muted-foreground shrink-0">${escapeHtml(acc.plan)}</span>` : ""}
              </button>
            `;
          })
          .join("")
      : `<div class="px-2 py-2 text-xs text-muted-foreground select-none">No accounts connected</div>`;
    return `
      <div id="agy-account-menu" data-testid="agy-account-menu" role="menu" aria-label="Accounts" class="${state.profileMenuOpen ? "" : "csg-hidden"}">
        ${itemsHtml}
      </div>
    `;
  }

  function renderContextMenu() {
    if (!state.contextMenu) return "";
    const { kind, id, x, y } = state.contextMenu;
    if (kind === "project") {
      return `
        <div data-testid="sidebar-project-context-menu" class="csg-popover-card" role="menu" style="top:${y}px;left:${x}px;width:200px;">
          <button type="button" class="csg-menu-item" role="menuitem" data-ctx-action="project-new-conv" data-ctx-id="${escapeHtml(id)}">New Conversation</button>
          <button type="button" class="csg-menu-item" role="menuitem" data-ctx-action="project-trust" data-ctx-id="${escapeHtml(id)}">Folder Trust Settings</button>
          <div class="my-1 h-px" style="background:var(--border);"></div>
          <button type="button" class="csg-menu-item" role="menuitem" data-ctx-action="project-remove" data-ctx-id="${escapeHtml(id)}">Remove Project</button>
        </div>
      `;
    }
    const row = state.rows.find((r) => r.id === id);
    if (!row) return "";
    const isPinned = Boolean(row.pinned || row.section === "pinned");
    const isRunning = Boolean(row.taskRunning || row.loading || row.is_running || row.status === "task_running");
    const stopItem = isRunning
      ? `<button type="button" class="csg-menu-item" role="menuitem" data-ctx-action="row-stop" data-ctx-id="${escapeHtml(id)}">Stop</button>`
      : "";
    return `
      <div data-testid="sidebar-conversation-context-menu" class="csg-popover-card" role="menu" style="top:${y}px;left:${x}px;width:200px;">
        <button type="button" class="csg-menu-item" role="menuitem" data-ctx-action="row-open" data-ctx-id="${escapeHtml(id)}">Open Conversation</button>
        ${stopItem}
        <button type="button" class="csg-menu-item" role="menuitem" data-ctx-action="row-toggle-pin" data-ctx-id="${escapeHtml(id)}">${isPinned ? "Unpin" : "Pin"}</button>
        <button type="button" class="csg-menu-item" role="menuitem" data-ctx-action="row-toggle-unread" data-ctx-id="${escapeHtml(id)}">${row.unread ? "Mark as Read" : "Mark as Unread"}</button>
        <div class="my-1 h-px" style="background:var(--border);"></div>
        <button type="button" class="csg-menu-item" role="menuitem" data-ctx-action="row-archive" data-ctx-id="${escapeHtml(id)}">Archive Conversation</button>
      </div>
    `;
  }

  function bindEvents() {
    const body = document.body;
    const toggleBtn = container.querySelector('[data-testid="sidebar-toggle"]');
    if (toggleBtn && !toggleBtn.dataset.csgSidebarToggleBound && !window.CSGSidebarController) {
      toggleBtn.dataset.csgSidebarToggleBound = "1";
      toggleBtn.addEventListener("click", () => {
        if (window.CSGSidebarController && typeof window.CSGSidebarController.toggle === "function") {
          window.CSGSidebarController.toggle();
          return;
        }
        const collapsed = body.dataset.sidebarCollapsed === "true";
        body.dataset.sidebarCollapsed = collapsed ? "false" : "true";
        document.documentElement.setAttribute("data-sidebar-collapsed", collapsed ? "false" : "true");
        toggleBtn.setAttribute("aria-expanded", collapsed ? "true" : "false");
        notifyCore(SIDEBAR_EVENTS.toggleSidebar, body.dataset.sidebarCollapsed);
      });
    }

    const auxBtn = container.querySelector('[data-testid="toggle-aux-sidebar"]');
    if (auxBtn) {
      auxBtn.addEventListener("click", () => {
        const open = body.dataset.auxOpen === "true";
        body.dataset.auxOpen = open ? "false" : "true";
        auxBtn.setAttribute("aria-expanded", open ? "false" : "true");
        notifyCore(SIDEBAR_EVENTS.toggleAuxSidebar, body.dataset.auxOpen);
      });
    }

    const bindClick = (sel, eventId, detail, onClick) => {
      const el = container.querySelector(sel);
      if (el) {
        el.addEventListener("click", (ev) => {
          if (el.tagName === "A") ev.preventDefault();
          if (typeof onClick === "function") onClick();
          notifyCore(eventId, detail);
        });
      }
    };

    bindClick('[data-testid="new-conversation-button"]', SIDEBAR_EVENTS.newConversation, "NewRun", () => {
      dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.newConversation, J2W_EV_CLICK, { source: "new_conversation_button" });
    });
    bindClick('[data-testid="automations-button"]', SIDEBAR_EVENTS.navAutomations, "Automations");
    bindClick('[data-testid="plugins-button"]', SIDEBAR_EVENTS.navPlugins, "Plugins");
    bindClick('[data-testid="mcp-button"]', SIDEBAR_EVENTS.navPlugins, "MCP", () => {
      window.dispatchEvent(new CustomEvent("csg:open-mcp", { detail: { source: "sidebar" } }));
      if (window.CSGMcpHubView && typeof window.CSGMcpHubView.open === "function") {
        window.CSGMcpHubView.open();
      } else if (window.CSGMcpHubView && typeof window.CSGMcpHubView.show === "function") {
        window.CSGMcpHubView.show();
      }
    });
    bindClick('[data-testid="settings-button"]', SIDEBAR_EVENTS.openSettings, "Settings");
    bindClick('[data-testid="sidebar-search-button"]', SIDEBAR_EVENTS.openSearch, "Search");

    const profileBar = container.querySelector("#agy-sidebar-profile-bar");
    if (profileBar) {
      profileBar.addEventListener("click", (ev) => {
        ev.stopPropagation();
        state.profileMenuOpen = !state.profileMenuOpen;
        notifyCore(SIDEBAR_EVENTS.toggleProfileMenu, String(state.profileMenuOpen));
        render();
      });
    }

    container.querySelectorAll("#agy-account-menu [data-account-id]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const accountId = btn.dataset.accountId;
        state.activeAccountId = accountId;
        state.profileMenuOpen = false;
        if (window.csgAccountsApi && typeof window.csgAccountsApi.selectForIde === "function") {
          window.csgAccountsApi.selectForIde(accountId);
        }
        const acc = getActiveAccount();
        notifyCore(SIDEBAR_EVENTS.switchAccount, accountId);
        window.dispatchEvent(new CustomEvent("csg:account-switch", { detail: { accountId, account: acc } }));
        render();
      });
    });

    const projectsBtn = container.querySelector('[data-action="toggle-projects"]');
    if (projectsBtn) {
      projectsBtn.addEventListener("click", () => {
        state.projectsOpen = !state.projectsOpen;
        dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.projectToggle, J2W_EV_CLICK, {
          section: "projects",
          expanded: state.projectsOpen,
        });
        render();
      });
    }

    const convsBtn = container.querySelector('[data-action="toggle-conversations"]');
    if (convsBtn) {
      convsBtn.addEventListener("click", () => {
        state.conversationsOpen = !state.conversationsOpen;
        render();
      });
    }

    const convsAddBtn = container.querySelector('[data-action="conversations-add"]');
    if (convsAddBtn) {
      convsAddBtn.addEventListener("click", () => {
        dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.newConversation, J2W_EV_CLICK, { source: "conversations_add" });
        notifyCore(SIDEBAR_EVENTS.conversationsAdd, "NewRun");
      });
    }

    container.querySelectorAll("[data-project-id] a").forEach((link) => {
      link.addEventListener("click", (ev) => {
        ev.preventDefault();
        const wrap = link.closest("[data-project-id]");
        const projectId = wrap ? wrap.dataset.projectId : "";
        const project = state.projects.find((p) => p.id === projectId) || null;
        state.activeProjectId = projectId;
        dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.projectToggle, J2W_EV_CLICK, {
          projectId,
          name: project ? project.name : "",
        });
        notifyCore(SIDEBAR_EVENTS.selectProject, projectId);
        window.dispatchEvent(new CustomEvent("csg:open-project", { detail: { projectId, project } }));
        render();
      });
    });

    const pinnedBtn = container.querySelector('[data-action="toggle-pinned"]');
    if (pinnedBtn) {
      pinnedBtn.addEventListener("click", () => {
        state.pinnedOpen = !state.pinnedOpen;
        notifyCore(SIDEBAR_EVENTS.togglePinned, String(state.pinnedOpen));
        render();
      });
    }

    const unreadBtn = container.querySelector('[data-action="toggle-unread"]');
    if (unreadBtn) {
      unreadBtn.addEventListener("click", () => {
        state.unreadOpen = !state.unreadOpen;
        notifyCore(SIDEBAR_EVENTS.toggleUnread, String(state.unreadOpen));
        render();
      });
    }

    const customBtn = container.querySelector('[data-action="toggle-customize"]');
    if (customBtn) {
      customBtn.addEventListener("click", () => {
        state.customizeOpen = !state.customizeOpen;
        notifyCore(SIDEBAR_EVENTS.customizeMenu, String(state.customizeOpen));
        render();
      });
    }

    const projBtn = container.querySelector('[data-action="open-project-modal"]');
    if (projBtn) {
      projBtn.addEventListener("click", () => {
        state.projectModalOpen = !state.projectModalOpen;
        notifyCore(SIDEBAR_EVENTS.addProject, String(state.projectModalOpen));
        render();
      });
    }

    const nameInput = container.querySelector('[data-testid="project-folder-name-input"]');
    if (nameInput) {
      nameInput.addEventListener("input", () => {
        state.projectDraftName = nameInput.value;
      });
    }
    const pathInput = container.querySelector('[data-testid="project-folder-path-input"]');
    if (pathInput) {
      pathInput.addEventListener("input", () => {
        state.projectDraftPath = pathInput.value;
      });
    }

    container.querySelectorAll('[data-action="add-folder"]').forEach((b) =>
      b.addEventListener("click", () => {
        const rawPath = (state.projectDraftPath || "").trim() || `/workspace/${(state.projectDraftName || "project").trim().replace(/\s+/g, "-").toLowerCase()}`;
        if (!state.folders.some((f) => f.path === rawPath)) {
          state.folders.push({ path: rawPath, branch: state.projectDraftBranch || "main", trusted: true });
        }
        state.projectDraftPath = rawPath;
        notifyCore(SIDEBAR_EVENTS.addProjectFolder, rawPath);
        render();
      })
    );

    const confirmProjBtn = container.querySelector('[data-action="confirm-new-project"]');
    if (confirmProjBtn) {
      confirmProjBtn.addEventListener("click", () => {
        const rawName = (state.projectDraftName || "").trim();
        const rawPath = (state.projectDraftPath || "").trim();
        const derivedName = rawName || (rawPath ? rawPath.split("/").filter(Boolean).pop() : "");
        if (derivedName) {
          const slug = derivedName.toLowerCase().replace(/[^a-z0-9._-]+/g, "-");
          const proj = {
            id: `proj-${slug}-${Date.now().toString(36)}`,
            name: derivedName,
            path: rawPath || `/workspace/${slug}`,
            href: `/p/${encodeURIComponent(derivedName)}`,
          };
          state.projects.push(proj);
          state.activeProjectId = proj.id;
          if (!state.folders.some((f) => f.path === proj.path)) {
            state.folders.push({ path: proj.path, branch: state.projectDraftBranch || "main", trusted: true });
          }
          try {
            localStorage.setItem("csg_sidebar_projects", JSON.stringify(state.projects));
          } catch (_) {}
          notifyCore(SIDEBAR_EVENTS.confirmNewProject, proj.id);
          window.dispatchEvent(new CustomEvent("csg:project-created", { detail: { project: proj } }));
        }
        state.projectDraftName = "";
        state.projectDraftPath = "";
        state.projectModalOpen = false;
        render();
      });
    }

    const closeProjBtns = container.querySelectorAll('[data-action="close-project-modal"]');
    closeProjBtns.forEach((b) =>
      b.addEventListener("click", () => {
        state.projectModalOpen = false;
        render();
      })
    );

    container.querySelectorAll("[data-sort]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.sortMode = btn.dataset.sort;
        const evMap = {
          last_updated: SIDEBAR_EVENTS.sortLastUpdated,
          last_user_prompt: SIDEBAR_EVENTS.sortLastPrompt,
          custom: SIDEBAR_EVENTS.sortCustom,
        };
        notifyCore(evMap[state.sortMode] || SIDEBAR_EVENTS.sortLastUpdated, state.sortMode);
        render();
      });
    });

    const agentsToggle = container.querySelector('[data-action="toggle-agents"]');
    if (agentsToggle) {
      agentsToggle.addEventListener("click", () => {
        state.showAgents = !state.showAgents;
        notifyCore(SIDEBAR_EVENTS.toggleAgentsShow, String(state.showAgents));
        render();
      });
    }

    const filterBtn = container.querySelector('[data-action="cycle-filter"]');
    if (filterBtn) {
      filterBtn.addEventListener("click", () => {
        const order = ["all", "pinned", "unread", "24h", "7d", "30d"];
        state.filterActivity = order[(order.indexOf(state.filterActivity) + 1) % order.length];
        notifyCore(SIDEBAR_EVENTS.filterActivity, state.filterActivity);
        render();
      });
    }

    container.querySelectorAll("[data-folder-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.folderIdx);
        if (state.folders[idx]) {
          state.folders[idx].trusted = !state.folders[idx].trusted;
          render();
        }
      });
    });

    container.querySelectorAll('[data-row-id] a[href]').forEach((link) => {
      if (link.closest("[data-project-id]")) return;
      link.addEventListener("click", (ev) => {
        ev.preventDefault();
        const wrap = link.closest("[data-row-id]");
        const rowId = wrap ? wrap.dataset.rowId : "";
        state.activeId = rowId;
        const row = state.rows.find((r) => r.id === rowId) || null;
        if (row) {
          row.unread = false;
          row.has_unread = false;
        }
        dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.conversationSelect, J2W_EV_CLICK, {
          conversationId: rowId,
          title: row ? row.title : "",
        });
        notifyCore(SIDEBAR_EVENTS.selectRow, rowId);
        window.dispatchEvent(new CustomEvent("csg:open-conversation", { detail: { conversationId: rowId, row } }));
        render();
      });
    });

    let draggedStandaloneRowId = "";
    container.querySelectorAll('[data-testid="conversation-row-sidebar"][draggable="true"]').forEach((rowEl) => {
      rowEl.addEventListener("dragstart", (ev) => {
        draggedStandaloneRowId = rowEl.dataset.rowId || "";
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = "move";
          ev.dataTransfer.setData("text/plain", draggedStandaloneRowId);
        }
        rowEl.style.opacity = "0.5";
      });
      rowEl.addEventListener("dragover", (ev) => {
        ev.preventDefault();
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
      });
      rowEl.addEventListener("drop", (ev) => {
        ev.preventDefault();
        const srcId = draggedStandaloneRowId || (ev.dataTransfer && ev.dataTransfer.getData("text/plain")) || "";
        const dstId = rowEl.dataset.rowId || "";
        if (!srcId || !dstId || srcId === dstId) return;
        const rect = rowEl.getBoundingClientRect();
        const insertAfter = ev.clientY > rect.top + rect.height / 2;
        const currentIds = state.rows.map((r) => r.id);
        state.manualOrder = moveIdInOrder(currentIds, srcId, dstId, insertAfter);
        state.sortMode = "custom";
        saveStoredJson(SIDEBAR_ORDER_STORAGE_KEY, state.manualOrder);
        notifyCore(SIDEBAR_EVENTS.sortCustom, state.manualOrder.join(","));
        render();
      });
      rowEl.addEventListener("dragend", () => {
        draggedStandaloneRowId = "";
        rowEl.style.opacity = "";
      });
    });

    container.querySelectorAll('[data-action="archive"]').forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const rowId = btn.dataset.rowId;
        const row = state.rows.find((r) => r.id === rowId);
        if (row) row.archived = true;
        notifyCore(SIDEBAR_EVENTS.archiveRow, rowId);
        render();
      });
    });

    container.querySelectorAll('[data-action="kebab"]').forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        const rect = btn.getBoundingClientRect();
        state.contextMenu = { kind: "row", id: btn.dataset.rowId, x: Math.round(rect.right + 4), y: Math.round(rect.top) };
        notifyCore(SIDEBAR_EVENTS.rowMoreOptions, btn.dataset.rowId);
        render();
      });
    });

    container.querySelectorAll("[data-row-id]").forEach((wrap) => {
      wrap.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        state.contextMenu = { kind: "row", id: wrap.dataset.rowId, x: Math.round(ev.clientX), y: Math.round(ev.clientY) };
        notifyCore(SIDEBAR_EVENTS.rowMoreOptions, wrap.dataset.rowId);
        render();
      });
    });

    container.querySelectorAll("[data-project-id]").forEach((wrap) => {
      wrap.addEventListener("contextmenu", (ev) => {
        ev.preventDefault();
        state.contextMenu = { kind: "project", id: wrap.dataset.projectId, x: Math.round(ev.clientX), y: Math.round(ev.clientY) };
        notifyCore(SIDEBAR_EVENTS.selectProject, wrap.dataset.projectId);
        render();
      });
    });

    container.querySelectorAll("[data-ctx-action]").forEach((item) => {
      item.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const action = item.dataset.ctxAction;
        const id = item.dataset.ctxId;
        if (action === "row-open") {
          state.activeId = id;
          dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.conversationSelect, J2W_EV_CLICK, {
            conversationId: id,
            source: "context_menu",
          });
          notifyCore(SIDEBAR_EVENTS.selectRow, id);
        } else if (action === "row-toggle-pin") {
          const row = state.rows.find((r) => r.id === id);
          if (row) {
            row.pinned = !row.pinned;
            row.section = row.pinned ? "pinned" : "conversations";
          }
          notifyCore(SIDEBAR_EVENTS.pinnedActions, id);
        } else if (action === "row-toggle-unread") {
          const row = state.rows.find((r) => r.id === id);
          if (row) {
            const nextUnread = !(row.has_unread || row.unread);
            row.unread = nextUnread;
            row.has_unread = nextUnread;
          }
          notifyCore(SIDEBAR_EVENTS.selectRow, id);
        } else if (action === "row-archive") {
          const row = state.rows.find((r) => r.id === id);
          if (row) row.archived = true;
          notifyCore(SIDEBAR_EVENTS.archiveRow, id);
        } else if (action === "project-new-conv") {
          dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.newConversation, J2W_EV_CLICK, {
            source: "project_context_menu",
            projectId: id,
          });
          notifyCore(SIDEBAR_EVENTS.newConversation, id);
        } else if (action === "project-trust") {
          state.projectModalOpen = true;
          notifyCore(SIDEBAR_EVENTS.addProject, id);
        } else if (action === "project-remove") {
          state.projects = state.projects.filter((p) => p.id !== id);
          notifyCore(SIDEBAR_EVENTS.selectProject, `remove:${id}`);
        }
        state.contextMenu = null;
        render();
      });
    });

    const sash = container.querySelector('[data-testid="sidebar-sash"]');
    if (sash) {
      let sashDragging = false;
      sash.addEventListener("pointerdown", (ev) => {
        if (sashDragging || ev.button !== 0) return;
        sashDragging = true;
        ev.preventDefault();
        const activePointerId = typeof ev.pointerId === "number" ? ev.pointerId : null;
        let pointerCaptured = false;
        let cleaned = false;
        body.dataset.sidebarResizing = "true";
        if (activePointerId !== null && typeof sash.setPointerCapture === "function") {
          try {
            sash.setPointerCapture(activePointerId);
            pointerCaptured = true;
          } catch (_) {}
        }
        const onMove = (moveEv) => {
          if (cleaned) return;
          if (activePointerId !== null && typeof moveEv.pointerId === "number" && moveEv.pointerId !== activePointerId) return;
          const w = Math.max(200, Math.min(480, Math.round(moveEv.clientX)));
          state.sidebarWidth = w;
          document.documentElement.style.setProperty("--sidebar-width", `${w}px`);
          document.documentElement.style.setProperty("--csg-sidebar-width", `${w}px`);
        };
        const onUp = (upEv) => {
          if (cleaned) return;
          if (
            upEv &&
            (upEv.type === "pointerup" || upEv.type === "pointercancel") &&
            activePointerId !== null &&
            typeof upEv.pointerId === "number" &&
            upEv.pointerId !== activePointerId
          ) {
            return;
          }
          cleaned = true;
          sashDragging = false;
          body.dataset.sidebarResizing = "false";
          if (pointerCaptured && activePointerId !== null && typeof sash.releasePointerCapture === "function") {
            try {
              if (typeof sash.hasPointerCapture !== "function" || sash.hasPointerCapture(activePointerId)) {
                sash.releasePointerCapture(activePointerId);
              }
            } catch (_) {}
          }
          sash.removeEventListener("lostpointercapture", onUp);
          window.removeEventListener("blur", onUp);
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onUp);
          notifyCore(SIDEBAR_EVENTS.resizeSash, String(state.sidebarWidth));
        };
        sash.addEventListener("lostpointercapture", onUp);
        window.addEventListener("blur", onUp);
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onUp);
      });
    }
  }

  window.addEventListener("click", (ev) => {
    let changed = false;
    if (state.contextMenu && !ev.target.closest('[role="menu"]')) {
      state.contextMenu = null;
      changed = true;
    }
    if (state.profileMenuOpen && !ev.target.closest("#agy-account-menu") && !ev.target.closest("#agy-sidebar-profile-bar")) {
      state.profileMenuOpen = false;
      changed = true;
    }
    if (changed) render();
  });

  window.addEventListener("keydown", (ev) => {
    const mod = ev.ctrlKey || ev.metaKey;
    if (ev.key === "Control" || ev.key === "Meta") {
      document.documentElement.dataset.sidebarModifierHeld = "true";
    }
    if (ev.key === "Escape" && state.contextMenu) {
      state.contextMenu = null;
      render();
      return;
    }
    /* Reference openNewConversation: Ctrl+N, Ctrl+Shift+L (never Ctrl+Shift+O) */
    if (mod && ((ev.shiftKey && (ev.key === "L" || ev.key === "l")) || (!ev.shiftKey && (ev.key === "n" || ev.key === "N")))) {
      ev.preventDefault();
      notifyCore(SIDEBAR_EVENTS.newConversation, "NewRun");
      return;
    }
    /* Reference toggleAuxPane: Ctrl+Shift+B, Ctrl+Alt+B */
    if (mod && (ev.shiftKey || ev.altKey) && (ev.key === "b" || ev.key === "B")) {
      ev.preventDefault();
      const auxBtn = container.querySelector('[data-testid="toggle-aux-sidebar"]');
      if (auxBtn) auxBtn.click();
      return;
    }
    /* Reference sidebar.toggleSidebar: Ctrl+B */
    if (mod && !ev.shiftKey && !ev.altKey && (ev.key === "b" || ev.key === "B")) {
      ev.preventDefault();
      const btn = container.querySelector('[data-testid="sidebar-toggle"]');
      if (btn) btn.click();
      return;
    }
    /* Reference settings.open: Ctrl+, -> route:/settings */
    if (mod && !ev.shiftKey && ev.key === ",") {
      ev.preventDefault();
      notifyCore(SIDEBAR_EVENTS.openSettings, "/settings");
      return;
    }
    /* Reference sidebar.selectItem1..9: Ctrl+1..9 */
    if (mod && !ev.shiftKey && !ev.altKey && ev.key >= "1" && ev.key <= "9") {
      const idx = Number(ev.key) - 1;
      const proj = state.projects[idx];
      if (proj) {
        ev.preventDefault();
        state.activeProjectId = proj.id;
        notifyCore(SIDEBAR_EVENTS.selectProject, proj.id);
        render();
      }
    }
  });

  window.addEventListener("keyup", (ev) => {
    if (ev.key === "Control" || ev.key === "Meta") {
      document.documentElement.dataset.sidebarModifierHeld = "false";
    }
  });

  window.addEventListener("csg:sidebar-set-data", (ev) => {
    const d = ev.detail || {};
    if (Array.isArray(d.projects)) state.projects = d.projects.map((p) => ({ ...p }));
    if (Array.isArray(d.rows)) state.rows = d.rows.map((r) => ({ ...r }));
    if (Array.isArray(d.agents)) state.agents = d.agents.map((a) => ({ ...a }));
    if (Array.isArray(d.folders)) state.folders = d.folders.map((f) => ({ ...f }));
    if (Array.isArray(d.accounts)) state.accounts = d.accounts.map((a) => ({ ...a }));
    if (typeof d.activeAccountId === "string") state.activeAccountId = d.activeAccountId;
    render();
  });

  window.addEventListener("csg:accounts-updated", (ev) => {
    const d = ev.detail || {};
    if (Array.isArray(d.accounts)) state.accounts = d.accounts.map((a) => ({ ...a }));
    if (typeof d.activeAccountId === "string") state.activeAccountId = d.activeAccountId;
    render();
  });

  render();
  if (shouldUseCustomSidebar()) {
    mountCustomSidebarSlot(container);
  }
  return {
    state,
    render,
    renderRows(sectionKey = "conversations") {
      return renderRowList(sectionKey);
    },
    setProjects(projects) {
      state.projects = Array.isArray(projects) ? projects.map((p) => ({ ...p })) : [];
      render();
    },
    setConversations(rows) {
      state.rows = Array.isArray(rows) ? rows.map((r) => ({ ...r })) : [];
      render();
    },
    setAccounts(accounts, activeAccountId = null) {
      state.accounts = Array.isArray(accounts) ? accounts.map((a) => ({ ...a })) : [];
      if (activeAccountId) state.activeAccountId = activeAccountId;
      render();
    },
  };
}

if (typeof document !== "undefined") {
  const boot = () => {
    const standaloneRoot = document.getElementById("sidebar-root");
    if (standaloneRoot) {
      window.csgSidebarController = mountSidebar(standaloneRoot);
      return;
    }
    /* When loaded inside the live shell (web/ui/shell/index.html), hydrate the real
     * #csg-projects-list and #csg-conversations-list containers without clobbering
     * the shell's #sidebar-pane chrome or injecting hardcoded fake rows. */
    const shellConvList =
      document.getElementById("csg-conversations-list") ||
      document.querySelector('[data-testid="conversation-list-sidebar"]');
    const shellProjList =
      document.getElementById("csg-projects-list") ||
      document.querySelector('[data-testid="sidebar-projects-rows"]');
    if ((shellConvList || shellProjList) && document.body.dataset.csgSidebarHydrated !== "1") {
      document.body.dataset.csgSidebarHydrated = "1";
      bindCtrlHeldShortcutReveal();

      const formatRelativeAge = (raw) => {
        if (raw === null || raw === undefined || raw === "") return "";
        const s = String(raw).trim();
        if (!s) return "";
        if (/^(now|\d+[smhdw])$/i.test(s)) return s;
        let ms = NaN;
        if (/^\d+(\.\d+)?$/.test(s)) {
          const n = Number(s);
          ms = n > 1e12 ? n : n * 1000;
        } else {
          ms = Date.parse(s);
        }
        if (!Number.isFinite(ms)) return s;
        const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
        if (diffSec < 60) return "now";
        const mins = Math.floor(diffSec / 60);
        if (mins < 60) return `${mins}m`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs}h`;
        const days = Math.floor(hrs / 24);
        return `${days}d`;
      };

      const parseEpochMs = (raw) => {
        if (raw === null || raw === undefined || raw === "") return 0;
        const s = String(raw).trim();
        if (!s || /^(now|\d+[smhdw])$/i.test(s)) return 0;
        let ms = NaN;
        if (/^\d+(\.\d+)?$/.test(s)) {
          const n = Number(s);
          ms = n > 1e12 ? n : n * 1000;
        } else {
          ms = Date.parse(s);
        }
        return Number.isFinite(ms) ? Math.floor(ms) : 0;
      };

      const UUID_TITLE_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      const normalizeRow = (c) => {
        if (!c || typeof c !== "object") return null;
        if (
          c.is_subagent ||
          c.isSubagent ||
          c.parent_conversation_id ||
          c.parentConversationId ||
          c.parent_id ||
          c.parentId ||
          c.kind === "subagent" ||
          c.type === "subagent"
        ) {
          return null;
        }
        const id = String(c.conversation_id || c.id || "").trim();
        const title = String(c.title || c.name || "").trim();
        if (!title || UUID_TITLE_RE.test(title)) return null;
        const extractProjectName = (rec) => {
          const direct = String(rec.project || rec.project_name || "").trim();
          if (direct && !direct.includes("/") && !UUID_TITLE_RE.test(direct) && direct !== "outside-of-project" && direct !== "default-cli-project") {
            return direct;
          }
          const rawWs = String(rec.workspace || rec.workspace_uris || "").trim();
          if (rawWs) {
            const first = rawWs.replace(/^\[?"?/, "").split(/[",\s]+/)[0].replace(/^file:\/\//i, "").replace(/\/+$/, "");
            const m = first.match(/\/(?:home\/[^/]+\/src|src|workspace)\/([^/]+)$/);
            if (m && m[1]) return m[1];
          }
          const pid = String(rec.project_id || "").trim();
          if (pid && !pid.includes("/") && !UUID_TITLE_RE.test(pid) && pid !== "outside-of-project" && pid !== "default-cli-project") {
            return pid;
          }
          return "";
        };

        const rawTs = c.last_modified_time ?? c.updated_at ?? c.updated ?? c.timestamp ?? "";
        const tsMs = parseEpochMs(rawTs);
        const lastPromptMs = parseEpochMs(c.last_user_prompt_time ?? c.last_prompt_at ?? rawTs);
        const stStr = String(c.status || c.run_status || "").toLowerCase();
        const taskRunning = Boolean(
          c.taskRunning ||
            c.task_running ||
            /task[_-]?running|background/.test(stStr) ||
            Number(c.running_tasks || c.active_tasks || 0) > 0
        );
        const loading = Boolean(
          c.is_running === true ||
            c.loading === true ||
            c.running === true ||
            (!taskRunning && /running|active|in_progress|working/.test(stStr))
        );
        const convId = id || title;
        if (archivedIds.has(convId)) return null;
        const pinned =
          Object.prototype.hasOwnProperty.call(pinnedOverrides, convId)
            ? Boolean(pinnedOverrides[convId])
            : Boolean(c.pinned);
        const hasUnread = c.has_unread === true;
        return {
          id: convId,
          title,
          href: c.href || `/c/${encodeURIComponent(convId)}`,
          age: formatRelativeAge(rawTs),
          tsMs,
          lastPromptMs,
          hasUnread,
          unread: hasUnread,
          loading,
          taskRunning,
          pinned,
          project: extractProjectName(c),
        };
      };

      const normalizeProject = (p) => {
        if (!p) return null;
        if (typeof p === "string") {
          const name = p.trim();
          return name && !name.includes("/") ? { id: `proj-${name}`, name, path: "", href: `/p/${encodeURIComponent(name)}` } : null;
        }
        const name = String(p.name || p.id || "").trim();
        if (!name || name.includes("/")) return null;
        return {
          id: String(p.id || `proj-${name}`),
          name,
          path: String(p.path || ""),
          href: p.href || `/p/${encodeURIComponent(name)}`,
        };
      };

      let activeConvId = "";
      let activeProjId = "";
      let cachedProjects = [];
      let cachedConversations = [];
      const savedPrefs = loadStoredJson(SIDEBAR_PREFS_STORAGE_KEY, {});
      let shellGroupBy = savedPrefs.groupBy || "status";
      let shellSortMode = savedPrefs.sortMode || "last_updated";
      let shellFilterMode = savedPrefs.filterMode || "all";
      let shellArchivedOnly = Boolean(savedPrefs.archivedOnly);
      let shellShowProjectFolders = savedPrefs.showProjectFolders !== false;
      let shellManualOrder = loadStoredJson(SIDEBAR_ORDER_STORAGE_KEY, []);
      const archivedIds = new Set(loadStoredJson(SIDEBAR_ARCHIVED_STORAGE_KEY, []));
      const pinnedOverrides = loadStoredJson(SIDEBAR_PINNED_STORAGE_KEY, {});
      let draggedShellRowId = "";
      const expandedProjects = new Set();
      const expandedProjectShowAll = new Set();
      const projectConversationsCache = new Map();
      const projectConversationsControllers = new Map();
      const projectConversationsLoading = new Set();
      const projectConversationsRetryTimers = new Map();
      const fetchProjectConversations = (projName, attempt = 0) => {
        const key = String(projName || "").trim().toLowerCase();
        if (!key) return;
        const prevTimer = projectConversationsRetryTimers.get(key);
        if (prevTimer) {
          clearTimeout(prevTimer);
          projectConversationsRetryTimers.delete(key);
        }
        const prevCtrl = projectConversationsControllers.get(key);
        if (prevCtrl) {
          try { prevCtrl.abort(); } catch (_) {}
        }
        const ctrl = typeof AbortController === "function" ? new AbortController() : null;
        if (ctrl) projectConversationsControllers.set(key, ctrl);
        projectConversationsLoading.add(key);
        const apiBase = (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string") ? window.__CSG_API_BASE__ : "";
        const scheduleRetryOrFinish = () => {
          if (ctrl && projectConversationsControllers.get(key) === ctrl) {
            projectConversationsControllers.delete(key);
          }
          if (attempt < 2) {
            const delayMs = 300 * (attempt + 1);
            const tid = setTimeout(() => {
              projectConversationsRetryTimers.delete(key);
              const stillExpanded = cachedProjects.some(
                (p) => p && String(p.name || "").trim().toLowerCase() === key && expandedProjects.has(p.id)
              );
              if (!stillExpanded) {
                projectConversationsLoading.delete(key);
                return;
              }
              fetchProjectConversations(projName, attempt + 1);
            }, delayMs);
            projectConversationsRetryTimers.set(key, tid);
            return;
          }
          projectConversationsLoading.delete(key);
          renderProjectsIntoShell(cachedProjects);
        };
        fetch(`${apiBase}/api/conversations?project=${encodeURIComponent(projName)}&limit=60`, {
          credentials: "include",
          signal: ctrl ? ctrl.signal : undefined,
        })
          .then((r) => {
            if (!r || !r.ok) throw new Error(`HTTP ${r ? r.status : 0}`);
            return r.json();
          })
          .then((data) => {
            if (ctrl && projectConversationsControllers.get(key) !== ctrl) {
              return;
            }
            if (ctrl) projectConversationsControllers.delete(key);
            projectConversationsLoading.delete(key);
            if (!data) {
              renderProjectsIntoShell(cachedProjects);
              return;
            }
            const list = Array.isArray(data?.conversations) ? data.conversations : Array.isArray(data) ? data : [];
            const normalized = list.map(normalizeRow).filter((c) => c && !archivedIds.has(c.id));
            projectConversationsCache.set(key, normalized);
            renderProjectsIntoShell(cachedProjects);
          })
          .catch((err) => {
            if (ctrl && projectConversationsControllers.get(key) !== ctrl) {
              return;
            }
            if (err && err.name === "AbortError") {
              projectConversationsControllers.delete(key);
              projectConversationsLoading.delete(key);
              return;
            }
            scheduleRetryOrFinish();
          });
      };
      try {
        activeConvId = new URLSearchParams(window.location.search).get("c") || "";
      } catch (_) {}

      const persistShellPrefs = () => {
        saveStoredJson(SIDEBAR_PREFS_STORAGE_KEY, {
          groupBy: shellGroupBy,
          sortMode: shellSortMode,
          filterMode: shellFilterMode,
          archivedOnly: shellArchivedOnly,
          showProjectFolders: shellShowProjectFolders,
        });
      };

      const applyShowProjectFolders = () => {
        const projHdr = document.getElementById("projects-section-header");
        const projHdrRow = projHdr ? projHdr.closest('[data-testid="section-header"]') || projHdr.closest(".group\\/section-header") : null;
        if (projHdrRow) projHdrRow.style.display = shellShowProjectFolders ? "" : "none";
        if (shellProjList) shellProjList.style.display = shellShowProjectFolders ? "" : "none";
      };

      const syncPinnedToTabstrip = (row, isPinned, skipEvent = false) => {
        if (!row) return;
        pinnedOverrides[row.id] = Boolean(isPinned);
        saveStoredJson(SIDEBAR_PINNED_STORAGE_KEY, pinnedOverrides);
        if (!skipEvent) {
          window.dispatchEvent(
            new CustomEvent("csg:conversation-pin-toggled", {
              detail: { conversationId: row.id, pinned: Boolean(isPinned), title: row.title, row },
            })
          );
        }
        if (window.csgShell && typeof window.csgShell.syncPinnedTab === "function") {
          window.csgShell.syncPinnedTab(row.id, Boolean(isPinned), row);
        }
      };

      const archiveShellConversation = (rid, opts = {}) => {
        if (!rid) return;
        archivedIds.add(rid);
        saveStoredJson(SIDEBAR_ARCHIVED_STORAGE_KEY, Array.from(archivedIds));
        notifyCore(SIDEBAR_EVENTS.archiveRow, rid);
        if (!opts.skipRemote) {
          window.dispatchEvent(
            new CustomEvent("csg:conversation-archived", { detail: { conversationId: rid } })
          );
        }
        cachedConversations = cachedConversations.filter((x) => x.id !== rid);
        renderIntoShell(cachedConversations);
      };

      const togglePinShellConversation = (rid, opts = {}) => {
        const row = cachedConversations.find((x) => x.id === rid);
        if (!row) return;
        row.pinned = typeof opts.nextPinned === "boolean" ? opts.nextPinned : !row.pinned;
        syncPinnedToTabstrip(row, row.pinned, Boolean(opts.skipRemote));
        notifyCore(SIDEBAR_EVENTS.pinnedActions, rid);
        renderIntoShell(cachedConversations);
      };

      let cachedConvRowEls = null;
      let cachedPinnedSectionEl = null;
      let cachedPinnedListEl = null;
      let cachedTabstripEl = null;

      const replaceHtmlWithFragment = (hostEl, html) => {
        if (!hostEl) return;
        if (typeof document !== "undefined" && typeof document.createElement === "function" && typeof hostEl.replaceChildren === "function") {
          const tpl = document.createElement("template");
          if ("content" in tpl) {
            tpl.innerHTML = html;
            hostEl.replaceChildren(tpl.content);
            return;
          }
        }
        hostEl.innerHTML = html;
      };

      const syncActiveNavButtons = () => {
        const dest = (document.body && document.body.dataset && document.body.dataset.csgDestination) || "NewRun";
        const pairs = [
          ["new-conversation-button", dest === "NewRun"],
          ["automations-button", dest === "Automations"],
          ["plugins-button", dest === "Plugins"],
          ["mcp-button", dest === "McpHub"],
        ];
        for (const [id, isSel] of pairs) {
          const el = document.getElementById(id);
          if (!el) continue;
          el.dataset.selected = isSel ? "true" : "false";
          if (isSel) {
            el.setAttribute("aria-current", "page");
          } else {
            el.removeAttribute("aria-current");
          }
          el.style.fontWeight = "";
        }
      };

      const syncActiveRowHighlight = (convId) => {
        activeConvId = String(convId || "");
        if (!cachedConvRowEls || (cachedConvRowEls.length > 0 && !cachedConvRowEls[0].isConnected)) {
          const collected = [];
          const roots = [shellConvList, shellProjList, cachedPinnedListEl].filter(Boolean);
          for (const rootEl of roots) {
            const nodes = rootEl.querySelectorAll('[data-testid="conversation-row-sidebar"]');
            for (const el of nodes) collected.push(el);
          }
          cachedConvRowEls = collected;
        }
        for (const el of cachedConvRowEls) {
          if (!el || !el.isConnected) continue;
          const isSel = Boolean(activeConvId && el.dataset.cascadeId === activeConvId);
          const nextSel = isSel ? "true" : "false";
          if (el.dataset.selected === nextSel) continue;
          el.dataset.selected = nextSel;
          el.style.setProperty("--row-bg", isSel ? "var(--sidebar-secondary, var(--agy-theme-selected-bg, #2b001c))" : "var(--sidebar)");
          el.style.backgroundColor = isSel ? "var(--sidebar-secondary, var(--agy-theme-selected-bg, #2b001c))" : "";
          el.style.color = isSel ? "var(--foreground)" : "";
          el.style.fontWeight = "";
        }
      };

      const bindSectionToggle = (sectionKey, listEl) => {
        if (!listEl) return;
        const btn = document.querySelector(`[data-sidebar-section-toggle="${sectionKey}"]`);
        if (!btn || btn.dataset.csgToggleBound === "1") return;
        btn.dataset.csgToggleBound = "1";
        btn.classList.add("rounded-[6px]", "px-1.5", "-ml-1.5", "transition-colors", "hover:bg-sidebar-muted", "hover:text-foreground");
        const applyHover = (on) => {
          if (on) {
            btn.setAttribute("data-agy-hover", "1");
          } else {
            btn.removeAttribute("data-agy-hover");
          }
        };
        btn.addEventListener("mouseenter", () => applyHover(true));
        btn.addEventListener("mouseleave", () => applyHover(false));
        btn.addEventListener("pointerenter", () => applyHover(true));
        btn.addEventListener("pointerleave", () => applyHover(false));
        const hdr = btn.closest("#projects-section-header, #conversations-section-header");
        if (hdr) {
          hdr.addEventListener("mouseenter", () => applyHover(true));
          hdr.addEventListener("mouseleave", () => applyHover(false));
        }
        btn.addEventListener("click", () => {
          const expanded = btn.getAttribute("aria-expanded") !== "false";
          const next = !expanded;
          btn.setAttribute("aria-expanded", next ? "true" : "false");
          listEl.style.display = next ? "" : "none";
          const chev = btn.querySelector("svg");
          if (chev) chev.style.transform = next ? "" : "rotate(-90deg)";
          if (sectionKey === "projects") {
            dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.projectToggle, J2W_EV_CLICK, {
              section: "projects",
              expanded: next,
            });
          }
        });
      };
      bindSectionToggle("projects", shellProjList);
      bindSectionToggle("conversations", shellConvList);

      /* Hydrate verbatim sidebar data-testid anchors on shell chrome */
      const hydrateShellSidebarAnchors = () => {
        const scrollHost =
          document.getElementById("conversation-list-sidebar") ||
          document.querySelector('[data-testid="conversation-list-sidebar"]');
        if (!scrollHost) return;
        scrollHost.style.scrollbarGutter = "auto";
        scrollHost.style.scrollbarWidth = "none";
        scrollHost.style.paddingLeft = "8px";
        scrollHost.style.paddingRight = "8px";
        const projHeading = document.getElementById("projects-section-header");
        if (shellProjList) {
          shellProjList.classList.add("mt-1.5");
        }
        const projHdrRow = projHeading ? projHeading.closest(".group\\/section-header") : null;
        if (projHdrRow && !scrollHost.querySelector('[data-testid="section-header"]')) {
          const wrap = document.createElement("div");
          wrap.setAttribute("data-testid", "section-header");
          wrap.setAttribute("data-title", "Projects");
          wrap.setAttribute("data-collapsed", "false");
          projHdrRow.parentNode.insertBefore(wrap, projHdrRow);
          wrap.appendChild(projHdrRow);
        }
        const addProjBtn = scrollHost.querySelector('[data-testid="sidebar-add-project-button"]');
        if (addProjBtn) {
          addProjBtn.classList.add("text-muted-foreground");
          addProjBtn.style.fontSize = "14px";
          addProjBtn.style.lineHeight = "20px";
          addProjBtn.style.fontWeight = "450";
          addProjBtn.setAttribute("title", addProjBtn.getAttribute("aria-label") || "Create New Project");
          addProjBtn.innerHTML = svgHtml("createFolder", 16);
          if (addProjBtn.parentElement && !addProjBtn.parentElement.hasAttribute("data-testid")) {
            addProjBtn.parentElement.setAttribute("data-testid", "section-hover-reveal");
            addProjBtn.parentElement.setAttribute("data-section-active", "false");
          }
        }
        const customBtn = scrollHost.querySelector('button[aria-label="Customize Sidebar"]');
        if (customBtn) {
          customBtn.setAttribute("title", "Customize Sidebar");
          if (!customBtn.hasAttribute("data-testid")) {
            customBtn.setAttribute("data-testid", "customize-sidebar-button");
            customBtn.className = AGY_ICON_BTN_SM;
          }
        }
        /* Ensure a visible Customize Sidebar trigger exists in Projects header actions and opens the popover */
        let visibleCustomBtn = projHdrRow ? projHdrRow.querySelector('[data-testid="customize-sidebar-button"]') : null;
        if (!visibleCustomBtn && projHdrRow) {
          const actionsHost = projHdrRow.querySelector(".flex.items-center.justify-end");
          if (actionsHost) {
            visibleCustomBtn = document.createElement("button");
            visibleCustomBtn.type = "button";
            visibleCustomBtn.className = AGY_ICON_BTN_SM;
            visibleCustomBtn.style.fontSize = "14px";
            visibleCustomBtn.style.lineHeight = "20px";
            visibleCustomBtn.style.fontWeight = "450";
            visibleCustomBtn.setAttribute("data-testid", "customize-sidebar-button");
            visibleCustomBtn.setAttribute("aria-label", "Customize Sidebar");
            visibleCustomBtn.setAttribute("title", "Customize Sidebar");
            visibleCustomBtn.setAttribute("aria-haspopup", "menu");
            visibleCustomBtn.setAttribute("aria-expanded", "false");
            visibleCustomBtn.innerHTML = svgHtml("tune", 16);
            actionsHost.appendChild(visibleCustomBtn);
            if (customBtn && customBtn !== visibleCustomBtn) {
              customBtn.remove();
            }
          }
        }
        let activeCustomizeClose = null;
        const openCustomizePopover = (anchorEl) => {
          const existingPop = document.querySelector('[data-testid="customize-sidebar-menu"]');
          if (existingPop) {
            if (typeof activeCustomizeClose === "function") {
              activeCustomizeClose();
            } else {
              existingPop.remove();
              if (anchorEl) anchorEl.setAttribute("aria-expanded", "false");
            }
            return;
          }
          const pop = document.createElement("div");
          pop.setAttribute("data-testid", "customize-sidebar-menu");
          pop.setAttribute("role", "menu");
          pop.setAttribute("aria-label", "Customize Sidebar");
          pop.setAttribute("aria-orientation", "vertical");
          pop.setAttribute("data-open", "");
          pop.className = "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none p-1 flex flex-col gap-px";
          const r = anchorEl ? anchorEl.getBoundingClientRect() : { left: 220, right: 240, bottom: 238 };
          pop.style.cssText = `position:fixed;top:${Math.round(r.bottom + 4)}px;left:${Math.max(8, Math.round(r.left))}px;width:240px;z-index:2147482600;`;
          const groupOpts = [
            ["status", "Status"],
            ["project", "Projects"],
            ["none", "None"],
          ];
          const sortOpts = [
            ["last_updated", "Last Updated"],
            ["last_user_prompt", "Last Prompt"],
            ["custom", "Manual Order"],
          ];
          const filterOpts = [
            ["all", "All"],
            ["pinned", "Pinned"],
            ["unread", "Unread"],
            ["24h", "24h"],
            ["7d", "7d"],
            ["30d", "30d"],
          ];
          const labelOf = (list, val, fallback) => {
            const hit = list.find(([k]) => k === val);
            return hit ? hit[1] : fallback;
          };
          const chevSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="${SIDEBAR_ICONS.chevronDown.viewBox}" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-60" style="transform:rotate(-90deg);"><path d="${SIDEBAR_ICONS.chevronDown.paths[0]}"></path></svg>`;
          const itemCls = "agy-overlay-item flex items-center justify-between gap-2 w-full rounded-md px-2 py-1 text-left cursor-pointer border-0 bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground";
          const renderMenuItems = () => {
            const groupLabel = labelOf(groupOpts, shellGroupBy, "Status");
            const sortLabel = labelOf(sortOpts, shellSortMode, "Last Updated");
            const filterLabel = labelOf(filterOpts, shellFilterMode, "All");
            pop.innerHTML = `
              <button type="button" role="menuitem" data-testid="customize-group-by" data-customize-action="group-by" aria-haspopup="menu" class="${itemCls}" style="font-size:13px;line-height:19px;">
                <span class="truncate">Group By</span>
                <span class="inline-flex items-center gap-1 text-xs text-muted-foreground shrink-0"><span>${groupLabel}</span>${chevSvg}</span>
              </button>
              <button type="button" role="menuitem" data-testid="customize-sort-by" data-customize-action="sort-by" aria-haspopup="menu" class="${itemCls}" style="font-size:13px;line-height:19px;">
                <span class="truncate">Sort By</span>
                <span class="inline-flex items-center gap-1 text-xs text-muted-foreground shrink-0"><span>${sortLabel}</span>${chevSvg}</span>
              </button>
              <button type="button" role="menuitem" data-testid="customize-filters" data-customize-action="filters" aria-haspopup="menu" class="${itemCls}" style="font-size:13px;line-height:19px;">
                <span class="truncate">Filters</span>
                <span class="inline-flex items-center gap-1 text-xs text-muted-foreground shrink-0"><span>${filterLabel}</span>${chevSvg}</span>
              </button>
              <button type="button" role="menuitemcheckbox" aria-checked="${shellArchivedOnly ? "true" : "false"}" data-testid="customize-archived-only" data-customize-action="archived-only" class="${itemCls}" style="font-size:13px;line-height:19px;">
                <span class="truncate">Archived Only</span>
                <span class="inline-flex items-center justify-center rounded-full transition-colors shrink-0" style="width:28px;height:16px;padding:2px;background:${shellArchivedOnly ? "var(--primary, #2F71E3)" : "rgba(255,255,255,0.16)"};justify-content:${shellArchivedOnly ? "flex-end" : "flex-start"};"><span style="width:12px;height:12px;border-radius:9999px;background:#fff;display:block;"></span></span>
              </button>
              <div role="separator" class="h-px bg-border my-1 -mx-1"></div>
              <button type="button" role="menuitem" data-testid="customize-advanced" data-customize-action="advanced" class="${itemCls}" style="font-size:13px;line-height:19px;">
                <span class="truncate">Advanced</span>
              </button>
            `;
          };
          renderMenuItems();
          document.body.appendChild(pop);
          const popRect = pop.getBoundingClientRect();
          const vw = window.innerWidth || 1280;
          const vh = window.innerHeight || 800;
          const clampedLeft = Math.max(8, Math.min(Math.round(r.left), Math.round(vw - popRect.width - 8)));
          const clampedTop = Math.max(8, Math.min(Math.round(r.bottom + 4), Math.round(vh - popRect.height - 8)));
          pop.style.left = `${clampedLeft}px`;
          pop.style.top = `${clampedTop}px`;
          if (anchorEl) anchorEl.setAttribute("aria-expanded", "true");

          const closePop = () => {
            pop.remove();
            if (anchorEl) anchorEl.setAttribute("aria-expanded", "false");
            window.removeEventListener("click", dismiss, true);
            window.removeEventListener("keydown", dismiss, true);
            if (activeCustomizeClose === closePop) activeCustomizeClose = null;
          };
          activeCustomizeClose = closePop;
          const dismiss = (ev) => {
            if (ev.type === "keydown" && ev.key !== "Escape") return;
            if (ev.type === "click" && (pop.contains(ev.target) || (anchorEl && anchorEl.contains(ev.target)))) return;
            if (ev.type === "keydown" && ev.key === "Escape") {
              ev.preventDefault();
              ev.stopPropagation();
            }
            closePop();
          };
          pop.addEventListener("click", (ev) => {
            const btn = ev.target && ev.target.closest("[data-customize-action]");
            if (!btn) return;
            ev.preventDefault();
            ev.stopPropagation();
            const act = btn.getAttribute("data-customize-action");
            if (act === "group-by") {
              const idx = groupOpts.findIndex(([k]) => k === shellGroupBy);
              const next = groupOpts[(idx + 1) % groupOpts.length][0];
              shellGroupBy = next;
              shellShowProjectFolders = next !== "none";
              persistShellPrefs();
              applyShowProjectFolders();
              renderMenuItems();
            } else if (act === "sort-by") {
              const idx = sortOpts.findIndex(([k]) => k === shellSortMode);
              const next = sortOpts[(idx + 1) % sortOpts.length][0];
              window.csgSidebarController?.setSortMode?.(next);
              renderMenuItems();
            } else if (act === "filters") {
              const idx = filterOpts.findIndex(([k]) => k === shellFilterMode);
              const next = filterOpts[(idx + 1) % filterOpts.length][0];
              window.csgSidebarController?.setFilterMode?.(next);
              renderMenuItems();
            } else if (act === "archived-only") {
              shellArchivedOnly = !shellArchivedOnly;
              persistShellPrefs();
              renderIntoShell(cachedConversations);
              renderMenuItems();
            } else if (act === "advanced") {
              closePop();
              window.dispatchEvent(new CustomEvent("csg:open-settings", { detail: { tab: "appearance", pane: "appearance" } }));
            }
          });
          setTimeout(() => {
            window.addEventListener("click", dismiss, true);
            window.addEventListener("keydown", dismiss, true);
          }, 0);
        };
        if (document.body && document.body.dataset.csgCustomizeDelegated !== "1") {
          document.body.dataset.csgCustomizeDelegated = "1";
          document.addEventListener("click", (ev) => {
            const btn = ev.target && ev.target.closest('[data-testid="customize-sidebar-button"], button[aria-label="Customize Sidebar"]');
            if (!btn) return;
            ev.preventDefault();
            ev.stopPropagation();
            notifyCore(SIDEBAR_EVENTS.customizeMenu, "toggle");
            openCustomizePopover(btn);
          }, true);
        }
        applyShowProjectFolders();
        /* Separate collapsible Pinned section above Projects (shown only when Browser Tabs are disabled) */
        let pinnedSectionEl = document.getElementById("csg-pinned-section");
        if (!pinnedSectionEl) {
          pinnedSectionEl = document.createElement("div");
          pinnedSectionEl.id = "csg-pinned-section";
          pinnedSectionEl.setAttribute("data-testid", "pinned-section");
          pinnedSectionEl.className = "mb-3";
          pinnedSectionEl.style.display = "none";
          pinnedSectionEl.innerHTML = `
            <div data-testid="section-header" data-title="Pinned" data-collapsed="false">
              <div id="pinned-section-header" data-testid="pinned-section-header" class="${AGY_SECTION_HEADER.replace(" bg-sidebar", "")}" style="background-color:transparent;padding-bottom:4px;font-size:12px;font-weight:450;line-height:16px;">
                <button type="button" data-section-toggle="pinned" aria-expanded="true" class="flex items-center gap-1 text-xs font-[450] leading-4 text-muted-foreground hover:text-foreground cursor-pointer border-0 bg-transparent p-0" style="font-size:12px;font-weight:450;line-height:16px;">
                  <span>Pinned</span>
                  <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="${SIDEBAR_ICONS.chevronDown.viewBox}" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-0 transition-all duration-150"><path d="${SIDEBAR_ICONS.chevronDown.paths[0]}"></path></svg>
                </button>
              </div>
            </div>
            <div id="csg-pinned-list" class="flex flex-col gap-0.5"></div>`;
          const projAnchor =
            scrollHost.querySelector('[data-testid="section-header"][data-title="Projects"]') ||
            (projHdrRow ? projHdrRow.closest('[data-testid="section-header"]') || projHdrRow : null);
          if (projAnchor && projAnchor.parentNode) {
            projAnchor.parentNode.insertBefore(pinnedSectionEl, projAnchor);
          } else {
            scrollHost.prepend(pinnedSectionEl);
          }
          const pinnedListEl = pinnedSectionEl.querySelector("#csg-pinned-list");
          if (pinnedListEl) bindSectionToggle("pinned", pinnedListEl);
        }
        const settingsBtn = document.querySelector('#sidebar-footer [data-testid="settings-button"]');
        if (settingsBtn && !settingsBtn.classList.contains("flex-grow")) {
          settingsBtn.classList.add("flex-grow");
        }
        const newConvBtn = document.getElementById("new-conversation-button");
        if (newConvBtn) {
          let kbd = newConvBtn.querySelector('[data-testid="new-conversation-shortcut"]');
          if (!kbd) {
            kbd = document.createElement("kbd");
            kbd.setAttribute("aria-hidden", "true");
            kbd.setAttribute("data-testid", "new-conversation-shortcut");
            kbd.className = "agy-sidebar-shortcut-hint agy-shortcut-keycap font-sans ml-auto -mr-0.5 shrink-0 items-center justify-center hidden group-hover/sidebar-button:inline-flex group-focus-visible/sidebar-button:inline-flex";
            newConvBtn.appendChild(kbd);
          } else {
            kbd.classList.remove("text-xs", "text-muted-foreground");
          }
          if (kbd.textContent !== "Ctrl+Shift+O") kbd.textContent = "Ctrl+Shift+O";
          if (newConvBtn.dataset.csgJ2wNewConvBound !== "1") {
            newConvBtn.dataset.csgJ2wNewConvBound = "1";
            newConvBtn.addEventListener("click", () => {
              dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.newConversation, J2W_EV_CLICK, {
                source: "new_conversation_button",
              });
            });
          }
        }
        const navItems = document.querySelector('[data-testid="sidebar-navigation-items"]');
        if (navItems && !navItems.querySelector('[data-testid="mcp-button"]')) {
          const pluginsLink = navItems.querySelector('[data-testid="plugins-button"]');
          const mcpWrap = document.createElement("div");
          mcpWrap.className = "group relative flex w-full items-center";
          const mcpLink = document.createElement("a");
          mcpLink.id = "mcp-button";
          mcpLink.href = "/mcp";
          mcpLink.setAttribute("data-testid", "mcp-button");
          mcpLink.className = pluginsLink ? pluginsLink.className : AGY_NAV_BTN_GHOST;
          mcpLink.style.height = "32px";
          mcpLink.innerHTML = `<span class="shrink-0 flex items-center"><span class="flex shrink-0 [&_svg]:size-4">${svgHtml("mcp", 16)}</span></span><span class="truncate">MCP</span>`;
          mcpWrap.appendChild(mcpLink);
          const pluginsAnchor = pluginsLink && pluginsLink.parentElement && pluginsLink.parentElement.parentElement === navItems
            ? pluginsLink.parentElement
            : pluginsLink;
          if (pluginsAnchor && pluginsAnchor.nextSibling) {
            navItems.insertBefore(mcpWrap, pluginsAnchor.nextSibling);
          } else {
            navItems.appendChild(mcpWrap);
          }
        }
        const mcpBtn = document.querySelector('[data-testid="mcp-button"]');
        if (mcpBtn && mcpBtn.dataset.csgMcpBound !== "1") {
          mcpBtn.dataset.csgMcpBound = "1";
          mcpBtn.addEventListener("click", (ev) => {
            ev.preventDefault();
            notifyCore(SIDEBAR_EVENTS.navPlugins, "MCP");
            window.dispatchEvent(new CustomEvent("csg:open-mcp", { detail: { source: "sidebar" } }));
            if (window.CSGMcpHubView && typeof window.CSGMcpHubView.open === "function") {
              window.CSGMcpHubView.open();
            } else if (window.CSGMcpHubView && typeof window.CSGMcpHubView.show === "function") {
              window.CSGMcpHubView.show();
            }
          });
        }
        const convsAddShellBtn = document.querySelector('[data-testid="conversations-add-button"]');
        if (convsAddShellBtn && convsAddShellBtn.dataset.csgJ2wNewConvBound !== "1") {
          convsAddShellBtn.dataset.csgJ2wNewConvBound = "1";
          convsAddShellBtn.addEventListener("click", () => {
            dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.newConversation, J2W_EV_CLICK, {
              source: "conversations_add",
            });
          });
        }
        const sidebarPane = document.getElementById("sidebar-pane");
        if (sidebarPane) {
          sidebarPane.querySelectorAll("button[aria-label]").forEach((btn) => {
            if (!btn.getAttribute("title")) {
              btn.setAttribute("title", btn.getAttribute("aria-label"));
            }
          });
        }
        ["projects-section-header", "conversations-section-header"].forEach((hid) => {
          const h = document.getElementById(hid);
          if (!h) return;
          h.style.fontSize = "12px";
          h.style.fontWeight = "450";
          h.style.lineHeight = "16px";
          const btn = h.querySelector("button");
          if (btn) {
            btn.style.fontSize = "12px";
            btn.style.fontWeight = "450";
            btn.style.lineHeight = "16px";
          }
        });
        scrollHost.querySelectorAll(".agy-sidebar-row").forEach((rowEl) => {
          rowEl.style.fontSize = "var(--dm-text-base, 14px)";
          rowEl.style.lineHeight = "20px";
          rowEl.style.fontWeight = "";
        });
        syncActiveNavButtons();
      };
      hydrateShellSidebarAnchors();

      if (typeof MutationObserver === "function" && document.body) {
        const destObs = new MutationObserver(() => syncActiveNavButtons());
        destObs.observe(document.body, {
          attributes: true,
          attributeFilter: ["data-csg-destination"],
        });
      }

      const renderConversationRowHtml = (row) => {
        const isSel = Boolean(activeConvId && row.id === activeConvId);
        const selStyle = isSel
          ? "--row-bg: var(--sidebar-secondary, var(--agy-theme-selected-bg, #2b001c)); background-color: var(--sidebar-secondary, var(--agy-theme-selected-bg, #2b001c)); color: var(--foreground); border-top-color: transparent; padding: 5px 8px 6px; font-size: var(--dm-text-base, 14px); line-height: 20px;"
          : "--row-bg: var(--sidebar); border-top-color: transparent; padding: 5px 8px 6px; font-size: var(--dm-text-base, 14px); line-height: 20px;";
        const statusParts = [];
        if (row.taskRunning) statusParts.push(AGY_STATUS_TASK_RUNNING_SVG);
        if (row.loading) statusParts.push(AGY_STATUS_LOADING_SPINNER_HTML);
        if (!statusParts.length && row.hasUnread && !row.pinned && !row.loading) {
          statusParts.push(AGY_STATUS_UNREAD_DOT_HTML);
        }
        if (!statusParts.length && row.age) {
          statusParts.push(
            `<span data-screenshot-volatile="true"${row.tsMs ? ` data-csg-ts="${escapeHtml(String(row.tsMs))}"` : ""} class="text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums" style="min-width:16px;line-height:16px;">${escapeHtml(row.age)}</span>`
          );
        }
        const statusHtml = statusParts.length
          ? `<div class="${AGY_ROW_STATUS}" style="gap:6px;min-height:16px;">${statusParts.join("")}</div>`
          : "";
        return `
          <div class="pb-[1px]">
            <div draggable="true" data-testid="conversation-row-sidebar" data-cascade-id="${escapeHtml(row.id)}" data-row-id="${escapeHtml(row.id)}" data-pinned="${row.pinned ? "true" : "false"}" data-subtext="" data-selected="${isSel ? "true" : "false"}" class="${AGY_SIDEBAR_ROW}" style="${selStyle}">
              <a href="${escapeHtml(sanitizeHref(row.href, "/"))}" class="${AGY_ROW_OVERLAY_LINK}" aria-label="${escapeHtml(row.title)}" draggable="false"></a>
              <div class="relative flex gap-2 grow min-w-0 items-center pointer-events-none" style="gap:8px;">
                <div class="flex flex-col items-start min-w-0 transition-opacity w-full text-sm leading-5 text-secondary-foreground group-hover:text-foreground">
                  <div class="flex items-center gap-1.5 min-w-0 w-full" style="gap:6px;">
                    <span class="truncate inline-block text-left w-full">${escapeHtml(row.title)}</span>
                  </div>
                </div>
              </div>
              <div class="relative flex items-center shrink-0 ml-2 pointer-events-none" style="margin-left:8px;">
                <div class="relative flex items-center min-h-[1lh]" style="gap:6px;min-height:16px;">
                  <div class="${AGY_ROW_ACTIONS}" style="background: linear-gradient(to right, transparent 0%, var(--row-bg) 25%);">
                    <button type="button" class="${AGY_ICON_BTN_MD} agy-row-action-btn" style="width:24px;height:24px;min-width:24px;padding:0;border-radius:9999px;flex-shrink:0;" data-testid="conversation-archive-button" data-action="archive" data-row-id="${escapeHtml(row.id)}" aria-label="Archive conversation" title="Archive">${svgHtml("archive", 16)}</button>
                    <button type="button" class="${AGY_ICON_BTN_MD} agy-row-action-btn" style="width:24px;height:24px;min-width:24px;padding:0;border-radius:9999px;flex-shrink:0;" data-testid="conversation-kebab" data-action="kebab" data-row-id="${escapeHtml(row.id)}" aria-label="More options" title="More options" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false">${svgHtml("moreVert", 16)}</button>
                  </div>
                  ${statusHtml}
                </div>
              </div>
            </div>
          </div>`;
      };

      const openShellConversationContextMenu = (row, x, y, triggerEl) => {
        if (!row) return;
        const ctxApi = window.CsgContextMenus;
        const isRunning = Boolean(row.taskRunning || row.loading);
        if (ctxApi && typeof ctxApi.open === "function" && ctxApi.CONVERSATION_CONTEXT_MENU) {
          ctxApi.open(ctxApi.CONVERSATION_CONTEXT_MENU, x, y, {
            conversationId: row.id,
            conversationTitle: row.title,
            title: row.title,
            pinned: Boolean(row.pinned),
            running: isRunning,
            isRunning,
            unread: Boolean(row.hasUnread),
            project: row.project || "",
            projectName: row.project || "",
            triggerEl,
          });
          return;
        }
        window.dispatchEvent(
          new CustomEvent("csg:conversation-context-menu", {
            detail: { conversationId: row.id, row, x, y, triggerEl },
          })
        );
      };

      const openShellProjectContextMenu = (proj, x, y, triggerEl) => {
        if (!proj) return;
        const ctxApi = window.CsgContextMenus;
        if (ctxApi && typeof ctxApi.open === "function") {
          const opened = ctxApi.open("project_row_context_menu", x, y, {
            projectId: proj.id,
            projectName: proj.name,
            projectPath: proj.path || "",
            triggerEl,
          });
          if (opened) return;
        }
        window.dispatchEvent(
          new CustomEvent("csg:project-menu", {
            detail: { projectId: proj.id, project: proj, x, y, triggerEl },
          })
        );
      };

      const bindConversationRowActions = (rootEl) => {
        if (!rootEl) return;
        rootEl.querySelectorAll('[data-testid="conversation-row-sidebar"] a').forEach((a) => {
          a.addEventListener("click", (ev) => {
            ev.preventDefault();
            const rid = a.closest("[data-row-id]").dataset.rowId;
            const row = cachedConversations.find((x) => x.id === rid) || null;
            syncActiveRowHighlight(rid);
            dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.conversationSelect, J2W_EV_CLICK, {
              conversationId: rid,
              title: row ? row.title : "",
            });
            notifyCore(SIDEBAR_EVENTS.selectRow, rid);
            window.dispatchEvent(new CustomEvent("csg:open-conversation", { detail: { conversationId: rid, row } }));
          });
        });
        rootEl.querySelectorAll('[data-testid="conversation-archive-button"]').forEach((btn) => {
          btn.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            archiveShellConversation(btn.dataset.rowId);
          });
        });
        rootEl.querySelectorAll('[data-testid="conversation-kebab"]').forEach((btn) => {
          btn.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const rid = btn.dataset.rowId;
            const row = cachedConversations.find((x) => x.id === rid) || null;
            const rect = btn.getBoundingClientRect();
            notifyCore(SIDEBAR_EVENTS.rowMoreOptions, rid);
            openShellConversationContextMenu(row, Math.round(rect.right + 4), Math.round(rect.top), btn);
          });
        });
        rootEl.querySelectorAll('[data-testid="conversation-row-sidebar"]').forEach((rowEl) => {
          rowEl.addEventListener("contextmenu", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const rid = rowEl.dataset.rowId;
            const row = cachedConversations.find((x) => x.id === rid) || null;
            notifyCore(SIDEBAR_EVENTS.rowMoreOptions, rid);
            openShellConversationContextMenu(row, Math.round(ev.clientX), Math.round(ev.clientY), rowEl);
          });
          rowEl.addEventListener("dragstart", (ev) => {
            draggedShellRowId = rowEl.dataset.rowId || "";
            if (ev.dataTransfer) {
              ev.dataTransfer.effectAllowed = "move";
              ev.dataTransfer.setData("text/plain", draggedShellRowId);
            }
            rowEl.style.opacity = "0.5";
          });
          rowEl.addEventListener("dragover", (ev) => {
            ev.preventDefault();
            if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
          });
          rowEl.addEventListener("drop", (ev) => {
            ev.preventDefault();
            const srcId = draggedShellRowId || (ev.dataTransfer && ev.dataTransfer.getData("text/plain")) || "";
            const dstId = rowEl.dataset.rowId || "";
            if (!srcId || !dstId || srcId === dstId) return;
            const rect = rowEl.getBoundingClientRect();
            const insertAfter = ev.clientY > rect.top + rect.height / 2;
            const currentIds = cachedConversations.map((r) => r.id);
            shellManualOrder = moveIdInOrder(currentIds, srcId, dstId, insertAfter);
            shellSortMode = "custom";
            saveStoredJson(SIDEBAR_ORDER_STORAGE_KEY, shellManualOrder);
            persistShellPrefs();
            notifyCore(SIDEBAR_EVENTS.sortCustom, shellManualOrder.join(","));
            renderIntoShell(cachedConversations);
          });
          rowEl.addEventListener("dragend", () => {
            draggedShellRowId = "";
            rowEl.style.opacity = "";
          });
        });
      };

      const renderProjectsIntoShell = (projects = []) => {
        if (!shellProjList || !Array.isArray(projects)) return;
        const norm = projects.map(normalizeProject).filter(Boolean);
        cachedProjects = norm;
        if (norm.length === 0) {
          shellProjList.innerHTML =
            '<div data-empty-section="projects" class="flex items-center justify-between gap-2 px-2 py-1.5 text-xs text-muted-foreground select-none">' +
            '<span>No projects yet</span>' +
            '<button type="button" data-action="empty-add-project" class="px-1.5 py-0.5 rounded text-xs text-foreground hover:bg-sidebar-muted cursor-pointer border-0 bg-transparent">Add Project</button>' +
            '</div>';
          const addBtn = shellProjList.querySelector('[data-action="empty-add-project"]');
          if (addBtn) {
            addBtn.addEventListener("click", (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              document.querySelector('[data-testid="sidebar-add-project-button"]')?.click();
            });
          }
          return;
        }
        const projHtml = norm
          .map((proj) => {
            const isSel = activeProjId === proj.id;
            const isExpanded = expandedProjects.has(proj.id);
            const selStyle = isSel
              ? "--row-bg: var(--sidebar-secondary, var(--agy-theme-selected-bg, #2b001c)); background-color: var(--sidebar-secondary, var(--agy-theme-selected-bg, #2b001c)); color: var(--foreground); font-size: var(--dm-text-base, 14px); line-height: 20px;"
              : "--row-bg: var(--sidebar); font-size: var(--dm-text-base, 14px); line-height: 20px;";
            let childrenHtml = "";
            if (isExpanded) {
              const pnameLower = proj.name.toLowerCase();
              const isRowPinned = (r) => {
                if (!r) return false;
                if (Object.prototype.hasOwnProperty.call(pinnedOverrides, r.id)) return Boolean(pinnedOverrides[r.id]);
                return Boolean(r.pinned);
              };
              const cachedProjConvs = projectConversationsCache.get(pnameLower) || null;
              const fallbackConvs = cachedConversations.filter(
                (r) => r.project && r.project.toLowerCase() === pnameLower && !isRowPinned(r)
              );
              const projConvs = (Array.isArray(cachedProjConvs) && cachedProjConvs.length > 0)
                ? cachedProjConvs.filter((r) => !isRowPinned(r))
                : fallbackConvs;
              const isLoadingProj = projectConversationsLoading.has(pnameLower);
              if (projConvs.length > 0) {
                const showAll = expandedProjectShowAll.has(proj.id);
                const visible = showAll ? projConvs : projConvs.slice(0, 6);
                const extra = projConvs.length - visible.length;
                const moreBtn =
                  extra > 0
                    ? `<button type="button" data-project-show-more="${escapeHtml(proj.id)}" class="w-full h-8 flex items-center text-left px-2 text-sm leading-5 font-[350] text-muted-foreground hover:text-foreground cursor-pointer border-0 bg-transparent rounded-lg">Show ${extra} More</button>`
                    : "";
                childrenHtml = `<div class="pl-[22px] mt-0.5 flex flex-col gap-0.5" data-project-children="${escapeHtml(proj.id)}">${visible.map(renderConversationRowHtml).join("")}${moreBtn}</div>`;
              } else if (isLoadingProj) {
                childrenHtml = `<div class="pl-[30px] h-8 flex items-center text-sm leading-5 font-[350] text-muted-foreground select-none" data-project-children="${escapeHtml(proj.id)}" data-project-loading="true">Loading...</div>`;
              } else {
                const pinnedIds = new Set();
                const matchProjName = (r) => {
                  if (!r || typeof r !== "object") return false;
                  const cand = [
                    r.project,
                    r.project_name,
                    r.repo,
                    typeof r.workspace === "string" ? r.workspace.replace(/\/+$/, "").split("/").pop() : "",
                  ];
                  return cand.some((v) => String(v || "").trim().toLowerCase() === pnameLower);
                };
                const recordIfPinned = (r, forcePinned) => {
                  if (!r || !matchProjName(r)) return;
                  if (!forcePinned && !isRowPinned(r)) return;
                  const rid = String(r.id || r.conversation_id || r.cascade_id || "").trim();
                  if (rid) pinnedIds.add(rid);
                };
                if (Array.isArray(cachedProjConvs)) {
                  for (const r of cachedProjConvs) recordIfPinned(r, false);
                }
                for (const r of cachedConversations) recordIfPinned(r, false);
                const ssrPinned =
                  typeof window !== "undefined" &&
                  window.__CSG_SSR_STATE__ &&
                  Array.isArray(window.__CSG_SSR_STATE__.pinned)
                    ? window.__CSG_SSR_STATE__.pinned
                    : [];
                for (const r of ssrPinned) recordIfPinned(r, true);
                const pinnedCount = pinnedIds.size;
                const emptyLabel =
                  pinnedCount === 1
                    ? "1 pinned conversation"
                    : pinnedCount > 1
                      ? `${pinnedCount} pinned conversations`
                      : "No conversations";
                childrenHtml = `<div class="pl-[30px] h-8 flex items-center text-sm leading-5 font-[350] text-muted-foreground select-none" data-project-children="${escapeHtml(proj.id)}">${emptyLabel}</div>`;
              }
            }
            return `
              <div class="pb-[1px]" data-project-row="true" data-project-id="${escapeHtml(proj.id)}">
                <div class="${AGY_SIDEBAR_ROW}" data-selected="${isSel ? "true" : "false"}" data-expanded="${isExpanded ? "true" : "false"}" style="${selStyle}">
                  <a href="${escapeHtml(sanitizeHref(proj.href, "/"))}" class="${AGY_ROW_OVERLAY_LINK}" aria-label="${escapeHtml(proj.name)}" aria-expanded="${isExpanded ? "true" : "false"}" draggable="false"></a>
                  <div class="relative flex gap-2 grow min-w-0 items-center pointer-events-none">
                    <span class="shrink-0 flex items-center text-muted-foreground opacity-72">${svgHtml(isExpanded ? "folderOpen" : "folder", 14)}</span>
                    <span class="truncate text-sm leading-5 text-secondary-foreground group-hover:text-foreground flex-1 min-w-0">${escapeHtml(proj.name)}</span>
                  </div>
                  <div class="relative flex items-center shrink-0 ml-2 pointer-events-none">
                    <div class="relative flex items-center min-h-[1lh]">
                      <div class="${AGY_ROW_ACTIONS}" style="background: linear-gradient(to right, transparent 0%, var(--row-bg) 25%);">
                        <button type="button" class="${AGY_ICON_BTN_MD} agy-row-action-btn" style="width:24px;height:24px;min-width:24px;padding:0;border-radius:9999px;flex-shrink:0;color:var(--agy-theme-link,#ea7873);" data-action="project-new-conv" data-project-id="${escapeHtml(proj.id)}" aria-label="New conversation in ${escapeHtml(proj.name)}" title="New conversation">${svgHtml("add", 16)}</button>
                        <button type="button" class="${AGY_ICON_BTN_MD} agy-row-action-btn" style="width:24px;height:24px;min-width:24px;padding:0;border-radius:9999px;flex-shrink:0;" data-action="project-kebab" data-project-id="${escapeHtml(proj.id)}" aria-label="More options" title="More options" aria-haspopup="menu" aria-expanded="false">${svgHtml("moreVert", 16)}</button>
                      </div>
                    </div>
                  </div>
                </div>
                ${childrenHtml}
              </div>`;
          })
          .join("");
        replaceHtmlWithFragment(shellProjList, projHtml);
        cachedConvRowEls = null;
        shellProjList.querySelectorAll("[data-project-id] > .agy-sidebar-row > a").forEach((a) => {
          a.addEventListener("click", (ev) => {
            ev.preventDefault();
            const wrap = a.closest("[data-project-id]");
            const pid = wrap.dataset.projectId;
            const willExpand = !expandedProjects.has(pid);
            const proj = norm.find((x) => x.id === pid) || null;
            if (willExpand) {
              expandedProjects.add(pid);
            } else {
              expandedProjects.delete(pid);
              if (proj && proj.name) {
                const key = String(proj.name).trim().toLowerCase();
                const prevTimer = projectConversationsRetryTimers.get(key);
                if (prevTimer) {
                  clearTimeout(prevTimer);
                  projectConversationsRetryTimers.delete(key);
                }
                const prevCtrl = projectConversationsControllers.get(key);
                if (prevCtrl) {
                  projectConversationsControllers.delete(key);
                  try { prevCtrl.abort(); } catch (_) {}
                }
                projectConversationsLoading.delete(key);
              }
            }
            activeProjId = pid;
            if (willExpand && proj && proj.name) fetchProjectConversations(proj.name);
            dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.projectToggle, J2W_EV_CLICK, {
              projectId: pid,
              name: proj ? proj.name : "",
              expanded: willExpand,
            });
            renderProjectsIntoShell(norm);
            notifyCore(SIDEBAR_EVENTS.selectProject, pid);
            window.dispatchEvent(new CustomEvent("csg:open-project", { detail: { projectId: pid, project: proj } }));
          });
        });
        shellProjList.querySelectorAll("[data-project-show-more]").forEach((btn) => {
          btn.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const pid = btn.dataset.projectShowMore;
            expandedProjectShowAll.add(pid);
            dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.projectShowMore, J2W_EV_CLICK, { projectId: pid });
            renderProjectsIntoShell(norm);
          });
        });
        shellProjList.querySelectorAll('[data-action="project-new-conv"]').forEach((btn) => {
          btn.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const pid = btn.dataset.projectId;
            const proj = norm.find((x) => x.id === pid) || null;
            dispatchSidebarJs2Wasm(J2W_SIDEBAR_NODE.newConversation, J2W_EV_CLICK, {
              source: "project_new_conv",
              projectId: pid,
            });
            notifyCore(SIDEBAR_EVENTS.newConversation, pid);
            window.dispatchEvent(new CustomEvent("csg:new-conversation", { detail: { projectId: pid, project: proj } }));
          });
        });
        shellProjList.querySelectorAll('[data-action="project-kebab"]').forEach((btn) => {
          btn.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const pid = btn.dataset.projectId;
            const proj = norm.find((x) => x.id === pid) || null;
            const rect = btn.getBoundingClientRect();
            notifyCore(SIDEBAR_EVENTS.selectProject, pid);
            openShellProjectContextMenu(proj, Math.round(rect.right + 4), Math.round(rect.top), btn);
          });
        });
        shellProjList.querySelectorAll('[data-project-row="true"] > .agy-sidebar-row').forEach((rowEl) => {
          rowEl.addEventListener("contextmenu", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const wrap = rowEl.closest("[data-project-id]");
            const pid = wrap ? wrap.dataset.projectId : "";
            const proj = norm.find((x) => x.id === pid) || null;
            notifyCore(SIDEBAR_EVENTS.selectProject, pid);
            openShellProjectContextMenu(proj, Math.round(ev.clientX), Math.round(ev.clientY), rowEl);
          });
        });
        bindConversationRowActions(shellProjList);
      };

      const isBrowserTabsDisabled = () => {
        const root = document.documentElement;
        if (root) {
          if (root.getAttribute("data-agy-tabbar-enabled") === "0") return true;
          if (root.dataset && root.dataset.csgTabBarVisible === "false") return true;
          if (root.dataset && root.dataset.csgBrowserTabs === "off") return true;
        }
        if (!cachedTabstripEl || !cachedTabstripEl.isConnected) {
          cachedTabstripEl = document.getElementById("agy-browser-tabstrip");
        }
        if (cachedTabstripEl && cachedTabstripEl.style.display === "none") return true;
        return false;
      };

      const renderPinnedSectionIntoShell = () => {
        if (!cachedPinnedSectionEl || !cachedPinnedSectionEl.isConnected) {
          cachedPinnedSectionEl = document.getElementById("csg-pinned-section");
        }
        if (!cachedPinnedListEl || !cachedPinnedListEl.isConnected) {
          cachedPinnedListEl = document.getElementById("csg-pinned-list");
        }
        const sectionEl = cachedPinnedSectionEl;
        const listEl = cachedPinnedListEl;
        if (!sectionEl || !listEl) return;
        const tabsDisabled = isBrowserTabsDisabled();
        const pinnedById = new Map();
        for (const r of cachedConversations) {
          if (!r || archivedIds.has(r.id)) continue;
          const isPin = Object.prototype.hasOwnProperty.call(pinnedOverrides, r.id)
            ? Boolean(pinnedOverrides[r.id])
            : Boolean(r.pinned);
          if (isPin) pinnedById.set(r.id, r);
        }
        /* Seed from __CSG_SSR_STATE__.pinned and #agy-browser-tabstrip so Pinned section populates immediately even before full conversation list fetch */
        try {
          let ssrState = window.__CSG_SSR_STATE__;
          if (!ssrState) {
            const ssrEl = document.getElementById("__CSG_SSR_STATE__");
            if (ssrEl && ssrEl.textContent) ssrState = JSON.parse(ssrEl.textContent);
          }
          const ssrPinned = Array.isArray(ssrState?.pinned) ? ssrState.pinned : [];
          for (const raw of ssrPinned) {
            const row = normalizeRow(raw);
            if (!row || archivedIds.has(row.id) || pinnedById.has(row.id)) continue;
            if (Object.prototype.hasOwnProperty.call(pinnedOverrides, row.id) && !pinnedOverrides[row.id]) continue;
            row.pinned = true;
            pinnedById.set(row.id, row);
          }
        } catch (_) {}
        if (pinnedById.size === 0) {
          if (!cachedTabstripEl || !cachedTabstripEl.isConnected) {
            cachedTabstripEl = document.getElementById("agy-browser-tabstrip");
          }
          const tabNodes = cachedTabstripEl
            ? cachedTabstripEl.querySelectorAll(".agy-tab[data-conversation-id]")
            : [];
          tabNodes.forEach((tabEl) => {
            const cid = tabEl.getAttribute("data-conversation-id") || "";
            if (!cid || archivedIds.has(cid) || pinnedById.has(cid)) return;
            if (Object.prototype.hasOwnProperty.call(pinnedOverrides, cid) && !pinnedOverrides[cid]) return;
            const title = (tabEl.querySelector(".agy-tab-title")?.textContent || tabEl.getAttribute("title") || cid).trim();
            const age = (tabEl.querySelector(".agy-tab-age")?.textContent || "").trim();
            const row = normalizeRow({ id: cid, title, age, pinned: true, running: tabEl.getAttribute("data-running") === "1" });
            if (row) pinnedById.set(row.id, row);
          });
        }
        const pinnedRows = Array.from(pinnedById.values());
        if (!tabsDisabled || pinnedRows.length === 0) {
          if (sectionEl.style.display !== "none") sectionEl.style.display = "none";
          if (listEl.childNodes.length > 0) listEl.textContent = "";
          cachedConvRowEls = null;
          return;
        }
        if (sectionEl.style.display !== "") sectionEl.style.display = "";
        const sortedPinned = sortAndFilterRows(pinnedRows, shellSortMode, "pinned", shellManualOrder);
        replaceHtmlWithFragment(listEl, sortedPinned.map(renderConversationRowHtml).join(""));
        cachedConvRowEls = null;
        bindConversationRowActions(listEl);
      };
      renderPinnedSectionIntoShell();

      const renderIntoShell = (rows = []) => {
        if (!shellConvList || !Array.isArray(rows)) return;
        const norm = rows.map(normalizeRow).filter(Boolean);
        cachedConversations = norm;
        const base =
          shellFilterMode === "pinned"
            ? norm.filter((r) => r.pinned)
            : shellFilterMode === "unread"
              ? norm.filter((r) => r.hasUnread)
              : norm.filter((r) => !r.project && !r.pinned);
        const visible = sortAndFilterRows(base, shellSortMode, shellFilterMode, shellManualOrder);
        const convHdr = document.getElementById("conversations-section-header");
        const convHdrRow = convHdr
          ? convHdr.closest(".group\\/section-header") || convHdr
          : document.querySelector('[data-testid="conversations-section-header"]');
        if (visible.length === 0) {
          if (convHdrRow) convHdrRow.style.display = "none";
          shellConvList.style.display = "none";
          replaceHtmlWithFragment(
            shellConvList,
            `<div class="px-2 py-1 text-[13px] leading-[18px] text-muted-foreground select-none" data-empty-section="conversations" style="font-size:13px;line-height:18px;">No conversations</div>`
          );
        } else {
          if (convHdrRow) convHdrRow.style.display = "";
          shellConvList.style.display = "";
          replaceHtmlWithFragment(shellConvList, visible.map(renderConversationRowHtml).join(""));
        }
        cachedConvRowEls = null;
        bindConversationRowActions(shellConvList);
        renderPinnedSectionIntoShell();
        if (cachedProjects.length > 0 && expandedProjects.size > 0) {
          renderProjectsIntoShell(cachedProjects);
        }
      };

      window.addEventListener("csg:appearance-layout-changed", () => {
        renderPinnedSectionIntoShell();
      });
      if (typeof MutationObserver === "function" && document.documentElement) {
        const tabbarObs = new MutationObserver(() => {
          renderPinnedSectionIntoShell();
        });
        tabbarObs.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-agy-tabbar-enabled", "data-csg-tab-bar-visible", "data-csg-browser-tabs"],
        });
      }

      const handleSidebarContextMenuAction = (ev) => {
        const d = ev.detail || {};
        const cid = d.conversationId || (d.context && d.context.conversationId) || "";
        if (!cid) return;
        const act = String(d.action || "");
        const alreadyPosted = ev.type === "csg:menu-action" || Boolean(d.posted || (d.context && d.context.posted));
        if (act === "conv:archive" || act === "conversation_archive" || act === "archive" || act === "tab:archive") {
          archiveShellConversation(cid, { skipRemote: alreadyPosted });
        } else if (act === "conv:toggle_pin" || act === "conversation_pin" || act === "pin" || act === "tab:toggle_pin") {
          togglePinShellConversation(cid, { skipRemote: alreadyPosted });
        }
      };
      window.addEventListener("csg:menu-action", handleSidebarContextMenuAction);
      window.addEventListener("csg:context-menu-action", handleSidebarContextMenuAction);

      window.addEventListener("csg:open-conversation", (ev) => {
        const d = ev.detail || {};
        if (d.conversationId) syncActiveRowHighlight(d.conversationId);
      });

      const applyPayload = (d) => {
        if (!d || typeof d !== "object") return;
        const convList = Array.isArray(d.rows)
          ? d.rows
          : Array.isArray(d.conversations)
            ? d.conversations
            : null;
        if (convList) renderIntoShell(convList);
        if (Array.isArray(d.projects)) renderProjectsIntoShell(d.projects);
      };

      window.addEventListener("csg:sidebar-set-data", (ev) => applyPayload(ev.detail));
      window.addEventListener("csg:projects-updated", (ev) => {
        const d = ev.detail;
        if (Array.isArray(d)) renderProjectsIntoShell(d);
        else applyPayload(d);
      });
      window.addEventListener("csg:remote-hydrated", (ev) => applyPayload(ev.detail));
      window.addEventListener("csg:conversations-status-updated", (ev) => applyPayload(ev.detail));

      /* Immediately render any already-hydrated remote state (zero race with remote_surface.js) */
      try {
        const hubState = window.csgRemoteHub && typeof window.csgRemoteHub.getState === "function"
          ? window.csgRemoteHub.getState()
          : null;
        if (hubState && hubState.hydrated) {
          applyPayload(hubState);
        }
        const syncedProjs = Array.isArray(window.csgSyncedProjects) ? window.csgSyncedProjects : [];
        const syncedConvs = Array.isArray(window.csgSyncedConversations) ? window.csgSyncedConversations : [];
        if (syncedProjs.length || syncedConvs.length) {
          applyPayload({
            ...(syncedProjs.length ? { projects: syncedProjs } : {}),
            ...(syncedConvs.length ? { conversations: syncedConvs } : {}),
          });
        }
      } catch (_) {}

      window.addEventListener("csg:project-created", () => {
        try {
          const merged = [];
          const seen = new Set();
          for (const key of ["csg_sidebar_projects", "csg_user_projects_v1"]) {
            const parsed = JSON.parse(localStorage.getItem(key) || "[]");
            if (Array.isArray(parsed)) {
              for (const p of parsed) {
                const name = String(typeof p === "string" ? p : (p?.name || "")).trim();
                if (name && !seen.has(name.toLowerCase())) {
                  seen.add(name.toLowerCase());
                  merged.push(typeof p === "string" ? { id: `proj-${name.toLowerCase()}`, name } : p);
                }
              }
            }
          }
          if (merged.length > 0) renderProjectsIntoShell(merged);
        } catch (_) {}
      });
      try {
        const savedProj = [];
        const seenSaved = new Set();
        for (const key of ["csg_sidebar_projects", "csg_user_projects_v1"]) {
          const list = JSON.parse(localStorage.getItem(key) || "[]");
          if (Array.isArray(list)) {
            for (const p of list) {
              const name = String(typeof p === "string" ? p : (p?.name || "")).trim();
              if (name && !seenSaved.has(name.toLowerCase())) {
                seenSaved.add(name.toLowerCase());
                savedProj.push(typeof p === "string" ? { id: `proj-${name.toLowerCase()}`, name } : p);
              }
            }
          }
        }
        if (savedProj.length > 0 && shellProjList && !shellProjList.querySelector("[data-project-name]")) {
          renderProjectsIntoShell(savedProj);
        } else if (shellProjList && shellProjList.children.length === 0) {
          renderProjectsIntoShell([]);
        }
      } catch (_) {}
      try {
        const savedConv = JSON.parse(localStorage.getItem("csg_sidebar_conversations") || "[]");
        if (Array.isArray(savedConv) && savedConv.length > 0 && shellConvList && shellConvList.children.length === 0) {
          renderIntoShell(savedConv);
        }
      } catch (_) {}
      if (shellConvList && shellConvList.children.length === 0) {
        renderIntoShell([]);
      }

      window.csgSidebarController = {
        renderRows: renderIntoShell,
        renderProjects: renderProjectsIntoShell,
        applyPayload,
        shouldUseCustomSidebar,
        setSortMode(mode) {
          shellSortMode = String(mode || "last_updated");
          persistShellPrefs();
          renderIntoShell(cachedConversations);
        },
        setFilterMode(mode) {
          shellFilterMode = String(mode || "all");
          persistShellPrefs();
          renderIntoShell(cachedConversations);
        },
        setShowProjectFolders(show) {
          shellShowProjectFolders = Boolean(show);
          persistShellPrefs();
          applyShowProjectFolders();
        },
        archiveConversation: archiveShellConversation,
        togglePinConversation: togglePinShellConversation,
        getState() {
          return {
            renderMode: shouldUseCustomSidebar() ? "custom" : "js",
            sortMode: shellSortMode,
            filterMode: shellFilterMode,
            showProjectFolders: shellShowProjectFolders,
            manualOrder: shellManualOrder.slice(),
            archivedIds: Array.from(archivedIds),
            pinnedOverrides: { ...pinnedOverrides },
          };
        },
      };
      if (shouldUseCustomSidebar()) {
        const shellPane = document.getElementById("sidebar-pane") || shellConvList || shellProjList;
        mountCustomSidebarSlot(shellPane);
      }
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
}
