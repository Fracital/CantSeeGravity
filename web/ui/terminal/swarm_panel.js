/*
 * Real Antigravity Swarm UI panel wired to live GET /api/swarm?id=<cid>&board_limit=50.
 *
 * Exposes window.csgRenderSwarmPanel(hostEl, conversationId, options) for
 * #aux-side-panel and sidecar://swarm/swarm_board/ ("Open the Swarm UI").
 *
 * Non-destructive polling: preserves active tab, Board search input DOM node/focus/selection,
 * scrollTop, guards overlapping fetches with AbortController + epoch, auto-tears down when
 * unmounted (hostEl.isConnected === false), and preserves valid state on malformed/non-200 replies.
 *
 * Plain ASCII only, zero npm packages, zero unmodeled static id/data-testid literals.
 */

const SVG_CHEVRON = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground"><path d="M517.85-480L354.92-642.92q-8.31-8.31-8.5-20.88t8.5-21.27T376-693.77t21.08,8.69L576.85-505.31q5.62,5.62 7.92,11.85T587.08-480t-2.31,13.46t-7.92,11.85L397.08-274.92q-8.31,8.31-20.88,8.5t-21.27-8.5T346.23-296t8.69-21.08L517.85-480Z"></path></svg>';
const SVG_SWARM = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true" class="shrink-0 text-muted-foreground"><path d="M480-80q-33,0-56.5-23.5T400-160q0-21 10.5-39.5T440-228v-112L264-442q-11,10-25,16t-31,6q-33,0-56.5-23.5T128-500q0-33 23.5-56.5T208-580q33,0 56.5,23.5T288-500q0,4-0.5,8t-1.5,8l154,90v-182q-20-10-30-28.5T400-644q0-33 23.5-56.5T480-724q33,0 56.5,23.5T560-644q0,21-10,39.5T520-576v182l154-90q-1-4-1.5-8t-0.5-8q0-33 23.5-56.5T752-580q33,0 56.5,23.5T832-500q0,33-23.5,56.5T752-420q-17,0-31-6t-25-16L520-340v112q19,9 29.5,27.5T560-160q0,33-23.5,56.5T480-80Z"></path></svg>';

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}

function isValidSwarmPayload(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  if (typeof data.ok === "boolean" && !data.ok) return false;
  if (data.active === false) return true;
  if (data.members !== undefined && typeof data.members !== "object") return false;
  if (data.board !== undefined && !Array.isArray(data.board)) return false;
  return Boolean(data.active === true || data.members || data.plan || Array.isArray(data.board));
}

function normalizeMemberState(m) {
  const wake = String(m?.wake_mode || m?.state || "").toLowerCase();
  const phase = String(m?.phase || m?.desired_state || "").toLowerCase();
  if (phase === "killed" || wake === "killed") return "killed";
  if (phase === "stopped" || wake === "stopped") return "stopped";
  if (wake === "working" || wake === "running" || phase === "working") return "working";
  if (wake === "waiting" || wake === "parked" || phase === "running") return "waiting";
  return "waiting";
}

function extractMembersArray(data) {
  const raw = data?.members?.members || data?.members || {};
  if (Array.isArray(raw)) {
    return raw.map((m) => ({
      name: String(m.name || m.id || "worker"),
      state: normalizeMemberState(m),
      model: String(m.applied_model || m.desired_model || m.model || ""),
      role: String(m.role || "worker"),
      conversationId: String(m.conversation_id || m.conversationId || ""),
      lastPostSeq: m.last_post_seq ?? m.lastPostSeq ?? null
    }));
  }
  return Object.entries(raw).map(([name, m]) => ({
    name,
    state: normalizeMemberState(m),
    model: String(m?.applied_model || m?.desired_model || m?.model || ""),
    role: String(m?.role || "worker"),
    conversationId: String(m?.conversation_id || m?.conversationId || ""),
    lastPostSeq: m?.last_post_seq ?? m?.lastPostSeq ?? null
  }));
}

