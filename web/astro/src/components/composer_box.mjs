// Pure SSR renderer and compact binary state codec for the Antigravity composer box.
// Markup, data-testid attributes, and Tailwind classes match parity/dom/live_rip/composer.html
// and parity/reverse/bundles/main.js verbatim while preserving #csg-slot-composer geometry.

export const COMPOSER_STATE_MAGIC = 0x43534743; // "CSGC"
export const COMPOSER_STATE_VERSION = 1;

const FLAG_IS_RUNNING = 1 << 0;
const FLAG_IS_RECORDING = 1 << 1;
const FLAG_SHOW_SCOPE_HEADER = 1 << 2;
const FLAG_SHOW_SNOW_OVERLAY = 1 << 3;
const FLAG_SHOW_MIC = 1 << 4;
const FLAG_MODEL_SELECTED = 1 << 5;
const FLAG_INCLUDE_SLOT_WRAPPER = 1 << 6;

const KIND_FILE = 0;
const KIND_IMAGE = 1;

const STATUS_READY = 0;
const STATUS_UPLOADING = 1;
const STATUS_ERROR = 2;

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: false });

const DEFAULT_PLACEHOLDER = "Ask anything, @ to mention, / for actions";
const DEFAULT_MODEL_LABEL = "No Model Selected";
const DEFAULT_PERMISSION_MODE = "Turbo";
const DEFAULT_PROJECT_NAME = "cantseegravity";
const DEFAULT_ENVIRONMENT_LABEL = "Local Checkout";

// Verbatim Material Symbol SVG paths extracted from parity/dom/live_rip/composer.html and main.js.
const SVG_CLOSE_12 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

const SVG_CLOSE_ATTACHMENT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3 w-3"><path d="M480-437.85L277.08-234.92q-8.31,8.31-20.88,8.5t-21.27-8.5T226.23-256t8.69-21.08L437.85-480L234.92-682.92q-8.31-8.31-8.5-20.88t8.5-21.27T256-733.77t21.08,8.69L480-522.15L682.92-725.08q8.31-8.31 20.88-8.5t21.27,8.5T733.77-704t-8.69,21.08L522.15-480L725.08-277.08q8.31,8.31 8.5,20.88t-8.5,21.27T704-226.23t-21.08-8.69L480-437.85Z"></path></svg>';

const SVG_FOLDER =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 w-4 h-4" data-project-icon="folder"><path d="M172.31-180Q142-180 121-201t-21-51.31V-707.69Q100-738 121-759t51.31-21H362q14.46,0 27.81,5.62T413-758.92L471.92-700H787.69Q818-700 839-679t21,51.31v375.38Q860-222 839-201t-51.31,21H172.31Zm0-60H787.69q5.39,0 8.85-3.46t3.46-8.85V-627.69q0-5.39-3.46-8.85T787.69-640H447.38l-76.54-76.54q-1.92-1.92-4.04-2.69T362.38-720H172.31q-5.39,0-8.85,3.46T160-707.69v455.38q0,5.39 3.46,8.85t8.85,3.46ZM160-240q0,0 0-3.46t0-8.85V-707.69q0-5.39 0-8.85t0-3.46t0,0.77t0,2.69V-640q0,0 0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z"></path></svg>';

const SVG_LAPTOP =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M85.39-150.77q-12.77,0-21.38-8.62t-8.62-21.38T64-202.15t21.38-8.62H874.61q12.77,0 21.38,8.62t8.62,21.38T896-159.39t-21.38,8.62H85.39Zm86.92-100q-30.31,0-51.31-21t-21-51.31V-738.46q0-30.31 21-51.31t51.31-21H787.69q30.31,0 51.31,21t21,51.31v415.38q0,30.31-21,51.31t-51.31,21H172.31Zm0-60H787.69q4.62,0 8.46-3.85t3.85-8.46V-738.46q0-4.62-3.85-8.46t-8.46-3.85H172.31q-4.62,0-8.46,3.85T160-738.46v415.38q0,4.62 3.85,8.46t8.46,3.85Zm-12.31,0q0,0 0-3.85t0-8.46V-738.46q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v415.38q0,4.62 0,8.46t0,3.85Z"></path></svg>';

const SVG_BRANCH =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M530-140V-290.77q-18.77-68.62-66-101.81T360.85-425.77q-16.39,0-33.15,1.88t-32.77,4.65l73.39,74l-42.15,42.15L180-449.23L326.15-595.38l42.15,42.15l-73.39,74q14.77-2.77 30.54-4.15t32.92-1.38q49.39,0 93.96,18.69T530-407.54V-704.69l-74,74l-42.15-42.77L560-819.61L706.15-673.46L664-631.31l-74-73.39V-140H530Z"></path></svg>';

const SVG_CHEVRON_PROJECT =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 -ml-0.5"><path d="M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"></path></svg>';

