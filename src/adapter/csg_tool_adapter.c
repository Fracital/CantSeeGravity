#include "adapter/csg_tool_adapter.h"

#include <ctype.h>
#include <stdio.h>
#include <string.h>

/* --- Parameter mapping tables per provider --- */

/* Antigravity (exact param names from Antigravity tool declarations) */
static const csg_param_map_t k_agy_read_params[] = {
    { "path", "Path", NULL, false, true },
    { "start_line", "StartLine", NULL, true, false },
    { "end_line", "EndLine", NULL, true, false },
    { "byte_offset", "ByteOffset", NULL, true, false },
};
static const csg_param_map_t k_agy_write_params[] = {
    { "path", "Path", NULL, false, true },
    { "content", "Content", NULL, false, true },
    { "overwrite", "Overwrite", "true", false, false },
    { "append", "Append", NULL, false, false },
};
static const csg_param_map_t k_agy_edit_params[] = {
    { "path", "Path", NULL, false, true },
    { "old_text", "Target", NULL, false, true },
    { "new_text", "Replacement", NULL, false, true },
};
static const csg_param_map_t k_agy_run_params[] = {
    { "command", "CommandLine", NULL, false, true },
    { "wait_ms", "WaitMsBeforeAsync", "5000", true, true },
    { "timeout_sec", "NotificationTimeoutSeconds", NULL, true, false },
    { "summary", "toolSummary", "Run command", false, true },
};
static const csg_param_map_t k_agy_web_search_params[] = {
    { "query", "query", NULL, false, true },
    { "domain", "domain", NULL, false, false },
};
static const csg_param_map_t k_agy_mcp_list_params[] = {
    { "server", "ServerName", NULL, false, true },
};
static const csg_param_map_t k_agy_mcp_read_params[] = {
    { "server", "ServerName", NULL, false, true },
    { "uri", "Uri", NULL, false, true },
};

/* Claude Code v2.1.333 (exact tool & param names) */
static const csg_param_map_t k_claude_read_params[] = {
    { "path", "file_path", NULL, false, true },
    { "start_line", "offset", NULL, true, false },
    { "limit", "limit", NULL, true, false },
};
static const csg_param_map_t k_claude_write_params[] = {
    { "path", "file_path", NULL, false, true },
    { "content", "content", NULL, false, true },
};
static const csg_param_map_t k_claude_edit_params[] = {
    { "path", "file_path", NULL, false, true },
    { "old_text", "old_string", NULL, false, true },
    { "new_text", "new_string", NULL, false, true },
    { "replace_all", "replace_all", "false", false, false },
};
static const csg_param_map_t k_claude_bash_params[] = {
    { "command", "command", NULL, false, true },
    { "timeout_ms", "timeout", NULL, true, false },
    { "summary", "description", NULL, false, false },
};
static const csg_param_map_t k_claude_grep_params[] = {
    { "pattern", "pattern", NULL, false, true },
    { "path", "path", NULL, false, false },
    { "glob", "glob", NULL, false, false },
};
static const csg_param_map_t k_claude_glob_params[] = {
    { "pattern", "pattern", NULL, false, true },
    { "path", "path", NULL, false, false },
};
static const csg_param_map_t k_claude_web_search_params[] = {
    { "query", "query", NULL, false, true },
};
static const csg_param_map_t k_claude_web_fetch_params[] = {
    { "url", "url", NULL, false, true },
    { "prompt", "prompt", "Extract relevant content", false, true },
};
static const csg_param_map_t k_claude_agent_params[] = {
    { "prompt", "prompt", NULL, false, true },
    { "summary", "description", "Subagent task", false, true },
};

/* Gemini CLI v0.74.1 (exact tool names from chunk-PUVFVWF3.js) */
static const csg_param_map_t k_gemini_read_params[] = {
    { "path", "file_path", NULL, false, true },
    { "start_line", "start_line", NULL, true, false },
    { "end_line", "end_line", NULL, true, false },
};
static const csg_param_map_t k_gemini_write_params[] = {
    { "path", "file_path", NULL, false, true },
    { "content", "content", NULL, false, true },
};
static const csg_param_map_t k_gemini_replace_params[] = {
    { "path", "file_path", NULL, false, true },
    { "old_text", "old_string", NULL, false, true },
    { "new_text", "new_string", NULL, false, true },
    { "expected_replacements", "expected_replacements", "1", true, true },
};
static const csg_param_map_t k_gemini_shell_params[] = {
    { "command", "command", NULL, false, true },
    { "summary", "description", NULL, false, false },
    { "cwd", "dir_path", NULL, false, false },
};
static const csg_param_map_t k_gemini_grep_params[] = {
    { "pattern", "pattern", NULL, false, true },
    { "path", "dir_path", NULL, false, false },
};
static const csg_param_map_t k_gemini_glob_params[] = {
    { "pattern", "pattern", NULL, false, true },
    { "path", "dir_path", NULL, false, false },
};
static const csg_param_map_t k_gemini_ls_params[] = {
    { "path", "dir_path", NULL, false, true },
};
static const csg_param_map_t k_gemini_web_search_params[] = {
    { "query", "query", NULL, false, true },
};
static const csg_param_map_t k_gemini_web_fetch_params[] = {
    { "url", "prompt", NULL, false, true },
};

