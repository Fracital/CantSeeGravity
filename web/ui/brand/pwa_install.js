/*
 * CantSeeGravity PWA registration & beforeinstallprompt handler.
 * Registers /sw.js and wires window.csgTriggerPwaInstall() for the top-right
 * install/download button next to the window controls.
 */
(function () {
  var deferredPrompt = null;

  function setInstallButtonsState(installable) {
    var btns = document.querySelectorAll(
      '#window-control-install, #csg-pwa-install-btn, [data-testid="window-control-install"], [data-action="chrome.pwa_install"]'
    );
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute("data-pwa-installable", installable ? "1" : "0");
    }
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
    setInstallButtonsState(true);
    window.dispatchEvent(new CustomEvent("csg:pwa-installable"));
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    setInstallButtonsState(false);
    window.dispatchEvent(new CustomEvent("csg:pwa-installed"));
  });

  window.csgTriggerPwaInstall = function () {
    if (!deferredPrompt) {
      return Promise.resolve({ outcome: "unavailable" });
    }
    var promptEvent = deferredPrompt;
    deferredPrompt = null;
    setInstallButtonsState(false);
    return Promise.resolve(promptEvent.prompt()).then(function () {
      return promptEvent.userChoice || { outcome: "accepted" };
    });
  };

  document.addEventListener("click", function (ev) {
    var target = ev.target && ev.target.closest
      ? ev.target.closest('#window-control-install, #csg-pwa-install-btn, [data-testid="window-control-install"], [data-action="chrome.pwa_install"]')
      : null;
    if (target) {
      window.csgTriggerPwaInstall();
    }
  });

  if ("serviceWorker" in navigator) {
    var registerSw = function () {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {});
    };
    if (document.readyState === "complete") {
      registerSw();
    } else {
      window.addEventListener("load", registerSw, { once: true });
    }
  }
})();