const SVG_CHEVRON_ML_AUTO =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="ml-auto shrink-0"><path d="M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"></path></svg>';

const SVG_CHEVRON_PLAIN =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0"><path d="M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"></path></svg>';

const SVG_CHEVRON_MODE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 @max-[400px]/input-footer:hidden"><path d="M466.54-375.23q-6.23-2.31-11.85-7.92L274.92-562.92q-8.31-8.31-8.5-20.88t8.5-21.27T296-613.77t21.08,8.69L480-442.15L642.92-605.08q8.31-8.31 20.88-8.5t21.27,8.5T693.77-584t-8.69,21.08L505.31-383.15q-5.62,5.62-11.85,7.92T480-372.92t-13.46-2.31Z"></path></svg>';

const SVG_PLUS =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4"><path d="M450-450H250q-12.75,0-21.37-8.63T220-480.01t8.62-21.37T250-510H450V-710q0-12.75 8.63-21.37T480.01-740t21.37,8.62T510-710v200H710q12.75,0 21.37,8.63T740-479.99t-8.62,21.37T710-450H510v200q0,12.75-8.63,21.37T479.99-220t-21.37-8.62T450-250V-450Z"></path></svg>';

const SVG_SHIELD_TURBO =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 @max-[400px]/input-footer:!h-4 @max-[400px]/input-footer:!w-4"><path d="M502.92-344.77q9.38-9.38 9.38-22.92t-9.38-22.92T480-400t-22.92,9.38t-9.38,22.92t9.38,22.92T480-335.39t22.92-9.38ZM450-471.54h60V-664.61H450v193.08Zm30,370.77Q350.23-136.16 265.12-253.54T180-516V-746.15L480-858.46L780-746.15V-516q0,145.08-85.11,262.46T480-100.77ZM480-164q104-33 172-132t68-220V-705L480-794.62L240-705v189q0,121 68,220T480-164Zm0-315.62Z"></path></svg>';

const SVG_MIC_IDLE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4 text-secondary-foreground"><path d="M409.04-449.04Q380-478.08 380-520V-760q0-41.92 29.04-70.96T480-860t70.96,29.04T580-760v240q0,41.92-29.04,70.96T480-420t-70.96-29.04ZM480-640ZM450-130V-261.85q-99-11.31-164.5-84.92T220-520h60q0,83 58.5,141.5T480-320t141.5-58.5T680-520h60q0,99.61-65.5,173.23T510-261.85V-130H450Zm58.5-361.5Q520-503 520-520V-760q0-17-11.5-28.5T480-800t-28.5,11.5T440-760v240q0,17 11.5,28.5T480-480t28.5-11.5Z"></path></svg>';

const SVG_MIC_RECORDING =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4 text-white"><path d="M409.04-449.04Q380-478.08 380-520V-760q0-41.92 29.04-70.96T480-860t70.96,29.04T580-760v240q0,41.92-29.04,70.96T480-420t-70.96-29.04ZM480-640ZM450-130V-261.85q-99-11.31-164.5-84.92T220-520h60q0,83 58.5,141.5T480-320t141.5-58.5T680-520h60q0,99.61-65.5,173.23T510-261.85V-130H450Zm58.5-361.5Q520-503 520-520V-760q0-17-11.5-28.5T480-800t-28.5,11.5T440-760v240q0,17 11.5,28.5T480-480t28.5-11.5Z"></path></svg>';

const SVG_ARROW_DISABLED =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4 text-muted-foreground"><path d="M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z"></path></svg>';

const SVG_ARROW_ACTIVE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="w-4 h-4 text-primary-foreground"><path d="M665.08-450H180v-60H665.08L437.23-737.85L480-780L780-480L480-180l-42.77-42.15L665.08-450Z"></path></svg>';

const SVG_ERROR_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-error"><path d="M480-280q17,0 28.5-11.5T520-320t-11.5-28.5T480-360t-28.5,11.5T440-320t11.5,28.5T480-280Zm-40-160h80v-240h-80v240Zm40,360q-83,0-156-31.5T197-197t-85.5-127T80-480t31.5-156T197-763t127-85.5T480-880t156,31.5T763-763t85.5,127T880-480t-31.5,156T763-197t-127,85.5T480-80Z"></path></svg>';

const SVG_FILE_14 =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground"><path d="M240-80q-33,0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240,240v480q0,33-23.5,56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z"></path></svg>';

export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  let out = "";
  let last = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    let rep = null;
    if (code === 38) rep = "&amp;";
    else if (code === 60) rep = "&lt;";
    else if (code === 62) rep = "&gt;";
    else if (code === 34) rep = "&quot;";
    else if (code === 39) rep = "&#39;";
    if (rep !== null) {
      if (last !== i) out += str.slice(last, i);
      out += rep;
      last = i + 1;
    }
  }
  return last === 0 ? str : out + str.slice(last);
}

