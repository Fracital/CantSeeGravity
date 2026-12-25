/*
 * Drop-in 1:1 browser tab strip port (SSR + browser ESM helper).
 *
 * Grounded verbatim in:
 *   - parity/css/stylesheets/live.css:L4642-5725
 *   - parity/dom/geometry.json (1829x983 viewport, 36px tabstrip above 40px header)
 *   - parity/reverse/bundles/main.js:L4002 (AddIcon), L4033 (ChevronLeft/Right),
 *     L4036-4037 (CloseIcon), L4154 (ProgressActivityIcon), L19240-19245 (WindowControls)
 *   - parity/reverse/asar/dist/customWindowControls.js:L22-26
 */

export const TABSTRIP_GLYPHS = Object.freeze({
  add: Object.freeze({
    source: 'live.js:7869-7875 (makePlusIcon)',
    svg: '<svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 2.5v9M2.5 7h9"/></svg>'
  }),
  tabClose: Object.freeze({
    source: 'live.js:7877-7883 (makeCloseIcon)',
    svg: '<svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.75 2.75l6.5 6.5M9.25 2.75l-6.5 6.5"/></svg>'
  }),
  chevronLeft: Object.freeze({
    source: 'live.js:7885-7892 (makeChevronIcon left)',
    svg: '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 2.5L4 6l3.5 3.5"/></svg>'
  }),
  chevronRight: Object.freeze({
    source: 'live.js:7885-7892 (makeChevronIcon right)',
    svg: '<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 2.5L8 6l-3.5 3.5"/></svg>'
  }),
  working: Object.freeze({
    source: 'live.js:10343-10352 (createTabStatusElement working)',
    svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="6" opacity="0.25" stroke-width="2"/><path d="M14 8a6 6 0 0 0-6-6" stroke-width="2"/></svg>'
  }),
  tasks: Object.freeze({
    source: 'live.js:10353-10362 (createTabStatusElement tasks)',
    svg: '<svg viewBox="0 0 16 16" width="11" height="11" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5l3 3-3 3"/><path d="M8.5 11H13"/></svg>'
  }),
  winMinimize: Object.freeze({
    source: 'parity/reverse/asar/dist/customWindowControls.js:23 + main.js:19240',
    svg: '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 6.5h10"/></svg>'
  }),
  winMaximize: Object.freeze({
    source: 'parity/reverse/asar/dist/customWindowControls.js:24 + main.js:19240',
    svg: '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="1.5" width="10" height="10" rx="1.6"/></svg>'
  }),
  winRestore: Object.freeze({
    source: 'parity/reverse/bundles/main.js:19240-19241',
    svg: '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><rect x="1.5" y="3.5" width="8" height="8" rx="1.3"/><path d="M3.5 3.5V2.7A1.2 1.2 0 0 1 4.7 1.5H10.3A1.2 1.2 0 0 1 11.5 2.7V8.3A1.2 1.2 0 0 1 10.3 9.5H9.5"/></svg>'
  }),
  winClose: Object.freeze({
    source: 'parity/reverse/asar/dist/customWindowControls.js:25 + main.js:19241',
    svg: '<svg aria-hidden="true" width="12" height="12" viewBox="0 0 13 13" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 2l9 9M11 2l-9 9"/></svg>'
  })
});

export const TABSTRIP_RECTS = Object.freeze({
  viewport: Object.freeze({ w: 1829, h: 983 }),
  strip: Object.freeze({ x: 0, y: 0, w: 1829, h: 36 }),
  tabViewport: Object.freeze({ x: 10, y: 5, w: 1706, h: 26 }),
  tab: Object.freeze({ h: 24, maxW: 132, padLeft: 8, padRight: 22, gap: 2, radius: 6 }),
  tabClose: Object.freeze({ w: 16, h: 16, right: 3 }),
  activityDot: Object.freeze({ d: 6 }),
  newButton: Object.freeze({ w: 26, h: 26, radius: 13 }),
  winControls: Object.freeze({ x: 1724, y: 6, w: 95, h: 24, btnW: 28, btnH: 24, gap: 2 }),
  headerRowBelow: Object.freeze({ x: 0, y: 36, w: 1829, h: 40 })
});

