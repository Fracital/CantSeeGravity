#define _POSIX_C_SOURCE 200809L

#include "core/csg_hook_plugins.h"

#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void init_ctx(csg_hook_ctx_t *ctx,
                     const char *method,
                     char *payload,
                     size_t payload_cap,
                     const char *initial_payload,
                     char *status,
                     size_t status_cap,
                     char *model,
                     size_t model_cap,
                     csg_hook_header_t *headers,
                     size_t header_cap)
{
	size_t plen = (initial_payload != NULL) ? strlen(initial_payload) : 0u;

	memset(ctx, 0, sizeof(*ctx));
	ctx->method = method;
	ctx->method_len = (method != NULL) ? strlen(method) : 0u;
	ctx->payload = payload;
	ctx->payload_cap = payload_cap;
	if (plen > 0u) {
		assert(plen < payload_cap);
		memcpy(payload, initial_payload, plen);
		payload[plen] = '\0';
		ctx->payload_len = plen;
	} else if (payload_cap > 0u) {
		payload[0] = '\0';
	}
	ctx->status_buf = status;
	ctx->status_cap = status_cap;
	if (status_cap > 0u) {
		status[0] = '\0';
	}
	ctx->model_buf = model;
	ctx->model_cap = model_cap;
	if (model_cap > 0u) {
		model[0] = '\0';
	}
	ctx->headers = headers;
	ctx->header_cap = header_cap;
}

static void test_rule_name_roundtrip(void)
{
	csg_hook_rule_kind_t k;
	int i;

	for (i = 0; i < (int)CSG_HOOK_RULE_KIND_COUNT; i++) {
		const char *name = csg_hook_rule_kind_name((csg_hook_rule_kind_t)i);
		assert(csg_hook_rule_kind_from_name(name, &k) == CSG_HOOK_PLUGIN_OK);
		assert((int)k == i);
	}
	assert(csg_hook_rule_kind_from_name("does_not_exist", &k) == CSG_HOOK_PLUGIN_ERR_RULE);
}

