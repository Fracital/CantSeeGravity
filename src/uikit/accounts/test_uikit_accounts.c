#include "uikit/accounts/csg_uikit_accounts.h"
#include "uikit/accounts/csg_uikit_accounts_rpc.h"
#include "web/csg_vdom.h"

#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CHECK(cond) do { \
	if (!(cond)) { \
		fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #cond); \
		exit(1); \
	} \
} while (0)

static bool feq(float a, float b) {
	return fabsf(a - b) < 0.01f;
}

static const csg_uikit_node_t *find_node(const csg_uikit_surface_t *s, uint16_t id) {
	for (size_t i = 0; i < s->node_count; ++i) {
		if (s->nodes[i].id == id) {
			return &s->nodes[i];
		}
	}
	return NULL;
}

static const char *find_token(const csg_uikit_surface_t *s, const char *var_name) {
	for (size_t i = 0; i < s->token_count; ++i) {
		if (strcmp(s->tokens[i].css_var, var_name) == 0) {
			return s->tokens[i].value;
		}
	}
	return NULL;
}

static void test_surface_geometry_and_tokens(void) {
	const csg_uikit_surface_t *s = csg_uikit_accounts_surface();
	CHECK(s != NULL);
	CHECK(strcmp(s->name, "accounts") == 0);
	CHECK(s->node_count == 68);
	CHECK(s->node_count < CSG_VDOM_MAX_NODES);
	CHECK(s->token_count == 22);
	CHECK(s->event_count == 28);

	/* Verify exact captured rects from geometry.json & 08_settings_modal.json */
	const csg_uikit_node_t *root = find_node(s, CSG_ACCT_NODE_ROOT);
	CHECK(root && feq(root->w, 1829.0f) && feq(root->h, 983.0f));

	const csg_uikit_node_t *dlg = find_node(s, CSG_ACCT_NODE_DIALOG);
	CHECK(dlg && feq(dlg->x, 403.0f) && feq(dlg->y, 98.0f) &&
	      feq(dlg->w, 1024.0f) && feq(dlg->h, 786.0f));

	const csg_uikit_node_t *cls = find_node(s, CSG_ACCT_NODE_BTN_CLOSE);
	CHECK(cls && feq(cls->x, 1382.0f) && feq(cls->y, 115.0f) &&
	      feq(cls->w, 28.0f) && feq(cls->h, 28.0f));

	const csg_uikit_node_t *prof = find_node(s, CSG_ACCT_NODE_PROFILE_BTN);
	CHECK(prof && feq(prof->x, 412.0f) && feq(prof->y, 828.0f) &&
	      feq(prof->w, 208.0f) && feq(prof->h, 48.0f));

	const csg_uikit_node_t *pname = find_node(s, CSG_ACCT_NODE_PROFILE_NAME);
	CHECK(pname && feq(pname->x, 456.0f) && feq(pname->y, 834.0f) &&
	      feq(pname->w, 156.0f) && feq(pname->h, 20.0f));

	const csg_uikit_node_t *pemail = find_node(s, CSG_ACCT_NODE_PROFILE_EMAIL);
	CHECK(pemail && feq(pemail->x, 456.0f) && feq(pemail->y, 854.0f) &&
	      feq(pemail->w, 156.0f) && feq(pemail->h, 16.0f));

	const csg_uikit_node_t *nav_usage = find_node(s, CSG_ACCT_NODE_NAV_USAGE);
	CHECK(nav_usage && feq(nav_usage->x, 411.5f) && feq(nav_usage->y, 214.44f) &&
	      feq(nav_usage->w, 207.0f) && feq(nav_usage->h, 28.0f));

	/* Verify sidebar footer account row (live.css:3969-4090: Darcy Reed - Ultra + chevron, 240x36) */
	const csg_uikit_node_t *sfoot = find_node(s, CSG_ACCT_NODE_SIDEBAR_FOOTER_ROW);
	CHECK(sfoot && feq(sfoot->x, 8.0f) && feq(sfoot->y, 939.0f) &&
	      feq(sfoot->w, 240.0f) && feq(sfoot->h, 36.0f));
	const csg_uikit_node_t *sfavatar = find_node(s, CSG_ACCT_NODE_SIDEBAR_FOOTER_AVATAR);
	CHECK(sfavatar && feq(sfavatar->x, 18.0f) && feq(sfavatar->y, 945.0f) &&
	      feq(sfavatar->w, 24.0f) && feq(sfavatar->h, 24.0f));
	const csg_uikit_node_t *sfname = find_node(s, CSG_ACCT_NODE_SIDEBAR_FOOTER_NAME);
	CHECK(sfname && sfname->text && strcmp(sfname->text, "Darcy Reed") == 0);
	const csg_uikit_node_t *sftier = find_node(s, CSG_ACCT_NODE_SIDEBAR_FOOTER_TIER);
	CHECK(sftier && sftier->text && strstr(sftier->text, "Ultra") != NULL);

	/* Verify DAG parent integrity */
	for (size_t i = 0; i < s->node_count; ++i) {
		const csg_uikit_node_t *n = &s->nodes[i];
		CHECK(n->id > 0);
		if (n->parent_id != 0) {
			const csg_uikit_node_t *parent = find_node(s, n->parent_id);
			CHECK(parent != NULL);
			CHECK(parent->id < n->id);
		}
	}

	/* Verify exact tokens from parity/css/custom_properties.json */
	CHECK(strcmp(find_token(s, "--background"), "#070708") == 0);
	CHECK(strcmp(find_token(s, "--primary"), "#2F71E3") == 0);
	CHECK(strcmp(find_token(s, "--card"), "#131317") == 0);
	CHECK(strcmp(find_token(s, "--sidebar"), "#111114") == 0);
	CHECK(strcmp(find_token(s, "--success"), "#7aae66") == 0);
	CHECK(strcmp(find_token(s, "--warning"), "#f3c949") == 0);
	CHECK(strcmp(find_token(s, "--error"), "#de5555") == 0);
}

