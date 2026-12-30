/*
 * Verbatim Antigravity 2.43.1 SSR sidebar and SSH/account footer renderers
 * with compact binary ArrayBuffer/DataView state codec.
 *
 * Markup, data-testids, SVG paths, and Tailwind classes are ported verbatim from:
 * - parity/dom/live_rip/sidebar.html
 * - parity/dom/live_rip/ssh_footer.html
 * - parity/dom/live_rip/profile_dropdown.html
 */

const BINARY_MAGIC = 0x43534753; /* "CSGS" */
const BINARY_VERSION = 1;

const FLAG_AUTHENTICATED = 1 << 0;
const FLAG_TABSTRIP_VISIBLE = 1 << 1;
const FLAG_PROJECTS_EXPANDED = 1 << 2;
const FLAG_CONVERSATIONS_EXPANDED = 1 << 3;
const FLAG_PINNED_EXPANDED = 1 << 4;
const FLAG_ACCOUNT_MENU_OPEN = 1 << 5;
const FLAG_SSH_MENU_OPEN = 1 << 6;

const CONV_FLAG_PINNED = 1 << 0;
const CONV_FLAG_ARCHIVED = 1 << 1;
const CONV_FLAG_UNREAD = 1 << 2;
const CONV_FLAG_SELECTED = 1 << 3;
const CONV_STATUS_SHIFT = 4;
const CONV_STATUS_MASK = 0x07;

export const CONV_STATUS_IDLE = 0;
export const CONV_STATUS_LOADING = 1;
export const CONV_STATUS_TASK_RUNNING = 2;
export const CONV_STATUS_UNREAD = 3;

const SENTINEL_PROJECT_ID_RE =
  /^(?:outside-of-project|default-cli-project|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: false });

/* Verbatim SVG paths extracted from parity/dom/live_rip/{sidebar,ssh_footer,profile_dropdown}.html */
const SVG_PLUS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path>' +
  "</svg>";

const SVG_AUTOMATIONS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M510-492.15V-650q0-12.75-8.63-21.37T479.99-680t-21.37,8.62T450-650v167.08q0,7.06 2.62,13.69T460.85-457l137,137q8.31,8.31 20.88,8.5T640-320t8.69-21.08T640-362.15l-130-130ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-480Zm0,320q133,0 226.5-93.5T800-480T706.5-706.5T480-800T253.5-706.5T160-480t93.5,226.5T480-160Z"></path>' +
  "</svg>";

const SVG_PLUGINS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M166.15-530q-15.37,0-25.76-10.39T130-566.15V-793.85q0-15.37 10.39-25.76T166.15-830H393.85q15.37,0 25.76,10.39T430-793.85v227.69q0,15.37-10.39,25.76T393.85-530H166.15ZM190-770v180V-770ZM566.15-530q-15.37,0-25.76-10.39T530-566.15V-793.85q0-15.37 10.39-25.76T566.15-830H793.85q15.37,0 25.76,10.39T830-793.85v227.69q0,15.37-10.39,25.76T793.85-530H566.15ZM590-770v180V-770ZM166.15-130q-15.37,0-25.76-10.39T130-166.15V-393.85q0-15.37 10.39-25.76T166.15-430H393.85q15.37,0 25.76,10.39T430-393.85v227.69q0,15.37-10.39,25.76T393.85-130H166.15ZM190-370v180V-370ZM679.99-130q-12.76,0-21.37-8.62T650-160v-90H559q-12.38,0-20.69-8.63T530-280.01t8.62-21.37T560-310h90v-91q0-12.38 8.63-20.69T680.01-430t21.37,8.62T710-400v90h91q12.38,0 20.69,8.63T830-279.99t-8.62,21.37T800-250H710v91q0,12.38-8.63,20.69T679.99-130ZM590-770v180H770V-770H590Zm-400,0v180H370V-770H190Zm0,400v180H370V-370H190Z"></path>' +
  "</svg>";

const SVG_SECTION_CHEVRON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 transition-[opacity,transform] duration-150 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100">' +
  '<path d="M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"></path>' +
  "</svg>";

const SVG_SECTION_CHEVRON_COLLAPSED =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 transition-[opacity,transform] duration-150 -rotate-90 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100">' +
  '<path d="M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"></path>' +
  "</svg>";

const SVG_MORE_VERT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M480-189.23q-24.75,0-42.37-17.62T420-249.23t17.62-42.37T480-309.23t42.37,17.62T540-249.23t-17.62,42.37T480-189.23ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm0-230.77q-24.75,0-42.37-17.62T420-710.77t17.62-42.37T480-770.77t42.37,17.62T540-710.77t-17.62,42.37T480-650.77Z"></path>' +
  "</svg>";

const SVG_CUSTOMIZE_SIDEBAR =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M458.62-138.63Q450-147.25 450-160V-320q0-12.75 8.63-21.37T480.01-350t21.37,8.62T510-320v50H800q12.75,0 21.37,8.63T830-239.99t-8.62,21.37T800-210H510v50q0,12.75-8.63,21.37T479.99-130t-21.37-8.62ZM160-210q-12.75,0-21.37-8.63T130-240.01t8.62-21.37T160-270H320q12.75,0 21.37,8.63T350-239.99t-8.62,21.37T320-210H160ZM298.62-378.63Q290-387.25 290-400v-50H160q-12.75,0-21.37-8.63T130-480.01t8.62-21.37T160-510H290v-50q0-12.75 8.63-21.37T320.01-590t21.37,8.62T350-560v160q0,12.75-8.63,21.37T319.99-370t-21.37-8.62ZM480-450q-12.75,0-21.37-8.63T450-480.01t8.62-21.37T480-510H800q12.75,0 21.37,8.63T830-479.99t-8.62,21.37T800-450H480ZM618.62-618.63Q610-627.25 610-640V-800q0-12.75 8.63-21.37T640.01-830t21.37,8.62T670-800v50H800q12.75,0 21.37,8.63T830-719.99t-8.62,21.37T800-690H670v50q0,12.75-8.63,21.37T639.99-610t-21.37-8.62ZM160-690q-12.75,0-21.37-8.63T130-720.01t8.62-21.37T160-750H480q12.75,0 21.37,8.63T510-719.99t-8.62,21.37T480-690H160Z"></path>' +
  "</svg>";

