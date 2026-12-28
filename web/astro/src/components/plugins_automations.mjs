const PLUGINS_MAGIC = [0x43, 0x53, 0x47, 0x50]; /* CSGP */
const AUTOMATIONS_MAGIC = [0x43, 0x53, 0x47, 0x41]; /* CSGA */
const CODEC_VERSION = 1;

const PLUGINS_FLAG_INSTALLED_TAB = 0x01;
const PLUGINS_FLAG_FILTER_MENU_OPEN = 0x02;

const PLUGIN_ITEM_FLAG_INSTALLED = 0x01;
const PLUGIN_ITEM_FLAG_FEATURED = 0x02;

const AUTO_FLAG_CONNECT_BANNER = 0x01;
const AUTO_FLAG_AUTHORIZING = 0x02;
const AUTO_FLAG_SETUP_CHAT_CARD = 0x04;
const AUTO_FLAG_CAN_CREATE_NEW = 0x08;

const AUTO_ITEM_FLAG_ENABLED = 0x01;
const AUTO_ITEM_FLAG_SCHEDULED = 0x02;
const AUTO_ITEM_FLAG_STARTING = 0x04;
const AUTO_ITEM_FLAG_RUNNING = 0x08;
const AUTO_ITEM_FLAG_CLOUD = 0x10;

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: true });

/* Verbatim SVG paths from parity/dom/live_rip/{plugins,automations}.html and main.js */
const SVG_SEARCH_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="absolute left-2 text-muted-foreground">' +
  '<path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"></path>' +
  "</svg>";

const SVG_FILTER_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M441.15-260q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T441.15-320h77.31q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T518.46-260H441.15Zm-155-190q-12.75,0-21.37-8.63t-8.62-21.38t8.62-21.37T286.15-510H673.46q12.75,0 21.37,8.63t8.62,21.38t-8.62,21.37T673.46-450H286.15ZM170-640q-12.75,0-21.37-8.63T140-670.01t8.62-21.37T170-700H790q12.75,0 21.37,8.63T820-669.99t-8.62,21.37T790-640H170Z"></path>' +
  "</svg>";

const SVG_PLUS_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="-mr-1">' +
  '<path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path>' +
  "</svg>";

const SVG_PLUS_22 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path>' +
  "</svg>";

const SVG_PLUS_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path>' +
  "</svg>";

const SVG_MORE_VERT_22 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path>' +
  "</svg>";

const SVG_MORE_VERT_18 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path>' +
  "</svg>";

const SVG_AUTO_AWESOME_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z"></path>' +
  "</svg>";

const SVG_AUTO_AWESOME_18 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M740-616.16L697.69-710l-93.84-42.31l93.84-42.31L740-888.46l42.31,93.84l93.84,42.31L782.31-710L740-616.16Zm0,544.61l-42.31-93.84l-93.84-42.31L697.69-250L740-343.84L782.31-250l93.84,42.31l-93.84,42.31L740-71.54ZM355.38-208.47L270.77-395.39L83.85-480l186.92-84.61l84.61-186.92L440-564.61L626.92-480L440-395.39L355.38-208.47Zm0-145.53l40-86l86-40l-86-40l-40-86l-40,86l-86,40l86,40l40,86Zm0-126Z"></path>' +
  "</svg>";

const SVG_WARNING_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="text-warning shrink-0">' +
  '<path d="M74.62-140L480-840L885.38-140H74.62ZM178-200H782L480-720L178-200Zm324.92-57.08q9.38-9.38 9.38-22.92t-9.38-22.92T480-312.31t-22.92,9.38T447.69-280t9.38,22.92T480-247.69t22.92-9.38ZM450-352.31h60v-200H450v200ZM480-460Z"></path>' +
  "</svg>";

const SVG_CHAT_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M250-410H550v-60H250v60Zm0-120H710v-60H250v60Zm0-120H710v-60H250v60ZM100-118.46V-787.69Q100-818 121-839t51.31-21H787.69Q818-860 839-839t21,51.31v455.38Q860-302 839-281t-51.31,21H241.54L100-118.46ZM216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T787.69-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320Zm-56,0V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z"></path>' +
  "</svg>";

const SVG_PLAY_18 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M340-236.16V-723.84L723.07-480L340-236.16ZM400-480Zm0,134L610.77-480L400-614v268Z"></path>' +
  "</svg>";

const SVG_RESTART_18 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M440-142.77q-112.54-14.62-186.27-99.15T180-440q0-61 24.08-116.88t67.46-98.19l42.77,42.77q-36.85,33.62-55.58,78.04T240-440q0,88 56.19,155.12T440-202.77v60ZM520-142v-60q86.62-17.54 143.31-83.96T720-440q0-100-70-170T480-680H465.85l54,54l-42.15,42.15L351.54-710L477.69-836.15L519.85-794l-54,54H480q125.54,0 212.77,87.23T780-440q0,112.92-73.92,197.08T520-142Z"></path>' +
  "</svg>";

const SVG_ERROR_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M502.92-300.15q9.38-9.38 9.38-22.92T502.92-346T480-355.38T457.08-346t-9.38,22.92t9.38,22.92T480-290.77t22.92-9.38ZM450-436.92h60v-240H450v240ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z"></path>' +
  "</svg>";

const SVG_CLOSE_12 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path>' +
  "</svg>";

const SVG_CHEVRON_RIGHT_16 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4 shrink-0 text-muted-foreground transition-transform rotate-90">' +
  '<path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"></path>' +
  "</svg>";

const SPOTLIGHT_LAYOUT = [
  { left: "12%", top: "35%", rotate: "0deg", dur: "7.2s", delay: "-1.3s" },
  { left: "27%", top: "66%", rotate: "3deg", dur: "8.6s", delay: "-4.1s" },
  { left: "42%", top: "32%", rotate: "-2deg", dur: "6.4s", delay: "-2.6s" },
  { left: "58%", top: "64%", rotate: "4deg", dur: "9.4s", delay: "-6s" },
  { left: "73%", top: "34%", rotate: "-3deg", dur: "7.8s", delay: "-0.4s" },
  { left: "88%", top: "63%", rotate: "2deg", dur: "8.2s", delay: "-3.3s" },
];

const AUTOMATION_GROUP_ORDER = ["scheduled", "live", "paused"];
const AUTOMATION_GROUP_LABELS = {
  scheduled: "Scheduled",
  live: "Live",
  paused: "Paused",
};

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeUrl(rawUrl) {
  const s = String(rawUrl ?? "").trim();
  if (!s) return "";
  if (s.startsWith("/") || s.startsWith("./") || s.startsWith("../")) {
    return s;
  }
  if (/^https?:\/\//i.test(s)) {
    return s;
  }
  return "";
}

function clampUint16(value) {
  const n = Math.floor(Number(value) || 0);
  if (n <= 0) return 0;
  if (n >= 0xffff) return 0xffff;
  return n;
}

