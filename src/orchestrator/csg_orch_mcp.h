#ifndef CSG_ORCH_MCP_H
#define CSG_ORCH_MCP_H

/*
 * Native ISO C11 MCP (Model Context Protocol, JSON-RPC 2.0 over stdio) client
 * for driving live holyWisp MCP tools (/home/dev/.local/bin/holywisp-mcp)
 * from the CantSeeGravity orchestrator runtime.
 *
 * Pure ISO C11 + POSIX pipes/fork/execv (no shell, no heap allocations in the
 * hot path, no idle timers, no credentials in logs or argv).
 */

#include "orchestrator/csg_orchestrator.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_MCP_MAX_TOOLS        160u
#define CSG_MCP_TOOL_NAME_MAX    64u
#define CSG_MCP_SERVER_NAME_MAX  64u
#define CSG_MCP_MAX_SERVERS      16u
#define CSG_MCP_MAX_RESOURCES    64u
#define CSG_MCP_URI_MAX          256u
#define CSG_MCP_ARGS_MAX         65536u
#define CSG_MCP_REQ_BUF_MAX      66560u
#define CSG_MCP_RESULT_MAX       4096u
#define CSG_MCP_LINE_BUF_MAX     131072u

typedef struct csg_mcp_tool_info {
	char name[CSG_MCP_TOOL_NAME_MAX];
} csg_mcp_tool_info_t;

typedef struct csg_mcp_resource_info {
	char uri[CSG_MCP_URI_MAX];
	char name[CSG_MCP_TOOL_NAME_MAX];
	char mime_type[64];
} csg_mcp_resource_info_t;

typedef struct csg_mcp_client {
	int                  pid;
	int                  fd_to_child;
	int                  fd_from_child;
	uint32_t             next_id;
	bool                 connected;
	char                 server_name[CSG_MCP_SERVER_NAME_MAX];
	char                 server_version[32];
	csg_mcp_tool_info_t  tools[CSG_MCP_MAX_TOOLS];
	uint32_t             tool_count;
	uint32_t             calls_completed;
	uint32_t             calls_failed;
	/* Reusable buffers (zero per-call malloc) */
	char                 args_buf[CSG_MCP_ARGS_MAX];
	char                 req_buf[CSG_MCP_REQ_BUF_MAX];
	char                 line_buf[CSG_MCP_LINE_BUF_MAX];
} csg_mcp_client_t;

typedef struct csg_mcp_server_entry {
	bool              in_use;
	char              name[CSG_MCP_SERVER_NAME_MAX];
	csg_mcp_client_t *client;
} csg_mcp_server_entry_t;

typedef struct csg_mcp_registry {
	csg_mcp_server_entry_t entries[CSG_MCP_MAX_SERVERS];
	uint32_t               count;
} csg_mcp_registry_t;

void csg_mcp_client_init(csg_mcp_client_t *m);

/*
 * Spawns mcp_bin (e.g. "/home/dev/.local/bin/holywisp-mcp") via fork/execv,
 * runs JSON-RPC "initialize" + "notifications/initialized", and populates
 * server_name / server_version.
 */
bool csg_mcp_client_connect(csg_mcp_client_t *m, const char *mcp_bin);

/* Calls "tools/list" and populates m->tools[0..m->tool_count-1]. */
bool csg_mcp_client_list_tools(csg_mcp_client_t *m);

/* Returns true if tool_name was advertised by "tools/list". */
bool csg_mcp_client_has_tool(const csg_mcp_client_t *m, const char *tool_name);

/*
 * Calls "tools/call" with tool_name and arguments_json (valid JSON object,
 * e.g. "{\"action\":\"latest\",\"repo\":\"cantseegravity\"}").
 * Writes the extracted text result into result_out and optional raw JSON-RPC
 * response line into raw_json_out.
 */
bool csg_mcp_client_call_tool(
	csg_mcp_client_t *m,
	const char *tool_name,
	const char *arguments_json,
	char *result_out,
	size_t result_cap,
	char *raw_json_out,
	size_t raw_json_cap
);

void csg_mcp_client_disconnect(csg_mcp_client_t *m);

/* Multi-server stdio registry (<= CSG_MCP_MAX_SERVERS named entries) */
void csg_mcp_registry_init(csg_mcp_registry_t *reg);
bool csg_mcp_registry_register(csg_mcp_registry_t *reg, const char *name, csg_mcp_client_t *client);
bool csg_mcp_registry_unregister(csg_mcp_registry_t *reg, const char *name);
csg_mcp_client_t *csg_mcp_registry_find(const csg_mcp_registry_t *reg, const char *name);
uint32_t csg_mcp_registry_count(const csg_mcp_registry_t *reg);

/* JSON-RPC 2.0 resources/list and resources/read formatting, parsing, and stdio helpers */
size_t csg_mcp_format_resources_list_req(uint32_t id, char *out, size_t cap);
uint32_t csg_mcp_parse_resources_list_resp(
	const char *json,
	csg_mcp_resource_info_t *out,
	uint32_t max_out
);
size_t csg_mcp_format_resources_read_req(uint32_t id, const char *uri, char *out, size_t cap);
bool csg_mcp_parse_resources_read_resp(
	const char *json,
	char *text_out,
	size_t text_cap,
	char *mime_out,
	size_t mime_cap
);
bool csg_mcp_client_list_resources(
	csg_mcp_client_t *m,
	csg_mcp_resource_info_t *out,
	uint32_t max_out,
	uint32_t *count_out
);
bool csg_mcp_client_read_resource(
	csg_mcp_client_t *m,
	const char *uri,
	char *text_out,
	size_t text_cap,
	char *mime_out,
	size_t mime_cap
);

/*
 * Orchestrator tool executor callback adapter: wire directly into
 * csg_orch_server_init(..., csg_orch_mcp_tool_exec, &mcp_client).
 * Expects native_call->first_param_key = tool name (or "tool") and
 * native_call->first_param_val = arguments JSON (or "tool_name|args_json").
 */
bool csg_orch_mcp_tool_exec(
	uint8_t provider_id,
	const csg_orch_native_tool_t *native_call,
	char *result_out,
	size_t result_cap,
	void *user_data
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_ORCH_MCP_H */
