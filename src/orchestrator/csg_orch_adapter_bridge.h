#ifndef CSG_ORCH_ADAPTER_BRIDGE_H
#define CSG_ORCH_ADAPTER_BRIDGE_H

/*
 * Thin translation-unit bridge between src/orchestrator/ (which includes
 * src/net/csg_proto.h) and @oauth's provider/tool adapter (src/providers/
 * csg_provider.h + src/adapter/csg_tool_adapter.h).
 *
 * Isolates the conflicting csg_header_t typedefs without modifying either
 * @web's or @oauth's headers. Zero heap allocations.
 */

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* Mirrors csg_provider_id_t in src/providers/csg_provider.h */
enum {
	CSG_ORCH_PROV_ANTIGRAVITY  = 0,
	CSG_ORCH_PROV_GEMINI_CLI   = 1,
	CSG_ORCH_PROV_AI_STUDIO    = 2,
	CSG_ORCH_PROV_CLAUDE_CODE  = 3,
	CSG_ORCH_PROV_MINIMAX_CODE = 4,
	CSG_ORCH_PROV_OPENCODE     = 5,
	CSG_ORCH_PROV_FREEBUFF     = 6
};

/* Mirrors csg_generic_tool_id_t in src/adapter/csg_tool_adapter.h */
enum {
	CSG_ORCH_GTOOL_READ_FILE          = 0,
	CSG_ORCH_GTOOL_WRITE_FILE         = 1,
	CSG_ORCH_GTOOL_EDIT_FILE          = 2,
	CSG_ORCH_GTOOL_RUN_COMMAND        = 3,
	CSG_ORCH_GTOOL_GREP_SEARCH        = 4,
	CSG_ORCH_GTOOL_GLOB_FILES         = 5,
	CSG_ORCH_GTOOL_LIST_DIR           = 6,
	CSG_ORCH_GTOOL_WEB_SEARCH         = 7,
	CSG_ORCH_GTOOL_WEB_FETCH          = 8,
	CSG_ORCH_GTOOL_SPAWN_AGENT        = 9,
	CSG_ORCH_GTOOL_ASK_USER           = 10,
	CSG_ORCH_GTOOL_WRITE_TODOS        = 11,
	CSG_ORCH_GTOOL_ENTER_PLAN_MODE    = 12,
	CSG_ORCH_GTOOL_EXIT_PLAN_MODE     = 13,
	CSG_ORCH_GTOOL_MCP_LIST_RESOURCES = 14,
	CSG_ORCH_GTOOL_MCP_READ_RESOURCE  = 15,
	CSG_ORCH_GTOOL_END_TURN           = 16
};

typedef struct csg_orch_native_tool {
	char name[64];
	char first_param_key[48];
	char first_param_val[256];
	bool has_param;
} csg_orch_native_tool_t;

const char *csg_orch_provider_slug(uint8_t provider_id);

const char *csg_orch_native_tool_name(uint8_t provider_id, uint8_t generic_tool_id);

bool csg_orch_translate_tool_call(
	uint8_t provider_id,
	uint8_t generic_tool_id,
	const char *arg_key,
	const char *arg_val,
	csg_orch_native_tool_t *out
);

/* Delegates to @oauth csg_harness (deterministic UUID + first-party User-Agent) */
bool csg_orch_harness_prepare(
	uint8_t provider_id,
	const char *conversation_id,
	const char *model_id,
	char out_uuid[37],
	char *out_ua,
	size_t out_ua_cap
);

typedef struct csg_orch_agy_tool_info {
	const char *name;
	const char *category;
	const char *description;
	const char *params_schema_json;
} csg_orch_agy_tool_info_t;

size_t csg_orch_agy_tool_count(void);
bool csg_orch_agy_tool_at(size_t index, csg_orch_agy_tool_info_t *out);
bool csg_orch_agy_tool_exists(const char *name);

#ifdef __cplusplus
}
#endif

#endif /* CSG_ORCH_ADAPTER_BRIDGE_H */