static void test_declarative_rules(void)
{
	csg_hook_bus_t bus;
	csg_hook_plugin_mgr_t mgr;
	uint32_t r_pre = 0u, r_suf = 0u, r_rep = 0u, r_stat = 0u;
	uint32_t r_mod = 0u, r_hset = 0u, r_hrm = 0u, r_blk = 0u;
	csg_hook_rule_spec_t spec;
	csg_hook_ctx_t ctx;
	char payload[512];
	char status[128];
	char model[128];
	csg_hook_header_t headers[8];
	const csg_hook_header_t *hdr;
	uint64_t hits = 0u;

	csg_hook_bus_init(&bus);
	assert(csg_hook_plugin_mgr_init(&mgr, &bus) == CSG_HOOK_PLUGIN_OK);

	memset(&spec, 0, sizeof(spec));
	spec.slot = CSG_HOOK_RPC_IN;
	spec.kind = CSG_HOOK_RULE_PROMPT_PREFIX;
	spec.priority = 10;
	spec.name = "prefix";
	spec.value = "[SYS] ";
	assert(csg_hook_rule_add(&mgr, &spec, &r_pre) == CSG_HOOK_PLUGIN_OK);

	memset(&spec, 0, sizeof(spec));
	spec.slot = CSG_HOOK_RPC_IN;
	spec.kind = CSG_HOOK_RULE_PROMPT_REPLACE;
	spec.priority = 20;
	spec.name = "replace";
	spec.key = "foo";
	spec.value = "foobar";
	assert(csg_hook_rule_add(&mgr, &spec, &r_rep) == CSG_HOOK_PLUGIN_OK);

	memset(&spec, 0, sizeof(spec));
	spec.slot = CSG_HOOK_RPC_IN;
	spec.kind = CSG_HOOK_RULE_PROMPT_SUFFIX;
	spec.priority = 30;
	spec.name = "suffix";
	spec.value = " [END]";
	assert(csg_hook_rule_add(&mgr, &spec, &r_suf) == CSG_HOOK_PLUGIN_OK);

	memset(&spec, 0, sizeof(spec));
	spec.slot = CSG_HOOK_RPC_IN;
	spec.kind = CSG_HOOK_RULE_STATUS_INJECT;
	spec.priority = 40;
	spec.name = "status";
	spec.value = "hooked-ok";
	assert(csg_hook_rule_add(&mgr, &spec, &r_stat) == CSG_HOOK_PLUGIN_OK);

	memset(&spec, 0, sizeof(spec));
	spec.slot = CSG_HOOK_RPC_IN;
	spec.kind = CSG_HOOK_RULE_MODEL_OVERRIDE;
	spec.priority = 50;
	spec.name = "model";
	spec.value = "gemini-custom-v1";
	assert(csg_hook_rule_add(&mgr, &spec, &r_mod) == CSG_HOOK_PLUGIN_OK);

	memset(&spec, 0, sizeof(spec));
	spec.slot = CSG_HOOK_WIRE_HEADERS;
	spec.kind = CSG_HOOK_RULE_HEADER_SET;
	spec.priority = 10;
	spec.name = "set-hdr";
	spec.key = "X-CSG-Rule";
	spec.value = "enabled";
	assert(csg_hook_rule_add(&mgr, &spec, &r_hset) == CSG_HOOK_PLUGIN_OK);

	memset(&spec, 0, sizeof(spec));
	spec.slot = CSG_HOOK_WIRE_HEADERS;
	spec.kind = CSG_HOOK_RULE_HEADER_REMOVE;
	spec.priority = 20;
	spec.name = "rm-hdr";
	spec.key = "X-Drop-Me";
	assert(csg_hook_rule_add(&mgr, &spec, &r_hrm) == CSG_HOOK_PLUGIN_OK);

	memset(&spec, 0, sizeof(spec));
	spec.slot = CSG_HOOK_RPC_IN;
	spec.kind = CSG_HOOK_RULE_BLOCK_SUBSTRING;
	spec.priority = 5;
	spec.name = "block";
	spec.key = "FORBIDDEN";
	spec.value = "blocked-by-rule";
	assert(csg_hook_rule_add(&mgr, &spec, &r_blk) == CSG_HOOK_PLUGIN_OK);

	assert(csg_hook_rule_count(&mgr) == 8u);

	init_ctx(&ctx, "chat.send", payload, sizeof(payload), "say foo and foo",
	         status, sizeof(status), model, sizeof(model), headers, 8u);
	assert(csg_hook_ctx_set_header(&ctx, "X-Drop-Me", 9u, "secret", 6u) == CSG_HOOK_OK);

	assert(csg_hook_dispatch(&bus, CSG_HOOK_RPC_IN, &ctx) == CSG_HOOK_PASS);
	assert(strcmp(payload, "[SYS] say foobar and foobar [END]") == 0);
	assert(strcmp(status, "hooked-ok") == 0);
	assert(strcmp(model, "gemini-custom-v1") == 0);

	assert(csg_hook_dispatch(&bus, CSG_HOOK_WIRE_HEADERS, &ctx) == CSG_HOOK_PASS);
	hdr = csg_hook_ctx_get_header(&ctx, "X-CSG-Rule", 10u);
	assert(hdr != NULL && strcmp(hdr->value, "enabled") == 0);
	assert(csg_hook_ctx_get_header(&ctx, "X-Drop-Me", 9u) == NULL);

	assert(csg_hook_rule_hits(&mgr, r_rep, &hits) == CSG_HOOK_PLUGIN_OK && hits == 1u);

	/* Test disable/re-enable of prefix rule. */
	assert(csg_hook_rule_set_enabled(&mgr, r_pre, 0u) == CSG_HOOK_PLUGIN_OK);
	init_ctx(&ctx, "chat.send", payload, sizeof(payload), "foo",
	         status, sizeof(status), model, sizeof(model), headers, 8u);
	assert(csg_hook_dispatch(&bus, CSG_HOOK_RPC_IN, &ctx) == CSG_HOOK_PASS);
	assert(strcmp(payload, "foobar [END]") == 0);

	/* Test block_substring halts dispatch and marks blocked. */
	init_ctx(&ctx, "chat.send", payload, sizeof(payload), "has FORBIDDEN token",
	         status, sizeof(status), model, sizeof(model), headers, 8u);
	assert(csg_hook_dispatch(&bus, CSG_HOOK_RPC_IN, &ctx) == CSG_HOOK_BLOCK);
	assert((ctx.flags & CSG_HOOK_MOD_BLOCKED) != 0u);
	assert(strcmp(status, "blocked-by-rule") == 0);
	assert(csg_hook_rule_hits(&mgr, r_blk, &hits) == CSG_HOOK_PLUGIN_OK && hits == 1u);

	assert(csg_hook_rule_remove(&mgr, r_suf) == CSG_HOOK_PLUGIN_OK);
	assert(csg_hook_rule_count(&mgr) == 7u);
	csg_hook_plugin_mgr_shutdown(&mgr);
	assert(csg_hook_slot_count(&bus, CSG_HOOK_RPC_IN) == 0u);
	assert(csg_hook_slot_count(&bus, CSG_HOOK_WIRE_HEADERS) == 0u);
}

