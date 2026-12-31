#include "providers/csg_cred_store.h"
#include "providers/csg_harness.h"

#include <ctype.h>
#include <limits.h>
#include <stdio.h>
#include <string.h>

void csg_secure_zero(void *ptr, size_t len) {
    if (!ptr || len == 0u) {
        return;
    }
    volatile uint8_t *p = (volatile uint8_t *)ptr;
    while (len-- > 0u) {
        *p++ = 0u;
    }
}

bool csg_consttime_eq(const uint8_t *a, const uint8_t *b, size_t len) {
    if (!a || !b) {
        return false;
    }
    uint8_t diff = 0u;
    for (size_t i = 0; i < len; ++i) {
        diff |= (uint8_t)(a[i] ^ b[i]);
    }
    return diff == 0u;
}

static bool has_ctrl_or_space(const char *s) {
    if (!s) {
        return true;
    }
    for (size_t i = 0; s[i] != '\0'; ++i) {
        unsigned char c = (unsigned char)s[i];
        if (c <= 0x20u || c == 0x7fu || c == ';' || c == '"' || c == '\\') {
            return true;
        }
    }
    return false;
}

static void compute_token_fingerprint(const char *token, char out_hex[CSG_CRED_FP_LEN]) {
    static const char hex[] = "0123456789abcdef";
    uint8_t digest[32];
    csg_sha256((const uint8_t *)token, strlen(token), digest);
    for (size_t i = 0; i < 8u; ++i) {
        out_hex[i * 2u] = hex[(digest[i] >> 4) & 0x0fu];
        out_hex[i * 2u + 1u] = hex[digest[i] & 0x0fu];
    }
    out_hex[16] = '\0';
}

void csg_cred_store_init(csg_cred_store_t *store) {
    if (!store) {
        return;
    }
    memset(store, 0, sizeof(*store));
}

void csg_cred_store_wipe(csg_cred_store_t *store) {
    if (!store) {
        return;
    }
    csg_secure_zero(store, sizeof(*store));
}

static csg_cred_device_rec_t *find_device(csg_cred_store_t *store, const char *device_id) {
    if (!store || !device_id || !device_id[0]) {
        return NULL;
    }
    for (size_t i = 0; i < CSG_CRED_MAX_DEVICES; ++i) {
        if (store->devices[i].in_use && strcmp(store->devices[i].device_id, device_id) == 0) {
            return &store->devices[i];
        }
    }
    return NULL;
}

static const csg_cred_device_rec_t *find_device_const(const csg_cred_store_t *store, const char *device_id) {
    if (!store || !device_id || !device_id[0]) {
        return NULL;
    }
    for (size_t i = 0; i < CSG_CRED_MAX_DEVICES; ++i) {
        if (store->devices[i].in_use && strcmp(store->devices[i].device_id, device_id) == 0) {
            return &store->devices[i];
        }
    }
    return NULL;
}

csg_cred_err_t csg_cred_trust_device(
    csg_cred_store_t *store,
    const char *device_id,
    const char *label,
    const uint8_t pubkey_sha256[32],
    int64_t now_sec
) {
    if (!store || !device_id || !device_id[0] || !pubkey_sha256 || has_ctrl_or_space(device_id)) {
        return CSG_CRED_ERR_INVALID_ARG;
    }
    csg_cred_device_rec_t *slot = find_device(store, device_id);
    if (!slot) {
        for (size_t i = 0; i < CSG_CRED_MAX_DEVICES; ++i) {
            if (!store->devices[i].in_use) {
                slot = &store->devices[i];
                break;
            }
        }
    }
    if (!slot) {
        return CSG_CRED_ERR_FULL;
    }
    memset(slot, 0, sizeof(*slot));
    slot->in_use = true;
    snprintf(slot->device_id, sizeof(slot->device_id), "%.*s", (int)(sizeof(slot->device_id) - 1u), device_id);
    snprintf(slot->label, sizeof(slot->label), "%.*s", (int)(sizeof(slot->label) - 1u), label ? label : "trusted-device");
    memcpy(slot->pubkey_sha256, pubkey_sha256, 32u);
    slot->trusted_at_sec = now_sec;
    slot->revoked = false;
    return CSG_CRED_OK;
}

