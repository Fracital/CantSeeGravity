#include "csg_qr.h"

#include <stdio.h>
#include <string.h>

/* GF(256) exp/log tables (primitive polynomial x^8 + x^4 + x^3 + x^2 + 1). */
static uint8_t g_exp_table[256];
static uint8_t g_log_table[256];
static bool g_gf_ready = false;

static void qr_init_gf(void) {
    if (g_gf_ready) return;
    for (int i = 0; i < 8; ++i) {
        g_exp_table[i] = (uint8_t)(1u << i);
    }
    for (int i = 8; i < 256; ++i) {
        g_exp_table[i] = (uint8_t)(
            g_exp_table[i - 4] ^ g_exp_table[i - 5] ^
            g_exp_table[i - 6] ^ g_exp_table[i - 8]
        );
    }
    for (int i = 0; i < 255; ++i) {
        g_log_table[g_exp_table[i]] = (uint8_t)i;
    }
    g_gf_ready = true;
}

static uint8_t gexp(int n) {
    while (n < 0) n += 255;
    while (n >= 256) n -= 255;
    return g_exp_table[n];
}

static uint8_t glog(uint8_t n) {
    return g_log_table[n];
}

/* RS block table for Versions 1..10, EC order [L, M, Q, H] matching qrEncoder.js. */
typedef struct rs_spec {
    uint8_t c1, tot1, data1;
    uint8_t c2, tot2, data2;
} rs_spec_t;

static const rs_spec_t k_rs_table[40] = {
    /* V1 */ {1,26,19,0,0,0}, {1,26,16,0,0,0}, {1,26,13,0,0,0}, {1,26,9,0,0,0},
    /* V2 */ {1,44,34,0,0,0}, {1,44,28,0,0,0}, {1,44,22,0,0,0}, {1,44,16,0,0,0},
    /* V3 */ {1,70,55,0,0,0}, {1,70,44,0,0,0}, {2,35,17,0,0,0}, {2,35,13,0,0,0},
    /* V4 */ {1,100,80,0,0,0}, {2,50,32,0,0,0}, {2,50,24,0,0,0}, {4,25,9,0,0,0},
    /* V5 */ {1,134,108,0,0,0}, {2,67,43,0,0,0}, {2,33,15,2,34,16}, {2,33,11,2,34,12},
    /* V6 */ {2,86,68,0,0,0}, {4,43,27,0,0,0}, {4,43,19,0,0,0}, {4,43,15,0,0,0},
    /* V7 */ {2,98,78,0,0,0}, {4,49,31,0,0,0}, {2,32,14,4,33,15}, {4,39,13,1,40,14},
    /* V8 */ {2,121,97,0,0,0}, {2,60,38,2,61,39}, {4,40,18,2,41,19}, {4,40,14,2,41,15},
    /* V9 */ {2,146,116,0,0,0}, {3,58,36,2,59,37}, {4,36,16,4,37,17}, {4,36,12,4,37,13},
    /* V10*/ {2,86,68,2,87,69}, {4,69,43,1,70,44}, {6,43,19,2,44,20}, {6,43,15,2,44,16},
};

/* Alignment pattern centers for Versions 1..10. */
static const uint8_t k_align_pos[10][4] = {
    {0,0,0,0}, {6,18,0,0}, {6,22,0,0}, {6,26,0,0}, {6,30,0,0},
    {6,34,0,0}, {6,22,38,0}, {6,24,42,0}, {6,26,46,0}, {6,28,50,0},
};

static int ec_index(csg_qr_ec_level_t ec) {
    switch (ec) {
        case CSG_QR_EC_L: return 0;
        case CSG_QR_EC_M: return 1;
        case CSG_QR_EC_Q: return 2;
        case CSG_QR_EC_H: return 3;
        default: return 1;
    }
}

typedef struct qr_bitbuf {
    uint8_t buf[512];
    int bit_len;
} qr_bitbuf_t;

static void bitbuf_put(qr_bitbuf_t *bb, uint32_t val, int len) {
    for (int i = 0; i < len; ++i) {
        int bit = (int)((val >> (len - i - 1)) & 1u);
        int idx = bb->bit_len / 8;
        if (idx < (int)sizeof(bb->buf) && bit) {
            bb->buf[idx] |= (uint8_t)(0x80u >> (bb->bit_len % 8));
        }
        bb->bit_len++;
    }
}