static void test_hotload_plugin(const char *so_path)
{
	csg_hook_bus_t bus;
	csg_hook_plugin_mgr_t mgr;
	uint32_t pid = 0u;
	char name[64];
	uint32_t abi = 0u;
	uint32_t hcount = 0u;
	csg_hook_ctx_t ctx;
	char payload[512];
	char status[128];
	char model[128];
	csg_hook_header_t headers[8];
	const csg_hook_header_t *hdr;

	csg_hook_bus_init(&bus);
	assert(csg_hook_plugin_mgr_init(&mgr, &bus) == CSG_HOOK_PLUGIN_OK);

	assert(csg_hook_plugin_load(&mgr, so_path, &pid) == CSG_HOOK_PLUGIN_OK);
	assert(pid != CSG_HOOK_PLUGIN_ID_NONE);
	assert(csg_hook_plugin_count(&mgr) == 1u);

	/* Duplicate load of the same path must fail cleanly. */
	assert(csg_hook_plugin_load(&mgr, so_path, NULL) == CSG_HOOK_PLUGIN_ERR_ALREADY);

	assert(csg_hook_plugin_info(&mgr, pid, name, sizeof(name), &abi, &hcount) == CSG_HOOK_PLUGIN_OK);
	assert(abi == CSG_HOOK_PLUGIN_ABI_V1);
	assert(strcmp(name, "test-hook-mod") == 0);
	assert(hcount == 2u);
	assert(csg_hook_slot_count(&bus, CSG_HOOK_RPC_IN) == 1u);
	assert(csg_hook_slot_count(&bus, CSG_HOOK_WIRE_HEADERS) == 1u);

	init_ctx(&ctx, "chat.send", payload, sizeof(payload), "hello",
	         status, sizeof(status), model, sizeof(model), headers, 8u);
	assert(csg_hook_dispatch(&bus, CSG_HOOK_RPC_IN, &ctx) == CSG_HOOK_PASS);
	assert(strcmp(payload, "[PLUGIN] hello") == 0);
	assert(strcmp(model, "plugin-model-x") == 0);

	assert(csg_hook_dispatch(&bus, CSG_HOOK_WIRE_HEADERS, &ctx) == CSG_HOOK_PASS);
	hdr = csg_hook_ctx_get_header(&ctx, "X-Test-Plugin", 13u);
	assert(hdr != NULL && strcmp(hdr->value, "loaded") == 0);

	/* Unload must unregister every handler owned by the plugin. */
	assert(csg_hook_plugin_unload(&mgr, pid) == CSG_HOOK_PLUGIN_OK);
	assert(csg_hook_plugin_count(&mgr) == 0u);
	assert(csg_hook_slot_count(&bus, CSG_HOOK_RPC_IN) == 0u);
	assert(csg_hook_slot_count(&bus, CSG_HOOK_WIRE_HEADERS) == 0u);

	/* Subsequent dispatches must no longer mutate payload, model, or headers. */
	init_ctx(&ctx, "chat.send", payload, sizeof(payload), "after-unload",
	         status, sizeof(status), model, sizeof(model), headers, 8u);
	assert(csg_hook_dispatch(&bus, CSG_HOOK_RPC_IN, &ctx) == CSG_HOOK_PASS);
	assert(strcmp(payload, "after-unload") == 0);
	assert(model[0] == '\0');
	assert(csg_hook_dispatch(&bus, CSG_HOOK_WIRE_HEADERS, &ctx) == CSG_HOOK_PASS);
	assert(csg_hook_ctx_get_header(&ctx, "X-Test-Plugin", 13u) == NULL);

	/* Unloading again returns NOT_FOUND. */
	assert(csg_hook_plugin_unload(&mgr, pid) == CSG_HOOK_PLUGIN_ERR_NOT_FOUND);

	csg_hook_plugin_mgr_shutdown(&mgr);
}

int main(int argc, char **argv)
{
	test_rule_name_roundtrip();
	test_declarative_rules();
	if (argc > 1 && argv[1] != NULL && argv[1][0] != '\0') {
		test_hotload_plugin(argv[1]);
	}
	printf("test_hook_plugins: PASS\n");
	return 0;
}
