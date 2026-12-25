/*
 * Antigravity PWA Registration & Install Controller (web/ui/pwa/pwa_install.js)
 * - Registers /sw.js with an explicit secure-context guard.
 * - Captures beforeinstallprompt and wires the top-right install/download button
 *   (#csg-pwa-install-btn / [data-testid="window-control-install"]) to trigger
 *   the real install prompt (or report unavailable cleanly without throwing).
 */

(function initCsgPwaInstall() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.CSGPwa && window.CSGPwa._pwaInstallWired) return;

  const BTN_SELECTOR =
    '#csg-pwa-install-btn, [data-testid="window-control-install"], [data-csg-action="pwa.install"]';

  let deferredPrompt = null;
  let installed = Boolean(
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
      window.navigator?.standalone === true
  );
  let swRegPromise = null;
  let lastResult = null;
  let inFlightPromise = null;
  let lastTriggerAt = 0;

  function isSecurePwaContext() {
    if (typeof window.isSecureContext === "boolean" && window.isSecureContext) {
      return true;
    }
    const proto = window.location?.protocol || "";
    const host = window.location?.hostname || "";
    return (
      proto === "https:" ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "[::1]"
    );
  }

  function syncButtons() {
    const canInstall = Boolean(deferredPrompt) && !installed;
    const btns = document.querySelectorAll(BTN_SELECTOR);
    for (const btn of btns) {
      btn.dataset.pwaCanInstall = canInstall ? "1" : "0";
      btn.dataset.pwaInstalled = installed ? "1" : "0";
      btn.setAttribute(
        "aria-label",
        installed ? "Antigravity Installed" : "Install Antigravity App"
      );
      btn.setAttribute(
        "title",
        installed ? "Antigravity Installed" : "Install Antigravity App"
      );
    }
    window.dispatchEvent(
      new CustomEvent("csg:pwa-state", {
        detail: { canInstall, installed, secureContext: isSecurePwaContext() },
      })
    );
  }

  window.addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    deferredPrompt = ev;
    inFlightPromise = null;
    syncButtons();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installed = true;
    syncButtons();
  });

  if ("serviceWorker" in navigator && isSecurePwaContext()) {
    swRegPromise = navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch((err) => {
        console.warn("[csg-pwa] service worker registration failed:", err);
        return null;
      });
  }

  async function triggerInstall() {
    if (inFlightPromise) return inFlightPromise;
    const now = Date.now();
    if (lastResult && now - lastTriggerAt < 50) {
      return lastResult;
    }
    lastTriggerAt = now;

    const run = async () => {
      if (installed) {
        lastResult = { outcome: "installed", prompted: false };
        window.dispatchEvent(
          new CustomEvent("csg:pwa-install-result", { detail: lastResult })
        );
        return lastResult;
      }

      if (deferredPrompt && typeof deferredPrompt.prompt === "function") {
        const promptEv = deferredPrompt;
        deferredPrompt = null;
        lastResult = { outcome: "prompted", prompted: true };
        await promptEv.prompt();
        let choice = null;
        try {
          choice = await promptEv.userChoice;
        } catch (_) {
          choice = { outcome: "dismissed" };
        }
        if (choice && choice.outcome === "accepted") {
          installed = true;
        }
        lastResult = {
          outcome: (choice && choice.outcome) || "accepted",
          prompted: true,
        };
        syncButtons();
        window.dispatchEvent(
          new CustomEvent("csg:pwa-install-result", { detail: lastResult })
        );
        return lastResult;
      }

      lastResult = {
        outcome: "unavailable",
        prompted: false,
        reason: "no-beforeinstallprompt",
      };
      window.dispatchEvent(
        new CustomEvent("csg:pwa-install-fallback", {
          detail: { installed, canInstall: false, reason: "no-beforeinstallprompt" },
        })
      );
      window.dispatchEvent(
        new CustomEvent("csg:pwa-install-result", { detail: lastResult })
      );
      return lastResult;
    };

    inFlightPromise = run().finally(() => {
      inFlightPromise = null;
      lastTriggerAt = Date.now();
    });
    return inFlightPromise;
  }

  const api = {
    _initialized: true,
    _pwaInstallWired: true,
    isSecureContext: isSecurePwaContext,
    canInstall: () => Boolean(deferredPrompt) && !installed,
    isInstalled: () => installed,
    getRegistration: () => swRegPromise,
    getLastResult: () => lastResult,
    install: triggerInstall,
    promptInstall: triggerInstall,
  };

  window.CSGPwa = api;
  window.csgTriggerPwaInstall = triggerInstall;

  document.addEventListener("pointerdown", (ev) => {
    const btn = ev.target?.closest?.(BTN_SELECTOR);
    if (btn) btn.dataset.pressed = "1";
  });

  const clearPressed = () => {
    for (const btn of document.querySelectorAll(`${BTN_SELECTOR}[data-pressed="1"]`)) {
      delete btn.dataset.pressed;
    }
  };
  document.addEventListener("pointerup", clearPressed);
  document.addEventListener("pointercancel", clearPressed);

  document.addEventListener("click", (ev) => {
    const btn = ev.target?.closest?.(BTN_SELECTOR);
    if (!btn) return;
    ev.preventDefault();
    if (window.csgRuntime && typeof window.csgRuntime.dispatchEvent === "function") {
      window.csgRuntime.dispatchEvent(1718, 1, "chrome.pwa.install");
    }
    triggerInstall().catch((err) => {
      console.warn("[csg-pwa] install prompt failed:", err);
    });
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", syncButtons, { once: true });
  } else {
    syncButtons();
  }
})();
