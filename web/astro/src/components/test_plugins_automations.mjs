import assert from "node:assert/strict";
import {
  assertParity,
  extractTextContent,
  loadLiveRipSurface,
  parseHtmlTree,
} from "./parity_harness.mjs";
import {
  decodeBinaryAutomationsState,
  decodeBinaryPluginsState,
  encodeBinaryAutomationsState,
  encodeBinaryPluginsState,
  renderAutomationRowHtml,
  renderAutomationsConnectBannerHtml,
  renderAutomationsSetupChatCardHtml,
  renderAutomationsViewHtml,
  renderPluginCardHtml,
  renderPluginsFeaturedCarouselHtml,
  renderPluginsSearchBarHtml,
  renderPluginsTabsHtml,
  renderPluginsViewHtml,
  sanitizeUrl,
} from "./plugins_automations.mjs";

/* Extra Antigravity Tailwind classes from main.js (installed view, pill filter, connect banner, setup card, list rows) */
const PLUGINS_EXTRA_CLASSES = [
  "gap-8",
  "pl-3",
  "pl-2",
  "pr-1",
  "ml-7",
  "py-8",
  "py-10",
  "py-1.5",
  "py-0.5",
  "px-1.5",
  "px-2",
  "px-3",
  "p-1",
  "h-6",
  "w-4",
  "h-4",
  "w-56",
  "w-full",
  "text-xs",
  "text-primary",
  "bg-primary/10",
  "justify-between",
  "items-start",
  "rotate-90",
  "transition-transform",
  "shadow-sm",
  "agy-button-md",
];

const AUTOMATIONS_EXTRA_CLASSES = [
  "rounded-lg",
  "rounded-xl",
  "rounded-md",
  "rounded-full",
  "rounded-[10px]",
  "border",
  "border-border",
  "border-primary/30",
  "bg-secondary/40",
  "bg-primary/5",
  "bg-primary/10",
  "bg-primary",
  "bg-muted",
  "bg-transparent",
  "text-warning",
  "text-primary",
  "text-primary-foreground",
  "text-error",
  "text-compact",
  "text-sm",
  "hover:opacity-90",
  "hover:bg-muted",
  "hover:bg-secondary",
  "focus-visible:bg-muted",
  "focus-visible:outline-none",
  "shadow-sm",
  "agy-button-sm",
  "agy-button-icon",
  "agy-field",
  "focus-within-ring",
  "no-focus-ring",
  "placeholder:text-placeholder",
  "select-text",
  "relative",
  "absolute",
  "left-2",
  "grow",
  "!pl-7",
  "pr-3",
  "w-full",
  "h-full",
  "h-5",
  "w-9",
  "h-3.5",
  "w-3.5",
  "h-7",
  "w-7",
  "h-8",
  "w-8",
  "mt-0.5",
  "pl-11",
  "px-2.5",
  "px-3",
  "px-4",
  "py-2",
  "py-3.5",
  "py-10",
  "pb-1",
  "pt-5",
  "px-1.5",
  "gap-0.5",
  "gap-1",
  "gap-1.5",
  "gap-3",
  "gap-x-3",
  "gap-y-0.5",
  "gap-y-1",
  "items-start",
  "items-baseline",
  "justify-end",
  "text-left",
  "leading-relaxed",
  "leading-5",
  "leading-[18px]",
  "font-normal",
  "opacity-50",
  "opacity-60",
  "opacity-70",
  "tabular-nums",
  "whitespace-nowrap",
  "truncate",
  "block",
  "contents",
  "hidden",
  "group",
  "grid",
  "min-h-[52px]",
  "col-start-1",
  "col-start-2",
  "col-span-2",
  "row-start-1",
  "row-start-2",
  "translate-x-4",
  "translate-x-0.5",
  "transition-transform",
  "grid-cols-[minmax(0,1fr)_auto]",
  "@container/automation-list",
  "@min-[640px]/sidecars:flex-row",
  "@min-[640px]/sidecars:items-center",
  "@min-[640px]/sidecars:justify-between",
  "@min-[640px]/sidecars:pl-0",
  "@min-[640px]/automation-list:grid",
  "@min-[640px]/automation-list:grid-cols-[minmax(0,1fr)_150px_150px_112px]",
  "@min-[640px]/automation-list:gap-x-4",
  "@min-[640px]/automation-list:gap-y-0",
  "@min-[640px]/automation-list:inline",
  "@min-[640px]/automation-list:contents",
  "@min-[640px]/automation-list:col-start-2",
  "@min-[640px]/automation-list:col-start-3",
  "@min-[640px]/automation-list:col-start-4",
  "@min-[640px]/automation-list:row-start-1",
  "@min-[640px]/automation-list:text-compact",
  "@min-[640px]/automation-list:hidden",
  "@max-[640px]/automation-list:hidden",
  "has-[[aria-expanded=true]]:opacity-100",
  "can-hover:opacity-0",
  "group-hover:opacity-100",
  "group-focus-within:opacity-100",
];

