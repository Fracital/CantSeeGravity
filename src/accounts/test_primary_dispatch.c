#define _POSIX_C_SOURCE 200809L

#include "accounts/csg_account_dispatch.h"

#include <assert.h>
#include <stdio.h>
#include <string.h>

static const char *lookup_test_token(const csg_account_t *acct, void *ud) {
    (void)ud;
    if (!acct) {
        return NULL;
    }
    if (strcmp(acct->id, "google-primary") == 0) {
        return "ya29.PRIMARY_GOOGLE_IDE_TOKEN";
    }
    if (strcmp(acct->id, "google-rot-1") == 0) {
        return "ya29.ROTATION_SLOT_1_TOKEN";
    }
    if (strcmp(acct->id, "google-rot-2") == 0) {
        return "ya29.ROTATION_SLOT_2_TOKEN";
    }
    return NULL;
}

int main(void) {
    csg_account_store_t store;
    csg_accounts_init(&store);

    assert(csg_accounts_add(&store, "google-primary", "primary@eli.gift", "Primary User",
                            "primary", "google", CSG_ROLE_PRIMARY, NULL));
    assert(csg_accounts_add(&store, "google-rot-1", "rot1@eli.gift", "Rotation 1",
                            "rot-1", "google", CSG_ROLE_ROTATION, NULL));
    assert(csg_accounts_add(&store, "google-rot-2", "rot2@eli.gift", "Rotation 2",
                            "rot-2", "google", CSG_ROLE_ROTATION, NULL));

    int64_t now = 1798174000;
    for (size_t i = 0; i < store.count; i++) {
        csg_account_seed_default_models(&store.accounts[i], now + 3600);
    }

    csg_request_ctx_t base;
    memset(&base, 0, sizeof(base));
    base.auth_mode = CSG_AUTH_OAUTH;
    base.is_stream = true;
    base.model_id = "gemini-neon-medium";
    base.conversation_id = "6db09951-684e-4f62-b56d-6aec48b49a37";
    base.os_name = "linux";
    base.arch_name = "x64";

    /* 1. IDE behavior request always binds CSG_ROLE_PRIMARY. */
    csg_dispatch_result_t ide_res;
    assert(csg_dispatch_build_ide_request(
        &store, CSG_PROVIDER_ANTIGRAVITY, &base, lookup_test_token, NULL, &ide_res));
    assert(ide_res.ok);
    assert(!ide_res.selection.used_rotation);
    assert(strcmp(ide_res.selection.account->id, "google-primary") == 0);
    const char *auth = csg_header_list_find_exact(&ide_res.request.headers, "Authorization");
    assert(auth != NULL && strcmp(auth, "Bearer ya29.PRIMARY_GOOGLE_IDE_TOKEN") == 0);

    /* 2. Healthy primary handles inference first. */
    csg_dispatch_result_t inf_res;
    assert(csg_dispatch_build_inference_request(
        &store, CSG_PROVIDER_ANTIGRAVITY, &base, now, lookup_test_token, NULL, &inf_res));
    assert(inf_res.ok && !inf_res.selection.used_rotation);
    auth = csg_header_list_find_exact(&inf_res.request.headers, "Authorization");
    assert(auth != NULL && strcmp(auth, "Bearer ya29.PRIMARY_GOOGLE_IDE_TOKEN") == 0);

    /* 3. Primary hits 429 cooldown: inference rotates across rotation pool ONLY. */
    assert(csg_accounts_record_result(&store, "google-primary", "gemini-neon-medium", 429, now, 180));

    assert(csg_dispatch_build_inference_request(
        &store, CSG_PROVIDER_ANTIGRAVITY, &base, now + 5, lookup_test_token, NULL, &inf_res));
    assert(inf_res.ok && inf_res.selection.used_rotation);
    assert(strcmp(inf_res.selection.account->id, "google-rot-1") == 0);
    auth = csg_header_list_find_exact(&inf_res.request.headers, "Authorization");
    assert(auth != NULL && strcmp(auth, "Bearer ya29.ROTATION_SLOT_1_TOKEN") == 0);

    assert(csg_dispatch_build_inference_request(
        &store, CSG_PROVIDER_ANTIGRAVITY, &base, now + 6, lookup_test_token, NULL, &inf_res));
    assert(inf_res.ok && inf_res.selection.used_rotation);
    assert(strcmp(inf_res.selection.account->id, "google-rot-2") == 0);
    auth = csg_header_list_find_exact(&inf_res.request.headers, "Authorization");
    assert(auth != NULL && strcmp(auth, "Bearer ya29.ROTATION_SLOT_2_TOKEN") == 0);

    /* 4. Throughout rotation, IDE identity remains strictly bound to CSG_ROLE_PRIMARY. */
    assert(csg_dispatch_build_ide_request(
        &store, CSG_PROVIDER_ANTIGRAVITY, &base, lookup_test_token, NULL, &ide_res));
    assert(ide_res.ok && !ide_res.selection.used_rotation);
    assert(strcmp(ide_res.selection.account->id, "google-primary") == 0);
    assert(store.accounts[0].role == CSG_ROLE_PRIMARY);
    assert(store.accounts[1].role == CSG_ROLE_ROTATION);
    assert(store.accounts[2].role == CSG_ROLE_ROTATION);
    auth = csg_header_list_find_exact(&ide_res.request.headers, "Authorization");
    assert(auth != NULL && strcmp(auth, "Bearer ya29.PRIMARY_GOOGLE_IDE_TOKEN") == 0);

    printf("[PASS] test_primary_dispatch: IDE strictly bound to CSG_ROLE_PRIMARY; "
           "inference rotates google-rot-1 -> google-rot-2 on 429 without mutating primary\n");
    return 0;
}
