/*
 * Antigravity 2.43.1 aux-pane-split and side-panel extension-shortcut host.
 * Matches parity/reverse/bundles/main.js (XIe, uGe, tGe) and
 * parity/dom/live_rip/aux_panel.html.
 */

const AUX_PANE_WIDTH_KEY = 'auxPaneWidth';
const DEFAULT_AUX_PANE_WIDTH_PCT = 50;
const AUX_PANE_MIN_SIZE_PX = 308;
const AUX_PANE_COMPACT_MIN_SIZE_PX = 180;
const AUX_PANE_MAIN_MIN_FILL_PX = 300;
const AUX_PANE_TRANSITION =
  'width 500ms var(--ease-expo-out), height 500ms var(--ease-expo-out), visibility 500ms step-end';

export const AUX_PANEL_TABS = ['overview', 'fileExplorer', 'review', 'terminal'];

function clampAuxPanePercent(value) {
  const num = Number(value);
  if (Number.isNaN(num) || num <= 0 || num > 100) {
    return DEFAULT_AUX_PANE_WIDTH_PCT;
  }
  return num;
}

function buildAuxPaneWidthCss(widthPct, compact) {
  const minPx = compact ? AUX_PANE_COMPACT_MIN_SIZE_PX : AUX_PANE_MIN_SIZE_PX;
  const maxExpr = `calc(var(--split-root-size, 100%) - ${AUX_PANE_MAIN_MIN_FILL_PX}px - 1px)`;
  return `min(max(${minPx}px, calc(var(--split-root-size, 100%) * ${widthPct} / 100)), ${maxExpr})`;
}

function applyAuxPaneAttributes(containerEl, isOpen, widthPct, compact) {
  if (!containerEl) return;
  const openStr = isOpen ? 'true' : 'false';
  const scopeEl =
    typeof containerEl.querySelector === 'function'
      ? containerEl.querySelector('[data-aux-pane-open], [data-side-panel-open]') || containerEl
      : containerEl;

  if (typeof scopeEl.setAttribute === 'function') {
    scopeEl.setAttribute('data-aux-pane-open', openStr);
    scopeEl.setAttribute('data-side-panel-open', openStr);
  }
  if (typeof containerEl.setAttribute === 'function' && containerEl !== scopeEl) {
    containerEl.setAttribute('data-aux-pane-open', openStr);
    containerEl.setAttribute('data-side-panel-open', openStr);
  }

  if (containerEl.style) {
    containerEl.style.transition = AUX_PANE_TRANSITION;
    if (isOpen) {
      containerEl.style.visibility = 'visible';
      containerEl.style.width = buildAuxPaneWidthCss(widthPct, compact);
    } else {
      containerEl.style.width = '0px';
      containerEl.style.visibility = 'hidden';
    }
  }
}