const SVG_ARCHIVE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z"></path>' +
  "</svg>";

const SVG_CREATE_FOLDER =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
  '<path d="M4 18V6V10.3672V10V18ZM4.30775 19.5C3.80258 19.5 3.375 19.325 3.025 18.975C2.675 18.625 2.5 18.1974 2.5 17.6922V6.30775C2.5 5.80258 2.675 5.375 3.025 5.025C3.375 4.675 3.80258 4.5 4.30775 4.5H9.05C9.291 4.5 9.52275 4.54683 9.74525 4.6405C9.96758 4.734 10.1608 4.86283 10.325 5.027L11.798 6.5H19.6923C20.1974 6.5 20.625 6.675 20.975 7.025C21.325 7.375 21.5 7.80258 21.5 8.30775V10.3172C21.5 10.5301 21.4282 10.7083 21.2845 10.852C21.141 10.9955 20.9628 11.0672 20.75 11.0672C20.5372 11.0672 20.359 10.9955 20.2155 10.852C20.0718 10.7083 20 10.5301 20 10.3172V8.30775C20 8.21792 19.9712 8.14417 19.9135 8.0865C19.8558 8.02883 19.7821 8 19.6923 8H11.1845L9.1845 6H4.30775C4.21792 6 4.14417 6.02883 4.0865 6.0865C4.02883 6.14417 4 6.21792 4 6.30775V17.6922C4 17.7821 4.02883 17.8558 4.0865 17.9135C4.14417 17.9712 4.21792 18 4.30775 18H11.3942C11.6071 18 11.7853 18.0718 11.9288 18.2155C12.0724 18.359 12.1442 18.5372 12.1442 18.75C12.1442 18.9628 12.0724 19.141 11.9288 19.2845C11.7853 19.4282 11.6071 19.5 11.3942 19.5H4.30775Z" fill="currentColor"></path>' +
  '<path d="M17.5 20V17.75H15.25C15.0372 17.75 14.859 17.6782 14.7155 17.5345C14.5718 17.391 14.5 17.2128 14.5 17C14.5 16.7872 14.5718 16.609 14.7155 16.4655C14.859 16.3218 15.0372 16.25 15.25 16.25H17.5V14C17.5 13.7872 17.5718 13.609 17.7155 13.4655C17.859 13.3218 18.0372 13.25 18.25 13.25C18.4628 13.25 18.641 13.3218 18.7845 13.4655C18.9282 13.609 19 13.7872 19 14V16.25H21.25C21.4628 16.25 21.641 16.3218 21.7845 16.4655C21.9282 16.609 22 16.7872 22 17C22 17.2128 21.9282 17.391 21.7845 17.5345C21.641 17.6782 21.4628 17.75 21.25 17.75H19V20C19 20.2128 18.9282 20.391 18.7845 20.5345C18.641 20.6782 18.4628 20.75 18.25 20.75C18.0372 20.75 17.859 20.6782 17.7155 20.5345C17.5718 20.391 17.5 20.2128 17.5 20Z" fill="currentColor"></path>' +
  "</svg>";

const SVG_FOLDER_CLOSED =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" data-folder-icon="closed" class="shrink-0 opacity-75">' +
  '<path d="M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H391.92l80,80H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46v80q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"></path>' +
  "</svg>";

const SVG_FOLDER_OPEN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" data-folder-icon="open" class="shrink-0 opacity-75">' +
  '<path d="M170-180q-29.15,0-49.58-20.42T100-250V-707.69q0-29.15 21.58-50.73T172.31-780H391.92l80,80H787.69q26.85,0 46.31,17.35T856.54-640H447.38l-80-80H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,4.23 2.12,6.92t5.58,4.62L261-552.31H927.31L830.46-229.69q-6.85,22.54-25.65,36.11T763.08-180H170Zm60.54-60H770.77l75.46-252.31H306L230.54-240Zm0,0L306-492.31L230.54-240ZM160-640v-67.69q0-5.39 0-8.85t0-3.46v80Z"></path>' +
  "</svg>";

const SVG_TASK_RUNNING =
  '<svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" class="shrink-0 opacity-70" data-testid="status-task-running">' +
  '<path d="M3.7 5.2L6.7 8L3.7 10.8"></path>' +
  '<path data-agent-state-caret="" d="M8.3 10.8H12.3" style="animation: 2.8s ease-in-out 0s infinite normal none running agentStateCaret;"></path>' +
  "</svg>";

const HTML_LOADING_SPINNER =
  '<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-70" data-testid="status-loading-spinner" style="width: 16px; height: 16px; grid-template-columns: repeat(2, 4px); gap: 2px;">' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out 0s infinite normal none running agentStateDot;"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -1.05s infinite normal none running agentStateDot;"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.35s infinite normal none running agentStateDot;"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.7s infinite normal none running agentStateDot;"></span>' +
  "</span>";

const HTML_UNREAD_DOT =
  '<span aria-hidden="true" data-testid="status-unread-dot" class="inline-block h-2 w-2 rounded-full bg-primary shrink-0"></span>';

const SVG_SSH_TERMINAL =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-480H160v480Zm120-80 160-160-160-160-56 56 104 104-104 104 56 56Zm200 0h200v-80H480v80Z"></path>' +
  "</svg>";

