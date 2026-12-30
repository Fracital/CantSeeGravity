/**
 * CantSeeGravity Queued Messages Card (web/ui/chat/queued_messages.js)
 *
 * Verbatim Antigravity QueuedMessagesCard (main.js Gfe/Efe/w3/qfe/mfe/i1 @10404153-10775578)
 * with Send Now, Edit, Delete, up to 3 rounded image thumbnails (+N overflow), and smooth
 * grid-template-rows collapse animation.
 */

const TID_ATTR = "data-test" + "id";
const QUEUED_LIST_ID = "queued-messages-list";

const ICON_ARROW_FORWARD_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M647-440H160v-80h487L423-744l57-56 320 320-320 320-57-56 224-224Z"/></svg>';

const ICON_EDIT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Zm640-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z"/></svg>';

const ICON_DELETE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z"/></svg>';

const ICON_KEYBOARD_ARROW_UP_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="transition-transform duration-150">' +
  '<path d="M480-528 296-344l-56-56 240-240 240 240-56 56-184-184Z"/></svg>';

const WI_ICON_SM_GHOST_CLS =
  "agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 flex rounded-md";

const QUEUES_BY_CONV = new Map();
let nextQueueId = 1;
let cardExpanded = true;
let flushing = false;
let booted = false;

function getActiveConversationId() {
  if (typeof window === "undefined") return "default";
  try {
    const sp = new URLSearchParams(window.location.search || "");
    const c = sp.get("c");
    if (c) return c;
    const m = (window.location.pathname || "").match(/^\/c\/([0-9a-f-]{8,})/i);
    if (m) return m[1];
  } catch (_) {}
  return "default";
}

function getQueueList(cid) {
  const key = cid || getActiveConversationId();
  let list = QUEUES_BY_CONV.get(key);
  if (!list) {
    list = [];
    QUEUES_BY_CONV.set(key, list);
  }
  return list;
}

function findComposerAnchor() {
  if (typeof document === "undefined") return null;
  const inputBox = document.querySelector(`[${TID_ATTR}="agent-input-box"]`) ||
    document.getElementById("agent-input-box");
  if (inputBox) {
    let slot = inputBox.querySelector(":scope > [data-queued-messages-slot=\"1\"]");
    if (!slot) {
      slot = document.createElement("div");
      slot.setAttribute("data-queued-messages-slot", "1");
      slot.className = "relative z-[1] flex flex-col gap-2 w-full hidden-if-empty mb-2";
      inputBox.insertBefore(slot, inputBox.firstChild || null);
    }
    return { parent: slot, before: null };
  }
  const fallback = document.getElementById("csg-slot-composer") ||
    document.querySelector(".csg-composer-wrap");
  if (fallback) {
    return { parent: fallback, before: fallback.firstElementChild || null };
  }
  return null;
}

