#include "providers/csg_oauth.h"
#include "providers/csg_harness.h"

#include <ctype.h>
#include <stdio.h>
#include <string.h>

#if defined(__linux__) || defined(__APPLE__)
#include <stdlib.h>
#include <unistd.h>
#include <sys/types.h>
#endif

static int base64url_encode(const uint8_t *src, size_t src_len, char *dst, size_t dst_cap) {
    static const char tbl[] =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    size_t out_len = ((src_len + 2u) / 3u) * 4u;
    if (out_len + 1u > dst_cap) {
        return -1;
    }

    size_t j = 0;
    for (size_t i = 0; i < src_len; i += 3u) {
        uint32_t v = ((uint32_t)src[i]) << 16;
        if (i + 1u < src_len) {
            v |= ((uint32_t)src[i + 1u]) << 8;
        }
        if (i + 2u < src_len) {
            v |= (uint32_t)src[i + 2u];
        }

        dst[j++] = tbl[(v >> 18) & 0x3fu];
        dst[j++] = tbl[(v >> 12) & 0x3fu];
        if (i + 1u < src_len) {
            dst[j++] = tbl[(v >> 6) & 0x3fu];
        }
        if (i + 2u < src_len) {
            dst[j++] = tbl[v & 0x3fu];
        }
    }
    dst[j] = '\0';
    return (int)j;
}

int csg_oauth_pkce_derive_s256(const char *verifier, char out_challenge[64]) {
    if (!verifier || !verifier[0] || !out_challenge) {
        return -1;
    }
    uint8_t digest[32];
    csg_sha256((const uint8_t *)verifier, strlen(verifier), digest);
    return base64url_encode(digest, sizeof(digest), out_challenge, 64u) > 0 ? 0 : -1;
}

int csg_oauth_url_encode(const char *src, char *dst, size_t dst_cap) {
    static const char hex[] = "0123456789ABCDEF";
    if (!src || !dst || dst_cap == 0u) {
        return -1;
    }
    size_t j = 0;
    for (size_t i = 0; src[i] != '\0'; ++i) {
        unsigned char c = (unsigned char)src[i];
        bool unreserved = (isalnum(c) != 0) || c == '-' || c == '_' || c == '.' || c == '~';
        if (unreserved) {
            if (j + 1u >= dst_cap) {
                return -1;
            }
            dst[j++] = (char)c;
        } else {
            if (j + 3u >= dst_cap) {
                return -1;
            }
            dst[j++] = '%';
            dst[j++] = hex[(c >> 4) & 0x0fu];
            dst[j++] = hex[c & 0x0fu];
        }
    }
    dst[j] = '\0';
    return (int)j;
}

