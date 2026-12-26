/*
 * Brand titlebar surfaces matching parity/reverse/bundles/main.js:
 * - EIe (L23555-23560) & WCb (L6116-6121): [data-testid="app-logo-menu-trigger"]
 *   Base UI Menu.Root / Menu.Trigger / Menu.Popup ([data-testid="app-logo-menu"])
 * - XIe (L23580, L23596) & Dhe (L21171): [data-testid="app-icon-new-conversation-button"]
 * - WIe (L23577): [data-testid="sidebar-header-logo"] (non-clickable when showAppIcon is false)
 */
(function () {
  var MENU_POPUP_CLASS =
    "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] scrollbar-none flex flex-col animate-slideIn origin-[var(--transform-origin)] p-1 gap-px";
  var SUBMENU_POPUP_CLASS = MENU_POPUP_CLASS + " min-w-[240px]";
  var MENU_ITEM_CLASS =
    "agy-overlay-item group w-full pr-2 pl-2 text-left text-compact cursor-pointer data-[disabled]:cursor-not-allowed outline-none no-focus-ring transition-colors select-none flex items-center rounded-md pointer-coarse:min-h-11 py-1 gap-1.5 focus:bg-secondary focus:text-foreground data-[highlighted]:bg-secondary data-[highlighted]:text-foreground text-secondary-foreground";
  var SUBMENU_TRIGGER_CLASS = MENU_ITEM_CLASS + " justify-between";
  var SEPARATOR_CLASS = "h-px bg-border my-1 -mx-1";
  var GROUP_CLASS = "flex flex-col gap-px";
  var GROUP_LABEL_CLASS =
    "text-sm px-2 pb-1 text-muted-foreground font-medium select-none";

  var CHEVRON_RIGHT_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M504-480 320-664l56-56 240 240-240 240-56-56 184-184Z"/></svg>';

  function getElectronNativeFeature() {
    if (typeof window === "undefined") return null;
    return window.electronNativeFeature || window.electronNative || null;
  }

  function logEvent(name, extra) {
    if (typeof window === "undefined") return;
    if (typeof window.csgLogEvent === "function") {
      window.csgLogEvent(name, extra);
    }
  }

  function handleNewConversation(source) {
    logEvent("CONVERSATION_NEW", source);
    if (typeof window !== "undefined") {
      if (window.csgShell && typeof window.csgShell.openNewConversation === "function") {
        window.csgShell.openNewConversation(source);
        return;
      }
      var nativeFeature = getElectronNativeFeature();
      if (nativeFeature && typeof nativeFeature.openNewConversation === "function") {
        nativeFeature.openNewConversation(source);
        return;
      }
      if (window.location && window.location.pathname !== "/") {
        window.location.assign("/");
      }
    }
  }

  function handleCreateProject() {
    if (typeof window === "undefined") return;
    if (window.csgShell && typeof window.csgShell.createProject === "function") {
      window.csgShell.createProject();
      return;
    }
    var nativeFeature = getElectronNativeFeature();
    if (nativeFeature && typeof nativeFeature.openWorkspaceDialog === "function") {
      nativeFeature.openWorkspaceDialog({ create: true });
    }
  }

  function handleCommandPalette() {
    if (typeof window === "undefined") return;
    if (window.csgShell && typeof window.csgShell.executeCommand === "function") {
      window.csgShell.executeCommand("openCommandPaletteWithPrefix");
    }
  }

  function applyZoomDelta(delta, reset) {
    var nativeFeature = getElectronNativeFeature();
    if (nativeFeature) {
      if (reset && typeof nativeFeature.resetZoom === "function") {
        nativeFeature.resetZoom();
        return;
      }
      if (delta > 0 && typeof nativeFeature.zoomIn === "function") {
        nativeFeature.zoomIn();
        return;
      }
      if (delta < 0 && typeof nativeFeature.zoomOut === "function") {
        nativeFeature.zoomOut();
        return;
      }
    }
    var root = document.documentElement;
    if (!root) return;
    if (reset) {
      root.style.zoom = "1";
      return;
    }
    var current = parseFloat(root.style.zoom || "1");
    if (isNaN(current) || current <= 0) current = 1;
    var next = Math.min(1.5, Math.max(0.7, Math.round((current + delta) * 10) / 10));
    root.style.zoom = String(next);
  }

  function createMenuItem(label, shortcut, onClick) {
    var item = document.createElement("div");
    item.setAttribute("role", "menuitem");
    item.setAttribute("tabindex", "-1");
    item.className = MENU_ITEM_CLASS;

    var labelSpan = document.createElement("span");
    labelSpan.className = "whitespace-nowrap";
    labelSpan.textContent = label;
    item.appendChild(labelSpan);

    if (shortcut) {
      var shortcutSpan = document.createElement("span");
      shortcutSpan.className =
        "ml-auto pl-4 whitespace-nowrap text-sm text-muted-foreground font-sans";
      shortcutSpan.textContent = shortcut;
      item.appendChild(shortcutSpan);
    }

    item.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (typeof onClick === "function") onClick();
    });
    return item;
  }

  function positionPopup(popup, anchorEl, side) {
    var rect = anchorEl.getBoundingClientRect();
    popup.style.position = "fixed";
    popup.style.zIndex = "6000";
    if (side === "right") {
      popup.style.left = Math.round(rect.right) + "px";
      popup.style.top = Math.round(rect.top - 5) + "px";
    } else {
      popup.style.left = Math.round(rect.left) + "px";
      popup.style.top = Math.round(rect.bottom + 4) + "px";
    }
  }

  function buildAppLogoMenu(triggerEl) {
    var nativeFeature = getElectronNativeFeature();
    var appVersion =
      (nativeFeature && nativeFeature.appVersion) ||
      (window.__APP_CONFIG__ && window.__APP_CONFIG__.appVersion) ||
      "";
    var checkForUpdates =
      nativeFeature && typeof nativeFeature.checkForUpdates === "function"
        ? nativeFeature.checkForUpdates
        : null;

    var popup = document.createElement("div");
    popup.id = "app-logo-menu";
    popup.setAttribute("role", "menu");
    popup.setAttribute("data-testid", "app-logo-menu");
    popup.setAttribute("tabindex", "-1");
    popup.className = MENU_POPUP_CLASS;

    var activeSubmenu = null;
    var activeSubmenuTrigger = null;

    function closeSubmenu() {
      if (activeSubmenu) {
        activeSubmenu.remove();
        activeSubmenu = null;
      }
      if (activeSubmenuTrigger) {
        activeSubmenuTrigger.removeAttribute("data-popup-open");
        activeSubmenuTrigger.setAttribute("aria-expanded", "false");
        activeSubmenuTrigger = null;
      }
    }

    function closeAll(restoreFocus) {
      closeSubmenu();
      popup.remove();
      triggerEl.removeAttribute("data-popup-open");
      triggerEl.setAttribute("aria-expanded", "false");
      document.removeEventListener("pointerdown", onDocPointerDown, true);
      document.removeEventListener("keydown", onDocKeyDown, true);
      if (restoreFocus && typeof triggerEl.focus === "function") {
        triggerEl.focus();
      }
    }

    function openSubmenu(subTriggerEl, testId, items, isFileSubmenu) {
      if (activeSubmenuTrigger === subTriggerEl && activeSubmenu) return;
      closeSubmenu();
      var subPopup = document.createElement("div");
      subPopup.id = testId;
      subPopup.setAttribute("role", "menu");
      subPopup.setAttribute("data-testid", testId);
      subPopup.setAttribute("tabindex", "-1");
      subPopup.className = isFileSubmenu ? SUBMENU_POPUP_CLASS : MENU_POPUP_CLASS;

      for (var i = 0; i < items.length; i++) {
        subPopup.appendChild(items[i]);
      }

      document.body.appendChild(subPopup);
      positionPopup(subPopup, subTriggerEl, "right");
      subTriggerEl.setAttribute("data-popup-open", "");
      subTriggerEl.setAttribute("aria-expanded", "true");
      subTriggerEl.setAttribute("aria-controls", testId);
      activeSubmenu = subPopup;
      activeSubmenuTrigger = subTriggerEl;
    }

    function createSubmenuTrigger(testId, label, submenuTestId, items, isFileSubmenu) {
      var btn = document.createElement("div");
      btn.setAttribute("role", "menuitem");
      btn.setAttribute("tabindex", "-1");
      btn.setAttribute("aria-haspopup", "menu");
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-controls", submenuTestId);
      btn.setAttribute("data-testid", testId);
      btn.className = SUBMENU_TRIGGER_CLASS;

      var textWrap = document.createElement("span");
      textWrap.className = "flex items-center gap-1.5 min-w-0 flex-1 truncate";
      var labelSpan = document.createElement("span");
      labelSpan.textContent = label;
      textWrap.appendChild(labelSpan);
      btn.appendChild(textWrap);

      var chevronWrap = document.createElement("span");
      chevronWrap.className = "flex shrink-0 pl-1 opacity-50";
      chevronWrap.innerHTML = CHEVRON_RIGHT_SVG;
      btn.appendChild(chevronWrap);

      function show() {
        openSubmenu(btn, submenuTestId, items, isFileSubmenu);
      }

      btn.addEventListener("pointerenter", show);
      btn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        show();
      });
      return btn;
    }

    var isMac =
      typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");
    var modPrefix = isMac ? "Cmd+" : "Ctrl+";

    var fileItems = [
      createMenuItem("New Conversation", modPrefix + "N", function () {
        closeAll(false);
        handleNewConversation("app_logo_menu");
      }),
      createMenuItem("Create Project", "", function () {
        closeAll(false);
        handleCreateProject();
      }),
      createMenuItem("Open Command Palette", modPrefix + "Shift+P", function () {
        closeAll(false);
        handleCommandPalette();
      })
    ];

    var zoomItems = [
      createMenuItem("Zoom In", "", function () {
        closeAll(false);
        applyZoomDelta(0.1, false);
      }),
      createMenuItem("Zoom Out", "", function () {
        closeAll(false);
        applyZoomDelta(-0.1, false);
      }),
      createMenuItem("Reset Zoom", "", function () {
        closeAll(false);
        applyZoomDelta(0, true);
      })
    ];

    var primaryGroup = document.createElement("div");
    primaryGroup.setAttribute("role", "group");
    primaryGroup.className = GROUP_CLASS;
    primaryGroup.appendChild(
      createSubmenuTrigger(
        "app-logo-menu-file-trigger",
        "File",
        "app-logo-menu-file-submenu",
        fileItems,
        true
      )
    );
    primaryGroup.appendChild(
      createSubmenuTrigger(
        "app-logo-menu-zoom-trigger",
        "Zoom",
        "app-logo-menu-zoom-submenu",
        zoomItems,
        false
      )
    );
    popup.appendChild(primaryGroup);

    if (appVersion || checkForUpdates) {
      var sep = document.createElement("div");
      sep.setAttribute("role", "separator");
      sep.setAttribute("aria-orientation", "horizontal");
      sep.className = SEPARATOR_CLASS;
      popup.appendChild(sep);

      var footerGroup = document.createElement("div");
      footerGroup.setAttribute("role", "group");
      footerGroup.className = GROUP_CLASS;

      if (appVersion) {
        var verLabel = document.createElement("div");
        verLabel.className = GROUP_LABEL_CLASS;
        verLabel.textContent = "Version " + appVersion;
        footerGroup.appendChild(verLabel);
      }
      if (checkForUpdates) {
        footerGroup.appendChild(
          createMenuItem("Check for Updates", "", function () {
            closeAll(false);
            checkForUpdates();
          })
        );
      }
      popup.appendChild(footerGroup);
    }

    function onDocPointerDown(ev) {
      var target = ev.target;
      if (
        triggerEl.contains(target) ||
        popup.contains(target) ||
        (activeSubmenu && activeSubmenu.contains(target))
      ) {
        return;
      }
      closeAll(false);
    }

    function onDocKeyDown(ev) {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeAll(true);
      }
    }

    document.body.appendChild(popup);
    positionPopup(popup, triggerEl, "bottom");
    triggerEl.setAttribute("data-popup-open", "");
    triggerEl.setAttribute("aria-expanded", "true");
    triggerEl.setAttribute("aria-controls", popup.id);
    logEvent("app_logo_menu_open");

    document.addEventListener("pointerdown", onDocPointerDown, true);
    document.addEventListener("keydown", onDocKeyDown, true);

    return closeAll;
  }

  function bindBrandSurfaces() {
    var logoTrigger = document.querySelector('[data-testid="app-logo-menu-trigger"]');
    if (logoTrigger) {
      logoTrigger.setAttribute("aria-haspopup", "menu");
      if (!logoTrigger.hasAttribute("aria-controls")) {
        logoTrigger.setAttribute("aria-controls", "app-logo-menu");
      }
      var closeMenu = null;
      logoTrigger.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (logoTrigger.hasAttribute("data-popup-open") && closeMenu) {
          closeMenu(false);
          closeMenu = null;
          return;
        }
        closeMenu = buildAppLogoMenu(logoTrigger);
      });
    }

    var newConvoBtn = document.querySelector(
      '[data-testid="app-icon-new-conversation-button"]'
    );
    if (newConvoBtn) {
      newConvoBtn.addEventListener("click", function () {
        handleNewConversation("app_icon_new_conversation_button");
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bindBrandSurfaces, { once: true });
  } else {
    bindBrandSurfaces();
  }
})();