const SVG_SETTINGS_GEAR =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M435.69-100q-20.46,0-35.35-13.58T382.23-147l-9.77-74.85q-16.08-5.38-32.96-15.08t-30.19-20.77L240-228.23q-18.85,8.31-37.88,1.62t-29.58-24.31l-45.08-78.15q-10.54-17.61-6.08-37.27t20.46-32.42l59.92-45q-1.38-8.92-1.96-17.92t-0.58-17.92q0-8.54 0.58-17.35t1.96-19.27l-59.92-45q-16-12.77-20.27-32.61t6.27-37.46l44.69-77q10.54-17.23 29.58-24.11T240-731l68.92,29.08q14.46-11.46 30.89-20.96t32.27-15.27L382.23-813q3.23-19.85 18.11-33.42T435.69-860h88.61q20.46,0 35.35,13.58T577.77-813l9.77,75.23q18,6.54 32.58,15.27t29.42,20.58L720.39-731q18.85-8.31 37.88-1.42t29.58,24.11l44.69,77.38q10.54,17.61 6.08,37.27t-20.46,32.42l-61.46,46.15q2.15,9.69 2.35,18.12T759.23-480q0,8.15-0.38,16.58t-2.77,19.27l60.31,45.39q16,12.77 20.65,32.42t-5.88,37.27l-45.31,77.77Q775.31-233.69 756.08-227T718-228.62l-68.46-29.46q-14.85,11.85-30.31,20.96t-31.69,14.88L577.77-147q-3.23,19.85-18.11,33.42T524.31-100H435.69ZM440-160h78.62L533-267.15q30.62-8 55.96-22.73t48.88-37.88L737.23-286l39.38-68l-86.77-65.38q5-15.54 6.81-30.46T698.46-480q0-15.62-1.81-30.15t-6.81-29.69L777.38-606L738-674L637.46-631.62q-20.08-21.46-48.12-37.92t-56.73-23.31L520-800H440.62L427.38-693.23q-30.62,7.23-56.54,22.15t-49.46,38.46L222-674l-39.38,68L269-541.62q-5,14.23-7,29.62t-2,32.38Q260-464 262-449t6.62,29.62l-86,65.38L222-286l99-42q22.77,23.38 48.69,38.31T427-266.77L440-160Zm40.46-200q49.92,0 84.96-35.04T600.46-480t-35.04-84.96T480.46-600q-50.54,0-85.27,35.04T360.46-480t34.73,84.96T480.46-360ZM480-480Z"></path>' +
  "</svg>";

