#include "hot/csg_hot_ansi.h"

#include <stdbool.h>

static void write_u32_le(uint8_t *p, uint32_t v) {
	p[0] = (uint8_t)(v & 0xFFu);
	p[1] = (uint8_t)((v >> 8) & 0xFFu);
	p[2] = (uint8_t)((v >> 16) & 0xFFu);
	p[3] = (uint8_t)((v >> 24) & 0xFFu);
}

static uint32_t pack_rgba(uint32_t r, uint32_t g, uint32_t b) {
	return ((r & 0xFFu) << 24) | ((g & 0xFFu) << 16) | ((b & 0xFFu) << 8) | 0xFFu;
}

static uint32_t ansi16_rgba(uint32_t idx) {
	static const uint32_t pal[16] = {
		0x4C4F56FFu, /* 0 black */
		0xE06C75FFu, /* 1 red */
		0x98C379FFu, /* 2 green */
		0xE5C07BFFu, /* 3 yellow */
		0x61AFEFFFu, /* 4 blue */
		0xC678DDFFu, /* 5 magenta */
		0x56B6C2FFu, /* 6 cyan */
		0xDCDFE4FFu, /* 7 white */
		0x7F848EFFu, /* 8 bright black */
		0xF2777AFFu, /* 9 bright red */
		0xA6E22EFFu, /* 10 bright green */
		0xFFD866FFu, /* 11 bright yellow */
		0x66D9EFFFu, /* 12 bright blue */
		0xDF85FFFFu, /* 13 bright magenta */
		0x70D6E0FFu, /* 14 bright cyan */
		0xFFFFFFFFu  /* 15 bright white */
	};
	return pal[idx & 15u];
}

static uint32_t ansi256_rgba(uint32_t idx) {
	if (idx < 16u) return ansi16_rgba(idx);
	if (idx >= 232u && idx <= 255u) {
		uint32_t g = 8u + (idx - 232u) * 10u;
		return pack_rgba(g, g, g);
	}
	uint32_t c = idx - 16u;
	uint32_t ri = c / 36u;
	uint32_t gi = (c / 6u) % 6u;
	uint32_t bi = c % 6u;
	static const uint32_t cube[6] = { 0u, 95u, 135u, 175u, 215u, 255u };
	return pack_rgba(cube[ri % 6u], cube[gi % 6u], cube[bi % 6u]);
}

static uint32_t count_utf16_units(const uint8_t *s, uint32_t len) {
	uint32_t units = 0u;
	uint32_t i = 0u;
	while (i < len) {
		uint8_t b = s[i];
		if (b < 0x80u) {
			units += 1u;
			i += 1u;
		} else if ((b & 0xE0u) == 0xC0u) {
			units += 1u;
			i += 2u;
		} else if ((b & 0xF0u) == 0xE0u) {
			units += 1u;
			i += 3u;
		} else if ((b & 0xF8u) == 0xF0u) {
			units += 2u;
			i += 4u;
		} else {
			units += 1u;
			i += 1u;
		}
	}
	return units;
}

typedef struct ansi_state {
	uint32_t fg_rgba;
	uint32_t bg_rgba;
	uint32_t style_flags;
	uint32_t fg_basic;
	uint32_t bg_basic;
} ansi_state_t;

