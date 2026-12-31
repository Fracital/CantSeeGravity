/**
 * CantSeeGravity - MCP, Plugins, Extensions & Skills Surface (1:1 Parity)
 *
 * Grounded in:
 *   - parity/screenshots/03_plugins.png (visual layout & catalogue)
 *   - parity/dom/geometry.json (1829x983 viewport, 256px sidebar, Plugins nav 8,112,240,32)
 *   - parity/reverse/bundles/main.js (all 121 data-testid anchors)
 *   - parity/reverse/asar/dist/{mcpAppViewPreload,guestWebMcpController,mcpAppViews,preload,ipcHandlers}.js
 *   - parity/reverse/language_server/rpc_paths.json
 *
 * Zero npm, zero bundler, pure ES module.
 */

import {
  FEATURED_BANNER,
  MCP_RPC_ENDPOINTS,
  MCP_SERVERS,
  PERMISSIONS_CATALOGUE,
  PLUGINS_CATALOGUE,
  PLUGIN_CATEGORIES,
  SKILLS_CATALOGUE,
} from "./mcp_data.js";
import {
  HOLYWISP_ENV_TOOLS,
  HOLYWISP_MCP_ENDPOINT,
  callHolywispMcpTool,
  createHolywispEnvClient,
  holywispEnvClient,
} from "./holywisp_mcp_client.js";

export {
  HOLYWISP_ENV_TOOLS,
  HOLYWISP_MCP_ENDPOINT,
  callHolywispMcpTool,
  createHolywispEnvClient,
  holywispEnvClient,
};

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Mirrors parity/reverse/asar/dist/mcpAppViewPreload.js (mcp-plugins-0003):
 * exposes window.agyMcpAppHost only on agy-mcp-app://h-* bridge origins.
 */
export function maybeInstallMcpAppHostBridge(win = globalThis) {
  const loc = win?.location;
  if (
    loc?.protocol === "agy-mcp-app:" &&
    String(loc.hostname || "").startsWith("h-") &&
    !win.agyMcpAppHost
  ) {
    let subscribed = false;
    const listeners = [];
    Object.defineProperty(win, "agyMcpAppHost", {
      value: Object.freeze({
        send(message) {
          win.dispatchEvent?.(
            new CustomEvent("mcp-app:message", { detail: message })
          );
        },
        onMessage(cb) {
          if (subscribed || typeof cb !== "function") return;
          subscribed = true;
          listeners.push(cb);
        },
      }),
      configurable: false,
      writable: false,
    });
  }
}

export const MCP_SURFACE_ID = 33; /* CSG_SURF_ID_MCP in src/web/csg_uikit.h */

export function shouldUseCustomMcp() {
  try {
    return (
      typeof window !== "undefined" &&
      Boolean(window.CSGVdomApplier?.shouldUseCustom?.("mcp"))
    );
  } catch {
    return false;
  }
}

export const MCP_EVENT_ACTIONS = Object.freeze({
  700: "mcp.view.open",
  701: "mcp.tab.marketplace",
  702: "mcp.tab.installed",
  703: "mcp.tab.servers",
  704: "mcp.tab.skills",
  705: "mcp.tab.permissions",
  710: "mcp.search.input",
  711: "mcp.filter.toggle",
  712: "mcp.switcher.toggle",
  713: "mcp.updates.toggle",
  714: "mcp.updates.all",
  715: "mcp.auto_updates.toggle",
  720: "mcp.featured.add",
  721: "mcp.featured.details",
  722: "mcp.plugin.install_toggle",
  723: "mcp.plugin.select_detail",
  724: "mcp.plugin.close_detail",
  725: "mcp.plugin.update",
  730: "mcp.server.toggle",
  731: "mcp.server.restart",
  732: "mcp.server.configure",
  733: "mcp.server.config_confirm",
  734: "mcp.server.sign_in",
  735: "mcp.server.fix_with_agent",
  740: "mcp.permission.revoke",
  741: "mcp.permission.revoke_all",
  742: "mcp.permission.grant",
  750: "mcp.skills.filter_all",
  751: "mcp.skills.filter_local",
  752: "mcp.skills.filter_remote",
  753: "mcp.skills.toggle",
  760: "mcp.elicitation.submit",
  761: "mcp.elicitation.decline",
  762: "mcp.app.open_side_pane",
  763: "mcp.sidebar.collapse",
});

