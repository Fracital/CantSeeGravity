/*
 * HTML/CSS binding bridge to the C11 mobile core (src/mobile/csg_mobile.c).
 * Works over Android JavascriptInterface (window.CsgMobileBridge),
 * iOS WKScriptMessageHandler (window.webkit.messageHandlers.csgMobile),
 * or local in-browser preview fallback. Zero idle timers.
 */

(function () {
  "use strict";

  const localState = {
    dest: "Home",
    target: "",
    navDepth: 1,
    meshState: "disconnected",
    conversations: 1,
    pendingCards: 1,
    comments: 0
  };

  function dispatchNative(action, arg) {
    const safeArg = arg || "";
    if (window.CsgMobileBridge && typeof window.CsgMobileBridge.dispatchAction === "function") {
      window.CsgMobileBridge.dispatchAction(action, safeArg);
      const raw = window.CsgMobileBridge.snapshotJson();
      if (raw) {
        applySnapshot(JSON.parse(raw));
        return;
      }
    }
    if (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.csgMobile) {
      window.webkit.messageHandlers.csgMobile.postMessage({ action, arg: safeArg });
      return;
    }
    /* Local fallback state update when opened standalone in a browser */
    const map = {
      "nav.home": "Home",
      "nav.new_run": "NewRun",
      "nav.conversation": "Conversation",
      "nav.files": "ConversationFiles",
      "nav.subagent": "Subagent",
      "nav.turn_diff": "TurnDiff",
      "nav.workspace_file": "WorkspaceFile",
      "nav.sandbox": "SandboxPreview"
    };
    if (action === "nav.pop") {
      localState.dest = "Home";
      localState.navDepth = 1;
    } else if (map[action]) {
      localState.dest = map[action];
      localState.target = safeArg;
      localState.navDepth = localState.dest === "Home" ? 1 : 2;
    } else if (action === "card.approve" || action === "card.deny") {
      localState.pendingCards = Math.max(0, localState.pendingCards - 1);
    } else if (action === "comment.add") {
      localState.comments += 1;
    }
    applySnapshot(localState);
  }

  const destTitles = {
    Home: "Google Antigravity",
    NewRun: "New run",
    Conversation: "Conversation",
    ConversationFiles: "Files",
    Subagent: "Subagent",
    TurnDiff: "Review Changes",
    WorkspaceFile: "Workspace file",
    SandboxPreview: "Sandbox preview"
  };

  function applySnapshot(snap) {
    const dest = snap.dest || "Home";
    document.querySelectorAll(".screen").forEach((el) => {
      el.classList.toggle("active", el.dataset.dest === dest);
    });
    const titleEl = document.getElementById("dest-title");
    if (titleEl) {
      titleEl.textContent = destTitles[dest] || "Google Antigravity";
    }
    const backBtn = document.getElementById("btn-back");
    if (backBtn) {
      backBtn.classList.toggle("hidden", (snap.navDepth || 1) <= 1);
    }
    const depthDots = document.getElementById("back-depth-dots");
    if (depthDots) {
      depthDots.dataset.depth = String(Math.max(0, (snap.navDepth || 1) - 1));
    }
    const layerCur = document.getElementById("layer-jump-current");
    if (layerCur) {
      layerCur.textContent = destTitles[dest] || "Google Antigravity";
    }
    const meshBadge = document.getElementById("mesh-badge");
    if (meshBadge) {
      const st = snap.meshState || "disconnected";
      meshBadge.dataset.state = st;
      meshBadge.textContent = st === "connected" ? "Mesh connected" : "Mesh " + st;
    }
    const convCount = document.getElementById("conv-count");
    if (convCount) {
      const nConv = Array.isArray(snap.conversations)
        ? snap.conversations.length
        : (snap.conversationCount || 0);
      convCount.textContent = nConv + " active";
    }
    const cardCount = document.getElementById("card-count");
    if (cardCount) cardCount.textContent = (snap.pendingCards || 0) + " pending";
    if (dest === "WorkspaceFile" && snap.target) {
      const ft = document.getElementById("file-viewer-title");
      if (ft) ft.textContent = snap.target;
    }
  }

  window.__csgApplySnapshot = applySnapshot;

  function renderInitialLists() {
    const convHost = document.getElementById("conversation-list");
    if (convHost) {
      const item = document.createElement("button");
      item.className = "panel-card";
      item.style.textAlign = "left";
      item.innerHTML =
        '<div class="card-kicker">cantseegravity</div>' +
        '<div class="card-body">Native C11 mobile port</div>' +
        '<div class="muted">Tap to open conversation</div>';
      item.addEventListener("click", () => dispatchNative("nav.conversation", "conv-42"));
      convHost.appendChild(item);
    }
    const cardHost = document.getElementById("approval-list");
    if (cardHost) {
      const card = document.createElement("div");
      card.className = "panel-card";
      card.innerHTML =
        '<div class="card-kicker">Permission request</div>' +
        '<div class="card-body">Run C11 mobile test suite</div>' +
        '<div class="card-actions">' +
        '  <button class="accent-btn" data-action="card.approve" data-arg="1">Allow for this conversation</button>' +
        '  <button class="danger-btn" data-action="card.deny" data-arg="1">Deny</button>' +
        '</div>';
      cardHost.appendChild(card);
    }
  }

  document.addEventListener("click", (ev) => {
    const btn = ev.target.closest("[data-action]");
    if (!btn) return;
    dispatchNative(btn.dataset.action, btn.dataset.arg || "");
  });

  const backBtn = document.getElementById("btn-back");
  if (backBtn) backBtn.addEventListener("click", () => dispatchNative("nav.pop", ""));

  const layerTrigger = document.getElementById("btn-layer-jump");
  const layerBackdrop = document.getElementById("layer-jump-backdrop");
  const layerViewport = document.getElementById("layer-jump-viewport");
  const toggleLayerJump = (open) => {
    if (layerBackdrop) layerBackdrop.classList.toggle("hidden", !open);
    if (layerViewport) layerViewport.classList.toggle("hidden", !open);
  };
  if (layerTrigger) {
    layerTrigger.addEventListener("click", () => {
      const isClosed = layerViewport ? layerViewport.classList.contains("hidden") : true;
      toggleLayerJump(isClosed);
    });
  }
  if (layerBackdrop) layerBackdrop.addEventListener("click", () => toggleLayerJump(false));

  const sendComment = document.getElementById("btn-send-comment");
  if (sendComment) {
    sendComment.addEventListener("click", () => {
      const input = document.getElementById("comment-input");
      if (input && input.value.trim()) {
        dispatchNative("comment.add", input.value.trim());
        input.value = "";
      }
    });
  }

  renderInitialLists();
  if (window.CsgMobileBridge && typeof window.CsgMobileBridge.snapshotJson === "function") {
    applySnapshot(JSON.parse(window.CsgMobileBridge.snapshotJson()));
  } else {
    applySnapshot(localState);
  }
})();