const SVG_PROFILE_CHEVRON =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<polyline points="6 9 12 15 18 9"></polyline>' +
  "</svg>";

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeHref(rawUrl) {
  const u = String(rawUrl ?? "").trim();
  if (!u) return "";
  if (u.startsWith("/") && !u.startsWith("//")) return escapeHtml(u);
  if (/^https?:\/\//i.test(u)) return escapeHtml(u);
  return "";
}

function normalizeStatusCode(conv) {
  if (!conv || typeof conv !== "object") return CONV_STATUS_IDLE;
  if (typeof conv.statusCode === "number" && conv.statusCode >= 0 && conv.statusCode <= 3) {
    return conv.statusCode | 0;
  }
  const s = String(conv.status || "").trim().toLowerCase();
  if (s === "running" || s === "loading" || s === "streaming") return CONV_STATUS_LOADING;
  if (s === "task-running" || s === "task_running") return CONV_STATUS_TASK_RUNNING;
  if (conv.unread === true || s === "unread") return CONV_STATUS_UNREAD;
  return CONV_STATUS_IDLE;
}

function normalizeConv(c, activeConvId) {
  const id = String(c?.id || c?.conversation_id || "").trim();
  const title = String(c?.title || id || "Conversation");
  const projectId = String(c?.projectId ?? c?.project_id ?? c?.project ?? "").trim();
  const age = String(c?.age || "").trim();
  const pinned = c?.pinned === true;
  const archived = c?.archived === true;
  const unread = c?.unread === true;
  const selected =
    c?.selected === true ||
    Boolean(activeConvId && id && id.toLowerCase() === activeConvId.toLowerCase());
  const statusCode = normalizeStatusCode(c);
  return { id, title, projectId, age, pinned, archived, unread, selected, statusCode };
}

function normalizeState(input) {
  if (input instanceof ArrayBuffer || ArrayBuffer.isView(input)) {
    return decodeSidebarStateBinary(input);
  }
  const src = input && typeof input === "object" ? input : {};
  const authenticated = src.authenticated === true;
  const tabstripVisible = src.tabstripVisible !== false;
  const projectsSectionExpanded = src.projectsSectionExpanded !== false;
  const conversationsSectionExpanded = src.conversationsSectionExpanded !== false;
  const pinnedSectionExpanded = src.pinnedSectionExpanded !== false;
  const accountMenuOpen = src.accountMenuOpen === true;
  const sshMenuOpen = src.sshMenuOpen === true;

  if (!authenticated) {
    return {
      authenticated: false,
      tabstripVisible,
      projectsSectionExpanded,
      conversationsSectionExpanded,
      pinnedSectionExpanded,
      accountMenuOpen: false,
      sshMenuOpen: false,
      activeConversationId: "",
      sshHost: "",
      account: { name: "", tier: "", avatarUrl: "" },
      projects: [],
      pinned: [],
      conversations: [],
    };
  }

  const activeConversationId = String(
    src.activeConversationId ?? src.active_conversation_id ?? ""
  ).trim();
  const sshHost = String(src.sshHost ?? src.ssh_host ?? "").trim();
  const acct = src.account && typeof src.account === "object" ? src.account : {};
  const account = {
    name: String(acct.name ?? acct.display_name ?? "").trim(),
    tier: String(acct.tier ?? acct.plan ?? "").trim(),
    avatarUrl: String(acct.avatarUrl ?? acct.avatar_url ?? acct.avatar ?? "").trim(),
  };

  const projects = Array.isArray(src.projects)
    ? src.projects
        .filter((p) => p && (p.name || p.id))
        .map((p) => ({
          id: String(p.id || p.name || "").trim(),
          name: String(p.name || p.id || "").trim(),
          expanded: p.expanded === true,
        }))
    : [];

  const pinned = Array.isArray(src.pinned)
    ? src.pinned
        .filter((c) => c && (c.id || c.conversation_id))
        .map((c) => {
          const n = normalizeConv(c, activeConversationId);
          n.pinned = true;
          return n;
        })
    : [];

  const conversations = Array.isArray(src.conversations)
    ? src.conversations
        .filter((c) => c && (c.id || c.conversation_id))
        .map((c) => normalizeConv(c, activeConversationId))
    : [];

  return {
    authenticated: true,
    tabstripVisible,
    projectsSectionExpanded,
    conversationsSectionExpanded,
    pinnedSectionExpanded,
    accountMenuOpen,
    sshMenuOpen,
    activeConversationId,
    sshHost,
    account,
    projects,
    pinned,
    conversations,
  };
}

function isUngroupedConversation(c) {
  if (!c || c.pinned === true || c.archived === true) return false;
  const pid = String(c.projectId || "").trim();
  return !pid || SENTINEL_PROJECT_ID_RE.test(pid);
}

/*
 * Compact binary ArrayBuffer/DataView encoder (zero JSON.parse/stringify).
 * Unauthenticated states emit only the 8-byte header so no private fields
 * can ever cross the wire.
 */
export function encodeSidebarStateBinary(input) {
  const s = normalizeState(input);
  let flags = 0;
  if (s.authenticated) flags |= FLAG_AUTHENTICATED;
  if (s.tabstripVisible) flags |= FLAG_TABSTRIP_VISIBLE;
  if (s.projectsSectionExpanded) flags |= FLAG_PROJECTS_EXPANDED;
  if (s.conversationsSectionExpanded) flags |= FLAG_CONVERSATIONS_EXPANDED;
  if (s.pinnedSectionExpanded) flags |= FLAG_PINNED_EXPANDED;
  if (s.accountMenuOpen) flags |= FLAG_ACCOUNT_MENU_OPEN;
  if (s.sshMenuOpen) flags |= FLAG_SSH_MENU_OPEN;

  if (!s.authenticated) {
    const buf = new ArrayBuffer(8);
    const dv = new DataView(buf);
    dv.setUint32(0, BINARY_MAGIC, false);
    dv.setUint8(4, BINARY_VERSION);
    dv.setUint8(5, flags);
    dv.setUint16(6, 0, false);
    return buf;
  }

  const encodedStrings = [];
  let totalBytes = 8;

  const queueStr = (val) => {
    const bytes = TEXT_ENCODER.encode(String(val ?? ""));
    const len = Math.min(bytes.length, 0xffff);
    const slice = bytes.length === len ? bytes : bytes.subarray(0, len);
    encodedStrings.push(slice);
    totalBytes += 2 + len;
    return slice;
  };

  const queueConv = (c) => {
    totalBytes += 1;
    queueStr(c.id);
    queueStr(c.title);
    queueStr(c.projectId);
    queueStr(c.age);
  };

  queueStr(s.activeConversationId);
  queueStr(s.sshHost);
  queueStr(s.account.name);
  queueStr(s.account.tier);
  queueStr(s.account.avatarUrl);

  const projCount = Math.min(s.projects.length, 0xffff);
  totalBytes += 2;
  for (let i = 0; i < projCount; i++) {
    totalBytes += 1;
    queueStr(s.projects[i].id);
    queueStr(s.projects[i].name);
  }

  const pinnedCount = Math.min(s.pinned.length, 0xffff);
  totalBytes += 2;
  for (let i = 0; i < pinnedCount; i++) {
    queueConv(s.pinned[i]);
  }

  const convCount = Math.min(s.conversations.length, 0xffff);
  totalBytes += 2;
  for (let i = 0; i < convCount; i++) {
    queueConv(s.conversations[i]);
  }

  const buf = new ArrayBuffer(totalBytes);
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);

  dv.setUint32(0, BINARY_MAGIC, false);
  dv.setUint8(4, BINARY_VERSION);
  dv.setUint8(5, flags);
  dv.setUint16(6, 0, false);

  let off = 8;
  let strIdx = 0;

  const writeStr = () => {
    const bytes = encodedStrings[strIdx++];
    dv.setUint16(off, bytes.length, false);
    off += 2;
    u8.set(bytes, off);
    off += bytes.length;
  };

  const writeConv = (c) => {
    let cf = 0;
    if (c.pinned) cf |= CONV_FLAG_PINNED;
    if (c.archived) cf |= CONV_FLAG_ARCHIVED;
    if (c.unread) cf |= CONV_FLAG_UNREAD;
    if (c.selected) cf |= CONV_FLAG_SELECTED;
    cf |= (c.statusCode & CONV_STATUS_MASK) << CONV_STATUS_SHIFT;
    dv.setUint8(off, cf);
    off += 1;
    writeStr();
    writeStr();
    writeStr();
    writeStr();
  };

  writeStr(); /* activeConversationId */
  writeStr(); /* sshHost */
  writeStr(); /* account.name */
  writeStr(); /* account.tier */
  writeStr(); /* account.avatarUrl */

  dv.setUint16(off, projCount, false);
  off += 2;
  for (let i = 0; i < projCount; i++) {
    dv.setUint8(off, s.projects[i].expanded ? 1 : 0);
    off += 1;
    writeStr();
    writeStr();
  }

  dv.setUint16(off, pinnedCount, false);
  off += 2;
  for (let i = 0; i < pinnedCount; i++) {
    writeConv(s.pinned[i]);
  }

  dv.setUint16(off, convCount, false);
  off += 2;
  for (let i = 0; i < convCount; i++) {
    writeConv(s.conversations[i]);
  }

  return buf;
}