/* OpenCode */
static const csg_param_map_t k_opencode_read_params[] = {
    { "path", "filePath", NULL, false, true },
    { "start_line", "offset", NULL, true, false },
    { "limit", "limit", NULL, true, false },
};
static const csg_param_map_t k_opencode_write_params[] = {
    { "path", "filePath", NULL, false, true },
    { "content", "content", NULL, false, true },
};
static const csg_param_map_t k_opencode_edit_params[] = {
    { "path", "filePath", NULL, false, true },
    { "old_text", "oldString", NULL, false, true },
    { "new_text", "newString", NULL, false, true },
};
static const csg_param_map_t k_opencode_bash_params[] = {
    { "command", "command", NULL, false, true },
    { "timeout_ms", "timeout", NULL, true, false },
    { "summary", "description", "Run shell command", false, true },
};

/* Freebuff (FREEBUFF_TOOL_SURFACE in toolCompat.js) */
static const csg_param_map_t k_freebuff_read_params[] = {
    { "path", "paths", NULL, false, true },
};
static const csg_param_map_t k_freebuff_edit_params[] = {
    { "path", "path", NULL, false, true },
    { "old_text", "old", NULL, false, true },
    { "new_text", "new", NULL, false, true },
};
static const csg_param_map_t k_freebuff_run_params[] = {
    { "command", "command", NULL, false, true },
    { "timeout_sec", "timeout_seconds", NULL, true, false },
};

#define BIND(gid, gname, nname, supp, pmap, note) \
    [gid] = { (gid), (gname), (nname), (supp), (pmap), sizeof(pmap) / sizeof((pmap)[0]), (note) }

#define BIND_NO_PARAMS(gid, gname, nname, supp, note) \
    [gid] = { (gid), (gname), (nname), (supp), NULL, 0u, (note) }