csg_cred_err_t csg_cred_revoke_device(
    csg_cred_store_t *store,
    const char *device_id,
    int64_t now_sec
) {
    if (!store || !device_id || !device_id[0]) {
        return CSG_CRED_ERR_INVALID_ARG;
    }
    csg_cred_device_rec_t *dev = find_device(store, device_id);
    if (!dev) {
        return CSG_CRED_ERR_NOT_FOUND;
    }
    dev->revoked = true;
    dev->revoked_at_sec = now_sec;

    /* Immediately revoke and securely wipe every credential bound to this device. */
    for (size_t i = 0; i < CSG_CRED_MAX_SLOTS; ++i) {
        csg_cred_slot_t *s = &store->slots[i];
        if (s->in_use && strcmp(s->device_id, device_id) == 0) {
            csg_secure_zero(s->access_token, sizeof(s->access_token));
            csg_secure_zero(s->refresh_token, sizeof(s->refresh_token));
            s->revoked = true;
        }
    }
    return CSG_CRED_OK;
}

bool csg_cred_is_device_trusted(const csg_cred_store_t *store, const char *device_id) {
    const csg_cred_device_rec_t *dev = find_device_const(store, device_id);
    return dev != NULL && !dev->revoked;
}

csg_cred_err_t csg_cred_put_token(
    csg_cred_store_t *store,
    csg_provider_id_t provider,
    const char *account_id,
    const char *device_id,
    const char *access_token,
    const char *refresh_token,
    const char *scopes,
    int64_t now_sec,
    int64_t ttl_sec
) {
    if (!store || (int)provider < 0 || provider >= CSG_PROVIDER_COUNT ||
        !account_id || !account_id[0] || !device_id || !device_id[0] ||
        !access_token || !access_token[0] || now_sec < 0 || ttl_sec <= 0 ||
        ttl_sec > INT64_MAX - now_sec ||
        has_ctrl_or_space(access_token) ||
        (refresh_token && refresh_token[0] && has_ctrl_or_space(refresh_token))) {
        return CSG_CRED_ERR_INVALID_ARG;
    }
    const csg_cred_device_rec_t *dev = find_device_const(store, device_id);
    if (!dev) {
        return CSG_CRED_ERR_DEVICE_UNTRUSTED;
    }
    if (dev->revoked) {
        return CSG_CRED_ERR_DEVICE_REVOKED;
    }

    csg_cred_slot_t *slot = NULL;
    for (size_t i = 0; i < CSG_CRED_MAX_SLOTS; ++i) {
        csg_cred_slot_t *s = &store->slots[i];
        if (s->in_use && s->provider == provider &&
            strcmp(s->account_id, account_id) == 0 &&
            strcmp(s->device_id, device_id) == 0) {
            slot = s;
            break;
        }
    }
    if (!slot) {
        for (size_t i = 0; i < CSG_CRED_MAX_SLOTS; ++i) {
            if (!store->slots[i].in_use) {
                slot = &store->slots[i];
                break;
            }
        }
    }
    if (!slot) {
        return CSG_CRED_ERR_FULL;
    }

    csg_secure_zero(slot, sizeof(*slot));
    slot->in_use = true;
    slot->provider = provider;
    snprintf(slot->account_id, sizeof(slot->account_id), "%.*s", (int)(sizeof(slot->account_id) - 1u), account_id);
    snprintf(slot->device_id, sizeof(slot->device_id), "%.*s", (int)(sizeof(slot->device_id) - 1u), device_id);
    snprintf(slot->access_token, sizeof(slot->access_token), "%.*s", (int)(sizeof(slot->access_token) - 1u), access_token);
    if (refresh_token && refresh_token[0]) {
        snprintf(slot->refresh_token, sizeof(slot->refresh_token), "%.*s", (int)(sizeof(slot->refresh_token) - 1u), refresh_token);
    }
    if (scopes && scopes[0]) {
        snprintf(slot->scopes, sizeof(slot->scopes), "%.*s", (int)(sizeof(slot->scopes) - 1u), scopes);
    }
    compute_token_fingerprint(access_token, slot->fingerprint_hex);
    slot->issued_at_sec = now_sec;
    slot->expires_at_sec = now_sec + ttl_sec;
    slot->revoked = false;
    return CSG_CRED_OK;
}