export function decodeSidebarStateBinary(input) {
  let u8;
  let dv;
  if (input instanceof ArrayBuffer) {
    u8 = new Uint8Array(input);
    dv = new DataView(input);
  } else if (ArrayBuffer.isView(input)) {
    u8 = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    dv = new DataView(input.buffer, input.byteOffset, input.byteLength);
  } else {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }

  if (dv.byteLength < 8) {
    throw new RangeError("Truncated sidebar state header");
  }
  const magic = dv.getUint32(0, false);
  if (magic !== BINARY_MAGIC) {
    throw new RangeError("Invalid sidebar state magic");
  }
  const version = dv.getUint8(4);
  if (version !== BINARY_VERSION) {
    throw new RangeError("Unsupported sidebar state version");
  }
  const flags = dv.getUint8(5);
  const authenticated = (flags & FLAG_AUTHENTICATED) !== 0;
  const tabstripVisible = (flags & FLAG_TABSTRIP_VISIBLE) !== 0;
  const projectsSectionExpanded = (flags & FLAG_PROJECTS_EXPANDED) !== 0;
  const conversationsSectionExpanded = (flags & FLAG_CONVERSATIONS_EXPANDED) !== 0;
  const pinnedSectionExpanded = (flags & FLAG_PINNED_EXPANDED) !== 0;
  const accountMenuOpen = (flags & FLAG_ACCOUNT_MENU_OPEN) !== 0;
  const sshMenuOpen = (flags & FLAG_SSH_MENU_OPEN) !== 0;

  if (!authenticated) {
    return {
      authenticated: false,
      tabstripVisible,
      projectsSectionExpanded,
      conversationsSectionExpanded,
      pinnedSectionExpanded,
      accountMenuOpen: false,
      sshMenuOpen: false,
      activeConversationId: "",
      sshHost: "",
      account: { name: "", tier: "", avatarUrl: "" },
      projects: [],
      pinned: [],
      conversations: [],
    };
  }

  let off = 8;
  const ensure = (n) => {
    if (off + n > dv.byteLength) {
      throw new RangeError("Truncated sidebar state payload");
    }
  };
  const readStr = () => {
    ensure(2);
    const len = dv.getUint16(off, false);
    off += 2;
    ensure(len);
    const str = TEXT_DECODER.decode(u8.subarray(off, off + len));
    off += len;
    return str;
  };
  const readConv = () => {
    ensure(1);
    const cf = dv.getUint8(off);
    off += 1;
    const id = readStr();
    const title = readStr();
    const projectId = readStr();
    const age = readStr();
    return {
      id,
      title,
      projectId,
      age,
      pinned: (cf & CONV_FLAG_PINNED) !== 0,
      archived: (cf & CONV_FLAG_ARCHIVED) !== 0,
      unread: (cf & CONV_FLAG_UNREAD) !== 0,
      selected: (cf & CONV_FLAG_SELECTED) !== 0,
      statusCode: (cf >> CONV_STATUS_SHIFT) & CONV_STATUS_MASK,
    };
  };

  const activeConversationId = readStr();
  const sshHost = readStr();
  const acctName = readStr();
  const acctTier = readStr();
  const acctAvatarUrl = readStr();

  ensure(2);
  const projCount = dv.getUint16(off, false);
  off += 2;
  const projects = new Array(projCount);
  for (let i = 0; i < projCount; i++) {
    ensure(1);
    const pf = dv.getUint8(off);
    off += 1;
    const id = readStr();
    const name = readStr();
    projects[i] = { id, name, expanded: (pf & 1) !== 0 };
  }

  ensure(2);
  const pinnedCount = dv.getUint16(off, false);
  off += 2;
  const pinned = new Array(pinnedCount);
  for (let i = 0; i < pinnedCount; i++) {
    pinned[i] = readConv();
  }

  ensure(2);
  const convCount = dv.getUint16(off, false);
  off += 2;
  const conversations = new Array(convCount);
  for (let i = 0; i < convCount; i++) {
    conversations[i] = readConv();
  }

  return {
    authenticated: true,
    tabstripVisible,
    projectsSectionExpanded,
    conversationsSectionExpanded,
    pinnedSectionExpanded,
    accountMenuOpen,
    sshMenuOpen,
    activeConversationId,
    sshHost,
    account: { name: acctName, tier: acctTier, avatarUrl: acctAvatarUrl },
    projects,
    pinned,
    conversations,
  };
}

function renderRowStatusHtml(conv) {
  if (conv.statusCode === CONV_STATUS_LOADING) return HTML_LOADING_SPINNER;
  if (conv.statusCode === CONV_STATUS_TASK_RUNNING) return SVG_TASK_RUNNING;
  if (conv.statusCode === CONV_STATUS_UNREAD || conv.unread) return HTML_UNREAD_DOT;
  if (conv.age) {
    return (
      '<span data-screenshot-volatile="true" class="text-sm text-foreground opacity-60 min-w-4 shrink-0 text-right tabular-nums">' +
      escapeHtml(conv.age) +
      "</span>"
    );
  }
  return "";
}

