/*
 * Overview Hub, Subagents & Background Tasks views for CantSeeGravity
 * Right Side Pane (Antigravity maximum parity).
 *
 * Provides:
 *   1. Overview Hub: live search ("Search tabs, files and more") filtering
 *      open tabs, actions, workspace files (API + Dusk VFS), artifacts,
 *      subagents, and background tasks; crisp Review, Open File, Terminal,
 *      Side Question, Plugins > rows; Artifacts N, Subagents N, Background
 *      Tasks N sections with See All and drill-down triggers.
 *   2. Subagents See All + Drill-Down Detail View: filterable list, status
 *      chips, stop action, and detail view with live status, Transcript
 *      preview, Logs viewer, and Summary tab.
 *   3. Background Tasks See All + Drill-Down Detail View: filterable list,
 *      status chips, cancel action, and detail view with command metadata,
 *      live line-numbered log output, log filter, auto-scroll, and copy.
 *
 * Uses verbatim Antigravity CSS tokens (--background, --card, --border,
 * --secondary, --primary, --foreground, --muted-foreground).
 * Plain ASCII only, zero npm packages.
 */

const STYLE_ID = "csg-subagents-tasks-view-style";
const HUB_SECTIONS_STORAGE_KEY = "csg.auxHub.sections";

const SVG_SEARCH =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M380.77-335.39q-102.46,0-173.54-71.08T136.16-580t71.08-173.54t173.54-71.08t173.54,71.08T625.38-580q0,42.85-14.38,81.85t-38.38,67.85L802.77-200.15q8.31,8.31 8.5,20.88T802.77-158t-21.08,8.69T760.62-158L530.46-388.16q-30,24.77-69,38.77t-80.69,14Zm0-60q77.31,0 130.96-53.65T565.39-580T511.73-710.96T380.77-764.62T249.81-710.96T196.15-580t53.65,130.96t130.96,53.65Z"/></svg>';
const SVG_MORE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"/></svg>';
const SVG_BACK =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M560-240 320-480l240-240 56 56-184 184 184 184-56 56Z"/></svg>';
const SVG_CHEVRON_RIGHT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"/></svg>';
const SVG_REFRESH =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M480-160q-134,0-227-93t-93-227t93-227t227-93q69,0 132,28.5T720-690v-110h60v230H550v-60h138q-34-54-90.5-82T480-740q-109,0-184.5,75.5T220-480t75.5,184.5T480-220q84,0 151.5-47.5T726-392h63q-29,105-115.5,168.5T480-160Z"/></svg>';
const SVG_CLOSE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="m256-200-56-56 224-224-224-224 56-56 224 224 224-224 56 56-224 224 224 224-56 56-224-224-224 224Z"/></svg>';
const SVG_REVIEW =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M510-530h60v-80h80v-60H570v-80H510v80H430v60h80v80ZM430-370H650v-60H430v60ZM332.31-220Q302-220 281-241t-21-51.31V-827.69Q260-858 281-879t51.31-21H610L820-690v397.69Q820-262 799-241t-51.31,21H332.31Zm0-60H747.69q4.62,0 8.46-3.85t3.85-8.46V-660L580-840H332.31q-4.62,0-8.46,3.85T320-827.69v535.38q0,4.62 3.85,8.46t8.46,3.85Zm-160,220Q142-60 121-81t-21-51.31V-660h60v527.69q0,4.62 3.85,8.46t8.46,3.85H580v60H172.31Z"/></svg>';
const SVG_FILES =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"/></svg>';
const SVG_TERMINAL =
  '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" class="shrink-0"><path fill-rule="evenodd" clip-rule="evenodd" d="M4.02975 19.9703C4.38308 20.3234 4.80908 20.5 5.30775 20.5H18.6923C19.1909 20.5 19.6169 20.3234 19.9703 19.9703C20.3234 19.6169 20.5 19.1909 20.5 18.6923V5.30775C20.5 4.80908 20.3234 4.38308 19.9703 4.02975C19.6169 3.67658 19.1909 3.5 18.6923 3.5H5.30775C4.80908 3.5 4.38308 3.67658 4.02975 4.02975C3.67658 4.38308 3.5 4.80908 3.5 5.30775V18.6923C3.5 19.1909 3.67658 19.6169 4.02975 19.9703ZM5.09625 5.09625C5.16025 5.03208 5.23075 5 5.30775 5H18.6923C18.7693 5 18.8398 5.03208 18.9038 5.09625C18.9679 5.16025 19 5.23075 19 5.30775V18.6923C19 18.7693 18.9679 18.8398 18.9038 18.9038C18.8398 18.9679 18.7693 19 18.6923 19H5.30775C5.23075 19 5.16025 18.9679 5.09625 18.9038C5.03208 18.8398 5 18.7693 5 18.6923V5.30775C5 5.23075 5.03208 5.16025 5.09625 5.09625Z" fill="currentColor"/><path d="M11.25 15.8122H15.25V14.3122H11.25V15.8122ZM7.223 8.49222L8.72689 9.99995L7.22795 11.4915L8.2817 12.551L10.4786 9.99995L8.27675 7.43272L7.223 8.49222Z" fill="currentColor"/></svg>';
const SVG_SIDE_QUESTION =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M240-520h360v-60H240v60Zm0-130h480v-60H240v60Zm470 330v-110H600v-60h110v-110h60v110h110v60H770v110h-60ZM80-80v-720q0-33 23.5-56.5T160-880h640q33 0 56.5 23.5T880-800v260h-60v-260H160v520h360v60H200L80-80Z"/></svg>';
const SVG_PLUGINS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85Z"/></svg>';
const SVG_SWARM_DOTS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-70"><circle cx="5" cy="5" r="1.5"/><circle cx="11" cy="5" r="1.5"/><circle cx="5" cy="11" r="1.5"/><circle cx="11" cy="11" r="1.5"/></svg>';
const SVG_DOC =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-65"><path d="M330-250H630v-60H330v60Zm0-160H630v-60H330v60ZM252.31-100Q222-100 201-121t-21-51.31V-787.69Q180-818 201-839t51.31-21H570L780-650v477.69Q780-142 759-121t-51.31,21H252.31ZM540-620V-800H252.31q-4.62,0-8.46,3.85T240-787.69v615.38q0,4.62 3.85,8.46t8.46,3.85H707.69q4.62,0 8.46-3.85t3.85-8.46V-620H540Z"/></svg>';
const SVG_IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-65"><path d="M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560H200v560Zm40-80h480L570-480 450-320l-90-120-120 160Z"/></svg>';
const SVG_SPIN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 csg-st-spin"><path d="M332.55-129.9q-69.29-29.9-121.02-81.63T129.9-332.55T100-480.35t29.96-147.5t81.58-120.61t121.04-81.58T480-860q12.75,0 21.37,8.63T510-829.99t-8.62,21.37T480-800q-133,0-226.5,93.5T160-480t93.5,226.5T480-160t226.5-93.5T800-480q0-12.77 8.63-21.38T830.01-510t21.37,8.62T860-480q0,77.99-29.96,147.42T748.46-211.54T627.85-129.96T480.35-100t-147.8-29.9Z"/></svg>';
const SVG_CHECK_CIRCLE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-70"><path d="m424-318 262-262-42-42-220 220-108-108-42 42 150 150Zm56.07 218q-78.84 0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2 29.92t120.68 81.21t81.25 120.63T860-480.07t-29.92 148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134 0 227-93t93-227T707-707T480-800T253-707T160-480t93 227t227 93Z"/></svg>';
const SVG_SLASH_CIRCLE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-55"><path d="M480.07-100q-78.84 0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2 29.92t120.68 81.21t81.25 120.63T860-480.07t-29.92 148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q55 0 105-19t90-53L232-675q-34 40-53 90t-19 105q0 134 93 227t227 93Zm248-125q34-40 53-90t19-105q0-134-93-227t-227-93q-55 0-105 19t-90 53l443 443Z"/></svg>';
const SVG_ERROR_CIRCLE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 csg-st-err-icon"><path d="m356-314 124-124 124 124 42-42-124-124 124-124-42-42-124 124-124-124-42 42 124 124-124 124 42 42ZM480.07-100q-78.84 0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2 29.92t120.68 81.21t81.25 120.63T860-480.07t-29.92 148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134 0 227-93t93-227T707-707T480-800T253-707T160-480t93 227t227 93Z"/></svg>';
const SVG_STOP =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Z"/></svg>';
const SVG_CHECK_SM =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M382-253.85L168.62-467.23l42.77-42.77L382-339.38L748.62-706l42.77,42.77L382-253.85Z"/></svg>';
const SVG_COPY =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Z"/></svg>';
const SVG_OPEN_EXT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h280v80H200v560h560v-280h80v280q0 33-23.5 56.5T760-120H200Zm188-212-56-56 372-372H560v-80h280v280h-80v-144L388-332Z"/></svg>';
const SVG_TAB =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 opacity-65"><path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-360H520v-120H160v480Z"/></svg>';

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|svg|bmp|ico|avif|heic|heif)$/i;

export const OVERVIEW_HUB_SECTIONS = Object.freeze([
  { key: "review", label: "Review" },
  { key: "files", label: "Open File" },
  { key: "terminal", label: "Terminal" },
  { key: "sideQuestion", label: "Side Question" },
  { key: "plugins", label: "Plugins" },
  { key: "artifacts", label: "Artifacts" },
  { key: "subagents", label: "Subagents" },
  { key: "backgroundTasks", label: "Background Tasks" }
]);