function normalizePluginItem(item) {
  const p = item && typeof item === "object" ? item : {};
  const id = String(p.id ?? "").trim();
  const name = String(p.name ?? id).trim();
  return {
    id,
    name,
    description: String(p.description ?? "").trim(),
    icon: sanitizeUrl(p.icon ?? ""),
    marketplace: String(p.marketplace ?? "antigravity-plugins-official").trim() || "antigravity-plugins-official",
    category: String(p.category ?? "more-plugins").trim() || "more-plugins",
    categoryLabel: String(p.categoryLabel ?? p.category ?? "More Plugins").trim() || "More Plugins",
    categoryDescription: String(p.categoryDescription ?? "").trim(),
    installed: Boolean(p.installed),
    featured: Boolean(p.featured),
  };
}

function normalizePluginsState(state = {}) {
  const s = state && typeof state === "object" ? state : {};
  const activeTab = s.activeTab === "installed" ? "installed" : "browse";
  const searchQuery = String(s.searchQuery ?? "").trim();
  const selectedCategory = String(s.selectedCategory ?? "").trim();
  const filterMenuOpen = Boolean(s.filterMenuOpen);
  const categories = Array.isArray(s.categories)
    ? s.categories.map((c) => ({
        id: String(c?.id ?? "").trim(),
        label: String(c?.label ?? c?.id ?? "").trim(),
      })).filter((c) => c.id.length > 0)
    : [];
  const plugins = Array.isArray(s.plugins) ? s.plugins.map(normalizePluginItem) : [];
  const featured = Array.isArray(s.featured)
    ? s.featured.map(normalizePluginItem)
    : plugins.filter((p) => p.featured);
  const activeFeaturedIndex = featured.length > 0
    ? clampUint16(s.activeFeaturedIndex ?? 0) % featured.length
    : 0;
  return {
    activeTab,
    searchQuery,
    selectedCategory,
    filterMenuOpen,
    activeFeaturedIndex,
    categories,
    featured,
    plugins,
  };
}

function normalizeAutomationItem(item) {
  const a = item && typeof item === "object" ? item : {};
  const enabled = Boolean(a.enabled);
  const isScheduled = a.isScheduled !== undefined ? Boolean(a.isScheduled) : a.group === "scheduled";
  let group = String(a.group ?? "").trim();
  if (group !== "scheduled" && group !== "live" && group !== "paused") {
    group = !enabled ? "paused" : (isScheduled ? "scheduled" : "live");
  }
  return {
    id: String(a.id ?? "").trim(),
    name: String(a.name ?? a.id ?? "").trim(),
    group,
    scheduleSummary: String(a.scheduleSummary ?? "").trim(),
    projectName: String(a.projectName ?? "").trim(),
    nextRunLabel: String(a.nextRunLabel ?? "").trim(),
    lastRunLabel: String(a.lastRunLabel ?? "").trim(),
    lastRunError: String(a.lastRunError ?? "").trim(),
    enabled,
    isScheduled,
    isStarting: Boolean(a.isStarting),
    isRunning: Boolean(a.isRunning),
    isCloud: Boolean(a.isCloud),
  };
}

function normalizeAutomationsState(state = {}) {
  const s = state && typeof state === "object" ? state : {};
  return {
    showConnectBanner: Boolean(s.showConnectBanner),
    isAuthorizingCredentials: Boolean(s.isAuthorizingCredentials),
    showSetupInChatCard: Boolean(s.showSetupInChatCard),
    canCreateNew: s.canCreateNew !== undefined ? Boolean(s.canCreateNew) : true,
    searchQuery: String(s.searchQuery ?? "").trim(),
    pendingOptionNames: Array.isArray(s.pendingOptionNames)
      ? s.pendingOptionNames.map((n) => String(n ?? "").trim()).filter(Boolean)
      : [],
    automations: Array.isArray(s.automations)
      ? s.automations.map(normalizeAutomationItem)
      : [],
  };
}

function pluginDetailsHref(plugin) {
  const mkt = encodeURIComponent(plugin.marketplace);
  const slug = encodeURIComponent(plugin.id);
  const fullId = encodeURIComponent(`${plugin.marketplace}/plugin/${plugin.id}`);
  if (plugin.installed) {
    return `/customizations/plugins/${slug}?id=${fullId}&marketplace=${mkt}`;
  }
  return `/customizations/marketplaces/${mkt}/plugins/${slug}?id=${fullId}&marketplace=${mkt}`;
}

export function renderPluginsTabsHtml(activeTab = "browse") {
  const isBrowse = activeTab !== "installed";
  const browseCls =
    "agy-pill inline-flex items-center justify-center h-full px-2 rounded-md shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary " +
    (isBrowse ? "bg-secondary text-foreground active" : "text-secondary-foreground hover:text-foreground");
  const installedCls =
    "agy-pill inline-flex items-center justify-center h-full px-2 rounded-md shrink-0 whitespace-nowrap no-underline transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-primary " +
    (!isBrowse ? "bg-secondary text-foreground active" : "text-secondary-foreground hover:text-foreground");

  return (
    '<nav aria-label="Plugins views" class="agy-pill inline-flex items-center h-8 rounded-lg border border-border bg-secondary/20 p-0.5 gap-0.5 select-none" data-testid="plugins-tabs">' +
    `<a${isBrowse ? ' aria-current="page"' : ""} data-testid="plugins-tab-browse" class="${browseCls}" href="/customizations"${isBrowse ? ' data-status="active"' : ""}>Marketplace</a>` +
    `<a${!isBrowse ? ' aria-current="page"' : ""} data-testid="plugins-tab-installed" href="/customizations/installed" class="${installedCls}"${!isBrowse ? ' data-status="active"' : ""}>Installed</a>` +
    "</nav>"
  );
}

