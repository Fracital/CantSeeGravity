#include "uikit/kali/csg_uikit_kali.h"

#include <ctype.h>
#include <string.h>

/*
 * Static-const descriptor for the Kali / Security Tooling surface.
 * All 4 checklist rows (kali-security-0001..kali-security-0004) are DESIGN
 * additions (mods layer, not stock Antigravity UI).
 *
 * Every CSS token value is grounded verbatim in:
 *   - parity/css/custom_properties.json
 *   - parity/assets/fonts.json ("Google Sans", "Google Sans Code")
 *
 * Every provider and tool route is grounded verbatim in:
 *   - src/providers/csg_provider_table.c
 *   - src/adapter/csg_tool_adapter.c
 *   - src/providers/csg_harness.c
 */

static const csg_uikit_node_t k_kali_nodes[] = {
	{ CSG_KALI_NODE_ROOT, 0, "div", "kali-security-surface",
	  "kali-surface", NULL,
	  0.0f, 0.0f, 1829.0f, 815.0f, 0, 0 },

	{ CSG_KALI_NODE_HEADER, CSG_KALI_NODE_ROOT, "header", "kali-header",
	  "kali-header", NULL,
	  0.0f, 0.0f, 1829.0f, 62.0f, 0, 0 },

	{ CSG_KALI_NODE_TITLE, CSG_KALI_NODE_HEADER, "h1", "kali-title",
	  "kali-title", "Kali / Security Tooling Surface",
	  0.0f, 0.0f, 1829.0f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_DESIGN_BADGE, CSG_KALI_NODE_HEADER, "span", "kali-design-badge",
	  "kali-badge kali-badge-design", "DESIGN (Mods Layer)",
	  0.0f, 22.0f, 149.66f, 16.0f, 0, 0 },

	{ CSG_KALI_NODE_TRANSPORT_PILL, CSG_KALI_NODE_HEADER, "span", "kali-transport-pill",
	  "kali-pill font-mono", "CSG1: CSG_STATE_CONNECTED (local)",
	  441.09f, 44.0f, 277.25f, 16.0f, 0, 0 },

	/* kali-security-0002: Authorized target scope verification gate (DESIGN) */
	{ CSG_KALI_NODE_GATE_SECTION, CSG_KALI_NODE_ROOT, "section", "kali-scope-gate",
	  "kali-gate-section", NULL,
	  0.0f, 62.0f, 1829.0f, 123.0f, 0, 0 },

	{ CSG_KALI_NODE_GATE_TITLE, CSG_KALI_NODE_GATE_SECTION, "h2", "kali-scope-gate-title",
	  "kali-section-title", "Authorized Target Scope Verification Gate",
	  0.0f, 62.0f, 1829.0f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_GATE_TARGET_INPUT, CSG_KALI_NODE_GATE_SECTION, "input", "kali-target-input",
	  "kali-input font-mono", "10.10.24.15",
	  148.02f, 125.0f, 177.0f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_GATE_SCOPE_INPUT, CSG_KALI_NODE_GATE_SECTION, "input", "kali-scope-input",
	  "kali-input font-mono", "10.10.24.0/24, *.lab.internal",
	  689.06f, 125.0f, 177.0f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_GATE_AUTH_REF, CSG_KALI_NODE_GATE_SECTION, "input", "kali-auth-ref-input",
	  "kali-input font-mono", "ENG-2026-LAB-01",
	  1043.69f, 125.0f, 177.0f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_GATE_STATE_BADGE, CSG_KALI_NODE_GATE_SECTION, "span", "kali-gate-state-badge",
	  "kali-gate-badge kali-gate-unverified font-mono", "UNVERIFIED",
	  0.0f, 106.0f, 84.02f, 16.0f, 0, 0 },

	{ CSG_KALI_NODE_GATE_VERIFY_BTN, CSG_KALI_NODE_GATE_SECTION, "button", "kali-verify-scope-btn",
	  "kali-btn kali-btn-primary", "Verify Scope",
	  0.0f, 145.0f, 86.83f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_GATE_RESET_BTN, CSG_KALI_NODE_GATE_SECTION, "button", "kali-reset-scope-btn",
	  "kali-btn kali-btn-secondary", "Reset",
	  91.28f, 145.0f, 39.11f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_GATE_DETAIL, CSG_KALI_NODE_GATE_SECTION, "p", "kali-gate-detail",
	  "kali-gate-detail font-mono",
	  "Fail-closed gate: scan execution stays locked until target matches the authorized scope and carries a non-empty authorization reference.",
	  0.0f, 165.0f, 1829.0f, 20.0f, 0, 0 },

	/* Two-column workspace */
	{ CSG_KALI_NODE_WORKSPACE_GRID, CSG_KALI_NODE_ROOT, "main", "kali-workspace-grid",
	  "kali-workspace-grid", NULL,
	  0.0f, 185.0f, 1829.0f, 630.0f, 0, 0 },

	{ CSG_KALI_NODE_LEFT_COL, CSG_KALI_NODE_WORKSPACE_GRID, "div", "kali-left-col",
	  "kali-col", NULL,
	  0.0f, 185.0f, 1829.0f, 306.0f, 0, 0 },

	/* kali-security-0001: Security audit command routing (DESIGN) */
	{ CSG_KALI_NODE_ROUTING_CARD, CSG_KALI_NODE_LEFT_COL, "section", "kali-routing-card",
	  "kali-card", NULL,
	  0.0f, 185.0f, 1829.0f, 124.0f, 0, 0 },

	{ CSG_KALI_NODE_ROUTING_TITLE, CSG_KALI_NODE_ROUTING_CARD, "h2", "kali-routing-title",
	  "kali-section-title", "Security Audit Command Routing",
	  0.0f, 185.0f, 1829.0f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_PROVIDER_SELECT, CSG_KALI_NODE_ROUTING_CARD, "select", "kali-provider-select",
	  "kali-select font-mono", "antigravity",
	  468.23f, 249.0f, 20.0f, 18.0f, 0, 0 },

	{ CSG_KALI_NODE_TOOL_SELECT, CSG_KALI_NODE_ROUTING_CARD, "select", "kali-tool-select",
	  "kali-select font-mono", "run_command",
	  1019.23f, 249.0f, 20.0f, 18.0f, 0, 0 },

	{ CSG_KALI_NODE_COMMAND_INPUT, CSG_KALI_NODE_ROUTING_CARD, "input", "kali-command-input",
	  "kali-input font-mono", "nmap -sV --top-ports 100 10.10.24.15",
	  1292.11f, 248.0f, 177.0f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_NATIVE_TOOL_PILL, CSG_KALI_NODE_ROUTING_CARD, "span", "kali-native-tool-pill",
	  "kali-pill font-mono", "native: run_command",
	  392.8f, 271.0f, 159.64f, 16.0f, 0, 0 },

	{ CSG_KALI_NODE_NATIVE_PREVIEW, CSG_KALI_NODE_ROUTING_CARD, "pre", "kali-native-preview",
	  "kali-code-preview font-mono", "provider=antigravity native=run_command",
	  0.0f, 289.0f, 1829.0f, 0.0f, 0, 0 },

	{ CSG_KALI_NODE_RUN_AUDIT_BTN, CSG_KALI_NODE_ROUTING_CARD, "button", "kali-run-audit-btn",
	  "kali-btn kali-btn-cta", "Run Routed Audit (Scope Locked)",
	  0.0f, 289.0f, 233.39f, 20.0f, 0, 0 },

	/* kali-security-0004: Isolated security scan execution sandbox (DESIGN) */
	{ CSG_KALI_NODE_SANDBOX_CARD, CSG_KALI_NODE_LEFT_COL, "section", "kali-sandbox-card",
	  "kali-card", NULL,
	  0.0f, 309.0f, 1829.0f, 182.0f, 0, 0 },

	{ CSG_KALI_NODE_SANDBOX_TITLE, CSG_KALI_NODE_SANDBOX_CARD, "h2", "kali-sandbox-title",
	  "kali-section-title", "Isolated Scan Execution Sandbox",
	  0.0f, 309.0f, 1829.0f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_HARNESS_META, CSG_KALI_NODE_SANDBOX_CARD, "div", "kali-harness-meta",
	  "kali-kv-grid font-mono", "csg_harness_env_t: Linux/x64 agy=2.42.0 claude=2.1.333 gemini=0.74.1",
	  0.0f, 371.0f, 1829.0f, 80.0f, 0, 0 },

	{ CSG_KALI_NODE_SANDBOX_POLICY, CSG_KALI_NODE_SANDBOX_CARD, "div", "kali-sandbox-policy",
	  "kali-policy-list", NULL,
	  0.0f, 451.0f, 1829.0f, 40.0f, 0, 0 },

	{ CSG_KALI_NODE_OPT_RO, CSG_KALI_NODE_SANDBOX_POLICY, "input", "kali-opt-ro",
	  NULL, NULL,
	  0.0f, 453.0f, 13.0f, 13.0f, 0, 0 },

	{ CSG_KALI_NODE_OPT_EGRESS, CSG_KALI_NODE_SANDBOX_POLICY, "input", "kali-opt-egress",
	  NULL, NULL,
	  290.64f, 453.0f, 13.0f, 13.0f, 0, 0 },

	{ CSG_KALI_NODE_OPT_UUID, CSG_KALI_NODE_SANDBOX_POLICY, "input", "kali-opt-uuid",
	  NULL, NULL,
	  682.61f, 453.0f, 13.0f, 13.0f, 0, 0 },

	/* kali-security-0003: Security tool output panel and diff viewer (DESIGN) */
	{ CSG_KALI_NODE_RIGHT_COL, CSG_KALI_NODE_WORKSPACE_GRID, "div", "kali-right-col",
	  "kali-col", NULL,
	  0.0f, 491.0f, 1829.0f, 324.0f, 0, 0 },

	{ CSG_KALI_NODE_OUTPUT_CARD, CSG_KALI_NODE_RIGHT_COL, "section", "kali-output-card",
	  "kali-card kali-card-grow", NULL,
	  0.0f, 491.0f, 1829.0f, 102.0f, 0, 0 },

	{ CSG_KALI_NODE_OUTPUT_HEADER, CSG_KALI_NODE_OUTPUT_CARD, "div", "kali-output-header",
	  "kali-section-head", "Security Tool Output Panel",
	  0.0f, 491.0f, 1829.0f, 62.0f, 0, 0 },

	{ CSG_KALI_NODE_EXIT_BADGE, CSG_KALI_NODE_OUTPUT_HEADER, "span", "kali-exit-badge",
	  "kali-pill font-mono", "idle",
	  0.0f, 535.0f, 33.61f, 16.0f, 0, 0 },

	{ CSG_KALI_NODE_COPY_OUTPUT_BTN, CSG_KALI_NODE_OUTPUT_HEADER, "button", "kali-copy-output-btn",
	  "kali-btn kali-btn-secondary kali-btn-sm", "Copy",
	  38.06f, 532.0f, 35.52f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_CLEAR_OUTPUT_BTN, CSG_KALI_NODE_OUTPUT_HEADER, "button", "kali-clear-output-btn",
	  "kali-btn kali-btn-secondary kali-btn-sm", "Clear",
	  78.03f, 532.0f, 36.63f, 20.0f, 0, 0 },

	{ CSG_KALI_NODE_OUTPUT_PRE, CSG_KALI_NODE_OUTPUT_CARD, "pre", "kali-output-pre",
	  "kali-output-pre font-mono", "Gate state: UNVERIFIED.",
	  0.0f, 553.0f, 1829.0f, 40.0f, 0, 0 },

	{ CSG_KALI_NODE_DIFF_CARD, CSG_KALI_NODE_RIGHT_COL, "section", "kali-diff-card",
	  "kali-card", NULL,
	  0.0f, 593.0f, 1829.0f, 222.0f, 0, 0 },

	{ CSG_KALI_NODE_DIFF_FILE_PILL, CSG_KALI_NODE_DIFF_CARD, "span", "kali-diff-file-pill",
	  "kali-pill font-mono", "/etc/ssh/sshd_config",
	  0.0f, 637.0f, 168.03f, 16.0f, 0, 0 },

	{ CSG_KALI_NODE_DIFF_BODY, CSG_KALI_NODE_DIFF_CARD, "div", "kali-diff-body",
	  "kali-diff-body font-mono", "--- a/etc/ssh/sshd_config\n+++ b/etc/ssh/sshd_config\n-PermitRootLogin yes\n+PermitRootLogin no",
	  0.0f, 655.0f, 1829.0f, 160.0f, 0, 0 },

	/* Aux pane host anchors in web/ui/kali/kali.js */
	{ 42, CSG_KALI_NODE_ROOT, "div", "aux-pane-split",
	  NULL, NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, 0, 0 },

	{ 43, 42, "button", "toggle-aux-sidebar",
	  NULL, NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_KALI_EV_VERIFY_SCOPE, CSG_KALI_EVMASK_CLICK },

	{ 44, 42, "button", "titlebar-extension-shortcut",
	  NULL, NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_KALI_EV_RESET_SCOPE, CSG_KALI_EVMASK_CLICK },

	{ 45, 42, "div", "side-panel-tab-strip-scroller",
	  NULL, NULL,
	  0.0f, 0.0f, 0.0f, 0.0f, CSG_KALI_EV_RUN_AUDIT, CSG_KALI_EVMASK_CLICK }
};

