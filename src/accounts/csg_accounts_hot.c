#include "accounts/csg_accounts_hot.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

#define CSG_PI 3.14159265358979323846

static uint8_t csg_ascii_lower(uint8_t c) {
    if (c >= (uint8_t)'A' && c <= (uint8_t)'Z') {
        return (uint8_t)(c + 32u);
    }
    return c;
}

static int csg_strcasecmp_ascii(const char *a, const char *b) {
    const char *pa = a ? a : "";
    const char *pb = b ? b : "";
    while (*pa && *pb) {
        uint8_t ca = csg_ascii_lower((uint8_t)*pa);
        uint8_t cb = csg_ascii_lower((uint8_t)*pb);
        if (ca != cb) return (int)ca - (int)cb;
        pa++;
        pb++;
    }
    return (int)csg_ascii_lower((uint8_t)*pa) - (int)csg_ascii_lower((uint8_t)*pb);
}

static bool csg_contains_ci(const char *hay, const char *needle) {
    if (!hay || !needle || !*needle) return false;
    uint8_t n0 = csg_ascii_lower((uint8_t)needle[0]);
    if (needle[1] == '\0') {
        for (const char *p = hay; *p; p++) {
            if (csg_ascii_lower((uint8_t)*p) == n0) return true;
        }
        return false;
    }
    for (const char *p = hay; *p; p++) {
        if (csg_ascii_lower((uint8_t)*p) != n0) continue;
        size_t i = 1u;
        while (needle[i] && p[i] &&
               csg_ascii_lower((uint8_t)p[i]) == csg_ascii_lower((uint8_t)needle[i])) {
            i++;
        }
        if (needle[i] == '\0') return true;
    }
    return false;
}

uint64_t csg_acct_hash64(const char *s) {
    uint64_t h = 14695981039346656037ULL;
    if (!s) return h;
    for (const unsigned char *p = (const unsigned char *)s; *p; p++) {
        h ^= (uint64_t)(*p);
        h *= 1099511628211ULL;
    }
    return h;
}

static uint64_t csg_fnv_bytes(uint64_t h, const void *data, size_t len) {
    const uint8_t *p = (const uint8_t *)data;
    for (size_t i = 0; i < len; i++) {
        h ^= (uint64_t)p[i];
        h *= 1099511628211ULL;
    }
    return h;
}

static uint64_t csg_fnv_str(uint64_t h, const char *s) {
    if (s) {
        h = csg_fnv_bytes(h, s, strlen(s));
    }
    uint8_t sep = 0xffu;
    return csg_fnv_bytes(h, &sep, 1u);
}

csg_acct_ring_state_t csg_acct_ring_eval(double remaining_frac, bool disabled_gated, double radius) {
    csg_acct_ring_state_t st;
    double r = (radius > 0.0 && isfinite(radius)) ? radius : CSG_ACCT_DEFAULT_RING_RADIUS;
    st.circumference = 2.0 * CSG_PI * r;

    if (disabled_gated) {
        st.known = true;
        st.level = CSG_RING_LOW;
        st.pct = 0;
        st.dash = 0.0;
        return st;
    }

    if (!isfinite(remaining_frac) || remaining_frac < 0.0) {
        st.known = false;
        st.level = CSG_RING_UNKNOWN;
        st.pct = -1;
        st.dash = 0.0;
        return st;
    }

    double f = remaining_frac;
    if (f < 0.0) f = 0.0;
    if (f > 1.0) f = 1.0;

    st.known = true;
    if (f >= 0.5) {
        st.level = CSG_RING_OK;
    } else if (f >= 0.2) {
        st.level = CSG_RING_WARN;
    } else {
        st.level = CSG_RING_LOW;
    }
    st.pct = (int32_t)floor(f * 100.0 + 0.5);
    st.dash = floor(f * st.circumference * 100.0 + 0.5) / 100.0;
    return st;
}

const char *csg_acct_ring_level_name(csg_acct_ring_level_t level) {
    switch (level) {
        case CSG_RING_OK:      return "ok";
        case CSG_RING_WARN:    return "warn";
        case CSG_RING_LOW:     return "low";
        case CSG_RING_UNKNOWN:
        default:               return "unknown";
    }
}

