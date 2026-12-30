#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif
#if defined(__APPLE__) && !defined(_DARWIN_C_SOURCE)
#define _DARWIN_C_SOURCE 1
#endif

#include "firejail/csg_firejail.h"

#include <ctype.h>
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/stat.h>
#include <unistd.h>

#define CSG_FJ_JSON_MAX_BYTES (256u * 1024u)
#define CSG_FJ_JSON_MAX_DEPTH 16u

void csg_firejail_config_init(csg_firejail_config_t *cfg) {
    if (!cfg) {
        return;
    }
    memset(cfg, 0, sizeof(*cfg));
    cfg->private_tmp = true;
    cfg->noprofile = true;
    cfg->tab = true;
    cfg->nonewprivs = true;
    cfg->noroot = true;
    cfg->target_mode = CSG_FJ_TARGET_HOST;
}

const char *csg_firejail_strerror(csg_fj_err_t err) {
    switch (err) {
    case CSG_FJ_OK:
        return "ok";
    case CSG_FJ_ERR_INVALID_ARG:
        return "invalid argument";
    case CSG_FJ_ERR_VALIDATION:
        return "validation failed";
    case CSG_FJ_ERR_PARSE:
        return "parse failed";
    case CSG_FJ_ERR_OVERFLOW:
        return "buffer overflow";
    case CSG_FJ_ERR_DUPLICATE:
        return "duplicate jail name";
    case CSG_FJ_ERR_IO:
        return "i/o error";
    default:
        return "unknown error";
    }
}

static bool is_shell_meta(unsigned char c) {
    switch (c) {
    case ';':
    case '|':
    case '&':
    case '$':
    case '`':
    case '<':
    case '>':
    case '(':
    case ')':
    case '{':
    case '}':
    case '\\':
    case '"':
    case '\'':
        return true;
    default:
        return false;
    }
}

static bool has_parent_traversal(const char *path) {
    const char *p = path;
    while (*p != '\0') {
        if ((p == path || p[-1] == '/') &&
            p[0] == '.' && p[1] == '.' &&
            (p[2] == '\0' || p[2] == '/')) {
            return true;
        }
        p++;
    }
    return false;
}

static bool is_safe_value(const char *s, size_t max_len) {
    size_t len = 0u;
    if (!s) {
        return false;
    }
    if (s[0] == '\0') {
        return true;
    }
    if (s[0] == '-') {
        return false;
    }
    for (len = 0u; s[len] != '\0'; len++) {
        unsigned char c = (unsigned char)s[len];
        if (len >= max_len) {
            return false;
        }
        if (c < 0x20u || c == 0x7fu || isspace(c) || is_shell_meta(c)) {
            return false;
        }
    }
    return true;
}

bool csg_firejail_validate_name(const char *name) {
    size_t i = 0u;
    if (!name || name[0] == '\0' || name[0] == '-') {
        return false;
    }
    if (strcmp(name, ".") == 0 || strcmp(name, "..") == 0) {
        return false;
    }
    for (i = 0u; name[i] != '\0'; i++) {
        unsigned char c = (unsigned char)name[i];
        if (i >= CSG_FJ_NAME_MAX - 1u) {
            return false;
        }
        if (!(isalnum(c) || c == '.' || c == '_' || c == '-')) {
            return false;
        }
    }
    return true;
}

bool csg_firejail_validate_path(const char *path) {
    size_t i = 0u;
    if (!path || path[0] == '\0' || path[0] == '-') {
        return false;
    }
    for (i = 0u; path[i] != '\0'; i++) {
        unsigned char c = (unsigned char)path[i];
        if (i >= CSG_FJ_PATH_MAX - 1u) {
            return false;
        }
        if (c < 0x20u || c == 0x7fu || is_shell_meta(c)) {
            return false;
        }
    }
    if (has_parent_traversal(path)) {
        return false;
    }
    return true;
}

bool csg_firejail_validate_ssh_host(const char *host) {
    size_t len = 0u;
    size_t start = 0u;
    size_t end = 0u;
    bool bracketed = false;
    bool has_alnum = false;
    size_t i = 0u;

    if (!host || host[0] == '\0' || host[0] == '-' || host[0] == '.') {
        return false;
    }
    len = strlen(host);
    if (len >= CSG_FJ_HOST_MAX) {
        return false;
    }
    if (host[0] == '[') {
        if (len < 3u || host[len - 1u] != ']') {
            return false;
        }
        bracketed = true;
        start = 1u;
        end = len - 1u;
    } else {
        if (host[len - 1u] == '.') {
            return false;
        }
        end = len;
    }
    for (i = start; i < end; i++) {
        unsigned char c = (unsigned char)host[i];
        if (bracketed) {
            if (isxdigit(c)) {
                has_alnum = true;
                continue;
            }
            if (c != ':' && c != '.') {
                return false;
            }
        } else {
            if (isalnum(c)) {
                has_alnum = true;
                continue;
            }
            if (c != '.' && c != '_' && c != '-') {
                return false;
            }
            if (c == '.' && i > start && host[i - 1u] == '.') {
                return false;
            }
        }
    }
    return has_alnum;
}

bool csg_firejail_validate_ssh_user(const char *user) {
    size_t i = 0u;
    if (!user) {
        return false;
    }
    if (user[0] == '\0') {
        return true;
    }
    if (user[0] == '-') {
        return false;
    }
    for (i = 0u; user[i] != '\0'; i++) {
        unsigned char c = (unsigned char)user[i];
        if (i >= CSG_FJ_USER_MAX - 1u) {
            return false;
        }
        if (!(isalnum(c) || c == '.' || c == '_' || c == '-')) {
            return false;
        }
    }
    return true;
}

bool csg_firejail_validate_port(uint16_t port) {
    (void)port;
    /* 0 means default SSH port; 1..65535 are all valid TCP ports. */
    return true;
}

static bool is_proxy_token_safe(const char *s, size_t len) {
    size_t i = 0u;
    if (len == 0u) {
        return false;
    }
    for (i = 0u; i < len; i++) {
        unsigned char c = (unsigned char)s[i];
        if (c <= 0x20u || c == 0x7fu || is_shell_meta(c)) {
            return false;
        }
    }
    return true;
}

bool csg_firejail_validate_proxy_line(const char *line) {
    const char *p = NULL;
    const char *tokens[6];
    size_t lens[6];
    size_t ntok = 0u;
    size_t total = 0u;
    unsigned long port = 0ul;
    size_t i = 0u;
    char host_buf[CSG_FJ_HOST_MAX];

    if (!line || line[0] == '\0') {
        return false;
    }
    total = strlen(line);
    if (total >= CSG_FJ_PROXY_LINE_MAX) {
        return false;
    }
    for (i = 0u; i < total; i++) {
        unsigned char c = (unsigned char)line[i];
        if (c < 0x20u || c == 0x7fu || is_shell_meta(c)) {
            return false;
        }
    }

    p = line;
    while (*p != '\0') {
        while (*p == ' ' || *p == '\t') {
            p++;
        }
        if (*p == '\0') {
            break;
        }
        if (ntok >= 6u) {
            return false;
        }
        tokens[ntok] = p;
        while (*p != '\0' && *p != ' ' && *p != '\t') {
            p++;
        }
        lens[ntok] = (size_t)(p - tokens[ntok]);
        ntok++;
    }

    /* Format: <type> <host> <port> [user] [pass] */
    if (ntok < 3u || ntok > 5u) {
        return false;
    }
    if (!((lens[0] == 6u && strncmp(tokens[0], "socks4", 6u) == 0) ||
          (lens[0] == 6u && strncmp(tokens[0], "socks5", 6u) == 0) ||
          (lens[0] == 4u && strncmp(tokens[0], "http", 4u) == 0) ||
          (lens[0] == 3u && strncmp(tokens[0], "raw", 3u) == 0))) {
        return false;
    }
    if (lens[1] == 0u || lens[1] >= sizeof(host_buf)) {
        return false;
    }
    memcpy(host_buf, tokens[1], lens[1]);
    host_buf[lens[1]] = '\0';
    if (!csg_firejail_validate_ssh_host(host_buf)) {
        return false;
    }
    if (lens[2] == 0u || lens[2] > 5u) {
        return false;
    }
    for (i = 0u; i < lens[2]; i++) {
        if (!isdigit((unsigned char)tokens[2][i])) {
            return false;
        }
        port = port * 10ul + (unsigned long)(tokens[2][i] - '0');
    }
    if (port < 1ul || port > 65535ul) {
        return false;
    }
    for (i = 3u; i < ntok; i++) {
        if (!is_proxy_token_safe(tokens[i], lens[i])) {
            return false;
        }
    }
    return true;
}

static bool flag_in_list(const char *flag, const char *const *list, size_t n) {
    size_t i = 0u;
    for (i = 0u; i < n; i++) {
        if (strcmp(flag, list[i]) == 0) {
            return true;
        }
    }
    return false;
}

static bool flag_has_allowed_prefix(const char *flag, const char *const *prefixes, size_t n, size_t *out_val_off) {
    size_t i = 0u;
    for (i = 0u; i < n; i++) {
        size_t plen = strlen(prefixes[i]);
        if (strncmp(flag, prefixes[i], plen) == 0 && flag[plen] != '\0') {
            if (out_val_off) {
                *out_val_off = plen;
            }
            return true;
        }
    }
    return false;
}

bool csg_firejail_validate_extra_flag(const char *flag) {
    static const char *const exact_allowed[] = {
        "--nodbus", "--no3d", "--nosound", "--novideo", "--nodvd", "--notv",
        "--nou2f", "--noinput", "--noprinters", "--nogroups", "--nonewprivs",
        "--noroot", "--nouser", "--private-dev", "--private-tmp",
        "--private-cache", "--private-etc", "--private-opt", "--private-srv",
        "--private-cwd", "--seccomp", "--apparmor", "--disable-mnt",
        "--caps.drop=all", "--ipc-namespace", "--net=none", "--netfilter",
        "--machine-id", "--x11=none", "--x11=xorg", "--x11=xephyr",
        "--memory-deny-write-execute", "--restrict-namespaces",
        "--deterministic-exit-code", "--quiet", "--tab", "--keep-dev-shm",
    };
    static const char *const prefix_allowed[] = {
        "--read-only=", "--whitelist=", "--blacklist=", "--protocol=",
        "--seccomp.drop=", "--caps.drop=", "--rlimit-as=", "--rlimit-cpu=",
        "--rlimit-fsize=", "--rlimit-nofile=", "--rlimit-nproc=",
        "--timeout=", "--nice=", "--hostname=", "--dns=", "--ip=",
        "--netns=", "--net=", "--cpu=", "--cgroups=",
    };
    static const char *const denied_prefixes[] = {
        "--output", "--profile", "--private=", "--bind", "--env",
        "--caps.keep", "--noprofile", "--nosandbox", "--ignore",
        "--include", "--chroot", "--shell", "--overlay", "--writable-etc",
        "--writable-var", "--join", "--shutdown", "--allow-debuggers",
        "--allusers", "--trace", "--tracelog", "--private-home",
    };
    size_t i = 0u;
    size_t val_off = 0u;

    if (!flag || flag[0] == '\0') {
        return false;
    }
    for (i = 0u; flag[i] != '\0'; i++) {
        unsigned char c = (unsigned char)flag[i];
        if (i >= CSG_FJ_ARG_MAX - 1u) {
            return false;
        }
        if (c < 0x20u || c == 0x7fu || is_shell_meta(c)) {
            return false;
        }
    }
    for (i = 0u; i < sizeof(denied_prefixes) / sizeof(denied_prefixes[0]); i++) {
        size_t dlen = strlen(denied_prefixes[i]);
        if (strncmp(flag, denied_prefixes[i], dlen) == 0) {
            return false;
        }
    }
    if (flag_in_list(flag, exact_allowed, sizeof(exact_allowed) / sizeof(exact_allowed[0]))) {
        return true;
    }
    if (flag_has_allowed_prefix(flag, prefix_allowed, sizeof(prefix_allowed) / sizeof(prefix_allowed[0]), &val_off)) {
        const char *val = flag + val_off;
        if (has_parent_traversal(val) || val[0] == '\0') {
            return false;
        }
        for (i = 0u; val[i] != '\0'; i++) {
            unsigned char c = (unsigned char)val[i];
            if (isspace(c) || c == '*' || c == '?' || c == '[' || c == ']') {
                return false;
            }
        }
        return true;
    }
    return false;
}

