/*
 * Antigravity Photo / Image Viewer tab (Slice 2).
 *
 * Matches real Antigravity right-side-pane image viewer 1:1:
 *   - Breadcrumb header (... > dir > filename.png + more / reload / list buttons)
 *   - Toolbar (Annotate | Pan | Grid segmented modes, - 100% + Fit 1:1 zoom controls,
 *     live WxH . size KB readout)
 *   - "Drag to select a region to comment" interactive bounding-box annotation overlay
 *     backed by localStorage + Dusk VFS + session CustomEvents
 *   - Smooth pan/drag, wheel zoom toward cursor, Fit / 1:1, double-click zoom toggle
 *   - Pixel/checkerboard grid overlay toggle (with pixelated rendering at >= 200%)
 *   - Keyboard shortcuts: + / - / 0 / 1 / g / a / h / Escape
 *
 * Uses verbatim Antigravity CSS tokens (--background, --card, --border, --secondary,
 * --primary, --foreground, --muted-foreground). Plain ASCII source, zero npm packages.
 */

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|ico|avif)$/i;

const STORAGE_PREFIX = "csg.photo.annotations.v1:";
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 8.0;
const ZOOM_STEP = 1.25;

export const PHOTO_VIEWER_TESTIDS = Object.freeze([
  "photo-viewer-root",
  "photo-viewer-header",
  "photo-viewer-breadcrumbs",
  "photo-viewer-more-btn",
  "photo-viewer-reload-btn",
  "photo-viewer-list-btn",
  "photo-viewer-toolbar",
  "photo-mode-annotate",
  "photo-mode-pan",
  "photo-mode-grid",
  "photo-zoom-out",
  "photo-zoom-pct",
  "photo-zoom-in",
  "photo-zoom-fit",
  "photo-zoom-actual",
  "photo-meta-readout",
  "photo-viewer-hint",
  "photo-viewer-stage",
  "photo-viewer-image",
  "photo-grid-overlay",
  "photo-selection-box",
  "photo-comment-composer",
  "photo-annotation-box",
  "photo-comments-drawer"
]);

/* Verbatim Material Symbols weight-300 SVGs (0 -960 960 960) */
const SVG_CHEVRON_RIGHT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-50"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"></path></svg>';
const SVG_IMAGE_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 csg-pv-file-icon"><path d="M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H747.69Q778-820 799-799t21,51.31v535.38Q820-182 799-161t-51.31,21H212.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-747.69q0-4.62-3.85-8.46T747.69-760H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85ZM270-290h423.08L561.54-465.38 449.23-319.23 368.46-420 270-290Z"></path></svg>';
const SVG_MORE_VERT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path></svg>';
const SVG_RELOAD =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-160q-134,0-227-93t-93-227t93-227t227-93q69,0 132,28.5T720-690v-110h60v230H550v-60h138q-34-54-90.5-82T480-740q-109,0-184.5,75.5T220-480t75.5,184.5T480-220q84,0 151.5-47.5T726-392h63q-29,105-115.5,168.5T480-160Z"></path></svg>';
const SVG_LIST =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M160-260v-60h420v60H160Zm0-190v-60h640v60H160Zm0-190v-60h640v60H160Z"></path></svg>';
const SVG_CLOSE_SM =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';
const SVG_CHECK_SM =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M382-253.85L168.62-467.23l42.77-42.77L382-339.38L748.62-706l42.77,42.77L382-253.85Z"></path></svg>';

