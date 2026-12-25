/* 1:1 JS twin of src/uikit/accounts/csg_uikit_accounts_rpc.c (80 SeatManagementService RPCs + Cookie Import + Google Drive). */
(function (root) {
  "use strict";
  const CSG_ACCOUNTS_RPC_REGISTRY = {
  "service": "exa.seat_management_pb.SeatManagementService",
  "rpcCount": 80,
  "rpcs": [
    {
      "checklistId": "profile-accounts-0006",
      "path": "/exa.seat_management_pb.SeatManagementService/AddUserRole",
      "method": "AddUserRole"
    },
    {
      "checklistId": "profile-accounts-0007",
      "path": "/exa.seat_management_pb.SeatManagementService/BulkEditUserApprovals",
      "method": "BulkEditUserApprovals"
    },
    {
      "checklistId": "profile-accounts-0008",
      "path": "/exa.seat_management_pb.SeatManagementService/BulkEditUserApprovalsInternal",
      "method": "BulkEditUserApprovalsInternal"
    },
    {
      "checklistId": "profile-accounts-0009",
      "path": "/exa.seat_management_pb.SeatManagementService/BulkUpdateUserRoles",
      "method": "BulkUpdateUserRoles"
    },
    {
      "checklistId": "profile-accounts-0010",
      "path": "/exa.seat_management_pb.SeatManagementService/ConnectGithubAccount",
      "method": "ConnectGithubAccount"
    },
    {
      "checklistId": "profile-accounts-0011",
      "path": "/exa.seat_management_pb.SeatManagementService/ConnectNetlifyAccount",
      "method": "ConnectNetlifyAccount"
    },
    {
      "checklistId": "profile-accounts-0012",
      "path": "/exa.seat_management_pb.SeatManagementService/CreateRole",
      "method": "CreateRole"
    },
    {
      "checklistId": "profile-accounts-0013",
      "path": "/exa.seat_management_pb.SeatManagementService/CreateTeamApiSecret",
      "method": "CreateTeamApiSecret"
    },
    {
      "checklistId": "profile-accounts-0014",
      "path": "/exa.seat_management_pb.SeatManagementService/DeleteApiKey",
      "method": "DeleteApiKey"
    },
    {
      "checklistId": "profile-accounts-0015",
      "path": "/exa.seat_management_pb.SeatManagementService/DeleteProfilePicture",
      "method": "DeleteProfilePicture"
    },
    {
      "checklistId": "profile-accounts-0016",
      "path": "/exa.seat_management_pb.SeatManagementService/DeleteRole",
      "method": "DeleteRole"
    },
    {
      "checklistId": "profile-accounts-0017",
      "path": "/exa.seat_management_pb.SeatManagementService/DeleteTeam",
      "method": "DeleteTeam"
    },
    {
      "checklistId": "profile-accounts-0018",
      "path": "/exa.seat_management_pb.SeatManagementService/DeleteTeamApiSecret",
      "method": "DeleteTeamApiSecret"
    },
    {
      "checklistId": "profile-accounts-0019",
      "path": "/exa.seat_management_pb.SeatManagementService/DeleteTeamDomain",
      "method": "DeleteTeamDomain"
    },
    {
      "checklistId": "profile-accounts-0020",
      "path": "/exa.seat_management_pb.SeatManagementService/DeleteUser",
      "method": "DeleteUser"
    },
    {
      "checklistId": "profile-accounts-0021",
      "path": "/exa.seat_management_pb.SeatManagementService/DeleteUserApiProviderKey",
      "method": "DeleteUserApiProviderKey"
    },
    {
      "checklistId": "profile-accounts-0022",
      "path": "/exa.seat_management_pb.SeatManagementService/DisconnectGithubAccount",
      "method": "DisconnectGithubAccount"
    },
    {
      "checklistId": "profile-accounts-0023",
      "path": "/exa.seat_management_pb.SeatManagementService/DisconnectNetlifyAccount",
      "method": "DisconnectNetlifyAccount"
    },
    {
      "checklistId": "profile-accounts-0024",
      "path": "/exa.seat_management_pb.SeatManagementService/GetAllTeamApiSecrets",
      "method": "GetAllTeamApiSecrets"
    },
    {
      "checklistId": "profile-accounts-0025",
      "path": "/exa.seat_management_pb.SeatManagementService/GetApiKeySummary",
      "method": "GetApiKeySummary"
    },
    {
      "checklistId": "profile-accounts-0026",
      "path": "/exa.seat_management_pb.SeatManagementService/GetCascadeAnalytics",
      "method": "GetCascadeAnalytics"
    },
    {
      "checklistId": "profile-accounts-0027",
      "path": "/exa.seat_management_pb.SeatManagementService/GetCurrentUser",
      "method": "GetCurrentUser"
    },
    {
      "checklistId": "profile-accounts-0028",
      "path": "/exa.seat_management_pb.SeatManagementService/GetGitHubAccessToken",
      "method": "GetGitHubAccessToken"
    },
    {
      "checklistId": "profile-accounts-0029",
      "path": "/exa.seat_management_pb.SeatManagementService/GetNetlifyAccountStatus",
      "method": "GetNetlifyAccountStatus"
    },
    {
      "checklistId": "profile-accounts-0030",
      "path": "/exa.seat_management_pb.SeatManagementService/GetOneTimeAuthToken",
      "method": "GetOneTimeAuthToken"
    },
    {
      "checklistId": "profile-accounts-0031",
      "path": "/exa.seat_management_pb.SeatManagementService/GetPlanStatus",
      "method": "GetPlanStatus"
    },
    {
      "checklistId": "profile-accounts-0032",
      "path": "/exa.seat_management_pb.SeatManagementService/GetPreapprovalForUser",
      "method": "GetPreapprovalForUser"
    },
    {
      "checklistId": "profile-accounts-0033",
      "path": "/exa.seat_management_pb.SeatManagementService/GetPreapprovalMetadata",
      "method": "GetPreapprovalMetadata"
    },
    {
      "checklistId": "profile-accounts-0034",
      "path": "/exa.seat_management_pb.SeatManagementService/GetPreapprovals",
      "method": "GetPreapprovals"
    },
    {
      "checklistId": "profile-accounts-0035",
      "path": "/exa.seat_management_pb.SeatManagementService/GetProfileData",
      "method": "GetProfileData"
    },
    {
      "checklistId": "profile-accounts-0036",
      "path": "/exa.seat_management_pb.SeatManagementService/GetPublicProfile",
      "method": "GetPublicProfile"
    },
    {
      "checklistId": "profile-accounts-0037",
      "path": "/exa.seat_management_pb.SeatManagementService/GetRoles",
      "method": "GetRoles"
    },
    {
      "checklistId": "profile-accounts-0038",
      "path": "/exa.seat_management_pb.SeatManagementService/GetRolesForUser",
      "method": "GetRolesForUser"
    },
    {
      "checklistId": "profile-accounts-0039",
      "path": "/exa.seat_management_pb.SeatManagementService/GetSSOProvider",
      "method": "GetSSOProvider"
    },
    {
      "checklistId": "profile-accounts-0040",
      "path": "/exa.seat_management_pb.SeatManagementService/GetSetUserApiProviderKeys",
      "method": "GetSetUserApiProviderKeys"
    },
    {
      "checklistId": "profile-accounts-0041",
      "path": "/exa.seat_management_pb.SeatManagementService/GetTeamConfigRecord",
      "method": "GetTeamConfigRecord"
    },
    {
      "checklistId": "profile-accounts-0042",
      "path": "/exa.seat_management_pb.SeatManagementService/GetTeamCreditEntries",
      "method": "GetTeamCreditEntries"
    },
    {
      "checklistId": "profile-accounts-0043",
      "path": "/exa.seat_management_pb.SeatManagementService/GetTeamInfo",
      "method": "GetTeamInfo"
    },
    {
      "checklistId": "profile-accounts-0044",
      "path": "/exa.seat_management_pb.SeatManagementService/GetTeamMetadata",
      "method": "GetTeamMetadata"
    },
    {
      "checklistId": "profile-accounts-0045",
      "path": "/exa.seat_management_pb.SeatManagementService/GetTeamSettings",
      "method": "GetTeamSettings"
    },
    {
      "checklistId": "profile-accounts-0046",
      "path": "/exa.seat_management_pb.SeatManagementService/GetTeamsFeatures",
      "method": "GetTeamsFeatures"
    },
    {
      "checklistId": "profile-accounts-0047",
      "path": "/exa.seat_management_pb.SeatManagementService/GetTeamsFeaturesInternal",
      "method": "GetTeamsFeaturesInternal"
    },
    {
      "checklistId": "profile-accounts-0048",
      "path": "/exa.seat_management_pb.SeatManagementService/GetUserNotifications",
      "method": "GetUserNotifications"
    },
    {
      "checklistId": "profile-accounts-0049",
      "path": "/exa.seat_management_pb.SeatManagementService/GetUserStatus",
      "method": "GetUserStatus"
    },
    {
      "checklistId": "profile-accounts-0050",
      "path": "/exa.seat_management_pb.SeatManagementService/GetUserSubscription",
      "method": "GetUserSubscription"
    },
    {
      "checklistId": "profile-accounts-0051",
      "path": "/exa.seat_management_pb.SeatManagementService/GetUsers",
      "method": "GetUsers"
    },
    {
      "checklistId": "profile-accounts-0052",
      "path": "/exa.seat_management_pb.SeatManagementService/GrantPreapproval",
      "method": "GrantPreapproval"
    },
    {
      "checklistId": "profile-accounts-0053",
      "path": "/exa.seat_management_pb.SeatManagementService/IsUsernameAvailable",
      "method": "IsUsernameAvailable"
    },
    {
      "checklistId": "profile-accounts-0054",
      "path": "/exa.seat_management_pb.SeatManagementService/IsValidReferralCode",
      "method": "IsValidReferralCode"
    },
    {
      "checklistId": "profile-accounts-0055",
      "path": "/exa.seat_management_pb.SeatManagementService/ListTeamDomains",
      "method": "ListTeamDomains"
    },
    {
      "checklistId": "profile-accounts-0056",
      "path": "/exa.seat_management_pb.SeatManagementService/LogOutUser",
      "method": "LogOutUser"
    },
    {
      "checklistId": "profile-accounts-0057",
      "path": "/exa.seat_management_pb.SeatManagementService/MigrateApiKey",
      "method": "MigrateApiKey"
    },
    {
      "checklistId": "profile-accounts-0058",
      "path": "/exa.seat_management_pb.SeatManagementService/RefreshTeamInviteId",
      "method": "RefreshTeamInviteId"
    },
    {
      "checklistId": "profile-accounts-0059",
      "path": "/exa.seat_management_pb.SeatManagementService/RegisterGdmUser",
      "method": "RegisterGdmUser"
    },
    {
      "checklistId": "profile-accounts-0060",
      "path": "/exa.seat_management_pb.SeatManagementService/RegisterUser",
      "method": "RegisterUser"
    },
    {
      "checklistId": "profile-accounts-0061",
      "path": "/exa.seat_management_pb.SeatManagementService/RejectPreapproval",
      "method": "RejectPreapproval"
    },
    {
      "checklistId": "profile-accounts-0062",
      "path": "/exa.seat_management_pb.SeatManagementService/RemoveUserFromTeam",
      "method": "RemoveUserFromTeam"
    },
    {
      "checklistId": "profile-accounts-0063",
      "path": "/exa.seat_management_pb.SeatManagementService/RemoveUserRole",
      "method": "RemoveUserRole"
    },
    {
      "checklistId": "profile-accounts-0064",
      "path": "/exa.seat_management_pb.SeatManagementService/RequestTeamAccess",
      "method": "RequestTeamAccess"
    },
    {
      "checklistId": "profile-accounts-0065",
      "path": "/exa.seat_management_pb.SeatManagementService/RevokePreapproval",
      "method": "RevokePreapproval"
    },
    {
      "checklistId": "profile-accounts-0066",
      "path": "/exa.seat_management_pb.SeatManagementService/SaveSSOProvider",
      "method": "SaveSSOProvider"
    },
    {
      "checklistId": "profile-accounts-0067",
      "path": "/exa.seat_management_pb.SeatManagementService/SendEmailVerification",
      "method": "SendEmailVerification"
    },
    {
      "checklistId": "profile-accounts-0068",
      "path": "/exa.seat_management_pb.SeatManagementService/SendPhoneVerification",
      "method": "SendPhoneVerification"
    },
    {
      "checklistId": "profile-accounts-0069",
      "path": "/exa.seat_management_pb.SeatManagementService/SetTeamsFeatures",
      "method": "SetTeamsFeatures"
    },
    {
      "checklistId": "profile-accounts-0070",
      "path": "/exa.seat_management_pb.SeatManagementService/SetUserApiProviderKey",
      "method": "SetUserApiProviderKey"
    },
    {
      "checklistId": "profile-accounts-0071",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateCascadeWebSearchEnabled",
      "method": "UpdateCascadeWebSearchEnabled"
    },
    {
      "checklistId": "profile-accounts-0072",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateInboundSource",
      "method": "UpdateInboundSource"
    },
    {
      "checklistId": "profile-accounts-0073",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateName",
      "method": "UpdateName"
    },
    {
      "checklistId": "profile-accounts-0074",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateOccupation",
      "method": "UpdateOccupation"
    },
    {
      "checklistId": "profile-accounts-0075",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateProfile",
      "method": "UpdateProfile"
    },
    {
      "checklistId": "profile-accounts-0076",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateProfileVisibility",
      "method": "UpdateProfileVisibility"
    },
    {
      "checklistId": "profile-accounts-0077",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateRole",
      "method": "UpdateRole"
    },
    {
      "checklistId": "profile-accounts-0078",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateTeamApiSecret",
      "method": "UpdateTeamApiSecret"
    },
    {
      "checklistId": "profile-accounts-0079",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateTeamConfig",
      "method": "UpdateTeamConfig"
    },
    {
      "checklistId": "profile-accounts-0080",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateTeamConfigExternal",
      "method": "UpdateTeamConfigExternal"
    },
    {
      "checklistId": "profile-accounts-0081",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateTeamsFeaturesInternal",
      "method": "UpdateTeamsFeaturesInternal"
    },
    {
      "checklistId": "profile-accounts-0082",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateUserRoles",
      "method": "UpdateUserRoles"
    },
    {
      "checklistId": "profile-accounts-0083",
      "path": "/exa.seat_management_pb.SeatManagementService/UpdateUsername",
      "method": "UpdateUsername"
    },
    {
      "checklistId": "profile-accounts-0084",
      "path": "/exa.seat_management_pb.SeatManagementService/UserSSOLoginRedirect",
      "method": "UserSSOLoginRedirect"
    },
    {
      "checklistId": "profile-accounts-0085",
      "path": "/exa.seat_management_pb.SeatManagementService/VerifyTeamDomain",
      "method": "VerifyTeamDomain"
    }
  ],
  "cookieImportStages": [
    {
      "checklistId": "auth-oauth-0004",
      "slug": "cdp",
      "module": "chromeCookieCdp.js"
    },
    {
      "checklistId": "auth-oauth-0005",
      "slug": "decrypt",
      "module": "chromeCookieDecrypt.js"
    },
    {
      "checklistId": "auth-oauth-0006",
      "slug": "ipc",
      "module": "chromeCookieImportIpc.js"
    },
    {
      "checklistId": "auth-oauth-0007",
      "slug": "coordinator",
      "module": "chromeCookieImporter.js"
    },
    {
      "checklistId": "auth-oauth-0008",
      "slug": "sqlite",
      "module": "chromeCookieSqlite.js"
    },
    {
      "checklistId": "auth-oauth-0009",
      "slug": "writer",
      "module": "chromeCookieWriter.js"
    }
  ],
  "googleDrive": {
    "checklistId": "profile-accounts-0004",
    "tabLabel": "Google Drive",
    "oauthScope": "https://www.googleapis.com/auth/drive.readonly",
    "apiBaseUrl": "https://www.googleapis.com/drive/v3"
  }
};
  function findSeatRpc(pathOrMethod) {
    return CSG_ACCOUNTS_RPC_REGISTRY.rpcs.find((r) => r.path === pathOrMethod || r.method === pathOrMethod) || null;
  }
  function findCookieStage(slug) {
    return CSG_ACCOUNTS_RPC_REGISTRY.cookieImportStages.find((s) => s.slug === slug) || null;
  }
  const api = { registry: CSG_ACCOUNTS_RPC_REGISTRY, findSeatRpc, findCookieStage };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.csgAccountsRpcRegistry = api;
})(typeof window !== "undefined" ? window : globalThis);