const SAMPLE_PLUGINS_STATE = {
  activeTab: "browse",
  searchQuery: "",
  selectedCategory: "",
  filterMenuOpen: false,
  activeFeaturedIndex: 0,
  categories: [
    { id: "google-workspace", label: "Google Workspace" },
    { id: "build-with-google", label: "Build with Google" },
  ],
  featured: [
    {
      id: "firebase",
      name: "Firebase",
      description: "Prototype, build and run modern apps with Firebase backend and AI infrastructure.",
      icon: "https://www.gstatic.com/images/branding/productlogos/firebase/v9/192px.svg",
      marketplace: "antigravity-plugins-official",
      category: "build-with-google",
      categoryLabel: "Build with Google",
      categoryDescription: "Build on Google developer platforms.",
      installed: false,
      featured: true,
    },
    {
      id: "notion",
      name: "Notion",
      description: "Connect Antigravity to your Notion workspace with the Notion MCP server.",
      icon: "https://www.gstatic.com/antigravity/plugins-partners/notion/logo.svg",
      marketplace: "antigravity-plugins-partners",
      category: "productivity",
      categoryLabel: "Productivity",
      categoryDescription: "Manage notes and files.",
      installed: true,
      featured: true,
    },
  ],
  plugins: [
    {
      id: "gdocs",
      name: "Google Docs",
      description: "Read, draft, and edit docs.",
      icon: "https://www.gstatic.com/images/branding/productlogos/docs_2026/v2/web/192px.svg",
      marketplace: "antigravity-plugins-official",
      category: "google-workspace",
      categoryLabel: "Google Workspace",
      categoryDescription: "Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.",
      installed: false,
      featured: false,
    },
    {
      id: "gdrive",
      name: "Google Drive",
      description: "Search, upload, download, and share files.",
      icon: "https://www.gstatic.com/images/branding/productlogos/drive_2026/v2/web/192px.svg",
      marketplace: "antigravity-plugins-official",
      category: "google-workspace",
      categoryLabel: "Google Workspace",
      categoryDescription: "Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.",
      installed: true,
      featured: false,
    },
    {
      id: "gemini-api",
      name: "Gemini API",
      description: "Build applications and shell workflows with the Gemini API.",
      icon: "https://www.gstatic.com/images/branding/productlogos/gemini_2026/v1/web-96dp/logo_gemini_2026_color_2x_web_96dp.png",
      marketplace: "antigravity-plugins-official",
      category: "build-with-google",
      categoryLabel: "Build with Google",
      categoryDescription: "Build on Google developer platforms, including Android, Chrome, Gemini, and Google Cloud.",
      installed: true,
      featured: false,
    },
  ],
};

const SAMPLE_AUTOMATIONS_STATE = {
  showConnectBanner: true,
  isAuthorizingCredentials: false,
  showSetupInChatCard: true,
  canCreateNew: true,
  searchQuery: "",
  pendingOptionNames: ["Gmail", "Calendar"],
  automations: [
    {
      id: "morning-bug-summary",
      name: "Morning bug summary",
      group: "scheduled",
      scheduleSummary: "Every weekday at 9:00 AM",
      projectName: "cantseegravity",
      nextRunLabel: "Tomorrow, 9:00 AM",
      lastRunLabel: "Today, 9:00 AM",
      lastRunError: "",
      enabled: true,
      isScheduled: true,
      isStarting: false,
      isRunning: false,
      isCloud: false,
    },
    {
      id: "repo-watcher",
      name: "Repo lint watcher",
      group: "live",
      scheduleSummary: "Always on",
      projectName: "cantseegravity",
      nextRunLabel: "",
      lastRunLabel: "Up 3h 14m",
      lastRunError: "",
      enabled: true,
      isScheduled: false,
      isStarting: false,
      isRunning: true,
      isCloud: false,
    },
    {
      id: "nightly-release",
      name: "Nightly release verifier",
      group: "paused",
      scheduleSummary: "Every day at 2:00 AM",
      projectName: "cantseegravity",
      nextRunLabel: "",
      lastRunLabel: "Today, 2:00 AM",
      lastRunError: "Exit code 1 in ctest",
      enabled: false,
      isScheduled: true,
      isStarting: false,
      isRunning: false,
      isCloud: true,
    },
  ],
};

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

