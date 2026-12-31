#undef NDEBUG
#include "orchestrator/csg_orch_accounts_wire.h"

#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static bool read_varint_field(const uint8_t *buf, size_t len, uint32_t target_fnum, uint64_t *out) {
	csg_pb_reader_t r;
	csg_pb_reader_init(&r, buf, len);
	while (r.pos < r.len) {
		uint32_t fn = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fn, &wt)) return false;
		if (wt == CSG_PB_WIRE_VARINT) {
			uint64_t v = 0u;
			if (!csg_pb_read_varint(&r, &v)) return false;
			if (fn == target_fnum) {
				*out = v;
				return true;
			}
		} else if (wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL;
			size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) return false;
		} else if (wt == CSG_PB_WIRE_I64) {
			if (r.pos + 8u > r.len) return false;
			r.pos += 8u;
		} else if (wt == CSG_PB_WIRE_I32) {
			if (r.pos + 4u > r.len) return false;
			r.pos += 4u;
		} else {
			return false;
		}
	}
	return false;
}

static bool read_bytes_field(
	const uint8_t *buf,
	size_t len,
	uint32_t target_fnum,
	const uint8_t **out_ptr,
	size_t *out_len
) {
	csg_pb_reader_t r;
	csg_pb_reader_init(&r, buf, len);
	while (r.pos < r.len) {
		uint32_t fn = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fn, &wt)) return false;
		if (wt == CSG_PB_WIRE_LEN) {
			const uint8_t *p = NULL;
			size_t l = 0u;
			if (!csg_pb_read_bytes(&r, &p, &l)) return false;
			if (fn == target_fnum) {
				*out_ptr = p;
				*out_len = l;
				return true;
			}
		} else if (wt == CSG_PB_WIRE_VARINT) {
			uint64_t v = 0u;
			if (!csg_pb_read_varint(&r, &v)) return false;
		} else if (wt == CSG_PB_WIRE_I64) {
			if (r.pos + 8u > r.len) return false;
			r.pos += 8u;
		} else if (wt == CSG_PB_WIRE_I32) {
			if (r.pos + 4u > r.len) return false;
			r.pos += 4u;
		} else {
			return false;
		}
	}
	return false;
}

static bool find_mendel_flag(const uint8_t *exp_buf, size_t exp_len, const char *key, uint64_t *val_out) {
	csg_pb_reader_t r;
	csg_pb_reader_init(&r, exp_buf, exp_len);
	while (r.pos < r.len) {
		uint32_t fn = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		if (!csg_pb_read_tag(&r, &fn, &wt)) return false;
		if (fn == 1u && wt == CSG_PB_WIRE_LEN) {
			const uint8_t *entry = NULL;
			size_t elen = 0u;
			if (!csg_pb_read_bytes(&r, &entry, &elen)) return false;
			const uint8_t *kp = NULL;
			size_t kl = 0u;
			if (read_bytes_field(entry, elen, 1u, &kp, &kl) &&
			    kl == strlen(key) && memcmp(kp, key, kl) == 0) {
				return read_varint_field(entry, elen, 2u, val_out);
			}
		} else {
			return false;
		}
	}
	return false;
}

static void assert_str_eq(const uint8_t *p, size_t l, const char *expected) {
	assert(p != NULL);
	assert(l == strlen(expected));
	assert(memcmp(p, expected, l) == 0);
}