export const DEFAULT_TABS = Object.freeze([
  Object.freeze({ id: 'tab-lil-xan', title: 'lil xan', age: '6m', active: true, working: false }),
  Object.freeze({ id: 'tab-kruger', title: 'kruger', age: '8h', active: false, working: false }),
  Object.freeze({ id: 'tab-wisp-baby', title: 'wisp.baby stuff', age: '2d', active: false, working: false }),
  Object.freeze({ id: 'tab-holt', title: 'holt', age: '20h', active: false, working: false }),
  Object.freeze({ id: 'tab-vibeos', title: 'vibeOS', age: '8h', active: false, working: false }),
  Object.freeze({ id: 'tab-trolling', title: 'trolling', age: '2d', active: false, working: false }),
  Object.freeze({ id: 'tab-fracital', title: 'fracital', age: '2d', active: false, working: false }),
  Object.freeze({ id: 'tab-holywisp', title: 'holyWisp', age: '1m', active: false, working: true }),
  Object.freeze({ id: 'tab-kewl', title: 'kewl', age: '2d', active: false, working: false }),
  Object.freeze({ id: 'tab-poppytroppy', title: 'poppytroppy', age: '2d', active: false, working: false }),
  Object.freeze({ id: 'tab-flying-gorilla', title: 'Flying Gorilla', age: '2d', active: false, working: false }),
  Object.freeze({ id: 'tab-abstract-v2', title: 'abstract v2', age: '2d', active: false, working: false }),
  Object.freeze({ id: 'tab-estrogen', title: 'estrogen', age: '2d', active: false, working: false })
]);

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderTabHtml(tab) {
  const activeAttr = tab.active ? '1' : '0';
  const runningAttr = tab.working ? '1' : '0';
  const dotHtml = '<span class="agy-tab-activity-dot" aria-hidden="true"></span>';
  const statusHtml = tab.working
    ? `<span class="agy-tab-status agy-tab-status--working" aria-label="Working">${TABSTRIP_GLYPHS.working.svg}</span>`
    : '';
  const ageHtml = tab.age
    ? `<span class="agy-tab-age">${escapeHtml(tab.age)}</span>`
    : '';
  return (
    `<div class="agy-tab" role="tab" tabindex="0" draggable="false" data-conv-id="${escapeHtml(tab.id)}" data-tab-id="${escapeHtml(tab.id)}"` +
    ` data-active="${activeAttr}" data-running="${runningAttr}"` +
    ` aria-selected="${tab.active ? 'true' : 'false'}" title="${escapeHtml(tab.title)}">` +
    dotHtml +
    `<span class="agy-tab-title">${escapeHtml(tab.title)}</span>` +
    statusHtml +
    ageHtml +
    `<button type="button" class="agy-tab-close" aria-label="Close ${escapeHtml(tab.title)}" title="Close tab (unpin)">${TABSTRIP_GLYPHS.tabClose.svg}</button>` +
    '</div>'
  );
}

export function renderWindowControlsHtml(maximized = false) {
  const maxGlyph = maximized ? TABSTRIP_GLYPHS.winRestore.svg : TABSTRIP_GLYPHS.winMaximize.svg;
  const maxLabel = maximized ? 'Restore' : 'Maximize';
  return (
    '<div id="agy-tabstrip-wincontrols" class="agy-tabstrip-wincontrols" data-window-controls="">' +
    `<button id="agy-tabstrip-winbtn-minimize" type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--minimize" data-csg-action="window:minimize" aria-label="Minimize" title="Minimize">${TABSTRIP_GLYPHS.winMinimize.svg}</button>` +
    `<button id="agy-tabstrip-winbtn-maximize" type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--maximize" data-csg-action="window:toggle-maximize" aria-label="${maxLabel}" title="${maxLabel}" data-maximized="${maximized ? '1' : '0'}">${maxGlyph}</button>` +
    `<button id="agy-tabstrip-winbtn-close" type="button" class="agy-tabstrip-winbtn agy-tabstrip-winbtn--close" data-csg-action="window:close" aria-label="Close" title="Close">${TABSTRIP_GLYPHS.winClose.svg}</button>` +
    '</div>'
  );
}