/* 1. Verify live_rip references load cleanly */
test("live_rip plugins and automations surfaces load with reference testids", () => {
  const pluginsRef = loadLiveRipSurface("plugins");
  assert.ok(pluginsRef.html.length > 5000, "plugins.html should be non-empty");
  for (const tid of [
    "plugins-tabs",
    "plugins-tab-browse",
    "plugins-tab-installed",
    "customizations-search",
    "marketplace-filter-button",
    "customizations-marketplace",
    "featured-carousel",
    "customization-card",
  ]) {
    assert.ok(pluginsRef.testidSet.has(tid), `plugins reference includes ${tid}`);
  }

  const autoRef = loadLiveRipSurface("automations");
  assert.ok(autoRef.html.length > 1000, "automations.html should be non-empty");
  for (const tid of [
    "sidecars-view",
    "sidecar-create-with-prompt",
    "sidecar-new-button",
    "sidecar-list-empty",
  ]) {
    assert.ok(autoRef.testidSet.has(tid), `automations reference includes ${tid}`);
  }
});

/* 2. Plugins empty state parity against plugins.html */
test("renderPluginsViewHtml empty marketplace and empty installed states pass parity", () => {
  const emptyBrowse = renderPluginsViewHtml({ activeTab: "browse", plugins: [], featured: [] });
  const r1 = assertParity("plugins-empty-browse", emptyBrowse, {
    surface: "plugins",
    expectedRootTag: "div",
    referenceTestids: [
      "plugins-tabs",
      "plugins-tab-browse",
      "plugins-tab-installed",
      "customizations-search",
      "marketplace-filter-button",
      "customizations-marketplace",
    ],
    requiredTestids: ["marketplace-empty"],
    allowedClasses: PLUGINS_EXTRA_CLASSES,
  });
  assert.ok(r1.textContent.includes("No plugins available."));

  const emptyInstalled = renderPluginsViewHtml({ activeTab: "installed", plugins: [] });
  const r2 = assertParity("plugins-empty-installed", emptyInstalled, {
    surface: "plugins",
    expectedRootTag: "div",
    referenceTestids: [
      "plugins-tabs",
      "plugins-tab-browse",
      "plugins-tab-installed",
      "customizations-search",
    ],
    requiredTestids: [
      "customizations-installed",
      "customizations-installed-plugins",
      "customization-section-count",
      "marketplace-invitation",
    ],
    allowedClasses: PLUGINS_EXTRA_CLASSES,
  });
  assert.ok(r2.textContent.includes("No plugins installed yet."));
});

/* 3. Plugins populated marketplace & installed parity */
test("renderPluginsViewHtml populated marketplace and installed states match plugins.html", () => {
  const html = renderPluginsViewHtml(SAMPLE_PLUGINS_STATE);
  const r = assertParity("plugins-populated-marketplace", html, {
    surface: "plugins",
    expectedRootTag: "div",
    referenceTestids: [
      "plugins-tabs",
      "plugins-tab-browse",
      "plugins-tab-installed",
      "customizations-search",
      "marketplace-filter-button",
      "customizations-marketplace",
      "featured-carousel",
      "featured-carousel-stage",
      "featured-carousel-member-tile",
      "featured-carousel-eyebrow",
      "featured-carousel-headline",
      "featured-carousel-description",
      "featured-carousel-actions",
      "featured-carousel-primary-action",
      "customization-card",
    ],
    referenceHtmlContains: [
      'data-testid="plugins-tabs"',
      'data-testid="marketplace-filter-button"',
      'data-testid="featured-carousel"',
      'data-testid="customization-card"',
    ],
    allowedClasses: PLUGINS_EXTRA_CLASSES,
  });
  assert.ok(r.textContent.includes("Firebase"));
  assert.ok(r.textContent.includes("Google Docs"));
  assert.ok(r.textContent.includes("Gemini API"));

  const installedHtml = renderPluginsViewHtml({ ...SAMPLE_PLUGINS_STATE, activeTab: "installed" });
  const rInst = assertParity("plugins-populated-installed", installedHtml, {
    surface: "plugins",
    expectedRootTag: "div",
    requiredTestids: ["customizations-installed", "customizations-installed-plugins", "customization-card"],
    allowedClasses: PLUGINS_EXTRA_CLASSES,
  });
  assert.ok(rInst.textContent.includes("Google Drive"));
  assert.ok(rInst.textContent.includes("Gemini API"));
  assert.ok(!rInst.textContent.includes("Google Docs"), "Uninstalled plugin omitted from Installed tab");
});

