/*
 * Verbatim chat i18n string table & formatter (web/ui/chat/chat_i18n.js).
 * Every key and template string is copied byte-for-byte from
 * parity/assets/fetched/i18n/en.json (7,577 total keys) and
 * parity/reverse/bundles/main.js (ctd/btd/wsd/fqd/itd).
 * Zero npm, zero bundler, pure ES module.
 */

export const CHAT_I18N_TOTAL_KEYS = 7577;

export const CHAT_I18N_EN = Object.freeze({
  /* Thinking & Thought status (main.js @8759124, @8759992) */
  "1715365591390494222": "Thinking",
  "5084183440964019973": "Thinking",
  "5961430860466365337": "Thinking for $SECONDS$s",
  "184321626656491481":  "Thought for $SECONDS$s",
  "5616474916237565935": "Thought Process",

  /* Streaming & run status (main.js @11185725, @8807978) */
  "1510378428836716751": "Working",
  "351855083873881237":  "Working",
  "6285340128130746550": "Working",
  "6642664479827920620": "Waiting for your approval",
  "1646091546301905364": "Interrupted",
  "2626752036840937644": "Cancelled",

  /* Message actions & feedback (main.js @4435323, @7331970, @8946683, @8992645, @10231748) */
  "176378254663262361":  "Copy",
  "105735402892621864":  "Copied",
  "1226809985144743836": "Copied to clipboard",
  "1457115410013470060": "Copy Path",
  "6349591039363328137": "Fork Conversation",
  "6306581323244284845": "Creating Fork...",
  "5351701614056809666": "Good Response",
  "2873013010102492996": "Bad Response",
  "1794813676892591045": "Undo",
  "1870994163042487474": "Undo to Here",
  "2138998215072921906": "Undo to this point",
  "1222031105569584800": "Retry",

  /* Scroll & navigation (main.js @4113385) */
  "9183233069783933578": "Scroll to Bottom",
  "3272544269095125796": "Scroll to Top",

  /* Empty state & connection banner (main.js @14083963, en.json) */
  "2438941963566848969": "Welcome back, $FIRST_NAME$. Where should we pick up?",
  "1586086206994559217": "Welcome back. Where should we pick up?",
  "4975207438549689889": "Lost connection to the language server. Agent features may not work.",
  "1669312866762993269": "Open the Swarm UI",

  /* Queued & older messages */
  "3376659492023439123": "Queued Messages",
  "1022545197366908167": "Couldn't load older messages, retry, showing $CURRENT_LENGTH$ of $TOTAL_LENGTH$"
});

/**
 * Resolves a chrome.i18n message key with $PLACEHOLDER$ substitution.
 * Fallback: returns key verbatim if missing (matches chrome.i18n.getMessage fallback contract).
 */
export function getChatMessage(key, subs = null) {
  const tpl = CHAT_I18N_EN[String(key)];
  if (tpl === undefined) return String(key);
  if (!subs) return tpl;
  if (Array.isArray(subs)) {
    let idx = 0;
    return tpl.replace(/\$[A-Z0-9_]+\$/g, () => (idx < subs.length ? String(subs[idx++]) : ""));
  }
  return tpl.replace(/\$([A-Z0-9_]+)\$/g, (_, name) =>
    subs[name] !== undefined ? String(subs[name]) : `$${name}$`
  );
}

/**
 * Exact Antigravity Thinking / Thought label formatter (main.js @8759124, @8759992).
 */
export function formatThinkingLabel({ isRunning = false, seconds = null } = {}) {
  if (isRunning) {
    if (typeof seconds === "number" && seconds >= 0) {
      return getChatMessage("5961430860466365337", [String(Math.max(1, Math.round(seconds)))]);
    }
    return getChatMessage("1715365591390494222");
  }
  if (typeof seconds === "number" && seconds > 0) {
    return getChatMessage("184321626656491481", [String(Math.max(1, Math.round(seconds)))]);
  }
  return getChatMessage("5616474916237565935");
}

/**
 * Exact Antigravity Scroll to Bottom label formatter (main.js @4113385).
 */
export function formatScrollToBottomLabel(unreadCount = 0) {
  if (typeof unreadCount === "number" && unreadCount > 0) {
    return `Scroll to Bottom (${unreadCount} unread)`;
  }
  return getChatMessage("9183233069783933578");
}

/**
 * Exact board-read / swarm tool status formatter (read_board / post_message).
 */
export function formatBoardReadStatus(count, source = "board") {
  const n = Math.max(0, Number(count) || 0);
  const noun = n === 1 ? "message" : "messages";
  return `Read ${n} ${noun} from ${source || "board"}`;
}