typedef struct qr_segments {
    bool has_byte;
    const uint8_t *byte_ptr;
    size_t byte_len;
    bool has_num;
    const char *num_ptr;
    size_t num_len;
} qr_segments_t;

static bool is_digit_char(char c) {
    return c >= '0' && c <= '9';
}

static void segment_text(const char *text, qr_segments_t *out) {
    memset(out, 0, sizeof(*out));
    size_t len = strlen(text);
    if (len == 0u) {
        out->has_byte = true;
        out->byte_ptr = (const uint8_t *)text;
        out->byte_len = 0u;
        return;
    }
    bool all_digits = true;
    for (size_t i = 0u; i < len; ++i) {
        if (!is_digit_char(text[i])) {
            all_digits = false;
            break;
        }
    }
    if (all_digits) {
        out->has_num = true;
        out->num_ptr = text;
        out->num_len = len;
        return;
    }
    /* Match qrEncoder.js /^([^\d]+)(\d{12,})$/ for FIDO:/<digits> URIs. */
    size_t first_digit = len;
    for (size_t i = 0u; i < len; ++i) {
        if (is_digit_char(text[i])) {
            first_digit = i;
            break;
        }
    }
    if (first_digit > 0u && len - first_digit >= 12u) {
        bool rest_digits = true;
        for (size_t i = first_digit; i < len; ++i) {
            if (!is_digit_char(text[i])) {
                rest_digits = false;
                break;
            }
        }
        if (rest_digits) {
            out->has_byte = true;
            out->byte_ptr = (const uint8_t *)text;
            out->byte_len = first_digit;
            out->has_num = true;
            out->num_ptr = text + first_digit;
            out->num_len = len - first_digit;
            return;
        }
    }
    out->has_byte = true;
    out->byte_ptr = (const uint8_t *)text;
    out->byte_len = len;
}

static int byte_count_bits(int ver) { return ver < 10 ? 8 : 16; }
static int num_count_bits(int ver) { return ver < 10 ? 10 : 12; }

static int segments_bit_len(const qr_segments_t *seg, int ver) {
    int bits = 0;
    if (seg->has_byte) {
        bits += 4 + byte_count_bits(ver) + (int)seg->byte_len * 8;
    }
    if (seg->has_num) {
        int full = (int)(seg->num_len / 3u);
        int rem = (int)(seg->num_len % 3u);
        int rem_bits = (rem == 2) ? 7 : ((rem == 1) ? 4 : 0);
        bits += 4 + num_count_bits(ver) + full * 10 + rem_bits;
    }
    return bits;
}

static void rs_compute_ec(const uint8_t *dc, int dc_len, int ec_len, uint8_t *ec_out) {
    uint8_t gen[64];
    int gen_len = 1;
    gen[0] = 1u;
    for (int i = 0; i < ec_len; ++i) {
        uint8_t next[64];
        memset(next, 0, (size_t)(gen_len + 1));
        uint8_t factor = gexp(i);
        for (int j = 0; j < gen_len; ++j) {
            if (gen[j] != 0u) {
                next[j] ^= gen[j];
                next[j + 1] ^= gexp((int)glog(gen[j]) + (int)glog(factor));
            }
        }
        gen_len++;
        memcpy(gen, next, (size_t)gen_len);
    }

    uint8_t work[256];
    memset(work, 0, (size_t)(dc_len + ec_len));
    memcpy(work, dc, (size_t)dc_len);
    for (int i = 0; i < dc_len; ++i) {
        uint8_t lead = work[i];
        if (lead == 0u) continue;
        int log_lead = (int)glog(lead);
        for (int j = 0; j < gen_len; ++j) {
            if (gen[j] != 0u) {
                work[i + j] ^= gexp((int)glog(gen[j]) + log_lead);
            }
        }
    }
    memcpy(ec_out, work + dc_len, (size_t)ec_len);
}

static int bch_digit(uint32_t d) {
    int n = 0;
    while (d != 0u) {
        n++;
        d >>= 1;
    }
    return n;
}

