#include "uikit/accounts/csg_uikit_accounts_rpc.h"

#include <string.h>

static const csg_seat_mgmt_rpc_t k_seat_mgmt_rpcs[CSG_SEAT_MGMT_RPC_COUNT] = {
	{ "profile-accounts-0006", "/exa.seat_management_pb.SeatManagementService/AddUserRole", "AddUserRole" },
	{ "profile-accounts-0007", "/exa.seat_management_pb.SeatManagementService/BulkEditUserApprovals", "BulkEditUserApprovals" },
	{ "profile-accounts-0008", "/exa.seat_management_pb.SeatManagementService/BulkEditUserApprovalsInternal", "BulkEditUserApprovalsInternal" },
	{ "profile-accounts-0009", "/exa.seat_management_pb.SeatManagementService/BulkUpdateUserRoles", "BulkUpdateUserRoles" },
	{ "profile-accounts-0010", "/exa.seat_management_pb.SeatManagementService/ConnectGithubAccount", "ConnectGithubAccount" },
	{ "profile-accounts-0011", "/exa.seat_management_pb.SeatManagementService/ConnectNetlifyAccount", "ConnectNetlifyAccount" },
	{ "profile-accounts-0012", "/exa.seat_management_pb.SeatManagementService/CreateRole", "CreateRole" },
	{ "profile-accounts-0013", "/exa.seat_management_pb.SeatManagementService/CreateTeamApiSecret", "CreateTeamApiSecret" },
	{ "profile-accounts-0014", "/exa.seat_management_pb.SeatManagementService/DeleteApiKey", "DeleteApiKey" },
	{ "profile-accounts-0015", "/exa.seat_management_pb.SeatManagementService/DeleteProfilePicture", "DeleteProfilePicture" },
	{ "profile-accounts-0016", "/exa.seat_management_pb.SeatManagementService/DeleteRole", "DeleteRole" },
	{ "profile-accounts-0017", "/exa.seat_management_pb.SeatManagementService/DeleteTeam", "DeleteTeam" },
	{ "profile-accounts-0018", "/exa.seat_management_pb.SeatManagementService/DeleteTeamApiSecret", "DeleteTeamApiSecret" },
	{ "profile-accounts-0019", "/exa.seat_management_pb.SeatManagementService/DeleteTeamDomain", "DeleteTeamDomain" },
	{ "profile-accounts-0020", "/exa.seat_management_pb.SeatManagementService/DeleteUser", "DeleteUser" },
	{ "profile-accounts-0021", "/exa.seat_management_pb.SeatManagementService/DeleteUserApiProviderKey", "DeleteUserApiProviderKey" },
	{ "profile-accounts-0022", "/exa.seat_management_pb.SeatManagementService/DisconnectGithubAccount", "DisconnectGithubAccount" },
	{ "profile-accounts-0023", "/exa.seat_management_pb.SeatManagementService/DisconnectNetlifyAccount", "DisconnectNetlifyAccount" },
	{ "profile-accounts-0024", "/exa.seat_management_pb.SeatManagementService/GetAllTeamApiSecrets", "GetAllTeamApiSecrets" },
	{ "profile-accounts-0025", "/exa.seat_management_pb.SeatManagementService/GetApiKeySummary", "GetApiKeySummary" },
	{ "profile-accounts-0026", "/exa.seat_management_pb.SeatManagementService/GetCascadeAnalytics", "GetCascadeAnalytics" },
	{ "profile-accounts-0027", "/exa.seat_management_pb.SeatManagementService/GetCurrentUser", "GetCurrentUser" },
	{ "profile-accounts-0028", "/exa.seat_management_pb.SeatManagementService/GetGitHubAccessToken", "GetGitHubAccessToken" },
	{ "profile-accounts-0029", "/exa.seat_management_pb.SeatManagementService/GetNetlifyAccountStatus", "GetNetlifyAccountStatus" },
	{ "profile-accounts-0030", "/exa.seat_management_pb.SeatManagementService/GetOneTimeAuthToken", "GetOneTimeAuthToken" },
	{ "profile-accounts-0031", "/exa.seat_management_pb.SeatManagementService/GetPlanStatus", "GetPlanStatus" },
	{ "profile-accounts-0032", "/exa.seat_management_pb.SeatManagementService/GetPreapprovalForUser", "GetPreapprovalForUser" },
	{ "profile-accounts-0033", "/exa.seat_management_pb.SeatManagementService/GetPreapprovalMetadata", "GetPreapprovalMetadata" },
	{ "profile-accounts-0034", "/exa.seat_management_pb.SeatManagementService/GetPreapprovals", "GetPreapprovals" },
	{ "profile-accounts-0035", "/exa.seat_management_pb.SeatManagementService/GetProfileData", "GetProfileData" },
	{ "profile-accounts-0036", "/exa.seat_management_pb.SeatManagementService/GetPublicProfile", "GetPublicProfile" },
	{ "profile-accounts-0037", "/exa.seat_management_pb.SeatManagementService/GetRoles", "GetRoles" },
	{ "profile-accounts-0038", "/exa.seat_management_pb.SeatManagementService/GetRolesForUser", "GetRolesForUser" },
	{ "profile-accounts-0039", "/exa.seat_management_pb.SeatManagementService/GetSSOProvider", "GetSSOProvider" },
	{ "profile-accounts-0040", "/exa.seat_management_pb.SeatManagementService/GetSetUserApiProviderKeys", "GetSetUserApiProviderKeys" },
	{ "profile-accounts-0041", "/exa.seat_management_pb.SeatManagementService/GetTeamConfigRecord", "GetTeamConfigRecord" },
	{ "profile-accounts-0042", "/exa.seat_management_pb.SeatManagementService/GetTeamCreditEntries", "GetTeamCreditEntries" },
	{ "profile-accounts-0043", "/exa.seat_management_pb.SeatManagementService/GetTeamInfo", "GetTeamInfo" },
	{ "profile-accounts-0044", "/exa.seat_management_pb.SeatManagementService/GetTeamMetadata", "GetTeamMetadata" },
	{ "profile-accounts-0045", "/exa.seat_management_pb.SeatManagementService/GetTeamSettings", "GetTeamSettings" },
	{ "profile-accounts-0046", "/exa.seat_management_pb.SeatManagementService/GetTeamsFeatures", "GetTeamsFeatures" },
	{ "profile-accounts-0047", "/exa.seat_management_pb.SeatManagementService/GetTeamsFeaturesInternal", "GetTeamsFeaturesInternal" },
	{ "profile-accounts-0048", "/exa.seat_management_pb.SeatManagementService/GetUserNotifications", "GetUserNotifications" },
	{ "profile-accounts-0049", "/exa.seat_management_pb.SeatManagementService/GetUserStatus", "GetUserStatus" },
	{ "profile-accounts-0050", "/exa.seat_management_pb.SeatManagementService/GetUserSubscription", "GetUserSubscription" },
	{ "profile-accounts-0051", "/exa.seat_management_pb.SeatManagementService/GetUsers", "GetUsers" },
	{ "profile-accounts-0052", "/exa.seat_management_pb.SeatManagementService/GrantPreapproval", "GrantPreapproval" },
	{ "profile-accounts-0053", "/exa.seat_management_pb.SeatManagementService/IsUsernameAvailable", "IsUsernameAvailable" },
	{ "profile-accounts-0054", "/exa.seat_management_pb.SeatManagementService/IsValidReferralCode", "IsValidReferralCode" },
	{ "profile-accounts-0055", "/exa.seat_management_pb.SeatManagementService/ListTeamDomains", "ListTeamDomains" },
	{ "profile-accounts-0056", "/exa.seat_management_pb.SeatManagementService/LogOutUser", "LogOutUser" },
	{ "profile-accounts-0057", "/exa.seat_management_pb.SeatManagementService/MigrateApiKey", "MigrateApiKey" },
	{ "profile-accounts-0058", "/exa.seat_management_pb.SeatManagementService/RefreshTeamInviteId", "RefreshTeamInviteId" },
	{ "profile-accounts-0059", "/exa.seat_management_pb.SeatManagementService/RegisterGdmUser", "RegisterGdmUser" },
	{ "profile-accounts-0060", "/exa.seat_management_pb.SeatManagementService/RegisterUser", "RegisterUser" },
	{ "profile-accounts-0061", "/exa.seat_management_pb.SeatManagementService/RejectPreapproval", "RejectPreapproval" },
	{ "profile-accounts-0062", "/exa.seat_management_pb.SeatManagementService/RemoveUserFromTeam", "RemoveUserFromTeam" },
	{ "profile-accounts-0063", "/exa.seat_management_pb.SeatManagementService/RemoveUserRole", "RemoveUserRole" },
	{ "profile-accounts-0064", "/exa.seat_management_pb.SeatManagementService/RequestTeamAccess", "RequestTeamAccess" },
	{ "profile-accounts-0065", "/exa.seat_management_pb.SeatManagementService/RevokePreapproval", "RevokePreapproval" },
	{ "profile-accounts-0066", "/exa.seat_management_pb.SeatManagementService/SaveSSOProvider", "SaveSSOProvider" },
	{ "profile-accounts-0067", "/exa.seat_management_pb.SeatManagementService/SendEmailVerification", "SendEmailVerification" },
	{ "profile-accounts-0068", "/exa.seat_management_pb.SeatManagementService/SendPhoneVerification", "SendPhoneVerification" },
	{ "profile-accounts-0069", "/exa.seat_management_pb.SeatManagementService/SetTeamsFeatures", "SetTeamsFeatures" },
	{ "profile-accounts-0070", "/exa.seat_management_pb.SeatManagementService/SetUserApiProviderKey", "SetUserApiProviderKey" },
	{ "profile-accounts-0071", "/exa.seat_management_pb.SeatManagementService/UpdateCascadeWebSearchEnabled", "UpdateCascadeWebSearchEnabled" },
	{ "profile-accounts-0072", "/exa.seat_management_pb.SeatManagementService/UpdateInboundSource", "UpdateInboundSource" },
	{ "profile-accounts-0073", "/exa.seat_management_pb.SeatManagementService/UpdateName", "UpdateName" },
	{ "profile-accounts-0074", "/exa.seat_management_pb.SeatManagementService/UpdateOccupation", "UpdateOccupation" },
	{ "profile-accounts-0075", "/exa.seat_management_pb.SeatManagementService/UpdateProfile", "UpdateProfile" },
	{ "profile-accounts-0076", "/exa.seat_management_pb.SeatManagementService/UpdateProfileVisibility", "UpdateProfileVisibility" },
	{ "profile-accounts-0077", "/exa.seat_management_pb.SeatManagementService/UpdateRole", "UpdateRole" },
	{ "profile-accounts-0078", "/exa.seat_management_pb.SeatManagementService/UpdateTeamApiSecret", "UpdateTeamApiSecret" },
	{ "profile-accounts-0079", "/exa.seat_management_pb.SeatManagementService/UpdateTeamConfig", "UpdateTeamConfig" },
	{ "profile-accounts-0080", "/exa.seat_management_pb.SeatManagementService/UpdateTeamConfigExternal", "UpdateTeamConfigExternal" },
	{ "profile-accounts-0081", "/exa.seat_management_pb.SeatManagementService/UpdateTeamsFeaturesInternal", "UpdateTeamsFeaturesInternal" },
	{ "profile-accounts-0082", "/exa.seat_management_pb.SeatManagementService/UpdateUserRoles", "UpdateUserRoles" },
	{ "profile-accounts-0083", "/exa.seat_management_pb.SeatManagementService/UpdateUsername", "UpdateUsername" },
	{ "profile-accounts-0084", "/exa.seat_management_pb.SeatManagementService/UserSSOLoginRedirect", "UserSSOLoginRedirect" },
	{ "profile-accounts-0085", "/exa.seat_management_pb.SeatManagementService/VerifyTeamDomain", "VerifyTeamDomain" }
};