int csg_oauth_build_auth_request(
    csg_provider_id_t provider,
    uint16_t loopback_port,
    const char *state,
    const char *code_verifier,
    const char *region,
    csg_oauth_auth_request_t *out
) {
    const csg_provider_spec_t *spec = csg_provider_get(provider);
    if (!spec || !out || !code_verifier || !code_verifier[0]) {
        return -1;
    }

    memset(out, 0, sizeof(*out));
    out->provider = provider;
    snprintf(out->pkce.verifier, sizeof(out->pkce.verifier), "%s", code_verifier);
    if (csg_oauth_pkce_derive_s256(code_verifier, out->pkce.challenge) != 0) {
        return -1;
    }
    if (state && state[0]) {
        snprintf(out->state, sizeof(out->state), "%s", state);
    }

    char enc_client[192];
    char enc_redirect[320];
    char enc_scope[512];
    char enc_prompt[96];
    char enc_state[128];
    char enc_challenge[128];

    if (spec->oauth.flow_kind == CSG_OAUTH_DEVICE_CODE_PKCE) {
        bool is_cn = (region && (strcmp(region, "cn") == 0 || strcmp(region, "china") == 0));
        snprintf(
            out->auth_url,
            sizeof(out->auth_url),
            "%s",
            is_cn ? "https://account.minimax.cn/oauth2/device/code"
                  : spec->oauth.auth_url
        );
        if (csg_oauth_url_encode(spec->oauth.client_id, enc_client, sizeof(enc_client)) < 0 ||
            csg_oauth_url_encode(spec->oauth.scopes, enc_scope, sizeof(enc_scope)) < 0 ||
            csg_oauth_url_encode(out->pkce.challenge, enc_challenge, sizeof(enc_challenge)) < 0) {
            return -1;
        }
        int n = snprintf(
            out->device_form_body,
            sizeof(out->device_form_body),
            "client_id=%s&scope=%s&audience=%s&code_challenge=%s&code_challenge_method=S256",
            enc_client,
            enc_scope,
            spec->oauth.audience,
            enc_challenge
        );
        return (n > 0 && (size_t)n < sizeof(out->device_form_body)) ? 0 : -1;
    }

    if (spec->oauth.flow_kind == CSG_OAUTH_LOOPBACK_PKCE) {
        uint16_t port = loopback_port ? loopback_port : 29413u;
        snprintf(out->redirect_uri, sizeof(out->redirect_uri), spec->oauth.redirect_uri_template, (unsigned)port);
    } else if (spec->oauth.flow_kind == CSG_OAUTH_CODE_COPY_PKCE) {
        snprintf(out->redirect_uri, sizeof(out->redirect_uri), "%s", spec->oauth.redirect_uri_template);
    } else {
        return -1;
    }

    if (csg_oauth_url_encode(spec->oauth.client_id, enc_client, sizeof(enc_client)) < 0 ||
        csg_oauth_url_encode(out->redirect_uri, enc_redirect, sizeof(enc_redirect)) < 0 ||
        csg_oauth_url_encode(spec->oauth.scopes, enc_scope, sizeof(enc_scope)) < 0 ||
        csg_oauth_url_encode(out->state, enc_state, sizeof(enc_state)) < 0 ||
        csg_oauth_url_encode(out->pkce.challenge, enc_challenge, sizeof(enc_challenge)) < 0) {
        return -1;
    }

    if (spec->oauth.access_type[0] && spec->oauth.prompt[0]) {
        if (csg_oauth_url_encode(spec->oauth.prompt, enc_prompt, sizeof(enc_prompt)) < 0) {
            return -1;
        }
        int n = snprintf(
            out->auth_url,
            sizeof(out->auth_url),
            "%s?client_id=%s&redirect_uri=%s&response_type=%s&scope=%s&access_type=%s&prompt=%s&state=%s&code_challenge=%s&code_challenge_method=%s",
            spec->oauth.auth_url,
            enc_client,
            enc_redirect,
            spec->oauth.response_type,
            enc_scope,
            spec->oauth.access_type,
            enc_prompt,
            enc_state,
            enc_challenge,
            spec->oauth.pkce_method
        );
        return (n > 0 && (size_t)n < sizeof(out->auth_url)) ? 0 : -1;
    }

    int n = snprintf(
        out->auth_url,
        sizeof(out->auth_url),
        "%s?client_id=%s&response_type=%s&redirect_uri=%s&scope=%s&code_challenge=%s&code_challenge_method=%s&state=%s",
        spec->oauth.auth_url,
        enc_client,
        spec->oauth.response_type,
        enc_redirect,
        enc_scope,
        enc_challenge,
        spec->oauth.pkce_method,
        enc_state
    );
    return (n > 0 && (size_t)n < sizeof(out->auth_url)) ? 0 : -1;
}

