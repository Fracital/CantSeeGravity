#ifndef CSG_OAUTH_H
#define CSG_OAUTH_H

#include "providers/csg_provider.h"

#include <stddef.h>
#include <stdint.h>

typedef struct csg_pkce_pair {
    char verifier[129];
    char challenge[64];
} csg_pkce_pair_t;

typedef struct csg_oauth_auth_request {
    csg_provider_id_t provider;
    char auth_url[1024];
    char redirect_uri[256];
    char state[65];
    csg_pkce_pair_t pkce;
    char device_form_body[512];
} csg_oauth_auth_request_t;

/* RFC 7636 S256 code_challenge = BASE64URL-ENCODE(SHA256(ASCII(verifier))). */
int csg_oauth_pkce_derive_s256(const char *verifier, char out_challenge[64]);

/* URL-encodes a query/form component (RFC 3986 unreserved chars left verbatim). */
int csg_oauth_url_encode(const char *src, char *dst, size_t dst_cap);

/*
 * Builds the provider authorization URL (or device-code POST form body for
 * MiniMax) using the exact verified client_id, scopes, redirect URI, and PKCE
 * parameters for the provider.
 */
int csg_oauth_build_auth_request(
    csg_provider_id_t provider,
    uint16_t loopback_port,
    const char *state,
    const char *code_verifier,
    const char *region,
    csg_oauth_auth_request_t *out
);

/* Builds application/x-www-form-urlencoded token exchange body. */
int csg_oauth_build_token_exchange_body(
    csg_provider_id_t provider,
    const char *code_or_device_code,
    const char *redirect_uri,
    const char *code_verifier,
    const char *client_secret,
    char *out_body,
    size_t out_cap
);

/* Builds application/x-www-form-urlencoded refresh_token body. */
int csg_oauth_build_refresh_body(
    csg_provider_id_t provider,
    const char *refresh_token,
    const char *client_secret,
    char *out_body,
    size_t out_cap
);

/*
 * Opens the OAuth authorization URL in the real system browser (never a fake
 * embedded popup). Uses xdg-open on Linux, open on macOS, or ShellExecute on
 * Windows. Returns 0 if the browser command launched cleanly.
 */
int csg_oauth_open_real_browser(const char *url);

#endif