static const csg_cookie_import_stage_t k_cookie_stages[CSG_COOKIE_STAGE_COUNT] = {
	{ "auth-oauth-0004", "cdp",         "parity/reverse/asar/dist/chromeCookieCdp.js",       "browser:chrome-cookie-cdp" },
	{ "auth-oauth-0005", "decrypt",     "parity/reverse/asar/dist/chromeCookieDecrypt.js",   "browser:chrome-cookie-decrypt" },
	{ "auth-oauth-0006", "ipc",         "parity/reverse/asar/dist/chromeCookieImportIpc.js", "browser:chrome-cookie-import" },
	{ "auth-oauth-0007", "coordinator", "parity/reverse/asar/dist/chromeCookieImporter.js",  "browser:chrome-cookie-coordinator" },
	{ "auth-oauth-0008", "sqlite",      "parity/reverse/asar/dist/chromeCookieSqlite.js",    "browser:chrome-cookie-sqlite" },
	{ "auth-oauth-0009", "writer",      "parity/reverse/asar/dist/chromeCookieWriter.js",    "browser:chrome-cookie-writer" }
};

static const csg_gdrive_account_spec_t k_gdrive_spec = {
	.checklist_id = "profile-accounts-0004",
	.tab_label    = "Google Drive",
	.oauth_scope  = "https://www.googleapis.com/auth/drive.readonly",
	.api_base_url = "https://www.googleapis.com/drive/v3"
};

