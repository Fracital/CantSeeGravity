#ifndef CSG_HOOK_PLUGINS_H
#define CSG_HOOK_PLUGINS_H

#include "core/csg_hook_bus.h"

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_HOOK_PLUGIN_ABI_V1       1u
#define CSG_HOOK_MAX_PLUGINS         16u
#define CSG_HOOK_PLUGIN_MAX_HOOKS    32u
#define CSG_HOOK_PLUGIN_MAX_RULES    16u
#define CSG_HOOK_PLUGIN_NAME_CAP     64u
#define CSG_HOOK_PLUGIN_PATH_CAP     256u
#define CSG_HOOK_PLUGIN_VERSION_CAP  32u
#define CSG_HOOK_PLUGIN_INIT_SYMBOL  "csg_hook_plugin_init"

#define CSG_HOOK_MAX_RULES           64u
#define CSG_HOOK_RULE_NAME_CAP       64u
#define CSG_HOOK_RULE_METHOD_CAP     64u
#define CSG_HOOK_RULE_KEY_CAP        64u
#define CSG_HOOK_RULE_VAL_CAP        256u

#define CSG_HOOK_PLUGIN_ID_NONE      0u
#define CSG_HOOK_RULE_ID_NONE        0u

typedef enum csg_hook_plugin_status {
	CSG_HOOK_PLUGIN_OK            = 0,
	CSG_HOOK_PLUGIN_ERR_ARG       = -100,
	CSG_HOOK_PLUGIN_ERR_FULL      = -101,
	CSG_HOOK_PLUGIN_ERR_NOT_FOUND = -102,
	CSG_HOOK_PLUGIN_ERR_DLOPEN    = -103,
	CSG_HOOK_PLUGIN_ERR_SYMBOL    = -104,
	CSG_HOOK_PLUGIN_ERR_ABI       = -105,
	CSG_HOOK_PLUGIN_ERR_INIT      = -106,
	CSG_HOOK_PLUGIN_ERR_OVERFLOW  = -107,
	CSG_HOOK_PLUGIN_ERR_RULE      = -108,
	CSG_HOOK_PLUGIN_ERR_BUS       = -109,
	CSG_HOOK_PLUGIN_ERR_ALREADY   = -110
} csg_hook_plugin_status_t;

typedef enum csg_hook_rule_kind {
	CSG_HOOK_RULE_PROMPT_PREFIX   = 0,
	CSG_HOOK_RULE_PROMPT_SUFFIX   = 1,
	CSG_HOOK_RULE_PROMPT_REPLACE  = 2,
	CSG_HOOK_RULE_STATUS_INJECT   = 3,
	CSG_HOOK_RULE_MODEL_OVERRIDE  = 4,
	CSG_HOOK_RULE_HEADER_SET      = 5,
	CSG_HOOK_RULE_HEADER_REMOVE   = 6,
	CSG_HOOK_RULE_BLOCK_SUBSTRING = 7,
	CSG_HOOK_RULE_KIND_COUNT      = 8
} csg_hook_rule_kind_t;

typedef struct csg_hook_rule_spec {
	csg_hook_slot_t      slot;
	csg_hook_rule_kind_t kind;
	int32_t              priority;
	const char          *name;
	const char          *method;
	const char          *key;
	const char          *value;
	csg_hook_verdict_t   on_match_verdict;
} csg_hook_rule_spec_t;

typedef struct csg_hook_rule_entry {
	uint32_t             active;
	uint32_t             rule_id;
	uint32_t             bus_hook_id;
	uint32_t             owner_plugin_id;
	csg_hook_slot_t      slot;
	csg_hook_rule_kind_t kind;
	int32_t              priority;
	csg_hook_verdict_t   on_match_verdict;
	char                 name[CSG_HOOK_RULE_NAME_CAP];
	char                 method[CSG_HOOK_RULE_METHOD_CAP];
	size_t               method_len;
	char                 key[CSG_HOOK_RULE_KEY_CAP];
	size_t               key_len;
	char                 value[CSG_HOOK_RULE_VAL_CAP];
	size_t               value_len;
	uint64_t             hit_count;
} csg_hook_rule_entry_t;

typedef struct csg_hook_plugin_hook_ref {
	csg_hook_slot_t slot;
	uint32_t        id;
} csg_hook_plugin_hook_ref_t;

typedef void (*csg_hook_plugin_shutdown_fn)(void *plugin_state);