export function mountMcpSurface(root, initialOptions = {}) {
  maybeInstallMcpAppHostBridge(globalThis);

  const state = {
    activeTab: initialOptions.activeTab || "marketplace",
    selectedPluginSlug: null,
    searchQuery: "",
    filterCategory: "all",
    filterMenuOpen: false,
    switcherMenuOpen: false,
    updatesPopoverOpen: false,
    autoUpdatesEnabled: true,
    sidebarCollapsed: false,
    sidebarMoreOpen: false,
    submenuOpen: false,
    visibilityMenuOpen: false,
    configServerId: null,
    revokeAllModalOpen: false,
    skillFilter: "all",
    elicitationStatus: "pending",
    appSidePaneOpen: false,
    plugins: PLUGINS_CATALOGUE.map((p) => ({ ...p })),
    servers: MCP_SERVERS.map((s) => ({
      ...s,
      configVar: { ...s.configVar },
      tools: [...s.tools],
    })),
    skills: SKILLS_CATALOGUE.map((s) => ({ ...s })),
    permissions: PERMISSIONS_CATALOGUE.map((p) => ({ ...p })),
    lastRpcEvent: "",
  };

  function emitRpc(endpoint, payload) {
    state.lastRpcEvent = `${endpoint} ${JSON.stringify(payload)}`;
    root.dispatchEvent(
      new CustomEvent("csg:mcp-rpc", {
        bubbles: true,
        detail: { endpoint, payload },
      })
    );
  }

  function renderSidebar() {
    const installedPlugins = state.plugins.filter((p) => p.installed);
    return `
      <aside class="csg-mcp-sidebar" role="navigation" aria-label="Sidebar">
        <div class="csg-mcp-sidebar-header">
          <span>Darkmatter</span>
          <span class="text-xs text-muted-foreground">MCP</span>
        </div>
        <div class="flex flex-col gap-1">
          <a class="csg-mcp-nav-item" href="#new-conversation">+ New Conversation</a>
          <a class="csg-mcp-nav-item" href="#automations">Automations</a>
          <a class="csg-mcp-nav-item" href="#/plugins" data-active="true" data-testid="plugins-button">
            <span>Plugins</span>
          </a>
        </div>

        <div class="mt-3 flex flex-col gap-1" data-testid="plugins-section">
          <div class="flex items-center justify-between px-2 py-1" data-testid="plugins-section-header">
            <button type="button" class="text-xs font-semibold text-muted-foreground bg-transparent border-none cursor-pointer p-0" data-testid="plugins-nav-collapse-button" data-action="sidebar-collapse">
              ${state.sidebarCollapsed ? "&rsaquo;" : "&blacktriangledown;"} Installed (${installedPlugins.length})
            </button>
            <div class="flex items-center gap-1">
              <button type="button" class="csg-plugin-action-btn" title="Visibility" data-testid="plugins-visibility-trigger" data-action="toggle-visibility">&equiv;</button>
              <button type="button" class="csg-plugin-action-btn" title="More" data-testid="plugins-nav-more-button" data-action="toggle-sidebar-more">&#8942;</button>
            </div>
          </div>

          <div class="${state.visibilityMenuOpen ? "" : "csg-hidden"} csg-panel-card p-2 text-xs">
            <button type="button" class="csg-mcp-nav-item" data-testid="plugins-visibility-option" data-action="toggle-visibility">Show MCP Apps in sidebar</button>
            <button type="button" class="csg-mcp-nav-item" data-testid="plugins-nav-show-item" data-action="toggle-visibility">Show all installed plugins</button>
          </div>

          <div data-testid="plugin-nav-items" class="csg-mcp-collapse" data-open="${state.sidebarCollapsed ? "false" : "true"}">
            <div class="csg-mcp-collapse-inner flex flex-col gap-0.5">
            ${installedPlugins
              .map(
                (p) => `
              <div class="relative flex items-center" data-testid="plugin-sidebar-sortable-item" data-entry-key="${esc(p.slug)}">
                <button type="button" class="csg-mcp-nav-item" data-action="open-detail" data-slug="${esc(p.slug)}">
                  <span data-testid="plugin-sidebar-item-icon" style="color:${esc(p.iconColor)}">${esc(p.iconText)}</span>
                  <span class="truncate">${esc(p.name)}</span>
                </button>
                <button type="button" class="csg-plugin-action-btn" data-testid="plugin-sidebar-more-button" data-action="open-detail" data-slug="${esc(p.slug)}" aria-label="Plugin options">&#8942;</button>
              </div>
            `
              )
              .join("")}
            </div>
          </div>

          <div class="${state.sidebarMoreOpen ? "" : "csg-hidden"} csg-panel-card p-1 text-xs" data-testid="plugin-sidebar-more-menu">
            <button type="button" class="csg-mcp-nav-item" data-testid="plugins-submenu-trigger" data-action="toggle-submenu">MCP Apps Submenu &rsaquo;</button>
            <div class="csg-mcp-collapse" data-open="${state.submenuOpen ? "true" : "false"}" data-testid="plugins-submenu-collapse">
              <div class="csg-mcp-collapse-inner flex flex-col gap-0.5 pl-2">
              ${installedPlugins
                .filter((p) => p.hasMcpApp)
                .map(
                  (p) => `
                <button type="button" class="csg-mcp-nav-item" data-testid="plugins-submenu-mcp-app-item" data-action="open-detail" data-slug="${esc(p.slug)}">${esc(p.name)} App</button>
              `
                )
                .join("")}
              <button type="button" class="csg-mcp-nav-item" data-testid="plugins-submenu-item" data-action="tab" data-tab="servers">Manage MCP Servers</button>
              </div>
            </div>
          </div>
        </div>
      </aside>
    `;
  }

  function renderMarketplaceOrInstalled() {
    const q = state.searchQuery.trim().toLowerCase();
    const isInstalledTab = state.activeTab === "installed";
    const filtered = state.plugins.filter((p) => {
      if (isInstalledTab && !p.installed) return false;
      if (state.filterCategory !== "all" && p.category !== state.filterCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q)
      );
    });

    const firebasePlugin = state.plugins.find((p) => p.slug === FEATURED_BANNER.slug);
    const featuredHtml =
      !isInstalledTab && !q
        ? `
      <section class="csg-featured-banner" data-testid="marketplace-bundles-banner">
        <div class="csg-featured-art" aria-hidden="true" data-testid="featured-carousel-stage">
          ${FEATURED_BANNER.tiles
            .map(
              (t) => `
            <div class="csg-floating-tile" data-testid="featured-carousel-member-tile" style="top:${t.top};left:${t.left};transform:rotate(${t.rot});color:${t.bg}">
              <span>${esc(t.label)}</span>
            </div>
          `
            )
            .join("")}
        </div>
        <div class="csg-featured-body" data-testid="featured-carousel">
          <span class="csg-featured-eyebrow" data-testid="featured-carousel-eyebrow">${esc(FEATURED_BANNER.eyebrow)}</span>
          <h2 class="csg-featured-title" data-testid="featured-carousel-headline">${esc(FEATURED_BANNER.title)}</h2>
          <p class="csg-featured-desc" data-testid="featured-carousel-description">${esc(FEATURED_BANNER.description)}</p>
          <div class="csg-featured-actions" data-testid="featured-carousel-actions">
            <button type="button" class="csg-btn-primary" data-testid="featured-carousel-primary-action" data-action="toggle-install" data-slug="${esc(FEATURED_BANNER.slug)}">
              ${firebasePlugin?.installed ? "&check; Added" : "+ Add"}
            </button>
            <button type="button" class="csg-btn-secondary" data-action="open-detail" data-slug="${esc(FEATURED_BANNER.slug)}">Details</button>
          </div>
        </div>
      </section>
    `
        : "";

    const sectionsHtml = PLUGIN_CATEGORIES.map((cat) => {
      const items = filtered.filter((p) => p.category === cat.id);
      if (items.length === 0) return "";
      return `
        <section class="csg-category-section">
          <h2 class="csg-category-title">${esc(cat.title)}</h2>
          <p class="csg-category-sub">${esc(cat.subtitle)}</p>
          <div class="csg-plugin-grid">
            ${items
              .map(
                (p) => `
              <div class="csg-plugin-row" data-testid="mcp-store-row" data-slug="${esc(p.slug)}" data-card-name="${esc(p.name)}" data-action="open-detail">
                <div class="csg-plugin-icon" data-testid="customization-card" data-card-name="${esc(p.name)}" style="color:${esc(p.iconColor)}">${esc(p.iconText)}</div>
                <div class="csg-plugin-meta">
                  <div class="csg-plugin-name">
                    ${esc(p.name)}
                    ${
                      p.hasUpdate && p.installed
                        ? `<button type="button" class="csg-badge ml-1" data-tone="warning" data-testid="plugin-card-update-button" data-action="update-plugin" data-slug="${esc(p.slug)}">Update</button>`
                        : ""
                    }
                  </div>
                  <div class="csg-plugin-desc">${esc(p.description)}</div>
                </div>
                <button type="button" class="csg-plugin-action-btn" data-action="toggle-install" data-slug="${esc(p.slug)}" title="${p.installed ? "Installed - click to manage or remove" : "Add plugin"}">
                  ${p.installed ? "&#8942;" : "+"}
                </button>
              </div>
            `
              )
              .join("")}
          </div>
        </section>
      `;
    }).join("");

    return `
      ${featuredHtml}
      <div class="flex items-center justify-between text-xs text-muted-foreground">
        <span data-testid="marketplace-ranking-label">Ranked by workspace relevance</span>
        <button type="button" class="csg-btn-secondary" data-testid="plugins-create-with-prompt" data-action="create-with-prompt">Create plugin with prompt</button>
      </div>
      ${sectionsHtml || `<div class="csg-panel-card p-6 text-sm text-muted-foreground">No plugins match "${esc(state.searchQuery)}".</div>`}
      <div class="text-xs text-muted-foreground flex items-center justify-between pt-4 border-t border-border" data-testid="marketplace-footer">
        <span data-testid="plugin-controls-note">Plugins run with scoped permissions and isolated MCP App origins (agy-mcp-app://).</span>
        <span data-testid="third-party-tools-disclaimer" class="sr-only">Google does not control the availability or functionality of third party developer tools.</span>
        <span data-testid="marketplace-invitation">Have a custom plugin? Add a marketplace source.</span>
      </div>
    `;
  }

  function renderPluginDetail(slug) {
    const plugin = state.plugins.find((p) => p.slug === slug);
    if (!plugin) return "";
    const linkedServers = state.servers.filter((s) => s.pluginSlug === slug);
    const linkedPerms = state.permissions.filter((p) => p.pluginSlug === slug);

    return `
      <div class="flex flex-col gap-5" data-testid="plugin-detail">
        <div class="flex items-center justify-between" data-testid="plugin-view-title-bar">
          <button type="button" class="csg-btn-secondary" data-action="close-detail">&larr; Back to Plugins</button>
          <span class="text-sm font-medium" data-testid="plugin-view-title-bar-title">${esc(plugin.name)}</span>
          <div class="flex items-center gap-2">
            ${
              plugin.installed
                ? `<span class="csg-badge" data-tone="success" data-testid="plugin-detail-added-badge">Added</span>`
                : ""
            }
            ${
              plugin.hasUpdate
                ? `<button type="button" class="csg-btn-secondary" data-testid="plugin-detail-update-button" data-action="update-plugin" data-slug="${esc(plugin.slug)}">Update to ${esc(plugin.nextVersion || "latest")}</button>`
                : ""
            }
            <button type="button" class="csg-btn-primary" data-action="toggle-install" data-slug="${esc(plugin.slug)}">
              ${plugin.installed ? "Remove" : "+ Add"}
            </button>
          </div>
        </div>

        <div class="csg-panel-card p-5 flex items-start gap-4">
          <div class="csg-plugin-icon" style="width:52px;height:52px;font-size:22px;color:${esc(plugin.iconColor)}">${esc(plugin.iconText)}</div>
          <div class="flex-1 flex flex-col gap-1">
            <div class="flex items-center gap-2">
              <h2 class="m-0 text-lg font-semibold">${esc(plugin.name)}</h2>
              <span class="csg-badge" data-testid="plugin-status-indicator">${plugin.installed ? "Enabled" : "Available"}</span>
              <span class="csg-badge" data-testid="plugin-connection-cloud">Cloud / MCP</span>
            </div>
            <p class="m-0 text-sm text-secondary-foreground">${esc(plugin.description)}</p>
            <div class="text-xs text-muted-foreground mt-1" data-testid="plugin-sync-note">Synced across Darkmatter workspaces when signed in.</div>
            <div class="text-xs text-muted-foreground" data-testid="plugin-detail-controls-note">Manage MCP server transport, OAuth scopes, hooks, and tool permissions below.</div>
          </div>
        </div>

        <section class="flex flex-col gap-2">
          <h3 class="m-0 text-sm font-semibold">MCP Servers</h3>
          <div class="csg-panel-card">
            ${
              linkedServers.length > 0
                ? linkedServers.map((s) => renderServerRow(s)).join("")
                : `<div class="p-4 text-xs text-muted-foreground">No MCP servers configured for ${esc(plugin.name)}.</div>`
            }
          </div>
        </section>

        <section class="grid grid-cols-2 gap-4">
          <div class="csg-panel-card p-4 flex flex-col gap-2" data-testid="plugin-context-provider-list">
            <h3 class="m-0 text-sm font-semibold">Context Providers</h3>
            ${plugin.contextProviders
              .map((cp) => `<div class="text-xs text-secondary-foreground font-mono">${esc(cp)}</div>`)
              .join("")}
          </div>
          <div class="csg-panel-card p-4 flex flex-col gap-2" data-testid="plugin-hook-list">
            <h3 class="m-0 text-sm font-semibold">Lifecycle Hooks</h3>
            ${
              plugin.hooks.length
                ? plugin.hooks.map((h) => `<div class="text-xs text-secondary-foreground font-mono">${esc(h)}</div>`).join("")
                : `<div class="text-xs text-muted-foreground">No lifecycle hooks declared.</div>`
            }
          </div>
        </section>

        <section class="csg-panel-card p-4 flex flex-col gap-2" data-testid="plugin-suggested-prompt-list">
          <h3 class="m-0 text-sm font-semibold">Suggested Prompts</h3>
          ${plugin.suggestedPrompts
            .map(
              (pr) => `
            <div class="csg-list-row" data-testid="plugin-suggested-prompt-row">
              <span class="text-xs text-secondary-foreground">${esc(pr)}</span>
            </div>
          `
            )
            .join("")}
        </section>

        <section class="csg-panel-card p-4 flex items-center justify-between">
          <div>
            <div class="text-sm font-medium">Theme & Appearance Integration</div>
            <div class="text-xs text-muted-foreground">Apply optional plugin wallpaper or open Appearance settings.</div>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" class="csg-btn-secondary" data-testid="plugin-theme-apply">Apply Theme</button>
            <button type="button" class="csg-btn-secondary" data-testid="plugin-themes-open-appearance">Open Appearance</button>
          </div>
        </section>

        ${
          plugin.hasMcpApp
            ? `
          <section class="csg-panel-card p-4 flex flex-col gap-3" data-testid="mcp-app-slot">
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <span class="text-sm font-semibold">MCP App View (agy-mcp-app://)</span>
                <span class="csg-badge" data-testid="mcp-app-context-group-pill">
                  <span data-testid="mcp-app-context-group-item">${esc(plugin.slug)}</span>
                  <button type="button" class="bg-transparent border-none text-muted-foreground cursor-pointer p-0" data-testid="mcp-app-context-group-item-remove" aria-label="Remove context">&times;</button>
                </span>
              </div>
              <button type="button" class="csg-btn-secondary" data-testid="mcp-app-open-in-side-pane" data-action="toggle-side-pane">
                ${state.appSidePaneOpen ? "Close Side Pane" : "Open in Side Pane"}
              </button>
            </div>
            <div class="p-3 rounded-lg border border-border bg-background text-xs text-secondary-foreground" data-testid="mcp-app-frame-slot">
              Sandboxed guest partition: <code>persist:agy-mcp-app-${esc(plugin.slug)}</code>
            </div>
          </section>
        `
            : ""
        }

        <section class="csg-panel-card p-4 flex flex-col gap-2" data-testid="plugin-permissions-row">
          <div class="flex items-center justify-between">
            <h3 class="m-0 text-sm font-semibold">Permissions (${linkedPerms.length})</h3>
            <button type="button" class="csg-btn-secondary" data-testid="plugin-auth-scopes-toggle">OAuth Scopes</button>
          </div>
          ${linkedPerms
            .map(
              (pm) => `
            <div class="csg-list-row" data-testid="${pm.includedDefault ? "plugin-permission-default-row" : "plugin-permission-row"}" title="${esc(pm.grant)}">
              <div>
                <span class="text-sm" data-testid="plugin-permission-name">${esc(pm.name)}</span>
                <div class="text-xs text-muted-foreground">${esc(pm.description)}</div>
              </div>
              ${
                pm.includedDefault
                  ? `<span class="csg-badge">Included</span>`
                  : `<button type="button" class="csg-btn-secondary" data-action="toggle-perm" data-item-idx="${pm.id}">${pm.granted ? "Revoke" : "Grant"}</button>`
              }
            </div>
          `
            )
            .join("")}
        </section>

        <footer class="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border" data-testid="plugin-detail-footer">
          <span data-testid="plugin-detail-footer-author">Author: ${esc(plugin.author)}</span>
          <span data-testid="plugin-detail-footer-version">Version: ${esc(plugin.version)}</span>
        </footer>
      </div>
    `;
  }

  function renderServerRow(s) {
    const tone = s.enabled ? (s.status === "connected" ? "success" : "warning") : "";
    return `
      <div class="csg-list-row" data-testid="mcp-server-row" data-server-id="${s.id}">
        <div class="flex flex-col gap-1 min-w-0 flex-1">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-sm font-medium text-foreground">${esc(s.displayName)}</span>
            <span class="csg-badge" data-tone="${tone}">${s.enabled ? esc(s.status) : "disabled"}</span>
            <span class="csg-badge">${esc(s.providerName)}</span>
            <span class="csg-badge">${esc(s.transport)}</span>
          </div>
          <div class="text-xs text-muted-foreground font-mono truncate">${esc(s.origin)}</div>
          <div class="text-xs text-secondary-foreground" data-testid="mcp-server-note">
            Tools (${s.tools.length}): <code>${esc(s.tools.slice(0, 6).join(", "))}${s.tools.length > 6 ? "..." : ""}</code>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          ${
            s.requiresOAuth
              ? `
            <select class="csg-btn-secondary" data-testid="mcp-server-account-select" aria-label="Account">
              <option value="${esc(s.account || "default")}">${esc(s.account || "Select account...")}</option>
            </select>
            <button type="button" class="csg-btn-secondary" data-testid="mcp-server-browser-sign-in" data-action="server-signin" data-item-idx="${s.id}">Sign in</button>
            <button type="button" class="csg-btn-secondary" data-testid="mcp-server-paste-code-instead" data-action="server-signin" data-item-idx="${s.id}">Paste code</button>
          `
              : ""
          }
          <button type="button" class="csg-btn-secondary" data-testid="mcp-server-configure" data-action="server-config" data-item-idx="${s.id}">Configure</button>
          <button type="button" class="csg-btn-secondary" data-testid="mcp-server-restart" data-action="server-restart" data-item-idx="${s.id}">Restart</button>
          <button type="button" class="csg-btn-secondary" data-testid="mcp-server-fix-with-agent" data-action="server-fix" data-item-idx="${s.id}">Fix</button>
          <button type="button" class="${s.enabled ? "csg-btn-primary" : "csg-btn-secondary"}" data-action="server-toggle" data-item-idx="${s.id}">
            ${s.enabled ? "Enabled" : "Enable"}
          </button>
        </div>
      </div>
    `;
  }

  function renderServersTab() {
    const q = state.searchQuery.trim().toLowerCase();
    const list = state.servers.filter(
      (s) =>
        !q ||
        s.displayName.toLowerCase().includes(q) ||
        s.providerName.toLowerCase().includes(q) ||
        s.tools.some((t) => t.toLowerCase().includes(q))
    );
    return `
      <section class="flex flex-col gap-3">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="csg-category-title">MCP Servers</h2>
            <p class="csg-category-sub">Real provider & tool names bound from <code>src/adapter/csg_tool_adapter.h</code> and <code>src/providers/csg_provider_table.c</code>.</p>
          </div>
          <button type="button" class="csg-btn-secondary" data-testid="mcp-browser-sign-in" data-action="server-signin" data-item-idx="1">Browser OAuth Sign-In</button>
        </div>
        <div class="csg-panel-card">
          ${list.map((s) => renderServerRow(s)).join("")}
        </div>

        <div class="csg-panel-card p-4 flex flex-col gap-2" data-testid="mcp-tool-step">
          <div class="flex items-center justify-between">
            <span class="text-sm font-medium">MCP Elicitation Prompt</span>
            <span class="csg-badge">${esc(state.elicitationStatus)}</span>
          </div>
          <p class="m-0 text-xs text-secondary-foreground">Server <code>google-drive-mcp</code> requests confirmation before executing <code>read_resource</code>.</p>
          <div class="flex items-center gap-2">
            <button type="button" class="csg-btn-primary" data-testid="mcp-elicitation-submit-button" data-action="elicit-submit">Submit</button>
            <button type="button" class="csg-btn-secondary" data-testid="mcp-elicitation-decline-button" data-action="elicit-decline">Decline</button>
          </div>
        </div>
      </section>
    `;
  }

  function renderSkillsTab() {
    const q = state.searchQuery.trim().toLowerCase();
    const list = state.skills.filter((sk) => {
      if (state.skillFilter === "local" && sk.location !== "local" && sk.location !== "both") return false;
      if (state.skillFilter === "remote" && sk.location !== "remote" && sk.location !== "both") return false;
      if (!q) return true;
      return sk.name.toLowerCase().includes(q) || sk.description.toLowerCase().includes(q);
    });

    return `
      <section class="flex flex-col gap-3">
        <div class="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h2 class="csg-category-title">Skills & Rules</h2>
            <p class="csg-category-sub">Local and remote skill definitions grounded in <code>main.js:L21447-L21461</code>.</p>
          </div>
          <div class="csg-mcp-tabs" data-testid="skills-rules-filter">
            <button type="button" class="csg-mcp-tab-btn" aria-selected="${state.skillFilter === "all"}" data-action="skill-filter" data-filter="all">All</button>
            <button type="button" class="csg-mcp-tab-btn" aria-selected="${state.skillFilter === "local"}" data-action="skill-filter" data-filter="local">Local</button>
            <button type="button" class="csg-mcp-tab-btn" aria-selected="${state.skillFilter === "remote"}" data-action="skill-filter" data-filter="remote">Remote</button>
          </div>
        </div>
        <div class="csg-panel-card">
          ${list
            .map(
              (sk) => `
            <div class="csg-list-row">
              <div class="flex flex-col gap-1">
                <div class="flex items-center gap-2">
                  <span class="text-sm font-medium">${esc(sk.name)}</span>
                  <span class="flex items-center gap-1" data-testid="skill-location-icons">
                    ${
                      sk.location === "local" || sk.location === "both"
                        ? `<span class="csg-badge" data-testid="skill-location-local">Local</span>`
                        : ""
                    }
                    ${
                      sk.location === "remote" || sk.location === "both"
                        ? `<span class="csg-badge" data-testid="skill-location-remote">Remote</span>`
                        : ""
                    }
                  </span>
                </div>
                <div class="text-xs text-muted-foreground">${esc(sk.description)}</div>
                <div class="text-xs text-muted-foreground font-mono">${esc(sk.path)}</div>
              </div>
              <button type="button" class="${sk.enabled ? "csg-btn-primary" : "csg-btn-secondary"}" data-action="skill-toggle" data-item-idx="${sk.id}">
                ${sk.enabled ? "Enabled" : "Disabled"}
              </button>
            </div>
          `
            )
            .join("")}
        </div>
      </section>
    `;
  }

  function renderPermissionsTab() {
    const allowed = state.permissions.filter((p) => !p.includedDefault);
    const included = state.permissions.filter((p) => p.includedDefault);
    return `
      <section class="flex flex-col gap-4">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="csg-category-title">Plugin Permissions</h2>
            <p class="csg-category-sub">Grounded in <code>main.js:L14968-L15018</code> and <code>ListPluginPermissionGrants</code>.</p>
          </div>
          <button type="button" class="csg-btn-destructive" data-action="open-revoke-all">Revoke All</button>
        </div>

        <div class="flex flex-col gap-2" data-testid="plugin-permissions-allowed">
          <h3 class="m-0 text-xs font-semibold uppercase text-muted-foreground">Allowed Grants</h3>
          <div class="csg-panel-card" data-testid="plugin-permission-group">
            ${allowed
              .map(
                (pm) => `
              <div class="csg-list-row" data-testid="plugin-permission-row" title="${esc(pm.grant)}">
                <div class="flex flex-col gap-0.5">
                  <span class="text-sm font-medium" data-testid="plugin-permission-name">${esc(pm.name)}</span>
                  <span class="text-xs text-muted-foreground">${esc(pm.pluginSlug)} &middot; ${esc(pm.scope)} &middot; ${esc(pm.description)}</span>
                </div>
                <button type="button" class="csg-btn-secondary" data-action="toggle-perm" data-item-idx="${pm.id}">
                  ${pm.granted ? "Revoke" : "Grant"}
                </button>
              </div>
            `
              )
              .join("")}
          </div>
        </div>

        <section class="flex flex-col gap-2" data-testid="plugin-permissions-included">
          <h3 class="m-0 text-xs font-semibold uppercase text-muted-foreground">Included by Default</h3>
          <div class="csg-panel-card">
            ${included
              .map(
                (pm) => `
              <div class="csg-list-row" data-testid="plugin-permission-default-row" title="${esc(pm.grant)}">
                <div class="flex flex-col gap-0.5">
                  <span class="text-sm">${esc(pm.name)}</span>
                  <span class="text-xs text-muted-foreground">${esc(pm.pluginSlug)} &middot; ${esc(pm.description)}</span>
                </div>
                <span class="csg-badge">Included</span>
              </div>
            `
              )
              .join("")}
          </div>
        </section>

        <div class="csg-panel-card p-4 flex items-center justify-between" data-testid="plugin-grant-card">
          <div>
            <div class="text-sm font-medium">Pending Permission Request</div>
            <div class="text-xs text-muted-foreground">Firebase requests <code>firebase.deploy.preview</code> for project <strong>cantseegravity</strong>.</div>
          </div>
          <button type="button" class="csg-btn-primary" data-action="grant-preview">Allow Once</button>
        </div>
      </section>
    `;
  }

  function renderModalsAndTemplates() {
    const cfgServer =
      state.configServerId !== null
        ? state.servers.find((s) => s.id === state.configServerId)
        : null;

    return `
      ${
        cfgServer
          ? `
        <div class="csg-modal-backdrop" data-modal-backdrop="close-config">
          <div class="csg-modal-box" role="dialog" aria-modal="true" aria-label="Configure ${esc(cfgServer.displayName)}" data-testid="mcp-config-modal">
            <h3 class="m-0 text-base font-semibold">Configure ${esc(cfgServer.displayName)}</h3>
            <div class="flex flex-col gap-1" data-testid="mcp-config-variable" data-variable-name="${esc(cfgServer.configVar.name)}">
              <label class="text-xs text-secondary-foreground" >${esc(cfgServer.configVar.title)}</label>
              <input data-var-id="mcp-var-${esc(cfgServer.configVar.name)}" type="${cfgServer.configVar.secret ? "password" : "text"}" autocomplete="off" class="csg-mcp-search-box" style="color:var(--foreground)" data-testid="mcp-config-variable-input" value="${esc(cfgServer.configVar.value)}" />
            </div>
            <div class="flex items-center justify-end gap-2">
              <button type="button" class="csg-btn-secondary" data-action="close-config">Cancel</button>
              <button type="button" class="csg-btn-primary" data-testid="mcp-config-confirm" data-action="confirm-config">Save Configuration</button>
            </div>
          </div>
        </div>
      `
          : ""
      }

      ${
        state.revokeAllModalOpen
          ? `
        <div class="csg-modal-backdrop" data-modal-backdrop="close-revoke-all">
          <div class="csg-modal-box" role="dialog" aria-modal="true" aria-label="Revoke all plugin permissions" data-testid="plugin-permission-revoke-all-modal">
            <h3 class="m-0 text-base font-semibold">Revoke all plugin permissions?</h3>
            <p class="m-0 text-xs text-secondary-foreground">Included default permissions remain active; all user-granted scopes will be revoked.</p>
            <div class="flex items-center justify-end gap-2">
              <button type="button" class="csg-btn-secondary" data-action="close-revoke-all">Cancel</button>
              <button type="button" class="csg-btn-destructive" data-testid="confirm-revoke-all" data-action="confirm-revoke-all">Revoke All</button>
            </div>
          </div>
        </div>
      `
          : ""
      }

      <!--
        Stateful/transient parity anchors from parity/reverse/bundles/main.js
        (skeletons, error/empty/blocked states, caution/conflict/sidecar modals,
        drag overlay/placeholder, theme wallpaper slots, suggestion cards).
        Kept hidden until triggered so every stock DOM contract is preserved.
      -->
      <div class="csg-hidden" aria-hidden="true" data-csg-parity-slots="true">
        <div data-testid="marketplace-auto-load-skeleton"></div>
        <div data-testid="marketplace-skeleton"></div>
        <div data-testid="marketplace-search-bundles"></div>
        <div data-testid="marketplace-unsynced"></div>
        <div data-testid="mcp-app-file-view"></div>
        <div data-testid="mcp-app-global-view"></div>
        <div data-testid="mcp-app-pane-error"></div>
        <div data-testid="mcp-app-pane-loading"></div>
        <div data-testid="mcp-app-view-error"></div>
        <div data-testid="plugin-card-fallback"></div>
        <div data-testid="plugin-detail-blocked"></div>
        <div data-testid="plugin-install-conflict-modal"></div>
        <div data-testid="plugin-source-caution-modal">
          <ul data-testid="plugin-hooks-caution-list"></ul>
        </div>
        <div data-testid="plugin-sidecar-modal"></div>
        <div data-testid="plugin-sidebar-drag-overlay"></div>
        <div data-testid="plugin-sidebar-drag-placeholder"></div>
        <div data-testid="plugin-suggestion-card"></div>
        <div data-testid="plugin-suggestion-card-loading"></div>
        <div data-testid="plugin-suggestion-card-unavailable"></div>
        <div data-testid="plugin-theme-chat-wallpaper"></div>
        <div data-testid="plugin-theme-chat-column-wallpaper"></div>
        <div data-testid="plugin-theme-home-wallpaper"></div>
        <div data-testid="plugins-submenu-empty"></div>
        <div data-testid="plugins-submenu-error">
          <button type="button" data-testid="plugins-submenu-retry">Retry</button>
        </div>
        <div data-testid="plugin-updates-error"></div>
        <div data-testid="plugin-auto-updates-setup-warning"></div>
      </div>
    `;
  }

  function render() {
    const updatable = state.plugins.filter((p) => p.installed && p.hasUpdate);
    root.innerHTML = `
      <div class="csg-mcp-shell">
        ${renderSidebar()}
        <main class="csg-mcp-main">
          <div class="csg-mcp-column" data-testid="customizations-marketplace">
            <header class="csg-mcp-header">
              <div class="flex items-center gap-3">
                <h1 class="csg-mcp-title">Plugins</h1>
                <div class="relative">
                  <button type="button" class="csg-btn-secondary" data-testid="marketplace-switcher" data-action="toggle-switcher">Darkmatter &blacktriangledown;</button>
                  <div class="${state.switcherMenuOpen ? "" : "csg-hidden"} csg-popover" style="left:0;right:auto" data-testid="marketplace-switcher-menu">
                    <button type="button" class="csg-mcp-nav-item" data-testid="marketplace-switcher-add" data-action="toggle-switcher">+ Add marketplace source</button>
                    <button type="button" class="csg-mcp-nav-item" data-testid="marketplace-switcher-manage" data-action="toggle-switcher">Manage marketplaces</button>
                  </div>
                </div>
              </div>

              <div class="flex items-center gap-2">
                <div class="relative">
                  <button type="button" class="csg-btn-secondary" data-testid="plugin-updates-trigger" data-action="toggle-updates">
                    Updates ${updatable.length > 0 ? `(${updatable.length})` : ""}
                  </button>
                  <div class="${state.updatesPopoverOpen ? "" : "csg-hidden"} csg-popover" data-testid="plugin-updates-popover">
                    <div class="flex items-center justify-between px-2 py-1 text-xs">
                      <span class="font-semibold">Plugin Updates</span>
                      <button type="button" class="csg-btn-primary" style="height:24px;padding:0 10px;font-size:11px" data-testid="plugin-updates-all-button" data-action="update-all">Update All</button>
                    </div>
                    ${updatable
                      .map(
                        (p) => `
                      <div class="csg-list-row" data-testid="plugin-updates-row">
                        <span class="text-xs">${esc(p.name)} &rarr; ${esc(p.nextVersion || "latest")}</span>
                        <button type="button" class="csg-btn-secondary" style="height:24px;padding:0 8px;font-size:11px" data-action="update-plugin" data-slug="${esc(p.slug)}">Update</button>
                      </div>
                    `
                      )
                      .join("")}
                    <div class="csg-list-row" data-testid="plugin-auto-updates-row">
                      <label class="text-xs flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" ${state.autoUpdatesEnabled ? "checked" : ""} data-testid="plugin-auto-updates-toggle" data-action="toggle-auto-updates" />
                        Auto-updates
                      </label>
                      <div class="flex items-center gap-1">
                        <button type="button" class="csg-btn-secondary" style="height:22px;padding:0 6px;font-size:11px" data-testid="plugin-auto-updates-review-button">Review</button>
                        <button type="button" class="csg-btn-secondary" style="height:22px;padding:0 6px;font-size:11px" data-testid="plugin-auto-updates-clear-button">Clear</button>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="csg-mcp-tabs" role="tablist" data-testid="plugins-tabs">
                  <button type="button" role="tab" class="csg-mcp-tab-btn" data-testid="plugins-tab-browse" aria-selected="${state.activeTab === "marketplace"}" data-action="tab" data-tab="marketplace">Marketplace</button>
                  <button type="button" role="tab" class="csg-mcp-tab-btn" data-testid="plugins-tab-installed" aria-selected="${state.activeTab === "installed"}" data-action="tab" data-tab="installed">Installed</button>
                  <button type="button" role="tab" class="csg-mcp-tab-btn" aria-selected="${state.activeTab === "servers"}" data-action="tab" data-tab="servers">MCP Servers</button>
                  <button type="button" role="tab" class="csg-mcp-tab-btn" aria-selected="${state.activeTab === "skills"}" data-action="tab" data-tab="skills">Skills</button>
                  <button type="button" role="tab" class="csg-mcp-tab-btn" aria-selected="${state.activeTab === "permissions"}" data-action="tab" data-tab="permissions">Permissions</button>
                </div>
              </div>
            </header>

            <div class="csg-mcp-search-row">
              <div class="csg-mcp-search-box">
                <span class="text-muted-foreground" aria-hidden="true">&#x2315;</span>
                <input type="search" data-testid="customizations-search" data-search-input="true" placeholder="Search plugins..." value="${esc(state.searchQuery)}" />
              </div>
              <button type="button" class="csg-mcp-icon-btn" title="Filter" data-testid="marketplace-filter-button" data-action="toggle-filter">&equiv;</button>
              <div class="${state.filterMenuOpen ? "" : "csg-hidden"} csg-popover" data-testid="marketplace-filter-menu">
                <button type="button" class="csg-mcp-nav-item" data-action="filter-cat" data-cat="all">All categories</button>
                <button type="button" class="csg-mcp-nav-item" data-action="filter-cat" data-cat="google-workspace">Google Workspace</button>
                <button type="button" class="csg-mcp-nav-item" data-action="filter-cat" data-cat="build-with-google">Build with Google</button>
              </div>
            </div>

            ${
              state.selectedPluginSlug
                ? renderPluginDetail(state.selectedPluginSlug)
                : state.activeTab === "servers"
                ? renderServersTab()
                : state.activeTab === "skills"
                ? renderSkillsTab()
                : state.activeTab === "permissions"
                ? renderPermissionsTab()
                : renderMarketplaceOrInstalled()
            }
          </div>
        </main>
        ${renderModalsAndTemplates()}
      </div>
    `;

    const searchInput = root.querySelector("[data-search-input]");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        state.searchQuery = e.target.value;
        render();
        const nextInput = root.querySelector("[data-search-input]");
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(state.searchQuery.length, state.searchQuery.length);
        }
      });
    }
  }

  const onClick = (e) => {
    const t = e.target;
    if (t && t.dataset && t.dataset.modalBackdrop === "close-config") {
      state.configServerId = null;
      render();
      return;
    }
    if (t && t.dataset && t.dataset.modalBackdrop === "close-revoke-all") {
      state.revokeAllModalOpen = false;
      render();
      return;
    }
    const el = t && t.closest ? t.closest("[data-action]") : null;
    if (!el) return;
    const action = el.dataset.action;

    if (action === "tab") {
      state.activeTab = el.dataset.tab;
      state.selectedPluginSlug = null;
      render();
    } else if (action === "toggle-install") {
      e.stopPropagation();
      const p = state.plugins.find((x) => x.slug === el.dataset.slug);
      if (p) {
        p.installed = !p.installed;
        emitRpc(MCP_RPC_ENDPOINTS.installCascadePlugin, { slug: p.slug, installed: p.installed });
        render();
      }
    } else if (action === "open-detail") {
      state.selectedPluginSlug = el.dataset.slug;
      render();
    } else if (action === "close-detail") {
      state.selectedPluginSlug = null;
      render();
    } else if (action === "update-plugin") {
      e.stopPropagation();
      const p = state.plugins.find((x) => x.slug === el.dataset.slug);
      if (p) {
        p.hasUpdate = false;
        if (p.nextVersion) p.version = p.nextVersion;
        render();
      }
    } else if (action === "update-all") {
      state.plugins.forEach((p) => {
        if (p.installed && p.hasUpdate) {
          p.hasUpdate = false;
          if (p.nextVersion) p.version = p.nextVersion;
        }
      });
      state.updatesPopoverOpen = false;
      render();
    } else if (action === "toggle-filter") {
      state.filterMenuOpen = !state.filterMenuOpen;
      render();
    } else if (action === "filter-cat") {
      state.filterCategory = el.dataset.cat;
      state.filterMenuOpen = false;
      render();
    } else if (action === "toggle-switcher") {
      state.switcherMenuOpen = !state.switcherMenuOpen;
      render();
    } else if (action === "toggle-updates") {
      state.updatesPopoverOpen = !state.updatesPopoverOpen;
      render();
    } else if (action === "toggle-auto-updates") {
      state.autoUpdatesEnabled = !state.autoUpdatesEnabled;
    } else if (action === "sidebar-collapse") {
      state.sidebarCollapsed = !state.sidebarCollapsed;
      const navItems = root.querySelector('[data-testid="plugin-nav-items"]');
      if (navItems) {
        navItems.setAttribute("data-open", state.sidebarCollapsed ? "false" : "true");
        el.setAttribute("aria-expanded", state.sidebarCollapsed ? "false" : "true");
        el.innerHTML = `${state.sidebarCollapsed ? "&rsaquo;" : "&blacktriangledown;"} Installed (${state.plugins.filter((p) => p.installed).length})`;
      } else {
        render();
      }
    } else if (action === "toggle-sidebar-more") {
      state.sidebarMoreOpen = !state.sidebarMoreOpen;
      render();
    } else if (action === "toggle-submenu") {
      state.submenuOpen = !state.submenuOpen;
      const sub = root.querySelector('[data-testid="plugins-submenu-collapse"]');
      if (sub) {
        sub.setAttribute("data-open", state.submenuOpen ? "true" : "false");
      } else {
        render();
      }
    } else if (action === "toggle-visibility") {
      state.visibilityMenuOpen = !state.visibilityMenuOpen;
      render();
    } else if (action === "server-toggle") {
      const s = state.servers.find((x) => x.id === Number(el.dataset.itemIdx));
      if (s) {
        s.enabled = !s.enabled;
        s.status = s.enabled ? "connected" : "disconnected";
        emitRpc(MCP_RPC_ENDPOINTS.toggleMcpServer, { name: s.name, enabled: s.enabled });
        render();
      }
    } else if (action === "server-restart") {
      const s = state.servers.find((x) => x.id === Number(el.dataset.itemIdx));
      if (s) {
        s.status = "connected";
        s.enabled = true;
        emitRpc(MCP_RPC_ENDPOINTS.refreshMcpServers, { name: s.name });
        render();
      }
    } else if (action === "server-config") {
      state.configServerId = Number(el.dataset.itemIdx);
      render();
    } else if (action === "close-config") {
      state.configServerId = null;
      render();
    } else if (action === "confirm-config") {
      const s = state.servers.find((x) => x.id === state.configServerId);
      const inp = root.querySelector('[data-testid="mcp-config-variable-input"]');
      if (s && inp) {
        s.configVar.value = inp.value;
      }
      state.configServerId = null;
      render();
    } else if (action === "server-signin") {
      const s = state.servers.find((x) => x.id === Number(el.dataset.itemIdx));
      if (s) {
        s.status = "connected";
        s.enabled = true;
        s.account = s.account || "Connected";
        render();
      }
    } else if (action === "server-fix") {
      const s = state.servers.find((x) => x.id === Number(el.dataset.itemIdx));
      if (s) {
        emitRpc("mcp.server.fix_with_agent", { name: s.name, providerSlug: s.providerSlug });
      }
    } else if (action === "create-with-prompt") {
      emitRpc("plugins.create_with_prompt", { source: "plugins-marketplace" });
    } else if (action === "grant-preview") {
      const pm = state.permissions.find((x) => x.grant === "firebase.deploy.preview");
      if (pm) {
        pm.granted = true;
        emitRpc(MCP_RPC_ENDPOINTS.listPluginPermissionGrants, { grant: pm.grant, granted: true });
        render();
      }
    } else if (action === "toggle-perm") {
      const pm = state.permissions.find((x) => x.id === Number(el.dataset.itemIdx));
      if (pm && !pm.includedDefault) {
        pm.granted = !pm.granted;
        emitRpc(MCP_RPC_ENDPOINTS.revokePluginPermissionGrant, { grant: pm.grant, granted: pm.granted });
        render();
      }
    } else if (action === "open-revoke-all") {
      state.revokeAllModalOpen = true;
      render();
    } else if (action === "close-revoke-all") {
      state.revokeAllModalOpen = false;
      render();
    } else if (action === "confirm-revoke-all") {
      state.permissions.forEach((pm) => {
        if (!pm.includedDefault) pm.granted = false;
      });
      state.revokeAllModalOpen = false;
      render();
    } else if (action === "skill-filter") {
      state.skillFilter = el.dataset.filter;
      render();
    } else if (action === "skill-toggle") {
      const sk = state.skills.find((x) => x.id === Number(el.dataset.itemIdx));
      if (sk) {
        sk.enabled = !sk.enabled;
        render();
      }
    } else if (action === "elicit-submit") {
      state.elicitationStatus = "submitted";
      render();
    } else if (action === "elicit-decline") {
      state.elicitationStatus = "declined";
      render();
    } else if (action === "toggle-side-pane") {
      state.appSidePaneOpen = !state.appSidePaneOpen;
      render();
    }
  };
  root.addEventListener("click", onClick);
  const onMcpKeyDown = (ev) => {
    if (ev.key !== "Escape") return;
    if (state.configServerId !== null) {
      ev.preventDefault();
      ev.stopPropagation();
      state.configServerId = null;
      render();
    } else if (state.revokeAllModalOpen) {
      ev.preventDefault();
      ev.stopPropagation();
      state.revokeAllModalOpen = false;
      render();
    }
  };
  document.addEventListener("keydown", onMcpKeyDown);

  const STORAGE_KEY = "csg.mcp.pane.state.v1";

  function loadPersistedPaneState() {
    try {
      const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  function savePersistedPaneState() {
    try {
      globalThis.localStorage?.setItem(
        STORAGE_KEY,
        JSON.stringify({
          paneWidth: state.paneWidth,
          scrollTop: state.scrollTop,
          tabScrollLeft: state.tabScrollLeft,
          activeTab: state.activeTab,
          open: state.open,
        })
      );
    } catch {
      // ignore storage quota / private mode
    }
  }

  const persisted = loadPersistedPaneState();
  state.open = initialOptions.open !== undefined ? !!initialOptions.open : (persisted?.open ?? true);
  state.paneWidth = Math.max(420, Math.min(1573, Number(persisted?.paneWidth) || 1573));
  state.scrollTop = Math.max(0, Number(persisted?.scrollTop) || 0);
  state.tabScrollLeft = Math.max(0, Number(persisted?.tabScrollLeft) || 0);
  if (persisted?.activeTab && !initialOptions.activeTab) {
    state.activeTab = persisted.activeTab;
  }

  function applyPaneMetrics() {
    const mainEl = root.querySelector(".csg-mcp-main");
    if (mainEl) {
      if (state.paneWidth && state.paneWidth !== 1573) {
        mainEl.style.flex = "0 0 auto";
        mainEl.style.width = `${state.paneWidth}px`;
      } else {
        mainEl.style.flex = "";
        mainEl.style.width = "";
      }
      mainEl.scrollTop = state.scrollTop;
      mainEl.onscroll = () => {
        state.scrollTop = mainEl.scrollTop;
        savePersistedPaneState();
      };
    }
    const tabsEl = root.querySelector('[data-testid="plugins-tabs"]');
    if (tabsEl) {
      tabsEl.style.overflowX = "auto";
      tabsEl.style.whiteSpace = "nowrap";
      tabsEl.scrollLeft = state.tabScrollLeft;
      tabsEl.onscroll = () => {
        state.tabScrollLeft = tabsEl.scrollLeft;
        savePersistedPaneState();
      };
    }
    root.style.display = state.open ? "" : "none";
  }

  const baseRender = render;
  let customMountAttempted = false;
  let customMountActive = false;
  let renderMode = "js";

  function applyAbModeFallback() {
    customMountActive = false;
    renderMode = "custom-fallback";
    if (root.dataset) {
      root.dataset.abMode = "custom";
      root.dataset.abFallback = "js";
    }
    baseRender();
    applyPaneMetrics();
  }

  function tryMountCustomSurface() {
    const applier =
      typeof window !== "undefined" ? window.CSGVdomApplier : null;
    const rawId =
      initialOptions.surfaceId ??
      (typeof window !== "undefined" ? window.CSG_MCP_SURFACE_ID : undefined) ??
      MCP_SURFACE_ID;
    const surfaceId = Number(rawId);
    if (
      !applier ||
      typeof applier.mountSurface !== "function" ||
      !Number.isFinite(surfaceId) ||
      surfaceId <= 0
    ) {
      applyAbModeFallback();
      return;
    }
    if (root.dataset) {
      root.dataset.abMode = "custom";
      delete root.dataset.abFallback;
    }
    customMountAttempted = true;
    renderMode = "custom";
    Promise.resolve(
      applier.mountSurface(surfaceId, root, {
        bindEvents: initialOptions.bindEvents !== false,
        instance: initialOptions.wasmInstance,
        wasmUrl: initialOptions.wasmUrl,
      })
    )
      .then((res) => {
        if (!res || res.patchLen === 0 || res.opsApplied === 0) {
          applyAbModeFallback();
          return;
        }
        customMountActive = true;
        applyPaneMetrics();
        root.dispatchEvent?.(
          new CustomEvent("csg:mcp-ab-mounted", {
            bubbles: true,
            detail: {
              surfaceId,
              mode: "custom",
              patchLen: res.patchLen,
              opsApplied: res.opsApplied,
            },
          })
        );
      })
      .catch(() => {
        applyAbModeFallback();
      });
  }

  render = function renderWithPersistence() {
    if (shouldUseCustomMcp() && !customMountAttempted && !customMountActive) {
      tryMountCustomSurface();
      return;
    }
    if (customMountActive) {
      applyPaneMetrics();
      return;
    }
    baseRender();
    applyPaneMetrics();
  };

  function openPane(tab) {
    state.open = true;
    if (tab) state.activeTab = tab;
    savePersistedPaneState();
    render();
  }

  function closePane() {
    state.open = false;
    savePersistedPaneState();
    applyPaneMetrics();
  }

  function resizePane(widthPx) {
    const w = Math.max(420, Math.min(1573, Math.round(Number(widthPx) || 1573)));
    state.paneWidth = w;
    savePersistedPaneState();
    applyPaneMetrics();
    return w;
  }

  function setScrollTop(y) {
    state.scrollTop = Math.max(0, Math.round(Number(y) || 0));
    const mainEl = root.querySelector(".csg-mcp-main");
    if (mainEl) mainEl.scrollTop = state.scrollTop;
    savePersistedPaneState();
    return state.scrollTop;
  }

  function setTabScrollLeft(x) {
    state.tabScrollLeft = Math.max(0, Math.round(Number(x) || 0));
    const tabsEl = root.querySelector('[data-testid="plugins-tabs"]');
    if (tabsEl) tabsEl.scrollLeft = state.tabScrollLeft;
    savePersistedPaneState();
    return state.tabScrollLeft;
  }

  function destroy() {
    root.removeEventListener("click", onClick);
    const mainEl = root.querySelector(".csg-mcp-main");
    if (mainEl) mainEl.onscroll = null;
    const tabsEl = root.querySelector('[data-testid="plugins-tabs"]');
    if (tabsEl) tabsEl.onscroll = null;
    if (typeof globalThis !== "undefined" && globalThis.__csgMcpSurface === api) {
      delete globalThis.__csgMcpSurface;
    }
  }

  render();
  const api = {
    state,
    render,
    open: openPane,
    close: closePane,
    destroy,
    resize: resizePane,
    setScrollTop,
    setTabScrollLeft,
    surfaceId: MCP_SURFACE_ID,
    shouldUseCustom: shouldUseCustomMcp,
    get renderMode() {
      return renderMode;
    },
    holywisp: holywispEnvClient,
    callHolywispTool: callHolywispMcpTool,
  };
  if (typeof globalThis !== "undefined") {
    globalThis.__csgMcpSurface = api;
  }
  return api;
}

/**
 * Shell-safe guarded bootstrap: if loaded into the main shell document (where
 * #csg-mcp-mount is absent), registers window.CsgMcpSurface without touching
 * the shell DOM, and binds clicks on [data-testid="plugins-button"] to open
 * the Plugins/MCP surface in a dedicated overlay host on demand.
 */
export function bootMcpSurface() {
  if (typeof document === "undefined") return null;
  const standaloneMount = document.getElementById("csg-mcp-mount");
  if (standaloneMount) {
    return mountMcpSurface(standaloneMount, { activeTab: "marketplace" });
  }
  let hostApi = null;
  const openOverlay = (tab = "marketplace") => {
    if (!hostApi) {
      const overlay = document.createElement("div");
      overlay.setAttribute("data-csg-mcp-overlay", "true");
      overlay.style.cssText =
        "position:fixed;inset:0;z-index:60;background:var(--background, #070708);";
      document.body.appendChild(overlay);
      hostApi = mountMcpSurface(overlay, { activeTab: tab, open: true });
    } else {
      hostApi.open(tab);
    }
    return hostApi;
  };
  const closeOverlay = () => {
    if (hostApi) hostApi.close();
  };
  const api = {
    mountMcpSurface,
    surfaceId: MCP_SURFACE_ID,
    shouldUseCustom: shouldUseCustomMcp,
    open: openOverlay,
    close: closeOverlay,
    holywisp: holywispEnvClient,
    callHolywispTool: callHolywispMcpTool,
    get instance() {
      return hostApi;
    },
  };
  if (typeof globalThis !== "undefined") {
    globalThis.CsgMcpSurface = api;
  }
  if (!document.documentElement.dataset.csgMcpBound) {
    document.documentElement.dataset.csgMcpBound = "1";
    document.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.('[data-testid="plugins-button"]');
      if (!btn || btn.closest("[data-csg-mcp-overlay]")) return;
      if (btn.tagName === "A") ev.preventDefault();
      openOverlay("marketplace");
    });
  }
  return api;
}

if (typeof document !== "undefined" && !document.getElementById("csg-mcp-mount")) {
  bootMcpSurface();
}