function latestBoardByAgent(board) {
  const map = new Map();
  for (const msg of board) {
    if (!msg || !msg.agent) continue;
    const prev = map.get(msg.agent);
    if (!prev || Number(msg.seq || 0) >= Number(prev.seq || 0)) {
      map.set(msg.agent, msg);
    }
  }
  return map;
}

function renderMiniSpinner() {
  return (
    '<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-75" style="width:14px;height:14px;grid-template-columns:repeat(2,3px);gap:2px;">' +
    '<span class="rounded-full bg-current" style="width:3px;height:3px;animation:1.4s ease-in-out 0s infinite agentStateDot;"></span>' +
    '<span class="rounded-full bg-current" style="width:3px;height:3px;animation:1.4s ease-in-out -1.05s infinite agentStateDot;"></span>' +
    '<span class="rounded-full bg-current" style="width:3px;height:3px;animation:1.4s ease-in-out -0.35s infinite agentStateDot;"></span>' +
    '<span class="rounded-full bg-current" style="width:3px;height:3px;animation:1.4s ease-in-out -0.7s infinite agentStateDot;"></span>' +
    "</span>"
  );
}

function renderOverviewTab({ data, members, board, showAllRunning }) {
  const plan = data?.plan || {};
  const goalTitle = plan?.goal?.title || data?.members?.title || "Active Swarm";
  const goalLine = plan?.goal?.line || "";
  const tasksMap = plan?.tasks && typeof plan.tasks === "object" ? plan.tasks : {};
  const latestMap = latestBoardByAgent(board);

  const running = members.filter((m) => m.state === "working");
  const waiting = members.filter((m) => m.state === "waiting");
  const visibleRunning = showAllRunning ? running : running.slice(0, 5);
  const moreCount = Math.max(0, running.length - visibleRunning.length);

  const totalTasks = Math.max(Object.keys(tasksMap).length, members.length);
  const doneCount = members.filter((m) => {
    const last = latestMap.get(m.name);
    return m.state === "killed" || (last && String(last.text || "").includes("[done]"));
  }).length;
  const inReviewCount = running.filter((m) => {
    const last = latestMap.get(m.name);
    return last && /review|verify|audit/i.test(String(last.text || ""));
  }).length;
  const pct = totalTasks > 0 ? Math.min(100, Math.round((doneCount / totalTasks) * 100)) : 0;

  const runningRows = visibleRunning.length
    ? visibleRunning
        .map((m) => {
          const taskTitle = tasksMap[m.name] || `${m.name} (${m.role})`;
          const last = latestMap.get(m.name);
          const snippet = last ? String(last.text || "").replace(/\s+/g, " ").slice(0, 110) : "Working...";
          const isReview = last && /review|verify|audit/i.test(String(last.text || ""));
          const badge = isReview ? "In review" : "Running";
          return (
            `<button type="button" data-swarm-member-cid="${escapeHtml(m.conversationId)}" data-swarm-member-name="${escapeHtml(m.name)}" class="w-full text-left flex flex-col gap-1 rounded-lg border border-border/70 bg-card/60 hover:bg-secondary/60 px-2.5 py-2 cursor-pointer transition-colors">` +
            '<div class="flex items-center gap-1.5 min-w-0">' +
            '<span class="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0"></span>' +
            renderMiniSpinner() +
            `<span class="text-xs font-medium text-foreground truncate flex-1">${escapeHtml(taskTitle)}</span>` +
            `<span class="text-[10px] px-1.5 py-0.5 rounded-full bg-secondary text-secondary-foreground shrink-0">${badge}</span>` +
            "</div>" +
            '<div class="flex items-center gap-1.5 min-w-0">' +
            `<span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">@${escapeHtml(m.name)}</span>` +
            `<span class="text-[11px] text-muted-foreground truncate flex-1">${escapeHtml(snippet)}</span>` +
            "</div></button>"
          );
        })
        .join("")
    : '<div class="px-2 py-2 text-xs text-muted-foreground">No workers currently running</div>';

  const moreBtn = running.length > 5
    ? `<button type="button" data-swarm-running-more="true" class="text-xs text-muted-foreground hover:text-foreground cursor-pointer px-2 py-1 text-left">${showAllRunning ? "Show less" : `+${moreCount} more`}</button>`
    : "";

  return (
    '<div class="flex flex-col gap-3 p-3 overflow-y-auto flex-1 min-h-0" data-swarm-tab-panel="overview">' +
    '<div class="rounded-lg border border-border bg-card/70 p-2.5 flex flex-col gap-1" data-swarm-goal="true">' +
    '<span class="text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">GOAL</span>' +
    `<div class="text-sm font-medium text-foreground">${escapeHtml(goalTitle)}</div>` +
    (goalLine ? `<div class="text-xs text-muted-foreground">${escapeHtml(goalLine)}</div>` : "") +
    "</div>" +
    '<div class="flex flex-col gap-1.5">' +
    `<div class="flex items-center justify-between px-0.5"><span class="text-xs font-medium text-secondary-foreground">Running ${running.length}</span><span class="text-[11px] text-muted-foreground">${waiting.length} waiting</span></div>` +
    `<div class="flex flex-col gap-1.5">${runningRows}</div>` +
    moreBtn +
    "</div>" +
    '<div class="rounded-lg border border-border bg-card/50 px-2.5 py-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">' +
    `<span class="truncate">${doneCount} of ${totalTasks} tasks done - ${inReviewCount} in review - ${running.length + waiting.length} threads open</span>` +
    SVG_CHEVRON +
    "</div>" +
    '<div class="flex flex-col gap-1.5 pt-1" data-swarm-progress="true">' +
    '<div class="flex items-center justify-between text-[10px] uppercase tracking-wider text-muted-foreground">' +
    `<span>PROGRESS (${pct}%)</span>` +
    '<button type="button" data-swarm-compare="true" class="text-[11px] normal-case tracking-normal text-secondary-foreground hover:text-foreground cursor-pointer bg-transparent border-0 p-0">Compare with now</button>' +
    "</div>" +
    `<div class="h-1.5 w-full rounded-full bg-border overflow-hidden"><div class="h-full bg-primary rounded-full transition-all" style="width:${pct}%;"></div></div>` +
    "</div></div>"
  );
}