export function renderPluginsSearchBarHtml(state = {}) {
  const s = normalizePluginsState(state);
  const activeCat = s.selectedCategory
    ? s.categories.find((c) => c.id === s.selectedCategory) || { id: s.selectedCategory, label: s.selectedCategory }
    : null;

  const chipHtml = s.activeTab === "browse" && activeCat
    ? `<span data-testid="marketplace-category-chip" class="agy-pill inline-flex items-center gap-1 h-6 pl-2 pr-1 rounded-md bg-secondary text-foreground text-xs shrink-0 ml-7">` +
      `<span class="truncate">${escapeHtml(activeCat.label)}</span>` +
      `<button type="button" aria-label="Remove filter ${escapeHtml(activeCat.label)}" class="inline-flex items-center justify-center rounded-sm text-muted-foreground hover:text-foreground cursor-pointer">${SVG_CLOSE_12}</button>` +
      "</span>"
    : "";

  const inputPadClass = chipHtml ? "pl-2" : "!pl-7";
  const filterActiveClass = activeCat ? " text-primary bg-primary/10" : "";
  const filterDisabledAttr = s.categories.length === 0 ? " disabled" : "";
  const filterExpanded = s.filterMenuOpen ? "true" : "false";

  let menuHtml = "";
  if (s.activeTab === "browse" && s.filterMenuOpen && s.categories.length > 0) {
    const items = s.categories.map((cat) => {
      const checked = cat.id === s.selectedCategory;
      return (
        `<button type="button" role="menuitemcheckbox" aria-checked="${checked ? "true" : "false"}" data-testid="marketplace-category-option-${escapeHtml(cat.id)}" class="flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm text-foreground hover:bg-secondary cursor-pointer">` +
        `<span class="truncate">${escapeHtml(cat.label)}</span>` +
        (checked ? '<span class="text-primary text-xs font-medium">Selected</span>' : "") +
        "</button>"
      );
    }).join("");
    menuHtml =
      `<div role="menu" data-testid="marketplace-filter-menu" class="w-56 rounded-lg border border-border bg-card p-1 shadow-sm">` +
      items +
      "</div>";
  }

  const filterButtonHtml = s.activeTab === "browse"
    ? `<button class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 bg-muted border border-border text-secondary-foreground hover:text-foreground agy-pill h-8 w-8 shrink-0 flex items-center justify-center rounded-lg${filterActiveClass}" aria-label="Filter plugins" data-testid="marketplace-filter-button" type="button" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="${filterExpanded}"${filterDisabledAttr}>${SVG_FILTER_16}</button>`
    : "";

  return (
    '<div class="contents">' +
    '<div class="flex items-center gap-2">' +
    '<div class="min-w-0 flex-1">' +
    '<div class="flex items-center">' +
    '<div class="agy-field focus-within-ring relative flex items-center h-8 grow rounded-lg bg-muted border border-border transition-colors" style="background-color:rgba(255,255,255,0.043);border:1px solid rgba(255,255,255,0.14);border-radius:8px;">' +
    SVG_SEARCH_16 +
    chipHtml +
    `<input type="text" placeholder="Search plugins..." data-testid="customizations-search" class="w-full h-full ${inputPadClass} pr-3 placeholder:text-placeholder bg-transparent outline-none no-focus-ring text-foreground select-text" value="${escapeHtml(s.searchQuery)}">` +
    "</div>" +
    "</div>" +
    "</div>" +
    filterButtonHtml +
    "</div>" +
    menuHtml +
    "</div>"
  );
}

export function renderPluginsFeaturedCarouselHtml(featuredList = [], activeIndex = 0) {
  const items = Array.isArray(featuredList) ? featuredList.map(normalizePluginItem).slice(0, 6) : [];
  if (items.length === 0) return "";
  const safeActive = clampUint16(activeIndex) % items.length;

  const tilesHtml = items.map((item, idx) => {
    const pos = SPOTLIGHT_LAYOUT[idx % SPOTLIGHT_LAYOUT.length];
    const isActive = idx === safeActive;
    const tileCls =
      "agy-spotlight-tile no-focus-ring absolute rounded-[18px] cursor-pointer transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none " +
      (isActive ? "z-10 opacity-100" : "opacity-80 hover:opacity-100");
    const transform = isActive
      ? "translate(-50%, -50%) rotate(0deg) scale(1.12)"
      : `translate(-50%, -50%) rotate(${pos.rotate}) scale(1)`;
    const shellCls = isActive
      ? "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card shadow-[0_14px_32px_rgba(15,23,42,0.18)] dark:shadow-[0_18px_40px_rgba(0,0,0,0.55)]"
      : "agy-spotlight-sway-shell relative flex items-center justify-center w-full h-full rounded-[18px] bg-card ring-1 ring-border shadow-[0_8px_20px_rgba(15,23,42,0.10)] dark:shadow-[0_12px_26px_rgba(0,0,0,0.40)]";
    const imgHtml = item.icon
      ? `<img src="${escapeHtml(item.icon)}" alt="" class="w-full h-full rounded-[inherit] object-contain" referrerpolicy="no-referrer">`
      : "";
    const ringHtml = isActive
      ? '<svg aria-hidden="true" class="agy-spotlight-ring-svg pointer-events-none overflow-visible" style="position: absolute; inset: 0px; width: 100%; height: 100%; animation: 240ms ease-out 0s 1 normal none running agy-spotlight-ring-in;">' +
        '<rect x="0" y="0" width="100%" height="100%" rx="18" ry="18" fill="none" stroke-width="2.5" style="stroke: var(--primary); stroke-opacity: 0.24;"></rect>' +
        '<rect x="0" y="0" width="100%" height="100%" rx="18" ry="18" fill="none" stroke-width="2.5" stroke-linecap="round" pathLength="100" stroke-dasharray="100" class="agy-spotlight-progress-ring agy-spotlight-progress-running" style="stroke: var(--primary);"></rect>' +
        "</svg>"
      : "";

    return (
      `<button type="button" role="tab" id="featured-tab-${idx}" data-testid="featured-carousel-member-tile" data-member-name="${escapeHtml(item.name)}" aria-selected="${isActive ? "true" : "false"}" aria-controls="featured-panel" aria-label="${escapeHtml(item.name)}" title="${escapeHtml(item.name)}" tabindex="${isActive ? "0" : "-1"}" class="${tileCls}" style="left: ${pos.left}; top: ${pos.top}; transform: ${transform};">` +
      `<span class="${shellCls}" style="animation: ${pos.dur} cubic-bezier(0.37, 0, 0.63, 1) ${pos.delay} infinite alternate none running agy-spotlight-sway;">` +
      `<div class="flex items-center justify-center flex-shrink-0 overflow-hidden w-[64%] h-[64%] rounded-[10px]">${imgHtml}</div>` +
      ringHtml +
      "</span>" +
      "</button>"
    );
  }).join("");

  const panelsHtml = items.map((item, idx) => {
    const isActive = idx === safeActive;
    const href = escapeHtml(pluginDetailsHref(item));
    const tabAttr = isActive ? "" : ' tabindex="-1"';
    const styleStr = isActive
      ? "opacity: 1; visibility: visible; pointer-events: auto; transition: opacity 200ms ease-out 140ms, visibility;"
      : "opacity: 0; visibility: hidden; pointer-events: none; transition: opacity 140ms ease-in, visibility linear 140ms;";
    const actionBtn = item.installed
      ? `<button class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5 focus-visible:ring-2 focus-visible:ring-primary" aria-label="Manage ${escapeHtml(item.name)}"${tabAttr}>Installed</button>`
      : `<button class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 pl-2 pr-3 focus-visible:ring-2 focus-visible:ring-primary" aria-label="Add ${escapeHtml(item.name)}"${tabAttr}><span class="shrink-0 flex items-center">${SVG_PLUS_16}</span>Add</button>`;

    return (
      `<div aria-hidden="${isActive ? "false" : "true"}" class="col-start-1 row-start-1 min-w-0 flex flex-col" style="${styleStr}">` +
      `<h3${isActive ? ' data-testid="featured-carousel-headline"' : ""} class="text-2xl leading-tight font-semibold tracking-tight text-foreground m-0 truncate">${escapeHtml(item.name)}</h3>` +
      `<p${isActive ? ' data-testid="featured-carousel-description"' : ""} class="mt-2.5 text-sm leading-relaxed text-muted-foreground m-0 line-clamp-3" title="${escapeHtml(item.description)}">${escapeHtml(item.description)}</p>` +
      `<div${isActive ? ' data-testid="featured-carousel-actions"' : ""} class="mt-4 flex items-center gap-2">` +
      `<span${isActive ? ' data-testid="featured-carousel-primary-action"' : ""} class="inline-flex items-center min-h-7">${actionBtn}</span>` +
      `<a${tabAttr} aria-label="Details for ${escapeHtml(item.name)}" href="${href}" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5 no-underline focus-visible:ring-2 focus-visible:ring-primary">Details</a>` +
      "</div>" +
      "</div>"
    );
  }).join("");

  return (
    '<section aria-label="Featured" data-testid="featured-carousel" data-picked="false" class="agy-spotlight-host">' +
    '<div class="agy-spotlight-card relative border border-border bg-card overflow-hidden">' +
    '<div role="tablist" aria-label="Plugins in Featured" data-testid="featured-carousel-stage" class="agy-spotlight-stage">' +
    '<div aria-hidden="true" class="absolute inset-0 -z-10 dark:hidden" style="background: radial-gradient(60% 75% at 15% 40%, rgba(91, 140, 255, 0.3), rgba(91, 140, 255, 0) 70%), radial-gradient(55% 65% at 90% 90%, rgba(47, 75, 230, 0.18), rgba(47, 75, 230, 0) 70%), rgb(243, 245, 252);"></div>' +
    '<div aria-hidden="true" class="absolute inset-0 -z-10 hidden dark:block" style="background: radial-gradient(60% 75% at 15% 40%, rgba(91, 140, 255, 0.5), rgba(91, 140, 255, 0) 70%), radial-gradient(55% 65% at 90% 90%, rgba(47, 75, 230, 0.5), rgba(47, 75, 230, 0) 70%), rgb(17, 22, 40);"></div>' +
    tilesHtml +
    "</div>" +
    `<div id="featured-panel" role="tabpanel" aria-labelledby="featured-tab-${safeActive}" class="agy-spotlight-panel">` +
    '<div class="h-5 flex items-center gap-1.5 min-w-0 mb-1.5"><span data-testid="featured-carousel-eyebrow" class="text-sm font-medium text-muted-foreground truncate">Featured</span></div>' +
    `<div class="grid grid-cols-1 items-start min-w-0">${panelsHtml}</div>` +
    "</div>" +
    "</div>" +
    "</section>"
  );
}

