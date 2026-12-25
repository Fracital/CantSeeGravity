/*
 * Standalone Overview + Subagents panel helper ported verbatim from
 * parity/dom/live_rip/chat_thread.html (Antigravity 2.43.1).
 *
 * Exposes all 14 captured data-testid anchors:
 *   toggle-overview-panel, overview-panel-host, overview-panel-host-gutter,
 *   overview-panel, overview-panel-settled-sentinel, overview-panel-customize-trigger,
 *   overview-panel-row-review, overview-panel-row-review-detail,
 *   overview-panel-row-files, overview-panel-row-terminal, overview-panel-row-plugins,
 *   subagent-node, status-loading-spinner, subagent-stop.
 *
 * Separate module to avoid line collisions with web/ui/shell/shell_hydrate.js.
 * Plain ASCII only, zero npm packages.
 */

export const OVERVIEW_TESTIDS = Object.freeze([
  "toggle-overview-panel",
  "overview-panel-host",
  "overview-panel-host-gutter",
  "overview-panel",
  "overview-panel-settled-sentinel",
  "overview-panel-customize-trigger",
  "overview-panel-row-review",
  "overview-panel-row-review-detail",
  "overview-panel-row-files",
  "overview-panel-row-terminal",
  "overview-panel-row-plugins",
  "subagent-node",
  "status-loading-spinner",
  "subagent-stop"
]);

const SVG_TOGGLE = '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="pointer-events-none outline-none"><path d="M290-290H550v-60H290v60Zm0-160H670v-60H290v60Zm0-160H670v-60H290v60ZM212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM200-760q0,0 0,3.46t0,8.85v535.38q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-747.69q0-5.39 0-8.85t0-3.46Z"></path></svg>';
const SVG_MORE = '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="outline-none"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path></svg>';
const SVG_REVIEW = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31ZM320-280q0,0 0-3.85t0-8.46V-827.69q0-4.62 0-8.46t0-3.85v180v367.69q0,4.62 0,8.46t0,3.85Z"></path></svg>';
const SVG_FILES = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540ZM240-800v180V-800v180v447.69q0,4.62 0,8.46t0,3.85t0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85Z"></path></svg>';
const SVG_TERMINAL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="shrink-0"><path fill-rule="evenodd" clip-rule="evenodd" d="M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z" fill="currentColor"></path><path d="M11.25 15.8122C11.0375 15.8122 10.8594 15.7403 10.7158 15.5965C10.5719 15.4526 10.5 15.2745 10.5 15.062C10.5 14.8493 10.5719 14.6712 10.7158 14.5277C10.8594 14.384 11.0375 14.3122 11.25 14.3122H15.25C15.4625 14.3122 15.6406 14.3841 15.7842 14.528C15.9281 14.6718 16 14.85 16 15.0625C16 15.2751 15.9281 15.4532 15.7842 15.5967C15.6406 15.7404 15.4625 15.8122 15.25 15.8122H11.25Z" fill="currentColor"></path><path d="M7.223 8.49222L8.72689 9.99995L7.22795 11.4915C7.07928 11.6401 7.00495 11.8167 7.00495 12.0212C7.00495 12.2257 7.07928 12.4023 7.22795 12.551C7.37661 12.6996 7.5517 12.774 7.7532 12.774C7.95453 12.774 8.1307 12.6996 8.2817 12.551L10.2076 10.6327C10.3883 10.4519 10.4786 10.2409 10.4786 9.99995C10.4786 9.75895 10.3883 9.54803 10.2076 9.3672L8.27675 7.43272C8.12575 7.28405 7.94959 7.20972 7.74825 7.20972C7.54675 7.20972 7.37166 7.28405 7.223 7.43272C7.07433 7.58138 7 7.75797 7 7.96247C7 8.16697 7.07433 8.34355 7.223 8.49222Z" fill="currentColor"></path></svg>';
const SVG_PLUGINS = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z"></path></svg>';
const SVG_STOP = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"></path></svg>';