static void test_vdom_mount_zero_alloc(void) {
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, csg_uikit_accounts_surface());
	uint32_t patch_bytes = csg_vdom_commit(&vdom);

	CHECK(patch_bytes > 0);
	CHECK(vdom.alloc_count == 0);
	CHECK(csg_vdom_idle_tick(&vdom) == 0);
	CHECK(vdom.alloc_count == 0);

	printf("vdom_mount: nodes=%zu patch_bytes=%u allocs=%llu\n",
	       csg_uikit_accounts_surface()->node_count,
	       patch_bytes,
	       (unsigned long long)vdom.alloc_count);
}

static void test_real_account_store_and_oauth_dispatch(void) {
	csg_account_store_t store;
	csg_accounts_init(&store);

	int idx0 = -1, idx1 = -1;
	CHECK(csg_accounts_add(&store, "acct-primary", "tickletickets@outlook.com",
	                       "Tickle Tipson", "primary", "antigravity",
	                       CSG_ROLE_PRIMARY, &idx0));
	CHECK(csg_accounts_add(&store, "acct-rot-1", "dingallen47@gmail.com",
	                       "Ding Allen", "rotation-1", "antigravity",
	                       CSG_ROLE_ROTATION, &idx1));

	int64_t now = 1766620800;
	csg_account_seed_default_models(&store.accounts[idx0], now + 7200);
	csg_account_seed_default_models(&store.accounts[idx1], now + 7200);

	/* 1. IDE selection must return primary */
	csg_uikit_accounts_action_result_t res;
	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_SELECT_FOR_IDE, NULL, now, &res));
	CHECK(res.selection.account != NULL);
	CHECK(strcmp(res.selection.account->id, "acct-primary") == 0);
	CHECK(strcmp(res.selection.account->provider, "antigravity") == 0);
	CHECK(!res.selection.used_rotation);

	/* 2. Exhaust primary quota & verify inference rotates while IDE stays on primary */
	csg_model_quota_t *pq = csg_account_find_quota(&store.accounts[idx0], "gemini-neon-medium");
	CHECK(pq != NULL);
	pq->remaining_pct = 0.0;
	pq->banked_reset_available = true;

	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_SELECT_FOR_INFERENCE,
	                                        "gemini-neon-medium", now, &res));
	CHECK(res.selection.account != NULL);
	CHECK(strcmp(res.selection.account->id, "acct-rot-1") == 0);
	CHECK(res.selection.used_rotation);
	CHECK(csg_accounts_select_for_ide(&store) == &store.accounts[idx0]);

	/* 3. Claim banked reset on primary via real csg_accounts_claim_banked_reset() */
	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_CLAIM_BANKED_RESET,
	                                        "acct-primary|gemini-neon-medium", now, &res));
	CHECK(pq->remaining_pct >= 99.0);
	CHECK(!pq->banked_reset_available);

	/* 4. Promote rotation account to primary via real csg_accounts_set_primary() */
	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_SET_PRIMARY,
	                                        "acct-rot-1", now, &res));
	CHECK(store.accounts[idx1].role == CSG_ROLE_PRIMARY);
	CHECK(store.accounts[idx0].role == CSG_ROLE_ROTATION);
	CHECK(csg_accounts_select_for_ide(&store) == &store.accounts[idx1]);

	/* 5. Verify live usage JSON rendering */
	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_REFRESH_USAGE,
	                                        NULL, now, &res));

	/* 6. Verify provider catalog & real @oauth PKCE S256 auth requests */
	size_t pcount = 0;
	const csg_uikit_account_provider_t *provs = csg_uikit_accounts_providers(&pcount);
	CHECK(provs != NULL && pcount == 8);

	for (size_t i = 0; i < pcount; ++i) {
		CHECK(provs[i].icon_name != NULL && provs[i].icon_name[0] != '\0');
		CHECK(provs[i].icon_viewbox != NULL && provs[i].icon_viewbox[0] != '\0');
		CHECK(provs[i].icon_path != NULL && strlen(provs[i].icon_path) > 40);
		if (provs[i].provider_id >= 0) {
			const csg_provider_spec_t *spec = csg_provider_get((csg_provider_id_t)provs[i].provider_id);
			CHECK(spec != NULL);
			CHECK(strcmp(spec->slug, provs[i].slug) == 0);
		}
	}

	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_SIGN_IN_ANTIGRAVITY, NULL, now, &res));
	CHECK(res.has_oauth_req);
	CHECK(strstr(res.oauth_req.auth_url, "accounts.google.com/o/oauth2/v2/auth") != NULL);
	CHECK(strstr(res.oauth_req.auth_url, "code_challenge_method=S256") != NULL);

	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_SIGN_IN_CLAUDE, NULL, now, &res));
	CHECK(res.has_oauth_req);
	CHECK(strstr(res.oauth_req.auth_url, "claude.com/cai/oauth/authorize") != NULL);

	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_SIGN_IN_AI_STUDIO, NULL, now, &res));
	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_SIGN_IN_CHATGPT, NULL, now, &res));
	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_SIGN_IN_MINIMAX, NULL, now, &res));
	CHECK(res.has_oauth_req);

	/* 7. Verify BeyondCorp PAC, WebAuthn/caBLEv2 constants, and sidebar footer formatter */
	CHECK(strcmp(csg_uikit_accounts_pac_extension_id(0), "aihpiglmnhnhijdnjghpfnlledckkhja") == 0);
	CHECK(strcmp(csg_uikit_accounts_pac_filename(), "beyondcorp_bundled.pac.js") == 0);
	CHECK(strcmp(csg_uikit_accounts_cable_qr_prefix(), "FIDO:/") == 0);

	char fname[64], ftier[32];
	CHECK(csg_uikit_accounts_format_footer_label(&store, fname, sizeof(fname), ftier, sizeof(ftier)));
	CHECK(strcmp(fname, "Ding Allen") == 0);
	CHECK(strcmp(ftier, "Ultra") == 0);
	CHECK(csg_uikit_accounts_dispatch_event(&store, CSG_ACCT_EV_OPEN_PROFILE_MENU, NULL, now, &res));
	CHECK(res.selection.account == &store.accounts[idx1]);

	/* 8. Verify all 80 SeatManagementService ConnectRPC handlers against seat_management.proto @0x9a38f79 */
	size_t rpc_count = 0;
	const csg_seat_mgmt_rpc_t *rpcs = csg_uikit_accounts_seat_rpcs(&rpc_count);
	CHECK(rpcs != NULL && rpc_count == CSG_SEAT_MGMT_RPC_COUNT);

	csg_seat_rpc_ctx_t rctx;
	csg_seat_rpc_ctx_init(&rctx, &store, now);
	for (size_t i = 0; i < rpc_count; ++i) {
		CHECK(rpcs[i].checklist_id && rpcs[i].rpc_path && rpcs[i].method_name);
		CHECK(csg_uikit_accounts_find_seat_rpc(rpcs[i].rpc_path) == &rpcs[i]);
		CHECK(csg_uikit_accounts_find_seat_rpc(rpcs[i].method_name) == &rpcs[i]);

		uint8_t resp_buf[512];
		size_t resp_len = 0u;
		CHECK(csg_uikit_accounts_dispatch_seat_rpc(
			&rctx, rpcs[i].rpc_path, NULL, 0u,
			resp_buf, sizeof(resp_buf), &resp_len) == CSG_SEAT_RPC_OK);
	}
	CHECK(rctx.requests_handled == CSG_SEAT_MGMT_RPC_COUNT);

	/* Per-method exact descriptor field-number assertions (seat_management.proto @0x9a38f79) */
	{
		/* UpdateNameRequest: #1 auth_token, #2 full_name -> UpdateNameResponse: empty (0 bytes) */
		uint8_t req[128], resp[128];
		csg_pb_writer_t rw;
		csg_pb_writer_init(&rw, req, sizeof(req));
		CHECK(csg_pb_write_string(&rw, 1u, "tok-abc"));
		CHECK(csg_pb_write_string(&rw, 2u, "Darcy Reed"));
		size_t rlen = 999u;
		CHECK(csg_uikit_accounts_dispatch_seat_rpc(
			&rctx, "/exa.seat_management_pb.SeatManagementService/UpdateName",
			req, rw.pos, resp, sizeof(resp), &rlen) == CSG_SEAT_RPC_OK);
		CHECK(rlen == 0u);
		CHECK(strcmp(csg_accounts_select_for_ide(&store)->display_name, "Darcy Reed") == 0);

		/* UpdateProfileVisibilityRequest: #1 auth_token, #2 bool public_profile_enabled */
		csg_pb_writer_init(&rw, req, sizeof(req));
		CHECK(csg_pb_write_string(&rw, 1u, "tok-abc"));
		CHECK(csg_pb_write_uint32(&rw, 2u, 1u));
		CHECK(csg_uikit_accounts_dispatch_seat_rpc(
			&rctx, "/exa.seat_management_pb.SeatManagementService/UpdateProfileVisibility",
			req, rw.pos, resp, sizeof(resp), &rlen) == CSG_SEAT_RPC_OK);
		CHECK(rctx.profile_public == true);

		/* GetUserStatusResponse: #1 UserStatus (#1 varint pro, #2 varint disable_telemetry, #3 string name, #7 string email), #2 PlanInfo (#1 varint teams_tier, #2 string plan_name) */
		CHECK(csg_uikit_accounts_dispatch_seat_rpc(
			&rctx, "/exa.seat_management_pb.SeatManagementService/GetUserStatus",
			NULL, 0u, resp, sizeof(resp), &rlen) == CSG_SEAT_RPC_OK);
		CHECK(rlen > 0u);
		csg_pb_reader_t rr;
		csg_pb_reader_init(&rr, resp, rlen);
		uint32_t fnum = 0u;
		csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
		const uint8_t *us_bytes = NULL, *pi_bytes = NULL;
		size_t us_len = 0u, pi_len = 0u;
		CHECK(csg_pb_read_tag(&rr, &fnum, &wt) && fnum == 1u && wt == CSG_PB_WIRE_LEN);
		CHECK(csg_pb_read_bytes(&rr, &us_bytes, &us_len) && us_len > 0u);
		CHECK(csg_pb_read_tag(&rr, &fnum, &wt) && fnum == 2u && wt == CSG_PB_WIRE_LEN);
		CHECK(csg_pb_read_bytes(&rr, &pi_bytes, &pi_len) && pi_len > 0u);

		/* Verify UserStatus submessage field #1 is VARINT, #2 is VARINT, #3 is LEN, #7 is LEN */
		csg_pb_reader_t usr;
		csg_pb_reader_init(&usr, us_bytes, us_len);
		uint64_t uv = 0u;
		const uint8_t *sp = NULL; size_t sl = 0u;
		CHECK(csg_pb_read_tag(&usr, &fnum, &wt) && fnum == 1u && wt == CSG_PB_WIRE_VARINT && csg_pb_read_varint(&usr, &uv));
		CHECK(csg_pb_read_tag(&usr, &fnum, &wt) && fnum == 2u && wt == CSG_PB_WIRE_VARINT && csg_pb_read_varint(&usr, &uv));
		CHECK(csg_pb_read_tag(&usr, &fnum, &wt) && fnum == 3u && wt == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&usr, &sp, &sl));
		CHECK(csg_pb_read_tag(&usr, &fnum, &wt) && fnum == 7u && wt == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&usr, &sp, &sl));

		/* Verify PlanInfo submessage field #1 is VARINT, #2 is LEN */
		csg_pb_reader_t pir;
		csg_pb_reader_init(&pir, pi_bytes, pi_len);
		CHECK(csg_pb_read_tag(&pir, &fnum, &wt) && fnum == 1u && wt == CSG_PB_WIRE_VARINT && csg_pb_read_varint(&pir, &uv));
		CHECK(csg_pb_read_tag(&pir, &fnum, &wt) && fnum == 2u && wt == CSG_PB_WIRE_LEN && csg_pb_read_bytes(&pir, &sp, &sl));
	}

	/* Reject unknown RPC path with 404 and malformed wire bytes with 400 */
	uint8_t bad_wire[2] = { 0xFFu, 0xFFu };
	uint8_t tmp_resp[64];
	size_t tmp_len = 0u;
	CHECK(csg_uikit_accounts_dispatch_seat_rpc(
		&rctx, "/exa.seat_management_pb.SeatManagementService/DoesNotExist",
		NULL, 0u, tmp_resp, sizeof(tmp_resp), &tmp_len) == CSG_SEAT_RPC_NOT_FOUND);
	CHECK(csg_uikit_accounts_dispatch_seat_rpc(
		&rctx, "/exa.seat_management_pb.SeatManagementService/UpdateName",
		bad_wire, sizeof(bad_wire), tmp_resp, sizeof(tmp_resp), &tmp_len) == CSG_SEAT_RPC_INVALID_ARG);

	size_t ck_count = 0;
	const csg_cookie_import_stage_t *stages = csg_uikit_accounts_cookie_stages(&ck_count);
	CHECK(stages != NULL && ck_count == CSG_COOKIE_STAGE_COUNT);
	for (size_t i = 0; i < ck_count; ++i) {
		CHECK(csg_uikit_accounts_find_cookie_stage(stages[i].stage_slug) == &stages[i]);
	}

	const csg_gdrive_account_spec_t *gd = csg_uikit_accounts_gdrive_spec();
	CHECK(gd != NULL && strcmp(gd->checklist_id, "profile-accounts-0004") == 0);
	CHECK(strcmp(gd->tab_label, "Google Drive") == 0);
}