static const csg_tool_binding_t k_bindings[CSG_PROVIDER_COUNT][CSG_TOOL_COUNT] = {
    [CSG_PROVIDER_ANTIGRAVITY] = {
        BIND(CSG_TOOL_READ_FILE, "read_file", "read_file", true, k_agy_read_params,
             "Read missing context before editing; use line ranges for large files."),
        BIND(CSG_TOOL_WRITE_FILE, "write_file", "write_file", true, k_agy_write_params,
             "Prefer edit_file for existing files; read existing files before overwriting."),
        BIND(CSG_TOOL_EDIT_FILE, "edit_file", "edit_file", true, k_agy_edit_params,
             "Copy Target text verbatim including whitespace; batch non-overlapping edits."),
        BIND(CSG_TOOL_RUN_COMMAND, "run_command", "run_command", true, k_agy_run_params,
             "Each command runs in a fresh shell; set WaitMsBeforeAsync and toolSummary."),
        BIND_NO_PARAMS(CSG_TOOL_GREP_SEARCH, "grep_search", "grep_search", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_GLOB_FILES, "glob_files", "find_by_name", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_LIST_DIR, "list_dir", "list_dir", true, NULL),
        BIND(CSG_TOOL_WEB_SEARCH, "web_search", "search_web", true, k_agy_web_search_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WEB_FETCH, "web_fetch", "read_url_content", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_SPAWN_AGENT, "spawn_agent", "invoke_subagent", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ASK_USER, "ask_user", "notify_user", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WRITE_TODOS, "write_todos", "write_file", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ENTER_PLAN_MODE, "enter_plan_mode", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_EXIT_PLAN_MODE, "exit_plan_mode", "", false, NULL),
        BIND(CSG_TOOL_MCP_LIST_RESOURCES, "mcp_list_resources", "list_resources", true, k_agy_mcp_list_params, NULL),
        BIND(CSG_TOOL_MCP_READ_RESOURCE, "mcp_read_resource", "read_resource", true, k_agy_mcp_read_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_END_TURN, "end_turn", "", false, NULL),
    },
    [CSG_PROVIDER_GEMINI_CLI] = {
        BIND(CSG_TOOL_READ_FILE, "read_file", "read_file", true, k_gemini_read_params, NULL),
        BIND(CSG_TOOL_WRITE_FILE, "write_file", "write_file", true, k_gemini_write_params, NULL),
        BIND(CSG_TOOL_EDIT_FILE, "edit_file", "replace", true, k_gemini_replace_params, NULL),
        BIND(CSG_TOOL_RUN_COMMAND, "run_command", "run_shell_command", true, k_gemini_shell_params, NULL),
        BIND(CSG_TOOL_GREP_SEARCH, "grep_search", "grep_search", true, k_gemini_grep_params, NULL),
        BIND(CSG_TOOL_GLOB_FILES, "glob_files", "glob", true, k_gemini_glob_params, NULL),
        BIND(CSG_TOOL_LIST_DIR, "list_dir", "list_directory", true, k_gemini_ls_params, NULL),
        BIND(CSG_TOOL_WEB_SEARCH, "web_search", "google_web_search", true, k_gemini_web_search_params, NULL),
        BIND(CSG_TOOL_WEB_FETCH, "web_fetch", "web_fetch", true, k_gemini_web_fetch_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_SPAWN_AGENT, "spawn_agent", "invoke_agent", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ASK_USER, "ask_user", "ask_user", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WRITE_TODOS, "write_todos", "write_todos", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ENTER_PLAN_MODE, "enter_plan_mode", "enter_plan_mode", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_EXIT_PLAN_MODE, "exit_plan_mode", "exit_plan_mode", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_LIST_RESOURCES, "mcp_list_resources", "list_mcp_resources", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_READ_RESOURCE, "mcp_read_resource", "read_mcp_resource", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_END_TURN, "end_turn", "complete_task", true, NULL),
    },
    [CSG_PROVIDER_AI_STUDIO] = {
        BIND(CSG_TOOL_READ_FILE, "read_file", "read_file", true, k_agy_read_params,
             "Read relevant files before editing; prefer bounded line ranges on large files."),
        BIND(CSG_TOOL_WRITE_FILE, "write_file", "write_file", true, k_agy_write_params, NULL),
        BIND(CSG_TOOL_EDIT_FILE, "edit_file", "edit_file", true, k_agy_edit_params,
             "Copy exact Target lines before replacing; batch non-overlapping edits together."),
        BIND(CSG_TOOL_RUN_COMMAND, "run_command", "run_command", true, k_agy_run_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_GREP_SEARCH, "grep_search", "grep_search", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_GLOB_FILES, "glob_files", "find_by_name", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_LIST_DIR, "list_dir", "list_dir", true, NULL),
        BIND(CSG_TOOL_WEB_SEARCH, "web_search", "search_web", true, k_agy_web_search_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WEB_FETCH, "web_fetch", "read_url_content", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_SPAWN_AGENT, "spawn_agent", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ASK_USER, "ask_user", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WRITE_TODOS, "write_todos", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ENTER_PLAN_MODE, "enter_plan_mode", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_EXIT_PLAN_MODE, "exit_plan_mode", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_LIST_RESOURCES, "mcp_list_resources", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_READ_RESOURCE, "mcp_read_resource", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_END_TURN, "end_turn", "", false, NULL),
    },
    [CSG_PROVIDER_CLAUDE_CODE] = {
        BIND(CSG_TOOL_READ_FILE, "read_file", "Read", true, k_claude_read_params,
             "Read files before proposing or applying edits; use offset/limit for large files."),
        BIND(CSG_TOOL_WRITE_FILE, "write_file", "Write", true, k_claude_write_params,
             "Prefer Edit for existing files; read existing files before overwriting."),
        BIND(CSG_TOOL_EDIT_FILE, "edit_file", "Edit", true, k_claude_edit_params,
             "Ensure old_string matches existing file text exactly including indentation."),
        BIND(CSG_TOOL_RUN_COMMAND, "run_command", "Bash", true, k_claude_bash_params,
             "Keep shell commands focused and non-interactive; quote paths containing spaces."),
        BIND(CSG_TOOL_GREP_SEARCH, "grep_search", "Grep", true, k_claude_grep_params,
             "Scope searches tightly to relevant directories before reading files."),
        BIND(CSG_TOOL_GLOB_FILES, "glob_files", "Glob", true, k_claude_glob_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_LIST_DIR, "list_dir", "Glob", false, NULL),
        BIND(CSG_TOOL_WEB_SEARCH, "web_search", "WebSearch", true, k_claude_web_search_params, NULL),
        BIND(CSG_TOOL_WEB_FETCH, "web_fetch", "WebFetch", true, k_claude_web_fetch_params, NULL),
        BIND(CSG_TOOL_SPAWN_AGENT, "spawn_agent", "Agent", true, k_claude_agent_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ASK_USER, "ask_user", "AskUserQuestion", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WRITE_TODOS, "write_todos", "TodoWrite", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ENTER_PLAN_MODE, "enter_plan_mode", "EnterPlanMode", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_EXIT_PLAN_MODE, "exit_plan_mode", "ExitPlanMode", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_LIST_RESOURCES, "mcp_list_resources", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_READ_RESOURCE, "mcp_read_resource", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_END_TURN, "end_turn", "", false, NULL),
    },
    [CSG_PROVIDER_MINIMAX_CODE] = {
        BIND(CSG_TOOL_READ_FILE, "read_file", "read_file", true, k_agy_read_params,
             "Read missing context before editing; use line ranges/offsets to page through large files."),
        BIND(CSG_TOOL_WRITE_FILE, "write_file", "write_file", true, k_agy_write_params,
             "Prefer edit for modifying existing files; read existing files before overwriting."),
        BIND(CSG_TOOL_EDIT_FILE, "edit_file", "edit_file", true, k_agy_edit_params,
             "Always read the file first; copy target text verbatim including whitespace/indentation."),
        BIND(CSG_TOOL_RUN_COMMAND, "run_command", "run_command", true, k_agy_run_params,
             "Each invocation runs in a fresh shell with a fixed default directory."),
        BIND_NO_PARAMS(CSG_TOOL_GREP_SEARCH, "grep_search", "grep_search", true,
                       "Search the workspace narrowly first and respect .gitignore."),
        BIND_NO_PARAMS(CSG_TOOL_GLOB_FILES, "glob_files", "find_by_name", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_LIST_DIR, "list_dir", "list_dir", true, NULL),
        BIND(CSG_TOOL_WEB_SEARCH, "web_search", "search_web", true, k_agy_web_search_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WEB_FETCH, "web_fetch", "read_url_content", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_SPAWN_AGENT, "spawn_agent", "invoke_subagent", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ASK_USER, "ask_user", "notify_user", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WRITE_TODOS, "write_todos", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ENTER_PLAN_MODE, "enter_plan_mode", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_EXIT_PLAN_MODE, "exit_plan_mode", "", false, NULL),
        BIND(CSG_TOOL_MCP_LIST_RESOURCES, "mcp_list_resources", "list_resources", true, k_agy_mcp_list_params, NULL),
        BIND(CSG_TOOL_MCP_READ_RESOURCE, "mcp_read_resource", "read_resource", true, k_agy_mcp_read_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_END_TURN, "end_turn", "", false, NULL),
    },
    [CSG_PROVIDER_OPENCODE] = {
        BIND(CSG_TOOL_READ_FILE, "read_file", "read", true, k_opencode_read_params,
             "Read files before editing; use line ranges for large files."),
        BIND(CSG_TOOL_WRITE_FILE, "write_file", "write", true, k_opencode_write_params, NULL),
        BIND(CSG_TOOL_EDIT_FILE, "edit_file", "edit", true, k_opencode_edit_params,
             "Copy oldString verbatim including indentation; prefer targeted edits."),
        BIND(CSG_TOOL_RUN_COMMAND, "run_command", "bash", true, k_opencode_bash_params,
             "Quote paths with spaces and keep shell commands non-interactive."),
        BIND(CSG_TOOL_GREP_SEARCH, "grep_search", "grep", true, k_claude_grep_params, NULL),
        BIND(CSG_TOOL_GLOB_FILES, "glob_files", "glob", true, k_claude_glob_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_LIST_DIR, "list_dir", "", false, NULL),
        BIND(CSG_TOOL_WEB_SEARCH, "web_search", "websearch", true, k_claude_web_search_params, NULL),
        BIND(CSG_TOOL_WEB_FETCH, "web_fetch", "webfetch", true, k_claude_web_fetch_params, NULL),
        BIND(CSG_TOOL_SPAWN_AGENT, "spawn_agent", "task", true, k_claude_agent_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ASK_USER, "ask_user", "question", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WRITE_TODOS, "write_todos", "todowrite", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ENTER_PLAN_MODE, "enter_plan_mode", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_EXIT_PLAN_MODE, "exit_plan_mode", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_LIST_RESOURCES, "mcp_list_resources", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_READ_RESOURCE, "mcp_read_resource", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_END_TURN, "end_turn", "", false, NULL),
    },
    [CSG_PROVIDER_FREEBUFF] = {
        BIND(CSG_TOOL_READ_FILE, "read_file", "read_files", true, k_freebuff_read_params,
             "Read missing file context before editing."),
        BIND(CSG_TOOL_WRITE_FILE, "write_file", "write_file", true, k_claude_write_params,
             "Prefer str_replace for modifying existing files."),
        BIND(CSG_TOOL_EDIT_FILE, "edit_file", "str_replace", true, k_freebuff_edit_params,
             "Copy target text verbatim including indentation and whitespace."),
        BIND(CSG_TOOL_RUN_COMMAND, "run_command", "run_terminal_command", true, k_freebuff_run_params,
             "Each invocation runs in a fresh shell; keep commands non-interactive."),
        BIND_NO_PARAMS(CSG_TOOL_GREP_SEARCH, "grep_search", "code_search", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_GLOB_FILES, "glob_files", "glob", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_LIST_DIR, "list_dir", "list_directory", true, NULL),
        BIND(CSG_TOOL_WEB_SEARCH, "web_search", "web_search", true, k_claude_web_search_params, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WEB_FETCH, "web_fetch", "read_url", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_SPAWN_AGENT, "spawn_agent", "spawn_agents", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ASK_USER, "ask_user", "ask_user", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_WRITE_TODOS, "write_todos", "write_todos", true, NULL),
        BIND_NO_PARAMS(CSG_TOOL_ENTER_PLAN_MODE, "enter_plan_mode", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_EXIT_PLAN_MODE, "exit_plan_mode", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_LIST_RESOURCES, "mcp_list_resources", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_MCP_READ_RESOURCE, "mcp_read_resource", "", false, NULL),
        BIND_NO_PARAMS(CSG_TOOL_END_TURN, "end_turn", "end_turn", true, NULL),
    },
};

