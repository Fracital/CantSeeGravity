/*
 * Global popover and menu exclusivity coordinator.
 * Classic script (<script defer>) compatible: attaches window.CSGOverlayCoordinator
 * with no ES module syntax and guards against double-load.
 */
(function () {
  "use strict";

  var win = typeof window !== "undefined" ? window : null;
  if (!win || win.CSGOverlayCoordinator) return;

  var CLOSE_EVENT = "csg:close-all-popovers";
  var active = new Map();
  var isDispatching = false;

  function dispatchCloseAll(exceptId) {
    if (isDispatching) return;
    if (typeof win.dispatchEvent !== "function") return;
    var CustomEventCtor =
      win.CustomEvent || (typeof CustomEvent === "function" ? CustomEvent : null);
    if (!CustomEventCtor) return;
    isDispatching = true;
    try {
      win.dispatchEvent(
        new CustomEventCtor(CLOSE_EVENT, {
          detail: { except: exceptId || "" }
        })
      );
    } catch (_err) {
      /* keep coordinator resilient to listener errors */
    } finally {
      isDispatching = false;
    }
  }

  function closeRegisteredExcept(keepId) {
    var toClose = [];
    active.forEach(function (fn, existingId) {
      if (existingId !== keepId) {
        toClose.push([existingId, fn]);
      }
    });
    for (var i = 0; i < toClose.length; i++) {
      active.delete(toClose[i][0]);
    }
    for (var j = 0; j < toClose.length; j++) {
      var closeFn = toClose[j][1];
      if (typeof closeFn === "function") {
        try {
          closeFn();
        } catch (_err) {
          /* isolate throwing overlay teardown */
        }
      }
    }
  }

  function claim(id, closeFn) {
    var key = String(id || "");
    if (!key) return;
    closeRegisteredExcept(key);
    if (typeof closeFn === "function") {
      active.set(key, closeFn);
    } else {
      active.delete(key);
    }
    dispatchCloseAll(key);
  }

  function release(id) {
    var key = String(id || "");
    if (!key) return;
    active.delete(key);
  }

  function closeAll(exceptId) {
    var keep = exceptId ? String(exceptId) : "";
    closeRegisteredExcept(keep);
    dispatchCloseAll(keep);
  }

  function getActiveIds() {
    return Array.from(active.keys());
  }

  function hasActive() {
    return active.size > 0;
  }

  if (typeof win.addEventListener === "function") {
    win.addEventListener("keydown", function (ev) {
      if (!ev || ev.key !== "Escape" || ev.defaultPrevented) return;
      if (active.size === 0) return;
      closeAll("");
    });
    win.addEventListener("popstate", function () {
      closeAll("");
    });
  }

  win.CSGOverlayCoordinator = {
    claim: claim,
    release: release,
    closeAll: closeAll,
    getActiveIds: getActiveIds,
    hasActive: hasActive
  };
})();