int csg_oauth_build_token_exchange_body(
    csg_provider_id_t provider,
    const char *code_or_device_code,
    const char *redirect_uri,
    const char *code_verifier,
    const char *client_secret,
    char *out_body,
    size_t out_cap
) {
    const csg_provider_spec_t *spec = csg_provider_get(provider);
    if (!spec || !code_or_device_code || !code_or_device_code[0] || !out_body || out_cap == 0u) {
        return -1;
    }

    char enc_client[192];
    char enc_code[256];
    char enc_verifier[256];
    char enc_grant[128];

    if (csg_oauth_url_encode(spec->oauth.client_id, enc_client, sizeof(enc_client)) < 0 ||
        csg_oauth_url_encode(code_or_device_code, enc_code, sizeof(enc_code)) < 0 ||
        csg_oauth_url_encode(code_verifier ? code_verifier : "", enc_verifier, sizeof(enc_verifier)) < 0 ||
        csg_oauth_url_encode(spec->oauth.grant_type_exchange, enc_grant, sizeof(enc_grant)) < 0) {
        return -1;
    }

    if (spec->oauth.flow_kind == CSG_OAUTH_DEVICE_CODE_PKCE) {
        int n = snprintf(
            out_body,
            out_cap,
            "grant_type=%s&client_id=%s&device_code=%s&code_verifier=%s",
            enc_grant,
            enc_client,
            enc_code,
            enc_verifier
        );
        return (n > 0 && (size_t)n < out_cap) ? n : -1;
    }

    char enc_redirect[320];
    if (csg_oauth_url_encode(redirect_uri ? redirect_uri : "", enc_redirect, sizeof(enc_redirect)) < 0) {
        return -1;
    }

    if (client_secret && client_secret[0]) {
        char enc_secret[256];
        if (csg_oauth_url_encode(client_secret, enc_secret, sizeof(enc_secret)) < 0) {
            return -1;
        }
        int n = snprintf(
            out_body,
            out_cap,
            "client_id=%s&client_secret=%s&code=%s&grant_type=%s&redirect_uri=%s&code_verifier=%s",
            enc_client,
            enc_secret,
            enc_code,
            enc_grant,
            enc_redirect,
            enc_verifier
        );
        return (n > 0 && (size_t)n < out_cap) ? n : -1;
    }

    int n = snprintf(
        out_body,
        out_cap,
        "client_id=%s&code=%s&grant_type=%s&redirect_uri=%s&code_verifier=%s",
        enc_client,
        enc_code,
        enc_grant,
        enc_redirect,
        enc_verifier
    );
    return (n > 0 && (size_t)n < out_cap) ? n : -1;
}

int csg_oauth_build_refresh_body(
    csg_provider_id_t provider,
    const char *refresh_token,
    const char *client_secret,
    char *out_body,
    size_t out_cap
) {
    const csg_provider_spec_t *spec = csg_provider_get(provider);
    if (!spec || !refresh_token || !refresh_token[0] || !out_body || out_cap == 0u) {
        return -1;
    }

    char enc_client[192];
    char enc_refresh[384];
    if (csg_oauth_url_encode(spec->oauth.client_id, enc_client, sizeof(enc_client)) < 0 ||
        csg_oauth_url_encode(refresh_token, enc_refresh, sizeof(enc_refresh)) < 0) {
        return -1;
    }

    if (provider == CSG_PROVIDER_MINIMAX_CODE) {
        char enc_scope[128];
        if (csg_oauth_url_encode(spec->oauth.scopes, enc_scope, sizeof(enc_scope)) < 0) {
            return -1;
        }
        int n = snprintf(
            out_body,
            out_cap,
            "grant_type=refresh_token&refresh_token=%s&client_id=%s&scope=%s&audience=%s",
            enc_refresh,
            enc_client,
            enc_scope,
            spec->oauth.audience
        );
        return (n > 0 && (size_t)n < out_cap) ? n : -1;
    }

    if (client_secret && client_secret[0]) {
        char enc_secret[256];
        if (csg_oauth_url_encode(client_secret, enc_secret, sizeof(enc_secret)) < 0) {
            return -1;
        }
        int n = snprintf(
            out_body,
            out_cap,
            "grant_type=refresh_token&refresh_token=%s&client_id=%s&client_secret=%s",
            enc_refresh,
            enc_client,
            enc_secret
        );
        return (n > 0 && (size_t)n < out_cap) ? n : -1;
    }

    int n = snprintf(
        out_body,
        out_cap,
        "grant_type=refresh_token&refresh_token=%s&client_id=%s",
        enc_refresh,
        enc_client
    );
    return (n > 0 && (size_t)n < out_cap) ? n : -1;
}

int csg_oauth_open_real_browser(const char *url) {
    if (!url || (strncmp(url, "https://", 8u) != 0 && strncmp(url, "http://127.0.0.1:", 17u) != 0)) {
        return -1;
    }
#if defined(__linux__)
    pid_t pid = fork();
    if (pid < 0) {
        return -1;
    }
    if (pid == 0) {
        execlp("xdg-open", "xdg-open", url, (char *)NULL);
        execlp("google-chrome", "google-chrome", url, (char *)NULL);
        _exit(127);
    }
    return 0;
#elif defined(__APPLE__)
    pid_t pid = fork();
    if (pid < 0) {
        return -1;
    }
    if (pid == 0) {
        execlp("open", "open", url, (char *)NULL);
        _exit(127);
    }
    return 0;
#else
    (void)url;
    return -1;
#endif
}
