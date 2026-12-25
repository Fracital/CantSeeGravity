#include "orchestrator/csg_orch_adapter_bridge.h"

#include "adapter/csg_tool_adapter.h"
#include "providers/csg_harness.h"
#include "providers/csg_provider.h"

#include <string.h>

static void b_copy(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) return;
	if (!src) { dst[0] = '\0'; return; }
	size_t n = strlen(src);
	if (n >= cap) n = cap - 1u;
	if (n > 0u) memcpy(dst, src, n);
	dst[n] = '\0';
}

const char *csg_orch_provider_slug(uint8_t provider_id) {
	const csg_provider_spec_t *spec = csg_provider_get((csg_provider_id_t)provider_id);
	return (spec && spec->slug) ? spec->slug : "antigravity";
}

const char *csg_orch_native_tool_name(uint8_t provider_id, uint8_t generic_tool_id) {
	const csg_tool_binding_t *b = csg_adapter_get_binding(
		(csg_provider_id_t)provider_id,
		(csg_generic_tool_id_t)generic_tool_id
	);
	return (b && b->native_name) ? b->native_name : "run_command";
}

bool csg_orch_translate_tool_call(
	uint8_t provider_id,
	uint8_t generic_tool_id,
	const char *arg_key,
	const char *arg_val,
	csg_orch_native_tool_t *out
) {
	if (!out) return false;
	memset(out, 0, sizeof(*out));

	csg_param_kv_t kv;
	memset(&kv, 0, sizeof(kv));
	size_t kv_count = 0u;
	if (arg_key && arg_key[0] != '\0') {
		b_copy(kv.key, sizeof(kv.key), arg_key);
		b_copy(kv.value, sizeof(kv.value), arg_val ? arg_val : "");
		kv_count = 1u;
	}

	csg_tool_call_t native_call;
	memset(&native_call, 0, sizeof(native_call));
	int rc = csg_adapter_to_native_call(
		(csg_provider_id_t)provider_id,
		(csg_generic_tool_id_t)generic_tool_id,
		kv_count ? &kv : NULL,
		kv_count,
		&native_call
	);
	if (rc != 0) {
		b_copy(out->name, sizeof(out->name),
		       csg_orch_native_tool_name(provider_id, generic_tool_id));
		if (kv_count) {
			b_copy(out->first_param_key, sizeof(out->first_param_key), arg_key);
			b_copy(out->first_param_val, sizeof(out->first_param_val), arg_val ? arg_val : "");
			out->has_param = true;
		}
		return false;
	}

	b_copy(out->name, sizeof(out->name), native_call.name);
	if (native_call.param_count > 0u) {
		b_copy(out->first_param_key, sizeof(out->first_param_key), native_call.params[0].key);
		b_copy(out->first_param_val, sizeof(out->first_param_val), native_call.params[0].value);
		out->has_param = true;
	}
	return true;
}

bool csg_orch_harness_prepare(
	uint8_t provider_id,
	const char *conversation_id,
	const char *model_id,
	char out_uuid[37],
	char *out_ua,
	size_t out_ua_cap
) {
	if (!out_uuid || !out_ua || out_ua_cap == 0u) return false;
	csg_harness_deterministic_uuid(
		(conversation_id && conversation_id[0] != '\0') ? conversation_id : "cascade-default",
		out_uuid
	);
	csg_request_ctx_t rctx;
	memset(&rctx, 0, sizeof(rctx));
	rctx.conversation_id = conversation_id;
	rctx.model_id = model_id;
	rctx.is_stream = true;
	int n = csg_harness_format_user_agent((csg_provider_id_t)provider_id, &rctx, out_ua, out_ua_cap);
	return n > 0;
}

size_t csg_orch_agy_tool_count(void) {
	size_t count = 0u;
	(void)csg_adapter_agy_tools(&count);
	return count;
}

bool csg_orch_agy_tool_at(size_t index, csg_orch_agy_tool_info_t *out) {
	if (!out) return false;
	size_t count = 0u;
	const csg_agy_tool_spec_t *specs = csg_adapter_agy_tools(&count);
	if (!specs || index >= count) return false;
	out->name = specs[index].name;
	out->category = specs[index].category;
	out->description = specs[index].description;
	out->params_schema_json = specs[index].params_schema_json;
	return true;
}

bool csg_orch_agy_tool_exists(const char *name) {
	return csg_adapter_find_agy_tool(name) != NULL;
}
