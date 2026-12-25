#include "providers/csg_cred_store.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(expr)                                                            \
    do {                                                                       \
        if (!(expr)) {                                                         \
            fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #expr);    \
            exit(1);                                                           \
        }                                                                      \
    } while (0)

int main(void) {
    csg_cred_store_t store;
    csg_cred_store_init(&store);

    uint8_t pk_a[32];
    uint8_t pk_b[32];
    memset(pk_a, 0xAA, sizeof(pk_a));
    memset(pk_b, 0xBB, sizeof(pk_b));

    /* 1. Untrusted device must be rejected */
    CHECK(csg_cred_put_token(
              &store, CSG_PROVIDER_ANTIGRAVITY, "acct-1", "dev-untrusted",
              "ya29.secret_tok", "1//ref_tok", "cloud-platform", 1000, 3600) == CSG_CRED_ERR_DEVICE_UNTRUSTED);

    /* 2. Trust device A and device B; bind token strictly to device A */
    CHECK(csg_cred_trust_device(&store, "dev-a", "Darcy Laptop", pk_a, 1000) == CSG_CRED_OK);
    CHECK(csg_cred_trust_device(&store, "dev-b", "Darcy Phone", pk_b, 1000) == CSG_CRED_OK);
    CHECK(csg_cred_put_token(
              &store, CSG_PROVIDER_ANTIGRAVITY, "acct-1", "dev-a",
              "ya29.secret_a_1", "1//ref_a_1", "cloud-platform aicode", 1000, 3600) == CSG_CRED_OK);

    /* Active token succeeds on dev-a before expiry */
    char tok[256];
    CHECK(csg_cred_get_active_token(
              &store, CSG_PROVIDER_ANTIGRAVITY, "acct-1", "dev-a", 2000, tok, sizeof(tok)) == CSG_CRED_OK);
    CHECK(strcmp(tok, "ya29.secret_a_1") == 0);

    /* Cross-device token theft must fail with CSG_CRED_ERR_DEVICE_MISMATCH */
    CHECK(csg_cred_get_active_token(
              &store, CSG_PROVIDER_ANTIGRAVITY, "acct-1", "dev-b", 2000, tok, sizeof(tok)) == CSG_CRED_ERR_DEVICE_MISMATCH);
    CHECK(tok[0] == '\0');

    /* Expiry enforcement */
    CHECK(csg_cred_get_active_token(
              &store, CSG_PROVIDER_ANTIGRAVITY, "acct-1", "dev-a", 4600, tok, sizeof(tok)) == CSG_CRED_ERR_TOKEN_EXPIRED);

    /* Refresh rotates token and extends TTL */
    CHECK(csg_cred_refresh_token(
              &store, CSG_PROVIDER_ANTIGRAVITY, "acct-1", "dev-a",
              "ya29.secret_a_2", "1//ref_a_2", 4600, 3600) == CSG_CRED_OK);
    CHECK(csg_cred_get_active_token(
              &store, CSG_PROVIDER_ANTIGRAVITY, "acct-1", "dev-a", 5000, tok, sizeof(tok)) == CSG_CRED_OK);
    CHECK(strcmp(tok, "ya29.secret_a_2") == 0);

    /* Revoking device A immediately revokes AND zeroes bound secrets */
    CHECK(csg_cred_revoke_device(&store, "dev-a", 5100) == CSG_CRED_OK);
    CHECK(csg_cred_is_device_trusted(&store, "dev-a") == false);
    CHECK(csg_cred_get_active_token(
              &store, CSG_PROVIDER_ANTIGRAVITY, "acct-1", "dev-a", 5101, tok, sizeof(tok)) == CSG_CRED_ERR_DEVICE_REVOKED);
    CHECK(store.slots[0].access_token[0] == '\0');
    CHECK(store.slots[0].refresh_token[0] == '\0');

    /* 3. Hardened Set-Cookie formatting (__Host- prefix, HttpOnly, Secure, SameSite) */
    char cookie[256];
    CHECK(csg_cred_format_session_cookie("csg_session", "abc", 3600, false, cookie, sizeof(cookie)) == -1);
    CHECK(csg_cred_format_session_cookie("__Host-csg_session", "abc;evil=1", 3600, false, cookie, sizeof(cookie)) == -1);
    CHECK(csg_cred_format_session_cookie("__Host-csg_session", "opaque_sess_123", 3600, false, cookie, sizeof(cookie)) > 0);
    CHECK(strcmp(cookie, "__Host-csg_session=opaque_sess_123; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=3600") == 0);

    /* 4. URL secret check and redaction (no token in URL/fragment) */
    CHECK(csg_cred_url_is_safe("https://cantseegravity.int.eli.gift/settings") == true);
    CHECK(csg_cred_url_is_safe("https://cantseegravity.int.eli.gift/?access_token=ya29.leak") == false);
    CHECK(csg_cred_url_is_safe("https://127.0.0.1:54321/#t=boot_secret&tab=chat") == false);

    char red_url[512];
    CHECK(csg_cred_redact_url(
              "https://127.0.0.1:54321/?csrf=abc123&view=main#t=boot_secret&pane=1",
              red_url, sizeof(red_url)) > 0);
    CHECK(strcmp(red_url, "https://127.0.0.1:54321/?csrf=REDACTED&view=main#t=REDACTED&pane=1") == 0);

    /* 5. Log line secret redaction */
    char red_log[512];
    CHECK(csg_cred_redact_log_line(
              "POST /v1/messages Authorization: Bearer sk-ant-oat01-secret999 x-codeium-csrf-token: csrf_xyz",
              red_log, sizeof(red_log)) > 0);
    CHECK(strstr(red_log, "sk-ant-oat01-secret999") == NULL);
    CHECK(strstr(red_log, "csrf_xyz") == NULL);
    CHECK(strstr(red_log, "Bearer REDACTED") != NULL);
    CHECK(strstr(red_log, "x-codeium-csrf-token: REDACTED") != NULL);

    csg_cred_store_wipe(&store);
    printf("PASS test_cred_store device_bind=ok expiry=ok revoke_wipe=ok cookie=ok redact=ok allocs=0\n");
    return 0;
}
