#include "infra/csg_infra_runtime.h"

#include <ctype.h>
#include <stdio.h>
#include <string.h>

static void copy_str(char *dst, size_t cap, const char *src) {
    if (!dst || cap == 0) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= cap) n = cap - 1;
    memcpy(dst, src, n);
    dst[n] = '\0';
}

void csg_infra_runtime_init(csg_infra_runtime_t *rt, const char *app_name) {
    if (!rt) return;
    memset(rt, 0, sizeof(*rt));
    copy_str(rt->app_name, sizeof(rt->app_name),
             (app_name && app_name[0]) ? app_name : "Antigravity");
    rt->mendel.poll_timeout_ms = CSG_MENDEL_POLL_TIMEOUT_MS;
    rt->mendel.poll_interval_ms = CSG_MENDEL_POLL_INTERVAL_MS;
    rt->mendel.empty_retry_delay_ms = CSG_MENDEL_EMPTY_RETRY_DELAY_MS;
    copy_str(rt->host_bridge.bind_host, sizeof(rt->host_bridge.bind_host), "127.0.0.1");
}

bool csg_infra_pref_set(csg_infra_runtime_t *rt, const char *key, const char *value) {
    if (!rt || !key || !value) return false;
    if (strcmp(key, CSG_PREF_CUSTOM_FLAG_OVERRIDES) == 0) {
        copy_str(rt->prefs.custom_flag_overrides,
                 sizeof(rt->prefs.custom_flag_overrides), value);
        return true;
    }
    if (strcmp(key, CSG_PREF_FEATURE_ENV_OVERRIDE) == 0) {
        copy_str(rt->prefs.feature_environment_override,
                 sizeof(rt->prefs.feature_environment_override), value);
        return true;
    }
    if (strcmp(key, CSG_PREF_VOICE_ENGINE_ADDR) == 0) {
        copy_str(rt->prefs.voice_engine_addr,
                 sizeof(rt->prefs.voice_engine_addr), value);
        return true;
    }
    return false;
}

const char *csg_infra_pref_get(const csg_infra_runtime_t *rt, const char *key) {
    if (!rt || !key) return NULL;
    if (strcmp(key, CSG_PREF_CUSTOM_FLAG_OVERRIDES) == 0) {
        return rt->prefs.custom_flag_overrides;
    }
    if (strcmp(key, CSG_PREF_FEATURE_ENV_OVERRIDE) == 0) {
        return rt->prefs.feature_environment_override;
    }
    if (strcmp(key, CSG_PREF_VOICE_ENGINE_ADDR) == 0) {
        return rt->prefs.voice_engine_addr;
    }
    return NULL;
}

bool csg_infra_is_insiders_build(const csg_infra_runtime_t *rt) {
    if (!rt) return false;
    const char *needle = "insiders";
    const char *hay = rt->app_name;
    size_t nlen = strlen(needle);
    size_t hlen = strlen(hay);
    if (hlen < nlen) return false;
    for (size_t i = 0; i + nlen <= hlen; ++i) {
        size_t j = 0;
        for (; j < nlen; ++j) {
            if (tolower((unsigned char)hay[i + j]) != (unsigned char)needle[j]) break;
        }
        if (j == nlen) return true;
    }
    return false;
}

int csg_infra_shell_quote(const char *arg, char *out, size_t out_cap) {
    if (!arg || !out || out_cap < 3) return -1;
    size_t pos = 0;
    out[pos++] = '\'';
    for (const char *p = arg; *p; ++p) {
        if (*p == '\'') {
            if (pos + 4 >= out_cap) return -1;
            memcpy(out + pos, "'\\''", 4);
            pos += 4;
        } else {
            if (pos + 1 >= out_cap) return -1;
            out[pos++] = *p;
        }
    }
    if (pos + 2 > out_cap) return -1;
    out[pos++] = '\'';
    out[pos] = '\0';
    return (int)pos;
}