csg_cred_err_t csg_cred_get_active_token(
    const csg_cred_store_t *store,
    csg_provider_id_t provider,
    const char *account_id,
    const char *device_id,
    int64_t now_sec,
    char *out_token,
    size_t out_token_cap
) {
    if (!store || !account_id || !account_id[0] || !device_id || !device_id[0] ||
        !out_token || out_token_cap == 0u || now_sec < 0) {
        return CSG_CRED_ERR_INVALID_ARG;
    }
    out_token[0] = '\0';

    const csg_cred_device_rec_t *dev = find_device_const(store, device_id);
    if (!dev) {
        return CSG_CRED_ERR_DEVICE_UNTRUSTED;
    }
    if (dev->revoked) {
        return CSG_CRED_ERR_DEVICE_REVOKED;
    }

    bool seen_other_device = false;
    for (size_t i = 0; i < CSG_CRED_MAX_SLOTS; ++i) {
        const csg_cred_slot_t *s = &store->slots[i];
        if (!s->in_use || s->provider != provider || strcmp(s->account_id, account_id) != 0) {
            continue;
        }
        if (strcmp(s->device_id, device_id) != 0) {
            seen_other_device = true;
            continue;
        }
        if (s->revoked || !s->access_token[0]) {
            return CSG_CRED_ERR_TOKEN_REVOKED;
        }
        if (now_sec >= s->expires_at_sec) {
            return CSG_CRED_ERR_TOKEN_EXPIRED;
        }
        int n = snprintf(out_token, out_token_cap, "%s", s->access_token);
        return (n > 0 && (size_t)n < out_token_cap) ? CSG_CRED_OK : CSG_CRED_ERR_INVALID_ARG;
    }
    return seen_other_device ? CSG_CRED_ERR_DEVICE_MISMATCH : CSG_CRED_ERR_NOT_FOUND;
}

csg_cred_err_t csg_cred_refresh_token(
    csg_cred_store_t *store,
    csg_provider_id_t provider,
    const char *account_id,
    const char *device_id,
    const char *new_access_token,
    const char *new_refresh_token,
    int64_t now_sec,
    int64_t ttl_sec
) {
    if (!store || !account_id || !device_id || !new_access_token || !new_access_token[0] ||
        now_sec < 0 || ttl_sec <= 0 || ttl_sec > INT64_MAX - now_sec ||
        has_ctrl_or_space(new_access_token) ||
        (new_refresh_token && new_refresh_token[0] && has_ctrl_or_space(new_refresh_token))) {
        return CSG_CRED_ERR_INVALID_ARG;
    }
    if (!csg_cred_is_device_trusted(store, device_id)) {
        return CSG_CRED_ERR_DEVICE_UNTRUSTED;
    }
    for (size_t i = 0; i < CSG_CRED_MAX_SLOTS; ++i) {
        csg_cred_slot_t *s = &store->slots[i];
        if (s->in_use && s->provider == provider &&
            strcmp(s->account_id, account_id) == 0 &&
            strcmp(s->device_id, device_id) == 0) {
            if (s->revoked) {
                return CSG_CRED_ERR_TOKEN_REVOKED;
            }
            csg_secure_zero(s->access_token, sizeof(s->access_token));
            snprintf(s->access_token, sizeof(s->access_token), "%.*s",
                     (int)(sizeof(s->access_token) - 1u), new_access_token);
            if (new_refresh_token && new_refresh_token[0]) {
                csg_secure_zero(s->refresh_token, sizeof(s->refresh_token));
                snprintf(s->refresh_token, sizeof(s->refresh_token), "%.*s",
                         (int)(sizeof(s->refresh_token) - 1u), new_refresh_token);
            }
            compute_token_fingerprint(s->access_token, s->fingerprint_hex);
            s->issued_at_sec = now_sec;
            s->expires_at_sec = now_sec + ttl_sec;
            return CSG_CRED_OK;
        }
    }
    return CSG_CRED_ERR_NOT_FOUND;
}