const SUBAGENTS_TASKS_CSS = `
@keyframes csgStSpin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
.csg-st-spin {
  animation: csgStSpin 1.1s linear infinite;
  opacity: 0.72;
}
.csg-st-err-icon {
  color: var(--destructive, #de5555);
  opacity: 0.9;
}
.csg-st-root {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  min-height: 0;
  min-width: 0;
  background: transparent;
  color: var(--foreground);
  font-family: inherit;
  font-size: 13px;
  line-height: 18px;
}
.csg-st-header {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  min-height: 40px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.csg-st-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;
  flex-shrink: 0;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-st-icon-btn:hover {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-st-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--foreground);
  font-size: 12px;
  line-height: 16px;
  font-weight: 450;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}
.csg-st-btn:hover {
  background: var(--secondary);
  border-color: color-mix(in srgb, var(--foreground) 18%, var(--border));
}
.csg-st-btn[data-active="true"] {
  background: var(--secondary);
  border-color: color-mix(in srgb, var(--foreground) 22%, var(--border));
  color: var(--foreground);
}
.csg-st-breadcrumb {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
  font-size: 12px;
  line-height: 16px;
  color: var(--muted-foreground);
}
.csg-st-crumb-link {
  border: 0;
  background: transparent;
  color: var(--muted-foreground);
  padding: 2px 4px;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
  transition: color 120ms ease, background-color 120ms ease;
}
.csg-st-crumb-link:hover {
  color: var(--foreground);
  background: var(--secondary);
}
.csg-st-crumb-current {
  color: var(--foreground);
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.csg-st-count-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 1px 6px;
  border-radius: 9999px;
  background: var(--secondary);
  color: var(--muted-foreground);
  font-size: 11px;
  line-height: 14px;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}
.csg-st-toolbar {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px 8px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.csg-st-search-box {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 30px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--foreground) 3%, transparent);
  color: var(--muted-foreground);
  transition: border-color 140ms ease, background-color 140ms ease;
}
.csg-st-search-box:focus-within {
  border-color: color-mix(in srgb, var(--foreground) 20%, var(--border));
  background: color-mix(in srgb, var(--foreground) 5%, transparent);
}
.csg-st-search-input {
  width: 100%;
  height: 100%;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--foreground);
  font-size: 12px;
  line-height: 16px;
  box-shadow: none;
}
.csg-st-search-input::placeholder {
  color: var(--muted-foreground);
  opacity: 0.72;
}
.csg-st-filter-row {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}
.csg-st-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 11px;
  line-height: 14px;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease, border-color 120ms ease;
}
.csg-st-chip:hover {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-st-chip[data-active="true"] {
  background: var(--secondary);
  border-color: var(--border);
  color: var(--foreground);
  font-weight: 500;
}
.csg-st-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 10px 16px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.csg-st-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 36px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--foreground);
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.csg-st-row:hover,
.csg-st-row[data-selected="true"] {
  background: var(--secondary);
  border-color: var(--border);
}
.csg-st-row-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  gap: 1px;
}
.csg-st-row-title {
  font-size: 13px;
  line-height: 17px;
  font-weight: 450;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.csg-st-row-meta {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  line-height: 15px;
  color: var(--muted-foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.csg-st-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 1px 7px;
  border-radius: 9999px;
  border: 1px solid var(--border);
  background: var(--secondary);
  color: var(--muted-foreground);
  font-size: 11px;
  line-height: 15px;
  font-weight: 450;
  text-transform: capitalize;
  flex-shrink: 0;
}
.csg-st-status-pill[data-status="running"],
.csg-st-status-pill[data-status="working"] {
  color: var(--foreground);
  border-color: color-mix(in srgb, var(--primary) 45%, var(--border));
}
.csg-st-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  padding: 10px 12px;
  border-bottom: 1px solid var(--border);
  background: color-mix(in srgb, var(--card) 55%, transparent);
  flex-shrink: 0;
}
.csg-st-meta-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.csg-st-meta-label {
  font-size: 10px;
  line-height: 13px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--muted-foreground);
}
.csg-st-meta-val {
  font-size: 12px;
  line-height: 16px;
  color: var(--foreground);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.csg-st-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.csg-st-tab {
  height: 26px;
  padding: 0 10px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--muted-foreground);
  font-size: 12px;
  line-height: 16px;
  font-weight: 450;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-st-tab:hover {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-st-tab[data-active="true"] {
  background: var(--secondary);
  color: var(--foreground);
  font-weight: 500;
}
.csg-st-turn {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--card) 70%, transparent);
}
.csg-st-turn-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  line-height: 14px;
  color: var(--muted-foreground);
}
.csg-st-turn-role {
  font-weight: 500;
  color: var(--foreground);
  text-transform: capitalize;
}
.csg-st-turn-body {
  margin: 0;
  font-family: inherit;
  font-size: 12px;
  line-height: 17px;
  color: color-mix(in srgb, var(--foreground) 88%, transparent);
  white-space: pre-wrap;
  word-break: break-word;
}
.csg-st-log-wrap {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: 6px;
}
.csg-st-log-pre {
  flex: 1;
  min-height: 120px;
  overflow: auto;
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: color-mix(in srgb, var(--background) 85%, var(--card));
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 11.5px;
  line-height: 17px;
  color: var(--foreground);
  white-space: pre-wrap;
  word-break: break-word;
}
.csg-st-log-line {
  display: flex;
  gap: 10px;
}
.csg-st-log-ln {
  min-width: 28px;
  text-align: right;
  color: var(--muted-foreground);
  opacity: 0.55;
  user-select: none;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}
.csg-st-log-txt {
  flex: 1;
  min-width: 0;
}
.csg-st-empty {
  padding: 18px 12px;
  text-align: center;
  font-size: 12px;
  line-height: 17px;
  color: var(--muted-foreground);
}
.csg-hub-search-group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px 2px;
  font-size: 11px;
  line-height: 15px;
  font-weight: 500;
  color: var(--muted-foreground);
  user-select: none;
}
.csg-hub-search-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 28px;
  padding: 4px 8px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: color-mix(in srgb, var(--foreground) 88%, transparent);
  font-size: 12.5px;
  line-height: 17px;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}
.csg-hub-search-row:hover,
.csg-hub-search-row[data-kb-active="true"] {
  background: var(--secondary);
  color: var(--foreground);
}
.csg-hub-search-sub {
  margin-left: auto;
  font-size: 11px;
  color: var(--muted-foreground);
  flex-shrink: 0;
  max-width: 44%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.csg-hub-customize-menu {
  position: absolute;
  top: 44px;
  right: 12px;
  z-index: 60;
  min-width: 188px;
  padding: 4px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--card);
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.42);
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.csg-hub-customize-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  width: 100%;
  padding: 5px 8px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--foreground);
  font-size: 12px;
  line-height: 16px;
  cursor: pointer;
  text-align: left;
}
.csg-hub-customize-item:hover {
  background: var(--secondary);
}
@media (prefers-reduced-motion: reduce) {
  .csg-st-spin {
    animation: none;
  }
  .csg-hub-search-row {
    transition: none;
  }
}
`;

export function ensureSubagentsTasksStyle() {
  if (typeof document === "undefined" || !document.head || typeof document.getElementById !== "function") return;
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement("style");
  st.id = STYLE_ID;
  st.textContent = SUBAGENTS_TASKS_CSS;
  document.head.appendChild(st);
}

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveApiBase(overrideBase) {
  if (typeof overrideBase === "string" && overrideBase.length > 0) {
    return overrideBase.replace(/\/+$/, "");
  }
  const winBase =
    (typeof window !== "undefined" && typeof window.__CSG_API_BASE__ === "string" && window.__CSG_API_BASE__.trim()) ||
    (typeof window !== "undefined" && window.__APP_CONFIG__ && typeof window.__APP_CONFIG__.apiBase === "string" && window.__APP_CONFIG__.apiBase.trim()) ||
    "";
  return winBase ? winBase.replace(/\/+$/, "") : "";
}

function getDuskVfs() {
  try {
    if (typeof window !== "undefined" && window.CSGDusk && window.CSGDusk.vfs) {
      return window.CSGDusk.vfs;
    }
  } catch {}
  return null;
}

async function readDuskJson(vfsPath) {
  const vfs = getDuskVfs();
  if (!vfs || typeof vfs.readFile !== "function") return null;
  try {
    const raw = await vfs.readFile(vfsPath);
    if (!raw) return null;
    const text = typeof raw === "string" ? raw : (raw instanceof Uint8Array ? new TextDecoder().decode(raw) : String(raw));
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function readDuskText(vfsPath) {
  const vfs = getDuskVfs();
  if (!vfs || typeof vfs.readFile !== "function") return "";
  try {
    const raw = await vfs.readFile(vfsPath);
    if (!raw) return "";
    return typeof raw === "string" ? raw : (raw instanceof Uint8Array ? new TextDecoder().decode(raw) : String(raw));
  } catch {
    return "";
  }
}

async function searchDuskVfsFiles(query, limit = 12) {
  const vfs = getDuskVfs();
  if (!vfs) return [];
  const q = String(query || "").trim().toLowerCase();
  if (!q) return [];
  const results = [];
  const walk = async (dir, depth) => {
    if (depth > 4 || results.length >= limit) return;
    let entries = null;
    try {
      if (typeof vfs.readdir === "function") entries = await vfs.readdir(dir);
      else if (typeof vfs.listDir === "function") entries = await vfs.listDir(dir);
      else if (typeof vfs.list === "function") entries = await vfs.list(dir);
    } catch {
      entries = null;
    }
    if (!Array.isArray(entries)) return;
    for (const entry of entries) {
      if (results.length >= limit) break;
      const name = typeof entry === "string" ? entry : String(entry?.name || entry?.path || "");
      if (!name || name === "." || name === ".." || name === ".git" || name === "node_modules") continue;
      const full = name.startsWith("/") ? name : (dir === "/" ? `/${name}` : `${dir}/${name}`);
      const isDir = typeof entry === "object" && (entry?.isDirectory === true || entry?.type === "dir" || entry?.kind === "directory");
      if (isDir) {
        await walk(full, depth + 1);
      } else if (full.toLowerCase().includes(q)) {
        results.push(full);
      }
    }
  };
  await walk("/", 0);
  return results;
}

export function normalizeSubagentStatus(item) {
  if (!item || typeof item !== "object") return "done";
  const raw = String(item.status || item.state || "").toLowerCase().trim();
  if (item.running === true || raw === "running" || raw === "working" || raw === "active" || raw === "in_progress") return "running";
  if (raw === "waiting" || raw === "idle" || raw === "queued" || raw === "pending") return "waiting";
  if (raw === "stopped" || raw === "killed" || raw === "cancelled" || raw === "canceled" || raw === "aborted") return "stopped";
  if (raw === "failed" || raw === "error") return "failed";
  return "done";
}

export function normalizeTaskStatus(item) {
  if (!item || typeof item !== "object") return "completed";
  const raw = String(item.status || item.state || "").toLowerCase().trim();
  if (item.running === true || raw === "running" || raw === "working" || raw === "active") return "running";
  if (raw === "failed" || raw === "error" || raw === "killed" || raw === "cancelled" || raw === "canceled") return "failed";
  if (typeof item.exit_code === "number" && item.exit_code !== 0) return "failed";
  if (typeof item.exitCode === "number" && item.exitCode !== 0) return "failed";
  return "completed";
}

export function normalizeSubagentItem(item, idx = 0) {
  const obj = item && typeof item === "object" ? item : {};
  const id = String(obj.id || obj.conversation_id || obj.cascade_id || `subagent-${idx + 1}`);
  const title = String(obj.title || obj.name || obj.label || id);
  const status = normalizeSubagentStatus(obj);
  return {
    id,
    title,
    status,
    model: String(obj.model || obj.model_name || ""),
    role: String(obj.role || obj.kind || ""),
    elapsed: String(obj.elapsed || obj.duration || ""),
    updatedAt: String(obj.updated_at || obj.updatedAt || obj.started_at || obj.startedAt || ""),
    summary: String(obj.summary || obj.brief || obj.prompt || ""),
    logs: Array.isArray(obj.logs) ? obj.logs.join("\n") : String(obj.logs || ""),
    transcript: Array.isArray(obj.transcript) ? obj.transcript : (Array.isArray(obj.messages) ? obj.messages : null),
    raw: obj
  };
}

export function normalizeTaskItem(item, idx = 0) {
  const obj = item && typeof item === "object" ? item : {};
  const id = String(obj.id || obj.task_id || `task-${idx + 1}`);
  const command = String(obj.command || obj.cmd || "");
  const title = String(obj.title || obj.label || obj.name || command || id);
  const status = normalizeTaskStatus(obj);
  const exitCode = typeof obj.exit_code === "number" ? obj.exit_code : (typeof obj.exitCode === "number" ? obj.exitCode : null);
  return {
    id,
    title,
    command: command || title,
    kind: String(obj.kind || obj.type || "command"),
    status,
    exitCode,
    cwd: String(obj.cwd || obj.workdir || ""),
    pid: obj.pid != null ? String(obj.pid) : "",
    duration: String(obj.duration || obj.elapsed || ""),
    startedAt: String(obj.started_at || obj.startedAt || ""),
    logs: Array.isArray(obj.logs) ? obj.logs.join("\n") : String(obj.logs || obj.output || obj.stdout || ""),
    raw: obj
  };
}

export function normalizeArtifactItem(item, idx = 0) {
  const obj = item && typeof item === "object" ? item : {};
  const uri = String(obj.path || obj.uri || obj.file || "");
  const baseName = uri.split(/[\\/]/).filter(Boolean).pop() || "";
  const title = String(obj.title || obj.name || baseName || `Artifact ${idx + 1}`);
  return {
    id: String(obj.id || uri || `artifact-${idx + 1}`),
    uri,
    path: uri,
    title,
    kind: String(obj.kind || obj.type || (IMAGE_EXT_RE.test(uri || title) ? "image" : "document")),
    raw: obj
  };
}

function subagentStatusIcon(status) {
  if (status === "running") return SVG_SPIN;
  if (status === "waiting") return SVG_SWARM_DOTS;
  if (status === "stopped" || status === "failed") return SVG_SLASH_CIRCLE;
  return SVG_CHECK_CIRCLE;
}

function taskStatusIcon(status) {
  if (status === "running") return SVG_SPIN;
  if (status === "failed") return SVG_ERROR_CIRCLE;
  return SVG_TERMINAL;
}

function artifactIcon(art) {
  const target = String(art?.uri || art?.path || art?.title || "");
  if (art?.kind === "image" || IMAGE_EXT_RE.test(target)) return SVG_IMAGE;
  return SVG_DOC;
}

function readHubSectionPrefs() {
  const defaults = {};
  for (const s of OVERVIEW_HUB_SECTIONS) defaults[s.key] = true;
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(HUB_SECTIONS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          for (const k of Object.keys(defaults)) {
            if (typeof parsed[k] === "boolean") defaults[k] = parsed[k];
          }
        }
      }
    }
  } catch {}
  return defaults;
}

