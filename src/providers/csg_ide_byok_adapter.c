#include "providers/csg_ide_byok_adapter.h"

#include <ctype.h>
#include <stdio.h>
#include <string.h>

static bool is_nonempty(const char *s)
{
	return s != NULL && s[0] != '\0';
}

static bool has_ctl_or_crlf(const char *s)
{
	if (!s) {
		return false;
	}
	for (const unsigned char *p = (const unsigned char *)s; *p != '\0'; ++p) {
		if (*p < 0x20u || *p == 0x7fu) {
			return true;
		}
	}
	return false;
}

static bool has_whitespace_or_ctl(const char *s)
{
	if (!s) {
		return false;
	}
	for (const unsigned char *p = (const unsigned char *)s; *p != '\0'; ++p) {
		if (*p <= 0x20u || *p == 0x7fu) {
			return true;
		}
	}
	return false;
}

static bool ascii_ieq_n(const char *a, const char *b, size_t n)
{
	for (size_t i = 0; i < n; ++i) {
		unsigned char ca = (unsigned char)a[i];
		unsigned char cb = (unsigned char)b[i];
		if (tolower(ca) != tolower(cb)) {
			return false;
		}
	}
	return true;
}

static bool ends_with(const char *s, size_t len, const char *suffix)
{
	size_t slen = strlen(suffix);
	if (len < slen) {
		return false;
	}
	return memcmp(s + (len - slen), suffix, slen) == 0;
}

void csg_byok_secure_zero(void *ptr, size_t len)
{
	if (!ptr || len == 0u) {
		return;
	}
	volatile unsigned char *p = (volatile unsigned char *)ptr;
	while (len-- > 0u) {
		*p++ = 0u;
	}
}

static void make_fingerprint(const char *cred, char out[CSG_BYOK_FP_CAP])
{
	if (!is_nonempty(cred)) {
		snprintf(out, CSG_BYOK_FP_CAP, "<empty>");
		return;
	}
	size_t len = strlen(cred);
	if (len <= 8u) {
		snprintf(out, CSG_BYOK_FP_CAP, "***(%zu)", len);
		return;
	}
	/* Emit short prefix/suffix only when long enough to keep key entropy hidden. */
	if (len >= 16u) {
		snprintf(out, CSG_BYOK_FP_CAP, "%.3s...%.4s", cred, cred + len - 4u);
	} else {
		snprintf(out, CSG_BYOK_FP_CAP, "%.2s...(%zu)", cred, len);
	}
}

const char *csg_ide_client_name(csg_ide_client_t client)
{
	switch (client) {
	case CSG_IDE_CLIENT_VSCODE:      return "vscode";
	case CSG_IDE_CLIENT_CURSOR:      return "cursor";
	case CSG_IDE_CLIENT_CLAUDE_CODE: return "claude-code";
	case CSG_IDE_CLIENT_OPENCODE:    return "opencode";
	default:                         return "unknown";
	}
}

bool csg_ide_client_parse(const char *name, csg_ide_client_t *out)
{
	if (!is_nonempty(name) || !out) {
		return false;
	}
	size_t len = strlen(name);
	if (len == 6u && ascii_ieq_n(name, "vscode", 6u)) {
		*out = CSG_IDE_CLIENT_VSCODE;
		return true;
	}
	if (len == 6u && ascii_ieq_n(name, "cursor", 6u)) {
		*out = CSG_IDE_CLIENT_CURSOR;
		return true;
	}
	if (len == 11u && ascii_ieq_n(name, "claude-code", 11u)) {
		*out = CSG_IDE_CLIENT_CLAUDE_CODE;
		return true;
	}
	if (len == 8u && ascii_ieq_n(name, "opencode", 8u)) {
		*out = CSG_IDE_CLIENT_OPENCODE;
		return true;
	}
	return false;
}

const char *csg_byok_wire_name(csg_byok_wire_t wire)
{
	switch (wire) {
	case CSG_BYOK_WIRE_OPENAI_COMPAT: return "openai-compat";
	case CSG_BYOK_WIRE_ANTHROPIC:     return "anthropic";
	case CSG_BYOK_WIRE_GEMINI:        return "gemini";
	default:                          return "unknown";
	}
}

bool csg_byok_wire_parse(const char *name, csg_byok_wire_t *out)
{
	if (!is_nonempty(name) || !out) {
		return false;
	}
	size_t len = strlen(name);
	if (len == 13u && ascii_ieq_n(name, "openai-compat", 13u)) {
		*out = CSG_BYOK_WIRE_OPENAI_COMPAT;
		return true;
	}
	if (len == 6u && ascii_ieq_n(name, "openai", 6u)) {
		*out = CSG_BYOK_WIRE_OPENAI_COMPAT;
		return true;
	}
	if (len == 9u && ascii_ieq_n(name, "anthropic", 9u)) {
		*out = CSG_BYOK_WIRE_ANTHROPIC;
		return true;
	}
	if (len == 6u && ascii_ieq_n(name, "gemini", 6u)) {
		*out = CSG_BYOK_WIRE_GEMINI;
		return true;
	}
	return false;
}

static bool is_loopback_host(const char *host, size_t host_len)
{
	if (host_len == 9u && ascii_ieq_n(host, "localhost", 9u)) {
		return true;
	}
	if (host_len == 9u && memcmp(host, "127.0.0.1", 9u) == 0) {
		return true;
	}
	if (host_len == 5u && memcmp(host, "[::1]", 5u) == 0) {
		return true;
	}
	return false;
}

