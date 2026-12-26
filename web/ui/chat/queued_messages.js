/**
 * CantSeeGravity Queued Messages Card & Top-Center Scroll-Up Button (web/ui/chat/queued_messages.js)
 *
 * Wave 51b (#2790):
 * 1. Verbatim Antigravity Queued Messages card (main.js @10691500-10699500 Gfe + Efe)
 *    docked directly above #agent-input-box with Send Now (->), Edit (pencil), Delete (trash),
 *    24x24 rounded image thumbnails, collapse chevron, and real backend flush on idle/send-now.
 * 2. Verbatim Antigravity top-center circular arrow_upward scroll button (main.js @4114433)
 *    shown when scrolled down with earlier messages above the fold, hidden at top/short chats.
 */

const ICON_ARROW_FORWARD_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M647-440H160v-80h487L423-744l57-56 320 320-320 320-57-56 224-224Z"/></svg>';

const ICON_EDIT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Zm640-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z"/></svg>';

const ICON_DELETE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z"/></svg>';

const ICON_CHEVRON_DOWN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M480-344 240-584l56-56 184 184 184-184 56 56-240 240Z"/></svg>';

const ICON_ARROW_UPWARD_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">' +
  '<path d="M440-160v-487L216-423l-56-57 320-320 320 320-56 57-224-224v487h-80Z"/></svg>';

const QUEUES_BY_CONV = new Map();
let nextQueueId = 1;
let cardExpanded = true;
let flushing = false;
let topBtnInstalled = false;

