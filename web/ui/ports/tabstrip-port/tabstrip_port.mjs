/*
 * Tab strip and custom window controls port (SSR + browser ESM helper).
 *
 * Grounded verbatim in:
 *   - parity/dom/geometry.json (1829x983 viewport; top row starts at y:0, h:40, no 36px tabstrip)
 *   - parity/reverse/bundles/main.js:L4002 (AddIcon), L4033 (ChevronLeftIcon, ChevronRightIcon, ChecklistIcon),
 *     L4037 (CloseIcon), L4154 (ProgressActivityIcon), L19240-19247 (CRd/ERd WindowControls),
 *     L23392 (side-panel-tab-strip-scroller)
 *   - parity/reverse/asar/dist/customWindowControls.js:L22-26, L58-59, L82
 *   - parity/css/stylesheets/live.css:L4642-5725 (optional tabstrip mod classes)
 */

export const TABSTRIP_GLYPHS = Object.freeze({
  add: Object.freeze({
    source: 'parity/reverse/bundles/main.js:4002 (AddIcon)',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="none" aria-hidden="true"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"/></svg>'
  }),
  tabClose: Object.freeze({
    source: 'parity/reverse/bundles/main.js:4037 (CloseIcon)',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="none" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"/></svg>'
  }),
  chevronLeft: Object.freeze({
    source: 'parity/reverse/bundles/main.js:4033 (ChevronLeftIcon)',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="none" aria-hidden="true"><path d="M560-253.85L333.85-480L560-706.15L602.15-664l-184,184l184,184L560-253.85Z"/></svg>'
  }),
  chevronRight: Object.freeze({
    source: 'parity/reverse/bundles/main.js:4033 (ChevronRightIcon)',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="none" aria-hidden="true"><path d="M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z"/></svg>'
  }),
  working: Object.freeze({
    source: 'parity/reverse/bundles/main.js:4154 (ProgressActivityIcon)',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="none" aria-hidden="true"><path d="M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z"/></svg>'
  }),
  tasks: Object.freeze({
    source: 'parity/reverse/bundles/main.js:4033 (ChecklistIcon)',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="none" aria-hidden="true"><path d="M227.77-221.92L100-349.69l41.77-41.77l85,85l170-170l41.77,42.77L227.77-221.92Zm0-304.61L100-654.31l41.77-41.77l85,85l170-170l41.77,42.77L227.77-526.54ZM520.38-297.69v-60h340v60h-340Zm0-304.61v-60h340v60h-340Z"/></svg>'
  }),
  winMinimize: Object.freeze({
    source: 'parity/reverse/bundles/main.js:19240 (CRd) + parity/reverse/asar/dist/customWindowControls.js:82',
    svg: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6.5h10"/></svg>'
  }),
  winMaximize: Object.freeze({
    source: 'parity/reverse/bundles/main.js:19240 (CRd) + parity/reverse/asar/dist/customWindowControls.js:82',
    svg: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="1.5" width="10" height="10" rx="1.6"/></svg>'
  }),
  winRestore: Object.freeze({
    source: 'parity/reverse/bundles/main.js:19240-19241 (CRd)',
    svg: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="3.5" width="8" height="8" rx="1.3"/><path d="M3.5 3.5V2.7A1.2 1.2 0 0 1 4.7 1.5H10.3A1.2 1.2 0 0 1 11.5 2.7V8.3A1.2 1.2 0 0 1 10.3 9.5H9.5"/></svg>'
  }),
  winClose: Object.freeze({
    source: 'parity/reverse/bundles/main.js:19241 (CRd) + parity/reverse/asar/dist/customWindowControls.js:82',
    svg: '<svg aria-hidden="true" width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l9 9M11 2l-9 9"/></svg>'
  })
});

