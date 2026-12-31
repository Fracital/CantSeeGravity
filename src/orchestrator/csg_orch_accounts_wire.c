#include "orchestrator/csg_orch_accounts_wire.h"

#include <errno.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct json_cursor {
	const char *buf;
	size_t      len;
	size_t      pos;
	char        err[CSG_ACCT_WIRE_ERR_MAX];
} json_cursor_t;

static void set_err(char *dst, size_t cap, const char *msg) {
	if (!dst || cap == 0u) return;
	if (!msg) {
		dst[0] = '\0';
		return;
	}
	size_t n = strlen(msg);
	if (n >= cap) n = cap - 1u;
	memcpy(dst, msg, n);
	dst[n] = '\0';
}

static void copy_cstr(char *dst, size_t cap, const char *src) {
	if (!dst || cap == 0u) return;
	if (!src) {
		dst[0] = '\0';
		return;
	}
	size_t n = strlen(src);
	if (n >= cap) n = cap - 1u;
	memcpy(dst, src, n);
	dst[n] = '\0';
}

static const char *trim_ascii_ws(char *s) {
	if (!s) return "";
	while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') s++;
	size_t n = strlen(s);
	while (n > 0u) {
		char ch = s[n - 1u];
		if (ch == ' ' || ch == '\t' || ch == '\r' || ch == '\n') {
			s[--n] = '\0';
		} else {
			break;
		}
	}
	return s;
}

static bool reason_list_contains(const char *joined, const char *item) {
	if (!joined || !item || item[0] == '\0') return false;
	size_t item_len = strlen(item);
	const char *p = joined;
	while (*p != '\0') {
		const char *sep = strstr(p, "; ");
		size_t seg_len = sep ? (size_t)(sep - p) : strlen(p);
		if (seg_len == item_len && memcmp(p, item, item_len) == 0) {
			return true;
		}
		if (!sep) break;
		p = sep + 2;
	}
	return false;
}

static void append_expired_reason(char *dst, size_t cap, char *raw) {
	if (!dst || cap == 0u || !raw) return;
	const char *trimmed = trim_ascii_ws(raw);
	if (trimmed[0] == '\0') return;
	if (reason_list_contains(dst, trimmed)) return;
	size_t cur = strlen(dst);
	if (cur + 1u >= cap) return;
	if (cur > 0u) {
		if (cur + 3u >= cap) return;
		dst[cur++] = ';';
		dst[cur++] = ' ';
	}
	size_t n = strlen(trimmed);
	size_t rem = cap - 1u - cur;
	if (n > rem) n = rem;
	memcpy(dst + cur, trimmed, n);
	dst[cur + n] = '\0';
}

static void fail_at(json_cursor_t *c, const char *msg) {
	if (c->err[0] == '\0') {
		snprintf(c->err, sizeof(c->err), "%s at offset %zu", msg, c->pos);
	}
}

static void skip_ws(json_cursor_t *c) {
	while (c->pos < c->len) {
		char ch = c->buf[c->pos];
		if (ch == ' ' || ch == '\t' || ch == '\r' || ch == '\n') {
			c->pos++;
		} else {
			break;
		}
	}
}

static bool match_char(json_cursor_t *c, char expected) {
	skip_ws(c);
	if (c->pos < c->len && c->buf[c->pos] == expected) {
		c->pos++;
		return true;
	}
	return false;
}

static bool match_lit(json_cursor_t *c, const char *lit) {
	skip_ws(c);
	size_t n = strlen(lit);
	if (c->pos + n <= c->len && memcmp(c->buf + c->pos, lit, n) == 0) {
		c->pos += n;
		return true;
	}
	return false;
}

static int hex_val(char ch) {
	if (ch >= '0' && ch <= '9') return (int)(ch - '0');
	if (ch >= 'a' && ch <= 'f') return 10 + (int)(ch - 'a');
	if (ch >= 'A' && ch <= 'F') return 10 + (int)(ch - 'A');
	return -1;
}

