#include "accounts/csg_accounts_hot.h"

#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>

static void test_ring_eval(void) {
    csg_acct_ring_state_t ok = csg_acct_ring_eval(0.5, false, 8.0);
    assert(ok.known);
    assert(ok.level == CSG_RING_OK);
    assert(ok.pct == 50);
    assert(strcmp(csg_acct_ring_level_name(ok.level), "ok") == 0);
    assert(fabs(ok.circumference - 2.0 * 3.14159265358979323846 * 8.0) < 1e-9);
    assert(fabs(ok.dash - 25.13) < 0.02);

    csg_acct_ring_state_t warn = csg_acct_ring_eval(0.25, false, 8.0);
    assert(warn.known);
    assert(warn.level == CSG_RING_WARN);
    assert(warn.pct == 25);

    csg_acct_ring_state_t low = csg_acct_ring_eval(0.19, false, 8.0);
    assert(low.known);
    assert(low.level == CSG_RING_LOW);
    assert(low.pct == 19);

    csg_acct_ring_state_t disabled_gated = csg_acct_ring_eval(1.0, true, 8.0);
    assert(disabled_gated.known);
    assert(disabled_gated.level == CSG_RING_LOW);
    assert(disabled_gated.pct == 0);
    assert(disabled_gated.dash == 0.0);

    csg_acct_ring_state_t unk_neg = csg_acct_ring_eval(-1.0, false, 8.0);
    assert(!unk_neg.known);
    assert(unk_neg.level == CSG_RING_UNKNOWN);
    assert(unk_neg.pct == -1);

    csg_acct_ring_state_t unk_nan = csg_acct_ring_eval((double)NAN, false, 8.0);
    assert(!unk_nan.known);
    assert(unk_nan.level == CSG_RING_UNKNOWN);
}

static void test_reset_formatting(void) {
    char buf[32];
    csg_acct_format_reset_short(0, buf, sizeof(buf));
    assert(strcmp(buf, "now") == 0);
    csg_acct_format_reset_short(-10, buf, sizeof(buf));
    assert(strcmp(buf, "now") == 0);
    csg_acct_format_reset_short(30, buf, sizeof(buf));
    assert(strcmp(buf, "<1m") == 0);
    csg_acct_format_reset_short(125, buf, sizeof(buf));
    assert(strcmp(buf, "2m") == 0);
    csg_acct_format_reset_short(7200, buf, sizeof(buf));
    assert(strcmp(buf, "2h") == 0);
    csg_acct_format_reset_short(7500, buf, sizeof(buf));
    assert(strcmp(buf, "2h 5m") == 0);
    csg_acct_format_reset_short(86400 * 3 + 3600 * 4, buf, sizeof(buf));
    assert(strcmp(buf, "3d 4h") == 0);
    csg_acct_format_reset_short(86400 * 2, buf, sizeof(buf));
    assert(strcmp(buf, "2d") == 0);
}

static void test_plan_and_badges(void) {
    assert(csg_acct_classify_plan("g1-ultra-tier") == CSG_PLAN_ULTRA);
    assert(csg_acct_plan_rank(CSG_PLAN_ULTRA) == 5u);
    assert(strcmp(csg_acct_plan_key(CSG_PLAN_ULTRA), "ultra") == 0);
    assert(strcmp(csg_acct_plan_label(CSG_PLAN_ULTRA), "Ultra") == 0);

    assert(csg_acct_classify_plan("Google AI Pro") == CSG_PLAN_PRO);
    assert(csg_acct_plan_rank(CSG_PLAN_PRO) == 3u);
    assert(strcmp(csg_acct_plan_label(CSG_PLAN_PRO), "Pro") == 0);

    assert(csg_acct_classify_plan("Free-Tier") == CSG_PLAN_FREE);
    assert(csg_acct_classify_plan("") == CSG_PLAN_UNKNOWN);

    uint32_t b1 = csg_acct_classify_badges(CSG_ACCT_FLAG_IN_POOL | CSG_ACCT_FLAG_ACTIVE);
    assert((b1 & CSG_BADGE_ACTIVE) != 0u);
    assert((b1 & CSG_BADGE_OFF) == 0u);
    assert((b1 & CSG_BADGE_SUSPENDED) == 0u);

    uint32_t b2 = csg_acct_classify_badges(CSG_ACCT_FLAG_SUSPENDED);
    assert((b2 & CSG_BADGE_SUSPENDED) != 0u);
    assert((b2 & CSG_BADGE_OFF) != 0u);
    assert((b2 & CSG_BADGE_ACTIVE) == 0u);

    uint32_t b3 = csg_acct_classify_badges(CSG_ACCT_FLAG_IN_POOL | CSG_ACCT_FLAG_AUTH_EXPIRED | CSG_ACCT_FLAG_REAUTH);
    assert((b3 & CSG_BADGE_AUTH_EXPIRED) != 0u);
    assert((b3 & CSG_BADGE_REAUTH) != 0u);
}

