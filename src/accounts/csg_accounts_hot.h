#ifndef CSG_ACCOUNTS_HOT_H
#define CSG_ACCOUNTS_HOT_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_ACCT_HOT_MAX 256u
#define CSG_ACCT_RING_COLS 4u
#define CSG_ACCT_DEFAULT_RING_RADIUS 8.0

typedef enum csg_acct_ring_level {
    CSG_RING_UNKNOWN = 0,
    CSG_RING_OK      = 1,
    CSG_RING_WARN    = 2,
    CSG_RING_LOW     = 3
} csg_acct_ring_level_t;

typedef struct csg_acct_ring_state {
    bool known;
    csg_acct_ring_level_t level;
    int32_t pct;           /* -1 when unknown, 0..100 when known */
    double dash;           /* stroke-dasharray arc length, rounded to 0.01 */
    double circumference;  /* 2 * pi * radius */
} csg_acct_ring_state_t;

typedef enum csg_acct_plan_kind {
    CSG_PLAN_UNKNOWN    = 0,
    CSG_PLAN_FREE       = 1,
    CSG_PLAN_STANDARD   = 2,
    CSG_PLAN_TEAMS      = 3,
    CSG_PLAN_PRO        = 4,
    CSG_PLAN_ENTERPRISE = 5,
    CSG_PLAN_MAX        = 6,
    CSG_PLAN_ULTRA      = 7
} csg_acct_plan_kind_t;

typedef enum csg_acct_provider_kind {
    CSG_PROV_ANTIGRAVITY = 0,
    CSG_PROV_CLAUDE      = 1,
    CSG_PROV_AISTUDIO    = 2,
    CSG_PROV_GEMINIWEB   = 3,
    CSG_PROV_MINIMAX     = 4,
    CSG_PROV_OPENCODE    = 5,
    CSG_PROV_FREEBUFF    = 6,
    CSG_PROV_CHATGPT     = 7,
    CSG_PROV_OTHER       = 8
} csg_acct_provider_kind_t;

/* Badge classification bitmask (no cooldown duration badge, matching agentic-patches). */
enum {
    CSG_BADGE_NONE         = 0u,
    CSG_BADGE_SUSPENDED    = 1u << 0,
    CSG_BADGE_OFF          = 1u << 1,
    CSG_BADGE_AUTH_EXPIRED = 1u << 2,
    CSG_BADGE_REAUTH       = 1u << 3,
    CSG_BADGE_ACTIVE       = 1u << 4
};

/* Entry flags bitmask. */
enum {
    CSG_ACCT_FLAG_IN_POOL        = 1u << 0,
    CSG_ACCT_FLAG_ACTIVE         = 1u << 1,
    CSG_ACCT_FLAG_SUSPENDED      = 1u << 2,
    CSG_ACCT_FLAG_AUTH_EXPIRED   = 1u << 3,
    CSG_ACCT_FLAG_REAUTH         = 1u << 4,
    CSG_ACCT_FLAG_HIDE_PII       = 1u << 5
};

typedef struct csg_acct_hot_entry {
    const char *key;          /* unique row key */
    const char *email;        /* email address or empty */
    const char *nickname;     /* optional nickname or empty */
    const char *plan_raw;     /* raw plan string or empty */
    uint8_t provider;         /* csg_acct_provider_kind_t */
    uint32_t flags;           /* CSG_ACCT_FLAG_* */
    /* 4 quota ring fractions: -1.0 or NaN for unknown, 0.0..1.0 when known. */
    double ring_frac[CSG_ACCT_RING_COLS];
    uint8_t ring_disabled_mask; /* bit i = 1 if column i is disabled-gated (0d) */
} csg_acct_hot_entry_t;

typedef enum csg_acct_diff_op_kind {
    CSG_ACCT_DIFF_KEEP   = 0,
    CSG_ACCT_DIFF_UPDATE = 1,
    CSG_ACCT_DIFF_INSERT = 2,
    CSG_ACCT_DIFF_REMOVE = 3
} csg_acct_diff_op_kind_t;

typedef struct csg_acct_diff_op {
    uint8_t kind;        /* csg_acct_diff_op_kind_t */
    uint32_t prev_index; /* UINT32_MAX if INSERT */
    uint32_t next_index; /* UINT32_MAX if REMOVE */
} csg_acct_diff_op_t;

/* Evaluate one quota ring fraction with exact agentic-patches thresholds. */
csg_acct_ring_state_t csg_acct_ring_eval(double remaining_frac, bool disabled_gated, double radius);

/* Return CSS suffix ("unknown", "ok", "warn", "low") for a ring level. */
const char *csg_acct_ring_level_name(csg_acct_ring_level_t level);