static void append_utf8(char *out, size_t cap, size_t *out_len, uint32_t cp) {
	if (!out || cap == 0u || !out_len) return;
	if (cp <= 0x7Fu) {
		if (*out_len + 1u < cap) out[(*out_len)++] = (char)cp;
	} else if (cp <= 0x7FFu) {
		if (*out_len + 2u < cap) {
			out[(*out_len)++] = (char)(0xC0u | (cp >> 6u));
			out[(*out_len)++] = (char)(0x80u | (cp & 0x3Fu));
		}
	} else if (cp <= 0xFFFFu) {
		if (*out_len + 3u < cap) {
			out[(*out_len)++] = (char)(0xE0u | (cp >> 12u));
			out[(*out_len)++] = (char)(0x80u | ((cp >> 6u) & 0x3Fu));
			out[(*out_len)++] = (char)(0x80u | (cp & 0x3Fu));
		}
	} else if (cp <= 0x10FFFFu) {
		if (*out_len + 4u < cap) {
			out[(*out_len)++] = (char)(0xF0u | (cp >> 18u));
			out[(*out_len)++] = (char)(0x80u | ((cp >> 12u) & 0x3Fu));
			out[(*out_len)++] = (char)(0x80u | ((cp >> 6u) & 0x3Fu));
			out[(*out_len)++] = (char)(0x80u | (cp & 0x3Fu));
		}
	}
}

static bool parse_hex4(json_cursor_t *c, uint32_t *out) {
	if (c->pos + 4u > c->len) return false;
	uint32_t v = 0u;
	for (size_t i = 0u; i < 4u; i++) {
		int d = hex_val(c->buf[c->pos + i]);
		if (d < 0) return false;
		v = (v << 4u) | (uint32_t)d;
	}
	c->pos += 4u;
	*out = v;
	return true;
}

static bool parse_string(json_cursor_t *c, char *out, size_t out_cap) {
	skip_ws(c);
	if (c->pos >= c->len || c->buf[c->pos] != '"') {
		fail_at(c, "expected string");
		return false;
	}
	c->pos++;
	size_t wp = 0u;
	while (c->pos < c->len) {
		unsigned char ch = (unsigned char)c->buf[c->pos++];
		if (ch == '"') {
			if (out && out_cap > 0u) out[wp] = '\0';
			return true;
		}
		if (ch < 0x20u) {
			fail_at(c, "unescaped control character in string");
			return false;
		}
		if (ch == '\\') {
			if (c->pos >= c->len) {
				fail_at(c, "truncated escape sequence");
				return false;
			}
			char esc = c->buf[c->pos++];
			char decoded = 0;
			switch (esc) {
			case '"':  decoded = '"';  break;
			case '\\': decoded = '\\'; break;
			case '/':  decoded = '/';  break;
			case 'b':  decoded = '\b'; break;
			case 'f':  decoded = '\f'; break;
			case 'n':  decoded = '\n'; break;
			case 'r':  decoded = '\r'; break;
			case 't':  decoded = '\t'; break;
			case 'u': {
				uint32_t cp = 0u;
				if (!parse_hex4(c, &cp)) {
					fail_at(c, "invalid unicode escape");
					return false;
				}
				if (cp >= 0xD800u && cp <= 0xDBFFu) {
					if (c->pos + 2u <= c->len && c->buf[c->pos] == '\\' && c->buf[c->pos + 1u] == 'u') {
						c->pos += 2u;
						uint32_t lo = 0u;
						if (!parse_hex4(c, &lo) || lo < 0xDC00u || lo > 0xDFFFu) {
							fail_at(c, "invalid surrogate pair");
							return false;
						}
						cp = 0x10000u + (((cp - 0xD800u) << 10u) | (lo - 0xDC00u));
					} else {
						fail_at(c, "unpaired high surrogate");
						return false;
					}
				}
				if (out && out_cap > 0u) append_utf8(out, out_cap, &wp, cp);
				continue;
			}
			default:
				fail_at(c, "invalid escape sequence");
				return false;
			}
			if (out && out_cap > 0u && wp + 1u < out_cap) out[wp++] = decoded;
		} else {
			if (out && out_cap > 0u && wp + 1u < out_cap) out[wp++] = (char)ch;
		}
	}
	fail_at(c, "unterminated string");
	return false;
}