static bool is_integer_string(const char *s) {
    if (!s || !s[0]) {
        return false;
    }
    size_t i = 0;
    if (s[0] == '-') {
        if (!s[1]) {
            return false;
        }
        i = 1;
    }
    for (; s[i] != '\0'; ++i) {
        if (!isdigit((unsigned char)s[i])) {
            return false;
        }
    }
    return true;
}

const csg_tool_binding_t *csg_adapter_get_binding(
    csg_provider_id_t provider,
    csg_generic_tool_id_t generic_tool
) {
    if ((int)provider < 0 || provider >= CSG_PROVIDER_COUNT ||
        (int)generic_tool < 0 || generic_tool >= CSG_TOOL_COUNT) {
        return NULL;
    }
    return &k_bindings[provider][generic_tool];
}

bool csg_adapter_resolve_native_name(
    csg_provider_id_t provider,
    const char *native_name,
    csg_generic_tool_id_t *out_generic
) {
    if ((int)provider < 0 || provider >= CSG_PROVIDER_COUNT || !native_name || !native_name[0]) {
        return false;
    }
    for (size_t i = 0; i < CSG_TOOL_COUNT; ++i) {
        const csg_tool_binding_t *b = &k_bindings[provider][i];
        if (b->supported && b->native_name && strcmp(b->native_name, native_name) == 0) {
            if (out_generic) {
                *out_generic = b->generic_id;
            }
            return true;
        }
    }
    return false;
}