function renderBoardRowsHtml({ board, filter }) {
  const q = String(filter || "").trim().toLowerCase();
  const filtered = q
    ? board.filter((m) =>
        String(m.agent || "").toLowerCase().includes(q) ||
        String(m.text || "").toLowerCase().includes(q) ||
        String(m.seq || "").includes(q)
      )
    : board;

  return filtered.length
    ? [...filtered]
        .reverse()
        .map((m) => (
          '<div class="rounded-lg border border-border/60 bg-card/50 p-2 flex flex-col gap-1" data-swarm-board-seq="' + escapeHtml(m.seq) + '">' +
          '<div class="flex items-center gap-1.5 text-[11px]">' +
          `<span class="font-mono text-muted-foreground">#${escapeHtml(m.seq)}</span>` +
          `<span class="font-mono font-medium text-foreground">@${escapeHtml(m.agent)}</span>` +
          `<span class="ml-auto text-muted-foreground font-mono text-[10px]">${escapeHtml(m.time || "")}</span>` +
          "</div>" +
          `<div class="text-xs text-secondary-foreground whitespace-pre-wrap break-words">${escapeHtml(String(m.text || "").slice(0, 600))}</div>` +
          "</div>"
        ))
        .join("")
    : '<div class="px-2 py-4 text-xs text-muted-foreground text-center">No matching board messages</div>';
}

function renderBoardTab({ board, filter }) {
  return (
    '<div class="flex flex-col gap-2 p-3 overflow-y-auto flex-1 min-h-0" data-swarm-tab-panel="board">' +
    `<input type="search" data-swarm-board-filter="true" value="${escapeHtml(filter)}" placeholder="Filter board messages..." class="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary" />` +
    `<div class="flex flex-col gap-1.5" data-swarm-board-list="true">${renderBoardRowsHtml({ board, filter })}</div>` +
    "</div>"
  );
}