function writeHubSectionPrefs(prefs) {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(HUB_SECTIONS_STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {}
}

function readOpenTabsFromDom(fallbackTabs) {
  if (Array.isArray(fallbackTabs) && fallbackTabs.length > 0) {
    return fallbackTabs.map((t, i) => ({
      id: String(t.id || `tab-${i}`),
      label: String(t.label || t.title || t.kind || t.id || "Tab"),
      kind: String(t.kind || "tab"),
      path: String(t.path || "")
    }));
  }
  const out = [];
  if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return out;
  const seen = new Set();
  for (const btn of document.querySelectorAll("#side-panel-tab-strip-scroller button[data-aux-tab], #agy-browser-tabstrip .agy-tab")) {
    const label = String(btn.textContent || btn.getAttribute("aria-label") || "").trim();
    const id = String(btn.getAttribute("data-aux-tab") || btn.getAttribute("data-conversation-id") || label);
    if (!label || !id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      label,
      kind: btn.hasAttribute("data-aux-tab") ? "aux-tab" : "conversation-tab",
      el: btn
    });
  }
  return out;
}

export function filterOverviewSearchItems(query, {
  tabs = [],
  actions = [],
  files = [],
  artifacts = [],
  subagents = [],
  backgroundTasks = []
} = {}) {
  const q = String(query || "").trim().toLowerCase();
  const match = (text) => !q || String(text || "").toLowerCase().includes(q);

  const matchedActions = (Array.isArray(actions) ? actions : []).filter((a) =>
    match(a.label) || match(a.id) || match(a.keywords || "")
  );
  const matchedTabs = (Array.isArray(tabs) ? tabs : []).filter((t) =>
    match(t.label) || match(t.id) || match(t.path || "")
  );
  const matchedFiles = (Array.isArray(files) ? files : []).filter((f) => {
    const fp = typeof f === "string" ? f : String(f?.path || f?.name || "");
    return fp && match(fp);
  });
  const matchedArtifacts = (Array.isArray(artifacts) ? artifacts : [])
    .map(normalizeArtifactItem)
    .filter((a) => match(a.title) || match(a.uri) || match(a.kind));
  const matchedSubagents = (Array.isArray(subagents) ? subagents : [])
    .map(normalizeSubagentItem)
    .filter((s) => match(s.title) || match(s.id) || match(s.status) || match(s.model) || match(s.role));
  const matchedTasks = (Array.isArray(backgroundTasks) ? backgroundTasks : [])
    .map(normalizeTaskItem)
    .filter((t) => match(t.title) || match(t.command) || match(t.id) || match(t.status) || match(t.kind));

  const totalMatches =
    matchedActions.length +
    matchedTabs.length +
    matchedFiles.length +
    matchedArtifacts.length +
    matchedSubagents.length +
    matchedTasks.length;

  return {
    query: q,
    actions: matchedActions,
    tabs: matchedTabs,
    files: matchedFiles,
    artifacts: matchedArtifacts,
    subagents: matchedSubagents,
    backgroundTasks: matchedTasks,
    totalMatches
  };
}

async function fetchWithTimeout(fetcher, url, opts = {}, timeoutMs = 4000) {
  if (!fetcher) return null;
  const ctrl = typeof AbortController === "function" ? new AbortController() : null;
  let timer = null;
  const externalSignal = opts.signal || null;
  const onExternalAbort = () => { try { ctrl?.abort(); } catch {} };
  if (externalSignal && ctrl) {
    if (externalSignal.aborted) return null;
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }
  if (ctrl) timer = setTimeout(() => { try { ctrl.abort(); } catch {} }, timeoutMs);
  try {
    const mergedOpts = ctrl ? { ...opts, signal: ctrl.signal } : opts;
    return await fetcher(url, mergedOpts);
  } catch (err) {
    if (externalSignal && externalSignal.aborted) throw err;
    return null;
  } finally {
    if (timer) clearTimeout(timer);
    if (externalSignal && ctrl) externalSignal.removeEventListener("abort", onExternalAbort);
  }
}

async function readDuskWithTimeout(promiseFn, timeoutMs = 350) {
  try {
    return await Promise.race([
      promiseFn(),
      new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs))
    ]);
  } catch {
    return null;
  }
}

function buildApiUrls(pathWithQuery, remoteBase) {
  const base = resolveApiBase(remoteBase);
  return Array.from(new Set([
    pathWithQuery,
    ...(base ? [`${base}${pathWithQuery}`] : [])
  ]));
}

async function fetchOverviewData({ remoteBase = "", conversationId = "", fetchFn = null, signal = null } = {}) {
  const fetcher = typeof fetchFn === "function" ? fetchFn : (typeof fetch === "function" ? (u, i) => fetch(u, i) : null);
  const cid = String(conversationId || "");
  const qs = cid ? `?id=${encodeURIComponent(cid)}` : "";
  const urls = Array.from(new Set([
    ...(cid ? buildApiUrls(`/api/conversations/${encodeURIComponent(cid)}/overview`, remoteBase) : []),
    ...buildApiUrls(`/api/overview${qs}`, remoteBase)
  ]));
  if (fetcher) {
    for (const u of urls) {
      const opts = signal
        ? { credentials: "include", cache: "no-store", signal }
        : { credentials: "include", cache: "no-store" };
      const res = await fetchWithTimeout(fetcher, u, opts, 4000);
      if (!res || !res.ok) continue;
      const json = await res.json().catch(() => null);
      if (json && typeof json === "object" && json.ok !== false) return json;
    }
  }
  const vfsCached = await readDuskJson("/state/overview_cache.json");
  if (vfsCached && typeof vfsCached === "object") return vfsCached;
  try {
    if (typeof window !== "undefined" && window.__CSG_SSR_STATE__?.overview) {
      return window.__CSG_SSR_STATE__.overview;
    }
  } catch {}
  return null;
}

function extractOverviewLists(data) {
  const rawArts = Array.isArray(data?.artifacts?.items)
    ? data.artifacts.items
    : (Array.isArray(data?.artifacts) ? data.artifacts : []);
  const rawSubs = Array.isArray(data?.subagents?.items)
    ? data.subagents.items
    : (Array.isArray(data?.subagents) ? data.subagents : []);
  const rawTasks = Array.isArray(data?.background_tasks?.items)
    ? data.background_tasks.items
    : (Array.isArray(data?.background_tasks)
      ? data.background_tasks
      : (Array.isArray(data?.backgroundTasks?.items)
        ? data.backgroundTasks.items
        : (Array.isArray(data?.backgroundTasks)
          ? data.backgroundTasks
          : (Array.isArray(data?.tasks) ? data.tasks : []))));

  const artifacts = rawArts.map(normalizeArtifactItem);
  const subagents = rawSubs.map(normalizeSubagentItem);
  const backgroundTasks = rawTasks.map(normalizeTaskItem);

  return {
    review: data?.review || null,
    artifacts,
    artifactsCount: Math.max(Number(data?.artifacts_count ?? data?.artifacts?.total ?? 0) || 0, artifacts.length),
    subagents,
    subagentsCount: Math.max(Number(data?.subagents_count ?? data?.subagents?.total ?? 0) || 0, subagents.length),
    backgroundTasks,
    backgroundTasksCount: Math.max(Number(data?.background_tasks_count ?? data?.background_tasks?.total ?? 0) || 0, backgroundTasks.length)
  };
}

function renderNumberedLogLinesHtml(text, filterQuery = "") {
  const raw = String(text || "");
  if (!raw.trim()) {
    return '<div class="csg-st-empty">No log output captured yet.</div>';
  }
  const q = String(filterQuery || "").trim().toLowerCase();
  const lines = raw.split(/\r?\n/);
  const rows = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (q && !line.toLowerCase().includes(q)) continue;
    rows.push(
      `<div class="csg-st-log-line"><span class="csg-st-log-ln">${i + 1}</span><span class="csg-st-log-txt">${escapeHtml(line)}</span></div>`
    );
  }
  if (!rows.length) {
    return `<div class="csg-st-empty">No log lines match "${escapeHtml(filterQuery)}".</div>`;
  }
  return rows.join("");
}

function copyTextToClipboard(text) {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(String(text || "")).then(() => true).catch(() => false);
    }
  } catch {}
  return Promise.resolve(false);
}

/* ============================================================================
 * 1. SUBAGENT DRILL-DOWN DETAIL VIEW
 * ========================================================================== */

