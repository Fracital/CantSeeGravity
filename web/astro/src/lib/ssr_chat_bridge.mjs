import {
  renderChatThreadTurnsHtml,
  encodeBinaryChatThreadState,
  decodeBinaryChatThreadState,
  isToolOnlyTurn,
} from "../components/chat_thread_turns.mjs";
import {
  renderWaitingStatusHtml,
  renderArtifactCardHtml,
  encodeBinaryStatusState,
  decodeBinaryStatusState,
} from "../components/chat_status_card.mjs";
import {
  renderComposerHtml,
  encodeComposerState,
  decodeComposerState,
} from "../components/composer_box.mjs";

const BUNDLE_MAGIC_0 = 0x43; /* C */
const BUNDLE_MAGIC_1 = 0x53; /* S */
const BUNDLE_MAGIC_2 = 0x47; /* G */
const BUNDLE_MAGIC_3 = 0x42; /* B */
const BUNDLE_VERSION = 1;
const BUNDLE_HEADER_BYTES = 18;

const FLAG_AUTHENTICATED = 0x01;

const CI_FIREHOSE_RE =
  /(?:^|\n)\s*(?:###\s*`Fracital\/|\|\s*Verdict\s*\|\s*Risk\s*\|\s*Safe to Ship\s*\||\[CI (?:RED|GREEN)\])/i;
const SYSTEM_MSG_RE = /\[Cross-project message\]|\[board\]|<SYSTEM_MESSAGE>/i;
const GENERIC_TITLE_RE =
  /^(?:ci\s+watchdog|ci\s+firehose|system|status|message|notification|agent\s+message|message\s+from\s+system)$/i;

const LITERAL_STICKER_RE = /!\[Sticker\s+(\d{1,2})\](?!\()/gi;
const LITERAL_STICKER_PLACEHOLDER_RE = /!\[Sticker\s+(?:N|id|num|number|index|0-26)\](?!\()/gi;
const FENCED_CODE_SPLIT_RE = /(```[\s\S]*?```)/g;

const SECRET_VALUE_INLINE_RE =
  /\b(?:Bearer\s+[A-Za-z0-9._~+/=-]{16,}|ya29\.[A-Za-z0-9._-]{16,}|AIza[0-9A-Za-z_-]{20,}|sk-ant-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9_-]{20,}|gh[po]_[A-Za-z0-9]{20,}|csgdt_[A-Za-z0-9._-]{12,})/g;

function redactInlineSecrets(str) {
  if (!str) return "";
  return String(str).replace(SECRET_VALUE_INLINE_RE, "[redacted-token]");
}

function normalizeStickerSyntax(rawText) {
  const src = String(rawText ?? "");
  if (!src || !/!\[Sticker\s+/i.test(src)) return src;
  return src
    .split(FENCED_CODE_SPLIT_RE)
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part
        .split(/(`[^`\n]*`)/g)
        .map((seg, sIdx) => {
          if (sIdx % 2 === 1) return seg;
          return seg
            .replace(LITERAL_STICKER_RE, (_, id) => `[sticker:${Number(id)}]`)
            .replace(LITERAL_STICKER_PLACEHOLDER_RE, "");
        })
        .join("");
    })
    .join("");
}

function extractDiffPayload(obj) {
  if (!obj || typeof obj !== "object") return null;
  let d = null;
  if (obj.diff && typeof obj.diff === "object") {
    d = obj.diff;
  } else if (obj.files_changed && typeof obj.files_changed === "object") {
    d = obj.files_changed;
  } else if (Array.isArray(obj.changed_files) && obj.changed_files.length > 0) {
    d = { file_count: obj.changed_files.length, files: obj.changed_files };
  }
  if (!d) return null;

  const rev = d.review && typeof d.review === "object" ? d.review : null;
  const files = Array.isArray(d.files)
    ? d.files
    : Array.isArray(d.changed_files)
      ? d.changed_files
      : rev && Array.isArray(rev.files)
        ? rev.files
        : rev && Array.isArray(rev.changed_files)
          ? rev.changed_files
          : [];

  let fileCount = Number(
    d.fileCount ??
      d.file_count ??
      d.changed_files_count ??
      d.count ??
      rev?.files_changed ??
      rev?.file_count ??
      files.length ??
      0
  );
  if (!Number.isFinite(fileCount) || fileCount <= 0) return null;
  fileCount = Math.floor(fileCount);

  let additions = Number(
    d.additions ??
      d.total_additions ??
      d.added ??
      d.insertions ??
      rev?.additions ??
      rev?.total_additions ??
      0
  );
  let deletions = Number(
    d.deletions ??
      d.total_deletions ??
      d.removed ??
      rev?.deletions ??
      rev?.total_deletions ??
      0
  );

  if ((!additions && !deletions) && files.length > 0) {
    let sumAdd = 0;
    let sumDel = 0;
    for (const f of files) {
      if (!f || typeof f !== "object") continue;
      sumAdd += Math.max(0, Number(f.additions ?? f.added ?? f.insertions ?? 0) || 0);
      sumDel += Math.max(0, Number(f.deletions ?? f.removed ?? 0) || 0);
    }
    additions = sumAdd;
    deletions = sumDel;
  }

  return {
    fileCount,
    additions: Number.isFinite(additions) && additions > 0 ? Math.floor(additions) : 0,
    deletions: Number.isFinite(deletions) && deletions > 0 ? Math.floor(deletions) : 0,
  };
}

function lookupConvTitle(convTitleMap, senderId) {
  if (!convTitleMap || !senderId) return "";
  const id = String(senderId).trim();
  if (!id) return "";
  let val = "";
  if (convTitleMap instanceof Map) {
    val = convTitleMap.get(id) || "";
  } else if (typeof convTitleMap === "object") {
    val = convTitleMap[id] || "";
  }
  return String(val ?? "").trim();
}

function isNotificationTurn(turn, text) {
  const role = String(turn.role ?? "").toLowerCase();
  const kind = String(turn.kind ?? "").toLowerCase();
  if (role === "system" || role === "status" || kind === "system" || kind === "status" || kind === "agent_message" || turn.collapsible === true) {
    return true;
  }
  if (role === "user" || role === "assistant") {
    return false;
  }
  return CI_FIREHOSE_RE.test(text) || SYSTEM_MSG_RE.test(text);
}

function normalizeTurnForBridge(turn, convTitleMap) {
  if (!turn || typeof turn !== "object") return null;
  const role = String(turn.role ?? "assistant").toLowerCase();
  const kind = String(turn.kind ?? "").toLowerCase();
  if (role === "thinking" || kind === "thinking" || turn.title === "Thinking") {
    return null;
  }

  const rawText = redactInlineSecrets(
    String(turn.text ?? turn.content ?? turn.message ?? turn.response ?? "")
      .replace(/<!--\s*GOAL_(?:COMPLETE|CANCELLED)\s*-->/gi, "")
  );
  const text = normalizeStickerSyntax(rawText);

  let title = redactInlineSecrets(String(turn.title ?? "").trim());
  const isCi = CI_FIREHOSE_RE.test(text);
  const isSys = SYSTEM_MSG_RE.test(text) || role === "system" || kind === "system";

  if (isSys && (!title || GENERIC_TITLE_RE.test(title))) {
    const senderM = text.match(/sender=([0-9a-f]{8}(?:-[0-9a-f-]{4,27})?|[a-zA-Z0-9._-]+)/i);
    if (senderM) {
      const mapped = lookupConvTitle(convTitleMap, senderM[1]);
      if (mapped) {
        title = `Message from ${mapped}`;
      }
    }
  } else if (isCi && !title) {
    title = "CI Firehose";
  }

  const toolCalls = Array.isArray(turn.toolCalls ?? turn.tool_calls)
    ? (turn.toolCalls ?? turn.tool_calls)
    : [];

  const attachments = [
    ...(Array.isArray(turn.attachments) ? turn.attachments : []),
    ...(Array.isArray(turn.media) ? turn.media : []),
  ];

  const artifacts = Array.isArray(turn.artifacts)
    ? turn.artifacts.filter((a) => a && typeof a === "object")
    : [];

  const diff = extractDiffPayload(turn);
  const stepIndex = Math.max(0, Math.trunc(Number(turn.stepIndex ?? turn.step_index ?? 0) || 0));
  const seq = Math.max(0, Math.trunc(Number(turn.seq ?? stepIndex) || 0));
  const workedForSec = Math.max(0, Math.trunc(Number(turn.workedForSec ?? turn.worked_for_sec ?? 0) || 0));
  const timestampMs = turn.timestampMs ?? turn.created_at ?? turn.timestamp ?? turn.updated_at ?? turn.ts ?? 0;

  return {
    role,
    kind,
    collapsible: Boolean(turn.collapsible || isCi || (isSys && role !== "user" && role !== "assistant")),
    stepIndex,
    seq,
    workedForSec,
    timestampMs,
    title,
    text,
    toolCalls,
    attachments,
    artifacts,
    diff,
  };
}

function isEmptyDroppableTurn(turn) {
  if (!turn) return true;
  if (isToolOnlyTurn(turn)) return false;
  const trimmed = String(turn.text ?? "").trim();
  if (trimmed) return false;
  if (Array.isArray(turn.attachments) && turn.attachments.length > 0) return false;
  if (Array.isArray(turn.artifacts) && turn.artifacts.length > 0) return false;
  if (turn.diff) return false;
  if (isNotificationTurn(turn, trimmed)) return false;
  return true;
}

export function buildStatusState(activeChat = null, statusOverride = null) {
  const src = statusOverride && typeof statusOverride === "object"
    ? statusOverride
    : activeChat && typeof activeChat === "object"
      ? activeChat
      : {};
  const isRunning = Boolean(
    src.isRunning ??
      src.is_running ??
      /^(?:running|streaming)$/i.test(String(src.status || "").trim())
  );
  return {
    isRunning,
    compacting: Boolean(src.compacting ?? false),
    timersRunning: Number(src.timersRunning ?? src.timers_running ?? src.running_timers_count ?? 0) || 0,
    subagentsRunning: Number(src.subagentsRunning ?? src.subagents_running ?? src.running_subagents_count ?? 0) || 0,
    tasksRunning:
      Number(
        src.tasksRunning ??
          src.tasks_running ??
          src.backgroundTasksRunning ??
          src.background_tasks_running ??
          src.running_background_tasks_count ??
          0
      ) || 0,
    activeGoals: Number(src.activeGoals ?? src.active_goals ?? src.active_goals_count ?? 0) || 0,
    blockedSubagents: Number(src.blockedSubagents ?? src.blocked_subagents ?? src.blocked ?? 0) || 0,
    waitingSubagents: Number(src.waitingSubagents ?? src.waiting_subagents ?? src.waiting_subagents_count ?? 0) || 0,
    toolSummary: redactInlineSecrets(String(src.toolSummary ?? src.tool_summary ?? src.running_summary ?? "").trim()),
    elapsed: String(src.elapsed ?? src.running_elapsed ?? "").trim(),
    statusSummary: redactInlineSecrets(String(src.statusSummary ?? src.status_summary ?? "").trim()),
  };
}

export function buildChatThreadState(activeChat, convTitleMap = null, activeConvId = "") {
  if (!activeChat || typeof activeChat !== "object" || activeChat.authenticated === false) {
    return null;
  }
  const rawTurns = Array.isArray(activeChat.turns) ? activeChat.turns : [];
  const normalizedTurns = [];
  const groupedArtifactAnchors = [];
  const seenArtifactKeys = new Set();

  for (let i = 0; i < rawTurns.length; i++) {
    const t = normalizeTurnForBridge(rawTurns[i], convTitleMap);
    if (!t || isEmptyDroppableTurn(t)) continue;
    normalizedTurns.push(t);
  }

  /* Extract artifacts attached to tool-only turns so they render inline after the merged row. */
  let groupIndex = 0;
  for (let i = 0; i < normalizedTurns.length; i++) {
    const t = normalizedTurns[i];
    if (!isToolOnlyTurn(t)) continue;
    const collected = [];
    const start = i;
    while (i < normalizedTurns.length && isToolOnlyTurn(normalizedTurns[i])) {
      const gt = normalizedTurns[i];
      if (Array.isArray(gt.artifacts) && gt.artifacts.length > 0) {
        for (const art of gt.artifacts) {
          const key = String(art.path || art.uri || art.title || art.name || "").trim();
          if (key && seenArtifactKeys.has(key)) continue;
          if (key) seenArtifactKeys.add(key);
          collected.push({
            title: redactInlineSecrets(String(art.title ?? art.name ?? "").trim()),
            summary: redactInlineSecrets(String(art.summary ?? art.description ?? "").trim()),
            path: String(art.path ?? art.uri ?? "").trim(),
          });
        }
        normalizedTurns[i] = { ...gt, artifacts: [] };
      }
      i++;
    }
    i--;
    if (collected.length > 0 && i >= start) {
      groupedArtifactAnchors.push({ groupIndex, artifacts: collected });
    }
    groupIndex++;
  }

  const threadArtifacts = [];
  if (Array.isArray(activeChat.artifacts)) {
    for (const art of activeChat.artifacts) {
      if (!art || typeof art !== "object") continue;
      const key = String(art.path || art.uri || art.title || art.name || "").trim();
      if (key && seenArtifactKeys.has(key)) continue;
      if (key) seenArtifactKeys.add(key);
      threadArtifacts.push({
        title: redactInlineSecrets(String(art.title ?? art.name ?? "").trim()),
        summary: redactInlineSecrets(String(art.summary ?? art.description ?? "").trim()),
        path: String(art.path ?? art.uri ?? "").trim(),
      });
    }
  }

  const status = buildStatusState(activeChat);
  const convId = String(activeConvId || activeChat.conversationId || activeChat.conversation_id || "").trim();

  return {
    state: {
      conversationId: convId,
      isRunning: status.isRunning,
      runningSummary: status.toolSummary,
      runningElapsed: status.elapsed,
      activeTurnIndex: Number.isFinite(Number(activeChat.activeTurnIndex)) ? Math.trunc(Number(activeChat.activeTurnIndex)) : -1,
      turns: normalizedTurns,
      steps: Array.isArray(activeChat.steps) ? activeChat.steps : [],
      artifacts: threadArtifacts,
      diff: extractDiffPayload(activeChat),
    },
    status,
    groupedArtifactAnchors,
  };
}

function findBalancedDivEnd(html, openStart) {
  const tagRe = /<\/?div\b[^>]*>/gi;
  tagRe.lastIndex = openStart;
  let depth = 0;
  let m;
  while ((m = tagRe.exec(html)) !== null) {
    if (m[0].startsWith("</")) {
      depth--;
      if (depth === 0) {
        return tagRe.lastIndex;
      }
    } else if (!m[0].endsWith("/>")) {
      depth++;
    }
  }
  return -1;
}

function injectGroupedArtifactCards(threadHtml, groupedArtifactAnchors) {
  if (!threadHtml || !Array.isArray(groupedArtifactAnchors) || groupedArtifactAnchors.length === 0) {
    return threadHtml;
  }
  const byGroup = new Map();
  for (const entry of groupedArtifactAnchors) {
    const cardsHtml = entry.artifacts.map((a) => renderArtifactCardHtml(a)).filter(Boolean).join("");
    if (cardsHtml) {
      byGroup.set(
        entry.groupIndex,
        `<div data-testid="turn-cards-container" class="flex flex-col py-1 gap-1.5">${cardsHtml}</div>`
      );
    }
  }
  if (byGroup.size === 0) return threadHtml;

  const openRe = /<div class="relative" data-step-index="\d+" data-turn-seq="\d+" data-worked-merged-count="\d+">/g;
  const insertions = [];
  let currentGroup = 0;
  let m;
  while ((m = openRe.exec(threadHtml)) !== null) {
    const endIdx = findBalancedDivEnd(threadHtml, m.index);
    if (endIdx < 0) break;
    const cards = byGroup.get(currentGroup);
    if (cards) {
      insertions.push({ at: endIdx, html: cards, group: currentGroup });
    }
    currentGroup++;
    openRe.lastIndex = endIdx;
  }

  let patched = threadHtml;
  const matchedGroups = new Set();
  for (let i = insertions.length - 1; i >= 0; i--) {
    const ins = insertions[i];
    patched = `${patched.slice(0, ins.at)}${ins.html}${patched.slice(ins.at)}`;
    matchedGroups.add(ins.group);
  }

  /* Fallback: append any unmatched artifact groups inside turn-cards-container before closing root div. */
  const leftovers = [];
  for (const [idx, html] of byGroup.entries()) {
    if (!matchedGroups.has(idx)) {
      leftovers.push(html);
    }
  }
  if (leftovers.length === 0) return patched;
  const closeIdx = patched.lastIndexOf("</div>");
  if (closeIdx < 0) return `${patched}${leftovers.join("")}`;
  return `${patched.slice(0, closeIdx)}${leftovers.join("")}${patched.slice(closeIdx)}`;
}

export function renderActiveChatHtmlBridge(activeChat, convTitleMap = null, activeConvId = "", opts = {}) {
  if (!activeChat || typeof activeChat !== "object") return "";
  if (opts?.authenticated === false || activeChat.authenticated === false) return "";

  const built = buildChatThreadState(activeChat, convTitleMap, activeConvId);
  if (!built) return "";

  const { state, status, groupedArtifactAnchors } = built;
  const hasTurns = state.turns.length > 0;
  const hasIdleStatus = !status.isRunning && Boolean(
    status.compacting ||
      status.timersRunning > 0 ||
      status.subagentsRunning > 0 ||
      status.tasksRunning > 0 ||
      status.activeGoals > 0 ||
      status.blockedSubagents > 0 ||
      status.waitingSubagents > 0 ||
      status.statusSummary
  );

  if (!hasTurns && !hasIdleStatus && state.artifacts.length === 0 && !state.diff && state.steps.length === 0) {
    return "";
  }

  let html = renderChatThreadTurnsHtml(state, opts);
  html = injectGroupedArtifactCards(html, groupedArtifactAnchors);

  if (hasIdleStatus) {
    const statusHtml = renderWaitingStatusHtml(status);
    if (statusHtml) {
      const closeIdx = html.lastIndexOf("</div>");
      if (closeIdx >= 0) {
        html = `${html.slice(0, closeIdx)}${statusHtml}${html.slice(closeIdx)}`;
      } else {
        html = `${html}${statusHtml}`;
      }
    }
  }

  return html;
}

export function buildComposerState(composerState = null) {
  if (!composerState || typeof composerState !== "object" || composerState.authenticated === false) {
    return {
      draftText: "",
      placeholder: "Ask anything, @ to mention, / for actions",
      modelLabel: "No Model Selected",
      modelSelected: false,
      permissionMode: "Turbo",
      projectName: "cantseegravity",
      environmentLabel: "Local Checkout",
      branchName: "",
      isRunning: false,
      isRecording: false,
      showScopeHeader: true,
      showSnowOverlay: true,
      showMic: true,
      includeSlotWrapper: true,
      contextFraction: 0,
      attachments: [],
    };
  }

  const rawModel = String(
    composerState.modelLabel ??
      composerState.model_label ??
      composerState.model ??
      composerState.active_model ??
      composerState.selected_model ??
      ""
  ).trim();
  const modelLabel = rawModel || "No Model Selected";
  const modelSelected =
    typeof composerState.modelSelected === "boolean"
      ? composerState.modelSelected
      : modelLabel !== "No Model Selected";

  return {
    draftText: redactInlineSecrets(String(composerState.draftText ?? composerState.draft_text ?? "")),
    placeholder: String(composerState.placeholder ?? "Ask anything, @ to mention, / for actions"),
    modelLabel,
    modelSelected,
    permissionMode: String(composerState.permissionMode ?? composerState.permission_mode ?? "Turbo"),
    projectName: String(composerState.projectName ?? composerState.project_name ?? composerState.project ?? "cantseegravity"),
    environmentLabel: String(composerState.environmentLabel ?? composerState.environment_label ?? "Local Checkout"),
    branchName: String(composerState.branchName ?? composerState.branch_name ?? composerState.branch ?? ""),
    isRunning: Boolean(composerState.isRunning ?? composerState.is_running ?? false),
    isRecording: Boolean(composerState.isRecording ?? composerState.is_recording ?? false),
    showScopeHeader: composerState.showScopeHeader === undefined ? true : Boolean(composerState.showScopeHeader),
    showSnowOverlay: composerState.showSnowOverlay === undefined ? true : Boolean(composerState.showSnowOverlay),
    showMic: composerState.showMic === undefined ? true : Boolean(composerState.showMic),
    includeSlotWrapper: composerState.includeSlotWrapper === undefined ? true : Boolean(composerState.includeSlotWrapper),
    contextFraction: Number(composerState.contextFraction ?? composerState.context_fraction ?? 0) || 0,
    attachments: Array.isArray(composerState.attachments) ? composerState.attachments : [],
  };
}

export function renderComposerBridge(composerState = null) {
  return renderComposerHtml(buildComposerState(composerState));
}

/* Framed binary bundle layout (big-endian header):
 *   [0..3]   "CSGB"
 *   [4]      version (1)
 *   [5]      flags (bit 0 = authenticated)
 *   [6..9]   uint32 chatBuffer byteLength
 *   [10..13] uint32 statusBuffer byteLength
 *   [14..17] uint32 composerBuffer byteLength
 *   [18..]   chatBuffer | statusBuffer | composerBuffer
 */
export function encodeChatSsrBinary(activeChat = null, statusState = null, composerState = null) {
  const authenticated = Boolean(
    activeChat && typeof activeChat === "object" && activeChat.authenticated !== false
  );

  const built = authenticated ? buildChatThreadState(activeChat) : null;
  const chatInput = built
    ? built.state
    : {
        conversationId: "",
        isRunning: false,
        runningSummary: "",
        runningElapsed: "",
        activeTurnIndex: -1,
        turns: [],
        steps: [],
        artifacts: [],
        diff: null,
      };
  const statusInput = authenticated
    ? buildStatusState(activeChat, statusState)
    : { isRunning: false, compacting: false, timersRunning: 0, subagentsRunning: 0, tasksRunning: 0, activeGoals: 0, blockedSubagents: 0, waitingSubagents: 0, toolSummary: "", elapsed: "", statusSummary: "" };
  const composerInput = buildComposerState(authenticated ? composerState : null);

  const chatBuffer = encodeBinaryChatThreadState(chatInput);
  const statusBuffer = encodeBinaryStatusState(statusInput);
  const composerBuffer = encodeComposerState(composerInput);

  const totalBytes =
    BUNDLE_HEADER_BYTES +
    chatBuffer.byteLength +
    statusBuffer.byteLength +
    composerBuffer.byteLength;
  const bundleBuffer = new ArrayBuffer(totalBytes);
  const view = new DataView(bundleBuffer);
  const out = new Uint8Array(bundleBuffer);

  view.setUint8(0, BUNDLE_MAGIC_0);
  view.setUint8(1, BUNDLE_MAGIC_1);
  view.setUint8(2, BUNDLE_MAGIC_2);
  view.setUint8(3, BUNDLE_MAGIC_3);
  view.setUint8(4, BUNDLE_VERSION);
  view.setUint8(5, authenticated ? FLAG_AUTHENTICATED : 0);
  view.setUint32(6, chatBuffer.byteLength, false);
  view.setUint32(10, statusBuffer.byteLength, false);
  view.setUint32(14, composerBuffer.byteLength, false);

  let offset = BUNDLE_HEADER_BYTES;
  out.set(new Uint8Array(chatBuffer), offset);
  offset += chatBuffer.byteLength;
  out.set(new Uint8Array(statusBuffer), offset);
  offset += statusBuffer.byteLength;
  out.set(new Uint8Array(composerBuffer), offset);

  return {
    authenticated,
    chatBuffer,
    statusBuffer,
    composerBuffer,
    bundleBuffer,
  };
}

export function decodeChatSsrBinary(input) {
  let bytes;
  if (input instanceof ArrayBuffer) {
    bytes = new Uint8Array(input);
  } else if (ArrayBuffer.isView(input)) {
    bytes = new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
  } else {
    throw new TypeError("Expected ArrayBuffer or ArrayBufferView");
  }
  if (bytes.byteLength < BUNDLE_HEADER_BYTES) {
    throw new RangeError(`Binary SSR bundle too short: ${bytes.byteLength} < ${BUNDLE_HEADER_BYTES}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    view.getUint8(0) !== BUNDLE_MAGIC_0 ||
    view.getUint8(1) !== BUNDLE_MAGIC_1 ||
    view.getUint8(2) !== BUNDLE_MAGIC_2 ||
    view.getUint8(3) !== BUNDLE_MAGIC_3
  ) {
    throw new Error("Invalid binary SSR bundle magic");
  }
  const version = view.getUint8(4);
  if (version !== BUNDLE_VERSION) {
    throw new Error(`Unsupported binary SSR bundle version: ${version}`);
  }
  const flags = view.getUint8(5);
  const chatLen = view.getUint32(6, false);
  const statusLen = view.getUint32(10, false);
  const composerLen = view.getUint32(14, false);
  if (BUNDLE_HEADER_BYTES + chatLen + statusLen + composerLen > bytes.byteLength) {
    throw new RangeError("Truncated binary SSR bundle payload");
  }

  let offset = BUNDLE_HEADER_BYTES;
  const chatSlice = bytes.slice(offset, offset + chatLen).buffer;
  offset += chatLen;
  const statusSlice = bytes.slice(offset, offset + statusLen).buffer;
  offset += statusLen;
  const composerSlice = bytes.slice(offset, offset + composerLen).buffer;

  return {
    authenticated: (flags & FLAG_AUTHENTICATED) !== 0,
    chat: decodeBinaryChatThreadState(chatSlice),
    status: decodeBinaryStatusState(statusSlice),
    composer: decodeComposerState(composerSlice),
  };
}