export function renderPluginCardHtml(rawPlugin) {
  const plugin = normalizePluginItem(rawPlugin);
  const safeName = escapeHtml(plugin.name);
  const safeDesc = escapeHtml(plugin.description);
  const safeHref = escapeHtml(pluginDetailsHref(plugin));
  const iconHtml = plugin.icon
    ? `<img src="${escapeHtml(plugin.icon)}" alt="" class="w-full h-full rounded-[inherit] object-contain" referrerpolicy="no-referrer">`
    : "";

  const actionHtml = plugin.installed
    ? '<div class="flex items-center gap-1">' +
      `<button class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md" aria-label="More actions for ${safeName}" type="button" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false">${SVG_MORE_VERT_22}</button>` +
      "</div>"
    : `<button class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md disabled:opacity-100" aria-label="Install ${safeName}" type="button" title="">${SVG_PLUS_22}</button>`;

  return (
    `<div class="agy-card relative isolate rounded-xl hover:bg-muted/70 transition-colors" data-testid="customization-card" data-card-name="${safeName}">` +
    '<div class="flex items-center gap-3 p-3 min-h-[72px]">' +
    `<div class="skeleton-shimmer flex items-center justify-center flex-shrink-0 overflow-hidden w-12 h-12 rounded-xl">${iconHtml}</div>` +
    '<div class="flex-1 min-w-0 flex flex-col gap-0.5 pr-4">' +
    '<div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">' +
    `<div title="${safeName}" class="font-medium text-foreground truncate min-w-0 max-w-full">` +
    `<a href="${safeHref}" class="rounded-sm after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary text-left">${safeName}</a>` +
    "</div>" +
    "</div>" +
    `<div class="text-sm text-muted-foreground truncate">${safeDesc}</div>` +
    "</div>" +
    `<div class="relative z-10 flex-shrink-0 flex items-center">${actionHtml}</div>` +
    "</div>" +
    "</div>"
  );
}

function filterPluginsList(plugins, searchQuery, selectedCategory, installedOnly) {
  const q = searchQuery.toLowerCase();
  const cat = selectedCategory.toLowerCase();
  return plugins.filter((p) => {
    if (installedOnly && !p.installed) return false;
    if (cat && p.category.toLowerCase() !== cat) return false;
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.description.toLowerCase().includes(q) ||
      p.categoryLabel.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q)
    );
  });
}

export function renderPluginsViewHtml(state = {}) {
  const s = normalizePluginsState(state);
  const isInstalled = s.activeTab === "installed";

  let bodyHtml = "";
  if (isInstalled) {
    const installed = filterPluginsList(s.plugins, s.searchQuery, "", true);
    let innerHtml = "";
    if (installed.length > 0) {
      innerHtml = `<div class="grid gap-2 grid-cols-1 sm:grid-cols-2">${installed.map(renderPluginCardHtml).join("")}</div>`;
    } else {
      const emptyMsg = s.searchQuery
        ? `No installed plugins match "${s.searchQuery}".`
        : "No plugins installed yet.";
      const ctaText = s.searchQuery ? `Search Marketplace for "${s.searchQuery}"` : "Browse Marketplace";
      const ctaHref = s.searchQuery
        ? `/customizations?q=${encodeURIComponent(s.searchQuery)}`
        : "/customizations";
      innerHtml =
        '<div class="flex flex-col items-start gap-3 px-3 py-8">' +
        `<p class="m-0 text-sm text-muted-foreground">${escapeHtml(emptyMsg)}</p>` +
        `<a href="${escapeHtml(ctaHref)}" data-testid="marketplace-invitation" class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg gap-1.5 px-3 no-underline">${escapeHtml(ctaText)}</a>` +
        "</div>";
    }

    bodyHtml =
      '<div class="flex flex-col gap-8" data-testid="customizations-installed">' +
      '<section class="flex flex-col gap-3" data-testid="customizations-installed-plugins">' +
      '<div class="flex items-center justify-between gap-4 pl-3">' +
      '<h3 class="min-w-0 font-medium text-lg text-foreground">' +
      '<button type="button" aria-expanded="true" class="flex cursor-pointer items-center gap-2 select-none text-left">' +
      "Plugins" +
      `<span data-testid="customization-section-count" class="inline-flex items-center justify-center rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">${installed.length}</span>` +
      SVG_CHEVRON_RIGHT_16 +
      "</button>" +
      "</h3>" +
      "</div>" +
      innerHtml +
      "</section>" +
      "</div>";
  } else {
    const filtered = filterPluginsList(s.plugins, s.searchQuery, s.selectedCategory, false);
    const showCarousel = !s.searchQuery && !s.selectedCategory && s.featured.length > 0;
    const carouselBlock = showCarousel
      ? `<div class="flex flex-col gap-10">${renderPluginsFeaturedCarouselHtml(s.featured, s.activeFeaturedIndex)}</div>`
      : "";

    let shelvesHtml = "";
    if (filtered.length > 0) {
      const shelfOrder = [];
      const shelfMap = new Map();
      for (const p of filtered) {
        let shelf = shelfMap.get(p.category);
        if (!shelf) {
          shelf = {
            id: p.category,
            label: p.categoryLabel,
            description: p.categoryDescription,
            items: [],
          };
          shelfMap.set(p.category, shelf);
          shelfOrder.push(shelf);
        }
        shelf.items.push(p);
      }

      shelvesHtml = shelfOrder.map((shelf) => {
        const descHtml = shelf.description
          ? `<p class="text-sm text-muted-foreground">${escapeHtml(shelf.description)}</p>`
          : "";
        return (
          `<section aria-label="${escapeHtml(shelf.label)}" class="flex flex-col gap-3">` +
          `<div class="flex flex-col gap-1 px-3"><h2 class="text-lg font-medium text-foreground">${escapeHtml(shelf.label)}</h2>${descHtml}</div>` +
          `<div class="grid gap-2 grid-cols-1 sm:grid-cols-2">${shelf.items.map(renderPluginCardHtml).join("")}</div>` +
          "</section>"
        );
      }).join("");
    } else {
      const emptyText = s.searchQuery
        ? `No plugins match "${s.searchQuery}".`
        : s.selectedCategory
          ? `No plugins in category "${s.selectedCategory}".`
          : "No plugins available.";
      shelvesHtml = `<div class="px-3 py-10 text-sm text-muted-foreground" data-testid="marketplace-empty">${escapeHtml(emptyText)}</div>`;
    }

    bodyHtml =
      '<div class="flex flex-col gap-4" data-testid="customizations-marketplace">' +
      `<div class="flex flex-col gap-10">${carouselBlock}${shelvesHtml}</div>` +
      "</div>";
  }

  return (
    '<div class="flex-1 flex flex-col overflow-hidden h-full min-h-0 bg-background">' +
    '<div class="flex-1 overflow-y-auto min-h-0 [scrollbar-gutter:stable]">' +
    '<div class="sticky top-0 z-20 bg-background">' +
    '<div class="w-full max-w-4xl mx-auto px-4 sm:px-8 pt-8 pb-4 flex flex-col gap-4">' +
    '<div class="flex flex-wrap items-center justify-between gap-2 sm:gap-4">' +
    '<h1 class="text-xl font-medium text-foreground select-none sm:px-3 m-0">Plugins</h1>' +
    `<div class="flex items-center gap-2.5"><div class="contents">${renderPluginsTabsHtml(s.activeTab)}</div></div>` +
    "</div>" +
    renderPluginsSearchBarHtml(s) +
    "</div>" +
    "</div>" +
    `<div class="w-full max-w-4xl mx-auto px-4 sm:px-8 pt-2 pb-6">${bodyHtml}</div>` +
    "</div>" +
    "</div>"
  );
}