int csg_infra_node_wrapper_script(const char *electron_bin, char *out, size_t out_cap) {
    if (!electron_bin || !electron_bin[0] || !out || out_cap < 64) return -1;
    char quoted[256];
    if (csg_infra_shell_quote(electron_bin, quoted, sizeof(quoted)) < 0) return -1;
    int n = snprintf(out, out_cap,
                     "#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec %s \"$@\"\n",
                     quoted);
    if (n < 0 || (size_t)n >= out_cap) return -1;
    return n;
}

size_t csg_infra_custom_schemes(csg_scheme_privileges_t *out, size_t cap) {
    static const csg_scheme_privileges_t k_schemes[4] = {
        { CSG_SCHEME_PLUGIN, true, true, true, true, true, true, false },
        { CSG_SCHEME_FAVICON, true, true, false, false, false, false, true },
        { CSG_SCHEME_BROWSER_STREAM, true, true, false, false, false, false, false },
        { CSG_SCHEME_MCP_APP_VIEW, true, true, false, false, false, false, false }
    };
    if (!out || cap == 0) return 4u;
    size_t n = cap < 4u ? cap : 4u;
    memcpy(out, k_schemes, n * sizeof(k_schemes[0]));
    return n;
}

bool csg_infra_register_plugin_authority(csg_infra_runtime_t *rt,
                                         const char *authority,
                                         const char *target_url) {
    if (!rt || !authority || !authority[0] || !target_url || !target_url[0]) return false;
    if (strncmp(target_url, "http://127.0.0.1:", 17) != 0 &&
        strncmp(target_url, "http://localhost:", 17) != 0) {
        return false;
    }
    for (size_t i = 0; i < rt->authority_count; ++i) {
        if (strcmp(rt->authorities[i].authority, authority) == 0) {
            copy_str(rt->authorities[i].target_url,
                     sizeof(rt->authorities[i].target_url), target_url);
            return true;
        }
    }
    if (rt->authority_count >= CSG_SCHEME_MAX_AUTHORITIES) return false;
    copy_str(rt->authorities[rt->authority_count].authority,
             sizeof(rt->authorities[rt->authority_count].authority), authority);
    copy_str(rt->authorities[rt->authority_count].target_url,
             sizeof(rt->authorities[rt->authority_count].target_url), target_url);
    rt->authority_count++;
    return true;
}

const char *csg_infra_resolve_plugin_authority(const csg_infra_runtime_t *rt,
                                               const char *authority) {
    if (!rt || !authority) return NULL;
    for (size_t i = 0; i < rt->authority_count; ++i) {
        if (strcmp(rt->authorities[i].authority, authority) == 0) {
            return rt->authorities[i].target_url;
        }
    }
    return NULL;
}

bool csg_infra_store_favicon(csg_infra_runtime_t *rt,
                             const char *token,
                             const uint8_t *bytes,
                             size_t len,
                             const char *mime) {
    if (!rt || !token || !token[0] || !bytes || len == 0 || len > 256u) return false;
    if (rt->favicon_count >= CSG_FAVICON_MAX_ENTRIES) return false;
    csg_favicon_entry_t *e = &rt->favicons[rt->favicon_count++];
    copy_str(e->token, sizeof(e->token), token);
    memcpy(e->bytes, bytes, len);
    e->len = len;
    copy_str(e->mime, sizeof(e->mime), (mime && mime[0]) ? mime : "image/png");
    return true;
}