const ROW_CLASS = "flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring py-1.5 min-h-[calc(1lh+0.75rem)] group relative px-2 select-none bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground focus-visible:bg-secondary focus-visible:text-foreground has-[:focus-visible]:bg-secondary has-[:focus-visible]:text-foreground cursor-pointer";

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

export function renderSubagentRowHtml(agent) {
  const id = escapeHtml(agent.id || agent.cascadeId || "subagent");
  const name = escapeHtml(agent.name || agent.title || id);
  const running = agent.state === "working" || agent.running !== false;
  const spinner = `<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-70" data-testid="status-loading-spinner" style="width: 16px; height: 16px; grid-template-columns: repeat(2, 4px); gap: 2px;">` +
    `<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out 0s infinite normal none running agentStateDot;"></span>` +
    `<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -1.05s infinite normal none running agentStateDot;"></span>` +
    `<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.35s infinite normal none running agentStateDot;"></span>` +
    `<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.7s infinite normal none running agentStateDot;"></span></span>`;
  return (
    `<div class="flex w-full items-center gap-0.5">` +
    `<div data-cascade-id="${id}" data-testid="subagent-node" class="${ROW_CLASS} agy-hover-row min-w-0 flex-1" role="button" tabindex="0">` +
    (running ? spinner : `<span class="w-2 h-2 rounded-full bg-muted-foreground shrink-0"></span>`) +
    `<span class="truncate min-w-0 flex-1">${name}</span>` +
    `<div class="can-hover:opacity-0 group-hover:opacity-100 transition-opacity flex items-center pl-4" style="background: linear-gradient(to right, transparent 0%, var(--secondary) 25%);">` +
    `<button type="button" data-testid="subagent-stop" data-subagent-id="${id}" aria-label="Stop Subagent" class="flex items-center justify-center cursor-pointer transition-colors rounded-md text-muted-foreground hover:text-foreground hover:bg-border/50 p-1">${SVG_STOP}</button>` +
    `</div></div></div>`
  );
}

export function renderOverviewPanelHtml({ open = true, reviewDetail = "", subagents = [] } = {}) {
  const list = subagents.length > 0 ? subagents : [{ id: "active-session", name: "Active session", state: "working" }];
  const subagentRows = list.map(renderSubagentRowHtml).join("");
  return (
    `<div data-testid="overview-panel-host" tabindex="-1" class="relative flex h-full w-full min-h-0 min-w-0 outline-none">` +
    `<div aria-hidden="true" class="pointer-events-none absolute left-0 top-0 h-0 w-0 overflow-hidden">` +
    `<div data-testid="overview-panel-settled-sentinel" class="agy-layout-vars invisible h-0" style="width: var(--settled-content-width);"></div></div>` +
    `<div data-testid="overview-panel-host-gutter" role="region" aria-label="Overview" class="animate-overview-panel origin-top-right flex flex-col overflow-hidden w-full h-full rounded-xl border border-border bg-card z-30 shadow-md"${open ? "" : " hidden"}>` +
    `<div data-testid="overview-panel" data-layout="single" class="flex flex-auto w-full min-h-0 flex-col">` +
    `<div class="flex shrink-0 flex-col px-1 pt-1 pb-px">` +
    `<div class="flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring bg-transparent py-1 pl-2 pr-1.5">` +
    `<span class="agy-hover-label text-sm opacity-50 font-medium select-none">Overview</span>` +
    `<span class="ml-auto flex items-center gap-1 -my-1 pointer-coarse:-my-2">` +
    `<button type="button" aria-label="Toggle Overview Panel" data-testid="toggle-overview-panel" aria-pressed="${open ? "true" : "false"}" data-overview-panel-toggle="" class="agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center h-5 w-5 shrink-0 rounded-lg group bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary" style="app-region: no-drag;"><span class="relative flex items-center justify-center" style="width: 18px; height: 18px;"><span class="absolute inset-0 flex items-center justify-center">${SVG_TOGGLE}</span></span></button>` +
    `<button type="button" aria-label="Customize Sections" data-testid="overview-panel-customize-trigger" class="group flex items-center justify-center border-none bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-ring text-muted-foreground hover:text-foreground disabled:pointer-events-none transition-colors cursor-pointer h-5 w-5 rounded-md hover:bg-secondary" tabindex="0" aria-haspopup="menu" aria-expanded="false">${SVG_MORE}</button>` +
    `</span></div></div>` +
    `<div tabindex="-1" class="flex flex-col overflow-y-auto scrollbar-none w-full outline-none flex-grow min-h-0 divide-y divide-border empty:hidden" style="scrollbar-width: none;">` +
    `<div class="flex flex-col gap-px px-1 pb-1 empty:hidden">` +
    `<button data-testid="overview-panel-row-review" data-overview-nav="Review" class="${ROW_CLASS}" type="button">${SVG_REVIEW}<span class="truncate">Review</span><span data-testid="overview-panel-row-review-detail" class="empty:hidden min-w-0 flex-1 basis-0 truncate text-muted-foreground">${escapeHtml(reviewDetail)}</span></button>` +
    `<button data-testid="overview-panel-row-files" data-overview-nav="Files" class="${ROW_CLASS}" type="button">${SVG_FILES}<span class="truncate">Files</span></button>` +
    `<button data-testid="overview-panel-row-terminal" data-overview-nav="Terminal" class="${ROW_CLASS}" type="button">${SVG_TERMINAL}<span class="truncate">Terminal</span></button>` +
    `<button data-testid="overview-panel-row-plugins" data-overview-nav="Plugins" class="${ROW_CLASS}" type="button" aria-expanded="false">${SVG_PLUGINS}<span class="truncate">Plugins</span></button>` +
    `</div>` +
    `<div class="flex flex-col gap-px px-1 py-1 empty:hidden" data-overview-subagents="true">${subagentRows}</div>` +
    `</div></div></div></div>`
  );
}