/* Format reset countdown in short form ("now", "<1m", "42m", "2h 15m", "3d 4h"). */
size_t csg_acct_format_reset_short(int64_t delta_sec, char *out, size_t cap);

/* Classify a raw plan string into canonical kind, rank (0..5), key, and label. */
csg_acct_plan_kind_t csg_acct_classify_plan(const char *plan_raw);
uint32_t csg_acct_plan_rank(csg_acct_plan_kind_t kind);
const char *csg_acct_plan_key(csg_acct_plan_kind_t kind);
const char *csg_acct_plan_label(csg_acct_plan_kind_t kind);

/* Classify row status badges from flags (excludes cooldown duration badges). */
uint32_t csg_acct_classify_badges(uint32_t flags);

/* Resolve the single active account index (-1 if none). */
int32_t csg_acct_resolve_active(
    const csg_acct_hot_entry_t *entries,
    uint32_t count,
    const char *active_key,
    bool fallback_first_in_pool
);

/* Sort account indices deterministically into out_indices[0..count-1]. */
uint32_t csg_acct_sort_indices(
    const csg_acct_hot_entry_t *entries,
    uint32_t count,
    uint32_t *out_indices
);

/* Compute fast 64-bit FNV-1a state signature for one account row. */
uint64_t csg_acct_row_sig(const csg_acct_hot_entry_t *entry);

/* Diff previous row key-hashes/sigs against next row key-hashes/sigs. */
uint32_t csg_acct_diff_rows(
    const uint64_t *prev_keys,
    const uint64_t *prev_sigs,
    uint32_t prev_count,
    const uint64_t *next_keys,
    const uint64_t *next_sigs,
    uint32_t next_count,
    csg_acct_diff_op_t *out_ops,
    uint32_t out_cap
);

/* Fast FNV-1a 64-bit string hash (case-sensitive). */
uint64_t csg_acct_hash64(const char *s);

/*
 * Packed binary WASM hot-path entry points (zero malloc):
 *
 * 1) csg_hot_accounts_eval_ring_buf:
 *    Input (16 bytes):
 *      [0..7]   double remaining_frac (< 0 or NaN => unknown)
 *      [8..11]  uint32 disabled_gated (0 or 1)
 *      [12..15] float radius (<= 0 => 8.0)
 *    Output (32 bytes):
 *      [0..3]   uint32 known (0 or 1)
 *      [4..7]   uint32 level (0..3)
 *      [8..11]  int32  pct (-1 or 0..100)
 *      [12..15] uint32 reserved
 *      [16..23] double dash
 *      [24..31] double circumference
 *
 * 2) csg_hot_accounts_process_buf:
 *    Batch processes N account entries: computes plan rank, badge mask,
 *    ring states, active index, sorted index order, and 64-bit row signatures.
 *    Input header (16 bytes):
 *      [0..3]   uint32 count (<= 256)
 *      [4..7]   uint32 flags (bit 0 = hide_pii, bit 1 = fallback_first_in_pool)
 *      [8..11]  uint32 active_key_len
 *      [12..15] uint32 reserved
 *    Followed by active_key bytes (active_key_len), then count records:
 *      uint8  provider
 *      uint8  ring_disabled_mask
 *      uint16 reserved
 *      uint32 flags
 *      float  ring_frac[4]  (< 0 or NaN => unknown)
 *      uint16 key_len, email_len, nick_len, plan_len
 *      followed by key, email, nick, plan UTF-8 bytes
 *    Output header (16 bytes):
 *      [0..3]   uint32 count
 *      [4..7]   int32  active_index (-1 if none)
 *      [8..11]  uint32 version (1)
 *      [12..15] uint32 reserved
 *    Followed by count * 4 bytes: uint32 sorted_indices[count]
 *    Followed by count * 24 bytes per original entry:
 *      uint64 row_sig
 *      uint32 badges
 *      uint8  plan_kind
 *      uint8  plan_rank
 *      uint8  ring_level[4]
 *      int8   ring_pct[4]   (-1 if unknown, 0..100)
 *      uint16 reserved
 */
uint32_t csg_hot_accounts_eval_ring_buf(
    const uint8_t *in_buf,
    uint32_t in_len,
    uint8_t *out_buf,
    uint32_t out_cap
);

uint32_t csg_hot_accounts_process_buf(
    const uint8_t *in_buf,
    uint32_t in_len,
    uint8_t *out_buf,
    uint32_t out_cap
);

#ifdef __cplusplus
}
#endif

#endif /* CSG_ACCOUNTS_HOT_H */
