#include "uikit/terminal/csg_terminal_shell_env.h"

#include <ctype.h>
#include <string.h>

/* Verbatim from parity/reverse/asar/dist/loginShellPolicy.js:12-43 */
static const csg_env_kv_const_t k_injected_env[] = {
	{ "ANTIGRAVITY_RESOLVING_ENVIRONMENT", "1" },
	{ "DISABLE_AUTO_UPDATE",               "true" },
	{ "ZSH_TMUX_AUTOSTARTED",              "true" },
	{ "ZSH_TMUX_AUTOSTART",                "false" }
};

static const char *const k_dropped_vars[] = {
	"PWD",
	"OLDPWD",
	"SHLVL",
	"_",
	"PS1",
	"PS2",
	"PROMPT_COMMAND",
	"TERM",
	"COLUMNS",
	"LINES",
	"SSH_CLIENT"
};

static const char *const k_shells_reading_stdin[] = {
	"csh",
	"tcsh"
};

/* Verbatim from parity/reverse/asar/dist/wsl.js:103-120 */
static const char *const k_wsl_extra_skipped[] = {
	"ANTIGRAVITY_SERVER_CSRF_TOKEN",
	"AGY_REQUIRE_AUTHENTICATED_UI_BOOTSTRAP",
	"ANTIGRAVITY_VSCODE_HOST",
	"AGY_WSL_ENV_EXPORTS",
	"AGY_BROWSER_ACTIVE_PORT_FILE",
	"AGY_BROWSER_WS_URL",
	"CHROME_DEVTOOLS_MCP_JS",
	"CHROME_DEVTOOLS_MCP_NO_CONFIG_DISCOVERY",
	"CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS",
	"CHROME_DEVTOOLS_MCP_NO_UPDATE_CHECKS",
	"HOME",
	"IFS"
};

const csg_env_kv_const_t *csg_login_shell_injected_env(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_injected_env) / sizeof(k_injected_env[0]);
	return k_injected_env;
}

const char *const *csg_login_shell_dropped_vars(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_dropped_vars) / sizeof(k_dropped_vars[0]);
	return k_dropped_vars;
}

const char *const *csg_login_shells_reading_stdin(size_t *out_count) {
	if (out_count) *out_count = sizeof(k_shells_reading_stdin) / sizeof(k_shells_reading_stdin[0]);
	return k_shells_reading_stdin;
}

bool csg_login_shell_is_skipped_var(const char *name) {
	if (!name || !name[0]) return true;
	for (size_t i = 0; i < sizeof(k_injected_env) / sizeof(k_injected_env[0]); i++) {
		if (strcmp(k_injected_env[i].key, name) == 0) return true;
	}
	for (size_t i = 0; i < sizeof(k_dropped_vars) / sizeof(k_dropped_vars[0]); i++) {
		if (strcmp(k_dropped_vars[i], name) == 0) return true;
	}
	return false;
}

bool csg_login_shell_reads_stdin(const char *shell_name) {
	if (!shell_name || !shell_name[0]) return false;
	const char *base = strrchr(shell_name, '/');
	const char *s = base ? base + 1 : shell_name;
	for (size_t i = 0; i < sizeof(k_shells_reading_stdin) / sizeof(k_shells_reading_stdin[0]); i++) {
		if (strcmp(k_shells_reading_stdin[i], s) == 0) return true;
	}
	return false;
}

/* Line-bounded ANSI OSC + CSI stripper matching loginShellEnv.js:75-81 */
size_t csg_shell_strip_ansi(const char *src, size_t src_len, char *dst, size_t dst_cap) {
	if (!src || !dst || dst_cap == 0) return 0;
	size_t i = 0;
	size_t w = 0;
	while (i < src_len && w + 1u < dst_cap) {
		if ((unsigned char)src[i] == 0x1Bu && i + 1u < src_len) {
			if (src[i + 1u] == ']') {
				/* OSC: ESC ] ... (BEL | ESC \ | \n) */
				i += 2u;
				while (i < src_len && src[i] != '\n') {
					if ((unsigned char)src[i] == 0x07u) { i++; break; }
					if ((unsigned char)src[i] == 0x1Bu && i + 1u < src_len && src[i + 1u] == '\\') {
						i += 2u;
						break;
					}
					i++;
				}
				continue;
			}
			if (src[i + 1u] == '[') {
				/* CSI: ESC [ [0-9;?]* [ -/]* [@-~] */
				i += 2u;
				while (i < src_len && ((src[i] >= '0' && src[i] <= '?') || (src[i] >= ' ' && src[i] <= '/'))) {
					i++;
				}
				if (i < src_len && src[i] >= '@' && src[i] <= '~') i++;
				continue;
			}
		}
		dst[w++] = src[i++];
	}
	dst[w] = '\0';
	return w;
}