export function mountSubagentDetailView(containerEl, subagentInput, options = {}) {
  if (!containerEl) return null;
  ensureSubagentsTasksStyle();

  let agent = normalizeSubagentItem(subagentInput);
  let activeTab = options.initialTab || "transcript";
  let transcriptTurns = Array.isArray(agent.transcript) ? agent.transcript : null;
  let logsText = agent.logs || "";
  let logFilter = "";
  let loading = false;
  let destroyed = false;
  let pollTimer = null;
  let inflightAbort = null;

  const remoteBase = resolveApiBase(options.remoteBase);
  const fetcher = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? (u, i) => fetch(u, i) : null);

  const loadDetailData = async () => {
    if (destroyed) return;
    if (inflightAbort) {
      try { inflightAbort.abort(); } catch {}
    }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    inflightAbort = ctrl;
    loading = true;
    render();

    const opts = ctrl ? { credentials: "include", cache: "no-store", signal: ctrl.signal } : { credentials: "include", cache: "no-store" };
    try {
      if (fetcher && agent.id && options.fetchLive !== false) {
        for (const u of buildApiUrls(`/api/thread/snapshot?id=${encodeURIComponent(agent.id)}&limit=30`, remoteBase)) {
          const snapRes = await fetchWithTimeout(fetcher, u, opts, 4000);
          if (snapRes && snapRes.ok) {
            const snap = await snapRes.json().catch(() => null);
            if (snap && Array.isArray(snap.turns)) {
              transcriptTurns = snap.turns;
            } else if (snap && Array.isArray(snap.messages)) {
              transcriptTurns = snap.messages;
            }
            if (snap && snap.status) {
              agent = normalizeSubagentItem({ ...agent.raw, status: snap.status, title: snap.title || agent.title });
            }
            break;
          }
        }
        for (const u of buildApiUrls(`/api/subagents/${encodeURIComponent(agent.id)}/logs`, remoteBase)) {
          const logRes = await fetchWithTimeout(fetcher, u, opts, 4000);
          if (logRes && logRes.ok) {
            const ct = String(logRes.headers?.get?.("content-type") || "");
            if (ct.includes("json")) {
              const j = await logRes.json().catch(() => null);
              if (j) logsText = Array.isArray(j.logs) ? j.logs.join("\n") : String(j.logs || j.output || logsText);
            } else {
              const txt = await logRes.text().catch(() => "");
              if (txt) logsText = txt;
            }
            break;
          }
        }
      }
      if (!transcriptTurns) {
        const vfsSnap = await readDuskWithTimeout(() => readDuskJson(`/conversations/${agent.id}/transcript.json`), 350);
        if (Array.isArray(vfsSnap)) transcriptTurns = vfsSnap;
        else if (vfsSnap && Array.isArray(vfsSnap.turns)) transcriptTurns = vfsSnap.turns;
      }
      if (!logsText) {
        const vfsLog = await readDuskWithTimeout(() => readDuskText(`/logs/subagents/${agent.id}.log`), 350);
        if (vfsLog) logsText = vfsLog;
      }
      if (!logsText && Array.isArray(transcriptTurns) && transcriptTurns.length > 0) {
        logsText = transcriptTurns
          .map((t, i) => `[${String(t.role || t.kind || "event")}] #${i + 1}: ${String(t.text || t.content || t.summary || "").trim()}`)
          .filter(Boolean)
          .join("\n");
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
    } finally {
      if (!destroyed) {
        loading = false;
        render();
      }
    }
  };

  const renderTranscriptHtml = () => {
    const turns = Array.isArray(transcriptTurns) ? transcriptTurns : [];
    if (loading && !turns.length) {
      return '<div class="csg-st-empty">Loading transcript preview...</div>';
    }
    if (!turns.length) {
      if (agent.summary) {
        return (
          '<div class="csg-st-turn">' +
          '<div class="csg-st-turn-head"><span class="csg-st-turn-role">Summary</span></div>' +
          `<pre class="csg-st-turn-body">${escapeHtml(agent.summary)}</pre>` +
          "</div>"
        );
      }
      return '<div class="csg-st-empty">No transcript turns recorded for this subagent yet.</div>';
    }
    return turns.map((turn, idx) => {
      const role = String(turn?.role || turn?.author || turn?.kind || "assistant");
      const text = String(turn?.text || turn?.content || turn?.message || turn?.summary || "");
      const ts = String(turn?.timestamp || turn?.time || turn?.created_at || "");
      const tools = Array.isArray(turn?.tool_calls) ? turn.tool_calls : (Array.isArray(turn?.tools) ? turn.tools : []);
      const toolHtml = tools.length
        ? `<div class="csg-st-filter-row">${tools.map((tc) => `<span class="csg-st-count-pill">${escapeHtml(typeof tc === "string" ? tc : (tc?.name || tc?.tool || "tool"))}</span>`).join("")}</div>`
        : "";
      return (
        `<div class="csg-st-turn" data-subagent-turn="${idx}">` +
        `<div class="csg-st-turn-head"><span class="csg-st-turn-role">${escapeHtml(role)}</span><span>${escapeHtml(ts || `#${idx + 1}`)}</span></div>` +
        (text ? `<pre class="csg-st-turn-body">${escapeHtml(text)}</pre>` : "") +
        toolHtml +
        "</div>"
      );
    }).join("");
  };

  const renderSummaryHtml = () => {
    const brief = agent.summary || "No task brief recorded.";
    return (
      '<div class="csg-st-turn">' +
      '<div class="csg-st-turn-head"><span class="csg-st-turn-role">Assignment & Output</span><span>' + escapeHtml(agent.status) + "</span></div>" +
      `<pre class="csg-st-turn-body">${escapeHtml(brief)}</pre>` +
      "</div>"
    );
  };

  const render = () => {
    if (destroyed) return;
    const isRunning = agent.status === "running" || agent.status === "waiting";
    let tabBody = "";
    if (activeTab === "transcript") {
      tabBody = renderTranscriptHtml();
    } else if (activeTab === "logs") {
      tabBody =
        '<div class="csg-st-log-wrap">' +
        '<div style="display:flex;align-items:center;gap:6px;">' +
        `<div class="csg-st-search-box" style="flex:1;">${SVG_SEARCH}<input type="text" data-st-log-filter="1" value="${escapeHtml(logFilter)}" placeholder="Filter logs..." class="csg-st-search-input" /></div>` +
        `<button type="button" data-st-copy-logs="1" class="csg-st-btn">${SVG_COPY}<span>Copy</span></button>` +
        "</div>" +
        `<div class="csg-st-log-pre" data-st-log-output="1">${renderNumberedLogLinesHtml(logsText, logFilter)}</div>` +
        "</div>";
    } else {
      tabBody = renderSummaryHtml();
    }

    containerEl.innerHTML =
      `<div class="csg-st-root" data-testid="subagent-detail-view" data-subagent-id="${escapeHtml(agent.id)}">` +
      '<div class="csg-st-header">' +
      `<button type="button" data-st-back="1" class="csg-st-icon-btn" aria-label="Back to Subagents">${SVG_BACK}</button>` +
      '<div class="csg-st-breadcrumb">' +
      `<button type="button" data-st-back="1" class="csg-st-crumb-link">Subagents</button>` +
      `${SVG_CHEVRON_RIGHT}` +
      `<span class="csg-st-crumb-current" title="${escapeHtml(agent.title)}">${escapeHtml(agent.title)}</span>` +
      "</div>" +
      `<span class="csg-st-status-pill" data-status="${escapeHtml(agent.status)}">${subagentStatusIcon(agent.status)}<span>${escapeHtml(agent.status)}</span></span>` +
      `<button type="button" data-st-refresh="1" class="csg-st-icon-btn" aria-label="Refresh subagent">${SVG_REFRESH}</button>` +
      "</div>" +
      '<div class="csg-st-meta-grid">' +
      `<div class="csg-st-meta-cell"><span class="csg-st-meta-label">Subagent ID</span><span class="csg-st-meta-val" title="${escapeHtml(agent.id)}">${escapeHtml(agent.id)}</span></div>` +
      `<div class="csg-st-meta-cell"><span class="csg-st-meta-label">Model</span><span class="csg-st-meta-val">${escapeHtml(agent.model || "Default")}</span></div>` +
      `<div class="csg-st-meta-cell"><span class="csg-st-meta-label">Role</span><span class="csg-st-meta-val">${escapeHtml(agent.role || "Worker")}</span></div>` +
      `<div class="csg-st-meta-cell"><span class="csg-st-meta-label">Activity</span><span class="csg-st-meta-val">${escapeHtml(agent.elapsed || agent.updatedAt || "Live")}</span></div>` +
      "</div>" +
      '<div class="csg-st-tabs">' +
      `<button type="button" class="csg-st-tab" data-st-tab="transcript" data-active="${activeTab === "transcript" ? "true" : "false"}">Transcript</button>` +
      `<button type="button" class="csg-st-tab" data-st-tab="logs" data-active="${activeTab === "logs" ? "true" : "false"}">Logs</button>` +
      `<button type="button" class="csg-st-tab" data-st-tab="summary" data-active="${activeTab === "summary" ? "true" : "false"}">Summary</button>` +
      '<div style="margin-left:auto;display:flex;align-items:center;gap:4px;">' +
      `<button type="button" data-st-open-conv="1" class="csg-st-btn">${SVG_OPEN_EXT}<span>Open</span></button>` +
      (isRunning ? `<button type="button" data-st-stop="1" class="csg-st-btn">${SVG_STOP}<span>Stop</span></button>` : "") +
      "</div>" +
      "</div>" +
      `<div class="csg-st-body" data-st-detail-body="1">${tabBody}</div>` +
      "</div>";

    for (const backBtn of containerEl.querySelectorAll('[data-st-back="1"]')) {
      backBtn.addEventListener("click", () => {
        destroy();
        if (typeof options.onBack === "function") options.onBack();
      });
    }
    containerEl.querySelector('[data-st-refresh="1"]')?.addEventListener("click", () => loadDetailData());
    for (const tabBtn of containerEl.querySelectorAll("[data-st-tab]")) {
      tabBtn.addEventListener("click", () => {
        activeTab = tabBtn.getAttribute("data-st-tab") || "transcript";
        render();
      });
    }
    containerEl.querySelector('[data-st-open-conv="1"]')?.addEventListener("click", () => {
      if (typeof options.onOpenConversation === "function") {
        options.onOpenConversation(agent);
      } else if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:open-conversation", {
          detail: { id: agent.id, conversation_id: agent.id, title: agent.title }
        }));
      }
    });
    containerEl.querySelector('[data-st-stop="1"]')?.addEventListener("click", () => {
      agent = { ...agent, status: "stopped" };
      if (typeof options.onStop === "function") options.onStop(agent);
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:subagent-stop", { detail: { id: agent.id } }));
      }
      if (fetcher && options.fetchLive !== false) {
        fetcher(`${remoteBase}/api/subagents/${encodeURIComponent(agent.id)}/stop`, {
          method: "POST",
          credentials: "include"
        }).catch(() => {});
      }
      render();
    });
    const filterInput = containerEl.querySelector('[data-st-log-filter="1"]');
    if (filterInput) {
      filterInput.addEventListener("input", () => {
        logFilter = filterInput.value || "";
        const out = containerEl.querySelector('[data-st-log-output="1"]');
        if (out) out.innerHTML = renderNumberedLogLinesHtml(logsText, logFilter);
      });
    }
    const copyBtn = containerEl.querySelector('[data-st-copy-logs="1"]');
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        copyTextToClipboard(logsText).then((ok) => {
          const sp = copyBtn.querySelector("span");
          if (sp) {
            sp.textContent = ok ? "Copied" : "Copy";
            if (ok) setTimeout(() => { if (sp.isConnected) sp.textContent = "Copy"; }, 1200);
          }
        });
      });
    }
  };

  const destroy = () => {
    destroyed = true;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (inflightAbort) { try { inflightAbort.abort(); } catch {} inflightAbort = null; }
  };

  render();
  loadDetailData();
  if (options.fetchLive !== false && (agent.status === "running" || agent.status === "waiting")) {
    pollTimer = setInterval(() => {
      if (destroyed || (agent.status !== "running" && agent.status !== "waiting")) {
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        return;
      }
      loadDetailData();
    }, options.pollMs || 3500);
  }

  return {
    destroy,
    refresh: loadDetailData,
    setTab: (tab) => { activeTab = tab; render(); },
    getAgent: () => agent
  };
}

/* ============================================================================
 * 2. SUBAGENTS "SEE ALL" LIST VIEW
 * ========================================================================== */