csg_cred_err_t csg_cred_revoke_token(
    csg_cred_store_t *store,
    csg_provider_id_t provider,
    const char *account_id,
    const char *device_id
) {
    if (!store || !account_id || !device_id) {
        return CSG_CRED_ERR_INVALID_ARG;
    }
    for (size_t i = 0; i < CSG_CRED_MAX_SLOTS; ++i) {
        csg_cred_slot_t *s = &store->slots[i];
        if (s->in_use && s->provider == provider &&
            strcmp(s->account_id, account_id) == 0 &&
            strcmp(s->device_id, device_id) == 0) {
            csg_secure_zero(s->access_token, sizeof(s->access_token));
            csg_secure_zero(s->refresh_token, sizeof(s->refresh_token));
            s->revoked = true;
            return CSG_CRED_OK;
        }
    }
    return CSG_CRED_ERR_NOT_FOUND;
}

int csg_cred_format_session_cookie(
    const char *cookie_name,
    const char *session_value,
    int64_t max_age_sec,
    bool same_site_lax_for_oauth,
    char *out_buf,
    size_t out_cap
) {
    if (!cookie_name || strncmp(cookie_name, "__Host-", 7u) != 0 ||
        !session_value || !session_value[0] || max_age_sec < 0 ||
        !out_buf || out_cap == 0u ||
        has_ctrl_or_space(cookie_name) || has_ctrl_or_space(session_value)) {
        return -1;
    }
    int n = snprintf(
        out_buf,
        out_cap,
        "%s=%s; Path=/; HttpOnly; Secure; SameSite=%s; Max-Age=%lld",
        cookie_name,
        session_value,
        same_site_lax_for_oauth ? "Lax" : "Strict",
        (long long)max_age_sec
    );
    return (n > 0 && (size_t)n < out_cap) ? n : -1;
}

static bool is_sensitive_param_name(const char *key, size_t key_len) {
    static const char *const k_sensitive[] = {
        "t",
        "csrf",
        "token",
        "access_token",
        "refresh_token",
        "id_token",
        "api_key",
        "sessionKey",
        "session_key",
        "code",
        "code_verifier",
        "client_secret",
        "_workstationAccessToken",
        "_cloudshellAccessToken",
    };
    for (size_t i = 0; i < sizeof(k_sensitive) / sizeof(k_sensitive[0]); ++i) {
        size_t slen = strlen(k_sensitive[i]);
        if (slen == key_len) {
            bool eq = true;
            for (size_t j = 0; j < slen; ++j) {
                if (tolower((unsigned char)key[j]) != tolower((unsigned char)k_sensitive[i][j])) {
                    eq = false;
                    break;
                }
            }
            if (eq) {
                return true;
            }
        }
    }
    return false;
}

static bool scan_kv_section_has_secret(const char *p, const char *end) {
    while (p < end) {
        const char *amp = p;
        while (amp < end && *amp != '&') {
            ++amp;
        }
        const char *eq = p;
        while (eq < amp && *eq != '=') {
            ++eq;
        }
        if (is_sensitive_param_name(p, (size_t)(eq - p))) {
            return true;
        }
        p = (amp < end) ? (amp + 1) : end;
    }
    return false;
}

