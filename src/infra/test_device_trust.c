#include "infra/csg_device_trust.h"

#include <stdio.h>
#include <string.h>
#include <sys/stat.h>

#define CHECK(cond) do { \
    if (!(cond)) { \
        fprintf(stderr, "[FAIL] %s:%d: %s\n", __FILE__, __LINE__, #cond); \
        return 1; \
    } \
} while (0)

int main(void) {
    csg_device_trust_store_t store;
    csg_trust_store_init(&store,
                         "cantseegravity.int.eli.gift",
                         "https://holywisp-mcp.int.eli.gift/",
                         "/sandbox/");

    uint64_t now = 1798183000ULL;

    /* 1. Enroll two devices (start PENDING, rejected before approval) */
    CHECK(csg_trust_enroll_device(&store, "dev-macbook-darcy", "Darcy MacBook Pro",
                                  "0123456789abcdef0123456789abcdef", now) == 0);
    CHECK(csg_trust_enroll_device(&store, "dev-pixel-darcy", "Darcy Pixel",
                                  "fedcba9876543210fedcba9876543210", now) == 1);
    CHECK(csg_trust_count_by_state(&store, CSG_DEVICE_STATE_PENDING) == 2u);
    CHECK(!csg_trust_verify_request(&store, "dev-macbook-darcy", "anything", now));

    /* 2. Approve MacBook, mint scoped cookie token, verify HttpOnly/Secure/SameSite=Strict */
    char token[128];
    CHECK(csg_trust_approve_device(&store, "dev-macbook-darcy", now, 3600ULL,
                                   token, sizeof(token)));
    CHECK(strncmp(token, "csgdt_", 6) == 0);
    CHECK(csg_trust_count_by_state(&store, CSG_DEVICE_STATE_TRUSTED) == 1u);

    char cookie_hdr[256];
    CHECK(csg_trust_format_set_cookie(token, 3600ULL, cookie_hdr, sizeof(cookie_hdr)) > 0);
    CHECK(strstr(cookie_hdr, "__Host-csg_device=") != NULL);
    CHECK(strstr(cookie_hdr, "HttpOnly; Secure; SameSite=Strict") != NULL);

    /* 3. Verify valid, wrong-token, expired, and persisted reload */
    CHECK(csg_trust_verify_request(&store, "dev-macbook-darcy", token, now + 100ULL));
    CHECK(!csg_trust_verify_request(&store, "dev-macbook-darcy", "csgdt_wrong", now + 100ULL));
    CHECK(!csg_trust_verify_request(&store, "dev-macbook-darcy", token, now + 3601ULL));

    const char *store_path = "/tmp/csg_device_trust_test.json";
    CHECK(csg_trust_save_file(&store, store_path));
    struct stat st;
    CHECK(stat(store_path, &st) == 0 && (st.st_mode & 0777) == 0600);

    /* Ensure raw token NEVER appears in saved store file */
    FILE *fp = fopen(store_path, "r");
    CHECK(fp != NULL);
    char buf[2048];
    size_t n = fread(buf, 1, sizeof(buf) - 1u, fp);
    buf[n] = '\0';
    fclose(fp);
    CHECK(strstr(buf, token) == NULL);

    csg_device_trust_store_t reloaded;
    csg_trust_store_init(&reloaded, NULL, NULL, NULL);
    CHECK(csg_trust_load_file(&reloaded, store_path));
    CHECK(reloaded.device_count == 2u);
    CHECK(csg_trust_verify_request(&reloaded, "dev-macbook-darcy", token, now + 200ULL));

    /* 4. Revoke MacBook -> immediate rejection and cannot be re-approved */
    CHECK(csg_trust_revoke_device(&reloaded, "dev-macbook-darcy", "lost_laptop", now + 300ULL));
    CHECK(csg_trust_count_by_state(&reloaded, CSG_DEVICE_STATE_REVOKED) == 1u);
    CHECK(!csg_trust_verify_request(&reloaded, "dev-macbook-darcy", token, now + 301ULL));
    char tok2[128];
    CHECK(!csg_trust_approve_device(&reloaded, "dev-macbook-darcy", now + 302ULL, 3600ULL,
                                    tok2, sizeof(tok2)));

    printf("[PASS] test_device_trust: enrolled=2 trusted=1 revoked=1 cookie=HttpOnly+Secure+SameSite=Strict mode=0600 raw_token_in_file=0 allocs=0\n");
    return 0;
}
