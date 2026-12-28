const BINARY_MAGIC_0 = 0x43; /* C */
const BINARY_MAGIC_1 = 0x53; /* S */
const BINARY_MAGIC_2 = 0x47; /* G */
const BINARY_MAGIC_3 = 0x53; /* S */
const BINARY_VERSION = 1;
const BINARY_HEADER_BYTES = 18;

const FLAG_IS_RUNNING = 0x01;
const FLAG_COMPACTING = 0x02;

const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: true });

/* Verbatim 14x14 document icon from Antigravity chat step/artifact cards */
const ARTIFACT_DOC_ICON_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="h-3.5 w-3.5 shrink-0 opacity-75">' +
  '<path d="M320-240h320v-80H320v80Zm0-160h320v-80H320v80ZM240-80q-33 0-56.5-23.5T160-160v-640q0-33 23.5-56.5T240-880h320l240 240v480q0 33-23.5 56.5T720-80H240Zm280-520v-200H240v640h480v-440H520Z"></path>' +
  "</svg>";

/* Verbatim 2x2 dot loading spinner from parity/dom/live_rip/chat_thread.html */
const STATUS_LOADING_SPINNER_HTML =
  '<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-70" data-testid="status-loading-spinner" style="width: 16px; height: 16px; grid-template-columns: repeat(2, 4px); gap: 2px;">' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out 0s infinite normal none running agentStateDot;"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -1.05s infinite normal none running agentStateDot;"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.7s infinite normal none running agentStateDot;"></span>' +
  '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.35s infinite normal none running agentStateDot;"></span>' +
  "</span>";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clampUint16(value) {
  const n = Math.floor(Number(value) || 0);
  if (n <= 0) return 0;
  if (n >= 0xffff) return 0xffff;
  return n;
}

function normalizeStatusState(state = {}) {
  const s = state && typeof state === "object" ? state : {};
  return {
    isRunning: Boolean(s.isRunning ?? s.is_running ?? false),
    compacting: Boolean(s.compacting ?? false),
    timersRunning: clampUint16(s.timersRunning ?? s.timers_running ?? s.running_timers_count ?? 0),
    subagentsRunning: clampUint16(s.subagentsRunning ?? s.subagents_running ?? s.running_subagents_count ?? 0),
    tasksRunning: clampUint16(
      s.tasksRunning ?? s.tasks_running ?? s.backgroundTasksRunning ?? s.background_tasks_running ?? s.running_background_tasks_count ?? 0
    ),
    activeGoals: clampUint16(s.activeGoals ?? s.active_goals ?? s.active_goals_count ?? 0),
    blockedSubagents: clampUint16(s.blockedSubagents ?? s.blocked_subagents ?? s.blocked ?? 0),
    waitingSubagents: clampUint16(s.waitingSubagents ?? s.waiting_subagents ?? s.waiting_subagents_count ?? 0),
    toolSummary: String(s.toolSummary ?? s.tool_summary ?? "").trim(),
    elapsed: String(s.elapsed ?? "").trim(),
    statusSummary: String(s.statusSummary ?? s.status_summary ?? "").trim(),
  };
}