export const TABSTRIP_RECTS = Object.freeze({
  viewport: Object.freeze({ w: 1829, h: 983 }),
  headerRow: Object.freeze({ x: 0, y: 0, w: 1829, h: 40 }),
  winControls: Object.freeze({ btnW: 28, btnH: 28, gap: 2 })
});

/* Zero hardcoded conversations: tabs are populated strictly from live runtime state. */
export const DEFAULT_TABS = Object.freeze([]);

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderTabHtml(tab) {
  const activeAttr = tab.active ? '1' : '0';
  const runningAttr = tab.working ? '1' : '0';
  const unreadAttr = tab.unread ? '1' : '0';
  let statusHtml = '';
  if (tab.working) {
    statusHtml = `<span class="agy-tab-status agy-tab-status--working" data-status="working" aria-label="Working">${TABSTRIP_GLYPHS.working.svg}</span>`;
  } else if (tab.tasks) {
    statusHtml = `<span class="agy-tab-status agy-tab-status--tasks" data-status="tasks" aria-label="Tasks">${TABSTRIP_GLYPHS.tasks.svg}</span>`;
  } else if (tab.unread) {
    statusHtml = '<span class="agy-tab-status agy-tab-status--unread" data-status="unread" aria-label="Unread"></span>';
  } else if (tab.age) {
    statusHtml = `<span class="agy-tab-age" aria-hidden="true">${escapeHtml(tab.age)}</span>`;
  }
  return (
    `<div class="agy-tab" role="tab" tabindex="0" draggable="false" data-conv-id="${escapeHtml(tab.id)}" data-tab-id="${escapeHtml(tab.id)}"` +
    ` data-active="${activeAttr}" data-running="${runningAttr}" data-unread="${unreadAttr}"` +
    ` aria-selected="${tab.active ? 'true' : 'false'}" title="${escapeHtml(tab.title)}">` +
    `<span class="agy-tab-title">${escapeHtml(tab.title)}</span>` +
    statusHtml +
    `<button type="button" class="agy-tab-close" aria-label="Close ${escapeHtml(tab.title)}" title="Close tab (unpin)">${TABSTRIP_GLYPHS.tabClose.svg}</button>` +
    '</div>'
  );
}

export function renderWindowControlsHtml(maximized = false) {
  const maxGlyph = maximized ? TABSTRIP_GLYPHS.winRestore.svg : TABSTRIP_GLYPHS.winMaximize.svg;
  const maxLabel = maximized ? 'Restore' : 'Maximize';
  const containerClass = maximized
    ? 'fixed top-0 right-0 flex items-center justify-end gap-0.5'
    : 'fixed top-0 right-0 flex items-center justify-end gap-0.5 pr-2';
  const btnClass =
    'shrink-0 flex items-center justify-center rounded-lg border-none bg-transparent p-0 text-secondary-foreground cursor-default outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary transition-[background-color,color] h-7 w-7 hover:bg-secondary hover:text-foreground';
  const closeOuterClass = maximized
    ? 'group shrink-0 flex border-none bg-transparent cursor-default outline-none self-start w-9 pr-2 pb-0 pl-0'
    : 'group shrink-0 flex border-none bg-transparent cursor-default outline-none h-7 w-7 p-0';
  const closeInnerClass =
    'shrink-0 flex items-center justify-center rounded-lg border-none bg-transparent p-0 text-secondary-foreground cursor-default outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-primary transition-[background-color,color] h-7 w-7 group-hover:bg-window-close group-hover:text-white group-focus-visible:ring-1 group-focus-visible:ring-inset group-focus-visible:ring-primary';
  return (
    `<div data-testid="custom-window-controls" data-window-controls="" class="${containerClass}">` +
    `<button type="button" data-testid="window-control-minimize" class="${btnClass}" aria-label="Minimize" title="Minimize">${TABSTRIP_GLYPHS.winMinimize.svg}</button>` +
    `<button type="button" data-testid="window-control-maximize" class="${btnClass}" aria-label="${maxLabel}" title="${maxLabel}">${maxGlyph}</button>` +
    `<button type="button" data-testid="window-control-close" class="${closeOuterClass}" aria-label="Close" title="Close"><span class="${closeInnerClass}">${TABSTRIP_GLYPHS.winClose.svg}</span></button>` +
    '</div>'
  );
}

