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
  var stack = [];
  var isDispatching = false;

  function removeFromStack(key) {
    for (var i = stack.length - 1; i >= 0; i--) {
      if (stack[i].id === key) {
        stack.splice(i, 1);
      }
    }
  }

  function push(id, closeFn) {
    var key = String(id || "");
    if (!key) return;
    removeFromStack(key);
    stack.push({ id: key, closeFn: typeof closeFn === "function" ? closeFn : null });
  }

  function pop(id) {
    if (stack.length === 0) return null;
    if (id !== undefined && id !== null && id !== "") {
      var key = String(id);
      for (var i = stack.length - 1; i >= 0; i--) {
        if (stack[i].id === key) {
          var removed = stack.splice(i, 1)[0];
          return removed ? removed.id : null;
        }
      }
      return null;
    }
    var top = stack.pop();
    if (top && typeof top.closeFn === "function") {
      try {
        top.closeFn();
      } catch (_err) {
        /* isolate throwing overlay teardown */
      }
    }
    return top ? top.id : null;
  }

  function peek() {
    if (stack.length > 0) return stack[stack.length - 1].id;
    var keys = Array.from(active.keys());
    return keys.length > 0 ? keys[keys.length - 1] : null;
  }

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
    removeFromStack(key);
  }

  function closeAll(exceptId) {
    var keep = exceptId ? String(exceptId) : "";
    closeRegisteredExcept(keep);
    var stackToClose = [];
    for (var s = stack.length - 1; s >= 0; s--) {
      if (stack[s].id !== keep) {
        stackToClose.push(stack[s]);
        stack.splice(s, 1);
      }
    }
    for (var t = 0; t < stackToClose.length; t++) {
      var sFn = stackToClose[t].closeFn;
      if (typeof sFn === "function") {
        try {
          sFn();
        } catch (_err) {
          /* isolate throwing overlay teardown */
        }
      }
    }
    dispatchCloseAll(keep);
  }

  function getActiveIds() {
    var ids = Array.from(active.keys());
    for (var i = 0; i < stack.length; i++) {
      if (ids.indexOf(stack[i].id) === -1) ids.push(stack[i].id);
    }
    return ids;
  }

  function hasActive() {
    return active.size > 0 || stack.length > 0;
  }

  if (typeof win.addEventListener === "function") {
    win.addEventListener("keydown", function (ev) {
      if (!ev || ev.key !== "Escape" || ev.defaultPrevented) return;
      if (stack.length > 0) {
        ev.preventDefault();
        if (typeof ev.stopPropagation === "function") ev.stopPropagation();
        pop();
        return;
      }
      if (active.size === 0) return;
      ev.preventDefault();
      if (typeof ev.stopPropagation === "function") ev.stopPropagation();
      if (active.size === 1) {
        closeAll("");
        return;
      }
      var keys = Array.from(active.keys());
      var topKey = keys[keys.length - 1];
      var topFn = active.get(topKey);
      active.delete(topKey);
      if (typeof topFn === "function") {
        try {
          topFn();
        } catch (_err) {
          /* isolate throwing overlay teardown */
        }
      }
    });
    win.addEventListener("popstate", function () {
      closeAll("");
    });
  }

  win.CSGOverlayCoordinator = {
    claim: claim,
    release: release,
    push: push,
    pop: pop,
    peek: peek,
    closeAll: closeAll,
    getActiveIds: getActiveIds,
    hasActive: hasActive
  };
})();