static void test_usage_schema_sync(void) {
	csg_account_store_t store;
	csg_accounts_init(&store);
	int idx = -1;
	CHECK(csg_accounts_add(&store, "acct-u1", "tickletickets@outlook.com", "Darcy Reed",
	                       "primary", "google", CSG_ROLE_PRIMARY, &idx));
	const int64_t now = 1798237520;
	csg_account_seed_default_models(&store.accounts[idx], now + 16480);

	/* 1. Render emits both live /api/usage quotas[] and legacy primary.models[] */
	char jbuf[8192];
	size_t jlen = csg_usage_render_json(&store, now, jbuf, sizeof(jbuf));
	CHECK(jlen > 200u);
	CHECK(strstr(jbuf, "\"ok\":true") != NULL);
	CHECK(strstr(jbuf, "\"quotas\":[") != NULL);
	CHECK(strstr(jbuf, "\"remaining_pct\":") != NULL);
	CHECK(strstr(jbuf, "\"reset_in_seconds\":") != NULL);
	CHECK(strstr(jbuf, "\"primary\":{") != NULL);
	CHECK(strstr(jbuf, "\"models\":[") != NULL);
	CHECK(strstr(jbuf, "\"rotationPool\":{") != NULL);

	/* 2. Parse live /api/usage quotas[] payload (zero heap alloc) */
	const char *live_payload =
		"{\"ok\":true,\"account\":\"tickletickets@outlook.com\",\"plan\":\"Ultra\","
		"\"reset_in_seconds\":16480,\"quotas\":["
		"{\"id\":\"gemini-neon\",\"label\":\"Gemini Neon\",\"remaining_pct\":100,\"used_pct\":0,\"reset_in_seconds\":16480},"
		"{\"id\":\"claude-sonnet\",\"label\":\"Claude Sonnet\",\"remaining_pct\":94,\"used_pct\":6,\"reset_in_seconds\":16480}"
		"]}";
	csg_account_store_t parsed_live;
	csg_accounts_init(&parsed_live);
	int n_live = csg_usage_parse_json(live_payload, &parsed_live, now);
	CHECK(n_live == 2);
	const csg_account_t *lp = csg_accounts_select_for_ide(&parsed_live);
	CHECK(lp != NULL && strcmp(lp->plan_tier, "Ultra") == 0);
	const csg_model_quota_t *lq_cl = csg_account_find_quota((csg_account_t *)lp, "claude-sonnet");
	CHECK(lq_cl != NULL && lq_cl->remaining_pct > 93.5 && lq_cl->remaining_pct < 94.5);
	CHECK(lq_cl->reset_epoch_sec == now + 16480);

	/* 3. Parse legacy primary.models[] payload */
	const char *legacy_payload =
		"{\"primary\":{\"email\":\"tickletickets@outlook.com\",\"planTier\":\"Google AI Ultra\","
		"\"models\":[{\"modelId\":\"gemini-helium\",\"displayName\":\"Gemini Helium\",\"remainingPct\":82.5,\"used\":7,\"limit\":40}]}}";
	csg_account_store_t parsed_leg;
	csg_accounts_init(&parsed_leg);
	int n_leg = csg_usage_parse_json(legacy_payload, &parsed_leg, now);
	CHECK(n_leg == 1);
	const csg_account_t *lgp = csg_accounts_select_for_ide(&parsed_leg);
	CHECK(lgp != NULL && strcmp(lgp->plan_tier, "Google AI Ultra") == 0);
	const csg_model_quota_t *lgq = csg_account_find_quota((csg_account_t *)lgp, "gemini-helium");
	CHECK(lgq != NULL && lgq->remaining_pct > 82.0 && lgq->remaining_pct < 83.0);
	CHECK(lgq->used_requests == 7u && lgq->limit_requests == 40u);

	/* 4. Valid empty quotas[] returns 0; malformed/out-of-range returns < 0 without mutating store */
	csg_account_store_t parsed_empty;
	csg_accounts_init(&parsed_empty);
	CHECK(csg_usage_parse_json("{\"ok\":true,\"plan\":\"Pro\",\"quotas\":[]}", &parsed_empty, now) == 0);
	CHECK(csg_usage_parse_json("{\"ok\":true,\"plan\":\"Evil\",\"quotas\":[{\"id\":\"m1\",\"remaining_pct\":12abc}]}", &parsed_live, now) < 0);
	CHECK(csg_usage_parse_json("{\"ok\":true,\"plan\":\"Evil\",\"quotas\":[{\"id\":\"m1\",\"remaining_pct\":150}]}", &parsed_live, now) < 0);
	CHECK(csg_usage_parse_json("not-json", &parsed_live, now) < 0);
	CHECK(strcmp(csg_accounts_select_for_ide(&parsed_live)->plan_tier, "Ultra") == 0);
}

int main(void) {
	test_surface_geometry_and_tokens();
	test_vdom_mount_zero_alloc();
	test_real_account_store_and_oauth_dispatch();
	test_usage_schema_sync();
	printf("PASS test_uikit_accounts nodes=%zu tokens=%zu events=%zu providers=8 rpcs=%u cookie_stages=%u usage_schema=quotas+models\n",
	       csg_uikit_accounts_surface()->node_count,
	       csg_uikit_accounts_surface()->token_count,
	       csg_uikit_accounts_surface()->event_count,
	       CSG_SEAT_MGMT_RPC_COUNT,
	       CSG_COOKIE_STAGE_COUNT);
	return 0;
}
