#define _POSIX_C_SOURCE 200809L

#include "core/csg_hook_bus.h"

#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <time.h>

static csg_hook_bus_t g_bus;

static void init_ctx(csg_hook_ctx_t *ctx,
                     char *payload, size_t payload_cap,
                     char *status, size_t status_cap,
                     char *model, size_t model_cap,
                     csg_hook_header_t *headers, size_t header_cap)
{
	memset(ctx, 0, sizeof(*ctx));
	ctx->payload = payload;
	ctx->payload_cap = payload_cap;
	ctx->status_buf = status;
	ctx->status_cap = status_cap;
	ctx->model_buf = model;
	ctx->model_cap = model_cap;
	ctx->headers = headers;
	ctx->header_cap = header_cap;
}

static csg_hook_verdict_t rewrite_prefix_fn(csg_hook_ctx_t *ctx, void *user_data)
{
	const char *prefix = (const char *)user_data;
	char tmp[256];
	size_t plen = strlen(prefix);

	if (plen + ctx->payload_len >= sizeof(tmp)) {
		return CSG_HOOK_BLOCK;
	}
	memcpy(tmp, prefix, plen);
	memcpy(tmp + plen, ctx->payload, ctx->payload_len);
	tmp[plen + ctx->payload_len] = '\0';
	assert(csg_hook_ctx_set_payload(ctx, tmp, plen + ctx->payload_len) == CSG_HOOK_OK);
	return CSG_HOOK_PASS;
}

static csg_hook_verdict_t append_suffix_fn(csg_hook_ctx_t *ctx, void *user_data)
{
	const char *suffix = (const char *)user_data;
	assert(csg_hook_ctx_append_payload(ctx, suffix, strlen(suffix)) == CSG_HOOK_OK);
	return CSG_HOOK_PASS;
}

static csg_hook_verdict_t status_inject_fn(csg_hook_ctx_t *ctx, void *user_data)
{
	const char *status = (const char *)user_data;
	assert(csg_hook_ctx_set_status(ctx, status, strlen(status)) == CSG_HOOK_OK);
	return CSG_HOOK_PASS;
}

static csg_hook_verdict_t model_route_fn(csg_hook_ctx_t *ctx, void *user_data)
{
	const char *target = (const char *)user_data;
	if (ctx->thread_id == 42u) {
		assert(csg_hook_ctx_set_model(ctx, target, strlen(target)) == CSG_HOOK_OK);
		return CSG_HOOK_STOP;
	}
	return CSG_HOOK_PASS;
}

static csg_hook_verdict_t header_mutate_fn(csg_hook_ctx_t *ctx, void *user_data)
{
	(void)user_data;
	assert(csg_hook_ctx_set_header(ctx, "X-Custom-Hook", 13, "active", 6) == CSG_HOOK_OK);
	assert(csg_hook_ctx_set_header(ctx, "authorization", 13, "Bearer rotated", 14) == CSG_HOOK_OK);
	assert(csg_hook_ctx_remove_header(ctx, "X-Drop-Me", 9) == CSG_HOOK_OK);
	return CSG_HOOK_PASS;
}

static csg_hook_verdict_t block_fn(csg_hook_ctx_t *ctx, void *user_data)
{
	(void)ctx;
	(void)user_data;
	return CSG_HOOK_BLOCK;
}

static csg_hook_verdict_t never_called_fn(csg_hook_ctx_t *ctx, void *user_data)
{
	(void)ctx;
	(void)user_data;
	assert(0 && "handler should not run after STOP or BLOCK");
	return CSG_HOOK_PASS;
}

static csg_hook_verdict_t bench_noop_fn(csg_hook_ctx_t *ctx, void *user_data)
{
	uint64_t *acc = (uint64_t *)user_data;
	*acc += ctx->req_id;
	return CSG_HOOK_PASS;
}