export function renderTabstripPortHtml(opts = {}) {
  const tabs = Array.isArray(opts.tabs) ? opts.tabs : DEFAULT_TABS;
  const maximized = Boolean(opts.maximized);
  const tabsHtml = tabs.map(renderTabHtml).join('');
  return (
    '<div class="agy-tabstrip agy-tabstrip--top" role="region" aria-label="Browser tabs">' +
    '<div class="agy-tabstrip-leading">' +
    '<button type="button" class="agy-tabstrip-sidebar-btn" aria-label="Toggle sidebar" title="Toggle sidebar"></button>' +
    '</div>' +
    '<div class="agy-tabstrip-viewport" data-can-scroll-left="0" data-can-scroll-right="0">' +
    `<button type="button" class="agy-tabstrip-scroll-btn agy-tabstrip-scroll-btn--left" aria-label="Scroll tabs left">${TABSTRIP_GLYPHS.chevronLeft.svg}</button>` +
    `<div class="agy-tabstrip-tabs" role="tablist">${tabsHtml}</div>` +
    `<button type="button" class="agy-tabstrip-scroll-btn agy-tabstrip-scroll-btn--right" aria-label="Scroll tabs right">${TABSTRIP_GLYPHS.chevronRight.svg}</button>` +
    `<button type="button" class="agy-tabstrip-new" aria-label="New Tab" title="New Tab">${TABSTRIP_GLYPHS.add.svg}</button>` +
    '</div>' +
    '<div class="agy-tabstrip-actions">' +
    renderWindowControlsHtml(maximized) +
    '</div>' +
    '</div>'
  );
}