bool csg_cred_url_is_safe(const char *url) {
    if (!url || !url[0]) {
        return false;
    }
    const char *q = strchr(url, '?');
    const char *h = strchr(url, '#');
    const char *end = url + strlen(url);

    if (q) {
        const char *q_end = (h && h > q) ? h : end;
        if (scan_kv_section_has_secret(q + 1, q_end)) {
            return false;
        }
    }
    if (h) {
        if (scan_kv_section_has_secret(h + 1, end)) {
            return false;
        }
    }
    return true;
}

static int redact_kv_section(const char *p, const char *end, char *dst, size_t *pos, size_t cap) {
    bool first = true;
    while (p < end) {
        const char *amp = p;
        while (amp < end && *amp != '&') {
            ++amp;
        }
        if (!first) {
            if (*pos + 1u >= cap) return -1;
            dst[(*pos)++] = '&';
        }
        first = false;
        const char *eq = p;
        while (eq < amp && *eq != '=') {
            ++eq;
        }
        size_t klen = (size_t)(eq - p);
        if (is_sensitive_param_name(p, klen)) {
            if (*pos + klen + 9u >= cap) return -1;
            memcpy(dst + *pos, p, klen);
            *pos += klen;
            memcpy(dst + *pos, "=REDACTED", 9u);
            *pos += 9u;
        } else {
            size_t seglen = (size_t)(amp - p);
            if (*pos + seglen >= cap) return -1;
            memcpy(dst + *pos, p, seglen);
            *pos += seglen;
        }
        p = (amp < end) ? (amp + 1) : end;
    }
    return 0;
}

int csg_cred_redact_url(const char *url, char *out_buf, size_t out_cap) {
    if (!url || !out_buf || out_cap == 0u) {
        return -1;
    }
    const char *q = strchr(url, '?');
    const char *h = strchr(url, '#');
    const char *end = url + strlen(url);
    const char *base_end = q ? q : (h ? h : end);
    size_t pos = 0u;
    size_t blen = (size_t)(base_end - url);
    if (blen >= out_cap) {
        return -1;
    }
    memcpy(out_buf, url, blen);
    pos = blen;

    if (q) {
        if (pos + 1u >= out_cap) return -1;
        out_buf[pos++] = '?';
        const char *q_end = (h && h > q) ? h : end;
        if (redact_kv_section(q + 1, q_end, out_buf, &pos, out_cap) != 0) return -1;
    }
    if (h) {
        if (pos + 1u >= out_cap) return -1;
        out_buf[pos++] = '#';
        if (redact_kv_section(h + 1, end, out_buf, &pos, out_cap) != 0) return -1;
    }
    out_buf[pos] = '\0';
    return (int)pos;
}

static bool match_prefix_ci(const char *s, const char *prefix, size_t *plen_out) {
    size_t plen = strlen(prefix);
    for (size_t i = 0; i < plen; ++i) {
        if (s[i] == '\0' || tolower((unsigned char)s[i]) != tolower((unsigned char)prefix[i])) {
            return false;
        }
    }
    *plen_out = plen;
    return true;
}

int csg_cred_redact_log_line(const char *line, char *out_buf, size_t out_cap) {
    static const char *const k_prefixes[] = {
        "Bearer ",
        "sk-ant-",
        "ya29.",
        "AIza",
        "x-codeium-csrf-token:",
        "x-api-key:",
        "__Host-csg_session=",
    };
    if (!line || !out_buf || out_cap == 0u) {
        return -1;
    }
    size_t i = 0u, pos = 0u;
    while (line[i] != '\0') {
        bool matched = false;
        for (size_t p = 0; p < sizeof(k_prefixes) / sizeof(k_prefixes[0]); ++p) {
            size_t plen = 0u;
            if (match_prefix_ci(line + i, k_prefixes[p], &plen)) {
                /* Keep header/prefix label for Bearer / header keys, replace token value. */
                bool keep_label = (k_prefixes[p][plen - 1u] == ' ' ||
                                   k_prefixes[p][plen - 1u] == ':' ||
                                   k_prefixes[p][plen - 1u] == '=');
                if (keep_label) {
                    if (pos + plen >= out_cap) return -1;
                    memcpy(out_buf + pos, line + i, plen);
                    pos += plen;
                    i += plen;
                    while (line[i] == ' ') {
                        if (pos + 1u >= out_cap) return -1;
                        out_buf[pos++] = line[i++];
                    }
                }
                while (line[i] != '\0' && !isspace((unsigned char)line[i]) &&
                       line[i] != ';' && line[i] != '"' && line[i] != '\'' && line[i] != ',') {
                    ++i;
                }
                if (pos + 8u >= out_cap) return -1;
                memcpy(out_buf + pos, "REDACTED", 8u);
                pos += 8u;
                matched = true;
                break;
            }
        }
        if (!matched) {
            if (pos + 1u >= out_cap) return -1;
            out_buf[pos++] = line[i++];
        }
    }
    out_buf[pos] = '\0';
    return (int)pos;
}