static uint32_t bch_type_info(uint32_t data) {
    const uint32_t g15 = (1u<<10)|(1u<<8)|(1u<<5)|(1u<<4)|(1u<<2)|(1u<<1)|1u;
    const uint32_t g15_mask = (1u<<14)|(1u<<12)|(1u<<10)|(1u<<4)|(1u<<1);
    uint32_t d = data << 10;
    while (bch_digit(d) - bch_digit(g15) >= 0) {
        d ^= g15 << (bch_digit(d) - bch_digit(g15));
    }
    return ((data << 10) | d) ^ g15_mask;
}

static uint32_t bch_type_number(uint32_t ver) {
    const uint32_t g18 = (1u<<12)|(1u<<11)|(1u<<10)|(1u<<9)|(1u<<8)|(1u<<5)|(1u<<2)|1u;
    uint32_t d = ver << 12;
    while (bch_digit(d) - bch_digit(g18) >= 0) {
        d ^= g18 << (bch_digit(d) - bch_digit(g18));
    }
    return (ver << 12) | d;
}

static bool mask_cond(int pat, int r, int c) {
    switch (pat) {
        case 0: return ((r + c) % 2) == 0;
        case 1: return (r % 2) == 0;
        case 2: return (c % 3) == 0;
        case 3: return ((r + c) % 3) == 0;
        case 4: return (((r / 2) + (c / 3)) % 2) == 0;
        case 5: return (((r * c) % 2) + ((r * c) % 3)) == 0;
        case 6: return ((((r * c) % 2) + ((r * c) % 3)) % 2) == 0;
        case 7: return ((((r * c) % 3) + ((r + c) % 2)) % 2) == 0;
        default: return false;
    }
}

static void qr_make_impl(
    int ver, csg_qr_ec_level_t ec, const uint8_t *codewords, int cw_len,
    bool test, int mask_pat, int8_t grid[CSG_QR_MAX_DIM][CSG_QR_MAX_DIM]
) {
    int n = ver * 4 + 17;
    for (int r = 0; r < n; ++r) {
        for (int c = 0; c < n; ++c) grid[r][c] = -1;
    }

    /* Position probe patterns */
    const int probes[3][2] = {{0, 0}, {n - 7, 0}, {0, n - 7}};
    for (int p = 0; p < 3; ++p) {
        int pr = probes[p][0], pc = probes[p][1];
        for (int r = -1; r <= 7; ++r) {
            if (pr + r < 0 || pr + r >= n) continue;
            for (int c = -1; c <= 7; ++c) {
                if (pc + c < 0 || pc + c >= n) continue;
                bool on = (r >= 0 && r <= 6 && (c == 0 || c == 6)) ||
                          (c >= 0 && c <= 6 && (r == 0 || r == 6)) ||
                          (r >= 2 && r <= 4 && c >= 2 && c <= 4);
                grid[pr + r][pc + c] = on ? 1 : 0;
            }
        }
    }

    /* Alignment patterns */
    for (int i = 0; i < 4 && k_align_pos[ver - 1][i] != 0u; ++i) {
        for (int j = 0; j < 4 && k_align_pos[ver - 1][j] != 0u; ++j) {
            int ar = k_align_pos[ver - 1][i];
            int ac = k_align_pos[ver - 1][j];
            if (grid[ar][ac] != -1) continue;
            for (int r = -2; r <= 2; ++r) {
                for (int c = -2; c <= 2; ++c) {
                    bool on = (r == -2 || r == 2 || c == -2 || c == 2 || (r == 0 && c == 0));
                    grid[ar + r][ac + c] = on ? 1 : 0;
                }
            }
        }
    }

    /* Timing patterns */
    for (int r = 8; r < n - 8; ++r) {
        if (grid[r][6] == -1) grid[r][6] = (r % 2 == 0) ? 1 : 0;
    }
    for (int c = 8; c < n - 8; ++c) {
        if (grid[6][c] == -1) grid[6][c] = (c % 2 == 0) ? 1 : 0;
    }

    /* Format info */
    uint32_t tbits = bch_type_info(((uint32_t)ec << 3) | (uint32_t)mask_pat);
    for (int i = 0; i < 15; ++i) {
        int8_t mod = (!test && ((tbits >> i) & 1u)) ? 1 : 0;
        if (i < 6) grid[i][8] = mod;
        else if (i < 8) grid[i + 1][8] = mod;
        else grid[n - 15 + i][8] = mod;

        if (i < 8) grid[8][n - i - 1] = mod;
        else if (i < 9) grid[8][15 - i] = mod;
        else grid[8][15 - i - 1] = mod;
    }
    grid[n - 8][8] = !test ? 1 : 0;

    /* Version info (ver >= 7) */
    if (ver >= 7) {
        uint32_t vbits = bch_type_number((uint32_t)ver);
        for (int i = 0; i < 18; ++i) {
            int8_t mod = (!test && ((vbits >> i) & 1u)) ? 1 : 0;
            grid[i / 3][(i % 3) + n - 11] = mod;
            grid[(i % 3) + n - 11][i / 3] = mod;
        }
    }

    /* Data mapping */
    int inc = -1;
    int row = n - 1;
    int bit_idx = 7;
    int byte_idx = 0;
    for (int col = n - 1; col > 0; col -= 2) {
        if (col == 6) col--;
        for (;;) {
            for (int c = 0; c < 2; ++c) {
                if (grid[row][col - c] == -1) {
                    bool dark = false;
                    if (byte_idx < cw_len) {
                        dark = ((codewords[byte_idx] >> bit_idx) & 1u) != 0u;
                    }
                    if (mask_cond(mask_pat, row, col - c)) dark = !dark;
                    grid[row][col - c] = dark ? 1 : 0;
                    bit_idx--;
                    if (bit_idx < 0) {
                        byte_idx++;
                        bit_idx = 7;
                    }
                }
            }
            row += inc;
            if (row < 0 || row >= n) {
                row -= inc;
                inc = -inc;
                break;
            }
        }
    }
}