export function renderAutomationsConnectBannerHtml(state = {}) {
  const s = normalizeAutomationsState(state);
  if (!s.showConnectBanner) return "";
  const message = s.pendingOptionNames.length > 0
    ? `Connect your account to authorize ${s.pendingOptionNames.join(", ")} for remote automations.`
    : "Connect your account to run automations while you are away.";
  const btnText = s.isAuthorizingCredentials ? "Connecting..." : "Connect";
  const disabledAttr = s.isAuthorizingCredentials ? " disabled" : "";

  return (
    '<div data-testid="remote-automation-oauth-consent-callout" class="flex items-center justify-between gap-3 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-foreground">' +
    '<div class="flex items-center gap-2 text-left">' +
    SVG_WARNING_16 +
    `<span>${escapeHtml(message)}</span>` +
    "</div>" +
    `<button type="button" data-testid="remote-automation-authorize-credentials"${disabledAttr} class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-7 text-base rounded-md gap-1.5 px-2.5 shrink-0">${escapeHtml(btnText)}</button>` +
    "</div>"
  );
}

export function renderAutomationsSetupChatCardHtml(state = {}) {
  const s = normalizeAutomationsState(state);
  if (!s.showSetupInChatCard) return "";

  return (
    '<div class="px-3">' +
    '<section data-testid="remote-automation-chat-card" aria-label="Set up automations in chat" class="flex flex-col gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-3.5 @min-[640px]/sidecars:flex-row @min-[640px]/sidecars:items-center @min-[640px]/sidecars:justify-between">' +
    '<div class="flex items-start gap-3 min-w-0">' +
    `<span aria-hidden="true" class="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">${SVG_AUTO_AWESOME_18}</span>` +
    '<div class="min-w-0">' +
    '<p class="m-0 text-compact font-medium text-foreground">Set up automations in chat</p>' +
    '<p class="m-0 mt-0.5 text-sm leading-relaxed text-muted-foreground">Describe what you want automated and Antigravity will configure the schedule and prompt for you.</p>' +
    "</div>" +
    "</div>" +
    '<div class="flex shrink-0 items-center gap-2 pl-11 @min-[640px]/sidecars:pl-0">' +
    `<button type="button" data-testid="remote-automation-chat-setup" class="agy-button agy-button-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-primary text-primary-foreground hover:opacity-90 shadow-sm border-none h-7 text-base rounded-md gap-1.5 pl-2.5 pr-3"><span class="shrink-0 flex items-center">${SVG_CHAT_14}</span>Set up in chat</button>` +
    "</div>" +
    "</section>" +
    "</div>"
  );
}