// Reject dangerous URL schemes (javascript:, vbscript:, data:text/html, data:image/svg+xml, etc.)
export function sanitizePreviewUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";
  // Strip ASCII control characters before scheme inspection so obfuscated schemes fail closed.
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed.charCodeAt(i) < 32) return "";
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    return trimmed;
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  if (
    lower.startsWith("data:image/png;base64,") ||
    lower.startsWith("data:image/jpeg;base64,") ||
    lower.startsWith("data:image/jpg;base64,") ||
    lower.startsWith("data:image/webp;base64,") ||
    lower.startsWith("data:image/gif;base64,")
  ) {
    return trimmed;
  }
  return "";
}

function clampContextFraction(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

function normalizeStatus(status) {
  if (status === "uploading" || status === STATUS_UPLOADING) return "uploading";
  if (status === "error" || status === STATUS_ERROR) return "error";
  return "ready";
}

function normalizeAttachment(item, index) {
  const src = item && typeof item === "object" ? item : {};
  const previewUrl = sanitizePreviewUrl(typeof src.previewUrl === "string" ? src.previewUrl : "");
  const kind =
    src.kind === "image" || src.kind === KIND_IMAGE || previewUrl.length > 0 ? "image" : "file";
  const status = normalizeStatus(src.status);
  return {
    id: typeof src.id === "string" && src.id.length > 0 ? src.id : `att-${index}`,
    name: typeof src.name === "string" ? src.name : "",
    mimeType: typeof src.mimeType === "string" ? src.mimeType : "",
    previewUrl,
    kind,
    status,
    error: typeof src.error === "string" ? src.error : "",
  };
}

export function normalizeComposerState(input) {
  const src = input && typeof input === "object" ? input : {};
  const modelLabel =
    typeof src.modelLabel === "string" && src.modelLabel.length > 0
      ? src.modelLabel
      : DEFAULT_MODEL_LABEL;
  const modelSelected =
    typeof src.modelSelected === "boolean"
      ? src.modelSelected
      : modelLabel !== DEFAULT_MODEL_LABEL;
  const rawAttachments = Array.isArray(src.attachments) ? src.attachments : [];
  const attachments = new Array(rawAttachments.length);
  for (let i = 0; i < rawAttachments.length; i++) {
    attachments[i] = normalizeAttachment(rawAttachments[i], i);
  }
  return {
    draftText: typeof src.draftText === "string" ? src.draftText : "",
    placeholder:
      typeof src.placeholder === "string" && src.placeholder.length > 0
        ? src.placeholder
        : DEFAULT_PLACEHOLDER,
    modelLabel,
    modelSelected,
    permissionMode:
      typeof src.permissionMode === "string" && src.permissionMode.length > 0
        ? src.permissionMode
        : DEFAULT_PERMISSION_MODE,
    projectName:
      typeof src.projectName === "string" && src.projectName.length > 0
        ? src.projectName
        : DEFAULT_PROJECT_NAME,
    environmentLabel:
      typeof src.environmentLabel === "string" && src.environmentLabel.length > 0
        ? src.environmentLabel
        : DEFAULT_ENVIRONMENT_LABEL,
    branchName: typeof src.branchName === "string" ? src.branchName : "",
    isRunning: Boolean(src.isRunning),
    isRecording: Boolean(src.isRecording),
    showScopeHeader: src.showScopeHeader === undefined ? true : Boolean(src.showScopeHeader),
    showSnowOverlay: src.showSnowOverlay === undefined ? true : Boolean(src.showSnowOverlay),
    showMic: src.showMic === undefined ? true : Boolean(src.showMic),
    includeSlotWrapper:
      src.includeSlotWrapper === undefined ? true : Boolean(src.includeSlotWrapper),
    contextFraction: clampContextFraction(src.contextFraction),
    attachments,
  };
}

function encodeUtf8(str) {
  return TEXT_ENCODER.encode(str);
}

// Compact binary layout (little-endian):
//   [0..3]   uint32  COMPOSER_STATE_MAGIC ("CSGC")
//   [4]      uint8   COMPOSER_STATE_VERSION (1)
//   [5..6]   uint16  flags
//   [7..10]  float32 contextFraction
//   [...]    7 length-prefixed UTF-8 strings (uint32 byteLen + bytes)
//   [...]    uint16 attachmentCount
//   [...]    per attachment: uint8 kind, uint8 status, 5 length-prefixed UTF-8 strings
export function encodeComposerState(input) {
  const s = normalizeComposerState(input);
  const topStrings = [
    encodeUtf8(s.draftText),
    encodeUtf8(s.placeholder),
    encodeUtf8(s.modelLabel),
    encodeUtf8(s.permissionMode),
    encodeUtf8(s.projectName),
    encodeUtf8(s.environmentLabel),
    encodeUtf8(s.branchName),
  ];

  const attCount = Math.min(s.attachments.length, 0xffff);
  const encodedAtts = new Array(attCount);
  let totalBytes = 4 + 1 + 2 + 4 + 2;
  for (let i = 0; i < topStrings.length; i++) {
    totalBytes += 4 + topStrings[i].byteLength;
  }

  for (let i = 0; i < attCount; i++) {
    const a = s.attachments[i];
    const fields = [
      encodeUtf8(a.id),
      encodeUtf8(a.name),
      encodeUtf8(a.mimeType),
      encodeUtf8(a.previewUrl),
      encodeUtf8(a.error),
    ];
    encodedAtts[i] = {
      kind: a.kind === "image" ? KIND_IMAGE : KIND_FILE,
      status:
        a.status === "uploading"
          ? STATUS_UPLOADING
          : a.status === "error"
            ? STATUS_ERROR
            : STATUS_READY,
      fields,
    };
    totalBytes += 2;
    for (let j = 0; j < fields.length; j++) {
      totalBytes += 4 + fields[j].byteLength;
    }
  }

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  let offset = 0;

  view.setUint32(offset, COMPOSER_STATE_MAGIC, false);
  offset += 4;
  view.setUint8(offset, COMPOSER_STATE_VERSION);
  offset += 1;

  let flags = 0;
  if (s.isRunning) flags |= FLAG_IS_RUNNING;
  if (s.isRecording) flags |= FLAG_IS_RECORDING;
  if (s.showScopeHeader) flags |= FLAG_SHOW_SCOPE_HEADER;
  if (s.showSnowOverlay) flags |= FLAG_SHOW_SNOW_OVERLAY;
  if (s.showMic) flags |= FLAG_SHOW_MIC;
  if (s.modelSelected) flags |= FLAG_MODEL_SELECTED;
  if (s.includeSlotWrapper) flags |= FLAG_INCLUDE_SLOT_WRAPPER;
  view.setUint16(offset, flags, true);
  offset += 2;

  view.setFloat32(offset, s.contextFraction, true);
  offset += 4;

  for (let i = 0; i < topStrings.length; i++) {
    const u8 = topStrings[i];
    view.setUint32(offset, u8.byteLength, true);
    offset += 4;
    bytes.set(u8, offset);
    offset += u8.byteLength;
  }

  view.setUint16(offset, attCount, true);
  offset += 2;

  for (let i = 0; i < attCount; i++) {
    const ea = encodedAtts[i];
    view.setUint8(offset, ea.kind);
    offset += 1;
    view.setUint8(offset, ea.status);
    offset += 1;
    for (let j = 0; j < ea.fields.length; j++) {
      const u8 = ea.fields[j];
      view.setUint32(offset, u8.byteLength, true);
      offset += 4;
      bytes.set(u8, offset);
      offset += u8.byteLength;
    }
  }

  return buffer;
}

export function decodeComposerState(input) {
  let bytes;
  if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }

  if (bytes.byteLength < 13) {
    throw new RangeError("Truncated composer binary state");
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;

  const magic = view.getUint32(offset, false);
  offset += 4;
  if (magic !== COMPOSER_STATE_MAGIC) {
    throw new Error("Invalid composer binary magic");
  }

  const version = view.getUint8(offset);
  offset += 1;
  if (version !== COMPOSER_STATE_VERSION) {
    throw new Error("Unsupported composer binary version");
  }

  const flags = view.getUint16(offset, true);
  offset += 2;

  const contextFraction = clampContextFraction(view.getFloat32(offset, true));
  offset += 4;

  function readString() {
    if (offset + 4 > bytes.byteLength) {
      throw new RangeError("Truncated string length in composer binary state");
    }
    const len = view.getUint32(offset, true);
    offset += 4;
    if (offset + len > bytes.byteLength) {
      throw new RangeError("Truncated string payload in composer binary state");
    }
    const str = TEXT_DECODER.decode(bytes.subarray(offset, offset + len));
    offset += len;
    return str;
  }

  const draftText = readString();
  const placeholder = readString();
  const modelLabel = readString();
  const permissionMode = readString();
  const projectName = readString();
  const environmentLabel = readString();
  const branchName = readString();

  if (offset + 2 > bytes.byteLength) {
    throw new RangeError("Truncated attachment count in composer binary state");
  }
  const attCount = view.getUint16(offset, true);
  offset += 2;

  const attachments = new Array(attCount);
  for (let i = 0; i < attCount; i++) {
    if (offset + 2 > bytes.byteLength) {
      throw new RangeError("Truncated attachment header in composer binary state");
    }
    const kindByte = view.getUint8(offset);
    offset += 1;
    const statusByte = view.getUint8(offset);
    offset += 1;
    const id = readString();
    const name = readString();
    const mimeType = readString();
    const previewUrl = sanitizePreviewUrl(readString());
    const error = readString();
    attachments[i] = {
      id,
      name,
      mimeType,
      previewUrl,
      kind: kindByte === KIND_IMAGE && previewUrl.length > 0 ? "image" : "file",
      status: normalizeStatus(statusByte),
      error,
    };
  }

  return {
    draftText,
    placeholder: placeholder || DEFAULT_PLACEHOLDER,
    modelLabel: modelLabel || DEFAULT_MODEL_LABEL,
    modelSelected: Boolean(flags & FLAG_MODEL_SELECTED),
    permissionMode: permissionMode || DEFAULT_PERMISSION_MODE,
    projectName: projectName || DEFAULT_PROJECT_NAME,
    environmentLabel: environmentLabel || DEFAULT_ENVIRONMENT_LABEL,
    branchName,
    isRunning: Boolean(flags & FLAG_IS_RUNNING),
    isRecording: Boolean(flags & FLAG_IS_RECORDING),
    showScopeHeader: Boolean(flags & FLAG_SHOW_SCOPE_HEADER),
    showSnowOverlay: Boolean(flags & FLAG_SHOW_SNOW_OVERLAY),
    showMic: Boolean(flags & FLAG_SHOW_MIC),
    includeSlotWrapper: Boolean(flags & FLAG_INCLUDE_SLOT_WRAPPER),
    contextFraction,
    attachments,
  };
}

function renderSnowOverlay(contextFraction) {
  const frac = contextFraction.toFixed(2);
  return (
    `<div data-testid="holiday-snow-overlay" data-context-fraction="${frac}" class="pointer-events-none absolute inset-0 z-[2]" style="contain: layout; --snow-ridge-top: -8px; --snow-dismiss-top: -97px;">` +
    '<canvas aria-hidden="true" class="pointer-events-none absolute block" width="800" height="124" style="left: -16px; top: -101px; width: 800px; height: 124px;"></canvas>' +
    '<div data-testid="holiday-snow-ridge-hit" class="pointer-events-auto absolute left-4 right-4 h-[8px] [&amp;_:not(.select-none,.select-none_*,img,video)]:[-webkit-touch-callout:default]" style="top: var(--snow-ridge-top, -8px);"></div>' +
    '<button type="button" data-testid="holiday-frost-dismiss-button" aria-label="Hide Seasonal Touches" class="absolute z-[3] flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-border bg-card/90 text-muted-foreground shadow-sm transition-[opacity,background-color] duration-150 hover:bg-secondary hover:text-foreground focus:pointer-events-auto focus:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring pointer-events-auto can-hover:pointer-events-none can-hover:opacity-0" style="top: var(--snow-dismiss-top, -97px); right: -12px;">' +
    SVG_CLOSE_12 +
    "</button>" +
    "</div>"
  );
}

function renderScopeHeader(s) {
  const projectEsc = escapeHtml(s.projectName);
  const envEsc = escapeHtml(s.environmentLabel);
  let branchHtml = "";
  if (s.branchName.length > 0) {
    const branchEsc = escapeHtml(s.branchName);
    branchHtml =
      '<div class="flex items-center gap-0.5 min-w-0">' +
      `<button type="button" data-testid="branch-pill-trigger" aria-label="Select branch, current: ${branchEsc}" tabindex="0" aria-haspopup="menu" aria-expanded="false" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary w-fit min-w-0 h-6 px-1 gap-0.5 font-normal hover:!bg-transparent rounded-full flex items-center text-sm group-data-[scope-size=base]/scope:h-7 group-data-[scope-size=base]/scope:text-base text-muted-foreground hover:text-foreground cursor-pointer">` +
      SVG_BRANCH +
      `<span data-testid="branch-pill-label" class="select-none truncate min-w-0 max-w-40">${branchEsc}</span>` +
      SVG_CHEVRON_ML_AUTO +
      "</button>" +
      "</div>";
  }

  return (
    '<div aria-hidden="false" class="grid transition-[grid-template-rows] ease-expo-out motion-reduce:transition-none" style="grid-template-rows: 1fr; transition-duration: 300ms;">' +
    '<div class="min-h-0 overflow-hidden">' +
    '<div class="h-fit">' +
    '<div data-testid="input-box-bottom-toolbar" class="relative z-[1] flex w-full items-center justify-between py-1 gap-2 text-sm pl-1 pr-2">' +
    '<div class="flex items-center gap-0.5 min-w-0 flex-1">' +
    '<div class="no-focus-agent-input min-w-0">' +
    '<div class="flex items-center gap-0.5 flex-wrap min-w-0">' +
    '<div class="flex items-center gap-0.5 min-w-0">' +
    `<button class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary py-1 text-base rounded-full gap-1 pl-2 pr-1.5 max-w-[300px] w-fit min-w-0 select-none font-normal text-foreground hover:text-foreground" aria-label="Select project, current: ${projectEsc}" data-testid="project-selector-trigger" data-project-selection="project" type="button" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false">` +
    `<span class="relative inline-flex shrink-0">${SVG_FOLDER}</span>` +
    `<span class="truncate flex-1 min-w-0">${projectEsc}</span>` +
    SVG_CHEVRON_PROJECT +
    "</button>" +
    "</div>" +
    '<div class="contents group/scope" data-scope-size="base">' +
    '<div class="flex items-center gap-1 min-w-0">' +
    '<div class="flex items-center gap-0.5 min-w-0">' +
    `<button class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary w-fit min-w-0 h-6 px-1 gap-0.5 font-normal hover:!bg-transparent rounded-full flex items-center text-sm group-data-[scope-size=base]/scope:h-7 group-data-[scope-size=base]/scope:text-base text-muted-foreground hover:text-foreground cursor-pointer popover-trigger-element" aria-label="Select Environment" type="button" data-testid="environment-selector-trigger" tabindex="0" data-base-ui-click-trigger="" aria-haspopup="dialog" aria-expanded="false">` +
    SVG_LAPTOP +
    `<span class="select-none truncate min-w-0 max-w-36">${envEsc}</span>` +
    SVG_CHEVRON_ML_AUTO +
    "</button>" +
    "</div>" +
    branchHtml +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>"
  );
}

function renderAttachments(attachments) {
  if (!attachments.length) return "";
  let items = "";
  for (let i = 0; i < attachments.length; i++) {
    const a = attachments[i];
    const idEsc = escapeHtml(a.id);
    const nameEsc = escapeHtml(a.name);
    const isUploading = a.status === "uploading";
    const isError = a.status === "error";
    const safePreview = sanitizePreviewUrl(a.previewUrl);
    const hasPreview = safePreview.length > 0;
    const isImageReady = a.status === "ready" && hasPreview;
    const kindAttr = hasPreview ? "image" : "file";
    const statusAttr = escapeHtml(a.status);
    const chipClass = isError
      ? "group relative inline-flex items-center rounded-md border border-error/60 bg-error/10"
      : "group relative inline-flex items-center rounded-md border border-border bg-muted";
    const busyAttr = isUploading ? ' aria-busy="true"' : "";

    let bodyHtml;
    if (hasPreview) {
      const imgClass =
        isUploading || isError
          ? "h-8 w-8 rounded-md object-cover opacity-50"
          : "h-8 w-8 rounded-md object-cover";
      const previewEsc = escapeHtml(safePreview);
      bodyHtml =
        '<span class="relative block h-8 w-8 overflow-hidden rounded-md">' +
        `<img src="${previewEsc}" alt="${nameEsc}" draggable="false" class="${imgClass}">` +
        (isError
          ? `<span class="absolute inset-0 flex items-center justify-center bg-error/15 text-error">${SVG_ERROR_14}</span>`
          : "") +
        "</span>";
    } else {
      const fileSpanClass =
        isUploading || isError
          ? "flex h-8 max-w-[160px] items-center gap-1.5 overflow-hidden rounded-md px-2 opacity-75"
          : "flex h-8 max-w-[160px] items-center gap-1.5 overflow-hidden rounded-md px-2";
      bodyHtml =
        `<span class="${fileSpanClass}">` +
        (isError ? SVG_ERROR_14 : SVG_FILE_14) +
        `<span class="truncate text-xs font-medium text-foreground">${nameEsc}</span>` +
        "</span>";
    }

    const wrappedBody = isImageReady
      ? `<button type="button" data-testid="chat-composer-attachment-preview" aria-label="Preview ${nameEsc}" class="cursor-pointer rounded-md p-0 text-left transition-opacity hover:opacity-75 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary">${bodyHtml}</button>`
      : bodyHtml;

    items +=
      `<div data-testid="chat-composer-attachment" data-attachment-id="${idEsc}" data-attachment-kind="${kindAttr}" data-attachment-status="${statusAttr}"${busyAttr} class="${chipClass}">` +
      wrappedBody +
      `<button type="button" data-testid="chat-composer-attachment-remove" aria-label="Remove ${nameEsc}" class="absolute -right-1 -top-1 inline-flex cursor-pointer items-center justify-center rounded-full border border-border bg-background/70 p-0.5 text-foreground shadow-sm backdrop-blur-sm hover:bg-background disabled:cursor-not-allowed disabled:opacity-50">` +
      SVG_CLOSE_ATTACHMENT +
      "</button>" +
      "</div>";
  }

  return (
    '<div data-testid="chat-composer-attachments" class="flex flex-wrap items-center gap-1 border-b border-border p-1">' +
    items +
    "</div>"
  );
}

function renderMicButton(isRecording) {
  const label = isRecording ? "Stop recording" : "Voice input";
  const cls = isRecording
    ? "flex items-center rounded-full transition-colors cursor-pointer w-7 h-7 justify-center p-1.5 bg-red-500 text-white disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
    : "flex items-center rounded-full transition-colors cursor-pointer w-7 h-7 justify-center p-1.5 bg-transparent hover:bg-secondary disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent";
  const icon = isRecording ? SVG_MIC_RECORDING : SVG_MIC_IDLE;
  return (
    `<button type="button" data-testid="chat-composer-mic" data-recording="${isRecording ? "true" : "false"}" aria-label="${label}" aria-pressed="${isRecording ? "true" : "false"}" data-tooltip-id="input-send-button-record-tooltip" class="${cls}">` +
    icon +
    "</button>"
  );
}

function renderActionButton(isRunning, canSend) {
  if (isRunning) {
    return (
      '<button type="button" aria-label="Cancel generation" data-testid="input-cancel-button" data-tooltip-id="input-send-button-cancel-tooltip" class="agy-stop-button flex items-center justify-center w-7 h-7 rounded-full bg-secondary hover:opacity-90 cursor-pointer transition-colors disabled:pointer-events-none disabled:opacity-60">' +
      '<span aria-hidden="true" class="bg-red-500 w-[0.625rem] h-[0.625rem] rounded-[1px]"></span>' +
      "</button>"
    );
  }
  const disabledAttr = canSend ? "" : ' disabled=""';
  const btnClass = canSend
    ? "agy-send-button flex items-center justify-center w-7 h-7 p-1.5 rounded-full transition-all duration-150 bg-primary text-primary-foreground hover:opacity-90 cursor-pointer"
    : "agy-send-button flex items-center justify-center w-7 h-7 p-1.5 rounded-full transition-all duration-150 text-muted-foreground bg-secondary cursor-not-allowed";
  const arrowSvg = canSend ? SVG_ARROW_ACTIVE : SVG_ARROW_DISABLED;
  return (
    '<div class="flex [&amp;_:not(.select-none,.select-none_*,img,video)]:[-webkit-touch-callout:default]">' +
    `<button type="button" aria-label="Send message"${disabledAttr} class="${btnClass}" data-testid="send-button" data-tooltip-id="input-send-button-send-tooltip">` +
    arrowSvg +
    "</button>" +
    "</div>"
  );
}

export function renderComposerHtml(stateOrBuffer) {
  const s =
    stateOrBuffer instanceof ArrayBuffer || ArrayBuffer.isView(stateOrBuffer)
      ? decodeComposerState(stateOrBuffer)
      : normalizeComposerState(stateOrBuffer);

  const draftEsc = escapeHtml(s.draftText);
  const placeholderEsc = escapeHtml(s.placeholder);
  const modelEsc = escapeHtml(s.modelLabel);
  const modeEsc = escapeHtml(s.permissionMode);
  const canSend = s.draftText.trim().length > 0 || s.attachments.length > 0;

  const snowHtml = s.showSnowOverlay ? renderSnowOverlay(s.contextFraction) : "";
  const scopeHeaderHtml = s.showScopeHeader ? renderScopeHeader(s) : "";
  const attachmentsHtml = renderAttachments(s.attachments);
  const frostHtml = s.showSnowOverlay
    ? '<div aria-hidden="true" data-testid="holiday-frost-overlay" class="pointer-events-none absolute inset-0 -z-[1] overflow-hidden rounded-[inherit]"><canvas class="absolute left-0 top-0 block" width="766" height="80" style="opacity: 1; width: 766px; height: 80px;"></canvas></div>'
    : "";
  const placeholderHtml =
    s.draftText.length === 0
      ? `<p data-lexical-placeholder="true" class="pointer-events-none absolute left-2 right-2 top-2 z-0 select-none overflow-hidden text-ellipsis whitespace-nowrap leading-6 text-foreground opacity-60">${placeholderEsc}</p>`
      : "";
  const micHtml = s.showMic ? renderMicButton(s.isRecording) : "";
  const actionHtml = renderActionButton(s.isRunning, canSend);

  const innerHtml =
    '<div id="agent-input-box" data-testid="agent-input-box" class="flex flex-col w-full shrink-0">' +
    '<div class="relative z-[1] flex flex-col gap-2 w-full hidden-if-empty mb-2"></div>' +
    '<div id="antigravity.agentSidePanelInputBox" class="surface-composer relative flex flex-col p-px rounded-2xl bg-card-border">' +
    snowHtml +
    scopeHeaderHtml +
    '<div data-chat-mention-drop-target="" class="surface-composer-card relative z-[1] flex flex-col gap-0 p-1 rounded-[calc(theme(borderRadius.2xl)-1px)] bg-card">' +
    frostHtml +
    attachmentsHtml +
    '<div class="relative w-full">' +
    '<div class="relative w-full rounded-lg transition-all duration-10">' +
    '<div class="relative w-full [&amp;_:not(.select-none,.select-none_*,img,video)]:[-webkit-touch-callout:default]">' +
    '<div class="relative w-full">' +
    `<div autocapitalize="off" class="max-h-[300px] rounded-md cursor-text overflow-x-hidden overflow-y-auto leading-6 p-2 outline-none transition-all duration-100 [&amp;_p]:[unicode-bidi:plaintext] [&amp;_li]:[unicode-bidi:plaintext] [&amp;&gt;ol.ol-3d]:ps-9 [&amp;&gt;ol.ol-4d]:ps-12 [&amp;_ol.ol0]:list-decimal [&amp;_ol.ol1]:list-[lower-alpha] [&amp;_ol.ol2]:list-[lower-roman] [&amp;_ul.ul0]:list-disc [&amp;_ul.ul1]:list-[circle] [&amp;_ul.ul2]:list-[square]" contenteditable="true" role="combobox" spellcheck="false" aria-autocomplete="list" aria-expanded="false" aria-label="Message input" autocorrect="off" autocomplete="off" data-lexical-editor="true" style="user-select: text; white-space: pre-wrap; word-break: break-word;">${draftEsc}</div>` +
    placeholderHtml +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    '<div data-agent-composer-root="" class="agy-composer-footer @container/input-footer flex w-full items-center justify-between gap-1 p-0.5">' +
    '<div class="flex min-w-0 flex-1 items-center gap-0">' +
    '<button aria-label="Add Context" data-testid="add-context-button" class="p-1.5 rounded-full text-secondary-foreground hover:bg-secondary cursor-pointer" type="button" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false">' +
    SVG_PLUS +
    "</button>" +
    '<input type="file" multiple="" class="hidden">' +
    '<div class="flex items-center gap-0 min-w-0">' +
    '<div class="flex items-center gap-1 min-w-0">' +
    '<div class="min-w-0 no-focus-agent-input">' +
    '<div class="min-w-0">' +
    `<button type="button" tabindex="0" aria-haspopup="menu" data-no-drag="" data-model-selected="${s.modelSelected ? "true" : "false"}" data-testid="model-selector-trigger" data-model-label="${modelEsc}" aria-label="Select model, current: ${modelEsc}" class="flex cursor-pointer items-center h-7 pointer-coarse:h-9 gap-1 rounded-full pl-2 [&amp;:has(&gt;[data-icon]:first-child)]:pl-1.5 [&amp;:has(&gt;svg:first-child)]:pl-1.5 [&amp;:has(&gt;.google-symbols:first-child)]:pl-1.5 pr-1 text-sm text-secondary-foreground select-none outline-none hover:bg-secondary transition-colors min-w-0 max-w-full" aria-expanded="false">` +
    `<span data-testid="model-selector-trigger-label" class="min-w-0 overflow-x-clip text-ellipsis whitespace-nowrap supports-[text-box:trim-both_cap_alphabetic]:[text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:my-[max(0px,calc((1lh-1cap)/2))]">${modelEsc}</span>` +
    SVG_CHEVRON_PLAIN +
    "</button>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    '<div class="shrink-0 flex items-center gap-0.5">' +
    `<button type="button" data-testid="permissions-selector-trigger" aria-label="Agent permissions preset selector, current: ${modeEsc}" class="flex cursor-pointer items-center h-7 pointer-coarse:h-9 gap-1 rounded-full pl-2 [&amp;:has(&gt;[data-icon]:first-child)]:pl-1.5 [&amp;:has(&gt;svg:first-child)]:pl-1.5 [&amp;:has(&gt;.google-symbols:first-child)]:pl-1.5 pr-1 text-sm text-secondary-foreground select-none outline-none hover:bg-secondary transition-colors shrink-0 whitespace-nowrap @max-[400px]/input-footer:w-7 @max-[400px]/input-footer:pointer-coarse:w-9 @max-[400px]/input-footer:justify-center @max-[400px]/input-footer:!p-1.5" tabindex="0" aria-haspopup="menu" data-no-drag="" aria-expanded="false">` +
    SVG_SHIELD_TURBO +
    `<span class="@max-[400px]/input-footer:hidden supports-[text-box:trim-both_cap_alphabetic]:[text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:my-[max(0px,calc((1lh-1cap)/2))]">${modeEsc}</span>` +
    SVG_CHEVRON_MODE +
    "</button>" +
    '<div class="flex items-center gap-1.5">' +
    micHtml +
    actionHtml +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>" +
    "</div>";

  if (!s.includeSlotWrapper) {
    return innerHtml;
  }

  return (
    '<div id="csg-slot-composer" class="relative z-[1] shrink-0 w-full flex flex-col items-center px-4 pb-6">' +
    innerHtml +
    "</div>"
  );
}