/*
 * Verbatim CSS tokens grounded in parity/css/custom_properties.json and
 * web/ui/kali/kali.css.
 */
static const csg_uikit_token_t k_kali_tokens[] = {
	{ "--background",           "#101010" },
	{ "--foreground",           "#cccccc" },
	{ "--primary",              "#007acc" },
	{ "--primary-foreground",   "#FFFFFF" },
	{ "--cta",                  "#007acc" },
	{ "--cta-foreground",       "#ffffff" },
	{ "--error",                "#de5555" },
	{ "--warning",              "#e8975f" },
	{ "--success",              "#7aae66" },
	{ "--link",                 "#6a9fcb" },
	{ "--muted",                "#151515" },
	{ "--muted-foreground",     "#6e6e6e" },
	{ "--placeholder",          "#484848" },
	{ "--secondary",            "#272727" },
	{ "--secondary-foreground", "#9d9d9d" },
	{ "--border",               "#191919" },
	{ "--card",                 "#191919" },
	{ "--card-border",          "#222222" },
	{ "--sidebar",              "#151515" },
	{ "--shell",                "#101010" },
	{ "--ease-expo-out",        "cubic-bezier(0.16, 1, 0.3, 1)" },
	{ "--font-sans",            "system-ui, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif" },
	{ "--font-mono",            "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace" }
};