export function renderAutomationRowHtml(rawItem) {
  const item = normalizeAutomationItem(rawItem);
  const safeId = escapeHtml(item.id);
  const safeName = escapeHtml(item.name);

  const metaParts = [item.scheduleSummary || (item.isScheduled ? "Scheduled" : "Always on")];
  if (item.projectName && item.projectName !== item.id) {
    metaParts.push(item.projectName);
  }
  const metaHtml = metaParts
    .map((part, idx) => (idx > 0 ? '<span class="px-1.5 opacity-50">/</span>' : "") + escapeHtml(part))
    .join("");

  const hasNextRun = item.enabled && item.nextRunLabel.length > 0;
  const nextRunHtml =
    `<span class="inline-flex items-baseline gap-1 whitespace-nowrap text-sm tabular-nums @min-[640px]/automation-list:col-start-2 @min-[640px]/automation-list:row-start-1 @min-[640px]/automation-list:text-compact${hasNextRun ? "" : " @max-[640px]/automation-list:hidden"}">` +
    (hasNextRun ? '<span class="text-muted-foreground @min-[640px]/automation-list:hidden">Next</span>' : "") +
    `<span class="${hasNextRun ? "text-secondary-foreground" : "text-muted-foreground opacity-50"}" data-testid="automation-next-run">${hasNextRun ? escapeHtml(item.nextRunLabel) : "-"}</span>` +
    "</span>";

  let lastRunInner = '<span class="text-muted-foreground opacity-50">-</span>';
  let hasLastRun = false;
  if (item.isStarting) {
    hasLastRun = true;
    lastRunInner = '<span data-testid="automation-last-run-starting" class="flex items-center gap-1.5 text-muted-foreground">Starting...</span>';
  } else if (item.lastRunError) {
    hasLastRun = true;
    lastRunInner = `<span data-testid="automation-last-run-error" class="flex items-center gap-1 text-error" title="${escapeHtml(item.lastRunError)}">${SVG_ERROR_14}${escapeHtml(item.lastRunLabel || "Failed")}</span>`;
  } else if (item.lastRunLabel) {
    hasLastRun = true;
    lastRunInner = `<span>${escapeHtml(item.lastRunLabel)}</span>`;
  }

  const lastRunHtml =
    `<span class="inline-flex items-baseline gap-1 whitespace-nowrap text-sm tabular-nums @min-[640px]/automation-list:col-start-3 @min-[640px]/automation-list:row-start-1 @min-[640px]/automation-list:text-compact${hasLastRun ? "" : " @max-[640px]/automation-list:hidden"}">` +
    (hasLastRun ? '<span class="text-muted-foreground @min-[640px]/automation-list:hidden">Last run</span>' : "") +
    `<span class="flex items-center gap-1.5 text-secondary-foreground" data-testid="automation-last-run">${lastRunInner}</span>` +
    "</span>";

  let quickActionHtml = "";
  if (item.enabled && item.isScheduled) {
    quickActionHtml = `<button type="button" data-testid="automation-run-now" aria-label="Run ${safeName} now" class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-7 w-7 rounded-lg">${SVG_PLAY_18}</button>`;
  } else if (item.enabled && !item.isScheduled) {
    quickActionHtml = `<button type="button" data-testid="automation-restart" aria-label="Restart ${safeName}" class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-7 w-7 rounded-lg">${SVG_RESTART_18}</button>`;
  }

  const kebabHtml = `<button type="button" data-testid="sidecar-kebab" aria-label="More actions for ${safeName}" aria-haspopup="menu" aria-expanded="false" class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary h-7 w-7 rounded-lg">${SVG_MORE_VERT_18}</button>`;

  const toggleLabel = item.enabled ? `Pause ${safeName}` : `Enable ${safeName}`;
  const toggleHtml =
    '<span class="contents">' +
    `<button type="button" role="switch" aria-checked="${item.enabled ? "true" : "false"}" aria-label="${toggleLabel}" data-testid="sidecar-enable-toggle" class="inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-border transition-colors ${item.enabled ? "bg-primary" : "bg-secondary"}">` +
    `<span class="block h-3.5 w-3.5 rounded-full bg-background transition-transform ${item.enabled ? "translate-x-4" : "translate-x-0.5"}"></span>` +
    "</button>" +
    "</span>";

  return (
    `<div role="button" tabindex="0" data-testid="sidecar-row" data-sidecar-id="${safeId}" data-enabled="${item.enabled ? "true" : "false"}" data-group="${escapeHtml(item.group)}" class="group grid min-h-[52px] cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-[10px] px-3 py-2 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none @min-[640px]/automation-list:gap-y-0 @min-[640px]/automation-list:grid-cols-[minmax(0,1fr)_150px_150px_112px] @min-[640px]/automation-list:gap-x-4">` +
    '<div class="col-start-1 row-start-1 min-w-0">' +
    '<div class="flex min-w-0 items-center gap-1.5">' +
    `<div class="truncate leading-5 text-foreground" data-testid="automation-name">${safeName}</div>` +
    "</div>" +
    `<div class="truncate text-sm leading-[18px] text-muted-foreground">${metaHtml}</div>` +
    "</div>" +
    `<div class="col-span-2 row-start-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 @min-[640px]/automation-list:contents${hasNextRun || hasLastRun ? "" : " @max-[640px]/automation-list:hidden"}">` +
    nextRunHtml +
    lastRunHtml +
    "</div>" +
    '<span class="col-start-2 row-start-1 flex shrink-0 items-center justify-end gap-1.5 @min-[640px]/automation-list:col-start-4">' +
    `<span class="flex items-center gap-0.5 has-[[aria-expanded=true]]:opacity-100 can-hover:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100">${quickActionHtml}${kebabHtml}</span>` +
    toggleHtml +
    "</span>" +
    "</div>"
  );
}

export function renderAutomationsViewHtml(state = {}) {
  const s = normalizeAutomationsState(state);
  const q = s.searchQuery.toLowerCase();
  const filtered = q
    ? s.automations.filter((a) =>
        a.name.toLowerCase().includes(q) ||
        a.scheduleSummary.toLowerCase().includes(q) ||
        a.projectName.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      )
    : s.automations;

  const newDisabledAttr = s.canCreateNew ? "" : " disabled";
  const searchSlotHtml = s.automations.length > 0 || s.searchQuery.length > 0
    ? '<div class="w-full">' +
      '<div class="agy-field focus-within-ring relative flex items-center h-8 grow rounded-lg bg-muted border border-border transition-colors" style="background-color:rgba(255,255,255,0.043);border:1px solid rgba(255,255,255,0.14);border-radius:8px;">' +
      SVG_SEARCH_16 +
      `<input type="text" placeholder="Search automations..." data-testid="sidecars-search-input" class="w-full h-full !pl-7 pr-3 placeholder:text-placeholder bg-transparent outline-none no-focus-ring text-foreground select-text" value="${escapeHtml(s.searchQuery)}">` +
      "</div>" +
      "</div>"
    : "";

  let listHtml = "";
  if (filtered.length === 0) {
    if (s.searchQuery) {
      listHtml = `<p class="px-2.5 py-10 text-muted-foreground" data-testid="sidecar-list-empty">No automations match "${escapeHtml(s.searchQuery)}".</p>`;
    } else {
      listHtml =
        '<div class="px-2.5 py-16" data-testid="sidecar-list-empty">' +
        '<p class="m-0 text-lg text-foreground">No automations yet</p>' +
        '<p class="m-0 mt-1 max-w-md text-muted-foreground">Run a prompt on a schedule, like a morning summary of yesterday&#39;s changes. Runs show up here.</p>' +
        "</div>";
    }
  } else {
    const sections = [];
    for (const group of AUTOMATION_GROUP_ORDER) {
      const rows = filtered.filter((item) => item.group === group);
      if (rows.length === 0) continue;
      const colsHtml = group === "scheduled"
        ? '<span class="hidden opacity-70 @min-[640px]/automation-list:inline">Next run</span>' +
          '<span class="hidden opacity-70 @min-[640px]/automation-list:inline">Last run</span>'
        : "";
      sections.push(
        `<h2 class="m-0 flex items-baseline gap-x-4 px-3 pb-1 pt-5 text-sm font-normal text-muted-foreground select-none @min-[640px]/automation-list:grid @min-[640px]/automation-list:grid-cols-[minmax(0,1fr)_150px_150px_112px] @min-[640px]/automation-list:gap-x-4" data-testid="automation-group" data-group="${group}">` +
        `<span class="flex items-baseline gap-2">${AUTOMATION_GROUP_LABELS[group]}<span class="opacity-60">${rows.length}</span></span>` +
        colsHtml +
        "</h2>" +
        rows.map(renderAutomationRowHtml).join("")
      );
    }
    listHtml = `<section class="@container/automation-list flex flex-col" data-testid="sidecar-list">${sections.join("")}</section>`;
  }

  return (
    '<div class="@container/sidecars flex-1 flex flex-row overflow-hidden h-full min-h-0 min-w-0 bg-background" data-testid="sidecars-view" data-sidecar-type="automation">' +
    '<div class="flex-1 min-h-0 min-w-0 overflow-y-auto">' +
    '<div class="w-full mx-auto flex flex-col gap-4 max-w-[880px] px-4 pt-5 pb-20 @min-[640px]/sidecars:px-8 @min-[640px]/sidecars:pt-8">' +
    '<div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">' +
    '<div class="min-w-0 px-3"><h1 class="text-xl font-medium text-foreground select-none m-0">Automations</h1></div>' +
    '<div class="flex flex-wrap items-center gap-2 px-3">' +
    `<button class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg gap-1.5 pl-2.5 pr-3" data-testid="sidecar-create-with-prompt"><span class="shrink-0 flex items-center">${SVG_AUTO_AWESOME_14}</span>Create with Prompt</button>` +
    `<button class="agy-button agy-button-md inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-secondary text-secondary-foreground hover:text-foreground border-none h-8 text-base rounded-lg gap-1.5 pl-2.5 pr-3" aria-label="Add automation" data-testid="sidecar-new-button"${newDisabledAttr}><span class="shrink-0 flex items-center">${SVG_PLUS_14}</span>New</button>` +
    "</div>" +
    "</div>" +
    renderAutomationsConnectBannerHtml(s) +
    renderAutomationsSetupChatCardHtml(s) +
    `<div class="flex items-center gap-4 px-3">${searchSlotHtml}</div>` +
    `<div>${listHtml}</div>` +
    "</div>" +
    "</div>" +
    "</div>"
  );
}