export function formatWaitingStatusText(state = {}) {
  const s = normalizeStatusState(state);

  if (s.compacting) {
    return "Compacting";
  }

  if (s.isRunning) {
    const segs = ["Running"];
    if (s.toolSummary) segs.push(s.toolSummary);
    if (s.elapsed) segs.push(s.elapsed);
    segs.push(">");
    return segs.join(" ");
  }

  if (s.statusSummary && !(s.subagentsRunning > 0 && /^waiting\s+on\b/i.test(s.statusSummary))) {
    return s.statusSummary;
  }

  const parts = [];

  if (s.timersRunning > 0) {
    parts.push(s.timersRunning === 1 ? "Waiting for timer" : `Waiting for ${s.timersRunning} timers`);
  }

  const totalRun = s.subagentsRunning + s.tasksRunning;
  if (totalRun > 0) {
    const noun = s.subagentsRunning > 0 && s.tasksRunning > 0
      ? "subagents/tasks"
      : s.subagentsRunning > 0
        ? (s.subagentsRunning === 1 ? "subagent" : "subagents")
        : (s.tasksRunning === 1 ? "task" : "tasks");
    parts.push(`${totalRun} ${noun} running`);
  } else if (s.waitingSubagents > 0) {
    parts.push(`Waiting on ${s.waitingSubagents} ${s.waitingSubagents === 1 ? "subagent" : "subagents"}`);
  }

  if (s.activeGoals > 0) {
    parts.push(`${s.activeGoals} ${s.activeGoals === 1 ? "active goal" : "active goals"}`);
  }

  if (s.blockedSubagents > 0) {
    parts.push(`${s.blockedSubagents} ${s.blockedSubagents === 1 ? "subagent" : "subagents"} blocked`);
  }

  return parts.join(", ");
}

export function renderWaitingStatusHtml(state = {}) {
  const s = normalizeStatusState(state);
  const text = formatWaitingStatusText(s);
  if (!text) return "";

  const escapedText = escapeHtml(text);

  if (s.isRunning) {
    return (
      '<div data-testid="live-status-row" class="group/typing flex items-center gap-2 select-none w-full">' +
      STATUS_LOADING_SPINNER_HTML +
      '<button type="button" data-testid="idle-status-text" class="flex items-center gap-1.5 text-muted-foreground min-w-0 max-w-full tabular-nums border-none bg-transparent outline-none cursor-pointer hover:text-foreground active:text-foreground text-left truncate">' +
      `<span class="animate-shimmer-text truncate">${escapedText}</span>` +
      "</button>" +
      "</div>"
    );
  }

  return (
    '<div data-testid="live-status-row" class="flex items-center gap-1.5 select-none w-full">' +
    '<button type="button" data-testid="idle-status-text" class="flex items-center gap-1.5 text-muted-foreground min-w-0 max-w-full tabular-nums border-none bg-transparent outline-none cursor-pointer hover:text-foreground active:text-foreground text-left truncate">' +
    `<span class="animate-shimmer-text truncate">${escapedText}</span>` +
    "</button>" +
    "</div>"
  );
}

export function renderArtifactCardHtml(artifact) {
  if (!artifact || typeof artifact !== "object") return "";
  const rawPath = String(artifact.path ?? artifact.uri ?? "").trim();
  const fallbackTitle = rawPath ? rawPath.split(/[\\/]/).filter(Boolean).pop() || "Artifact" : "Artifact";
  const title = String(artifact.title ?? artifact.name ?? fallbackTitle).trim() || "Artifact";
  const summary = String(artifact.summary ?? artifact.description ?? "").trim();

  const pathAttr = rawPath ? ` data-artifact-path="${escapeHtml(rawPath)}"` : "";
  const summaryHtml = summary
    ? `<div class="text-xs text-muted-foreground line-clamp-2">${escapeHtml(summary)}</div>`
    : "";

  return (
    `<div role="button" tabindex="0" data-testid="artifact-card"${pathAttr} class="rounded-xl border border-border bg-card/40 px-3.5 py-2.5 flex flex-col gap-1 cursor-pointer hover:bg-secondary/40 text-left w-full">` +
    '<div class="flex items-center gap-2 min-w-0">' +
    `<span class="inline-flex shrink-0 items-center text-muted-foreground">${ARTIFACT_DOC_ICON_SVG}</span>` +
    `<span class="font-semibold text-sm text-foreground truncate">${escapeHtml(title)}</span>` +
    "</div>" +
    summaryHtml +
    "</div>"
  );
}