static void apply_sgr_params(ansi_state_t *st, const uint32_t *params, uint32_t count) {
	if (count == 0u) {
		st->fg_rgba = 0u;
		st->bg_rgba = 0u;
		st->style_flags = 0u;
		st->fg_basic = 0u;
		st->bg_basic = 0u;
		return;
	}
	for (uint32_t i = 0u; i < count; ++i) {
		uint32_t c = params[i];
		if (c == 0u) {
			st->fg_rgba = 0u;
			st->bg_rgba = 0u;
			st->style_flags = 0u;
			st->fg_basic = 0u;
			st->bg_basic = 0u;
		} else if (c == 1u) {
			st->style_flags |= CSG_ANSI_FLAG_BOLD;
		} else if (c == 2u) {
			st->style_flags |= CSG_ANSI_FLAG_DIM;
		} else if (c == 3u) {
			st->style_flags |= CSG_ANSI_FLAG_ITALIC;
		} else if (c == 4u) {
			st->style_flags |= CSG_ANSI_FLAG_UNDERLINE;
		} else if (c == 7u) {
			st->style_flags |= CSG_ANSI_FLAG_INVERSE;
		} else if (c == 9u) {
			st->style_flags |= CSG_ANSI_FLAG_STRIKE;
		} else if (c == 22u) {
			st->style_flags &= ~(CSG_ANSI_FLAG_BOLD | CSG_ANSI_FLAG_DIM);
		} else if (c == 23u) {
			st->style_flags &= ~CSG_ANSI_FLAG_ITALIC;
		} else if (c == 24u) {
			st->style_flags &= ~CSG_ANSI_FLAG_UNDERLINE;
		} else if (c == 27u) {
			st->style_flags &= ~CSG_ANSI_FLAG_INVERSE;
		} else if (c == 29u) {
			st->style_flags &= ~CSG_ANSI_FLAG_STRIKE;
		} else if (c == 39u) {
			st->fg_rgba = 0u;
			st->fg_basic = 0u;
			st->style_flags &= ~CSG_ANSI_FLAG_FG_SET;
		} else if (c == 49u) {
			st->bg_rgba = 0u;
			st->bg_basic = 0u;
			st->style_flags &= ~CSG_ANSI_FLAG_BG_SET;
		} else if (c >= 30u && c <= 37u) {
			st->fg_rgba = ansi16_rgba(c - 30u);
			st->fg_basic = c;
			st->style_flags |= CSG_ANSI_FLAG_FG_SET;
		} else if (c >= 90u && c <= 97u) {
			st->fg_rgba = ansi16_rgba(8u + (c - 90u));
			st->fg_basic = c;
			st->style_flags |= CSG_ANSI_FLAG_FG_SET;
		} else if (c >= 40u && c <= 47u) {
			st->bg_rgba = ansi16_rgba(c - 40u);
			st->bg_basic = c;
			st->style_flags |= CSG_ANSI_FLAG_BG_SET;
		} else if (c >= 100u && c <= 107u) {
			st->bg_rgba = ansi16_rgba(8u + (c - 100u));
			st->bg_basic = c;
			st->style_flags |= CSG_ANSI_FLAG_BG_SET;
		} else if (c == 38u || c == 48u) {
			bool is_fg = (c == 38u);
			if (i + 2u < count && params[i + 1u] == 5u) {
				uint32_t rgba = ansi256_rgba(params[i + 2u] & 0xFFu);
				if (is_fg) {
					st->fg_rgba = rgba;
					st->fg_basic = 0u;
					st->style_flags |= CSG_ANSI_FLAG_FG_SET;
				} else {
					st->bg_rgba = rgba;
					st->bg_basic = 0u;
					st->style_flags |= CSG_ANSI_FLAG_BG_SET;
				}
				i += 2u;
			} else if (i + 4u < count && params[i + 1u] == 2u) {
				uint32_t rgba = pack_rgba(params[i + 2u], params[i + 3u], params[i + 4u]);
				if (is_fg) {
					st->fg_rgba = rgba;
					st->fg_basic = 0u;
					st->style_flags |= CSG_ANSI_FLAG_FG_SET;
				} else {
					st->bg_rgba = rgba;
					st->bg_basic = 0u;
					st->style_flags |= CSG_ANSI_FLAG_BG_SET;
				}
				i += 4u;
			}
		}
	}
}

static bool push_seg(csg_ansi_segment_t *segs, uint32_t *count, uint32_t cap,
                     uint32_t start, uint32_t len, const ansi_state_t *st) {
	if (len == 0u) return true;
	uint32_t flags = st->style_flags |
	                 ((st->fg_basic & 0xFFu) << CSG_ANSI_BASIC_FG_SHIFT) |
	                 ((st->bg_basic & 0xFFu) << CSG_ANSI_BASIC_BG_SHIFT);
	if (*count > 0u) {
		csg_ansi_segment_t *prev = &segs[*count - 1u];
		if (prev->start + prev->len == start &&
		    prev->fg_rgba == st->fg_rgba &&
		    prev->bg_rgba == st->bg_rgba &&
		    prev->flags == flags) {
			prev->len += len;
			return true;
		}
	}
	if (*count >= cap) return false;
	csg_ansi_segment_t *cur = &segs[*count];
	cur->start = start;
	cur->len = len;
	cur->fg_rgba = st->fg_rgba;
	cur->bg_rgba = st->bg_rgba;
	cur->flags = flags;
	(*count)++;
	return true;
}