size_t csg_adapter_list_provider_tools(
    csg_provider_id_t provider,
    const char **out_names,
    size_t max_names
) {
    if ((int)provider < 0 || provider >= CSG_PROVIDER_COUNT) {
        return 0u;
    }
    size_t count = 0u;
    for (size_t i = 0; i < CSG_TOOL_COUNT; ++i) {
        const csg_tool_binding_t *b = &k_bindings[provider][i];
        if (b->supported && b->native_name && b->native_name[0]) {
            if (out_names && count < max_names) {
                out_names[count] = b->native_name;
            }
            count += 1u;
        }
    }
    return count;
}

static bool has_param_key(const csg_tool_call_t *call, const char *key) {
    for (size_t i = 0; i < call->param_count; ++i) {
        if (strcmp(call->params[i].key, key) == 0) {
            return true;
        }
    }
    return false;
}

int csg_adapter_to_native_call(
    csg_provider_id_t provider,
    csg_generic_tool_id_t generic_tool,
    const csg_param_kv_t *generic_params,
    size_t generic_param_count,
    csg_tool_call_t *out_native
) {
    const csg_tool_binding_t *b = csg_adapter_get_binding(provider, generic_tool);
    if (!b || !b->supported || !b->native_name || !b->native_name[0] || !out_native) {
        return -1;
    }

    memset(out_native, 0, sizeof(*out_native));
    snprintf(out_native->name, sizeof(out_native->name), "%s", b->native_name);

    /* 1. Translate supplied generic params to native keys, coercing integers. */
    for (size_t i = 0; i < generic_param_count; ++i) {
        if (out_native->param_count >= CSG_MAX_TOOL_PARAMS) {
            break;
        }
        const csg_param_kv_t *src = &generic_params[i];
        const csg_param_map_t *mapped = NULL;
        for (size_t m = 0; m < b->param_map_count; ++m) {
            if (strcmp(b->param_maps[m].generic_key, src->key) == 0) {
                mapped = &b->param_maps[m];
                break;
            }
        }
        const char *dst_key = mapped ? mapped->native_key : src->key;
        bool want_int = mapped ? mapped->coerce_integer : src->is_integer;
        if (want_int && !is_integer_string(src->value)) {
            /* Match toolCompat.js coerceToolCallArgs: drop invalid non-numeric integer params. */
            continue;
        }

        csg_param_kv_t *dst = &out_native->params[out_native->param_count++];
        snprintf(dst->key, sizeof(dst->key), "%s", dst_key);
        snprintf(dst->value, sizeof(dst->value), "%s", src->value);
        dst->is_integer = want_int;
        dst->is_boolean = src->is_boolean;
    }

    /* 2. Inject IDE-specific required extra params with defaults when omitted. */
    for (size_t m = 0; m < b->param_map_count; ++m) {
        const csg_param_map_t *pm = &b->param_maps[m];
        if (!pm->default_if_missing || !pm->required_by_ide) {
            continue;
        }
        if (has_param_key(out_native, pm->native_key)) {
            continue;
        }
        if (out_native->param_count >= CSG_MAX_TOOL_PARAMS) {
            break;
        }
        csg_param_kv_t *dst = &out_native->params[out_native->param_count++];
        snprintf(dst->key, sizeof(dst->key), "%s", pm->native_key);
        snprintf(dst->value, sizeof(dst->value), "%s", pm->default_if_missing);
        dst->is_integer = pm->coerce_integer;
        dst->is_boolean = (strcmp(pm->default_if_missing, "true") == 0 ||
                           strcmp(pm->default_if_missing, "false") == 0);
    }

    return 0;
}