static bool parse_number_token(json_cursor_t *c, char *out, size_t out_cap) {
	skip_ws(c);
	size_t start = c->pos;
	if (c->pos < c->len && c->buf[c->pos] == '-') c->pos++;
	if (c->pos >= c->len) {
		fail_at(c, "expected number");
		return false;
	}
	if (c->buf[c->pos] == '0') {
		c->pos++;
	} else if (c->buf[c->pos] >= '1' && c->buf[c->pos] <= '9') {
		while (c->pos < c->len && c->buf[c->pos] >= '0' && c->buf[c->pos] <= '9') c->pos++;
	} else {
		fail_at(c, "invalid number");
		return false;
	}
	if (c->pos < c->len && c->buf[c->pos] == '.') {
		c->pos++;
		size_t frac_start = c->pos;
		while (c->pos < c->len && c->buf[c->pos] >= '0' && c->buf[c->pos] <= '9') c->pos++;
		if (c->pos == frac_start) {
			fail_at(c, "invalid fractional number");
			return false;
		}
	}
	if (c->pos < c->len && (c->buf[c->pos] == 'e' || c->buf[c->pos] == 'E')) {
		c->pos++;
		if (c->pos < c->len && (c->buf[c->pos] == '+' || c->buf[c->pos] == '-')) c->pos++;
		size_t exp_start = c->pos;
		while (c->pos < c->len && c->buf[c->pos] >= '0' && c->buf[c->pos] <= '9') c->pos++;
		if (c->pos == exp_start) {
			fail_at(c, "invalid exponent");
			return false;
		}
	}
	size_t n = c->pos - start;
	if (out && out_cap > 0u) {
		if (n >= out_cap) n = out_cap - 1u;
		memcpy(out, c->buf + start, n);
		out[n] = '\0';
	}
	return true;
}

static bool parse_bool(json_cursor_t *c, bool *out) {
	if (match_lit(c, "true")) {
		*out = true;
		return true;
	}
	if (match_lit(c, "false")) {
		*out = false;
		return true;
	}
	fail_at(c, "expected boolean");
	return false;
}

static bool parse_i64(json_cursor_t *c, int64_t *out) {
	char tok[64];
	if (!parse_number_token(c, tok, sizeof(tok))) return false;
	char *endp = NULL;
	errno = 0;
	long long v = strtoll(tok, &endp, 10);
	if (errno != 0 || !endp || *endp != '\0') {
		double d = strtod(tok, &endp);
		if (!endp || *endp != '\0') {
			fail_at(c, "invalid integer");
			return false;
		}
		*out = (int64_t)d;
		return true;
	}
	*out = (int64_t)v;
	return true;
}

static bool parse_u64(json_cursor_t *c, uint64_t *out) {
	char tok[64];
	if (!parse_number_token(c, tok, sizeof(tok))) return false;
	if (tok[0] == '-') {
		*out = 0u;
		return true;
	}
	char *endp = NULL;
	errno = 0;
	unsigned long long v = strtoull(tok, &endp, 10);
	if (errno != 0 || !endp || *endp != '\0') {
		fail_at(c, "invalid unsigned integer");
		return false;
	}
	*out = (uint64_t)v;
	return true;
}

static bool parse_double(json_cursor_t *c, double *out) {
	char tok[64];
	if (!parse_number_token(c, tok, sizeof(tok))) return false;
	char *endp = NULL;
	errno = 0;
	double v = strtod(tok, &endp);
	if (errno == ERANGE || !endp || *endp != '\0') {
		fail_at(c, "invalid floating-point number");
		return false;
	}
	*out = v;
	return true;
}

static bool skip_value(json_cursor_t *c, int depth) {
	if (depth > 32) {
		fail_at(c, "nesting depth exceeded");
		return false;
	}
	skip_ws(c);
	if (c->pos >= c->len) {
		fail_at(c, "unexpected end of input");
		return false;
	}
	char ch = c->buf[c->pos];
	if (ch == '"') {
		return parse_string(c, NULL, 0u);
	}
	if (ch == '{') {
		c->pos++;
		if (match_char(c, '}')) return true;
		for (;;) {
			if (!parse_string(c, NULL, 0u)) return false;
			if (!match_char(c, ':')) {
				fail_at(c, "expected ':'");
				return false;
			}
			if (!skip_value(c, depth + 1)) return false;
			if (match_char(c, '}')) return true;
			if (!match_char(c, ',')) {
				fail_at(c, "expected ',' or '}'");
				return false;
			}
		}
	}
	if (ch == '[') {
		c->pos++;
		if (match_char(c, ']')) return true;
		for (;;) {
			if (!skip_value(c, depth + 1)) return false;
			if (match_char(c, ']')) return true;
			if (!match_char(c, ',')) {
				fail_at(c, "expected ',' or ']'");
				return false;
			}
		}
	}
	if (ch == 't') {
		if (!match_lit(c, "true")) { fail_at(c, "invalid token"); return false; }
		return true;
	}
	if (ch == 'f') {
		if (!match_lit(c, "false")) { fail_at(c, "invalid token"); return false; }
		return true;
	}
	if (ch == 'n') {
		if (!match_lit(c, "null")) { fail_at(c, "invalid token"); return false; }
		return true;
	}
	if (ch == '-' || (ch >= '0' && ch <= '9')) {
		return parse_number_token(c, NULL, 0u);
	}
	fail_at(c, "unexpected token");
	return false;
}