csg_cred_err_t csg_cred_build_trusted_provider_request(
    csg_device_trust_store_t *trust_store,
    const csg_cred_store_t *cred_store,
    const char *device_id,
    const char *cookie_token,
    csg_provider_id_t provider,
    const char *account_id,
    const csg_request_ctx_t *base_ctx,
    int64_t now_sec,
    csg_built_request_t *out_req
) {
    if (!trust_store || !cred_store || !device_id || !device_id[0] ||
        !cookie_token || !cookie_token[0] || !account_id || !account_id[0] ||
        !out_req || now_sec < 0) {
        return CSG_CRED_ERR_INVALID_ARG;
    }

    /* Step 1 & 2: Inspect device trust state and expiry before touching credentials. */
    const csg_trusted_device_t *tdev = csg_trust_find(trust_store, device_id);
    if (!tdev) {
        return CSG_CRED_ERR_DEVICE_UNTRUSTED;
    }
    if (tdev->state == CSG_DEVICE_STATE_REVOKED) {
        return CSG_CRED_ERR_DEVICE_REVOKED;
    }
    if (tdev->state != CSG_DEVICE_STATE_TRUSTED) {
        return CSG_CRED_ERR_DEVICE_UNTRUSTED;
    }
    if ((uint64_t)now_sec >= tdev->expires_at) {
        return CSG_CRED_ERR_TOKEN_EXPIRED;
    }

    /* Step 3: Constant-time __Host-csg_device cookie verification against trust store. */
    if (!csg_trust_verify_request(trust_store, device_id, cookie_token, (uint64_t)now_sec)) {
        return CSG_CRED_ERR_DEVICE_UNTRUSTED;
    }

    /* Step 4: Retrieve active device-bound provider OAuth token (checks expiry/revocation/binding). */
    char token_buf[CSG_CRED_TOKEN_LEN];
    csg_cred_err_t err = csg_cred_get_active_token(
        cred_store, provider, account_id, device_id, now_sec, token_buf, sizeof(token_buf));
    if (err != CSG_CRED_OK) {
        csg_secure_zero(token_buf, sizeof(token_buf));
        return err;
    }

    /* Step 5: Build exact first-party wire headers, verify URL safety, wipe stack token. */
    csg_request_ctx_t eff_ctx;
    if (base_ctx) {
        eff_ctx = *base_ctx;
    } else {
        memset(&eff_ctx, 0, sizeof(eff_ctx));
    }
    eff_ctx.access_token = token_buf;
    eff_ctx.auth_mode = CSG_AUTH_OAUTH;

    int rc = csg_build_request(provider, &eff_ctx, out_req);
    csg_secure_zero(token_buf, sizeof(token_buf));
    if (rc != 0) {
        csg_secure_zero(out_req, sizeof(*out_req));
        return CSG_CRED_ERR_INVALID_ARG;
    }
    if (!csg_cred_url_is_safe(out_req->url)) {
        csg_secure_zero(out_req, sizeof(*out_req));
        return CSG_CRED_ERR_UNSAFE_URL;
    }
    return CSG_CRED_OK;
}
