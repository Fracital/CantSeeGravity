#ifndef CSG_ACCOUNTS_H
#define CSG_ACCOUNTS_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * CantSeeGravity C11 Accounts Model.
 *
 * Primary-account invariant:
 *   - Exactly one signed-in Google account is marked CSG_ROLE_PRIMARY.
 *   - IDE behaviors (remote sessions, harness identity, request attribution,
 *     default model access, settings sync) always bind to the primary account.
 *   - Every other account is marked CSG_ROLE_ROTATION and is used only for
 *     inference quota rotation when the primary account is cooled down or
 *     below its configured quota floor.
 */

#define CSG_MAX_ACCOUNTS         64
#define CSG_MAX_MODEL_QUOTAS     24
#define CSG_ACCT_ID_LEN          64
#define CSG_ACCT_EMAIL_LEN       128
#define CSG_ACCT_NAME_LEN        96
#define CSG_ACCT_LABEL_LEN       64
#define CSG_ACCT_PROVIDER_LEN    32
#define CSG_ACCT_TIER_LEN        48
#define CSG_ACCT_FP_LEN          32
#define CSG_MODEL_ID_LEN         96
#define CSG_MODEL_NAME_LEN       96

typedef enum csg_account_role {
    CSG_ROLE_ROTATION = 0,
    CSG_ROLE_PRIMARY = 1,
} csg_account_role_t;

typedef enum csg_account_state {
    CSG_ACCT_ACTIVE = 0,
    CSG_ACCT_COOLDOWN = 1,
    CSG_ACCT_QUOTA_EXHAUSTED = 2,
    CSG_ACCT_AUTH_EXPIRED = 3,
    CSG_ACCT_DISABLED = 4,
} csg_account_state_t;

typedef struct csg_model_quota {
    char model_id[CSG_MODEL_ID_LEN];
    char display_name[CSG_MODEL_NAME_LEN];
    char tier_label[32];
    double remaining_pct; /* 0.0 to 100.0 */
    uint32_t used_requests;
    uint32_t limit_requests;
    int64_t reset_epoch_sec;
    bool banked_reset_available;
    bool is_new;
    bool is_orchestrator;
} csg_model_quota_t;

typedef struct csg_account {
    char id[CSG_ACCT_ID_LEN];
    char email[CSG_ACCT_EMAIL_LEN];
    char display_name[CSG_ACCT_NAME_LEN];
    char label[CSG_ACCT_LABEL_LEN];
    char provider[CSG_ACCT_PROVIDER_LEN];
    char plan_tier[CSG_ACCT_TIER_LEN];
    char token_fingerprint[CSG_ACCT_FP_LEN]; /* redacted hash prefix only */
    csg_account_role_t role;
    csg_account_state_t state;
    bool is_gcp_tos;
    double flex_credits_remaining;
    int64_t cooldown_until_sec;
    int64_t last_used_sec;
    uint64_t request_count;
    uint64_t error_count;
    size_t quota_count;
    csg_model_quota_t quotas[CSG_MAX_MODEL_QUOTAS];
} csg_account_t;

typedef struct csg_account_store {
    csg_account_t accounts[CSG_MAX_ACCOUNTS];
    size_t count;
    int primary_index; /* -1 if no primary account is set */
    double quota_floor_pct; /* default 5.0; below this triggers rotation */
    uint64_t rotation_cursor;
} csg_account_store_t;

typedef struct csg_selection_result {
    const csg_account_t *account;
    int index;
    bool used_rotation;
    char reason[96];
} csg_selection_result_t;

void csg_accounts_init(csg_account_store_t *store);

/*
 * Add an account to the store.
 * If role == CSG_ROLE_PRIMARY, any existing primary is demoted to CSG_ROLE_ROTATION.
 * Returns true on success and optionally writes the assigned index to out_index.
 */
bool csg_accounts_add(
    csg_account_store_t *store,
    const char *id,
    const char *email,
    const char *display_name,
    const char *label,
    const char *provider,
    csg_account_role_t role,
    int *out_index
);

/*
 * Mark the account matching account_id as the single CSG_ROLE_PRIMARY account.
 * Every other account is demoted to CSG_ROLE_ROTATION.
 */
bool csg_accounts_set_primary(csg_account_store_t *store, const char *account_id);

/* Find mutable or const account by id or email. */
csg_account_t *csg_accounts_find(csg_account_store_t *store, const char *id_or_email);
const csg_account_t *csg_accounts_find_const(const csg_account_store_t *store, const char *id_or_email);

/*
 * Return the primary Google account for IDE behaviors (remote sessions,
 * harness identity, request attribution, settings sync). Never returns a
 * rotation-only account.
 */
const csg_account_t *csg_accounts_select_for_ide(const csg_account_store_t *store);

/*
 * Select an account for an inference request on model_id at now_sec.
 * Prefers the primary account when active and above quota_floor_pct; otherwise
 * rotates across eligible CSG_ROLE_ROTATION accounts by highest remaining quota
 * and least-recently-used tie breaking.
 */
csg_selection_result_t csg_accounts_select_for_inference(
    csg_account_store_t *store,
    const char *model_id,
    int64_t now_sec
);

/* Seed the default Antigravity model catalog quotas onto an account. */
void csg_account_seed_default_models(csg_account_t *acct, int64_t reset_epoch_sec);

/* Upsert a model quota bucket on an account. */
bool csg_account_upsert_quota(csg_account_t *acct, const csg_model_quota_t *quota);

/* Look up a model quota bucket on an account. */
csg_model_quota_t *csg_account_find_quota(csg_account_t *acct, const char *model_id);
const csg_model_quota_t *csg_account_find_quota_const(const csg_account_t *acct, const char *model_id);

/*
 * Record an API response outcome for an account and model.
 * Handles 200 OK (increments usage), 429 (cooldown + rotation), 401 (auth expired).
 */
bool csg_accounts_record_result(
    csg_account_store_t *store,
    const char *account_id,
    const char *model_id,
    int http_status,
    int64_t now_sec,
    int64_t retry_after_sec
);

/* Claim a banked quota reset (ClaimBankedQuotaReset semantics). */
bool csg_accounts_claim_banked_reset(
    csg_account_store_t *store,
    const char *account_id,
    const char *model_id,
    int64_t now_sec
);

/* Persist account metadata (never raw OAuth secrets) to disk with 0600 mode. */
bool csg_accounts_save_json(const csg_account_store_t *store, const char *path);

const char *csg_account_role_name(csg_account_role_t role);
const char *csg_account_state_name(csg_account_state_t state);

#endif /* CSG_ACCOUNTS_H */
