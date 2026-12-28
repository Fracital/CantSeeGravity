/* Zero-JSON CSGB v1 binary snapshot client (decodes GET /api/thread/snapshot.bin via Astro component codecs). */

const CSGB_MAGIC = 0x43534742; /* "CSGB" big-endian */
const CSGB_VERSION = 1;
const CSGB_HEADER_BYTES = 14;

let cachedDecodersPromise = null;

function isNodeRuntime() {
  return typeof process !== "undefined" && Boolean(process.versions && process.versions.node);
}

async function loadBinaryDecoders() {
  if (!cachedDecodersPromise) {
    const base = isNodeRuntime() ? "../../astro/src/components" : "/ui/components";
    cachedDecodersPromise = Promise.all([
      import(`${base}/chat_status_card.mjs`),
      import(`${base}/chat_thread_turns.mjs`),
    ])
      .then(([statusMod, threadMod]) => {
        if (
          typeof statusMod?.decodeBinaryStatusState !== "function" ||
          typeof threadMod?.decodeBinaryChatThreadState !== "function"
        ) {
          throw new Error("Missing binary decoders in chat_status_card/chat_thread_turns");
        }
        return {
          decodeStatus: statusMod.decodeBinaryStatusState,
          decodeThread: threadMod.decodeBinaryChatThreadState,
        };
      })
      .catch((err) => {
        cachedDecodersPromise = null;
        throw err;
      });
  }
  return cachedDecodersPromise;
}

export async function decodeCsgbEnvelope(input) {
  let bytes;
  if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }
  if (bytes.byteLength < CSGB_HEADER_BYTES) {
    throw new Error("CSGB envelope too short");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, false) !== CSGB_MAGIC) {
    throw new Error("Invalid CSGB magic");
  }
  if (view.getUint8(4) !== CSGB_VERSION) {
    throw new Error("Unsupported CSGB version");
  }
  const statusLen = view.getUint32(6, false);
  const threadLen = view.getUint32(10, false);
  if (bytes.byteLength !== CSGB_HEADER_BYTES + statusLen + threadLen) {
    throw new Error("CSGB envelope length mismatch");
  }
  const { decodeStatus, decodeThread } = await loadBinaryDecoders();
  const statusBytes = bytes.subarray(CSGB_HEADER_BYTES, CSGB_HEADER_BYTES + statusLen);
  const threadBytes = bytes.subarray(CSGB_HEADER_BYTES + statusLen, CSGB_HEADER_BYTES + statusLen + threadLen);
  const status = decodeStatus(statusBytes) || {};
  const thread = decodeThread(threadBytes) || {};
  const turns = Array.isArray(thread.turns) ? thread.turns : [];
  const artifacts = Array.isArray(thread.artifacts) ? thread.artifacts : [];
  const timersRunning = Number(status.running_timers_count ?? status.runningTimersCount ?? 0) || 0;
  const subagentsRunning = Number(status.running_subagents_count ?? status.subagentsRunning ?? 0) || 0;
  const tasksRunning = Number(status.background_tasks_count ?? status.tasksRunning ?? 0) || 0;
  const activeGoals = Number(status.active_goals_count ?? status.activeGoals ?? 0) || 0;
  return {
    ok: true,
    binary: true,
    conversation_id: String(thread.conversationId || thread.conversation_id || ""),
    title: String(thread.title || ""),
    project: String(thread.project || ""),
    turns,
    steps: Array.isArray(thread.steps) ? thread.steps : [],
    diff: thread.diff || null,
    artifacts,
    artifacts_count: artifacts.length,
    is_running: Boolean(status.isRunning ?? status.is_running ?? false),
    status_summary: String(status.status_summary ?? status.statusSummary ?? ""),
    running_timers_count: timersRunning,
    running_subagents_count: subagentsRunning,
    background_tasks_count: tasksRunning,
    active_goals_count: activeGoals,
    overview: {
      status_summary: String(status.status_summary ?? status.statusSummary ?? ""),
      running_timers_count: timersRunning,
      running_subagents_count: subagentsRunning,
      background_tasks_count: tasksRunning,
      active_goals_count: activeGoals,
    },
  };
}

export async function fetchThreadSnapshotBinary(url, opts = {}) {
  const fetchImpl = opts.fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
  if (!fetchImpl || !url) return null;
  try {
    const resp = await fetchImpl(url, {
      credentials: opts.credentials || "include",
      signal: opts.signal,
      headers: { Accept: "application/octet-stream" },
    });
    if (!resp || !resp.ok) return null;
    const ct = String(resp.headers?.get?.("content-type") || "");
    if (!ct.toLowerCase().includes("octet-stream")) return null;
    const buf = await resp.arrayBuffer();
    const decoded = await decodeCsgbEnvelope(buf);
    if (!decoded || !Array.isArray(decoded.turns) || decoded.turns.length === 0) return null;
    return decoded;
  } catch (err) {
    if (err && err.name === "AbortError") throw err;
    return null;
  }
}

if (typeof window !== "undefined") {
  window.CSGSnapshotBin = {
    decodeCsgbEnvelope,
    fetchThreadSnapshotBinary,
  };
}
