/*
 * Dev-only HMR status probe surface (web/ui/ports/hmr/hmr_probe_surface.js).
 * Mounted only by tools/hmr/dev_server.mjs; never included in dist/web/.
 */

export function mount() {
  return null;
}

export function __hmrApply() {
  return mount();
}

export function __hmrDispose() {}
