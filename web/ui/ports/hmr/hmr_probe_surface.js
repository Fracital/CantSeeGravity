/*
 * Dev-only HMR status probe surface (web/ui/ports/hmr/hmr_probe_surface.js).
 * Mounted only by tools/hmr/dev_server.mjs; never included in dist/web/.
 */

export const HMR_PROBE_VERSION = "v1";
export const HMR_PROBE_LABEL = "CSG HMR Ready v1";

let activeCleanup = null;

export function mount() {
  let root = document.querySelector('[data-hmr-role="probe-dock"]');
  if (!root) {
    root = document.createElement("div");
    root.dataset.hmrRole = "probe-dock";
    root.className = "csg-hmr-probe-dock";
    document.body.appendChild(root);
  }

  let badge = document.querySelector('[data-hmr-role="probe-badge"]');
  if (!badge) {
    badge = document.createElement("span");
    badge.dataset.hmrRole = "probe-badge";
    badge.className = "csg-hmr-probe-badge";
    root.appendChild(badge);
  }
  badge.textContent = HMR_PROBE_LABEL;
  badge.dataset.hmrProbeVersion = HMR_PROBE_VERSION;

  let host = document.querySelector('[data-hmr-role="surface-host"]');
  if (!host) {
    host = document.createElement("div");
    host.dataset.hmrRole = "surface-host";
    host.className = "csg-hmr-surface-host";
    root.appendChild(host);
  }

  const onRemount = () => {
    badge.dataset.hmrRemounted = String(Number(badge.dataset.hmrRemounted || "0") + 1);
  };
  window.addEventListener("csg:surface-remount", onRemount);
  activeCleanup = () => window.removeEventListener("csg:surface-remount", onRemount);

  if (window.__csgHmr && typeof window.__csgHmr.registerModule === "function") {
    window.__csgHmr.registerModule("web/ui/ports/hmr/hmr_probe_surface.js", {
      mount,
      __hmrApply: mount,
      __hmrDispose,
    });
  }
  return { version: HMR_PROBE_VERSION, label: HMR_PROBE_LABEL };
}

export function __hmrApply() {
  return mount();
}

export function __hmrDispose() {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => mount(), { once: true });
  } else {
    mount();
  }
}