static csg_account_role_t parse_role_name(const char *s) {
	if (s && strcmp(s, "primary") == 0) return CSG_ROLE_PRIMARY;
	return CSG_ROLE_ROTATION;
}

static csg_account_state_t parse_state_name(const char *s) {
	if (!s || !s[0]) return CSG_ACCT_ACTIVE;
	if (strcmp(s, "active") == 0) return CSG_ACCT_ACTIVE;
	if (strcmp(s, "cooldown") == 0) return CSG_ACCT_COOLDOWN;
	if (strcmp(s, "quota_exhausted") == 0) return CSG_ACCT_QUOTA_EXHAUSTED;
	if (strcmp(s, "auth_expired") == 0) return CSG_ACCT_AUTH_EXPIRED;
	if (strcmp(s, "disabled") == 0) return CSG_ACCT_DISABLED;
	return CSG_ACCT_ACTIVE;
}

static bool key_eq(const char *k, const char *camel, const char *snake) {
	if (strcmp(k, camel) == 0) return true;
	if (snake && strcmp(k, snake) == 0) return true;
	return false;
}

static bool parse_quota_obj(json_cursor_t *c, csg_model_quota_t *q) {
	memset(q, 0, sizeof(*q));
	q->remaining_pct = 100.0;
	if (!match_char(c, '{')) {
		fail_at(c, "expected quota object");
		return false;
	}
	if (match_char(c, '}')) return true;
	for (;;) {
		char key[64];
		if (!parse_string(c, key, sizeof(key))) return false;
		if (!match_char(c, ':')) {
			fail_at(c, "expected ':' after quota key");
			return false;
		}
		if (key_eq(key, "modelId", "model_id")) {
			if (!parse_string(c, q->model_id, sizeof(q->model_id))) return false;
		} else if (key_eq(key, "displayName", "display_name")) {
			if (!parse_string(c, q->display_name, sizeof(q->display_name))) return false;
		} else if (key_eq(key, "tier", "tier_label")) {
			if (!parse_string(c, q->tier_label, sizeof(q->tier_label))) return false;
		} else if (key_eq(key, "remainingPct", "remaining_pct")) {
			if (!parse_double(c, &q->remaining_pct)) return false;
		} else if (key_eq(key, "used", "used_requests")) {
			uint64_t v = 0u;
			if (!parse_u64(c, &v)) return false;
			q->used_requests = (v > UINT32_MAX) ? UINT32_MAX : (uint32_t)v;
		} else if (key_eq(key, "limit", "limit_requests")) {
			uint64_t v = 0u;
			if (!parse_u64(c, &v)) return false;
			q->limit_requests = (v > UINT32_MAX) ? UINT32_MAX : (uint32_t)v;
		} else if (key_eq(key, "resetEpochSec", "reset_epoch_sec")) {
			if (!parse_i64(c, &q->reset_epoch_sec)) return false;
		} else if (key_eq(key, "bankedReset", "banked_reset_available")) {
			if (!parse_bool(c, &q->banked_reset_available)) return false;
		} else if (key_eq(key, "isNew", "is_new")) {
			if (!parse_bool(c, &q->is_new)) return false;
		} else if (key_eq(key, "isOrchestrator", "is_orchestrator")) {
			if (!parse_bool(c, &q->is_orchestrator)) return false;
		} else {
			if (!skip_value(c, 2)) return false;
		}
		if (match_char(c, '}')) return true;
		if (!match_char(c, ',')) {
			fail_at(c, "expected ',' or '}' in quota object");
			return false;
		}
	}
}