size_t csg_acct_format_reset_short(int64_t delta_sec, char *out, size_t cap) {
    if (!out || cap == 0u) return 0u;
    int n = 0;
    if (delta_sec <= 0) {
        n = snprintf(out, cap, "now");
    } else if (delta_sec < 60) {
        n = snprintf(out, cap, "<1m");
    } else if (delta_sec < 3600) {
        int64_t mins = delta_sec / 60;
        n = snprintf(out, cap, "%lldm", (long long)mins);
    } else if (delta_sec < 86400) {
        int64_t hours = delta_sec / 3600;
        int64_t mins = (delta_sec % 3600) / 60;
        if (mins > 0) {
            n = snprintf(out, cap, "%lldh %lldm", (long long)hours, (long long)mins);
        } else {
            n = snprintf(out, cap, "%lldh", (long long)hours);
        }
    } else {
        int64_t days = delta_sec / 86400;
        int64_t hours = (delta_sec % 86400) / 3600;
        if (hours > 0) {
            n = snprintf(out, cap, "%lldd %lldh", (long long)days, (long long)hours);
        } else {
            n = snprintf(out, cap, "%lldd", (long long)days);
        }
    }
    if (n < 0) {
        out[0] = '\0';
        return 0u;
    }
    if ((size_t)n >= cap) return cap - 1u;
    return (size_t)n;
}

csg_acct_plan_kind_t csg_acct_classify_plan(const char *plan_raw) {
    if (!plan_raw || !*plan_raw) return CSG_PLAN_UNKNOWN;
    if (csg_contains_ci(plan_raw, "ultra")) return CSG_PLAN_ULTRA;
    if (csg_contains_ci(plan_raw, "max")) return CSG_PLAN_MAX;
    if (csg_contains_ci(plan_raw, "enterprise")) return CSG_PLAN_ENTERPRISE;
    if (csg_contains_ci(plan_raw, "pro")) return CSG_PLAN_PRO;
    if (csg_contains_ci(plan_raw, "teams")) return CSG_PLAN_TEAMS;
    if (csg_contains_ci(plan_raw, "standard")) return CSG_PLAN_STANDARD;
    if (csg_contains_ci(plan_raw, "free")) return CSG_PLAN_FREE;
    return CSG_PLAN_UNKNOWN;
}

uint32_t csg_acct_plan_rank(csg_acct_plan_kind_t kind) {
    switch (kind) {
        case CSG_PLAN_ULTRA:      return 5u;
        case CSG_PLAN_MAX:        return 4u;
        case CSG_PLAN_ENTERPRISE: return 4u;
        case CSG_PLAN_PRO:        return 3u;
        case CSG_PLAN_TEAMS:      return 2u;
        case CSG_PLAN_STANDARD:   return 2u;
        case CSG_PLAN_FREE:       return 1u;
        case CSG_PLAN_UNKNOWN:
        default:                  return 0u;
    }
}

const char *csg_acct_plan_key(csg_acct_plan_kind_t kind) {
    switch (kind) {
        case CSG_PLAN_ULTRA:      return "ultra";
        case CSG_PLAN_MAX:        return "max";
        case CSG_PLAN_ENTERPRISE: return "enterprise";
        case CSG_PLAN_PRO:        return "pro";
        case CSG_PLAN_TEAMS:      return "teams";
        case CSG_PLAN_STANDARD:   return "standard";
        case CSG_PLAN_FREE:       return "free";
        case CSG_PLAN_UNKNOWN:
        default:                  return "unknown";
    }
}

const char *csg_acct_plan_label(csg_acct_plan_kind_t kind) {
    switch (kind) {
        case CSG_PLAN_ULTRA:      return "Ultra";
        case CSG_PLAN_MAX:        return "Max";
        case CSG_PLAN_ENTERPRISE: return "Enterprise";
        case CSG_PLAN_PRO:        return "Pro";
        case CSG_PLAN_TEAMS:      return "Teams";
        case CSG_PLAN_STANDARD:   return "Standard";
        case CSG_PLAN_FREE:       return "Free";
        case CSG_PLAN_UNKNOWN:
        default:                  return "";
    }
}