export function renderTabstripPortHtml(opts = {}) {
  const tabs = Array.isArray(opts.tabs) ? opts.tabs : DEFAULT_TABS;
  const maximized = Boolean(opts.maximized);
  const tabsHtml = tabs.map(renderTabHtml).join('');
  return (
    '<div id="agy-browser-tabstrip" class="agy-tabstrip agy-tabstrip--top" role="region" aria-label="Browser tabs">' +
    '<div id="agy-tabstrip-viewport" class="agy-tabstrip-viewport" data-can-scroll-left="0" data-can-scroll-right="0">' +
    `<button id="agy-tabstrip-scroll-left" type="button" class="agy-tabstrip-scroll-btn agy-tabstrip-scroll-btn--left" data-csg-action="tabstrip:scroll-left" aria-label="Scroll tabs left">${TABSTRIP_GLYPHS.chevronLeft.svg}</button>` +
    `<div id="agy-tabstrip-tabs" class="agy-tabstrip-tabs" role="tablist">${tabsHtml}</div>` +
    `<button id="agy-tabstrip-scroll-right" type="button" class="agy-tabstrip-scroll-btn agy-tabstrip-scroll-btn--right" data-csg-action="tabstrip:scroll-right" aria-label="Scroll tabs right">${TABSTRIP_GLYPHS.chevronRight.svg}</button>` +
    `<button id="agy-tabstrip-new-btn" type="button" class="agy-tabstrip-new" data-csg-action="tabstrip:new" aria-label="New Tab" title="New Tab">${TABSTRIP_GLYPHS.add.svg}</button>` +
    '</div>' +
    '<div id="agy-tabstrip-actions" class="agy-tabstrip-actions">' +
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
    if (state.tabs.length <= 1) return;
    const idx = state.tabs.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const [removed] = state.tabs.splice(idx, 1);
    if (removed.active) {
      const nextIdx = Math.min(idx, state.tabs.length - 1);
      state.tabs[nextIdx].active = true;
    }
    render();
    emit('tabstrip:close', { id: removed.id });
  }

  function addTab(title = 'New Chat', age = 'now') {
    const tab = {
      id: `tab-${state.seq++}`,
      title,
      age,
      active: true,
      working: false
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

    if (target.closest('.agy-tabstrip-new')) {
      addTab();
      return;
    }

    if (target.closest('.agy-tabstrip-scroll-btn--left')) {
      const scroller = container.querySelector('.agy-tabstrip-tabs');
      if (scroller) scroller.scrollBy({ left: -180, behavior: 'smooth' });
      emit('tabstrip:scroll-left', {});
      return;
    }

    if (target.closest('.agy-tabstrip-scroll-btn--right')) {
      const scroller = container.querySelector('.agy-tabstrip-tabs');
      if (scroller) scroller.scrollBy({ left: 180, behavior: 'smooth' });
      emit('tabstrip:scroll-right', {});
      return;
    }

    if (target.closest('.agy-tabstrip-winbtn--minimize')) {
      emit('window:minimize', {});
      return;
    }

    if (target.closest('.agy-tabstrip-winbtn--maximize')) {
      state.maximized = !state.maximized;
      render();
      emit('window:toggle-maximize', { maximized: state.maximized });
      emit(state.maximized ? 'window:maximize' : 'window:restore', { maximized: state.maximized });
      return;
    }

    if (target.closest('.agy-tabstrip-winbtn--close')) {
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