/* 4. Plugins filtered state (search + pill filter + menu) */
test("renderPluginsViewHtml filtered state with search and pill category filter", () => {
  const filteredHtml = renderPluginsViewHtml({
    ...SAMPLE_PLUGINS_STATE,
    searchQuery: "Drive",
    selectedCategory: "google-workspace",
    filterMenuOpen: true,
  });
  const r = assertParity("plugins-filtered-pill", filteredHtml, {
    surface: "plugins",
    expectedRootTag: "div",
    requiredTestids: [
      "customizations-search",
      "marketplace-category-chip",
      "marketplace-filter-button",
      "marketplace-filter-menu",
      "marketplace-category-option-google-workspace",
      "customization-card",
    ],
    allowedClasses: PLUGINS_EXTRA_CLASSES,
  });
  assert.ok(r.textContent.includes("Google Drive"));
  assert.ok(!r.textContent.includes("Google Docs"), "Search query filters out non-matching Docs");
  assert.ok(!r.textContent.includes("Gemini API"), "Category filter excludes Build with Google");
  assert.ok(!filteredHtml.includes('data-testid="featured-carousel"'), "Carousel hides while filtered");

  /* Also verify standalone sub-renderers */
  assert.ok(renderPluginsTabsHtml("installed").includes('data-testid="plugins-tab-installed"'));
  assert.ok(renderPluginsSearchBarHtml(SAMPLE_PLUGINS_STATE).includes('data-testid="customizations-search"'));
  assert.ok(renderPluginsFeaturedCarouselHtml(SAMPLE_PLUGINS_STATE.featured, 1).includes("Notion"));
  assert.ok(renderPluginCardHtml(SAMPLE_PLUGINS_STATE.plugins[0]).includes('data-card-name="Google Docs"'));
});

/* 5. Automations empty state verbatim parity against automations.html */
test("renderAutomationsViewHtml empty state matches parity/dom/live_rip/automations.html", () => {
  const html = renderAutomationsViewHtml({
    showConnectBanner: false,
    showSetupInChatCard: false,
    automations: [],
  });
  const r = assertParity("automations-empty", html, {
    surface: "automations",
    expectedRootTag: "div",
    referenceTestids: [
      "sidecars-view",
      "sidecar-create-with-prompt",
      "sidecar-new-button",
      "sidecar-list-empty",
    ],
    referenceHtmlContains: [
      'data-testid="sidecars-view"',
      'data-sidecar-type="automation"',
      'data-testid="sidecar-create-with-prompt"',
      'data-testid="sidecar-new-button"',
      'data-testid="sidecar-list-empty"',
    ],
    allowedClasses: AUTOMATIONS_EXTRA_CLASSES,
  });
  assert.ok(r.textContent.includes("Automations"));
  assert.ok(r.textContent.includes("Create with Prompt"));
  assert.ok(r.textContent.includes("No automations yet"));
});

