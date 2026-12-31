#include "core/csg_hook_bus.h"

#include <string.h>

static int slot_valid(csg_hook_slot_t slot)
{
	return (unsigned int)slot < (unsigned int)CSG_HOOK_SLOT_COUNT;
}

static unsigned char ascii_lower(unsigned char c)
{
	if (c >= 'A' && c <= 'Z') {
		return (unsigned char)(c + ('a' - 'A'));
	}
	return c;
}

static int ascii_ieq(const char *a, size_t a_len, const char *b, size_t b_len)
{
	size_t i;

	if (a_len != b_len) {
		return 0;
	}
	for (i = 0; i < a_len; i++) {
		if (ascii_lower((unsigned char)a[i]) != ascii_lower((unsigned char)b[i])) {
			return 0;
		}
	}
	return 1;
}

static int write_buf(char *dst,
                     size_t dst_cap,
                     size_t *dst_len,
                     const char *src,
                     size_t src_len)
{
	if (dst == NULL || dst_len == NULL || (src == NULL && src_len > 0)) {
		return CSG_HOOK_ERR_ARG;
	}
	/* Reserve 1 byte for a trailing NUL so callers can safely log or compare. */
	if (dst_cap == 0 || src_len >= dst_cap) {
		return CSG_HOOK_ERR_OVERFLOW;
	}
	if (src_len > 0) {
		memmove(dst, src, src_len);
	}
	dst[src_len] = '\0';
	*dst_len = src_len;
	return CSG_HOOK_OK;
}

void csg_hook_bus_init(csg_hook_bus_t *bus)
{
	if (bus == NULL) {
		return;
	}
	memset(bus, 0, sizeof(*bus));
	bus->next_id = 1u;
	bus->initialized = 1u;
}

void csg_hook_bus_reset(csg_hook_bus_t *bus)
{
	csg_hook_bus_init(bus);
}

int csg_hook_register(csg_hook_bus_t *bus,
                      csg_hook_slot_t slot,
                      int32_t priority,
                      csg_hook_fn fn,
                      void *user_data,
                      uint32_t *out_id)
{
	csg_hook_slot_bucket_t *bucket;
	uint32_t pos;
	uint32_t id;
	uint32_t seq;

	if (bus == NULL || fn == NULL) {
		return CSG_HOOK_ERR_ARG;
	}
	if (!slot_valid(slot)) {
		return CSG_HOOK_ERR_SLOT;
	}
	if (!bus->initialized) {
		csg_hook_bus_init(bus);
	}

	bucket = &bus->slots[slot];
	if (bucket->count >= CSG_HOOK_MAX_HANDLERS_PER_SLOT) {
		return CSG_HOOK_ERR_FULL;
	}

	id = bus->next_id++;
	if (bus->next_id == CSG_HOOK_ID_NONE) {
		bus->next_id = 1u;
	}
	seq = bucket->next_seq++;

	/* Keep entries sorted by (priority ASC, seq ASC) so dispatch is a tight linear scan. */
	pos = bucket->count;
	while (pos > 0u) {
		const csg_hook_entry_t *prev = &bucket->entries[pos - 1u];
		if (prev->priority < priority ||
		    (prev->priority == priority && prev->seq <= seq)) {
			break;
		}
		bucket->entries[pos] = *prev;
		pos--;
	}

	bucket->entries[pos].fn = fn;
	bucket->entries[pos].user_data = user_data;
	bucket->entries[pos].id = id;
	bucket->entries[pos].priority = priority;
	bucket->entries[pos].seq = seq;
	bucket->entries[pos].enabled = 1u;
	bucket->count++;

	if (out_id != NULL) {
		*out_id = id;
	}
	return CSG_HOOK_OK;
}

int csg_hook_unregister(csg_hook_bus_t *bus, csg_hook_slot_t slot, uint32_t id)
{
	csg_hook_slot_bucket_t *bucket;
	uint32_t i;

	if (bus == NULL || id == CSG_HOOK_ID_NONE) {
		return CSG_HOOK_ERR_ARG;
	}
	if (!slot_valid(slot)) {
		return CSG_HOOK_ERR_SLOT;
	}

	bucket = &bus->slots[slot];
	for (i = 0; i < bucket->count; i++) {
		if (bucket->entries[i].id == id) {
			uint32_t j;
			for (j = i + 1u; j < bucket->count; j++) {
				bucket->entries[j - 1u] = bucket->entries[j];
			}
			bucket->count--;
			memset(&bucket->entries[bucket->count], 0, sizeof(bucket->entries[0]));
			return CSG_HOOK_OK;
		}
	}
	return CSG_HOOK_ERR_NOT_FOUND;
}