export function mountSubagentsListView(containerEl, options = {}) {
  if (!containerEl) return null;
  ensureSubagentsTasksStyle();

  let items = Array.isArray(options.subagents) ? options.subagents.map(normalizeSubagentItem) : [];
  let filterStatus = options.initialFilter || "all";
  let searchQuery = "";
  let loading = false;
  let destroyed = false;
  let activeDetailHandle = null;
  let inflightAbort = null;

  const remoteBase = resolveApiBase(options.remoteBase);
  const conversationId = String(options.conversationId || "");
  const fetcher = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? (u, i) => fetch(u, i) : null);

  const loadList = async () => {
    if (destroyed || options.fetchLive === false) return;
    if (inflightAbort) { try { inflightAbort.abort(); } catch {} }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    inflightAbort = ctrl;
    loading = true;
    render();
    try {
      const data = await fetchOverviewData({ remoteBase, conversationId, fetchFn: fetcher, signal: ctrl?.signal || null });
      if (destroyed) return;
      if (data) {
        const parsed = extractOverviewLists(data);
        if (parsed.subagents.length > 0 || items.length === 0) {
          items = parsed.subagents;
        }
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
    } finally {
      if (!destroyed) {
        loading = false;
        render();
      }
    }
  };

  const getFilteredItems = () => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((s) => {
      if (filterStatus !== "all") {
        if (filterStatus === "stopped" && s.status !== "stopped" && s.status !== "failed") return false;
        if (filterStatus !== "stopped" && s.status !== filterStatus) return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.status.toLowerCase().includes(q) ||
        s.model.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q)
      );
    });
  };

  const openDetail = (agent) => {
    if (activeDetailHandle) { activeDetailHandle.destroy(); activeDetailHandle = null; }
    activeDetailHandle = mountSubagentDetailView(containerEl, agent, {
      remoteBase,
      conversationId,
      fetchFn: fetcher,
      fetchLive: options.fetchLive,
      onOpenConversation: options.onOpenConversation,
      onStop: (stopped) => {
        items = items.map((x) => (x.id === stopped.id ? { ...x, status: "stopped" } : x));
      },
      onBack: () => {
        activeDetailHandle = null;
        render();
      }
    });
  };

  const renderRowsInto = (bodyEl) => {
    const filtered = getFilteredItems();
    if (loading && !items.length) {
      bodyEl.innerHTML = '<div class="csg-st-empty">Loading subagents...</div>';
      return;
    }
    if (!filtered.length) {
      bodyEl.innerHTML = `<div class="csg-st-empty">${items.length ? "No matching subagents." : "No subagents in this session."}</div>`;
      return;
    }
    bodyEl.innerHTML = filtered.map((s) => {
      const canStop = s.status === "running" || s.status === "waiting";
      const metaParts = [s.model, s.role, s.elapsed || s.updatedAt].filter(Boolean);
      return (
        `<div role="button" tabindex="0" class="csg-st-row" data-subagent-row="${escapeHtml(s.id)}">` +
        subagentStatusIcon(s.status) +
        '<div class="csg-st-row-main">' +
        `<span class="csg-st-row-title">${escapeHtml(s.title)}</span>` +
        (metaParts.length ? `<span class="csg-st-row-meta">${escapeHtml(metaParts.join(" | "))}</span>` : "") +
        "</div>" +
        `<span class="csg-st-status-pill" data-status="${escapeHtml(s.status)}">${escapeHtml(s.status)}</span>` +
        (canStop
          ? `<button type="button" class="csg-st-icon-btn" data-subagent-stop-id="${escapeHtml(s.id)}" aria-label="Stop ${escapeHtml(s.title)}">${SVG_STOP}</button>`
          : "") +
        "</div>"
      );
    }).join("");

    for (const row of bodyEl.querySelectorAll("[data-subagent-row]")) {
      const sid = row.getAttribute("data-subagent-row");
      const openRow = () => {
        const found = items.find((x) => x.id === sid);
        if (found) openDetail(found);
      };
      row.addEventListener("click", (ev) => {
        if (ev.target?.closest?.("[data-subagent-stop-id]")) return;
        openRow();
      });
      row.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openRow();
        }
      });
    }
    for (const stopBtn of bodyEl.querySelectorAll("[data-subagent-stop-id]")) {
      stopBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const sid = stopBtn.getAttribute("data-subagent-stop-id") || "";
        items = items.map((x) => (x.id === sid ? { ...x, status: "stopped" } : x));
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:subagent-stop", { detail: { id: sid } }));
        }
        if (fetcher && options.fetchLive !== false) {
          fetcher(`${remoteBase}/api/subagents/${encodeURIComponent(sid)}/stop`, {
            method: "POST",
            credentials: "include"
          }).catch(() => {});
        }
        render();
      });
    }
  };

  const render = () => {
    if (destroyed || activeDetailHandle) return;
    const counts = {
      all: items.length,
      running: items.filter((s) => s.status === "running").length,
      waiting: items.filter((s) => s.status === "waiting").length,
      done: items.filter((s) => s.status === "done").length,
      stopped: items.filter((s) => s.status === "stopped" || s.status === "failed").length
    };
    const chips = [
      { id: "all", label: `All (${counts.all})` },
      { id: "running", label: `Running (${counts.running})` },
      { id: "waiting", label: `Waiting (${counts.waiting})` },
      { id: "done", label: `Done (${counts.done})` },
      { id: "stopped", label: `Stopped (${counts.stopped})` }
    ];

    containerEl.innerHTML =
      '<div class="csg-st-root" data-testid="subagents-see-all-view">' +
      '<div class="csg-st-header">' +
      (typeof options.onBack === "function"
        ? `<button type="button" data-st-back-hub="1" class="csg-st-icon-btn" aria-label="Back to Overview">${SVG_BACK}</button>`
        : "") +
      '<div class="csg-st-breadcrumb">' +
      (typeof options.onBack === "function"
        ? `<button type="button" data-st-back-hub="1" class="csg-st-crumb-link">Overview</button>${SVG_CHEVRON_RIGHT}`
        : "") +
      '<span class="csg-st-crumb-current">Subagents</span>' +
      `<span class="csg-st-count-pill" data-st-total="1">${items.length}</span>` +
      "</div>" +
      `<button type="button" data-st-refresh="1" class="csg-st-icon-btn" aria-label="Refresh subagents">${SVG_REFRESH}</button>` +
      "</div>" +
      '<div class="csg-st-toolbar">' +
      `<div class="csg-st-search-box">${SVG_SEARCH}<input type="text" data-st-search="1" value="${escapeHtml(searchQuery)}" placeholder="Filter subagents..." class="csg-st-search-input" /></div>` +
      '<div class="csg-st-filter-row">' +
      chips.map((c) => `<button type="button" class="csg-st-chip" data-st-filter="${c.id}" data-active="${filterStatus === c.id ? "true" : "false"}">${escapeHtml(c.label)}</button>`).join("") +
      "</div>" +
      "</div>" +
      '<div class="csg-st-body" data-st-list-body="1"></div>' +
      "</div>";

    const bodyEl = containerEl.querySelector('[data-st-list-body="1"]');
    if (bodyEl) renderRowsInto(bodyEl);

    for (const backBtn of containerEl.querySelectorAll('[data-st-back-hub="1"]')) {
      backBtn.addEventListener("click", () => {
        destroy();
        if (typeof options.onBack === "function") options.onBack();
      });
    }
    containerEl.querySelector('[data-st-refresh="1"]')?.addEventListener("click", () => loadList());
    for (const chip of containerEl.querySelectorAll("[data-st-filter]")) {
      chip.addEventListener("click", () => {
        filterStatus = chip.getAttribute("data-st-filter") || "all";
        render();
      });
    }
    const searchInput = containerEl.querySelector('[data-st-search="1"]');
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        searchQuery = searchInput.value || "";
        const liveBody = containerEl.querySelector('[data-st-list-body="1"]');
        if (liveBody) renderRowsInto(liveBody);
      });
    }
  };

  const destroy = () => {
    destroyed = true;
    if (activeDetailHandle) { activeDetailHandle.destroy(); activeDetailHandle = null; }
    if (inflightAbort) { try { inflightAbort.abort(); } catch {} inflightAbort = null; }
  };

  render();
  if (!items.length && options.fetchLive !== false) loadList();

  return {
    destroy,
    refresh: loadList,
    openDetail,
    setItems: (next) => {
      items = Array.isArray(next) ? next.map(normalizeSubagentItem) : [];
      render();
    }
  };
}

/* ============================================================================
 * 3. BACKGROUND TASK DRILL-DOWN DETAIL VIEW
 * ========================================================================== */

export function mountBackgroundTaskDetailView(containerEl, taskInput, options = {}) {
  if (!containerEl) return null;
  ensureSubagentsTasksStyle();

  let task = normalizeTaskItem(taskInput);
  let logsText = task.logs || "";
  let logFilter = "";
  let autoScroll = true;
  let loading = false;
  let destroyed = false;
  let pollTimer = null;
  let inflightAbort = null;

  const remoteBase = resolveApiBase(options.remoteBase);
  const fetcher = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? (u, i) => fetch(u, i) : null);

  const loadTaskDetail = async () => {
    if (destroyed) return;
    if (inflightAbort) { try { inflightAbort.abort(); } catch {} }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    inflightAbort = ctrl;
    loading = true;
    render();
    const opts = ctrl ? { credentials: "include", cache: "no-store", signal: ctrl.signal } : { credentials: "include", cache: "no-store" };
    try {
      if (fetcher && task.id && options.fetchLive !== false) {
        const urls = Array.from(new Set([
          ...buildApiUrls(`/api/tasks/${encodeURIComponent(task.id)}/logs`, remoteBase),
          ...buildApiUrls(`/api/background-tasks/${encodeURIComponent(task.id)}`, remoteBase)
        ]));
        for (const u of urls) {
          const res = await fetchWithTimeout(fetcher, u, opts, 4000);
          if (!res || !res.ok) continue;
          const ct = String(res.headers?.get?.("content-type") || "");
          if (ct.includes("json")) {
            const j = await res.json().catch(() => null);
            if (j && typeof j === "object") {
              if (j.status || j.state || j.exit_code != null) {
                task = normalizeTaskItem({ ...task.raw, ...j });
              }
              const nextLogs = Array.isArray(j.logs) ? j.logs.join("\n") : String(j.logs || j.output || j.stdout || "");
              if (nextLogs) logsText = nextLogs;
            }
          } else {
            const txt = await res.text().catch(() => "");
            if (txt) logsText = txt;
          }
          break;
        }
      }
      if (!logsText) {
        const vfsLog = await readDuskWithTimeout(() => readDuskText(`/logs/tasks/${task.id}.log`), 350);
        if (vfsLog) logsText = vfsLog;
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
    } finally {
      if (!destroyed) {
        loading = false;
        render();
      }
    }
  };

  const render = () => {
    if (destroyed) return;
    const isRunning = task.status === "running";
    const exitDisplay = task.exitCode != null ? String(task.exitCode) : (isRunning ? "running" : "0");

    containerEl.innerHTML =
      `<div class="csg-st-root" data-testid="background-task-detail-view" data-task-id="${escapeHtml(task.id)}">` +
      '<div class="csg-st-header">' +
      `<button type="button" data-st-back="1" class="csg-st-icon-btn" aria-label="Back to Background Tasks">${SVG_BACK}</button>` +
      '<div class="csg-st-breadcrumb">' +
      `<button type="button" data-st-back="1" class="csg-st-crumb-link">Background Tasks</button>` +
      `${SVG_CHEVRON_RIGHT}` +
      `<span class="csg-st-crumb-current" title="${escapeHtml(task.title)}">${escapeHtml(task.title)}</span>` +
      "</div>" +
      `<span class="csg-st-status-pill" data-status="${escapeHtml(task.status)}">${taskStatusIcon(task.status)}<span>${escapeHtml(task.status)}</span></span>` +
      `<button type="button" data-st-refresh="1" class="csg-st-icon-btn" aria-label="Refresh task">${SVG_REFRESH}</button>` +
      "</div>" +
      '<div class="csg-st-meta-grid">' +
      `<div class="csg-st-meta-cell" style="grid-column: 1 / -1;"><span class="csg-st-meta-label">Command</span><span class="csg-st-meta-val" style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace;" title="${escapeHtml(task.command)}">${escapeHtml(task.command)}</span></div>` +
      `<div class="csg-st-meta-cell"><span class="csg-st-meta-label">Kind / Exit</span><span class="csg-st-meta-val">${escapeHtml(task.kind)} | exit ${escapeHtml(exitDisplay)}</span></div>` +
      `<div class="csg-st-meta-cell"><span class="csg-st-meta-label">Duration</span><span class="csg-st-meta-val">${escapeHtml(task.duration || task.startedAt || "Active")}</span></div>` +
      "</div>" +
      '<div class="csg-st-tabs">' +
      `<div class="csg-st-search-box" style="flex:1;height:26px;">${SVG_SEARCH}<input type="text" data-st-log-filter="1" value="${escapeHtml(logFilter)}" placeholder="Filter output..." class="csg-st-search-input" /></div>` +
      `<button type="button" data-st-autoscroll="1" data-active="${autoScroll ? "true" : "false"}" class="csg-st-btn">Follow</button>` +
      `<button type="button" data-st-copy-logs="1" class="csg-st-btn">${SVG_COPY}<span>Copy</span></button>` +
      `<button type="button" data-st-open-term="1" class="csg-st-btn">${SVG_TERMINAL}<span>Terminal</span></button>` +
      (isRunning ? `<button type="button" data-st-cancel="1" class="csg-st-btn">${SVG_STOP}<span>Cancel</span></button>` : "") +
      "</div>" +
      '<div class="csg-st-body">' +
      `<div class="csg-st-log-pre" data-st-log-output="1">${loading && !logsText ? '<div class="csg-st-empty">Loading task output...</div>' : renderNumberedLogLinesHtml(logsText, logFilter)}</div>` +
      "</div>" +
      "</div>";

    const logEl = containerEl.querySelector('[data-st-log-output="1"]');
    if (logEl && autoScroll) {
      logEl.scrollTop = logEl.scrollHeight;
    }

    for (const backBtn of containerEl.querySelectorAll('[data-st-back="1"]')) {
      backBtn.addEventListener("click", () => {
        destroy();
        if (typeof options.onBack === "function") options.onBack();
      });
    }
    containerEl.querySelector('[data-st-refresh="1"]')?.addEventListener("click", () => loadTaskDetail());
    containerEl.querySelector('[data-st-autoscroll="1"]')?.addEventListener("click", () => {
      autoScroll = !autoScroll;
      render();
    });
    containerEl.querySelector('[data-st-open-term="1"]')?.addEventListener("click", () => {
      if (typeof options.onOpenTerminal === "function") {
        options.onOpenTerminal(task);
      } else if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:open-aux-tab", { detail: { tab: "Terminal", label: "Terminal" } }));
      }
    });
    containerEl.querySelector('[data-st-cancel="1"]')?.addEventListener("click", () => {
      task = { ...task, status: "failed" };
      if (typeof options.onCancel === "function") options.onCancel(task);
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        window.dispatchEvent(new CustomEvent("csg:background-task-cancel", { detail: { id: task.id } }));
      }
      if (fetcher && options.fetchLive !== false) {
        fetcher(`${remoteBase}/api/tasks/${encodeURIComponent(task.id)}/cancel`, {
          method: "POST",
          credentials: "include"
        }).catch(() => {});
      }
      render();
    });
    const filterInput = containerEl.querySelector('[data-st-log-filter="1"]');
    if (filterInput) {
      filterInput.addEventListener("input", () => {
        logFilter = filterInput.value || "";
        const out = containerEl.querySelector('[data-st-log-output="1"]');
        if (out) out.innerHTML = renderNumberedLogLinesHtml(logsText, logFilter);
      });
    }
    const copyBtn = containerEl.querySelector('[data-st-copy-logs="1"]');
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        copyTextToClipboard(logsText).then((ok) => {
          const sp = copyBtn.querySelector("span");
          if (sp) {
            sp.textContent = ok ? "Copied" : "Copy";
            if (ok) setTimeout(() => { if (sp.isConnected) sp.textContent = "Copy"; }, 1200);
          }
        });
      });
    }
  };

  const destroy = () => {
    destroyed = true;
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    if (inflightAbort) { try { inflightAbort.abort(); } catch {} inflightAbort = null; }
  };

  render();
  loadTaskDetail();
  if (options.fetchLive !== false && task.status === "running") {
    pollTimer = setInterval(() => {
      if (destroyed || task.status !== "running") {
        if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
        return;
      }
      loadTaskDetail();
    }, options.pollMs || 2500);
  }

  return {
    destroy,
    refresh: loadTaskDetail,
    getTask: () => task
  };
}