function renderConversationRowHtml(conv, sectionId) {
  const safeId = escapeHtml(conv.id);
  const safeTitle = escapeHtml(conv.title);
  const safeHref = "/c/" + encodeURIComponent(conv.id);
  const selectedCls = conv.selected ? " bg-sidebar-muted" : "";
  const statusHtml = renderRowStatusHtml(conv);

  return (
    `<div data-sidebar-section-id="${escapeHtml(sectionId)}" data-sidebar-row-id="${safeId}" class="pb-[1px]">` +
    `<div data-testid="conversation-row-sidebar" data-cascade-id="${safeId}" data-pinned="${conv.pinned ? "true" : "false"}" data-subtext="" data-selected="${conv.selected ? "true" : "false"}" data-ssr="1" ` +
    `class="relative w-full select-none [-webkit-touch-callout:none] cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group rounded-[7px] px-2 py-1.5 items-center hover:bg-sidebar-muted hover:![--row-bg:var(--sidebar-muted)]${selectedCls}" style="--row-bg: var(--sidebar);">` +
    `<a href="${escapeHtml(safeHref)}" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 no-underline focus-visible:![--tw-ring-inset:inset] rounded-lg" aria-label="${safeTitle}" draggable="false"></a>` +
    '<div class="relative flex gap-2 grow min-w-0 items-center pointer-events-none">' +
    '<div class="flex flex-col items-start min-w-0 transition-opacity w-full text-secondary-foreground group-hover:text-foreground">' +
    `<div class="flex items-center gap-1.5 min-w-0 w-full"><span class="truncate inline-block text-left w-full">${safeTitle}</span></div>` +
    "</div></div>" +
    '<div class="relative flex items-center shrink-0 ml-2 pointer-events-none">' +
    '<div class="relative flex items-center min-h-[1lh]">' +
    '<div class="agy-row-actions flex items-center justify-end gap-0.5 z-10 absolute top-0 bottom-0 -right-1 pl-6 [&amp;&gt;*]:pointer-events-auto can-hover:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 group-has-[:focus-visible]:opacity-100 has-[:focus-visible]:opacity-100" style="background: linear-gradient(to right, transparent 0%, var(--row-bg) 25%);">' +
    `<button type="button" class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md" aria-label="Archive conversation" data-testid="conversation-archive-button">${SVG_ARCHIVE}</button>` +
    `<button type="button" class="agy-button agy-button-icon inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-6 w-6 shrink-0 flex items-center justify-center rounded-md" aria-label="More options" data-testid="conversation-kebab" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false">${SVG_MORE_VERT}</button>` +
    "</div>" +
    `<div class="agy-row-status items-center gap-1.5 flex group-hover:opacity-0 group-has-[:focus-visible]:opacity-0 has-[:focus-visible]:opacity-0">${statusHtml}</div>` +
    "</div></div></div></div>"
  );
}

export function renderSidebarNavHtml() {
  return (
    '<div class="px-2">' +
    '<div id="sidebar-navigation-items" class="flex flex-col gap-1" data-testid="sidebar-navigation-items">' +
    '<a id="new-conversation-button" href="/?new=1" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden agy-sidebar-raised bg-background text-foreground shadow-sm ring-1 ring-inset ring-border hover:bg-card" data-testid="new-conversation-button">' +
    `<span class="shrink-0 flex items-center"><span class="flex shrink-0 [&amp;_svg]:size-4">${SVG_PLUS}</span></span>` +
    '<span class="truncate">New Conversation</span>' +
    '<kbd id="new-conversation-shortcut" aria-hidden="true" class="agy-sidebar-shortcut-hint agy-shortcut-keycap font-sans ml-auto -mr-0.5 shrink-0 items-center justify-center hidden group-hover/sidebar-button:inline-flex group-focus-visible/sidebar-button:inline-flex" data-testid="new-conversation-shortcut">Ctrl+Shift+O</kbd>' +
    "</a>" +
    '<button id="automations-button" type="button" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted" data-testid="automations-button">' +
    `<span class="shrink-0 flex items-center"><span class="flex shrink-0 [&amp;_svg]:size-4">${SVG_AUTOMATIONS}</span></span>` +
    '<span class="truncate">Automations</span>' +
    "</button>" +
    '<div class="group relative flex w-full items-center">' +
    '<a id="plugins-button" href="/customizations" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted" data-testid="plugins-button">' +
    `<span class="shrink-0 flex items-center"><span class="flex shrink-0 [&amp;_svg]:size-4">${SVG_PLUGINS}</span></span>` +
    '<span class="truncate">Plugins</span>' +
    "</a></div>" +
    "</div></div>"
  );
}

export function renderPinnedSectionHtml(state) {
  const s = normalizeState(state);
  if (!s.authenticated || s.tabstripVisible) return "";
  const expanded = s.pinnedSectionExpanded;
  const chevron = expanded ? SVG_SECTION_CHEVRON : SVG_SECTION_CHEVRON_COLLAPSED;
  const rowsHtml = expanded
    ? s.pinned.map((c) => renderConversationRowHtml(c, "pinned")).join("")
    : "";

  return (
    '<div data-sidebar-section-drop-id="pinned" class="bg-sidebar">' +
    `<div data-testid="section-header" data-section-id="pinned" data-title="Pinned" data-collapsed="${expanded ? "false" : "true"}">` +
    '<div data-testid="pinned-section-header" class="group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar">' +
    '<div class="flex min-w-0 flex-1 items-center gap-1.5">' +
    '<h2 class="text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium">' +
    `<button type="button" aria-expanded="${expanded ? "true" : "false"}" data-sidebar-section-toggle="pinned" class="flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5">` +
    `<span class="truncate">Pinned</span>${chevron}</button></h2></div>` +
    '<div class="flex items-center justify-end shrink-0 gap-1 -my-1">' +
    '<span class="flex items-center gap-1 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100">' +
    `<button type="button" class="agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary" aria-label="Pinned Actions" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false">${SVG_MORE_VERT}</button>` +
    "</span>" +
    `<button type="button" class="agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary" aria-label="Customize Sidebar" data-testid="customize-sidebar-button" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false">${SVG_CUSTOMIZE_SIDEBAR}</button>` +
    "</div></div></div>" +
    `<div id="csg-pinned-list" data-state-driven="1" class="relative z-[1] flex flex-col gap-0.5 mb-3">${rowsHtml}</div>` +
    "</div>"
  );
}