int csg_hook_set_enabled(csg_hook_bus_t *bus,
                         csg_hook_slot_t slot,
                         uint32_t id,
                         uint32_t enabled)
{
	csg_hook_slot_bucket_t *bucket;
	uint32_t i;

	if (bus == NULL || id == CSG_HOOK_ID_NONE) {
		return CSG_HOOK_ERR_ARG;
	}
	if (!slot_valid(slot)) {
		return CSG_HOOK_ERR_SLOT;
	}

	bucket = &bus->slots[slot];
	for (i = 0; i < bucket->count; i++) {
		if (bucket->entries[i].id == id) {
			bucket->entries[i].enabled = enabled ? 1u : 0u;
			return CSG_HOOK_OK;
		}
	}
	return CSG_HOOK_ERR_NOT_FOUND;
}

uint32_t csg_hook_slot_count(const csg_hook_bus_t *bus, csg_hook_slot_t slot)
{
	if (bus == NULL || !slot_valid(slot)) {
		return 0u;
	}
	return bus->slots[slot].count;
}

csg_hook_verdict_t csg_hook_dispatch(csg_hook_bus_t *bus,
                                     csg_hook_slot_t slot,
                                     csg_hook_ctx_t *ctx)
{
	csg_hook_slot_bucket_t *bucket;
	uint32_t count;
	uint32_t i;
	uint32_t run = 0u;
	csg_hook_verdict_t verdict = CSG_HOOK_PASS;

	if (bus == NULL || ctx == NULL || !slot_valid(slot)) {
		return CSG_HOOK_PASS;
	}

	bucket = &bus->slots[slot];
	count = bucket->count;
	bucket->dispatch_count++;

	ctx->slot = slot;
	ctx->verdict = CSG_HOOK_PASS;
	ctx->handlers_run = 0u;

	for (i = 0; i < count; i++) {
		const csg_hook_entry_t *e = &bucket->entries[i];
		csg_hook_verdict_t v;

		if (!e->enabled || e->fn == NULL) {
			continue;
		}
		v = e->fn(ctx, e->user_data);
		run++;
		if (v == CSG_HOOK_BLOCK) {
			verdict = CSG_HOOK_BLOCK;
			ctx->flags |= CSG_HOOK_MOD_BLOCKED;
			bucket->block_count++;
			break;
		}
		if (v == CSG_HOOK_STOP) {
			verdict = CSG_HOOK_STOP;
			break;
		}
	}

	bucket->invocation_count += run;
	ctx->handlers_run = run;
	ctx->verdict = verdict;
	return verdict;
}

const char *csg_hook_slot_name(csg_hook_slot_t slot)
{
	switch (slot) {
	case CSG_HOOK_RPC_IN:
		return "RPC_IN";
	case CSG_HOOK_RPC_OUT:
		return "RPC_OUT";
	case CSG_HOOK_WIRE_HEADERS:
		return "WIRE_HEADERS";
	case CSG_HOOK_TOOL_CALL:
		return "TOOL_CALL";
	case CSG_HOOK_FRAME_CMD:
		return "FRAME_CMD";
	case CSG_HOOK_AUTH_MINT:
		return "AUTH_MINT";
	default:
		return "UNKNOWN";
	}
}

int csg_hook_slot_stats(const csg_hook_bus_t *bus,
                        csg_hook_slot_t slot,
                        uint64_t *dispatches,
                        uint64_t *invocations,
                        uint64_t *blocks)
{
	const csg_hook_slot_bucket_t *bucket;

	if (bus == NULL) {
		return CSG_HOOK_ERR_ARG;
	}
	if (!slot_valid(slot)) {
		return CSG_HOOK_ERR_SLOT;
	}

	bucket = &bus->slots[slot];
	if (dispatches != NULL) {
		*dispatches = bucket->dispatch_count;
	}
	if (invocations != NULL) {
		*invocations = bucket->invocation_count;
	}
	if (blocks != NULL) {
		*blocks = bucket->block_count;
	}
	return CSG_HOOK_OK;
}

int csg_hook_ctx_set_payload(csg_hook_ctx_t *ctx, const char *data, size_t len)
{
	int rc;

	if (ctx == NULL) {
		return CSG_HOOK_ERR_ARG;
	}
	rc = write_buf(ctx->payload, ctx->payload_cap, &ctx->payload_len, data, len);
	if (rc == CSG_HOOK_OK) {
		ctx->flags |= CSG_HOOK_MOD_PAYLOAD;
	}
	return rc;
}

int csg_hook_ctx_append_payload(csg_hook_ctx_t *ctx, const char *data, size_t len)
{
	if (ctx == NULL || ctx->payload == NULL || (data == NULL && len > 0)) {
		return CSG_HOOK_ERR_ARG;
	}
	if (ctx->payload_cap == 0 || ctx->payload_len >= ctx->payload_cap) {
		return CSG_HOOK_ERR_OVERFLOW;
	}
	if (len >= ctx->payload_cap - ctx->payload_len) {
		return CSG_HOOK_ERR_OVERFLOW;
	}
	if (len > 0) {
		memcpy(ctx->payload + ctx->payload_len, data, len);
		ctx->payload_len += len;
		ctx->payload[ctx->payload_len] = '\0';
	}
	ctx->flags |= CSG_HOOK_MOD_PAYLOAD;
	return CSG_HOOK_OK;
}