static const csg_uikit_event_binding_t k_kali_events[] = {
	{ CSG_KALI_EV_VERIFY_SCOPE,    "click",   "aux.toggleSidebar" },
	{ CSG_KALI_EV_RESET_SCOPE,     "click",   "aux.extensionShortcut" },
	{ CSG_KALI_EV_RUN_AUDIT,       "click",   "aux.selectTab" }
};

static const csg_uikit_surface_t k_kali_surface = {
	.name        = "kali",
	.nodes       = k_kali_nodes,
	.node_count  = sizeof(k_kali_nodes) / sizeof(k_kali_nodes[0]),
	.tokens      = k_kali_tokens,
	.token_count = sizeof(k_kali_tokens) / sizeof(k_kali_tokens[0]),
	.events      = k_kali_events,
	.event_count = sizeof(k_kali_events) / sizeof(k_kali_events[0])
};

/*
 * Real provider & native command routing table grounded directly in
 * src/adapter/csg_tool_adapter.c and src/providers/csg_provider_table.c.
 */
static const csg_kali_tool_route_t k_kali_routes[] = {
	{ CSG_KALI_PROV_ANTIGRAVITY, "antigravity", "Google Antigravity",
	  CSG_KALI_TOOL_RUN_COMMAND, "run_command", "run_command",
	  "CommandLine, WaitMsBeforeAsync=5000, toolSummary",
	  "src/adapter/csg_tool_adapter.c (k_agy_run_params)" },
	{ CSG_KALI_PROV_ANTIGRAVITY, "antigravity", "Google Antigravity",
	  CSG_KALI_TOOL_READ_FILE, "read_file", "read_file",
	  "Path, StartLine, EndLine",
	  "src/adapter/csg_tool_adapter.c (k_agy_read_params)" },
	{ CSG_KALI_PROV_ANTIGRAVITY, "antigravity", "Google Antigravity",
	  CSG_KALI_TOOL_EDIT_FILE, "edit_file", "edit_file",
	  "Path, Target, Replacement",
	  "src/adapter/csg_tool_adapter.c (k_agy_edit_params)" },

	{ CSG_KALI_PROV_GEMINI_CLI, "gemini-cli", "Gemini CLI",
	  CSG_KALI_TOOL_RUN_COMMAND, "run_command", "run_shell_command",
	  "command, description, dir_path",
	  "src/adapter/csg_tool_adapter.c (k_gemini_shell_params)" },
	{ CSG_KALI_PROV_GEMINI_CLI, "gemini-cli", "Gemini CLI",
	  CSG_KALI_TOOL_EDIT_FILE, "edit_file", "replace",
	  "file_path, old_string, new_string, expected_replacements=1",
	  "src/adapter/csg_tool_adapter.c (k_gemini_replace_params)" },

	{ CSG_KALI_PROV_AI_STUDIO, "ai-studio", "Google AI Studio",
	  CSG_KALI_TOOL_RUN_COMMAND, "run_command", "run_command",
	  "CommandLine, WaitMsBeforeAsync=5000, toolSummary",
	  "src/adapter/csg_tool_adapter.c (CSG_PROVIDER_AI_STUDIO)" },

	{ CSG_KALI_PROV_CLAUDE_CODE, "claude-code", "Claude Code",
	  CSG_KALI_TOOL_RUN_COMMAND, "run_command", "Bash",
	  "command, timeout, description",
	  "src/adapter/csg_tool_adapter.c (k_claude_bash_params)" },
	{ CSG_KALI_PROV_CLAUDE_CODE, "claude-code", "Claude Code",
	  CSG_KALI_TOOL_READ_FILE, "read_file", "Read",
	  "file_path, offset, limit",
	  "src/adapter/csg_tool_adapter.c (k_claude_read_params)" },
	{ CSG_KALI_PROV_CLAUDE_CODE, "claude-code", "Claude Code",
	  CSG_KALI_TOOL_EDIT_FILE, "edit_file", "Edit",
	  "file_path, old_string, new_string, replace_all=false",
	  "src/adapter/csg_tool_adapter.c (k_claude_edit_params)" },
	{ CSG_KALI_PROV_CLAUDE_CODE, "claude-code", "Claude Code",
	  CSG_KALI_TOOL_GREP_SEARCH, "grep_search", "Grep",
	  "pattern, path, glob",
	  "src/adapter/csg_tool_adapter.c (k_claude_grep_params)" },

	{ CSG_KALI_PROV_MINIMAX_CODE, "minimax-code", "MiniMax Agent",
	  CSG_KALI_TOOL_RUN_COMMAND, "run_command", "run_command",
	  "CommandLine, WaitMsBeforeAsync=5000, toolSummary",
	  "src/adapter/csg_tool_adapter.c (CSG_PROVIDER_MINIMAX_CODE)" },

	{ CSG_KALI_PROV_OPENCODE, "opencode", "OpenCode",
	  CSG_KALI_TOOL_RUN_COMMAND, "run_command", "bash",
	  "command, timeout, description",
	  "src/adapter/csg_tool_adapter.c (k_opencode_bash_params)" },
	{ CSG_KALI_PROV_OPENCODE, "opencode", "OpenCode",
	  CSG_KALI_TOOL_EDIT_FILE, "edit_file", "edit",
	  "filePath, oldString, newString",
	  "src/adapter/csg_tool_adapter.c (k_opencode_edit_params)" },

	{ CSG_KALI_PROV_FREEBUFF, "freebuff", "Freebuff",
	  CSG_KALI_TOOL_RUN_COMMAND, "run_command", "run_terminal_command",
	  "command, timeout_seconds",
	  "src/adapter/csg_tool_adapter.c (k_freebuff_run_params)" },
	{ CSG_KALI_PROV_FREEBUFF, "freebuff", "Freebuff",
	  CSG_KALI_TOOL_EDIT_FILE, "edit_file", "str_replace",
	  "path, old, new",
	  "src/adapter/csg_tool_adapter.c (k_freebuff_edit_params)" }
};