export function mountOverviewPanel(containerEl, options = {}) {
  if (!containerEl) return null;
  const remoteBase = options.remoteBase || "https://cantseegravity.env.int.eli.gift";
  containerEl.innerHTML = renderOverviewPanelHtml({
    open: options.open !== false,
    reviewDetail: options.reviewDetail || "",
    subagents: options.subagents || []
  });

  const bindEvents = () => {
    for (const btn of containerEl.querySelectorAll("button[data-overview-nav]")) {
      btn.addEventListener("click", () => {
        const tab = btn.getAttribute("data-overview-nav");
        const tabBtn = document.querySelector(`#side-panel-tab-strip-scroller button[data-aux-tab="${tab}"]`);
        if (tabBtn) tabBtn.click();
        window.dispatchEvent(new CustomEvent("csg:overview-nav", { detail: { tab } }));
      });
    }
    const toggleBtn = containerEl.querySelector('[data-testid="toggle-overview-panel"]');
    const gutter = containerEl.querySelector('[data-testid="overview-panel-host-gutter"]');
    if (toggleBtn && gutter) {
      toggleBtn.addEventListener("click", () => {
        const next = gutter.hidden;
        gutter.hidden = !next;
        toggleBtn.setAttribute("aria-pressed", next ? "true" : "false");
      });
    }
    for (const stopBtn of containerEl.querySelectorAll('[data-testid="subagent-stop"]')) {
      stopBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const id = stopBtn.getAttribute("data-subagent-id") || "";
        window.dispatchEvent(new CustomEvent("csg:subagent-stop", { detail: { id } }));
      });
    }
  };
  bindEvents();

  if (options.fetchLive !== false && typeof fetch === "function") {
    fetch(`${remoteBase}/api/swarms`, { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = Array.isArray(data?.members) ? data.members : Array.isArray(data?.swarms) ? data.swarms : [];
        const host = containerEl.querySelector('[data-overview-subagents="true"]');
        if (host && list.length > 0) {
          host.innerHTML = list.slice(0, 40).map(renderSubagentRowHtml).join("");
          bindEvents();
        }
      })
      .catch(() => {});
  }
  return containerEl;
}

if (typeof window !== "undefined") {
  window.CSGOverviewPanel = Object.freeze({
    OVERVIEW_TESTIDS,
    renderOverviewPanelHtml,
    renderSubagentRowHtml,
    mountOverviewPanel
  });
}