export function mountTabstripPort(container, opts = {}) {
  const state = {
    tabs: (Array.isArray(opts.tabs) ? opts.tabs : DEFAULT_TABS).map((t) => ({ ...t })),
    maximized: Boolean(opts.maximized),
    seq: (Array.isArray(opts.tabs) ? opts.tabs.length : DEFAULT_TABS.length) + 1
  };
  const onAction = typeof opts.onAction === 'function' ? opts.onAction : () => {};
  const createTab = typeof opts.createTab === 'function' ? opts.createTab : null;

  function getScrollBehavior() {
    return typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ? 'auto'
      : 'smooth';
  }

  function emit(action, detail) {
    onAction(action, detail);
    if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent(action, { detail }));
    }
  }

  function updateScrollFlags() {
    const vp = container.querySelector('.agy-tabstrip-viewport');
    const scroller = container.querySelector('.agy-tabstrip-tabs');
    if (!vp || !scroller) return;
    const canLeft = scroller.scrollLeft > 2;
    const canRight = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 2;
    vp.setAttribute('data-can-scroll-left', canLeft ? '1' : '0');
    vp.setAttribute('data-can-scroll-right', canRight ? '1' : '0');
  }

  function render() {
    container.innerHTML = renderTabstripPortHtml({
      tabs: state.tabs,
      maximized: state.maximized
    });
    const scroller = container.querySelector('.agy-tabstrip-tabs');
    if (scroller) {
      scroller.addEventListener('scroll', updateScrollFlags, { passive: true });
      updateScrollFlags();
    }
  }

  function selectTab(id) {
    let found = null;
    for (const t of state.tabs) {
      t.active = t.id === id;
      if (t.active) found = t;
    }
    if (!found && state.tabs.length > 0) {
      state.tabs[0].active = true;
      found = state.tabs[0];
    }
    render();
    emit('tabstrip:select', { tab: found });
  }

  function closeTab(id) {
    const idx = state.tabs.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const [removed] = state.tabs.splice(idx, 1);
    if (removed.active && state.tabs.length > 0) {
      const nextIdx = Math.min(idx, state.tabs.length - 1);
      state.tabs[nextIdx].active = true;
    }
    render();
    emit('tabstrip:close', { id: removed.id });
  }

  function addTab(tabInput = {}) {
    const resolved = createTab ? createTab(tabInput) : tabInput;
    if (!resolved || typeof resolved !== 'object') {
      emit('tabstrip:new', { tab: null });
      return null;
    }
    const tab = {
      id: String(resolved.id ?? `tab-${state.seq++}`),
      title: String(resolved.title ?? ''),
      age: String(resolved.age ?? ''),
      active: true,
      working: Boolean(resolved.working),
      tasks: Boolean(resolved.tasks),
      unread: Boolean(resolved.unread)
    };
    for (const t of state.tabs) t.active = false;
    state.tabs.push(tab);
    render();
    emit('tabstrip:new', { tab });
    return tab;
  }

  function handleClick(ev) {
    const target = ev.target;
    if (!(target instanceof Element)) return;

    const closeBtn = target.closest('.agy-tab-close');
    if (closeBtn) {
      ev.stopPropagation();
      const tabEl = closeBtn.closest('.agy-tab');
      if (tabEl) closeTab(tabEl.getAttribute('data-tab-id'));
      return;
    }

    const tabEl = target.closest('.agy-tab');
    if (tabEl) {
      selectTab(tabEl.getAttribute('data-tab-id'));
      return;
    }

    if (target.closest('.agy-tabstrip-sidebar-btn')) {
      emit('tabstrip:toggle-sidebar', {});
      return;
    }

    if (target.closest('.agy-tabstrip-new')) {
      addTab();
      return;
    }

    if (target.closest('.agy-tabstrip-scroll-btn--left')) {
      const scroller = container.querySelector('.agy-tabstrip-tabs');
      if (scroller) scroller.scrollBy({ left: -180, behavior: getScrollBehavior() });
      emit('tabstrip:scroll-left', {});
      return;
    }

    if (target.closest('.agy-tabstrip-scroll-btn--right')) {
      const scroller = container.querySelector('.agy-tabstrip-tabs');
      if (scroller) scroller.scrollBy({ left: 180, behavior: getScrollBehavior() });
      emit('tabstrip:scroll-right', {});
      return;
    }

    if (target.closest('[data-testid="window-control-minimize"]')) {
      emit('window:minimize', {});
      return;
    }

    if (target.closest('[data-testid="window-control-maximize"]')) {
      state.maximized = !state.maximized;
      render();
      emit('window:toggle-maximize', { maximized: state.maximized });
      emit(state.maximized ? 'window:maximize' : 'window:restore', { maximized: state.maximized });
      return;
    }

    if (target.closest('[data-testid="window-control-close"]')) {
      emit('window:close', {});
    }
  }

  function handleAuxClick(ev) {
    if (ev.button !== 1) return;
    const tabEl = ev.target instanceof Element ? ev.target.closest('.agy-tab') : null;
    if (tabEl) {
      ev.preventDefault();
      closeTab(tabEl.getAttribute('data-tab-id'));
    }
  }

  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-agy-tabbar-enabled', '1');
    document.documentElement.setAttribute('data-agy-tabbar-pos', 'top');
  }

  container.addEventListener('click', handleClick);
  container.addEventListener('auxclick', handleAuxClick);
  render();

  return Object.freeze({
    getState: () => ({
      tabs: state.tabs.map((t) => ({ ...t })),
      maximized: state.maximized
    }),
    selectTab,
    closeTab,
    addTab,
    setMaximized(next) {
      state.maximized = Boolean(next);
      render();
    },
    destroy() {
      container.removeEventListener('click', handleClick);
      container.removeEventListener('auxclick', handleAuxClick);
    }
  });
}