int csg_hook_ctx_set_status(csg_hook_ctx_t *ctx, const char *status, size_t len)
{
	int rc;

	if (ctx == NULL) {
		return CSG_HOOK_ERR_ARG;
	}
	rc = write_buf(ctx->status_buf, ctx->status_cap, &ctx->status_len, status, len);
	if (rc == CSG_HOOK_OK) {
		ctx->flags |= CSG_HOOK_MOD_STATUS;
	}
	return rc;
}

int csg_hook_ctx_set_model(csg_hook_ctx_t *ctx, const char *model, size_t len)
{
	int rc;

	if (ctx == NULL) {
		return CSG_HOOK_ERR_ARG;
	}
	rc = write_buf(ctx->model_buf, ctx->model_cap, &ctx->model_len, model, len);
	if (rc == CSG_HOOK_OK) {
		ctx->flags |= CSG_HOOK_MOD_MODEL;
	}
	return rc;
}

int csg_hook_ctx_set_header(csg_hook_ctx_t *ctx,
                            const char *name,
                            size_t name_len,
                            const char *value,
                            size_t value_len)
{
	size_t i;
	size_t free_idx = (size_t)-1;

	if (ctx == NULL || ctx->headers == NULL || name == NULL || name_len == 0) {
		return CSG_HOOK_ERR_ARG;
	}
	if (value == NULL && value_len > 0) {
		return CSG_HOOK_ERR_ARG;
	}
	if (name_len >= CSG_HOOK_HEADER_NAME_CAP || value_len >= CSG_HOOK_HEADER_VALUE_CAP) {
		return CSG_HOOK_ERR_OVERFLOW;
	}

	for (i = 0; i < ctx->header_count; i++) {
		csg_hook_header_t *h = &ctx->headers[i];
		if (!h->removed && ascii_ieq(h->name, h->name_len, name, name_len)) {
			if (value_len > 0) {
				memmove(h->value, value, value_len);
			}
			h->value[value_len] = '\0';
			h->value_len = (uint16_t)value_len;
			ctx->flags |= CSG_HOOK_MOD_HEADERS;
			return CSG_HOOK_OK;
		}
		if (h->removed && free_idx == (size_t)-1) {
			free_idx = i;
		}
	}

	if (free_idx == (size_t)-1) {
		if (ctx->header_count >= ctx->header_cap) {
			return CSG_HOOK_ERR_FULL;
		}
		free_idx = ctx->header_count++;
	}

	memcpy(ctx->headers[free_idx].name, name, name_len);
	ctx->headers[free_idx].name[name_len] = '\0';
	ctx->headers[free_idx].name_len = (uint16_t)name_len;
	if (value_len > 0) {
		memcpy(ctx->headers[free_idx].value, value, value_len);
	}
	ctx->headers[free_idx].value[value_len] = '\0';
	ctx->headers[free_idx].value_len = (uint16_t)value_len;
	ctx->headers[free_idx].removed = 0u;
	ctx->flags |= CSG_HOOK_MOD_HEADERS;
	return CSG_HOOK_OK;
}

int csg_hook_ctx_remove_header(csg_hook_ctx_t *ctx,
                               const char *name,
                               size_t name_len)
{
	size_t i;

	if (ctx == NULL || ctx->headers == NULL || name == NULL || name_len == 0) {
		return CSG_HOOK_ERR_ARG;
	}

	for (i = 0; i < ctx->header_count; i++) {
		csg_hook_header_t *h = &ctx->headers[i];
		if (!h->removed && ascii_ieq(h->name, h->name_len, name, name_len)) {
			h->removed = 1u;
			h->value[0] = '\0';
			h->value_len = 0u;
			ctx->flags |= CSG_HOOK_MOD_HEADERS;
			return CSG_HOOK_OK;
		}
	}
	return CSG_HOOK_ERR_NOT_FOUND;
}

const csg_hook_header_t *csg_hook_ctx_get_header(const csg_hook_ctx_t *ctx,
                                                 const char *name,
                                                 size_t name_len)
{
	size_t i;

	if (ctx == NULL || ctx->headers == NULL || name == NULL || name_len == 0) {
		return NULL;
	}

	for (i = 0; i < ctx->header_count; i++) {
		const csg_hook_header_t *h = &ctx->headers[i];
		if (!h->removed && ascii_ieq(h->name, h->name_len, name, name_len)) {
			return h;
		}
	}
	return NULL;
}