static void test_sort_active_and_diff(void) {
    csg_acct_hot_entry_t list[4] = {
        {
            .key = "off-user",
            .email = "off@example.com",
            .nickname = "",
            .plan_raw = "Ultra",
            .provider = CSG_PROV_ANTIGRAVITY,
            .flags = 0u,
            .ring_frac = { 1.0, 1.0, 1.0, 1.0 },
            .ring_disabled_mask = 0u,
        },
        {
            .key = "pro-user",
            .email = "pro@example.com",
            .nickname = "Pro Work",
            .plan_raw = "Pro",
            .provider = CSG_PROV_ANTIGRAVITY,
            .flags = CSG_ACCT_FLAG_IN_POOL,
            .ring_frac = { 0.8, 0.7, 0.6, 0.5 },
            .ring_disabled_mask = 0u,
        },
        {
            .key = "active-ultra",
            .email = "darcy@example.com",
            .nickname = "Darcy",
            .plan_raw = "Ultra",
            .provider = CSG_PROV_ANTIGRAVITY,
            .flags = CSG_ACCT_FLAG_IN_POOL | CSG_ACCT_FLAG_ACTIVE,
            .ring_frac = { 0.9, 0.8, 0.4, 0.1 },
            .ring_disabled_mask = 0u,
        },
        {
            .key = "claude:main",
            .email = "claude@example.com",
            .nickname = "",
            .plan_raw = "Max",
            .provider = CSG_PROV_CLAUDE,
            .flags = CSG_ACCT_FLAG_IN_POOL | CSG_ACCT_FLAG_ACTIVE,
            .ring_frac = { 0.5, 0.5, -1.0, -1.0 },
            .ring_disabled_mask = 0u,
        },
    };

    int32_t act = csg_acct_resolve_active(list, 4u, "DARCY@EXAMPLE.COM", true);
    assert(act == 2);

    uint32_t order[4];
    uint32_t n = csg_acct_sort_indices(list, 4u, order);
    assert(n == 4u);
    assert(order[0] == 2u); /* active antigravity */
    assert(order[1] == 1u); /* in-pool antigravity */
    assert(order[2] == 0u); /* excluded antigravity */
    assert(order[3] == 3u); /* claude provider */

    uint64_t prev_keys[2] = { csg_acct_hash64("active-ultra"), csg_acct_hash64("off-user") };
    uint64_t prev_sigs[2] = { csg_acct_row_sig(&list[2]), csg_acct_row_sig(&list[0]) };

    csg_acct_hot_entry_t mutated = list[2];
    mutated.ring_frac[0] = 0.25;
    uint64_t next_keys[2] = { csg_acct_hash64("active-ultra"), csg_acct_hash64("pro-user") };
    uint64_t next_sigs[2] = { csg_acct_row_sig(&mutated), csg_acct_row_sig(&list[1]) };
    assert(prev_sigs[0] != next_sigs[0]);

    csg_acct_diff_op_t ops[8];
    uint32_t op_n = csg_acct_diff_rows(prev_keys, prev_sigs, 2u, next_keys, next_sigs, 2u, ops, 8u);
    assert(op_n == 3u);
    assert(ops[0].kind == CSG_ACCT_DIFF_UPDATE && ops[0].prev_index == 0u && ops[0].next_index == 0u);
    assert(ops[1].kind == CSG_ACCT_DIFF_INSERT && ops[1].next_index == 1u);
    assert(ops[2].kind == CSG_ACCT_DIFF_REMOVE && ops[2].prev_index == 1u);
}

static void wr_u16_le(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
}

static void wr_u32_le(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
    p[2] = (uint8_t)((v >> 16) & 0xffu);
    p[3] = (uint8_t)((v >> 24) & 0xffu);
}

static void wr_f32_le(uint8_t *p, float v) {
    uint32_t bits = 0u;
    memcpy(&bits, &v, sizeof(bits));
    wr_u32_le(p, bits);
}

