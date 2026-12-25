#ifndef CSG_ARENA_H
#define CSG_ARENA_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Fixed-budget bump arena for low-idle-memory IDE operation.
 * Compiles cleanly under native C11 and wasm32 (freestanding or Emscripten).
 * Enforces zero per-frame heap allocations and bounded idle memory (< 8 MiB).
 */

typedef struct csg_mem_budget csg_mem_budget_t;

typedef struct csg_arena {
    uint8_t *base;
    size_t capacity;
    size_t offset;
    size_t peak;
    uint64_t alloc_count;
    bool owns_memory;
    csg_mem_budget_t *budget;
} csg_arena_t;

struct csg_mem_budget {
    size_t idle_limit_bytes;
    size_t current_bytes;
    size_t peak_bytes;
    uint64_t frame_allocs;
    bool frame_frozen;
};

bool csg_arena_init_buffer(csg_arena_t *a, void *buf, size_t capacity);
bool csg_arena_init_heap(csg_arena_t *a, size_t capacity);
void csg_arena_destroy(csg_arena_t *a);
void csg_arena_reset(csg_arena_t *a);
void csg_arena_attach_budget(csg_arena_t *a, csg_mem_budget_t *b);

void *csg_arena_alloc(csg_arena_t *a, size_t size, size_t align);
char *csg_arena_strdup(csg_arena_t *a, const char *s);
size_t csg_arena_mark(const csg_arena_t *a);
void csg_arena_rewind(csg_arena_t *a, size_t mark);

void csg_budget_init(csg_mem_budget_t *b, size_t idle_limit_bytes);
void csg_budget_begin_frame(csg_mem_budget_t *b, bool freeze_allocs);
void csg_budget_end_frame(csg_mem_budget_t *b);
bool csg_budget_record(csg_mem_budget_t *b, size_t bytes);
bool csg_budget_within_idle_limit(const csg_mem_budget_t *b);

#endif /* CSG_ARENA_H */