static int qr_lost_point(int n, int8_t grid[CSG_QR_MAX_DIM][CSG_QR_MAX_DIM]) {
    int lost = 0;
    for (int r = 0; r < n; ++r) {
        bool prev = grid[r][0] == 1;
        int len = 0;
        for (int c = 0; c < n; ++c) {
            bool d = grid[r][c] == 1;
            if (d == prev) len++;
            else { if (len >= 5) lost += len - 2; len = 1; prev = d; }
        }
        if (len >= 5) lost += len - 2;
    }
    for (int c = 0; c < n; ++c) {
        bool prev = grid[0][c] == 1;
        int len = 0;
        for (int r = 0; r < n; ++r) {
            bool d = grid[r][c] == 1;
            if (d == prev) len++;
            else { if (len >= 5) lost += len - 2; len = 1; prev = d; }
        }
        if (len >= 5) lost += len - 2;
    }
    for (int r = 0; r < n - 1; ++r) {
        for (int c = 0; c < n - 1; ++c) {
            int cnt = (grid[r][c] == 1) + (grid[r+1][c] == 1) +
                      (grid[r][c+1] == 1) + (grid[r+1][c+1] == 1);
            if (cnt == 0 || cnt == 4) lost += 3;
        }
    }
    for (int r = 0; r < n; ++r) {
        for (int c = 0; c < n - 10; ++c) {
            bool b0 = grid[r][c]==1, b1 = grid[r][c+1]==1, b2 = grid[r][c+2]==1,
                 b3 = grid[r][c+3]==1, b4 = grid[r][c+4]==1, b5 = grid[r][c+5]==1,
                 b6 = grid[r][c+6]==1, b7 = grid[r][c+7]==1, b8 = grid[r][c+8]==1,
                 b9 = grid[r][c+9]==1, b10 = grid[r][c+10]==1;
            if (!b1 && b4 && !b5 && b6 && !b9 &&
                ((b0 && b2 && b3 && !b7 && !b8 && !b10) ||
                 (!b0 && !b2 && !b3 && b7 && b8 && b10))) {
                lost += 40;
            }
        }
    }
    for (int c = 0; c < n; ++c) {
        for (int r = 0; r < n - 10; ++r) {
            bool b0 = grid[r][c]==1, b1 = grid[r+1][c]==1, b2 = grid[r+2][c]==1,
                 b3 = grid[r+3][c]==1, b4 = grid[r+4][c]==1, b5 = grid[r+5][c]==1,
                 b6 = grid[r+6][c]==1, b7 = grid[r+7][c]==1, b8 = grid[r+8][c]==1,
                 b9 = grid[r+9][c]==1, b10 = grid[r+10][c]==1;
            if (!b1 && b4 && !b5 && b6 && !b9 &&
                ((b0 && b2 && b3 && !b7 && !b8 && !b10) ||
                 (!b0 && !b2 && !b3 && b7 && b8 && b10))) {
                lost += 40;
            }
        }
    }
    int dark = 0;
    for (int r = 0; r < n; ++r) {
        for (int c = 0; c < n; ++c) {
            if (grid[r][c] == 1) dark++;
        }
    }
    double pct = ((double)dark * 100.0) / (double)(n * n);
    double diff = pct - 50.0;
    if (diff < 0.0) diff = -diff;
    lost += ((int)(diff / 5.0)) * 10;
    return lost;
}