export function createAuxPaneController(options = {}) {
  const storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
  const compact = Boolean(options.compact);
  const defaultWidthPct = clampAuxPanePercent(
    options.defaultAuxPaneWidth !== undefined ? options.defaultAuxPaneWidth : DEFAULT_AUX_PANE_WIDTH_PCT
  );

  const state = {
    open: false,
    auxPaneWidth: defaultWidthPct,
    auxPaneWidthUnit: '%',
    minSize: compact ? AUX_PANE_COMPACT_MIN_SIZE_PX : AUX_PANE_MIN_SIZE_PX,
    maxSize: `calc(var(--split-root-size, 100%) - ${AUX_PANE_MAIN_MIN_FILL_PX}px - 1px)`,
    activeTabId: AUX_PANEL_TABS[0],
    tabs: [...AUX_PANEL_TABS]
  };

  if (storage && typeof storage.getItem === 'function') {
    try {
      const savedWidth = storage.getItem(AUX_PANE_WIDTH_KEY);
      if (savedWidth !== null && savedWidth !== '') {
        state.auxPaneWidth = clampAuxPanePercent(savedWidth);
      }
    } catch (_) {
      /* ignore malformed storage */
    }
  }

  function persistWidth() {
    if (storage && typeof storage.setItem === 'function') {
      try {
        storage.setItem(AUX_PANE_WIDTH_KEY, String(state.auxPaneWidth));
      } catch (_) {
        /* ignore storage quota errors */
      }
    }
  }

  function open(containerEl) {
    state.open = true;
    applyAuxPaneAttributes(containerEl, true, state.auxPaneWidth, compact);
    return { ...state };
  }

  function close(containerEl) {
    state.open = false;
    applyAuxPaneAttributes(containerEl, false, state.auxPaneWidth, compact);
    persistWidth();
    return { ...state };
  }

  function resize(nextWidthPct, containerEl) {
    const clamped = clampAuxPanePercent(nextWidthPct);
    state.auxPaneWidth = clamped;
    if (state.open) {
      applyAuxPaneAttributes(containerEl, true, clamped, compact);
    }
    persistWidth();
    return clamped;
  }

  function selectTab(tabId, rootEl) {
    if (!state.tabs.includes(tabId)) {
      return state.activeTabId;
    }
    state.activeTabId = tabId;
    if (rootEl && typeof rootEl.querySelector === 'function') {
      const stripEl = rootEl.querySelector('[data-side-panel-strip="true"]');
      if (stripEl) {
        stripEl.setAttribute('data-active-tab-id', tabId);
      }
      const tabButtons = rootEl.querySelectorAll('.agy-aux-tab > button[data-tab-id]');
      for (const btn of tabButtons) {
        const isCurrent = btn.getAttribute('data-tab-id') === tabId;
        const tabWrapper = btn.closest('.agy-aux-tab');
        if (isCurrent) {
          btn.setAttribute('aria-current', 'page');
        } else {
          btn.removeAttribute('aria-current');
        }
        if (tabWrapper) {
          tabWrapper.classList.toggle('bg-secondary', isCurrent);
          tabWrapper.classList.toggle('text-foreground', isCurrent);
          tabWrapper.classList.toggle('bg-transparent', !isCurrent);
          tabWrapper.classList.toggle('text-secondary-foreground', !isCurrent);
        }
      }
    }
    return state.activeTabId;
  }

  function getState() {
    return { ...state };
  }

  return { open, close, resize, selectTab, getState };
}

function initAuxPaneHost() {
  if (typeof document === 'undefined') return null;

  const splitRoot = document.querySelector('[data-testid="aux-pane-split"]');
  if (!splitRoot) return null;

  const controller = createAuxPaneController();
  const sidePanelHost =
    splitRoot.querySelector('[data-aux-pane-open]')?.closest('[style*="transition"]') ||
    splitRoot.querySelector('[data-side-panel-open]')?.parentElement ||
    null;

  const toggleBtn = document.querySelector('[data-testid="toggle-aux-sidebar"]');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const nextOpen = !controller.getState().open;
      if (nextOpen) {
        controller.open(sidePanelHost);
      } else {
        controller.close(sidePanelHost);
      }
      toggleBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    });
  }

  const extensionShortcuts = document.querySelectorAll('[data-testid="titlebar-extension-shortcut"]');
  for (const shortcutBtn of extensionShortcuts) {
    shortcutBtn.addEventListener('click', () => {
      const pressed = shortcutBtn.getAttribute('aria-pressed') === 'true';
      const nextPressed = !pressed;
      shortcutBtn.setAttribute('aria-pressed', nextPressed ? 'true' : 'false');
      if (nextPressed) {
        controller.open(sidePanelHost);
      } else {
        controller.close(sidePanelHost);
      }
    });
  }

  const tabScroller = splitRoot.querySelector('[data-testid="side-panel-tab-strip-scroller"]');
  if (tabScroller) {
    tabScroller.addEventListener('click', (ev) => {
      const target = ev.target instanceof Element ? ev.target.closest('button[data-tab-id]') : null;
      if (!target) return;
      const tabId = target.getAttribute('data-tab-id');
      if (tabId) {
        controller.selectTab(tabId, splitRoot);
      }
    });
  }

  return controller;
}

initAuxPaneHost();