typedef struct csg_hook_plugin_desc {
	uint32_t                    abi_version;
	const char                 *name;
	const char                 *version;
	csg_hook_plugin_shutdown_fn shutdown;
	void                       *plugin_state;
} csg_hook_plugin_desc_t;

typedef struct csg_hook_plugin_api {
	uint32_t abi_version;
	void    *plugin_ctx;
	int (*register_hook)(void *plugin_ctx,
	                     csg_hook_slot_t slot,
	                     int32_t priority,
	                     csg_hook_fn fn,
	                     void *user_data,
	                     uint32_t *out_id);
	int (*unregister_hook)(void *plugin_ctx,
	                       csg_hook_slot_t slot,
	                       uint32_t id);
	int (*add_rule)(void *plugin_ctx,
	                const csg_hook_rule_spec_t *spec,
	                uint32_t *out_rule_id);
} csg_hook_plugin_api_t;

typedef int (*csg_hook_plugin_init_fn)(const csg_hook_plugin_api_t *api,
                                       csg_hook_plugin_desc_t *out_desc);

struct csg_hook_plugin_mgr;

typedef struct csg_hook_plugin_record {
	uint32_t                    active;
	uint32_t                    plugin_id;
	uint32_t                    abi_version;
	void                       *dl_handle;
	csg_hook_plugin_shutdown_fn shutdown;
	void                       *plugin_state;
	struct csg_hook_plugin_mgr *owner_mgr;
	char                        name[CSG_HOOK_PLUGIN_NAME_CAP];
	char                        version[CSG_HOOK_PLUGIN_VERSION_CAP];
	char                        path[CSG_HOOK_PLUGIN_PATH_CAP];
	csg_hook_plugin_hook_ref_t  hooks[CSG_HOOK_PLUGIN_MAX_HOOKS];
	uint32_t                    hook_count;
	uint32_t                    rule_ids[CSG_HOOK_PLUGIN_MAX_RULES];
	uint32_t                    rule_count;
} csg_hook_plugin_record_t;

typedef struct csg_hook_plugin_mgr {
	csg_hook_bus_t          *bus;
	csg_hook_plugin_record_t plugins[CSG_HOOK_MAX_PLUGINS];
	csg_hook_rule_entry_t    rules[CSG_HOOK_MAX_RULES];
	uint32_t                 next_plugin_id;
	uint32_t                 next_rule_id;
	uint32_t                 initialized;
	char                     last_error[256];
} csg_hook_plugin_mgr_t;

int csg_hook_plugin_mgr_init(csg_hook_plugin_mgr_t *mgr, csg_hook_bus_t *bus);
void csg_hook_plugin_mgr_shutdown(csg_hook_plugin_mgr_t *mgr);
const char *csg_hook_plugin_last_error(const csg_hook_plugin_mgr_t *mgr);

int csg_hook_plugin_load(csg_hook_plugin_mgr_t *mgr,
                         const char *so_path,
                         uint32_t *out_plugin_id);
int csg_hook_plugin_unload(csg_hook_plugin_mgr_t *mgr, uint32_t plugin_id);
int csg_hook_plugin_unload_all(csg_hook_plugin_mgr_t *mgr);
uint32_t csg_hook_plugin_count(const csg_hook_plugin_mgr_t *mgr);
int csg_hook_plugin_info(const csg_hook_plugin_mgr_t *mgr,
                         uint32_t plugin_id,
                         char *name_out,
                         size_t name_cap,
                         uint32_t *abi_out,
                         uint32_t *hook_count_out);

int csg_hook_rule_add(csg_hook_plugin_mgr_t *mgr,
                      const csg_hook_rule_spec_t *spec,
                      uint32_t *out_rule_id);
int csg_hook_rule_remove(csg_hook_plugin_mgr_t *mgr, uint32_t rule_id);
int csg_hook_rule_set_enabled(csg_hook_plugin_mgr_t *mgr,
                              uint32_t rule_id,
                              uint32_t enabled);
int csg_hook_rule_clear(csg_hook_plugin_mgr_t *mgr);
uint32_t csg_hook_rule_count(const csg_hook_plugin_mgr_t *mgr);
int csg_hook_rule_hits(const csg_hook_plugin_mgr_t *mgr,
                       uint32_t rule_id,
                       uint64_t *out_hits);

const char *csg_hook_rule_kind_name(csg_hook_rule_kind_t kind);
int csg_hook_rule_kind_from_name(const char *name,
                                 csg_hook_rule_kind_t *out_kind);

#ifdef __cplusplus
}
#endif

#endif /* CSG_HOOK_PLUGINS_H */
