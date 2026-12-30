/**
 * CantSeeGravity / Darkmatter - 1:1 Plugins Marketplace Renderer & Controller
 *
 * Wired to:
 *   - window.CSGPluginRuntime (web/ui/mcp/plugins_runtime.js) for dual
 *     persistence (localStorage + Dusk VFS + live /api/plugins/* backend)
 *   - window.CSGVdomApplier for ?ab=marketplace&mode=js|custom A/B toggle
 *   - src/uikit/mcp/csg_uikit_marketplace.{h,c} (CSG_SURF_ID_MARKETPLACE = 29)
 *
 * Zero npm/npx, zero bundler, zero eval/new Function, plain ASCII only.
 */

(function (globalScope) {
  "use strict";

  const MARKETPLACE_SURFACE_ID = 29; /* CSG_SURF_ID_MARKETPLACE */
  const MAX_CUSTOM_JSON_BYTES = 128 * 1024;
  const PLUGINS_VFS_ROOT = "/home/user/.darkmatter/plugins";

  function shouldUseCustom() {
    try {
      const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
      return Boolean(
        applier &&
          typeof applier.shouldUseCustom === "function" &&
          applier.shouldUseCustom("marketplace")
      );
    } catch (_) {
      return false;
    }
  }

  function mountSurfaceAB(containerEl, opts) {
    if (!containerEl || !shouldUseCustom()) {
      return { mode: "js", mounted: false, surfaceId: MARKETPLACE_SURFACE_ID };
    }
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    if (!applier || typeof applier.mountSurface !== "function") {
      return {
        mode: "custom",
        mounted: false,
        reason: "no_mount_surface",
        surfaceId: MARKETPLACE_SURFACE_ID,
      };
    }
    const surfaceId =
      opts && typeof opts.surfaceId === "number"
        ? opts.surfaceId
        : MARKETPLACE_SURFACE_ID;
    const promise = Promise.resolve(
      applier.mountSurface(surfaceId, containerEl, {
        bindEvents: Boolean(opts && opts.bindEvents),
        wasmUrl: opts && opts.wasmUrl,
        instance: opts && opts.instance,
      })
    ).then(
      function (res) {
        if (opts && typeof opts.onMounted === "function") opts.onMounted(res);
        return res;
      },
      function (err) {
        if (opts && typeof opts.onFallback === "function") opts.onFallback(err);
        return null;
      }
    );
    return { mode: "custom", mounted: true, surfaceId: surfaceId, promise: promise };
  }

  function getRuntime() {
    try {
      if (globalScope && globalScope.CSGPluginRuntime) return globalScope.CSGPluginRuntime;
      if (typeof window !== "undefined" && window.CSGPluginRuntime) return window.CSGPluginRuntime;
    } catch (_) {}
    return null;
  }

  const J2W_PLUGINS_NODE = Object.freeze({
    tabSwitch: 801,
    searchFilter: 802,
    install: 803,
    toggle: 804,
  });
  const J2W_EV_CLICK = 1 << 1;
  const J2W_EV_INPUT = 1 << 2;

  function dispatchPluginsJs2Wasm(nodeId, eventMask, payload) {
    try {
      const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
      if (!client || typeof client.dispatchEvent !== "function") return;
      const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
      Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(function () {});
    } catch (_) {}
  }

  function dispatchRouteEvent(detail) {
    try {
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function" && typeof CustomEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:plugin-route", { detail: detail }));
      }
    } catch (_) {}
  }

  /* Material Symbols inline SVGs (viewBox 0 -960 960 960) */
  const PLUS_SVG_16 =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="-mr-1"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path></svg>';

  const PLUS_SVG_22 =
    '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path></svg>';

  const MORE_VERT_SVG_22 =
    '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path></svg>';

  const SEARCH_SVG_16 =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="absolute left-2 text-muted-foreground"><path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"></path></svg>';

  const FILTER_SVG_16 =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M441.15-260q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T441.15-320h77.31q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T518.46-260H441.15Zm-155-190q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T286.15-510H673.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T673.46-450H286.15ZM170-640q-12.75,0-21.37-8.63T140-670.01t8.62-21.37T170-700h620q12.75,0 21.37,8.63T820-669.99t-8.62,21.37T790-640H170Z"></path></svg>';

  const BACK_ARROW_SVG_16 =
    '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="m274.92-450 227.69 227.69L460-180 160-480l300-300 42.61 42.31L274.92-510H800v60H274.92Z"></path></svg>';

  const CLOSE_SVG_18 =
    '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M256-213.85 213.85-256l224-224-224-224L256-746.15l224 224 224-224L746.15-704l-224 224 224 224L704-213.85l-224-224-224 224Z"></path></svg>';

  const FALLBACK_ICON_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M160-520v-280h280v280H160Zm0 360v-280h280v280H160Zm360-360v-280h280v280H520Zm0 360v-280h280v280H520Z"></path></svg>';

  const SHELF_DESCRIPTIONS = Object.freeze({
    "google-workspace":
      "Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.",
    "build-with-google":
      "Build on Google's developer platforms, including Android, Chrome, Gemini, and Google Cloud.",
    "design-creative-media": "Design, creative, and media tools.",
    "robotics-hardware-engineering":
      "Robot simulation, planning and control, human-robot interaction, and hardware engineering.",
    science:
      "Agent skills, databases, and interactive viewers for scientific research.",
    "productivity-project-management":
      "Plan work, track issues, sign documents, and manage your notes and files.",
    "cloud-hosting-deployment":
      "Deploy and host your apps, sites, and their backends.",
    "developer-tools":
      "APIs, services, and tools to build, test, secure, and run your apps.",
    business:
      "Payments, CRM, accounting, data, identity, customer support, marketing, and workflow automation.",
    "reverse-engineering":
      "Binary analysis, decompilation, and symbol inspection tools.",
    "game-dev":
      "Game engines, studio bridges, and asset automation tools.",
    "infra-ops":
      "Cloud infrastructure, edge deployments, DNS, and observability tools.",
    "more-plugins": "Explore other marketplace plugins",
    custom: "Plugins installed from JSON manifests, HTTPS URLs, or VFS paths.",
  });

  /* Rotations aligned with live rip: Firebase 0, Notion 3, Context7 -2, Linear 4, Dynatrace -3, Stripe 2.
   * Firebase and Stripe use bundled /assets/plugins/ SVGs; Notion, Context7, Linear, and Dynatrace inline
   * authentic SVG data URIs so they render offline with zero innerHTML and zero global CSS bleed. */
  const FEATURED_MEMBERS = Object.freeze([
    {
      id: "firebase",
      name: "Firebase",
      eyebrow: "Featured",
      description:
        "Prototype, build & run modern apps that users love with Firebase's backend, AI, and operational infrastructure.",
      icon: "/assets/plugins/firebase-4e2c1dfed0.svg",
      fallbackGlyph: "F",
      left: "12%",
      top: "35%",
      rotate: "0deg",
      swayDur: "7.2s",
      swayDelay: "-1.3s",
    },
    {
      id: "notion",
      name: "Notion",
      eyebrow: "Featured",
      description:
        "Search, read, create, and update Notion pages and databases directly from your workspace.",
      icon: "data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%22438%22%20height%3D%22438%22%20viewBox%3D%22-51.5%20-44%20438%20438%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20%3E%3Cg%20clip-path%3D%22url(%23clip0_913_11)%22%3E%3Cpath%20d%3D%22M21.056%2015.0565L214.701%200.796296C238.481%20-1.24326%20244.599%200.122938%20259.545%2010.9802L321.359%2054.4257C331.558%2061.8966%20334.958%2063.9307%20334.958%2072.0749V310.358C334.958%20325.292%20329.518%20334.124%20310.498%20335.475L85.6192%20349.054C71.3416%20349.735%2064.5464%20347.701%2057.0693%20338.19L11.5487%20279.13C3.3919%20268.259%200%20260.126%200%20250.61V38.8077C0%2026.5954%205.44153%2016.4088%2021.056%2015.0565Z%22%20fill%3D%22white%22%20%2F%3E%3Cpath%20fill-rule%3D%22evenodd%22%20clip-rule%3D%22evenodd%22%20d%3D%22M214.701%200.796296L21.056%2015.0565C5.44153%2016.4088%200%2026.5954%200%2038.8077V250.61C0%20260.126%203.3919%20268.259%2011.5487%20279.13L57.0693%20338.19C64.5464%20347.701%2071.3416%20349.735%2085.6192%20349.054L310.498%20335.475C329.518%20334.124%20334.958%20325.292%20334.958%20310.358V72.0749C334.958%2064.3554%20331.904%2062.1254%20322.899%2055.5518C322.404%2055.1901%20321.891%2054.8153%20321.359%2054.4257L259.545%2010.9802C244.599%200.122938%20238.481%20-1.24326%20214.701%200.796296ZM90.718%2068.1664C72.3581%2069.4062%2068.1862%2069.6879%2057.7599%2061.2177L31.2457%2040.1737C28.5415%2037.4525%2029.8978%2034.0579%2036.6871%2033.3847L222.855%2019.8061C238.478%2018.4455%20246.629%2023.8852%20252.747%2028.635L284.678%2051.7183C286.038%2052.3944%20289.429%2056.4624%20285.351%2056.4624L93.0882%2068.0071C92.2729%2068.0614%2091.4837%2068.1147%2090.719%2068.1664L90.718%2068.1664ZM69.3031%20308.318V106.024C69.3031%2097.2006%2072.021%2093.1245%2080.1694%2092.4398L300.977%2079.5458C308.466%2078.867%20311.857%2083.6223%20311.857%2092.4398V293.376C311.857%20302.208%20310.495%20309.686%20298.261%20310.358L86.9643%20322.584C74.7361%20323.257%2069.3031%20319.19%2069.3031%20308.318ZM277.894%20116.876C279.249%20122.992%20277.894%20129.102%20271.768%20129.789L261.586%20131.817V281.164C252.747%20285.915%20244.596%20288.631%20237.804%20288.631C226.929%20288.631%20224.206%20285.234%20216.06%20275.056L149.467%20170.513V271.662L170.539%20276.417C170.539%20276.417%20170.539%20288.631%20153.538%20288.631L106.67%20291.349C105.308%20288.631%20106.67%20281.848%20111.424%20280.488L123.654%20277.099V143.362L106.672%20142.001C105.311%20135.886%20108.703%20127.068%20118.221%20126.383L168.501%20122.994L237.804%20228.898V135.212L220.135%20133.184C218.778%20125.707%20224.206%20120.278%20231.001%20119.605L277.894%20116.876Z%22%20fill%3D%22black%22%20%2F%3E%3C%2Fg%3E%3Cdefs%3E%3CclipPath%20id%3D%22clip0_913_11%22%3E%3Crect%20width%3D%22335%22%20height%3D%22349.948%22%20fill%3D%22white%22%20%2F%3E%3C%2FclipPath%3E%3C%2Fdefs%3E%3C%2Fsvg%3E",
      fallbackGlyph: "N",
      left: "27%",
      top: "66%",
      rotate: "3deg",
      swayDur: "8.6s",
      swayDelay: "-4.1s",
    },
    {
      id: "context7",
      name: "Context7",
      eyebrow: "Featured",
      description:
        "Pull up-to-date library documentation and code examples directly into your agent context.",
      icon: "data:image/svg+xml;charset=utf-8,%3Csvg%20width%3D%2234%22%20height%3D%2234%22%20viewBox%3D%22-3%20-3%2034%2034%22%20fill%3D%22none%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Crect%20width%3D%2228%22%20height%3D%2228%22%20rx%3D%224%22%20fill%3D%22%23059669%22%2F%3E%3Cpath%20d%3D%22M10.5724%2015.2565C10.5724%2017.5025%209.6613%2019.3778%208.17805%2021.1047H11.6319L11.6319%2022.7786H6.33459V21.1895C7.95557%2019.3566%208.58065%2017.8628%208.58065%2015.2565L10.5724%2015.2565Z%22%20fill%3D%22white%22%2F%3E%3Cpath%20d%3D%22M17.4276%2015.2565C17.4276%2017.5025%2018.3387%2019.3778%2019.822%2021.1047H16.3681V22.7786H21.6654V21.1895C20.0444%2019.3566%2019.4194%2017.8628%2019.4194%2015.2565H17.4276Z%22%20fill%3D%22white%22%2F%3E%3Cpath%20d%3D%22M10.5724%2012.7435C10.5724%2010.4975%209.66131%208.62224%208.17807%206.89532L11.6319%206.89532V5.22137L6.33461%205.22137V6.81056C7.95558%208.64343%208.58066%2010.1373%208.58066%2012.7435L10.5724%2012.7435Z%22%20fill%3D%22white%22%2F%3E%3Cpath%20d%3D%22M17.4276%2012.7435C17.4276%2010.4975%2018.3387%208.62224%2019.822%206.89532L16.3681%206.89532L16.3681%205.22138L21.6654%205.22138V6.81056C20.0444%208.64343%2019.4194%2010.1373%2019.4194%2012.7435H17.4276Z%22%20fill%3D%22white%22%2F%3E%3C%2Fsvg%3E",
      fallbackGlyph: "C7",
      left: "42%",
      top: "32%",
      rotate: "-2deg",
      swayDur: "6.4s",
      swayDelay: "-2.6s",
    },
    {
      id: "linear",
      name: "Linear",
      eyebrow: "Featured",
      description:
        "Plan sprints, triage issues, and update project milestones in Linear without leaving your editor.",
      icon: "data:image/svg+xml;charset=utf-8,%3Csvg%20fill%3D%22%236E7AE8%22%20role%3D%22img%22%20viewBox%3D%220%200%2024%2024%22%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%3E%3Ctitle%3ELinear%3C%2Ftitle%3E%3Cpath%20d%3D%22M2.886%204.18A11.982%2011.982%200%200%201%2011.99%200C18.624%200%2024%205.376%2024%2012.009c0%203.64-1.62%206.903-4.18%209.105L2.887%204.18ZM1.817%205.626l16.556%2016.556c-.524.33-1.075.62-1.65.866L.951%207.277c.247-.575.537-1.126.866-1.65ZM.322%209.163l14.515%2014.515c-.71.172-1.443.282-2.195.322L0%2011.358a12%2012%200%200%201%20.322-2.195Zm-.17%204.862%209.823%209.824a12.02%2012.02%200%200%201-9.824-9.824Z%22%2F%3E%3C%2Fsvg%3E",
      fallbackGlyph: "L",
      left: "58%",
      top: "64%",
      rotate: "4deg",
      swayDur: "7.8s",
      swayDelay: "-0.8s",
    },
    {
      id: "dynatrace",
      name: "Dynatrace",
      eyebrow: "Featured",
      description:
        "Investigate production issues with real Dynatrace data: problems and root causes, logs, metrics, traces, and vulnerabilities, via skills and the MCP server.",
      icon: "data:image/svg+xml;charset=utf-8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20128%20128%22%3E%3Cpath%20fill%3D%22%231496ff%22%20d%3D%22M43.437%2010.718c-1.645%208.682-3.656%2021.569-4.753%2034.638-1.919%2023.03-.73%2038.476-.73%2038.476l-32.445%2030.8S3.04%2097.358%201.762%2077.892C1.03%2065.828.756%2055.226.756%2048.829c0-.366.183-.731.183-1.097%200-.457.548-4.752%204.753-8.774%204.57-4.386%2038.293-30.799%2037.745-28.24%22%2F%3E%3Cpath%20fill%3D%22%231284ea%22%20d%3D%22M43.437%2010.718c-1.645%208.682-3.656%2021.569-4.753%2034.638%200%200-35.917-4.296-37.928%204.387%200-.457.64-5.758%204.844-9.78%204.57-4.386%2038.385-31.804%2037.837-29.245%22%2F%3E%3Cpath%20fill%3D%22%23b4dc00%22%20d%3D%22M.756%2047.64v2.011c.366-1.553%201.006-2.65%202.285-4.386%202.65-3.382%206.946-4.296%208.682-4.479%208.774-1.188%2021.752-2.559%2034.821-2.924%2023.122-.731%2038.385%201.188%2038.385%201.188l32.444-30.8S100.374%205.053%2081%202.768C68.295%201.213%2057.146.391%2050.839.025c-.456%200-4.935-.548-9.139%203.473-4.57%204.387-27.783%2026.413-37.105%2035.278C.39%2042.796.756%2047.276.756%2047.64%22%2F%3E%3Cpath%20fill%3D%22%236f2da8%22%20d%3D%22M116.185%2087.03c-8.774%201.189-21.751%202.651-34.82%203.108-23.123.731-38.477-1.188-38.477-1.188l-32.444%2030.89s17.182%203.382%2036.557%205.576a511%20511%200%200%200%2028.789%202.467c.457%200%201.188-.365%201.645-.365s4.935-.823%209.139-4.844c4.57-4.387%2032.17-35.917%2029.611-35.643z%22%2F%3E%3Cpath%20fill%3D%22%23591f91%22%20d%3D%22M116.185%2087.03c-8.774%201.189-21.751%202.651-34.82%203.108%200%200%202.467%2036.1-6.215%2037.654.457%200%206.397-.274%2010.601-4.295%204.57-4.387%2032.993-36.74%2030.434-36.466z%22%2F%3E%3Cpath%20fill%3D%22%2373be28%22%20d%3D%22M77.07%20127.975c-.64%200-1.28-.092-2.011-.092%201.645-.274%202.741-.822%204.478-2.102%203.473-2.467%204.57-6.763%204.935-8.5%201.554-8.681%203.656-21.568%204.661-34.637%201.828-23.03.731-38.385.731-38.385l32.444-30.89s2.377%2017.181%203.748%2036.648a623%20623%200%200%201%201.188%2030.16c0%20.456.365%204.935-3.839%208.956-4.57%204.387-27.783%2026.504-37.014%2035.369-4.387%204.021-8.865%203.473-9.322%203.473z%22%2F%3E%3C%2Fsvg%3E",
      fallbackGlyph: "D",
      left: "73%",
      top: "34%",
      rotate: "-3deg",
      swayDur: "8.2s",
      swayDelay: "-3.4s",
    },
    {
      id: "stripe",
      name: "Stripe",
      eyebrow: "Featured",
      description:
        "Accept payments and grow your business. Stripe's official MCP server enables AI agents to manage customers, products, prices, payment links, invoices, subscriptions, and refunds, as well as search Stripe documentation.",
      icon: "/assets/plugins/stripe-f9bdc72d25.svg",
      fallbackGlyph: "S",
      left: "88%",
      top: "63%",
      rotate: "2deg",
      swayDur: "6.9s",
      swayDelay: "-1.9s",
    },
  ]);

  const FILTER_CATEGORIES = Object.freeze([
    { id: "all", label: "All categories" },
    { id: "google-workspace", label: "Google Workspace" },
    { id: "build-with-google", label: "Build with Google" },
    { id: "design-creative-media", label: "Design, Creative & Media" },
    { id: "robotics-hardware-engineering", label: "Robotics & Hardware Engineering" },
    { id: "science", label: "Science" },
    { id: "productivity-project-management", label: "Productivity & Project Management" },
    { id: "cloud-hosting-deployment", label: "Cloud Hosting & Deployment" },
    { id: "developer-tools", label: "Developer Tools" },
    { id: "business", label: "Business" },
    { id: "reverse-engineering", label: "Reverse Engineering" },
    { id: "game-dev", label: "Game Dev" },
    { id: "infra-ops", label: "Infra & Ops" },
    { id: "more-plugins", label: "More Plugins" },
    { id: "custom", label: "Custom Plugins" },
  ]);

  const DETAIL_TABS = Object.freeze([
    { id: "overview", label: "Overview" },
    { id: "skills", label: "Skills" },
    { id: "commands", label: "Slash Commands" },
    { id: "mcp", label: "MCP Servers" },
    { id: "permissions", label: "Permissions" },
    { id: "auth", label: "Auth / Sign-in" },
  ]);

  const SPOTLIGHT_STYLE_BLOCK =
    "<style>" +
    "@keyframes agy-spotlight-sway { from { transform: translateY(-3px) rotate(-2deg); } to { transform: translateY(3px) rotate(2deg); } } " +
    "@keyframes agy-spotlight-progress { from { stroke-dashoffset: 100; } to { stroke-dashoffset: 0; } } " +
    "@keyframes agy-spotlight-ring-in { from { opacity: 0; } to { opacity: 1; } } " +
    ".agy-spotlight-host { container: agy-spotlight / inline-size; width: 100%; } " +
    ".agy-spotlight-progress-ring { stroke-dashoffset: 100; animation: agy-spotlight-progress 4000ms linear forwards; } " +
    ".agy-spotlight-host:hover .agy-spotlight-progress-running, .agy-spotlight-host:focus-within .agy-spotlight-progress-running { animation-play-state: paused; } " +
    ".agy-spotlight-card { display: flex; flex-direction: column; height: auto; border-radius: 24px; } " +
    ".agy-spotlight-stage { position: relative; display: block; width: 100%; height: 176px; flex: none; overflow: hidden; isolation: isolate; } " +
    ".agy-spotlight-bg-light { background: radial-gradient(60% 75% at 15% 40%, rgba(120, 158, 255, 0.34), rgba(120, 158, 255, 0) 70%), radial-gradient(55% 65% at 90% 90%, rgba(92, 122, 240, 0.28), rgba(92, 122, 240, 0) 70%), rgb(243, 245, 252); } " +
    ".agy-spotlight-bg-dark { background: radial-gradient(60% 75% at 15% 40%, rgba(91, 140, 255, 0.5), rgba(91, 140, 255, 0) 70%), radial-gradient(55% 65% at 90% 90%, rgba(47, 75, 230, 0.5), rgba(47, 75, 230, 0) 70%), rgb(17, 22, 40); } " +
    ".agy-spotlight-panel { display: flex; flex-direction: column; justify-content: center; width: 100%; padding: 18px 24px 20px; flex-shrink: 0; min-width: 0; position: relative; z-index: 2; color: var(--foreground, #FFFFFF); opacity: 1; visibility: visible; background: var(--card, color(srgb 0.0784314 0.0784314 0.0941176 / 0.84)); } " +
    ".agy-spotlight-panel > .agy-spotlight-panel-grid { display: grid; grid-template-columns: minmax(0, 1fr); width: 100%; align-items: center; } " +
    ".agy-spotlight-panel-grid > .agy-spotlight-panel-item { grid-area: 1 / 1 / 2 / 2; min-width: 0; display: flex; flex-direction: column; transition: opacity 140ms ease-in, visibility 140ms ease-in; } " +
    '.agy-spotlight-panel-grid > .agy-spotlight-panel-item[aria-hidden="false"] { opacity: 1; visibility: visible; pointer-events: auto; position: relative; z-index: 2; transition: opacity 200ms ease-out 140ms, visibility 0ms; } ' +
    '.agy-spotlight-panel-grid > .agy-spotlight-panel-item[aria-hidden="true"] { opacity: 0; visibility: hidden; pointer-events: none; position: relative; z-index: 1; } ' +
    ".agy-spotlight-tile { width: clamp(46px, 11.5cqw, 58px); height: clamp(46px, 11.5cqw, 58px); border: 0; padding: 0; background: transparent; } " +
    ".agy-spotlight-tile:focus-visible .agy-spotlight-progress-ring { animation: none; stroke-dashoffset: 0; } " +
    "@container agy-spotlight (min-width: 580px) { " +
    ".agy-spotlight-card { flex-direction: row; height: 248px; } " +
    ".agy-spotlight-stage { width: auto; height: 100%; flex: 1 1 0%; } " +
    ".agy-spotlight-panel { width: clamp(268px, 42.1cqw, 350px); padding: 0 clamp(20px, 3.85cqw, 32px); } " +
    ".agy-spotlight-tile { width: clamp(50px, 7.7cqw, 64px); height: clamp(50px, 7.7cqw, 64px); } " +
    "} " +
    ".csg-mkt-card { background: transparent; border: 1px solid transparent; border-radius: 12px; transition: background-color 140ms ease, border-color 140ms ease; } " +
    ".csg-mkt-card:hover { background: color-mix(in srgb, var(--muted, rgba(255,255,255,0.06)) 70%, transparent); border-color: var(--border, rgba(255,255,255,0.08)); } " +
    ".csg-mkt-icon-box { background: var(--card, #131317); border: 1px solid var(--border, rgba(255,255,255,0.06)); border-radius: 12px; color: var(--foreground, #FFFFFF); } " +
    ".csg-mkt-search-wrap:focus-within { border-color: color-mix(in srgb, var(--agy-m3-accent, var(--primary, #d6006c)) 45%, transparent); box-shadow: 0 0 0 1px color-mix(in srgb, var(--agy-m3-accent, var(--primary, #d6006c)) 45%, transparent); } " +
    ".csg-mkt-detail-card { background: var(--card, #131317); border: 1px solid var(--border, rgba(255,255,255,0.08)); } " +
    ".csg-mkt-badge { display: inline-flex; align-items: center; border-radius: 6px; padding: 1px 6px; font-size: 11px; line-height: 16px; font-weight: 500; white-space: nowrap; } " +
    ".csg-mkt-badge-muted { background: var(--secondary, rgba(255,255,255,0.075)); color: var(--secondary-foreground, #BCBDC6); } " +
    ".csg-mkt-badge-accent { background: color-mix(in srgb, var(--agy-m3-accent, var(--primary)) 22%, transparent); color: var(--foreground, #FFFFFF); border: 1px solid color-mix(in srgb, var(--agy-m3-accent, var(--primary)) 45%, transparent); } " +
    ".csg-mkt-badge-warn { background: color-mix(in srgb, var(--warning, #f3c949) 18%, transparent); color: var(--warning, #f3c949); } " +
    ".csg-mkt-badge-ok { background: var(--secondary, rgba(255,255,255,0.075)); color: var(--foreground, #FFFFFF); } " +
    ".csg-switch { position: relative; display: inline-flex; align-items: center; width: 44px; height: 24px; padding: 2px; border-radius: 9999px; border: 1px solid var(--border, rgba(255,255,255,0.08)); background: var(--secondary, rgba(255,255,255,0.12)); cursor: pointer; transition: background 150ms ease, border-color 150ms ease; flex-shrink: 0; } " +
    '.csg-switch[aria-checked="true"] { background: var(--agy-m3-accent, var(--primary, #d6006c)); border-color: var(--agy-m3-accent, var(--primary, #d6006c)); } ' +
    ".csg-switch-thumb { width: 18px; height: 18px; border-radius: 9999px; background: #ffffff; transform: translateX(0); transition: transform 150ms ease; display: block; } " +
    '.csg-switch[aria-checked="true"] .csg-switch-thumb { transform: translateX(20px); } ' +
    ".csg-switch:disabled { opacity: 0.5; cursor: not-allowed; } " +
    "@keyframes csg-mkt-fade-in { from { opacity: 0; } to { opacity: 1; } } " +
    "@keyframes csg-mkt-scale-in { from { opacity: 0; transform: translate3d(0, 6px, 0) scale(0.97); } to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); } } " +
    ".csg-mkt-modal-backdrop { position: fixed; inset: 0; z-index: 2147482150; background: rgba(0, 0, 0, 0.55); backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px); display: flex; align-items: center; justify-content: center; padding: 16px; animation: csg-mkt-fade-in 160ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)) forwards; } " +
    ".csg-mkt-modal-sheet { width: 100%; max-width: 600px; max-height: 90dvh; display: flex; flex-direction: column; border-radius: 16px; border: 1px solid var(--border, rgba(255,255,255,0.08)); background: var(--card, #131317); color: var(--foreground, #FFFFFF); overflow: hidden; box-shadow: 0 24px 64px rgba(0, 0, 0, 0.65); animation: csg-mkt-scale-in 160ms var(--ease-expo-out, cubic-bezier(0.16, 1, 0.3, 1)) forwards; backface-visibility: hidden; } " +
    ".csg-mkt-confirm-backdrop { z-index: 2147482200; } " +
    ".csg-mkt-perm-group { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; padding: 2px; border-radius: 8px; border: 1px solid var(--border, rgba(255,255,255,0.08)); background: var(--background, #05000a); } " +
    ".csg-mkt-perm-btn { min-height: 28px; padding: 0 10px; border: 0; border-radius: 6px; background: transparent; color: var(--muted-foreground, #87888F); font-size: 12px; font-weight: 500; cursor: pointer; } " +
    '.csg-mkt-perm-btn[aria-pressed="true"][data-perm-val="allow"] { background: color-mix(in srgb, var(--success, #7aae66) 22%, transparent); color: var(--success, #7aae66); } ' +
    '.csg-mkt-perm-btn[aria-pressed="true"][data-perm-val="ask"] { background: color-mix(in srgb, var(--warning, #f3c949) 22%, transparent); color: var(--warning, #f3c949); } ' +
    '.csg-mkt-perm-btn[aria-pressed="true"][data-perm-val="deny"] { background: color-mix(in srgb, var(--error, #de5555) 22%, transparent); color: var(--error, #de5555); } ' +
    '.agy-spotlight-host [data-testid="marketplace-filter-menu"][hidden], .agy-spotlight-host [data-testid="marketplace-filter-menu"].hidden, [data-testid="marketplace-filter-menu"][hidden], [data-testid="marketplace-filter-menu"].hidden { display: none; } ' +
    "@media (max-width: 767px) { " +
    '.csg-mkt-header-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 8px; } ' +
    '.csg-mkt-header-actions { display: contents; } ' +
    '.csg-mkt-header-top [data-testid="plugins-tabs"] { order: 3; width: 100%; height: 36px; justify-content: space-between; } ' +
    '.csg-mkt-header-top [data-testid="plugins-tabs"] > a { flex: 1 1 0%; } ' +
    '.csg-mkt-search-wrap { height: 44px !important; } ' +
    '.csg-mkt-search-input { font-size: 16px !important; height: 44px !important; } ' +
    '.csg-mkt-filter-btn { width: 44px !important; height: 44px !important; } ' +
    '[data-testid="marketplace-filter-menu"] { max-width: calc(100vw - 24px); max-height: min(360px, 52dvh) !important; } ' +
    '[data-testid="plugin-detail-tabs"] { scrollbar-width: none; } ' +
    '[data-testid="plugin-detail-tabs"]::-webkit-scrollbar { display: none; } ' +
    '.csg-mkt-modal-backdrop { align-items: flex-end; padding: 0; } ' +
    '.csg-mkt-modal-sheet { max-width: 100vw; border-radius: 16px 16px 0 0; max-height: 88dvh; padding-bottom: env(safe-area-inset-bottom, 0px); } ' +
    '.csg-mkt-confirm-backdrop .csg-mkt-modal-sheet { padding-bottom: calc(20px + env(safe-area-inset-bottom, 0px)); } ' +
    '.csg-mkt-perm-btn { min-height: 44px; } ' +
    '.agy-spotlight-stage { display: flex; flex-direction: row; align-items: center; justify-content: space-between; gap: 6px; height: auto; padding: 12px 10px; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; } ' +
    '.agy-spotlight-tile { position: relative !important; left: auto !important; top: auto !important; transform: none !important; flex: 0 0 48px; width: 48px; height: 48px; scroll-snap-align: center; } ' +
    '.agy-spotlight-sway-shell { animation: none !important; } ' +
    "} " +
    "@media (prefers-reduced-motion: reduce) { .agy-spotlight-host .agy-spotlight-sway-shell, .agy-spotlight-host .agy-spotlight-ring-svg, .agy-spotlight-host .agy-spotlight-progress-ring, .agy-spotlight-tile, .csg-mkt-card, .csg-mkt-modal-backdrop, .csg-mkt-modal-sheet, .csg-switch, .csg-switch-thumb, .agy-spotlight-panel-item { animation: none !important; transition: none !important; } .agy-spotlight-host .agy-spotlight-progress-ring { stroke-dashoffset: 0; } } " +
    "</style>";

  function cleanDisplayText(raw) {
    return String(raw == null ? "" : raw)
      .replace(/[\u2013\u2014]/g, "-")
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/\u2026/g, "...")
      .replace(/[^\x09\x0a\x0d\x20-\x7e]/g, "")
      .replace(/\bAntigravity\b/g, "Darkmatter")
      .replace(/\bantigravity\b/g, "darkmatter");
  }

  function escRaw(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function esc(str) {
    return escRaw(cleanDisplayText(str));
  }

  function safeIconPath(raw) {
    if (!raw || typeof raw !== "string") return "";
    const s = raw.trim();
    if (!s || /[\x00-\x1f\x7f"'<>]/.test(s)) return "";
    if (s.startsWith("/assets/plugins/") && !s.includes("..")) return s;
    if (/^https:\/\/[^\s"'<>]+$/i.test(s)) return s;
    if (s.startsWith("data:image/svg+xml;charset=utf-8,")) return s;
    return "";
  }

  function renderProgressRingSvg() {
    return (
      '<svg aria-hidden="true" class="agy-spotlight-ring-svg pointer-events-none overflow-visible" style="position:absolute;inset:0px;width:100%;height:100%;opacity:1;">' +
      '<rect x="0" y="0" width="100%" height="100%" rx="18" ry="18" fill="none" stroke-width="2.5" style="stroke:var(--primary);stroke-opacity:0.24;"></rect>' +
      '<rect x="0" y="0" width="100%" height="100%" rx="18" ry="18" fill="none" stroke-width="2.5" stroke-linecap="round" pathLength="100" stroke-dasharray="100" class="agy-spotlight-progress-ring agy-spotlight-progress-running" style="stroke:var(--primary);"></rect>' +
      "</svg>"
    );
  }

  function normalizeSlug(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function normalizeFeaturedMembers(featuredList, installedSet) {
    if (Array.isArray(featuredList) && featuredList.length >= 2) {
      return featuredList.slice(0, 6).map(function (item, idx) {
        const base = FEATURED_MEMBERS[idx % FEATURED_MEMBERS.length];
        const name = cleanDisplayText(item.headline || item.name || item.title || base.name);
        const slug = normalizeSlug(item.id || name);
        const icon = safeIconPath(item.icon) || base.icon;
        return {
          id: slug,
          name: name,
          eyebrow: cleanDisplayText(item.eyebrow || "Featured"),
          description: cleanDisplayText(item.description || item.desc || base.description),
          icon: icon,
          fallbackGlyph: base.fallbackGlyph,
          left: base.left,
          top: base.top,
          rotate: base.rotate,
          swayDur: base.swayDur,
          swayDelay: base.swayDelay,
          installed: Boolean(item.installed || (installedSet && installedSet.has(slug))),
        };
      });
    }
    return FEATURED_MEMBERS.map(function (m, idx) {
      const override =
        idx === 0 && featuredList
          ? Array.isArray(featuredList)
            ? featuredList[0] || null
            : featuredList
          : null;
      return Object.assign({}, m, {
        name: cleanDisplayText((override && (override.headline || override.name || override.title)) || m.name),
        eyebrow: cleanDisplayText((override && override.eyebrow) || m.eyebrow),
        description: cleanDisplayText((override && (override.description || override.desc)) || m.description),
        installed: Boolean(installedSet && installedSet.has(m.id)),
      });
    });
  }

  function renderPluginsFeaturedCarousel(opts) {
    const o = opts || {};
    const members = normalizeFeaturedMembers(o.featured, o.installedSet);
    const activeIdx = Math.max(0, Math.min(members.length - 1, Number(o.activeIndex) || 0));

    const tilesHtml = members
      .map(function (m, idx) {
        const active = idx === activeIdx;
        const scale = active ? "scale(1.12)" : "scale(1)";
        const rot = active ? "0deg" : m.rotate;
        const tileCls = active
          ? "agy-spotlight-tile no-focus-ring absolute rounded-[18px] cursor-pointer transition-[transform,opacity] duration-300 ease-out z-10 opacity-100"
          : "agy-spotlight-tile no-focus-ring absolute rounded-[18px] cursor-pointer transition-[transform,opacity] duration-300 ease-out opacity-80 hover:opacity-100";
        const shellCls = active
          ? "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card shadow-[0_18px_40px_rgba(0,0,0,0.55)]"
          : "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card ring-1 ring-border shadow-[0_12px_26px_rgba(0,0,0,0.40)]";
        const imgHtml = m.icon
          ? '<img src="' +
            escRaw(m.icon) +
            '" alt="" class="w-full h-full rounded-[inherit] object-contain" style="width:100%;height:100%;display:block;object-fit:contain;" decoding="sync" loading="eager" referrerpolicy="no-referrer" />'
          : '<span class="text-base font-semibold text-foreground" aria-hidden="true">' +
            esc(m.fallbackGlyph) +
            "</span>";
        return (
          '<button type="button" role="tab" id="csg-spot-tab-' +
          idx +
          '" aria-controls="csg-spot-panel-' +
          idx +
          '" data-testid="featured-carousel-member-tile" data-member-index="' +
          idx +
          '" data-member-id="' +
          escRaw(m.id) +
          '" data-member-name="' +
          esc(m.name) +
          '" aria-selected="' +
          (active ? "true" : "false") +
          '" aria-label="' +
          esc(m.name) +
          '" title="' +
          esc(m.name) +
          '" tabindex="' +
          (active ? "0" : "-1") +
          '" class="' +
          tileCls +
          '" style="left:' +
          m.left +
          ";top:" +
          m.top +
          ";transform:translate(-50%,-50%) rotate(" +
          rot +
          ") " +
          scale +
          ';">' +
          '<span class="' +
          shellCls +
          '" style="animation:' +
          m.swayDur +
          " cubic-bezier(0.37, 0, 0.63, 1) " +
          m.swayDelay +
          ' infinite alternate none running agy-spotlight-sway;">' +
          '<div class="flex items-center justify-center flex-shrink-0 overflow-hidden w-[64%] h-[64%] rounded-[10px]" style="width:64%;height:64%;">' +
          imgHtml +
          "</div>" +
          (active ? renderProgressRingSvg() : "") +
          "</span></button>"
        );
      })
      .join("");

    const panelsHtml = members
      .map(function (m, idx) {
        const active = idx === activeIdx;
        const addLabel = m.installed ? "Added" : "Add";
        const addCls = m.installed
          ? "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-foreground border-none h-7 text-base rounded-md gap-1.5 px-3"
          : "agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 pl-2 pr-3";
        return (
          '<div role="tabpanel" id="csg-spot-panel-' +
          idx +
          '" aria-labelledby="csg-spot-tab-' +
          idx +
          '" data-member-panel="' +
          idx +
          '" aria-hidden="' +
          (active ? "false" : "true") +
          '" class="agy-spotlight-panel-item col-start-1 row-start-1 min-w-0 flex flex-col">' +
          '<span data-spot-role="eyebrow" ' +
          (active ? 'data-testid="featured-carousel-eyebrow" ' : "") +
          'class="text-sm font-medium text-muted-foreground truncate">' +
          esc(m.eyebrow) +
          "</span>" +
          '<h3 data-spot-role="headline" ' +
          (active ? 'data-testid="featured-carousel-headline" ' : "") +
          'class="text-2xl leading-tight font-semibold tracking-tight text-foreground m-0 truncate">' +
          esc(m.name) +
          "</h3>" +
          '<p data-spot-role="description" ' +
          (active ? 'data-testid="featured-carousel-description" ' : "") +
          'class="mt-2.5 text-sm leading-relaxed text-muted-foreground m-0 line-clamp-3" title="' +
          esc(m.description) +
          '">' +
          esc(m.description) +
          "</p>" +
          '<div data-spot-role="actions" ' +
          (active ? 'data-testid="featured-carousel-actions" ' : "") +
          'class="mt-4 flex items-center gap-2">' +
          '<span data-spot-role="primary-action" ' +
          (active ? 'data-testid="featured-carousel-primary-action" ' : "") +
          'class="inline-flex items-center min-h-7">' +
          '<button type="button" class="' +
          addCls +
          '" data-mkt-action="featured-add" data-plugin-id="' +
          escRaw(m.id) +
          '" data-plugin-name="' +
          esc(m.name) +
          '" aria-label="Add ' +
          esc(m.name) +
          '" tabindex="' +
          (active ? "0" : "-1") +
          '">' +
          (m.installed ? "" : '<span class="shrink-0 flex items-center">' + PLUS_SVG_16 + "</span>") +
          addLabel +
          "</button></span>" +
          '<a href="#plugins/' +
          escRaw(m.id) +
          '" data-mkt-action="featured-details" data-plugin-id="' +
          escRaw(m.id) +
          '" data-plugin-name="' +
          esc(m.name) +
          '" aria-label="Details for ' +
          esc(m.name) +
          '" tabindex="' +
          (active ? "0" : "-1") +
          '" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5 no-underline">Details</a>' +
          "</div></div>"
        );
      })
      .join("");

    return (
      '<section aria-label="Featured" data-testid="featured-carousel" data-picked="false" data-active-index="' +
      activeIdx +
      '" class="agy-spotlight-host">' +
      (o.includeStyles === false ? "" : SPOTLIGHT_STYLE_BLOCK) +
      '<div class="agy-spotlight-card relative border border-border bg-card overflow-hidden">' +
      '<div role="tablist" aria-label="Plugins in Featured" data-testid="featured-carousel-stage" class="agy-spotlight-stage" data-csg-hscroll="1">' +
      '<div aria-hidden="true" class="agy-spotlight-bg-light absolute inset-0 -z-10 dark:hidden"></div>' +
      '<div aria-hidden="true" class="agy-spotlight-bg-dark absolute inset-0 -z-10 hidden dark:block"></div>' +
      tilesHtml +
      "</div>" +
      '<div class="agy-spotlight-panel"><div class="agy-spotlight-panel-grid grid">' +
      panelsHtml +
      "</div></div></div></section>"
    );
  }

  function renderPluginsHeader(opts) {
    const o = opts || {};
    const activeTab =
      o.activeTab === "installed" || o.activeTab === "updates" ? o.activeTab : "browse";
    const query = String(o.query || "");
    const filterOpen = Boolean(o.filterOpen);
    const activeFilter = String(o.filterCategory || "all");
    const updatesCount = Math.max(0, Number(o.updatesCount) || 0);

    const activeCls = "bg-secondary text-foreground active";
    function tabCls(tabId) {
      const base =
        "agy-pill inline-flex items-center justify-center gap-1.5 h-full px-2 rounded-md shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary";
      return activeTab === tabId
        ? base + " " + activeCls
        : base + " text-secondary-foreground hover:text-foreground";
    }

    const filterMenuHtml =
      '<div data-testid="marketplace-filter-menu" role="menu" data-open="' +
      (filterOpen ? "true" : "false") +
      '"' +
      (filterOpen ? "" : " hidden") +
      ' style="display:' +
      (filterOpen ? "flex" : "none") +
      ';flex-direction:column;position:absolute;right:0;top:calc(100% + 6px);z-index:30;max-height:360px;overflow-y:auto;" class="' +
      (filterOpen ? "" : "hidden ") +
      'absolute right-0 top-10 z-30 min-w-[230px] rounded-xl border border-border bg-card p-1.5 shadow-xl">' +
      FILTER_CATEGORIES.map(function (fi) {
        const sel = fi.id === activeFilter;
        return (
          '<button type="button" role="menuitemradio" aria-checked="' +
          (sel ? "true" : "false") +
          '" data-mkt-action="filter-select" data-filter-id="' +
          esc(fi.id) +
          '" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none cursor-pointer transition-colors ' +
          (sel
            ? "bg-secondary text-foreground font-medium"
            : "bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground") +
          '">' +
          esc(fi.label) +
          "</button>"
        );
      }).join("") +
      "</div>";

    const updatesBadge =
      updatesCount > 0
        ? '<span data-testid="plugins-updates-badge" class="csg-mkt-badge csg-mkt-badge-accent">' +
          updatesCount +
          "</span>"
        : "";

    return (
      '<div class="sticky top-0 z-20 bg-background">' +
      '<div class="w-full max-w-4xl mx-auto px-4 sm:px-8 pt-8 pb-4 flex flex-col gap-4">' +
      '<div class="csg-mkt-header-top flex flex-wrap items-center justify-between gap-2 sm:gap-4">' +
      '<h1 class="text-xl font-medium text-foreground select-none sm:px-3 m-0">Plugins</h1>' +
      '<div class="csg-mkt-header-actions flex flex-wrap items-center gap-2">' +
      '<button type="button" data-testid="plugins-add-custom-button" data-mkt-action="open-custom-modal" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-foreground hover:opacity-90 border border-border h-8 text-sm rounded-lg gap-1.5 px-2.5">' +
      '<span class="shrink-0 flex items-center">' +
      PLUS_SVG_16 +
      "</span>Add Custom</button>" +
      '<nav aria-label="Plugins views" class="agy-pill inline-flex items-center h-8 rounded-full border border-border bg-secondary/20 p-0.5 gap-0.5 select-none" data-testid="plugins-tabs">' +
      '<a ' +
      (activeTab === "browse" ? 'aria-current="page" data-status="active" ' : "") +
      'data-testid="plugins-tab-browse" data-mkt-action="switch-tab" data-tab="browse" href="/plugins" class="' +
      tabCls("browse") +
      '">Marketplace</a>' +
      '<a ' +
      (activeTab === "installed" ? 'aria-current="page" data-status="active" ' : "") +
      'data-testid="plugins-tab-installed" data-mkt-action="switch-tab" data-tab="installed" href="/plugins/installed" class="' +
      tabCls("installed") +
      '">Installed</a>' +
      '<a ' +
      (activeTab === "updates" ? 'aria-current="page" data-status="active" ' : "") +
      'data-testid="plugins-tab-updates" data-mkt-action="switch-tab" data-tab="updates" href="/plugins/updates" class="' +
      tabCls("updates") +
      '">Updates' +
      updatesBadge +
      "</a>" +
      "</nav></div></div>" +
      '<div class="relative flex items-center gap-2">' +
      '<div class="min-w-0 flex-1"><div class="flex items-center">' +
      '<div class="agy-field csg-mkt-search-wrap focus-within-ring relative flex items-center h-8 grow rounded-lg bg-muted border border-border transition-colors">' +
      SEARCH_SVG_16 +
      '<input type="text" placeholder="Search plugins..." data-testid="customizations-search" class="csg-mkt-search-input w-full h-full !pl-7 pr-3 placeholder:text-placeholder bg-transparent outline-none no-focus-ring text-foreground select-text" value="' +
      esc(query) +
      '" />' +
      "</div></div></div>" +
      '<button type="button" class="csg-mkt-filter-btn agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer ' +
      (activeFilter !== "all"
        ? "bg-secondary border border-primary/50 text-foreground"
        : "bg-muted border border-border text-secondary-foreground hover:text-foreground") +
      ' agy-pill h-8 w-8 shrink-0 flex items-center justify-center rounded-lg" aria-label="Filter plugins" aria-haspopup="menu" aria-expanded="' +
      (filterOpen ? "true" : "false") +
      '" data-filter-active="' +
      (activeFilter !== "all" ? "true" : "false") +
      '" data-testid="marketplace-filter-button" data-mkt-action="toggle-filter">' +
      FILTER_SVG_16 +
      "</button>" +
      filterMenuHtml +
      "</div></div></div>"
    );
  }

  function renderBadgesHtml(p) {
    const out = [];
    if (p.builtin) {
      out.push('<span data-testid="customization-builtin-badge" class="csg-mkt-badge csg-mkt-badge-muted">Built-in</span>');
    }
    if (p.source === "custom" || p.source === "url" || p.source === "vfs") {
      out.push('<span data-testid="customization-custom-badge" class="csg-mkt-badge csg-mkt-badge-muted">Custom</span>');
    }
    if (p.updateAvailable) {
      out.push('<span data-testid="customization-update-badge" class="csg-mkt-badge csg-mkt-badge-accent">Update</span>');
    }
    if (p.installed && p.enabled === false) {
      out.push('<span data-testid="customization-disabled-badge" class="csg-mkt-badge csg-mkt-badge-muted">Disabled</span>');
    }
    if (p.auth && p.auth.required && p.auth.status !== "connected") {
      out.push('<span data-testid="customization-auth-badge" class="csg-mkt-badge csg-mkt-badge-warn">Auth required</span>');
    }
    return out.join("");
  }

  function renderPluginCard(p) {
    const slug = normalizeSlug(p.id || p.slug || p.name || "plugin");
    const name = cleanDisplayText(p.displayName || p.name || slug);
    const desc = cleanDisplayText(p.desc || p.description || "Integrate and automate workflows.");
    const installed = Boolean(p.installed);
    const iconSrc = safeIconPath(p.icon);
    const iconHtml = iconSrc
      ? '<img src="' +
        escRaw(iconSrc) +
        '" alt="" class="rounded-[inherit] object-contain" style="width:30px;height:30px;display:block;object-fit:contain;" width="30" height="30" decoding="sync" loading="eager" referrerpolicy="no-referrer" />'
      : FALLBACK_ICON_SVG;

    return (
      '<div class="agy-card csg-mkt-card relative isolate rounded-xl transition-colors" data-testid="customization-card" data-card-name="' +
      esc(name) +
      '" data-plugin-id="' +
      escRaw(slug) +
      '">' +
      '<div class="flex items-center gap-3 p-3 min-h-[72px]">' +
      '<div class="csg-mkt-icon-box flex items-center justify-center flex-shrink-0 overflow-hidden w-12 h-12 rounded-xl" style="width:48px;height:48px;">' +
      iconHtml +
      "</div>" +
      '<div class="flex-1 min-w-0 flex flex-col gap-0.5 pr-2">' +
      '<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">' +
      '<div title="' +
      esc(name) +
      '" class="font-medium text-foreground truncate min-w-0 max-w-full">' +
      '<a href="#plugins/' +
      escRaw(slug) +
      '" data-mkt-action="open-detail" data-plugin-id="' +
      escRaw(slug) +
      '" data-plugin-name="' +
      esc(name) +
      '" class="rounded-sm after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary text-left text-foreground no-underline">' +
      esc(name) +
      "</a></div>" +
      renderBadgesHtml(p) +
      "</div>" +
      '<div class="text-sm text-muted-foreground truncate" title="' +
      esc(desc) +
      '">' +
      esc(desc) +
      "</div></div>" +
      '<div class="relative z-10 flex-shrink-0 flex items-center">' +
      '<button type="button" class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-6 w-6 shrink-0 rounded-md disabled:opacity-100" data-mkt-action="' +
      (installed ? "card-more" : "card-install") +
      '" data-plugin-id="' +
      escRaw(slug) +
      '" data-plugin-name="' +
      esc(name) +
      '" aria-label="' +
      (installed ? "More actions for " : "Install ") +
      esc(name) +
      '"' +
      (installed ? ' aria-haspopup="menu"' : "") +
      ' title="' +
      (installed ? "More actions for " : "Install ") +
      esc(name) +
      '">' +
      (installed ? MORE_VERT_SVG_22 : PLUS_SVG_22) +
      "</button></div></div></div>"
    );
  }

  function renderPluginsFooter() {
    return (
      '<footer aria-label="Marketplace notice" data-testid="marketplace-footer" class="mt-4 border-t border-border/60 pt-5 px-3">' +
      '<p data-testid="third-party-tools-disclaimer" class="m-0 text-sm text-muted-foreground leading-relaxed">' +
      "Google does not control the availability or functionality of third party developer tools. Your data from third party developer tools connected to your Darkmatter instance may be shared with Google. Google will protect any such data in accordance with the Google Privacy Policy, found here: " +
      '<span class="inline"><a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" class="text-link hover:underline">https://policies.google.com/privacy</a></span></p></footer>'
    );
  }

  function movePanelTestIds(panels, activeIdx) {
    const roleMap = {
      eyebrow: "featured-carousel-eyebrow",
      headline: "featured-carousel-headline",
      description: "featured-carousel-description",
      actions: "featured-carousel-actions",
      "primary-action": "featured-carousel-primary-action",
    };
    panels.forEach(function (panel, i) {
      const active = i === activeIdx;
      Object.keys(roleMap).forEach(function (role) {
        const el = panel.querySelector('[data-spot-role="' + role + '"]');
        if (!el) return;
        if (active) el.setAttribute("data-testid", roleMap[role]);
        else el.removeAttribute("data-testid");
      });
    });
  }

  function bindPluginsMarketplaceEvents(host, callbacks) {
    if (!host) return function () {};
    const cb = callbacks || {};
    let autoTimer = null;
    let hovered = false;

    function getSpotlight() {
      return host.querySelector('[data-testid="featured-carousel"]');
    }

    function selectFeaturedIndex(nextIdx, userPicked) {
      const spot = getSpotlight();
      if (!spot) return;
      const tiles = Array.from(spot.querySelectorAll('[data-testid="featured-carousel-member-tile"]'));
      const panels = Array.from(spot.querySelectorAll("[data-member-panel]"));
      if (!tiles.length) return;
      const idx = ((nextIdx % tiles.length) + tiles.length) % tiles.length;
      spot.setAttribute("data-active-index", String(idx));
      if (userPicked) spot.setAttribute("data-picked", "true");

      tiles.forEach(function (tile, i) {
        const active = i === idx;
        tile.setAttribute("aria-selected", active ? "true" : "false");
        tile.setAttribute("tabindex", active ? "0" : "-1");
        tile.classList.toggle("z-10", active);
        tile.classList.toggle("opacity-100", active);
        tile.classList.toggle("opacity-80", !active);
        const baseRot = FEATURED_MEMBERS[i] ? FEATURED_MEMBERS[i].rotate : "0deg";
        tile.style.transform =
          "translate(-50%,-50%) rotate(" +
          (active ? "0deg" : baseRot) +
          ") " +
          (active ? "scale(1.12)" : "scale(1)");
        const shell = tile.querySelector(".agy-spotlight-sway-shell");
        if (shell) {
          const oldRing = shell.querySelector(".agy-spotlight-ring-svg");
          if (oldRing) oldRing.remove();
          if (active) shell.insertAdjacentHTML("beforeend", renderProgressRingSvg());
        }
      });

      panels.forEach(function (panel, i) {
        const active = i === idx;
        panel.setAttribute("aria-hidden", active ? "false" : "true");
        panel.querySelectorAll("button, a").forEach(function (ctrl) {
          ctrl.setAttribute("tabindex", active ? "0" : "-1");
        });
      });
      movePanelTestIds(panels, idx);

      if (typeof cb.onFeaturedSelect === "function") {
        cb.onFeaturedSelect(idx, tiles[idx].getAttribute("data-member-id") || "");
      }
    }

    function scheduleNext() {
      if (autoTimer) clearTimeout(autoTimer);
      autoTimer = setTimeout(function () {
        if (!host.isConnected) return;
        const spot = getSpotlight();
        if (!spot) return;
        if (!hovered && !spot.matches(":hover") && !spot.contains(document.activeElement)) {
          const cur = Number(spot.getAttribute("data-active-index")) || 0;
          selectFeaturedIndex(cur + 1);
        }
        scheduleNext();
      }, 4000);
    }

    function closeFilterMenu(restoreFocus) {
      const menu = host.querySelector('[data-testid="marketplace-filter-menu"]');
      const btn = host.querySelector('[data-testid="marketplace-filter-button"]');
      if (menu && !menu.classList.contains("hidden")) {
        menu.classList.add("hidden");
        menu.setAttribute("hidden", "");
        menu.hidden = true;
        menu.setAttribute("data-open", "false");
        menu.style.display = "none";
        if (btn) {
          btn.setAttribute("aria-expanded", "false");
          if (restoreFocus && typeof btn.focus === "function") {
            try { btn.focus({ preventScroll: true }); } catch (_) { btn.focus(); }
          }
        }
        if (typeof cb.onFilterToggle === "function") cb.onFilterToggle(false);
      }
    }

    function onClick(ev) {
      const tile = ev.target && ev.target.closest ? ev.target.closest('[data-testid="featured-carousel-member-tile"]') : null;
      if (tile && host.contains(tile)) {
        const idx = Number(tile.getAttribute("data-member-index")) || 0;
        selectFeaturedIndex(idx, true);
        scheduleNext();
        return;
      }

      const actEl = ev.target && ev.target.closest ? ev.target.closest("[data-mkt-action]") : null;
      if (actEl && host.contains(actEl)) {
        const act = actEl.getAttribute("data-mkt-action");
        const pluginId = actEl.getAttribute("data-plugin-id") || "";
        const pluginName = actEl.getAttribute("data-plugin-name") || pluginId;

        if (act === "switch-tab") {
          ev.preventDefault();
          const nextTab = actEl.getAttribute("data-tab") || "browse";
          dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.tabSwitch, J2W_EV_CLICK, { tab: nextTab });
          if (typeof cb.onTabChange === "function") cb.onTabChange(nextTab);
          return;
        }
        if (act === "toggle-filter") {
          ev.preventDefault();
          ev.stopPropagation();
          const menu = host.querySelector('[data-testid="marketplace-filter-menu"]');
          if (menu) {
            const wasOpen =
              !menu.classList.contains("hidden") &&
              !menu.hasAttribute("hidden") &&
              menu.style.display !== "none";
            const nextOpen = !wasOpen;
            menu.classList.toggle("hidden", !nextOpen);
            if (nextOpen) {
              menu.removeAttribute("hidden");
              menu.hidden = false;
            } else {
              menu.setAttribute("hidden", "");
              menu.hidden = true;
            }
            menu.setAttribute("data-open", nextOpen ? "true" : "false");
            menu.style.display = nextOpen ? "flex" : "none";
            actEl.setAttribute("aria-expanded", nextOpen ? "true" : "false");
            dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.searchFilter, J2W_EV_CLICK, {
              action: "toggle_filter",
              open: nextOpen,
            });
            if (typeof cb.onFilterToggle === "function") cb.onFilterToggle(nextOpen);
          }
          return;
        }
        if (act === "filter-select") {
          const fid = actEl.getAttribute("data-filter-id") || "all";
          closeFilterMenu();
          dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.searchFilter, J2W_EV_CLICK, {
            action: "filter_select",
            category: fid,
          });
          if (typeof cb.onFilterChange === "function") cb.onFilterChange(fid);
          return;
        }
        if (act === "featured-add" || act === "card-install") {
          ev.preventDefault();
          ev.stopPropagation();
          dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.install, J2W_EV_CLICK, {
            action: act,
            pluginId: pluginId,
          });
          if (typeof cb.onInstall === "function") cb.onInstall(pluginId, pluginName, actEl);
          return;
        }
        if (act === "featured-details" || act === "open-detail") {
          ev.preventDefault();
          if (typeof cb.onOpenDetail === "function") cb.onOpenDetail(pluginId, pluginName);
          return;
        }
        if (act === "detail-tab") {
          ev.preventDefault();
          const dt = actEl.getAttribute("data-detail-tab") || "overview";
          if (typeof cb.onDetailTab === "function") cb.onDetailTab(dt);
          return;
        }
        if (act === "card-more") {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof cb.onCardMore === "function") cb.onCardMore(pluginId, pluginName, actEl);
          return;
        }
        if (act === "plugin-toggle") {
          ev.preventDefault();
          ev.stopPropagation();
          dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.toggle, J2W_EV_CLICK, {
            action: "toggle",
            pluginId: pluginId,
          });
          if (typeof cb.onToggle === "function") cb.onToggle(pluginId, pluginName, actEl);
          return;
        }
        if (act === "plugin-update") {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof cb.onUpdate === "function") cb.onUpdate(pluginId, pluginName);
          return;
        }
        if (act === "update-all") {
          ev.preventDefault();
          if (typeof cb.onUpdateAll === "function") cb.onUpdateAll();
          return;
        }
        if (act === "plugin-uninstall") {
          ev.preventDefault();
          ev.stopPropagation();
          dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.toggle, J2W_EV_CLICK, {
            action: "uninstall",
            pluginId: pluginId,
          });
          if (typeof cb.onUninstallRequest === "function") {
            cb.onUninstallRequest(pluginId, pluginName, actEl);
          } else if (typeof cb.onUninstall === "function") {
            cb.onUninstall(pluginId, pluginName, actEl);
          }
          return;
        }
        if (act === "detail-back") {
          ev.preventDefault();
          if (typeof cb.onDetailBack === "function") cb.onDetailBack();
          return;
        }
        if (act === "open-custom-modal") {
          ev.preventDefault();
          if (typeof cb.onOpenCustomModal === "function") cb.onOpenCustomModal();
          return;
        }
        if (act === "set-permission") {
          ev.preventDefault();
          const permKey = actEl.getAttribute("data-perm-key") || "";
          const permVal = actEl.getAttribute("data-perm-val") || "";
          if (typeof cb.onSetPermission === "function") cb.onSetPermission(pluginId, permKey, permVal);
          return;
        }
        if (act === "copy-slash") {
          ev.preventDefault();
          const cmd = actEl.getAttribute("data-cmd") || "";
          if (typeof cb.onCopySlash === "function") cb.onCopySlash(cmd, actEl);
          return;
        }
        if (act === "toggle-skill-preview") {
          ev.preventDefault();
          const pre = actEl.parentElement ? actEl.parentElement.querySelector("[data-skill-body]") : null;
          if (pre) {
            const nextHidden = !pre.hidden;
            pre.hidden = nextHidden;
            actEl.setAttribute("aria-expanded", nextHidden ? "false" : "true");
            actEl.textContent = nextHidden ? "Show SKILL.md" : "Hide SKILL.md";
          }
          return;
        }
      }

      const openMenu = host.querySelector('[data-testid="marketplace-filter-menu"]:not(.hidden)');
      if (openMenu && !openMenu.contains(ev.target)) {
        closeFilterMenu();
      }
      if (typeof cb.onOutsideClick === "function") cb.onOutsideClick(ev.target);
    }

    function onInput(ev) {
      const target = ev.target;
      if (target && target.getAttribute && target.getAttribute("data-testid") === "customizations-search") {
        const qVal = String(target.value || "");
        dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.searchFilter, J2W_EV_INPUT, {
          action: "search",
          queryLength: qVal.length,
        });
        if (typeof cb.onSearchInput === "function") {
          cb.onSearchInput(qVal, typeof target.selectionStart === "number" ? target.selectionStart : null);
        }
      }
    }

    function onKeyDown(ev) {
      if (ev.key === "Escape") {
        closeFilterMenu(true);
        if (typeof cb.onEscape === "function") cb.onEscape();
        return;
      }
      const tile = ev.target && ev.target.closest ? ev.target.closest('[data-testid="featured-carousel-member-tile"]') : null;
      if (tile && host.contains(tile)) {
        const spot = getSpotlight();
        const tiles = spot ? Array.from(spot.querySelectorAll('[data-testid="featured-carousel-member-tile"]')) : [];
        if (!tiles.length) return;
        const cur = Number(tile.getAttribute("data-member-index")) || 0;
        let next = null;
        if (ev.key === "ArrowRight" || ev.key === "ArrowDown") next = (cur + 1) % tiles.length;
        else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") next = (cur - 1 + tiles.length) % tiles.length;
        else if (ev.key === "Home") next = 0;
        else if (ev.key === "End") next = tiles.length - 1;
        if (next !== null) {
          ev.preventDefault();
          selectFeaturedIndex(next, true);
          scheduleNext();
          if (tiles[next] && typeof tiles[next].focus === "function") {
            try { tiles[next].focus({ preventScroll: true }); } catch (_) { tiles[next].focus(); }
          }
        }
      }
    }

    function onDocumentClick(ev) {
      if (host.contains(ev.target)) return;
      closeFilterMenu(false);
      if (typeof cb.onOutsideClick === "function") cb.onOutsideClick(ev.target);
    }

    host.addEventListener("click", onClick);
    host.addEventListener("input", onInput);
    document.addEventListener("click", onDocumentClick);
    document.addEventListener("keydown", onKeyDown);
    scheduleNext();

    return function destroy() {
      if (autoTimer) clearTimeout(autoTimer);
      host.removeEventListener("click", onClick);
      host.removeEventListener("input", onInput);
      document.removeEventListener("click", onDocumentClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }

  let cachedCatalog = null;

  function buildFallbackCatalog() {
    return {
      featured: FEATURED_MEMBERS.slice(),
      sections: [
        {
          id: "google-workspace",
          title: "Google Workspace",
          cards: [
            { id: "google-docs", name: "Google Docs", description: "Read, draft, and edit docs.", icon: "/assets/plugins/google-docs-1776a343a2.svg" },
            { id: "google-sheets", name: "Google Sheets", description: "Read, write, and format spreadsheets.", icon: "/assets/plugins/google-sheets-b8bb9ebe4a.svg" },
            { id: "google-slides", name: "Google Slides", description: "Read, edit, and export presentations.", icon: "/assets/plugins/google-slides-70dda24bb9.svg" },
            { id: "google-drive", name: "Google Drive", description: "Search, upload, download, and share files.", icon: "/assets/plugins/google-drive-54781dd911.svg" },
            { id: "google-calendar", name: "Google Calendar", description: "Check availability, schedule events, and RSVP.", icon: "/assets/plugins/google-calendar-ed077fc37f.svg" },
            { id: "gmail", name: "Gmail", description: "Search, read, draft, and send emails in Gmail.", icon: "/assets/plugins/gmail-6d1c562e58.svg" },
          ],
        },
        {
          id: "build-with-google",
          title: "Build with Google",
          cards: [
            { id: "gemini-api", name: "Gemini API", description: "Build applications and shell workflows with the Gemini API.", icon: "/assets/plugins/gemini-api-b3be9f0dee.png" },
            { id: "chrome-devtools", name: "Chrome DevTools", description: "Reliable automation, in-depth debugging, and performance analysis in Chrome.", icon: "/assets/plugins/chrome-devtools-436fb1eb56.svg" },
            { id: "android-cli", name: "Android CLI", description: "Core tools and knowledge required to develop for Android.", icon: "/assets/plugins/android-cli-18f80fdfd1.png" },
            { id: "firebase", name: "Firebase", description: "Prototype, build & run modern apps with Firebase's backend, AI, and operational infrastructure.", icon: "/assets/plugins/firebase-4e2c1dfed0.svg" },
            { id: "google-developer-knowledge", name: "Google Developer Knowledge", description: "Search and retrieve official documentation across Google Cloud, Gemini, Android, Firebase, Flutter, and Web.", icon: "/assets/plugins/google-developer-knowledge-d5c2169284.svg" },
          ],
        },
        {
          id: "design-creative-media",
          title: "Design, Creative & Media",
          cards: [
            { id: "blender", name: "Blender", description: "3D modeling, scene inspection, and rendering workflows.", icon: "/assets/plugins/blender-e6a50bce44.svg" },
            { id: "canva", name: "Canva", description: "Create and update designs, slides, and graphics.", icon: "/assets/plugins/canva-a7c5c31404.svg" },
            { id: "figma", name: "Figma", description: "Inspect components, variables, and design tokens.", icon: "/assets/plugins/figma-f6c22aed87.svg" },
          ],
        },
        {
          id: "cloud-hosting-deployment",
          title: "Cloud Hosting & Deployment",
          cards: [
            { id: "cloudflare", name: "Cloudflare", description: "Manage Workers, Pages, DNS, and edge configuration.", icon: "/assets/plugins/cloudflare-e9fbc9125d.png" },
            { id: "netlify", name: "Netlify", description: "Deploy sites, previews, and serverless functions.", icon: "/assets/plugins/netlify-c6075790fe.svg" },
            { id: "railway", name: "Railway", description: "Deploy services, logs, and databases on Railway.", icon: "/assets/plugins/railway-32a0128738.svg" },
            { id: "vercel", name: "Vercel", description: "Ship web apps and inspect deployments on Vercel.", icon: "/assets/plugins/vercel-f1f64405bc.svg" },
          ],
        },
        {
          id: "developer-tools",
          title: "Developer Tools",
          cards: [
            { id: "auth0", name: "Auth0", description: "Manage identity tenants, apps, and login flows.", icon: "/assets/plugins/auth0-73e8092674.png" },
            { id: "better-stack", name: "Better Stack", description: "Query logs, incidents, and uptime monitors.", icon: "/assets/plugins/better-stack-a8cde38fae.svg" },
            { id: "browserbase", name: "Browserbase", description: "Run remote headless browser automation sessions.", icon: "/assets/plugins/browserbase-99c40a27c5.svg" },
            { id: "clerk", name: "Clerk", description: "Manage auth users, organizations, and webhooks.", icon: "/assets/plugins/clerk-2ffe3265db.svg" },
          ],
        },
        {
          id: "business",
          title: "Business",
          cards: [
            { id: "stripe", name: "Stripe", description: "Manage customers, products, subscriptions, and invoices.", icon: "/assets/plugins/stripe-f9bdc72d25.svg" },
            { id: "intercom", name: "Intercom", description: "Search customer conversations and help articles.", icon: "/assets/plugins/intercom-683a78fdd6.svg" },
          ],
        },
        {
          id: "more-plugins",
          title: "More Plugins",
          cards: [
            { id: "github", name: "GitHub", description: "Work with repositories, pull requests, issues, and Actions.", icon: "/assets/plugins/github-d01c2b8fc5.svg" },
            { id: "n8n", name: "n8n", description: "Trigger and inspect workflow automations.", icon: "/assets/plugins/n8n-3b6c5e05f1.svg" },
          ],
        },
      ],
    };
  }

  function mergeRuntimeCatalog(baseCatalog, runtime, installedMap) {
    const sections = (baseCatalog.sections || []).map(function (sec) {
      return {
        id: sec.id,
        title: sec.title,
        description: sec.description,
        cards: (sec.cards || []).slice(),
      };
    });
    const bySection = new Map();
    const seenIds = new Set();
    sections.forEach(function (sec) {
      bySection.set(normalizeSlug(sec.id || sec.title), sec);
      sec.cards.forEach(function (c) {
        seenIds.add(normalizeSlug(c.id || c.name));
      });
    });

    function addCard(item) {
      const slug = normalizeSlug(item.id);
      if (!slug || seenIds.has(slug)) return;
      const isCustom = item.source === "custom" || item.source === "url" || item.source === "vfs";
      const catSlug = isCustom ? "custom" : normalizeSlug(item.category || "more-plugins") || "more-plugins";
      let sec = bySection.get(catSlug);
      if (!sec) {
        const labelObj = FILTER_CATEGORIES.find(function (fc) {
          return fc.id === catSlug;
        });
        sec = {
          id: catSlug,
          title: labelObj ? labelObj.label : catSlug,
          cards: [],
        };
        sections.push(sec);
        bySection.set(catSlug, sec);
      }
      sec.cards.push({
        id: item.id,
        name: cleanDisplayText(item.displayName || item.name || item.id),
        description: cleanDisplayText(item.description || ""),
        icon: safeIconPath(item.icon),
        version: item.version || "1.0.0",
        latestVersion: item.latestVersion || "",
        updateAvailable: Boolean(item.updateAvailable),
        source: item.source || "catalog",
        auth: item.auth || null,
      });
      seenIds.add(slug);
    }

    if (runtime && typeof runtime.listCatalog === "function") {
      const rtItems = runtime.listCatalog();
      if (Array.isArray(rtItems)) rtItems.forEach(addCard);
    }
    if (installedMap && typeof installedMap.forEach === "function") {
      installedMap.forEach(function (entry) {
        if (!entry || entry.installed === false) return;
        addCard(entry);
      });
    }

    return {
      featured: baseCatalog.featured || FEATURED_MEMBERS.slice(),
      sections: sections,
    };
  }

  function createSafeEl(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = cleanDisplayText(text);
    return el;
  }

  function mount(container, opts) {
    if (!container) return null;
    const o = opts || {};

    if (
      container._csgMktController &&
      typeof container._csgMktController.refresh === "function" &&
      !o.forceRemount
    ) {
      if (typeof o.apiBase === "string") {
        container._csgMktController.setApiBase(o.apiBase);
      }
      container._csgMktController.refresh();
      return container._csgMktController;
    }

    if (container._csgMktController && typeof container._csgMktController.destroy === "function") {
      container._csgMktController.destroy();
    }

    const runtime = o.runtime || getRuntime();

    const state = {
      apiBase: String(
        typeof o.apiBase === "string"
          ? o.apiBase
          : globalScope && typeof globalScope.CSG_ORCH_API_BASE === "string"
            ? globalScope.CSG_ORCH_API_BASE
            : ""
      ).replace(/\/+$/, ""),
      activeTab:
        o.activeTab === "installed" || o.activeTab === "updates" ? o.activeTab : "browse",
      query: String(o.query || ""),
      filterCategory: String(o.filterCategory || "all"),
      filterOpen: false,
      activeFeaturedIdx: 0,
      selectedPluginId: o.selectedPluginId ? normalizeSlug(o.selectedPluginId) : null,
      activeDetailTab: "overview",
      openCardMenuId: null,
      catalog:
        o.catalog && Array.isArray(o.catalog.sections)
          ? o.catalog
          : cachedCatalog || buildFallbackCatalog(),
      installedMap: new Map(),
      installedLoaded: false,
      busyIds: new Set(),
      notice: "",
      uninstallTarget: null,
      customModal: null,
      destroyed: false,
    };

    let unbindEvents = null;
    let customActive = false;
    let unsubscribeRuntime = null;
    let modalEl = null;
    let confirmEl = null;
    let modalPrevFocus = null;
    let confirmPrevFocus = null;

    function restoreFocusEl(el) {
      if (el && el.isConnected && typeof el.focus === "function") {
        try { el.focus({ preventScroll: true }); } catch (_) { el.focus(); }
      }
    }

    function apiUrl(path) {
      return state.apiBase ? state.apiBase + path : path;
    }

    function getInstalledSet() {
      const s = new Set();
      state.installedMap.forEach(function (entry, key) {
        if (entry && entry.installed !== false) s.add(key);
      });
      return s;
    }

    function getUpdatesList() {
      const list = [];
      state.installedMap.forEach(function (entry) {
        if (entry && entry.installed !== false && entry.updateAvailable) {
          list.push(entry);
        }
      });
      return list;
    }

    function syncInstalledFromRuntime() {
      if (!runtime || typeof runtime.listInstalled !== "function") return;
      const list = runtime.listInstalled();
      const next = new Map();
      (Array.isArray(list) ? list : []).forEach(function (item) {
        if (!item || !item.id) return;
        const pid = normalizeSlug(item.id);
        next.set(pid, Object.assign({}, item, { id: item.id, installed: item.installed !== false, enabled: item.enabled !== false }));
      });
      state.installedMap = next;
      state.installedLoaded = true;
    }

    function findPluginDetail(pluginId) {
      const target = normalizeSlug(pluginId);
      const inst = state.installedMap.get(target) || state.installedMap.get(pluginId) || null;
      if (runtime && typeof runtime.getPlugin === "function") {
        const rtRec = runtime.getPlugin(target);
        if (rtRec) {
          return Object.assign({}, rtRec, inst || {}, {
            id: rtRec.id,
            name: cleanDisplayText((inst && inst.displayName) || rtRec.displayName || rtRec.name || target),
            description: cleanDisplayText((inst && inst.description) || rtRec.description || ""),
            icon: safeIconPath((inst && inst.icon) || rtRec.icon || rtRec.logo),
            installed: Boolean(inst && inst.installed !== false),
            enabled: Boolean(inst && inst.enabled !== false),
          });
        }
      }
      const sections = (state.catalog && state.catalog.sections) || [];
      for (let i = 0; i < sections.length; i++) {
        const cards = sections[i].cards || [];
        for (let j = 0; j < cards.length; j++) {
          const cid = normalizeSlug(cards[j].id || cards[j].name);
          if (cid === target) {
            return {
              id: cards[j].id || cid,
              name: cleanDisplayText(cards[j].name || cid),
              description: cleanDisplayText(cards[j].description || cards[j].desc || ""),
              icon: safeIconPath(cards[j].icon),
              sectionTitle: sections[i].title || "",
              category: sections[i].id || "",
              version: cards[j].version || (inst && inst.version) || "1.0.0",
              latestVersion: cards[j].latestVersion || "",
              updateAvailable: Boolean((inst && inst.updateAvailable) || cards[j].updateAvailable),
              source: (inst && inst.source) || cards[j].source || "catalog",
              installed: Boolean(inst && inst.installed !== false),
              enabled: Boolean(inst && inst.enabled !== false),
              skills: (inst && inst.skills) || [],
              rules: (inst && inst.rules) || [],
              slashCommands: (inst && inst.slashCommands) || [],
              mcpServers: (inst && inst.mcpServers) || [],
              permissions: (inst && inst.permissions) || {},
              auth: (inst && inst.auth) || cards[j].auth || null,
            };
          }
        }
      }
      for (let k = 0; k < FEATURED_MEMBERS.length; k++) {
        if (normalizeSlug(FEATURED_MEMBERS[k].id) === target) {
          return {
            id: FEATURED_MEMBERS[k].id,
            name: FEATURED_MEMBERS[k].name,
            description: FEATURED_MEMBERS[k].description,
            icon: FEATURED_MEMBERS[k].icon,
            sectionTitle: "Featured",
            category: "featured",
            version: (inst && inst.version) || "1.0.0",
            installed: Boolean(inst && inst.installed !== false),
            enabled: Boolean(inst && inst.enabled !== false),
            skills: (inst && inst.skills) || [],
            rules: (inst && inst.rules) || [],
            slashCommands: (inst && inst.slashCommands) || [],
            mcpServers: (inst && inst.mcpServers) || [],
            permissions: (inst && inst.permissions) || {},
            auth: (inst && inst.auth) || null,
          };
        }
      }
      if (inst) {
        return Object.assign({}, inst, {
          name: cleanDisplayText(inst.displayName || inst.name || target),
          description: cleanDisplayText(inst.description || ""),
          icon: safeIconPath(inst.icon || inst.logo),
          sectionTitle: inst.builtin ? "Built-in" : inst.source === "custom" || inst.source === "url" || inst.source === "vfs" ? "Custom" : "Installed",
        });
      }
      return null;
    }

    function renderCardActionMenu(pluginId, pluginName, entry) {
      const enabled = entry ? entry.enabled !== false : true;
      const updateItem =
        entry && entry.updateAvailable
          ? '<button type="button" role="menuitem" data-mkt-action="plugin-update" data-plugin-id="' +
            escRaw(pluginId) +
            '" data-plugin-name="' +
            esc(pluginName) +
            '" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-foreground hover:bg-secondary/60 cursor-pointer transition-colors">Update</button>'
          : "";
      return (
        '<div role="menu" data-mkt-role="card-menu" class="absolute right-0 top-8 z-30 min-w-[168px] rounded-xl border border-border bg-card p-1.5 shadow-xl flex flex-col gap-0.5">' +
        '<button type="button" role="menuitem" data-mkt-action="open-detail" data-plugin-id="' +
        escRaw(pluginId) +
        '" data-plugin-name="' +
        esc(pluginName) +
        '" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer transition-colors">Details</button>' +
        updateItem +
        '<button type="button" role="menuitem" data-mkt-action="plugin-toggle" data-plugin-id="' +
        escRaw(pluginId) +
        '" data-plugin-name="' +
        esc(pluginName) +
        '" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer transition-colors">' +
        (enabled ? "Disable" : "Enable") +
        "</button>" +
        '<button type="button" role="menuitem" data-mkt-action="plugin-uninstall" data-plugin-id="' +
        escRaw(pluginId) +
        '" data-plugin-name="' +
        esc(pluginName) +
        '" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-destructive hover:bg-secondary/60 cursor-pointer transition-colors">Uninstall</button>' +
        "</div>"
      );
    }

    function renderDetailTabBody(info) {
      const tab = state.activeDetailTab || "overview";
      const skills = Array.isArray(info.skills) ? info.skills : [];
      const rules = Array.isArray(info.rules) ? info.rules : [];
      const commands = Array.isArray(info.slashCommands) ? info.slashCommands : [];
      const servers = Array.isArray(info.mcpServers) ? info.mcpServers : [];
      const perms = info.permissions && typeof info.permissions === "object" ? info.permissions : {};
      const active = Boolean(info.installed && info.enabled);

      if (tab === "skills") {
        if (!skills.length) {
          return '<p class="m-0 text-sm text-muted-foreground py-4">This plugin does not register any skills.</p>';
        }
        return (
          '<div class="flex flex-col gap-3">' +
          skills
            .map(function (sk) {
              const body = sk.content ? cleanDisplayText(sk.content) : "";
              return (
                '<div class="rounded-xl border border-border p-4 flex flex-col gap-2">' +
                '<div class="flex flex-wrap items-center justify-between gap-2">' +
                '<div class="font-medium text-foreground text-sm">' +
                esc(sk.name || sk.id) +
                "</div>" +
                '<span class="csg-mkt-badge ' +
                (active ? "csg-mkt-badge-ok" : "csg-mkt-badge-muted") +
                '">' +
                (active ? "Active" : "Inactive") +
                "</span></div>" +
                (sk.description ? '<p class="m-0 text-xs text-muted-foreground">' + esc(sk.description) + "</p>" : "") +
                (body
                  ? '<div><button type="button" data-mkt-action="toggle-skill-preview" aria-expanded="false" class="agy-button agy-button-sm h-7 px-2.5 rounded-md border border-border bg-secondary text-xs text-foreground cursor-pointer">Show SKILL.md</button>' +
                    '<pre data-skill-body="1" hidden class="mt-2 p-3 rounded-lg bg-background border border-border text-xs overflow-x-auto whitespace-pre-wrap m-0">' +
                    esc(body) +
                    "</pre></div>"
                  : "") +
                "</div>"
              );
            })
            .join("") +
          "</div>"
        );
      }

      if (tab === "commands") {
        if (!commands.length) {
          return '<p class="m-0 text-sm text-muted-foreground py-4">This plugin does not register any slash commands.</p>';
        }
        return (
          '<div class="flex flex-col gap-2">' +
          commands
            .map(function (cmd) {
              const trigger = cmd.trigger || "/" + String(cmd.command || "").replace(/^\/+/, "");
              return (
                '<div class="rounded-xl border border-border p-3 flex flex-wrap items-center justify-between gap-3">' +
                '<div class="min-w-0 flex-1 flex flex-col gap-1">' +
                '<div class="flex flex-wrap items-center gap-2">' +
                '<code class="px-2 py-0.5 rounded-md bg-secondary text-xs font-mono text-foreground">' +
                esc(trigger) +
                "</code>" +
                '<span class="csg-mkt-badge ' +
                (active ? "csg-mkt-badge-ok" : "csg-mkt-badge-muted") +
                '">' +
                (active ? "Active" : "Inactive") +
                "</span></div>" +
                (cmd.description ? '<p class="m-0 text-xs text-muted-foreground">' + esc(cmd.description) + "</p>" : "") +
                "</div>" +
                '<button type="button" data-mkt-action="copy-slash" data-cmd="' +
                esc(trigger) +
                '" class="agy-button agy-button-sm h-7 px-2.5 rounded-md border border-border bg-secondary text-xs text-foreground cursor-pointer">Copy ' +
                esc(trigger) +
                "</button></div>"
              );
            })
            .join("") +
          "</div>"
        );
      }

      if (tab === "mcp") {
        if (!servers.length) {
          return '<p class="m-0 text-sm text-muted-foreground py-4">This plugin does not declare any MCP servers.</p>';
        }
        return (
          '<div class="flex flex-col gap-3">' +
          servers
            .map(function (srv) {
              const ep = srv.url || srv.command || "local-daemon";
              return (
                '<div class="rounded-xl border border-border p-4 flex flex-wrap items-center justify-between gap-3">' +
                '<div class="min-w-0 flex-1 flex flex-col gap-1">' +
                '<div class="flex flex-wrap items-center gap-2">' +
                '<span class="font-medium text-sm text-foreground">' +
                esc(srv.name || srv.id) +
                "</span>" +
                '<span class="csg-mkt-badge csg-mkt-badge-muted">' +
                esc(srv.transport || "streamable-http") +
                "</span></div>" +
                '<code class="text-xs text-muted-foreground break-all">' +
                esc(ep) +
                "</code></div>" +
                '<a href="#mcp/' +
                escRaw(srv.id) +
                '" class="agy-button agy-button-sm inline-flex items-center h-7 px-2.5 rounded-md border border-border bg-secondary text-xs text-foreground no-underline">Open in MCP Hub</a></div>'
              );
            })
            .join("") +
          "</div>"
        );
      }

      if (tab === "permissions") {
        const permEntries = Object.keys(perms);
        if (!permEntries.length) {
          return '<p class="m-0 text-sm text-muted-foreground py-4">This plugin requests no special permissions.</p>';
        }
        const elevatedSet = new Set(
          runtime && Array.isArray(runtime.ELEVATED_PERMISSIONS)
            ? runtime.ELEVATED_PERMISSIONS
            : ["shell", "filesystem", "credentials", "network", "browser"]
        );
        return (
          '<div class="flex flex-col gap-2">' +
          permEntries
            .map(function (key) {
              const val = String(perms[key] || "ask").toLowerCase();
              const isElev = elevatedSet.has(key);
              const btns = info.installed
                ? '<div class="csg-mkt-perm-group" role="group" aria-label="Permission for ' +
                  esc(key) +
                  '">' +
                  ["allow", "ask", "deny"]
                    .map(function (opt) {
                      const pressed = val === opt ? "true" : "false";
                      const lbl = opt === "allow" ? "Allow" : opt === "deny" ? "Deny" : "Ask";
                      return (
                        '<button type="button" class="csg-mkt-perm-btn" data-mkt-action="set-permission" data-plugin-id="' +
                        escRaw(info.id) +
                        '" data-perm-key="' +
                        esc(key) +
                        '" data-perm-val="' +
                        opt +
                        '" aria-pressed="' +
                        pressed +
                        '">' +
                        lbl +
                        "</button>"
                      );
                    })
                    .join("") +
                  "</div>"
                : '<span class="csg-mkt-badge csg-mkt-badge-muted">' + esc(val) + "</span>";
              return (
                '<div class="rounded-xl border border-border p-3 flex flex-wrap items-center justify-between gap-3">' +
                '<div class="flex items-center gap-2">' +
                '<code class="text-sm font-mono text-foreground">' +
                esc(key) +
                "</code>" +
                (isElev ? '<span class="csg-mkt-badge csg-mkt-badge-warn">Elevated</span>' : '<span class="csg-mkt-badge csg-mkt-badge-muted">Standard</span>') +
                "</div>" +
                btns +
                "</div>"
              );
            })
            .join("") +
          "</div>"
        );
      }

      if (tab === "auth") {
        const auth = info.auth || { type: "none", required: false, status: "not-required", label: "None" };
        if (!auth.required && auth.type === "none") {
          return '<p class="m-0 text-sm text-muted-foreground py-4">No authentication required.</p>';
        }
        return (
          '<div class="rounded-xl border border-border p-4 flex flex-col gap-2">' +
          '<div class="flex flex-wrap items-center gap-2">' +
          '<span class="font-medium text-sm text-foreground">' +
          esc(auth.label || auth.type) +
          "</span>" +
          '<span class="csg-mkt-badge ' +
          (auth.status === "connected" ? "csg-mkt-badge-ok" : "csg-mkt-badge-warn") +
          '">' +
          (auth.status === "connected" ? "Connected" : "Sign-in / Setup required") +
          "</span></div>" +
          '<p class="m-0 text-xs text-muted-foreground">Type: ' +
          esc(auth.type) +
          ". Secrets and API keys are never stored in plugin manifests or local browser storage; configure credentials in the local daemon vault or backend session.</p></div>"
        );
      }

      /* Overview tab */
      const inactiveBanner =
        info.installed && !info.enabled
          ? '<div class="rounded-lg border border-border bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">This plugin is installed but disabled. Its skills, rules, slash commands, and MCP servers are inactive.</div>'
          : "";
      const storageLoc =
        info.source === "backend" ? "Backend plugin store" : PLUGINS_VFS_ROOT + "/" + normalizeSlug(info.id) + "/";
      return (
        '<div class="flex flex-col gap-4">' +
        inactiveBanner +
        '<p class="m-0 text-sm text-muted-foreground leading-relaxed">' +
        esc(info.description || "Integrate and automate workflows with Darkmatter.") +
        "</p>" +
        '<div class="grid grid-cols-2 sm:grid-cols-4 gap-2">' +
        '<div class="rounded-xl border border-border p-3"><div class="text-xs text-muted-foreground">Skills</div><div class="text-lg font-medium text-foreground">' +
        skills.length +
        "</div></div>" +
        '<div class="rounded-xl border border-border p-3"><div class="text-xs text-muted-foreground">Rules</div><div class="text-lg font-medium text-foreground">' +
        rules.length +
        "</div></div>" +
        '<div class="rounded-xl border border-border p-3"><div class="text-xs text-muted-foreground">Commands</div><div class="text-lg font-medium text-foreground">' +
        commands.length +
        "</div></div>" +
        '<div class="rounded-xl border border-border p-3"><div class="text-xs text-muted-foreground">MCP Servers</div><div class="text-lg font-medium text-foreground">' +
        servers.length +
        "</div></div></div>" +
        '<div class="rounded-xl border border-border p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">' +
        '<div><span class="text-muted-foreground">Plugin ID: </span><code class="text-foreground">' +
        escRaw(info.id) +
        "</code></div>" +
        '<div><span class="text-muted-foreground">Version: </span><span class="text-foreground">v' +
        esc(info.version || "1.0.0") +
        "</span></div>" +
        '<div><span class="text-muted-foreground">Source: </span><span class="text-foreground">' +
        esc(info.source || "catalog") +
        "</span></div>" +
        '<div><span class="text-muted-foreground">Storage: </span><code class="text-foreground break-all">' +
        escRaw(storageLoc) +
        "</code></div>" +
        (info.author
          ? '<div><span class="text-muted-foreground">Author: </span><span class="text-foreground">' +
            esc(info.author) +
            "</span></div>"
          : "") +
        "</div></div>"
      );
    }

    function renderDetailView(pluginId) {
      const info = findPluginDetail(pluginId) || {
        id: pluginId,
        name: pluginId,
        description: "Darkmatter plugin integration.",
        icon: "",
        sectionTitle: "Plugins",
        version: "1.0.0",
        installed: false,
        enabled: false,
        skills: [],
        rules: [],
        slashCommands: [],
        mcpServers: [],
        permissions: {},
      };
      const slug = normalizeSlug(info.id);
      const isInstalled = Boolean(info.installed);
      const isEnabled = Boolean(info.enabled);
      const isBusy = state.busyIds.has(info.id) || state.busyIds.has(slug);
      const iconSrc = safeIconPath(info.icon);
      const iconHtml = iconSrc
        ? '<img src="' +
          escRaw(iconSrc) +
          '" alt="" class="w-full h-full rounded-[inherit] object-contain" style="width:36px;height:36px;display:block;object-fit:contain;" decoding="async" referrerpolicy="no-referrer" />'
        : FALLBACK_ICON_SVG;

      const actionsHtml = isInstalled
        ? '<label class="inline-flex items-center gap-2 cursor-pointer select-none">' +
          '<span class="text-xs text-muted-foreground" data-testid="plugin-detail-switch-label">' +
          (isEnabled ? "Enabled" : "Disabled") +
          "</span>" +
          '<button type="button" role="switch" aria-checked="' +
          (isEnabled ? "true" : "false") +
          '" aria-label="Enable ' +
          esc(info.name) +
          '" data-testid="plugin-detail-toggle" data-mkt-action="plugin-toggle" data-plugin-id="' +
          escRaw(info.id) +
          '" data-plugin-name="' +
          esc(info.name) +
          '" ' +
          (isBusy || info.locked ? "disabled " : "") +
          'class="csg-switch"><span class="csg-switch-thumb"></span></button></label>' +
          (info.updateAvailable
            ? '<button type="button" data-testid="plugin-detail-update" data-mkt-action="plugin-update" data-plugin-id="' +
              escRaw(info.id) +
              '" data-plugin-name="' +
              esc(info.name) +
              '" ' +
              (isBusy ? "disabled " : "") +
              'class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 border-none h-8 text-sm rounded-lg px-3">Update' +
              (info.latestVersion ? " to v" + esc(info.latestVersion) : "") +
              "</button>"
            : "") +
          (!info.locked
            ? '<button type="button" data-testid="plugin-detail-uninstall" data-mkt-action="plugin-uninstall" data-plugin-id="' +
              escRaw(info.id) +
              '" data-plugin-name="' +
              esc(info.name) +
              '" ' +
              (isBusy ? "disabled " : "") +
              'class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-destructive hover:bg-secondary border border-border h-8 text-sm rounded-lg px-3">Uninstall</button>'
            : "")
        : '<button type="button" data-testid="plugin-detail-install" data-mkt-action="card-install" data-plugin-id="' +
          escRaw(info.id) +
          '" data-plugin-name="' +
          esc(info.name) +
          '" ' +
          (isBusy ? "disabled " : "") +
          'class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-8 text-sm rounded-lg gap-1.5 pl-2.5 pr-3.5"><span class="shrink-0 flex items-center">' +
          PLUS_SVG_16 +
          "</span>Install</button>";

      const backLabel =
        state.activeTab === "installed"
          ? "Back to Installed"
          : state.activeTab === "updates"
            ? "Back to Updates"
            : "Back to Marketplace";

      const tabsHtml = DETAIL_TABS.map(function (t) {
        const count =
          t.id === "skills"
            ? (info.skills || []).length
            : t.id === "commands"
              ? (info.slashCommands || []).length
              : t.id === "mcp"
                ? (info.mcpServers || []).length
                : t.id === "permissions"
                  ? Object.keys(info.permissions || {}).length
                  : null;
        const active = state.activeDetailTab === t.id;
        return (
          '<button type="button" role="tab" aria-selected="' +
          (active ? "true" : "false") +
          '" data-testid="plugin-detail-tab-' +
          t.id +
          '" data-mkt-action="detail-tab" data-detail-tab="' +
          t.id +
          '" class="inline-flex items-center gap-1 px-2.5 h-8 rounded-md text-xs font-medium whitespace-nowrap border-none cursor-pointer transition-colors ' +
          (active
            ? "bg-secondary text-foreground"
            : "bg-transparent text-secondary-foreground hover:text-foreground") +
          '">' +
          esc(t.label) +
          (count !== null ? ' <span class="text-muted-foreground">(' + count + ")</span>" : "") +
          "</button>"
        );
      }).join("");

      return (
        '<div class="flex flex-col gap-4" data-testid="plugin-detail-view">' +
        '<div><button type="button" data-testid="plugin-detail-back" data-mkt-action="detail-back" class="agy-button agy-button-sm inline-flex items-center gap-1.5 font-medium transition-colors select-none outline-none cursor-pointer bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-sm rounded-md px-2.5">' +
        BACK_ARROW_SVG_16 +
        esc(backLabel) +
        "</button></div>" +
        '<div class="csg-mkt-detail-card rounded-2xl p-5 flex flex-col gap-5">' +
        '<div class="flex flex-wrap items-start justify-between gap-4">' +
        '<div class="flex items-center gap-4 min-w-0">' +
        '<div class="flex items-center justify-center flex-shrink-0 overflow-hidden w-14 h-14 rounded-2xl bg-card border border-border">' +
        iconHtml +
        "</div>" +
        '<div class="min-w-0 flex flex-col gap-1">' +
        '<h2 class="m-0 text-xl font-medium text-foreground truncate">' +
        esc(info.name) +
        "</h2>" +
        '<div class="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">' +
        "<span>" +
        esc(info.sectionTitle || info.category || "Marketplace") +
        "</span>" +
        "<span>v" +
        esc(info.version || "1.0.0") +
        "</span>" +
        renderBadgesHtml(info) +
        "</div></div></div>" +
        '<div class="flex flex-wrap items-center gap-2">' +
        actionsHtml +
        "</div></div>" +
        '<div role="tablist" aria-label="Plugin details" data-testid="plugin-detail-tabs" class="flex items-center gap-1 overflow-x-auto border-b border-border pb-2" data-csg-hscroll="1">' +
        tabsHtml +
        "</div>" +
        '<div data-testid="plugin-detail-tab-panel">' +
        renderDetailTabBody(info) +
        "</div></div></div>"
      );
    }

    function renderInstalledView() {
      const q = state.query.trim().toLowerCase();
      const rows = [];
      state.installedMap.forEach(function (entry) {
        if (!entry || entry.installed === false) return;
        const name = cleanDisplayText(entry.displayName || entry.name || entry.id || "");
        const desc = cleanDisplayText(entry.description || "");
        if (
          q &&
          name.toLowerCase().indexOf(q) === -1 &&
          desc.toLowerCase().indexOf(q) === -1 &&
          String(entry.id || "").toLowerCase().indexOf(q) === -1
        ) {
          return;
        }
        rows.push(entry);
      });

      if (!rows.length) {
        return (
          '<div class="px-3 py-12 flex flex-col items-start gap-2">' +
          '<p class="m-0 text-base font-medium text-foreground">' +
          (q ? "No matching installed plugins" : "No plugins installed yet") +
          "</p>" +
          '<p class="m-0 text-sm text-muted-foreground">' +
          (q
            ? "Try a different search query or browse the Marketplace."
            : "Install plugins from the Marketplace or add a custom manifest.") +
          "</p>" +
          '<button type="button" data-mkt-action="switch-tab" data-tab="browse" class="mt-2 agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer bg-secondary text-foreground border-none h-8 text-sm rounded-md px-3">Browse Marketplace</button>' +
          "</div>"
        );
      }

      const cardsHtml = rows
        .map(function (entry) {
          const pid = String(entry.id || normalizeSlug(entry.name));
          const name = cleanDisplayText(entry.displayName || entry.name || pid);
          const desc = cleanDisplayText(entry.description || "Installed Darkmatter plugin.");
          const enabled = entry.enabled !== false;
          const busy = state.busyIds.has(pid);
          const detail = findPluginDetail(pid);
          const iconSrc = safeIconPath(entry.icon || entry.logo || (detail && detail.icon));
          const iconHtml = iconSrc
            ? '<img src="' +
              escRaw(iconSrc) +
              '" alt="" class="rounded-[inherit] object-contain" style="width:30px;height:30px;display:block;object-fit:contain;" decoding="async" referrerpolicy="no-referrer" />'
            : FALLBACK_ICON_SVG;

          return (
            '<div class="agy-card csg-mkt-card relative isolate rounded-xl transition-colors" data-testid="customization-card" data-card-name="' +
            esc(name) +
            '" data-plugin-id="' +
            escRaw(pid) +
            '">' +
            '<div class="flex items-center gap-3 p-3 min-h-[72px]">' +
            '<div class="csg-mkt-icon-box flex items-center justify-center flex-shrink-0 overflow-hidden w-12 h-12 rounded-xl" style="width:48px;height:48px;">' +
            iconHtml +
            "</div>" +
            '<div class="flex-1 min-w-0 flex flex-col gap-0.5 pr-2">' +
            '<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">' +
            '<a href="#plugins/' +
            escRaw(pid) +
            '" data-mkt-action="open-detail" data-plugin-id="' +
            escRaw(pid) +
            '" data-plugin-name="' +
            esc(name) +
            '" class="rounded-sm after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary font-medium text-foreground truncate no-underline hover:underline">' +
            esc(name) +
            "</a>" +
            renderBadgesHtml(entry) +
            "</div>" +
            '<div class="text-sm text-muted-foreground truncate" title="' +
            esc(desc) +
            '">' +
            esc(desc) +
            "</div></div>" +
            '<div class="relative z-10 flex-shrink-0 flex items-center gap-2">' +
            '<button type="button" role="switch" aria-checked="' +
            (enabled ? "true" : "false") +
            '" aria-label="Enable ' +
            esc(name) +
            '" ' +
            (busy ? "disabled " : "") +
            'data-mkt-action="plugin-toggle" data-plugin-id="' +
            escRaw(pid) +
            '" data-plugin-name="' +
            esc(name) +
            '" class="csg-switch"><span class="csg-switch-thumb"></span></button>' +
            '<button type="button" ' +
            (busy ? "disabled " : "") +
            'data-mkt-action="plugin-uninstall" data-plugin-id="' +
            escRaw(pid) +
            '" data-plugin-name="' +
            esc(name) +
            '" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-transparent text-muted-foreground hover:text-destructive hover:bg-secondary border-none h-8 text-xs rounded-md px-2">Uninstall</button>' +
            "</div></div></div>"
          );
        })
        .join("");

      return (
        '<section aria-label="Installed plugins" class="flex flex-col gap-3">' +
        '<div class="px-3 flex items-center justify-between">' +
        '<h2 class="m-0 text-lg font-medium text-foreground">Installed (' +
        rows.length +
        ")</h2></div>" +
        '<div class="grid grid-cols-1 gap-2">' +
        cardsHtml +
        "</div></section>"
      );
    }

    function renderUpdatesView() {
      const q = state.query.trim().toLowerCase();
      const allUpdates = getUpdatesList();
      const updates = q
        ? allUpdates.filter(function (entry) {
            const name = cleanDisplayText(entry.displayName || entry.name || entry.id || "").toLowerCase();
            const desc = cleanDisplayText(entry.description || "").toLowerCase();
            return name.indexOf(q) !== -1 || desc.indexOf(q) !== -1 || String(entry.id || "").toLowerCase().indexOf(q) !== -1;
          })
        : allUpdates;
      if (!updates.length) {
        return (
          '<div class="px-3 py-12 flex flex-col items-start gap-2" data-testid="plugins-updates-empty">' +
          '<p class="m-0 text-base font-medium text-foreground">' +
          (q && allUpdates.length ? "No matching plugin updates" : "All plugins are up to date") +
          "</p>" +
          '<p class="m-0 text-sm text-muted-foreground">' +
          (q && allUpdates.length
            ? "Try clearing your search query to see available updates."
            : "Installed plugins are running the latest available versions.") +
          "</p></div>"
        );
      }
      const rowsHtml = updates
        .map(function (entry) {
          const pid = String(entry.id);
          const name = cleanDisplayText(entry.displayName || entry.name || pid);
          const nextVer = entry.latestVersion || "latest";
          return (
            '<div class="agy-card csg-mkt-card rounded-xl p-3 flex flex-wrap items-center justify-between gap-3" data-testid="plugin-update-row" data-plugin-id="' +
            escRaw(pid) +
            '">' +
            '<div class="min-w-0 flex-1 flex flex-col gap-0.5">' +
            '<div class="font-medium text-foreground truncate">' +
            esc(name) +
            "</div>" +
            '<div class="text-xs text-muted-foreground">v' +
            esc(entry.version || "1.0.0") +
            " -> v" +
            esc(nextVer) +
            "</div></div>" +
            '<button type="button" data-mkt-action="plugin-update" data-plugin-id="' +
            escRaw(pid) +
            '" data-plugin-name="' +
            esc(name) +
            '" class="agy-button agy-button-sm h-8 px-3 rounded-lg bg-primary text-primary-foreground border-none cursor-pointer text-xs font-medium">Update</button></div>'
          );
        })
        .join("");

      return (
        '<section aria-label="Plugin updates" class="flex flex-col gap-3">' +
        '<div class="px-3 flex items-center justify-between">' +
        '<h2 class="m-0 text-lg font-medium text-foreground">Updates (' +
        updates.length +
        ")</h2>" +
        '<button type="button" data-mkt-action="update-all" class="agy-button agy-button-sm h-8 px-3 rounded-lg bg-secondary text-foreground border border-border cursor-pointer text-xs font-medium">Update all</button>' +
        "</div>" +
        '<div class="grid grid-cols-1 gap-2">' +
        rowsHtml +
        "</div></section>"
      );
    }

    function renderBrowseView() {
      const installedSet = getInstalledSet();
      const q = state.query.trim().toLowerCase();
      const catFilter = state.filterCategory || "all";
      const parts = [];

      if (!q && catFilter === "all") {
        parts.push(
          renderPluginsFeaturedCarousel({
            featured: state.catalog && state.catalog.featured,
            installedSet: installedSet,
            activeIndex: state.activeFeaturedIdx,
            includeStyles: false,
          })
        );
      }

      const sections = (state.catalog && state.catalog.sections) || [];
      let totalCards = 0;

      sections.forEach(function (sec) {
        const secId = normalizeSlug(sec.id || sec.title);
        if (catFilter !== "all" && catFilter !== "custom" && secId !== catFilter) return;
        const cards = (sec.cards || []).filter(function (c) {
          const slug = normalizeSlug(c.id || c.name);
          const entry = state.installedMap.get(slug) || state.installedMap.get(c.id) || null;
          if (catFilter === "custom") {
            const src = (entry && entry.source) || c.source || "";
            if (src !== "custom" && src !== "url" && src !== "vfs") return false;
          }
          if (!q) return true;
          const n = cleanDisplayText(c.name || "").toLowerCase();
          const d = cleanDisplayText(c.description || c.desc || "").toLowerCase();
          const cid = String(c.id || "").toLowerCase();
          return n.indexOf(q) !== -1 || d.indexOf(q) !== -1 || cid.indexOf(q) !== -1;
        });
        if (!cards.length) return;
        totalCards += cards.length;
        const shelfDesc = cleanDisplayText(sec.description || SHELF_DESCRIPTIONS[secId] || "");
        const cardsHtml = cards
          .map(function (c) {
            const slug = normalizeSlug(c.id || c.name);
            const entry = state.installedMap.get(slug) || state.installedMap.get(c.id) || null;
            const isInstalled = Boolean(entry && entry.installed !== false);
            let cardHtml = renderPluginCard({
              id: c.id || slug,
              name: c.name,
              description: c.description || c.desc,
              icon: c.icon,
              installed: isInstalled,
              enabled: entry ? entry.enabled !== false : false,
              builtin: Boolean((entry && entry.builtin) || c.builtin),
              source: (entry && entry.source) || c.source || "catalog",
              updateAvailable: Boolean((entry && entry.updateAvailable) || c.updateAvailable),
              auth: (entry && entry.auth) || c.auth || null,
            });
            if (isInstalled && state.openCardMenuId === (c.id || slug)) {
              const menuHtml = renderCardActionMenu(c.id || slug, c.name || slug, entry);
              const marker = "</button></div></div></div>";
              const idx = cardHtml.lastIndexOf(marker);
              if (idx !== -1) {
                cardHtml = cardHtml.slice(0, idx) + "</button>" + menuHtml + "</div></div></div>";
              }
            }
            return cardHtml;
          })
          .join("");

        parts.push(
          '<section aria-label="' +
            esc(sec.title || secId) +
            '" class="flex flex-col gap-3">' +
            '<div class="px-3 flex flex-col gap-1">' +
            '<h2 class="m-0 text-lg font-medium text-foreground">' +
            esc(sec.title || secId) +
            "</h2>" +
            (shelfDesc ? '<p class="m-0 text-sm text-muted-foreground">' + esc(shelfDesc) + "</p>" : "") +
            "</div>" +
            '<div class="grid gap-2 grid-cols-1 sm:grid-cols-2">' +
            cardsHtml +
            "</div></section>"
        );
      });

      if (!totalCards) {
        parts.push(
          '<div class="px-3 py-12"><p class="m-0 text-base text-foreground">No plugins found</p>' +
            '<p class="m-0 mt-1 text-sm text-muted-foreground">Try clearing your search or category filter.</p></div>'
        );
      }

      parts.push(renderPluginsFooter());
      return parts.join("");
    }

    function renderBodyContent() {
      const noticeHtml = state.notice
        ? '<div role="status" class="px-3 py-2 rounded-lg bg-secondary/70 border border-border text-xs text-foreground">' +
          esc(state.notice) +
          "</div>"
        : "";

      const bodyHtml = state.selectedPluginId
        ? renderDetailView(state.selectedPluginId)
        : state.activeTab === "installed"
          ? renderInstalledView()
          : state.activeTab === "updates"
            ? renderUpdatesView()
            : renderBrowseView();

      return noticeHtml + bodyHtml;
    }

    function destroyModals() {
      if (confirmEl && confirmEl.parentNode) confirmEl.parentNode.removeChild(confirmEl);
      confirmEl = null;
      if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
      modalEl = null;
    }

    function renderUninstallDialog() {
      const hadConfirm = Boolean(confirmEl);
      if (confirmEl && confirmEl.parentNode) confirmEl.parentNode.removeChild(confirmEl);
      confirmEl = null;
      if (!state.uninstallTarget || state.destroyed) {
        if (hadConfirm) {
          const prev = confirmPrevFocus;
          confirmPrevFocus = null;
          restoreFocusEl(prev);
        }
        return;
      }
      if (!hadConfirm) {
        confirmPrevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }
      const target = state.uninstallTarget;
      const info = findPluginDetail(target.id) || { id: target.id, name: target.name, version: "1.0.0", skills: [], rules: [], slashCommands: [], mcpServers: [] };

      const backdrop = createSafeEl("div", "csg-mkt-modal-backdrop csg-mkt-confirm-backdrop");
      backdrop.setAttribute("data-testid", "plugin-uninstall-dialog");
      backdrop.setAttribute("role", "alertdialog");
      backdrop.setAttribute("aria-modal", "true");

      const sheet = createSafeEl("div", "csg-mkt-modal-sheet p-5 flex flex-col gap-3");
      sheet.style.maxWidth = "440px";
      sheet.appendChild(createSafeEl("h3", "m-0 text-base font-medium text-foreground", "Uninstall " + info.name + "?"));
      sheet.appendChild(
        createSafeEl(
          "p",
          "m-0 text-sm text-muted-foreground",
          "Removes " + info.id + " v" + (info.version || "1.0.0") + " and deactivates " +
            (info.skills || []).length + " skills, " +
            (info.rules || []).length + " rules, " +
            (info.slashCommands || []).length + " commands, and " +
            (info.mcpServers || []).length + " MCP servers immediately."
        )
      );

      const bar = createSafeEl("div", "flex items-center justify-end gap-2 mt-2");
      const cancelBtn = createSafeEl("button", "agy-button agy-button-sm h-9 px-3 rounded-lg bg-secondary text-foreground border border-border cursor-pointer text-sm", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.setAttribute("data-testid", "plugin-uninstall-cancel");
      cancelBtn.addEventListener("click", function () {
        state.uninstallTarget = null;
        renderUninstallDialog();
      });

      const okBtn = createSafeEl("button", "agy-button agy-button-sm h-9 px-3 rounded-lg bg-destructive text-white border-none cursor-pointer text-sm font-medium", "Uninstall");
      okBtn.type = "button";
      okBtn.setAttribute("data-testid", "plugin-uninstall-confirm");
      okBtn.addEventListener("click", function () {
        const pid = target.id;
        state.uninstallTarget = null;
        renderUninstallDialog();
        uninstallPlugin(pid);
      });

      bar.appendChild(cancelBtn);
      bar.appendChild(okBtn);
      sheet.appendChild(bar);
      backdrop.appendChild(sheet);
      backdrop.addEventListener("click", function (ev) {
        if (ev.target === backdrop) {
          state.uninstallTarget = null;
          renderUninstallDialog();
        }
      });

      document.body.appendChild(backdrop);
      confirmEl = backdrop;
      cancelBtn.focus();
    }

    function renderCustomModal() {
      const hadModal = Boolean(modalEl);
      if (modalEl && modalEl.parentNode) modalEl.parentNode.removeChild(modalEl);
      modalEl = null;
      if (!state.customModal || state.destroyed) {
        if (hadModal) {
          const prev = modalPrevFocus;
          modalPrevFocus = null;
          restoreFocusEl(prev);
        }
        return;
      }
      if (!hadModal) {
        modalPrevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      }
      const cm = state.customModal;

      const backdrop = createSafeEl("div", "csg-mkt-modal-backdrop");
      backdrop.setAttribute("role", "dialog");
      backdrop.setAttribute("aria-modal", "true");
      backdrop.setAttribute("data-testid", "custom-plugin-modal");

      const sheet = createSafeEl("div", "csg-mkt-modal-sheet");

      const head = createSafeEl("div", "flex items-center justify-between px-5 py-3 border-b border-border");
      head.appendChild(createSafeEl("h3", "m-0 text-base font-medium text-foreground", "Install Custom Plugin"));
      const closeBtn = createSafeEl("button", "agy-button agy-button-icon h-9 w-9 rounded-lg bg-transparent text-muted-foreground hover:text-foreground border-none cursor-pointer flex items-center justify-center");
      closeBtn.type = "button";
      closeBtn.setAttribute("aria-label", "Close");
      closeBtn.innerHTML = CLOSE_SVG_18;
      closeBtn.addEventListener("click", function () {
        state.customModal = null;
        renderCustomModal();
      });
      head.appendChild(closeBtn);
      sheet.appendChild(head);

      const body = createSafeEl("div", "p-5 flex flex-col gap-3 overflow-y-auto flex-1");

      if (cm.step === "preview" && cm.preview) {
        const p = cm.preview;
        const pWrap = createSafeEl("div", "flex flex-col gap-3");
        pWrap.setAttribute("data-testid", "custom-plugin-preview");

        const top = createSafeEl("div", "flex items-center justify-between gap-2");
        top.appendChild(createSafeEl("div", "text-base font-medium text-foreground", p.displayName || p.name || p.id));
        top.appendChild(createSafeEl("span", "csg-mkt-badge csg-mkt-badge-muted", "v" + (p.version || "1.0.0")));
        pWrap.appendChild(top);

        pWrap.appendChild(createSafeEl("div", "text-xs text-muted-foreground", "ID: " + p.id + " | Source: " + cm.tab));
        if (p.description) pWrap.appendChild(createSafeEl("p", "m-0 text-sm text-muted-foreground", p.description));

        const summary = createSafeEl(
          "div",
          "rounded-lg border border-border p-3 text-xs text-foreground",
          (p.skills || []).length + " skills, " +
            (p.rules || []).length + " rules, " +
            (p.slashCommands || []).length + " commands, " +
            (p.mcpServers || []).length + " MCP servers, " +
            Object.keys(p.permissions || {}).length + " permissions"
        );
        pWrap.appendChild(summary);

        const trustRow = createSafeEl("label", "inline-flex items-center gap-2 text-xs text-foreground cursor-pointer");
        const trustBox = document.createElement("input");
        trustBox.type = "checkbox";
        trustBox.checked = Boolean(cm.trusted);
        trustBox.addEventListener("change", function () {
          cm.trusted = trustBox.checked;
          installBtn.disabled = !cm.trusted || cm.busy;
        });
        trustRow.appendChild(trustBox);
        trustRow.appendChild(document.createTextNode("I trust this plugin source"));
        pWrap.appendChild(trustRow);

        if (cm.error) {
          pWrap.appendChild(createSafeEl("div", "text-xs text-destructive", cm.error));
        }
        body.appendChild(pWrap);

        const foot = createSafeEl("div", "flex items-center justify-end gap-2 px-5 py-3 border-t border-border");
        const backBtn = createSafeEl("button", "agy-button agy-button-sm h-9 px-3 rounded-lg bg-secondary text-foreground border border-border cursor-pointer text-sm", "Back");
        backBtn.type = "button";
        backBtn.addEventListener("click", function () {
          cm.step = "input";
          cm.error = "";
          renderCustomModal();
        });
        const installBtn = createSafeEl("button", "agy-button agy-button-sm h-9 px-3 rounded-lg bg-primary text-primary-foreground border-none cursor-pointer text-sm font-medium", cm.busy ? "Installing..." : "Install Plugin");
        installBtn.type = "button";
        installBtn.setAttribute("data-testid", "custom-plugin-install-confirm");
        installBtn.disabled = !cm.trusted || cm.busy;
        installBtn.addEventListener("click", function () {
          if (!runtime || typeof runtime.installCustom !== "function") {
            cm.error = "Plugin runtime is not available.";
            renderCustomModal();
            return;
          }
          cm.busy = true;
          cm.error = "";
          renderCustomModal();
          const inputPayload =
            cm.tab === "url"
              ? { type: "url", url: cm.urlVal }
              : cm.tab === "vfs"
                ? { type: "vfs", path: cm.vfsVal }
                : { type: "json", raw: cm.jsonVal };
          Promise.resolve(runtime.installCustom(inputPayload))
            .then(function (res) {
              if (state.destroyed) return;
              if (!res || !res.ok) {
                cm.busy = false;
                cm.error = "Install failed: " + (res && res.error ? res.error : "unknown_error");
                renderCustomModal();
                return;
              }
              syncInstalledFromRuntime();
              state.catalog = mergeRuntimeCatalog(state.catalog, runtime, state.installedMap);
              state.selectedPluginId = res.plugin ? normalizeSlug(res.plugin.id) : null;
              state.activeDetailTab = "overview";
              state.customModal = null;
              renderCustomModal();
              render();
            })
            .catch(function () {
              cm.busy = false;
              cm.error = "Install failed.";
              renderCustomModal();
            });
        });
        foot.appendChild(backBtn);
        foot.appendChild(installBtn);
        sheet.appendChild(body);
        sheet.appendChild(foot);
      } else {
        const tabs = createSafeEl("div", "grid grid-cols-3 gap-1 p-1 rounded-lg border border-border bg-background");
        [
          { id: "json", label: "Paste JSON" },
          { id: "url", label: "HTTPS URL" },
          { id: "vfs", label: "VFS Path" },
        ].forEach(function (t) {
          const btn = createSafeEl(
            "button",
            "h-9 rounded-md border-none cursor-pointer text-xs font-medium " +
              (cm.tab === t.id ? "bg-secondary text-foreground" : "bg-transparent text-muted-foreground hover:text-foreground"),
            t.label
          );
          btn.type = "button";
          btn.setAttribute("data-testid", "custom-plugin-tab-" + t.id);
          btn.addEventListener("click", function () {
            cm.tab = t.id;
            cm.error = "";
            renderCustomModal();
          });
          tabs.appendChild(btn);
        });
        body.appendChild(tabs);

        if (cm.tab === "json") {
          const ta = document.createElement("textarea");
          ta.className = "w-full rounded-lg border border-border bg-background text-foreground p-3 font-mono text-sm";
          ta.style.minHeight = "180px";
          ta.placeholder = '{\n  "id": "my-plugin",\n  "name": "My Plugin",\n  "version": "1.0.0",\n  "description": "Custom Darkmatter plugin",\n  "slashCommands": [{ "command": "hello", "description": "Say hello" }]\n}';
          ta.value = cm.jsonVal || "";
          ta.addEventListener("input", function () {
            cm.jsonVal = ta.value;
          });
          body.appendChild(ta);
        } else if (cm.tab === "url") {
          const inp = document.createElement("input");
          inp.type = "url";
          inp.className = "w-full h-10 rounded-lg border border-border bg-background text-foreground px-3 text-sm";
          inp.placeholder = "https://example.com/plugin.json";
          inp.value = cm.urlVal || "";
          inp.addEventListener("input", function () {
            cm.urlVal = inp.value;
          });
          body.appendChild(inp);
          body.appendChild(createSafeEl("div", "text-xs text-muted-foreground", "HTTPS only (loopback HTTP permitted for local testing). Redirects and private IPs are blocked."));
        } else {
          const inp = document.createElement("input");
          inp.type = "text";
          inp.className = "w-full h-10 rounded-lg border border-border bg-background text-foreground px-3 text-sm";
          inp.placeholder = PLUGINS_VFS_ROOT + "/my-plugin/manifest.json";
          inp.value = cm.vfsVal || "";
          inp.addEventListener("input", function () {
            cm.vfsVal = inp.value;
          });
          body.appendChild(inp);
          body.appendChild(createSafeEl("div", "text-xs text-muted-foreground", "Path must reside under " + PLUGINS_VFS_ROOT + "/."));
        }

        if (cm.error) {
          body.appendChild(createSafeEl("div", "rounded-lg border border-destructive/50 px-3 py-2 text-xs text-destructive", cm.error));
        }

        const foot = createSafeEl("div", "flex items-center justify-end gap-2 px-5 py-3 border-t border-border");
        const cancelBtn = createSafeEl("button", "agy-button agy-button-sm h-9 px-3 rounded-lg bg-secondary text-foreground border border-border cursor-pointer text-sm", "Cancel");
        cancelBtn.type = "button";
        cancelBtn.addEventListener("click", function () {
          state.customModal = null;
          renderCustomModal();
        });
        const nextBtn = createSafeEl("button", "agy-button agy-button-sm h-9 px-3 rounded-lg bg-primary text-primary-foreground border-none cursor-pointer text-sm font-medium", "Validate & Preview");
        nextBtn.type = "button";
        nextBtn.setAttribute("data-testid", "custom-plugin-validate-btn");
        nextBtn.addEventListener("click", function () {
          cm.error = "";
          if (!runtime) {
            cm.error = "Plugin runtime is not available.";
            renderCustomModal();
            return;
          }
          if (cm.tab === "json") {
            const raw = String(cm.jsonVal || "").trim();
            if (!raw || raw.length > MAX_CUSTOM_JSON_BYTES) {
              cm.error = "Paste a valid JSON manifest (under 128 KiB).";
              renderCustomModal();
              return;
            }
            let parsed;
            try {
              parsed = JSON.parse(raw);
            } catch (_) {
              cm.error = "Invalid JSON syntax.";
              renderCustomModal();
              return;
            }
            const check = runtime.validateManifest(parsed, { strict: true, source: "custom" });
            if (!check.ok) {
              cm.error = "Validation error: " + (check.error || "invalid_manifest");
              renderCustomModal();
              return;
            }
            cm.preview = check.manifest;
            cm.step = "preview";
            cm.trusted = false;
            renderCustomModal();
            return;
          }
          if (cm.tab === "url") {
            const check = runtime.validateRemoteUrl(String(cm.urlVal || "").trim(), { allowSameOriginPath: false });
            if (!check.ok) {
              cm.error = "Invalid URL: " + check.error;
              renderCustomModal();
              return;
            }
            cm.preview = { id: "remote-manifest", displayName: "Remote Manifest", version: "fetch", description: check.url, skills: [], rules: [], slashCommands: [], mcpServers: [], permissions: {} };
            cm.step = "preview";
            cm.trusted = false;
            renderCustomModal();
            return;
          }
          const vp = String(cm.vfsVal || "").trim();
          if (!vp.startsWith(PLUGINS_VFS_ROOT + "/") || vp.includes("..")) {
            cm.error = "VFS path must start with " + PLUGINS_VFS_ROOT + "/ without '..'.";
            renderCustomModal();
            return;
          }
          cm.preview = { id: "vfs-manifest", displayName: "Local VFS Manifest", version: "local", description: vp, skills: [], rules: [], slashCommands: [], mcpServers: [], permissions: {} };
          cm.step = "preview";
          cm.trusted = false;
          renderCustomModal();
        });
        foot.appendChild(cancelBtn);
        foot.appendChild(nextBtn);
        sheet.appendChild(body);
        sheet.appendChild(foot);
      }

      backdrop.appendChild(sheet);
      backdrop.addEventListener("click", function (ev) {
        if (ev.target === backdrop) {
          state.customModal = null;
          renderCustomModal();
        }
      });
      document.body.appendChild(backdrop);
      modalEl = backdrop;
    }

    function updateResultsOnly() {
      const resultsEl = container.querySelector('[data-testid="customizations-results"]');
      if (!resultsEl) {
        render();
        return;
      }
      resultsEl.innerHTML = renderBodyContent();
    }

    function buildEventCallbacks() {
      return {
        onFeaturedSelect: function (idx) {
          state.activeFeaturedIdx = idx;
        },
        onTabChange: function (tab) {
          state.activeTab = tab === "installed" || tab === "updates" ? tab : "browse";
          state.selectedPluginId = null;
          state.openCardMenuId = null;
          state.notice = "";
          dispatchRouteEvent({ view: state.activeTab, pluginId: null, detailTab: null, source: "ui" });
          render();
        },
        onFilterToggle: function (isOpen) {
          state.filterOpen = Boolean(isOpen);
        },
        onFilterChange: function (fid) {
          state.filterCategory = fid || "all";
          state.filterOpen = false;
          state.openCardMenuId = null;
          render();
        },
        onSearchInput: function (val) {
          state.query = val;
          state.openCardMenuId = null;
          updateResultsOnly();
        },
        onInstall: function (pluginId, pluginName) {
          installPlugin(pluginId, pluginName);
        },
        onToggle: function (pluginId) {
          togglePlugin(pluginId);
        },
        onUpdate: function (pluginId) {
          updatePlugin(pluginId);
        },
        onUpdateAll: function () {
          const ups = getUpdatesList();
          ups.reduce(function (p, entry) {
            return p.then(function () {
              return updatePlugin(entry.id);
            });
          }, Promise.resolve());
        },
        onUninstallRequest: function (pluginId, pluginName) {
          state.openCardMenuId = null;
          state.uninstallTarget = { id: pluginId, name: pluginName || pluginId };
          renderUninstallDialog();
        },
        onUninstall: function (pluginId) {
          uninstallPlugin(pluginId);
        },
        onOpenDetail: function (pluginId) {
          state.selectedPluginId = normalizeSlug(pluginId);
          state.activeDetailTab = "overview";
          state.openCardMenuId = null;
          dispatchRouteEvent({ view: "detail", pluginId: state.selectedPluginId, detailTab: "overview", source: "ui" });
          render();
        },
        onDetailTab: function (tabId) {
          state.activeDetailTab = tabId || "overview";
          dispatchRouteEvent({ view: "detail", pluginId: state.selectedPluginId, detailTab: state.activeDetailTab, source: "ui" });
          render();
        },
        onDetailBack: function () {
          state.selectedPluginId = null;
          dispatchRouteEvent({ view: state.activeTab, pluginId: null, detailTab: null, source: "ui" });
          render();
        },
        onOpenCustomModal: function () {
          state.customModal = { tab: "json", step: "input", jsonVal: "", urlVal: "", vfsVal: "", error: "", preview: null, trusted: false, busy: false };
          dispatchRouteEvent({ view: "custom-install", pluginId: null, detailTab: null, source: "ui" });
          renderCustomModal();
        },
        onSetPermission: function (pluginId, permKey, permVal) {
          if (runtime && typeof runtime.setPermission === "function") {
            Promise.resolve(runtime.setPermission(pluginId, permKey, permVal)).then(function () {
              if (!state.destroyed) {
                syncInstalledFromRuntime();
                render();
              }
            });
          }
        },
        onCopySlash: function (cmd, btnEl) {
          try {
            if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
              navigator.clipboard.writeText(cmd).catch(function () {});
            }
          } catch (_) {}
          if (btnEl) {
            const orig = btnEl.textContent;
            btnEl.textContent = "Copied";
            setTimeout(function () {
              if (btnEl.isConnected) btnEl.textContent = orig;
            }, 1400);
          }
        },
        onCardMore: function (pluginId) {
          state.openCardMenuId = state.openCardMenuId === pluginId ? null : pluginId;
          render();
        },
        onOutsideClick: function (target) {
          if (state.openCardMenuId) {
            const menu = container.querySelector('[data-mkt-role="card-menu"]');
            if (!menu || !menu.contains(target)) {
              state.openCardMenuId = null;
              render();
            }
          }
        },
        onEscape: function () {
          if (state.uninstallTarget) {
            state.uninstallTarget = null;
            renderUninstallDialog();
            return;
          }
          if (state.customModal) {
            state.customModal = null;
            renderCustomModal();
            return;
          }
          if (state.openCardMenuId) {
            state.openCardMenuId = null;
            render();
          }
        },
      };
    }

    function render() {
      if (state.destroyed) return;
      customActive = false;
      if (unbindEvents) {
        unbindEvents();
        unbindEvents = null;
      }

      container.innerHTML =
        SPOTLIGHT_STYLE_BLOCK +
        '<div class="flex-1 min-h-0 min-w-0 overflow-y-auto [scrollbar-gutter:stable] custom-scrollbar flex flex-col bg-background">' +
        renderPluginsHeader({
          activeTab: state.activeTab,
          query: state.query,
          filterOpen: state.filterOpen,
          filterCategory: state.filterCategory,
          updatesCount: getUpdatesList().length,
        }) +
        '<div class="w-full max-w-4xl mx-auto px-4 sm:px-8 pt-2 pb-20">' +
        '<div class="flex flex-col gap-4" data-testid="customizations-marketplace">' +
        '<div class="flex flex-col gap-10" data-testid="customizations-results">' +
        renderBodyContent() +
        "</div></div></div></div>";

      if (state.selectedPluginId) {
        const activeTabBtn = container.querySelector('[data-testid="plugin-detail-tabs"] [aria-selected="true"]');
        if (activeTabBtn && typeof activeTabBtn.scrollIntoView === "function") {
          try {
            activeTabBtn.scrollIntoView({ block: "nearest", inline: "nearest" });
          } catch (_) {}
        }
      }

      unbindEvents = bindPluginsMarketplaceEvents(container, buildEventCallbacks());
    }

    function applyInstalledList(list) {
      const next = new Map();
      (Array.isArray(list) ? list : []).forEach(function (item) {
        if (!item || !item.id) return;
        const pid = normalizeSlug(item.id);
        next.set(pid, {
          id: item.id,
          name: cleanDisplayText(item.name || pid),
          displayName: cleanDisplayText(item.displayName || item.name || pid),
          version: item.version || "1.0.0",
          latestVersion: item.latestVersion || "",
          updateAvailable: Boolean(item.updateAvailable),
          description: cleanDisplayText(item.description || ""),
          icon: safeIconPath(item.icon || item.logo),
          logo: item.logo || "",
          source: item.source || "backend",
          builtin: Boolean(item.builtin),
          installed: item.installed !== false,
          enabled: item.enabled !== false,
          skills: item.skills || [],
          rules: item.rules || [],
          slashCommands: item.slashCommands || [],
          mcpServers: item.mcpServers || [],
          permissions: item.permissions || {},
          auth: item.auth || null,
        });
      });
      state.installedMap = next;
      state.installedLoaded = true;
    }

    function fetchInstalled(skipRender) {
      if (runtime && typeof runtime.syncFromBackend === "function") {
        syncInstalledFromRuntime();
        return Promise.resolve(runtime.syncFromBackend())
          .then(function () {
            if (state.destroyed) return [];
            syncInstalledFromRuntime();
            if (!skipRender && !customActive) render();
            return runtime.listInstalled();
          })
          .catch(function () {
            return runtime.listInstalled();
          });
      }
      if (
        typeof fetch !== "function" ||
        (typeof window !== "undefined" &&
          window.__CSG_SSR_STATE__ &&
          window.__CSG_SSR_STATE__.authenticated === false &&
          !window.__APP_CONFIG__)
      ) {
        return Promise.resolve([]);
      }
      return fetch(apiUrl("/api/plugins"), { credentials: "include" })
        .then(function (r) {
          return r && r.ok ? r.json() : null;
        })
        .then(function (data) {
          if (state.destroyed) return [];
          if (data && Array.isArray(data.plugins)) {
            applyInstalledList(data.plugins);
            if (!skipRender && !customActive) render();
            return data.plugins;
          }
          return [];
        })
        .catch(function () {
          return [];
        });
    }

    function fetchCatalog(skipRender) {
      if (o.catalog && Array.isArray(o.catalog.sections)) {
        state.catalog = mergeRuntimeCatalog(o.catalog, runtime, state.installedMap);
        return Promise.resolve(state.catalog);
      }
      if (runtime && typeof runtime.loadCatalog === "function") {
        return Promise.resolve(runtime.loadCatalog())
          .then(function () {
            if (state.destroyed) return state.catalog;
            state.catalog = mergeRuntimeCatalog(cachedCatalog || buildFallbackCatalog(), runtime, state.installedMap);
            if (!skipRender && !customActive) render();
            return state.catalog;
          })
          .catch(function () {
            return state.catalog;
          });
      }
      if (cachedCatalog && Array.isArray(cachedCatalog.sections)) {
        state.catalog = cachedCatalog;
        return Promise.resolve(cachedCatalog);
      }
      if (typeof fetch !== "function") return Promise.resolve(state.catalog);
      return fetch("/assets/plugins/catalog.json", { credentials: "same-origin" })
        .then(function (r) {
          return r && r.ok ? r.json() : null;
        })
        .then(function (cat) {
          if (state.destroyed) return state.catalog;
          if (cat && Array.isArray(cat.sections)) {
            cachedCatalog = cat;
            state.catalog = cat;
            if (!skipRender && !customActive) render();
          }
          return state.catalog;
        })
        .catch(function () {
          return state.catalog;
        });
    }

    function installPlugin(pluginId, pluginName) {
      const pid = normalizeSlug(pluginId || pluginName);
      if (!pid) return Promise.resolve(null);
      const info = findPluginDetail(pid) || {};
      const disp = cleanDisplayText(pluginName || info.name || pid);
      const desc = cleanDisplayText(info.description || "");

      if (runtime && typeof runtime.install === "function") {
        state.busyIds.add(pid);
        state.notice = "";
        return Promise.resolve(runtime.install(pid))
          .then(function (res) {
            state.busyIds.delete(pid);
            if (!res || !res.ok) {
              state.notice = "Could not install " + disp + ".";
            } else {
              syncInstalledFromRuntime();
              state.catalog = mergeRuntimeCatalog(state.catalog, runtime, state.installedMap);
            }
            if (!state.destroyed) render();
            return res;
          })
          .catch(function () {
            state.busyIds.delete(pid);
            state.notice = "Could not install " + disp + ".";
            if (!state.destroyed) render();
            return null;
          });
      }

      const prev = state.installedMap.get(pid);
      state.busyIds.add(pid);
      state.notice = "";
      state.installedMap.set(pid, {
        id: pid,
        name: pid,
        displayName: disp,
        version: (prev && prev.version) || "1.0.0",
        description: desc,
        icon: info.icon || "",
        builtin: false,
        installed: true,
        enabled: true,
      });
      render();
      if (typeof fetch !== "function") {
        state.busyIds.delete(pid);
        return Promise.resolve({ ok: true, id: pid, installed: true, enabled: true });
      }
      return fetch(apiUrl("/api/plugins/install"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pid, displayName: disp, description: desc }),
      })
        .then(function (r) {
          return r && r.ok ? r.json() : Promise.reject(new Error("install_failed"));
        })
        .then(function (data) {
          state.busyIds.delete(pid);
          if (!data || data.ok === false) {
            if (prev) state.installedMap.set(pid, prev);
            else state.installedMap.delete(pid);
            state.notice = "Could not install " + disp + ".";
          }
          if (!state.destroyed) render();
          return data;
        })
        .catch(function () {
          state.busyIds.delete(pid);
          if (prev) state.installedMap.set(pid, prev);
          else state.installedMap.delete(pid);
          state.notice = "Could not install " + disp + ".";
          if (!state.destroyed) render();
          return null;
        });
    }

    function togglePlugin(pluginId) {
      const pid = normalizeSlug(pluginId);
      if (!pid) return Promise.resolve(null);
      if (runtime && typeof runtime.toggle === "function") {
        state.busyIds.add(pid);
        state.openCardMenuId = null;
        state.notice = "";
        return Promise.resolve(runtime.toggle(pid))
          .then(function (res) {
            state.busyIds.delete(pid);
            if (!res || !res.ok) state.notice = "Could not update plugin state.";
            else syncInstalledFromRuntime();
            if (!state.destroyed) render();
            return res;
          })
          .catch(function () {
            state.busyIds.delete(pid);
            state.notice = "Could not update plugin state.";
            if (!state.destroyed) render();
            return null;
          });
      }

      const cur = state.installedMap.get(pid);
      const prevEnabled = cur ? cur.enabled !== false : true;
      const nextEnabled = !prevEnabled;
      state.busyIds.add(pid);
      state.openCardMenuId = null;
      state.notice = "";
      if (cur) cur.enabled = nextEnabled;
      render();
      if (typeof fetch !== "function") {
        state.busyIds.delete(pid);
        return Promise.resolve({ ok: true, id: pid, enabled: nextEnabled });
      }
      return fetch(apiUrl("/api/plugins/toggle"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pid, enabled: nextEnabled }),
      })
        .then(function (r) {
          return r && r.ok ? r.json() : Promise.reject(new Error("toggle_failed"));
        })
        .then(function (data) {
          state.busyIds.delete(pid);
          if (!data || data.ok === false) {
            if (cur) cur.enabled = prevEnabled;
            state.notice = "Could not update plugin state.";
          }
          if (!state.destroyed) render();
          return data;
        })
        .catch(function () {
          state.busyIds.delete(pid);
          if (cur) cur.enabled = prevEnabled;
          state.notice = "Could not update plugin state.";
          if (!state.destroyed) render();
          return null;
        });
    }

    function updatePlugin(pluginId) {
      const pid = normalizeSlug(pluginId);
      if (!pid || !runtime || typeof runtime.update !== "function") return Promise.resolve(null);
      state.busyIds.add(pid);
      state.openCardMenuId = null;
      state.notice = "";
      return Promise.resolve(runtime.update(pid))
        .then(function (res) {
          state.busyIds.delete(pid);
          if (!res || !res.ok) state.notice = "Could not update plugin.";
          else syncInstalledFromRuntime();
          if (!state.destroyed) render();
          return res;
        })
        .catch(function () {
          state.busyIds.delete(pid);
          state.notice = "Could not update plugin.";
          if (!state.destroyed) render();
          return null;
        });
    }

    function uninstallPlugin(pluginId) {
      const pid = normalizeSlug(pluginId);
      if (!pid) return Promise.resolve(null);
      if (runtime && typeof runtime.uninstall === "function") {
        state.busyIds.add(pid);
        state.openCardMenuId = null;
        state.notice = "";
        return Promise.resolve(runtime.uninstall(pid))
          .then(function (res) {
            state.busyIds.delete(pid);
            if (!res || !res.ok) state.notice = "Could not uninstall plugin.";
            else syncInstalledFromRuntime();
            if (!state.destroyed) render();
            return res;
          })
          .catch(function () {
            state.busyIds.delete(pid);
            state.notice = "Could not uninstall plugin.";
            if (!state.destroyed) render();
            return null;
          });
      }

      const cur = state.installedMap.get(pid);
      const prev = cur ? Object.assign({}, cur) : null;
      state.busyIds.add(pid);
      state.openCardMenuId = null;
      state.notice = "";
      state.installedMap.delete(pid);
      render();
      if (typeof fetch !== "function") {
        state.busyIds.delete(pid);
        return Promise.resolve({ ok: true, id: pid, installed: false, enabled: false });
      }
      return fetch(apiUrl("/api/plugins/uninstall"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: pid }),
      })
        .then(function (r) {
          return r && r.ok ? r.json() : Promise.reject(new Error("uninstall_failed"));
        })
        .then(function (data) {
          state.busyIds.delete(pid);
          if (!data || data.ok === false) {
            if (prev) state.installedMap.set(pid, prev);
            state.notice = "Could not uninstall plugin.";
          }
          if (!state.destroyed) render();
          return data;
        })
        .catch(function () {
          state.busyIds.delete(pid);
          if (prev) state.installedMap.set(pid, prev);
          state.notice = "Could not uninstall plugin.";
          if (!state.destroyed) render();
          return null;
        });
    }

    if (runtime && typeof runtime.subscribe === "function") {
      unsubscribeRuntime = runtime.subscribe(function () {
        if (state.destroyed || customActive) return;
        syncInstalledFromRuntime();
        state.catalog = mergeRuntimeCatalog(state.catalog, runtime, state.installedMap);
        render();
      });
    }

    if (runtime && typeof runtime.listInstalled === "function") {
      syncInstalledFromRuntime();
      state.catalog = mergeRuntimeCatalog(state.catalog, runtime, state.installedMap);
    }

    const controller = {
      render: render,
      refresh: function () {
        return Promise.all([fetchCatalog(true), fetchInstalled(true)]).then(function (res) {
          if (!state.destroyed && !customActive) render();
          return res;
        });
      },
      setApiBase: function (nextBase) {
        state.apiBase = String(nextBase || "").replace(/\/+$/, "");
      },
      install: installPlugin,
      toggle: togglePlugin,
      update: updatePlugin,
      uninstall: uninstallPlugin,
      getState: function () {
        return {
          apiBase: state.apiBase,
          activeTab: state.activeTab,
          query: state.query,
          filterCategory: state.filterCategory,
          selectedPluginId: state.selectedPluginId,
          activeDetailTab: state.activeDetailTab,
          installedCount: getInstalledSet().size,
          updatesCount: getUpdatesList().length,
        };
      },
      destroy: function () {
        state.destroyed = true;
        destroyModals();
        if (unsubscribeRuntime) {
          unsubscribeRuntime();
          unsubscribeRuntime = null;
        }
        if (unbindEvents) {
          unbindEvents();
          unbindEvents = null;
        }
        if (container._csgMktController === controller) {
          delete container._csgMktController;
        }
      },
    };

    container._csgMktController = controller;
    if (shouldUseCustom()) {
      let fallbackTriggered = false;
      customActive = true;
      const abRes = mountSurfaceAB(container, {
        surfaceId: o.surfaceId,
        wasmUrl: o.wasmUrl,
        instance: o.instance,
        bindEvents: false,
        onMounted: function (res) {
          if (state.destroyed) return;
          if (!res || !res.patchLen) {
            customActive = false;
            if (!fallbackTriggered) {
              fallbackTriggered = true;
              container.setAttribute("data-csg-render-mode", "js-fallback");
              render();
            }
            return;
          }
          if (unbindEvents) {
            unbindEvents();
            unbindEvents = null;
          }
          container.setAttribute("data-csg-render-mode", "custom");
          unbindEvents = bindPluginsMarketplaceEvents(container, buildEventCallbacks());
        },
        onFallback: function () {
          customActive = false;
          if (state.destroyed || fallbackTriggered) return;
          fallbackTriggered = true;
          container.setAttribute("data-csg-render-mode", "js-fallback");
          render();
        },
      });
      if (!abRes.mounted) {
        customActive = false;
        container.setAttribute("data-csg-render-mode", "js");
        render();
        controller.refresh();
        return controller;
      }
      Promise.all([fetchCatalog(true), fetchInstalled(true)]).catch(function () {});
      return controller;
    }
    container.setAttribute("data-csg-render-mode", "js");
    render();
    controller.refresh();
    return controller;
  }

  const api = Object.freeze({
    MARKETPLACE_SURFACE_ID: MARKETPLACE_SURFACE_ID,
    SHELF_DESCRIPTIONS: SHELF_DESCRIPTIONS,
    FEATURED_MEMBERS: FEATURED_MEMBERS,
    FILTER_CATEGORIES: FILTER_CATEGORIES,
    DETAIL_TABS: DETAIL_TABS,
    shouldUseCustom: shouldUseCustom,
    mountSurfaceAB: mountSurfaceAB,
    renderPluginsFeaturedCarousel: renderPluginsFeaturedCarousel,
    renderPluginsHeader: renderPluginsHeader,
    renderPluginCard: renderPluginCard,
    renderPluginsFooter: renderPluginsFooter,
    bindPluginsMarketplaceEvents: bindPluginsMarketplaceEvents,
    mount: mount,
  });

  if (globalScope && typeof globalScope === "object") {
    globalScope.CSGPluginsMarketplace = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
