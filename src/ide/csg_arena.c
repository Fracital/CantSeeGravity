#include "csg_arena.h"

#include <stdlib.h>
#include <string.h>

static size_t align_up(size_t n, size_t align) {
    if (align == 0) {
        align = 1;
    }
    return (n + align - 1u) & ~(align - 1u);
}

bool csg_arena_init_buffer(csg_arena_t *a, void *buf, size_t capacity) {
    if (!a || !buf || capacity == 0) {
        return false;
    }
    a->base = (uint8_t *)buf;
    a->capacity = capacity;
    a->offset = 0;
    a->peak = 0;
    a->alloc_count = 0;
    a->owns_memory = false;
    a->budget = NULL;
    return true;
}

bool csg_arena_init_heap(csg_arena_t *a, size_t capacity) {
    if (!a || capacity == 0) {
        return false;
    }
    void *mem = calloc(1, capacity);
    if (!mem) {
        return false;
    }
    a->base = (uint8_t *)mem;
    a->capacity = capacity;
    a->offset = 0;
    a->peak = 0;
    a->alloc_count = 0;
    a->owns_memory = true;
    a->budget = NULL;
    return true;
}

void csg_arena_destroy(csg_arena_t *a) {
    if (!a) {
        return;
    }
    if (a->owns_memory && a->base) {
        free(a->base);
    }
    memset(a, 0, sizeof(*a));
}

void csg_arena_reset(csg_arena_t *a) {
    if (!a) {
        return;
    }
    a->offset = 0;
}

void csg_arena_attach_budget(csg_arena_t *a, csg_mem_budget_t *b) {
    if (!a) {
        return;
    }
    a->budget = b;
}

void *csg_arena_alloc(csg_arena_t *a, size_t size, size_t align) {
    if (!a || !a->base || size == 0) {
        return NULL;
    }
    if (a->budget && a->budget->frame_frozen) {
        return NULL;
    }
    size_t start = align_up(a->offset, align);
    if (start > a->capacity || size > a->capacity - start) {
        return NULL;
    }
    if (a->budget && !csg_budget_record(a->budget, (start - a->offset) + size)) {
        return NULL;
    }
    void *ptr = a->base + start;
    memset(ptr, 0, size);
    a->offset = start + size;
    if (a->offset > a->peak) {
        a->peak = a->offset;
    }
    a->alloc_count++;
    return ptr;
}

char *csg_arena_strdup(csg_arena_t *a, const char *s) {
    if (!a || !s) {
        return NULL;
    }
    size_t len = strlen(s) + 1u;
    char *dst = (char *)csg_arena_alloc(a, len, 1u);
    if (!dst) {
        return NULL;
    }
    memcpy(dst, s, len);
    return dst;
}

size_t csg_arena_mark(const csg_arena_t *a) {
    return a ? a->offset : 0;
}

void csg_arena_rewind(csg_arena_t *a, size_t mark) {
    if (!a || mark > a->offset) {
        return;
    }
    a->offset = mark;
}

void csg_budget_init(csg_mem_budget_t *b, size_t idle_limit_bytes) {
    if (!b) {
        return;
    }
    memset(b, 0, sizeof(*b));
    b->idle_limit_bytes = idle_limit_bytes;
}

void csg_budget_begin_frame(csg_mem_budget_t *b, bool freeze_allocs) {
    if (!b) {
        return;
    }
    b->frame_allocs = 0;
    b->frame_frozen = freeze_allocs;
}

void csg_budget_end_frame(csg_mem_budget_t *b) {
    if (!b) {
        return;
    }
    b->frame_frozen = false;
}

bool csg_budget_record(csg_mem_budget_t *b, size_t bytes) {
    if (!b) {
        return false;
    }
    if (b->frame_frozen && bytes > 0) {
        return false;
    }
    b->frame_allocs++;
    b->current_bytes += bytes;
    if (b->current_bytes > b->peak_bytes) {
        b->peak_bytes = b->current_bytes;
    }
    return true;
}

bool csg_budget_within_idle_limit(const csg_mem_budget_t *b) {
    if (!b) {
        return false;
    }
    return b->current_bytes <= b->idle_limit_bytes;
}