/*
 * Default sandbox profile combining real src/providers/csg_harness.c defaults
 * with DESIGN isolation policy settings (kali-security-0004).
 */
static const csg_kali_sandbox_profile_t k_kali_sandbox_default = {
	.os_stainless             = "Linux",
	.os_node                  = "linux",
	.arch_node                = "x64",
	.arch_go                  = "amd64",
	.node_version             = "v22.14.0",
	.claude_version           = "2.1.333",
	.gemini_version           = "0.74.1",
	.agy_version              = "2.42.0",
	.readonly_workspace       = true,
	.egress_allowlist_only    = true,
	.deterministic_session_id = true,
	.timeout_ms               = 30000u,
	.memory_budget_mb         = 256u
};

const csg_uikit_surface_t *csg_uikit_kali_surface(void) {
	return &k_kali_surface;
}

const csg_uikit_node_t *csg_uikit_kali_find_node(uint16_t id) {
	for (size_t i = 0; i < k_kali_surface.node_count; i++) {
		if (k_kali_nodes[i].id == id) {
			return &k_kali_nodes[i];
		}
	}
	return NULL;
}

const char *csg_uikit_kali_find_token(const char *css_var) {
	if (!css_var) {
		return NULL;
	}
	for (size_t i = 0; i < k_kali_surface.token_count; i++) {
		if (strcmp(k_kali_tokens[i].css_var, css_var) == 0) {
			return k_kali_tokens[i].value;
		}
	}
	return NULL;
}