csg_byok_err_t csg_byok_validate_base_url(
	const char *base_url,
	bool allow_insecure_http
)
{
	if (!is_nonempty(base_url)) {
		return CSG_BYOK_ERR_BAD_URL;
	}
	if (has_whitespace_or_ctl(base_url)) {
		return CSG_BYOK_ERR_BAD_URL;
	}
	size_t len = strlen(base_url);
	if (len >= CSG_BYOK_URL_CAP) {
		return CSG_BYOK_ERR_OVERFLOW;
	}
	/* Reject embedded query strings or fragments on a base URL. */
	if (strchr(base_url, '?') != NULL || strchr(base_url, '#') != NULL) {
		return CSG_BYOK_ERR_BAD_URL;
	}

	const char *authority = NULL;
	bool is_http = false;
	if (len > 8u && ascii_ieq_n(base_url, "https://", 8u)) {
		authority = base_url + 8u;
	} else if (len > 7u && ascii_ieq_n(base_url, "http://", 7u)) {
		authority = base_url + 7u;
		is_http = true;
	} else {
		return CSG_BYOK_ERR_BAD_URL;
	}

	const char *path = strchr(authority, '/');
	size_t auth_len = path ? (size_t)(path - authority) : strlen(authority);
	if (auth_len == 0u) {
		return CSG_BYOK_ERR_BAD_URL;
	}
	/* Reject userinfo (user:pass@host) to avoid credential smuggling in URLs. */
	if (memchr(authority, '@', auth_len) != NULL) {
		return CSG_BYOK_ERR_BAD_URL;
	}

	/* Strip optional :port to inspect host. */
	size_t host_len = auth_len;
	if (authority[0] == '[') {
		const char *rb = memchr(authority, ']', auth_len);
		if (!rb) {
			return CSG_BYOK_ERR_BAD_URL;
		}
		host_len = (size_t)(rb - authority) + 1u;
	} else {
		const char *colon = memchr(authority, ':', auth_len);
		if (colon) {
			host_len = (size_t)(colon - authority);
		}
	}
	if (host_len == 0u) {
		return CSG_BYOK_ERR_BAD_URL;
	}

	if (is_http && !allow_insecure_http && !is_loopback_host(authority, host_len)) {
		return CSG_BYOK_ERR_INSECURE_URL;
	}
	return CSG_BYOK_OK;
}

static const char *default_base_url_for_wire(csg_byok_wire_t wire)
{
	switch (wire) {
	case CSG_BYOK_WIRE_OPENAI_COMPAT: return "https://api.openai.com";
	case CSG_BYOK_WIRE_ANTHROPIC:     return "https://api.anthropic.com";
	case CSG_BYOK_WIRE_GEMINI:        return "https://generativelanguage.googleapis.com";
	default:                          return NULL;
	}
}

static const char *user_agent_for_client(csg_ide_client_t client)
{
	switch (client) {
	case CSG_IDE_CLIENT_VSCODE:      return "VSCode-BYOK/1.0";
	case CSG_IDE_CLIENT_CURSOR:      return "Cursor-BYOK/1.0";
	case CSG_IDE_CLIENT_CLAUDE_CODE: return "claude-code/byok";
	case CSG_IDE_CLIENT_OPENCODE:    return "opencode/byok";
	default:                         return "csg-byok/1.0";
	}
}

static csg_byok_err_t copy_checked(char *dst, size_t cap, const char *src)
{
	if (!dst || cap == 0u) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	if (!src) {
		dst[0] = '\0';
		return CSG_BYOK_OK;
	}
	if (has_ctl_or_crlf(src)) {
		return CSG_BYOK_ERR_HEADER_INJECT;
	}
	size_t len = strlen(src);
	if (len >= cap) {
		return CSG_BYOK_ERR_OVERFLOW;
	}
	memcpy(dst, src, len + 1u);
	return CSG_BYOK_OK;
}

void csg_byok_hub_init(csg_byok_hub_t *hub)
{
	if (!hub) {
		return;
	}
	csg_byok_secure_zero(hub, sizeof(*hub));
	hub->initialized = true;
}

void csg_byok_hub_wipe(csg_byok_hub_t *hub)
{
	if (!hub) {
		return;
	}
	csg_byok_secure_zero(hub, sizeof(*hub));
}

size_t csg_byok_profile_count(const csg_byok_hub_t *hub)
{
	if (!hub || !hub->initialized) {
		return 0u;
	}
	return hub->count;
}

static int find_slot_index(const csg_byok_hub_t *hub, const char *profile_id)
{
	if (!hub || !hub->initialized || !is_nonempty(profile_id)) {
		return -1;
	}
	for (size_t i = 0; i < CSG_BYOK_MAX_PROFILES; ++i) {
		if (hub->profiles[i].in_use &&
		    strcmp(hub->profiles[i].profile_id, profile_id) == 0) {
			return (int)i;
		}
	}
	return -1;
}