/* 6. Automations populated state with connect banner, setup-in-chat card, and list rows */
test("renderAutomationsViewHtml populated state with connect banner, setup card, and grouped rows", () => {
  const html = renderAutomationsViewHtml(SAMPLE_AUTOMATIONS_STATE);
  const r = assertParity("automations-populated", html, {
    surface: "automations",
    expectedRootTag: "div",
    referenceTestids: [
      "sidecars-view",
      "sidecar-create-with-prompt",
      "sidecar-new-button",
    ],
    requiredTestids: [
      "remote-automation-oauth-consent-callout",
      "remote-automation-authorize-credentials",
      "remote-automation-chat-card",
      "remote-automation-chat-setup",
      "sidecars-search-input",
      "sidecar-list",
      "automation-group",
      "sidecar-row",
      "automation-name",
      "automation-next-run",
      "automation-last-run",
      "automation-last-run-error",
      "automation-run-now",
      "automation-restart",
      "sidecar-kebab",
      "sidecar-enable-toggle",
    ],
    allowedClasses: AUTOMATIONS_EXTRA_CLASSES,
  });
  assert.ok(r.textContent.includes("Gmail, Calendar"));
  assert.ok(r.textContent.includes("Set up in chat"));
  assert.ok(r.textContent.includes("Morning bug summary"));
  assert.ok(r.textContent.includes("Repo lint watcher"));
  assert.ok(r.textContent.includes("Nightly release verifier"));

  /* Standalone sub-renderers */
  assert.equal(renderAutomationsConnectBannerHtml({ showConnectBanner: false }), "");
  assert.equal(renderAutomationsSetupChatCardHtml({ showSetupInChatCard: false }), "");
  assert.ok(renderAutomationRowHtml(SAMPLE_AUTOMATIONS_STATE.automations[0]).includes('data-sidecar-id="morning-bug-summary"'));
});

/* 7. Automations filtered state (matching + no-match) */
test("renderAutomationsViewHtml filtered state filters rows and shows filtered empty text", () => {
  const matched = renderAutomationsViewHtml({
    ...SAMPLE_AUTOMATIONS_STATE,
    searchQuery: "watcher",
  });
  assertParity("automations-filtered-match", matched, {
    surface: "automations",
    requiredTestids: ["sidecars-search-input", "sidecar-list", "sidecar-row"],
    allowedClasses: AUTOMATIONS_EXTRA_CLASSES,
  });
  const matchedText = extractTextContent(parseHtmlTree(matched));
  assert.ok(matchedText.includes("Repo lint watcher"));
  assert.ok(!matchedText.includes("Morning bug summary"));

  const unmatched = renderAutomationsViewHtml({
    ...SAMPLE_AUTOMATIONS_STATE,
    searchQuery: "nonexistent-xyz",
  });
  const rEmpty = assertParity("automations-filtered-empty", unmatched, {
    surface: "automations",
    requiredTestids: ["sidecars-search-input", "sidecar-list-empty"],
    allowedClasses: AUTOMATIONS_EXTRA_CLASSES,
  });
  assert.ok(rEmpty.textContent.includes('No automations match "nonexistent-xyz".'));
});