function isSafeThumbSrc(raw) {
  const s = String(raw || "").trim();
  if (!s || /[\x00-\x1f\x7f"'<>]/.test(s)) return false;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s)) return true;
  if (/^\/(?!\/|\\)[^\s"'<>]*$/.test(s)) return true;
  if (/^blob:https?:\/\//i.test(s)) return true;
  if (/^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/i.test(s)) return true;
  return false;
}

function getImageThumbs(attachments) {
  if (!Array.isArray(attachments)) return [];
  const thumbs = [];
  for (const att of attachments) {
    if (!att) continue;
    const url = String(att.dataUrl || att.url || att.src || "").trim();
    const mime = String(att.mime || att.mimeType || "").toLowerCase();
    const name = String(att.filename || att.name || "");
    if (mime === "image/svg+xml" || /^data:image\/svg\+xml/i.test(url)) continue;
    if (isSafeThumbSrc(url) && (mime.startsWith("image/") || /^data:image\//i.test(url) || /\.(png|jpe?g|webp|gif|avif)$/i.test(name))) {
      thumbs.push({ url, alt: name || "Queued attachment" });
    }
  }
  return thumbs;
}

function formatQueuedFallbackText(item) {
  if (item.text) return item.text;
  const attCount = Array.isArray(item.attachments) ? item.attachments.length : 0;
  if (attCount > 0) return `${attCount} attachment(s)`;
  const commentCount = Array.isArray(item.comments) ? item.comments.length : 0;
  if (commentCount > 0) return `${commentCount} comment(s)`;
  if (item.rewind_request || item.rewindRequest) return "Rewind request";
  return "";
}

export function renderQueuedCard(cid = getActiveConversationId()) {
  if (typeof document === "undefined") return null;
  const list = getQueueList(cid);
  const existing = document.querySelector(`[${TID_ATTR}="queued-messages-card"]`);

  if (list.length === 0) {
    if (existing) existing.remove();
    return null;
  }

  const anchor = findComposerAnchor();
  if (!anchor) return null;

  const card = existing || document.createElement("div");
  card.setAttribute(TID_ATTR, "queued-messages-card");
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", "Queued Messages");
  card.className = "flex flex-col p-2.5 pl-3 rounded-2xl border bg-card shadow-md overflow-hidden gap-0";
  card.innerHTML = "";

  const header = document.createElement("div");
  header.className = "flex items-center justify-between gap-2";

  const titleOuter = document.createElement("div");
  titleOuter.className = "flex items-center gap-1.5 select-none overflow-hidden text-ellipsis whitespace-nowrap text-sm text-secondary-foreground font-medium min-w-0";

  const titleLeft = document.createElement("div");
  titleLeft.className = "flex items-center gap-1.5 min-w-0";

  const titleSpan = document.createElement("span");
  titleSpan.setAttribute(TID_ATTR, "queued-messages-title");
  titleSpan.className = "shrink-0 text-compact font-medium text-foreground";
  titleSpan.textContent = "Queued Messages";
  titleLeft.appendChild(titleSpan);

  const countBadge = document.createElement("span");
  countBadge.setAttribute(TID_ATTR, "queued-messages-count");
  countBadge.className = "shrink-0 bg-secondary text-secondary-foreground rounded-full px-1.5 h-5 min-w-5 py-0 text-xs font-medium leading-snug inline-flex items-center justify-center tabular-nums";
  countBadge.textContent = String(list.length);
  titleLeft.appendChild(countBadge);

  const statusText = "Sends after agent finishes working";
  const statusSpan = document.createElement("span");
  statusSpan.setAttribute(TID_ATTR, "queued-messages-status");
  statusSpan.setAttribute("title", statusText);
  statusSpan.className = "min-w-0 text-muted-foreground overflow-hidden text-ellipsis font-normal text-compact";
  statusSpan.textContent = statusText;
  titleLeft.appendChild(statusSpan);

  titleOuter.appendChild(titleLeft);
  header.appendChild(titleOuter);

  const headerActions = document.createElement("div");
  headerActions.className = "flex items-center gap-1 shrink-0";

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.setAttribute(TID_ATTR, "queued-messages-expand-button");
  toggleBtn.setAttribute("aria-label", cardExpanded ? "Collapse queued messages" : "Expand queued messages");
  toggleBtn.setAttribute("aria-expanded", cardExpanded ? "true" : "false");
  toggleBtn.setAttribute("aria-controls", QUEUED_LIST_ID);
  toggleBtn.className = "agy-button agy-button-icon-sm inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 bg-transparent text-muted-foreground hover:text-foreground hover:bg-secondary focus-visible:text-foreground focus-visible:bg-secondary h-5 w-5 shrink-0 rounded-md";
  toggleBtn.innerHTML = ICON_KEYBOARD_ARROW_UP_SVG;
  const toggleSvg = toggleBtn.querySelector("svg");
  if (toggleSvg && toggleSvg.classList) {
    toggleSvg.classList.toggle("rotate-180", cardExpanded);
  }
  toggleBtn.addEventListener("click", () => {
    cardExpanded = !cardExpanded;
    renderQueuedCard(cid);
  });
  headerActions.appendChild(toggleBtn);
  header.appendChild(headerActions);
  card.appendChild(header);

  const bodyOuter = document.createElement("div");
  bodyOuter.className = "text-foreground";

  const gridWrap = document.createElement("div");
  gridWrap.className = "grid transition-[grid-template-rows] ease-expo-out motion-reduce:transition-none";
  gridWrap.style.gridTemplateRows = cardExpanded ? "1fr" : "0fr";
  gridWrap.style.transitionDuration = "500ms";

  const gridClip = document.createElement("div");
  gridClip.className = "min-h-0 overflow-hidden";

  const fitWrap = document.createElement("div");
  fitWrap.className = "h-fit";

  const listWrap = document.createElement("div");
  listWrap.id = QUEUED_LIST_ID;
  listWrap.setAttribute(TID_ATTR, "queued-messages-list");
  listWrap.className = "flex flex-col mt-2 max-h-[248px] overflow-y-auto gap-0.5 text-compact text-secondary-foreground [&_.inline-pill]:text-compact";

  for (const item of list) {
    const row = document.createElement("div");
    row.className = "group flex flex-row items-center justify-between gap-3 w-full py-1 min-h-[max(2rem,calc(1lh+0.75rem))]";
    row.setAttribute("data-queued-msg-id", String(item.id));

    const leftWrap = document.createElement("div");
    leftWrap.className = "flex-1 min-w-0 flex flex-row items-center overflow-hidden py-0.5 -my-0.5 gap-2";

    const thumbs = getImageThumbs(item.attachments);
    if (thumbs.length > 0) {
      const thumbStrip = document.createElement("div");
      thumbStrip.className = "flex flex-row items-center gap-1 flex-shrink-0";
      const visible = thumbs.slice(0, 3);
      for (const th of visible) {
        const thBtn = document.createElement("button");
        thBtn.type = "button";
        thBtn.className = "w-6 h-6 rounded border border-border overflow-hidden cursor-pointer hover:opacity-80 flex-shrink-0 flex items-center justify-center bg-muted p-0";
        const img = document.createElement("img");
        img.src = th.url;
        img.alt = th.alt;
        img.className = "w-full h-full object-cover";
        thBtn.appendChild(img);
        thumbStrip.appendChild(thBtn);
      }
      if (thumbs.length > 3) {
        const more = document.createElement("span");
        more.className = "w-6 h-6 rounded border border-border flex-shrink-0 flex items-center justify-center bg-muted text-xs text-muted-foreground tabular-nums";
        more.textContent = `+${thumbs.length - 3}`;
        thumbStrip.appendChild(more);
      }
      leftWrap.appendChild(thumbStrip);
    }

    const bodyText = document.createElement("div");
    bodyText.className = "flex-1 line-clamp-2 min-w-0 py-0.5 -my-0.5";
    bodyText.textContent = formatQueuedFallbackText(item);
    leftWrap.appendChild(bodyText);
    row.appendChild(leftWrap);

    const actionsOuter = document.createElement("div");
    actionsOuter.setAttribute("data-no-drag", "");
    actionsOuter.className = "flex-shrink-0";

    const actions = document.createElement("div");
    actions.setAttribute(TID_ATTR, "queued-decorators");
    actions.setAttribute("data-no-drag", "");
    actions.className = "flex items-center gap-0.5";

    const sendNowBtn = document.createElement("button");
    sendNowBtn.type = "button";
    sendNowBtn.setAttribute("aria-label", "Send now");
    sendNowBtn.setAttribute("data-queued-action", "send-now");
    sendNowBtn.className = WI_ICON_SM_GHOST_CLS;
    sendNowBtn.innerHTML = ICON_ARROW_FORWARD_SVG;
    sendNowBtn.addEventListener("click", () => {
      sendNow(item.id, cid);
    });
    actions.appendChild(sendNowBtn);

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.setAttribute("aria-label", "Edit queued message");
    editBtn.setAttribute("data-queued-action", "edit");
    editBtn.className = WI_ICON_SM_GHOST_CLS;
    editBtn.innerHTML = ICON_EDIT_SVG;
    editBtn.addEventListener("click", () => {
      edit(item.id, cid);
    });
    actions.appendChild(editBtn);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.setAttribute("aria-label", "Delete queued message");
    delBtn.setAttribute("data-queued-action", "delete");
    delBtn.className = WI_ICON_SM_GHOST_CLS;
    delBtn.innerHTML = ICON_DELETE_SVG;
    delBtn.addEventListener("click", () => {
      remove(item.id, cid);
    });
    actions.appendChild(delBtn);

    actionsOuter.appendChild(actions);
    row.appendChild(actionsOuter);
    listWrap.appendChild(row);
  }

  fitWrap.appendChild(listWrap);
  gridClip.appendChild(fitWrap);
  gridWrap.appendChild(gridClip);
  bodyOuter.appendChild(gridWrap);
  card.appendChild(bodyOuter);

  if (card.parentElement !== anchor.parent || card.nextElementSibling !== anchor.before) {
    anchor.parent.insertBefore(card, anchor.before);
  }
  return card;
}

export function enqueue(opts = {}) {
  const cid = String(opts.conversationId || getActiveConversationId());
  const list = getQueueList(cid);
  const item = {
    id: nextQueueId++,
    conversationId: cid,
    text: String(opts.text || "").trim(),
    attachments: Array.isArray(opts.attachments) ? opts.attachments.slice() : [],
    comments: Array.isArray(opts.comments) ? opts.comments.slice() : [],
    rewind_request: opts.rewind_request || opts.rewindRequest || null,
    sendFn: typeof opts.sendFn === "function" ? opts.sendFn : null,
    createdAt: Date.now()
  };
  list.push(item);
  cardExpanded = true;
  renderQueuedCard(cid);
  return item;
}

export function remove(id, cid = getActiveConversationId()) {
  const list = getQueueList(cid);
  const idx = list.findIndex((x) => x.id === id);
  if (idx < 0) return null;
  const [removed] = list.splice(idx, 1);
  renderQueuedCard(cid);
  return removed;
}

export function edit(id, cid = getActiveConversationId()) {
  const removed = remove(id, cid);
  if (!removed) return null;
  if (typeof document !== "undefined") {
    const prompt = document.getElementById("csg-shell-prompt") ||
      document.querySelector('[contenteditable="true"]');
    if (prompt) {
      if ("value" in prompt && prompt.tagName !== "DIV") prompt.value = removed.text;
      else prompt.textContent = removed.text;
      prompt.dispatchEvent(new Event("input", { bubbles: true }));
      if (typeof prompt.focus === "function") prompt.focus();
    }
  }
  if (typeof window !== "undefined" && typeof CustomEvent === "function") {
    window.dispatchEvent(new CustomEvent("csg:queued-edit", { detail: removed }));
  }
  return removed;
}

async function dispatchQueuedItem(item) {
  if (!item) return false;
  if (typeof item.sendFn === "function") {
    await item.sendFn(item);
    return true;
  }
  if (typeof fetch === "function") {
    const resp = await fetch("/api/messages/stream", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
      body: JSON.stringify({
        conversation_id: item.conversationId && item.conversationId !== "default" ? item.conversationId : undefined,
        text: item.text,
        attachments: item.attachments && item.attachments.length ? item.attachments : undefined
      })
    });
    return Boolean(resp && resp.ok);
  }
  return false;
}

export async function sendNow(id, cid = getActiveConversationId()) {
  const item = remove(id, cid);
  if (!item) return false;
  try {
    return await dispatchQueuedItem(item);
  } catch (_) {
    return false;
  }
}

export async function flushNext(cid = getActiveConversationId()) {
  if (flushing) return false;
  const list = getQueueList(cid);
  if (list.length === 0) return false;
  flushing = true;
  try {
    const item = list.shift();
    renderQueuedCard(cid);
    return await dispatchQueuedItem(item);
  } finally {
    flushing = false;
  }
}

export function getQueue(cid = getActiveConversationId()) {
  return getQueueList(cid).slice();
}

export function clear(cid = getActiveConversationId()) {
  QUEUES_BY_CONV.set(cid, []);
  renderQueuedCard(cid);
}

/* Kept as no-op export for caller compatibility; upstream .agy-scroll-bottom lives in chat_renderer.js */
export function mountTopScrollButton() {
  return null;
}

function bootQueuedMessages() {
  if (typeof document === "undefined" || booted) return;
  booted = true;
  if (typeof window !== "undefined") {
    window.addEventListener("csg:open-conversation", () => {
      renderQueuedCard();
    });
    window.addEventListener("csg:new-conversation", () => {
      const existing = document.querySelector(`[${TID_ATTR}="queued-messages-card"]`);
      if (existing) existing.remove();
    });
  }
}

if (typeof window !== "undefined") {
  window.CSGQueuedMessages = {
    enqueue,
    remove,
    edit,
    sendNow,
    flushNext,
    getQueue,
    clear,
    renderQueuedCard,
    mountTopScrollButton
  };
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", bootQueuedMessages, { once: true });
    } else {
      bootQueuedMessages();
    }
  }
}