static bool parse_account_obj(
	json_cursor_t *c,
	csg_account_store_t *store,
	char *expired_reasons,
	size_t expired_reasons_cap
) {
	if (!match_char(c, '{')) {
		fail_at(c, "expected account object");
		return false;
	}
	csg_account_t tmp;
	memset(&tmp, 0, sizeof(tmp));
	tmp.role = CSG_ROLE_ROTATION;
	tmp.state = CSG_ACCT_ACTIVE;
	bool has_tier = false;
	char acct_expired_reason[CSG_ACCT_WIRE_REASON_MAX];
	acct_expired_reason[0] = '\0';

	if (!match_char(c, '}')) {
		for (;;) {
			char key[64];
			if (!parse_string(c, key, sizeof(key))) return false;
			if (!match_char(c, ':')) {
				fail_at(c, "expected ':' after account key");
				return false;
			}
			if (key_eq(key, "id", NULL)) {
				if (!parse_string(c, tmp.id, sizeof(tmp.id))) return false;
			} else if (key_eq(key, "email", NULL)) {
				if (!parse_string(c, tmp.email, sizeof(tmp.email))) return false;
			} else if (key_eq(key, "displayName", "display_name")) {
				if (!parse_string(c, tmp.display_name, sizeof(tmp.display_name))) return false;
			} else if (key_eq(key, "label", NULL)) {
				if (!parse_string(c, tmp.label, sizeof(tmp.label))) return false;
			} else if (key_eq(key, "provider", NULL)) {
				if (!parse_string(c, tmp.provider, sizeof(tmp.provider))) return false;
			} else if (key_eq(key, "planTier", "plan_tier")) {
				if (!parse_string(c, tmp.plan_tier, sizeof(tmp.plan_tier))) return false;
				has_tier = true;
			} else if (key_eq(key, "tokenFingerprint", "token_fingerprint")) {
				if (!parse_string(c, tmp.token_fingerprint, sizeof(tmp.token_fingerprint))) return false;
			} else if (key_eq(key, "role", NULL)) {
				char rbuf[32];
				if (!parse_string(c, rbuf, sizeof(rbuf))) return false;
				tmp.role = parse_role_name(rbuf);
			} else if (key_eq(key, "state", NULL)) {
				char sbuf[32];
				if (!parse_string(c, sbuf, sizeof(sbuf))) return false;
				tmp.state = parse_state_name(sbuf);
			} else if (key_eq(key, "authExpiredReason", "auth_expired_reason")) {
				if (!parse_string(c, acct_expired_reason, sizeof(acct_expired_reason))) return false;
			} else if (key_eq(key, "isGcpTos", "is_gcp_tos")) {
				if (!parse_bool(c, &tmp.is_gcp_tos)) return false;
			} else if (key_eq(key, "flexCreditsRemaining", "flex_credits_remaining")) {
				if (!parse_double(c, &tmp.flex_credits_remaining)) return false;
			} else if (key_eq(key, "cooldownUntilSec", "cooldown_until_sec")) {
				if (!parse_i64(c, &tmp.cooldown_until_sec)) return false;
			} else if (key_eq(key, "lastUsedSec", "last_used_sec")) {
				if (!parse_i64(c, &tmp.last_used_sec)) return false;
			} else if (key_eq(key, "requestCount", "request_count")) {
				if (!parse_u64(c, &tmp.request_count)) return false;
			} else if (key_eq(key, "errorCount", "error_count")) {
				if (!parse_u64(c, &tmp.error_count)) return false;
			} else if (key_eq(key, "quotas", NULL)) {
				if (!match_char(c, '[')) {
					fail_at(c, "expected quotas array");
					return false;
				}
				if (!match_char(c, ']')) {
					for (;;) {
						csg_model_quota_t q;
						if (!parse_quota_obj(c, &q)) return false;
						if (q.model_id[0] != '\0') {
							(void)csg_account_upsert_quota(&tmp, &q);
						}
						if (match_char(c, ']')) break;
						if (!match_char(c, ',')) {
							fail_at(c, "expected ',' or ']' in quotas array");
							return false;
						}
					}
				}
			} else {
				/* Unknown fields (including any unexpected keys) are skipped without storing. */
				if (!skip_value(c, 1)) return false;
			}
			if (match_char(c, '}')) break;
			if (!match_char(c, ',')) {
				fail_at(c, "expected ',' or '}' in account object");
				return false;
			}
		}
	}

	if (tmp.id[0] == '\0' || tmp.email[0] == '\0') {
		fail_at(c, "account entry missing required id or email");
		return false;
	}

	int idx = -1;
	if (!csg_accounts_add(
			store,
			tmp.id,
			tmp.email,
			tmp.display_name[0] ? tmp.display_name : tmp.email,
			tmp.label[0] ? tmp.label : NULL,
			tmp.provider[0] ? tmp.provider : NULL,
			tmp.role,
			&idx)) {
		fail_at(c, "failed to add account (duplicate id or store full)");
		return false;
	}

	csg_account_t *dst = &store->accounts[idx];
	if (has_tier && tmp.plan_tier[0] != '\0') {
		copy_cstr(dst->plan_tier, sizeof(dst->plan_tier), tmp.plan_tier);
	}
	copy_cstr(dst->token_fingerprint, sizeof(dst->token_fingerprint), tmp.token_fingerprint);
	dst->state = tmp.state;
	dst->is_gcp_tos = tmp.is_gcp_tos;
	dst->flex_credits_remaining = tmp.flex_credits_remaining;
	dst->cooldown_until_sec = tmp.cooldown_until_sec;
	dst->last_used_sec = tmp.last_used_sec;
	dst->request_count = tmp.request_count;
	dst->error_count = tmp.error_count;
	for (size_t i = 0u; i < tmp.quota_count; i++) {
		(void)csg_account_upsert_quota(dst, &tmp.quotas[i]);
	}
	if (tmp.state == CSG_ACCT_AUTH_EXPIRED && expired_reasons && expired_reasons_cap > 0u) {
		append_expired_reason(expired_reasons, expired_reasons_cap, acct_expired_reason);
	}
	return true;
}