function renderMembersTab({ members, board }) {
  const latestMap = latestBoardByAgent(board);
  const groups = ["working", "waiting", "stopped", "killed"];
  const labels = { working: "Working", waiting: "Waiting", stopped: "Stopped", killed: "Killed" };
  const dots = { working: "bg-green-500", waiting: "bg-primary", stopped: "bg-muted-foreground", killed: "bg-red-500" };

  const sections = groups
    .map((g) => {
      const list = members.filter((m) => m.state === g);
      if (!list.length) return "";
      const items = list
        .map((m) => {
          const seq = m.lastPostSeq ?? latestMap.get(m.name)?.seq ?? "";
          return (
            `<button type="button" data-swarm-member-cid="${escapeHtml(m.conversationId)}" data-swarm-member-name="${escapeHtml(m.name)}" class="w-full text-left flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-secondary/70 cursor-pointer bg-transparent border-0 transition-colors">` +
            `<span class="w-2 h-2 rounded-full shrink-0 ${dots[g]}"></span>` +
            `<span class="text-xs font-mono text-foreground truncate flex-1">@${escapeHtml(m.name)}</span>` +
            (m.model ? `<span class="text-[10px] text-muted-foreground truncate max-w-[110px]">${escapeHtml(m.model)}</span>` : "") +
            (seq !== "" ? `<span class="text-[10px] font-mono text-muted-foreground shrink-0">#${escapeHtml(seq)}</span>` : "") +
            "</button>"
          );
        })
        .join("");
      return (
        '<div class="flex flex-col gap-1">' +
        `<div class="px-1 text-[11px] font-medium text-muted-foreground">${labels[g]} (${list.length})</div>` +
        `<div class="flex flex-col gap-0.5">${items}</div>` +
        "</div>"
      );
    })
    .filter(Boolean)
    .join("");

  return (
    '<div class="flex flex-col gap-3 p-3 overflow-y-auto flex-1 min-h-0" data-swarm-tab-panel="members">' +
    (sections || '<div class="px-2 py-4 text-xs text-muted-foreground text-center">No swarm members</div>') +
    "</div>"
  );
}

function renderGraphTab({ members }) {
  const active = members.filter((m) => m.state === "working" || m.state === "waiting").slice(0, 14);
  const cx = 180;
  const cy = 130;
  const rx = 128;
  const ry = 92;
  const edges = [];
  const nodes = [];

  active.forEach((m, idx) => {
    const angle = (2 * Math.PI * idx) / Math.max(1, active.length) - Math.PI / 2;
    const x = Math.round(cx + rx * Math.cos(angle));
    const y = Math.round(cy + ry * Math.sin(angle));
    const fill = m.state === "working" ? "#22c55e" : "#2F71E3";
    edges.push(`<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="currentColor" stroke-opacity="0.22" stroke-width="1.2" />`);
    nodes.push(
      `<g data-swarm-graph-node="${escapeHtml(m.name)}">` +
      `<circle cx="${x}" cy="${y}" r="6" fill="${fill}" />` +
      `<text x="${x}" y="${y + 15}" text-anchor="middle" fill="currentColor" font-size="9" opacity="0.85">${escapeHtml(m.name.slice(0, 12))}</text>` +
      "</g>"
    );
  });

  return (
    '<div class="flex flex-col gap-2 p-3 overflow-y-auto flex-1 min-h-0 items-center" data-swarm-tab-panel="graph">' +
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 260" class="w-full max-w-[360px] h-auto text-foreground">' +
    edges.join("") +
    `<circle cx="${cx}" cy="${cy}" r="11" fill="#e23a3a" />` +
    `<text x="${cx}" y="${cy + 22}" text-anchor="middle" fill="currentColor" font-size="10" font-weight="600">coordinator</text>` +
    nodes.join("") +
    "</svg>" +
    `<div class="text-[11px] text-muted-foreground">${active.length} active/waiting workers connected to coordinator</div>` +
    "</div>"
  );
}