const csg_uikit_event_binding_t *csg_uikit_kali_find_event(uint16_t event_id) {
	for (size_t i = 0; i < k_kali_surface.event_count; i++) {
		if (k_kali_events[i].event_id == event_id) {
			return &k_kali_events[i];
		}
	}
	return NULL;
}

const csg_kali_tool_route_t *csg_uikit_kali_routes(size_t *out_count) {
	if (out_count) {
		*out_count = sizeof(k_kali_routes) / sizeof(k_kali_routes[0]);
	}
	return k_kali_routes;
}

const csg_kali_sandbox_profile_t *csg_uikit_kali_sandbox_defaults(void) {
	return &k_kali_sandbox_default;
}

/* --- Pure C11 zero-alloc scope verification helpers (kali-security-0002) --- */

static bool is_space_or_delim(char c) {
	return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == ',' || c == ';';
}

static size_t trim_span(const char *s, size_t *out_start) {
	size_t i = 0;
	while (s[i] && is_space_or_delim(s[i])) {
		i++;
	}
	size_t end = i;
	while (s[end] != '\0') {
		end++;
	}
	while (end > i && is_space_or_delim(s[end - 1u])) {
		end--;
	}
	*out_start = i;
	return end - i;
}

static bool ascii_ieq_n(const char *a, size_t alen, const char *b, size_t blen) {
	if (alen != blen) {
		return false;
	}
	for (size_t i = 0; i < alen; i++) {
		if (tolower((unsigned char)a[i]) != tolower((unsigned char)b[i])) {
			return false;
		}
	}
	return true;
}