int csg_adapter_from_native_call(
    csg_provider_id_t provider,
    const csg_tool_call_t *native_call,
    csg_generic_tool_id_t *out_generic_tool,
    csg_tool_call_t *out_generic_call
) {
    if (!native_call || !out_generic_tool || !out_generic_call) {
        return -1;
    }
    csg_generic_tool_id_t gid = CSG_TOOL_READ_FILE;
    if (!csg_adapter_resolve_native_name(provider, native_call->name, &gid)) {
        return -1;
    }
    const csg_tool_binding_t *b = csg_adapter_get_binding(provider, gid);
    if (!b) {
        return -1;
    }

    *out_generic_tool = gid;
    memset(out_generic_call, 0, sizeof(*out_generic_call));
    snprintf(out_generic_call->name, sizeof(out_generic_call->name), "%s", b->generic_name);

    for (size_t i = 0; i < native_call->param_count && out_generic_call->param_count < CSG_MAX_TOOL_PARAMS; ++i) {
        const csg_param_kv_t *src = &native_call->params[i];
        const char *dst_key = src->key;
        bool is_int = src->is_integer;
        for (size_t m = 0; m < b->param_map_count; ++m) {
            if (strcmp(b->param_maps[m].native_key, src->key) == 0) {
                dst_key = b->param_maps[m].generic_key;
                is_int = b->param_maps[m].coerce_integer || src->is_integer;
                break;
            }
        }
        csg_param_kv_t *dst = &out_generic_call->params[out_generic_call->param_count++];
        snprintf(dst->key, sizeof(dst->key), "%s", dst_key);
        snprintf(dst->value, sizeof(dst->value), "%s", src->value);
        dst->is_integer = is_int;
        dst->is_boolean = src->is_boolean;
    }

    return 0;
}

static bool contains_ci(const char *haystack, const char *needle) {
    if (!haystack || !needle || !needle[0]) {
        return false;
    }
    size_t nlen = strlen(needle);
    for (const char *p = haystack; *p != '\0'; ++p) {
        size_t i = 0;
        while (i < nlen && p[i] != '\0' &&
               tolower((unsigned char)p[i]) == tolower((unsigned char)needle[i])) {
            ++i;
        }
        if (i == nlen) {
            return true;
        }
    }
    return false;
}

void csg_adapter_custom_registry_init(csg_custom_model_registry_t *reg) {
    if (!reg) {
        return;
    }
    memset(reg, 0, sizeof(*reg));
}

csg_provider_id_t csg_adapter_classify_provider(
    const char *api_provider,
    const char *model_name
) {
    if (contains_ci(api_provider, "minimax") || contains_ci(model_name, "minimax") ||
        contains_ci(model_name, "mavis")) {
        return CSG_PROVIDER_MINIMAX_CODE;
    }
    if (contains_ci(api_provider, "anthropic") || contains_ci(api_provider, "claude") ||
        contains_ci(model_name, "claude")) {
        return CSG_PROVIDER_CLAUDE_CODE;
    }
    if (contains_ci(api_provider, "opencode") || contains_ci(model_name, "opencode")) {
        return CSG_PROVIDER_OPENCODE;
    }
    if (contains_ci(api_provider, "freebuff") || contains_ci(api_provider, "codebuff") ||
        contains_ci(model_name, "freebuff")) {
        return CSG_PROVIDER_FREEBUFF;
    }
    if (contains_ci(api_provider, "aistudio") || contains_ci(api_provider, "ai_studio") ||
        contains_ci(api_provider, "generativelanguage")) {
        return CSG_PROVIDER_AI_STUDIO;
    }
    if (contains_ci(api_provider, "gemini_cli") || contains_ci(api_provider, "gemini-cli")) {
        return CSG_PROVIDER_GEMINI_CLI;
    }
    return CSG_PROVIDER_ANTIGRAVITY;
}