bool csg_orch_accounts_default_path(char *out, size_t out_cap) {
	if (!out || out_cap == 0u) return false;
	const char *home = getenv("HOME");
	if (!home || home[0] == '\0') {
		out[0] = '\0';
		return false;
	}
	int n = snprintf(out, out_cap, "%s/.config/darkmatter/accounts.json", home);
	if (n < 0 || (size_t)n >= out_cap) {
		out[0] = '\0';
		return false;
	}
	return true;
}

static void populate_result(
	csg_acct_wire_result_t *res,
	csg_acct_wire_status_t st,
	const csg_account_store_t *store,
	const char *path,
	const char *err,
	const char *auth_expired_reason
) {
	if (!res) return;
	res->status = st;
	res->accounts_loaded = store ? store->count : 0u;
	res->primary_index = store ? store->primary_index : -1;
	const csg_account_t *pri = store ? csg_accounts_select_for_ide(store) : NULL;
	res->has_active_primary = (pri != NULL && pri->state == CSG_ACCT_ACTIVE);
	if (path) copy_cstr(res->resolved_path, sizeof(res->resolved_path), path);
	if (err) set_err(res->error, sizeof(res->error), err);
	if (auth_expired_reason && auth_expired_reason[0] != '\0' && !res->has_active_primary) {
		copy_cstr(res->auth_expired_reason, sizeof(res->auth_expired_reason), auth_expired_reason);
	} else {
		res->auth_expired_reason[0] = '\0';
	}
}