int csg_infra_handle_favicon_request(const csg_infra_runtime_t *rt,
                                     const char *method,
                                     const char *url,
                                     const uint8_t **out_bytes,
                                     size_t *out_len) {
    if (!rt || !method || !url) return 400;
    if (strcmp(method, "GET") != 0) return 405;
    const char *prefix = CSG_SCHEME_FAVICON "://";
    size_t plen = strlen(prefix);
    if (strncmp(url, prefix, plen) != 0) return 404;
    const char *tok = url + plen;
    const char *slash = strchr(tok, '/');
    size_t tlen = slash ? (size_t)(slash - tok) : strlen(tok);
    if (slash && slash[1] != '\0') return 404;
    if (tlen == 0 || tlen >= 64u) return 404;
    for (size_t i = 0; i < rt->favicon_count; ++i) {
        if (strlen(rt->favicons[i].token) == tlen &&
            memcmp(rt->favicons[i].token, tok, tlen) == 0) {
            if (out_bytes) *out_bytes = rt->favicons[i].bytes;
            if (out_len) *out_len = rt->favicons[i].len;
            return 200;
        }
    }
    return 404;
}

static bool mendel_upsert(csg_mendel_sync_t *m, const char *key, bool val) {
    for (size_t i = 0; i < m->count; ++i) {
        if (strcmp(m->flags[i].key, key) == 0) {
            m->flags[i].value = val;
            m->flags[i].present = true;
            return true;
        }
    }
    if (m->count >= CSG_MENDEL_MAX_FLAGS) return false;
    copy_str(m->flags[m->count].key, sizeof(m->flags[m->count].key), key);
    m->flags[m->count].value = val;
    m->flags[m->count].present = true;
    m->count++;
    return true;
}

int csg_infra_mendel_ingest_json(csg_infra_runtime_t *rt, const char *json) {
    if (!rt || !json) return -1;
    const char *exp = strstr(json, "\"experiments\"");
    if (!exp) return 0;
    const char *p = strchr(exp, '{');
    if (!p) return 0;
    p++;
    int parsed = 0;
    while (*p && *p != '}') {
        while (*p && (isspace((unsigned char)*p) || *p == ',')) p++;
        if (*p == '}' || *p == '\0') break;
        if (*p != '"') break;
        p++;
        const char *kstart = p;
        while (*p && *p != '"') p++;
        if (*p != '"') break;
        size_t klen = (size_t)(p - kstart);
        char key[96];
        if (klen >= sizeof(key)) klen = sizeof(key) - 1;
        memcpy(key, kstart, klen);
        key[klen] = '\0';
        p++;
        while (*p && (*p == ':' || isspace((unsigned char)*p))) p++;
        if (strncmp(p, "true", 4) == 0) {
            mendel_upsert(&rt->mendel, key, true);
            parsed++;
            p += 4;
        } else if (strncmp(p, "false", 5) == 0) {
            mendel_upsert(&rt->mendel, key, false);
            parsed++;
            p += 5;
        } else {
            while (*p && *p != ',' && *p != '}') p++;
        }
    }
    if (parsed > 0) {
        rt->mendel.has_non_empty_snapshot = true;
    }
    return parsed;
}

int csg_infra_mendel_get_bool(const csg_infra_runtime_t *rt,
                              const char *flag_key,
                              bool *out_val) {
    if (!rt || !flag_key || !out_val) return -1;
    /* Developer customFlagOverrides (key=true,key2=false) takes precedence */
    const char *ov = rt->prefs.custom_flag_overrides;
    size_t klen = strlen(flag_key);
    if (ov[0] != '\0') {
        const char *hit = strstr(ov, flag_key);
        if (hit && hit[klen] == '=') {
            const char *v = hit + klen + 1;
            if (strncmp(v, "true", 4) == 0 || v[0] == '1') {
                *out_val = true;
                return 1;
            }
            if (strncmp(v, "false", 5) == 0 || v[0] == '0') {
                *out_val = false;
                return 1;
            }
        }
    }
    for (size_t i = 0; i < rt->mendel.count; ++i) {
        if (rt->mendel.flags[i].present &&
            strcmp(rt->mendel.flags[i].key, flag_key) == 0) {
            *out_val = rt->mendel.flags[i].value;
            return 1;
        }
    }
    return 0;
}