/* 8. XSS escaping and URL sanitization */
test("XSS payloads and javascript: URLs are strictly escaped or neutralized", () => {
  assert.equal(sanitizeUrl("javascript:alert(1)"), "");
  assert.equal(sanitizeUrl("  JAVASCRIPT:void(0)"), "");
  assert.equal(sanitizeUrl("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(sanitizeUrl("/assets/icon.svg"), "/assets/icon.svg");
  assert.equal(sanitizeUrl("https://example.com/a.svg"), "https://example.com/a.svg");

  const xss = '<script>alert("x")</script><img src=x onerror="alert(2)"> & \'q\'';
  const pluginXssHtml = renderPluginsViewHtml({
    activeTab: "browse",
    searchQuery: xss,
    selectedCategory: 'cat" onclick="alert(3)',
    filterMenuOpen: true,
    categories: [{ id: 'cat" onclick="alert(3)', label: xss }],
    plugins: [
      {
        id: "evil-id",
        name: xss,
        description: xss,
        icon: "javascript:alert(9)",
        category: 'cat" onclick="alert(3)',
        categoryLabel: xss,
        categoryDescription: xss,
        installed: false,
      },
    ],
  });
  assertParity("xss-plugins", pluginXssHtml, {
    surface: "plugins",
    allowedClasses: PLUGINS_EXTRA_CLASSES,
    xssPayloads: ["<script>", "<img ", 'onerror="alert(2)"', 'onclick="alert(3)"', "javascript:alert(9)"],
  });

  const autoXssHtml = renderAutomationsViewHtml({
    showConnectBanner: true,
    showSetupInChatCard: true,
    searchQuery: "",
    pendingOptionNames: [xss],
    automations: [
      {
        id: 'id" onmouseover="alert(4)',
        name: xss,
        group: "scheduled",
        scheduleSummary: xss,
        projectName: xss,
        nextRunLabel: xss,
        lastRunLabel: xss,
        lastRunError: xss,
        enabled: true,
        isScheduled: true,
      },
    ],
  });
  assertParity("xss-automations", autoXssHtml, {
    surface: "automations",
    allowedClasses: AUTOMATIONS_EXTRA_CLASSES,
    xssPayloads: ["<script>", "<img ", 'onerror="alert(2)"', 'onmouseover="alert(4)"'],
  });
});

/* 9. Compact binary ArrayBuffer/DataView round-trip for Plugins and Automations */
test("binary ArrayBuffer/DataView state codec round-trips Plugins and Automations with zero JSON", () => {
  const pluginCases = [
    {
      activeTab: "browse",
      searchQuery: "",
      selectedCategory: "",
      filterMenuOpen: false,
      activeFeaturedIndex: 0,
      categories: [],
      featured: [],
      plugins: [],
    },
    SAMPLE_PLUGINS_STATE,
    {
      ...SAMPLE_PLUGINS_STATE,
      activeTab: "installed",
      searchQuery: "Gemini <script>&\"'",
      selectedCategory: "build-with-google",
      filterMenuOpen: true,
      activeFeaturedIndex: 1,
    },
  ];

  for (const original of pluginCases) {
    const buf = encodeBinaryPluginsState(original);
    assert.ok(buf instanceof ArrayBuffer, "encodeBinaryPluginsState returns ArrayBuffer");
    const decoded = decodeBinaryPluginsState(buf);
    assert.deepEqual(decoded, original, "Plugins binary round-trip matches exact fields");
    assert.equal(
      renderPluginsViewHtml(decoded),
      renderPluginsViewHtml(original),
      "Rendered Plugins HTML from decoded binary matches original"
    );
  }

  /* Uint8Array view and corruption checks for Plugins */
  const pBuf = encodeBinaryPluginsState(SAMPLE_PLUGINS_STATE);
  assert.deepEqual(decodeBinaryPluginsState(new Uint8Array(pBuf)), SAMPLE_PLUGINS_STATE);
  const pBad = new Uint8Array(pBuf.slice(0));
  pBad[0] = 0x00;
  assert.throws(() => decodeBinaryPluginsState(pBad), /Invalid binary plugins magic/);
  assert.throws(() => decodeBinaryPluginsState(new ArrayBuffer(4)), /too short/);

  const autoCases = [
    {
      showConnectBanner: false,
      isAuthorizingCredentials: false,
      showSetupInChatCard: false,
      canCreateNew: true,
      searchQuery: "",
      pendingOptionNames: [],
      automations: [],
    },
    SAMPLE_AUTOMATIONS_STATE,
    {
      ...SAMPLE_AUTOMATIONS_STATE,
      isAuthorizingCredentials: true,
      canCreateNew: false,
      searchQuery: "Morning & <tag>",
    },
  ];

  for (const original of autoCases) {
    const buf = encodeBinaryAutomationsState(original);
    assert.ok(buf instanceof ArrayBuffer, "encodeBinaryAutomationsState returns ArrayBuffer");
    const decoded = decodeBinaryAutomationsState(buf);
    assert.deepEqual(decoded, original, "Automations binary round-trip matches exact fields");
    assert.equal(
      renderAutomationsViewHtml(decoded),
      renderAutomationsViewHtml(original),
      "Rendered Automations HTML from decoded binary matches original"
    );
  }

  /* Uint8Array view and corruption checks for Automations */
  const aBuf = encodeBinaryAutomationsState(SAMPLE_AUTOMATIONS_STATE);
  assert.deepEqual(decodeBinaryAutomationsState(new Uint8Array(aBuf)), SAMPLE_AUTOMATIONS_STATE);
  const aBad = new Uint8Array(aBuf.slice(0));
  aBad[3] = 0x00;
  assert.throws(() => decodeBinaryAutomationsState(aBad), /Invalid binary automations magic/);
  assert.throws(() => decodeBinaryAutomationsState(new ArrayBuffer(3)), /too short/);
});

console.log(`test_plugins_automations: ${passed}/${passed} passed`);