export function encodeBinaryStatusState(state = {}) {
  const s = normalizeStatusState(state);
  const toolBytes = TEXT_ENCODER.encode(s.toolSummary);
  const elapsedBytes = TEXT_ENCODER.encode(s.elapsed);
  const summaryBytes = TEXT_ENCODER.encode(s.statusSummary);

  if (toolBytes.length > 0xffff || elapsedBytes.length > 0xffff || summaryBytes.length > 0xffff) {
    throw new RangeError("String field exceeds uint16 byte length limit (65535)");
  }

  const totalBytes =
    BINARY_HEADER_BYTES +
    2 + toolBytes.length +
    2 + elapsedBytes.length +
    2 + summaryBytes.length;

  const buffer = new ArrayBuffer(totalBytes);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  view.setUint8(0, BINARY_MAGIC_0);
  view.setUint8(1, BINARY_MAGIC_1);
  view.setUint8(2, BINARY_MAGIC_2);
  view.setUint8(3, BINARY_MAGIC_3);
  view.setUint8(4, BINARY_VERSION);

  let flags = 0;
  if (s.isRunning) flags |= FLAG_IS_RUNNING;
  if (s.compacting) flags |= FLAG_COMPACTING;
  view.setUint8(5, flags);

  view.setUint16(6, s.timersRunning, false);
  view.setUint16(8, s.subagentsRunning, false);
  view.setUint16(10, s.tasksRunning, false);
  view.setUint16(12, s.activeGoals, false);
  view.setUint16(14, s.blockedSubagents, false);
  view.setUint16(16, s.waitingSubagents, false);

  let offset = BINARY_HEADER_BYTES;
  for (const chunk of [toolBytes, elapsedBytes, summaryBytes]) {
    view.setUint16(offset, chunk.length, false);
    offset += 2;
    bytes.set(chunk, offset);
    offset += chunk.length;
  }

  return buffer;
}

export function decodeBinaryStatusState(input) {
  let bytes;
  if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }

  if (bytes.byteLength < BINARY_HEADER_BYTES) {
    throw new RangeError(`Binary status buffer too short: ${bytes.byteLength} < ${BINARY_HEADER_BYTES}`);
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    view.getUint8(0) !== BINARY_MAGIC_0 ||
    view.getUint8(1) !== BINARY_MAGIC_1 ||
    view.getUint8(2) !== BINARY_MAGIC_2 ||
    view.getUint8(3) !== BINARY_MAGIC_3
  ) {
    throw new Error("Invalid binary status magic header");
  }

  const version = view.getUint8(4);
  if (version !== BINARY_VERSION) {
    throw new Error(`Unsupported binary status version: ${version}`);
  }

  const flags = view.getUint8(5);
  const timersRunning = view.getUint16(6, false);
  const subagentsRunning = view.getUint16(8, false);
  const tasksRunning = view.getUint16(10, false);
  const activeGoals = view.getUint16(12, false);
  const blockedSubagents = view.getUint16(14, false);
  const waitingSubagents = view.getUint16(16, false);

  let offset = BINARY_HEADER_BYTES;
  const decodedStrings = [];
  for (let i = 0; i < 3; i++) {
    if (offset + 2 > bytes.byteLength) {
      throw new RangeError("Truncated string length in binary status buffer");
    }
    const len = view.getUint16(offset, false);
    offset += 2;
    if (offset + len > bytes.byteLength) {
      throw new RangeError("Truncated string payload in binary status buffer");
    }
    decodedStrings.push(TEXT_DECODER.decode(bytes.subarray(offset, offset + len)));
    offset += len;
  }

  return {
    isRunning: (flags & FLAG_IS_RUNNING) !== 0,
    compacting: (flags & FLAG_COMPACTING) !== 0,
    timersRunning,
    subagentsRunning,
    tasksRunning,
    activeGoals,
    blockedSubagents,
    waitingSubagents,
    toolSummary: decodedStrings[0],
    elapsed: decodedStrings[1],
    statusSummary: decodedStrings[2],
  };
}
