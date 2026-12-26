#ifndef CSG_JSON_VALIDATE_H
#define CSG_JSON_VALIDATE_H

#include <stdbool.h>
#include <stddef.h>
#include <string.h>

typedef struct {
	const char *buf;
	size_t len;
	size_t pos;
} csg_json_val_cur_t;

static inline void csg_json_skip_ws(csg_json_val_cur_t *cur) {
	while (cur->pos < cur->len) {
		char c = cur->buf[cur->pos];
		if (c == ' ' || c == '\t' || c == '\r' || c == '\n') {
			cur->pos++;
		} else {
			break;
		}
	}
}

static inline bool csg_json_is_hex(char c) {
	return (c >= '0' && c <= '9') ||
	       (c >= 'a' && c <= 'f') ||
	       (c >= 'A' && c <= 'F');
}

static inline bool csg_json_parse_string(csg_json_val_cur_t *cur) {
	if (cur->pos >= cur->len || cur->buf[cur->pos] != '"') return false;
	cur->pos++;
	while (cur->pos < cur->len) {
		unsigned char c = (unsigned char)cur->buf[cur->pos++];
		if (c == '"') return true;
		if (c < 0x20u) return false;
		if (c == '\\') {
			if (cur->pos >= cur->len) return false;
			char esc = cur->buf[cur->pos++];
			if (esc == '"' || esc == '\\' || esc == '/' ||
			    esc == 'b' || esc == 'f' || esc == 'n' ||
			    esc == 'r' || esc == 't') {
				continue;
			}
			if (esc == 'u') {
				if (cur->pos + 4u > cur->len) return false;
				for (size_t k = 0u; k < 4u; k++) {
					if (!csg_json_is_hex(cur->buf[cur->pos + k])) return false;
				}
				cur->pos += 4u;
				continue;
			}
			return false;
		}
	}
	return false;
}

static inline bool csg_json_parse_number(csg_json_val_cur_t *cur) {
	if (cur->pos < cur->len && cur->buf[cur->pos] == '-') {
		cur->pos++;
	}
	if (cur->pos >= cur->len) return false;
	if (cur->buf[cur->pos] == '0') {
		cur->pos++;
	} else if (cur->buf[cur->pos] >= '1' && cur->buf[cur->pos] <= '9') {
		cur->pos++;
		while (cur->pos < cur->len && cur->buf[cur->pos] >= '0' && cur->buf[cur->pos] <= '9') {
			cur->pos++;
		}
	} else {
		return false;
	}
	if (cur->pos < cur->len && cur->buf[cur->pos] == '.') {
		cur->pos++;
		if (cur->pos >= cur->len || cur->buf[cur->pos] < '0' || cur->buf[cur->pos] > '9') {
			return false;
		}
		while (cur->pos < cur->len && cur->buf[cur->pos] >= '0' && cur->buf[cur->pos] <= '9') {
			cur->pos++;
		}
	}
	if (cur->pos < cur->len && (cur->buf[cur->pos] == 'e' || cur->buf[cur->pos] == 'E')) {
		cur->pos++;
		if (cur->pos < cur->len && (cur->buf[cur->pos] == '+' || cur->buf[cur->pos] == '-')) {
			cur->pos++;
		}
		if (cur->pos >= cur->len || cur->buf[cur->pos] < '0' || cur->buf[cur->pos] > '9') {
			return false;
		}
		while (cur->pos < cur->len && cur->buf[cur->pos] >= '0' && cur->buf[cur->pos] <= '9') {
			cur->pos++;
		}
	}
	return true;
}

static inline bool csg_json_parse_value(csg_json_val_cur_t *cur, unsigned int depth);

static inline bool csg_json_parse_array(csg_json_val_cur_t *cur, unsigned int depth) {
	if (depth >= 64u || cur->pos >= cur->len || cur->buf[cur->pos] != '[') return false;
	cur->pos++;
	csg_json_skip_ws(cur);
	if (cur->pos < cur->len && cur->buf[cur->pos] == ']') {
		cur->pos++;
		return true;
	}
	for (;;) {
		if (!csg_json_parse_value(cur, depth + 1u)) return false;
		csg_json_skip_ws(cur);
		if (cur->pos >= cur->len) return false;
		if (cur->buf[cur->pos] == ']') {
			cur->pos++;
			return true;
		}
		if (cur->buf[cur->pos] != ',') return false;
		cur->pos++;
		csg_json_skip_ws(cur);
	}
}

static inline bool csg_json_parse_object(csg_json_val_cur_t *cur, unsigned int depth) {
	if (depth >= 64u || cur->pos >= cur->len || cur->buf[cur->pos] != '{') return false;
	cur->pos++;
	csg_json_skip_ws(cur);
	if (cur->pos < cur->len && cur->buf[cur->pos] == '}') {
		cur->pos++;
		return true;
	}
	for (;;) {
		if (!csg_json_parse_string(cur)) return false;
		csg_json_skip_ws(cur);
		if (cur->pos >= cur->len || cur->buf[cur->pos] != ':') return false;
		cur->pos++;
		csg_json_skip_ws(cur);
		if (!csg_json_parse_value(cur, depth + 1u)) return false;
		csg_json_skip_ws(cur);
		if (cur->pos >= cur->len) return false;
		if (cur->buf[cur->pos] == '}') {
			cur->pos++;
			return true;
		}
		if (cur->buf[cur->pos] != ',') return false;
		cur->pos++;
		csg_json_skip_ws(cur);
	}
}

static inline bool csg_json_parse_value(csg_json_val_cur_t *cur, unsigned int depth) {
	if (depth > 64u) return false;
	csg_json_skip_ws(cur);
	if (cur->pos >= cur->len) return false;
	char c = cur->buf[cur->pos];
	if (c == '{') return csg_json_parse_object(cur, depth);
	if (c == '[') return csg_json_parse_array(cur, depth);
	if (c == '"') return csg_json_parse_string(cur);
	if (c == '-' || (c >= '0' && c <= '9')) return csg_json_parse_number(cur);
	if (c == 't' && cur->pos + 4u <= cur->len && memcmp(cur->buf + cur->pos, "true", 4u) == 0) {
		cur->pos += 4u;
		return true;
	}
	if (c == 'f' && cur->pos + 5u <= cur->len && memcmp(cur->buf + cur->pos, "false", 5u) == 0) {
		cur->pos += 5u;
		return true;
	}
	if (c == 'n' && cur->pos + 4u <= cur->len && memcmp(cur->buf + cur->pos, "null", 4u) == 0) {
		cur->pos += 4u;
		return true;
	}
	return false;
}

static inline bool csg_json_is_complete_container(const char *buf, size_t len) {
	if (!buf || len == 0u) return false;
	for (size_t i = 0u; i < len; i++) {
		if (buf[i] == '\0') return false;
	}
	csg_json_val_cur_t cur = { buf, len, 0u };
	csg_json_skip_ws(&cur);
	if (cur.pos >= cur.len) return false;
	char first = cur.buf[cur.pos];
	bool ok = false;
	if (first == '{') {
		ok = csg_json_parse_object(&cur, 0u);
	} else if (first == '[') {
		ok = csg_json_parse_array(&cur, 0u);
	} else {
		return false;
	}
	if (!ok) return false;
	csg_json_skip_ws(&cur);
	return cur.pos == cur.len;
}

#endif /* CSG_JSON_VALIDATE_H */
