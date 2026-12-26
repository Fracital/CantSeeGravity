/*
 * Data-driven Antigravity Agent Surfaces Controller
 *
 * Aligns 1:1 with:
 *   - @infra (src/accounts/csg_accounts.h/.c): primary vs rotation account model,
 *     quota_floor_pct = 5.0, default 5 models from csg_account_seed_default_models.
 *   - @oauth (src/providers/csg_provider_table.c, src/adapter/csg_tool_adapter.c):
 *     exact provider slugs and 1:1 native tool names.
 *   - Captured Antigravity DOM/state machine (parity/reverse/bundles/main.js):
 *     SubagentNode, kCa sort order, CortexStepStatus, CascadeRunStatus,
 *     status-loading-spinner, status-unread-dot (Vld tone map), Local Permissions.
 */

(function () {
  "use strict";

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
      label: "Google Antigravity",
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

  /* Exact default models from src/accounts/csg_accounts.c + parity/dom/menus/05_model_picker.json */
  const MODELS = [
    { id: "gemini-neon-medium", family: "gemini", label: "Gemini Neon", tier: "Medium", isNew: true, isOrchestrator: false, remainingPct: 92 },
    { id: "orchestrator-gemini-neon-medium", family: "orchestrator", label: "Orchestrator Gemini Neon", tier: "Medium", isNew: true, isOrchestrator: true, remainingPct: 84 },
    { id: "claude-sonnet-5-5-medium", family: "claude", label: "Claude Sonnet 5.5", tier: "Medium", isNew: false, isOrchestrator: false, remainingPct: 68 },
    { id: "gemini-helium-medium", family: "gemini", label: "Gemini Helium", tier: "Medium", isNew: true, isOrchestrator: false, remainingPct: 100 },
    { id: "gemini-hydrogen-medium", family: "gemini", label: "Gemini Hydrogen", tier: "Medium", isNew: false, isOrchestrator: false, remainingPct: 100 }
  ];

  /* Verbatim 14x14 family SVGs from web/ui/brand/svg/family-*.svg (extracted from live.js, zero redrawn paths) */
  const FAMILY_SVGS = Object.freeze({
    orchestrator: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"orchestrator\" data-agy-orch-family-icon=\"1\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-gem-base\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"35%\" stop-color=\"#FBBC04\"/><stop offset=\"68%\" stop-color=\"#34A853\"/><stop offset=\"100%\" stop-color=\"#4285F4\"/></linearGradient><radialGradient id=\"agy-gem-r\" cx=\"50%\" cy=\"6%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"45%\" stop-color=\"#EA4335\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#EA4335\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-y\" cx=\"6%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#FBBC04\"/><stop offset=\"45%\" stop-color=\"#FBBC04\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#FBBC04\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-g\" cx=\"50%\" cy=\"94%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#34A853\"/><stop offset=\"45%\" stop-color=\"#34A853\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#34A853\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-b\" cx=\"94%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#4285F4\"/><stop offset=\"45%\" stop-color=\"#4285F4\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#4285F4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-r)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-y)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-g)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-b)\"/></svg>",
    gemini: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-gem-base\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"35%\" stop-color=\"#FBBC04\"/><stop offset=\"68%\" stop-color=\"#34A853\"/><stop offset=\"100%\" stop-color=\"#4285F4\"/></linearGradient><radialGradient id=\"agy-gem-r\" cx=\"50%\" cy=\"6%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#EA4335\"/><stop offset=\"45%\" stop-color=\"#EA4335\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#EA4335\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-y\" cx=\"6%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#FBBC04\"/><stop offset=\"45%\" stop-color=\"#FBBC04\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#FBBC04\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-g\" cx=\"50%\" cy=\"94%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#34A853\"/><stop offset=\"45%\" stop-color=\"#34A853\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#34A853\" stop-opacity=\"0\"/></radialGradient><radialGradient id=\"agy-gem-b\" cx=\"94%\" cy=\"50%\" r=\"46%\"><stop offset=\"0%\" stop-color=\"#4285F4\"/><stop offset=\"45%\" stop-color=\"#4285F4\" stop-opacity=\"0.85\"/><stop offset=\"100%\" stop-color=\"#4285F4\" stop-opacity=\"0\"/></radialGradient></defs><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-base)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-r)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-y)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-g)\"/><path d=\"M12 1C12.7 7.1 16.9 11.3 23 12C16.9 12.7 12.7 16.9 12 23C11.3 16.9 7.1 12.7 1 12C7.1 11.3 11.3 7.1 12 1Z\" fill=\"url(#agy-gem-b)\"/></svg>",
    claude: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"claude\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#d97757\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-claude-logo\" style=\"display:block;width:14px;height:14px;color:#d97757;\"><path d=\"M4.71 15.96l4.72-2.65.08-.23-.08-.13h-.23l-.79-.05-2.69-.07-2.34-.1-2.26-.12-.57-.12-.53-.71.05-.35.48-.32.69.06 1.52.1 2.28.16 1.65.1 2.45.25h.39l.05-.16-.13-.1-.1-.09L7.2 9.48 4.65 7.79l-1.33-.97-.72-.49-.36-.46-.16-1 .65-.72.88.06.22.06.89.68 1.9 1.47 2.48 1.83.36.3.15-.1-.02-.08-.16-.27-1.35-2.44-1.44-2.48-.64-1.03-.17-.62c-.06-.25-.1-.47-.1-.73l.75-1.01.41-.13.99.13.42.36.62 1.41 1 2.22 1.55 3.02.45.9.24.83.09.25h.16v-.15l.13-1.7.24-2.1.23-2.69.08-.76.37-.9.74-.49.58.28.48.68-.07.44-.28 1.85-.56 2.9-.36 1.94h.21l.24-.24.98-1.3 1.65-2.06.73-.82.85-.9.54-.43h1.03l.76 1.13-.34 1.16-1.06 1.35-.88 1.14-1.26 1.7-.79 1.36.07.11.19-.02 2.85-.61 1.54-.28 1.84-.31.83.39.09.4-.33.81-1.97.48-2.31.46-3.44.81-.04.03.05.06 1.55.15.66.03h1.62l3.02.22.79.52.47.64-.08.48-1.21.62-1.64-.39-3.82-.91-1.31-.33h-.18v.11l1.09 1.07 2 1.81 2.51 2.33.13.58-.32.45-.34-.05-2.2-1.66-.85-.74-1.93-1.62h-.13v.17l.44.65 2.35 3.53.12 1.08-.17.35-.61.21-.67-.12-1.37-1.93-1.42-2.17-1.14-1.95-.14.08-.68 7.26-.32.37-.73.28-.61-.46-.32-.75.32-1.48.39-1.93.32-1.53.28-1.9.17-.63-.01-.04-.14.02-1.44 1.98-2.19 2.96-1.73 1.85-.41.17-.72-.37.07-.66.4-.59 2.4-3.05 1.44-1.89.94-1.09-.01-.16h-.06L6.3 18.23l-1.14.15-.49-.46.06-.75.23-.24 1.92-1.32z\"/></svg>",
    openai: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"chatgpt\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#10a37f\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-openai-logo\" style=\"display:block;width:14px;height:14px;color:#10a37f;\"><path d=\"M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.872zm16.597 3.855l-5.833-3.387L15.119 7.2a.076.076 0 0 1 .071 0l4.83 2.791a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.407-.667zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z\" fill=\"#10a37f\"/></svg>",
    deepseek: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"deepseek\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#4d6bfe\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-deepseek-logo\" style=\"display:block;width:14px;height:14px;color:#4d6bfe;\"><path d=\"M21.4 10.6c-.9-.2-1.8.1-2.5.7-.4.3-.8.3-1.1 0-1.2-1.1-2.9-1.9-5.1-2.2-.8-.1-1.3-.7-1.1-1.5.2-.6.7-1 1.3-1 .5 0 .9-.4.9-.9s-.4-.9-.9-.9c-1.5 0-2.8 1-3.1 2.5-.1.6-.7 1.1-1.3 1.1-3.1.2-5.7 2.2-6.6 5.2-.5 1.8-.3 3.7.7 5.2.9 1.4 2.4 2.4 4.2 2.7 1.2.2 2.5.3 3.8.3 4.3 0 8.1-2 10.2-5.5.4-.7.8-1.5 1-2.3.3-.9.7-1.5 1.3-2 .4-.3.4-1-.1-1.2-.5-.2-1-.2-1.6-.2zM9.2 14.3c-.7 0-1.2-.5-1.2-1.2s.5-1.2 1.2-1.2 1.2.5 1.2 1.2-.5 1.2-1.2 1.2zm6.8 2.4c-1.2 1.5-3.1 2.3-5.2 2.3-1.1 0-2.2-.1-3.2-.4-.4-.1-.6-.5-.5-.9.1-.4.5-.6.9-.5.9.2 1.8.3 2.8.3 1.7 0 3.2-.6 4.1-1.7.3-.3.7-.4 1-.1.3.3.4.7.1 1z\" fill=\"#4d6bfe\"/></svg>",
    minimax: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"minimax\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" class=\"csg-family-icon agy-model-logo shrink-0 select-none\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-mm-g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#ff6b6b\"/><stop offset=\"50%\" stop-color=\"#e23b7c\"/><stop offset=\"100%\" stop-color=\"#7c3aed\"/></linearGradient></defs><rect x=\"0.5\" y=\"0.5\" width=\"23\" height=\"23\" rx=\"5\" fill=\"#000000\"/><rect x=\"3.5\" y=\"9\" width=\"2.4\" height=\"6\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"7.1\" y=\"6\" width=\"2.4\" height=\"12\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"10.7\" y=\"8\" width=\"2.4\" height=\"8\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"14.3\" y=\"4.5\" width=\"2.4\" height=\"15\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/><rect x=\"17.9\" y=\"8.5\" width=\"2.4\" height=\"7\" rx=\"1.2\" fill=\"url(#agy-mm-g)\"/></svg>",
    opencode: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"opencode\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"#8b5cf6\" fill-rule=\"evenodd\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-opencode-logo\" style=\"display:block;width:14px;height:14px;color:#8b5cf6;\"><path d=\"M16 6H8v12h8V6zm4 16H4V2h16v20z\"></path></svg>",
    freebuff: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"freebuff\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#22c55e\" stroke-width=\"2.1\" stroke-linecap=\"round\" stroke-linejoin=\"round\" class=\"csg-family-icon agy-model-logo shrink-0 select-none\" style=\"display:block;width:14px;height:14px;\"><path d=\"M13 2 3 14h9l-1 8 10-12h-9l1-8Z\"/></svg>",
    aistudio: "<svg xmlns=\"http://www.w3.org/2000/svg\" data-icon=\"\" data-agy-model-logo=\"gemini\" aria-hidden=\"true\" width=\"14\" height=\"14\" viewBox=\"0 0 24 24\" fill=\"none\" class=\"csg-family-icon agy-model-logo shrink-0 select-none agy-gemini-logo\" style=\"display:block;width:14px;height:14px;\"><defs><linearGradient id=\"agy-ais-g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0%\" stop-color=\"#4285f4\"/><stop offset=\"100%\" stop-color=\"#9b72cb\"/></linearGradient></defs><path d=\"M12 2c.7 5.2 4.8 9.3 10 10-5.2.7-9.3 4.8-10 10-.7-5.2-4.8-9.3-10-10 5.2-.7 9.3-4.8 10-10Z\" fill=\"url(#agy-ais-g)\"/></svg>"
  });

  function familyIconHTML(family) {
    return FAMILY_SVGS[family] || FAMILY_SVGS.orchestrator;
  }

  /* Exact Local Permissions presets from parity/dom/menus/diffs/10_execution_mode_menu.json */
  const PERMISSION_PRESETS = [
    { id: "request_review", label: "Request Review", desc: "Run commands in sandbox; ask before sensitive operations.", fromSettings: false },
    { id: "auto", label: "Auto", desc: "Automatically decide if commands run.", fromSettings: false },
    { id: "turbo", label: "Turbo", desc: "Run all commands without restrictions.", fromSettings: true }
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
      email: "darcy@antigravity.local",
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
      { id: "sa-3", title: "Devbox Disk Cleaner and Kruger Unstick", modelFamily: "gemini", modelLabel: "Gemini Neon", status: "running", needsAttention: false, expanded: false, children: [] },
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

  function spinnerHTML() {
    return (
      '<span class="status-loading-spinner" data-testid="status-loading-spinner" aria-hidden="true">' +
      '<span data-agent-state-dot=""></span><span data-agent-state-dot=""></span>' +
      '<span data-agent-state-dot=""></span><span data-agent-state-dot=""></span></span>'
    );
  }

  function taskRunningSVG() {
    return (
      '<svg class="status-task-running" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="M3.7 5.2L6.7 8L3.7 10.8"></path>' +
      '<path data-agent-state-caret="" d="M8.3 10.8H12.3"></path></svg>'
    );
  }

  function unreadDotHTML(tone) {
    return (
      '<div class="status-unread-dot tone-' + tone + '" data-testid="status-unread-dot" data-tone="' + tone + '">' +
      '<div class="halo"></div><div class="core"></div></div>'
    );
  }

  function statusPillClass(stepStatus) {
    if (stepStatus === "DONE") return "success";
    if (stepStatus === "WAITING") return "warning";
    if (stepStatus === "ERROR") return "error";
    return "primary";
  }

  function renderSidebar() {
    const list = document.getElementById("conversation-list-sidebar");
    const sections = ["Pinned", "Unread"];
    let html = "";
    sections.forEach((sec) => {
      html += '<div class="agy-section-header"' + (sec === "Pinned" ? ' id="pinned-section-header"' : '') + '><span>' + sec + "</span></div>";
      state.sessions.filter((s) => s.section === sec).forEach((s) => {
        const selected = s.id === state.selectedSessionId ? ' data-selected="true"' : "";
        const rowId = s.id === "cantseegravity" ? ' id="conversation-row-active"' : (s.id === "holyWisp" ? ' id="conversation-row-unread"' : "");
        const statusId = s.id === "cantseegravity" ? ' id="agy-row-status-active"' : "";
        let indicator = "";
        if (s.status === "running") indicator = spinnerHTML();
        else if (s.status === "unread" || s.status === "attention" || s.status === "error") indicator = unreadDotHTML(s.tone);
        else indicator = "<span>" + s.age + "</span>";
        html +=
          '<div class="agy-sidebar-row"' + rowId + ' data-session-id="' + s.id + '"' + selected + ">" +
          '<span class="agy-row-title">' + s.title + "</span>" +
          '<div class="agy-row-status"' + statusId + ">" + indicator + "</div></div>";
      });
    });
    list.innerHTML = html;
    list.querySelectorAll("[data-session-id]").forEach((el) => {
      el.addEventListener("click", () => {
        state.selectedSessionId = el.getAttribute("data-session-id");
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
    document.querySelector('[data-role="agy-breadcrumb"]').textContent = "workspace / " + sess.title;
    const model = MODELS.find((m) => m.id === state.selectedModelId) || MODELS[1];
    const acctPill = document.getElementById("agy-account-quota-pill");
    acctPill.textContent =
      state.account.role.toUpperCase() + " · " + model.remainingPct + "% quota" +
      (state.account.usedRotation ? " (rotated)" : "");
    acctPill.className = "agy-pill " + (model.remainingPct <= state.account.quotaFloorPct ? "warning" : "primary");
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
    document.querySelector('[data-role="agy-phase-indicator"]').innerHTML =
      (isBusy ? spinnerHTML() : unreadDotHTML("muted")) +
      "<span>" + (labelMap[state.phase] || "Working") + "</span>" +
      '<span class="agy-pill" id="agy-agent-phase-pill">' + (state.phase === "idle" ? "CASCADE_IDLE" : state.phase) + "</span>";

    document.querySelectorAll("[data-phase-btn]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-phase-btn") === state.phase);
    });
  }

  function renderPlanCard() {
    const ul = document.getElementById("agy-todo-list");
    ul.innerHTML = state.todos.map((t, i) => {
      const tid = i === 0 ? ' id="agy-todo-item-1"' : (i === 1 ? ' id="agy-todo-item-2"' : "");
      return '<li class="agy-todo-row"' + tid + ' data-todo-id="' + t.id + '" aria-checked="' + (t.done ? "true" : "false") + '">' +
      '<span class="agy-todo-box">' + (t.done ? "✓" : "") + "</span>" +
      "<span>" + t.text + "</span></li>";
    }).join("");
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
    container.innerHTML = state.toolCalls.map((tc, i) => {
      const realName = nativeToolName(tc.genericTool);
      const pillCls = statusPillClass(tc.status);
      const idx = i + 1;
      return (
        '<div class="agy-tool-row" ' + (idx === 1 ? 'id="agy-tool-row-1"' : '') + ' data-tool-id="' + tc.id + '">' +
        '<div class="agy-tool-head">' +
        (tc.status === "RUNNING" ? taskRunningSVG() : "") +
        '<span class="agy-tool-name" ' + (idx === 1 ? 'id="agy-tool-row-1-name"' : '') + '>' + realName + "</span>" +
        '<span class="agy-tool-summary">' + tc.summary + "</span>" +
        '<span class="agy-pill ' + pillCls + '" ' + (idx === 1 ? 'id="agy-tool-row-1-status"' : '') + '>' + tc.status + "</span></div>" +
        (tc.expanded ? '<pre class="agy-tool-body" ' + (idx === 1 ? 'id="agy-tool-row-1-result"' : '') + ' style="margin:0">' + tc.result + "</pre>" : "") +
        "</div>"
      );
    }).join("");
    container.querySelectorAll("[data-tool-id]").forEach((el) => {
      el.querySelector(".agy-tool-head").addEventListener("click", () => {
        const tc = state.toolCalls.find((x) => x.id === el.getAttribute("data-tool-id"));
        if (tc) tc.expanded = !tc.expanded;
        renderToolCalls();
      });
      el.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        openContextMenu("tool", el.getAttribute("data-tool-id"), e.clientX, e.clientY);
      });
    });
  }

  function renderApprovals() {
    const container = document.querySelector('[data-role="agy-approval-slot"]');
    const model = MODELS.find((m) => m.id === state.selectedModelId) || MODELS[1];
    container.innerHTML = state.approvals.map((ap) => {
      const realName = nativeToolName(ap.genericTool);
      const meta = state.provider + ": " + realName + " [" + state.account.role + " | " + state.account.state + " | " + model.remainingPct + "%]";
      if (ap.decision) {
        return (
          '<div class="agy-approval-card">' +
          '<span class="agy-pill ' + (ap.decision === "approved" ? "success" : "error") + '">' +
          (ap.decision === "approved" ? "Approved - continuing" : "Denied by user") + "</span>" +
          '<span style="font-size:12px;color:var(--muted-foreground)">' + meta + "</span></div>"
        );
      }
      return (
        '<div class="agy-approval-card" id="agy-approval-card" data-cascade-id="' + ap.cascadeId + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
        '<span id="agy-approval-label" style="font-size:13px;font-weight:500;color:var(--warning)">Needs attention</span>' +
        '<span class="agy-pill" id="agy-approval-meta">' + meta + "</span></div>" +
        '<code style="font-family:var(--font-mono);font-size:12px;color:var(--secondary-foreground)">' + ap.commandPreview + "</code>" +
        '<div class="agy-approval-actions">' +
        '<button type="button" class="agy-btn-primary" id="subagent-approve" data-testid="subagent-approve" data-ap-id="' + ap.id + '">Approve</button>' +
        '<button type="button" class="agy-btn-secondary" id="subagent-deny" data-testid="subagent-deny" data-ap-id="' + ap.id + '">Deny</button>' +
        '<button type="button" class="agy-btn-secondary" id="subagent-permission-source" data-testid="subagent-permission-source">Local Permissions</button>' +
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
    else if (node.status === "killed") icon = '<span style="opacity:0.5">⊘</span>';
    else icon = '<span style="color:var(--success);opacity:0.8">✓</span>';

    const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const safeId = esc(node.id);
    const hasChildren = node.children && node.children.length > 0;
    const selectedCls = node.id === state.selectedSubagentId ? " selected" : "";
    const modelIcon = familyIconHTML(node.modelFamily || "orchestrator");
    let html =
      '<div data-cascade-id="' + safeId + '">' +
      '<div class="subagent-node-row csg-family-row' + selectedCls + '" data-testid="subagent-node" data-subagent-select="' + safeId + '" title="' + esc(node.modelLabel || "Orchestrator") + '">' +
      icon +
      modelIcon +
      '<span class="subagent-node-label">' + esc(node.title) + "</span>" +
      (hasChildren
        ? '<button type="button" class="subagent-mini-btn" data-testid="subagent-expand" data-subagent-expand="' + safeId + '">' + (node.expanded ? "▾" : "▸") + "</button>"
        : "") +
      (node.id === "sa-1"
        ? '<button type="button" class="subagent-mini-btn" id="subagent-steps-toggle" data-testid="subagent-steps-toggle" title="Toggle steps">⋯</button>'
        : "") +
      (node.status === "running"
        ? '<button type="button" class="subagent-mini-btn" data-testid="subagent-stop" data-subagent-stop="' + safeId + '" title="Stop Subagent">◉</button>'
        : "") +
      "</div>";

    if (node.needsAttention) {
      html +=
        '<div class="agy-approval-card" style="margin:2px 4px 4px 20px;padding:6px 8px">' +
        '<span style="font-size:12px;color:var(--muted-foreground)">Needs attention · ' + esc(nativeToolName(node.genericTool || "run_command")) + "</span>" +
        '<div class="agy-approval-actions">' +
        '<button type="button" class="agy-btn-primary" data-testid="subagent-approve" data-sa-approve="' + safeId + '">Approve</button>' +
        '<button type="button" class="agy-btn-secondary" data-testid="subagent-deny" data-sa-deny="' + safeId + '">Deny</button>' +
        "</div></div>";
    }

    if (hasChildren && node.expanded) {
      html += '<div class="subagent-tree-children">' + node.children.map(renderSubagentNodeHTML).join("") + "</div>";
    }
    html += "</div>";
    return html;
  }

  function renderAuxPanel() {
    const aux = document.getElementById("overview-panel");
    aux.classList.toggle("collapsed", !state.auxOpen);

    const sorted = [...state.subagents].sort(
      (a, b) => (SUBAGENT_ORDER[a.status] ?? 9) - (SUBAGENT_ORDER[b.status] ?? 9)
    );
    const limit = 8;
    const visible = state.showAllSubagents ? sorted : sorted.slice(0, limit);
    document.querySelector('[data-role="subagents-count-pill"]').textContent = String(sorted.length);

    const treeEl = document.querySelector('[data-role="subagents-tree-root"]');
    treeEl.innerHTML =
      visible.map(renderSubagentNodeHTML).join("") +
      (sorted.length > limit
        ? '<button type="button" class="subagent-see-all" data-testid="subagent-node-children-toggle">' +
          (state.showAllSubagents ? "Show less" : "Show " + (sorted.length - limit) + " more subagent") +
          "</button>"
        : "");

    treeEl.querySelectorAll("[data-subagent-select]").forEach((el) => {
      el.addEventListener("click", () => {
        state.selectedSubagentId = el.getAttribute("data-subagent-select");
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
        const node = state.subagents.find((x) => x.id === el.getAttribute("data-subagent-stop"));
        if (node) { node.status = "killed"; node.needsAttention = false; }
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

    document.querySelector('[data-role="bg-tasks-count-pill"]').textContent = String(state.backgroundTasks.length);
    const bgList = document.querySelector('[data-role="bg-tasks-list"]');
    bgList.style.display = state.showBgTasks ? "flex" : "none";
    const escBg = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    bgList.innerHTML = state.backgroundTasks.map((t) =>
      '<div class="agy-overview-row">' + taskRunningSVG() + '<span class="subagent-node-label">' + escBg(t.title) + "</span></div>"
    ).join("");
  }

  function renderFooterAndMenus() {
    const model = MODELS.find((m) => m.id === state.selectedModelId) || MODELS[1];
    const iconSlot = document.querySelector('[data-role="agy-model-btn-icon"]');
    if (iconSlot) iconSlot.innerHTML = familyIconHTML(model.family);
    document.querySelector('[data-role="agy-model-btn-label"]').textContent = model.label + " " + model.tier;

    const preset = PERMISSION_PRESETS.find((p) => p.id === state.permissionPreset) || PERMISSION_PRESETS[2];
    document.querySelector('[data-role="agy-perm-btn-label"]').textContent = preset.label;

    const modelMenu = document.getElementById("agy-model-picker-menu");
    modelMenu.classList.toggle("open", state.openMenu === "model");
    modelMenu.innerHTML =
      '<div class="agy-menu-heading"><span>Model</span>' +
      '<button type="button" class="agy-phase-tab" data-testid="orchestrator-mode" id="orchestrator-mode">' +
      "Orchestrator: " + state.orchestratorMode + "</button></div>" +
      '<div id="agent-selector-submenu" data-testid="agent-selector-submenu" style="display:flex;align-items:center;justify-content:space-between;padding:4px 10px;font-size:12px">' +
      '<span id="agent-selector-label" data-testid="agent-selector-label" style="color:var(--muted-foreground)">Agent</span>' +
      '<span id="agent-selector-option" data-testid="agent-selector-option" style="color:var(--foreground)">Antigravity Orchestrator</span></div>' +
      '<button type="button" class="agy-menu-item" id="orchestrator-picker-default" data-testid="orchestrator-picker-default">' +
      '<span>Default</span><span class="agy-pill" id="orchestrator-picker-effort" data-testid="orchestrator-picker-effort">Medium</span></button>' +
      MODELS.map((m) => {
        const rowId = m.id === "gemini-neon-medium" ? ' id="orchestrator-picker-row"' : (m.id === "orchestrator-gemini-neon-medium" ? ' id="orchestrator-picker-row-neon"' : (m.id === "claude-sonnet-5-5-medium" ? ' id="orchestrator-picker-row-sonnet"' : ""));
        return '<button type="button" class="agy-menu-item"' + rowId + ' data-model-id="' + m.id + '" aria-selected="' + (m.id === state.selectedModelId) + '">' +
        '<div class="csg-family-row">' + familyIconHTML(m.family) +
        '<div><div>' + m.label + ' <span style="color:var(--muted-foreground)">' + m.tier + "</span>" +
        (m.isNew ? ' <span class="agy-pill primary" style="height:18px;font-size:10px;padding:0 6px">New</span>' : "") +
        '</div><div class="agy-quota-bar" style="margin-top:4px;width:190px"><div class="agy-quota-bar-fill" style="width:' + m.remainingPct + '%"></div></div></div></div>' +
        '<span style="font-size:12px;color:var(--muted-foreground)">' + m.remainingPct + "%</span></button>";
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

    const permMenu = document.getElementById("agy-local-permissions-menu");
    permMenu.classList.toggle("open", state.openMenu === "permissions");
    permMenu.innerHTML =
      '<div class="agy-menu-heading"><span>Local Permissions</span></div>' +
      PERMISSION_PRESETS.map((p) => {
        const pid = p.id === "request_review" ? "agy-perm-request-review" : (p.id === "auto" ? "agy-perm-auto" : "agy-perm-turbo");
        return '<button type="button" class="agy-menu-item" id="' + pid + '" data-perm-id="' + p.id + '" aria-selected="' + (p.id === state.permissionPreset) + '">' +
        '<div><div>' + p.label + (p.fromSettings ? ' <span style="font-size:11px;color:var(--muted-foreground)">From settings</span>' : "") + "</div>" +
        '<span class="agy-menu-item-desc">' + p.desc + "</span></div>" +
        (p.id === state.permissionPreset ? "<span>✓</span>" : "") + "</button>";
      }).join("");

    permMenu.querySelectorAll("[data-perm-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.permissionPreset = btn.getAttribute("data-perm-id");
        state.openMenu = null;
        renderFooterAndMenus();
      });
    });
  }

  function escapeHtmlText(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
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
        swarmsEl.innerHTML = '<div style="padding:2px 4px;color:var(--muted-foreground)">' +
          (state.swarmsLoaded ? "No active swarms reported by /api/swarms" : "Loading /api/swarms...") + "</div>";
      } else {
        swarmsEl.innerHTML = state.liveSwarms.map((sw) => {
          const title = escapeHtmlText(sw.title || sw.name || sw.id || "Swarm");
          const st = escapeHtmlText(sw.status || sw.state || "active");
          const members = sw.memberCount != null ? (" (" + sw.memberCount + ")") : "";
          return '<div class="agy-overview-row" style="height:26px;padding:0 6px">' +
            '<span class="subagent-node-label">' + title + escapeHtmlText(members) + '</span>' +
            '<span class="agy-count-pill">' + st + '</span></div>';
        }).join("");
      }
    }
    if (skillsEl) {
      if (!state.liveSkills.length) {
        skillsEl.innerHTML = '<div style="padding:2px 4px;color:var(--muted-foreground)">' +
          (state.skillsLoaded ? "No skills reported by /api/skills" : "Loading /api/skills...") + "</div>";
      } else {
        skillsEl.innerHTML = state.liveSkills.slice(0, 12).map((sk) => {
          const name = escapeHtmlText(sk.name || sk.id || "skill");
          const desc = escapeHtmlText(sk.description || sk.source || sk.path || "");
          return '<div class="agy-overview-row" style="height:auto;min-height:24px;padding:3px 6px;flex-direction:column;align-items:flex-start;gap:1px" title="' + desc + '">' +
            '<span style="font-weight:500;color:var(--foreground);font-size:12px">' + name + '</span>' +
            (desc ? '<span style="font-size:11px;color:var(--muted-foreground);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + desc + '</span>' : "") +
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
          id: v.authority || "ssh-remote+devbox",
          title: (v.authority || "devbox") + " (" + (v.mcp_tools != null ? v.mcp_tools : 0) + " MCP tools)",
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

  /* All 24 official Antigravity tool names (Wave 20 parity catalog) */
  const ANTIGRAVITY_24_TOOLS = Object.freeze([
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

  async function callAntigravityTool(name, args, apiBase) {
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

  function buildContextMenuItems(kind, targetId) {
    if (kind === "session") {
      const s = state.sessions.find((x) => x.id === targetId);
      if (!s) return [];
      return [
        { label: s.section === "Pinned" ? "Unpin" : "Pin", action: () => { s.section = s.section === "Pinned" ? "Unread" : "Pinned"; renderSidebar(); } },
        { label: s.status === "unread" ? "Mark as read" : "Mark as unread", action: () => { s.status = s.status === "unread" ? "idle" : "unread"; s.tone = "primary"; renderSidebar(); } },
        { label: "Copy session ID", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(s.id).catch(() => {}); } },
        { sep: true },
        { label: "Archive", action: () => { state.sessions = state.sessions.filter((x) => x.id !== s.id); renderSidebar(); } },
        { label: "Delete", danger: true, action: () => { state.sessions = state.sessions.filter((x) => x.id !== s.id); renderSidebar(); } }
      ];
    }
    if (kind === "subagent") {
      const n = findSubagentById(state.subagents, targetId);
      if (!n) return [];
      const items = [
        { label: "Open Subagent", action: () => { state.selectedSubagentId = n.id; renderAuxPanel(); } },
        { label: n.expanded ? "Collapse children" : "Expand children", action: () => { n.expanded = !n.expanded; renderAuxPanel(); } },
        { label: "Copy Cascade ID", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(n.id).catch(() => {}); } }
      ];
      if (n.needsAttention) {
        items.push({ sep: true });
        items.push({ label: "Approve", action: () => { n.needsAttention = false; n.status = "running"; renderAuxPanel(); } });
        items.push({ label: "Deny", danger: true, action: () => { n.needsAttention = false; n.status = "killed"; renderAuxPanel(); } });
      } else if (n.status === "running") {
        items.push({ sep: true });
        items.push({ label: "Stop Subagent", danger: true, action: () => { n.status = "killed"; n.needsAttention = false; renderAuxPanel(); } });
      }
      return items;
    }
    if (kind === "tool") {
      const tc = state.toolCalls.find((x) => x.id === targetId);
      if (!tc) return [];
      return [
        { label: tc.expanded ? "Collapse output" : "Expand output", action: () => { tc.expanded = !tc.expanded; renderToolCalls(); } },
        { label: "Copy native tool name", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(nativeToolName(tc.genericTool)).catch(() => {}); } },
        { label: "Copy result", action: () => { if (navigator.clipboard) navigator.clipboard.writeText(tc.result).catch(() => {}); } }
      ];
    }
    return [];
  }

  function openContextMenu(kind, targetId, x, y) {
    const menu = document.querySelector('[data-role="agy-agents-context-menu"]');
    if (!menu) return;
    const items = buildContextMenuItems(kind, targetId);
    if (!items.length) return;
    menu.innerHTML = items.map((it, idx) => {
      if (it.sep) return '<div class="agy-ctx-sep"></div>';
      return '<button type="button" class="agy-ctx-item' + (it.danger ? " danger" : "") + '" role="menuitem" data-ctx-idx="' + idx + '"><span>' + it.label + "</span></button>";
    }).join("");
    menu.style.left = Math.min(x, window.innerWidth - 210) + "px";
    menu.style.top = Math.min(y, window.innerHeight - 200) + "px";
    menu.classList.add("open");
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
        actions: AGENTS_ACTIONS,
        getState: () => JSON.parse(JSON.stringify(state)),
        getFamilySvg: familyIconHTML,
        nativeToolName,
        openContextMenu,
        closeContextMenu,
        setProvider: (p) => { if (PROVIDER_TOOLS[p]) { state.provider = p; renderAll(); } },
        setPermissionPreset: (p) => { state.permissionPreset = p; renderFooterAndMenus(); },
        selectSubagent: (id) => { state.selectedSubagentId = id; renderAuxPanel(); },
        stopSubagent: (id) => { killSubagentLive(id); },
        refreshSwarmsAndSkills,
        refreshSubagentsAndTools,
        invokeSubagent: invokeSubagentLive,
        messageSubagent: messageSubagentLive,
        killSubagent: killSubagentLive,
        callTool: callAntigravityTool,
        antigravityTools: ANTIGRAVITY_24_TOOLS,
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

    document.querySelector('[data-role="aux-pane-background-tasks-toggle"]').addEventListener("click", () => {
      state.showBgTasks = !state.showBgTasks;
      renderAuxPanel();
    });

    const bgSec = document.querySelector('[data-testid="aux-pane-background-tasks-section"]');
    if (bgSec) {
      bgSec.setAttribute("data-csg-action", AGENTS_ACTIONS[7019]);
      bgSec.addEventListener("click", (e) => {
        if (e.target.closest('[data-role="aux-pane-background-tasks-toggle"]')) return;
        state.showBgTasks = !state.showBgTasks;
        renderAuxPanel();
      });
    }

    const kaliPanel = document.getElementById("agy-kali-panel-design");
    if (kaliPanel) {
      kaliPanel.setAttribute("data-csg-action", AGENTS_ACTIONS[7020]);
      kaliPanel.addEventListener("click", () => {
        kaliPanel.classList.toggle("collapsed");
      });
    }

    const embedBtn = document.getElementById("agent-embed-open-button");
    if (embedBtn) {
      embedBtn.setAttribute("data-csg-action", AGENTS_ACTIONS[7021]);
      embedBtn.addEventListener("click", () => { embedBtn.textContent = "Opened"; });
    }
    const bgCopy = document.getElementById("background-task-command-copy");
    if (bgCopy) {
      bgCopy.setAttribute("data-csg-action", AGENTS_ACTIONS[7022]);
      bgCopy.addEventListener("click", () => {
        const cmd = document.getElementById("background-task-command");
        if (cmd && navigator.clipboard) navigator.clipboard.writeText(cmd.textContent).catch(() => {});
      });
    }
    const bgExpand = document.getElementById("background-task-command-expand-toggle");
    if (bgExpand) {
      bgExpand.setAttribute("data-csg-action", AGENTS_ACTIONS[7023]);
      bgExpand.addEventListener("click", () => { state.showBgTasks = !state.showBgTasks; renderAuxPanel(); });
    }
    const openFull = document.getElementById("subagent-tab-open-full-view");
    if (openFull) {
      openFull.setAttribute("data-csg-action", AGENTS_ACTIONS[7026]);
      openFull.addEventListener("click", () => { openFull.textContent = "Full view"; });
    }
    const seeMore = document.getElementById("subagents-see-more-toggle");
    if (seeMore) {
      seeMore.setAttribute("data-csg-action", AGENTS_ACTIONS[7027]);
      seeMore.addEventListener("click", () => { state.showAllSubagents = !state.showAllSubagents; renderAuxPanel(); });
    }
    const swarmLink = document.getElementById("agy-swarm-board-link");
    if (swarmLink) {
      swarmLink.setAttribute("data-csg-action", AGENTS_ACTIONS[7028]);
      swarmLink.addEventListener("click", (e) => {
        e.preventDefault();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("csg:open-sidecar", { detail: { url: "sidecar://swarm/swarm_board/" } }));
        }
      });
    }
    const refreshBtn = document.getElementById("agy-swarms-refresh-btn");
    if (refreshBtn) {
      refreshBtn.setAttribute("data-csg-action", AGENTS_ACTIONS[7029]);
      refreshBtn.addEventListener("click", () => { refreshSwarmsAndSkills(""); });
    }

    renderAll();
    refreshSwarmsAndSkills("");
    refreshSubagentsAndTools("");
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