static bool is_root_only_path(const char *path) {
    const char *p = path;
    if (!path || path[0] != '/') {
        return false;
    }
    while (*p != '\0') {
        if (*p == '/') {
            p++;
            continue;
        }
        if (p[0] == '.' && (p[1] == '\0' || p[1] == '/')) {
            p++;
            continue;
        }
        return false;
    }
    return true;
}

csg_fj_err_t csg_firejail_validate_config(const csg_firejail_config_t *cfg) {
    size_t i = 0u;
    if (!cfg) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    if (!csg_firejail_validate_name(cfg->name)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    if (!csg_firejail_validate_path(cfg->private_dir) || is_root_only_path(cfg->private_dir)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    if (cfg->profile[0] != '\0' && !csg_firejail_validate_path(cfg->profile)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    if (!is_safe_value(cfg->net, CSG_FJ_FIELD_MAX - 1u) ||
        !is_safe_value(cfg->netns, CSG_FJ_FIELD_MAX - 1u) ||
        !is_safe_value(cfg->dns, CSG_FJ_FIELD_MAX - 1u) ||
        !is_safe_value(cfg->ip, CSG_FJ_FIELD_MAX - 1u) ||
        !is_safe_value(cfg->hostname, CSG_FJ_FIELD_MAX - 1u) ||
        !is_safe_value(cfg->timeout, CSG_FJ_FIELD_MAX - 1u)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    /* nice allows a leading minus for negative priority values (e.g. -5). */
    if (cfg->nice[0] != '\0') {
        size_t start = (cfg->nice[0] == '-') ? 1u : 0u;
        if (cfg->nice[start] == '\0') {
            return CSG_FJ_ERR_VALIDATION;
        }
        for (i = start; cfg->nice[i] != '\0'; i++) {
            if (!isdigit((unsigned char)cfg->nice[i])) {
                return CSG_FJ_ERR_VALIDATION;
            }
        }
    }
    if (cfg->extra_flag_count > CSG_FJ_EXTRA_MAX) {
        return CSG_FJ_ERR_VALIDATION;
    }
    for (i = 0u; i < cfg->extra_flag_count; i++) {
        if (!csg_firejail_validate_extra_flag(cfg->extra_flags[i])) {
            return CSG_FJ_ERR_VALIDATION;
        }
    }
    if (cfg->proxy_count > CSG_FJ_PROXY_MAX) {
        return CSG_FJ_ERR_VALIDATION;
    }
    for (i = 0u; i < cfg->proxy_count; i++) {
        if (!csg_firejail_validate_proxy_line(cfg->proxies[i])) {
            return CSG_FJ_ERR_VALIDATION;
        }
    }
    if (cfg->target_mode != CSG_FJ_TARGET_HOST && cfg->target_mode != CSG_FJ_TARGET_REMOTE) {
        return CSG_FJ_ERR_VALIDATION;
    }
    if (cfg->remote_host[0] != '\0' && !csg_firejail_validate_ssh_host(cfg->remote_host)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    if (cfg->target_mode == CSG_FJ_TARGET_REMOTE && cfg->remote_host[0] == '\0') {
        return CSG_FJ_ERR_VALIDATION;
    }
    if (!csg_firejail_validate_ssh_user(cfg->remote_user)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    if (!csg_firejail_validate_port(cfg->remote_port)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    return CSG_FJ_OK;
}

static csg_fj_err_t copy_str_bounded(char *dst, size_t dst_cap, const char *src) {
    size_t len = 0u;
    if (!dst || dst_cap == 0u || !src) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    len = strlen(src);
    if (len >= dst_cap) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    memcpy(dst, src, len + 1u);
    return CSG_FJ_OK;
}

csg_fj_err_t csg_firejail_expand_tilde(const char *path, char *out, size_t out_cap) {
    const char *home = NULL;
    int written = 0;
    if (!path || !out || out_cap == 0u) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    home = getenv("HOME");
    if (strcmp(path, "~") == 0 && home && home[0] != '\0') {
        return copy_str_bounded(out, out_cap, home);
    }
    if (path[0] == '~' && path[1] == '/' && home && home[0] != '\0') {
        written = snprintf(out, out_cap, "%s%s", home, path + 1);
        if (written < 0 || (size_t)written >= out_cap) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        return CSG_FJ_OK;
    }
    return copy_str_bounded(out, out_cap, path);
}

size_t csg_firejail_discover_paths(char out[][CSG_FJ_PATH_MAX], size_t max_out) {
    const char *override = NULL;
    const char *xdg = NULL;
    const char *home = NULL;
    char config_base[CSG_FJ_PATH_MAX];
    size_t count = 0u;
    static const char *const suffixes[] = {
        "Code - Insiders/User/globalStorage/e9x.firejail-manager/jails.json",
        "Code/User/globalStorage/e9x.firejail-manager/jails.json",
        "Darkmatter/User/globalStorage/e9x.firejail-manager/jails.json",
        "Antigravity/User/globalStorage/e9x.firejail-manager/jails.json",
        "jailmanager/jails.json"
    };
    size_t i = 0u;

    if (!out || max_out == 0u) {
        return 0u;
    }

    override = getenv("CSG_JAILS_JSON");
    if (override && override[0] != '\0' && count < max_out) {
        if (csg_firejail_expand_tilde(override, out[count], CSG_FJ_PATH_MAX) == CSG_FJ_OK) {
            count++;
        }
    }

    xdg = getenv("XDG_CONFIG_HOME");
    home = getenv("HOME");
    if (xdg && xdg[0] != '\0') {
        if (copy_str_bounded(config_base, sizeof(config_base), xdg) != CSG_FJ_OK) {
            return count;
        }
    } else if (home && home[0] != '\0') {
        int n = snprintf(config_base, sizeof(config_base), "%s/.config", home);
        if (n < 0 || (size_t)n >= sizeof(config_base)) {
            return count;
        }
    } else {
        return count;
    }

    for (i = 0u; i < sizeof(suffixes) / sizeof(suffixes[0]) && count < max_out; i++) {
        int n = snprintf(out[count], CSG_FJ_PATH_MAX, "%s/%s", config_base, suffixes[i]);
        if (n > 0 && (size_t)n < CSG_FJ_PATH_MAX) {
            count++;
        }
    }
    return count;
}

bool csg_firejail_find_existing_config(char *out, size_t out_cap) {
    char candidates[CSG_FJ_MAX_DISCOVER_PATHS][CSG_FJ_PATH_MAX];
    size_t n = 0u;
    size_t i = 0u;

    if (!out || out_cap == 0u) {
        return false;
    }
    n = csg_firejail_discover_paths(candidates, CSG_FJ_MAX_DISCOVER_PATHS);
    for (i = 0u; i < n; i++) {
        FILE *fp = fopen(candidates[i], "rb");
        if (fp) {
            fclose(fp);
            return copy_str_bounded(out, out_cap, candidates[i]) == CSG_FJ_OK;
        }
    }
    return false;
}

/* ---- Strict RFC 8259 JSON parser ---- */

typedef struct {
    const char *src;
    size_t pos;
    size_t len;
} json_cursor_t;

static void json_skip_ws(json_cursor_t *c) {
    while (c->pos < c->len) {
        char ch = c->src[c->pos];
        if (ch == ' ' || ch == '\t' || ch == '\r' || ch == '\n') {
            c->pos++;
        } else {
            break;
        }
    }
}

static bool json_parse_hex4(json_cursor_t *c, uint32_t *out) {
    uint32_t val = 0u;
    size_t i = 0u;
    if (c->pos + 4u > c->len) {
        return false;
    }
    for (i = 0u; i < 4u; i++) {
        char ch = c->src[c->pos++];
        val <<= 4u;
        if (ch >= '0' && ch <= '9') {
            val |= (uint32_t)(ch - '0');
        } else if (ch >= 'a' && ch <= 'f') {
            val |= (uint32_t)(ch - 'a' + 10);
        } else if (ch >= 'A' && ch <= 'F') {
            val |= (uint32_t)(ch - 'A' + 10);
        } else {
            return false;
        }
    }
    *out = val;
    return true;
}

static bool json_emit_utf8(char *out, size_t out_cap, size_t *idx, uint32_t cp) {
    if (cp <= 0x7fu) {
        if (*idx + 1u >= out_cap) {
            return false;
        }
        out[(*idx)++] = (char)cp;
        return true;
    }
    if (cp <= 0x7ffu) {
        if (*idx + 2u >= out_cap) {
            return false;
        }
        out[(*idx)++] = (char)(0xc0u | (cp >> 6u));
        out[(*idx)++] = (char)(0x80u | (cp & 0x3fu));
        return true;
    }
    if (cp <= 0xffffu) {
        if (*idx + 3u >= out_cap) {
            return false;
        }
        out[(*idx)++] = (char)(0xe0u | (cp >> 12u));
        out[(*idx)++] = (char)(0x80u | ((cp >> 6u) & 0x3fu));
        out[(*idx)++] = (char)(0x80u | (cp & 0x3fu));
        return true;
    }
    if (cp <= 0x10ffffu) {
        if (*idx + 4u >= out_cap) {
            return false;
        }
        out[(*idx)++] = (char)(0xf0u | (cp >> 18u));
        out[(*idx)++] = (char)(0x80u | ((cp >> 12u) & 0x3fu));
        out[(*idx)++] = (char)(0x80u | ((cp >> 6u) & 0x3fu));
        out[(*idx)++] = (char)(0x80u | (cp & 0x3fu));
        return true;
    }
    return false;
}

static csg_fj_err_t json_parse_string(json_cursor_t *c, char *out, size_t out_cap) {
    size_t idx = 0u;
    json_skip_ws(c);
    if (c->pos >= c->len || c->src[c->pos] != '"') {
        return CSG_FJ_ERR_PARSE;
    }
    c->pos++;
    while (c->pos < c->len) {
        unsigned char ch = (unsigned char)c->src[c->pos++];
        if (ch == '"') {
            if (out && out_cap > 0u) {
                out[idx] = '\0';
            }
            return CSG_FJ_OK;
        }
        if (ch < 0x20u) {
            return CSG_FJ_ERR_PARSE;
        }
        if (ch == '\\') {
            char esc = '\0';
            uint32_t cp = 0u;
            if (c->pos >= c->len) {
                return CSG_FJ_ERR_PARSE;
            }
            esc = c->src[c->pos++];
            switch (esc) {
            case '"':
                cp = '"';
                break;
            case '\\':
                cp = '\\';
                break;
            case '/':
                cp = '/';
                break;
            case 'b':
                cp = '\b';
                break;
            case 'f':
                cp = '\f';
                break;
            case 'n':
                cp = '\n';
                break;
            case 'r':
                cp = '\r';
                break;
            case 't':
                cp = '\t';
                break;
            case 'u': {
                uint32_t hi = 0u;
                if (!json_parse_hex4(c, &hi)) {
                    return CSG_FJ_ERR_PARSE;
                }
                if (hi >= 0xd800u && hi <= 0xdbffu) {
                    uint32_t lo = 0u;
                    if (c->pos + 2u > c->len || c->src[c->pos] != '\\' || c->src[c->pos + 1u] != 'u') {
                        return CSG_FJ_ERR_PARSE;
                    }
                    c->pos += 2u;
                    if (!json_parse_hex4(c, &lo) || lo < 0xdc00u || lo > 0xdfffu) {
                        return CSG_FJ_ERR_PARSE;
                    }
                    cp = 0x10000u + (((hi - 0xd800u) << 10u) | (lo - 0xdc00u));
                } else if (hi >= 0xdc00u && hi <= 0xdfffu) {
                    return CSG_FJ_ERR_PARSE;
                } else {
                    cp = hi;
                }
                break;
            }
            default:
                return CSG_FJ_ERR_PARSE;
            }
            if (cp == 0u) {
                return CSG_FJ_ERR_PARSE;
            }
            if (out && out_cap > 0u) {
                if (!json_emit_utf8(out, out_cap, &idx, cp)) {
                    return CSG_FJ_ERR_OVERFLOW;
                }
            }
        } else {
            if (out && out_cap > 0u) {
                if (idx + 1u >= out_cap) {
                    return CSG_FJ_ERR_OVERFLOW;
                }
                out[idx++] = (char)ch;
            }
        }
    }
    return CSG_FJ_ERR_PARSE;
}

static csg_fj_err_t json_parse_bool(json_cursor_t *c, bool *out) {
    json_skip_ws(c);
    if (c->pos + 4u <= c->len && strncmp(c->src + c->pos, "true", 4u) == 0) {
        c->pos += 4u;
        *out = true;
        return CSG_FJ_OK;
    }
    if (c->pos + 5u <= c->len && strncmp(c->src + c->pos, "false", 5u) == 0) {
        c->pos += 5u;
        *out = false;
        return CSG_FJ_OK;
    }
    return CSG_FJ_ERR_PARSE;
}

static csg_fj_err_t json_parse_uint16(json_cursor_t *c, uint16_t *out) {
    unsigned long val = 0ul;
    size_t digits = 0u;
    json_skip_ws(c);
    if (c->pos >= c->len || !isdigit((unsigned char)c->src[c->pos])) {
        return CSG_FJ_ERR_PARSE;
    }
    if (c->src[c->pos] == '0' && c->pos + 1u < c->len && isdigit((unsigned char)c->src[c->pos + 1u])) {
        return CSG_FJ_ERR_PARSE;
    }
    while (c->pos < c->len && isdigit((unsigned char)c->src[c->pos])) {
        val = val * 10ul + (unsigned long)(c->src[c->pos++] - '0');
        digits++;
        if (val > 65535ul) {
            return CSG_FJ_ERR_VALIDATION;
        }
    }
    if (digits == 0u) {
        return CSG_FJ_ERR_PARSE;
    }
    if (c->pos < c->len && (c->src[c->pos] == '.' || c->src[c->pos] == 'e' || c->src[c->pos] == 'E')) {
        return CSG_FJ_ERR_PARSE;
    }
    *out = (uint16_t)val;
    return CSG_FJ_OK;
}

static csg_fj_err_t json_skip_value(json_cursor_t *c, unsigned depth) {
    char ch = '\0';
    if (depth > CSG_FJ_JSON_MAX_DEPTH) {
        return CSG_FJ_ERR_PARSE;
    }
    json_skip_ws(c);
    if (c->pos >= c->len) {
        return CSG_FJ_ERR_PARSE;
    }
    ch = c->src[c->pos];
    if (ch == '"') {
        return json_parse_string(c, NULL, 0u);
    }
    if (ch == '{') {
        c->pos++;
        json_skip_ws(c);
        if (c->pos < c->len && c->src[c->pos] == '}') {
            c->pos++;
            return CSG_FJ_OK;
        }
        for (;;) {
            csg_fj_err_t err = json_parse_string(c, NULL, 0u);
            if (err != CSG_FJ_OK) {
                return err;
            }
            json_skip_ws(c);
            if (c->pos >= c->len || c->src[c->pos] != ':') {
                return CSG_FJ_ERR_PARSE;
            }
            c->pos++;
            err = json_skip_value(c, depth + 1u);
            if (err != CSG_FJ_OK) {
                return err;
            }
            json_skip_ws(c);
            if (c->pos >= c->len) {
                return CSG_FJ_ERR_PARSE;
            }
            if (c->src[c->pos] == ',') {
                c->pos++;
                continue;
            }
            if (c->src[c->pos] == '}') {
                c->pos++;
                return CSG_FJ_OK;
            }
            return CSG_FJ_ERR_PARSE;
        }
    }
    if (ch == '[') {
        c->pos++;
        json_skip_ws(c);
        if (c->pos < c->len && c->src[c->pos] == ']') {
            c->pos++;
            return CSG_FJ_OK;
        }
        for (;;) {
            csg_fj_err_t err = json_skip_value(c, depth + 1u);
            if (err != CSG_FJ_OK) {
                return err;
            }
            json_skip_ws(c);
            if (c->pos >= c->len) {
                return CSG_FJ_ERR_PARSE;
            }
            if (c->src[c->pos] == ',') {
                c->pos++;
                continue;
            }
            if (c->src[c->pos] == ']') {
                c->pos++;
                return CSG_FJ_OK;
            }
            return CSG_FJ_ERR_PARSE;
        }
    }
    if (ch == 't' && c->pos + 4u <= c->len && strncmp(c->src + c->pos, "true", 4u) == 0) {
        c->pos += 4u;
        return CSG_FJ_OK;
    }
    if (ch == 'f' && c->pos + 5u <= c->len && strncmp(c->src + c->pos, "false", 5u) == 0) {
        c->pos += 5u;
        return CSG_FJ_OK;
    }
    if (ch == 'n' && c->pos + 4u <= c->len && strncmp(c->src + c->pos, "null", 4u) == 0) {
        c->pos += 4u;
        return CSG_FJ_OK;
    }
    if (ch == '-' || isdigit((unsigned char)ch)) {
        if (ch == '-') {
            c->pos++;
            if (c->pos >= c->len || !isdigit((unsigned char)c->src[c->pos])) {
                return CSG_FJ_ERR_PARSE;
            }
        }
        if (c->src[c->pos] == '0') {
            c->pos++;
        } else {
            while (c->pos < c->len && isdigit((unsigned char)c->src[c->pos])) {
                c->pos++;
            }
        }
        if (c->pos < c->len && c->src[c->pos] == '.') {
            c->pos++;
            if (c->pos >= c->len || !isdigit((unsigned char)c->src[c->pos])) {
                return CSG_FJ_ERR_PARSE;
            }
            while (c->pos < c->len && isdigit((unsigned char)c->src[c->pos])) {
                c->pos++;
            }
        }
        if (c->pos < c->len && (c->src[c->pos] == 'e' || c->src[c->pos] == 'E')) {
            c->pos++;
            if (c->pos < c->len && (c->src[c->pos] == '+' || c->src[c->pos] == '-')) {
                c->pos++;
            }
            if (c->pos >= c->len || !isdigit((unsigned char)c->src[c->pos])) {
                return CSG_FJ_ERR_PARSE;
            }
            while (c->pos < c->len && isdigit((unsigned char)c->src[c->pos])) {
                c->pos++;
            }
        }
        return CSG_FJ_OK;
    }
    return CSG_FJ_ERR_PARSE;
}

static csg_fj_err_t json_parse_str_array(json_cursor_t *c,
                                         char *dst,
                                         size_t max_items,
                                         size_t item_stride,
                                         size_t *out_count) {
    size_t count = 0u;
    json_skip_ws(c);
    if (c->pos >= c->len || c->src[c->pos] != '[') {
        return CSG_FJ_ERR_PARSE;
    }
    c->pos++;
    json_skip_ws(c);
    if (c->pos < c->len && c->src[c->pos] == ']') {
        c->pos++;
        *out_count = 0u;
        return CSG_FJ_OK;
    }
    for (;;) {
        csg_fj_err_t err = CSG_FJ_OK;
        if (count >= max_items) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        err = json_parse_string(c, dst + count * item_stride, item_stride);
        if (err != CSG_FJ_OK) {
            return err;
        }
        count++;
        json_skip_ws(c);
        if (c->pos >= c->len) {
            return CSG_FJ_ERR_PARSE;
        }
        if (c->src[c->pos] == ',') {
            c->pos++;
            continue;
        }
        if (c->src[c->pos] == ']') {
            c->pos++;
            *out_count = count;
            return CSG_FJ_OK;
        }
        return CSG_FJ_ERR_PARSE;
    }
}

static csg_fj_err_t parse_jail_object(json_cursor_t *c, csg_firejail_config_t *cfg) {
    bool has_name = false;
    bool has_private_dir = false;
    char key[64];

    csg_firejail_config_init(cfg);
    json_skip_ws(c);
    if (c->pos >= c->len || c->src[c->pos] != '{') {
        return CSG_FJ_ERR_PARSE;
    }
    c->pos++;
    json_skip_ws(c);
    if (c->pos < c->len && c->src[c->pos] == '}') {
        return CSG_FJ_ERR_VALIDATION;
    }

    for (;;) {
        csg_fj_err_t err = json_parse_string(c, key, sizeof(key));
        if (err != CSG_FJ_OK) {
            return err;
        }
        json_skip_ws(c);
        if (c->pos >= c->len || c->src[c->pos] != ':') {
            return CSG_FJ_ERR_PARSE;
        }
        c->pos++;

        if (strcmp(key, "name") == 0) {
            err = json_parse_string(c, cfg->name, sizeof(cfg->name));
            has_name = true;
        } else if (strcmp(key, "privateDir") == 0) {
            err = json_parse_string(c, cfg->private_dir, sizeof(cfg->private_dir));
            has_private_dir = true;
        } else if (strcmp(key, "profile") == 0) {
            err = json_parse_string(c, cfg->profile, sizeof(cfg->profile));
        } else if (strcmp(key, "privateTmp") == 0) {
            err = json_parse_bool(c, &cfg->private_tmp);
        } else if (strcmp(key, "noprofile") == 0) {
            err = json_parse_bool(c, &cfg->noprofile);
        } else if (strcmp(key, "tab") == 0) {
            err = json_parse_bool(c, &cfg->tab);
        } else if (strcmp(key, "nonewprivs") == 0) {
            err = json_parse_bool(c, &cfg->nonewprivs);
        } else if (strcmp(key, "noroot") == 0) {
            err = json_parse_bool(c, &cfg->noroot);
        } else if (strcmp(key, "capsDropAll") == 0) {
            err = json_parse_bool(c, &cfg->caps_drop_all);
        } else if (strcmp(key, "seccomp") == 0) {
            err = json_parse_bool(c, &cfg->seccomp);
        } else if (strcmp(key, "apparmor") == 0) {
            err = json_parse_bool(c, &cfg->apparmor);
        } else if (strcmp(key, "nodbus") == 0) {
            err = json_parse_bool(c, &cfg->nodbus);
        } else if (strcmp(key, "no3d") == 0) {
            err = json_parse_bool(c, &cfg->no3d);
        } else if (strcmp(key, "nosound") == 0) {
            err = json_parse_bool(c, &cfg->nosound);
        } else if (strcmp(key, "novideo") == 0) {
            err = json_parse_bool(c, &cfg->novideo);
        } else if (strcmp(key, "nodvd") == 0) {
            err = json_parse_bool(c, &cfg->nodvd);
        } else if (strcmp(key, "notv") == 0) {
            err = json_parse_bool(c, &cfg->notv);
        } else if (strcmp(key, "nou2f") == 0) {
            err = json_parse_bool(c, &cfg->nou2f);
        } else if (strcmp(key, "noinput") == 0) {
            err = json_parse_bool(c, &cfg->noinput);
        } else if (strcmp(key, "privateDev") == 0) {
            err = json_parse_bool(c, &cfg->private_dev);
        } else if (strcmp(key, "privateCache") == 0) {
            err = json_parse_bool(c, &cfg->private_cache);
        } else if (strcmp(key, "disableMnt") == 0) {
            err = json_parse_bool(c, &cfg->disable_mnt);
        } else if (strcmp(key, "writableVar") == 0) {
            err = json_parse_bool(c, &cfg->writable_var);
        } else if (strcmp(key, "writableVarLog") == 0) {
            err = json_parse_bool(c, &cfg->writable_var_log);
        } else if (strcmp(key, "writableRunUser") == 0) {
            err = json_parse_bool(c, &cfg->writable_run_user);
        } else if (strcmp(key, "keepDevShm") == 0) {
            err = json_parse_bool(c, &cfg->keep_dev_shm);
        } else if (strcmp(key, "machineId") == 0) {
            err = json_parse_bool(c, &cfg->machine_id);
        } else if (strcmp(key, "net") == 0) {
            err = json_parse_string(c, cfg->net, sizeof(cfg->net));
            if (err == CSG_FJ_OK && strcmp(cfg->net, "none") == 0) {
                cfg->net_none = true;
            }
        } else if (strcmp(key, "netNone") == 0) {
            err = json_parse_bool(c, &cfg->net_none);
            if (err == CSG_FJ_OK && cfg->net_none && cfg->net[0] == '\0') {
                copy_str_bounded(cfg->net, sizeof(cfg->net), "none");
            }
        } else if (strcmp(key, "netns") == 0) {
            err = json_parse_string(c, cfg->netns, sizeof(cfg->netns));
        } else if (strcmp(key, "dns") == 0) {
            err = json_parse_string(c, cfg->dns, sizeof(cfg->dns));
        } else if (strcmp(key, "ip") == 0) {
            err = json_parse_string(c, cfg->ip, sizeof(cfg->ip));
        } else if (strcmp(key, "hostname") == 0) {
            err = json_parse_string(c, cfg->hostname, sizeof(cfg->hostname));
        } else if (strcmp(key, "timeout") == 0) {
            err = json_parse_string(c, cfg->timeout, sizeof(cfg->timeout));
        } else if (strcmp(key, "nice") == 0) {
            err = json_parse_string(c, cfg->nice, sizeof(cfg->nice));
        } else if (strcmp(key, "extraArgs") == 0) {
            err = json_parse_str_array(c, &cfg->extra_flags[0][0],
                                       CSG_FJ_EXTRA_MAX, CSG_FJ_ARG_MAX,
                                       &cfg->extra_flag_count);
        } else if (strcmp(key, "proxychainsEnabled") == 0) {
            err = json_parse_bool(c, &cfg->proxychains_enabled);
        } else if (strcmp(key, "proxychains") == 0) {
            err = json_parse_str_array(c, &cfg->proxies[0][0],
                                       CSG_FJ_PROXY_MAX, CSG_FJ_PROXY_LINE_MAX,
                                       &cfg->proxy_count);
        } else if (strcmp(key, "targetMode") == 0) {
            char mode_buf[32];
            err = json_parse_string(c, mode_buf, sizeof(mode_buf));
            if (err == CSG_FJ_OK) {
                if (strcmp(mode_buf, "host") == 0 || strcmp(mode_buf, "firejail-host") == 0) {
                    cfg->target_mode = CSG_FJ_TARGET_HOST;
                } else if (strcmp(mode_buf, "remote") == 0 || strcmp(mode_buf, "firejail-remote") == 0) {
                    cfg->target_mode = CSG_FJ_TARGET_REMOTE;
                } else {
                    err = CSG_FJ_ERR_VALIDATION;
                }
            }
        } else if (strcmp(key, "remoteHost") == 0) {
            err = json_parse_string(c, cfg->remote_host, sizeof(cfg->remote_host));
        } else if (strcmp(key, "remoteUser") == 0) {
            err = json_parse_string(c, cfg->remote_user, sizeof(cfg->remote_user));
        } else if (strcmp(key, "remotePort") == 0) {
            err = json_parse_uint16(c, &cfg->remote_port);
        } else {
            err = json_skip_value(c, 1u);
        }

        if (err != CSG_FJ_OK) {
            return err;
        }
        json_skip_ws(c);
        if (c->pos >= c->len) {
            return CSG_FJ_ERR_PARSE;
        }
        if (c->src[c->pos] == ',') {
            c->pos++;
            continue;
        }
        if (c->src[c->pos] == '}') {
            c->pos++;
            break;
        }
        return CSG_FJ_ERR_PARSE;
    }

    if (!has_name || !has_private_dir) {
        return CSG_FJ_ERR_VALIDATION;
    }
    return csg_firejail_validate_config(cfg);
}

csg_fj_err_t csg_firejail_parse_jails_json(const char *json,
                                           csg_firejail_config_t *out,
                                           size_t max_out,
                                           size_t *out_count) {
    json_cursor_t cur;
    size_t count = 0u;

    if (!json || !out || !out_count) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    *out_count = 0u;
    cur.src = json;
    cur.pos = 0u;
    cur.len = strlen(json);
    if (cur.len > CSG_FJ_JSON_MAX_BYTES) {
        return CSG_FJ_ERR_OVERFLOW;
    }

    json_skip_ws(&cur);
    if (cur.pos >= cur.len || cur.src[cur.pos] != '[') {
        return CSG_FJ_ERR_PARSE;
    }
    cur.pos++;
    json_skip_ws(&cur);
    if (cur.pos < cur.len && cur.src[cur.pos] == ']') {
        cur.pos++;
        json_skip_ws(&cur);
        if (cur.pos != cur.len) {
            return CSG_FJ_ERR_PARSE;
        }
        return CSG_FJ_OK;
    }

    for (;;) {
        csg_fj_err_t err = CSG_FJ_OK;
        size_t i = 0u;
        if (count >= max_out) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        err = parse_jail_object(&cur, &out[count]);
        if (err != CSG_FJ_OK) {
            return err;
        }
        for (i = 0u; i < count; i++) {
            if (strcmp(out[i].name, out[count].name) == 0) {
                return CSG_FJ_ERR_DUPLICATE;
            }
        }
        count++;
        json_skip_ws(&cur);
        if (cur.pos >= cur.len) {
            return CSG_FJ_ERR_PARSE;
        }
        if (cur.src[cur.pos] == ',') {
            cur.pos++;
            continue;
        }
        if (cur.src[cur.pos] == ']') {
            cur.pos++;
            break;
        }
        return CSG_FJ_ERR_PARSE;
    }

    json_skip_ws(&cur);
    if (cur.pos != cur.len) {
        return CSG_FJ_ERR_PARSE;
    }
    *out_count = count;
    return CSG_FJ_OK;
}

/* ---- JSON serializer ---- */

typedef struct {
    char *buf;
    size_t cap;
    size_t len;
} str_buf_t;

static csg_fj_err_t sb_append(str_buf_t *sb, const char *s, size_t n) {
    if (sb->len + n >= sb->cap) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    memcpy(sb->buf + sb->len, s, n);
    sb->len += n;
    sb->buf[sb->len] = '\0';
    return CSG_FJ_OK;
}

static csg_fj_err_t sb_puts(str_buf_t *sb, const char *s) {
    return sb_append(sb, s, strlen(s));
}

static csg_fj_err_t sb_json_str(str_buf_t *sb, const char *s) {
    csg_fj_err_t err = sb_append(sb, "\"", 1u);
    size_t i = 0u;
    if (err != CSG_FJ_OK) {
        return err;
    }
    for (i = 0u; s[i] != '\0'; i++) {
        unsigned char c = (unsigned char)s[i];
        switch (c) {
        case '"':
            err = sb_append(sb, "\\\"", 2u);
            break;
        case '\\':
            err = sb_append(sb, "\\\\", 2u);
            break;
        case '\b':
            err = sb_append(sb, "\\b", 2u);
            break;
        case '\f':
            err = sb_append(sb, "\\f", 2u);
            break;
        case '\n':
            err = sb_append(sb, "\\n", 2u);
            break;
        case '\r':
            err = sb_append(sb, "\\r", 2u);
            break;
        case '\t':
            err = sb_append(sb, "\\t", 2u);
            break;
        default:
            if (c < 0x20u) {
                char esc[8];
                snprintf(esc, sizeof(esc), "\\u%04x", (unsigned)c);
                err = sb_append(sb, esc, 6u);
            } else {
                err = sb_append(sb, (const char *)&s[i], 1u);
            }
            break;
        }
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    return sb_append(sb, "\"", 1u);
}

static csg_fj_err_t sb_key(str_buf_t *sb, bool *first, const char *key) {
    csg_fj_err_t err = CSG_FJ_OK;
    if (!*first) {
        err = sb_puts(sb, ",\n");
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    *first = false;
    err = sb_puts(sb, "    ");
    if (err != CSG_FJ_OK) {
        return err;
    }
    err = sb_json_str(sb, key);
    if (err != CSG_FJ_OK) {
        return err;
    }
    return sb_puts(sb, ": ");
}

static csg_fj_err_t sb_kv_str(str_buf_t *sb, bool *first, const char *key, const char *val) {
    csg_fj_err_t err = sb_key(sb, first, key);
    if (err != CSG_FJ_OK) {
        return err;
    }
    return sb_json_str(sb, val);
}

static csg_fj_err_t sb_kv_bool(str_buf_t *sb, bool *first, const char *key, bool val) {
    csg_fj_err_t err = sb_key(sb, first, key);
    if (err != CSG_FJ_OK) {
        return err;
    }
    return sb_puts(sb, val ? "true" : "false");
}

static csg_fj_err_t sb_kv_str_array(str_buf_t *sb,
                                    bool *first,
                                    const char *key,
                                    const char *base,
                                    size_t count,
                                    size_t stride) {
    csg_fj_err_t err = sb_key(sb, first, key);
    size_t i = 0u;
    if (err != CSG_FJ_OK) {
        return err;
    }
    if (count == 0u) {
        return sb_puts(sb, "[]");
    }
    err = sb_puts(sb, "[\n");
    if (err != CSG_FJ_OK) {
        return err;
    }
    for (i = 0u; i < count; i++) {
        if (i > 0u) {
            err = sb_puts(sb, ",\n");
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        err = sb_puts(sb, "      ");
        if (err != CSG_FJ_OK) {
            return err;
        }
        err = sb_json_str(sb, base + i * stride);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    return sb_puts(sb, "\n    ]");
}

csg_fj_err_t csg_firejail_serialize_jails_json(const csg_firejail_config_t *configs,
                                               size_t count,
                                               char *out,
                                               size_t out_cap,
                                               size_t *out_len) {
    str_buf_t sb;
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;

    if (!out || out_cap < 3u || (!configs && count > 0u)) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    sb.buf = out;
    sb.cap = out_cap;
    sb.len = 0u;
    out[0] = '\0';

    if (count == 0u) {
        err = sb_puts(&sb, "[]");
        if (err == CSG_FJ_OK && out_len) {
            *out_len = sb.len;
        }
        return err;
    }

    err = sb_puts(&sb, "[\n");
    if (err != CSG_FJ_OK) {
        return err;
    }

    for (i = 0u; i < count; i++) {
        const csg_firejail_config_t *cfg = &configs[i];
        bool first = true;
        const char *net_val = cfg->net_none ? "none" : cfg->net;

        err = csg_firejail_validate_config(cfg);
        if (err != CSG_FJ_OK) {
            return err;
        }
        if (i > 0u) {
            err = sb_puts(&sb, ",\n");
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        err = sb_puts(&sb, "  {\n");
        if (err != CSG_FJ_OK) {
            return err;
        }

        if ((err = sb_kv_str(&sb, &first, "name", cfg->name)) != CSG_FJ_OK ||
            (err = sb_kv_str(&sb, &first, "privateDir", cfg->private_dir)) != CSG_FJ_OK ||
            (cfg->profile[0] != '\0' && (err = sb_kv_str(&sb, &first, "profile", cfg->profile)) != CSG_FJ_OK) ||
            (err = sb_kv_bool(&sb, &first, "privateTmp", cfg->private_tmp)) != CSG_FJ_OK ||
            (err = sb_kv_bool(&sb, &first, "noprofile", cfg->noprofile)) != CSG_FJ_OK ||
            (err = sb_kv_bool(&sb, &first, "tab", cfg->tab)) != CSG_FJ_OK ||
            (net_val[0] != '\0' && (err = sb_kv_str(&sb, &first, "net", net_val)) != CSG_FJ_OK) ||
            (cfg->netns[0] != '\0' && (err = sb_kv_str(&sb, &first, "netns", cfg->netns)) != CSG_FJ_OK) ||
            (cfg->dns[0] != '\0' && (err = sb_kv_str(&sb, &first, "dns", cfg->dns)) != CSG_FJ_OK) ||
            (cfg->ip[0] != '\0' && (err = sb_kv_str(&sb, &first, "ip", cfg->ip)) != CSG_FJ_OK) ||
            (cfg->hostname[0] != '\0' && (err = sb_kv_str(&sb, &first, "hostname", cfg->hostname)) != CSG_FJ_OK) ||
            (cfg->nodbus && (err = sb_kv_bool(&sb, &first, "nodbus", true)) != CSG_FJ_OK) ||
            (cfg->no3d && (err = sb_kv_bool(&sb, &first, "no3d", true)) != CSG_FJ_OK) ||
            (cfg->nosound && (err = sb_kv_bool(&sb, &first, "nosound", true)) != CSG_FJ_OK) ||
            (cfg->novideo && (err = sb_kv_bool(&sb, &first, "novideo", true)) != CSG_FJ_OK) ||
            (cfg->nodvd && (err = sb_kv_bool(&sb, &first, "nodvd", true)) != CSG_FJ_OK) ||
            (cfg->notv && (err = sb_kv_bool(&sb, &first, "notv", true)) != CSG_FJ_OK) ||
            (cfg->nou2f && (err = sb_kv_bool(&sb, &first, "nou2f", true)) != CSG_FJ_OK) ||
            (cfg->noinput && (err = sb_kv_bool(&sb, &first, "noinput", true)) != CSG_FJ_OK) ||
            (cfg->private_dev && (err = sb_kv_bool(&sb, &first, "privateDev", true)) != CSG_FJ_OK) ||
            (err = sb_kv_bool(&sb, &first, "nonewprivs", cfg->nonewprivs)) != CSG_FJ_OK ||
            (err = sb_kv_bool(&sb, &first, "noroot", cfg->noroot)) != CSG_FJ_OK ||
            (cfg->seccomp && (err = sb_kv_bool(&sb, &first, "seccomp", true)) != CSG_FJ_OK) ||
            (cfg->caps_drop_all && (err = sb_kv_bool(&sb, &first, "capsDropAll", true)) != CSG_FJ_OK) ||
            (cfg->apparmor && (err = sb_kv_bool(&sb, &first, "apparmor", true)) != CSG_FJ_OK) ||
            (cfg->private_cache && (err = sb_kv_bool(&sb, &first, "privateCache", true)) != CSG_FJ_OK) ||
            (cfg->disable_mnt && (err = sb_kv_bool(&sb, &first, "disableMnt", true)) != CSG_FJ_OK) ||
            (cfg->writable_var && (err = sb_kv_bool(&sb, &first, "writableVar", true)) != CSG_FJ_OK) ||
            (cfg->writable_var_log && (err = sb_kv_bool(&sb, &first, "writableVarLog", true)) != CSG_FJ_OK) ||
            (cfg->writable_run_user && (err = sb_kv_bool(&sb, &first, "writableRunUser", true)) != CSG_FJ_OK) ||
            (cfg->keep_dev_shm && (err = sb_kv_bool(&sb, &first, "keepDevShm", true)) != CSG_FJ_OK) ||
            (cfg->machine_id && (err = sb_kv_bool(&sb, &first, "machineId", true)) != CSG_FJ_OK) ||
            (cfg->timeout[0] != '\0' && (err = sb_kv_str(&sb, &first, "timeout", cfg->timeout)) != CSG_FJ_OK) ||
            (cfg->nice[0] != '\0' && (err = sb_kv_str(&sb, &first, "nice", cfg->nice)) != CSG_FJ_OK) ||
            (err = sb_kv_str_array(&sb, &first, "extraArgs", &cfg->extra_flags[0][0],
                                   cfg->extra_flag_count, CSG_FJ_ARG_MAX)) != CSG_FJ_OK ||
            (cfg->proxychains_enabled &&
             (err = sb_kv_bool(&sb, &first, "proxychainsEnabled", true)) != CSG_FJ_OK) ||
            (cfg->proxy_count > 0u &&
             (err = sb_kv_str_array(&sb, &first, "proxychains", &cfg->proxies[0][0],
                                    cfg->proxy_count, CSG_FJ_PROXY_LINE_MAX)) != CSG_FJ_OK) ||
            (cfg->target_mode == CSG_FJ_TARGET_REMOTE &&
             (err = sb_kv_str(&sb, &first, "targetMode", "remote")) != CSG_FJ_OK) ||
            (cfg->remote_host[0] != '\0' &&
             (err = sb_kv_str(&sb, &first, "remoteHost", cfg->remote_host)) != CSG_FJ_OK) ||
            (cfg->remote_user[0] != '\0' &&
             (err = sb_kv_str(&sb, &first, "remoteUser", cfg->remote_user)) != CSG_FJ_OK)) {
            return err;
        }
        if (cfg->remote_port != 0u) {
            char pbuf[16];
            snprintf(pbuf, sizeof(pbuf), "%u", (unsigned)cfg->remote_port);
            if ((err = sb_key(&sb, &first, "remotePort")) != CSG_FJ_OK ||
                (err = sb_puts(&sb, pbuf)) != CSG_FJ_OK) {
                return err;
            }
        }

        if ((err = sb_puts(&sb, "\n  }")) != CSG_FJ_OK) {
            return err;
        }
    }

    err = sb_puts(&sb, "\n]");
    if (err == CSG_FJ_OK && out_len) {
        *out_len = sb.len;
    }
    return err;
}

static bool fj_read_urandom_hex(char *out, size_t nbytes) {
    static const char hex[] = "0123456789abcdef";
    unsigned char raw[16];
    size_t got = 0u;
    int fd = -1;
    size_t i = 0u;

    if (!out || nbytes == 0u || nbytes > sizeof(raw)) {
        return false;
    }
    fd = open("/dev/urandom", O_RDONLY | O_CLOEXEC);
    if (fd < 0) {
        return false;
    }
    while (got < nbytes) {
        ssize_t r = read(fd, raw + got, nbytes - got);
        if (r < 0) {
            if (errno == EINTR) {
                continue;
            }
            close(fd);
            return false;
        }
        if (r == 0) {
            close(fd);
            return false;
        }
        got += (size_t)r;
    }
    close(fd);
    for (i = 0u; i < nbytes; i++) {
        out[i * 2u] = hex[(raw[i] >> 4) & 0x0fu];
        out[i * 2u + 1u] = hex[raw[i] & 0x0fu];
    }
    out[nbytes * 2u] = '\0';
    return true;
}

static bool fj_write_all_fd(int fd, const char *buf, size_t len) {
    size_t off = 0u;
    while (off < len) {
        ssize_t w = write(fd, buf + off, len - off);
        if (w < 0) {
            if (errno == EINTR) {
                continue;
            }
            return false;
        }
        off += (size_t)w;
    }
    return true;
}

csg_fj_err_t csg_firejail_load_file(const char *path,
                                    csg_firejail_config_t *out,
                                    size_t max_out,
                                    size_t *out_count) {
    char *buf = NULL;
    int fd = -1;
    struct stat st;
    size_t total = 0u;
    csg_fj_err_t err = CSG_FJ_OK;

    if (!path || !out || !out_count || !csg_firejail_validate_path(path)) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    *out_count = 0u;
    fd = open(path, O_RDONLY | O_NOFOLLOW | O_CLOEXEC);
    if (fd < 0) {
        return CSG_FJ_ERR_IO;
    }
    if (fstat(fd, &st) != 0 || !S_ISREG(st.st_mode)) {
        close(fd);
        return CSG_FJ_ERR_IO;
    }
    if (st.st_size < 0 || (size_t)st.st_size > CSG_FJ_JSON_MAX_BYTES) {
        close(fd);
        return CSG_FJ_ERR_OVERFLOW;
    }
    buf = (char *)malloc((size_t)CSG_FJ_JSON_MAX_BYTES + 1u);
    if (!buf) {
        close(fd);
        return CSG_FJ_ERR_OVERFLOW;
    }
    for (;;) {
        size_t avail = CSG_FJ_JSON_MAX_BYTES - total;
        ssize_t r = 0;
        if (avail == 0u) {
            char probe;
            ssize_t pr = read(fd, &probe, 1u);
            if (pr > 0) {
                close(fd);
                free(buf);
                return CSG_FJ_ERR_OVERFLOW;
            }
            if (pr < 0 && errno == EINTR) {
                continue;
            }
            break;
        }
        r = read(fd, buf + total, avail);
        if (r < 0) {
            if (errno == EINTR) {
                continue;
            }
            close(fd);
            free(buf);
            return CSG_FJ_ERR_IO;
        }
        if (r == 0) {
            break;
        }
        total += (size_t)r;
    }
    close(fd);
    buf[total] = '\0';
    err = csg_firejail_parse_jails_json(buf, out, max_out, out_count);
    free(buf);
    return err;
}

csg_fj_err_t csg_firejail_save_file(const char *path,
                                    const csg_firejail_config_t *configs,
                                    size_t count) {
    char *buf = NULL;
    size_t len = 0u;
    char tmp_path[CSG_FJ_PATH_MAX + 48u];
    int fd = -1;
    int attempt = 0;
    csg_fj_err_t err = CSG_FJ_OK;

    if (!path || !csg_firejail_validate_path(path) || (!configs && count > 0u)) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    buf = (char *)malloc(CSG_FJ_JSON_MAX_BYTES);
    if (!buf) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    err = csg_firejail_serialize_jails_json(configs, count, buf, CSG_FJ_JSON_MAX_BYTES, &len);
    if (err != CSG_FJ_OK) {
        free(buf);
        return err;
    }
    for (attempt = 0; attempt < 8; attempt++) {
        char rnd[25];
        int n = 0;
        if (!fj_read_urandom_hex(rnd, 12u)) {
            free(buf);
            return CSG_FJ_ERR_IO;
        }
        n = snprintf(tmp_path, sizeof(tmp_path), "%s.tmp.%s", path, rnd);
        if (n < 0 || (size_t)n >= sizeof(tmp_path)) {
            free(buf);
            return CSG_FJ_ERR_OVERFLOW;
        }
        fd = open(tmp_path, O_WRONLY | O_CREAT | O_EXCL | O_NOFOLLOW | O_CLOEXEC, 0600);
        if (fd >= 0) {
            break;
        }
        if (errno != EEXIST) {
            free(buf);
            return CSG_FJ_ERR_IO;
        }
    }
    if (fd < 0) {
        free(buf);
        return CSG_FJ_ERR_IO;
    }
    if (fchmod(fd, 0600) != 0 ||
        !fj_write_all_fd(fd, buf, len) ||
        !fj_write_all_fd(fd, "\n", 1u) ||
        fsync(fd) != 0) {
        close(fd);
        (void)unlink(tmp_path);
        free(buf);
        return CSG_FJ_ERR_IO;
    }
    if (close(fd) != 0) {
        (void)unlink(tmp_path);
        free(buf);
        return CSG_FJ_ERR_IO;
    }
    if (rename(tmp_path, path) != 0) {
        (void)unlink(tmp_path);
        free(buf);
        return CSG_FJ_ERR_IO;
    }
    free(buf);
    return CSG_FJ_OK;
}

/* ---- Proxychains4 config renderer ---- */

csg_fj_err_t csg_firejail_render_proxychains_conf(const csg_firejail_config_t *cfg,
                                                  char *out,
                                                  size_t out_cap,
                                                  size_t *out_len) {
    str_buf_t sb;
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;
    static const char header[] =
        "strict_chain\n"
        "proxy_dns\n"
        "remote_dns_subnet 224\n"
        "tcp_read_time_out 15000\n"
        "tcp_connect_time_out 8000\n"
        "[ProxyList]\n";

    if (!cfg || !out || out_cap == 0u) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    sb.buf = out;
    sb.cap = out_cap;
    sb.len = 0u;
    out[0] = '\0';

    err = sb_puts(&sb, header);
    if (err != CSG_FJ_OK) {
        return err;
    }
    for (i = 0u; i < cfg->proxy_count; i++) {
        if (!csg_firejail_validate_proxy_line(cfg->proxies[i])) {
            return CSG_FJ_ERR_VALIDATION;
        }
        if ((err = sb_puts(&sb, cfg->proxies[i])) != CSG_FJ_OK ||
            (err = sb_puts(&sb, "\n")) != CSG_FJ_OK) {
            return err;
        }
    }
    if (out_len) {
        *out_len = sb.len;
    }
    return CSG_FJ_OK;
}

/* ---- Argv builders ---- */

static void argv_reset(csg_firejail_argv_t *out) {
    memset(out, 0, sizeof(*out));
}

static csg_fj_err_t argv_push(csg_firejail_argv_t *out, const char *arg) {
    size_t len = 0u;
    if (!arg) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    if (out->argc >= CSG_FJ_MAX_ARGV) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    len = strlen(arg);
    if (len >= CSG_FJ_ARG_MAX) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    memcpy(out->storage[out->argc], arg, len + 1u);
    out->argv[out->argc] = out->storage[out->argc];
    out->argc++;
    out->argv[out->argc] = NULL;
    return CSG_FJ_OK;
}

static csg_fj_err_t argv_push_kv(csg_firejail_argv_t *out, const char *prefix, const char *val) {
    char buf[CSG_FJ_ARG_MAX];
    int n = snprintf(buf, sizeof(buf), "%s=%s", prefix, val);
    if (n < 0 || (size_t)n >= sizeof(buf)) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    return argv_push(out, buf);
}

static bool proxy_active(const csg_firejail_config_t *cfg, const char *conf) {
    return cfg->proxychains_enabled && cfg->proxy_count > 0u && conf && conf[0] != '\0';
}

static csg_fj_err_t append_ssh_prefix(csg_firejail_argv_t *out, const csg_firejail_config_t *cfg) {
    char target[CSG_FJ_USER_MAX + CSG_FJ_HOST_MAX + 2u];
    csg_fj_err_t err = CSG_FJ_OK;

    if (!csg_firejail_validate_ssh_host(cfg->remote_host)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    if (!csg_firejail_validate_ssh_user(cfg->remote_user)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    if (!csg_firejail_validate_port(cfg->remote_port)) {
        return CSG_FJ_ERR_VALIDATION;
    }

    if ((err = argv_push(out, "ssh")) != CSG_FJ_OK ||
        (err = argv_push(out, "-o")) != CSG_FJ_OK ||
        (err = argv_push(out, "BatchMode=yes")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->remote_port != 0u) {
        char pbuf[16];
        snprintf(pbuf, sizeof(pbuf), "%u", (unsigned)cfg->remote_port);
        if ((err = argv_push(out, "-p")) != CSG_FJ_OK ||
            (err = argv_push(out, pbuf)) != CSG_FJ_OK) {
            return err;
        }
    }
    if (cfg->remote_user[0] != '\0') {
        int n = snprintf(target, sizeof(target), "%s@%s", cfg->remote_user, cfg->remote_host);
        if (n < 0 || (size_t)n >= sizeof(target)) {
            return CSG_FJ_ERR_OVERFLOW;
        }
    } else {
        err = copy_str_bounded(target, sizeof(target), cfg->remote_host);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    if ((err = argv_push(out, target)) != CSG_FJ_OK ||
        (err = argv_push(out, "--")) != CSG_FJ_OK) {
        return err;
    }
    return CSG_FJ_OK;
}

static csg_fj_err_t append_firejail_spec(csg_firejail_argv_t *out,
                                         const csg_firejail_config_t *cfg,
                                         const char *proxychains_conf,
                                         bool expand_home) {
    char private_dir[CSG_FJ_PATH_MAX];
    char profile_path[CSG_FJ_PATH_MAX];
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;

    if (expand_home) {
        err = csg_firejail_expand_tilde(cfg->private_dir, private_dir, sizeof(private_dir));
    } else {
        err = copy_str_bounded(private_dir, sizeof(private_dir), cfg->private_dir);
    }
    if (err != CSG_FJ_OK) {
        return err;
    }

    if ((err = argv_push(out, "firejail")) != CSG_FJ_OK ||
        (err = argv_push_kv(out, "--name", cfg->name)) != CSG_FJ_OK ||
        (err = argv_push_kv(out, "--private", private_dir)) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->private_tmp && (err = argv_push(out, "--private-tmp")) != CSG_FJ_OK) {
        return err;
    }
    /* firejail ignores --profile when --noprofile is also passed. */
    if (cfg->profile[0] != '\0') {
        if (expand_home) {
            err = csg_firejail_expand_tilde(cfg->profile, profile_path, sizeof(profile_path));
        } else {
            err = copy_str_bounded(profile_path, sizeof(profile_path), cfg->profile);
        }
        if (err != CSG_FJ_OK) {
            return err;
        }
        if ((err = argv_push_kv(out, "--profile", profile_path)) != CSG_FJ_OK) {
            return err;
        }
    } else if (cfg->noprofile && (err = argv_push(out, "--noprofile")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->tab && (err = argv_push(out, "--tab")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->nonewprivs && (err = argv_push(out, "--nonewprivs")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->noroot && (err = argv_push(out, "--noroot")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->nodbus && (err = argv_push(out, "--nodbus")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->no3d && (err = argv_push(out, "--no3d")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->nosound && (err = argv_push(out, "--nosound")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->novideo && (err = argv_push(out, "--novideo")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->nodvd && (err = argv_push(out, "--nodvd")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->notv && (err = argv_push(out, "--notv")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->nou2f && (err = argv_push(out, "--nou2f")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->noinput && (err = argv_push(out, "--noinput")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->private_dev && (err = argv_push(out, "--private-dev")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->seccomp && (err = argv_push(out, "--seccomp")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->apparmor && (err = argv_push(out, "--apparmor")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->private_cache && (err = argv_push(out, "--private-cache")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->disable_mnt && (err = argv_push(out, "--disable-mnt")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->writable_var && (err = argv_push(out, "--writable-var")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->writable_var_log && (err = argv_push(out, "--writable-var-log")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->writable_run_user && (err = argv_push(out, "--writable-run-user")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->keep_dev_shm && (err = argv_push(out, "--keep-dev-shm")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->machine_id && (err = argv_push(out, "--machine-id")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->caps_drop_all && (err = argv_push(out, "--caps.drop=all")) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->net_none) {
        if ((err = argv_push(out, "--net=none")) != CSG_FJ_OK) {
            return err;
        }
    } else if (cfg->net[0] != '\0') {
        if ((err = argv_push_kv(out, "--net", cfg->net)) != CSG_FJ_OK) {
            return err;
        }
    }
    if (cfg->netns[0] != '\0' && (err = argv_push_kv(out, "--netns", cfg->netns)) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->dns[0] != '\0' && (err = argv_push_kv(out, "--dns", cfg->dns)) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->ip[0] != '\0' && (err = argv_push_kv(out, "--ip", cfg->ip)) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->hostname[0] != '\0' && (err = argv_push_kv(out, "--hostname", cfg->hostname)) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->timeout[0] != '\0' && (err = argv_push_kv(out, "--timeout", cfg->timeout)) != CSG_FJ_OK) {
        return err;
    }
    if (cfg->nice[0] != '\0' && (err = argv_push_kv(out, "--nice", cfg->nice)) != CSG_FJ_OK) {
        return err;
    }
    for (i = 0u; i < cfg->extra_flag_count; i++) {
        if ((err = argv_push(out, cfg->extra_flags[i])) != CSG_FJ_OK) {
            return err;
        }
    }
    if (proxy_active(cfg, proxychains_conf)) {
        if (!csg_firejail_validate_path(proxychains_conf)) {
            return CSG_FJ_ERR_VALIDATION;
        }
        if ((err = argv_push_kv(out, "--whitelist", proxychains_conf)) != CSG_FJ_OK) {
            return err;
        }
    }
    return CSG_FJ_OK;
}

static bool validate_cmd_arg(const char *arg) {
    size_t i = 0u;
    if (!arg) {
        return false;
    }
    for (i = 0u; arg[i] != '\0'; i++) {
        unsigned char c = (unsigned char)arg[i];
        if (i >= CSG_FJ_ARG_MAX - 1u || c < 0x20u || c == 0x7fu) {
            return false;
        }
    }
    return true;
}

static bool needs_remote_posix_quote(const char *s) {
    size_t i = 0u;
    if (!s || s[0] == '\0' || s[0] == '=' || s[0] == '~') {
        return true;
    }
    for (i = 0u; s[i] != '\0'; i++) {
        unsigned char c = (unsigned char)s[i];
        if (!(isalnum(c) || c == '/' || c == '.' || c == '_' || c == '-' ||
              c == '=' || c == ':' || c == '@' || c == '+')) {
            return true;
        }
    }
    return false;
}

static csg_fj_err_t posix_quote_remote_arg(const char *arg, char *out, size_t out_cap) {
    str_buf_t sb;
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;

    if (!arg || !out || out_cap == 0u) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    sb.buf = out;
    sb.cap = out_cap;
    sb.len = 0u;
    out[0] = '\0';

    if (!needs_remote_posix_quote(arg)) {
        return sb_puts(&sb, arg);
    }
    if ((err = sb_append(&sb, "'", 1u)) != CSG_FJ_OK) {
        return err;
    }
    for (i = 0u; arg[i] != '\0'; i++) {
        if (arg[i] == '\'') {
            err = sb_append(&sb, "'\\''", 4u);
        } else {
            err = sb_append(&sb, &arg[i], 1u);
        }
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    return sb_append(&sb, "'", 1u);
}

static csg_fj_err_t quote_remote_args_after(csg_firejail_argv_t *out, size_t start_idx) {
    size_t i = 0u;
    for (i = start_idx; i < out->argc; i++) {
        char quoted[CSG_FJ_ARG_MAX];
        csg_fj_err_t err = posix_quote_remote_arg(out->argv[i], quoted, sizeof(quoted));
        if (err != CSG_FJ_OK) {
            return err;
        }
        if (strcmp(quoted, out->argv[i]) != 0) {
            err = copy_str_bounded(out->storage[i], CSG_FJ_ARG_MAX, quoted);
            if (err != CSG_FJ_OK) {
                return err;
            }
            out->argv[i] = out->storage[i];
        }
    }
    return CSG_FJ_OK;
}

static csg_fj_err_t append_inner_cmd(csg_firejail_argv_t *out,
                                     const csg_firejail_config_t *cfg,
                                     const char *proxychains_conf,
                                     const char *const *cmd_argv,
                                     size_t cmd_argc) {
    size_t i = 0u;
    bool use_proxy = proxy_active(cfg, proxychains_conf);
    csg_fj_err_t err = CSG_FJ_OK;

    if (use_proxy) {
        if (!csg_firejail_validate_path(proxychains_conf)) {
            return CSG_FJ_ERR_VALIDATION;
        }
        /* firejail strips host-side LD_PRELOAD, so proxychains4 must run as
         * the in-jail command prefix rather than wrapping firejail itself. */
        if ((err = argv_push(out, "proxychains4")) != CSG_FJ_OK ||
            (err = argv_push(out, "-f")) != CSG_FJ_OK ||
            (err = argv_push(out, proxychains_conf)) != CSG_FJ_OK) {
            return err;
        }
    } else if (cmd_argc > 0u && cmd_argv && cmd_argv[0] && strcmp(cmd_argv[0], "--") != 0) {
        if ((err = argv_push(out, "--")) != CSG_FJ_OK) {
            return err;
        }
    }
    for (i = 0u; i < cmd_argc; i++) {
        if (!cmd_argv || !validate_cmd_arg(cmd_argv[i])) {
            return CSG_FJ_ERR_VALIDATION;
        }
        if ((err = argv_push(out, cmd_argv[i])) != CSG_FJ_OK) {
            return err;
        }
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_firejail_build_host_argv(const csg_firejail_config_t *cfg,
                                          const char *proxychains_conf,
                                          const char *const *cmd_argv,
                                          size_t cmd_argc,
                                          csg_firejail_argv_t *out) {
    csg_fj_err_t err = CSG_FJ_OK;
    if (!cfg || !out || (cmd_argc > 0u && !cmd_argv)) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    err = csg_firejail_validate_config(cfg);
    if (err != CSG_FJ_OK) {
        return err;
    }
    argv_reset(out);
    if ((err = append_firejail_spec(out, cfg, proxychains_conf, true)) != CSG_FJ_OK ||
        (err = append_inner_cmd(out, cfg, proxychains_conf, cmd_argv, cmd_argc)) != CSG_FJ_OK) {
        argv_reset(out);
        return err;
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_firejail_build_remote_argv(const csg_firejail_config_t *cfg,
                                            const char *proxychains_conf,
                                            const char *const *cmd_argv,
                                            size_t cmd_argc,
                                            csg_firejail_argv_t *out) {
    csg_fj_err_t err = CSG_FJ_OK;
    size_t remote_start = 0u;
    if (!cfg || !out || (cmd_argc > 0u && !cmd_argv)) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    err = csg_firejail_validate_config(cfg);
    if (err != CSG_FJ_OK) {
        return err;
    }
    if (cfg->remote_host[0] == '\0') {
        return CSG_FJ_ERR_VALIDATION;
    }
    argv_reset(out);
    if ((err = append_ssh_prefix(out, cfg)) != CSG_FJ_OK) {
        argv_reset(out);
        return err;
    }
    remote_start = out->argc;
    if ((err = append_firejail_spec(out, cfg, proxychains_conf, false)) != CSG_FJ_OK ||
        (err = append_inner_cmd(out, cfg, proxychains_conf, cmd_argv, cmd_argc)) != CSG_FJ_OK ||
        (err = quote_remote_args_after(out, remote_start)) != CSG_FJ_OK) {
        argv_reset(out);
        return err;
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_firejail_build_argv(const csg_firejail_config_t *cfg,
                                     const char *proxychains_conf,
                                     const char *const *cmd_argv,
                                     size_t cmd_argc,
                                     csg_firejail_argv_t *out) {
    if (!cfg || !out) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    if (cfg->target_mode == CSG_FJ_TARGET_REMOTE) {
        return csg_firejail_build_remote_argv(cfg, proxychains_conf, cmd_argv, cmd_argc, out);
    }
    return csg_firejail_build_host_argv(cfg, proxychains_conf, cmd_argv, cmd_argc, out);
}

csg_fj_err_t csg_firejail_build_join_argv(const csg_firejail_config_t *cfg,
                                          const char *proxychains_conf,
                                          const char *const *cmd_argv,
                                          size_t cmd_argc,
                                          csg_firejail_argv_t *out) {
    csg_fj_err_t err = CSG_FJ_OK;
    size_t remote_start = 0u;
    if (!cfg || !out || (cmd_argc > 0u && !cmd_argv)) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    err = csg_firejail_validate_config(cfg);
    if (err != CSG_FJ_OK) {
        return err;
    }
    argv_reset(out);
    if (cfg->target_mode == CSG_FJ_TARGET_REMOTE) {
        if ((err = append_ssh_prefix(out, cfg)) != CSG_FJ_OK) {
            argv_reset(out);
            return err;
        }
        remote_start = out->argc;
    }
    if ((err = argv_push(out, "firejail")) != CSG_FJ_OK ||
        (err = argv_push_kv(out, "--join", cfg->name)) != CSG_FJ_OK ||
        (err = append_inner_cmd(out, cfg, proxychains_conf, cmd_argv, cmd_argc)) != CSG_FJ_OK ||
        (cfg->target_mode == CSG_FJ_TARGET_REMOTE &&
         (err = quote_remote_args_after(out, remote_start)) != CSG_FJ_OK)) {
        argv_reset(out);
        return err;
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_firejail_build_shutdown_argv(const csg_firejail_config_t *cfg,
                                              csg_firejail_argv_t *out) {
    csg_fj_err_t err = CSG_FJ_OK;
    if (!cfg || !out) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    err = csg_firejail_validate_config(cfg);
    if (err != CSG_FJ_OK) {
        return err;
    }
    argv_reset(out);
    if (cfg->target_mode == CSG_FJ_TARGET_REMOTE) {
        if ((err = append_ssh_prefix(out, cfg)) != CSG_FJ_OK) {
            argv_reset(out);
            return err;
        }
    }
    if ((err = argv_push(out, "firejail")) != CSG_FJ_OK ||
        (err = argv_push_kv(out, "--shutdown", cfg->name)) != CSG_FJ_OK) {
        argv_reset(out);
        return err;
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_firejail_build_list_argv(const csg_firejail_config_t *cfg,
                                          csg_firejail_argv_t *out) {
    csg_fj_err_t err = CSG_FJ_OK;
    if (!out) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    argv_reset(out);
    if (cfg && cfg->target_mode == CSG_FJ_TARGET_REMOTE) {
        if ((err = append_ssh_prefix(out, cfg)) != CSG_FJ_OK) {
            argv_reset(out);
            return err;
        }
    }
    if ((err = argv_push(out, "firejail")) != CSG_FJ_OK ||
        (err = argv_push(out, "--list")) != CSG_FJ_OK) {
        argv_reset(out);
        return err;
    }
    return CSG_FJ_OK;
}

static bool needs_shell_quote(const char *s) {
    size_t i = 0u;
    if (s[0] == '\0') {
        return true;
    }
    for (i = 0u; s[i] != '\0'; i++) {
        unsigned char c = (unsigned char)s[i];
        if (!(isalnum(c) || c == '/' || c == '.' || c == '_' || c == '-' || c == '=' || c == ':' || c == '@' || c == '+')) {
            return true;
        }
    }
    return false;
}

csg_fj_err_t csg_firejail_format_shell_cmd(const csg_firejail_argv_t *argv,
                                           char *out,
                                           size_t out_cap) {
    str_buf_t sb;
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;

    if (!argv || !out || out_cap == 0u) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    sb.buf = out;
    sb.cap = out_cap;
    sb.len = 0u;
    out[0] = '\0';

    for (i = 0u; i < argv->argc; i++) {
        const char *arg = argv->argv[i];
        if (!arg) {
            return CSG_FJ_ERR_INVALID_ARG;
        }
        if (i > 0u && (err = sb_append(&sb, " ", 1u)) != CSG_FJ_OK) {
            return err;
        }
        if (!needs_shell_quote(arg)) {
            if ((err = sb_puts(&sb, arg)) != CSG_FJ_OK) {
                return err;
            }
        } else {
            size_t j = 0u;
            if ((err = sb_append(&sb, "'", 1u)) != CSG_FJ_OK) {
                return err;
            }
            for (j = 0u; arg[j] != '\0'; j++) {
                if (arg[j] == '\'') {
                    err = sb_append(&sb, "'\\''", 4u);
                } else {
                    err = sb_append(&sb, &arg[j], 1u);
                }
                if (err != CSG_FJ_OK) {
                    return err;
                }
            }
            if ((err = sb_append(&sb, "'", 1u)) != CSG_FJ_OK) {
                return err;
            }
        }
    }
    return CSG_FJ_OK;
}

/* ---- firejail --list parser ---- */

static void trim_copy(const char *src, size_t len, char *dst, size_t dst_cap) {
    size_t start = 0u;
    size_t end = len;
    size_t copy_len = 0u;
    while (start < end && (src[start] == ' ' || src[start] == '\t')) {
        start++;
    }
    while (end > start && (src[end - 1u] == ' ' || src[end - 1u] == '\t')) {
        end--;
    }
    copy_len = end - start;
    if (copy_len >= dst_cap) {
        copy_len = dst_cap - 1u;
    }
    if (copy_len > 0u) {
        memcpy(dst, src + start, copy_len);
    }
    dst[copy_len] = '\0';
}

csg_fj_err_t csg_firejail_parse_list(const char *output,
                                     csg_firejail_entry_t *out,
                                     size_t max_out,
                                     size_t *out_count) {
    const char *p = output;
    size_t count = 0u;

    if (!output || !out || !out_count) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    *out_count = 0u;

    while (*p != '\0') {
        const char *line_start = p;
        const char *line_end = p;
        const char *c1 = NULL;
        const char *c2 = NULL;
        const char *c3 = NULL;
        char pid_buf[24];
        unsigned long pid = 0ul;
        size_t i = 0u;
        csg_firejail_entry_t entry;

        while (*line_end != '\0' && *line_end != '\n' && *line_end != '\r') {
            line_end++;
        }
        p = line_end;
        while (*p == '\n' || *p == '\r') {
            p++;
        }

        if (line_end == line_start) {
            continue;
        }
        /* Format: PID:USER:NAME:COMMAND (keep colons inside COMMAND intact). */
        c1 = (const char *)memchr(line_start, ':', (size_t)(line_end - line_start));
        if (!c1) {
            continue;
        }
        c2 = (const char *)memchr(c1 + 1, ':', (size_t)(line_end - (c1 + 1)));
        if (!c2) {
            continue;
        }
        c3 = (const char *)memchr(c2 + 1, ':', (size_t)(line_end - (c2 + 1)));
        if (!c3) {
            continue;
        }

        trim_copy(line_start, (size_t)(c1 - line_start), pid_buf, sizeof(pid_buf));
        if (pid_buf[0] == '\0') {
            continue;
        }
        for (i = 0u; pid_buf[i] != '\0'; i++) {
            if (!isdigit((unsigned char)pid_buf[i])) {
                pid = 0ul;
                break;
            }
            pid = pid * 10ul + (unsigned long)(pid_buf[i] - '0');
            if (pid > 0xfffffffful) {
                pid = 0ul;
                break;
            }
        }
        if (pid == 0ul) {
            continue;
        }

        memset(&entry, 0, sizeof(entry));
        entry.pid = (uint32_t)pid;
        trim_copy(c1 + 1, (size_t)(c2 - (c1 + 1)), entry.user, sizeof(entry.user));
        trim_copy(c2 + 1, (size_t)(c3 - (c2 + 1)), entry.name, sizeof(entry.name));
        trim_copy(c3 + 1, (size_t)(line_end - (c3 + 1)), entry.command, sizeof(entry.command));

        if (entry.name[0] == '\0') {
            continue;
        }
        if (count >= max_out) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        out[count++] = entry;
    }

    *out_count = count;
    return CSG_FJ_OK;
}

bool csg_firejail_is_running(const csg_firejail_entry_t *entries,
                             size_t count,
                             const char *jail_name) {
    size_t i = 0u;
    if (!entries || !jail_name || jail_name[0] == '\0') {
        return false;
    }
    for (i = 0u; i < count; i++) {
        if (strcmp(entries[i].name, jail_name) == 0) {
            return true;
        }
    }
    return false;
}

/* ---- Firejail .profile parser ---- */

void csg_firejail_profile_init(csg_firejail_profile_t *prof) {
    if (!prof) {
        return;
    }
    memset(prof, 0, sizeof(*prof));
}

static csg_fj_err_t prof_push_path(char dst[][CSG_FJ_PATH_MAX],
                                   size_t *count,
                                   size_t max_items,
                                   const char *val) {
    size_t i = 0u;
    if (!val || val[0] == '\0') {
        return CSG_FJ_ERR_PARSE;
    }
    if (!csg_firejail_validate_path(val)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    for (i = 0u; i < *count; i++) {
        if (strcmp(dst[i], val) == 0) {
            return CSG_FJ_OK;
        }
    }
    if (*count >= max_items) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    {
        csg_fj_err_t err = copy_str_bounded(dst[*count], CSG_FJ_PATH_MAX, val);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    (*count)++;
    return CSG_FJ_OK;
}

static csg_fj_err_t prof_push_csv_tokens(char *dst_base,
                                         size_t *count,
                                         size_t max_items,
                                         size_t item_stride,
                                         const char *csv) {
    const char *p = csv;
    if (!csv || csv[0] == '\0') {
        return CSG_FJ_ERR_PARSE;
    }
    while (*p != '\0') {
        const char *tok_start = NULL;
        const char *tok_end = NULL;
        size_t tlen = 0u;
        size_t i = 0u;
        bool dup = false;

        while (*p == ' ' || *p == '\t' || *p == ',') {
            p++;
        }
        if (*p == '\0') {
            break;
        }
        tok_start = p;
        while (*p != '\0' && *p != ',' && *p != ' ' && *p != '\t') {
            unsigned char c = (unsigned char)*p;
            if (!(isalnum(c) || c == '_' || c == '-' || c == '.')) {
                return CSG_FJ_ERR_VALIDATION;
            }
            p++;
        }
        tok_end = p;
        tlen = (size_t)(tok_end - tok_start);
        if (tlen == 0u || tlen >= item_stride) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        for (i = 0u; i < *count; i++) {
            const char *existing = dst_base + i * item_stride;
            if (strlen(existing) == tlen && strncmp(existing, tok_start, tlen) == 0) {
                dup = true;
                break;
            }
        }
        if (!dup) {
            char *slot = NULL;
            if (*count >= max_items) {
                return CSG_FJ_ERR_OVERFLOW;
            }
            slot = dst_base + (*count) * item_stride;
            memcpy(slot, tok_start, tlen);
            slot[tlen] = '\0';
            (*count)++;
        }
    }
    return CSG_FJ_OK;
}

static csg_fj_err_t prof_parse_u64_size(const char *s, bool allow_suffix, uint64_t *out) {
    uint64_t val = 0u;
    size_t digits = 0u;
    uint64_t mult = 1u;
    const char *p = s;

    if (!s || !out || s[0] == '\0') {
        return CSG_FJ_ERR_PARSE;
    }
    while (*p != '\0' && isdigit((unsigned char)*p)) {
        uint64_t d = (uint64_t)(*p - '0');
        if (val > (UINT64_MAX - d) / 10u) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        val = val * 10u + d;
        digits++;
        p++;
    }
    if (digits == 0u) {
        return CSG_FJ_ERR_PARSE;
    }
    if (*p != '\0') {
        if (!allow_suffix || p[1] != '\0') {
            return CSG_FJ_ERR_PARSE;
        }
        switch (*p) {
        case 'k':
        case 'K':
            mult = 1024u;
            break;
        case 'm':
        case 'M':
            mult = 1024u * 1024u;
            break;
        case 'g':
        case 'G':
            mult = 1024u * 1024u * 1024u;
            break;
        default:
            return CSG_FJ_ERR_PARSE;
        }
        if (val > UINT64_MAX / mult) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        val *= mult;
    }
    *out = val;
    return CSG_FJ_OK;
}

static csg_fj_err_t prof_parse_recursive(const char *text,
                                         csg_firejail_profile_t *out,
                                         csg_firejail_include_fn include_cb,
                                         void *include_ctx,
                                         unsigned depth) {
    const char *p = text;
    char line[CSG_FJ_PATH_MAX + 128u];

    if (!text || !out) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    if (depth > CSG_FJ_PROFILE_MAX_INCLUDE_DEPTH) {
        return CSG_FJ_ERR_OVERFLOW;
    }

    while (*p != '\0') {
        const char *line_start = p;
        const char *line_end = p;
        size_t raw_len = 0u;
        size_t start = 0u;
        size_t end = 0u;
        char *cmd = NULL;
        char *arg = NULL;
        char *sp = NULL;
        csg_fj_err_t err = CSG_FJ_OK;

        while (*line_end != '\0' && *line_end != '\n' && *line_end != '\r') {
            line_end++;
        }
        p = line_end;
        while (*p == '\n' || *p == '\r') {
            p++;
        }

        raw_len = (size_t)(line_end - line_start);
        if (raw_len >= sizeof(line)) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        memcpy(line, line_start, raw_len);
        line[raw_len] = '\0';

        while (start < raw_len && (line[start] == ' ' || line[start] == '\t')) {
            start++;
        }
        end = raw_len;
        while (end > start && (line[end - 1u] == ' ' || line[end - 1u] == '\t')) {
            end--;
        }
        line[end] = '\0';
        cmd = line + start;

        if (cmd[0] == '\0' || cmd[0] == '#') {
            continue;
        }

        sp = cmd;
        while (*sp != '\0' && *sp != ' ' && *sp != '\t') {
            sp++;
        }
        if (*sp != '\0') {
            *sp++ = '\0';
            while (*sp == ' ' || *sp == '\t') {
                sp++;
            }
            arg = (*sp != '\0') ? sp : NULL;
        }

        if (strcmp(cmd, "include") == 0) {
            if (!arg) {
                return CSG_FJ_ERR_PARSE;
            }
            err = prof_push_path(out->includes, &out->include_count, CSG_FJ_PROFILE_INCLUDE_MAX, arg);
            if (err != CSG_FJ_OK) {
                return err;
            }
            if (include_cb) {
                char *inc_buf = (char *)malloc(CSG_FJ_PROFILE_MAX_BYTES);
                if (!inc_buf) {
                    return CSG_FJ_ERR_OVERFLOW;
                }
                inc_buf[0] = '\0';
                err = include_cb(arg, inc_buf, CSG_FJ_PROFILE_MAX_BYTES, include_ctx);
                if (err == CSG_FJ_OK) {
                    inc_buf[CSG_FJ_PROFILE_MAX_BYTES - 1u] = '\0';
                    err = prof_parse_recursive(inc_buf, out, include_cb, include_ctx, depth + 1u);
                }
                free(inc_buf);
                if (err != CSG_FJ_OK) {
                    return err;
                }
            }
        } else if (strcmp(cmd, "noblacklist") == 0) {
            if (arg && is_root_only_path(arg)) {
                return CSG_FJ_ERR_VALIDATION;
            }
            err = prof_push_path(out->noblacklist, &out->noblacklist_count, CSG_FJ_PROFILE_LIST_MAX, arg);
        } else if (strcmp(cmd, "blacklist") == 0) {
            err = prof_push_path(out->blacklist, &out->blacklist_count, CSG_FJ_PROFILE_LIST_MAX, arg);
        } else if (strcmp(cmd, "whitelist") == 0) {
            err = prof_push_path(out->whitelist, &out->whitelist_count, CSG_FJ_PROFILE_LIST_MAX, arg);
        } else if (strcmp(cmd, "read-only") == 0) {
            err = prof_push_path(out->read_only, &out->read_only_count, CSG_FJ_PROFILE_LIST_MAX, arg);
        } else if (strcmp(cmd, "tmpfs") == 0) {
            err = prof_push_path(out->tmpfs, &out->tmpfs_count, CSG_FJ_PROFILE_LIST_MAX, arg);
        } else if (strcmp(cmd, "caps.drop") == 0) {
            if (!arg) {
                return CSG_FJ_ERR_PARSE;
            }
            if (strcmp(arg, "all") == 0) {
                out->caps_drop_all = true;
            } else {
                err = prof_push_csv_tokens(&out->caps_drop[0][0],
                                           &out->caps_drop_count,
                                           CSG_FJ_PROFILE_CAPS_MAX,
                                           CSG_FJ_CAP_NAME_MAX,
                                           arg);
            }
        } else if (strcmp(cmd, "net") == 0) {
            if (!arg || !is_safe_value(arg, CSG_FJ_FIELD_MAX - 1u)) {
                return arg ? CSG_FJ_ERR_VALIDATION : CSG_FJ_ERR_PARSE;
            }
            err = copy_str_bounded(out->net, sizeof(out->net), arg);
            if (err == CSG_FJ_OK && strcmp(arg, "none") == 0) {
                out->net_none = true;
            }
        } else if (strcmp(cmd, "seccomp") == 0) {
            if (arg) {
                return CSG_FJ_ERR_PARSE;
            }
            out->seccomp = true;
        } else if (strcmp(cmd, "seccomp.drop") == 0) {
            out->seccomp = true;
            err = prof_push_csv_tokens(&out->seccomp_drop[0][0],
                                       &out->seccomp_drop_count,
                                       CSG_FJ_PROFILE_SYSCALL_MAX,
                                       CSG_FJ_SYSCALL_NAME_MAX,
                                       arg);
        } else if (strcmp(cmd, "private") == 0) {
            out->has_private = true;
            if (arg) {
                if (!csg_firejail_validate_path(arg) || is_root_only_path(arg)) {
                    return CSG_FJ_ERR_VALIDATION;
                }
                err = copy_str_bounded(out->private_dir, sizeof(out->private_dir), arg);
            }
        } else if (strcmp(cmd, "private-tmp") == 0) {
            out->private_tmp = true;
        } else if (strcmp(cmd, "private-dev") == 0) {
            out->private_dev = true;
        } else if (strcmp(cmd, "private-etc") == 0) {
            out->private_etc = true;
        } else if (strcmp(cmd, "nonewprivs") == 0) {
            out->nonewprivs = true;
        } else if (strcmp(cmd, "nogroups") == 0) {
            out->nogroups = true;
        } else if (strcmp(cmd, "rlimit-as") == 0) {
            err = prof_parse_u64_size(arg, true, &out->rlimit_as);
            if (err == CSG_FJ_OK) {
                out->has_rlimit_as = true;
            }
        } else if (strcmp(cmd, "rlimit-cpu") == 0) {
            err = prof_parse_u64_size(arg, false, &out->rlimit_cpu);
            if (err == CSG_FJ_OK) {
                out->has_rlimit_cpu = true;
            }
        } else if (strcmp(cmd, "rlimit-nofile") == 0) {
            err = prof_parse_u64_size(arg, false, &out->rlimit_nofile);
            if (err == CSG_FJ_OK) {
                out->has_rlimit_nofile = true;
            }
        } else if (strcmp(cmd, "rlimit-nproc") == 0) {
            err = prof_parse_u64_size(arg, false, &out->rlimit_nproc);
            if (err == CSG_FJ_OK) {
                out->has_rlimit_nproc = true;
            }
        } else if (strcmp(cmd, "rlimit-fsize") == 0) {
            err = prof_parse_u64_size(arg, true, &out->rlimit_fsize);
            if (err == CSG_FJ_OK) {
                out->has_rlimit_fsize = true;
            }
        } else {
            return CSG_FJ_ERR_PARSE;
        }

        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_firejail_parse_profile(const char *text,
                                        csg_firejail_profile_t *out,
                                        csg_firejail_include_fn include_cb,
                                        void *include_ctx) {
    if (!text || !out) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    return prof_parse_recursive(text, out, include_cb, include_ctx, 0u);
}

static csg_fj_err_t prof_file_include_cb(const char *path,
                                         char *out,
                                         size_t out_cap,
                                         void *ctx) {
    FILE *fp = NULL;
    size_t n = 0u;
    (void)ctx;

    if (!path || !out || out_cap == 0u || !csg_firejail_validate_path(path)) {
        return CSG_FJ_ERR_VALIDATION;
    }
    fp = fopen(path, "rb");
    if (!fp) {
        return CSG_FJ_ERR_IO;
    }
    n = fread(out, 1u, out_cap - 1u, fp);
    if (ferror(fp)) {
        fclose(fp);
        return CSG_FJ_ERR_IO;
    }
    if (!feof(fp)) {
        fclose(fp);
        return CSG_FJ_ERR_OVERFLOW;
    }
    fclose(fp);
    out[n] = '\0';
    return CSG_FJ_OK;
}

csg_fj_err_t csg_firejail_parse_profile_file(const char *path,
                                             csg_firejail_profile_t *out) {
    char *buf = NULL;
    csg_fj_err_t err = CSG_FJ_OK;

    if (!path || !out || !csg_firejail_validate_path(path)) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    buf = (char *)malloc(CSG_FJ_PROFILE_MAX_BYTES);
    if (!buf) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    err = prof_file_include_cb(path, buf, CSG_FJ_PROFILE_MAX_BYTES, NULL);
    if (err == CSG_FJ_OK) {
        err = prof_parse_recursive(buf, out, prof_file_include_cb, NULL, 0u);
    }
    free(buf);
    return err;
}

csg_fj_err_t csg_firejail_profile_apply_to_config(const csg_firejail_profile_t *prof,
                                                  csg_firejail_config_t *cfg) {
    if (!prof || !cfg) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    if (prof->has_private && prof->private_dir[0] != '\0') {
        csg_fj_err_t err = copy_str_bounded(cfg->private_dir, sizeof(cfg->private_dir), prof->private_dir);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    if (prof->private_tmp) {
        cfg->private_tmp = true;
    }
    if (prof->private_dev) {
        cfg->private_dev = true;
    }
    if (prof->nonewprivs) {
        cfg->nonewprivs = true;
    }
    if (prof->seccomp) {
        cfg->seccomp = true;
    }
    if (prof->caps_drop_all) {
        cfg->caps_drop_all = true;
    }
    if (prof->net_none) {
        cfg->net_none = true;
        copy_str_bounded(cfg->net, sizeof(cfg->net), "none");
    } else if (prof->net[0] != '\0') {
        copy_str_bounded(cfg->net, sizeof(cfg->net), prof->net);
    }
    return CSG_FJ_OK;
}