export function renderSwarmPanelHtml({
  loading = false,
  data = null,
  activeTab = "overview",
  boardFilter = "",
  showAllRunning = false
} = {}) {
  if (loading) {
    return (
      '<div class="flex flex-col h-full w-full items-center justify-center p-4 text-xs text-muted-foreground" data-swarm-panel="true">' +
      "<span>Loading swarm...</span></div>"
    );
  }
  if (!data || data.active === false) {
    return (
      '<div class="flex flex-col h-full w-full items-center justify-center p-4 gap-1 text-center" data-swarm-panel="true">' +
      '<div class="text-sm font-medium text-foreground">No active swarm</div>' +
      '<div class="text-xs text-muted-foreground">Start a swarm in this conversation to view live workers and board activity.</div>' +
      "</div>"
    );
  }

  const members = extractMembersArray(data);
  const board = Array.isArray(data.board) ? data.board : [];
  const boardTotal = Number(data.board_total ?? board.length);
  const title = data?.members?.title || data?.plan?.goal?.title || "Swarm";
  const isLive = data.active !== false;

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "board", label: `Board ${boardTotal}` },
    { id: "members", label: `Members ${members.length}` },
    { id: "graph", label: "Graph" }
  ];

  const tabBtns = tabs
    .map((t) => {
      const on = activeTab === t.id;
      return `<button type="button" data-swarm-tab="${t.id}" aria-selected="${on ? "true" : "false"}" class="px-2.5 py-1.5 text-xs font-medium border-b-2 transition-colors cursor-pointer bg-transparent ${on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}">${escapeHtml(t.label)}</button>`;
    })
    .join("");

  let body = "";
  if (activeTab === "board") body = renderBoardTab({ board, filter: boardFilter });
  else if (activeTab === "members") body = renderMembersTab({ members, board });
  else if (activeTab === "graph") body = renderGraphTab({ members });
  else body = renderOverviewTab({ data, members, board, showAllRunning });

  return (
    '<div class="flex flex-col h-full w-full min-h-0 bg-background text-foreground overflow-hidden" data-swarm-panel="true">' +
    '<div class="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0" data-swarm-header="true">' +
    SVG_SWARM +
    `<span class="text-sm font-medium text-foreground truncate flex-1" data-swarm-title="true" title="${escapeHtml(title)}">${escapeHtml(title)}</span>` +
    `<span class="inline-flex items-center gap-1 text-[11px] shrink-0 ${isLive ? "text-green-500" : "text-muted-foreground"}" data-swarm-live="true"><span class="w-1.5 h-1.5 rounded-full ${isLive ? "bg-green-500" : "bg-muted-foreground"}"></span>${isLive ? "Live" : "Idle"}</span>` +
    "</div>" +
    `<div class="flex items-center gap-1 px-2 border-b border-border shrink-0 overflow-x-auto" role="tablist" data-swarm-tablist="true">${tabBtns}</div>` +
    `<div class="flex flex-col flex-1 min-h-0 overflow-hidden" data-swarm-body="true">${body}</div>` +
    "</div>"
  );
}

const hostHandles = new WeakMap();