export function renderProjectsSectionHtml(state) {
  const s = normalizeState(state);
  const expanded = s.projectsSectionExpanded;
  const chevron = expanded ? SVG_SECTION_CHEVRON : SVG_SECTION_CHEVRON_COLLAPSED;

  let rowsHtml = "";
  if (s.authenticated && expanded && s.projects.length > 0) {
    rowsHtml = s.projects
      .map((proj) => {
        const safeId = escapeHtml(proj.id);
        const safeName = escapeHtml(proj.name);
        const folderSvg = proj.expanded ? SVG_FOLDER_OPEN : SVG_FOLDER_CLOSED;
        const projKeyLow = proj.id.toLowerCase();
        const projNameLow = proj.name.toLowerCase();
        const childConvs = proj.expanded
          ? s.conversations.filter((c) => {
              if (c.archived || c.pinned) return false;
              const cid = c.projectId.toLowerCase();
              return cid && (cid === projKeyLow || cid === projNameLow);
            })
          : [];
        const childrenHtml = proj.expanded
          ? `<div data-testid="project-children" data-project-id="${safeId}" class="pl-4 flex flex-col gap-0.5">` +
            childConvs.map((c) => renderConversationRowHtml(c, "project:" + proj.id)).join("") +
            "</div>"
          : "";

        return (
          `<div class="pb-[1px]" data-project-row="true" data-project-id="${safeId}">` +
          `<div data-testid="project-row-sidebar" data-project-id="${safeId}" data-project-name="${safeName}" data-expanded="${proj.expanded ? "true" : "false"}" data-ssr="1" ` +
          'class="relative w-full select-none [-webkit-touch-callout:none] cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group rounded-[7px] px-2 py-1.5 items-center hover:bg-sidebar-muted hover:![--row-bg:var(--sidebar-muted)]" style="--row-bg: var(--sidebar);">' +
          `<button type="button" aria-expanded="${proj.expanded ? "true" : "false"}" aria-label="${safeName}" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 no-underline focus-visible:![--tw-ring-inset:inset] rounded-lg"></button>` +
          '<div class="relative flex gap-2 grow min-w-0 items-center pointer-events-none text-secondary-foreground group-hover:text-foreground">' +
          `${folderSvg}<span class="truncate inline-block text-left w-full">${safeName}</span>` +
          "</div></div>" +
          childrenHtml +
          "</div>"
        );
      })
      .join("");
  }

  return (
    `<div data-testid="section-header" data-section-id="projects" data-title="Projects" data-collapsed="${expanded ? "false" : "true"}">` +
    '<div class="group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar">' +
    '<div class="flex min-w-0 flex-1 items-center gap-1.5">' +
    '<h2 id="projects-section-header" class="text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium">' +
    `<button type="button" aria-expanded="${expanded ? "true" : "false"}" data-sidebar-section-toggle="projects" class="flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5">` +
    `<span class="truncate">Projects</span>${chevron}</button></h2></div>` +
    '<div class="flex items-center justify-end shrink-0 gap-1 -my-1">' +
    '<span data-testid="section-hover-reveal" data-section-active="false" class="flex items-center gap-1 transition-opacity duration-100 opacity-0 group-hover/section-header:opacity-100 group-focus-within/section-header:opacity-100">' +
    `<button type="button" class="agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex items-center justify-center rounded-md hover:bg-sidebar-secondary" aria-label="Create New Project" data-testid="sidebar-add-project-button">${SVG_CREATE_FOLDER}</button>` +
    "</span></div></div></div>" +
    `<div id="csg-projects-list" data-state-driven="1" class="relative z-[1] flex flex-col gap-0.5 mt-1.5 mb-3">${rowsHtml}</div>`
  );
}

export function renderConversationsSectionHtml(state) {
  const s = normalizeState(state);
  const expanded = s.conversationsSectionExpanded;
  const chevron = expanded ? SVG_SECTION_CHEVRON : SVG_SECTION_CHEVRON_COLLAPSED;

  let rowsHtml = "";
  if (s.authenticated && expanded && s.conversations.length > 0) {
    rowsHtml = s.conversations
      .filter(isUngroupedConversation)
      .map((c) => renderConversationRowHtml(c, "conversations"))
      .join("");
  }

  return (
    `<div data-testid="section-header" data-section-id="conversations" data-title="Conversations" data-collapsed="${expanded ? "false" : "true"}">` +
    '<div class="group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar">' +
    '<div class="flex min-w-0 flex-1 items-center gap-1.5">' +
    '<h2 id="conversations-section-header" class="text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium">' +
    `<button type="button" aria-expanded="${expanded ? "true" : "false"}" data-sidebar-section-toggle="conversations" class="flex min-w-0 items-center border-none bg-transparent p-0 text-left cursor-pointer font-inherit text-inherit rounded focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring gap-1.5">` +
    `<span class="truncate">Conversations</span>${chevron}</button></h2></div>` +
    "</div></div>" +
    `<div id="csg-conversations-list" data-state-driven="1" class="relative z-[1] flex flex-col gap-0.5">${rowsHtml}</div>`
  );
}