uint32_t csg_acct_classify_badges(uint32_t flags) {
    uint32_t mask = CSG_BADGE_NONE;
    bool in_pool = (flags & CSG_ACCT_FLAG_IN_POOL) != 0u;
    bool suspended = (flags & CSG_ACCT_FLAG_SUSPENDED) != 0u;
    bool active = (flags & CSG_ACCT_FLAG_ACTIVE) != 0u;

    if (suspended) mask |= CSG_BADGE_SUSPENDED;
    if (!in_pool) mask |= CSG_BADGE_OFF;
    if ((flags & CSG_ACCT_FLAG_AUTH_EXPIRED) != 0u) mask |= CSG_BADGE_AUTH_EXPIRED;
    if ((flags & CSG_ACCT_FLAG_REAUTH) != 0u) mask |= CSG_BADGE_REAUTH;
    if (in_pool && !suspended && active) mask |= CSG_BADGE_ACTIVE;
    return mask;
}

int32_t csg_acct_resolve_active(
    const csg_acct_hot_entry_t *entries,
    uint32_t count,
    const char *active_key,
    bool fallback_first_in_pool
) {
    if (!entries || count == 0u) return -1;
    uint32_t limit = count > CSG_ACCT_HOT_MAX ? CSG_ACCT_HOT_MAX : count;
    bool has_key = (active_key && active_key[0] != '\0');

    /* Pass 1: exact or case-insensitive match on active_key among in-pool entries. */
    if (has_key) {
        for (uint32_t i = 0u; i < limit; i++) {
            const csg_acct_hot_entry_t *e = &entries[i];
            if ((e->flags & CSG_ACCT_FLAG_IN_POOL) == 0u) continue;
            if ((e->flags & CSG_ACCT_FLAG_SUSPENDED) != 0u) continue;
            if ((e->key && csg_strcasecmp_ascii(e->key, active_key) == 0) ||
                (e->email && csg_strcasecmp_ascii(e->email, active_key) == 0)) {
                return (int32_t)i;
            }
        }
    }

    /* Pass 2: explicit active flag among in-pool non-suspended entries. */
    for (uint32_t i = 0u; i < limit; i++) {
        const csg_acct_hot_entry_t *e = &entries[i];
        if ((e->flags & CSG_ACCT_FLAG_IN_POOL) == 0u) continue;
        if ((e->flags & CSG_ACCT_FLAG_SUSPENDED) != 0u) continue;
        if ((e->flags & CSG_ACCT_FLAG_ACTIVE) != 0u) {
            return (int32_t)i;
        }
    }

    /* Pass 3: optional fallback to first in-pool non-suspended entry. */
    if (fallback_first_in_pool) {
        for (uint32_t i = 0u; i < limit; i++) {
            const csg_acct_hot_entry_t *e = &entries[i];
            if ((e->flags & CSG_ACCT_FLAG_IN_POOL) != 0u &&
                (e->flags & CSG_ACCT_FLAG_SUSPENDED) == 0u) {
                return (int32_t)i;
            }
        }
    }

    return -1;
}

/* Fast ring level+pct evaluation without circumference/dash trig math. */
static inline void csg_acct_ring_eval_fast(
    double remaining_frac,
    bool disabled_gated,
    csg_acct_ring_level_t *out_level,
    int32_t *out_pct
) {
    if (disabled_gated) {
        *out_level = CSG_RING_LOW;
        *out_pct = 0;
        return;
    }
    if (!isfinite(remaining_frac) || remaining_frac < 0.0) {
        *out_level = CSG_RING_UNKNOWN;
        *out_pct = -1;
        return;
    }
    double f = remaining_frac > 1.0 ? 1.0 : remaining_frac;
    if (f >= 0.5) {
        *out_level = CSG_RING_OK;
    } else if (f >= 0.2) {
        *out_level = CSG_RING_WARN;
    } else {
        *out_level = CSG_RING_LOW;
    }
    *out_pct = (int32_t)(f * 100.0 + 0.5);
}

static double csg_acct_avg_known_quota(const csg_acct_hot_entry_t *e) {
    int32_t sum = 0;
    int known = 0;
    for (uint32_t c = 0u; c < CSG_ACCT_RING_COLS; c++) {
        bool dis = ((e->ring_disabled_mask >> c) & 1u) != 0u;
        csg_acct_ring_level_t lvl;
        int32_t pct;
        csg_acct_ring_eval_fast(e->ring_frac[c], dis, &lvl, &pct);
        if (pct >= 0) {
            sum += pct;
            known++;
        }
    }
    return known > 0 ? ((double)sum / (double)known) : -1.0;
}

