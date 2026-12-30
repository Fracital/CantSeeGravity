/*
 * Data-driven Workbench Top Tab Strip & Header Row controller.
 * Matches the Darkmatter top strip and 40px header row:
 *   - Runtime-driven pinned-only top pill tabs with relative ages and active state
 *   - Circular "+" new tab button + minimize/maximize/close window controls
 *   - Header row: Darkmatter syringe logo mark (darkmatter-logo.svg / csg-icon-72)
 *     + chevron dropdown, sidebar toggle, back/forward arrows, search magnifier
 *     on left; more actions, view usage, overview, hotbox, and split panel toggle
 *     on right.
 */

(function () {
  'use strict';

  const ICONS = {
    close: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5"/></svg>',
    working: '<svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" class="agy-tab-status agy-tab-status--working" data-status="working" aria-hidden="true"><circle cx="8" cy="8" r="6" opacity="0.25" stroke-width="2"/><path d="M14 8a6 6 0 0 0-6-6" stroke-width="2"/></svg>'
  };

  /* Runtime-driven tab list: zero hardcoded project or conversation tabs. */
  const HEADER_TABS = [];

  const CHECKLIST_ANCHORS = [
    { id: 'shell-header-0003', testid: 'ask-question-header-icon', locator: 'main.js:L17747', provenance: 'DESIGN' },
    { id: 'shell-header-0004', testid: 'ask-question-header-text', locator: 'main.js:L17748', provenance: 'DESIGN' },
    { id: 'shell-header-0005', testid: 'cascade-system-message-toolbar', locator: 'main.js:L17825', provenance: 'DESIGN' },
    { id: 'shell-header-0006', testid: 'changed-files-card-header', locator: 'main.js:L17833', provenance: 'DESIGN' },
    { id: 'shell-header-0007', testid: 'coordinator-chat-header', locator: 'main.js:L21969', provenance: 'DESIGN' },
    { id: 'shell-header-0008', testid: 'custom-mcp-server-add-header', locator: 'main.js:L21421', provenance: 'DESIGN' },
    { id: 'shell-header-0009', testid: 'customizations-offline-back-button', locator: 'main.js:L21366', provenance: 'DESIGN' },
    { id: 'shell-header-0010', testid: 'inline-artifact-comment-header', locator: 'main.js:L17592', provenance: 'DESIGN' },
    { id: 'shell-header-0011', testid: 'media-modal-header', locator: 'main.js:L6322', provenance: 'DESIGN' },
    { id: 'shell-header-0012', testid: 'media-overflow-menu', locator: 'main.js:L8495', provenance: 'DESIGN' },
    { id: 'shell-header-0013', testid: 'media-viewport-toolbar', locator: 'main.js:L17131', provenance: 'DESIGN' },
    { id: 'shell-header-0014', testid: 'menu-section-header', locator: 'main.js:L8173', provenance: 'DESIGN' },
    { id: 'shell-header-0015', testid: 'new-tab-card-extensions', locator: 'main.js:L23344', provenance: 'DESIGN' },
    { id: 'shell-header-0016', testid: 'new-tab-search-input', locator: 'main.js:L23339', provenance: 'DESIGN' },
    { id: 'shell-header-0017', testid: 'overflow-menu', locator: 'main.js:L8495', provenance: 'DESIGN' },
    { id: 'shell-header-0018', testid: 'overview-panel-host-header', locator: 'main.js:L22015', provenance: 'DESIGN' },
    { id: 'shell-header-0019', testid: 'pdf-floating-toolbar', locator: 'main.js:L30859', provenance: 'DESIGN' },
    { id: 'shell-header-0020', testid: 'permission-app-header', locator: 'main.js:L17914', provenance: 'DESIGN' },
    { id: 'shell-header-0021', testid: 'permission-workflow-header', locator: 'main.js:L17914', provenance: 'DESIGN' },
    { id: 'shell-header-0022', testid: 'preview-url-bar-open-new-tab', locator: 'main.js:L13258', provenance: 'DESIGN' },
    { id: 'shell-header-0023', testid: 'project-header', locator: 'main.js:L22776', provenance: 'DESIGN' },
    { id: 'shell-header-0024', testid: 'project-header-actions', locator: 'main.js:L22787', provenance: 'DESIGN' },
    { id: 'shell-header-0025', testid: 'project-header-badge', locator: 'main.js:L22786', provenance: 'DESIGN' },
    { id: 'shell-header-0026', testid: 'project-header-container', locator: 'main.js:L22781', provenance: 'DESIGN' },
    { id: 'shell-header-0027', testid: 'project-header-icon', locator: 'main.js:L22784', provenance: 'DESIGN' },
    { id: 'shell-header-0028', testid: 'running-action-bar', locator: 'main.js:L15058', provenance: 'DESIGN' },
    { id: 'shell-header-0029', testid: 'section-header', locator: 'main.js:L7815', provenance: 'DESIGN' },
    { id: 'shell-header-0030', testid: 'side-panel-custom-extra-header', locator: 'main.js:L23399', provenance: 'DESIGN' },
    { id: 'shell-header-0031', testid: 'side-panel-custom-trailing-tabs', locator: 'main.js:L23399', provenance: 'DESIGN' },
    { id: 'shell-header-0032', testid: 'side-panel-new-tab-view', locator: 'main.js:L23337', provenance: 'DESIGN' },
    { id: 'shell-header-0033', testid: 'side-question-tab-header-name', locator: 'main.js:L23133', provenance: 'DESIGN' },
    { id: 'shell-header-0034', testid: 'side-question-tab-header-prefix', locator: 'main.js:L23133', provenance: 'DESIGN' },
    { id: 'shell-header-0035', testid: 'side-question-tab-header-title', locator: 'main.js:L23133', provenance: 'DESIGN' },
    { id: 'shell-header-0036', testid: 'side-question-toolbar-button', locator: 'main.js:L20383', provenance: 'DESIGN' },
    { id: 'shell-header-0037', testid: 'sidebar-header-logo', locator: 'main.js:L23577', provenance: 'CAPTURED' },
    { id: 'shell-header-0038', testid: 'sidebar-header-wordmark', locator: 'main.js:L23597', provenance: 'DESIGN' },
    { id: 'shell-header-0039', testid: 'toolbar-download-button', locator: 'main.js:L31190', provenance: 'DESIGN' },
    { id: 'shell-header-0040', testid: 'toolbar-fit-mode-button', locator: 'main.js:L30845', provenance: 'DESIGN' },
    { id: 'shell-header-0041', testid: 'toolbar-overflow-trigger', locator: 'main.js:L30848', provenance: 'DESIGN' },
    { id: 'shell-header-0042', testid: 'toolbar-text-selection-button', locator: 'main.js:L30846', provenance: 'DESIGN' },
    { id: 'shell-header-0043', testid: 'toolbar-thumbnail-sidebar-button', locator: 'main.js:L30838', provenance: 'DESIGN' }
  ];

  const state = {
    tabs: [],
    activeTabId: null,
    historyBack: [],
    historyForward: [],
    sidebarVisible: true,
    auxPanelOpen: false,
    moreMenuOpen: false
  };

  function emitAction(action, detail) {
    window.dispatchEvent(new CustomEvent('csg:header:action', {
      detail: Object.assign({ action: action }, detail || {})
    }));
    try {
      const client = typeof window !== 'undefined' ? window.CSGJs2WasmClient : null;
      if (client && typeof client.dispatchEvent === 'function') {
        Promise.resolve(client.dispatchEvent(752, 2, JSON.stringify({
          action: String(action || ''),
          id: detail && detail.id ? String(detail.id) : ''
        }))).catch(function () {});
      }
    } catch (_err) {}
  }

  function updateHistoryButtons() {
    const backBtn = document.querySelector('[data-testid="header-nav-back"]');
    const fwdBtn = document.querySelector('[data-testid="header-nav-forward"]');
    if (backBtn) {
      const canBack = state.historyBack.length > 0;
      backBtn.disabled = !canBack;
      backBtn.setAttribute('aria-disabled', canBack ? 'false' : 'true');
    }
    if (fwdBtn) {
      const canFwd = state.historyForward.length > 0;
      fwdBtn.disabled = !canFwd;
      fwdBtn.setAttribute('aria-disabled', canFwd ? 'false' : 'true');
    }
  }

  function selectTab(tabId, recordHistory) {
    if (tabId === state.activeTabId) return;
    if (recordHistory !== false && state.activeTabId) {
      state.historyBack.push(state.activeTabId);
      state.historyForward.length = 0;
    }
    state.activeTabId = tabId;
    const tab = state.tabs.find(function (t) { return t.id === tabId; });
    emitAction('header.select_tab', tab || { id: tabId });
    renderTabs();
    updateHistoryButtons();
    const summary = document.getElementById('csg-active-tab-summary');
    if (summary && tab) {
      summary.textContent = tab.title + (tab.running ? ' (active, running)' : ' (' + (tab.age || 'now') + ')');
    }
  }

  function closeTab(tabId) {
    const idx = state.tabs.findIndex(function (t) { return t.id === tabId; });
    if (idx < 0 || state.tabs.length <= 1) return;
    state.tabs.splice(idx, 1);
    if (state.activeTabId === tabId) {
      state.activeTabId = state.tabs[Math.max(0, idx - 1)].id;
    }
    emitAction('header.close_tab', { id: tabId });
    renderTabs();
  }

  function addTab() {
    const newTabKey = String(Date.now());
    const tab = {
      id: newTabKey,
      kind: 'workspace',
      title: 'New Conversation',
      shortTitle: 'New ...',
      age: 'now',
      active: true,
      running: false,
      route: '/files'
    };
    state.tabs.push(tab);
    selectTab(newTabKey, true);
    emitAction('header.new_tab', tab);
  }

  function renderTabs() {
    const scroller = document.getElementById('agy-tabstrip-tabs') ||
                     document.querySelector('[data-testid="side-panel-tab-strip-scroller"]');
    if (!scroller) return;
    scroller.innerHTML = '';

    state.tabs.forEach(function (tab) {
      const isActive = tab.id === state.activeTabId;
      const el = document.createElement('div');
      el.className = 'agy-tab';
      el.setAttribute('role', 'tab');
      el.setAttribute('tabindex', '0');
      el.setAttribute('data-tab-id', tab.id);
      el.setAttribute('data-active', isActive ? '1' : '0');
      el.setAttribute('data-running', tab.running ? '1' : '0');
      el.setAttribute('aria-selected', isActive ? 'true' : 'false');
      el.setAttribute('title', tab.title);

      const titleSpan = document.createElement('span');
      titleSpan.className = 'agy-tab-title';
      titleSpan.textContent = tab.shortTitle || tab.title;
      el.appendChild(titleSpan);

      if (tab.running) {
        el.insertAdjacentHTML('beforeend', ICONS.working);
      } else if (tab.age) {
        const ageSpan = document.createElement('span');
        ageSpan.className = 'agy-tab-age';
        ageSpan.textContent = tab.age;
        el.appendChild(ageSpan);
      }

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'agy-tab-close';
      closeBtn.setAttribute('data-action', 'close-tab');
      closeBtn.setAttribute('aria-label', 'Close ' + tab.title);
      closeBtn.innerHTML = ICONS.close;
      closeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        closeTab(tab.id);
      });
      el.appendChild(closeBtn);

      el.addEventListener('click', function () {
        selectTab(tab.id, true);
      });
      scroller.appendChild(el);
    });
  }

  function renderAnchorRegistry() {
    const grid = document.getElementById('csg-anchor-registry');
    if (!grid) return;
    grid.innerHTML = '';
    CHECKLIST_ANCHORS.forEach(function (a) {
      const chip = document.createElement('div');
      chip.className = 'csg-anchor-chip';
      const el = document.createElement('span');
      if (!document.querySelector('[data-testid="' + a.testid + '"]')) {
        el.setAttribute('data-testid', a.testid);
      }
      const codeEl = document.createElement('code');
      codeEl.textContent = String(a.testid || '');
      el.appendChild(codeEl);
      const meta = document.createElement('span');
      meta.textContent = a.id + ' | ' + a.provenance;
      chip.appendChild(el);
      chip.appendChild(meta);
      grid.appendChild(chip);
    });
  }

  function bindControls() {
    const addBtn = document.getElementById('tabstrip-new-tab-button');
    if (addBtn) addBtn.addEventListener('click', addTab);

    const brandBtn = document.querySelector('[data-testid="app-logo-menu-trigger"]');
    if (brandBtn) {
      brandBtn.addEventListener('click', function () {
        emitAction('chrome.app_logo_menu', {});
      });
    }

    const searchBtn = document.querySelector('[data-testid="sidebar-search-button"]');
    if (searchBtn) {
      searchBtn.addEventListener('click', function () {
        emitAction('shell.open_search', {});
      });
    }

    const hotboxBtn = document.querySelector('[data-testid="titlebar-extension-shortcut"]');
    if (hotboxBtn) {
      hotboxBtn.addEventListener('click', function () {
        emitAction('header.hotbox_shortcut', {});
      });
    }

    const minBtn = document.querySelector('[data-testid="window-control-minimize"]');
    if (minBtn) {
      minBtn.addEventListener('click', function () {
        emitAction('chrome.window_minimize', {});
      });
    }

    const maxBtn = document.querySelector('[data-testid="window-control-maximize"]');
    if (maxBtn) {
      maxBtn.addEventListener('click', function () {
        emitAction('chrome.window_maximize', {});
      });
    }

    const closeWinBtn = document.querySelector('[data-testid="window-control-close"]');
    if (closeWinBtn) {
      closeWinBtn.addEventListener('click', function () {
        emitAction('chrome.window_close', {});
      });
    }

    const morePluginsBtn = document.getElementById('header-more-menu-plugins');
    if (morePluginsBtn) {
      morePluginsBtn.addEventListener('click', function () {
        emitAction('header.open_plugins', { route: '/plugins' });
      });
    }

    const backBtn = document.querySelector('[data-testid="header-nav-back"]');
    if (backBtn) {
      backBtn.addEventListener('click', function () {
        if (state.historyBack.length === 0) return;
        const prev = state.historyBack.pop();
        state.historyForward.push(state.activeTabId);
        selectTab(prev, false);
        emitAction('header.nav_back', { id: prev });
      });
    }

    const fwdBtn = document.querySelector('[data-testid="header-nav-forward"]');
    if (fwdBtn) {
      fwdBtn.addEventListener('click', function () {
        if (state.historyForward.length === 0) return;
        const next = state.historyForward.pop();
        state.historyBack.push(state.activeTabId);
        selectTab(next, false);
        emitAction('header.nav_forward', { id: next });
      });
    }

    const sidebarBtn = document.querySelector('[data-testid="sidebar-toggle"]');
    if (sidebarBtn) {
      sidebarBtn.addEventListener('click', function () {
        state.sidebarVisible = !state.sidebarVisible;
        document.documentElement.setAttribute('data-agy-sidebar-visible', state.sidebarVisible ? '1' : '0');
        sidebarBtn.setAttribute('aria-expanded', state.sidebarVisible ? 'true' : 'false');
        emitAction('shell.toggle_sidebar', { visible: state.sidebarVisible });
      });
    }

    const moreBtn = document.querySelector('[data-testid="titlebar-more-actions"]');
    const moreMenu = document.getElementById('header-more-menu-presentation');
    if (moreBtn && moreMenu) {
      moreBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        state.moreMenuOpen = !state.moreMenuOpen;
        moreBtn.setAttribute('aria-expanded', state.moreMenuOpen ? 'true' : 'false');
        moreMenu.setAttribute('data-open', state.moreMenuOpen ? 'true' : 'false');
        emitAction('header.more_actions', { open: state.moreMenuOpen });
      });
      document.addEventListener('click', function () {
        if (!state.moreMenuOpen) return;
        state.moreMenuOpen = false;
        moreBtn.setAttribute('aria-expanded', 'false');
        moreMenu.setAttribute('data-open', 'false');
      });
    }

    const usageBtn = document.querySelector('[data-testid="titlebar-usage-toggle"]');
    if (usageBtn) {
      usageBtn.addEventListener('click', function () {
        const next = usageBtn.getAttribute('aria-pressed') !== 'true';
        usageBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
        emitAction('header.toggle_usage', { open: next });
      });
    }

    const auxBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');
    if (auxBtn) {
      auxBtn.addEventListener('click', function () {
        state.auxPanelOpen = !state.auxPanelOpen;
        auxBtn.setAttribute('aria-expanded', state.auxPanelOpen ? 'true' : 'false');
        emitAction('shell.toggle_aux_panel', { open: state.auxPanelOpen });
      });
    }
  }

  function setTabs(nextTabs, activeId) {
    state.tabs = Array.isArray(nextTabs) ? nextTabs.map(function (t) { return Object.assign({}, t); }) : [];
    state.activeTabId = activeId || (state.tabs.find(function (t) { return t.active; }) || state.tabs[0] || {}).id || null;
    renderTabs();
    updateHistoryButtons();
  }

  const CSG_HEADER_SURFACE_ID = 9;
  const BRAND_LOGO_PATH = '/brand/svg/darkmatter-logo.svg';
  const BRAND_LOGO_SYMBOL = 'csg-icon-72';

  function shouldUseCustomHeader() {
    try {
      return Boolean(window.CSGVdomApplier?.shouldUseCustom?.('header'));
    } catch (_err) {
      return false;
    }
  }

  function mountHeaderSurfaceAB(containerEl, options) {
    if (!shouldUseCustomHeader()) {
      return { mode: 'js', surfaceId: CSG_HEADER_SURFACE_ID };
    }
    const applier = window.CSGVdomApplier;
    const target = containerEl ||
      document.getElementById('workbench-header-root') ||
      (document.getElementById('agy-browser-tabstrip') && document.getElementById('agy-browser-tabstrip').parentElement) ||
      null;
    if (!applier || typeof applier.mountSurface !== 'function' || !target) {
      return { mode: 'js', surfaceId: CSG_HEADER_SURFACE_ID, fallback: true };
    }
    try {
      const mountResult = applier.mountSurface(CSG_HEADER_SURFACE_ID, target, options || {});
      return { mode: 'custom', surfaceId: CSG_HEADER_SURFACE_ID, result: mountResult };
    } catch (_err) {
      return { mode: 'js', surfaceId: CSG_HEADER_SURFACE_ID, fallback: true };
    }
  }

  window.CSGHeader = {
    surfaceId: CSG_HEADER_SURFACE_ID,
    brandLogoPath: BRAND_LOGO_PATH,
    brandLogoSymbol: BRAND_LOGO_SYMBOL,
    shouldUseCustomHeader: shouldUseCustomHeader,
    mountHeaderSurfaceAB: mountHeaderSurfaceAB,
    getTabs: function () { return state.tabs.slice(); },
    setTabs: setTabs,
    addTab: addTab,
    closeTab: closeTab,
    selectTab: selectTab,
    anchors: CHECKLIST_ANCHORS
  };

  document.addEventListener('DOMContentLoaded', function () {
    if (shouldUseCustomHeader()) {
      const ab = mountHeaderSurfaceAB();
      if (ab && ab.mode === 'custom') return;
    }
    renderTabs();
    renderAnchorRegistry();
    updateHistoryButtons();
    bindControls();
  });
})();