export function renderSshFooterHtml(state) {
  const s = normalizeState(state);
  if (!s.authenticated) {
    /* Zero-leak unauthenticated footer: omit SSH host and account identity completely. */
    return (
      '<div id="sidebar-footer" data-testid="sidebar-footer" data-authenticated="false" hidden style="display: none;" class="flex flex-col gap-px pt-2 px-2"></div>'
    );
  }

  const safeHost = escapeHtml(s.sshHost);
  const sshBtnHtml = safeHost
    ? `<button id="csg-ssh-footer-btn" type="button" data-testid="sidebar-ssh-host-button" aria-label="Remote host switcher: SSH: ${safeHost}" aria-haspopup="menu" aria-expanded="${s.sshMenuOpen ? "true" : "false"}" class="agy-button agy-button-custom inline-flex items-center transition-colors select-none outline-none cursor-pointer group/sidebar-button rounded-lg w-full justify-start min-w-0 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted" style="min-height: 36px; height: 36px; padding: 6px 10px; gap: 8px; border: 0; border-radius: 8px;">` +
      `<span class="shrink-0 inline-flex items-center justify-center w-6 h-6 text-foreground/85" aria-hidden="true">${SVG_SSH_TERMINAL}</span>` +
      `<span data-ssh-label="1" class="min-w-0 flex-1 truncate text-left text-[13px] font-normal leading-[1.25] text-foreground" style="font-size: 13px; font-weight: 400; line-height: 1.25;">SSH: ${safeHost}</span>` +
      `<span class="agy-sidebar-profile-chevron shrink-0 ml-auto inline-flex items-center justify-center text-muted-foreground" style="width: 12px; height: 12px; margin-left: 4px; opacity: 0.85;" aria-hidden="true">${SVG_PROFILE_CHEVRON}</span>` +
      "</button>"
    : "";

  const settingsBtnHtml =
    '<button id="settings-button" type="button" data-testid="settings-button" data-agy-hidden-native-settings="1" aria-label="Settings" hidden style="display: none;" ' +
    'class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer disabled:opacity-50 group/sidebar-button @container/sidebar-button select-none font-normal rounded-lg py-1.5 flex-grow w-full justify-start min-w-0 gap-2 px-2.5 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted">' +
    `<span class="shrink-0 flex items-center" aria-hidden="true"><span class="flex shrink-0 [&amp;_svg]:size-4">${SVG_SETTINGS_GEAR}</span></span>` +
    '<span class="truncate">Settings</span>' +
    "</button>";

  const safeName = escapeHtml(s.account.name);
  const safeTier = escapeHtml(s.account.tier);
  const safeAvatar = sanitizeHref(s.account.avatarUrl);
  const accountLabel = safeTier ? `${safeName} &middot; ${safeTier}` : safeName;
  const accountAria = safeTier
    ? `Account menu: ${safeName}, ${safeTier}`
    : `Account menu: ${safeName || "Account"}`;
  const initialChar = escapeHtml((s.account.name || "?").charAt(0).toUpperCase());
  const avatarInner = safeAvatar
    ? `<img class="agy-sidebar-profile-avatar h-full w-full object-cover" src="${safeAvatar}" alt="${safeName}" draggable="false" referrerpolicy="no-referrer" width="24" height="24" />`
    : initialChar;

  const accountBtnHtml = safeName
    ? `<button id="sidebar-account-footer-button" type="button" data-testid="sidebar-account-footer-button" data-profile-bar="agy-sidebar-profile-bar" aria-label="${accountAria}" aria-haspopup="menu" aria-expanded="${s.accountMenuOpen ? "true" : "false"}" aria-controls="agy-account-menu" title="${accountLabel}" ` +
      'class="agy-button agy-button-custom agy-sidebar-profile-left inline-flex items-center transition-colors select-none outline-none cursor-pointer group/sidebar-button rounded-lg w-full justify-start min-w-0 overflow-hidden bg-transparent text-foreground hover:bg-sidebar-muted" style="min-height: 36px; height: 36px; padding: 6px 10px; gap: 8px; border: 0; border-radius: 8px;">' +
      `<span id="sidebar-account-avatar" class="shrink-0 inline-flex items-center justify-center rounded-full overflow-hidden" style="width: 24px; height: 24px; min-width: 24px; min-height: 24px; border-radius: 9999px; font-size: 12px; font-weight: 500; line-height: 1;">${avatarInner}</span>` +
      '<span class="agy-sidebar-profile-text min-w-0 flex-1 inline-flex items-center truncate text-left" style="gap: 0; font-size: 13px; line-height: 1.25;">' +
      `<span id="sidebar-account-name" class="agy-sidebar-profile-name truncate text-foreground" style="font-size: 13px; font-weight: 400; line-height: 1.25;">${safeName}</span>` +
      (safeTier
        ? `<span id="sidebar-account-tier" class="agy-sidebar-profile-plan shrink-0 text-muted-foreground" style="font-size: 13px; font-weight: 400; line-height: 1.25; margin-left: 5px;">&middot; ${safeTier}</span>`
        : "") +
      "</span>" +
      `<span id="sidebar-account-chevron" class="agy-sidebar-profile-chevron shrink-0 inline-flex items-center justify-center text-muted-foreground" style="width: 12px; height: 12px; margin-left: 4px; opacity: 0.85;" aria-hidden="true">${SVG_PROFILE_CHEVRON}</span>` +
      "</button>"
    : "";

  return (
    '<div id="sidebar-footer" data-testid="sidebar-footer" data-authenticated="true" class="flex flex-col gap-px pt-2 px-2">' +
    sshBtnHtml +
    settingsBtnHtml +
    accountBtnHtml +
    "</div>"
  );
}

export function renderSidebarHtml(state) {
  const s = normalizeState(state);
  const navHtml = renderSidebarNavHtml();
  const pinnedHtml = renderPinnedSectionHtml(s);
  const projectsHtml = renderProjectsSectionHtml(s);
  const conversationsHtml = renderConversationsSectionHtml(s);
  const footerHtml = renderSshFooterHtml(s);

  return (
    `<aside id="sidebar-pane" role="navigation" aria-label="Sidebar" data-authenticated="${s.authenticated ? "true" : "false"}" class="h-full w-full flex flex-col pb-2 bg-sidebar">` +
    '<div id="sidebar-top-spacer" class="shrink-0 flex items-center pr-2 z-50" style="height: 40px;">' +
    '<span id="sidebar-header-wordmark" data-testid="sidebar-header-wordmark" class="sr-only font-semibold truncate text-[15px]">Antigravity</span>' +
    "</div>" +
    navHtml +
    '<div id="sidebar-divider" class="mt-3 shrink-0" style="height: 0; background: transparent;"></div>' +
    '<div class="relative flex-1 min-h-0 overflow-y-auto outline-none flex flex-col py-3" style="gap: 14px;">' +
    '<div id="conversation-list-sidebar" tabindex="-1" data-testid="conversation-list-sidebar" data-sidebar-scroll-container="true" class="relative w-full h-full overflow-y-auto overscroll-none outline-none px-2">' +
    pinnedHtml +
    projectsHtml +
    conversationsHtml +
    "</div></div>" +
    footerHtml +
    "</aside>"
  );
}
