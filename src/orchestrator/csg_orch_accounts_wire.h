#ifndef CSG_ORCH_ACCOUNTS_WIRE_H
#define CSG_ORCH_ACCOUNTS_WIRE_H

/*
 * Pure ISO C11 account loader that hydrates csg_account_store_t from
 * $HOME/.config/darkmatter/accounts.json (or an explicit path) and wires it
 * into csg_ls_rpc_ctx_t so GetAuthStatus, HasAuthToken, GetUserStatus, and
 * GetMendelFlags reflect real configured accounts.
 *
 * Zero heap allocations, zero external dependencies.
 * Never loads or stores raw OAuth tokens/secrets.
 */

#include "accounts/csg_accounts.h"
#include "orchestrator/csg_orch_ls_batch1.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_ACCT_WIRE_MAX_JSON_BYTES (256u * 1024u)
#define CSG_ACCT_WIRE_PATH_MAX       512u
#define CSG_ACCT_WIRE_ERR_MAX        128u
#define CSG_ACCT_WIRE_REASON_MAX     128u

typedef enum csg_acct_wire_status {
	CSG_ACCT_WIRE_OK            = 0,
	CSG_ACCT_WIRE_ERR_ARG       = 1,
	CSG_ACCT_WIRE_ERR_NOT_FOUND = 2,
	CSG_ACCT_WIRE_ERR_IO        = 3,
	CSG_ACCT_WIRE_ERR_TOO_LARGE = 4,
	CSG_ACCT_WIRE_ERR_PARSE     = 5
} csg_acct_wire_status_t;

typedef struct csg_acct_wire_result {
	csg_acct_wire_status_t status;
	size_t                 accounts_loaded;
	int                    primary_index;
	bool                   has_active_primary;
	char                   resolved_path[CSG_ACCT_WIRE_PATH_MAX];
	char                   error[CSG_ACCT_WIRE_ERR_MAX];
	char                   auth_expired_reason[CSG_ACCT_WIRE_REASON_MAX];
} csg_acct_wire_result_t;

/* Resolve $HOME/.config/darkmatter/accounts.json into out. */
bool csg_orch_accounts_default_path(char *out, size_t out_cap);

/*
 * Parse an accounts.json document from memory into store.
 * Always calls csg_accounts_init(store) first. If parsing fails, store is
 * left freshly initialized with zero accounts.
 */
csg_acct_wire_status_t csg_orch_accounts_load_json_buf(
	csg_account_store_t *store,
	const char *json,
	size_t len,
	csg_acct_wire_result_t *res_out
);

/*
 * Load accounts.json from path_or_null (or $HOME/.config/darkmatter/accounts.json
 * when path_or_null is NULL or empty) into store.
 */
csg_acct_wire_status_t csg_orch_accounts_load_file(
	csg_account_store_t *store,
	const char *path_or_null,
	csg_acct_wire_result_t *res_out
);

/*
 * Load accounts into store and bind them to ls_ctx.
 * Sets ls_ctx->accounts = store and ls_ctx->logged_in based on whether the
 * loaded store contains an active CSG_ROLE_PRIMARY account.
 */
csg_acct_wire_status_t csg_orch_accounts_wire_ctx(
	csg_ls_rpc_ctx_t *ls_ctx,
	csg_account_store_t *store,
	const char *path_or_null,
	csg_acct_wire_result_t *res_out
);

const char *csg_acct_wire_status_name(csg_acct_wire_status_t st);

#ifdef __cplusplus
}
#endif

#endif /* CSG_ORCH_ACCOUNTS_WIRE_H */
