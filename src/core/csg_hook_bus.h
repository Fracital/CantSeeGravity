#ifndef CSG_HOOK_BUS_H
#define CSG_HOOK_BUS_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_HOOK_CACHE_LINE           64u
#define CSG_HOOK_MAX_HANDLERS_PER_SLOT 16u
#define CSG_HOOK_ID_NONE              0u
#define CSG_HOOK_HEADER_NAME_CAP      64u
#define CSG_HOOK_HEADER_VALUE_CAP     256u

typedef enum csg_hook_slot {
	CSG_HOOK_RPC_IN       = 0,
	CSG_HOOK_RPC_OUT      = 1,
	CSG_HOOK_WIRE_HEADERS = 2,
	CSG_HOOK_TOOL_CALL    = 3,
	CSG_HOOK_FRAME_CMD    = 4,
	CSG_HOOK_AUTH_MINT    = 5,
	CSG_HOOK_SLOT_COUNT   = 6
} csg_hook_slot_t;

typedef enum csg_hook_verdict {
	CSG_HOOK_PASS  = 0,
	CSG_HOOK_STOP  = 1,
	CSG_HOOK_BLOCK = 2
} csg_hook_verdict_t;

typedef enum csg_hook_status {
	CSG_HOOK_OK            = 0,
	CSG_HOOK_ERR_ARG       = -1,
	CSG_HOOK_ERR_SLOT      = -2,
	CSG_HOOK_ERR_FULL      = -3,
	CSG_HOOK_ERR_NOT_FOUND = -4,
	CSG_HOOK_ERR_OVERFLOW  = -5
} csg_hook_status_t;

enum csg_hook_mod_flags {
	CSG_HOOK_MOD_PAYLOAD = 1u << 0,
	CSG_HOOK_MOD_STATUS  = 1u << 1,
	CSG_HOOK_MOD_MODEL   = 1u << 2,
	CSG_HOOK_MOD_HEADERS = 1u << 3,
	CSG_HOOK_MOD_BLOCKED = 1u << 4
};

typedef struct csg_hook_header {
	char     name[CSG_HOOK_HEADER_NAME_CAP];
	char     value[CSG_HOOK_HEADER_VALUE_CAP];
	uint16_t name_len;
	uint16_t value_len;
	uint8_t  removed;
	uint8_t  reserved[3];
} csg_hook_header_t;

typedef struct csg_hook_ctx {
	csg_hook_slot_t    slot;
	uint32_t           flags;
	uint64_t           thread_id;
	uint64_t           req_id;
	const char        *method;
	size_t             method_len;
	char              *payload;
	size_t             payload_len;
	size_t             payload_cap;
	char              *status_buf;
	size_t             status_len;
	size_t             status_cap;
	char              *model_buf;
	size_t             model_len;
	size_t             model_cap;
	csg_hook_header_t *headers;
	size_t             header_count;
	size_t             header_cap;
	uint32_t           handlers_run;
	csg_hook_verdict_t verdict;
} csg_hook_ctx_t;

typedef csg_hook_verdict_t (*csg_hook_fn)(csg_hook_ctx_t *ctx, void *user_data);

typedef struct csg_hook_entry {
	csg_hook_fn fn;
	void       *user_data;
	uint32_t    id;
	int32_t     priority;
	uint32_t    seq;
	uint32_t    enabled;
} csg_hook_entry_t;

/*
 * Each slot bucket is aligned to a 64-byte cache line and padded to a
 * multiple of 64 bytes so concurrent or hot-loop dispatches across adjacent
 * slots do not share a cache line.
 */
typedef struct csg_hook_slot_bucket {
	_Alignas(CSG_HOOK_CACHE_LINE) csg_hook_entry_t entries[CSG_HOOK_MAX_HANDLERS_PER_SLOT];
	uint32_t count;
	uint32_t next_seq;
	uint64_t dispatch_count;
	uint64_t invocation_count;
	uint64_t block_count;
	uint8_t  _pad[32];
} csg_hook_slot_bucket_t;