csg_byok_err_t csg_byok_profile_upsert(
	csg_byok_hub_t *hub,
	const csg_byok_profile_spec_t *spec
)
{
	if (!hub || !spec || !is_nonempty(spec->profile_id)) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	if (!hub->initialized) {
		csg_byok_hub_init(hub);
	}
	if ((int)spec->client < 0 || spec->client >= CSG_IDE_CLIENT_COUNT) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	if ((int)spec->wire < 0 || spec->wire >= CSG_BYOK_WIRE_COUNT) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	if (!is_nonempty(spec->credential)) {
		return CSG_BYOK_ERR_EMPTY_CRED;
	}
	if (has_whitespace_or_ctl(spec->credential) || has_whitespace_or_ctl(spec->profile_id)) {
		return CSG_BYOK_ERR_HEADER_INJECT;
	}
	if (strlen(spec->credential) >= CSG_BYOK_CRED_CAP ||
	    strlen(spec->profile_id) >= CSG_BYOK_ID_CAP) {
		return CSG_BYOK_ERR_OVERFLOW;
	}

	const char *base_url = is_nonempty(spec->base_url)
		? spec->base_url
		: default_base_url_for_wire(spec->wire);
	csg_byok_err_t uerr = csg_byok_validate_base_url(base_url, spec->allow_insecure_http);
	if (uerr != CSG_BYOK_OK) {
		return uerr;
	}

	int idx = find_slot_index(hub, spec->profile_id);
	bool is_new = false;
	if (idx < 0) {
		for (size_t i = 0; i < CSG_BYOK_MAX_PROFILES; ++i) {
			if (!hub->profiles[i].in_use) {
				idx = (int)i;
				is_new = true;
				break;
			}
		}
	}
	if (idx < 0) {
		return CSG_BYOK_ERR_FULL;
	}

	/* Stage into a local struct so a validation failure never corrupts an existing slot. */
	csg_byok_profile_t staged;
	csg_byok_secure_zero(&staged, sizeof(staged));
	staged.in_use = true;
	staged.client = spec->client;
	staged.wire = spec->wire;
	staged.auth_kind = spec->auth_kind;
	staged.expires_at_sec = spec->expires_at_sec;
	staged.priority = spec->priority;
	staged.enabled = spec->enabled;
	staged.is_default = spec->is_default;
	staged.allow_insecure_http = spec->allow_insecure_http;

	csg_byok_err_t err = copy_checked(staged.profile_id, sizeof(staged.profile_id), spec->profile_id);
	if (err == CSG_BYOK_OK) {
		err = copy_checked(
			staged.display_name,
			sizeof(staged.display_name),
			is_nonempty(spec->display_name) ? spec->display_name : spec->profile_id
		);
	}
	if (err == CSG_BYOK_OK) {
		err = copy_checked(staged.base_url, sizeof(staged.base_url), base_url);
	}
	if (err == CSG_BYOK_OK) {
		err = copy_checked(staged.credential, sizeof(staged.credential), spec->credential);
	}
	if (err == CSG_BYOK_OK) {
		err = copy_checked(staged.default_model, sizeof(staged.default_model), spec->default_model);
	}
	if (err == CSG_BYOK_OK) {
		err = copy_checked(staged.org_or_tenant, sizeof(staged.org_or_tenant), spec->org_or_tenant);
	}
	if (err != CSG_BYOK_OK) {
		csg_byok_secure_zero(&staged, sizeof(staged));
		return err;
	}

	/* Trim trailing slashes on stored base URL so route joining stays canonical. */
	size_t ulen = strlen(staged.base_url);
	while (ulen > 0u && staged.base_url[ulen - 1u] == '/') {
		staged.base_url[--ulen] = '\0';
	}
	make_fingerprint(staged.credential, staged.fingerprint);

	if (staged.is_default) {
		for (size_t i = 0; i < CSG_BYOK_MAX_PROFILES; ++i) {
			if (hub->profiles[i].in_use &&
			    hub->profiles[i].client == staged.client) {
				hub->profiles[i].is_default = false;
			}
		}
	}

	if (!is_new) {
		staged.use_count = hub->profiles[idx].use_count;
		csg_byok_secure_zero(&hub->profiles[idx], sizeof(hub->profiles[idx]));
	} else {
		hub->count += 1u;
	}
	hub->profiles[idx] = staged;
	csg_byok_secure_zero(&staged, sizeof(staged));
	return CSG_BYOK_OK;
}

csg_byok_err_t csg_byok_profile_remove(
	csg_byok_hub_t *hub,
	const char *profile_id
)
{
	int idx = find_slot_index(hub, profile_id);
	if (idx < 0) {
		return CSG_BYOK_ERR_NOT_FOUND;
	}
	csg_byok_secure_zero(&hub->profiles[idx], sizeof(hub->profiles[idx]));
	if (hub->count > 0u) {
		hub->count -= 1u;
	}
	return CSG_BYOK_OK;
}

csg_byok_err_t csg_byok_profile_set_enabled(
	csg_byok_hub_t *hub,
	const char *profile_id,
	bool enabled
)
{
	int idx = find_slot_index(hub, profile_id);
	if (idx < 0) {
		return CSG_BYOK_ERR_NOT_FOUND;
	}
	hub->profiles[idx].enabled = enabled;
	return CSG_BYOK_OK;
}

csg_byok_err_t csg_byok_profile_set_default(
	csg_byok_hub_t *hub,
	const char *profile_id
)
{
	int idx = find_slot_index(hub, profile_id);
	if (idx < 0) {
		return CSG_BYOK_ERR_NOT_FOUND;
	}
	csg_ide_client_t client = hub->profiles[idx].client;
	for (size_t i = 0; i < CSG_BYOK_MAX_PROFILES; ++i) {
		if (hub->profiles[i].in_use && hub->profiles[i].client == client) {
			hub->profiles[i].is_default = false;
		}
	}
	hub->profiles[idx].is_default = true;
	return CSG_BYOK_OK;
}

const csg_byok_profile_t *csg_byok_profile_find(
	const csg_byok_hub_t *hub,
	const char *profile_id
)
{
	int idx = find_slot_index(hub, profile_id);
	if (idx < 0) {
		return NULL;
	}
	return &hub->profiles[idx];
}

static bool is_profile_expired(const csg_byok_profile_t *p, int64_t now_sec)
{
	return p->expires_at_sec > 0 && now_sec >= p->expires_at_sec;
}