size_t csg_adapter_register_imported_models(
    csg_custom_model_registry_t *reg,
    const csg_imported_model_t *models,
    size_t count
) {
    if (!reg || !models || count == 0u) {
        return 0u;
    }
    size_t added = 0u;
    for (size_t i = 0; i < count && reg->count < CSG_IMPORT_MAX_MODELS; ++i) {
        if (!models[i].model_name[0]) {
            continue;
        }
        csg_provider_id_t pid = csg_adapter_classify_provider(
            models[i].api_provider,
            models[i].model_name
        );
        const csg_provider_spec_t *pspec = csg_provider_get(pid);
        csg_custom_model_entry_t *dst = &reg->entries[reg->count++];
        memset(dst, 0, sizeof(*dst));
        snprintf(dst->model_name, sizeof(dst->model_name), "%s", models[i].model_name);
        snprintf(dst->display_name, sizeof(dst->display_name), "%s", models[i].display_name);
        snprintf(dst->api_provider, sizeof(dst->api_provider), "%s", models[i].api_provider);
        dst->provider_id = pid;
        dst->account_role = pspec ? pspec->default_account_role : CSG_ROLE_ROTATION;
        dst->max_tokens = models[i].max_tokens;
        dst->max_output_tokens = models[i].max_output_tokens;
        dst->supports_images = models[i].supports_images;
        dst->supports_tool_calls = models[i].supports_tool_calls;
        dst->supports_thinking = models[i].supports_thinking;
        added += 1u;
    }
    return added;
}

const csg_custom_model_entry_t *csg_adapter_find_custom_model(
    const csg_custom_model_registry_t *reg,
    const char *model_name
) {
    if (!reg || !model_name || !model_name[0]) {
        return NULL;
    }
    for (size_t i = 0; i < reg->count; ++i) {
        if (strcmp(reg->entries[i].model_name, model_name) == 0) {
            return &reg->entries[i];
        }
    }
    return NULL;
}

int csg_adapter_to_native_call_for_model(
    const csg_custom_model_registry_t *reg,
    const char *model_name,
    csg_generic_tool_id_t generic_tool,
    const csg_param_kv_t *generic_params,
    size_t generic_param_count,
    csg_tool_call_t *out_native
) {
    const csg_custom_model_entry_t *entry = csg_adapter_find_custom_model(reg, model_name);
    if (!entry) {
        return -1;
    }
    return csg_adapter_to_native_call(
        entry->provider_id,
        generic_tool,
        generic_params,
        generic_param_count,
        out_native
    );
}