const PHOTO_VIEWER_CSS = `
.csg-pv-root {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  background: transparent;
  color: var(--foreground);
  font-family: inherit;
  outline: none;
  position: relative;
  overflow: hidden;
  user-select: none;
}
.csg-pv-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 38px;
  min-height: 38px;
  padding: 0 10px 0 14px;
  border-bottom: 1px solid var(--border);
  background: transparent;
  flex-shrink: 0;
}
.csg-pv-breadcrumbs {
  display: flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  flex: 1;
  overflow: hidden;
  white-space: nowrap;
  font-size: 13px;
  line-height: 18px;
}
.csg-pv-crumb {
  color: var(--muted-foreground);
  background: transparent;
  border: 0;
  padding: 2px 4px;
  border-radius: 5px;
  font-size: 13px;
  line-height: 18px;
  cursor: pointer;
  flex-shrink: 1;
  min-width: 0;
  max-width: 180px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transition: color 120ms ease, background-color 120ms ease;
}
.csg-pv-crumb:hover {
  color: var(--foreground);
  background: var(--secondary);
}
.csg-pv-crumb-leaf {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--foreground);
  font-weight: 500;
  font-size: 13px;
  line-height: 18px;
  flex-shrink: 0;
  max-width: 55%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  padding-left: 2px;
}
.csg-pv-file-icon {
  color: color-mix(in srgb, var(--primary) 82%, var(--foreground));
}
.csg-pv-header-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
  position: relative;
}
.csg-pv-icon-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-pv-icon-btn:hover,
.csg-pv-icon-btn[aria-pressed="true"],
.csg-pv-icon-btn[aria-expanded="true"] {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-pv-badge {
  position: absolute;
  top: 2px;
  right: 2px;
  min-width: 14px;
  height: 14px;
  padding: 0 3px;
  border-radius: 9999px;
  background: var(--primary);
  color: var(--primary-foreground, #ffffff);
  font-size: 9px;
  font-weight: 600;
  line-height: 14px;
  text-align: center;
  pointer-events: none;
}
.csg-pv-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  height: 40px;
  min-height: 40px;
  padding: 0 14px;
  border-bottom: 1px solid var(--border);
  background: transparent;
  flex-shrink: 0;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
}
.csg-pv-toolbar::-webkit-scrollbar {
  display: none;
}
.csg-pv-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--card) 55%, transparent);
  flex-shrink: 0;
}
.csg-pv-seg-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  padding: 0 9px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-pv-seg-btn:hover {
  color: var(--foreground);
  background: color-mix(in srgb, var(--secondary) 55%, transparent);
}
#aux-side-panel .csg-pv-seg-btn:not(:disabled):hover {
  background-color: color-mix(in srgb, var(--secondary) 55%, transparent) !important;
  color: var(--foreground) !important;
}
.csg-pv-seg-btn[aria-pressed="true"],
#aux-side-panel .csg-pv-seg-btn[aria-pressed="true"]:not(:disabled):hover {
  background-color: var(--secondary) !important;
  color: var(--foreground) !important;
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--border) 90%, transparent);
}
.csg-pv-zoom-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.csg-pv-zoom-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 24px;
  min-width: 24px;
  padding: 0 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-pv-zoom-btn:hover {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-pv-zoom-pct {
  min-width: 42px;
  text-align: center;
  font-size: 12px;
  line-height: 16px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--foreground);
  background: transparent;
  border: 0;
  border-radius: 6px;
  padding: 2px 4px;
  cursor: pointer;
}
.csg-pv-zoom-pct:hover {
  background: var(--secondary);
}
.csg-pv-meta {
  font-size: 12px;
  line-height: 16px;
  font-variant-numeric: tabular-nums;
  color: var(--muted-foreground);
  white-space: nowrap;
  flex-shrink: 0;
}
.csg-pv-body {
  display: flex;
  flex: 1;
  min-width: 0;
  min-height: 0;
  position: relative;
  overflow: hidden;
}
.csg-pv-main {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  min-height: 0;
  position: relative;
  overflow: hidden;
}
.csg-pv-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 12px 14px 8px;
  font-size: 12px;
  line-height: 16px;
  color: var(--muted-foreground);
  text-align: center;
  flex-shrink: 0;
}
.csg-pv-stage {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  background: color-mix(in srgb, var(--background) 88%, #000000);
  display: flex;
  align-items: center;
  justify-content: center;
  touch-action: none;
}
.csg-pv-stage[data-mode="annotate"] {
  cursor: crosshair;
}
.csg-pv-stage[data-mode="pan"] {
  cursor: grab;
}
.csg-pv-stage[data-panning="true"] {
  cursor: grabbing;
}
.csg-pv-surface {
  position: absolute;
  top: 0;
  left: 0;
  transform-origin: 0 0;
  line-height: 0;
}
.csg-pv-surface[data-grid="true"] {
  background-color: #16161a;
  background-image:
    linear-gradient(45deg, rgba(255, 255, 255, 0.08) 25%, transparent 25%),
    linear-gradient(-45deg, rgba(255, 255, 255, 0.08) 25%, transparent 25%),
    linear-gradient(45deg, transparent 75%, rgba(255, 255, 255, 0.08) 75%),
    linear-gradient(-45deg, transparent 75%, rgba(255, 255, 255, 0.08) 75%);
  background-size: 16px 16px;
  background-position: 0 0, 0 8px, 8px -8px, -8px 0;
}
.csg-pv-img {
  display: block;
  max-width: none;
  max-height: none;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
}
.csg-pv-img[data-pixelated="true"] {
  image-rendering: pixelated;
}
.csg-pv-grid-overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  background-image:
    linear-gradient(to right, rgba(255, 255, 255, 0.14) 1px, transparent 1px),
    linear-gradient(to bottom, rgba(255, 255, 255, 0.14) 1px, transparent 1px);
  background-size: 32px 32px;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18);
  transition: opacity 120ms ease;
}
.csg-pv-grid-overlay[data-visible="true"] {
  opacity: 1;
}
.csg-pv-overlay-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.csg-pv-box {
  position: absolute;
  border: 1.5px solid var(--primary);
  background: color-mix(in srgb, var(--primary) 14%, transparent);
  border-radius: 3px;
  box-sizing: border-box;
  pointer-events: auto;
  cursor: pointer;
  transition: background-color 120ms ease;
}
.csg-pv-box:hover,
.csg-pv-box[data-active="true"] {
  background: color-mix(in srgb, var(--primary) 24%, transparent);
}
.csg-pv-box[data-resolved="true"] {
  border-style: dashed;
  opacity: 0.55;
}
.csg-pv-box-pin {
  position: absolute;
  top: -10px;
  left: -10px;
  min-width: 20px;
  height: 20px;
  padding: 0 5px;
  border-radius: 9999px;
  background: var(--primary);
  color: var(--primary-foreground, #ffffff);
  font-size: 11px;
  font-weight: 600;
  line-height: 20px;
  text-align: center;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.45);
  transform: scale(var(--pv-inv-zoom, 1));
  transform-origin: top left;
}
.csg-pv-selection {
  position: absolute;
  border: 1.5px dashed var(--primary);
  background: color-mix(in srgb, var(--primary) 18%, transparent);
  border-radius: 2px;
  box-sizing: border-box;
  pointer-events: none;
}
.csg-pv-selection-dim {
  position: absolute;
  bottom: -22px;
  right: 0;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--card);
  border: 1px solid var(--border);
  color: var(--foreground);
  font-size: 10px;
  line-height: 15px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  transform: scale(var(--pv-inv-zoom, 1));
  transform-origin: top right;
}
.csg-pv-composer {
  position: absolute;
  z-index: 30;
  width: 272px;
  max-width: calc(100% - 16px);
  padding: 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--card);
  color: var(--foreground);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.csg-pv-composer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}
.csg-pv-composer textarea {
  width: 100%;
  min-height: 60px;
  max-height: 140px;
  padding: 7px 8px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--background);
  color: var(--foreground);
  font-family: inherit;
  font-size: 12px;
  line-height: 17px;
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}
.csg-pv-composer textarea:focus {
  border-color: var(--primary);
}
.csg-pv-composer-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
}
.csg-pv-btn-ghost {
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--muted-foreground);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.csg-pv-btn-ghost:hover {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-pv-btn-primary {
  height: 26px;
  padding: 0 11px;
  border-radius: 6px;
  border: 0;
  background: var(--primary);
  color: var(--primary-foreground, #ffffff);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.csg-pv-btn-primary:hover,
#aux-side-panel .csg-pv-btn-primary:not(:disabled):hover {
  background-color: color-mix(in srgb, var(--primary) 88%, #ffffff) !important;
  color: var(--primary-foreground, #ffffff) !important;
}
.csg-pv-btn-primary:active,
#aux-side-panel .csg-pv-btn-primary:not(:disabled):active {
  background-color: color-mix(in srgb, var(--primary) 80%, #000000) !important;
  color: var(--primary-foreground, #ffffff) !important;
}
.csg-pv-menu {
  position: absolute;
  top: 34px;
  right: 0;
  z-index: 40;
  min-width: 184px;
  padding: 4px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--card);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.csg-pv-menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--foreground);
  font-size: 12px;
  line-height: 16px;
  text-align: left;
  cursor: pointer;
}
.csg-pv-menu-item:hover {
  background: var(--secondary);
}
#aux-side-panel .csg-pv-menu-item:not(:disabled):active {
  transform: none !important;
}
.csg-pv-menu-sep {
  height: 1px;
  margin: 3px 4px;
  background: var(--border);
}
.csg-pv-drawer {
  width: 260px;
  max-width: 45%;
  border-left: 1px solid var(--border);
  background: color-mix(in srgb, var(--card) 72%, transparent);
  display: flex;
  flex-direction: column;
  min-height: 0;
  flex-shrink: 0;
}
.csg-pv-drawer-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
  font-weight: 500;
  color: var(--foreground);
}
.csg-pv-drawer-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.csg-pv-comment-card {
  padding: 8px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--background) 75%, transparent);
  display: flex;
  flex-direction: column;
  gap: 4px;
  cursor: pointer;
  transition: border-color 120ms ease, background-color 120ms ease;
}
.csg-pv-comment-card:hover,
.csg-pv-comment-card[data-active="true"] {
  border-color: var(--primary);
  background: color-mix(in srgb, var(--secondary) 55%, transparent);
}
.csg-pv-comment-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}
.csg-pv-comment-text {
  font-size: 12px;
  line-height: 17px;
  color: var(--foreground);
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}
.csg-pv-comment-card-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
}
.csg-pv-mini-btn {
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--muted-foreground);
  font-size: 11px;
  cursor: pointer;
}
.csg-pv-mini-btn:hover {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-pv-status {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 13px;
  color: var(--muted-foreground);
  pointer-events: none;
}
@media (max-width: 767px) {
  .csg-pv-header {
    height: 44px;
    min-height: 44px;
    padding: 0 8px 0 10px;
    gap: 6px;
  }
  .csg-pv-icon-btn {
    width: 36px;
    height: 36px;
    min-width: 36px;
    min-height: 36px;
    touch-action: manipulation;
  }
  .csg-pv-toolbar {
    height: auto;
    min-height: 44px;
    flex-wrap: wrap;
    row-gap: 6px;
    column-gap: 8px;
    padding: 6px 10px;
    overflow-x: visible;
  }
  .csg-pv-seg-btn {
    height: 32px;
    min-height: 32px;
    padding: 0 10px;
    font-size: 12.5px;
    touch-action: manipulation;
  }
  .csg-pv-zoom-group {
    gap: 2px;
  }
  .csg-pv-zoom-btn,
  .csg-pv-zoom-pct {
    height: 32px;
    min-height: 32px;
    min-width: 32px;
    padding: 0 8px;
    font-size: 12.5px;
    touch-action: manipulation;
  }
  .csg-pv-hint {
    padding: 8px 10px 6px;
  }
  .csg-pv-drawer {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    width: 100%;
    max-width: 100%;
    height: 55%;
    max-height: 55%;
    border-left: 0;
    border-top: 1px solid var(--border);
    background: color-mix(in srgb, var(--card) 96%, transparent);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    z-index: 35;
  }
  .csg-pv-composer {
    width: min(320px, calc(100% - 16px));
  }
  .csg-pv-btn-ghost,
  .csg-pv-btn-primary {
    min-height: 34px;
    height: 34px;
    padding: 0 12px;
    touch-action: manipulation;
  }
  .csg-pv-menu {
    top: 40px;
  }
  .csg-pv-menu-item {
    min-height: 38px;
    padding: 8px 10px;
    font-size: 13px;
    touch-action: manipulation;
  }
}
`;