csg_byok_err_t csg_byok_profile_select(
	const csg_byok_hub_t *hub,
	csg_ide_client_t client,
	csg_byok_wire_t wire_filter,
	bool has_wire_filter,
	int64_t now_sec,
	const csg_byok_profile_t **out_profile
)
{
	if (!hub || !hub->initialized || !out_profile) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	*out_profile = NULL;

	const csg_byok_profile_t *best = NULL;
	for (size_t i = 0; i < CSG_BYOK_MAX_PROFILES; ++i) {
		const csg_byok_profile_t *p = &hub->profiles[i];
		if (!p->in_use || !p->enabled || p->client != client) {
			continue;
		}
		if (has_wire_filter && p->wire != wire_filter) {
			continue;
		}
		if (is_profile_expired(p, now_sec)) {
			continue;
		}
		if (p->is_default) {
			best = p;
			break;
		}
		if (!best || p->priority < best->priority) {
			best = p;
		}
	}
	if (!best) {
		return CSG_BYOK_ERR_NOT_FOUND;
	}
	*out_profile = best;
	return CSG_BYOK_OK;
}

csg_byok_err_t csg_byok_format_profile_summary(
	const csg_byok_profile_t *profile,
	char *out_buf,
	size_t out_cap
)
{
	if (!profile || !profile->in_use || !out_buf || out_cap == 0u) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	int n = snprintf(
		out_buf,
		out_cap,
		"id=%s client=%s wire=%s auth=%s model=%s base=%s key=%s enabled=%d default=%d uses=%llu",
		profile->profile_id,
		csg_ide_client_name(profile->client),
		csg_byok_wire_name(profile->wire),
		(profile->auth_kind == CSG_BYOK_AUTH_OAUTH_BEARER) ? "oauth" : "api_key",
		profile->default_model[0] ? profile->default_model : "-",
		profile->base_url,
		profile->fingerprint,
		profile->enabled ? 1 : 0,
		profile->is_default ? 1 : 0,
		(unsigned long long)profile->use_count
	);
	if (n < 0 || (size_t)n >= out_cap) {
		return CSG_BYOK_ERR_OVERFLOW;
	}
	return CSG_BYOK_OK;
}

csg_byok_err_t csg_byok_escape_json_string(
	const char *src,
	size_t src_len,
	char *out_buf,
	size_t out_cap,
	size_t *out_len
)
{
	if (!out_buf || out_cap == 0u) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	if (!src && src_len > 0u) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	static const char hex[] = "0123456789abcdef";
	size_t pos = 0u;
	for (size_t i = 0; i < src_len; ++i) {
		unsigned char c = (unsigned char)src[i];
		const char *esc = NULL;
		switch (c) {
		case '"':  esc = "\\\""; break;
		case '\\': esc = "\\\\"; break;
		case '\b': esc = "\\b";  break;
		case '\f': esc = "\\f";  break;
		case '\n': esc = "\\n";  break;
		case '\r': esc = "\\r";  break;
		case '\t': esc = "\\t";  break;
		default:   break;
		}
		if (esc) {
			if (pos + 2u >= out_cap) {
				return CSG_BYOK_ERR_OVERFLOW;
			}
			out_buf[pos++] = esc[0];
			out_buf[pos++] = esc[1];
		} else if (c < 0x20u) {
			if (pos + 6u >= out_cap) {
				return CSG_BYOK_ERR_OVERFLOW;
			}
			out_buf[pos++] = '\\';
			out_buf[pos++] = 'u';
			out_buf[pos++] = '0';
			out_buf[pos++] = '0';
			out_buf[pos++] = hex[(c >> 4) & 0x0fu];
			out_buf[pos++] = hex[c & 0x0fu];
		} else {
			if (pos + 1u >= out_cap) {
				return CSG_BYOK_ERR_OVERFLOW;
			}
			out_buf[pos++] = (char)c;
		}
	}
	out_buf[pos] = '\0';
	if (out_len) {
		*out_len = pos;
	}
	return CSG_BYOK_OK;
}

static csg_byok_err_t buf_append_str(char *buf, size_t cap, size_t *pos, const char *s)
{
	size_t slen = strlen(s);
	if (*pos + slen >= cap) {
		return CSG_BYOK_ERR_OVERFLOW;
	}
	memcpy(buf + *pos, s, slen);
	*pos += slen;
	buf[*pos] = '\0';
	return CSG_BYOK_OK;
}

static csg_byok_err_t buf_append_escaped(char *buf, size_t cap, size_t *pos, const char *s)
{
	if (!s) {
		return CSG_BYOK_OK;
	}
	size_t written = 0u;
	csg_byok_err_t err = csg_byok_escape_json_string(
		s,
		strlen(s),
		buf + *pos,
		cap - *pos,
		&written
	);
	if (err == CSG_BYOK_OK) {
		*pos += written;
	}
	return err;
}