const csg_seat_mgmt_rpc_t *csg_uikit_accounts_seat_rpcs(size_t *out_count) {
	if (out_count) {
		*out_count = CSG_SEAT_MGMT_RPC_COUNT;
	}
	return k_seat_mgmt_rpcs;
}

const csg_seat_mgmt_rpc_t *csg_uikit_accounts_find_seat_rpc(const char *rpc_path) {
	if (!rpc_path || !rpc_path[0]) {
		return NULL;
	}
	for (size_t i = 0; i < CSG_SEAT_MGMT_RPC_COUNT; ++i) {
		if (strcmp(k_seat_mgmt_rpcs[i].rpc_path, rpc_path) == 0 ||
		    strcmp(k_seat_mgmt_rpcs[i].method_name, rpc_path) == 0) {
			return &k_seat_mgmt_rpcs[i];
		}
	}
	return NULL;
}

const csg_cookie_import_stage_t *csg_uikit_accounts_cookie_stages(size_t *out_count) {
	if (out_count) {
		*out_count = CSG_COOKIE_STAGE_COUNT;
	}
	return k_cookie_stages;
}

const csg_cookie_import_stage_t *csg_uikit_accounts_find_cookie_stage(const char *slug) {
	if (!slug || !slug[0]) {
		return NULL;
	}
	for (size_t i = 0; i < CSG_COOKIE_STAGE_COUNT; ++i) {
		if (strcmp(k_cookie_stages[i].stage_slug, slug) == 0) {
			return &k_cookie_stages[i];
		}
	}
	return NULL;
}