typedef struct csg_hook_bus {
	_Alignas(CSG_HOOK_CACHE_LINE) csg_hook_slot_bucket_t slots[CSG_HOOK_SLOT_COUNT];
	uint32_t next_id;
	uint32_t initialized;
	uint8_t  _pad[56];
} csg_hook_bus_t;

/* Compile-time guarantees: 6 slots, 64-byte cache-line alignment, fixed storage. */
_Static_assert(CSG_HOOK_SLOT_COUNT == 6, "hook bus must expose exactly 6 slots");
_Static_assert(_Alignof(csg_hook_slot_bucket_t) == CSG_HOOK_CACHE_LINE,
               "hook slot bucket must be 64-byte aligned");
_Static_assert((sizeof(csg_hook_slot_bucket_t) % CSG_HOOK_CACHE_LINE) == 0u,
               "hook slot bucket size must be a multiple of 64 bytes");
_Static_assert(_Alignof(csg_hook_bus_t) == CSG_HOOK_CACHE_LINE,
               "hook bus must be 64-byte aligned");
_Static_assert((sizeof(csg_hook_bus_t) % CSG_HOOK_CACHE_LINE) == 0u,
               "hook bus size must be a multiple of 64 bytes");
_Static_assert((offsetof(csg_hook_bus_t, slots) % CSG_HOOK_CACHE_LINE) == 0u,
               "hook bus slots array must start on a 64-byte boundary");
_Static_assert(sizeof(((csg_hook_bus_t *)0)->slots) ==
               CSG_HOOK_SLOT_COUNT * sizeof(csg_hook_slot_bucket_t),
               "hook bus must store all 6 slots inline with zero heap indirection");

void csg_hook_bus_init(csg_hook_bus_t *bus);
void csg_hook_bus_reset(csg_hook_bus_t *bus);

int csg_hook_register(csg_hook_bus_t *bus,
                      csg_hook_slot_t slot,
                      int32_t priority,
                      csg_hook_fn fn,
                      void *user_data,
                      uint32_t *out_id);

int csg_hook_unregister(csg_hook_bus_t *bus, csg_hook_slot_t slot, uint32_t id);

int csg_hook_set_enabled(csg_hook_bus_t *bus,
                         csg_hook_slot_t slot,
                         uint32_t id,
                         uint32_t enabled);

uint32_t csg_hook_slot_count(const csg_hook_bus_t *bus, csg_hook_slot_t slot);

csg_hook_verdict_t csg_hook_dispatch(csg_hook_bus_t *bus,
                                     csg_hook_slot_t slot,
                                     csg_hook_ctx_t *ctx);

const char *csg_hook_slot_name(csg_hook_slot_t slot);

int csg_hook_slot_stats(const csg_hook_bus_t *bus,
                        csg_hook_slot_t slot,
                        uint64_t *dispatches,
                        uint64_t *invocations,
                        uint64_t *blocks);

/* Zero-heap mutation helpers for prompt rewrite, status, routing, and headers. */
int csg_hook_ctx_set_payload(csg_hook_ctx_t *ctx, const char *data, size_t len);
int csg_hook_ctx_append_payload(csg_hook_ctx_t *ctx, const char *data, size_t len);
int csg_hook_ctx_set_status(csg_hook_ctx_t *ctx, const char *status, size_t len);
int csg_hook_ctx_set_model(csg_hook_ctx_t *ctx, const char *model, size_t len);

int csg_hook_ctx_set_header(csg_hook_ctx_t *ctx,
                            const char *name,
                            size_t name_len,
                            const char *value,
                            size_t value_len);

int csg_hook_ctx_remove_header(csg_hook_ctx_t *ctx,
                               const char *name,
                               size_t name_len);

const csg_hook_header_t *csg_hook_ctx_get_header(const csg_hook_ctx_t *ctx,
                                                 const char *name,
                                                 size_t name_len);

#ifdef __cplusplus
}
#endif

#endif /* CSG_HOOK_BUS_H */