csg_byok_err_t csg_byok_build_body(
	csg_byok_wire_t wire,
	const char *model,
	const char *system_prompt,
	const char *user_prompt,
	bool is_stream,
	uint32_t max_tokens,
	char *out_buf,
	size_t out_cap,
	size_t *out_len
)
{
	if (!out_buf || out_cap < 16u || !is_nonempty(user_prompt)) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	size_t pos = 0u;
	out_buf[0] = '\0';
	csg_byok_err_t err = CSG_BYOK_OK;
	char num_buf[32];

	if (wire == CSG_BYOK_WIRE_OPENAI_COMPAT) {
		err = buf_append_str(out_buf, out_cap, &pos, "{\"model\":\"");
		if (err == CSG_BYOK_OK) err = buf_append_escaped(out_buf, out_cap, &pos, is_nonempty(model) ? model : "gpt-4o");
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "\",\"stream\":");
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, is_stream ? "true" : "false");
		if (err == CSG_BYOK_OK && max_tokens > 0u) {
			snprintf(num_buf, sizeof(num_buf), ",\"max_tokens\":%u", max_tokens);
			err = buf_append_str(out_buf, out_cap, &pos, num_buf);
		}
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, ",\"messages\":[");
		if (err == CSG_BYOK_OK && is_nonempty(system_prompt)) {
			err = buf_append_str(out_buf, out_cap, &pos, "{\"role\":\"system\",\"content\":\"");
			if (err == CSG_BYOK_OK) err = buf_append_escaped(out_buf, out_cap, &pos, system_prompt);
			if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "\"},");
		}
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "{\"role\":\"user\",\"content\":\"");
		if (err == CSG_BYOK_OK) err = buf_append_escaped(out_buf, out_cap, &pos, user_prompt);
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "\"}]}");
	} else if (wire == CSG_BYOK_WIRE_ANTHROPIC) {
		uint32_t limit = max_tokens > 0u ? max_tokens : 4096u;
		snprintf(num_buf, sizeof(num_buf), "%u", limit);
		err = buf_append_str(out_buf, out_cap, &pos, "{\"model\":\"");
		if (err == CSG_BYOK_OK) err = buf_append_escaped(out_buf, out_cap, &pos, is_nonempty(model) ? model : "claude-sonnet-4-20250514");
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "\",\"max_tokens\":");
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, num_buf);
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, ",\"stream\":");
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, is_stream ? "true" : "false");
		if (err == CSG_BYOK_OK && is_nonempty(system_prompt)) {
			err = buf_append_str(out_buf, out_cap, &pos, ",\"system\":\"");
			if (err == CSG_BYOK_OK) err = buf_append_escaped(out_buf, out_cap, &pos, system_prompt);
			if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "\"");
		}
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, ",\"messages\":[{\"role\":\"user\",\"content\":\"");
		if (err == CSG_BYOK_OK) err = buf_append_escaped(out_buf, out_cap, &pos, user_prompt);
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "\"}]}");
	} else if (wire == CSG_BYOK_WIRE_GEMINI) {
		err = buf_append_str(out_buf, out_cap, &pos, "{");
		if (err == CSG_BYOK_OK && is_nonempty(system_prompt)) {
			err = buf_append_str(out_buf, out_cap, &pos, "\"system_instruction\":{\"parts\":[{\"text\":\"");
			if (err == CSG_BYOK_OK) err = buf_append_escaped(out_buf, out_cap, &pos, system_prompt);
			if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "\"}]},");
		}
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "\"contents\":[{\"role\":\"user\",\"parts\":[{\"text\":\"");
		if (err == CSG_BYOK_OK) err = buf_append_escaped(out_buf, out_cap, &pos, user_prompt);
		if (err == CSG_BYOK_OK) err = buf_append_str(out_buf, out_cap, &pos, "\"}]}]}");
	} else {
		return CSG_BYOK_ERR_INVALID_ARG;
	}

	if (err == CSG_BYOK_OK && out_len) {
		*out_len = pos;
	}
	return err;
}

static csg_byok_err_t append_hdr(
	csg_byok_built_request_t *req,
	const char *name,
	const char *value
)
{
	if (!req || !is_nonempty(name) || !value) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	if (req->header_count >= CSG_BYOK_MAX_HEADERS) {
		return CSG_BYOK_ERR_OVERFLOW;
	}
	if (has_ctl_or_crlf(name) || has_ctl_or_crlf(value)) {
		return CSG_BYOK_ERR_HEADER_INJECT;
	}
	csg_byok_header_t *h = &req->headers[req->header_count];
	int n1 = snprintf(h->name, sizeof(h->name), "%s", name);
	int n2 = snprintf(h->value, sizeof(h->value), "%s", value);
	if (n1 < 0 || (size_t)n1 >= sizeof(h->name) || n2 < 0 || (size_t)n2 >= sizeof(h->value)) {
		return CSG_BYOK_ERR_OVERFLOW;
	}
	req->header_count += 1u;
	return CSG_BYOK_OK;
}