bool csg_infra_ls_start(csg_infra_runtime_t *rt, uint16_t port, const char *csrf_token) {
    if (!rt || port == 0 || !csrf_token || !csrf_token[0]) return false;
    rt->ls.state = CSG_LS_STATE_RUNNING;
    rt->ls.port = port;
    rt->ls.intentional_termination = false;
    copy_str(rt->ls.csrf_token, sizeof(rt->ls.csrf_token), csrf_token);
    snprintf(rt->ls.base_url, sizeof(rt->ls.base_url), "http://127.0.0.1:%u", (unsigned)port);
    return true;
}

bool csg_infra_ls_mint_bootstrap_token(csg_infra_runtime_t *rt, const char *seed) {
    if (!rt || !seed || !seed[0]) return false;
    uint64_t h1 = 1469598103934665603ULL;
    uint64_t h2 = 1099511628211ULL;
    for (const unsigned char *p = (const unsigned char *)seed; *p; ++p) {
        h1 ^= (uint64_t)(*p);
        h1 *= 1099511628211ULL;
        h2 = (h2 * 131ULL) ^ (uint64_t)(*p);
    }
    snprintf(rt->ls.bootstrap_token, sizeof(rt->ls.bootstrap_token),
             "%016llx%016llx",
             (unsigned long long)h1, (unsigned long long)h2);
    return true;
}

void csg_infra_ls_stop(csg_infra_runtime_t *rt, bool intentional) {
    if (!rt) return;
    rt->ls.intentional_termination = intentional;
    rt->ls.state = intentional ? CSG_LS_STATE_STOPPED : CSG_LS_STATE_CRASHED;
    if (!intentional) rt->ls.restart_count++;
    rt->ls.port = 0;
    rt->ls.base_url[0] = '\0';
}

int csg_infra_ls_extract_open_url(const char *line, char *out, size_t out_cap) {
    if (!line || !out || out_cap < 16) return -1;
    const char *hit = strstr(line, "https://");
    if (!hit) hit = strstr(line, "http://127.0.0.1:");
    if (!hit) return -1;
    size_t n = 0;
    while (hit[n] && !isspace((unsigned char)hit[n]) && hit[n] != '"' && hit[n] != '\'') {
        n++;
    }
    if (n == 0 || n >= out_cap) return -1;
    memcpy(out, hit, n);
    out[n] = '\0';
    return (int)n;
}

bool csg_infra_host_bridge_start(csg_infra_runtime_t *rt, uint16_t port, const char *token) {
    if (!rt || port == 0 || !token || !token[0]) return false;
    copy_str(rt->host_bridge.bind_host, sizeof(rt->host_bridge.bind_host), "127.0.0.1");
    rt->host_bridge.port = port;
    copy_str(rt->host_bridge.auth_token, sizeof(rt->host_bridge.auth_token), token);
    rt->host_bridge.listening = true;
    return true;
}

bool csg_infra_host_bridge_is_loopback(const char *remote_addr) {
    if (!remote_addr) return false;
    return strcmp(remote_addr, "127.0.0.1") == 0 ||
           strcmp(remote_addr, "::1") == 0 ||
           strcmp(remote_addr, "::ffff:127.0.0.1") == 0;
}

bool csg_infra_host_bridge_authorize(const csg_infra_runtime_t *rt,
                                     const char *remote_addr,
                                     const char *bearer_token) {
    if (!rt || !rt->host_bridge.listening || !bearer_token) return false;
    if (!csg_infra_host_bridge_is_loopback(remote_addr)) return false;
    size_t alen = strlen(rt->host_bridge.auth_token);
    if (alen == 0 || strlen(bearer_token) != alen) return false;
    unsigned char diff = 0;
    for (size_t i = 0; i < alen; ++i) {
        diff |= (unsigned char)(rt->host_bridge.auth_token[i] ^ bearer_token[i]);
    }
    return diff == 0;
}