static bool parse_ipv4(const char *s, size_t len, uint32_t *out_ip) {
	uint32_t parts[4] = { 0, 0, 0, 0 };
	size_t part_idx = 0;
	size_t digits = 0;
	uint32_t cur = 0;

	for (size_t i = 0; i < len; i++) {
		char c = s[i];
		if (c >= '0' && c <= '9') {
			cur = cur * 10u + (uint32_t)(c - '0');
			if (cur > 255u) {
				return false;
			}
			digits++;
		} else if (c == '.') {
			if (digits == 0 || part_idx >= 3u) {
				return false;
			}
			parts[part_idx++] = cur;
			cur = 0;
			digits = 0;
		} else {
			return false;
		}
	}
	if (digits == 0 || part_idx != 3u) {
		return false;
	}
	parts[3] = cur;
	*out_ip = (parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3];
	return true;
}

static bool match_cidr(const char *target, size_t tlen, const char *rule, size_t rlen) {
	size_t slash = rlen;
	for (size_t i = 0; i < rlen; i++) {
		if (rule[i] == '/') {
			slash = i;
			break;
		}
	}
	if (slash == rlen || slash == 0 || slash + 1u >= rlen) {
		return false;
	}

	uint32_t target_ip = 0;
	uint32_t net_ip = 0;
	if (!parse_ipv4(target, tlen, &target_ip) || !parse_ipv4(rule, slash, &net_ip)) {
		return false;
	}

	uint32_t prefix = 0;
	for (size_t i = slash + 1u; i < rlen; i++) {
		char c = rule[i];
		if (c < '0' || c > '9') {
			return false;
		}
		prefix = prefix * 10u + (uint32_t)(c - '0');
		if (prefix > 32u) {
			return false;
		}
	}
	/* Fail closed: reject /0 wildcard CIDR that matches all IPv4 targets */
	if (prefix == 0u) {
		return false;
	}

	uint32_t mask = 0xFFFFFFFFu << (32u - prefix);
	return (target_ip & mask) == (net_ip & mask);
}

