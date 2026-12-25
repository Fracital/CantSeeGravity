#ifndef CSG_TOOL_ADAPTER_H
#define CSG_TOOL_ADAPTER_H

#include "import/csg_import.h"
#include "providers/csg_provider.h"

#include <stdbool.h>
#include <stddef.h>

#define CSG_MAX_TOOL_PARAMS 12
#define CSG_MAX_PARAM_KEY 48
#define CSG_MAX_PARAM_VAL 256

typedef enum csg_generic_tool_id {
    CSG_TOOL_READ_FILE = 0,
    CSG_TOOL_WRITE_FILE,
    CSG_TOOL_EDIT_FILE,
    CSG_TOOL_RUN_COMMAND,
    CSG_TOOL_GREP_SEARCH,
    CSG_TOOL_GLOB_FILES,
    CSG_TOOL_LIST_DIR,
    CSG_TOOL_WEB_SEARCH,
    CSG_TOOL_WEB_FETCH,
    CSG_TOOL_SPAWN_AGENT,
    CSG_TOOL_ASK_USER,
    CSG_TOOL_WRITE_TODOS,
    CSG_TOOL_ENTER_PLAN_MODE,
    CSG_TOOL_EXIT_PLAN_MODE,
    CSG_TOOL_MCP_LIST_RESOURCES,
    CSG_TOOL_MCP_READ_RESOURCE,
    CSG_TOOL_END_TURN,
    CSG_TOOL_COUNT
} csg_generic_tool_id_t;

typedef struct csg_param_kv {
    char key[CSG_MAX_PARAM_KEY];
    char value[CSG_MAX_PARAM_VAL];
    bool is_integer;
    bool is_boolean;
} csg_param_kv_t;

typedef struct csg_tool_call {
    char name[64];
    csg_param_kv_t params[CSG_MAX_TOOL_PARAMS];
    size_t param_count;
} csg_tool_call_t;

typedef struct csg_param_map {
    const char *generic_key;
    const char *native_key;
    const char *default_if_missing;
    bool coerce_integer;
    bool required_by_ide;
} csg_param_map_t;

typedef struct csg_tool_binding {
    csg_generic_tool_id_t generic_id;
    const char *generic_name;
    const char *native_name;
    bool supported;
    const csg_param_map_t *param_maps;
    size_t param_map_count;
    const char *ide_guidance_note;
} csg_tool_binding_t;

/* Looks up the 1:1 tool binding for a given provider and generic tool. */
const csg_tool_binding_t *csg_adapter_get_binding(
    csg_provider_id_t provider,
    csg_generic_tool_id_t generic_tool
);

/* Reverse lookup: maps a provider-native tool name back to canonical generic ID. */
bool csg_adapter_resolve_native_name(
    csg_provider_id_t provider,
    const char *native_name,
    csg_generic_tool_id_t *out_generic
);

/*
 * Lists all supported native tool names for a provider in exact 1:1 shape.
 * Returns the number of tools written into out_names (up to max_names).
 */
size_t csg_adapter_list_provider_tools(
    csg_provider_id_t provider,
    const char **out_names,
    size_t max_names
);

/*
 * Translates a canonical generic tool call into the provider's exact native
 * tool name, renamed parameter keys, coerced integer types, and IDE-specific
 * required extra parameters (such as WaitMsBeforeAsync + toolSummary for
 * Antigravity run_command, or expected_replacements for Gemini CLI replace).
 */
int csg_adapter_to_native_call(
    csg_provider_id_t provider,
    csg_generic_tool_id_t generic_tool,
    const csg_param_kv_t *generic_params,
    size_t generic_param_count,
    csg_tool_call_t *out_native
);

/*
 * Translates a provider-native tool call back into the canonical generic tool
 * ID and generic parameter names.
 */
int csg_adapter_from_native_call(
    csg_provider_id_t provider,
    const csg_tool_call_t *native_call,
    csg_generic_tool_id_t *out_generic_tool,
    csg_tool_call_t *out_generic_call
);

/*
 * First-class custom model entry folded from csg_import_run() (custom_models)
 * into the universal adapter table (zero heap allocations).
 */
typedef struct csg_custom_model_entry {
    char model_name[128];
    char display_name[128];
    char api_provider[64];
    csg_provider_id_t provider_id;
    csg_account_role_t account_role;
    uint32_t max_tokens;
    uint32_t max_output_tokens;
    bool supports_images;
    bool supports_tool_calls;
    bool supports_thinking;
} csg_custom_model_entry_t;

typedef struct csg_custom_model_registry {
    csg_custom_model_entry_t entries[CSG_IMPORT_MAX_MODELS];
    size_t count;
} csg_custom_model_registry_t;

void csg_adapter_custom_registry_init(csg_custom_model_registry_t *reg);

/* Resolves an imported api_provider / model_name to its first-class provider ID. */
csg_provider_id_t csg_adapter_classify_provider(
    const char *api_provider,
    const char *model_name
);

/* Registers imported custom models into the zero-alloc adapter table. */
size_t csg_adapter_register_imported_models(
    csg_custom_model_registry_t *reg,
    const csg_imported_model_t *models,
    size_t count
);

const csg_custom_model_entry_t *csg_adapter_find_custom_model(
    const csg_custom_model_registry_t *reg,
    const char *model_name
);

/* Translates a generic tool call using a registered custom model's provider binding. */
int csg_adapter_to_native_call_for_model(
    const csg_custom_model_registry_t *reg,
    const char *model_name,
    csg_generic_tool_id_t generic_tool,
    const csg_param_kv_t *generic_params,
    size_t generic_param_count,
    csg_tool_call_t *out_native
);

/* Complete 24-tool Antigravity native declaration table (1:1 names & schemas). */
#define CSG_AGY_TOOL_COUNT 24u

typedef struct csg_agy_tool_spec {
    const char *name;
    const char *category;
    const char *description;
    const char *params_schema_json;
} csg_agy_tool_spec_t;

const csg_agy_tool_spec_t *csg_adapter_agy_tools(size_t *out_count);
const csg_agy_tool_spec_t *csg_adapter_find_agy_tool(const char *name);

#endif