csg_acct_wire_status_t csg_orch_accounts_load_json_buf(
	csg_account_store_t *store,
	const char *json,
	size_t len,
	csg_acct_wire_result_t *res_out
) {
	if (res_out) memset(res_out, 0, sizeof(*res_out));
	if (!store || (!json && len > 0u)) {
		populate_result(res_out, CSG_ACCT_WIRE_ERR_ARG, store, NULL, "invalid argument", NULL);
		return CSG_ACCT_WIRE_ERR_ARG;
	}
	csg_accounts_init(store);
	if (len == 0u) {
		populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, "empty accounts.json", NULL);
		return CSG_ACCT_WIRE_ERR_PARSE;
	}

	json_cursor_t c;
	memset(&c, 0, sizeof(c));
	c.buf = json;
	c.len = len;

	if (!match_char(&c, '{')) {
		fail_at(&c, "expected root object");
		populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
		return CSG_ACCT_WIRE_ERR_PARSE;
	}

	bool has_primary_index = false;
	int64_t primary_index_val = -1;
	char expired_reasons[CSG_ACCT_WIRE_REASON_MAX];
	char root_expired_reason[CSG_ACCT_WIRE_REASON_MAX];
	expired_reasons[0] = '\0';
	root_expired_reason[0] = '\0';

	if (!match_char(&c, '}')) {
		for (;;) {
			char key[64];
			if (!parse_string(&c, key, sizeof(key))) {
				csg_accounts_init(store);
				populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
				return CSG_ACCT_WIRE_ERR_PARSE;
			}
			if (!match_char(&c, ':')) {
				fail_at(&c, "expected ':' after root key");
				csg_accounts_init(store);
				populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
				return CSG_ACCT_WIRE_ERR_PARSE;
			}
			if (key_eq(key, "primaryIndex", "primary_index")) {
				if (!parse_i64(&c, &primary_index_val)) {
					csg_accounts_init(store);
					populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
					return CSG_ACCT_WIRE_ERR_PARSE;
				}
				has_primary_index = true;
			} else if (key_eq(key, "authExpiredReason", "auth_expired_reason")) {
				if (!parse_string(&c, root_expired_reason, sizeof(root_expired_reason))) {
					csg_accounts_init(store);
					populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
					return CSG_ACCT_WIRE_ERR_PARSE;
				}
			} else if (key_eq(key, "quotaFloorPct", "quota_floor_pct")) {
				double floor_pct = 5.0;
				if (!parse_double(&c, &floor_pct)) {
					csg_accounts_init(store);
					populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
					return CSG_ACCT_WIRE_ERR_PARSE;
				}
				if (floor_pct >= 0.0 && floor_pct <= 100.0) {
					store->quota_floor_pct = floor_pct;
				}
			} else if (key_eq(key, "accounts", NULL)) {
				if (!match_char(&c, '[')) {
					fail_at(&c, "expected accounts array");
					csg_accounts_init(store);
					populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
					return CSG_ACCT_WIRE_ERR_PARSE;
				}
				if (!match_char(&c, ']')) {
					for (;;) {
						if (!parse_account_obj(&c, store, expired_reasons, sizeof(expired_reasons))) {
							csg_accounts_init(store);
							populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
							return CSG_ACCT_WIRE_ERR_PARSE;
						}
						if (match_char(&c, ']')) break;
						if (!match_char(&c, ',')) {
							fail_at(&c, "expected ',' or ']' in accounts array");
							csg_accounts_init(store);
							populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
							return CSG_ACCT_WIRE_ERR_PARSE;
						}
					}
				}
			} else {
				if (!skip_value(&c, 0)) {
					csg_accounts_init(store);
					populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
					return CSG_ACCT_WIRE_ERR_PARSE;
				}
			}
			if (match_char(&c, '}')) break;
			if (!match_char(&c, ',')) {
				fail_at(&c, "expected ',' or '}' in root object");
				csg_accounts_init(store);
				populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
				return CSG_ACCT_WIRE_ERR_PARSE;
			}
		}
	}

	skip_ws(&c);
	if (c.pos != c.len) {
		fail_at(&c, "trailing characters after root object");
		csg_accounts_init(store);
		populate_result(res_out, CSG_ACCT_WIRE_ERR_PARSE, store, NULL, c.err, NULL);
		return CSG_ACCT_WIRE_ERR_PARSE;
	}

	if (has_primary_index && primary_index_val >= 0 && (size_t)primary_index_val < store->count) {
		(void)csg_accounts_set_primary(store, store->accounts[(size_t)primary_index_val].id);
	}

	const char *reason_summary = expired_reasons;
	if (reason_summary[0] == '\0' && root_expired_reason[0] != '\0') {
		reason_summary = trim_ascii_ws(root_expired_reason);
	}
	populate_result(res_out, CSG_ACCT_WIRE_OK, store, NULL, NULL, reason_summary);
	return CSG_ACCT_WIRE_OK;
}