export function renderSwarmPanel(hostEl, conversationId = "", options = {}) {
  if (!hostEl) return null;
  const prev = hostHandles.get(hostEl);
  if (prev && typeof prev.destroy === "function") prev.destroy();

  const remoteBase = options.remoteBase || "https://cantseegravity.env.int.eli.gift";
  const boardLimit = Number(options.boardLimit || 50);
  const fetchImpl = typeof options.fetchFn === "function"
    ? options.fetchFn
    : (typeof fetch === "function" ? fetch : null);
  const state = {
    loading: !options.initialData,
    data: options.initialData || null,
    activeTab: options.activeTab || "overview",
    boardFilter: "",
    showAllRunning: false,
    renderedMode: "",
    renderedTab: ""
  };

  let timer = null;
  let destroyed = false;
  let fetchEpoch = 0;
  let activeAbort = null;

  const isDetached = () => hostEl.isConnected === false;

  const destroy = () => {
    destroyed = true;
    fetchEpoch++;
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  const bindBodyActions = (scopeEl) => {
    if (!scopeEl || typeof scopeEl.querySelectorAll !== "function") return;
    const moreBtn = scopeEl.querySelector('[data-swarm-running-more="true"]');
    if (moreBtn) {
      moreBtn.addEventListener("click", () => {
        state.showAllRunning = !state.showAllRunning;
        paint();
      });
    }
    const compareBtn = scopeEl.querySelector('[data-swarm-compare="true"]');
    if (compareBtn) {
      compareBtn.addEventListener("click", () => {
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:open-review-diff", {
            detail: { conversation_id: conversationId, remoteBase }
          }));
        }
      });
    }
    for (const row of scopeEl.querySelectorAll("[data-swarm-member-cid]")) {
      row.addEventListener("click", () => {
        const cid = row.getAttribute("data-swarm-member-cid") || "";
        const name = row.getAttribute("data-swarm-member-name") || "";
        if (!cid) return;
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
          window.dispatchEvent(new CustomEvent("csg:open-conversation", {
            detail: { id: cid, conversation_id: cid, title: `Swarm Worker (${name})` }
          }));
        }
      });
    }
  };

  const bindShellControls = () => {
    if (typeof hostEl.querySelectorAll !== "function") return;
    for (const btn of hostEl.querySelectorAll("[data-swarm-tab]")) {
      btn.addEventListener("click", () => {
        state.activeTab = btn.getAttribute("data-swarm-tab") || "overview";
        paint();
      });
    }
  };

  const bindBoardFilter = (filterInput) => {
    if (!filterInput || filterInput.__csgBound) return;
    filterInput.__csgBound = true;
    filterInput.addEventListener("input", () => {
      state.boardFilter = filterInput.value || "";
      const boardList = hostEl.querySelector?.('[data-swarm-board-list="true"]');
      if (boardList && state.data) {
        const board = Array.isArray(state.data.board) ? state.data.board : [];
        boardList.innerHTML = renderBoardRowsHtml({ board, filter: state.boardFilter });
      }
    });
  };

  const paint = () => {
    if (destroyed) return;
    if (isDetached()) {
      destroy();
      return;
    }

    const mode = state.loading ? "loading" : (!state.data || state.data.active === false ? "empty" : "active");
    if (mode !== "active") {
      hostEl.innerHTML = renderSwarmPanelHtml(state);
      state.renderedMode = mode;
      state.renderedTab = "";
      return;
    }

    const members = extractMembersArray(state.data);
    const board = Array.isArray(state.data.board) ? state.data.board : [];
    const boardTotal = Number(state.data.board_total ?? board.length);
    const title = state.data?.members?.title || state.data?.plan?.goal?.title || "Swarm";

    /* First active mount: build stable shell once */
    const bodyHost = typeof hostEl.querySelector === "function"
      ? hostEl.querySelector('[data-swarm-body="true"]')
      : null;
    if (state.renderedMode !== "active" || !bodyHost) {
      hostEl.innerHTML = renderSwarmPanelHtml(state);
      state.renderedMode = "active";
      state.renderedTab = state.activeTab;
      bindShellControls();
      bindBodyActions(hostEl);
      if (state.activeTab === "board") {
        bindBoardFilter(hostEl.querySelector?.('[data-swarm-board-filter="true"]'));
      }
      return;
    }

    /* Non-destructive in-place header & tablist update */
    const titleEl = hostEl.querySelector('[data-swarm-title="true"]');
    if (titleEl) {
      titleEl.textContent = title;
      if (typeof titleEl.setAttribute === "function") titleEl.setAttribute("title", title);
    }
    const labels = {
      overview: "Overview",
      board: `Board ${boardTotal}`,
      members: `Members ${members.length}`,
      graph: "Graph"
    };
    for (const btn of hostEl.querySelectorAll("[data-swarm-tab]")) {
      const id = btn.getAttribute("data-swarm-tab") || "";
      const on = state.activeTab === id;
      if (labels[id]) btn.textContent = labels[id];
      btn.setAttribute("aria-selected", on ? "true" : "false");
      btn.className = `px-2.5 py-1.5 text-xs font-medium border-b-2 transition-colors cursor-pointer bg-transparent ${on ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"}`;
    }

    /* Preserve scrollTop across updates */
    const prevPanel = bodyHost.querySelector?.("[data-swarm-tab-panel]");
    const prevScrollTop = prevPanel ? Number(prevPanel.scrollTop || 0) : 0;

    /* On Board tab: keep input DOM node, focus, and cursor selection completely untouched */
    if (state.activeTab === "board" && state.renderedTab === "board") {
      const boardList = bodyHost.querySelector?.('[data-swarm-board-list="true"]');
      const filterInput = bodyHost.querySelector?.('[data-swarm-board-filter="true"]');
      if (boardList && filterInput) {
        bindBoardFilter(filterInput);
        boardList.innerHTML = renderBoardRowsHtml({ board, filter: state.boardFilter });
        if (prevPanel) prevPanel.scrollTop = prevScrollTop;
        return;
      }
    }

    /* Render current tab into bodyHost only (header + tablist stay intact) */
    if (state.activeTab === "board") {
      bodyHost.innerHTML = renderBoardTab({ board, filter: state.boardFilter });
      bindBoardFilter(bodyHost.querySelector?.('[data-swarm-board-filter="true"]'));
    } else if (state.activeTab === "members") {
      bodyHost.innerHTML = renderMembersTab({ members, board });
      bindBodyActions(bodyHost);
    } else if (state.activeTab === "graph") {
      bodyHost.innerHTML = renderGraphTab({ members });
    } else {
      bodyHost.innerHTML = renderOverviewTab({ data: state.data, members, board, showAllRunning: state.showAllRunning });
      bindBodyActions(bodyHost);
    }
    state.renderedTab = state.activeTab;

    const nextPanel = bodyHost.querySelector?.("[data-swarm-tab-panel]");
    if (nextPanel && prevScrollTop > 0) nextPanel.scrollTop = prevScrollTop;
  };

  const fetchSwarm = () => {
    if (destroyed || options.fetchLive === false || !fetchImpl) return Promise.resolve(false);
    if (isDetached()) {
      destroy();
      return Promise.resolve(false);
    }
    if (typeof document !== "undefined" && document.hidden) return Promise.resolve(false);

    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
    }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    activeAbort = controller;
    const myEpoch = ++fetchEpoch;

    const qs = new URLSearchParams();
    if (conversationId) qs.set("id", conversationId);
    qs.set("board_limit", String(boardLimit));
    const fetchOpts = controller
      ? { credentials: "include", signal: controller.signal }
      : { credentials: "include" };

    return fetchImpl(`${remoteBase}/api/swarm?${qs.toString()}`, fetchOpts)
      .then((r) => {
        if (!r || !r.ok) return null;
        return typeof r.json === "function" ? r.json().catch(() => null) : null;
      })
      .then((data) => {
        if (destroyed || myEpoch !== fetchEpoch || isDetached()) {
          if (isDetached()) destroy();
          return false;
        }
        if (activeAbort === controller) activeAbort = null;
        if (!isValidSwarmPayload(data)) {
          /* Preserve existing valid state on transient non-200 or malformed response */
          if (!state.data) {
            state.loading = false;
            state.data = { ok: false, active: false };
            paint();
          }
          return false;
        }
        state.loading = false;
        state.data = data;
        paint();
        return true;
      })
      .catch(() => {
        if (destroyed || myEpoch !== fetchEpoch) return false;
        if (activeAbort === controller) activeAbort = null;
        if (!state.data) {
          state.loading = false;
          state.data = { ok: false, active: false };
          paint();
        }
        return false;
      });
  };

  paint();
  fetchSwarm();
  if (options.fetchLive !== false) {
    timer = setInterval(fetchSwarm, options.pollMs || 5000);
  }

  const handle = {
    refresh: fetchSwarm,
    setTab: (tab) => { state.activeTab = tab; paint(); },
    getState: () => ({
      activeTab: state.activeTab,
      boardFilter: state.boardFilter,
      loading: state.loading,
      hasData: Boolean(state.data && state.data.active !== false),
      destroyed
    }),
    destroy
  };
  hostHandles.set(hostEl, handle);
  return handle;
}

if (typeof window !== "undefined") {
  window.csgRenderSwarmPanel = renderSwarmPanel;
  window.CSGSwarmPanel = Object.freeze({
    renderSwarmPanelHtml,
    renderSwarmPanel
  });
}
