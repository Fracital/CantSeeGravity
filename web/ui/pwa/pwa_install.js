/*
 * Darkmatter PWA registration and install prompt helper (web/ui/pwa/pwa_install.js).
 * Registers /sw.js on secure contexts when not yet registered, captures
 * beforeinstallprompt, exposes window.CSGPwa, dispatches csg:pwa-installable,
 * marks install buttons with data-pwa-installable="1" when promptable, and
 * listens for appinstalled.
 */

(function () {
  if (typeof window === "undefined") return;

  var INSTALL_BTN_SELECTOR =
    '[data-csg-action="pwa.install"], [data-testid="pwa-install-btn"], [data-testid="window-control-install"], [data-testid="tabstrip-downloads-button"], [data-install-pwa="1"], #csg-pwa-install-btn, #tabstrip-downloads-btn';

  var deferredPrompt = null;
  var swRegPromise = null;

  function isPwaStandalone() {
    if (window.matchMedia) {
      if (
        window.matchMedia(
          "(display-mode: standalone), (display-mode: window-controls-overlay), (display-mode: minimal-ui)"
        ).matches
      ) {
        return true;
      }
    }
    return Boolean(window.navigator && window.navigator.standalone === true);
  }

  function getExistingRegistration() {
    if (
      typeof navigator !== "undefined" &&
      navigator.serviceWorker &&
      typeof navigator.serviceWorker.getRegistration === "function"
    ) {
      return navigator.serviceWorker.getRegistration("/").catch(function () {
        return null;
      });
    }
    return Promise.resolve(null);
  }

  function canPrompt() {
    return Boolean(deferredPrompt) && !isPwaStandalone();
  }

  function markInstallButtons(installable, installed) {
    if (typeof document === "undefined" || !document.querySelectorAll) return;
    var btns = document.querySelectorAll(INSTALL_BTN_SELECTOR);
    for (var i = 0; i < btns.length; i++) {
      var btn = btns[i];
      if (installable) {
        btn.setAttribute("data-pwa-installable", "1");
      } else {
        btn.removeAttribute("data-pwa-installable");
      }
      if (installed) {
        btn.setAttribute("data-pwa-installed", "1");
      }
    }
  }

  function dispatchInstallable(installed) {
    var detail = {
      canPrompt: canPrompt(),
      isStandalone: isPwaStandalone(),
      installed: Boolean(installed),
    };
    markInstallButtons(detail.canPrompt, detail.installed || detail.isStandalone);
    try {
      window.dispatchEvent(new CustomEvent("csg:pwa-installable", { detail: detail }));
    } catch (_) {}
  }

  function promptInstall() {
    if (!deferredPrompt || typeof deferredPrompt.prompt !== "function") {
      return Promise.resolve({
        prompted: false,
        outcome: isPwaStandalone() ? "installed" : "unavailable",
      });
    }
    var ev = deferredPrompt;
    deferredPrompt = null;
    markInstallButtons(false, false);
    return Promise.resolve(ev.prompt())
      .then(function () {
        return ev.userChoice || { outcome: "accepted" };
      })
      .then(function (choice) {
        var accepted = Boolean(choice && choice.outcome === "accepted");
        dispatchInstallable(accepted);
        return {
          prompted: true,
          outcome: choice && choice.outcome ? choice.outcome : "accepted",
        };
      })
      .catch(function () {
        dispatchInstallable(false);
        return { prompted: false, outcome: "error" };
      });
  }

  function isSecureSwContext() {
    if (window.isSecureContext) return true;
    var loc = window.location;
    if (!loc) return false;
    return (
      loc.protocol === "https:" ||
      loc.hostname === "localhost" ||
      loc.hostname === "127.0.0.1"
    );
  }

  if (
    isSecureSwContext() &&
    typeof navigator !== "undefined" &&
    navigator.serviceWorker &&
    typeof navigator.serviceWorker.register === "function"
  ) {
    swRegPromise = getExistingRegistration().then(function (existing) {
      if (existing) return existing;
      return navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {
        return null;
      });
    });
  } else {
    swRegPromise = Promise.resolve(null);
  }

  window.addEventListener("beforeinstallprompt", function (ev) {
    ev.preventDefault();
    deferredPrompt = ev;
    dispatchInstallable(false);
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    dispatchInstallable(true);
  });

  window.CSGPwa = {
    _initialized: true,
    canPrompt: canPrompt,
    promptInstall: promptInstall,
    isStandalone: isPwaStandalone,
    canInstall: canPrompt,
    isInstalled: isPwaStandalone,
    getRegistration: function () {
      return swRegPromise;
    },
    install: promptInstall,
  };

  if (typeof document !== "undefined" && document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      markInstallButtons(canPrompt(), isPwaStandalone());
    }, { once: true });
  } else {
    markInstallButtons(canPrompt(), isPwaStandalone());
  }
})();
