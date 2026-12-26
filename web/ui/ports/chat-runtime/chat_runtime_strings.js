/*
 * Verbatim Chat UI Strings, i18n Plumbing, Thinking & Board Read Formatters.
 * Mirrored 1:1 with src/uikit/ports/chat-runtime/csg_chat_runtime_strings.{h,c}
 * and grounded verbatim in parity/assets/fetched/i18n/en.json +
 * parity/reverse/bundles/main.js.
 */

export const CSG_CR_I18N_TABLE = Object.freeze({
  "5961430860466365337": { message: "Thinking for $SECONDS$s", placeholders: ["$SECONDS$"], anchor: "parity/assets/fetched/i18n/en.json + main.js:17333 @8759124" },
  "184321626656491481":  { message: "Thought for $SECONDS$s", placeholders: ["$SECONDS$"], anchor: "parity/assets/fetched/i18n/en.json + main.js:17335 @8759992" },
  "5986706563355331562": { message: "Thought for $SECONDS$s", placeholders: ["$SECONDS$"], anchor: "parity/assets/fetched/i18n/en.json + main.js:20418 @10398001" },
  "5616474916237565935": { message: "Thought Process", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17335 @8760077" },
  "1715365591390494222": { message: "Thinking", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17333 @8759124" },
  "5084183440964019973": { message: "Thinking", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17419" },
  "4398576299636677171": { message: "Thinking...", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "1510378428836716751": { message: "Working", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:21863 @11185725" },
  "3060848682493156719": { message: "Working", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17415" },
  "351855083873881237":  { message: "Working", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17419" },
  "6285340128130746550": { message: "Working", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17425" },
  "3982753367758033611": { message: "Compacting", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17415" },
  "1804094464324927487": { message: "Loading", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "1499488466043996713": { message: "Exploring", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17418" },
  "444463050104176356":  { message: "Reading $FILE_NAME$", placeholders: ["$FILE_NAME$"], anchor: "parity/assets/fetched/i18n/en.json + main.js:17415" },
  "1362565822313768080": { message: "Editing $FILE_NAME$", placeholders: ["$FILE_NAME$"], anchor: "parity/assets/fetched/i18n/en.json + main.js:17415" },
  "5344460547969375035": { message: "Listing $DIR_NAME$", placeholders: ["$DIR_NAME$"], anchor: "parity/assets/fetched/i18n/en.json + main.js:17415" },
  "1630700442276731330": { message: "Searching $QUERY$", placeholders: ["$QUERY$"], anchor: "parity/assets/fetched/i18n/en.json + main.js:17416" },
  "7653976957517352631": { message: "Running command", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17417" },
  "6642664479827920620": { message: "Waiting for your approval", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17425" },
  "1073504676314081741": { message: "The agent is waiting for your input.", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "1669312866762993269": { message: "Open the Swarm UI", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17429" },
  "1706926987114829126": { message: "Done", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17338" },
  "876395495410708664":  { message: "Done", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17420" },
  "1286420360117702189": { message: "Needs attention", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "2523340164201153457": { message: "Stopped", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "1646091546301905364": { message: "Interrupted", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:13576 @6788974" },
  "2997875595118291487": { message: "Canceled", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:19098" },
  "214778133676160632":  { message: "Canceling", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "8311123240950789795": { message: "Interrupted $TARGET$", placeholders: ["$TARGET$"], anchor: "parity/assets/fetched/i18n/en.json" },
  "8609837883471196822": { message: "Canceled $TARGET$", placeholders: ["$TARGET$"], anchor: "parity/assets/fetched/i18n/en.json" },
  "2770633610190571954": { message: "Rejected $TARGET$", placeholders: ["$TARGET$"], anchor: "parity/assets/fetched/i18n/en.json" },
  "1222031105569584800": { message: "Retry", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "2996161147178450203": { message: "Model unavailable, retrying", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "8550879414525448054": { message: "Model unavailable, retrying in $SECONDS$s", placeholders: ["$SECONDS$"], anchor: "parity/assets/fetched/i18n/en.json" },
  "1019150642576292866": { message: "Queue message", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "10128459085776862":   { message: "Collapse queued messages", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "1570193596923998520": { message: "Expand queued messages", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "176378254663262361":  { message: "Copy", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:7253" },
  "105735402892621864":  { message: "Copied", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "1226809985144743836": { message: "Copied to clipboard", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "1303304711883279162": { message: "Copy as Markdown", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "5737950895296291755": { message: "Good response", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17824 @9014413" },
  "8705735556621973123": { message: "Bad response", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:17825 @9014462" },
  "1733546387306644701": { message: "Ask anything, @ to mention, / for actions", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:21053 @10753888" },
  "8880159908762581219": { message: "Ask anything, @ to mention", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json + main.js:21053" },
  "1063859537915599685": { message: "Add a message...", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" },
  "7750169325626533962": { message: "Failed", placeholders: [], anchor: "parity/assets/fetched/i18n/en.json" }
});

/* Chrome i18n.getMessage lookup + interpolation; returns "" on missing key */
export function getChatMessage(key, substitutions = []) {
  const entry = CSG_CR_I18N_TABLE[String(key)];
  if (!entry) return "";
  const subs = Array.isArray(substitutions) ? substitutions : [substitutions];
  let out = entry.message;
  for (let i = 0; i < entry.placeholders.length; i++) {
    if (subs[i] !== undefined) {
      out = out.replace(entry.placeholders[i], String(subs[i]));
    }
  }
  return out;
}

/* Exact fqd logic from parity/reverse/bundles/main.js:17333 @8759124 */
export function formatThinkingLive(elapsedSec) {
  if (typeof elapsedSec === "number" && elapsedSec >= 0) {
    return getChatMessage("5961430860466365337", [String(Math.max(1, Math.floor(elapsedSec)))]);
  }
  return getChatMessage("1715365591390494222");
}

/* Exact gqd logic from parity/reverse/bundles/main.js:17335 @8759992 */
export function formatThoughtDone(durationSec) {
  if (typeof durationSec === "number" && Number.isFinite(durationSec)) {
    return getChatMessage("184321626656491481", [String(Math.max(1, Math.floor(durationSec)))]);
  }
  return getChatMessage("5616474916237565935");
}

/* Exact dtd logic from parity/reverse/bundles/main.js:17421 */
export function formatElapsedHms(elapsedMs) {
  const b = Math.max(0, Math.floor(elapsedMs / 1000));
  const h = Math.floor(b / 3600);
  const m = Math.floor((b % 3600) / 60);
  const s = b % 60;
  return h > 0 ? `${h}h ${m}m ${s}s` : m > 0 ? `${m}m ${s}s` : `${s}s`;
}

/*
 * Board read summary helper for local callers (main.js:17428 is ltd(a) checking
 * read_board/post_message aggregationKey; upstream renders server-provided
 * generic step title/titleParts via jzd.generic at main.js:17799-17800).
 */
export function formatReadBoard(count, source = "board") {
  const n = Math.max(0, Math.floor(Number(count || 0)));
  const src = source || "board";
  return `Read ${n} ${n === 1 ? "message" : "messages"} from ${src}`;
}

/* Exact hzd/izd/jzd tool summaries from parity/reverse/bundles/main.js:17793-17800 */
export function formatToolSummary(kind, arg1 = "", arg2 = "") {
  switch (kind) {
    case "plannerResponse": return arg1 || null;
    case "notifyUser": return arg1 || null;
    case "taskBoundary": {
      const s = typeof arg1 === "string" ? arg1.trim() : "";
      return s || null;
    }
    case "grepSearch": return arg1 ? `Searched for "${arg1}"` : "Searched files";
    case "find": return arg1 ? `Searched for files: ${arg1}` : "Searched for files";
    case "codeSearch": return arg1 ? `Code search: "${arg1}"` : "Code search";
    case "internalSearch": return arg1 ? `Internal search: "${arg1}"` : "Internal search";
    case "listDirectory": return `Listed directory ${arg1 || "<unknown>"}`;
    case "browserSubagent": return arg1 ? `Browser task: "${arg1}"` : "Browser task";
    case "openBrowserUrl": return arg1 ? `Opened browser: ${arg1}` : "Opened browser";
    case "readUrlContent": return arg1 ? `Read URL: ${arg1}` : "Read URL";
    case "viewFile": return arg2 ? `Viewed ${arg1}:${arg2}` : `Viewed ${arg1}`;
    case "runCommand":
      if (arg1 && arg2) return `Ran command: ${arg1} (\`${arg2}\`)`;
      if (arg2) return `Ran command: \`${arg2}\``;
      return "Ran command";
    case "createFile": return `Created ${arg1}`;
    case "deleteFile": return `Deleted ${arg1}`;
    case "codeAction": return arg1 ? `Edited ${arg1}` : null;
    case "invokeSubagent": return arg1 ? `Invoked subagent: ${arg1}` : "Invoked subagent";
    case "searchWeb": return arg1 ? `Searched web: "${arg1}"` : "Searched web";
    case "gitCommit": return "Git commit";
    case "generateImage": return arg1 ? `Generated image: "${arg1}"` : "Generated image";
    case "mcpTool":
      if (arg1 && arg2) return `Used MCP tool: ${arg1}/${arg2}`;
      if (arg1) return `Used MCP tool: ${arg1}`;
      return "Used MCP tool";
    case "generic":
      if (arg1 && arg2) return `${arg2} ${arg1}`;
      if (arg1) return String(arg1);
      if (arg2) return `Used tool: ${arg2}`;
      return "Used tool";
    case "errorMessage": {
      if (arg1 === null || arg1 === false) return "Error";
      const opts = (arg2 && typeof arg2 === "object") ? arg2 : { errorId: arg2 || "" };
      const msg = String(arg1 || "The agent has encountered an internal error.");
      const prefix = opts.errorCodePrefix
        ? `Error ${opts.errorCodePrefix}`
        : (/^error[:\s]/i.test(msg) ? "" : "Error: ");
      const out = `${prefix}${msg}`;
      return opts.errorId ? `${out} (Error ID: ${opts.errorId})` : out;
    }
    default:
      return String(kind || "");
  }
}

/* Verbatim thinking collapsible DOM descriptor matching main.js:17335-17336 */
export const CSG_THINKING_DOM_SPEC = Object.freeze({
  triggerTestId: "thinking-collapsible-trigger",
  contentTestId: "thinking-collapsible-content",
  toolGroupTestId: "tool-group-collapsible",
  toolGroupElapsedTestId: "tool-group-elapsed",
  ephemeralStatusTestId: "ephemeral-tool-status",
  agentLoadingTestId: "agent-loading",
  remoteSwarmPillTestId: "remote-swarm-board-pill",
  maxHeightPx: 200,
  toolGroupMaxHeightPx: 500
});