bool csg_qr_generate_matrix(
    const char *text,
    csg_qr_ec_level_t ec,
    int min_version,
    int forced_mask,
    csg_qr_matrix_t *out
) {
    if (!text || !out || min_version < 1 || min_version > (int)CSG_QR_MAX_VERSION) {
        return false;
    }
    if (forced_mask < -1 || forced_mask > 7) return false;
    qr_init_gf();

    qr_segments_t seg;
    segment_text(text, &seg);

    int ver = min_version;
    int eci = ec_index(ec);
    rs_spec_t sp = {0};
    int total_data = 0;
    while (ver <= (int)CSG_QR_MAX_VERSION) {
        sp = k_rs_table[(ver - 1) * 4 + eci];
        total_data = sp.c1 * sp.data1 + sp.c2 * sp.data2;
        if (segments_bit_len(&seg, ver) <= total_data * 8) break;
        ver++;
    }
    if (ver > (int)CSG_QR_MAX_VERSION) return false;

    qr_bitbuf_t bb;
    memset(&bb, 0, sizeof(bb));
    if (seg.has_byte) {
        bitbuf_put(&bb, 4u, 4);
        bitbuf_put(&bb, (uint32_t)seg.byte_len, byte_count_bits(ver));
        for (size_t i = 0u; i < seg.byte_len; ++i) {
            bitbuf_put(&bb, seg.byte_ptr[i], 8);
        }
    }
    if (seg.has_num) {
        bitbuf_put(&bb, 1u, 4);
        bitbuf_put(&bb, (uint32_t)seg.num_len, num_count_bits(ver));
        size_t i = 0u;
        while (i + 3u <= seg.num_len) {
            uint32_t v = (uint32_t)((seg.num_ptr[i]-'0')*100 + (seg.num_ptr[i+1]-'0')*10 + (seg.num_ptr[i+2]-'0'));
            bitbuf_put(&bb, v, 10);
            i += 3u;
        }
        size_t rem = seg.num_len - i;
        if (rem == 2u) {
            uint32_t v = (uint32_t)((seg.num_ptr[i]-'0')*10 + (seg.num_ptr[i+1]-'0'));
            bitbuf_put(&bb, v, 7);
        } else if (rem == 1u) {
            bitbuf_put(&bb, (uint32_t)(seg.num_ptr[i]-'0'), 4);
        }
    }

    int total_bits = total_data * 8;
    if (bb.bit_len + 4 <= total_bits) bitbuf_put(&bb, 0u, 4);
    while (bb.bit_len % 8 != 0) bitbuf_put(&bb, 0u, 1);
    while (bb.bit_len < total_bits) {
        bitbuf_put(&bb, 0xecu, 8);
        if (bb.bit_len >= total_bits) break;
        bitbuf_put(&bb, 0x11u, 8);
    }

    /* Split into RS blocks and interleave data + EC codewords */
    int n_blocks = sp.c1 + sp.c2;
    uint8_t dc_blocks[8][128];
    uint8_t ec_blocks[8][64];
    int dc_lens[8], ec_lens[8];
    int max_dc = 0, max_ec = 0, off = 0;

    for (int b = 0; b < n_blocks; ++b) {
        int dc_c = (b < sp.c1) ? sp.data1 : sp.data2;
        int tot_c = (b < sp.c1) ? sp.tot1 : sp.tot2;
        int ec_c = tot_c - dc_c;
        dc_lens[b] = dc_c;
        ec_lens[b] = ec_c;
        if (dc_c > max_dc) max_dc = dc_c;
        if (ec_c > max_ec) max_ec = ec_c;
        memcpy(dc_blocks[b], bb.buf + off, (size_t)dc_c);
        off += dc_c;
        rs_compute_ec(dc_blocks[b], dc_c, ec_c, ec_blocks[b]);
    }

    uint8_t codewords[512];
    int cw_len = 0;
    for (int i = 0; i < max_dc; ++i) {
        for (int b = 0; b < n_blocks; ++b) {
            if (i < dc_lens[b]) codewords[cw_len++] = dc_blocks[b][i];
        }
    }
    for (int i = 0; i < max_ec; ++i) {
        for (int b = 0; b < n_blocks; ++b) {
            if (i < ec_lens[b]) codewords[cw_len++] = ec_blocks[b][i];
        }
    }

    int8_t grid[CSG_QR_MAX_DIM][CSG_QR_MAX_DIM];
    int best_mask = forced_mask;
    if (best_mask < 0) {
        int min_lost = 0;
        best_mask = 0;
        for (int pat = 0; pat < 8; ++pat) {
            qr_make_impl(ver, ec, codewords, cw_len, true, pat, grid);
            int lp = qr_lost_point(ver * 4 + 17, grid);
            if (pat == 0 || lp < min_lost) {
                min_lost = lp;
                best_mask = pat;
            }
        }
    }
    qr_make_impl(ver, ec, codewords, cw_len, false, best_mask, grid);

    out->version = (uint8_t)ver;
    out->size = (uint8_t)(ver * 4 + 17);
    for (int r = 0; r < out->size; ++r) {
        for (int c = 0; c < out->size; ++c) {
            out->modules[r][c] = (grid[r][c] == 1) ? 1u : 0u;
        }
    }
    return true;
}