csg_acct_wire_status_t csg_orch_accounts_load_file(
	csg_account_store_t *store,
	const char *path_or_null,
	csg_acct_wire_result_t *res_out
) {
	if (res_out) memset(res_out, 0, sizeof(*res_out));
	if (!store) {
		populate_result(res_out, CSG_ACCT_WIRE_ERR_ARG, NULL, NULL, "null account store", NULL);
		return CSG_ACCT_WIRE_ERR_ARG;
	}
	csg_accounts_init(store);

	char resolved[CSG_ACCT_WIRE_PATH_MAX];
	if (path_or_null && path_or_null[0] != '\0') {
		copy_cstr(resolved, sizeof(resolved), path_or_null);
	} else if (!csg_orch_accounts_default_path(resolved, sizeof(resolved))) {
		populate_result(res_out, CSG_ACCT_WIRE_ERR_NOT_FOUND, store, "", "HOME is not set", NULL);
		return CSG_ACCT_WIRE_ERR_NOT_FOUND;
	}

	FILE *fp = fopen(resolved, "rb");
	if (!fp) {
		csg_acct_wire_status_t st = (errno == ENOENT) ? CSG_ACCT_WIRE_ERR_NOT_FOUND : CSG_ACCT_WIRE_ERR_IO;
		char msg[CSG_ACCT_WIRE_ERR_MAX];
		snprintf(msg, sizeof(msg), "cannot open accounts file (errno=%d)", errno);
		populate_result(res_out, st, store, resolved, msg, NULL);
		return st;
	}

	/* Static buffer keeps stack usage small and avoids heap allocations. */
	static char buf[CSG_ACCT_WIRE_MAX_JSON_BYTES + 1u];
	size_t total = 0u;
	for (;;) {
		size_t space = CSG_ACCT_WIRE_MAX_JSON_BYTES - total;
		if (space == 0u) {
			char extra = 0;
			if (fread(&extra, 1u, 1u, fp) == 1u) {
				fclose(fp);
				populate_result(res_out, CSG_ACCT_WIRE_ERR_TOO_LARGE, store, resolved,
				                "accounts file exceeds 256 KiB limit", NULL);
				return CSG_ACCT_WIRE_ERR_TOO_LARGE;
			}
			break;
		}
		size_t got = fread(buf + total, 1u, space, fp);
		total += got;
		if (got == 0u) {
			if (ferror(fp)) {
				fclose(fp);
				populate_result(res_out, CSG_ACCT_WIRE_ERR_IO, store, resolved,
				                "read error on accounts file", NULL);
				return CSG_ACCT_WIRE_ERR_IO;
			}
			break;
		}
	}
	fclose(fp);
	buf[total] = '\0';

	csg_acct_wire_status_t st = csg_orch_accounts_load_json_buf(store, buf, total, res_out);
	if (res_out) copy_cstr(res_out->resolved_path, sizeof(res_out->resolved_path), resolved);
	return st;
}

csg_acct_wire_status_t csg_orch_accounts_wire_ctx(
	csg_ls_rpc_ctx_t *ls_ctx,
	csg_account_store_t *store,
	const char *path_or_null,
	csg_acct_wire_result_t *res_out
) {
	if (res_out) memset(res_out, 0, sizeof(*res_out));
	if (!ls_ctx || !store) {
		populate_result(res_out, CSG_ACCT_WIRE_ERR_ARG, store, NULL, "null ctx or store", NULL);
		return CSG_ACCT_WIRE_ERR_ARG;
	}

	csg_acct_wire_result_t local_res;
	csg_acct_wire_result_t *r = res_out ? res_out : &local_res;
	csg_acct_wire_status_t st = csg_orch_accounts_load_file(store, path_or_null, r);
	ls_ctx->accounts = store;
	ls_ctx->logged_in = (st == CSG_ACCT_WIRE_OK && r->has_active_primary);
	return st;
}

const char *csg_acct_wire_status_name(csg_acct_wire_status_t st) {
	switch (st) {
	case CSG_ACCT_WIRE_OK:            return "ok";
	case CSG_ACCT_WIRE_ERR_ARG:       return "invalid_arg";
	case CSG_ACCT_WIRE_ERR_NOT_FOUND: return "not_found";
	case CSG_ACCT_WIRE_ERR_IO:        return "io_error";
	case CSG_ACCT_WIRE_ERR_TOO_LARGE: return "too_large";
	case CSG_ACCT_WIRE_ERR_PARSE:     return "parse_error";
	}
	return "unknown";
}