uint32_t csg_hot_parse_ansi_buf(const uint8_t *in, uint32_t in_len,
                                uint8_t *out, uint32_t out_cap) {
	if (!out || out_cap < 4u) return 0u;
	if (!in || in_len == 0u) {
		write_u32_le(out, 0u);
		return 4u;
	}

	csg_ansi_segment_t *segs = (csg_ansi_segment_t *)(void *)(out + 4u);
	uint32_t seg_cap = (out_cap - 4u) / (uint32_t)sizeof(csg_ansi_segment_t);
	uint32_t seg_count = 0u;

	ansi_state_t st;
	st.fg_rgba = 0u;
	st.bg_rgba = 0u;
	st.style_flags = 0u;
	st.fg_basic = 0u;
	st.bg_basic = 0u;

	uint32_t i = 0u;
	uint32_t utf16_pos = 0u;
	uint32_t run_start_byte = 0u;
	uint32_t run_start_u16 = 0u;

	while (i < in_len) {
		if (in[i] == 0x1Bu && i + 1u < in_len) {
			/* Flush preceding text run. */
			if (i > run_start_byte) {
				uint32_t ulen = utf16_pos - run_start_u16;
				if (!push_seg(segs, &seg_count, seg_cap, run_start_u16, ulen, &st)) {
					return 0u;
				}
			}
			uint8_t next = in[i + 1u];
			if (next == ']') {
				/* OSC: ESC ] ... (BEL | ESC \) */
				uint32_t j = i + 2u;
				bool found = false;
				while (j < in_len) {
					if (in[j] == 0x07u) {
						j += 1u;
						found = true;
						break;
					}
					if (in[j] == 0x1Bu && j + 1u < in_len && in[j + 1u] == '\\') {
						j += 2u;
						found = true;
						break;
					}
					if (in[j] == 0x1Bu) break;
					j++;
				}
				if (found) {
					utf16_pos += count_utf16_units(in + i, j - i);
					i = j;
					run_start_byte = i;
					run_start_u16 = utf16_pos;
					continue;
				}
			} else if (next == '[') {
				/* CSI: ESC [ [0-9;?]* [A-Za-z] */
				uint32_t j = i + 2u;
				bool has_qmark = false;
				while (j < in_len &&
				       ((in[j] >= '0' && in[j] <= '9') || in[j] == ';' || in[j] == '?')) {
					if (in[j] == '?') has_qmark = true;
					j++;
				}
				if (j < in_len && ((in[j] >= 'A' && in[j] <= 'Z') ||
				                   (in[j] >= 'a' && in[j] <= 'z'))) {
					uint8_t final = in[j];
					if (final == 'm' && !has_qmark) {
						uint32_t params[24];
						uint32_t pcount = 0u;
						uint32_t p = i + 2u;
						if (p == j) {
							params[pcount++] = 0u;
						} else {
							while (p < j && pcount < 24u) {
								uint32_t val = 0u;
								bool has_dig = false;
								while (p < j && in[p] >= '0' && in[p] <= '9') {
									val = val * 10u + (uint32_t)(in[p] - '0');
									has_dig = true;
									p++;
								}
								params[pcount++] = has_dig ? val : 0u;
								if (p < j && in[p] == ';') p++;
								else break;
							}
						}
						apply_sgr_params(&st, params, pcount);
					}
					uint32_t seq_end = j + 1u;
					utf16_pos += count_utf16_units(in + i, seq_end - i);
					i = seq_end;
					run_start_byte = i;
					run_start_u16 = utf16_pos;
					continue;
				}
			}
			/* Unrecognized ESC sequence: emit the ESC byte literally. */
			run_start_byte = i;
			run_start_u16 = utf16_pos;
			utf16_pos += 1u;
			i += 1u;
			continue;
		}
		uint8_t b = in[i];
		if (b < 0x80u) {
			uint32_t start = i++;
			while (i < in_len && in[i] < 0x80u && in[i] != 0x1Bu) i++;
			utf16_pos += (i - start);
		} else if ((b & 0xE0u) == 0xC0u && i + 1u < in_len) {
			utf16_pos += 1u;
			i += 2u;
		} else if ((b & 0xF0u) == 0xE0u && i + 2u < in_len) {
			utf16_pos += 1u;
			i += 3u;
		} else if ((b & 0xF8u) == 0xF0u && i + 3u < in_len) {
			utf16_pos += 2u;
			i += 4u;
		} else {
			utf16_pos += 1u;
			i += 1u;
		}
	}

	if (i > run_start_byte) {
		uint32_t ulen = utf16_pos - run_start_u16;
		if (!push_seg(segs, &seg_count, seg_cap, run_start_u16, ulen, &st)) {
			return 0u;
		}
	}

	write_u32_le(out, seg_count);
	return 4u + seg_count * (uint32_t)sizeof(csg_ansi_segment_t);
}