export function isImageFilePath(p) {
  if (typeof p !== "string") return false;
  const clean = p.trim().split("?")[0].split("#")[0];
  return IMAGE_EXT_RE.test(clean);
}

export function formatByteSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatPhotoMetadata(width, height, sizeBytes) {
  const w = Math.round(Number(width) || 0);
  const h = Math.round(Number(height) || 0);
  const dim = w > 0 && h > 0 ? `${w} \u00d7 ${h}` : "";
  const sz = formatByteSize(sizeBytes);
  if (dim && sz) return `${dim} \u00b7 ${sz}`;
  return dim || sz || "";
}

function guessMimeType(path) {
  const ext = String(path || "").split("?")[0].split("#")[0].split(".").pop().toLowerCase();
  if (ext === "png") return "image/png";
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "gif") return "image/gif";
  if (ext === "webp") return "image/webp";
  if (ext === "svg") return "image/svg+xml";
  if (ext === "bmp") return "image/bmp";
  if (ext === "ico") return "image/x-icon";
  if (ext === "avif") return "image/avif";
  return "application/octet-stream";
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function ensurePhotoViewerStyle() {
  if (typeof document === "undefined" || !document.head) return;
  if (document.getElementById("csg-photo-viewer-style")) return;
  const st = document.createElement("style");
  st.id = "csg-photo-viewer-style";
  st.textContent = PHOTO_VIEWER_CSS;
  document.head.appendChild(st);
}

function buildBreadcrumbSegments(rawPath, fallbackTitle) {
  const clean = String(rawPath || fallbackTitle || "image.png").replace(/^file:\/\//i, "").replace(/\\/g, "/");
  const parts = clean.split("/").filter(Boolean);
  if (parts.length === 0) {
    return { parents: [], leaf: fallbackTitle || "image.png", truncated: false };
  }
  const leaf = parts[parts.length - 1];
  const parentParts = parts.slice(0, -1);
  if (parentParts.length <= 2) {
    return {
      parents: parentParts.map((label, idx) => ({
        label,
        path: "/" + parentParts.slice(0, idx + 1).join("/")
      })),
      leaf,
      truncated: false
    };
  }
  const tail = parentParts.slice(-2);
  const startIdx = parentParts.length - 2;
  return {
    parents: tail.map((label, i) => ({
      label,
      path: "/" + parentParts.slice(0, startIdx + i + 1).join("/")
    })),
    leaf,
    truncated: true
  };
}

function loadAnnotations(storageKey) {
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(STORAGE_PREFIX + storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    }
  } catch {}
  return [];
}

function saveAnnotations(storageKey, list) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(STORAGE_PREFIX + storageKey, JSON.stringify(list));
    }
  } catch {}
  try {
    const vfs = typeof window !== "undefined" ? window.CSGDusk?.vfs : null;
    if (vfs && typeof vfs.writeFile === "function") {
      const safeName = storageKey.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80) || "image";
      Promise.resolve(vfs.writeFile(`/.csg/photo-annotations/${safeName}.json`, JSON.stringify(list, null, 2))).catch(() => {});
    }
  } catch {}
}

function estimateDataUrlBytes(dataUrl) {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return 0;
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return 0;
  const meta = dataUrl.slice(0, comma);
  const body = dataUrl.slice(comma + 1);
  if (/;base64/i.test(meta)) {
    const pad = body.endsWith("==") ? 2 : (body.endsWith("=") ? 1 : 0);
    return Math.max(0, Math.floor((body.length * 3) / 4) - pad);
  }
  return body.length;
}