static void test_alignment_and_slots(void)
{
	uintptr_t bus_addr = (uintptr_t)&g_bus;
	size_t i;

	assert((bus_addr % CSG_HOOK_CACHE_LINE) == 0u);
	assert(CSG_HOOK_SLOT_COUNT == 6);
	for (i = 0; i < CSG_HOOK_SLOT_COUNT; i++) {
		uintptr_t slot_addr = (uintptr_t)&g_bus.slots[i];
		assert((slot_addr % CSG_HOOK_CACHE_LINE) == 0u);
		assert(strcmp(csg_hook_slot_name((csg_hook_slot_t)i), "UNKNOWN") != 0);
	}
	assert(strcmp(csg_hook_slot_name((csg_hook_slot_t)99), "UNKNOWN") == 0);
}

static void test_priority_prompt_rewrite(void)
{
	char payload[256];
	char status[64];
	char model[64];
	csg_hook_header_t headers[4];
	csg_hook_ctx_t ctx;
	uint32_t id1 = 0, id2 = 0, id3 = 0;
	csg_hook_verdict_t v;

	csg_hook_bus_init(&g_bus);
	init_ctx(&ctx, payload, sizeof(payload), status, sizeof(status),
	         model, sizeof(model), headers, 4);
	assert(csg_hook_ctx_set_payload(&ctx, "hello", 5) == CSG_HOOK_OK);
	ctx.flags = 0;

	/* Register out of order to verify priority sorting + FIFO tie-break. */
	assert(csg_hook_register(&g_bus, CSG_HOOK_RPC_IN, 20, append_suffix_fn, " [end]", &id2) == CSG_HOOK_OK);
	assert(csg_hook_register(&g_bus, CSG_HOOK_RPC_IN, 10, rewrite_prefix_fn, "[sys] ", &id1) == CSG_HOOK_OK);
	assert(csg_hook_register(&g_bus, CSG_HOOK_RPC_IN, 20, append_suffix_fn, "!", &id3) == CSG_HOOK_OK);
	assert(csg_hook_slot_count(&g_bus, CSG_HOOK_RPC_IN) == 3u);

	v = csg_hook_dispatch(&g_bus, CSG_HOOK_RPC_IN, &ctx);
	assert(v == CSG_HOOK_PASS);
	assert(ctx.handlers_run == 3u);
	assert((ctx.flags & CSG_HOOK_MOD_PAYLOAD) != 0u);
	assert(strcmp(ctx.payload, "[sys] hello [end]!") == 0);

	/* Unregister middle handler and re-run. */
	assert(csg_hook_unregister(&g_bus, CSG_HOOK_RPC_IN, id2) == CSG_HOOK_OK);
	assert(csg_hook_unregister(&g_bus, CSG_HOOK_RPC_IN, id2) == CSG_HOOK_ERR_NOT_FOUND);
	assert(csg_hook_slot_count(&g_bus, CSG_HOOK_RPC_IN) == 2u);

	assert(csg_hook_ctx_set_payload(&ctx, "world", 5) == CSG_HOOK_OK);
	v = csg_hook_dispatch(&g_bus, CSG_HOOK_RPC_IN, &ctx);
	assert(v == CSG_HOOK_PASS);
	assert(strcmp(ctx.payload, "[sys] world!") == 0);
}