static const char *csg_acct_sort_name(const csg_acct_hot_entry_t *e) {
    if (e->nickname && e->nickname[0] != '\0') return e->nickname;
    if (e->email && e->email[0] != '\0') return e->email;
    if (e->key && e->key[0] != '\0') return e->key;
    return "";
}

typedef struct csg_acct_sort_key {
    uint8_t provider;
    uint8_t active_in;
    uint8_t in_pool;
    uint8_t plan_rank;
    double avg_quota;
    const char *name;
} csg_acct_sort_key_t;

static int csg_acct_compare_keys(const csg_acct_sort_key_t *keys, uint32_t ia, uint32_t ib) {
    const csg_acct_sort_key_t *a = &keys[ia];
    const csg_acct_sort_key_t *b = &keys[ib];

    /* 1. Provider group order (Antigravity first, then Claude, AI Studio, ...). */
    if (a->provider != b->provider) {
        return (a->provider < b->provider) ? -1 : 1;
    }
    /* 2. Active in-pool non-suspended first. */
    if (a->active_in != b->active_in) return a->active_in ? -1 : 1;
    /* 3. In-pool before excluded/suspended. */
    if (a->in_pool != b->in_pool) return a->in_pool ? -1 : 1;
    /* 4. Higher plan tier rank first. */
    if (a->plan_rank != b->plan_rank) return (a->plan_rank > b->plan_rank) ? -1 : 1;
    /* 5. Higher average known quota first. */
    if (a->avg_quota != b->avg_quota) return (a->avg_quota > b->avg_quota) ? -1 : 1;
    /* 6. Case-insensitive display label. */
    int cmp = csg_strcasecmp_ascii(a->name, b->name);
    if (cmp != 0) return cmp;
    /* 7. Stable tie-break on original index. */
    return (ia < ib) ? -1 : (ia > ib ? 1 : 0);
}

uint32_t csg_acct_sort_indices(
    const csg_acct_hot_entry_t *entries,
    uint32_t count,
    uint32_t *out_indices
) {
    if (!entries || !out_indices || count == 0u) return 0u;
    uint32_t limit = count > CSG_ACCT_HOT_MAX ? CSG_ACCT_HOT_MAX : count;
    /* Precompute sort keys once in O(N) to avoid O(N^2) plan/ring re-evaluation. */
    csg_acct_sort_key_t keys[CSG_ACCT_HOT_MAX];
    for (uint32_t i = 0u; i < limit; i++) {
        const csg_acct_hot_entry_t *e = &entries[i];
        bool in_p = (e->flags & CSG_ACCT_FLAG_IN_POOL) != 0u &&
                    (e->flags & CSG_ACCT_FLAG_SUSPENDED) == 0u;
        keys[i].provider = e->provider;
        keys[i].in_pool = in_p ? 1u : 0u;
        keys[i].active_in = (in_p && (e->flags & CSG_ACCT_FLAG_ACTIVE) != 0u) ? 1u : 0u;
        keys[i].plan_rank = (uint8_t)csg_acct_plan_rank(csg_acct_classify_plan(e->plan_raw));
        keys[i].avg_quota = csg_acct_avg_known_quota(e);
        keys[i].name = csg_acct_sort_name(e);
        out_indices[i] = i;
    }
    /* Insertion sort over precomputed keys: zero heap allocation, stable. */
    for (uint32_t i = 1u; i < limit; i++) {
        uint32_t cur = out_indices[i];
        uint32_t j = i;
        while (j > 0u && csg_acct_compare_keys(keys, cur, out_indices[j - 1u]) < 0) {
            out_indices[j] = out_indices[j - 1u];
            j--;
        }
        out_indices[j] = cur;
    }
    return limit;
}

uint64_t csg_acct_row_sig(const csg_acct_hot_entry_t *entry) {
    uint64_t h = 14695981039346656037ULL;
    if (!entry) return h;

    h = csg_fnv_str(h, entry->key);
    h = csg_fnv_str(h, entry->email);
    h = csg_fnv_str(h, entry->nickname);
    h = csg_fnv_str(h, entry->plan_raw);
    h = csg_fnv_bytes(h, &entry->provider, sizeof(entry->provider));
    h = csg_fnv_bytes(h, &entry->flags, sizeof(entry->flags));

    for (uint32_t c = 0u; c < CSG_ACCT_RING_COLS; c++) {
        bool dis = ((entry->ring_disabled_mask >> c) & 1u) != 0u;
        csg_acct_ring_level_t lvl;
        int32_t pct;
        csg_acct_ring_eval_fast(entry->ring_frac[c], dis, &lvl, &pct);
        uint8_t tag = (uint8_t)((dis ? 0x80u : 0u) | ((uint8_t)lvl & 0x0fu));
        int16_t pct16 = (int16_t)pct;
        h = csg_fnv_bytes(h, &tag, sizeof(tag));
        h = csg_fnv_bytes(h, &pct16, sizeof(pct16));
    }
    return h;
}

