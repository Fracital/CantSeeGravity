/**
 * CantSeeGravity - 1:1 Antigravity 2.43.1 Plugins Marketplace Renderer & Controller
 *
 * Grounded verbatim in:
 *   - parity/dom/live_rip/plugins.html (.agy-spotlight-host, .agy-spotlight-card,
 *     .agy-spotlight-stage, .agy-spotlight-panel, .agy-card, .agy-pill)
 *   - docs/parity/audit/css-plugins.md (GAP-01..GAP-12)
 *   - docs/parity/menu-audit/plugins-and-automations.md (GAP-02..GAP-15)
 *
 * Exports window.CSGPluginsMarketplace = {
 *   SHELF_DESCRIPTIONS,
 *   FEATURED_MEMBERS,
 *   renderPluginsFeaturedCarousel,
 *   renderPluginsHeader,
 *   renderPluginCard,
 *   renderPluginsFooter,
 *   bindPluginsMarketplaceEvents,
 *   mount,
 * };
 *
 * Zero npm/npx, zero bundler, plain ASCII only.
 */

(function (globalScope) {
  "use strict";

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
    "more-plugins": "Explore other marketplace plugins",
  });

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
      icon: "/assets/plugins/google-docs-1776a343a2.svg",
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
      icon: "/assets/plugins/chrome-devtools-436fb1eb56.svg",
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
      icon: "/assets/plugins/blender-e6a50bce44.svg",
      fallbackGlyph: "L",
      left: "58%",
      top: "64%",
      rotate: "2deg",
      swayDur: "7.8s",
      swayDelay: "-0.8s",
    },
    {
      id: "dynatrace",
      name: "Dynatrace",
      eyebrow: "Featured",
      description:
        "Investigate production issues with real Dynatrace data: problems and root causes, logs, metrics, traces, and vulnerabilities, via skills and the MCP server.",
      icon: "/assets/plugins/google-drive-54781dd911.svg",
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
      rotate: "3deg",
      swayDur: "6.9s",
      swayDelay: "-1.9s",
    },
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
    ".agy-spotlight-panel { display: flex; flex-direction: column; justify-content: center; width: 100%; padding: 18px 24px 20px; flex-shrink: 0; min-width: 0; position: relative; z-index: 2; color: var(--foreground, #f5f5f7); opacity: 1; visibility: visible; background: var(--card, color(srgb 0.0784314 0.0784314 0.0941176 / 0.84)); } " +
    ".agy-spotlight-panel > .agy-spotlight-panel-grid { display: grid; grid-template-columns: minmax(0, 1fr); width: 100%; align-items: center; } " +
    '.agy-spotlight-panel-grid > .agy-spotlight-panel-item { grid-area: 1 / 1 / 2 / 2; min-width: 0; flex-direction: column; } ' +
    '.agy-spotlight-panel-grid > .agy-spotlight-panel-item[aria-hidden="false"] { display: flex; opacity: 1; visibility: visible; pointer-events: auto; position: relative; z-index: 2; } ' +
    '.agy-spotlight-panel-grid > .agy-spotlight-panel-item[aria-hidden="true"] { display: none; opacity: 0; visibility: hidden; pointer-events: none; } ' +
    ".agy-spotlight-tile { width: clamp(46px, 11.5cqw, 58px); height: clamp(46px, 11.5cqw, 58px); border: 0; padding: 0; background: transparent; } " +
    ".agy-spotlight-tile:focus-visible .agy-spotlight-progress-ring { animation: none; stroke-dashoffset: 0; } " +
    "@container agy-spotlight (min-width: 580px) { " +
    ".agy-spotlight-card { flex-direction: row; height: 248px; } " +
    ".agy-spotlight-stage { width: auto; height: 100%; flex: 1 1 0%; } " +
    ".agy-spotlight-panel { width: clamp(268px, 42.1cqw, 350px); padding: 0 clamp(20px, 3.85cqw, 32px); } " +
    ".agy-spotlight-tile { width: clamp(50px, 7.7cqw, 64px); height: clamp(50px, 7.7cqw, 64px); } " +
    "} " +
    ".csg-mkt-card { background: color(srgb 0.0784314 0.0784314 0.0941176 / 0.66); border: 1px solid var(--border, rgba(255,255,255,0.06)); border-radius: 12px; padding: 16px 18px; } " +
    ".csg-mkt-card:hover { background: color(srgb 0.101961 0.101961 0.121569 / 0.78); } " +
    ".csg-mkt-card-desc { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 12px; font-weight: 350; line-height: 18px; } " +
    '.agy-spotlight-host [data-testid="marketplace-filter-menu"][hidden], .agy-spotlight-host [data-testid="marketplace-filter-menu"].hidden, [data-testid="marketplace-filter-menu"][hidden], [data-testid="marketplace-filter-menu"].hidden { display: none; } ' +
    "@media (prefers-reduced-motion: reduce) { .agy-spotlight-host .agy-spotlight-sway-shell, .agy-spotlight-host .agy-spotlight-ring-svg, .agy-spotlight-host .agy-spotlight-progress-ring { animation: none; } .agy-spotlight-host .agy-spotlight-progress-ring { stroke-dashoffset: 0; } } " +
    "</style>";

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderProgressRingSvg() {
    return (
      '<svg aria-hidden="true" class="agy-spotlight-ring-svg pointer-events-none overflow-visible" style="position:absolute;inset:0px;width:100%;height:100%;opacity:1;">' +
      '<rect x="0" y="0" width="100%" height="100%" rx="18" ry="18" fill="none" stroke-width="2.5" style="stroke:var(--primary);stroke-opacity:0.24;"></rect>' +
      '<rect x="0" y="0" width="100%" height="100%" rx="18" ry="18" fill="none" stroke-width="2.5" stroke-linecap="round" pathLength="100" stroke-dasharray="100" class="agy-spotlight-progress-ring agy-spotlight-progress-running" style="stroke:var(--primary);"></rect>' +
      "</svg>"
    );
  }

  function normalizeFeaturedMembers(featuredList, installedSet) {
    if (Array.isArray(featuredList) && featuredList.length >= 2) {
      return featuredList.slice(0, 6).map(function (item, idx) {
        const base = FEATURED_MEMBERS[idx % FEATURED_MEMBERS.length];
        const name = item.headline || item.name || item.title || base.name;
        const slug = String(item.id || name)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-");
        return {
          id: slug,
          name: name,
          eyebrow: item.eyebrow || "Featured",
          description: item.description || item.desc || base.description,
          icon:
            item.icon && typeof item.icon === "string" && item.icon.startsWith("/")
              ? item.icon
              : base.icon,
          fallbackGlyph: base.fallbackGlyph,
          left: base.left,
          top: base.top,
          rotate: base.rotate,
          swayDur: base.swayDur,
          swayDelay: base.swayDelay,
          installed: Boolean(
            item.installed || (installedSet && installedSet.has(slug))
          ),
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
        name: (override && (override.headline || override.name || override.title)) || m.name,
        eyebrow: (override && override.eyebrow) || m.eyebrow,
        description: (override && (override.description || override.desc)) || m.description,
        installed: Boolean(installedSet && installedSet.has(m.id)),
      });
    });
  }

  /**
   * Renders the verbatim Antigravity 2.43.1 Featured Spotlight Carousel.
   */
  function renderPluginsFeaturedCarousel(opts) {
    const o = opts || {};
    const members = normalizeFeaturedMembers(o.featured, o.installedSet);
    const activeIdx = Math.max(
      0,
      Math.min(members.length - 1, Number(o.activeIndex) || 0)
    );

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
            esc(m.icon) +
            '" alt="" class="w-full h-full rounded-[inherit] object-contain" style="width:100%;height:100%;display:block;object-fit:contain;" decoding="sync" loading="eager" referrerpolicy="no-referrer" />'
          : '<span class="text-base font-semibold text-foreground">' +
            esc(m.fallbackGlyph) +
            "</span>";
        return (
          '<button type="button" role="tab" data-testid="featured-carousel-member-tile" data-member-index="' +
          idx +
          '" data-member-id="' +
          esc(m.id) +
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
          '<div role="tabpanel" data-member-panel="' +
          idx +
          '" aria-hidden="' +
          (active ? "false" : "true") +
          '" class="agy-spotlight-panel-item col-start-1 row-start-1 min-w-0 flex flex-col">' +
          '<span ' +
          (active ? 'data-testid="featured-carousel-eyebrow" ' : "") +
          'class="text-sm font-medium text-muted-foreground truncate">' +
          esc(m.eyebrow) +
          "</span>" +
          '<h3 ' +
          (active ? 'data-testid="featured-carousel-headline" ' : "") +
          'class="mt-1 text-2xl leading-tight font-semibold tracking-tight text-foreground m-0 truncate" style="font-size:20px;font-weight:550;line-height:25px;">' +
          esc(m.name) +
          "</h3>" +
          '<p ' +
          (active ? 'data-testid="featured-carousel-description" ' : "") +
          'class="mt-2.5 text-sm leading-relaxed text-muted-foreground m-0 line-clamp-3" style="font-size:12px;font-weight:350;line-height:19.5px;" title="' +
          esc(m.description) +
          '">' +
          esc(m.description) +
          "</p>" +
          '<div ' +
          (active ? 'data-testid="featured-carousel-actions" ' : "") +
          'class="mt-4 flex items-center gap-2">' +
          '<span ' +
          (active ? 'data-testid="featured-carousel-primary-action" ' : "") +
          'class="inline-flex items-center min-h-7">' +
          '<button type="button" class="' +
          addCls +
          '" data-mkt-action="featured-add" data-plugin-id="' +
          esc(m.id) +
          '" data-plugin-name="' +
          esc(m.name) +
          '" aria-label="Add ' +
          esc(m.name) +
          '" tabindex="' +
          (active ? "0" : "-1") +
          '">' +
          (m.installed
            ? ""
            : '<span class="shrink-0 flex items-center">' + PLUS_SVG_16 + "</span>") +
          addLabel +
          "</button></span>" +
          '<a href="#plugins/' +
          esc(m.id) +
          '" data-mkt-action="featured-details" data-plugin-id="' +
          esc(m.id) +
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
      SPOTLIGHT_STYLE_BLOCK +
      '<div class="agy-spotlight-card relative border border-border bg-card overflow-hidden">' +
      '<div role="tablist" aria-label="Plugins in Featured" data-testid="featured-carousel-stage" class="agy-spotlight-stage">' +
      '<div aria-hidden="true" class="absolute inset-0 -z-10" style="background:radial-gradient(60% 75% at 15% 40%, rgba(91, 140, 255, 0.5), rgba(91, 140, 255, 0) 70%), radial-gradient(55% 65% at 90% 90%, rgba(47, 75, 230, 0.5), rgba(47, 75, 230, 0) 70%), rgb(17, 22, 40);"></div>' +
      tilesHtml +
      "</div>" +
      '<div class="agy-spotlight-panel"><div class="agy-spotlight-panel-grid grid">' +
      panelsHtml +
      "</div></div></div></section>"
    );
  }

  function renderPluginsHeader(opts) {
    const o = opts || {};
    const activeTab = o.activeTab === "installed" ? "installed" : "browse";
    const query = String(o.query || "");
    const filterOpen = Boolean(o.filterOpen);
    const activeFilter = String(o.filterCategory || "all");
    const browseCls =
      activeTab === "browse"
        ? "agy-pill inline-flex items-center justify-center h-full px-2.5 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary bg-secondary text-foreground active"
        : "agy-pill inline-flex items-center justify-center h-full px-2.5 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary text-secondary-foreground hover:text-foreground";
    const installedCls =
      activeTab === "installed"
        ? "agy-pill inline-flex items-center justify-center h-full px-2.5 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary bg-secondary text-foreground active"
        : "agy-pill inline-flex items-center justify-center h-full px-2.5 rounded-full shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary text-secondary-foreground hover:text-foreground";

    const filterItems = [
      { id: "all", label: "All categories" },
      { id: "google-workspace", label: "Google Workspace" },
      { id: "build-with-google", label: "Build with Google" },
      { id: "developer-tools", label: "Developer Tools" },
      { id: "cloud-hosting-deployment", label: "Cloud Hosting & Deployment" },
      { id: "business", label: "Business" },
    ];

    const filterMenuHtml =
      '<div data-testid="marketplace-filter-menu" role="menu" data-open="' +
      (filterOpen ? "true" : "false") +
      '"' +
      (filterOpen ? "" : " hidden") +
      ' style="display:' +
      (filterOpen ? "flex" : "none") +
      ';flex-direction:column;position:absolute;right:0;top:calc(100% + 6px);z-index:30;" class="' +
      (filterOpen ? "" : "hidden ") +
      'absolute right-0 top-10 z-30 min-w-[210px] rounded-xl border border-border bg-card p-1.5 shadow-xl">' +
      filterItems
        .map(function (fi) {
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
        })
        .join("") +
      "</div>";

    return (
      '<div class="sticky top-0 z-20 bg-background">' +
      '<div class="w-full max-w-4xl mx-auto px-4 sm:px-8 pt-8 pb-4 flex flex-col gap-4">' +
      '<div class="flex flex-wrap items-center justify-between gap-2 sm:gap-4">' +
      '<h1 class="text-xl font-medium text-foreground select-none sm:px-3 m-0" style="font-size:18px;font-weight:450;line-height:28px;">Plugins</h1>' +
      '<div class="flex items-center gap-2.5">' +
      '<nav aria-label="Plugins views" class="agy-pill inline-flex items-center h-8 rounded-full border border-border bg-secondary/20 p-0.5 gap-0.5 select-none" style="border-radius:9999px;" data-testid="plugins-tabs">' +
      '<a ' +
      (activeTab === "browse" ? 'aria-current="page" data-status="active" ' : "") +
      'data-testid="plugins-tab-browse" data-mkt-action="switch-tab" data-tab="browse" href="/plugins" class="' +
      browseCls +
      '" style="border-radius:9999px;font-size:14px;font-weight:350;line-height:20px;">Marketplace</a>' +
      '<a ' +
      (activeTab === "installed" ? 'aria-current="page" data-status="active" ' : "") +
      'data-testid="plugins-tab-installed" data-mkt-action="switch-tab" data-tab="installed" href="/plugins/installed" class="' +
      installedCls +
      '" style="border-radius:9999px;font-size:14px;font-weight:350;line-height:20px;">Installed</a>' +
      "</nav></div></div>" +
      '<div class="relative flex items-center gap-2">' +
      '<div class="min-w-0 flex-1"><div class="flex items-center">' +
      '<div class="agy-field focus-within-ring relative flex items-center h-8 grow rounded-lg bg-muted border border-border transition-colors" style="background-color:rgba(255,255,255,0.043);border:1px solid rgba(255,255,255,0.14);border-radius:8px;">' +
      SEARCH_SVG_16 +
      '<input type="text" placeholder="Search plugins..." data-testid="customizations-search" class="w-full h-full !pl-7 pr-3 placeholder:text-placeholder bg-transparent outline-none no-focus-ring text-foreground select-text" style="height:30px;font-size:14px;font-weight:350;" value="' +
      esc(query) +
      '" />' +
      "</div></div></div>" +
      '<button type="button" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer bg-muted border border-border text-secondary-foreground hover:text-foreground agy-pill h-8 w-8 shrink-0 flex items-center justify-center rounded-full" style="border-radius:9999px;width:32px;height:32px;background-color:rgba(255,255,255,0.043);" aria-label="Filter plugins" aria-haspopup="menu" aria-expanded="' +
      (filterOpen ? "true" : "false") +
      '" data-testid="marketplace-filter-button" data-mkt-action="toggle-filter">' +
      FILTER_SVG_16 +
      "</button>" +
      filterMenuHtml +
      "</div></div></div>"
    );
  }

  function renderPluginCard(p) {
    const slug = String(p.id || p.slug || p.name || "plugin")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
    const name = String(p.name || slug);
    const desc = String(p.desc || p.description || "Integrate and automate workflows.");
    const installed = Boolean(p.installed);
    const iconSrc =
      p.icon && typeof p.icon === "string" && p.icon.startsWith("/") ? p.icon : "";
    const iconHtml = iconSrc
      ? '<img src="' +
        esc(iconSrc) +
        '" alt="" class="w-full h-full rounded-[inherit] object-contain" style="width:48px;height:48px;display:block;object-fit:contain;" width="48" height="48" decoding="sync" loading="eager" referrerpolicy="no-referrer" />'
      : FALLBACK_ICON_SVG;

    return (
      '<div class="agy-card csg-mkt-card relative isolate rounded-xl transition-colors" data-testid="customization-card" data-card-name="' +
      esc(name) +
      '" data-plugin-id="' +
      esc(slug) +
      '">' +
      '<div class="flex items-center gap-3 min-h-[72px]">' +
      '<div class="flex items-center justify-center flex-shrink-0 overflow-hidden w-12 h-12 rounded-xl" style="width:48px;height:48px;">' +
      iconHtml +
      "</div>" +
      '<div class="flex-1 min-w-0 flex flex-col gap-0.5 pr-2">' +
      '<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">' +
      '<div title="' +
      esc(name) +
      '" class="font-medium text-foreground truncate min-w-0 max-w-full">' +
      '<a href="#plugins/' +
      esc(slug) +
      '" data-mkt-action="open-detail" data-plugin-id="' +
      esc(slug) +
      '" data-plugin-name="' +
      esc(name) +
      '" class="rounded-sm after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary text-left text-foreground no-underline">' +
      esc(name) +
      "</a></div></div>" +
      '<div class="csg-mkt-card-desc text-muted-foreground" title="' +
      esc(desc) +
      '">' +
      esc(desc) +
      "</div></div>" +
      '<div class="relative z-10 flex-shrink-0 flex items-center">' +
      '<button type="button" class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-6 w-6 shrink-0 rounded-md disabled:opacity-100" data-mkt-action="' +
      (installed ? "card-more" : "card-install") +
      '" data-plugin-id="' +
      esc(slug) +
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
      "Google does not control the availability or functionality of third party developer tools. Your data from third party developer tools connected to your Antigravity instance may be shared with Google. Google will protect any such data in accordance with the Google Privacy Policy, found here: " +
      '<span class="inline"><a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer" class="text-link hover:underline">https://policies.google.com/privacy</a></span></p></footer>'
    );
  }

  /**
   * Binds all interactive behaviors on a rendered Plugins Marketplace container:
   * - Featured spotlight tile selection + 4000ms auto-advance (paused on hover/focus)
   * - Featured +Add & Details buttons
   * - Card + (install), ... (more actions), and title/card click (details)
   * - Filter button & filter popover menu (closes on Escape or outside click)
   * - Marketplace / Installed tabs & search input
   */
  function bindPluginsMarketplaceEvents(host, callbacks) {
    if (!host) return function () {};
    const cb = callbacks || {};
    let autoTimer = null;
    let hovered = false;

    function getSpotlight() {
      return host.querySelector('[data-testid="featured-carousel"]');
    }

    function selectFeaturedIndex(nextIdx) {
      const spot = getSpotlight();
      if (!spot) return;
      const tiles = Array.from(
        spot.querySelectorAll('[data-testid="featured-carousel-member-tile"]')
      );
      const panels = Array.from(spot.querySelectorAll("[data-member-panel]"));
      if (!tiles.length) return;
      const idx = ((nextIdx % tiles.length) + tiles.length) % tiles.length;
      spot.setAttribute("data-active-index", String(idx));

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
          if (active) {
            shell.insertAdjacentHTML("beforeend", renderProgressRingSvg());
          }
        }
      });

      panels.forEach(function (panel, i) {
        const active = i === idx;
        panel.setAttribute("aria-hidden", active ? "false" : "true");
        panel.querySelectorAll("button, a").forEach(function (ctrl) {
          ctrl.setAttribute("tabindex", active ? "0" : "-1");
        });
      });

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

    function onClick(ev) {
      const tile = ev.target.closest('[data-testid="featured-carousel-member-tile"]');
      if (tile && host.contains(tile)) {
        const idx = Number(tile.getAttribute("data-member-index")) || 0;
        selectFeaturedIndex(idx);
        scheduleNext();
        return;
      }

      const actEl = ev.target.closest("[data-mkt-action]");
      if (actEl && host.contains(actEl)) {
        const act = actEl.getAttribute("data-mkt-action");
        const pluginId = actEl.getAttribute("data-plugin-id") || "";
        const pluginName = actEl.getAttribute("data-plugin-name") || pluginId;

        if (act === "switch-tab") {
          ev.preventDefault();
          const nextTab = actEl.getAttribute("data-tab") || "browse";
          dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.tabSwitch, J2W_EV_CLICK, {
            tab: nextTab,
          });
          if (typeof cb.onTabChange === "function") {
            cb.onTabChange(nextTab);
          }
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
          const menu = host.querySelector('[data-testid="marketplace-filter-menu"]');
          const btn = host.querySelector('[data-testid="marketplace-filter-button"]');
          if (menu) {
            menu.classList.add("hidden");
            menu.setAttribute("hidden", "");
            menu.hidden = true;
            menu.setAttribute("data-open", "false");
            menu.style.display = "none";
          }
          if (btn) btn.setAttribute("aria-expanded", "false");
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
          if (typeof cb.onInstall === "function") {
            cb.onInstall(pluginId, pluginName, actEl);
          }
          return;
        }
        if (act === "featured-details" || act === "open-detail") {
          ev.preventDefault();
          if (typeof cb.onOpenDetail === "function") {
            cb.onOpenDetail(pluginId, pluginName);
          }
          return;
        }
        if (act === "card-more") {
          ev.preventDefault();
          ev.stopPropagation();
          if (typeof cb.onCardMore === "function") {
            cb.onCardMore(pluginId, pluginName, actEl);
          }
          return;
        }
        if (act === "plugin-toggle") {
          ev.preventDefault();
          ev.stopPropagation();
          dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.toggle, J2W_EV_CLICK, {
            action: "toggle",
            pluginId: pluginId,
          });
          if (typeof cb.onToggle === "function") {
            cb.onToggle(pluginId, pluginName, actEl);
          }
          return;
        }
        if (act === "plugin-uninstall") {
          ev.preventDefault();
          ev.stopPropagation();
          dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.toggle, J2W_EV_CLICK, {
            action: "uninstall",
            pluginId: pluginId,
          });
          if (typeof cb.onUninstall === "function") {
            cb.onUninstall(pluginId, pluginName, actEl);
          }
          return;
        }
        if (act === "detail-back") {
          ev.preventDefault();
          if (typeof cb.onDetailBack === "function") {
            cb.onDetailBack();
          }
          return;
        }
      }

      const openMenu = host.querySelector('[data-testid="marketplace-filter-menu"]:not(.hidden)');
      if (openMenu && !openMenu.contains(ev.target)) {
        openMenu.classList.add("hidden");
        openMenu.hidden = true;
        openMenu.style.display = "none";
        const btn = host.querySelector('[data-testid="marketplace-filter-button"]');
        if (btn) btn.setAttribute("aria-expanded", "false");
        if (typeof cb.onFilterToggle === "function") cb.onFilterToggle(false);
      }
      if (typeof cb.onOutsideClick === "function") {
        cb.onOutsideClick(ev.target);
      }
    }

    function onInput(ev) {
      const target = ev.target;
      if (
        target &&
        target.getAttribute &&
        target.getAttribute("data-testid") === "customizations-search"
      ) {
        const qVal = String(target.value || "");
        dispatchPluginsJs2Wasm(J2W_PLUGINS_NODE.searchFilter, J2W_EV_INPUT, {
          action: "search",
          queryLength: qVal.length,
        });
        if (typeof cb.onSearchInput === "function") {
          cb.onSearchInput(
            qVal,
            typeof target.selectionStart === "number" ? target.selectionStart : null
          );
        }
      }
    }

    function onKeyDown(ev) {
      if (ev.key === "Escape") {
        const menu = host.querySelector('[data-testid="marketplace-filter-menu"]');
        const btn = host.querySelector('[data-testid="marketplace-filter-button"]');
        if (menu && !menu.classList.contains("hidden")) {
          menu.classList.add("hidden");
          menu.hidden = true;
          menu.style.display = "none";
          if (btn) {
            btn.setAttribute("aria-expanded", "false");
            btn.focus();
          }
          if (typeof cb.onFilterToggle === "function") cb.onFilterToggle(false);
        }
        if (typeof cb.onEscape === "function") {
          cb.onEscape();
        }
      }
    }

    function onDocumentClick(ev) {
      if (host.contains(ev.target)) return;
      const openMenu = host.querySelector('[data-testid="marketplace-filter-menu"]:not(.hidden)');
      if (openMenu) {
        openMenu.classList.add("hidden");
        openMenu.hidden = true;
        openMenu.style.display = "none";
        const btn = host.querySelector('[data-testid="marketplace-filter-button"]');
        if (btn) btn.setAttribute("aria-expanded", "false");
        if (typeof cb.onFilterToggle === "function") cb.onFilterToggle(false);
      }
      if (typeof cb.onOutsideClick === "function") {
        cb.onOutsideClick(ev.target);
      }
    }

    function onMouseEnter() {
      hovered = true;
    }
    function onMouseLeave() {
      hovered = false;
    }

    host.addEventListener("click", onClick);
    host.addEventListener("input", onInput);
    document.addEventListener("click", onDocumentClick);
    document.addEventListener("keydown", onKeyDown);
    const spot = getSpotlight();
    if (spot) {
      spot.addEventListener("mouseenter", onMouseEnter);
      spot.addEventListener("mouseleave", onMouseLeave);
      scheduleNext();
    }

    return function destroy() {
      if (autoTimer) clearTimeout(autoTimer);
      host.removeEventListener("click", onClick);
      host.removeEventListener("input", onInput);
      document.removeEventListener("click", onDocumentClick);
      document.removeEventListener("keydown", onKeyDown);
      if (spot) {
        spot.removeEventListener("mouseenter", onMouseEnter);
        spot.removeEventListener("mouseleave", onMouseLeave);
      }
    };
  }

  function normalizeSlug(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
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
            {
              id: "google-docs",
              name: "Google Docs",
              description: "Read, draft, and edit docs.",
              icon: "/assets/plugins/google-docs-1776a343a2.svg",
            },
            {
              id: "google-sheets",
              name: "Google Sheets",
              description: "Read, write, and format spreadsheets.",
              icon: "/assets/plugins/google-sheets-b8bb9ebe4a.svg",
            },
            {
              id: "google-slides",
              name: "Google Slides",
              description: "Read, edit, and export presentations.",
              icon: "/assets/plugins/google-slides-70dda24bb9.svg",
            },
            {
              id: "google-drive",
              name: "Google Drive",
              description: "Search, upload, download, and share files.",
              icon: "/assets/plugins/google-drive-54781dd911.svg",
            },
            {
              id: "google-calendar",
              name: "Google Calendar",
              description: "Check availability, schedule events, and RSVP.",
              icon: "/assets/plugins/google-calendar-ed077fc37f.svg",
            },
            {
              id: "gmail",
              name: "Gmail",
              description: "Search, read, draft, and send emails in Gmail.",
              icon: "/assets/plugins/gmail-6d1c562e58.svg",
            },
          ],
        },
        {
          id: "build-with-google",
          title: "Build with Google",
          cards: [
            {
              id: "gemini-api",
              name: "Gemini API",
              description:
                "Build applications and shell workflows with the Gemini Interactions API, Decisions API, Live API, Embeddings and File Search RAG, Genie 4 interactive worlds, and Gemini API CLI.",
              icon: "/assets/plugins/gemini-api-b3be9f0dee.png",
            },
            {
              id: "chrome-devtools",
              name: "Chrome DevTools",
              description:
                "Reliable automation, in-depth debugging, and performance analysis in Chrome using Chrome DevTools and Puppeteer",
              icon: "/assets/plugins/chrome-devtools-436fb1eb56.svg",
            },
            {
              id: "android-cli",
              name: "Android CLI",
              description: "Core tools and knowledge required to develop for Android.",
              icon: "/assets/plugins/android-cli-18f80fdfd1.png",
            },
            {
              id: "firebase",
              name: "Firebase",
              description:
                "Prototype, build & run modern apps that users love with Firebase's backend, AI, and operational infrastructure.",
              icon: "/assets/plugins/firebase-4e2c1dfed0.svg",
            },
            {
              id: "google-antigravity-sdk",
              name: "Google Antigravity SDK",
              description: "Using the Google Antigravity Python SDK to build AI agents",
              icon: "/assets/plugins/google-antigravity-sdk-4a83ae6b02.png",
            },
            {
              id: "google-developer-knowledge",
              name: "Google Developer Knowledge",
              description:
                "Search and retrieve official documentation across Google Cloud, Gemini, Android, Firebase, Flutter, and Web.",
              icon: "/assets/plugins/google-developer-knowledge-d5c2169284.svg",
            },
          ],
        },
      ],
    };
  }

  /**
   * Mounts the live Plugins Marketplace & Installed manager into `container`.
   * Fetches installed plugins from `${apiBase}/api/plugins` (credentials: "include")
   * and wires Install, Toggle, Uninstall, and Details to `/api/plugins/{install,toggle,uninstall}`.
   */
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

    if (
      container._csgMktController &&
      typeof container._csgMktController.destroy === "function"
    ) {
      container._csgMktController.destroy();
    }

    const state = {
      apiBase: String(
        typeof o.apiBase === "string"
          ? o.apiBase
          : globalScope && typeof globalScope.CSG_ORCH_API_BASE === "string"
            ? globalScope.CSG_ORCH_API_BASE
            : ""
      ).replace(/\/+$/, ""),
      activeTab: o.activeTab === "installed" ? "installed" : "browse",
      query: String(o.query || ""),
      filterCategory: String(o.filterCategory || "all"),
      filterOpen: false,
      activeFeaturedIdx: 0,
      selectedPluginId: null,
      openCardMenuId: null,
      catalog:
        o.catalog && Array.isArray(o.catalog.sections)
          ? o.catalog
          : cachedCatalog || buildFallbackCatalog(),
      installedMap: new Map(),
      installedLoaded: false,
      busyIds: new Set(),
      notice: "",
      destroyed: false,
    };

    let unbindEvents = null;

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

    function findCatalogItem(pluginId) {
      const target = normalizeSlug(pluginId);
      const sections = (state.catalog && state.catalog.sections) || [];
      for (let i = 0; i < sections.length; i++) {
        const cards = sections[i].cards || [];
        for (let j = 0; j < cards.length; j++) {
          const cid = normalizeSlug(cards[j].id || cards[j].name);
          if (cid === target) {
            return {
              id: cards[j].id || cid,
              name: cards[j].name || cid,
              description: cards[j].description || cards[j].desc || "",
              icon: cards[j].icon || "",
              sectionTitle: sections[i].title || "",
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
          };
        }
      }
      const inst = state.installedMap.get(pluginId) || state.installedMap.get(target);
      if (inst) {
        return {
          id: inst.id || target,
          name: inst.displayName || inst.name || target,
          description: inst.description || "",
          icon: inst.logo && String(inst.logo).startsWith("/") ? inst.logo : "",
          sectionTitle: inst.builtin ? "Built-in" : "Installed",
        };
      }
      return null;
    }

    function renderCardActionMenu(pluginId, pluginName, entry) {
      const enabled = entry ? entry.enabled !== false : true;
      return (
        '<div role="menu" data-mkt-role="card-menu" class="absolute right-0 top-8 z-30 min-w-[168px] rounded-xl border border-border bg-card p-1.5 shadow-xl flex flex-col gap-0.5">' +
        '<button type="button" role="menuitem" data-mkt-action="open-detail" data-plugin-id="' +
        esc(pluginId) +
        '" data-plugin-name="' +
        esc(pluginName) +
        '" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer transition-colors">Details</button>' +
        '<button type="button" role="menuitem" data-mkt-action="plugin-toggle" data-plugin-id="' +
        esc(pluginId) +
        '" data-plugin-name="' +
        esc(pluginName) +
        '" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-secondary-foreground hover:bg-secondary/60 hover:text-foreground cursor-pointer transition-colors">' +
        (enabled ? "Disable" : "Enable") +
        "</button>" +
        '<button type="button" role="menuitem" data-mkt-action="plugin-uninstall" data-plugin-id="' +
        esc(pluginId) +
        '" data-plugin-name="' +
        esc(pluginName) +
        '" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm border-none bg-transparent text-destructive hover:bg-secondary/60 cursor-pointer transition-colors">Uninstall</button>' +
        "</div>"
      );
    }

    function renderDetailView(pluginId) {
      const info = findCatalogItem(pluginId) || {
        id: pluginId,
        name: pluginId,
        description: "Antigravity plugin integration.",
        icon: "",
        sectionTitle: "Plugins",
      };
      const slug = normalizeSlug(info.id);
      const inst = state.installedMap.get(info.id) || state.installedMap.get(slug) || null;
      const isInstalled = Boolean(inst && inst.installed !== false);
      const isEnabled = Boolean(inst && inst.enabled !== false);
      const isBusy = state.busyIds.has(info.id) || state.busyIds.has(slug);
      const iconHtml =
        info.icon && info.icon.startsWith("/")
          ? '<img src="' +
            esc(info.icon) +
            '" alt="" class="w-full h-full rounded-[inherit] object-contain" decoding="async" referrerpolicy="no-referrer" />'
          : FALLBACK_ICON_SVG;

      const actionsHtml = isInstalled
        ? '<button type="button" data-mkt-action="plugin-toggle" data-plugin-id="' +
          esc(info.id) +
          '" data-plugin-name="' +
          esc(info.name) +
          '" ' +
          (isBusy ? "disabled " : "") +
          'class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-foreground hover:opacity-90 border-none h-8 text-base rounded-lg px-3">' +
          (isEnabled ? "Disable" : "Enable") +
          "</button>" +
          '<button type="button" data-mkt-action="plugin-uninstall" data-plugin-id="' +
          esc(info.id) +
          '" data-plugin-name="' +
          esc(info.name) +
          '" ' +
          (isBusy ? "disabled " : "") +
          'class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg px-3">Uninstall</button>'
        : '<button type="button" data-mkt-action="card-install" data-plugin-id="' +
          esc(info.id) +
          '" data-plugin-name="' +
          esc(info.name) +
          '" ' +
          (isBusy ? "disabled " : "") +
          'class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-8 text-base rounded-lg gap-1.5 pl-2.5 pr-3.5"><span class="shrink-0 flex items-center">' +
          PLUS_SVG_16 +
          "</span>Install</button>";

      return (
        '<div class="flex flex-col gap-5">' +
        '<div><button type="button" data-mkt-action="detail-back" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-sm rounded-md px-2.5">&larr; Back to ' +
        (state.activeTab === "installed" ? "Installed" : "Marketplace") +
        "</button></div>" +
        '<div class="agy-card csg-mkt-card rounded-2xl p-6 flex flex-col gap-4">' +
        '<div class="flex flex-wrap items-start justify-between gap-4">' +
        '<div class="flex items-center gap-4 min-w-0">' +
        '<div class="flex items-center justify-center flex-shrink-0 overflow-hidden w-14 h-14 rounded-2xl bg-card border border-border">' +
        iconHtml +
        "</div>" +
        '<div class="min-w-0 flex flex-col gap-1">' +
        '<h2 class="m-0 text-xl font-medium text-foreground truncate">' +
        esc(info.name) +
        "</h2>" +
        '<div class="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">' +
        "<span>" +
        esc(info.sectionTitle || "Marketplace") +
        "</span>" +
        (inst && inst.version ? "<span>v" + esc(inst.version) + "</span>" : "") +
        "<span>" +
        (isInstalled ? (isEnabled ? "Installed - Enabled" : "Installed - Disabled") : "Available") +
        "</span></div></div></div>" +
        '<div class="flex items-center gap-2">' +
        actionsHtml +
        "</div></div>" +
        '<p class="m-0 text-sm text-muted-foreground leading-relaxed">' +
        esc(info.description || "Integrate and automate workflows with Antigravity.") +
        "</p></div></div>"
      );
    }

    function renderInstalledView() {
      const q = state.query.trim().toLowerCase();
      const rows = [];
      state.installedMap.forEach(function (entry) {
        if (!entry || entry.installed === false) return;
        const name = String(entry.displayName || entry.name || entry.id || "");
        const desc = String(entry.description || "");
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
            : "Install plugins from the Marketplace to connect tools and MCP servers.") +
          "</p>" +
          '<button type="button" data-mkt-action="switch-tab" data-tab="browse" class="mt-2 agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer bg-secondary text-foreground border-none h-7 text-sm rounded-md px-3">Browse Marketplace</button>' +
          "</div>"
        );
      }

      const cardsHtml = rows
        .map(function (entry) {
          const pid = String(entry.id || normalizeSlug(entry.name));
          const name = String(entry.displayName || entry.name || pid);
          const desc = String(entry.description || "Installed Antigravity plugin.");
          const enabled = entry.enabled !== false;
          const busy = state.busyIds.has(pid);
          const catInfo = findCatalogItem(pid);
          const iconSrc =
            entry.logo && String(entry.logo).startsWith("/")
              ? entry.logo
              : catInfo && catInfo.icon
                ? catInfo.icon
                : "";
          const iconHtml = iconSrc
            ? '<img src="' +
              esc(iconSrc) +
              '" alt="" class="w-full h-full rounded-[inherit] object-contain" decoding="async" referrerpolicy="no-referrer" />'
            : FALLBACK_ICON_SVG;

          return (
            '<div class="agy-card csg-mkt-card relative isolate rounded-xl transition-colors" data-testid="customization-card" data-card-name="' +
            esc(name) +
            '" data-plugin-id="' +
            esc(pid) +
            '">' +
            '<div class="flex items-center gap-3 min-h-[72px]">' +
            '<div class="flex items-center justify-center flex-shrink-0 overflow-hidden w-12 h-12 rounded-xl">' +
            iconHtml +
            "</div>" +
            '<div class="flex-1 min-w-0 flex flex-col gap-0.5 pr-2">' +
            '<div class="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">' +
            '<a href="#plugins/' +
            esc(pid) +
            '" data-mkt-action="open-detail" data-plugin-id="' +
            esc(pid) +
            '" data-plugin-name="' +
            esc(name) +
            '" class="font-medium text-foreground truncate no-underline hover:underline">' +
            esc(name) +
            "</a>" +
            '<span class="text-xs text-muted-foreground">' +
            (enabled ? "Enabled" : "Disabled") +
            (entry.version ? " - v" + esc(entry.version) : "") +
            "</span></div>" +
            '<div class="csg-mkt-card-desc text-muted-foreground" title="' +
            esc(desc) +
            '">' +
            esc(desc) +
            "</div></div>" +
            '<div class="relative z-10 flex-shrink-0 flex items-center gap-1.5">' +
            '<button type="button" ' +
            (busy ? "disabled " : "") +
            'data-mkt-action="plugin-toggle" data-plugin-id="' +
            esc(pid) +
            '" data-plugin-name="' +
            esc(name) +
            '" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 ' +
            (enabled
              ? "bg-secondary text-foreground hover:opacity-90"
              : "bg-primary text-primary-foreground hover:opacity-90") +
            ' border-none h-7 text-xs rounded-md px-2.5">' +
            (enabled ? "Disable" : "Enable") +
            "</button>" +
            '<button type="button" ' +
            (busy ? "disabled " : "") +
            'data-mkt-action="plugin-uninstall" data-plugin-id="' +
            esc(pid) +
            '" data-plugin-name="' +
            esc(name) +
            '" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary border-none h-7 text-xs rounded-md px-2">Uninstall</button>' +
            "</div></div></div>"
          );
        })
        .join("");

      return (
        '<section aria-label="Installed plugins" class="flex flex-col gap-3">' +
        '<div class="px-3 flex items-center justify-between">' +
        '<h2 class="m-0 text-base font-medium text-foreground">Installed (' +
        rows.length +
        ")</h2></div>" +
        '<div class="grid grid-cols-1 gap-3">' +
        cardsHtml +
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
          })
        );
      }

      const sections = (state.catalog && state.catalog.sections) || [];
      let totalCards = 0;

      sections.forEach(function (sec) {
        const secId = normalizeSlug(sec.id || sec.title);
        if (catFilter !== "all" && secId !== catFilter) return;
        const cards = (sec.cards || []).filter(function (c) {
          if (!q) return true;
          const n = String(c.name || "").toLowerCase();
          const d = String(c.description || c.desc || "").toLowerCase();
          const cid = String(c.id || "").toLowerCase();
          return n.indexOf(q) !== -1 || d.indexOf(q) !== -1 || cid.indexOf(q) !== -1;
        });
        if (!cards.length) return;
        totalCards += cards.length;
        const shelfDesc = sec.description || SHELF_DESCRIPTIONS[secId] || "";
        const cardsHtml = cards
          .map(function (c) {
            const slug = normalizeSlug(c.id || c.name);
            const entry = state.installedMap.get(c.id) || state.installedMap.get(slug) || null;
            const isInstalled = Boolean(entry && entry.installed !== false);
            let cardHtml = renderPluginCard({
              id: c.id || slug,
              name: c.name,
              description: c.description || c.desc,
              icon: c.icon,
              installed: isInstalled,
            });
            if (isInstalled && state.openCardMenuId === (c.id || slug)) {
              const menuHtml = renderCardActionMenu(c.id || slug, c.name || slug, entry);
              const marker = "</button></div></div></div>";
              const idx = cardHtml.lastIndexOf(marker);
              if (idx !== -1) {
                cardHtml =
                  cardHtml.slice(0, idx) +
                  "</button>" +
                  menuHtml +
                  "</div></div></div>";
              }
            }
            return cardHtml;
          })
          .join("");

        parts.push(
          '<section aria-label="' +
            esc(sec.title || secId) +
            '" class="flex flex-col gap-3">' +
            '<div class="px-3 flex flex-col gap-0.5">' +
            '<h2 class="m-0 text-base font-medium text-foreground">' +
            esc(sec.title || secId) +
            "</h2>" +
            (shelfDesc
              ? '<p class="m-0 text-xs text-muted-foreground">' + esc(shelfDesc) + "</p>"
              : "") +
            "</div>" +
            '<div class="grid grid-cols-1 sm:grid-cols-2 gap-3">' +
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

    function render(preserveSearchCaret) {
      if (state.destroyed) return;
      if (unbindEvents) {
        unbindEvents();
        unbindEvents = null;
      }

      const noticeHtml = state.notice
        ? '<div role="status" class="px-3 py-2 rounded-lg bg-secondary/70 border border-border text-xs text-foreground">' +
          esc(state.notice) +
          "</div>"
        : "";

      const bodyHtml = state.selectedPluginId
        ? renderDetailView(state.selectedPluginId)
        : state.activeTab === "installed"
          ? renderInstalledView()
          : renderBrowseView();

      container.innerHTML =
        '<div class="flex-1 min-h-0 min-w-0 overflow-y-auto custom-scrollbar flex flex-col bg-background">' +
        renderPluginsHeader({
          activeTab: state.activeTab,
          query: state.query,
          filterOpen: state.filterOpen,
          filterCategory: state.filterCategory,
        }) +
        '<div class="w-full max-w-4xl mx-auto px-4 sm:px-8 pb-20 flex flex-col gap-6">' +
        noticeHtml +
        bodyHtml +
        "</div></div>";

      if (typeof preserveSearchCaret === "number") {
        const searchEl = container.querySelector('[data-testid="customizations-search"]');
        if (searchEl && typeof searchEl.focus === "function") {
          searchEl.focus();
          if (typeof searchEl.setSelectionRange === "function") {
            searchEl.setSelectionRange(preserveSearchCaret, preserveSearchCaret);
          }
        }
      }

      unbindEvents = bindPluginsMarketplaceEvents(container, {
        onFeaturedSelect: function (idx) {
          state.activeFeaturedIdx = idx;
        },
        onTabChange: function (tab) {
          state.activeTab = tab === "installed" ? "installed" : "browse";
          state.selectedPluginId = null;
          state.openCardMenuId = null;
          state.notice = "";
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
        onSearchInput: function (val, caret) {
          state.query = val;
          state.openCardMenuId = null;
          render(caret);
        },
        onInstall: function (pluginId, pluginName) {
          installPlugin(pluginId, pluginName);
        },
        onToggle: function (pluginId) {
          togglePlugin(pluginId);
        },
        onUninstall: function (pluginId) {
          uninstallPlugin(pluginId);
        },
        onOpenDetail: function (pluginId) {
          state.selectedPluginId = pluginId;
          state.openCardMenuId = null;
          render();
        },
        onDetailBack: function () {
          state.selectedPluginId = null;
          render();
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
          if (state.openCardMenuId) {
            state.openCardMenuId = null;
            render();
          }
        },
      });
    }

    function applyInstalledList(list) {
      const next = new Map();
      (Array.isArray(list) ? list : []).forEach(function (item) {
        if (!item || !item.id) return;
        const pid = String(item.id);
        next.set(pid, {
          id: pid,
          name: item.name || pid,
          displayName: item.displayName || item.name || pid,
          version: item.version || "",
          description: item.description || "",
          logo: item.logo || "",
          builtin: Boolean(item.builtin),
          installed: item.installed !== false,
          enabled: item.enabled !== false,
        });
      });
      state.installedMap = next;
      state.installedLoaded = true;
    }

    function fetchInstalled(skipRender) {
      if (typeof fetch !== "function") return Promise.resolve([]);
      return fetch(apiUrl("/api/plugins"), { credentials: "include" })
        .then(function (r) {
          return r && r.ok ? r.json() : null;
        })
        .then(function (data) {
          if (state.destroyed) return [];
          if (data && Array.isArray(data.plugins)) {
            applyInstalledList(data.plugins);
            if (!skipRender) render();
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
        return Promise.resolve(o.catalog);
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
            if (!skipRender) render();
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
      const info = findCatalogItem(pid) || {};
      const disp = pluginName || info.name || pid;
      const desc = info.description || "";
      const prev = state.installedMap.get(pid);

      state.busyIds.add(pid);
      state.notice = "";
      state.installedMap.set(pid, {
        id: pid,
        name: pid,
        displayName: disp,
        version: (prev && prev.version) || "1.0.0",
        description: desc,
        logo: info.icon || "",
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
          } else {
            const cur = state.installedMap.get(pid);
            if (cur) {
              cur.installed = data.installed !== false;
              cur.enabled = data.enabled !== false;
            }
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
      const pid = String(pluginId || "").trim();
      if (!pid) return Promise.resolve(null);
      const cur = state.installedMap.get(pid) || state.installedMap.get(normalizeSlug(pid));
      const key = cur ? cur.id : normalizeSlug(pid);
      const prevEnabled = cur ? cur.enabled !== false : true;
      const nextEnabled = !prevEnabled;

      state.busyIds.add(key);
      state.openCardMenuId = null;
      state.notice = "";
      if (cur) cur.enabled = nextEnabled;
      render();

      if (typeof fetch !== "function") {
        state.busyIds.delete(key);
        return Promise.resolve({ ok: true, id: key, enabled: nextEnabled });
      }

      return fetch(apiUrl("/api/plugins/toggle"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: key, enabled: nextEnabled }),
      })
        .then(function (r) {
          return r && r.ok ? r.json() : Promise.reject(new Error("toggle_failed"));
        })
        .then(function (data) {
          state.busyIds.delete(key);
          if (!data || data.ok === false) {
            if (cur) cur.enabled = prevEnabled;
            state.notice = "Could not update plugin state.";
          } else if (cur && typeof data.enabled === "boolean") {
            cur.enabled = data.enabled;
          }
          if (!state.destroyed) render();
          return data;
        })
        .catch(function () {
          state.busyIds.delete(key);
          if (cur) cur.enabled = prevEnabled;
          state.notice = "Could not update plugin state.";
          if (!state.destroyed) render();
          return null;
        });
    }

    function uninstallPlugin(pluginId) {
      const pid = String(pluginId || "").trim();
      if (!pid) return Promise.resolve(null);
      const cur = state.installedMap.get(pid) || state.installedMap.get(normalizeSlug(pid));
      const key = cur ? cur.id : normalizeSlug(pid);
      const prev = cur ? Object.assign({}, cur) : null;

      state.busyIds.add(key);
      state.openCardMenuId = null;
      state.notice = "";
      state.installedMap.delete(key);
      render();

      if (typeof fetch !== "function") {
        state.busyIds.delete(key);
        return Promise.resolve({ ok: true, id: key, installed: false, enabled: false });
      }

      return fetch(apiUrl("/api/plugins/uninstall"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: key }),
      })
        .then(function (r) {
          return r && r.ok ? r.json() : Promise.reject(new Error("uninstall_failed"));
        })
        .then(function (data) {
          state.busyIds.delete(key);
          if (!data || data.ok === false) {
            if (prev) state.installedMap.set(key, prev);
            state.notice = "Could not uninstall plugin.";
          }
          if (!state.destroyed) render();
          return data;
        })
        .catch(function () {
          state.busyIds.delete(key);
          if (prev) state.installedMap.set(key, prev);
          state.notice = "Could not uninstall plugin.";
          if (!state.destroyed) render();
          return null;
        });
    }

    const controller = {
      render: render,
      refresh: function () {
        return Promise.all([fetchCatalog(true), fetchInstalled(true)]).then(function (res) {
          if (!state.destroyed) render();
          return res;
        });
      },
      setApiBase: function (nextBase) {
        state.apiBase = String(nextBase || "").replace(/\/+$/, "");
      },
      install: installPlugin,
      toggle: togglePlugin,
      uninstall: uninstallPlugin,
      getState: function () {
        return {
          apiBase: state.apiBase,
          activeTab: state.activeTab,
          query: state.query,
          filterCategory: state.filterCategory,
          selectedPluginId: state.selectedPluginId,
          installedCount: getInstalledSet().size,
        };
      },
      destroy: function () {
        state.destroyed = true;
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
    render();
    controller.refresh();
    return controller;
  }

  const api = Object.freeze({
    SHELF_DESCRIPTIONS: SHELF_DESCRIPTIONS,
    FEATURED_MEMBERS: FEATURED_MEMBERS,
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