static void test_status_routing_headers_and_verdicts(void)
{
	char payload[128];
	char status[64];
	char model[64];
	csg_hook_header_t headers[4];
	csg_hook_ctx_t ctx;
	const csg_hook_header_t *h;
	uint32_t id_route = 0, id_never = 0, id_block = 0;
	uint64_t dispatches = 0, invocations = 0, blocks = 0;

	csg_hook_bus_init(&g_bus);
	init_ctx(&ctx, payload, sizeof(payload), status, sizeof(status),
	         model, sizeof(model), headers, 4);

	/* Thread status injection on RPC_OUT. */
	assert(csg_hook_register(&g_bus, CSG_HOOK_RPC_OUT, 0, status_inject_fn, "running", NULL) == CSG_HOOK_OK);
	assert(csg_hook_dispatch(&g_bus, CSG_HOOK_RPC_OUT, &ctx) == CSG_HOOK_PASS);
	assert((ctx.flags & CSG_HOOK_MOD_STATUS) != 0u);
	assert(strcmp(ctx.status_buf, "running") == 0);

	/* Custom model routing on RPC_IN with STOP short-circuit. */
	ctx.thread_id = 42u;
	assert(csg_hook_register(&g_bus, CSG_HOOK_RPC_IN, 5, model_route_fn, "custom-fast-v1", &id_route) == CSG_HOOK_OK);
	assert(csg_hook_register(&g_bus, CSG_HOOK_RPC_IN, 10, never_called_fn, NULL, &id_never) == CSG_HOOK_OK);
	assert(csg_hook_dispatch(&g_bus, CSG_HOOK_RPC_IN, &ctx) == CSG_HOOK_STOP);
	assert((ctx.flags & CSG_HOOK_MOD_MODEL) != 0u);
	assert(strcmp(ctx.model_buf, "custom-fast-v1") == 0);
	assert(ctx.handlers_run == 1u);

	/* Disable route handler and verify fallback handler runs. */
	assert(csg_hook_set_enabled(&g_bus, CSG_HOOK_RPC_IN, id_route, 0u) == CSG_HOOK_OK);
	assert(csg_hook_set_enabled(&g_bus, CSG_HOOK_RPC_IN, id_never, 0u) == CSG_HOOK_OK);
	assert(csg_hook_dispatch(&g_bus, CSG_HOOK_RPC_IN, &ctx) == CSG_HOOK_PASS);
	assert(ctx.handlers_run == 0u);

	/* Header mutation (case-insensitive replace, add, remove) on WIRE_HEADERS. */
	assert(csg_hook_ctx_set_header(&ctx, "Authorization", 13, "Bearer old", 10) == CSG_HOOK_OK);
	assert(csg_hook_ctx_set_header(&ctx, "X-Drop-Me", 9, "1", 1) == CSG_HOOK_OK);
	assert(csg_hook_register(&g_bus, CSG_HOOK_WIRE_HEADERS, 0, header_mutate_fn, NULL, NULL) == CSG_HOOK_OK);
	assert(csg_hook_dispatch(&g_bus, CSG_HOOK_WIRE_HEADERS, &ctx) == CSG_HOOK_PASS);
	h = csg_hook_ctx_get_header(&ctx, "x-custom-hook", 13);
	assert(h != NULL && strcmp(h->value, "active") == 0);
	h = csg_hook_ctx_get_header(&ctx, "AUTHORIZATION", 13);
	assert(h != NULL && strcmp(h->value, "Bearer rotated") == 0);
	assert(csg_hook_ctx_get_header(&ctx, "X-Drop-Me", 9) == NULL);

	/* BLOCK short-circuit and slot stats on TOOL_CALL, FRAME_CMD, AUTH_MINT. */
	assert(csg_hook_register(&g_bus, CSG_HOOK_TOOL_CALL, 1, block_fn, NULL, &id_block) == CSG_HOOK_OK);
	assert(csg_hook_register(&g_bus, CSG_HOOK_TOOL_CALL, 2, never_called_fn, NULL, NULL) == CSG_HOOK_OK);
	assert(csg_hook_dispatch(&g_bus, CSG_HOOK_TOOL_CALL, &ctx) == CSG_HOOK_BLOCK);
	assert((ctx.flags & CSG_HOOK_MOD_BLOCKED) != 0u);
	assert(csg_hook_slot_stats(&g_bus, CSG_HOOK_TOOL_CALL, &dispatches, &invocations, &blocks) == CSG_HOOK_OK);
	assert(dispatches == 1u && invocations == 1u && blocks == 1u);
	assert(id_block != CSG_HOOK_ID_NONE);

	assert(csg_hook_register(&g_bus, CSG_HOOK_FRAME_CMD, 0, status_inject_fn, "frame-ok", NULL) == CSG_HOOK_OK);
	assert(csg_hook_dispatch(&g_bus, CSG_HOOK_FRAME_CMD, &ctx) == CSG_HOOK_PASS);
	assert(strcmp(ctx.status_buf, "frame-ok") == 0);

	assert(csg_hook_register(&g_bus, CSG_HOOK_AUTH_MINT, 0, status_inject_fn, "mint-ok", NULL) == CSG_HOOK_OK);
	assert(csg_hook_dispatch(&g_bus, CSG_HOOK_AUTH_MINT, &ctx) == CSG_HOOK_PASS);
	assert(strcmp(ctx.status_buf, "mint-ok") == 0);
}