static bool is_valid_host_span(const char *s, size_t len) {
	if (!s || len == 0u || len > 253u) {
		return false;
	}
	if (s[0] == '.' || s[0] == '-' || s[len - 1u] == '.' || s[len - 1u] == '-') {
		return false;
	}
	for (size_t i = 0u; i < len; i++) {
		char c = s[i];
		bool ok = (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
		          (c >= '0' && c <= '9') || c == '.' || c == '-';
		if (!ok) {
			return false;
		}
		if (c == '.' && i > 0u && s[i - 1u] == '.') {
			return false;
		}
	}
	return true;
}

static bool match_wildcard(const char *target, size_t tlen, const char *rule, size_t rlen) {
	if (rlen < 5u || rule[0] != '*' || rule[1] != '.') {
		return false;
	}
	const char *domain = rule + 2u;
	size_t dlen = rlen - 2u;
	if (!is_valid_host_span(domain, dlen)) {
		return false;
	}
	/* Require at least one dot in wildcard base domain (reject "*.com") */
	bool has_dot = false;
	for (size_t i = 0u; i < dlen; i++) {
		if (domain[i] == '.') {
			has_dot = true;
			break;
		}
	}
	if (!has_dot) {
		return false;
	}
	const char *suffix = rule + 1u; /* includes leading '.' */
	size_t slen = rlen - 1u;
	if (tlen <= slen) {
		return false;
	}
	return ascii_ieq_n(target + (tlen - slen), slen, suffix, slen);
}

static bool match_scope_rule(const char *target, size_t tlen, const char *rule, size_t rlen) {
	if (rlen == 0 || tlen == 0) {
		return false;
	}
	if (is_valid_host_span(rule, rlen) && ascii_ieq_n(target, tlen, rule, rlen)) {
		return true;
	}
	if (match_wildcard(target, tlen, rule, rlen)) {
		return true;
	}
	if (match_cidr(target, tlen, rule, rlen)) {
		return true;
	}
	return false;
}

csg_kali_gate_state_t csg_kali_verify_scope(
	const char *target,
	const char *authorized_scope,
	const char *auth_ref
) {
	if (!target || !authorized_scope || !auth_ref) {
		return CSG_KALI_GATE_INVALID_INPUT;
	}
	size_t t_start = 0, s_start = 0, a_start = 0;
	size_t t_len = trim_span(target, &t_start);
	size_t s_len = trim_span(authorized_scope, &s_start);
	size_t a_len = trim_span(auth_ref, &a_start);
	if (t_len == 0 || s_len == 0 || a_len == 0) {
		return CSG_KALI_GATE_INVALID_INPUT;
	}

	/* Strip optional http:// or https:// scheme, then extract strict authority */
	const char *t = target + t_start;
	if (t_len > 7u && ascii_ieq_n(t, 7u, "http://", 7u)) {
		t += 7u;
		t_len -= 7u;
	} else if (t_len > 8u && ascii_ieq_n(t, 8u, "https://", 8u)) {
		t += 8u;
		t_len -= 8u;
	}
	/* Stop authority at '/', '?', or '#' */
	for (size_t i = 0; i < t_len; i++) {
		if (t[i] == '/' || t[i] == '?' || t[i] == '#') {
			t_len = i;
			break;
		}
	}
	if (t_len == 0) {
		return CSG_KALI_GATE_INVALID_INPUT;
	}
	/* Reject userinfo '@' and parse optional numeric ':port' strictly */
	size_t colon_pos = t_len;
	for (size_t i = 0; i < t_len; i++) {
		if (t[i] == '@') {
			return CSG_KALI_GATE_INVALID_INPUT;
		}
		if (t[i] == ':') {
			if (colon_pos != t_len) {
				return CSG_KALI_GATE_INVALID_INPUT;
			}
			colon_pos = i;
		}
	}
	if (colon_pos < t_len) {
		size_t port_len = t_len - colon_pos - 1u;
		if (port_len == 0u || port_len > 5u) {
			return CSG_KALI_GATE_INVALID_INPUT;
		}
		for (size_t i = colon_pos + 1u; i < t_len; i++) {
			if (t[i] < '0' || t[i] > '9') {
				return CSG_KALI_GATE_INVALID_INPUT;
			}
		}
		t_len = colon_pos;
	}
	if (!is_valid_host_span(t, t_len)) {
		return CSG_KALI_GATE_INVALID_INPUT;
	}

	const char *p = authorized_scope + s_start;
	size_t pos = 0;
	while (pos < s_len) {
		while (pos < s_len && is_space_or_delim(p[pos])) {
			pos++;
		}
		size_t r_start = pos;
		while (pos < s_len && !is_space_or_delim(p[pos])) {
			pos++;
		}
		size_t r_len = pos - r_start;
		if (r_len > 0 && match_scope_rule(t, t_len, p + r_start, r_len)) {
			return CSG_KALI_GATE_VERIFIED_IN_SCOPE;
		}
	}
	return CSG_KALI_GATE_BLOCKED_OUT_OF_SCOPE;
}

const char *csg_kali_gate_state_name(csg_kali_gate_state_t state) {
	switch (state) {
		case CSG_KALI_GATE_UNVERIFIED:           return "UNVERIFIED";
		case CSG_KALI_GATE_VERIFIED_IN_SCOPE:    return "VERIFIED_IN_SCOPE";
		case CSG_KALI_GATE_BLOCKED_OUT_OF_SCOPE: return "BLOCKED_OUT_OF_SCOPE";
		case CSG_KALI_GATE_INVALID_INPUT:        return "INVALID_INPUT";
		default:                                 return "UNKNOWN";
	}
}

/* --- CSG1 wire codec helpers (zero heap allocation) --- */

size_t csg_kali_wire_encode(uint8_t *out, size_t cap, const csg_kali_wire_msg_t *msg) {
	if (!out || !msg || msg->data_len > CSG_KALI_WIRE_MAX_DATA) {
		return 0u;
	}
	size_t total = CSG_KALI_WIRE_HEADER_LEN + (size_t)msg->data_len;
	if (cap < total) {
		return 0u;
	}
	csg_put_u16(out + 0u, CSG_KALI_WIRE_MAGIC);
	out[2] = msg->op;
	out[3] = msg->gate;
	csg_put_u16(out + 4u, msg->scan_id);
	csg_put_u16(out + 6u, msg->data_len);
	if (msg->data_len > 0u) {
		memcpy(out + CSG_KALI_WIRE_HEADER_LEN, msg->data, msg->data_len);
	}
	return total;
}

bool csg_kali_wire_decode(const uint8_t *in, size_t len, csg_kali_wire_msg_t *out) {
	if (!in || !out || len < CSG_KALI_WIRE_HEADER_LEN) {
		return false;
	}
	uint16_t magic = csg_get_u16(in + 0u);
	if (magic != CSG_KALI_WIRE_MAGIC) {
		return false;
	}
	uint16_t dlen = csg_get_u16(in + 6u);
	if (dlen > CSG_KALI_WIRE_MAX_DATA || len < CSG_KALI_WIRE_HEADER_LEN + (size_t)dlen) {
		return false;
	}
	memset(out, 0, sizeof(*out));
	out->op       = in[2];
	out->gate     = in[3];
	out->scan_id  = csg_get_u16(in + 4u);
	out->data_len = dlen;
	if (dlen > 0u) {
		memcpy(out->data, in + CSG_KALI_WIRE_HEADER_LEN, dlen);
	}
	return true;
}

csg_err_t csg_kali_transport_send(csg_transport_t *t, const csg_kali_wire_msg_t *msg) {
	if (!t || !msg) {
		return CSG_ERR_INVALID;
	}
	uint8_t buf[CSG_KALI_WIRE_HEADER_LEN + CSG_KALI_WIRE_MAX_DATA];
	size_t n = csg_kali_wire_encode(buf, sizeof(buf), msg);
	if (n == 0u) {
		return CSG_ERR_TOO_LARGE;
	}
	return csg_transport_send(t, CSG_CHAN_RELIABLE_ORDERED, buf, n);
}

bool csg_kali_transport_recv(csg_transport_t *t, csg_kali_wire_msg_t *out) {
	if (!t || !out) {
		return false;
	}
	uint8_t buf[CSG_KALI_WIRE_HEADER_LEN + CSG_KALI_WIRE_MAX_DATA];
	csg_channel_t ch = CSG_CHAN_RELIABLE_ORDERED;
	int n = csg_transport_recv(t, buf, sizeof(buf), &ch);
	if (n < (int)CSG_KALI_WIRE_HEADER_LEN) {
		return false;
	}
	return csg_kali_wire_decode(buf, (size_t)n, out);
}