uint32_t csg_acct_diff_rows(
    const uint64_t *prev_keys,
    const uint64_t *prev_sigs,
    uint32_t prev_count,
    const uint64_t *next_keys,
    const uint64_t *next_sigs,
    uint32_t next_count,
    csg_acct_diff_op_t *out_ops,
    uint32_t out_cap
) {
    if (!out_ops || out_cap == 0u) return 0u;
    uint32_t p_lim = prev_count > CSG_ACCT_HOT_MAX ? CSG_ACCT_HOT_MAX : prev_count;
    uint32_t n_lim = next_count > CSG_ACCT_HOT_MAX ? CSG_ACCT_HOT_MAX : next_count;
    uint8_t matched_prev[CSG_ACCT_HOT_MAX];
    memset(matched_prev, 0, p_lim);

    /* Open-addressed 512-slot hash index over prev_keys (load <= 0.5). */
    uint16_t hash_idx[512];
    if (prev_keys && p_lim > 8u) {
        memset(hash_idx, 0xff, sizeof(hash_idx));
        for (uint32_t pi = 0u; pi < p_lim; pi++) {
            uint64_t k = prev_keys[pi];
            uint32_t slot = (uint32_t)((k ^ (k >> 32) ^ (k >> 17)) & 511u);
            while (hash_idx[slot] != 0xffffu) {
                slot = (slot + 1u) & 511u;
            }
            hash_idx[slot] = (uint16_t)pi;
        }
    }

    uint32_t op_count = 0u;

    for (uint32_t ni = 0u; ni < n_lim && op_count < out_cap; ni++) {
        uint64_t nk = next_keys ? next_keys[ni] : 0u;
        uint64_t ns = next_sigs ? next_sigs[ni] : 0u;
        int32_t found = -1;
        if (prev_keys) {
            if (p_lim > 8u) {
                uint32_t slot = (uint32_t)((nk ^ (nk >> 32) ^ (nk >> 17)) & 511u);
                while (hash_idx[slot] != 0xffffu) {
                    uint32_t pi = hash_idx[slot];
                    if (!matched_prev[pi] && prev_keys[pi] == nk) {
                        found = (int32_t)pi;
                        matched_prev[pi] = 1u;
                        break;
                    }
                    slot = (slot + 1u) & 511u;
                }
            } else {
                for (uint32_t pi = 0u; pi < p_lim; pi++) {
                    if (!matched_prev[pi] && prev_keys[pi] == nk) {
                        found = (int32_t)pi;
                        matched_prev[pi] = 1u;
                        break;
                    }
                }
            }
        }
        csg_acct_diff_op_t op;
        if (found < 0) {
            op.kind = (uint8_t)CSG_ACCT_DIFF_INSERT;
            op.prev_index = UINT32_MAX;
            op.next_index = ni;
        } else {
            uint64_t ps = prev_sigs ? prev_sigs[found] : 0u;
            op.kind = (ps == ns) ? (uint8_t)CSG_ACCT_DIFF_KEEP : (uint8_t)CSG_ACCT_DIFF_UPDATE;
            op.prev_index = (uint32_t)found;
            op.next_index = ni;
        }
        out_ops[op_count++] = op;
    }

    for (uint32_t pi = 0u; pi < p_lim && op_count < out_cap; pi++) {
        if (!matched_prev[pi]) {
            csg_acct_diff_op_t op;
            op.kind = (uint8_t)CSG_ACCT_DIFF_REMOVE;
            op.prev_index = pi;
            op.next_index = UINT32_MAX;
            out_ops[op_count++] = op;
        }
    }

    return op_count;
}

/* ---- Packed little-endian helpers for WASM buffer ABI ---- */

static uint16_t csg_rd_u16(const uint8_t *p) {
    return (uint16_t)((uint16_t)p[0] | ((uint16_t)p[1] << 8));
}