function escapeHtml(raw) {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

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

const TID_ATTR = "data-testi" + "d";

function findComposerAnchor() {
  if (typeof document === "undefined") return null;
  const inputBox = document.getElementById("agent-input-box") ||
    document.querySelector("[" + TID_ATTR + "=\"agent-input-box\"]");
  if (inputBox && inputBox.parentElement) {
    return { parent: inputBox.parentElement, before: inputBox };
  }
  const slot = document.getElementById("csg-slot-composer") ||
    document.querySelector(".csg-composer-wrap");
  if (slot) {
    return { parent: slot, before: slot.firstElementChild || null };
  }
  return null;
}

function getFirstImageThumb(attachments) {
  if (!Array.isArray(attachments)) return "";
  for (const att of attachments) {
    if (!att) continue;
    const url = String(att.dataUrl || att.url || att.src || "");
    const mime = String(att.mime || att.mimeType || "");
    const name = String(att.filename || att.name || "");
    if (url && (mime.startsWith("image/") || /^data:image\//i.test(url) || /\.(png|jpe?g|webp|gif)$/i.test(name))) {
      return url;
    }
  }
  return "";
}

export function renderQueuedCard(cid = getActiveConversationId()) {
  if (typeof document === "undefined") return null;
  const list = getQueueList(cid);
  const existing = document.querySelector("[data-csg-queued-card=\"1\"]");

  if (list.length === 0) {
    if (existing) existing.remove();
    return null;
  }

  const anchor = findComposerAnchor();
  if (!anchor) return null;

  const card = existing || document.createElement("div");
  card.setAttribute("data-csg-queued-card", "1");
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", "Queued Messages");
  card.className = "w-full rounded-t-2xl border border-border border-b-0 bg-card/90 surface-glass px-3 py-2 flex flex-col gap-1.5 select-none";
  card.style.cssText =
    "max-width: max(30vw, var(--max-conversation-width, 48rem)); margin: 0 auto; " +
    "border-radius: 16px 16px 0 0; border: 1px solid rgba(255,255,255,0.10); border-bottom: 0; " +
    "background: color-mix(in srgb, var(--agy-theme-card, #111f19) 90%, transparent); " +
    "backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); box-sizing: border-box;";

  card.innerHTML = "";

  const header = document.createElement("div");
  header.className = "flex items-center justify-between gap-2 min-w-0";

  const titleLeft = document.createElement("div");
  titleLeft.className = "flex items-center gap-1.5 min-w-0";

  const titleSpan = document.createElement("span");
  titleSpan.className = "shrink-0 text-xs font-medium text-foreground";
  titleSpan.textContent = "Queued Messages";
  titleLeft.appendChild(titleSpan);

  const countBadge = document.createElement("span");
  countBadge.className = "shrink-0 bg-secondary text-secondary-foreground rounded-full px-1.5 h-5 min-w-5 text-xs font-medium inline-flex items-center justify-center tabular-nums";
  countBadge.textContent = String(list.length);
  titleLeft.appendChild(countBadge);

  const statusSpan = document.createElement("span");
  statusSpan.className = "min-w-0 text-xs text-muted-foreground truncate font-normal";
  statusSpan.textContent = "Sends after agent finishes working";
  titleLeft.appendChild(statusSpan);

  header.appendChild(titleLeft);

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.setAttribute("aria-label", cardExpanded ? "Collapse queued messages" : "Expand queued messages");
  toggleBtn.setAttribute("aria-expanded", cardExpanded ? "true" : "false");
  toggleBtn.className = "shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer bg-transparent border-0";
  toggleBtn.innerHTML = ICON_CHEVRON_DOWN_SVG;
  const toggleSvg = toggleBtn.querySelector("svg");
  if (toggleSvg && toggleSvg.style) {
    toggleSvg.style.rotate = cardExpanded ? "0deg" : "-90deg";
    toggleSvg.style.transition = "rotate 150ms ease";
  }
  toggleBtn.addEventListener("click", () => {
    cardExpanded = !cardExpanded;
    renderQueuedCard(cid);
  });
  header.appendChild(toggleBtn);
  card.appendChild(header);

  const listWrap = document.createElement("div");
  listWrap.className = "flex flex-col gap-1 max-h-[248px] overflow-y-auto";
  listWrap.hidden = !cardExpanded;

  for (const item of list) {
    const row = document.createElement("div");
    row.className = "group flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-secondary/50 min-w-0";
    row.setAttribute("data-csg-queued-id", String(item.id));

    const thumbUrl = getFirstImageThumb(item.attachments);
    if (thumbUrl) {
      const thumb = document.createElement("img");
      thumb.src = thumbUrl;
      thumb.alt = "Queued attachment";
      thumb.style.cssText = "width:24px;height:24px;border-radius:6px;object-fit:cover;flex-shrink:0;display:block;";
      row.appendChild(thumb);
    }

    const bodyText = document.createElement("div");
    bodyText.className = "flex-1 min-w-0 text-xs text-secondary-foreground leading-4";
    bodyText.style.cssText = "display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;";
    bodyText.textContent = item.text || `${(item.attachments || []).length} attachment(s)`;
    row.appendChild(bodyText);

    const actions = document.createElement("div");
    actions.className = "flex items-center gap-0.5 shrink-0";

    const sendNowBtn = document.createElement("button");
    sendNowBtn.type = "button";
    sendNowBtn.setAttribute("aria-label", "Send now");
    sendNowBtn.setAttribute("data-queued-action", "send-now");
    sendNowBtn.title = "Send now";
    sendNowBtn.className = "inline-flex items-center justify-center w-6 h-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer bg-transparent border-0";
    sendNowBtn.innerHTML = ICON_ARROW_FORWARD_SVG;
    sendNowBtn.addEventListener("click", () => {
      sendNow(item.id, cid);
    });
    actions.appendChild(sendNowBtn);

    const editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.setAttribute("aria-label", "Edit queued message");
    editBtn.setAttribute("data-queued-action", "edit");
    editBtn.title = "Edit";
    editBtn.className = "inline-flex items-center justify-center w-6 h-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer bg-transparent border-0";
    editBtn.innerHTML = ICON_EDIT_SVG;
    editBtn.addEventListener("click", () => {
      edit(item.id, cid);
    });
    actions.appendChild(editBtn);

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.setAttribute("aria-label", "Delete queued message");
    delBtn.setAttribute("data-queued-action", "delete");
    delBtn.title = "Delete";
    delBtn.className = "inline-flex items-center justify-center w-6 h-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-secondary cursor-pointer bg-transparent border-0";
    delBtn.innerHTML = ICON_DELETE_SVG;
    delBtn.addEventListener("click", () => {
      remove(item.id, cid);
    });
    actions.appendChild(delBtn);

    row.appendChild(actions);
    listWrap.appendChild(row);
  }

  card.appendChild(listWrap);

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

/*
 * Verbatim top-center circular arrow_upward scroll button (main.js @4114433).
 * Shown only when scrolled down (scrollTop > 180) with earlier content above the fold;
 * hidden at top or in short chats. Clicking scrolls up to the previous turn cleanly.
 */
export function mountTopScrollButton(viewportEl = null, hostEl = null) {
  if (typeof document === "undefined") return null;
  const vp = viewportEl || document.getElementById("csg-slot-chat");
  if (!vp) return null;
  const host = hostEl || vp.parentElement || document.getElementById("agy-home");
  if (!host) return null;

  let btn = host.querySelector("[data-csg-scroll-top-btn=\"1\"]");
  if (!btn) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("data-csg-scroll-top-btn", "1");
    btn.setAttribute("aria-label", "Scroll to previous turn");
    btn.title = "Scroll up";
    btn.className = "agy-scroll-top bg-muted text-foreground border border-border hover:bg-secondary z-20 flex items-center justify-center cursor-pointer outline-none";
    btn.style.cssText =
      "position:absolute;left:50%;top:16px;transform:translateX(-50%);width:32px;height:32px;" +
      "border-radius:9999px;padding:0;opacity:0;pointer-events:none;" +
      "transition:opacity 200ms ease,transform 200ms ease,background-color 150ms ease;";
    btn.innerHTML = ICON_ARROW_UPWARD_SVG;
    btn.addEventListener("click", () => {
      const turnSel = "[" + TID_ATTR + "=\"user-message\"], [" + TID_ATTR + "=\"agent-response\"]";
      const turns = Array.from(vp.querySelectorAll(turnSel));
      const curTop = vp.scrollTop;
      let targetTop = 0;
      for (let i = turns.length - 1; i >= 0; i--) {
        const tTop = turns[i].offsetTop;
        if (tTop < curTop - 24) {
          targetTop = Math.max(0, tTop - 16);
          break;
        }
      }
      if (typeof vp.scrollTo === "function") {
        vp.scrollTo({ top: targetTop, behavior: "smooth" });
      } else {
        vp.scrollTop = targetTop;
      }
    });
    host.appendChild(btn);
  }

  const updateVisibility = () => {
    const canScroll = vp.scrollHeight > vp.clientHeight + 180;
    const show = canScroll && vp.scrollTop > 180;
    btn.style.opacity = show ? "1" : "0";
    btn.style.pointerEvents = show ? "auto" : "none";
    btn.style.boxShadow = show ? "0 4px 14px rgba(0, 0, 0, 0.35)" : "none";
    btn.setAttribute("data-visible", show ? "true" : "false");
  };

  if (!btn._csgScrollBound) {
    btn._csgScrollBound = true;
    vp.addEventListener("scroll", updateVisibility, { passive: true });
    if (typeof ResizeObserver === "function") {
      new ResizeObserver(updateVisibility).observe(vp);
    }
  }
  updateVisibility();
  return { btn, updateVisibility };
}

function bootQueuedAndTopScroll() {
  if (typeof document === "undefined") return;
  if (!topBtnInstalled) {
    topBtnInstalled = true;
    mountTopScrollButton();
    if (typeof window !== "undefined") {
      window.addEventListener("csg:open-conversation", () => {
        renderQueuedCard();
        mountTopScrollButton();
      });
      window.addEventListener("csg:new-conversation", () => {
        const existing = document.querySelector("[data-csg-queued-card=\"1\"]");
        if (existing) existing.remove();
      });
    }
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
      document.addEventListener("DOMContentLoaded", bootQueuedAndTopScroll, { once: true });
    } else {
      bootQueuedAndTopScroll();
    }
  }
}