/* ============================================================================
 * 4. BACKGROUND TASKS "SEE ALL" LIST VIEW
 * ========================================================================== */

export function mountBackgroundTasksListView(containerEl, options = {}) {
  if (!containerEl) return null;
  ensureSubagentsTasksStyle();

  let items = Array.isArray(options.backgroundTasks) ? options.backgroundTasks.map(normalizeTaskItem) : [];
  let filterStatus = options.initialFilter || "all";
  let searchQuery = "";
  let loading = false;
  let destroyed = false;
  let activeDetailHandle = null;
  let inflightAbort = null;

  const remoteBase = resolveApiBase(options.remoteBase);
  const conversationId = String(options.conversationId || "");
  const fetcher = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? (u, i) => fetch(u, i) : null);

  const loadList = async () => {
    if (destroyed || options.fetchLive === false) return;
    if (inflightAbort) { try { inflightAbort.abort(); } catch {} }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    inflightAbort = ctrl;
    loading = true;
    render();
    try {
      const data = await fetchOverviewData({ remoteBase, conversationId, fetchFn: fetcher, signal: ctrl?.signal || null });
      if (destroyed) return;
      if (data) {
        const parsed = extractOverviewLists(data);
        if (parsed.backgroundTasks.length > 0 || items.length === 0) {
          items = parsed.backgroundTasks;
        }
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
    } finally {
      if (!destroyed) {
        loading = false;
        render();
      }
    }
  };

  const getFilteredItems = () => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((t) => {
      if (filterStatus !== "all" && t.status !== filterStatus) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.command.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        t.kind.toLowerCase().includes(q) ||
        t.status.toLowerCase().includes(q)
      );
    });
  };

  const openDetail = (task) => {
    if (activeDetailHandle) { activeDetailHandle.destroy(); activeDetailHandle = null; }
    activeDetailHandle = mountBackgroundTaskDetailView(containerEl, task, {
      remoteBase,
      conversationId,
      fetchFn: fetcher,
      fetchLive: options.fetchLive,
      onOpenTerminal: options.onOpenTerminal,
      onCancel: (cancelled) => {
        items = items.map((x) => (x.id === cancelled.id ? { ...x, status: "failed" } : x));
      },
      onBack: () => {
        activeDetailHandle = null;
        render();
      }
    });
  };

  const renderRowsInto = (bodyEl) => {
    const filtered = getFilteredItems();
    if (loading && !items.length) {
      bodyEl.innerHTML = '<div class="csg-st-empty">Loading background tasks...</div>';
      return;
    }
    if (!filtered.length) {
      bodyEl.innerHTML = `<div class="csg-st-empty">${items.length ? "No matching background tasks." : "No background tasks active."}</div>`;
      return;
    }
    bodyEl.innerHTML = filtered.map((t) => {
      const canCancel = t.status === "running";
      const metaParts = [t.kind, t.exitCode != null ? `exit ${t.exitCode}` : "", t.duration || t.startedAt].filter(Boolean);
      return (
        `<div role="button" tabindex="0" class="csg-st-row" data-task-row="${escapeHtml(t.id)}">` +
        taskStatusIcon(t.status) +
        '<div class="csg-st-row-main">' +
        `<span class="csg-st-row-title">${escapeHtml(t.title)}</span>` +
        (metaParts.length ? `<span class="csg-st-row-meta">${escapeHtml(metaParts.join(" | "))}</span>` : "") +
        "</div>" +
        `<span class="csg-st-status-pill" data-status="${escapeHtml(t.status)}">${escapeHtml(t.status)}</span>` +
        (canCancel
          ? `<button type="button" class="csg-st-icon-btn" data-task-cancel-row="${escapeHtml(t.id)}" aria-label="Cancel ${escapeHtml(t.title)}">${SVG_STOP}</button>`
          : "") +
        "</div>"
      );
    }).join("");

    for (const row of bodyEl.querySelectorAll("[data-task-row]")) {
      const tid = row.getAttribute("data-task-row");
      const openRow = () => {
        const found = items.find((x) => x.id === tid);
        if (found) openDetail(found);
      };
      row.addEventListener("click", (ev) => {
        if (ev.target?.closest?.("[data-task-cancel-row]")) return;
        openRow();
      });
      row.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openRow();
        }
      });
    }
    for (const cancelBtn of bodyEl.querySelectorAll("[data-task-cancel-row]")) {
      cancelBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const tid = cancelBtn.getAttribute("data-task-cancel-row") || "";
        items = items.map((x) => (x.id === tid ? { ...x, status: "failed" } : x));
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:background-task-cancel", { detail: { id: tid } }));
        }
        if (fetcher && options.fetchLive !== false) {
          fetcher(`${remoteBase}/api/tasks/${encodeURIComponent(tid)}/cancel`, {
            method: "POST",
            credentials: "include"
          }).catch(() => {});
        }
        render();
      });
    }
  };

  const render = () => {
    if (destroyed || activeDetailHandle) return;
    const counts = {
      all: items.length,
      running: items.filter((t) => t.status === "running").length,
      completed: items.filter((t) => t.status === "completed").length,
      failed: items.filter((t) => t.status === "failed").length
    };
    const chips = [
      { id: "all", label: `All (${counts.all})` },
      { id: "running", label: `Running (${counts.running})` },
      { id: "completed", label: `Completed (${counts.completed})` },
      { id: "failed", label: `Failed (${counts.failed})` }
    ];

    containerEl.innerHTML =
      '<div class="csg-st-root" data-testid="background-tasks-see-all-view">' +
      '<div class="csg-st-header">' +
      (typeof options.onBack === "function"
        ? `<button type="button" data-st-back-hub="1" class="csg-st-icon-btn" aria-label="Back to Overview">${SVG_BACK}</button>`
        : "") +
      '<div class="csg-st-breadcrumb">' +
      (typeof options.onBack === "function"
        ? `<button type="button" data-st-back-hub="1" class="csg-st-crumb-link">Overview</button>${SVG_CHEVRON_RIGHT}`
        : "") +
      '<span class="csg-st-crumb-current">Background Tasks</span>' +
      `<span class="csg-st-count-pill" data-st-total="1">${items.length}</span>` +
      "</div>" +
      `<button type="button" data-st-refresh="1" class="csg-st-icon-btn" aria-label="Refresh background tasks">${SVG_REFRESH}</button>` +
      "</div>" +
      '<div class="csg-st-toolbar">' +
      `<div class="csg-st-search-box">${SVG_SEARCH}<input type="text" data-st-search="1" value="${escapeHtml(searchQuery)}" placeholder="Filter background tasks..." class="csg-st-search-input" /></div>` +
      '<div class="csg-st-filter-row">' +
      chips.map((c) => `<button type="button" class="csg-st-chip" data-st-filter="${c.id}" data-active="${filterStatus === c.id ? "true" : "false"}">${escapeHtml(c.label)}</button>`).join("") +
      "</div>" +
      "</div>" +
      '<div class="csg-st-body" data-st-list-body="1"></div>' +
      "</div>";

    const bodyEl = containerEl.querySelector('[data-st-list-body="1"]');
    if (bodyEl) renderRowsInto(bodyEl);

    for (const backBtn of containerEl.querySelectorAll('[data-st-back-hub="1"]')) {
      backBtn.addEventListener("click", () => {
        destroy();
        if (typeof options.onBack === "function") options.onBack();
      });
    }
    containerEl.querySelector('[data-st-refresh="1"]')?.addEventListener("click", () => loadList());
    for (const chip of containerEl.querySelectorAll("[data-st-filter]")) {
      chip.addEventListener("click", () => {
        filterStatus = chip.getAttribute("data-st-filter") || "all";
        render();
      });
    }
    const searchInput = containerEl.querySelector('[data-st-search="1"]');
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        searchQuery = searchInput.value || "";
        const liveBody = containerEl.querySelector('[data-st-list-body="1"]');
        if (liveBody) renderRowsInto(liveBody);
      });
    }
  };

  const destroy = () => {
    destroyed = true;
    if (activeDetailHandle) { activeDetailHandle.destroy(); activeDetailHandle = null; }
    if (inflightAbort) { try { inflightAbort.abort(); } catch {} inflightAbort = null; }
  };

  render();
  if (!items.length && options.fetchLive !== false) loadList();

  return {
    destroy,
    refresh: loadList,
    openDetail,
    setItems: (next) => {
      items = Array.isArray(next) ? next.map(normalizeTaskItem) : [];
      render();
    }
  };
}

/* ============================================================================
 * 5. OVERVIEW HUB (SEARCH + ACTIONS + ARTIFACTS / SUBAGENTS / TASKS)
 * ========================================================================== */

const DEFAULT_HUB_ACTIONS = Object.freeze([
  { id: "Review", key: "review", label: "Review", icon: SVG_REVIEW, keywords: "diff git changes review" },
  { id: "Files", key: "files", label: "Open File", icon: SVG_FILES, keywords: "open file workspace tree explorer" },
  { id: "Terminal", key: "terminal", label: "Terminal", icon: SVG_TERMINAL, keywords: "shell bash pty console terminal" },
  { id: "SideQuestion", key: "sideQuestion", label: "Side Question", icon: SVG_SIDE_QUESTION, keywords: "ask side question chat thread" },
  { id: "Plugins", key: "plugins", label: "Plugins", icon: SVG_PLUGINS, hasChevron: true, keywords: "extensions mcp plugins marketplace" }
]);