static const char *find_substr(const char *hay, size_t hay_len, const char *needle, size_t nlen) {
	if (!hay || !needle || nlen == 0 || hay_len < nlen) return NULL;
	for (size_t i = 0; i + nlen <= hay_len; i++) {
		if (memcmp(hay + i, needle, nlen) == 0) return hay + i;
	}
	return NULL;
}

/* Verbatim framing & filtering of parity/reverse/asar/dist/loginShellEnv.js:87-108 */
bool csg_parse_shell_env_output(const char *stdout_buf, size_t stdout_len,
                                csg_shell_env_result_t *out) {
	if (!out) return false;
	memset(out, 0, sizeof(*out));
	if (!stdout_buf || stdout_len == 0) return false;

	const char *delim = CSG_SHELL_ENV_DELIMITER;
	const size_t dlen = strlen(delim);
	const char *start = find_substr(stdout_buf, stdout_len, delim, dlen);
	if (!start) return false;

	const char *after_start = start + dlen;
	size_t rem = (size_t)((stdout_buf + stdout_len) - after_start);

	/* End delimiter must start a line: "\n" + DELIMITER */
	char end_pat[64];
	if (dlen + 2u > sizeof(end_pat)) return false;
	end_pat[0] = '\n';
	memcpy(end_pat + 1, delim, dlen);
	end_pat[1 + dlen] = '\0';

	const char *end = find_substr(after_start, rem, end_pat, dlen + 1u);
	if (!end) return false;

	size_t frame_len = (size_t)(end - after_start);
	/* Stream line-by-line ANSI stripping to avoid fixed 4KB whole-buffer truncation */
	char line_buf[CSG_SHELL_ENV_KEY_MAX + CSG_SHELL_ENV_VAL_MAX + 64u];

	bool any = false;
	size_t pos = 0;
	while (pos < frame_len) {
		size_t nl = pos;
		while (nl < frame_len && after_start[nl] != '\n') nl++;
		size_t raw_line_len = nl - pos;
		if (raw_line_len > 0 && after_start[pos + raw_line_len - 1u] == '\r') raw_line_len--;

		size_t line_len = csg_shell_strip_ansi(after_start + pos, raw_line_len, line_buf, sizeof(line_buf));
		const char *eq = NULL;
		for (size_t k = 0; k < line_len; k++) {
			if (line_buf[k] == '=') { eq = line_buf + k; break; }
		}
		if (eq && eq > line_buf) {
			any = true;
			size_t klen = (size_t)(eq - line_buf);
			size_t vlen = line_len - klen - 1u;
			if (klen < CSG_SHELL_ENV_KEY_MAX) {
				char key[CSG_SHELL_ENV_KEY_MAX];
				memcpy(key, line_buf, klen);
				key[klen] = '\0';
				if (!csg_login_shell_is_skipped_var(key) && out->count < CSG_SHELL_ENV_MAX_ENTRIES) {
					csg_shell_env_entry_t *e = &out->entries[out->count++];
					memcpy(e->key, key, klen + 1u);
					size_t copy_v = vlen < (CSG_SHELL_ENV_VAL_MAX - 1u) ? vlen : (CSG_SHELL_ENV_VAL_MAX - 1u);
					if (copy_v > 0) memcpy(e->val, eq + 1, copy_v);
					e->val[copy_v] = '\0';
				}
			}
		}
		pos = nl + 1u;
	}
	out->valid = any;
	return any;
}

/* wsl.js: exclude Docker Desktop / Rancher internal distros */
bool csg_wsl_is_supported_distro(const char *name) {
	if (!name || !name[0]) return false;
	if (strncmp(name, "docker-desktop", 14) == 0) return false;
	if (strncmp(name, "rancher-desktop", 15) == 0) return false;
	return true;
}