static const char k_passkey_icon_path[] =
    "M11 12 q-1.65 0 -2.81 -1.17 Q7.03 9.65 7.03 8 q0 -1.65 1.16 -2.82 "
    "Q9.35 4 11 4 q1.65 0 2.83 1.18 Q15 6.35 15 8 q0 1.65 -1.17 2.83 "
    "Q12.65 12 11 12 Z m7.25 9 L17 19.5 v-3.67 q-0.87 -0.32 -1.44 -1.09 "
    "Q15 13.98 15 13 q0 -1.25 0.88 -2.12 T18 10 q1.25 0 2.13 0.88 T21 13 "
    "q0 0.98 -0.56 1.74 q-0.56 0.76 -1.44 1.09 V16 l1 1 l-1 1 l1 1 Z "
    "M3 20 v-2.77 q0 -0.85 0.43 -1.57 q0.43 -0.72 1.18 -1.1 q1.27 -0.65 2.89 -1.1 "
    "Q9.1 13 11 13 q0.53 0 1.02 0.04 q0.5 0.04 1 0.11 q0.05 1.13 0.54 2.15 "
    "q0.49 1.02 1.44 1.68 V20 Z m15 -5.5 q0.63 0 1.06 -0.44 q0.44 -0.44 0.44 -1.06 "
    "q0 -0.62 -0.44 -1.06 Q18.63 11.5 18 11.5 q-0.63 0 -1.06 0.44 "
    "Q16.5 12.38 16.5 13 q0 0.62 0.44 1.06 q0.44 0.44 1.06 0.44 Z";

