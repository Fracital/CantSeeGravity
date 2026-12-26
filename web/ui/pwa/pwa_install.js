/*
 * Upstream-aligned PWA environment check (web/ui/pwa/pwa_install.js).
 * Mirrors Yj() and read-only getRegistration() in parity/reverse/bundles/main.js.
 * Does not register /sw.js, attach beforeinstallprompt/appinstalled listeners,
 * mutate invented window-control DOM selectors, or expose CSGPwa globals.
 */

(function () {
  if (typeof window === "undefined") return;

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
    return window.navigator && window.navigator.standalone === true;
  }

  function getExistingRegistration() {
    if (
      typeof navigator !== "undefined" &&
      navigator.serviceWorker &&
      typeof navigator.serviceWorker.getRegistration === "function"
    ) {
      return navigator.serviceWorker.getRegistration().catch(function () {
        return null;
      });
    }
    return Promise.resolve(null);
  }

  void isPwaStandalone();
  void getExistingRegistration();
})();