function resolveApiBase(overrideBase) {
  if (typeof overrideBase === "string" && overrideBase.length > 0) {
    return overrideBase.replace(/\/+$/, "");
  }
  if (typeof window !== "undefined") {
    const b =
      (typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
      (window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
      "";
    if (b) return b.replace(/\/+$/, "");
  }
  return "";
}

async function resolveImageSource({ path, src, sizeBytes, remoteBase, conversationId, fetchFn }) {
  const mime = guessMimeType(path || src);
  if (src && typeof src === "string") {
    let resolvedSrc = src;
    if (/\/api\/file\?/i.test(resolvedSrc) && !/[?&]raw=1(?:&|$)/i.test(resolvedSrc)) {
      resolvedSrc += "&raw=1";
    }
    let bytes = Number(sizeBytes) || 0;
    if (!bytes && resolvedSrc.startsWith("data:")) {
      bytes = estimateDataUrlBytes(resolvedSrc);
    }
    if (!bytes && typeof fetchFn === "function" && !resolvedSrc.startsWith("data:") && !resolvedSrc.startsWith("blob:")) {
      try {
        const res = await fetchFn(resolvedSrc, { credentials: "include" });
        if (res && res.ok) {
          const ct = String(res.headers?.get?.("content-type") || "").toLowerCase();
          if (ct.includes("json")) {
            const json = await res.json().catch(() => null);
            if (json) {
              const sz = Number(json.size || json.sizeBytes || 0);
              if (typeof json.dataUrl === "string" && json.dataUrl.startsWith("data:")) {
                return { url: json.dataUrl, revoke: false, sizeBytes: sz || estimateDataUrlBytes(json.dataUrl) };
              }
              if (typeof json.content === "string" && json.content.length > 0) {
                const dataUrl = `data:${json.mime || mime};base64,${json.content}`;
                return { url: dataUrl, revoke: false, sizeBytes: sz || estimateDataUrlBytes(dataUrl) };
              }
            }
          } else {
            const blob = await res.blob();
            bytes = blob.size || bytes;
            if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
              return { url: URL.createObjectURL(blob), revoke: true, sizeBytes: bytes };
            }
          }
        }
      } catch {}
    }
    return { url: resolvedSrc, revoke: false, sizeBytes: bytes };
  }

  /* 1. Try Dusk VFS first for local workspace / guest files */
  try {
    const vfs = typeof window !== "undefined" ? window.CSGDusk?.vfs : null;
    if (vfs && typeof vfs.readFile === "function" && path) {
      const raw = await vfs.readFile(path);
      if (raw instanceof Uint8Array && raw.byteLength > 0) {
        const blob = new Blob([raw], { type: mime });
        return { url: URL.createObjectURL(blob), revoke: true, sizeBytes: raw.byteLength };
      }
      if (typeof raw === "string" && raw.length > 0) {
        if (raw.startsWith("data:image/")) {
          return { url: raw, revoke: false, sizeBytes: estimateDataUrlBytes(raw) };
        }
        if (mime === "image/svg+xml") {
          const blob = new Blob([raw], { type: mime });
          return { url: URL.createObjectURL(blob), revoke: true, sizeBytes: blob.size };
        }
      }
    }
  } catch {}

  /* 2. Try daemon /api/file endpoint */
  if (path && typeof fetchFn === "function") {
    const base = resolveApiBase(remoteBase);
    const qs = new URLSearchParams();
    qs.set("path", path);
    if (conversationId) qs.set("id", conversationId);
    const urls = Array.from(new Set([
      `${base}/api/file?${qs.toString()}`,
      ...(path.startsWith("/") ? [path] : [])
    ]));
    for (const u of urls) {
      try {
        const res = await fetchFn(u, { credentials: "include" });
        if (!res || !res.ok) continue;
        const ct = String(res.headers?.get?.("content-type") || "").toLowerCase();
        if (ct.startsWith("image/")) {
          const blob = await res.blob();
          return { url: URL.createObjectURL(blob), revoke: true, sizeBytes: blob.size };
        }
        if (ct.includes("json")) {
          const json = await res.json().catch(() => null);
          if (!json) continue;
          const sz = Number(json.size || json.sizeBytes || 0);
          if (typeof json.dataUrl === "string" && json.dataUrl.startsWith("data:")) {
            return { url: json.dataUrl, revoke: false, sizeBytes: sz || estimateDataUrlBytes(json.dataUrl) };
          }
          if (typeof json.content === "string" && json.encoding === "base64") {
            const dataUrl = `data:${json.mime || mime};base64,${json.content}`;
            return { url: dataUrl, revoke: false, sizeBytes: sz || estimateDataUrlBytes(dataUrl) };
          }
          if (typeof json.content === "string" && mime === "image/svg+xml") {
            const blob = new Blob([json.content], { type: mime });
            return { url: URL.createObjectURL(blob), revoke: true, sizeBytes: sz || blob.size };
          }
        }
      } catch {}
    }
  }

  return { url: "", revoke: false, sizeBytes: Number(sizeBytes) || 0 };
}

export function mountPhotoViewer(containerEl, options = {}) {
  if (!containerEl || typeof document === "undefined") return null;
  ensurePhotoViewerStyle();

  const filePath = String(options.path || options.uri || options.src || "image.png").trim();
  const fileTitle = String(options.title || filePath.split(/[\\/]/).pop() || "image.png");
  const fetchImpl = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? (u, init) => fetch(u, init) : null);

  const state = {
    path: filePath,
    title: fileTitle,
    src: options.src || "",
    mode: options.initialMode === "pan" ? "pan" : "annotate",
    grid: Boolean(options.initialGrid),
    zoom: 1,
    fitZoom: 1,
    panX: 0,
    panY: 0,
    naturalWidth: 0,
    naturalHeight: 0,
    sizeBytes: Number(options.sizeBytes) || 0,
    loaded: false,
    error: "",
    moreMenuOpen: false,
    drawerOpen: Boolean(options.initialDrawerOpen),
    activeCommentId: null,
    draftBox: null,
    objectUrl: null,
    comments: loadAnnotations(filePath)
  };

  let destroyed = false;
  let spacePanning = false;
  let dragState = null;
  let loadSeq = 0;

  const crumbs = buildBreadcrumbSegments(state.path, state.title);
  const crumbsHtml = [
    crumbs.truncated ? '<span class="csg-pv-crumb" style="cursor:default;padding-inline:2px;">...</span>' + SVG_CHEVRON_RIGHT : "",
    ...crumbs.parents.map((p) =>
      `<button type="button" class="csg-pv-crumb" data-pv-crumb="${escapeHtml(p.path)}" title="${escapeHtml(p.path)}">${escapeHtml(p.label)}</button>${SVG_CHEVRON_RIGHT}`
    ),
    `<span class="csg-pv-crumb-leaf" title="${escapeHtml(state.path)}">${SVG_IMAGE_ICON}<span class="truncate">${escapeHtml(crumbs.leaf)}</span></span>`
  ].join("");

  containerEl.innerHTML =
    `<div class="csg-pv-root" data-testid="photo-viewer-root" tabindex="0">` +
    `<div class="csg-pv-header" data-testid="photo-viewer-header">` +
    `<div class="csg-pv-breadcrumbs" data-testid="photo-viewer-breadcrumbs">${crumbsHtml}</div>` +
    `<div class="csg-pv-header-actions">` +
    `<button type="button" class="csg-pv-icon-btn" data-testid="photo-viewer-more-btn" aria-label="More actions" title="More actions" aria-haspopup="menu" aria-expanded="false">${SVG_MORE_VERT}</button>` +
    `<button type="button" class="csg-pv-icon-btn" data-testid="photo-viewer-reload-btn" aria-label="Reload image" title="Reload image">${SVG_RELOAD}</button>` +
    `<button type="button" class="csg-pv-icon-btn" data-testid="photo-viewer-list-btn" aria-label="Toggle comments list" title="Region comments" aria-pressed="${state.drawerOpen ? "true" : "false"}">${SVG_LIST}<span class="csg-pv-badge" data-pv-count-badge style="display:none;">0</span></button>` +
    `<div class="csg-pv-menu" data-pv-more-menu role="menu" style="display:none;">` +
    `<button type="button" class="csg-pv-menu-item" role="menuitem" data-pv-menu-action="copy-path">Copy path</button>` +
    `<button type="button" class="csg-pv-menu-item" role="menuitem" data-pv-menu-action="download">Download image</button>` +
    `<button type="button" class="csg-pv-menu-item" role="menuitem" data-pv-menu-action="export-comments">Copy comments JSON</button>` +
    `<div class="csg-pv-menu-sep" role="separator"></div>` +
    `<button type="button" class="csg-pv-menu-item" role="menuitem" data-pv-menu-action="reset-view">Reset view (0)</button>` +
    `<button type="button" class="csg-pv-menu-item" role="menuitem" data-pv-menu-action="clear-comments">Clear all comments</button>` +
    `</div>` +
    `</div>` +
    `</div>` +
    `<div class="csg-pv-toolbar" data-testid="photo-viewer-toolbar">` +
    `<div class="csg-pv-seg" role="group" aria-label="Viewer mode">` +
    `<button type="button" class="csg-pv-seg-btn" data-testid="photo-mode-annotate" aria-pressed="${state.mode === "annotate" ? "true" : "false"}" title="Annotate mode (A)">Annotate</button>` +
    `<button type="button" class="csg-pv-seg-btn" data-testid="photo-mode-pan" aria-pressed="${state.mode === "pan" ? "true" : "false"}" title="Pan mode (H)">Pan</button>` +
    `<button type="button" class="csg-pv-seg-btn" data-testid="photo-mode-grid" aria-pressed="${state.grid ? "true" : "false"}" title="Toggle pixel grid (G)">Grid</button>` +
    `</div>` +
    `<div class="csg-pv-zoom-group" role="group" aria-label="Zoom controls">` +
    `<button type="button" class="csg-pv-zoom-btn" data-testid="photo-zoom-out" aria-label="Zoom out" title="Zoom out (-)">-</button>` +
    `<button type="button" class="csg-pv-zoom-pct" data-testid="photo-zoom-pct" title="Reset to 100% (1)">100%</button>` +
    `<button type="button" class="csg-pv-zoom-btn" data-testid="photo-zoom-in" aria-label="Zoom in" title="Zoom in (+)">+</button>` +
    `<button type="button" class="csg-pv-zoom-btn" data-testid="photo-zoom-fit" title="Fit to view (0)">Fit</button>` +
    `<button type="button" class="csg-pv-zoom-btn" data-testid="photo-zoom-actual" title="Actual size 1:1 (1)">1:1</button>` +
    `</div>` +
    `<div class="csg-pv-meta" data-testid="photo-meta-readout">${escapeHtml(formatPhotoMetadata(0, 0, state.sizeBytes))}</div>` +
    `</div>` +
    `<div class="csg-pv-body">` +
    `<div class="csg-pv-main">` +
    `<div class="csg-pv-hint" data-testid="photo-viewer-hint">Drag to select a region to comment</div>` +
    `<div class="csg-pv-stage" data-testid="photo-viewer-stage" data-mode="${state.mode}">` +
    `<div class="csg-pv-surface" data-pv-surface data-grid="${state.grid ? "true" : "false"}">` +
    `<img class="csg-pv-img" data-testid="photo-viewer-image" alt="${escapeHtml(state.title)}" draggable="false" />` +
    `<div class="csg-pv-grid-overlay" data-testid="photo-grid-overlay" data-visible="${state.grid ? "true" : "false"}"></div>` +
    `<div class="csg-pv-overlay-layer" data-pv-annotations></div>` +
    `<div class="csg-pv-selection" data-testid="photo-selection-box" style="display:none;"><span class="csg-pv-selection-dim" data-pv-sel-dim></span></div>` +
    `</div>` +
    `<div class="csg-pv-status" data-pv-status>Loading image...</div>` +
    `</div>` +
    `</div>` +
    `<aside class="csg-pv-drawer" data-testid="photo-comments-drawer" style="display:${state.drawerOpen ? "flex" : "none"};">` +
    `<div class="csg-pv-drawer-head">` +
    `<span data-pv-drawer-title>Comments (0)</span>` +
    `<button type="button" class="csg-pv-icon-btn" data-pv-drawer-close aria-label="Close comments">${SVG_CLOSE_SM}</button>` +
    `</div>` +
    `<div class="csg-pv-drawer-list" data-pv-drawer-list></div>` +
    `</aside>` +
    `</div>` +
    `</div>`;

  const rootEl = containerEl.querySelector('[data-testid="photo-viewer-root"]');
  const stageEl = rootEl.querySelector('[data-testid="photo-viewer-stage"]');
  const surfaceEl = rootEl.querySelector("[data-pv-surface]");
  const imgEl = rootEl.querySelector('[data-testid="photo-viewer-image"]');
  const gridOverlayEl = rootEl.querySelector('[data-testid="photo-grid-overlay"]');
  const annotationsEl = rootEl.querySelector("[data-pv-annotations]");
  const selBoxEl = rootEl.querySelector('[data-testid="photo-selection-box"]');
  const selDimEl = rootEl.querySelector("[data-pv-sel-dim]");
  const statusEl = rootEl.querySelector("[data-pv-status]");
  const hintEl = rootEl.querySelector('[data-testid="photo-viewer-hint"]');
  const metaEl = rootEl.querySelector('[data-testid="photo-meta-readout"]');
  const zoomPctEl = rootEl.querySelector('[data-testid="photo-zoom-pct"]');
  const btnAnnotate = rootEl.querySelector('[data-testid="photo-mode-annotate"]');
  const btnPan = rootEl.querySelector('[data-testid="photo-mode-pan"]');
  const btnGrid = rootEl.querySelector('[data-testid="photo-mode-grid"]');
  const btnMore = rootEl.querySelector('[data-testid="photo-viewer-more-btn"]');
  const moreMenuEl = rootEl.querySelector("[data-pv-more-menu]");
  const btnReload = rootEl.querySelector('[data-testid="photo-viewer-reload-btn"]');
  const btnList = rootEl.querySelector('[data-testid="photo-viewer-list-btn"]');
  const countBadgeEl = rootEl.querySelector("[data-pv-count-badge]");
  const drawerEl = rootEl.querySelector('[data-testid="photo-comments-drawer"]');
  const drawerTitleEl = rootEl.querySelector("[data-pv-drawer-title]");
  const drawerListEl = rootEl.querySelector("[data-pv-drawer-list]");
  const drawerCloseEl = rootEl.querySelector("[data-pv-drawer-close]");

  let composerEl = null;

  const updateMeta = () => {
    metaEl.textContent = formatPhotoMetadata(state.naturalWidth, state.naturalHeight, state.sizeBytes);
  };

  const applyTransform = () => {
    surfaceEl.style.transform = `translate3d(${Math.round(state.panX * 100) / 100}px, ${Math.round(state.panY * 100) / 100}px, 0) scale(${state.zoom})`;
    surfaceEl.style.setProperty("--pv-inv-zoom", String(Number((1 / Math.max(MIN_ZOOM, state.zoom)).toFixed(4))));
    zoomPctEl.textContent = `${Math.round(state.zoom * 100)}%`;
    imgEl.setAttribute("data-pixelated", state.grid || state.zoom >= 2 ? "true" : "false");
    positionComposer();
  };

  const centerAtZoom = (z) => {
    const rect = stageEl.getBoundingClientRect();
    const sw = rect.width || 640;
    const sh = rect.height || 420;
    const iw = state.naturalWidth || imgEl.naturalWidth || 1;
    const ih = state.naturalHeight || imgEl.naturalHeight || 1;
    state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
    state.panX = Math.round((sw - iw * state.zoom) / 2);
    state.panY = Math.round((sh - ih * state.zoom) / 2);
    applyTransform();
  };

  const fitToView = () => {
    const rect = stageEl.getBoundingClientRect();
    const sw = Math.max(64, (rect.width || 640) - 48);
    const sh = Math.max(64, (rect.height || 420) - 48);
    const iw = state.naturalWidth || imgEl.naturalWidth || 1;
    const ih = state.naturalHeight || imgEl.naturalHeight || 1;
    const fit = Math.min(1, sw / iw, sh / ih);
    state.fitZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, fit));
    centerAtZoom(state.fitZoom);
  };

  const setActualSize = () => {
    centerAtZoom(1);
  };

  const zoomAtPoint = (nextZoom, clientX, clientY) => {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    const rect = stageEl.getBoundingClientRect();
    const sx = clientX != null ? clientX - rect.left : rect.width / 2;
    const sy = clientY != null ? clientY - rect.top : rect.height / 2;
    const imgX = (sx - state.panX) / state.zoom;
    const imgY = (sy - state.panY) / state.zoom;
    state.zoom = clamped;
    state.panX = sx - imgX * state.zoom;
    state.panY = sy - imgY * state.zoom;
    applyTransform();
  };

  const setMode = (nextMode) => {
    state.mode = nextMode === "pan" ? "pan" : "annotate";
    btnAnnotate.setAttribute("aria-pressed", state.mode === "annotate" ? "true" : "false");
    btnPan.setAttribute("aria-pressed", state.mode === "pan" ? "true" : "false");
    stageEl.setAttribute("data-mode", state.mode);
    hintEl.textContent = state.mode === "annotate"
      ? "Drag to select a region to comment"
      : "Drag to pan, scroll to zoom";
  };

  const setGrid = (nextGrid) => {
    state.grid = Boolean(nextGrid);
    btnGrid.setAttribute("aria-pressed", state.grid ? "true" : "false");
    surfaceEl.setAttribute("data-grid", state.grid ? "true" : "false");
    gridOverlayEl.setAttribute("data-visible", state.grid ? "true" : "false");
    applyTransform();
  };

  const setMoreMenuOpen = (open) => {
    state.moreMenuOpen = Boolean(open);
    btnMore.setAttribute("aria-expanded", state.moreMenuOpen ? "true" : "false");
    moreMenuEl.style.display = state.moreMenuOpen ? "flex" : "none";
  };

  const setDrawerOpen = (open) => {
    state.drawerOpen = Boolean(open);
    btnList.setAttribute("aria-pressed", state.drawerOpen ? "true" : "false");
    drawerEl.style.display = state.drawerOpen ? "flex" : "none";
  };

  const closeComposer = () => {
    if (composerEl && composerEl.parentNode) {
      composerEl.parentNode.removeChild(composerEl);
    }
    composerEl = null;
    state.draftBox = null;
    selBoxEl.style.display = "none";
  };

  const positionComposer = () => {
    if (!composerEl || !state.draftBox) return;
    const rect = stageEl.getBoundingClientRect();
    const sw = rect.width || 400;
    const sh = rect.height || 300;
    const cw = composerEl.offsetWidth || 272;
    const ch = composerEl.offsetHeight || 168;
    const boxLeft = state.panX + state.draftBox.x * state.zoom;
    const boxBottom = state.panY + (state.draftBox.y + state.draftBox.h) * state.zoom;
    const left = Math.max(8, Math.min(Math.max(8, sw - cw - 8), boxLeft));
    const top = Math.max(8, Math.min(Math.max(8, sh - ch - 8), boxBottom + 8));
    composerEl.style.left = `${Math.round(left)}px`;
    composerEl.style.top = `${Math.round(top)}px`;
  };

  const openCommentComposer = (box) => {
    closeComposer();
    state.draftBox = box;
    selBoxEl.style.display = "block";
    selBoxEl.style.left = `${box.x}px`;
    selBoxEl.style.top = `${box.y}px`;
    selBoxEl.style.width = `${box.w}px`;
    selBoxEl.style.height = `${box.h}px`;
    /* Hide drag dimension badge once composer opens (composer header already shows Region WxH). */
    selDimEl.style.display = "none";

    composerEl = document.createElement("div");
    composerEl.className = "csg-pv-composer";
    composerEl.setAttribute("data-testid", "photo-comment-composer");
    composerEl.innerHTML =
      `<div class="csg-pv-composer-head">` +
      `<span>Region (${Math.round(box.x)}, ${Math.round(box.y)}) ${Math.round(box.w)}\u00d7${Math.round(box.h)}</span>` +
      `<button type="button" class="csg-pv-icon-btn" data-pv-cancel style="width:20px;height:20px;" aria-label="Cancel">${SVG_CLOSE_SM}</button>` +
      `</div>` +
      `<textarea data-pv-comment-input placeholder="Add a comment on this region..."></textarea>` +
      `<div class="csg-pv-composer-actions">` +
      `<button type="button" class="csg-pv-btn-ghost" data-pv-cancel>Cancel</button>` +
      `<button type="button" class="csg-pv-btn-primary" data-pv-submit>Comment</button>` +
      `</div>`;
    stageEl.appendChild(composerEl);
    positionComposer();

    const inputEl = composerEl.querySelector("[data-pv-comment-input]");
    const submitComment = () => {
      const text = String(inputEl.value || "").trim();
      if (!text) {
        inputEl.focus();
        return;
      }
      const iw = state.naturalWidth || 1;
      const ih = state.naturalHeight || 1;
      const entry = {
        id: `pv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        path: state.path,
        region: {
          x: Math.round(box.x),
          y: Math.round(box.y),
          w: Math.round(box.w),
          h: Math.round(box.h),
          nx: Number((box.x / iw).toFixed(4)),
          ny: Number((box.y / ih).toFixed(4)),
          nw: Number((box.w / iw).toFixed(4)),
          nh: Number((box.h / ih).toFixed(4))
        },
        text,
        resolved: false,
        createdAt: new Date().toISOString()
      };
      state.comments.push(entry);
      state.activeCommentId = entry.id;
      saveAnnotations(state.path, state.comments);
      closeComposer();
      renderAnnotations();
      setDrawerOpen(true);
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:photo-comment", { detail: entry }));
      }
    };

    composerEl.querySelectorAll("[data-pv-cancel]").forEach((b) => {
      b.addEventListener("click", (ev) => {
        ev.stopPropagation();
        closeComposer();
      });
    });
    composerEl.querySelector("[data-pv-submit]").addEventListener("click", (ev) => {
      ev.stopPropagation();
      submitComment();
    });
    inputEl.addEventListener("keydown", (ev) => {
      ev.stopPropagation();
      if (ev.key === "Escape") {
        ev.preventDefault();
        closeComposer();
      } else if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        submitComment();
      }
    });
    composerEl.addEventListener("pointerdown", (ev) => ev.stopPropagation());
    setTimeout(() => { if (inputEl && inputEl.isConnected) inputEl.focus(); }, 0);
  };

  const focusCommentRegion = (entry) => {
    if (!entry || !entry.region) return;
    state.activeCommentId = entry.id;
    const rect = stageEl.getBoundingClientRect();
    const cx = entry.region.x + entry.region.w / 2;
    const cy = entry.region.y + entry.region.h / 2;
    state.panX = Math.round((rect.width || 640) / 2 - cx * state.zoom);
    state.panY = Math.round((rect.height || 420) / 2 - cy * state.zoom);
    applyTransform();
    renderAnnotations();
  };

  const renderAnnotations = () => {
    const count = state.comments.length;
    countBadgeEl.textContent = String(count);
    countBadgeEl.style.display = count > 0 ? "inline-block" : "none";
    drawerTitleEl.textContent = `Comments (${count})`;

    annotationsEl.innerHTML = state.comments
      .map((c, idx) => {
        const r = c.region || { x: 0, y: 0, w: 0, h: 0 };
        const active = c.id === state.activeCommentId ? "true" : "false";
        const resolved = c.resolved ? "true" : "false";
        return (
          `<div class="csg-pv-box" data-testid="photo-annotation-box" data-comment-id="${escapeHtml(c.id)}" data-active="${active}" data-resolved="${resolved}" ` +
          `style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px;" title="${escapeHtml(c.text)}">` +
          `<span class="csg-pv-box-pin">${idx + 1}</span>` +
          `</div>`
        );
      })
      .join("");

    annotationsEl.querySelectorAll("[data-comment-id]").forEach((el) => {
      el.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const id = el.getAttribute("data-comment-id");
        state.activeCommentId = id;
        setDrawerOpen(true);
        renderAnnotations();
      });
    });

    if (count === 0) {
      drawerListEl.innerHTML =
        '<div style="padding:18px 8px;text-align:center;font-size:12px;color:var(--muted-foreground);">No region comments yet. Switch to Annotate and drag on the image.</div>';
      return;
    }

    drawerListEl.innerHTML = state.comments
      .map((c, idx) => {
        const r = c.region || { x: 0, y: 0, w: 0, h: 0 };
        const active = c.id === state.activeCommentId ? "true" : "false";
        return (
          `<div class="csg-pv-comment-card" data-pv-card-id="${escapeHtml(c.id)}" data-active="${active}">` +
          `<div class="csg-pv-comment-card-head">` +
          `<span>#${idx + 1} (${r.x}, ${r.y}) ${r.w}\u00d7${r.h}</span>` +
          `<span>${c.resolved ? "Resolved" : "Open"}</span>` +
          `</div>` +
          `<div class="csg-pv-comment-text">${escapeHtml(c.text)}</div>` +
          `<div class="csg-pv-comment-card-actions">` +
          `<button type="button" class="csg-pv-mini-btn" data-pv-act="resolve" data-id="${escapeHtml(c.id)}">${c.resolved ? "Reopen" : "Resolve"}</button>` +
          `<button type="button" class="csg-pv-mini-btn" data-pv-act="send" data-id="${escapeHtml(c.id)}">Send to chat</button>` +
          `<button type="button" class="csg-pv-mini-btn" data-pv-act="delete" data-id="${escapeHtml(c.id)}">Delete</button>` +
          `</div>` +
          `</div>`
        );
      })
      .join("");

    drawerListEl.querySelectorAll("[data-pv-card-id]").forEach((card) => {
      card.addEventListener("click", (ev) => {
        if (ev.target && ev.target.closest && ev.target.closest("[data-pv-act]")) return;
        const id = card.getAttribute("data-pv-card-id");
        const entry = state.comments.find((x) => x.id === id);
        if (entry) focusCommentRegion(entry);
      });
    });

    drawerListEl.querySelectorAll("[data-pv-act]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const act = btn.getAttribute("data-pv-act");
        const id = btn.getAttribute("data-id");
        const entry = state.comments.find((x) => x.id === id);
        if (!entry) return;
        if (act === "resolve") {
          entry.resolved = !entry.resolved;
          saveAnnotations(state.path, state.comments);
          renderAnnotations();
        } else if (act === "delete") {
          state.comments = state.comments.filter((x) => x.id !== id);
          if (state.activeCommentId === id) state.activeCommentId = null;
          saveAnnotations(state.path, state.comments);
          renderAnnotations();
        } else if (act === "send") {
          const r = entry.region || { x: 0, y: 0, w: 0, h: 0 };
          const prompt = `[Image ${state.title} region (${r.x},${r.y} ${r.w}x${r.h})]: ${entry.text}`;
          if (typeof window !== "undefined") {
            window.dispatchEvent(new CustomEvent("csg:insert-chat-prompt", { detail: { text: prompt, comment: entry } }));
          }
          const promptInput = document.getElementById("csg-shell-prompt");
          if (promptInput && "value" in promptInput) {
            promptInput.value = promptInput.value ? `${promptInput.value}\n${prompt}` : prompt;
            promptInput.dispatchEvent(new Event("input", { bubbles: true }));
            promptInput.focus();
          }
        }
      });
    });
  };

  const clientToImageCoords = (clientX, clientY) => {
    const rect = stageEl.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const ix = (sx - state.panX) / state.zoom;
    const iy = (sy - state.panY) / state.zoom;
    const maxW = state.naturalWidth || imgEl.naturalWidth || 1;
    const maxH = state.naturalHeight || imgEl.naturalHeight || 1;
    return {
      x: Math.max(0, Math.min(maxW, ix)),
      y: Math.max(0, Math.min(maxH, iy))
    };
  };

  const loadImage = async () => {
    const seq = ++loadSeq;
    statusEl.style.display = "flex";
    statusEl.textContent = "Loading image...";
    const resolved = await resolveImageSource({
      path: state.path,
      src: state.src,
      sizeBytes: state.sizeBytes,
      remoteBase: options.remoteBase,
      conversationId: options.conversationId,
      fetchFn: fetchImpl
    });
    if (destroyed || seq !== loadSeq) {
      if (resolved.revoke && resolved.url) {
        try { URL.revokeObjectURL(resolved.url); } catch {}
      }
      return;
    }
    if (state.objectUrl) {
      try { URL.revokeObjectURL(state.objectUrl); } catch {}
      state.objectUrl = null;
    }
    if (resolved.revoke) state.objectUrl = resolved.url;
    if (resolved.sizeBytes > 0) state.sizeBytes = resolved.sizeBytes;
    if (!resolved.url) {
      state.error = `Unable to load image: ${state.path}`;
      statusEl.textContent = state.error;
      updateMeta();
      return;
    }
    const handleLoaded = () => {
      if (destroyed || seq !== loadSeq) return;
      state.loaded = true;
      state.error = "";
      state.naturalWidth = imgEl.naturalWidth || 0;
      state.naturalHeight = imgEl.naturalHeight || 0;
      imgEl.style.visibility = "visible";
      surfaceEl.style.width = `${state.naturalWidth}px`;
      surfaceEl.style.height = `${state.naturalHeight}px`;
      statusEl.style.display = "none";
      updateMeta();
      fitToView();
      renderAnnotations();
    };
    imgEl.onload = handleLoaded;
    imgEl.onerror = () => {
      if (destroyed) return;
      state.loaded = false;
      state.error = `Failed to decode image: ${state.title}`;
      imgEl.style.visibility = "hidden";
      statusEl.style.display = "flex";
      statusEl.textContent = state.error;
      updateMeta();
    };
    /* Clear src first when reloading the identical URL/data-URI so onload fires reliably. */
    if (imgEl.getAttribute("src") === resolved.url) {
      imgEl.removeAttribute("src");
    }
    imgEl.src = resolved.url;
    if (imgEl.complete && imgEl.naturalWidth > 0) {
      handleLoaded();
    }
  };

  /* Event bindings */
  rootEl.querySelectorAll("[data-pv-crumb]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const dir = btn.getAttribute("data-pv-crumb") || "";
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("csg:open-aux-view", { detail: { view: "Files", dir } }));
      }
    });
  });

  btnAnnotate.addEventListener("click", () => setMode("annotate"));
  btnPan.addEventListener("click", () => setMode("pan"));
  btnGrid.addEventListener("click", () => setGrid(!state.grid));
  btnReload.addEventListener("click", () => { closeComposer(); loadImage(); });
  btnList.addEventListener("click", () => setDrawerOpen(!state.drawerOpen));
  drawerCloseEl.addEventListener("click", () => setDrawerOpen(false));

  btnMore.addEventListener("click", (ev) => {
    ev.stopPropagation();
    setMoreMenuOpen(!state.moreMenuOpen);
  });

  moreMenuEl.addEventListener("click", (ev) => {
    const item = ev.target && ev.target.closest ? ev.target.closest("[data-pv-menu-action]") : null;
    if (!item) return;
    ev.stopPropagation();
    const act = item.getAttribute("data-pv-menu-action");
    setMoreMenuOpen(false);
    if (act === "copy-path") {
      navigator.clipboard?.writeText?.(state.path).catch(() => {});
    } else if (act === "download") {
      const href = imgEl.src || state.src;
      if (href) {
        const a = document.createElement("a");
        a.href = href;
        a.download = state.title;
        a.click();
      }
    } else if (act === "export-comments") {
      navigator.clipboard?.writeText?.(JSON.stringify(state.comments, null, 2)).catch(() => {});
    } else if (act === "reset-view") {
      fitToView();
    } else if (act === "clear-comments") {
      state.comments = [];
      state.activeCommentId = null;
      saveAnnotations(state.path, state.comments);
      renderAnnotations();
    }
  });

  rootEl.querySelector('[data-testid="photo-zoom-out"]').addEventListener("click", () => zoomAtPoint(state.zoom / ZOOM_STEP));
  rootEl.querySelector('[data-testid="photo-zoom-in"]').addEventListener("click", () => zoomAtPoint(state.zoom * ZOOM_STEP));
  rootEl.querySelector('[data-testid="photo-zoom-fit"]').addEventListener("click", () => fitToView());
  rootEl.querySelector('[data-testid="photo-zoom-actual"]').addEventListener("click", () => setActualSize());
  zoomPctEl.addEventListener("click", () => setActualSize());

  /* Wheel zoom */
  stageEl.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const factor = ev.deltaY < 0 ? 1.14 : (1 / 1.14);
    zoomAtPoint(state.zoom * factor, ev.clientX, ev.clientY);
  }, { passive: false });

  /* Double-click toggles Fit vs 1:1 */
  stageEl.addEventListener("dblclick", (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest(".csg-pv-composer")) return;
    if (Math.abs(state.zoom - 1) < 0.02) fitToView();
    else setActualSize();
  });

  /* Pointer pan / bounding-box drag */
  stageEl.addEventListener("pointerdown", (ev) => {
    if (ev.target && ev.target.closest && ev.target.closest(".csg-pv-composer")) return;
    setMoreMenuOpen(false);
    rootEl.focus({ preventScroll: true });
    const wantPan = state.mode === "pan" || spacePanning || ev.button === 1;
    if (wantPan) {
      ev.preventDefault();
      dragState = {
        kind: "pan",
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        origPanX: state.panX,
        origPanY: state.panY
      };
      stageEl.setAttribute("data-panning", "true");
      if (stageEl.setPointerCapture) {
        try { stageEl.setPointerCapture(ev.pointerId); } catch {}
      }
      return;
    }
    if (ev.button === 0 && state.mode === "annotate" && state.loaded) {
      ev.preventDefault();
      closeComposer();
      const pt = clientToImageCoords(ev.clientX, ev.clientY);
      dragState = {
        kind: "annotate",
        pointerId: ev.pointerId,
        startImgX: pt.x,
        startImgY: pt.y,
        curImgX: pt.x,
        curImgY: pt.y
      };
      if (stageEl.setPointerCapture) {
        try { stageEl.setPointerCapture(ev.pointerId); } catch {}
      }
    }
  });

  stageEl.addEventListener("pointermove", (ev) => {
    if (!dragState || dragState.pointerId !== ev.pointerId) return;
    if (dragState.kind === "pan") {
      state.panX = dragState.origPanX + (ev.clientX - dragState.startX);
      state.panY = dragState.origPanY + (ev.clientY - dragState.startY);
      applyTransform();
      return;
    }
    if (dragState.kind === "annotate") {
      const pt = clientToImageCoords(ev.clientX, ev.clientY);
      dragState.curImgX = pt.x;
      dragState.curImgY = pt.y;
      const x = Math.min(dragState.startImgX, dragState.curImgX);
      const y = Math.min(dragState.startImgY, dragState.curImgY);
      const w = Math.abs(dragState.curImgX - dragState.startImgX);
      const h = Math.abs(dragState.curImgY - dragState.startImgY);
      selBoxEl.style.display = "block";
      selBoxEl.style.left = `${x}px`;
      selBoxEl.style.top = `${y}px`;
      selBoxEl.style.width = `${w}px`;
      selBoxEl.style.height = `${h}px`;
      selDimEl.style.display = "";
      selDimEl.textContent = `${Math.round(w)} \u00d7 ${Math.round(h)}`;
    }
  });

  const finishPointerDrag = (ev) => {
    if (!dragState || (ev && dragState.pointerId !== ev.pointerId)) return;
    const finished = dragState;
    dragState = null;
    stageEl.removeAttribute("data-panning");
    if (finished.kind === "annotate") {
      const x = Math.min(finished.startImgX, finished.curImgX);
      const y = Math.min(finished.startImgY, finished.curImgY);
      const w = Math.abs(finished.curImgX - finished.startImgX);
      const h = Math.abs(finished.curImgY - finished.startImgY);
      if (w >= 6 && h >= 6) {
        openCommentComposer({ x, y, w, h });
      } else {
        selBoxEl.style.display = "none";
      }
    }
  };

  stageEl.addEventListener("pointerup", finishPointerDrag);
  stageEl.addEventListener("pointercancel", finishPointerDrag);

  const cleanup = () => {
    if (destroyed) return;
    destroyed = true;
    closeComposer();
    if (resizeObs) {
      try { resizeObs.disconnect(); } catch {}
    }
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("keyup", onKeyUp);
    document.removeEventListener("click", onDocClick);
    if (state.objectUrl) {
      try { URL.revokeObjectURL(state.objectUrl); } catch {}
      state.objectUrl = null;
    }
  };

  const isViewerVisible = () => {
    if (destroyed) return false;
    if (!rootEl.isConnected) {
      cleanup();
      return false;
    }
    if (document.body && document.body.dataset.auxOpen === "false") return false;
    const r = rootEl.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  /* Keyboard shortcuts (+, -, 0, 1, g, a, h, Escape, Space pan) */
  const onKeyDown = (ev) => {
    if (!isViewerVisible()) return;
    const tag = String(ev.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || ev.target?.isContentEditable) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key;
    if (k === " ") {
      if (tag === "button" || tag === "a" || ev.target?.getAttribute?.("role") === "button") return;
      ev.preventDefault();
      if (!spacePanning) {
        spacePanning = true;
        stageEl.setAttribute("data-mode", "pan");
      }
      return;
    }
    if (k === "+" || k === "=") {
      ev.preventDefault();
      zoomAtPoint(state.zoom * ZOOM_STEP);
    } else if (k === "-" || k === "_") {
      ev.preventDefault();
      zoomAtPoint(state.zoom / ZOOM_STEP);
    } else if (k === "0") {
      ev.preventDefault();
      fitToView();
    } else if (k === "1") {
      ev.preventDefault();
      setActualSize();
    } else if (k === "g" || k === "G") {
      ev.preventDefault();
      setGrid(!state.grid);
    } else if (k === "a" || k === "A") {
      ev.preventDefault();
      setMode("annotate");
    } else if (k === "h" || k === "H") {
      ev.preventDefault();
      setMode("pan");
    } else if (k === "Escape") {
      if (state.moreMenuOpen) setMoreMenuOpen(false);
      else if (composerEl) closeComposer();
      else if (state.drawerOpen) setDrawerOpen(false);
    }
  };

  const onKeyUp = (ev) => {
    if (ev.key === " " && spacePanning) {
      spacePanning = false;
      stageEl.setAttribute("data-mode", state.mode);
    }
  };

  const onDocClick = (ev) => {
    if (!rootEl.isConnected) {
      cleanup();
      return;
    }
    if (state.moreMenuOpen && !ev.target?.closest?.(".csg-pv-header-actions")) {
      setMoreMenuOpen(false);
    }
  };

  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("keyup", onKeyUp);
  document.addEventListener("click", onDocClick);

  let resizeObs = null;
  if (typeof ResizeObserver === "function") {
    resizeObs = new ResizeObserver(() => {
      if (!rootEl.isConnected) {
        cleanup();
        return;
      }
      if (!destroyed && state.loaded && Math.abs(state.zoom - state.fitZoom) < 0.01) {
        fitToView();
      } else if (!destroyed && composerEl) {
        positionComposer();
      }
    });
    resizeObs.observe(stageEl);
  }

  renderAnnotations();
  loadImage();

  return {
    el: rootEl,
    getState: () => ({
      path: state.path,
      title: state.title,
      mode: state.mode,
      grid: state.grid,
      zoom: state.zoom,
      panX: state.panX,
      panY: state.panY,
      naturalWidth: state.naturalWidth,
      naturalHeight: state.naturalHeight,
      sizeBytes: state.sizeBytes,
      drawerOpen: state.drawerOpen,
      comments: state.comments.slice()
    }),
    setMode,
    setGrid,
    fitToView,
    setActualSize,
    zoomIn: () => zoomAtPoint(state.zoom * ZOOM_STEP),
    zoomOut: () => zoomAtPoint(state.zoom / ZOOM_STEP),
    reload: loadImage,
    toggleDrawer: (open) => setDrawerOpen(typeof open === "boolean" ? open : !state.drawerOpen),
    addComment: (region, text) => {
      if (!region || !text) return null;
      const iw = state.naturalWidth || 1;
      const ih = state.naturalHeight || 1;
      const entry = {
        id: `pv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        path: state.path,
        region: {
          x: Math.round(region.x || 0),
          y: Math.round(region.y || 0),
          w: Math.round(region.w || 0),
          h: Math.round(region.h || 0),
          nx: Number(((region.x || 0) / iw).toFixed(4)),
          ny: Number(((region.y || 0) / ih).toFixed(4)),
          nw: Number(((region.w || 0) / iw).toFixed(4)),
          nh: Number(((region.h || 0) / ih).toFixed(4))
        },
        text: String(text),
        resolved: false,
        createdAt: new Date().toISOString()
      };
      state.comments.push(entry);
      saveAnnotations(state.path, state.comments);
      renderAnnotations();
      return entry;
    },
    destroy: cleanup
  };
}

let activePhotoViewerHandle = null;

export function openPhotoViewerInAuxPanel(options = {}) {
  if (typeof document === "undefined") return null;
  if (document.body) document.body.dataset.auxOpen = "true";
  const auxToggleBtn = document.getElementById("toggle-aux-sidebar");
  if (auxToggleBtn) auxToggleBtn.setAttribute("aria-expanded", "true");
  const auxHost = document.querySelector("[data-aux-pane-open]");
  if (auxHost) {
    auxHost.setAttribute("data-aux-pane-open", "true");
    auxHost.setAttribute("data-side-panel-open", "true");
  }
  const targetEl = options.container || document.getElementById("csg-slot-aux");
  if (!targetEl) return null;
  if (activePhotoViewerHandle && typeof activePhotoViewerHandle.destroy === "function") {
    activePhotoViewerHandle.destroy();
    activePhotoViewerHandle = null;
  }
  activePhotoViewerHandle = mountPhotoViewer(targetEl, options);
  return activePhotoViewerHandle;
}

if (typeof window !== "undefined") {
  window.CSGPhotoViewer = Object.freeze({
    PHOTO_VIEWER_TESTIDS,
    isImageFilePath,
    formatByteSize,
    formatPhotoMetadata,
    mountPhotoViewer,
    openPhotoViewerInAuxPanel,
    getActive: () => activePhotoViewerHandle
  });

  if (!window.__csgPhotoViewerEventBound && typeof window.addEventListener === "function") {
    window.__csgPhotoViewerEventBound = true;
    window.addEventListener("csg:open-photo", (ev) => {
      if (typeof ev?.preventDefault === "function") ev.preventDefault();
      const detail = ev?.detail || {};
      openPhotoViewerInAuxPanel(detail);
    });
  }
}