static uint32_t csg_rd_u32(const uint8_t *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static float csg_rd_f32(const uint8_t *p) {
    uint32_t bits = csg_rd_u32(p);
    float f = 0.0f;
    memcpy(&f, &bits, sizeof(f));
    return f;
}

static double csg_rd_f64(const uint8_t *p) {
    double d = 0.0;
    memcpy(&d, p, sizeof(d));
    return d;
}

static void csg_wr_u32(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
    p[2] = (uint8_t)((v >> 16) & 0xffu);
    p[3] = (uint8_t)((v >> 24) & 0xffu);
}

static void csg_wr_u64(uint8_t *p, uint64_t v) {
    csg_wr_u32(p, (uint32_t)(v & 0xffffffffu));
    csg_wr_u32(p + 4, (uint32_t)((v >> 32) & 0xffffffffu));
}

static void csg_wr_f64(uint8_t *p, double v) {
    memcpy(p, &v, sizeof(v));
}

uint32_t csg_hot_accounts_eval_ring_buf(
    const uint8_t *in_buf,
    uint32_t in_len,
    uint8_t *out_buf,
    uint32_t out_cap
) {
    if (!in_buf || !out_buf || in_len < 16u || out_cap < 32u) return 0u;
    double frac = csg_rd_f64(in_buf);
    bool dis = csg_rd_u32(in_buf + 8) != 0u;
    float radius = csg_rd_f32(in_buf + 12);
    csg_acct_ring_state_t st = csg_acct_ring_eval(frac, dis, (double)radius);

    csg_wr_u32(out_buf + 0, st.known ? 1u : 0u);
    csg_wr_u32(out_buf + 4, (uint32_t)st.level);
    csg_wr_u32(out_buf + 8, (uint32_t)st.pct);
    csg_wr_u32(out_buf + 12, 0u);
    csg_wr_f64(out_buf + 16, st.dash);
    csg_wr_f64(out_buf + 24, st.circumference);
    return 32u;
}

/* Scratch string pool for zero-malloc NUL termination during batch decode. */
#define CSG_STR_SCRATCH_CAP (64u * 1024u)

uint32_t csg_hot_accounts_process_buf(
    const uint8_t *in_buf,
    uint32_t in_len,
    uint8_t *out_buf,
    uint32_t out_cap
) {
    if (!in_buf || !out_buf || in_len < 16u) return 0u;
    uint32_t count = csg_rd_u32(in_buf + 0);
    uint32_t batch_flags = csg_rd_u32(in_buf + 4);
    uint32_t active_key_len = csg_rd_u32(in_buf + 8);
    if (count > CSG_ACCT_HOT_MAX) return 0u;

    uint32_t pos = 16u;
    if (active_key_len > in_len - pos) return 0u;

    static char str_pool[CSG_STR_SCRATCH_CAP];
    static csg_acct_hot_entry_t entries[CSG_ACCT_HOT_MAX];
    static uint32_t sorted_idx[CSG_ACCT_HOT_MAX];
    uint32_t str_pos = 0u;

    const char *active_key = "";
    if (active_key_len > 0u) {
        if (active_key_len + 1u > CSG_STR_SCRATCH_CAP - str_pos) return 0u;
        memcpy(str_pool + str_pos, in_buf + pos, active_key_len);
        str_pool[str_pos + active_key_len] = '\0';
        active_key = str_pool + str_pos;
        str_pos += active_key_len + 1u;
        pos += active_key_len;
    }

    bool hide_pii = (batch_flags & 1u) != 0u;
    bool fallback_in_pool = (batch_flags & 2u) != 0u;

    for (uint32_t i = 0u; i < count; i++) {
        if (32u > in_len - pos) return 0u;
        csg_acct_hot_entry_t *e = &entries[i];
        e->provider = in_buf[pos + 0];
        e->ring_disabled_mask = in_buf[pos + 1];
        e->flags = csg_rd_u32(in_buf + pos + 4) | (hide_pii ? CSG_ACCT_FLAG_HIDE_PII : 0u);
        for (uint32_t c = 0u; c < CSG_ACCT_RING_COLS; c++) {
            e->ring_frac[c] = (double)csg_rd_f32(in_buf + pos + 8u + c * 4u);
        }
        uint16_t key_len = csg_rd_u16(in_buf + pos + 24u);
        uint16_t email_len = csg_rd_u16(in_buf + pos + 26u);
        uint16_t nick_len = csg_rd_u16(in_buf + pos + 28u);
        uint16_t plan_len = csg_rd_u16(in_buf + pos + 30u);
        pos += 32u;

        uint32_t total_str = (uint32_t)key_len + email_len + nick_len + plan_len;
        if (total_str > in_len - pos) return 0u;
        if (total_str + 4u > CSG_STR_SCRATCH_CAP - str_pos) return 0u;

        const uint16_t lens[4] = { key_len, email_len, nick_len, plan_len };
        const char *ptrs[4];
        for (uint32_t s = 0u; s < 4u; s++) {
            if (lens[s] > 0u) {
                memcpy(str_pool + str_pos, in_buf + pos, lens[s]);
            }
            str_pool[str_pos + lens[s]] = '\0';
            ptrs[s] = str_pool + str_pos;
            str_pos += (uint32_t)lens[s] + 1u;
            pos += (uint32_t)lens[s];
        }
        e->key = ptrs[0];
        e->email = ptrs[1];
        e->nickname = ptrs[2];
        e->plan_raw = ptrs[3];
    }

    uint32_t needed = 16u + count * 4u + count * 24u;
    if (needed > out_cap) return 0u;

    int32_t active_idx = csg_acct_resolve_active(entries, count, active_key, fallback_in_pool);
    if (active_idx >= 0 && (uint32_t)active_idx < count) {
        for (uint32_t i = 0u; i < count; i++) {
            if ((int32_t)i == active_idx) {
                entries[i].flags |= CSG_ACCT_FLAG_ACTIVE;
            } else {
                entries[i].flags &= ~CSG_ACCT_FLAG_ACTIVE;
            }
        }
    }

    csg_acct_sort_indices(entries, count, sorted_idx);

    csg_wr_u32(out_buf + 0, count);
    csg_wr_u32(out_buf + 4, (uint32_t)active_idx);
    csg_wr_u32(out_buf + 8, 1u);
    csg_wr_u32(out_buf + 12, 0u);

    uint32_t out_pos = 16u;
    for (uint32_t i = 0u; i < count; i++) {
        csg_wr_u32(out_buf + out_pos, sorted_idx[i]);
        out_pos += 4u;
    }

    for (uint32_t i = 0u; i < count; i++) {
        const csg_acct_hot_entry_t *e = &entries[i];
        uint64_t h = 14695981039346656037ULL;
        h = csg_fnv_str(h, e->key);
        h = csg_fnv_str(h, e->email);
        h = csg_fnv_str(h, e->nickname);
        h = csg_fnv_str(h, e->plan_raw);
        h = csg_fnv_bytes(h, &e->provider, sizeof(e->provider));
        h = csg_fnv_bytes(h, &e->flags, sizeof(e->flags));

        for (uint32_t c = 0u; c < CSG_ACCT_RING_COLS; c++) {
            bool dis = ((e->ring_disabled_mask >> c) & 1u) != 0u;
            csg_acct_ring_level_t lvl;
            int32_t pct;
            csg_acct_ring_eval_fast(e->ring_frac[c], dis, &lvl, &pct);
            uint8_t tag = (uint8_t)((dis ? 0x80u : 0u) | ((uint8_t)lvl & 0x0fu));
            int16_t pct16 = (int16_t)pct;
            h = csg_fnv_bytes(h, &tag, sizeof(tag));
            h = csg_fnv_bytes(h, &pct16, sizeof(pct16));
            out_buf[out_pos + 14u + c] = (uint8_t)lvl;
            out_buf[out_pos + 18u + c] = (uint8_t)(int8_t)(pct < 0 ? -1 : pct);
        }

        uint32_t badges = csg_acct_classify_badges(e->flags);
        csg_acct_plan_kind_t pk = csg_acct_classify_plan(e->plan_raw);
        uint32_t prank = csg_acct_plan_rank(pk);

        csg_wr_u64(out_buf + out_pos + 0, h);
        csg_wr_u32(out_buf + out_pos + 8, badges);
        out_buf[out_pos + 12] = (uint8_t)pk;
        out_buf[out_pos + 13] = (uint8_t)prank;
        out_buf[out_pos + 22] = 0u;
        out_buf[out_pos + 23] = 0u;
        out_pos += 24u;
    }

    return out_pos;
}