size_t csg_qr_render_svg(
    const char *text,
    const csg_qr_svg_options_t *opts,
    char *out_buf,
    size_t out_cap
) {
    if (!text || !out_buf || out_cap == 0u) return 0u;
    int size = (opts && opts->size > 0) ? opts->size : 240;
    int quiet = (opts && opts->quiet_zone >= 0) ? opts->quiet_zone : 0;
    bool passkey = opts ? opts->center_passkey_icon : true;
    csg_qr_ec_level_t ec = opts ? opts->ec : CSG_QR_EC_M;
    if (passkey && ec == CSG_QR_EC_L) return 0u;
    int min_ver = (opts && opts->min_version > 0) ? opts->min_version : (passkey ? 5 : 1);
    if (passkey && min_ver < 5) min_ver = 5;

    csg_qr_matrix_t mat;
    if (!csg_qr_generate_matrix(text, ec, min_ver, -1, &mat)) return 0u;

    int n = (int)mat.size;
    int dim = n + quiet * 2;
    int cut_start = (n - 10) / 2;
    int cut_end = cut_start + 11;

    size_t pos = 0u;
    int w = snprintf(
        out_buf + pos, out_cap - pos,
        "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"%d\" height=\"%d\" "
        "viewBox=\"0 0 %d %d\" role=\"img\" aria-label=\"Passkey QR code\">"
        "<rect width=\"%d\" height=\"%d\" fill=\"#ffffff\"/>"
        "<g fill=\"#000000\">",
        size, size, dim, dim, dim, dim
    );
    if (w < 0 || (size_t)w >= out_cap - pos) return 0u;
    pos += (size_t)w;

    for (int r = 0; r < n; ++r) {
        for (int c = 0; c < n; ++c) {
            if (!mat.modules[r][c]) continue;
            bool in_loc = (r <= 7 && (c <= 7 || c >= n - 8)) || (r >= n - 8 && c <= 7);
            bool in_cut = passkey && r >= cut_start && r < cut_end && c >= cut_start && c < cut_end;
            if (in_loc || in_cut) continue;
            w = snprintf(
                out_buf + pos, out_cap - pos,
                "<circle cx=\"%.1f\" cy=\"%.1f\" r=\"0.4\"/>",
                (double)(c + quiet) + 0.5, (double)(r + quiet) + 0.5
            );
            if (w < 0 || (size_t)w >= out_cap - pos) return 0u;
            pos += (size_t)w;
        }
    }

    const int locs[3][2] = {{quiet, quiet}, {quiet + n - 7, quiet}, {quiet, quiet + n - 7}};
    w = snprintf(out_buf + pos, out_cap - pos, "</g>");
    if (w < 0 || (size_t)w >= out_cap - pos) return 0u;
    pos += (size_t)w;

    for (int i = 0; i < 3; ++i) {
        int lx = locs[i][0], ly = locs[i][1];
        w = snprintf(
            out_buf + pos, out_cap - pos,
            "<rect x=\"%d\" y=\"%d\" width=\"7\" height=\"7\" rx=\"1\" ry=\"1\" fill=\"#000000\"/>"
            "<rect x=\"%d\" y=\"%d\" width=\"5\" height=\"5\" rx=\"1\" ry=\"1\" fill=\"#ffffff\"/>"
            "<rect x=\"%d\" y=\"%d\" width=\"3\" height=\"3\" rx=\"1\" ry=\"1\" fill=\"#000000\"/>",
            lx, ly, lx + 1, ly + 1, lx + 2, ly + 2
        );
        if (w < 0 || (size_t)w >= out_cap - pos) return 0u;
        pos += (size_t)w;
    }

    if (passkey) {
        double icon_off = (double)quiet + (double)(n - 10) / 2.0;
        w = snprintf(
            out_buf + pos, out_cap - pos,
            "<rect x=\"%d\" y=\"%d\" width=\"11\" height=\"11\" fill=\"#ffffff\"/>"
            "<g transform=\"translate(%.1f, %.1f) scale(0.416667)\">"
            "<path fill=\"#000000\" d=\"%s\"/></g>",
            quiet + cut_start, quiet + cut_start, icon_off, icon_off, k_passkey_icon_path
        );
        if (w < 0 || (size_t)w >= out_cap - pos) return 0u;
        pos += (size_t)w;
    }

    w = snprintf(out_buf + pos, out_cap - pos, "</svg>");
    if (w < 0 || (size_t)w >= out_cap - pos) return 0u;
    pos += (size_t)w;
    return pos;
}