static void test_capacity_and_bounds(void)
{
	uint32_t ids[CSG_HOOK_MAX_HANDLERS_PER_SLOT];
	uint32_t i;
	uint64_t acc = 0;

	csg_hook_bus_init(&g_bus);
	for (i = 0; i < CSG_HOOK_MAX_HANDLERS_PER_SLOT; i++) {
		assert(csg_hook_register(&g_bus, CSG_HOOK_RPC_IN, (int32_t)i,
		                         bench_noop_fn, &acc, &ids[i]) == CSG_HOOK_OK);
	}
	assert(csg_hook_register(&g_bus, CSG_HOOK_RPC_IN, 99, bench_noop_fn, &acc, NULL) == CSG_HOOK_ERR_FULL);
	assert(csg_hook_register(&g_bus, (csg_hook_slot_t)6, 0, bench_noop_fn, &acc, NULL) == CSG_HOOK_ERR_SLOT);
	assert(csg_hook_register(NULL, CSG_HOOK_RPC_IN, 0, bench_noop_fn, &acc, NULL) == CSG_HOOK_ERR_ARG);
}

static void bench_dispatch_ns(void)
{
	enum { ITERS = 2000000 };
	struct timespec t0, t1;
	csg_hook_ctx_t ctx;
	uint64_t acc = 0;
	uint64_t elapsed_ns;
	double ns_per_hook;
	int i;

	csg_hook_bus_init(&g_bus);
	memset(&ctx, 0, sizeof(ctx));
	ctx.req_id = 1u;

	assert(csg_hook_register(&g_bus, CSG_HOOK_RPC_IN, 0, bench_noop_fn, &acc, NULL) == CSG_HOOK_OK);

	/* Warm up instruction and data cache lines before timing. */
	for (i = 0; i < 10000; i++) {
		(void)csg_hook_dispatch(&g_bus, CSG_HOOK_RPC_IN, &ctx);
	}

	assert(clock_gettime(CLOCK_MONOTONIC_RAW, &t0) == 0);
	for (i = 0; i < ITERS; i++) {
		(void)csg_hook_dispatch(&g_bus, CSG_HOOK_RPC_IN, &ctx);
	}
	assert(clock_gettime(CLOCK_MONOTONIC_RAW, &t1) == 0);

	elapsed_ns = (uint64_t)(t1.tv_sec - t0.tv_sec) * 1000000000ULL +
	             (uint64_t)(t1.tv_nsec - t0.tv_nsec);
	ns_per_hook = (double)elapsed_ns / (double)ITERS;

	printf("bench: %d dispatches in %llu ns (%.2f ns/hook, acc=%llu)\n",
	       ITERS, (unsigned long long)elapsed_ns, ns_per_hook, (unsigned long long)acc);
	assert(acc == (uint64_t)(ITERS + 10000));
	assert(ns_per_hook < 100.0);
}

int main(void)
{
	test_alignment_and_slots();
	test_priority_prompt_rewrite();
	test_status_routing_headers_and_verdicts();
	test_capacity_and_bounds();
	bench_dispatch_ns();
	printf("test_hook_bus: ALL PASSED (sizeof(bus)=%zu, sizeof(slot)=%zu, align=%zu)\n",
	       sizeof(csg_hook_bus_t), sizeof(csg_hook_slot_bucket_t),
	       _Alignof(csg_hook_bus_t));
	return 0;
}