static const csg_agy_tool_spec_t k_agy_24_tools[CSG_AGY_TOOL_COUNT] = {
    /* File & Shell (5) */
    { "read_file", "file_shell", "Read file contents by absolute path and optional line range",
      "{\"required\":[\"Path\"],\"properties\":[\"Path\",\"StartLine\",\"EndLine\",\"ByteOffset\"]}" },
    { "write_file", "file_shell", "Create or overwrite/append a file",
      "{\"required\":[\"Path\",\"Content\"],\"properties\":[\"Path\",\"Content\",\"Overwrite\",\"Append\"]}" },
    { "edit_file", "file_shell", "Edit an existing file using exact Target/Replacement pairs",
      "{\"required\":[\"Path\"],\"properties\":[\"Path\",\"Target\",\"Replacement\",\"Edits\"]}" },
    { "run_command", "file_shell", "Execute a shell command in the workspace",
      "{\"required\":[\"CommandLine\",\"WaitMsBeforeAsync\",\"toolSummary\"],\"properties\":[\"CommandLine\",\"WaitMsBeforeAsync\",\"toolSummary\",\"IsDaemon\",\"NotificationTimeoutSeconds\"]}" },
    { "manage_task", "file_shell", "List, inspect, send input to, or kill background tasks",
      "{\"required\":[\"Action\"],\"properties\":[\"Action\",\"TaskId\",\"Input\"]}" },
    /* Subagents (4) */
    { "define_subagent", "subagents", "Register a reusable subagent role definition",
      "{\"required\":[\"Name\",\"Instructions\"],\"properties\":[\"Name\",\"Description\",\"Instructions\",\"Model\"]}" },
    { "invoke_subagent", "subagents", "Spawn and run a subagent for a delegated task",
      "{\"required\":[\"Name\",\"Prompt\"],\"properties\":[\"Name\",\"Prompt\",\"Model\",\"Background\"]}" },
    { "manage_subagents", "subagents", "List, inspect, or kill running subagents",
      "{\"required\":[\"Action\"],\"properties\":[\"Action\",\"SubagentId\"]}" },
    { "send_message", "subagents", "Send a message to a running subagent or peer",
      "{\"required\":[\"Recipient\",\"Message\"],\"properties\":[\"Recipient\",\"Message\",\"Priority\"]}" },
    /* Swarm Board (4) */
    { "swarm", "swarm_board", "Manage swarm workers (status, models, add, model, kill, title)",
      "{\"required\":[\"action\"],\"properties\":[\"action\",\"name\",\"brief\",\"model\",\"workspace\",\"fork\",\"n\",\"tasks\",\"title\"]}" },
    { "post_message", "swarm_board", "Post a message to the shared swarm message board",
      "{\"required\":[\"text\"],\"properties\":[\"text\"]}" },
    { "read_board", "swarm_board", "Read messages or roster status from the swarm board",
      "{\"required\":[],\"properties\":[\"since\",\"limit\",\"seqs\",\"status\"]}" },
    { "swarm_wait", "swarm_board", "Park until a new message arrives on the swarm board",
      "{\"required\":[\"since\"],\"properties\":[\"since\",\"mentions_only\"]}" },
    /* Scheduling & Workflow (2) */
    { "schedule", "scheduling_workflow", "Schedule a one-shot timer or recurring cron job",
      "{\"required\":[\"Prompt\"],\"properties\":[\"Prompt\",\"DurationSeconds\",\"CronExpression\",\"MaxIterations\",\"IsDaemon\"]}" },
    { "run_workflow", "scheduling_workflow", "Run a Python workflow script orchestrating agents and tools",
      "{\"required\":[],\"properties\":[\"Script\",\"ScriptPath\",\"Args\",\"Cwd\",\"Description\",\"WaitMsBeforeAsync\"]}" },
    /* Web, MCP & Plugins (6) */
    { "search_web", "web_mcp_plugins", "Search the web and return cited summaries",
      "{\"required\":[\"query\"],\"properties\":[\"query\",\"domain\"]}" },
    { "call_mcp_tool", "web_mcp_plugins", "Invoke a tool exposed by an MCP server",
      "{\"required\":[\"ServerName\",\"ToolName\"],\"properties\":[\"ServerName\",\"ToolName\",\"Arguments\"]}" },
    { "list_resources", "web_mcp_plugins", "List available resources from an MCP server",
      "{\"required\":[\"ServerName\"],\"properties\":[\"ServerName\"]}" },
    { "read_resource", "web_mcp_plugins", "Retrieve a resource from an MCP server by URI",
      "{\"required\":[\"ServerName\",\"Uri\"],\"properties\":[\"ServerName\",\"Uri\"]}" },
    { "search_marketplace", "web_mcp_plugins", "Search the Antigravity plugin marketplace",
      "{\"required\":[\"Query\"],\"properties\":[\"Query\",\"Category\",\"Limit\"]}" },
    { "list_plugin_accounts", "web_mcp_plugins", "List connected accounts for installed plugins",
      "{\"required\":[],\"properties\":[]}" },
    /* UI / Progress (3) */
    { "ask_question", "ui_progress", "Prompt the user with a structured question or choice",
      "{\"required\":[\"Question\"],\"properties\":[\"Question\",\"Options\",\"AllowMultiple\"]}" },
    { "update_focus", "ui_progress", "Update the live focus summary shown to the user",
      "{\"required\":[\"focus\"],\"properties\":[\"focus\"]}" },
    { "update_steps", "ui_progress", "Update the structured task step checklist shown to the user",
      "{\"required\":[\"Steps\"],\"properties\":[\"Steps\"]}" }
};

const csg_agy_tool_spec_t *csg_adapter_agy_tools(size_t *out_count) {
    if (out_count) {
        *out_count = CSG_AGY_TOOL_COUNT;
    }
    return k_agy_24_tools;
}

const csg_agy_tool_spec_t *csg_adapter_find_agy_tool(const char *name) {
    if (!name || !name[0]) {
        return NULL;
    }
    for (size_t i = 0u; i < CSG_AGY_TOOL_COUNT; i++) {
        if (strcmp(k_agy_24_tools[i].name, name) == 0) {
            return &k_agy_24_tools[i];
        }
    }
    return NULL;
}