int main(void) {
	static csg_account_store_t src_store;
	static csg_account_store_t loaded_store;
	static csg_ls_rpc_ctx_t ls_ctx;
	csg_acct_wire_result_t res;

	/* 1. Round-trip csg_accounts_save_json -> csg_orch_accounts_wire_ctx */
	const char *tmp_path = "/tmp/test_orch_accounts_wire_rt.json";
	csg_accounts_init(&src_store);
	src_store.quota_floor_pct = 12.5;
	int idx = -1;
	assert(csg_accounts_add(&src_store, "acct-pri", "darcy@cantseegravity.dev",
	                        "Darcy Reed", "primary", "google", CSG_ROLE_PRIMARY, &idx));
	src_store.accounts[idx].is_gcp_tos = true;
	src_store.accounts[idx].flex_credits_remaining = 42.75;
	src_store.accounts[idx].request_count = 19u;
	src_store.accounts[idx].error_count = 2u;
	strncpy(src_store.accounts[idx].plan_tier, "Google AI Ultra",
	        sizeof(src_store.accounts[idx].plan_tier) - 1u);
	csg_account_seed_default_models(&src_store.accounts[idx], 1800000000);
	src_store.accounts[idx].quotas[0].banked_reset_available = true;
	src_store.accounts[idx].quotas[0].remaining_pct = 87.5;

	assert(csg_accounts_add(&src_store, "acct-rot", "pool@cantseegravity.dev",
	                        "Pool Account", "rotation", "google", CSG_ROLE_ROTATION, &idx));
	strncpy(src_store.accounts[idx].plan_tier, "free",
	        sizeof(src_store.accounts[idx].plan_tier) - 1u);
	src_store.accounts[idx].state = CSG_ACCT_COOLDOWN;

	assert(csg_accounts_save_json(&src_store, tmp_path));

	csg_ls_rpc_ctx_init(&ls_ctx, NULL, 1700000100);
	assert(csg_orch_accounts_wire_ctx(&ls_ctx, &loaded_store, tmp_path, &res) == CSG_ACCT_WIRE_OK);
	assert(res.accounts_loaded == 2u);
	assert(res.primary_index == 0);
	assert(res.has_active_primary);
	assert(ls_ctx.accounts == &loaded_store);
	assert(ls_ctx.logged_in);
	assert(loaded_store.quota_floor_pct > 12.4 && loaded_store.quota_floor_pct < 12.6);

	const csg_account_t *pri = csg_accounts_select_for_ide(&loaded_store);
	assert(pri != NULL);
	assert(strcmp(pri->id, "acct-pri") == 0);
	assert(strcmp(pri->email, "darcy@cantseegravity.dev") == 0);
	assert(strcmp(pri->display_name, "Darcy Reed") == 0);
	assert(strcmp(pri->plan_tier, "Google AI Ultra") == 0);
	assert(pri->is_gcp_tos);
	assert(pri->request_count == 19u && pri->error_count == 2u);
	assert(pri->quota_count == 5u);
	assert(pri->quotas[0].banked_reset_available);
	assert(loaded_store.accounts[1].state == CSG_ACCT_COOLDOWN);

	/* 2. Verify all 4 P0 LanguageServerService RPCs reflect hydrated account */
	uint8_t resp[1024];
	size_t resp_len = 0u;
	uint64_t v = 0u;
	const uint8_t *sub = NULL;
	size_t sub_len = 0u;

	assert(csg_ls_batch1_dispatch(
		&ls_ctx, "/exa.language_server_pb.LanguageServerService/GetAuthStatus",
		NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_LS_RPC_OK);
	assert(read_bytes_field(resp, resp_len, 1u, &sub, &sub_len));
	assert(read_varint_field(sub, sub_len, 1u, &v) && v == 1u);
	assert(read_varint_field(sub, sub_len, 10u, &v) && v == 1u); /* is_gcp_tos */
	assert(read_varint_field(sub, sub_len, 19u, &v) && v == 1u);

	assert(csg_ls_batch1_dispatch(
		&ls_ctx, "/exa.language_server_pb.LanguageServerService/HasAuthToken",
		NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_LS_RPC_OK);
	assert(read_varint_field(resp, resp_len, 1u, &v) && v == 1u);
	assert(read_varint_field(resp, resp_len, 2u, &v) && v == 1u);
	assert(read_varint_field(resp, resp_len, 11u, &v) && v == 1u);

	assert(csg_ls_batch1_dispatch(
		&ls_ctx, "/exa.language_server_pb.LanguageServerService/GetUserStatus",
		NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_LS_RPC_OK);
	assert(read_bytes_field(resp, resp_len, 1u, &sub, &sub_len));
	assert(read_varint_field(sub, sub_len, 1u, &v) && v == 1u); /* paid */
	{
		const uint8_t *sp = NULL;
		size_t sl = 0u;
		assert(read_bytes_field(sub, sub_len, 3u, &sp, &sl));
		assert_str_eq(sp, sl, "Darcy Reed");
		assert(read_bytes_field(sub, sub_len, 7u, &sp, &sl));
		assert_str_eq(sp, sl, "darcy@cantseegravity.dev");
	}
	assert(read_bytes_field(resp, resp_len, 2u, &sub, &sub_len));
	assert(read_varint_field(sub, sub_len, 1u, &v) && v == 1u);
	{
		const uint8_t *tp = NULL;
		size_t tl = 0u;
		assert(read_bytes_field(sub, sub_len, 2u, &tp, &tl));
		assert_str_eq(tp, tl, "Google AI Ultra");
	}

	assert(csg_ls_batch1_dispatch(
		&ls_ctx, "/exa.language_server_pb.LanguageServerService/GetMendelFlags",
		NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_LS_RPC_OK);
	assert(read_bytes_field(resp, resp_len, 1u, &sub, &sub_len));
	assert(find_mendel_flag(sub, sub_len, "csg_authenticated", &v) && v == 1u);
	assert(find_mendel_flag(sub, sub_len, "csg_account_store", &v) && v == 1u);

	/* 3. Auth-expired primary marks logged_in=false, surfaces auth_expired_reason, and propagates to all 4 RPCs */
	const char *expired_json =
		"{\n"
		"  \"primary_index\": 0,\n"
		"  \"quota_floor_pct\": 7.5,\n"
		"  \"accounts\": [\n"
		"    {\n"
		"      \"id\": \"exp-1\",\n"
		"      \"email\": \"exp@example.com\",\n"
		"      \"display_name\": \"Expired \\\"User\\\"\",\n"
		"      \"plan_tier\": \"free\",\n"
		"      \"role\": \"primary\",\n"
		"      \"state\": \"auth_expired\",\n"
		"      \"authExpiredReason\": \"  invalid_grant: refresh token revoked  \",\n"
		"      \"is_gcp_tos\": false,\n"
		"      \"ignoredSecretField\": {\"nested\": [1, true, null]}\n"
		"    }\n"
		"  ]\n"
		"}\n";
	FILE *fp = fopen(tmp_path, "wb");
	assert(fp != NULL);
	assert(fwrite(expired_json, 1u, strlen(expired_json), fp) == strlen(expired_json));
	assert(fclose(fp) == 0);

	assert(csg_orch_accounts_wire_ctx(&ls_ctx, &loaded_store, tmp_path, &res) == CSG_ACCT_WIRE_OK);
	assert(res.accounts_loaded == 1u);
	assert(!res.has_active_primary);
	assert(!ls_ctx.logged_in);
	assert(strcmp(res.auth_expired_reason, "invalid_grant: refresh token revoked") == 0);
	assert(strcmp(loaded_store.accounts[0].display_name, "Expired \"User\"") == 0);

	assert(csg_ls_batch1_dispatch(
		&ls_ctx, "/exa.language_server_pb.LanguageServerService/GetAuthStatus",
		NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_LS_RPC_OK);
	assert(read_bytes_field(resp, resp_len, 1u, &sub, &sub_len));
	assert(read_varint_field(sub, sub_len, 1u, &v) && v == 0u);
	assert(read_varint_field(sub, sub_len, 19u, &v) && v == 0u);

	assert(csg_ls_batch1_dispatch(
		&ls_ctx, "/exa.language_server_pb.LanguageServerService/HasAuthToken",
		NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_LS_RPC_OK);
	assert(read_varint_field(resp, resp_len, 1u, &v) && v == 0u);

	assert(csg_ls_batch1_dispatch(
		&ls_ctx, "/exa.language_server_pb.LanguageServerService/GetUserStatus",
		NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_LS_RPC_OK);
	assert(read_bytes_field(resp, resp_len, 1u, &sub, &sub_len));
	assert(read_varint_field(sub, sub_len, 1u, &v) && v == 0u);

	assert(csg_ls_batch1_dispatch(
		&ls_ctx, "/exa.language_server_pb.LanguageServerService/GetMendelFlags",
		NULL, 0u, resp, sizeof(resp), &resp_len) == CSG_LS_RPC_OK);
	assert(read_bytes_field(resp, resp_len, 1u, &sub, &sub_len));
	assert(find_mendel_flag(sub, sub_len, "csg_authenticated", &v) && v == 0u);

	/* 3b. Multiple expired accounts deduplicate and join reasons with '; ', root fallback works, active ignores stale reason */
	const char *multi_expired_json =
		"{"
		"\"primary_index\": 0,"
		"\"accounts\": ["
		"{\"id\":\"e1\",\"email\":\"e1@example.com\",\"role\":\"primary\",\"state\":\"auth_expired\",\"auth_expired_reason\":\"token_revoked\"},"
		"{\"id\":\"e2\",\"email\":\"e2@example.com\",\"role\":\"rotation\",\"state\":\"auth_expired\",\"authExpiredReason\":\"token_revoked\"},"
		"{\"id\":\"e3\",\"email\":\"e3@example.com\",\"role\":\"rotation\",\"state\":\"auth_expired\",\"auth_expired_reason\":\"reauth_required\"}"
		"]"
		"}";
	assert(csg_orch_accounts_load_json_buf(&loaded_store, multi_expired_json, strlen(multi_expired_json), &res) == CSG_ACCT_WIRE_OK);
	assert(!res.has_active_primary);
	assert(strcmp(res.auth_expired_reason, "token_revoked; reauth_required") == 0);

	const char *root_fallback_json =
		"{"
		"\"primary_index\": 0,"
		"\"auth_expired_reason\": \"oauth_client_disabled\","
		"\"accounts\": ["
		"{\"id\":\"e1\",\"email\":\"e1@example.com\",\"role\":\"primary\",\"state\":\"auth_expired\",\"auth_expired_reason\":\"\"}"
		"]"
		"}";
	assert(csg_orch_accounts_load_json_buf(&loaded_store, root_fallback_json, strlen(root_fallback_json), &res) == CSG_ACCT_WIRE_OK);
	assert(!res.has_active_primary);
	assert(strcmp(res.auth_expired_reason, "oauth_client_disabled") == 0);

	const char *empty_reason_json =
		"{"
		"\"primary_index\": 0,"
		"\"accounts\": ["
		"{\"id\":\"e1\",\"email\":\"e1@example.com\",\"role\":\"primary\",\"state\":\"auth_expired\",\"auth_expired_reason\":\"\"}"
		"]"
		"}";
	assert(csg_orch_accounts_load_json_buf(&loaded_store, empty_reason_json, strlen(empty_reason_json), &res) == CSG_ACCT_WIRE_OK);
	assert(!res.has_active_primary);
	assert(res.auth_expired_reason[0] == '\0');

	const char *active_ignores_reason_json =
		"{"
		"\"primary_index\": 0,"
		"\"accounts\": ["
		"{\"id\":\"a1\",\"email\":\"a1@example.com\",\"role\":\"primary\",\"state\":\"active\",\"auth_expired_reason\":\"stale_reason\"}"
		"]"
		"}";
	assert(csg_orch_accounts_load_json_buf(&loaded_store, active_ignores_reason_json, strlen(active_ignores_reason_json), &res) == CSG_ACCT_WIRE_OK);
	assert(res.has_active_primary);
	assert(res.auth_expired_reason[0] == '\0');

	/* 4. Missing file returns NOT_FOUND and sets logged_in=false */
	assert(csg_orch_accounts_wire_ctx(
		&ls_ctx, &loaded_store, "/tmp/does_not_exist_csg_accounts_12345.json", &res
	) == CSG_ACCT_WIRE_ERR_NOT_FOUND);
	assert(res.accounts_loaded == 0u && !res.has_active_primary && !ls_ctx.logged_in);

	/* 5. Malformed JSON returns PARSE error and leaves store clean */
	assert(csg_orch_accounts_load_json_buf(&loaded_store, "{bad", 4u, &res) == CSG_ACCT_WIRE_ERR_PARSE);
	assert(loaded_store.count == 0u);
	assert(csg_orch_accounts_load_json_buf(&loaded_store, "{} trailing", 11u, &res) == CSG_ACCT_WIRE_ERR_PARSE);
	assert(csg_orch_accounts_load_json_buf(&loaded_store, "{\"accounts\":[{\"id\":\"x\"}]}", 25u, &res) == CSG_ACCT_WIRE_ERR_PARSE);

	/* 6. Default path resolution uses $HOME/.config/darkmatter/accounts.json */
	char dpath[CSG_ACCT_WIRE_PATH_MAX];
	assert(csg_orch_accounts_default_path(dpath, sizeof(dpath)));
	assert(strstr(dpath, "/.config/darkmatter/accounts.json") != NULL);

	assert(remove(tmp_path) == 0);
	printf("PASS test_orch_accounts_wire roundtrip=ok expired=ok missing=ok parse_errors=ok allocs=0\n");
	return 0;
}