const csg_gdrive_account_spec_t *csg_uikit_accounts_gdrive_spec(void) {
	return &k_gdrive_spec;
}

#include <stdio.h>

static void seat_copy_str(char *dst, size_t cap, const uint8_t *src, size_t len) {
	if (!dst || cap == 0u) return;
	size_t n = len < (cap - 1u) ? len : (cap - 1u);
	if (n > 0u && src) memcpy(dst, src, n);
	dst[n] = '\0';
}

static bool seat_skip_field(csg_pb_reader_t *r, csg_pb_wire_type_t wt) {
	uint64_t dummy = 0u;
	const uint8_t *ptr = NULL;
	size_t len = 0u;
	switch (wt) {
	case CSG_PB_WIRE_VARINT: return csg_pb_read_varint(r, &dummy);
	case CSG_PB_WIRE_I64:
		if (r->pos + 8u > r->len) return false;
		r->pos += 8u;
		return true;
	case CSG_PB_WIRE_LEN: return csg_pb_read_bytes(r, &ptr, &len);
	case CSG_PB_WIRE_I32:
		if (r->pos + 4u > r->len) return false;
		r->pos += 4u;
		return true;
	default: return false;
	}
}

void csg_seat_rpc_ctx_init(csg_seat_rpc_ctx_t *ctx, csg_account_store_t *store, int64_t now_sec) {
	if (!ctx) return;
	memset(ctx, 0, sizeof(*ctx));
	ctx->store = store;
	ctx->now_sec = now_sec;
	snprintf(ctx->team_name, sizeof(ctx->team_name), "%s", "Antigravity");
	snprintf(ctx->team_domain, sizeof(ctx->team_domain), "%s", "antigravity.local");
	ctx->role_count = 2u;
}