static uint32_t rd_u32_le(const uint8_t *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static void test_wasm_binary_abi(void) {
    uint8_t ring_in[16];
    uint8_t ring_out[32];
    double frac = 0.75;
    memcpy(ring_in, &frac, 8);
    wr_u32_le(ring_in + 8, 0u);
    wr_f32_le(ring_in + 12, 8.0f);
    assert(csg_hot_accounts_eval_ring_buf(ring_in, 16u, ring_out, 32u) == 32u);
    assert(rd_u32_le(ring_out + 0) == 1u);
    assert(rd_u32_le(ring_out + 4) == (uint32_t)CSG_RING_OK);
    assert((int32_t)rd_u32_le(ring_out + 8) == 75);

    uint8_t batch_in[512];
    uint8_t batch_out[512];
    memset(batch_in, 0, sizeof(batch_in));
    const char *akey = "b@example.com";
    uint32_t akey_len = (uint32_t)strlen(akey);
    wr_u32_le(batch_in + 0, 2u);
    wr_u32_le(batch_in + 4, 2u); /* fallback_in_pool = 1 */
    wr_u32_le(batch_in + 8, akey_len);
    wr_u32_le(batch_in + 12, 0u);
    uint32_t pos = 16u;
    memcpy(batch_in + pos, akey, akey_len);
    pos += akey_len;

    /* Record 0: Free, in-pool */
    batch_in[pos + 0] = (uint8_t)CSG_PROV_ANTIGRAVITY;
    batch_in[pos + 1] = 0u;
    wr_u32_le(batch_in + pos + 4, CSG_ACCT_FLAG_IN_POOL);
    wr_f32_le(batch_in + pos + 8, 0.5f);
    wr_f32_le(batch_in + pos + 12, 0.5f);
    wr_f32_le(batch_in + pos + 16, 0.5f);
    wr_f32_le(batch_in + pos + 20, 0.5f);
    wr_u16_le(batch_in + pos + 24, 1u);
    wr_u16_le(batch_in + pos + 26, 13u);
    wr_u16_le(batch_in + pos + 28, 0u);
    wr_u16_le(batch_in + pos + 30, 4u);
    pos += 32u;
    memcpy(batch_in + pos, "a", 1u); pos += 1u;
    memcpy(batch_in + pos, "a@example.com", 13u); pos += 13u;
    memcpy(batch_in + pos, "Free", 4u); pos += 4u;

    /* Record 1: Ultra, matches active_key */
    batch_in[pos + 0] = (uint8_t)CSG_PROV_ANTIGRAVITY;
    batch_in[pos + 1] = 0x04u; /* col 2 disabled-gated */
    wr_u32_le(batch_in + pos + 4, CSG_ACCT_FLAG_IN_POOL);
    wr_f32_le(batch_in + pos + 8, 0.9f);
    wr_f32_le(batch_in + pos + 12, 0.3f);
    wr_f32_le(batch_in + pos + 16, 1.0f);
    wr_f32_le(batch_in + pos + 20, -1.0f);
    wr_u16_le(batch_in + pos + 24, 1u);
    wr_u16_le(batch_in + pos + 26, 13u);
    wr_u16_le(batch_in + pos + 28, 5u);
    wr_u16_le(batch_in + pos + 30, 5u);
    pos += 32u;
    memcpy(batch_in + pos, "b", 1u); pos += 1u;
    memcpy(batch_in + pos, "b@example.com", 13u); pos += 13u;
    memcpy(batch_in + pos, "Darcy", 5u); pos += 5u;
    memcpy(batch_in + pos, "Ultra", 5u); pos += 5u;

    uint32_t out_n = csg_hot_accounts_process_buf(batch_in, pos, batch_out, sizeof(batch_out));
    assert(out_n == 16u + 2u * 4u + 2u * 24u);
    assert(rd_u32_le(batch_out + 0) == 2u);
    assert((int32_t)rd_u32_le(batch_out + 4) == 1);
    assert(rd_u32_le(batch_out + 16) == 1u); /* sorted first */
    assert(rd_u32_le(batch_out + 20) == 0u);
    /* Verify record 1 ring levels and pcts */
    uint32_t r1 = 16u + 8u + 24u;
    assert(batch_out[r1 + 12] == (uint8_t)CSG_PLAN_ULTRA);
    assert(batch_out[r1 + 13] == 5u);
    assert(batch_out[r1 + 14] == (uint8_t)CSG_RING_OK);
    assert(batch_out[r1 + 15] == (uint8_t)CSG_RING_WARN);
    assert(batch_out[r1 + 16] == (uint8_t)CSG_RING_LOW);
    assert(batch_out[r1 + 17] == (uint8_t)CSG_RING_UNKNOWN);
    assert((int8_t)batch_out[r1 + 18] == 90);
    assert((int8_t)batch_out[r1 + 19] == 30);
    assert((int8_t)batch_out[r1 + 20] == 0);
    assert((int8_t)batch_out[r1 + 21] == -1);
}

int main(void) {
    test_ring_eval();
    test_reset_formatting();
    test_plan_and_badges();
    test_sort_active_and_diff();
    test_wasm_binary_abi();
    printf("PASS test_accounts_hot (all 5 suites)\n");
    return 0;
}