export function mountOverviewHub(containerEl, options = {}) {
  if (!containerEl) return null;
  ensureSubagentsTasksStyle();

  const remoteBase = resolveApiBase(options.remoteBase);
  const conversationId = String(options.conversationId || "");
  const fetcher = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? (u, i) => fetch(u, i) : null);

  let sectionPrefs = readHubSectionPrefs();
  let customizeOpen = false;
  let searchQuery = "";
  let kbIndex = -1;
  let matchedFiles = [];
  let reviewStats = options.review || null;
  let artifacts = Array.isArray(options.artifacts) ? options.artifacts.map(normalizeArtifactItem) : [];
  let artifactsCount = Math.max(Number(options.artifactsTotal || 0) || 0, artifacts.length);
  let subagents = Array.isArray(options.subagents) ? options.subagents.map(normalizeSubagentItem) : [];
  let subagentsCount = Math.max(Number(options.subagentsTotal || 0) || 0, subagents.length);
  let backgroundTasks = Array.isArray(options.backgroundTasks) ? options.backgroundTasks.map(normalizeTaskItem) : [];
  let backgroundTasksCount = Math.max(Number(options.backgroundTasksTotal || 0) || 0, backgroundTasks.length);
  let destroyed = false;
  let subViewHandle = null;
  let fileSearchTimer = null;
  let fileSearchAbort = null;
  let overviewAbort = null;

  const dispatchAction = (actionId) => {
    if (typeof options.onAction === "function") {
      options.onAction(actionId);
      return;
    }
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:open-aux-view", { detail: { view: actionId, conversationId } }));
    }
  };

  const openFile = (filePath, title = "") => {
    if (typeof options.onOpenFile === "function") {
      options.onOpenFile(filePath, title);
      return;
    }
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new CustomEvent("csg:open-file", { detail: { path: filePath, uri: filePath, title } }));
    }
  };

  const openArtifactsSeeAll = () => {
    if (typeof options.onSeeAllArtifacts === "function") {
      options.onSeeAllArtifacts(artifacts);
      return;
    }
    const artMount = typeof window !== "undefined"
      ? (window.CSGArtifactsView?.mountArtifactsView || window.CSGOverviewPanel?.mountArtifactsView)
      : null;
    if (typeof artMount === "function") {
      if (subViewHandle) { subViewHandle.destroy(); subViewHandle = null; }
      subViewHandle = artMount(containerEl, {
        artifacts,
        remoteBase,
        conversationId,
        fetchFn: fetcher,
        onOpenArtifact: (art) => openFile(art?.path || art?.uri || "", art?.title || art?.name || ""),
        onBack: () => {
          subViewHandle = null;
          renderHub();
        }
      });
      return;
    }
    dispatchAction("Artifacts");
  };

  const openSubagentsSeeAll = () => {
    if (subViewHandle) { subViewHandle.destroy(); subViewHandle = null; }
    subViewHandle = mountSubagentsListView(containerEl, {
      subagents,
      remoteBase,
      conversationId,
      fetchFn: fetcher,
      fetchLive: options.fetchLive,
      onOpenConversation: options.onOpenConversation,
      onBack: () => {
        subViewHandle = null;
        renderHub();
      }
    });
  };

  const openSubagentDetail = (agent) => {
    if (subViewHandle) { subViewHandle.destroy(); subViewHandle = null; }
    subViewHandle = mountSubagentDetailView(containerEl, agent, {
      remoteBase,
      conversationId,
      fetchFn: fetcher,
      fetchLive: options.fetchLive,
      onOpenConversation: options.onOpenConversation,
      onBack: () => {
        subViewHandle = null;
        renderHub();
      }
    });
  };

  const openTasksSeeAll = () => {
    if (subViewHandle) { subViewHandle.destroy(); subViewHandle = null; }
    subViewHandle = mountBackgroundTasksListView(containerEl, {
      backgroundTasks,
      remoteBase,
      conversationId,
      fetchFn: fetcher,
      fetchLive: options.fetchLive,
      onOpenTerminal: () => dispatchAction("Terminal"),
      onBack: () => {
        subViewHandle = null;
        renderHub();
      }
    });
  };

  const openTaskDetail = (task) => {
    if (subViewHandle) { subViewHandle.destroy(); subViewHandle = null; }
    subViewHandle = mountBackgroundTaskDetailView(containerEl, task, {
      remoteBase,
      conversationId,
      fetchFn: fetcher,
      fetchLive: options.fetchLive,
      onOpenTerminal: () => dispatchAction("Terminal"),
      onBack: () => {
        subViewHandle = null;
        renderHub();
      }
    });
  };

  const renderSearchResultsHtml = () => {
    const tabs = readOpenTabsFromDom(options.tabs);
    const filtered = filterOverviewSearchItems(searchQuery, {
      tabs,
      actions: DEFAULT_HUB_ACTIONS,
      files: matchedFiles,
      artifacts,
      subagents,
      backgroundTasks
    });

    if (filtered.totalMatches === 0) {
      return '<div class="csg-st-empty" data-aux-search-empty="1">No matching tabs, files, artifacts, subagents, or tasks.</div>';
    }

    const groups = [];
    if (filtered.actions.length) {
      groups.push(
        `<div class="csg-hub-search-group-head"><span>Actions</span><span>${filtered.actions.length}</span></div>` +
        filtered.actions.map((a) =>
          `<button type="button" class="csg-hub-search-row" data-hub-search-item="1" data-hub-act="${escapeHtml(a.id)}">${a.icon}<span class="truncate">${escapeHtml(a.label)}</span></button>`
        ).join("")
      );
    }
    if (filtered.tabs.length) {
      groups.push(
        `<div class="csg-hub-search-group-head"><span>Tabs</span><span>${filtered.tabs.length}</span></div>` +
        filtered.tabs.slice(0, 6).map((t) =>
          `<button type="button" class="csg-hub-search-row" data-hub-search-item="1" data-hub-tab-id="${escapeHtml(t.id)}">${SVG_TAB}<span class="truncate">${escapeHtml(t.label)}</span><span class="csg-hub-search-sub">${escapeHtml(t.kind)}</span></button>`
        ).join("")
      );
    }
    if (filtered.files.length) {
      groups.push(
        `<div class="csg-hub-search-group-head"><span>Files</span><span>${filtered.files.length}</span></div>` +
        filtered.files.slice(0, 10).map((f) => {
          const fp = typeof f === "string" ? f : String(f?.path || f?.name || "");
          const base = fp.split(/[\\/]/).filter(Boolean).pop() || fp;
          return `<button type="button" class="csg-hub-search-row" data-hub-search-item="1" data-hub-file="${escapeHtml(fp)}">${IMAGE_EXT_RE.test(fp) ? SVG_IMAGE : SVG_DOC}<span class="truncate">${escapeHtml(base)}</span><span class="csg-hub-search-sub">${escapeHtml(fp)}</span></button>`;
        }).join("")
      );
    }
    if (filtered.artifacts.length) {
      groups.push(
        `<div class="csg-hub-search-group-head"><span>Artifacts</span><span>${filtered.artifacts.length}</span></div>` +
        filtered.artifacts.slice(0, 6).map((a) =>
          `<button type="button" class="csg-hub-search-row" data-hub-search-item="1" data-hub-artifact="${escapeHtml(a.uri || a.id)}" data-hub-artifact-title="${escapeHtml(a.title)}">${artifactIcon(a)}<span class="truncate">${escapeHtml(a.title)}</span><span class="csg-hub-search-sub">${escapeHtml(a.kind)}</span></button>`
        ).join("")
      );
    }
    if (filtered.subagents.length) {
      groups.push(
        `<div class="csg-hub-search-group-head"><span>Subagents</span><span>${filtered.subagents.length}</span></div>` +
        filtered.subagents.slice(0, 6).map((s) =>
          `<button type="button" class="csg-hub-search-row" data-hub-search-item="1" data-hub-subagent="${escapeHtml(s.id)}">${subagentStatusIcon(s.status)}<span class="truncate">${escapeHtml(s.title)}</span><span class="csg-hub-search-sub">${escapeHtml(s.status)}</span></button>`
        ).join("")
      );
    }
    if (filtered.backgroundTasks.length) {
      groups.push(
        `<div class="csg-hub-search-group-head"><span>Background Tasks</span><span>${filtered.backgroundTasks.length}</span></div>` +
        filtered.backgroundTasks.slice(0, 6).map((t) =>
          `<button type="button" class="csg-hub-search-row" data-hub-search-item="1" data-hub-task="${escapeHtml(t.id)}">${taskStatusIcon(t.status)}<span class="truncate">${escapeHtml(t.title)}</span><span class="csg-hub-search-sub">${escapeHtml(t.status)}</span></button>`
        ).join("")
      );
    }
    return groups.join("");
  };

  const renderLiveSectionsHtml = () => {
    const blocks = [];
    if (sectionPrefs.artifacts) {
      const artRows = artifacts.slice(0, 4).map((a) =>
        `<button type="button" data-aux-artifact-uri="${escapeHtml(a.uri)}" data-aux-artifact-title="${escapeHtml(a.title)}" class="csg-aux-section-row">${artifactIcon(a)}<span class="truncate">${escapeHtml(a.title)}</span></button>`
      ).join("");
      const seeAll = artifactsCount > 0
        ? `<button type="button" data-aux-see-all="artifacts" class="csg-aux-see-all">See All</button>`
        : "";
      blocks.push(
        '<div class="flex flex-col gap-0.5" data-hub-section="artifacts">' +
        `<div class="csg-aux-section-head"><span>Artifacts</span><span class="csg-aux-section-count">${artifactsCount}</span></div>` +
        artRows +
        seeAll +
        "</div>"
      );
    }
    if (sectionPrefs.subagents) {
      const subRows = subagents.slice(0, 4).map((s) =>
        `<button type="button" data-aux-subagent-id="${escapeHtml(s.id)}" class="csg-aux-section-row">${subagentStatusIcon(s.status)}<span class="truncate">${escapeHtml(s.title)}</span></button>`
      ).join("");
      const seeAll = subagentsCount > 0
        ? `<button type="button" data-aux-see-all="subagents" class="csg-aux-see-all">See All</button>`
        : "";
      blocks.push(
        '<div class="flex flex-col gap-0.5" data-hub-section="subagents">' +
        `<div class="csg-aux-section-head"><span>Subagents</span><span class="csg-aux-section-count">${subagentsCount}</span></div>` +
        subRows +
        seeAll +
        "</div>"
      );
    }
    if (sectionPrefs.backgroundTasks) {
      const taskRows = backgroundTasks.slice(0, 4).map((t) =>
        `<button type="button" data-aux-task-id="${escapeHtml(t.id)}" class="csg-aux-section-row">${taskStatusIcon(t.status)}<span class="truncate">${escapeHtml(t.title)}</span></button>`
      ).join("");
      const seeAll = backgroundTasksCount > 0
        ? `<button type="button" data-aux-see-all="tasks" class="csg-aux-see-all">See All</button>`
        : "";
      blocks.push(
        '<div class="flex flex-col gap-0.5" data-hub-section="tasks">' +
        `<div class="csg-aux-section-head"><span>Background Tasks</span><span class="csg-aux-section-count">${backgroundTasksCount}</span></div>` +
        taskRows +
        seeAll +
        "</div>"
      );
    }
    return blocks.join("");
  };

  const syncKbHighlight = (resultsHost) => {
    if (!resultsHost) return;
    const rows = Array.from(resultsHost.querySelectorAll('[data-hub-search-item="1"]'));
    rows.forEach((el, i) => {
      el.setAttribute("data-kb-active", i === kbIndex ? "true" : "false");
    });
  };

  const bindSearchResults = (resultsHost) => {
    if (!resultsHost) return;
    resultsHost.querySelectorAll("[data-hub-act]").forEach((btn) => {
      btn.addEventListener("click", () => dispatchAction(btn.getAttribute("data-hub-act")));
    });
    resultsHost.querySelectorAll("[data-hub-tab-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.getAttribute("data-hub-tab-id") || "";
        const tabs = readOpenTabsFromDom(options.tabs);
        const found = tabs.find((t) => t.id === tid);
        if (found && found.el && typeof found.el.click === "function") {
          found.el.click();
        } else {
          dispatchAction(tid);
        }
      });
    });
    resultsHost.querySelectorAll("[data-hub-file]").forEach((btn) => {
      btn.addEventListener("click", () => openFile(btn.getAttribute("data-hub-file") || ""));
    });
    resultsHost.querySelectorAll("[data-hub-artifact]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openFile(btn.getAttribute("data-hub-artifact") || "", btn.getAttribute("data-hub-artifact-title") || "");
      });
    });
    resultsHost.querySelectorAll("[data-hub-subagent]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sid = btn.getAttribute("data-hub-subagent") || "";
        const found = subagents.find((s) => s.id === sid);
        if (found) openSubagentDetail(found);
      });
    });
    resultsHost.querySelectorAll("[data-hub-task]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.getAttribute("data-hub-task") || "";
        const found = backgroundTasks.find((t) => t.id === tid);
        if (found) openTaskDetail(found);
      });
    });
  };

  const updateSearchUi = () => {
    const isSearching = searchQuery.trim().length > 0;
    const actionsEl = containerEl.querySelector('[data-aux-actions="1"]');
    const liveEl = containerEl.querySelector('[data-aux-live-sections="1"]');
    const resultsEl = containerEl.querySelector('[data-aux-search-results="1"]');
    const clearBtn = containerEl.querySelector('[data-aux-search-clear="1"]');
    if (clearBtn) clearBtn.style.display = isSearching ? "inline-flex" : "none";
    if (actionsEl) actionsEl.style.display = isSearching ? "none" : "";
    if (liveEl) liveEl.style.display = isSearching ? "none" : "";
    if (resultsEl) {
      resultsEl.style.display = isSearching ? "" : "none";
      if (isSearching) {
        resultsEl.innerHTML = renderSearchResultsHtml();
        bindSearchResults(resultsEl);
        syncKbHighlight(resultsEl);
      } else {
        resultsEl.innerHTML = "";
      }
    }
  };

  const triggerFileSearch = (q) => {
    if (fileSearchTimer) { clearTimeout(fileSearchTimer); fileSearchTimer = null; }
    if (fileSearchAbort) { try { fileSearchAbort.abort(); } catch {} fileSearchAbort = null; }
    const trimmed = String(q || "").trim();
    if (!trimmed) {
      matchedFiles = [];
      updateSearchUi();
      return;
    }
    fileSearchTimer = setTimeout(async () => {
      fileSearchTimer = null;
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      fileSearchAbort = ctrl;
      let files = [];
      if (fetcher && options.fetchLive !== false) {
        const cidParam = conversationId ? `&id=${encodeURIComponent(conversationId)}` : "";
        const opts = ctrl ? { credentials: "include", signal: ctrl.signal } : { credentials: "include" };
        for (const u of buildApiUrls(`/api/files?q=${encodeURIComponent(trimmed)}&limit=12${cidParam}`, remoteBase)) {
          try {
            const res = await fetchWithTimeout(fetcher, u, opts, 3500);
            if (res && res.ok) {
              const j = await res.json().catch(() => null);
              if (Array.isArray(j?.files)) {
                files = j.files;
                break;
              }
            }
          } catch (err) {
            if (err && err.name === "AbortError") return;
          }
        }
      }
      if (!files.length) {
        files = (await readDuskWithTimeout(() => searchDuskVfsFiles(trimmed, 12), 400)) || [];
      }
      if (destroyed || searchQuery.trim() !== trimmed) return;
      matchedFiles = files;
      updateSearchUi();
    }, 120);
  };

  const renderHub = () => {
    if (destroyed || subViewHandle) return;
    const reviewBadge = reviewStats && (Number(reviewStats.added || 0) > 0 || Number(reviewStats.removed || 0) > 0)
      ? `<span class="ml-auto text-xs tabular-nums text-muted-foreground">+${Number(reviewStats.added || 0)} -${Number(reviewStats.removed || 0)}</span>`
      : "";
    const actionsHtml = DEFAULT_HUB_ACTIONS
      .filter((a) => sectionPrefs[a.key] !== false)
      .map((a) =>
        `<button type="button" data-aux-action="${escapeHtml(a.id)}" class="flex items-center gap-2 w-full px-2 py-1 rounded-md text-sm text-secondary-foreground hover:text-foreground hover:bg-secondary/60 cursor-pointer border-0 bg-transparent text-left transition-colors">` +
        `${a.icon}<span class="flex-1 truncate">${escapeHtml(a.label)}</span>` +
        (a.id === "Review" ? reviewBadge : "") +
        (a.hasChevron ? `<span class="ml-auto inline-flex items-center opacity-55">${SVG_CHEVRON_RIGHT}</span>` : "") +
        "</button>"
      ).join("");

    const customizeMenuHtml = customizeOpen
      ? '<div role="menu" data-hub-customize-menu="1" class="csg-hub-customize-menu">' +
        OVERVIEW_HUB_SECTIONS.map((s) => {
          const checked = sectionPrefs[s.key] !== false;
          return `<button type="button" role="menuitemcheckbox" aria-checked="${checked ? "true" : "false"}" data-hub-toggle-sec="${s.key}" class="csg-hub-customize-item"><span>${escapeHtml(s.label)}</span><span>${checked ? SVG_CHECK_SM : ""}</span></button>`;
        }).join("") +
        "</div>"
      : "";

    containerEl.innerHTML =
      '<div data-testid="aux-pane-overview" class="relative flex flex-col justify-start h-full w-full overflow-y-auto custom-scrollbar pt-3 px-3.5 pb-5 gap-3 bg-transparent">' +
      '<div class="w-full flex items-center gap-1.5">' +
      '<div class="flex items-center gap-2 h-8 px-2.5 flex-1 min-w-0 rounded-lg border border-border bg-transparent text-sm text-foreground transition-colors">' +
      `<span class="inline-flex text-muted-foreground opacity-70">${SVG_SEARCH}</span>` +
      `<input type="text" data-aux-search="1" value="${escapeHtml(searchQuery)}" placeholder="Search tabs, files and more" class="w-full h-full bg-transparent border-0 outline-none no-focus-ring text-sm text-foreground placeholder:text-placeholder" style="outline:none;box-shadow:none;" />` +
      `<button type="button" data-aux-search-clear="1" aria-label="Clear search" class="csg-st-icon-btn" style="width:20px;height:20px;display:${searchQuery.trim() ? "inline-flex" : "none"};">${SVG_CLOSE}</button>` +
      "</div>" +
      `<button type="button" data-aux-more="1" aria-label="Customize Overview" aria-expanded="${customizeOpen ? "true" : "false"}" class="inline-flex items-center justify-center h-7 w-7 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer border-0 bg-transparent shrink-0">${SVG_MORE}</button>` +
      "</div>" +
      customizeMenuHtml +
      `<div data-aux-actions="1" class="flex flex-col gap-0.5">${actionsHtml}</div>` +
      '<div data-aux-search-results="1" class="flex flex-col gap-0.5" style="display:none;"></div>' +
      `<div data-aux-live-sections="1" class="flex flex-col gap-3 empty:hidden">${renderLiveSectionsHtml()}</div>` +
      "</div>";

    const searchInput = containerEl.querySelector('[data-aux-search="1"]');
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        searchQuery = searchInput.value || "";
        kbIndex = -1;
        updateSearchUi();
        triggerFileSearch(searchQuery);
      });
      searchInput.addEventListener("keydown", (ev) => {
        const resultsHost = containerEl.querySelector('[data-aux-search-results="1"]');
        if (ev.key === "Escape") {
          if (searchQuery) {
            ev.stopPropagation();
            searchQuery = "";
            matchedFiles = [];
            kbIndex = -1;
            searchInput.value = "";
            updateSearchUi();
          }
          return;
        }
        if (!resultsHost || !searchQuery.trim()) return;
        const rows = Array.from(resultsHost.querySelectorAll('[data-hub-search-item="1"]'));
        if (!rows.length) return;
        if (ev.key === "ArrowDown") {
          ev.preventDefault();
          kbIndex = (kbIndex + 1) % rows.length;
          syncKbHighlight(resultsHost);
        } else if (ev.key === "ArrowUp") {
          ev.preventDefault();
          kbIndex = kbIndex <= 0 ? rows.length - 1 : kbIndex - 1;
          syncKbHighlight(resultsHost);
        } else if (ev.key === "Enter") {
          ev.preventDefault();
          const target = rows[kbIndex >= 0 ? kbIndex : 0];
          if (target) target.click();
        }
      });
    }
    containerEl.querySelector('[data-aux-search-clear="1"]')?.addEventListener("click", () => {
      searchQuery = "";
      matchedFiles = [];
      kbIndex = -1;
      if (searchInput) {
        searchInput.value = "";
        searchInput.focus();
      }
      updateSearchUi();
    });
    containerEl.querySelector('[data-aux-more="1"]')?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      customizeOpen = !customizeOpen;
      renderHub();
    });
    containerEl.querySelectorAll("[data-hub-toggle-sec]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const key = btn.getAttribute("data-hub-toggle-sec");
        if (key && Object.prototype.hasOwnProperty.call(sectionPrefs, key)) {
          sectionPrefs[key] = !sectionPrefs[key];
          writeHubSectionPrefs(sectionPrefs);
          renderHub();
        }
      });
    });
    containerEl.querySelectorAll("[data-aux-action]").forEach((btn) => {
      btn.addEventListener("click", () => dispatchAction(btn.getAttribute("data-aux-action")));
    });
    containerEl.querySelectorAll("[data-aux-artifact-uri]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openFile(btn.getAttribute("data-aux-artifact-uri") || "", btn.getAttribute("data-aux-artifact-title") || "");
      });
    });
    containerEl.querySelectorAll("[data-aux-subagent-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sid = btn.getAttribute("data-aux-subagent-id") || "";
        const found = subagents.find((s) => s.id === sid);
        if (found) openSubagentDetail(found);
      });
    });
    containerEl.querySelectorAll("[data-aux-task-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tid = btn.getAttribute("data-aux-task-id") || "";
        const found = backgroundTasks.find((t) => t.id === tid);
        if (found) openTaskDetail(found);
      });
    });
    containerEl.querySelector('[data-aux-see-all="artifacts"]')?.addEventListener("click", openArtifactsSeeAll);
    containerEl.querySelector('[data-aux-see-all="subagents"]')?.addEventListener("click", openSubagentsSeeAll);
    containerEl.querySelector('[data-aux-see-all="tasks"]')?.addEventListener("click", openTasksSeeAll);

    if (searchQuery.trim()) updateSearchUi();
  };

  const refresh = async () => {
    if (destroyed || options.fetchLive === false) return;
    if (overviewAbort) { try { overviewAbort.abort(); } catch {} }
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    overviewAbort = ctrl;
    try {
      const data = await fetchOverviewData({ remoteBase, conversationId, fetchFn: fetcher, signal: ctrl?.signal || null });
      if (destroyed || !data) return;
      const parsed = extractOverviewLists(data);
      reviewStats = parsed.review;
      artifacts = parsed.artifacts;
      artifactsCount = parsed.artifactsCount;
      subagents = parsed.subagents;
      subagentsCount = parsed.subagentsCount;
      backgroundTasks = parsed.backgroundTasks;
      backgroundTasksCount = parsed.backgroundTasksCount;
      renderHub();
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }
  };

  const onDocClick = (ev) => {
    if (!customizeOpen) return;
    if (!ev.target?.closest?.('[data-hub-customize-menu="1"]') && !ev.target?.closest?.('[data-aux-more="1"]')) {
      customizeOpen = false;
      renderHub();
    }
  };
  if (typeof document !== "undefined") {
    document.addEventListener("click", onDocClick);
  }

  const destroy = () => {
    destroyed = true;
    if (subViewHandle) { subViewHandle.destroy(); subViewHandle = null; }
    if (fileSearchTimer) { clearTimeout(fileSearchTimer); fileSearchTimer = null; }
    if (fileSearchAbort) { try { fileSearchAbort.abort(); } catch {} fileSearchAbort = null; }
    if (overviewAbort) { try { overviewAbort.abort(); } catch {} overviewAbort = null; }
    if (typeof document !== "undefined") {
      document.removeEventListener("click", onDocClick);
    }
  };

  renderHub();
  if (options.fetchLive !== false && !artifacts.length && !subagents.length && !backgroundTasks.length) {
    refresh();
  }

  return {
    destroy,
    refresh,
    openSubagentsSeeAll,
    openSubagentDetail,
    openTasksSeeAll,
    openTaskDetail,
    openArtifactsSeeAll,
    setData: (data) => {
      if (!data || typeof data !== "object") return;
      const parsed = extractOverviewLists(data);
      reviewStats = parsed.review;
      artifacts = parsed.artifacts;
      artifactsCount = parsed.artifactsCount;
      subagents = parsed.subagents;
      subagentsCount = parsed.subagentsCount;
      backgroundTasks = parsed.backgroundTasks;
      backgroundTasksCount = parsed.backgroundTasksCount;
      renderHub();
    },
    setSearch: (q) => {
      searchQuery = String(q || "");
      const input = containerEl.querySelector('[data-aux-search="1"]');
      if (input) input.value = searchQuery;
      updateSearchUi();
      triggerFileSearch(searchQuery);
    }
  };
}

if (typeof window !== "undefined") {
  ensureSubagentsTasksStyle();
  const api = Object.freeze({
    OVERVIEW_HUB_SECTIONS,
    ensureSubagentsTasksStyle,
    normalizeSubagentStatus,
    normalizeTaskStatus,
    normalizeSubagentItem,
    normalizeTaskItem,
    normalizeArtifactItem,
    filterOverviewSearchItems,
    mountOverviewHub,
    mountSubagentsListView,
    mountSubagentDetailView,
    mountBackgroundTasksListView,
    mountBackgroundTaskDetailView
  });
  window.CSGSubagentsTasksView = api;
  window.CSGOverviewHub = api;
}