static csg_byok_err_t format_endpoint_url(
	const csg_byok_profile_t *p,
	const char *model,
	bool is_stream,
	char out_url[CSG_BYOK_FULL_URL_CAP]
)
{
	size_t blen = strlen(p->base_url);
	int n = -1;
	if (p->wire == CSG_BYOK_WIRE_OPENAI_COMPAT) {
		const char *suffix = ends_with(p->base_url, blen, "/v1")
			? "/chat/completions"
			: "/v1/chat/completions";
		n = snprintf(out_url, CSG_BYOK_FULL_URL_CAP, "%s%s", p->base_url, suffix);
	} else if (p->wire == CSG_BYOK_WIRE_ANTHROPIC) {
		const char *suffix = ends_with(p->base_url, blen, "/v1")
			? "/messages"
			: "/v1/messages";
		n = snprintf(out_url, CSG_BYOK_FULL_URL_CAP, "%s%s", p->base_url, suffix);
	} else if (p->wire == CSG_BYOK_WIRE_GEMINI) {
		const char *m = is_nonempty(model) ? model : "gemini-2.5-flash";
		const char *prefix = ends_with(p->base_url, blen, "/v1beta")
			? "/models/"
			: "/v1beta/models/";
		const char *action = is_stream
			? ":streamGenerateContent?alt=sse"
			: ":generateContent";
		n = snprintf(out_url, CSG_BYOK_FULL_URL_CAP, "%s%s%s%s", p->base_url, prefix, m, action);
	} else {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	if (n < 0 || (size_t)n >= CSG_BYOK_FULL_URL_CAP) {
		return CSG_BYOK_ERR_OVERFLOW;
	}
	return CSG_BYOK_OK;
}

csg_byok_err_t csg_byok_build_request(
	csg_byok_hub_t *hub,
	const csg_byok_request_in_t *req_in,
	int64_t now_sec,
	csg_byok_built_request_t *out_req
)
{
	if (!hub || !hub->initialized || !req_in || !out_req) {
		return CSG_BYOK_ERR_INVALID_ARG;
	}
	memset(out_req, 0, sizeof(*out_req));

	int idx = -1;
	if (is_nonempty(req_in->profile_id)) {
		idx = find_slot_index(hub, req_in->profile_id);
		if (idx < 0) {
			hub->blocked_count += 1u;
			return CSG_BYOK_ERR_NOT_FOUND;
		}
		if (!hub->profiles[idx].enabled) {
			hub->blocked_count += 1u;
			return CSG_BYOK_ERR_DISABLED;
		}
		if (is_profile_expired(&hub->profiles[idx], now_sec)) {
			hub->blocked_count += 1u;
			return CSG_BYOK_ERR_EXPIRED;
		}
	} else {
		const csg_byok_profile_t *sel = NULL;
		csg_byok_err_t serr = csg_byok_profile_select(
			hub,
			req_in->client,
			req_in->wire_filter,
			req_in->has_wire_filter,
			now_sec,
			&sel
		);
		if (serr != CSG_BYOK_OK || !sel) {
			hub->blocked_count += 1u;
			return serr != CSG_BYOK_OK ? serr : CSG_BYOK_ERR_NOT_FOUND;
		}
		idx = (int)(sel - hub->profiles);
	}

	csg_byok_profile_t *p = &hub->profiles[idx];
	if (!is_nonempty(p->credential)) {
		hub->blocked_count += 1u;
		return CSG_BYOK_ERR_EMPTY_CRED;
	}

	const char *model = is_nonempty(req_in->model_override)
		? req_in->model_override
		: p->default_model;
	if (is_nonempty(model) && has_whitespace_or_ctl(model)) {
		hub->blocked_count += 1u;
		return CSG_BYOK_ERR_HEADER_INJECT;
	}

	csg_byok_err_t err = format_endpoint_url(p, model, req_in->is_stream, out_req->url);
	if (err != CSG_BYOK_OK) {
		hub->blocked_count += 1u;
		return err;
	}

	char bearer_val[CSG_BYOK_HDR_VAL_CAP];
	err = append_hdr(out_req, "Content-Type", "application/json");
	if (err == CSG_BYOK_OK) {
		err = append_hdr(out_req, "Accept", req_in->is_stream ? "text/event-stream" : "application/json");
	}
	if (err == CSG_BYOK_OK) {
		err = append_hdr(out_req, "User-Agent", user_agent_for_client(p->client));
	}

	if (err == CSG_BYOK_OK) {
		if (p->wire == CSG_BYOK_WIRE_OPENAI_COMPAT) {
			int n = snprintf(bearer_val, sizeof(bearer_val), "Bearer %s", p->credential);
			if (n < 0 || (size_t)n >= sizeof(bearer_val)) {
				err = CSG_BYOK_ERR_OVERFLOW;
			} else {
				err = append_hdr(out_req, "Authorization", bearer_val);
			}
			csg_byok_secure_zero(bearer_val, sizeof(bearer_val));
			if (err == CSG_BYOK_OK && is_nonempty(p->org_or_tenant)) {
				err = append_hdr(out_req, "OpenAI-Organization", p->org_or_tenant);
			}
		} else if (p->wire == CSG_BYOK_WIRE_ANTHROPIC) {
			err = append_hdr(out_req, "anthropic-version", CSG_BYOK_ANTHROPIC_VERSION);
			if (err == CSG_BYOK_OK) {
				if (p->auth_kind == CSG_BYOK_AUTH_OAUTH_BEARER) {
					int n = snprintf(bearer_val, sizeof(bearer_val), "Bearer %s", p->credential);
					if (n < 0 || (size_t)n >= sizeof(bearer_val)) {
						err = CSG_BYOK_ERR_OVERFLOW;
					} else {
						err = append_hdr(out_req, "Authorization", bearer_val);
					}
					csg_byok_secure_zero(bearer_val, sizeof(bearer_val));
				} else {
					err = append_hdr(out_req, "x-api-key", p->credential);
				}
			}
		} else if (p->wire == CSG_BYOK_WIRE_GEMINI) {
			if (p->auth_kind == CSG_BYOK_AUTH_OAUTH_BEARER) {
				int n = snprintf(bearer_val, sizeof(bearer_val), "Bearer %s", p->credential);
				if (n < 0 || (size_t)n >= sizeof(bearer_val)) {
					err = CSG_BYOK_ERR_OVERFLOW;
				} else {
					err = append_hdr(out_req, "Authorization", bearer_val);
				}
				csg_byok_secure_zero(bearer_val, sizeof(bearer_val));
			} else {
				err = append_hdr(out_req, "x-goog-api-key", p->credential);
			}
		}
	}

	if (err == CSG_BYOK_OK) {
		err = append_hdr(out_req, "x-csg-ide-client", csg_ide_client_name(p->client));
	}
	if (err == CSG_BYOK_OK) {
		err = append_hdr(out_req, "x-csg-byok-wire", csg_byok_wire_name(p->wire));
	}
	if (err == CSG_BYOK_OK) {
		err = append_hdr(out_req, "x-csg-byok-profile", p->profile_id);
	}

	if (err == CSG_BYOK_OK && is_nonempty(req_in->user_prompt)) {
		err = csg_byok_build_body(
			p->wire,
			model,
			req_in->system_prompt,
			req_in->user_prompt,
			req_in->is_stream,
			req_in->max_tokens,
			out_req->body,
			sizeof(out_req->body),
			&out_req->body_len
		);
	}

	if (err != CSG_BYOK_OK) {
		csg_byok_secure_zero(out_req, sizeof(*out_req));
		hub->blocked_count += 1u;
		return err;
	}

	snprintf(out_req->profile_id, sizeof(out_req->profile_id), "%s", p->profile_id);
	snprintf(out_req->model, sizeof(out_req->model), "%s", model ? model : "");
	snprintf(out_req->fingerprint, sizeof(out_req->fingerprint), "%s", p->fingerprint);
	out_req->client = p->client;
	out_req->wire = p->wire;
	out_req->auth_kind = p->auth_kind;
	out_req->is_stream = req_in->is_stream;

	p->use_count += 1u;
	hub->routed_count += 1u;
	return CSG_BYOK_OK;
}

const char *csg_byok_header_find(
	const csg_byok_built_request_t *req,
	const char *name
)
{
	if (!req || !is_nonempty(name)) {
		return NULL;
	}
	for (size_t i = 0; i < req->header_count; ++i) {
		if (strcmp(req->headers[i].name, name) == 0) {
			return req->headers[i].value;
		}
	}
	return NULL;
}

static csg_hook_verdict_t byok_wire_headers_hook(csg_hook_ctx_t *ctx, void *user_data)
{
	csg_byok_hook_binding_t *binding = (csg_byok_hook_binding_t *)user_data;
	if (!ctx || !binding || !binding->hub || !binding->hub->initialized) {
		return CSG_HOOK_PASS;
	}

	static const char hdr_profile[] = "x-csg-byok-profile";
	static const char hdr_client[]  = "x-csg-ide-client";
	static const char hdr_wire[]    = "x-csg-byok-wire";

	const csg_hook_header_t *hp = csg_hook_ctx_get_header(ctx, hdr_profile, sizeof(hdr_profile) - 1u);
	const csg_hook_header_t *hc = csg_hook_ctx_get_header(ctx, hdr_client, sizeof(hdr_client) - 1u);
	const csg_hook_header_t *hw = csg_hook_ctx_get_header(ctx, hdr_wire, sizeof(hdr_wire) - 1u);

	if (!hp && !hc) {
		return CSG_HOOK_PASS;
	}

	const csg_byok_profile_t *p = NULL;
	csg_byok_err_t err = CSG_BYOK_ERR_NOT_FOUND;

	if (hp && hp->value_len > 0u) {
		int idx = find_slot_index(binding->hub, hp->value);
		if (idx < 0) {
			err = CSG_BYOK_ERR_NOT_FOUND;
		} else if (!binding->hub->profiles[idx].enabled) {
			err = CSG_BYOK_ERR_DISABLED;
		} else if (is_profile_expired(&binding->hub->profiles[idx], binding->now_sec)) {
			err = CSG_BYOK_ERR_EXPIRED;
		} else {
			p = &binding->hub->profiles[idx];
			err = CSG_BYOK_OK;
		}
	} else if (hc && hc->value_len > 0u) {
		csg_ide_client_t client = CSG_IDE_CLIENT_VSCODE;
		if (!csg_ide_client_parse(hc->value, &client)) {
			err = CSG_BYOK_ERR_INVALID_ARG;
		} else {
			csg_byok_wire_t wire_filter = CSG_BYOK_WIRE_OPENAI_COMPAT;
			bool has_wire = false;
			if (hw && hw->value_len > 0u) {
				has_wire = csg_byok_wire_parse(hw->value, &wire_filter);
			}
			err = csg_byok_profile_select(
				binding->hub,
				client,
				wire_filter,
				has_wire,
				binding->now_sec,
				&p
			);
		}
	}

	if (err != CSG_BYOK_OK || !p || !is_nonempty(p->credential)) {
		static const char msg[] = "byok:blocked";
		binding->hub->blocked_count += 1u;
		csg_hook_ctx_set_status(ctx, msg, sizeof(msg) - 1u);
		ctx->flags |= CSG_HOOK_MOD_BLOCKED;
		return CSG_HOOK_BLOCK;
	}

	char auth_val[CSG_HOOK_HEADER_VALUE_CAP];
	int rc = 0;
	if (p->wire == CSG_BYOK_WIRE_OPENAI_COMPAT) {
		int n = snprintf(auth_val, sizeof(auth_val), "Bearer %s", p->credential);
		if (n < 0 || (size_t)n >= sizeof(auth_val)) {
			csg_byok_secure_zero(auth_val, sizeof(auth_val));
			ctx->flags |= CSG_HOOK_MOD_BLOCKED;
			return CSG_HOOK_BLOCK;
		}
		rc = csg_hook_ctx_set_header(ctx, "Authorization", 13u, auth_val, (size_t)n);
		csg_byok_secure_zero(auth_val, sizeof(auth_val));
	} else if (p->wire == CSG_BYOK_WIRE_ANTHROPIC) {
		rc = csg_hook_ctx_set_header(
			ctx,
			"anthropic-version",
			17u,
			CSG_BYOK_ANTHROPIC_VERSION,
			strlen(CSG_BYOK_ANTHROPIC_VERSION)
		);
		if (rc == CSG_HOOK_OK) {
			if (p->auth_kind == CSG_BYOK_AUTH_OAUTH_BEARER) {
				int n = snprintf(auth_val, sizeof(auth_val), "Bearer %s", p->credential);
				if (n < 0 || (size_t)n >= sizeof(auth_val)) {
					csg_byok_secure_zero(auth_val, sizeof(auth_val));
					ctx->flags |= CSG_HOOK_MOD_BLOCKED;
					return CSG_HOOK_BLOCK;
				}
				rc = csg_hook_ctx_set_header(ctx, "Authorization", 13u, auth_val, (size_t)n);
				csg_byok_secure_zero(auth_val, sizeof(auth_val));
			} else {
				rc = csg_hook_ctx_set_header(ctx, "x-api-key", 9u, p->credential, strlen(p->credential));
			}
		}
	} else if (p->wire == CSG_BYOK_WIRE_GEMINI) {
		if (p->auth_kind == CSG_BYOK_AUTH_OAUTH_BEARER) {
			int n = snprintf(auth_val, sizeof(auth_val), "Bearer %s", p->credential);
			if (n < 0 || (size_t)n >= sizeof(auth_val)) {
				csg_byok_secure_zero(auth_val, sizeof(auth_val));
				ctx->flags |= CSG_HOOK_MOD_BLOCKED;
				return CSG_HOOK_BLOCK;
			}
			rc = csg_hook_ctx_set_header(ctx, "Authorization", 13u, auth_val, (size_t)n);
			csg_byok_secure_zero(auth_val, sizeof(auth_val));
		} else {
			rc = csg_hook_ctx_set_header(ctx, "x-goog-api-key", 14u, p->credential, strlen(p->credential));
		}
	}

	if (rc != CSG_HOOK_OK) {
		ctx->flags |= CSG_HOOK_MOD_BLOCKED;
		return CSG_HOOK_BLOCK;
	}

	const char *wname = csg_byok_wire_name(p->wire);
	const char *cname = csg_ide_client_name(p->client);
	(void)csg_hook_ctx_set_header(ctx, "x-csg-byok-wire", 15u, wname, strlen(wname));
	(void)csg_hook_ctx_set_header(ctx, "x-csg-ide-client", 16u, cname, strlen(cname));
	(void)csg_hook_ctx_set_header(ctx, "x-csg-byok-profile", 18u, p->profile_id, strlen(p->profile_id));

	if (ctx->model_buf && ctx->model_len == 0u && is_nonempty(p->default_model)) {
		(void)csg_hook_ctx_set_model(ctx, p->default_model, strlen(p->default_model));
	}

	binding->hub->routed_count += 1u;
	return CSG_HOOK_PASS;
}

static csg_hook_verdict_t byok_rpc_out_hook(csg_hook_ctx_t *ctx, void *user_data)
{
	csg_byok_hook_binding_t *binding = (csg_byok_hook_binding_t *)user_data;
	if (!ctx || !binding || !binding->hub || !binding->hub->initialized) {
		return CSG_HOOK_PASS;
	}
	static const char hdr_profile[] = "x-csg-byok-profile";
	const csg_hook_header_t *hp = csg_hook_ctx_get_header(ctx, hdr_profile, sizeof(hdr_profile) - 1u);
	if (!hp || hp->value_len == 0u) {
		return CSG_HOOK_PASS;
	}
	const csg_byok_profile_t *p = csg_byok_profile_find(binding->hub, hp->value);
	if (!p) {
		return CSG_HOOK_PASS;
	}
	char status[160];
	int n = snprintf(
		status,
		sizeof(status),
		"byok:%s:%s:%s",
		csg_ide_client_name(p->client),
		csg_byok_wire_name(p->wire),
		p->profile_id
	);
	if (n > 0 && (size_t)n < sizeof(status) && ctx->status_buf) {
		(void)csg_hook_ctx_set_status(ctx, status, (size_t)n);
	}
	return CSG_HOOK_PASS;
}

int csg_byok_register_hooks(
	csg_byok_hook_binding_t *binding,
	csg_hook_bus_t *bus,
	int32_t priority
)
{
	if (!binding || !binding->hub || !bus) {
		return CSG_HOOK_ERR_ARG;
	}
	uint32_t wid = CSG_HOOK_ID_NONE;
	uint32_t rid = CSG_HOOK_ID_NONE;
	int rc = csg_hook_register(bus, CSG_HOOK_WIRE_HEADERS, priority, byok_wire_headers_hook, binding, &wid);
	if (rc != CSG_HOOK_OK) {
		return rc;
	}
	rc = csg_hook_register(bus, CSG_HOOK_RPC_OUT, priority, byok_rpc_out_hook, binding, &rid);
	if (rc != CSG_HOOK_OK) {
		(void)csg_hook_unregister(bus, CSG_HOOK_WIRE_HEADERS, wid);
		return rc;
	}
	binding->wire_hook_id = wid;
	binding->rpc_hook_id = rid;
	return CSG_HOOK_OK;
}

int csg_byok_unregister_hooks(
	csg_byok_hook_binding_t *binding,
	csg_hook_bus_t *bus
)
{
	if (!binding || !bus) {
		return CSG_HOOK_ERR_ARG;
	}
	int rc = CSG_HOOK_OK;
	if (binding->wire_hook_id != CSG_HOOK_ID_NONE) {
		int r1 = csg_hook_unregister(bus, CSG_HOOK_WIRE_HEADERS, binding->wire_hook_id);
		if (r1 != CSG_HOOK_OK) {
			rc = r1;
		}
		binding->wire_hook_id = CSG_HOOK_ID_NONE;
	}
	if (binding->rpc_hook_id != CSG_HOOK_ID_NONE) {
		int r2 = csg_hook_unregister(bus, CSG_HOOK_RPC_OUT, binding->rpc_hook_id);
		if (r2 != CSG_HOOK_OK) {
			rc = r2;
		}
		binding->rpc_hook_id = CSG_HOOK_ID_NONE;
	}
	return rc;
}