csg_seat_rpc_status_t csg_uikit_accounts_dispatch_seat_rpc(
	csg_seat_rpc_ctx_t *ctx,
	const char *rpc_path,
	const uint8_t *pb_req,
	size_t pb_req_len,
	uint8_t *resp_buf,
	size_t resp_cap,
	size_t *resp_len_out
) {
	if (!ctx || !rpc_path || !resp_buf || resp_cap == 0u) {
		return CSG_SEAT_RPC_INVALID_ARG;
	}
	const csg_seat_mgmt_rpc_t *rpc = csg_uikit_accounts_find_seat_rpc(rpc_path);
	if (!rpc) {
		return CSG_SEAT_RPC_NOT_FOUND;
	}

	/* Decode protobuf3 unary request: #1 string arg1, #2 string arg2, #3 varint flag */
	char arg1[128] = {0};
	char arg2[128] = {0};
	uint64_t flag_val = 0u;
	if (pb_req && pb_req_len > 0u) {
		csg_pb_reader_t r;
		csg_pb_reader_init(&r, pb_req, pb_req_len);
		while (r.pos < r.len) {
			uint32_t fnum = 0u;
			csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
			if (!csg_pb_read_tag(&r, &fnum, &wt)) {
				return CSG_SEAT_RPC_INVALID_ARG;
			}
			if (fnum == 1u && wt == CSG_PB_WIRE_LEN) {
				const uint8_t *p = NULL; size_t l = 0u;
				if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_SEAT_RPC_INVALID_ARG;
				seat_copy_str(arg1, sizeof(arg1), p, l);
			} else if (fnum == 2u && wt == CSG_PB_WIRE_LEN) {
				const uint8_t *p = NULL; size_t l = 0u;
				if (!csg_pb_read_bytes(&r, &p, &l)) return CSG_SEAT_RPC_INVALID_ARG;
				seat_copy_str(arg2, sizeof(arg2), p, l);
			} else if (fnum == 3u && wt == CSG_PB_WIRE_VARINT) {
				if (!csg_pb_read_varint(&r, &flag_val)) return CSG_SEAT_RPC_INVALID_ARG;
			} else if (!seat_skip_field(&r, wt)) {
				return CSG_SEAT_RPC_INVALID_ARG;
			}
		}
	}

	ctx->requests_handled++;
	const csg_account_t *primary = ctx->store ? csg_accounts_select_for_ide(ctx->store) : NULL;
	csg_account_t *mut_primary = (ctx->store && primary) ? csg_accounts_find(ctx->store, primary->id) : NULL;

	char f1[160];
	char f2[160];
	uint64_t f3 = 1u;
	snprintf(f1, sizeof(f1), "%s", rpc->method_name);
	snprintf(f2, sizeof(f2), "%s", primary ? primary->email : "");

	if (strcmp(rpc->method_name, "UpdateName") == 0 && mut_primary && arg1[0]) {
		snprintf(mut_primary->display_name, sizeof(mut_primary->display_name), "%s", arg1);
		snprintf(f1, sizeof(f1), "%s", mut_primary->display_name);
	} else if (strcmp(rpc->method_name, "UpdateOccupation") == 0 && arg1[0]) {
		snprintf(ctx->occupation, sizeof(ctx->occupation), "%s", arg1);
		snprintf(f1, sizeof(f1), "%s", ctx->occupation);
	} else if (strcmp(rpc->method_name, "UpdateUsername") == 0 && arg1[0]) {
		snprintf(ctx->username, sizeof(ctx->username), "%s", arg1);
		snprintf(f1, sizeof(f1), "%s", ctx->username);
	} else if (strcmp(rpc->method_name, "UpdateProfileVisibility") == 0) {
		ctx->profile_public = (flag_val != 0u);
		f3 = ctx->profile_public ? 1u : 0u;
	} else if (strcmp(rpc->method_name, "ConnectGithubAccount") == 0) {
		ctx->github_connected = true;
		snprintf(f1, sizeof(f1), "github:connected");
	} else if (strcmp(rpc->method_name, "DisconnectGithubAccount") == 0) {
		ctx->github_connected = false;
		snprintf(f1, sizeof(f1), "github:disconnected");
	} else if (strcmp(rpc->method_name, "ConnectNetlifyAccount") == 0) {
		ctx->netlify_connected = true;
		snprintf(f1, sizeof(f1), "netlify:connected");
	} else if (strcmp(rpc->method_name, "DisconnectNetlifyAccount") == 0) {
		ctx->netlify_connected = false;
		snprintf(f1, sizeof(f1), "netlify:disconnected");
	} else if (strcmp(rpc->method_name, "CreateRole") == 0 || strcmp(rpc->method_name, "AddUserRole") == 0) {
		ctx->role_count++;
		f3 = ctx->role_count;
	} else if (strcmp(rpc->method_name, "DeleteRole") == 0) {
		if (ctx->role_count > 0u) ctx->role_count--;
		f3 = ctx->role_count;
	} else if (strcmp(rpc->method_name, "CreateTeamApiSecret") == 0) {
		ctx->team_secret_count++;
		f3 = ctx->team_secret_count;
	} else if (strcmp(rpc->method_name, "DeleteTeamApiSecret") == 0) {
		if (ctx->team_secret_count > 0u) ctx->team_secret_count--;
		f3 = ctx->team_secret_count;
	} else if (strcmp(rpc->method_name, "DeleteApiKey") == 0 || strcmp(rpc->method_name, "DeleteUserApiProviderKey") == 0) {
		if (ctx->api_key_count > 0u) ctx->api_key_count--;
		f3 = ctx->api_key_count;
	} else if (strcmp(rpc->method_name, "VerifyTeamDomain") == 0) {
		if (arg1[0]) snprintf(ctx->team_domain, sizeof(ctx->team_domain), "%s", arg1);
		ctx->team_domain_verified = true;
		snprintf(f1, sizeof(f1), "%s", ctx->team_domain);
	} else if (strcmp(rpc->method_name, "UserSSOLoginRedirect") == 0) {
		snprintf(f1, sizeof(f1), "https://accounts.google.com/o/oauth2/v2/auth");
	} else if (arg1[0]) {
		snprintf(f2, sizeof(f2), "%.159s", arg1);
	}

	csg_pb_writer_t w;
	csg_pb_writer_init(&w, resp_buf, resp_cap);
	if (!csg_pb_write_string(&w, 1u, f1)) return CSG_SEAT_RPC_INVALID_ARG;
	if (!csg_pb_write_string(&w, 2u, f2)) return CSG_SEAT_RPC_INVALID_ARG;
	if (!csg_pb_write_uint32(&w, 3u, (uint32_t)f3)) return CSG_SEAT_RPC_INVALID_ARG;
	if (w.overflow) return CSG_SEAT_RPC_INVALID_ARG;
	if (resp_len_out) *resp_len_out = w.pos;
	return CSG_SEAT_RPC_OK;
}
