/*
 * Data-driven Darkmatter Agent Surfaces Controller
 *
 * Aligns 1:1 with:
 *   - @infra (src/accounts/csg_accounts.h/.c): primary vs rotation account model,
 *     quota_floor_pct = 5.0, default 5 models from csg_account_seed_default_models.
 *   - @oauth (src/providers/csg_provider_table.c, src/adapter/csg_tool_adapter.c):
 *     exact provider slugs and 1:1 native tool names.
 *   - Captured DOM/state machine (parity/reverse/bundles/main.js):
 *     SubagentNode, kCa sort order, CortexStepStatus, CascadeRunStatus,
 *     status-loading-spinner, status-unread-dot (Vld tone map), Local Permissions.
 *   - Thin A/B toggle (?ab=agents&mode=js|custom) via window.CSGVdomApplier
 *     backed by pure-C11 zero-malloc emitter src/uikit/agents/csg_uikit_agents.c.
 */

(function () {
  "use strict";

  const AGENTS_SURFACE_ID = 8; /* CSG_SURF_ID_AGENTS in src/web/csg_uikit.h */

  function getAgentsRenderMode() {
    try {
      const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
      if (applier && typeof applier.getMode === "function") {
        return applier.getMode("agents");
      }
      if (applier && typeof applier.shouldUseCustom === "function") {
        return applier.shouldUseCustom("agents") ? "custom" : "js";
      }
    } catch {}
    return "js";
  }

  function shouldUseCustomAgents() {
    try {
      const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
      return Boolean(
        applier &&
          typeof applier.shouldUseCustom === "function" &&
          applier.shouldUseCustom("agents")
      );
    } catch {
      return false;
    }
  }

  let customMountPromise = null;
  function mountCustomAgentsSurface(containerEl, options) {
    const root = containerEl || (typeof document !== "undefined" ? document.getElementById("agy-agents-root") : null);
    if (!shouldUseCustomAgents()) {
      if (root && root.dataset) delete root.dataset.abMode;
      return Promise.resolve({ mode: "js", mounted: false });
    }
    if (root && root.dataset) {
      root.dataset.abMode = "custom";
    }
    const applier = typeof window !== "undefined" ? window.CSGVdomApplier : null;
    if (!applier || typeof applier.mountSurface !== "function" || typeof document === "undefined") {
      return Promise.resolve({ mode: "custom", mounted: false, reason: "applier-unavailable" });
    }
    if (customMountPromise && !(options && options.force)) {
      return customMountPromise;
    }
    let slot = (options && options.slot) || document.getElementById("csg-slot-agents-vdom");
    if (!slot) {
      slot = document.createElement("div");
      slot.id = "csg-slot-agents-vdom";
      slot.dataset.owner = "ui-agents-vdom";
      slot.dataset.abMode = "custom";
      slot.hidden = true;
      (document.body || root).appendChild(slot);
    }
    customMountPromise = Promise.resolve()
      .then(() => applier.mountSurface(AGENTS_SURFACE_ID, slot, options || {}))
      .then((res) => ({ mode: "custom", mounted: Boolean(res && res.patchLen > 0), surfaceId: AGENTS_SURFACE_ID, result: res }))
      .catch(() => ({ mode: "custom", mounted: false, surfaceId: AGENTS_SURFACE_ID, reason: "wasm-fallback" }));
    return customMountPromise;
  }

  const J2W_AGENTS_NODE = Object.freeze({
    select: 811,
    spawn: 812,
    stop: 813
  });
  const J2W_EV_CLICK = 1 << 1;

  function dispatchAgentsJs2Wasm(nodeId, eventMask, payload) {
    try {
      const client = typeof window !== "undefined" ? window.CSGJs2WasmClient : null;
      if (!client || typeof client.dispatchEvent !== "function") return;
      const raw = typeof payload === "string" ? payload : JSON.stringify(payload || {});
      Promise.resolve(client.dispatchEvent(nodeId, eventMask, raw)).catch(() => {});
    } catch {}
  }

  /* All 20 C event action names from src/uikit/agents/csg_uikit_agents.c:390-409 */
  const AGENTS_ACTIONS = Object.freeze({
    7001: "agents.select_session",
    7002: "agents.toggle_todo",
    7003: "agents.proceed_plan",
    7004: "agents.toggle_tool_result",
    7005: "agents.step_accept",
    7006: "agents.step_reject",
    7007: "agents.open_model_picker",
    7008: "agents.open_permissions_menu",
    7009: "agents.set_permission.request_review",
    7010: "agents.set_permission.auto",
    7011: "agents.set_permission.turbo",
    7012: "agents.toggle_orchestrator_mode",
    7013: "agents.pick_orchestrator_model",
    7014: "agents.toggle_aux_panel",
    7015: "agents.select_subagent",
    7016: "agents.expand_subagent",
    7017: "agents.stop_subagent",
    7018: "agents.toggle_subagent_children",
    7019: "agents.toggle_background_tasks",
    7020: "agents.toggle_kali_panel",
    7021: "agents.open_embed",
    7022: "agents.background_task_copy",
    7023: "agents.background_task_expand",
    7024: "agents.subagent_permission_source",
    7025: "agents.subagent_steps_toggle",
    7026: "agents.subagent_open_full_view",
    7027: "agents.subagents_see_more",
    7028: "agents.open_swarm_board",
    7029: "agents.refresh_swarms_skills"
  });

  /* Exact provider native tool tables from src/adapter/csg_tool_adapter.c */
  const PROVIDER_TOOLS = {
    antigravity: {
      label: "Darkmatter",
      read_file: "read_file",
      write_file: "write_file",
      edit_file: "edit_file",
      run_command: "run_command",
      grep_search: "grep_search",
      glob_files: "find_by_name",
      list_dir: "list_dir",
      web_search: "search_web",
      web_fetch: "read_url_content",
      spawn_agent: "invoke_subagent",
      ask_user: "notify_user",
      mcp_list_resources: "list_resources",
      mcp_read_resource: "read_resource"
    },
    "gemini-cli": {
      label: "Gemini CLI",
      read_file: "read_file",
      write_file: "write_file",
      edit_file: "replace",
      run_command: "run_shell_command",
      grep_search: "grep_search",
      glob_files: "glob",
      list_dir: "list_directory",
      web_search: "google_web_search",
      web_fetch: "web_fetch",
      spawn_agent: "invoke_agent",
      ask_user: "ask_user",
      mcp_list_resources: "list_mcp_resources",
      mcp_read_resource: "read_mcp_resource"
    },
    "ai-studio": {
      label: "Google AI Studio",
      read_file: "read_file",
      write_file: "write_file",
      edit_file: "edit_file",
      run_command: "run_command",
      grep_search: "grep_search",
      glob_files: "find_by_name",
      list_dir: "list_dir",
      web_search: "search_web",
      web_fetch: "read_url_content",
      spawn_agent: "invoke_subagent",
      ask_user: "notify_user"
    },
    "claude-code": {
      label: "Claude Code",
      read_file: "Read",
      write_file: "Write",
      edit_file: "Edit",
      run_command: "Bash",
      grep_search: "Grep",
      glob_files: "Glob",
      list_dir: "Glob",
      web_search: "WebSearch",
      web_fetch: "WebFetch",
      spawn_agent: "Agent",
      ask_user: "AskUserQuestion"
    },
    "minimax-code": {
      label: "MiniMax Code",
      read_file: "read_file",
      write_file: "write_file",
      edit_file: "edit_file",
      run_command: "run_command",
      grep_search: "grep_search",
      glob_files: "find_by_name",
      list_dir: "list_dir",
      web_search: "search_web",
      web_fetch: "read_url_content",
      spawn_agent: "invoke_subagent",
      ask_user: "notify_user",
      mcp_list_resources: "list_resources",
      mcp_read_resource: "read_resource"
    },
    opencode: {
      label: "OpenCode",
      read_file: "read",
      write_file: "write",
      edit_file: "edit",
      run_command: "bash",
      grep_search: "grep",
      glob_files: "glob",
      web_search: "websearch",
      web_fetch: "webfetch",
      spawn_agent: "task",
      ask_user: "question"
    },
    freebuff: {
      label: "Freebuff",
      read_file: "read_files",
      write_file: "write_file",
      edit_file: "str_replace",
      run_command: "run_terminal_command",
      grep_search: "code_search",
      glob_files: "glob",
      list_dir: "list_directory",
      web_search: "web_search",
      web_fetch: "read_url",
      spawn_agent: "spawn_agents",
      ask_user: "ask_user"
    }
  };

  /* Exact default models from src/accounts/csg_accounts.c (csg_account_seed_default_models) */
  const MODELS = [
    { id: "gemini-neon-medium", family: "gemini", label: "Gemini Neon", tier: "Medium", isOrchestrator: false },
    { id: "orchestrator-gemini-neon-medium", family: "orchestrator", label: "Orchestrator Gemini Neon", tier: "Medium", isOrchestrator: true },
    { id: "claude-sonnet-5-5-medium", family: "claude", label: "Claude Sonnet 5.5", tier: "Medium", isOrchestrator: false },
    { id: "gemini-helium-medium", family: "gemini", label: "Gemini Helium", tier: "Medium", isOrchestrator: false },
    { id: "gemini-hydrogen-medium", family: "gemini", label: "Gemini Hydrogen", tier: "Medium", isOrchestrator: false }
  ];

  /* Verbatim 16x16 family SVGs matching live.css .agy-model-logo */
  const FAMILY_SVGS = Object.freeze({
    orchestrator: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"orchestrator\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"shrink-0 select-none agy-gemini-logo agy-model-logo csg-family-icon\" style=\"display:block;width:16px;height:16px;\"><defs><linearGradient id=\"agy-ag-orch-base\" x1=\"15%\" y1=\"15%\" x2=\"85%\" y2=\"85%\"><stop offset=\"0%\" stop-color=\"#b668a4\"/><stop offset=\"48%\" stop-color=\"#3884f4\"/><stop offset=\"100%\" stop-color=\"#4cbd9f\"/></linearGradient><radialGradient id=\"agy-ag-orch-top\" cx=\"50%\" cy=\"6%\" r=\"52%\"><stop offset=\"0%\" stop-color=\"#b668a4\"/><stop offset=\"45%\" stop-color=\"#994b75\" stop-opacity=\"0.72\"/><stop offset=\"100%\" stop-color=\"#994b75\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ag-orch-left\" cx=\"6%\" cy=\"50%\" r=\"50%\"><stop offset=\"0%\" stop-color=\"#caaa6f\"/><stop offset=\"48%\" stop-color=\"#c8af6c\" stop-opacity=\"0.78\"/><stop offset=\"100%\" stop-color=\"#c8af6c\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ag-orch-bot\" cx=\"50%\" cy=\"94%\" r=\"52%\"><stop offset=\"0%\" stop-color=\"#4cbd9f\"/><stop offset=\"48%\" stop-color=\"#3eaf91\" stop-opacity=\"0.78\"/><stop offset=\"100%\" stop-color=\"#3eaf91\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ag-orch-right\" cx=\"94%\" cy=\"50%\" r=\"54%\"><stop offset=\"0%\" stop-color=\"#3990f9\"/><stop offset=\"52%\" stop-color=\"#3884f4\" stop-opacity=\"0.82\"/><stop offset=\"100%\" stop-color=\"#3884f4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-orch-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-orch-top)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-orch-left)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-orch-bot)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-orch-right)\"/></svg>",
    gemini: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"shrink-0 select-none agy-gemini-logo agy-model-logo csg-family-icon\" style=\"display:block;width:16px;height:16px;\"><defs><linearGradient id=\"agy-ag-gem-base\" x1=\"15%\" y1=\"15%\" x2=\"85%\" y2=\"85%\"><stop offset=\"0%\" stop-color=\"#b668a4\"/><stop offset=\"48%\" stop-color=\"#3884f4\"/><stop offset=\"100%\" stop-color=\"#4cbd9f\"/></linearGradient><radialGradient id=\"agy-ag-gem-top\" cx=\"50%\" cy=\"6%\" r=\"52%\"><stop offset=\"0%\" stop-color=\"#b668a4\"/><stop offset=\"45%\" stop-color=\"#994b75\" stop-opacity=\"0.72\"/><stop offset=\"100%\" stop-color=\"#994b75\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ag-gem-left\" cx=\"6%\" cy=\"50%\" r=\"50%\"><stop offset=\"0%\" stop-color=\"#caaa6f\"/><stop offset=\"48%\" stop-color=\"#c8af6c\" stop-opacity=\"0.78\"/><stop offset=\"100%\" stop-color=\"#c8af6c\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ag-gem-bot\" cx=\"50%\" cy=\"94%\" r=\"52%\"><stop offset=\"0%\" stop-color=\"#4cbd9f\"/><stop offset=\"48%\" stop-color=\"#3eaf91\" stop-opacity=\"0.78\"/><stop offset=\"100%\" stop-color=\"#3eaf91\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-ag-gem-right\" cx=\"94%\" cy=\"50%\" r=\"54%\"><stop offset=\"0%\" stop-color=\"#3990f9\"/><stop offset=\"52%\" stop-color=\"#3884f4\" stop-opacity=\"0.82\"/><stop offset=\"100%\" stop-color=\"#3884f4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-gem-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-gem-top)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-gem-left)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-gem-bot)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-ag-gem-right)\"/></svg>",
    claude: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"claude\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"#d97757\" class=\"agy-model-logo shrink-0 select-none agy-claude-logo\" style=\"display:block;width:16px;height:16px;color:#d97757;\"><path d=\"M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z\"/></svg>",
    openai: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"chatgpt\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"#10a37f\" class=\"agy-model-logo shrink-0 select-none agy-openai-logo\" style=\"display:block;width:16px;height:16px;color:#10a37f;\"><path d=\"M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z\" fill=\"#10a37f\"/></svg>",
    deepseek: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"deepseek\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"#4d6bfe\" class=\"agy-model-logo shrink-0 select-none agy-deepseek-logo\" style=\"display:block;width:16px;height:16px;color:#4d6bfe;\"><path d=\"M21.4 10.6c-.9-.2-1.8.1-2.5.7-.4.3-.8.3-1.1 0-1.2-1.1-2.9-1.9-5.1-2.2-.8-.1-1.3-.7-1.1-1.5.2-.6.7-1 1.3-1 .5 0 .9-.4.9-.9s-.4-.9-.9-.9c-1.5 0-2.8 1-3.1 2.5-.1.6-.7 1.1-1.3 1.1-3.1.2-5.7 2.2-6.6 5.2-.5 1.8-.3 3.7.7 5.2.9 1.4 2.4 2.4 4.2 2.7 1.2.2 2.5.3 3.8.3 4.3 0 8.1-2 10.2-5.5.4-.7.8-1.5 1-2.3.3-.9.7-1.5 1.3-2 .4-.3.4-1-.1-1.2-.5-.2-1-.2-1.6-.2zM9.2 14.3c-.7 0-1.2-.5-1.2-1.2s.5-1.2 1.2-1.2 1.2.5 1.2 1.2-.5 1.2-1.2 1.2zm6.8 2.4c-1.2 1.5-3.1 2.3-5.2 2.3-1.1 0-2.2-.1-3.2-.4-.4-.1-.6-.5-.5-.9.1-.4.5-.6.9-.5.9.2 1.8.3 2.8.3 1.7 0 3.2-.6 4.1-1.7.3-.3.7-.4 1-.1.3.3.4.7.1 1z\" fill=\"#4d6bfe\"/></svg>",
    minimax: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"minimax\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" class=\"agy-model-logo shrink-0 select-none\" style=\"display:block;width:16px;height:16px;\"><defs><linearGradient id=\"agy-mm-g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#ff6b6b\"/><stop offset=\"50%\" stop-color=\"#e23b7c\"/><stop offset=\"100%\" stop-color=\"#7c3aed\"/></linearGradient></defs><rect x=\"0.5\" y=\"0.5\" width=\"23\" height=\"23\" rx=\"5\" fill=\"#000000\"/><rect x=\"3.5\" y=\"9\" width=\"2.4\" height=\"6\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"7.1\" y=\"6\" width=\"2.4\" height=\"12\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"10.7\" y=\"8\" width=\"2.4\" height=\"8\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"14.3\" y=\"4.5\" width=\"2.4\" height=\"15\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"17.9\" y=\"8.5\" width=\"2.4\" height=\"7\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/></svg>",
    opencode: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"opencode\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"#8b5cf6\" fill-rule=\"evenodd\" class=\"agy-model-logo shrink-0 select-none agy-opencode-logo\" style=\"display:block;width:16px;height:16px;color:#8b5cf6;\"><path d=\"M16 6H8v12h8V6zm4 16H4V2h16v20z\"></path></svg>",
    freebuff: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"freebuff\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#22c55e\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"agy-model-logo shrink-0 select-none\" style=\"display:block;width:16px;height:16px;\"><path d=\"M13 2 3 14h9l-1 8 10-12h-9l1-8Z\"/></svg>",
    aistudio: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"agy-model-logo shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:16px;height:16px;\"><defs><linearGradient id=\"agy-ais-g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#4285f4\"/><stop offset=\"100%\" stop-color=\"#9b72cb\"/></linearGradient></defs><path d=\"M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z\" fill=\"url(#agy-ais-g)\"/></svg>"
  });

  function familyIconHTML(family) {
    return FAMILY_SVGS[family] || FAMILY_SVGS.orchestrator;
  }

  /* Exact Local Permissions / execution mode labels from main.js @5601863 */
  const PERMISSION_PRESETS = [
    { id: "request_review", label: "Request Review" },
    { id: "auto", label: "Auto" },
    { id: "turbo", label: "Always Proceed" },
    { id: "sandbox", label: "Proceed in Sandbox" }
  ];

  /* Exact kCa subagent sort priority from parity/reverse/bundles/main.js @2470269 */
  const SUBAGENT_ORDER = { needsAttention: 0, running: 1, done: 2, killed: 3 };

  const state = {
    provider: "antigravity",
    selectedSessionId: "cantseegravity",
    selectedSubagentId: "sa-1",
    phase: "phase:working",
    permissionPreset: "turbo",
    orchestratorMode: "default",
    selectedModelId: "orchestrator-gemini-neon-medium",
    auxOpen: true,
    showAllSubagents: false,
    showBgTasks: false,
    openMenu: null,
    account: {
      email: "",
      role: "primary",
      state: "active",
      quotaFloorPct: 5.0,
      usedRotation: false
    },
    sessions: [
      { id: "powerMouse", title: "powerMouse", section: "Pinned", status: "idle", age: "1h", tone: "muted" },
      { id: "kruger", title: "kruger", section: "Pinned", status: "running", age: "", tone: "primary" },
      { id: "holyWisp", title: "holyWisp", section: "Pinned", status: "unread", age: "", tone: "primary" },
      { id: "cantseegravity", title: "cantseegravity", section: "Pinned", status: "running", age: "", tone: "primary" },
      { id: "lil-xan", title: "lil xan", section: "Pinned", status: "attention", age: "", tone: "amber" },
      { id: "vibeOS", title: "vibeOS", section: "Unread", status: "unread", age: "", tone: "primary" },
      { id: "fracital", title: "fracital", section: "Unread", status: "error", age: "", tone: "error" }
    ],
    todos: [
      { id: "t1", text: "Enumerate captured agent surfaces and geometry.json rects", done: true },
      { id: "t2", text: "Recycle compiled_tailwind.css keyframes and custom_properties.json tokens", done: true },
      { id: "t3", text: "Bind tool rows and approval prompts to @oauth provider tools & @infra quotas", done: false }
    ],
    toolCalls: [
      {
        id: "tc-1",
        genericTool: "read_file",
        status: "DONE",
        summary: "src/web/csg_uikit.h (57 lines)",
        result: "typedef struct csg_uikit_surface { const char *name; ... } csg_uikit_surface_t;",
        expanded: true
      },
      {
        id: "tc-2",
        genericTool: "run_command",
        status: "RUNNING",
        summary: "gcc -std=c11 test_uikit_agents.c && ./test_uikit_agents",
        result: "PASS test_uikit_agents nodes=52 tokens=28 events=20 patch_bytes=6857 allocs=0",
        expanded: true
      },
      {
        id: "tc-3",
        genericTool: "spawn_agent",
        status: "WAITING",
        summary: "Goal Command Clear Researcher",
        result: "Awaiting user approval before executing sandboxed subagent command.",
        expanded: false
      }
    ],
    approvals: [
      {
        id: "ap-1",
        cascadeId: "sa-2",
        genericTool: "run_command",
        commandPreview: "git status && gcc -std=c11 -Wall -Wextra -Werror src/uikit/agents/test_uikit_agents.c",
        decision: null
      }
    ],
    subagents: [
      {
        id: "sa-2",
        title: "Environment Picker Sections Redesign",
        modelFamily: "claude",
        modelLabel: "Claude Sonnet 5.5",
        status: "needsAttention",
        needsAttention: true,
        genericTool: "run_command",
        expanded: true,
        children: [
          { id: "sa-2a", title: "CSS Token Diff Inspector", modelFamily: "gemini", modelLabel: "Gemini Neon", status: "done", needsAttention: false, expanded: false, children: [] }
        ]
      },
      {
        id: "sa-1",
        title: "Goal Command Clear Researcher",
        modelFamily: "orchestrator",
        modelLabel: "Orchestrator Gemini Neon",
        status: "running",
        needsAttention: false,
        genericTool: "grep_search",
        expanded: false,
        children: [
          { id: "sa-1a", title: "DOM Rects Verifier", modelFamily: "gemini", modelLabel: "Gemini Helium", status: "running", needsAttention: false, expanded: false, children: [] },
          { id: "sa-1b", title: "Bundle State Machine Parser", modelFamily: "claude", modelLabel: "Claude Sonnet 5.5", status: "done", needsAttention: false, expanded: false, children: [] }
        ]
      },
      { id: "sa-3", title: "Workspace Disk Cleaner and Kruger Unstick", modelFamily: "gemini", modelLabel: "Gemini Neon", status: "running", needsAttention: false, expanded: false, children: [] },
      { id: "sa-4", title: "Provider Tool Adapter Parity Audit", modelFamily: "claude", modelLabel: "Claude Sonnet 5.5", status: "done", needsAttention: false, expanded: false, children: [] },
      { id: "sa-5", title: "Primary Account Quota Verifier", modelFamily: "orchestrator", modelLabel: "Orchestrator Gemini Neon", status: "done", needsAttention: false, expanded: false, children: [] },
      { id: "sa-6", title: "Status Pill Contrast Checker", modelFamily: "gemini", modelLabel: "Gemini Hydrogen", status: "done", needsAttention: false, expanded: false, children: [] },
      { id: "sa-7", title: "SavedDestination Route Mapper", modelFamily: "gemini", modelLabel: "Gemini Helium", status: "done", needsAttention: false, expanded: false, children: [] },
      { id: "sa-8", title: "Subagent Tree Collapse Guard", modelFamily: "claude", modelLabel: "Claude Sonnet 5.5", status: "done", needsAttention: false, expanded: false, children: [] },
      { id: "sa-9", title: "Stale Worker Cleanup", modelFamily: "gemini", modelLabel: "Gemini Neon", status: "killed", needsAttention: false, expanded: false, children: [] }
    ],
    backgroundTasks: [
      { id: "bg-1", title: "csg_vdom zero-alloc soak check", status: "running" },
      { id: "bg-2", title: "parity/dom geometry diff watcher", status: "running" }
    ],
    liveSwarms: [],
    liveSkills: [],
    liveTools: [],
    swarmsLoaded: false,
    skillsLoaded: false,
    toolsLoaded: false,
    apiBase: ""
  };

  function nativeToolName(genericTool) {
    const table = PROVIDER_TOOLS[state.provider] || PROVIDER_TOOLS.antigravity;
    return table[genericTool] || genericTool;
  }

  const UNREAD_TONE_CLASSES = Object.freeze({
    primary: "bg-primary",
    error: "bg-red-600",
    amber: "bg-amber-500",
    muted: "bg-muted-foreground"
  });

  const MATERIAL_ICON_PATHS = Object.freeze({
    block: "M331.86-129.92q-69.37-29.92-120.68-81.21T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100t-148.2-29.92ZM480-160q56.29,0 108.42-19.04t95.28-55.12L234.15-683.69q-35.69,43.15-54.92,95.28T160-480q0,134 93,227t227,93ZM725.85-276.31q36.08-43.15 55.12-95.28T800-480q0-134-93-227T480-800q-56.43,0-108.68,18.85t-95.02,55.31L725.85-276.31ZM480-480Z",
    check_circle: "M423.23-309.85L692.15-578.77L650-620.92L423.23-394.15l-114-114L267.08-466L423.23-309.85ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z",
    stop_circle: "M330-330H630V-630H330v300ZM480.07-100q-78.84,0-148.2-29.92T211.18-211.13T129.93-331.76T100-479.93t29.92-148.2t81.21-120.68t120.63-81.25T479.93-860t148.2,29.92t120.68,81.21t81.25,120.63T860-480.07t-29.92,148.2T748.87-211.18T628.24-129.93T480.07-100ZM480-160q134,0 227-93t93-227T707-707T480-800T253-707T160-480t93,227t227,93Zm0-320Z",
    lock: "M252.31-100q-29.92,0-51.11-21.19T180-172.31V-547.69q0-29.92 21.19-51.11T252.31-620H300v-80q0-74.92 52.54-127.46T480-880t127.46,52.54T660-700v80h47.69q29.92,0 51.11,21.19T780-547.69v375.38q0,29.92-21.19,51.11T707.69-100H252.31Zm0-60H707.69q5.39,0 8.85-3.46t3.46-8.85V-547.69q0-5.39-3.46-8.85T707.69-560H252.31q-5.39,0-8.85,3.46T240-547.69v375.38q0,5.39 3.46,8.85t8.85,3.46ZM529.58-310.42Q550-330.85 550-360t-20.42-49.58T480-430t-49.58,20.42T410-360t20.42,49.58T480-290t49.58-20.42ZM360-620H600v-80q0-50-35-85t-85-35t-85,35t-35,85v80ZM240-160q0,0 0-3.46t0-8.85V-547.69q0-5.39 0-8.85t0-3.46t0,3.46t0,8.85v375.38q0,5.39 0,8.85t0,3.46Z",
    check: "M382-339.38L727.54-684.92q8.92-8.92 20.88-9.12t21.27,9.12T779-663.54t-9.31,21.38l-362.38,363Q396.46-268.31 382-268.31t-25.31-10.85l-167-167q-8.92-8.92-8.81-21.19t9.42-21.58t21.38-9.31t21.38,9.31L382-339.38Z",
    keyboard_arrow_down: "M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z",
    chevron_right: "M517.85-480l-184-184L376-706.15L602.15-480L376-253.85L333.85-296l184-184Z",
    more_horiz: "M249.23-420q-24.75,0-42.37-17.62T189.23-480t17.62-42.37T249.23-540t42.37,17.62T309.23-480t-17.62,42.37T249.23-420ZM480-420q-24.75,0-42.37-17.62T420-480t17.62-42.37T480-540t42.37,17.62T540-480t-17.62,42.37T480-420Zm230.77,0q-24.75,0-42.37-17.62T650.77-480t17.62-42.37T710.77-540t42.37,17.62T770.77-480t-17.62,42.37T710.77-420Z",
    keep_off: "M660-820v60H620v307l-60-60V-760H400v87l-64.31-64.31l-20.31-43H300V-820H660ZM480-90l-30-30V-340H268.46v-60L340-471.54v-62.92l-254.77-256l42.15-42.15L817.23-142.77l-43.38,42.15L534.46-340H510v220L480-90ZM354-400H475.23l-74-73.23L400-446l-46,46ZM480-593ZM401.23-473.23Z",
    mark_chat_unread: "M100-118.46V-787.69Q100-818 121-839t51.31-21H574q-3.23,15-3.42,29.81T572.46-800H172.31q-4.62,0-8.46,3.85T160-787.69v523.08L216-320H787.69q4.62,0 8.46-3.85t3.85-8.46V-635.15Q817.23-639 832.04-645T860-660.77v328.46Q860-302 839-281t-51.31,21H241.54L100-118.46Zm60-669.23v455.38q0,5.39 0,8.85t0,3.46v27.69V-787.69q0-5.39 0-8.85t0-3.46q0,9.23 0,10.77t0,1.54Zm522.12,44.81Q650-775 650-820.77t32.12-77.88T760-930.77t77.88,32.12T870-820.77t-32.12,77.88T760-710.77t-77.88-32.12Z",
    content_copy: "M362.31-260Q332-260 311-281t-21-51.31V-787.69Q290-818 311-839t51.31-21H697.69Q728-860 749-839t21,51.31v455.38Q770-302 749-281t-51.31,21H362.31Zm0-60H697.69q4.62,0 8.46-3.85t3.85-8.46V-787.69q0-4.62-3.85-8.46T697.69-800H362.31q-4.62,0-8.46,3.85T350-787.69v455.38q0,4.62 3.85,8.46t8.46,3.85Zm-140,200Q192-120 171-141t-21-51.31V-677.69q0-12.77 8.62-21.38T180-707.69t21.38,8.62T210-677.69v485.38q0,4.62 3.85,8.46t8.46,3.85H587.69q12.77,0 21.38,8.62T617.69-150t-8.62,21.38T587.69-120H222.31ZM350-320q0,0 0-3.85t0-8.46V-787.69q0-4.62 0-8.46t0-3.85t0,3.85t0,8.46v455.38q0,4.62 0,8.46t0,3.85Z",
    archive: "M480-256.16L626.15-402.31L584-444.46l-74,74v-178H450v178l-74-74l-42.15,42.15L480-256.16ZM200-643.85v431.54q0,5.39 3.46,8.85t8.85,3.46H747.69q5.39,0 8.85-3.46t3.46-8.85V-643.85H200ZM215.39-140q-29.92,0-52.65-22.73T140-215.39V-679.77q0-12.85 4.12-24.5t12.35-21.5l56.15-67.92q9.85-12.85 24.62-19.58T268.46-820h422.3q16.46,0 31.42,6.73T747-793.69L803.54-725q8.23,9.85 12.35,21.69T820-678.61v463.23q0,29.92-22.73,52.65T744.61-140H215.39Zm0.23-563.84H744l-43.62-51.92q-1.92-1.92-4.42-3.08T690.77-760H268.85q-2.69,0-5.19,1.15t-4.42,3.08l-43.62,51.92ZM480-421.92Z",
    delete: "M292.31-140q-29.92,0-51.11-21.19T220-212.31V-720H180v-60H360v-35.38H600V-780H780v60H740v507.69Q740-182 719-161t-51.31,21H292.31ZM680-720H280v507.69q0,5.39 3.46,8.85t8.85,3.46H667.69q4.62,0 8.46-3.85t3.85-8.46V-720ZM376.16-280h60V-640h-60v360Zm147.69,0h60V-640h-60v360ZM280-720v507.69q0,5.39 0,8.85t0,3.46t0-3.46t0-8.85V-720Z",
    open_in_new: "M212.31-140Q182-140 161-161t-21-51.31V-747.69Q140-778 161-799t51.31-21H464.61v60H212.31q-4.62,0-8.46,3.85T200-747.69v535.38q0,4.62 3.85,8.46t8.46,3.85H747.69q4.62,0 8.46-3.85t3.85-8.46V-464.61h60v252.31Q820-182 799-161t-51.31,21H212.31ZM388.77-346.62l-42.15-42.15L717.85-760H560v-60H820v260H760V-717.85L388.77-346.62Z",
    hotbox: "M208.85-197.69H713.46q3.85,0 6.35-2.69t2.5-6.54V-359q0-11 5.88-20.23t16.5-13.08l14.54-6.77q18.31-6.85 29.54-23.54T800-461.15q0-21.62-11.23-38.42t-29.54-24.04l-13.92-6.15q-10.62-3.85-16.81-12.77t-6.19-20.54V-715.38q0-4.23-2.5-6.73t-6.35-2.5H565.69q-13.46,0-23.23-8.35t-11.77-21.81l-3.08-20.92q-3.77-25.85-22.38-43.92t-44.08-18.08q-26.08,0-44.69,18.08t-22.38,43.92L391-754.77q-2,13.46-11.77,21.81T356-724.62H208.46q-3.46,0-5.96,2.5t-2.5,6.73V-624q51.77,17.15 84.15,62.04t32.38,100.81q0,57.31-32.19,102.19T200-297.69v90.77q0,3.85 2.5,6.54t6.35,2.69Zm0,60q-29,0-48.92-20.12T140-206.92V-323.85q0-9.85 6.65-17t16.5-9.15q39.77-8.38 66.58-38.62t26.81-72.54q0-39.77-26.81-70.08t-66.58-40.46q-9.85-2.62-16.5-9.96T140-598.85V-715.38q0-28.77 20.04-49t48.42-20.23H334.69q6.62-47.92 42.15-80.5t84.31-32.58q48.15,0 83.69,32.58t42.77,80.5H713.46q28.38,0 48.61,20.23t20.23,49v136.69q34.85,14.15 56.27,46.23T860-461.15q0,39.08-21.42,70.96t-56.27,46.58v136.69q0,29-20.23,49.11t-48.61,20.12H208.85ZM500-461.15Z",
    bar_chart: "M160-160v-400h160v400H160Zm240,0v-640h160v640H400Zm240,0v-280h160v280H640Z"
  });

  function materialIconSVG(name, size, cls) {
    const d = MATERIAL_ICON_PATHS[name];
    if (!d) return "";
    const s = size || 16;
    const c = cls ? ' class="' + cls + '"' : "";
    return (
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + s + '" height="' + s + '" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"' + c + '>' +
      '<path d="' + d + '"></path></svg>'
    );
  }

  function spinnerHTML() {
    return (
      '<span aria-hidden="true" class="grid place-content-center shrink-0 opacity-70" data-testid="status-loading-spinner" style="width: 16px; height: 16px; grid-template-columns: repeat(2, 4px); gap: 2px;">' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out 0s infinite normal none running agentStateDot;"></span>' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -1.05s infinite normal none running agentStateDot;"></span>' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.35s infinite normal none running agentStateDot;"></span>' +
      '<span data-agent-state-dot="" class="rounded-full bg-current" style="width: 4px; height: 4px; animation: 1.4s ease-in-out -0.7s infinite normal none running agentStateDot;"></span>' +
      "</span>"
    );
  }

  function taskRunningSVG() {
    return (
      '<svg aria-hidden="true" data-testid="status-task-running" class="shrink-0" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M3.7 5.2L6.7 8L3.7 10.8"></path>' +
      '<path data-agent-state-caret="" d="M8.3 10.8H12.3" style="animation: agentStateCaret 1.2s ease-in-out infinite"></path></svg>'
    );
  }

  function unreadDotHTML(tone) {
    const safeTone = UNREAD_TONE_CLASSES[tone] ? tone : "primary";
    const toneClass = UNREAD_TONE_CLASSES[safeTone];
    return (
      '<div data-testid="status-unread-dot" data-tone="' + safeTone + '" class="relative flex items-center justify-center" style="width: 16px; height: 16px;">' +
      '<div class="absolute h-3.5 w-3.5 ' + toneClass + ' rounded-full opacity-10"></div>' +
      '<div class="h-1.5 w-1.5 ' + toneClass + ' rounded-full"></div></div>'
    );
  }

  function toolStatusBadgeClass(stepStatus) {
    if (stepStatus === "DONE") return "text-emerald-500 bg-emerald-500/10";
    if (stepStatus === "WAITING") return "text-amber-500 bg-amber-500/10";
    if (stepStatus === "ERROR") return "text-red-500 bg-red-500/10";
    return "text-primary bg-primary/10";
  }

  function renderSidebar() {
    const list = document.getElementById("conversation-list-sidebar");
    if (!list) return;
    const sections = ["Pinned", "Unread"];
    let html = "";
    sections.forEach((sec) => {
      const headerTestId = sec === "Pinned" ? ' data-testid="pinned-section-header"' : "";
      html +=
        '<div data-testid="section-header" data-title="' + sec + '" data-collapsed="false">' +
        '<div' + headerTestId + ' class="group/section-header flex items-center justify-between select-none pl-2 py-1 pr-1 bg-sidebar">' +
        '<div class="flex min-w-0 flex-1 items-center gap-1.5">' +
        '<h2 class="text-sm select-none m-0 min-w-0 flex items-center text-foreground/50 font-medium">' +
        '<span class="truncate">' + sec + "</span></h2></div></div></div>";
      state.sessions.filter((s) => s.section === sec).forEach((s) => {
        const isSelected = s.id === state.selectedSessionId;
        const safeId = escapeHtmlText(s.id);
        const safeTitle = escapeHtmlText(s.title);
        let indicator = "";
        if (s.status === "running") indicator = spinnerHTML();
        else if (s.status === "unread" || s.status === "attention" || s.status === "error") indicator = unreadDotHTML(s.tone);
        else indicator = '<span class="text-xs text-muted-foreground">' + escapeHtmlText(s.age) + "</span>";
        html +=
          '<div data-testid="conversation-row-sidebar" data-cascade-id="' + safeId + '" data-pinned="' + (sec === "Pinned" ? "true" : "false") + '" data-selected="' + (isSelected ? "true" : "false") + '" data-session-id="' + safeId + '" class="relative w-full select-none [-webkit-touch-callout:none] cursor-pointer flex flex-row justify-between rounded-lg agy-sidebar-row group rounded-[7px] px-2 py-1.5 items-center hover:bg-sidebar-muted hover:![--row-bg:var(--sidebar-muted)]" style="--row-bg: var(--sidebar);">' +
          '<a href="/c/' + encodeURIComponent(s.id) + '" class="agy-button agy-button-custom inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center disabled:opacity-50 absolute inset-0 no-underline focus-visible:![--tw-ring-inset:inset] rounded-lg" aria-label="' + safeTitle + '" draggable="false"></a>' +
          '<div class="relative flex gap-2 grow min-w-0 items-center pointer-events-none"><div class="flex flex-col items-start min-w-0 transition-opacity w-full text-secondary-foreground group-hover:text-foreground"><div class="flex items-center gap-1.5 min-w-0 w-full"><span class="truncate inline-block truncate text-left w-full">' + safeTitle + "</span></div></div></div>" +
          '<div class="relative flex items-center shrink-0 ml-2 pointer-events-none"><div class="agy-row-status">' + indicator + "</div></div></div>";
      });
    });
    list.innerHTML = html;
    list.querySelectorAll("[data-session-id]").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (e.target && e.target.tagName === "A") e.preventDefault();
        state.selectedSessionId = el.getAttribute("data-session-id");
        dispatchAgentsJs2Wasm(J2W_AGENTS_NODE.select, J2W_EV_CLICK, {
          kind: "session",
          id: state.selectedSessionId
        });
        renderAll();
      });
      el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        openContextMenu("session", el.getAttribute("data-session-id"), e.clientX, e.clientY);
      });
    });
  }

  function renderHeader() {
    const sess = state.sessions.find((s) => s.id === state.selectedSessionId) || state.sessions[0];
    const bc = document.querySelector('[data-role="agy-breadcrumb"]');
    if (bc) {
      bc.innerHTML =
        '<nav aria-label="Breadcrumb" class="flex items-center overflow-hidden min-w-0 text-secondary-foreground">' +
        '<ol class="flex items-center whitespace-nowrap overflow-hidden min-w-0 list-none m-0 p-0">' +
        '<li class="flex items-center"><span data-testid="breadcrumb-segment" class="h-7 flex items-center px-1.5 cursor-pointer hover:text-foreground focus-visible:text-foreground hover:bg-secondary rounded-lg transition-colors text-secondary-foreground">workspace</span>' +
        '<span aria-hidden="true" class="font-light text-secondary-foreground mx-0.5 flex-shrink-0 -translate-y-px">/</span></li>' +
        '<li class="flex items-center min-w-0"><span data-testid="breadcrumb-segment" class="h-7 flex items-center px-1.5 cursor-pointer hover:text-foreground focus-visible:text-foreground hover:bg-secondary rounded-lg transition-colors text-secondary-foreground truncate">' +
        escapeHtmlText(sess ? sess.title : "") + "</span></li></ol></nav>";
    }
    const acctPill = document.getElementById("agy-account-quota-pill");
    if (acctPill) acctPill.remove();

    const headerRight = document.querySelector("#agy-agent-detail-header .agy-header-right");
    const auxBtn = document.getElementById("agy-btn-aux-toggle");
    if (headerRight && auxBtn) {
      if (!document.getElementById("agy-sidebar-usage-toggle-btn")) {
        const usageBtn = document.createElement("button");
        usageBtn.type = "button";
        usageBtn.id = "agy-sidebar-usage-toggle-btn";
        usageBtn.setAttribute("aria-label", "View Usage");
        usageBtn.title = "View Usage";
        usageBtn.className = "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center h-7 w-7 shrink-0 rounded-lg bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary";
        usageBtn.innerHTML = materialIconSVG("bar_chart", 18, "pointer-events-none outline-none");
        headerRight.insertBefore(usageBtn, auxBtn);
      }
      if (!headerRight.querySelector('[data-testid="titlebar-extension-shortcut"]')) {
        const hotboxBtn = document.createElement("button");
        hotboxBtn.type = "button";
        hotboxBtn.setAttribute("aria-label", "Hotbox");
        hotboxBtn.setAttribute("data-testid", "titlebar-extension-shortcut");
        hotboxBtn.setAttribute("aria-pressed", "false");
        hotboxBtn.className = "agy-button agy-button-icon-lg inline-flex items-center font-medium transition-colors select-none outline-none cursor-pointer justify-center h-7 w-7 shrink-0 rounded-lg bg-transparent text-secondary-foreground hover:text-foreground hover:bg-secondary";
        hotboxBtn.innerHTML = '<span class="relative flex items-center justify-center" style="width: 18px; height: 18px;">' + materialIconSVG("hotbox", 18, "pointer-events-none outline-none") + "</span>";
        headerRight.appendChild(hotboxBtn);
      }
      let navDots = headerRight.querySelector('[data-testid="conversation-navigator"]');
      if (!navDots) {
        navDots = document.createElement("div");
        navDots.setAttribute("data-testid", "conversation-navigator");
        navDots.className = "flex items-center gap-1 px-1 text-muted-foreground";
        headerRight.insertBefore(navDots, document.getElementById("agy-sidebar-usage-toggle-btn"));
      }
      navDots.innerHTML = state.toolCalls.map((tc) =>
        '<span class="h-1.5 w-1.5 rounded-full ' + (tc.status === "RUNNING" ? "bg-primary" : "bg-muted-foreground/50") + '"></span>'
      ).join("");
    }
  }

  function renderPhaseBar() {
    const labelMap = {
      "phase:loading": "Loading",
      "phase:thinking": "Thinking",
      "phase:thinking-ellipsis": "Thinking...",
      "phase:working": "Working",
      idle: "Idle"
    };
    const isBusy = state.phase !== "idle";
    const phaseEl = document.querySelector('[data-role="agy-phase-indicator"]');
    if (phaseEl) {
      phaseEl.innerHTML =
        '<div class="flex items-center gap-1.5 text-sm text-secondary-foreground">' +
        (isBusy ? spinnerHTML() : unreadDotHTML("muted")) +
        '<span class="truncate">' + escapeHtmlText(labelMap[state.phase] || "Working") + "</span></div>";
    }

    document.querySelectorAll("[data-phase-btn]").forEach((btn) => {
      btn.setAttribute("aria-selected", btn.getAttribute("data-phase-btn") === state.phase ? "true" : "false");
    });
  }

  function renderPlanCard() {
    const ul = document.getElementById("agy-todo-list");
    if (!ul) return;
    ul.innerHTML = state.todos.map((t) =>
      '<li class="flex items-start gap-2 py-1 text-sm text-foreground cursor-pointer select-none" data-todo-id="' + escapeHtmlText(t.id) + '" aria-checked="' + (t.done ? "true" : "false") + '">' +
      '<span class="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ' + (t.done ? "border-primary bg-primary text-primary-foreground" : "border-border bg-transparent") + '">' +
      (t.done ? materialIconSVG("check", 12, "shrink-0") : "") + "</span>" +
      '<span class="' + (t.done ? "line-through text-muted-foreground" : "text-foreground") + '">' + escapeHtmlText(t.text) + "</span></li>"
    ).join("");
    ul.querySelectorAll("[data-todo-id]").forEach((li) => {
      li.addEventListener("click", () => {
        const item = state.todos.find((x) => x.id === li.getAttribute("data-todo-id"));
        if (item) item.done = !item.done;
        renderPlanCard();
      });
    });
  }

  function renderToolCalls() {
    const container = document.getElementById("agy-tool-call-list");
    if (!container) return;
    container.innerHTML = state.toolCalls.map((tc) => {
      const realName = nativeToolName(tc.genericTool);
      const badgeCls = toolStatusBadgeClass(tc.status);
      return (
        '<div class="rounded-lg border border-border bg-card/50 overflow-hidden" data-tool-id="' + escapeHtmlText(tc.id) + '">' +
        '<div class="flex items-center gap-2 px-2.5 py-1.5 text-sm cursor-pointer select-none hover:bg-secondary/50 transition-colors" data-tool-head="' + escapeHtmlText(tc.id) + '">' +
        (tc.status === "RUNNING" ? taskRunningSVG() : "") +
        '<span class="font-medium text-foreground shrink-0">' + escapeHtmlText(realName) + "</span>" +
        '<span class="text-muted-foreground truncate flex-1 min-w-0 font-mono text-xs">' + escapeHtmlText(tc.summary) + "</span>" +
        '<span class="text-xs font-medium px-1.5 py-0.5 rounded shrink-0 ' + badgeCls + '">' + escapeHtmlText(tc.status) + "</span></div>" +
        (tc.expanded ? '<pre class="m-0 px-2.5 py-2 border-t border-border bg-muted/40 font-mono text-xs text-secondary-foreground overflow-x-auto">' + escapeHtmlText(tc.result) + "</pre>" : "") +
        "</div>"
      );
    }).join("");
    container.querySelectorAll("[data-tool-id]").forEach((el) => {
      const head = el.querySelector("[data-tool-head]");
      if (head) {
        head.addEventListener("click", () => {
          const tc = state.toolCalls.find((x) => x.id === el.getAttribute("data-tool-id"));
          if (tc) tc.expanded = !tc.expanded;
          renderToolCalls();
        });
      }
      el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        openContextMenu("tool", el.getAttribute("data-tool-id"), e.clientX, e.clientY);
      });
    });
  }

  function renderApprovals() {
    const container = document.querySelector('[data-role="agy-approval-slot"]');
    if (!container) return;
    container.innerHTML = state.approvals.map((ap) => {
      const realName = nativeToolName(ap.genericTool);
      const meta = state.provider + ": " + realName + " [" + state.account.role + " | " + state.account.state + "]";
      if (ap.decision) {
        return (
          '<div class="flex items-center justify-between gap-2 border border-border bg-card/50 p-2.5 rounded-lg">' +
          '<span class="text-xs font-medium px-1.5 py-0.5 rounded ' + (ap.decision === "approved" ? "text-emerald-500 bg-emerald-500/10" : "text-red-500 bg-red-500/10") + '">' +
          (ap.decision === "approved" ? "Approved - continuing" : "Denied by user") + "</span>" +
          '<span class="text-xs text-muted-foreground truncate">' + escapeHtmlText(meta) + "</span></div>"
        );
      }
      return (
        '<div class="flex flex-col gap-1.5 border border-yellow-500/20 bg-yellow-500/10 p-2.5 rounded-lg" data-cascade-id="' + escapeHtmlText(ap.cascadeId) + '">' +
        '<div class="flex items-center justify-between gap-2">' +
        '<span class="text-sm font-medium text-amber-500">Needs attention</span>' +
        '<span class="text-xs text-muted-foreground truncate">' + escapeHtmlText(meta) + "</span></div>" +
        '<code class="font-mono text-xs text-secondary-foreground break-all">' + escapeHtmlText(ap.commandPreview) + "</code>" +
        '<div class="flex items-center gap-1.5 pt-0.5">' +
        '<button type="button" class="text-sm cursor-pointer rounded px-2 py-1 bg-primary text-primary-foreground hover:opacity-90 transition-opacity font-medium border-0" id="subagent-approve" data-testid="subagent-approve" data-ap-id="' + escapeHtmlText(ap.id) + '">Approve</button>' +
        '<button type="button" class="text-sm cursor-pointer rounded px-2 py-1 bg-secondary text-secondary-foreground hover:opacity-90 transition-opacity font-medium border-0" id="subagent-deny" data-testid="subagent-deny" data-ap-id="' + escapeHtmlText(ap.id) + '">Deny</button>' +
        '<button type="button" class="inline-flex items-center gap-1 max-w-full min-w-0 rounded-md px-1.5 py-0.5 text-sm text-secondary-foreground hover:bg-secondary hover:text-foreground transition-colors cursor-pointer bg-transparent border-0" id="subagent-permission-source" data-testid="subagent-permission-source">' +
        materialIconSVG("lock", 13, "shrink-0") +
        '<span class="truncate">Local Permissions</span></button>' +
        "</div></div>"
      );
    }).join("");

    container.querySelectorAll('[data-testid="subagent-approve"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const ap = state.approvals.find((x) => x.id === btn.getAttribute("data-ap-id"));
        if (ap) ap.decision = "approved";
        renderApprovals();
      });
    });
    container.querySelectorAll('[data-testid="subagent-deny"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        const ap = state.approvals.find((x) => x.id === btn.getAttribute("data-ap-id"));
        if (ap) ap.decision = "denied";
        renderApprovals();
      });
    });
  }

  function renderSubagentNodeHTML(node) {
    let icon = "";
    if (node.needsAttention) icon = unreadDotHTML("amber");
    else if (node.status === "running") icon = spinnerHTML();
    else if (node.status === "killed") icon = materialIconSVG("block", 16, "shrink-0 opacity-50");
    else icon = materialIconSVG("check_circle", 16, "shrink-0 opacity-50");

    const safeId = escapeHtmlText(node.id);
    const hasChildren = node.children && node.children.length > 0;
    const isSelected = node.id === state.selectedSubagentId;
    const modelIcon = familyIconHTML(node.modelFamily || "orchestrator");
    let html =
      '<div class="flex flex-col w-full" data-cascade-id="' + safeId + '">' +
      '<div class="flex w-full items-center gap-0.5">' +
      '<div class="flex w-full items-center gap-1.5 rounded-lg border-none text-left outline-none focus-visible:ring-1 focus-visible:ring-ring py-1.5 min-h-[calc(1lh+0.75rem)] group agy-hover-row relative px-2 select-none ' +
      (isSelected ? "bg-secondary text-foreground" : "bg-transparent text-secondary-foreground hover:bg-secondary hover:text-foreground") +
      ' cursor-pointer min-w-0 flex-1" data-testid="subagent-node" data-cascade-id="' + safeId + '" data-subagent-select="' + safeId + '" role="button" tabindex="0" title="' + escapeHtmlText(node.modelLabel || "Orchestrator") + '">' +
      icon +
      modelIcon +
      '<span class="agy-hover-label min-w-0 truncate flex-1">' + escapeHtmlText(node.title) + "</span>" +
      (hasChildren
        ? '<span aria-hidden="true" data-testid="subagent-expand" data-subagent-expand="' + safeId + '" class="inline-flex items-center justify-center shrink-0 text-muted-foreground hover:text-foreground cursor-pointer">' +
          materialIconSVG(node.expanded ? "keyboard_arrow_down" : "chevron_right", 14, "shrink-0") + "</span>"
        : "") +
      (node.status === "running"
        ? '<button type="button" class="flex items-center justify-center cursor-pointer transition-colors rounded-md text-muted-foreground hover:text-foreground hover:bg-border/50 p-1 bg-transparent border-0" data-testid="subagent-stop" data-subagent-stop="' + safeId + '" aria-label="Stop Subagent">' +
          materialIconSVG("stop_circle", 16, "shrink-0") + "</button>"
        : "") +
      "</div>" +
      (node.id === "sa-1"
        ? '<button type="button" id="subagent-steps-toggle" data-testid="subagent-steps-toggle" title="Toggle steps" class="shrink-0 inline-flex items-center gap-0.5 px-1.5 py-1 rounded text-sm text-muted-foreground hover:text-foreground hover:bg-border/50 border-none bg-transparent cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">' +
          materialIconSVG("more_horiz", 16, "shrink-0") + "</button>"
        : "") +
      "</div>";

    if (node.needsAttention) {
      html +=
        '<div class="flex flex-col gap-1 border border-yellow-500/20 bg-yellow-500/10 p-2 rounded-lg">' +
        '<span class="text-sm text-muted-foreground truncate">Needs attention: ' + escapeHtmlText(nativeToolName(node.genericTool || "run_command")) + "</span>" +
        '<div class="flex gap-1 pt-0.5">' +
        '<button type="button" class="text-sm cursor-pointer rounded px-1.5 py-0.5 bg-primary text-primary-foreground hover:opacity-90 transition-opacity font-medium border-0" data-testid="subagent-approve" data-sa-approve="' + safeId + '">Approve</button>' +
        '<button type="button" class="text-sm cursor-pointer rounded px-1.5 py-0.5 bg-secondary text-secondary-foreground hover:opacity-90 transition-opacity font-medium border-0" data-testid="subagent-deny" data-sa-deny="' + safeId + '">Deny</button>' +
        "</div></div>";
    }

    if (hasChildren && node.expanded) {
      html += '<div class="pl-4 flex flex-col gap-0.5">' + node.children.map(renderSubagentNodeHTML).join("") + "</div>";
    }
    html += "</div>";
    return html;
  }

  function renderAuxPanel() {
    const aux = document.getElementById("overview-panel");
    if (!aux) return;
    aux.classList.toggle("collapsed", !state.auxOpen);
    aux.style.minWidth = state.auxOpen ? "560px" : "";

    const sorted = [...state.subagents].sort(
      (a, b) => (SUBAGENT_ORDER[a.status] ?? 9) - (SUBAGENT_ORDER[b.status] ?? 9)
    );
    const limit = 8;
    const visible = state.showAllSubagents ? sorted : sorted.slice(0, limit);
    const countPill = document.querySelector('[data-role="subagents-count-pill"]');
    if (countPill) countPill.textContent = String(sorted.length);

    const treeEl = document.querySelector('[data-role="subagents-tree-root"]');
    if (!treeEl) return;
    const rem = sorted.length - limit;
    treeEl.innerHTML =
      visible.map(renderSubagentNodeHTML).join("") +
      (rem > 0
        ? '<button type="button" class="text-sm text-muted-foreground hover:text-secondary-foreground cursor-pointer select-none pl-2 py-1 text-left transition-colors bg-transparent border-0" data-testid="subagent-node-children-toggle">' +
          (state.showAllSubagents ? "Show less" : "Show " + rem + " more " + (rem === 1 ? "subagent" : "subagents")) +
          "</button>"
        : "");

    treeEl.querySelectorAll("[data-subagent-select]").forEach((el) => {
      el.addEventListener("click", () => {
        state.selectedSubagentId = el.getAttribute("data-subagent-select");
        dispatchAgentsJs2Wasm(J2W_AGENTS_NODE.select, J2W_EV_CLICK, {
          kind: "subagent",
          id: state.selectedSubagentId
        });
        renderAuxPanel();
      });
      el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        openContextMenu("subagent", el.getAttribute("data-subagent-select"), e.clientX, e.clientY);
      });
    });
    treeEl.querySelectorAll("[data-subagent-expand]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const node = state.subagents.find((x) => x.id === el.getAttribute("data-subagent-expand"));
        if (node) node.expanded = !node.expanded;
        renderAuxPanel();
      });
    });
    treeEl.querySelectorAll("[data-subagent-stop]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const stopId = el.getAttribute("data-subagent-stop");
        const node = state.subagents.find((x) => x.id === stopId);
        if (node) { node.status = "killed"; node.needsAttention = false; }
        dispatchAgentsJs2Wasm(J2W_AGENTS_NODE.stop, J2W_EV_CLICK, {
          kind: "subagent",
          id: stopId,
          source: "button"
        });
        renderAuxPanel();
      });
    });
    treeEl.querySelectorAll("[data-sa-approve]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const node = state.subagents.find((x) => x.id === el.getAttribute("data-sa-approve"));
        if (node) { node.needsAttention = false; node.status = "running"; }
        renderAuxPanel();
      });
    });
    treeEl.querySelectorAll("[data-sa-deny]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const node = state.subagents.find((x) => x.id === el.getAttribute("data-sa-deny"));
        if (node) { node.needsAttention = false; node.status = "killed"; }
        renderAuxPanel();
      });
    });
    const moreBtn = treeEl.querySelector('[data-testid="subagent-node-children-toggle"]');
    if (moreBtn) {
      moreBtn.addEventListener("click", () => {
        state.showAllSubagents = !state.showAllSubagents;
        renderAuxPanel();
      });
    }

    const bgCountPill = document.querySelector('[data-role="bg-tasks-count-pill"]');
    if (bgCountPill) bgCountPill.textContent = String(state.backgroundTasks.length);
    const bgList = document.querySelector('[data-role="bg-tasks-list"]');
    if (bgList) {
      bgList.style.display = state.showBgTasks ? "flex" : "none";
      bgList.innerHTML = state.backgroundTasks.map((t) =>
        '<div class="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-secondary-foreground hover:bg-secondary hover:text-foreground">' +
        taskRunningSVG() + '<span class="min-w-0 truncate flex-1">' + escapeHtmlText(t.title) + "</span></div>"
      ).join("");
    }
  }

  function renderFooterAndMenus() {
    const model = MODELS.find((m) => m.id === state.selectedModelId) || MODELS[1];
    const iconSlot = document.querySelector('[data-role="agy-model-btn-icon"]');
    if (iconSlot) iconSlot.innerHTML = familyIconHTML(model.family);
    const modelLabel = document.querySelector('[data-role="agy-model-btn-label"]');
    if (modelLabel) modelLabel.textContent = model.label + " " + model.tier;

    const preset = PERMISSION_PRESETS.find((p) => p.id === state.permissionPreset) || PERMISSION_PRESETS[2];
    const permLabel = document.querySelector('[data-role="agy-perm-btn-label"]');
    if (permLabel) permLabel.textContent = preset.label;

    const modelMenu = document.getElementById("agy-model-picker-menu");
    if (modelMenu) {
      modelMenu.className = "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px" + (state.openMenu === "model" ? " open" : "");
      modelMenu.innerHTML =
        '<div role="presentation" class="text-sm px-2 pb-1 text-muted-foreground font-medium select-none flex items-center justify-between"><span>Model</span>' +
        '<button type="button" class="text-xs px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground cursor-pointer border-0" data-testid="orchestrator-mode" id="orchestrator-mode">' +
        "Orchestrator: " + escapeHtmlText(state.orchestratorMode) + "</button></div>" +
        '<div id="agent-selector-submenu" data-testid="agent-selector-submenu" class="flex items-center justify-between px-2 py-1 text-xs">' +
        '<span id="agent-selector-label" data-testid="agent-selector-label" class="text-muted-foreground">Agent</span>' +
        '<span id="agent-selector-option" data-testid="agent-selector-option" class="text-foreground">Darkmatter Orchestrator</span></div>' +
        '<button type="button" class="agy-overlay-item w-full px-2 py-1 text-left text-compact cursor-pointer select-none flex items-center justify-between gap-1.5 rounded-md focus:bg-secondary focus:text-foreground hover:bg-secondary hover:text-foreground text-secondary-foreground bg-transparent border-0" id="orchestrator-picker-default" data-testid="orchestrator-picker-default">' +
        '<span class="min-w-0 truncate">Default (Gemini Pro)</span><span class="text-xs text-muted-foreground" id="orchestrator-picker-effort" data-testid="orchestrator-picker-effort">Medium</span></button>' +
        MODELS.map((m) => {
          const rowId = m.id === "gemini-neon-medium" ? ' id="orchestrator-picker-row"' : (m.id === "orchestrator-gemini-neon-medium" ? ' id="orchestrator-picker-row-neon"' : (m.id === "claude-sonnet-5-5-medium" ? ' id="orchestrator-picker-row-sonnet"' : ""));
          const isSel = m.id === state.selectedModelId;
          return '<button type="button" class="agy-overlay-item w-full px-2 py-1 text-left text-compact cursor-pointer select-none flex items-center justify-between gap-1.5 rounded-md focus:bg-secondary focus:text-foreground hover:bg-secondary hover:text-foreground text-secondary-foreground bg-transparent border-0"' + rowId + ' data-model-id="' + m.id + '" aria-selected="' + isSel + '">' +
          '<div class="flex items-center gap-1.5 min-w-0">' + familyIconHTML(m.family) +
          '<span class="min-w-0 truncate">' + escapeHtmlText(m.label) + ' <span class="text-muted-foreground">' + escapeHtmlText(m.tier) + "</span></span></div>" +
          (isSel ? materialIconSVG("check", 14, "shrink-0") : "") + "</button>";
        }).join("");

      modelMenu.querySelectorAll("[data-model-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.selectedModelId = btn.getAttribute("data-model-id");
          state.openMenu = null;
          renderAll();
        });
      });
      const orchBtn = document.getElementById("orchestrator-mode");
      if (orchBtn) {
        orchBtn.addEventListener("click", () => {
          state.orchestratorMode = state.orchestratorMode === "default" ? "custom" : "default";
          renderFooterAndMenus();
        });
      }
    }

    const permMenu = document.getElementById("agy-local-permissions-menu");
    if (permMenu) {
      permMenu.className = "agy-overlay surface-glass bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px" + (state.openMenu === "permissions" ? " open" : "");
      permMenu.innerHTML =
        '<div role="presentation" class="text-sm px-2 pb-1 text-muted-foreground font-medium select-none">Local Permissions</div>' +
        PERMISSION_PRESETS.map((p) => {
          const pid = p.id === "request_review" ? "agy-perm-request-review" : (p.id === "auto" ? "agy-perm-auto" : (p.id === "turbo" ? "agy-perm-turbo" : "agy-perm-sandbox"));
          const isSel = p.id === state.permissionPreset;
          return '<button type="button" class="agy-overlay-item w-full px-2 py-1 text-left text-compact cursor-pointer select-none flex items-center justify-between gap-1.5 rounded-md focus:bg-secondary focus:text-foreground hover:bg-secondary hover:text-foreground text-secondary-foreground bg-transparent border-0" id="' + pid + '" data-perm-id="' + p.id + '" aria-selected="' + isSel + '">' +
          '<span class="min-w-0 truncate">' + escapeHtmlText(p.label) + "</span>" +
          (isSel ? materialIconSVG("check", 14, "shrink-0") : "") + "</button>";
        }).join("");

      permMenu.querySelectorAll("[data-perm-id]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.permissionPreset = btn.getAttribute("data-perm-id");
          state.openMenu = null;
          renderFooterAndMenus();
        });
      });
    }
  }

  function escapeHtmlText(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderSwarmsAndSkills() {
    const swarmsEl = document.getElementById("agy-swarms-list");
    const skillsEl = document.getElementById("agy-skills-list");
    const countPill = document.querySelector('[data-role="swarms-skills-count-pill"]');
    if (countPill) {
      countPill.textContent = String(state.liveSwarms.length + state.liveSkills.length);
    }
    if (swarmsEl) {
      if (!state.liveSwarms.length) {
        swarmsEl.innerHTML = '<div class="px-2 py-1 text-xs text-muted-foreground">' +
          (state.swarmsLoaded ? "No active swarms reported by /api/swarms" : "Loading /api/swarms...") + "</div>";
      } else {
        swarmsEl.innerHTML = state.liveSwarms.map((sw) => {
          const title = escapeHtmlText(sw.title || sw.name || sw.id || "Swarm");
          const st = escapeHtmlText(sw.status || sw.state || "active");
          const members = sw.memberCount != null ? (" (" + sw.memberCount + ")") : "";
          return '<div class="flex items-center justify-between gap-2 rounded-lg px-2 py-1 text-sm text-secondary-foreground hover:bg-secondary hover:text-foreground">' +
            '<span class="min-w-0 truncate flex-1">' + title + escapeHtmlText(members) + '</span>' +
            '<span class="text-xs text-muted-foreground shrink-0">' + st + '</span></div>';
        }).join("");
      }
    }
    if (skillsEl) {
      if (!state.liveSkills.length) {
        skillsEl.innerHTML = '<div class="px-2 py-1 text-xs text-muted-foreground">' +
          (state.skillsLoaded ? "No skills reported by /api/skills" : "Loading /api/skills...") + "</div>";
      } else {
        skillsEl.innerHTML = state.liveSkills.slice(0, 12).map((sk) => {
          const name = escapeHtmlText(sk.name || sk.id || "skill");
          const desc = escapeHtmlText(sk.description || sk.source || sk.path || "");
          return '<div class="flex flex-col gap-0.5 rounded-lg px-2 py-1 text-sm text-secondary-foreground hover:bg-secondary hover:text-foreground" title="' + desc + '">' +
            '<span class="font-medium text-foreground text-xs truncate">' + name + '</span>' +
            (desc ? '<span class="text-xs text-muted-foreground truncate">' + desc + '</span>' : "") +
            '</div>';
        }).join("");
      }
    }
  }

  async function refreshSwarmsAndSkills(apiBase) {
    const base = typeof apiBase === "string" ? apiBase.replace(/\/+$/, "") : "";
    if (typeof fetch !== "function") {
      state.swarmsLoaded = true;
      state.skillsLoaded = true;
      renderSwarmsAndSkills();
      return { swarms: state.liveSwarms, skills: state.liveSkills };
    }
    const [swRes, skRes] = await Promise.allSettled([
      fetch(base + "/api/swarms", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null)),
      fetch(base + "/api/skills", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : null))
    ]);
    if (swRes.status === "fulfilled" && swRes.value) {
      const v = swRes.value;
      if (Array.isArray(v)) {
        state.liveSwarms = v;
      } else if (Array.isArray(v.swarms)) {
        state.liveSwarms = v.swarms;
      } else if (Array.isArray(v.items)) {
        state.liveSwarms = v.items;
      } else if (v.ok && v.board_uri) {
        state.liveSwarms = [{
          id: v.authority || "local",
          title: (v.authority || "Workspace") + " (" + (v.mcp_tools != null ? v.mcp_tools : 0) + " MCP tools)",
          status: v.mcp_connected ? "connected" : "idle",
          memberCount: v.active_subagents != null ? v.active_subagents : 0,
          boardUri: v.board_uri
        }];
      } else {
        state.liveSwarms = [];
      }
    }
    if (skRes.status === "fulfilled" && skRes.value) {
      const v = skRes.value;
      state.liveSkills = Array.isArray(v) ? v : (Array.isArray(v.skills) ? v.skills : (Array.isArray(v.items) ? v.items : []));
    }
    state.swarmsLoaded = true;
    state.skillsLoaded = true;
    renderSwarmsAndSkills();
    return { swarms: state.liveSwarms, skills: state.liveSkills };
  }

  /* All 24 official agent tool names (Wave 20 parity catalog) */
  const AGENT_24_TOOLS = Object.freeze([
    "read_file", "write_file", "edit_file", "run_command", "manage_task",
    "define_subagent", "invoke_subagent", "manage_subagents", "send_message",
    "swarm", "post_message", "read_board", "swarm_wait",
    "schedule", "run_workflow",
    "search_web", "call_mcp_tool", "list_resources", "read_resource", "search_marketplace", "list_plugin_accounts",
    "ask_question", "update_focus", "update_steps"
  ]);

  function resolveApiBase(apiBase) {
    if (typeof apiBase === "string" && apiBase.length) return apiBase.replace(/\/+$/, "");
    if (state.apiBase) return state.apiBase;
    return "";
  }

  function normalizeSubagentItem(item) {
    const id = String(item.id || item.subagent_id || item.cascade_id || "sa-live");
    const statusRaw = String(item.status || item.state || "running").toLowerCase();
    const status = statusRaw === "killed" || statusRaw === "stopped" ? "killed"
      : (statusRaw === "done" || statusRaw === "completed" ? "done"
      : (statusRaw === "waiting" || statusRaw === "needs_attention" ? "needsAttention" : "running"));
    return {
      id,
      title: String(item.title || item.name || item.prompt || id),
      modelFamily: String(item.modelFamily || item.family || "orchestrator"),
      modelLabel: String(item.modelLabel || item.model || "Orchestrator"),
      status,
      needsAttention: status === "needsAttention",
      genericTool: String(item.tool || "invoke_subagent"),
      expanded: false,
      children: Array.isArray(item.children) ? item.children.map(normalizeSubagentItem) : []
    };
  }

  async function refreshSubagentsAndTools(apiBase) {
    const base = resolveApiBase(apiBase);
    if (base) state.apiBase = base;
    if (typeof fetch !== "function") {
      state.toolsLoaded = true;
      return { subagents: state.subagents, tools: state.liveTools };
    }
    const [saRes, tlRes] = await Promise.allSettled([
      fetch(base + "/api/subagents", { credentials: "include" }).then((r) => (r.ok ? r.json() : null)),
      fetch(base + "/api/tools", { credentials: "include" }).then((r) => (r.ok ? r.json() : null))
    ]);
    if (saRes.status === "fulfilled" && saRes.value) {
      const v = saRes.value;
      const list = Array.isArray(v) ? v : (Array.isArray(v.subagents) ? v.subagents : (Array.isArray(v.items) ? v.items : []));
      if (list.length > 0) {
        state.subagents = list.map(normalizeSubagentItem);
        if (document.getElementById("agy-agents-root")) renderAuxPanel();
      }
    }
    if (tlRes.status === "fulfilled" && tlRes.value) {
      const v = tlRes.value;
      const list = Array.isArray(v) ? v : (Array.isArray(v.tools) ? v.tools : (Array.isArray(v.items) ? v.items : []));
      state.liveTools = list;
    }
    state.toolsLoaded = true;
    return { subagents: state.subagents, tools: state.liveTools };
  }

  async function invokeSubagentLive(payload, apiBase) {
    dispatchAgentsJs2Wasm(J2W_AGENTS_NODE.spawn, J2W_EV_CLICK, {
      action: "invoke_subagent",
      name: String((payload && (payload.name || payload.title || payload.role)) || "")
    });
    const base = resolveApiBase(apiBase);
    if (typeof fetch !== "function") return null;
    const res = await fetch(base + "/api/subagents/invoke", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    });
    const data = res.ok ? await res.json() : null;
    if (data && (data.subagent || data.id || data.subagent_id)) {
      const norm = normalizeSubagentItem(data.subagent || data);
      state.subagents.unshift(norm);
      if (document.getElementById("agy-agents-root")) renderAuxPanel();
    }
    return data;
  }

  async function messageSubagentLive(subagentId, message, apiBase) {
    const base = resolveApiBase(apiBase);
    if (typeof fetch !== "function") return null;
    const res = await fetch(base + "/api/subagents/message", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: subagentId, subagent_id: subagentId, message: String(message || "") })
    });
    return res.ok ? await res.json() : null;
  }

  async function killSubagentLive(subagentId, apiBase) {
    dispatchAgentsJs2Wasm(J2W_AGENTS_NODE.stop, J2W_EV_CLICK, {
      kind: "subagent",
      id: String(subagentId || ""),
      source: "api"
    });
    const base = resolveApiBase(apiBase);
    const localNode = findSubagentById(state.subagents, subagentId);
    if (localNode) {
      localNode.status = "killed";
      localNode.needsAttention = false;
      if (document.getElementById("agy-agents-root")) renderAuxPanel();
    }
    if (typeof fetch !== "function") return { ok: true, id: subagentId };
    const res = await fetch(base + "/api/subagents/kill", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: subagentId, subagent_id: subagentId })
    });
    return res.ok ? await res.json() : null;
  }

  async function callAgentTool(name, args, apiBase) {
    const base = resolveApiBase(apiBase);
    if (typeof fetch !== "function") return null;
    const res = await fetch(base + "/api/tools/call", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: String(name || ""), arguments: args || {} })
    });
    return res.ok ? await res.json() : null;
  }

  function renderAll() {
    renderSidebar();
    renderHeader();
    renderPhaseBar();
    renderPlanCard();
    renderToolCalls();
    renderApprovals();
    renderAuxPanel();
    renderSwarmsAndSkills();
    renderFooterAndMenus();
  }

  function findSubagentById(list, id) {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
      if (list[i].children && list[i].children.length) {
        const found = findSubagentById(list[i].children, id);
        if (found) return found;
      }
    }
    return null;
  }

  function closeContextMenu() {
    const menu = document.querySelector('[data-role="agy-agents-context-menu"]');
    if (menu) menu.classList.remove("open");
  }

  async function refreshAccountState(apiBase) {
    const base = resolveApiBase(apiBase);
    if (typeof fetch !== "function") return state.account;
    try {
      const res = await fetch(base + "/api/auth/session", { credentials: "same-origin" });
      if (res.ok) {
        const data = await res.json();
        const acct = data && (data.account || data.user || data);
        if (acct && typeof acct.email === "string") {
          state.account.email = acct.email;
        }
        if (acct && typeof acct.role === "string") {
          state.account.role = acct.role;
        }
      }
    } catch (_) {
      /* unauthenticated or offline */
    }
    return state.account;
  }

  function buildContextMenuItems(kind, targetId) {
    if (kind === "session") {
      const s = state.sessions.find((x) => x.id === targetId);
      if (!s) return [];
      return [
        { label: s.section === "Pinned" ? "Unpin" : "Pin", icon: "keep_off", action: () => { s.section = s.section === "Pinned" ? "Unread" : "Pinned"; renderSidebar(); } },
        { label: s.status === "unread" ? "Mark as read" : "Mark Unread", icon: "mark_chat_unread", action: () => { s.status = s.status === "unread" ? "idle" : "unread"; s.tone = "primary"; renderSidebar(); } },
        { label: "Copy session ID", icon: "content_copy", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(s.id).catch(() => {}); } },
        { sep: true },
        { label: "Archive", icon: "archive", action: () => { state.sessions = state.sessions.filter((x) => x.id !== s.id); renderSidebar(); } },
        { label: "Delete", icon: "delete", danger: true, action: () => { state.sessions = state.sessions.filter((x) => x.id !== s.id); renderSidebar(); } }
      ];
    }
    if (kind === "subagent") {
      const n = findSubagentById(state.subagents, targetId);
      if (!n) return [];
      const items = [
        { label: "Open Subagent", icon: "open_in_new", action: () => { state.selectedSubagentId = n.id; dispatchAgentsJs2Wasm(J2W_AGENTS_NODE.select, J2W_EV_CLICK, { kind: "subagent", id: n.id, source: "context_menu" }); renderAuxPanel(); } },
        { label: n.expanded ? "Collapse children" : "Expand children", icon: n.expanded ? "keyboard_arrow_down" : "chevron_right", action: () => { n.expanded = !n.expanded; renderAuxPanel(); } },
        { label: "Copy Cascade ID", icon: "content_copy", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(n.id).catch(() => {}); } }
      ];
      if (n.needsAttention) {
        items.push({ sep: true });
        items.push({ label: "Approve", icon: "check_circle", action: () => { n.needsAttention = false; n.status = "running"; renderAuxPanel(); } });
        items.push({ label: "Deny", icon: "block", danger: true, action: () => { n.needsAttention = false; n.status = "killed"; renderAuxPanel(); } });
      } else if (n.status === "running") {
        items.push({ sep: true });
        items.push({ label: "Stop Subagent", icon: "stop_circle", danger: true, action: () => { n.status = "killed"; n.needsAttention = false; dispatchAgentsJs2Wasm(J2W_AGENTS_NODE.stop, J2W_EV_CLICK, { kind: "subagent", id: n.id, source: "context_menu" }); renderAuxPanel(); } });
      }
      return items;
    }
    if (kind === "tool") {
      const tc = state.toolCalls.find((x) => x.id === targetId);
      if (!tc) return [];
      return [
        { label: tc.expanded ? "Collapse output" : "Expand output", icon: tc.expanded ? "keyboard_arrow_down" : "chevron_right", action: () => { tc.expanded = !tc.expanded; renderToolCalls(); } },
        { label: "Copy native tool name", icon: "content_copy", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(nativeToolName(tc.genericTool)).catch(() => {}); } },
        { label: "Copy result", icon: "content_copy", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(tc.result).catch(() => {}); } }
      ];
    }
    return [];
  }

  function openContextMenu(kind, targetId, x, y) {
    const menu = document.querySelector('[data-role="agy-agents-context-menu"]');
    if (!menu) return;
    const items = buildContextMenuItems(kind, targetId);
    if (!items.length) return;
    menu.className = "agy-overlay bg-card text-foreground rounded-[10px] border border-border shadow-md outline-none no-focus-ring min-w-[160px] p-1 flex flex-col gap-px scrollbar-none animate-slideIn origin-[var(--transform-origin)] open";
    menu.innerHTML = items.map((it, idx) => {
      if (it.sep) return '<div data-orientation="horizontal" role="separator" aria-orientation="horizontal" class="h-px my-1 bg-border -mx-1"></div>';
      const iconHtml = it.icon ? '<span class="shrink-0 flex items-center">' + materialIconSVG(it.icon, 16, "text-secondary-foreground shrink-0") + "</span>" : "";
      return '<button type="button" class="agy-overlay-item w-full px-2 py-1 text-left text-compact cursor-pointer outline-none no-focus-ring transition-colors select-none flex items-center gap-1.5 rounded-md focus:bg-secondary focus:text-foreground hover:bg-secondary hover:text-foreground bg-transparent border-0' + (it.danger ? " text-destructive" : "") + '" role="menuitem" data-ctx-idx="' + idx + '">' + iconHtml + '<span class="truncate">' + escapeHtmlText(it.label) + "</span></button>";
    }).join("");
    const rect = menu.getBoundingClientRect();
    const maxX = Math.max(8, window.innerWidth - (rect.width || 160) - 8);
    const maxY = Math.max(8, window.innerHeight - (rect.height || 160) - 8);
    menu.style.left = Math.max(8, Math.min(x, maxX)) + "px";
    menu.style.top = Math.max(8, Math.min(y, maxY)) + "px";
    menu.querySelectorAll("[data-ctx-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const it = items[Number(btn.getAttribute("data-ctx-idx"))];
        closeContextMenu();
        if (it && it.action) it.action();
      });
    });
  }

  function init() {
    document.addEventListener("click", closeContextMenu);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeContextMenu();
        if (state.openMenu) { state.openMenu = null; renderFooterAndMenus(); }
      }
    });

    if (typeof window !== "undefined") {
      window.CsgAgentsSurface = Object.freeze({
        surfaceId: AGENTS_SURFACE_ID,
        actions: AGENTS_ACTIONS,
        getState: () => JSON.parse(JSON.stringify(state)),
        getFamilySvg: familyIconHTML,
        getRenderMode: getAgentsRenderMode,
        shouldUseCustom: shouldUseCustomAgents,
        mountSurfaceAB: mountCustomAgentsSurface,
        nativeToolName,
        openContextMenu,
        closeContextMenu,
        setProvider: (p) => { if (PROVIDER_TOOLS[p]) { state.provider = p; renderAll(); } },
        setPermissionPreset: (p) => { state.permissionPreset = p; renderFooterAndMenus(); },
        selectSubagent: (id) => { state.selectedSubagentId = id; dispatchAgentsJs2Wasm(J2W_AGENTS_NODE.select, J2W_EV_CLICK, { kind: "subagent", id: String(id || ""), source: "api" }); renderAuxPanel(); },
        stopSubagent: (id) => { killSubagentLive(id); },
        refreshSwarmsAndSkills,
        refreshSubagentsAndTools,
        invokeSubagent: invokeSubagentLive,
        messageSubagent: messageSubagentLive,
        killSubagent: killSubagentLive,
        callTool: callAgentTool,
        agentTools: AGENT_24_TOOLS,
        swarmBoardUrl: "sidecar://swarm/swarm_board/"
      });
    }

    /* When loaded as a module inside the main shell (no standalone #agy-agents-root), expose API cleanly without DOM throws. */
    if (!document.getElementById("agy-agents-root")) {
      return;
    }

    const providerSelect = document.querySelector('[data-role="agy-provider-select"]');
    providerSelect.innerHTML = Object.keys(PROVIDER_TOOLS).map((slug) =>
      '<option value="' + slug + '">' + PROVIDER_TOOLS[slug].label + " (" + slug + ")</option>"
    ).join("");
    providerSelect.value = state.provider;
    providerSelect.addEventListener("change", () => {
      state.provider = providerSelect.value;
      renderToolCalls();
      renderApprovals();
      renderAuxPanel();
    });

    document.querySelectorAll("[data-phase-btn]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.phase = btn.getAttribute("data-phase-btn");
        renderPhaseBar();
      });
    });

    const proceedBtn = document.getElementById("agy-proceed-plan");
    if (proceedBtn) {
      proceedBtn.addEventListener("click", () => {
        state.todos.forEach((t) => { t.done = true; });
        renderPlanCard();
      });
    }

    document.getElementById("agy-btn-orchestrator-model").addEventListener("click", () => {
      state.openMenu = state.openMenu === "model" ? null : "model";
      renderFooterAndMenus();
    });

    document.getElementById("agy-btn-permissions-preset").addEventListener("click", () => {
      state.openMenu = state.openMenu === "permissions" ? null : "permissions";
      renderFooterAndMenus();
    });

    document.getElementById("agy-btn-aux-toggle").addEventListener("click", () => {
      state.auxOpen = !state.auxOpen;
      renderAuxPanel();
    });

    const bgToggle = document.querySelector('[data-role="aux-pane-background-tasks-toggle"]');
    if (bgToggle) {
      bgToggle.addEventListener("click", () => {
        state.showBgTasks = !state.showBgTasks;
        renderAuxPanel();
      });
    }

    const bgSec = document.querySelector('[data-testid="aux-pane-background-tasks-section"]');
    if (bgSec) {
      bgSec.addEventListener("click", (e) => {
        if (e.target.closest('[data-role="aux-pane-background-tasks-toggle"]')) return;
        state.showBgTasks = !state.showBgTasks;
        renderAuxPanel();
      });
    }

    const bgExpand = document.getElementById("background-task-command-expand-toggle");
    if (bgExpand) {
      bgExpand.addEventListener("click", () => { state.showBgTasks = !state.showBgTasks; renderAuxPanel(); });
    }
    const swarmLink = document.getElementById("agy-swarm-board-link");
    if (swarmLink) {
      swarmLink.addEventListener("click", (e) => {
        e.preventDefault();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("csg:open-sidecar", { detail: { url: "sidecar://swarm/swarm_board/" } }));
        }
      });
    }
    const refreshBtn = document.getElementById("agy-swarms-refresh-btn");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => { refreshSwarmsAndSkills(""); });
    }

    renderAll();
    mountCustomAgentsSurface(document.getElementById("agy-agents-root"));
    refreshAccountState("");
    refreshSwarmsAndSkills("");
    refreshSubagentsAndTools("");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