/* Compact binary ArrayBuffer/DataView state codec (zero JSON on hot path) */

function toUint8Array(input) {
  if (input instanceof ArrayBuffer) {
    return new Uint8Array(input);
  }
  if (ArrayBuffer.isView(input)) {
    return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
}

function encodeStringBytes(str) {
  const bytes = TEXT_ENCODER.encode(String(str ?? ""));
  if (bytes.length > 0xffff) {
    throw new RangeError("String field exceeds uint16 byte length limit (65535)");
  }
  return bytes;
}

function writeString(view, bytes, offset, encoded) {
  view.setUint16(offset, encoded.length, false);
  bytes.set(encoded, offset + 2);
  return offset + 2 + encoded.length;
}

function readString(view, bytes, state) {
  if (state.offset + 2 > bytes.byteLength) {
    throw new RangeError("Truncated string length in binary state buffer");
  }
  const len = view.getUint16(state.offset, false);
  state.offset += 2;
  if (state.offset + len > bytes.byteLength) {
    throw new RangeError("Truncated string payload in binary state buffer");
  }
  const str = TEXT_DECODER.decode(bytes.subarray(state.offset, state.offset + len));
  state.offset += len;
  return str;
}

function encodePluginRecord(p) {
  const fields = [
    encodeStringBytes(p.id),
    encodeStringBytes(p.name),
    encodeStringBytes(p.description),
    encodeStringBytes(p.icon),
    encodeStringBytes(p.marketplace),
    encodeStringBytes(p.category),
    encodeStringBytes(p.categoryLabel),
    encodeStringBytes(p.categoryDescription),
  ];
  let flags = 0;
  if (p.installed) flags |= PLUGIN_ITEM_FLAG_INSTALLED;
  if (p.featured) flags |= PLUGIN_ITEM_FLAG_FEATURED;
  let byteLen = 1;
  for (const f of fields) byteLen += 2 + f.length;
  return { flags, fields, byteLen };
}

function writePluginRecord(view, bytes, offset, rec) {
  view.setUint8(offset, rec.flags);
  offset += 1;
  for (const f of rec.fields) {
    offset = writeString(view, bytes, offset, f);
  }
  return offset;
}

function readPluginRecord(view, bytes, state) {
  if (state.offset + 1 > bytes.byteLength) {
    throw new RangeError("Truncated plugin flags in binary state buffer");
  }
  const flags = view.getUint8(state.offset);
  state.offset += 1;
  const id = readString(view, bytes, state);
  const name = readString(view, bytes, state);
  const description = readString(view, bytes, state);
  const icon = readString(view, bytes, state);
  const marketplace = readString(view, bytes, state);
  const category = readString(view, bytes, state);
  const categoryLabel = readString(view, bytes, state);
  const categoryDescription = readString(view, bytes, state);
  return {
    id,
    name,
    description,
    icon,
    marketplace,
    category,
    categoryLabel,
    categoryDescription,
    installed: (flags & PLUGIN_ITEM_FLAG_INSTALLED) !== 0,
    featured: (flags & PLUGIN_ITEM_FLAG_FEATURED) !== 0,
  };
}

export function encodeBinaryPluginsState(state = {}) {
  const s = normalizePluginsState(state);
  const searchBytes = encodeStringBytes(s.searchQuery);
  const selectedCatBytes = encodeStringBytes(s.selectedCategory);
  const catRecords = s.categories.map((c) => {
    const id = encodeStringBytes(c.id);
    const label = encodeStringBytes(c.label);
    return { id, label, byteLen: 2 + id.length + 2 + label.length };
  });
  const featuredRecords = s.featured.map(encodePluginRecord);
  const pluginRecords = s.plugins.map(encodePluginRecord);

  let totalBytes = 8 + 2 + searchBytes.length + 2 + selectedCatBytes.length + 2 + 2 + 2;
  for (const c of catRecords) totalBytes += c.byteLen;
  for (const f of featuredRecords) totalBytes += f.byteLen;
  for (const p of pluginRecords) totalBytes += p.byteLen;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  for (let i = 0; i < 4; i++) view.setUint8(i, PLUGINS_MAGIC[i]);
  view.setUint8(4, CODEC_VERSION);
  let flags = 0;
  if (s.activeTab === "installed") flags |= PLUGINS_FLAG_INSTALLED_TAB;
  if (s.filterMenuOpen) flags |= PLUGINS_FLAG_FILTER_MENU_OPEN;
  view.setUint8(5, flags);
  view.setUint16(6, s.activeFeaturedIndex, false);

  let offset = 8;
  offset = writeString(view, bytes, offset, searchBytes);
  offset = writeString(view, bytes, offset, selectedCatBytes);

  view.setUint16(offset, catRecords.length, false);
  offset += 2;
  for (const c of catRecords) {
    offset = writeString(view, bytes, offset, c.id);
    offset = writeString(view, bytes, offset, c.label);
  }

  view.setUint16(offset, featuredRecords.length, false);
  offset += 2;
  for (const f of featuredRecords) {
    offset = writePluginRecord(view, bytes, offset, f);
  }

  view.setUint16(offset, pluginRecords.length, false);
  offset += 2;
  for (const p of pluginRecords) {
    offset = writePluginRecord(view, bytes, offset, p);
  }

  return buffer;
}

export function decodeBinaryPluginsState(input) {
  const bytes = toUint8Array(input);
  if (bytes.byteLength < 8) {
    throw new RangeError(`Binary plugins buffer too short: ${bytes.byteLength} < 8`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < 4; i++) {
    if (view.getUint8(i) !== PLUGINS_MAGIC[i]) {
      throw new Error("Invalid binary plugins magic header");
    }
  }
  const version = view.getUint8(4);
  if (version !== CODEC_VERSION) {
    throw new Error(`Unsupported binary plugins version: ${version}`);
  }
  const flags = view.getUint8(5);
  const activeFeaturedIndex = view.getUint16(6, false);

  const cursor = { offset: 8 };
  const searchQuery = readString(view, bytes, cursor);
  const selectedCategory = readString(view, bytes, cursor);

  if (cursor.offset + 2 > bytes.byteLength) throw new RangeError("Truncated categories count");
  const catCount = view.getUint16(cursor.offset, false);
  cursor.offset += 2;
  const categories = [];
  for (let i = 0; i < catCount; i++) {
    const id = readString(view, bytes, cursor);
    const label = readString(view, bytes, cursor);
    categories.push({ id, label });
  }

  if (cursor.offset + 2 > bytes.byteLength) throw new RangeError("Truncated featured count");
  const featuredCount = view.getUint16(cursor.offset, false);
  cursor.offset += 2;
  const featured = [];
  for (let i = 0; i < featuredCount; i++) {
    featured.push(readPluginRecord(view, bytes, cursor));
  }

  if (cursor.offset + 2 > bytes.byteLength) throw new RangeError("Truncated plugins count");
  const pluginCount = view.getUint16(cursor.offset, false);
  cursor.offset += 2;
  const plugins = [];
  for (let i = 0; i < pluginCount; i++) {
    plugins.push(readPluginRecord(view, bytes, cursor));
  }

  return {
    activeTab: (flags & PLUGINS_FLAG_INSTALLED_TAB) !== 0 ? "installed" : "browse",
    searchQuery,
    selectedCategory,
    filterMenuOpen: (flags & PLUGINS_FLAG_FILTER_MENU_OPEN) !== 0,
    activeFeaturedIndex,
    categories,
    featured,
    plugins,
  };
}

export function encodeBinaryAutomationsState(state = {}) {
  const s = normalizeAutomationsState(state);
  const searchBytes = encodeStringBytes(s.searchQuery);
  const optionBytes = s.pendingOptionNames.map(encodeStringBytes);
  const autoRecords = s.automations.map((a) => {
    const fields = [
      encodeStringBytes(a.id),
      encodeStringBytes(a.name),
      encodeStringBytes(a.group),
      encodeStringBytes(a.scheduleSummary),
      encodeStringBytes(a.projectName),
      encodeStringBytes(a.nextRunLabel),
      encodeStringBytes(a.lastRunLabel),
      encodeStringBytes(a.lastRunError),
    ];
    let flags = 0;
    if (a.enabled) flags |= AUTO_ITEM_FLAG_ENABLED;
    if (a.isScheduled) flags |= AUTO_ITEM_FLAG_SCHEDULED;
    if (a.isStarting) flags |= AUTO_ITEM_FLAG_STARTING;
    if (a.isRunning) flags |= AUTO_ITEM_FLAG_RUNNING;
    if (a.isCloud) flags |= AUTO_ITEM_FLAG_CLOUD;
    let byteLen = 1;
    for (const f of fields) byteLen += 2 + f.length;
    return { flags, fields, byteLen };
  });

  let totalBytes = 6 + 2 + searchBytes.length + 2 + 2;
  for (const o of optionBytes) totalBytes += 2 + o.length;
  for (const r of autoRecords) totalBytes += r.byteLen;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  for (let i = 0; i < 4; i++) view.setUint8(i, AUTOMATIONS_MAGIC[i]);
  view.setUint8(4, CODEC_VERSION);
  let flags = 0;
  if (s.showConnectBanner) flags |= AUTO_FLAG_CONNECT_BANNER;
  if (s.isAuthorizingCredentials) flags |= AUTO_FLAG_AUTHORIZING;
  if (s.showSetupInChatCard) flags |= AUTO_FLAG_SETUP_CHAT_CARD;
  if (s.canCreateNew) flags |= AUTO_FLAG_CAN_CREATE_NEW;
  view.setUint8(5, flags);

  let offset = 6;
  offset = writeString(view, bytes, offset, searchBytes);

  view.setUint16(offset, optionBytes.length, false);
  offset += 2;
  for (const o of optionBytes) {
    offset = writeString(view, bytes, offset, o);
  }

  view.setUint16(offset, autoRecords.length, false);
  offset += 2;
  for (const r of autoRecords) {
    view.setUint8(offset, r.flags);
    offset += 1;
    for (const f of r.fields) {
      offset = writeString(view, bytes, offset, f);
    }
  }

  return buffer;
}

export function decodeBinaryAutomationsState(input) {
  const bytes = toUint8Array(input);
  if (bytes.byteLength < 6) {
    throw new RangeError(`Binary automations buffer too short: ${bytes.byteLength} < 6`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < 4; i++) {
    if (view.getUint8(i) !== AUTOMATIONS_MAGIC[i]) {
      throw new Error("Invalid binary automations magic header");
    }
  }
  const version = view.getUint8(4);
  if (version !== CODEC_VERSION) {
    throw new Error(`Unsupported binary automations version: ${version}`);
  }
  const flags = view.getUint8(5);
  const cursor = { offset: 6 };
  const searchQuery = readString(view, bytes, cursor);

  if (cursor.offset + 2 > bytes.byteLength) throw new RangeError("Truncated pending options count");
  const optCount = view.getUint16(cursor.offset, false);
  cursor.offset += 2;
  const pendingOptionNames = [];
  for (let i = 0; i < optCount; i++) {
    pendingOptionNames.push(readString(view, bytes, cursor));
  }

  if (cursor.offset + 2 > bytes.byteLength) throw new RangeError("Truncated automations count");
  const autoCount = view.getUint16(cursor.offset, false);
  cursor.offset += 2;
  const automations = [];
  for (let i = 0; i < autoCount; i++) {
    if (cursor.offset + 1 > bytes.byteLength) throw new RangeError("Truncated automation item flags");
    const itemFlags = view.getUint8(cursor.offset);
    cursor.offset += 1;
    automations.push({
      id: readString(view, bytes, cursor),
      name: readString(view, bytes, cursor),
      group: readString(view, bytes, cursor),
      scheduleSummary: readString(view, bytes, cursor),
      projectName: readString(view, bytes, cursor),
      nextRunLabel: readString(view, bytes, cursor),
      lastRunLabel: readString(view, bytes, cursor),
      lastRunError: readString(view, bytes, cursor),
      enabled: (itemFlags & AUTO_ITEM_FLAG_ENABLED) !== 0,
      isScheduled: (itemFlags & AUTO_ITEM_FLAG_SCHEDULED) !== 0,
      isStarting: (itemFlags & AUTO_ITEM_FLAG_STARTING) !== 0,
      isRunning: (itemFlags & AUTO_ITEM_FLAG_RUNNING) !== 0,
      isCloud: (itemFlags & AUTO_ITEM_FLAG_CLOUD) !== 0,
    });
  }

  return {
    showConnectBanner: (flags & AUTO_FLAG_CONNECT_BANNER) !== 0,
    isAuthorizingCredentials: (flags & AUTO_FLAG_AUTHORIZING) !== 0,
    showSetupInChatCard: (flags & AUTO_FLAG_SETUP_CHAT_CARD) !== 0,
    canCreateNew: (flags & AUTO_FLAG_CAN_CREATE_NEW) !== 0,
    searchQuery,
    pendingOptionNames,
    automations,
  };
}