size_t csg_wsl_parse_list_output(const char *raw, size_t raw_len, csg_wsl_list_t *out) {
	if (!out) return 0;
	memset(out, 0, sizeof(*out));
	if (!raw || raw_len == 0) return 0;

	size_t pos = 0;
	while (pos < raw_len && out->count < CSG_WSL_MAX_DISTROS) {
		size_t nl = pos;
		while (nl < raw_len && raw[nl] != '\n') nl++;
		size_t len = nl - pos;
		while (len > 0 && (raw[pos + len - 1u] == '\r' || raw[pos + len - 1u] == ' ' || raw[pos + len - 1u] == '\t')) len--;
		size_t start = pos;
		while (len > 0 && (raw[start] == ' ' || raw[start] == '\t')) { start++; len--; }

		if (len > 0) {
			bool is_def = false;
			if (raw[start] == '*') {
				is_def = true;
				start++;
				len--;
				while (len > 0 && (raw[start] == ' ' || raw[start] == '\t')) { start++; len--; }
			}
			/* Take first token (distro name) */
			size_t tlen = 0;
			while (tlen < len && raw[start + tlen] != ' ' && raw[start + tlen] != '\t') tlen++;
			if (tlen > 0 && !(tlen == 4 && strncmp(raw + start, "NAME", 4) == 0)) {
				csg_wsl_distro_t *d = &out->distros[out->count++];
				size_t cp = tlen < (CSG_WSL_NAME_MAX - 1u) ? tlen : (CSG_WSL_NAME_MAX - 1u);
				memcpy(d->name, raw + start, cp);
				d->name[cp] = '\0';
				d->is_default = is_def;
				d->supported  = csg_wsl_is_supported_distro(d->name);
			}
		}
		pos = nl + 1u;
	}
	return out->count;
}

bool csg_wsl_windows_to_distro_path(const char *win_path, char *out, size_t out_cap) {
	if (!win_path || !out || out_cap < 8u) return false;
	if (isalpha((unsigned char)win_path[0]) && win_path[1] == ':' &&
	    (win_path[2] == '\\' || win_path[2] == '/' || win_path[2] == '\0')) {
		size_t w = 0;
		const char *prefix = "/mnt/";
		memcpy(out, prefix, 5u);
		w = 5u;
		out[w++] = (char)tolower((unsigned char)win_path[0]);
		const char *p = win_path + 2;
		while (*p && w + 1u < out_cap) {
			out[w++] = (*p == '\\') ? '/' : *p;
			p++;
		}
		out[w] = '\0';
		return true;
	}
	return false;
}

bool csg_wsl_distro_to_windows_path(const char *distro, const char *linux_path,
                                    char *out, size_t out_cap) {
	if (!distro || !distro[0] || !linux_path || linux_path[0] != '/' || !out || out_cap < 16u) {
		return false;
	}
	const char *prefix = "\\\\wsl.localhost\\";
	size_t plen = strlen(prefix);
	size_t dlen = strlen(distro);
	size_t llen = strlen(linux_path);
	if (plen + dlen + llen + 1u > out_cap) return false;
	memcpy(out, prefix, plen);
	memcpy(out + plen, distro, dlen);
	size_t w = plen + dlen;
	for (size_t i = 0; i < llen; i++) {
		out[w++] = (linux_path[i] == '/') ? '\\' : linux_path[i];
	}
	out[w] = '\0';
	return true;
}

bool csg_wsl_is_skipped_env_var(const char *name) {
	if (csg_login_shell_is_skipped_var(name)) return true;
	for (size_t i = 0; i < sizeof(k_wsl_extra_skipped) / sizeof(k_wsl_extra_skipped[0]); i++) {
		if (strcmp(k_wsl_extra_skipped[i], name) == 0) return true;
	}
	return false;
}

static bool is_valid_env_name(const char *s) {
	if (!s || (!isalpha((unsigned char)s[0]) && s[0] != '_')) return false;
	for (size_t i = 1; s[i] != '\0'; i++) {
		if (!isalnum((unsigned char)s[i]) && s[i] != '_') return false;
	}
	return true;
}

size_t csg_wsl_build_env_exports(const csg_shell_env_entry_t *entries, size_t count,
                                 char *out, size_t out_cap) {
	if (!entries || !out || out_cap == 0) return 0;
	size_t w = 0;
	out[0] = '\0';
	for (size_t i = 0; i < count; i++) {
		const char *k = entries[i].key;
		const char *v = entries[i].val;
		if (!is_valid_env_name(k) || csg_wsl_is_skipped_env_var(k)) continue;
		const char *hdr = "export ";
		size_t hlen = 7u;
		size_t klen = strlen(k);
		if (w + hlen + klen + 4u >= out_cap) break;
		memcpy(out + w, hdr, hlen); w += hlen;
		memcpy(out + w, k, klen); w += klen;
		out[w++] = '=';
		out[w++] = '\'';
		for (size_t j = 0; v[j] != '\0'; j++) {
			if (v[j] == '\'') {
				if (w + 5u >= out_cap) break;
				memcpy(out + w, "'\\''", 4u);
				w += 4u;
			} else {
				if (w + 2u >= out_cap) break;
				out[w++] = v[j];
			}
		}
		if (w + 2u < out_cap) {
			out[w++] = '\'';
			out[w++] = '\n';
		}
	}
	out[w] = '\0';
	return w;
}
