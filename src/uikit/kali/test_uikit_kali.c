#include "uikit/kali/csg_uikit_kali.h"
#include "web/csg_vdom.h"
#include "net/csg_transport.h"

#include <stdio.h>
#include <string.h>

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_kali_surface();
	if (!s || strcmp(s->name, "kali") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 41u || s->token_count != 23u || s->event_count != 12u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify every node parent_id exists in tree */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0u && csg_uikit_kali_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
	}

	/* Verify tokens match parity/css/custom_properties.json + fonts.json */
	const char *bg   = csg_uikit_kali_find_token("--background");
	const char *fg   = csg_uikit_kali_find_token("--foreground");
	const char *err  = csg_uikit_kali_find_token("--error");
	const char *warn = csg_uikit_kali_find_token("--warning");
	const char *ok   = csg_uikit_kali_find_token("--success");
	const char *card = csg_uikit_kali_find_token("--card");
	const char *mono = csg_uikit_kali_find_token("--font-mono");
	if (!bg || strcmp(bg, "#070708") != 0 ||
	    !fg || strcmp(fg, "#FFFFFF") != 0 ||
	    !err || strcmp(err, "#de5555") != 0 ||
	    !warn || strcmp(warn, "#f3c949") != 0 ||
	    !ok || strcmp(ok, "#7aae66") != 0 ||
	    !card || strcmp(card, "#131317") != 0 ||
	    !mono || strstr(mono, "Google Sans Code") == NULL) {
		fprintf(stderr, "FAIL kali tokens\n");
		return 1;
	}

	/* Verify real provider/tool routing table covers all 7 providers */
	size_t route_count = 0;
	const csg_kali_tool_route_t *routes = csg_uikit_kali_routes(&route_count);
	if (!routes || route_count < 15u) {
		fprintf(stderr, "FAIL route_count=%zu\n", route_count);
		return 1;
	}
	uint32_t seen_providers = 0u;
	bool saw_claude_bash = false;
	bool saw_gemini_shell = false;
	bool saw_freebuff_cmd = false;
	for (size_t i = 0; i < route_count; i++) {
		seen_providers |= (1u << (uint32_t)routes[i].provider_id);
		if (routes[i].provider_id == CSG_KALI_PROV_CLAUDE_CODE &&
		    strcmp(routes[i].native_name, "Bash") == 0) {
			saw_claude_bash = true;
		}
		if (routes[i].provider_id == CSG_KALI_PROV_GEMINI_CLI &&
		    strcmp(routes[i].native_name, "run_shell_command") == 0) {
			saw_gemini_shell = true;
		}
		if (routes[i].provider_id == CSG_KALI_PROV_FREEBUFF &&
		    strcmp(routes[i].native_name, "run_terminal_command") == 0) {
			saw_freebuff_cmd = true;
		}
	}
	uint32_t all_seven = (1u << CSG_KALI_PROV_COUNT) - 1u;
	if (seen_providers != all_seven || !saw_claude_bash || !saw_gemini_shell || !saw_freebuff_cmd) {
		fprintf(stderr, "FAIL provider routing coverage mask=0x%x\n", seen_providers);
		return 1;
	}

	/* Verify harness sandbox defaults match src/providers/csg_harness.c */
	const csg_kali_sandbox_profile_t *sb = csg_uikit_kali_sandbox_defaults();
	if (!sb || strcmp(sb->node_version, "v22.14.0") != 0 ||
	    strcmp(sb->claude_version, "2.1.333") != 0 ||
	    strcmp(sb->gemini_version, "0.74.1") != 0 ||
	    strcmp(sb->agy_version, "2.42.0") != 0 ||
	    !sb->readonly_workspace || !sb->egress_allowlist_only) {
		fprintf(stderr, "FAIL sandbox defaults\n");
		return 1;
	}

	/* Verify fail-closed authorized target scope verification gate */
	if (csg_kali_verify_scope("10.10.24.15", "10.10.24.0/24, *.lab.internal", "ENG-2026-01") !=
	    CSG_KALI_GATE_VERIFIED_IN_SCOPE) {
		fprintf(stderr, "FAIL CIDR in-scope match\n");
		return 1;
	}
	if (csg_kali_verify_scope("https://api.lab.internal:8443/v1", "10.10.24.0/24, *.lab.internal", "ENG-2026-01") !=
	    CSG_KALI_GATE_VERIFIED_IN_SCOPE) {
		fprintf(stderr, "FAIL wildcard subdomain in-scope match\n");
		return 1;
	}
	if (csg_kali_verify_scope("10.10.25.15", "10.10.24.0/24, *.lab.internal", "ENG-2026-01") !=
	    CSG_KALI_GATE_BLOCKED_OUT_OF_SCOPE) {
		fprintf(stderr, "FAIL out-of-scope IP block\n");
		return 1;
	}
	if (csg_kali_verify_scope("evil-lab.internal", "*.lab.internal", "ENG-2026-01") !=
	    CSG_KALI_GATE_BLOCKED_OUT_OF_SCOPE) {
		fprintf(stderr, "FAIL suffix spoof block\n");
		return 1;
	}
	if (csg_kali_verify_scope("10.10.24.15", "10.10.24.0/24", "") !=
	    CSG_KALI_GATE_INVALID_INPUT) {
		fprintf(stderr, "FAIL missing auth_ref must fail closed\n");
		return 1;
	}
	/* P0-4 fail-closed regressions: query/userinfo/fragment spoof, /0 CIDR, wildcard target */
	if (csg_kali_verify_scope("http://evil.com?x=.lab.internal", "*.lab.internal", "ENG-2026-01") !=
	    CSG_KALI_GATE_BLOCKED_OUT_OF_SCOPE) {
		fprintf(stderr, "FAIL query spoof must fail closed\n");
		return 1;
	}
	if (csg_kali_verify_scope("http://evil.com@.lab.internal", "*.lab.internal", "ENG-2026-01") !=
	    CSG_KALI_GATE_INVALID_INPUT) {
		fprintf(stderr, "FAIL userinfo @ spoof must fail closed\n");
		return 1;
	}
	if (csg_kali_verify_scope("http://evil.com#.lab.internal", "*.lab.internal", "ENG-2026-01") !=
	    CSG_KALI_GATE_BLOCKED_OUT_OF_SCOPE) {
		fprintf(stderr, "FAIL fragment spoof must fail closed\n");
		return 1;
	}
	if (csg_kali_verify_scope("1.2.3.4", "0.0.0.0/0", "ENG-2026-01") !=
	    CSG_KALI_GATE_BLOCKED_OUT_OF_SCOPE) {
		fprintf(stderr, "FAIL /0 CIDR must fail closed\n");
		return 1;
	}
	if (csg_kali_verify_scope("*.lab.internal", "*.lab.internal", "ENG-2026-01") !=
	    CSG_KALI_GATE_INVALID_INPUT) {
		fprintf(stderr, "FAIL wildcard target must fail closed\n");
		return 1;
	}
	if (csg_kali_verify_scope("foo.com", "*.com", "ENG-2026-01") !=
	    CSG_KALI_GATE_BLOCKED_OUT_OF_SCOPE) {
		fprintf(stderr, "FAIL single-label wildcard must fail closed\n");
		return 1;
	}

	/* Mount into csg_vdom_t and verify zero heap allocations + zero idle patch bytes */
	csg_vdom_t vdom;
	csg_vdom_init(&vdom, NULL, NULL);
	csg_vdom_begin_frame(&vdom);
	csg_vdom_mount_surface(&vdom, s);
	uint32_t patch_bytes = csg_vdom_commit(&vdom);
	if (patch_bytes == 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL vdom mount: patch_bytes=%u allocs=%llu\n",
		        patch_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}
	uint32_t idle_bytes = csg_vdom_idle_tick(&vdom);
	if (idle_bytes != 0u || vdom.alloc_count != 0u) {
		fprintf(stderr, "FAIL vdom idle: idle_bytes=%u allocs=%llu\n",
		        idle_bytes, (unsigned long long)vdom.alloc_count);
		return 1;
	}

	/* CSG1 transport round-trip over single-process in-memory pipe */
	csg_transport_t client, server;
	csg_socket_t sock_c, sock_s;
	csg_mem_endpoint_t ep_c, ep_s;
	csg_mem_pipe_t pipe;
	csg_transport_pair_single_process(&client, &server, &sock_c, &sock_s, &ep_c, &ep_s, &pipe);

	csg_addr_t srv_addr;
	memset(&srv_addr, 0, sizeof(srv_addr));
	csg_transport_connect(&client, &srv_addr);
	for (uint64_t t = 10u; t <= 50u; t += 10u) {
		csg_transport_poll(&server, t);
		csg_transport_poll(&client, t);
	}
	if (client.state != CSG_STATE_CONNECTED || server.state != CSG_STATE_CONNECTED) {
		fprintf(stderr, "FAIL CSG1 handshake: client=%d server=%d\n", client.state, server.state);
		return 1;
	}

	csg_kali_wire_msg_t tx;
	memset(&tx, 0, sizeof(tx));
	tx.op       = CSG_KALI_OP_SCOPE_CHECK_REQ;
	tx.gate     = (uint8_t)CSG_KALI_GATE_VERIFIED_IN_SCOPE;
	tx.scan_id  = 42u;
	const char *payload = "target=10.10.24.15;scope=10.10.24.0/24;ref=ENG-2026-01";
	tx.data_len = (uint16_t)strlen(payload);
	memcpy(tx.data, payload, tx.data_len);
	if (csg_kali_transport_send(&client, &tx) != CSG_OK) {
		fprintf(stderr, "FAIL send CSG_KALI_OP_SCOPE_CHECK_REQ\n");
		return 1;
	}
	csg_transport_poll(&server, 60u);

	csg_kali_wire_msg_t rx;
	if (!csg_kali_transport_recv(&server, &rx) ||
	    rx.op != CSG_KALI_OP_SCOPE_CHECK_REQ ||
	    rx.gate != (uint8_t)CSG_KALI_GATE_VERIFIED_IN_SCOPE ||
	    rx.scan_id != 42u ||
	    strcmp((const char *)rx.data, payload) != 0) {
		fprintf(stderr, "FAIL recv CSG_KALI_OP_SCOPE_CHECK_REQ\n");
		return 1;
	}

	printf("PASS test_uikit_kali: nodes=%zu tokens=%zu events=%zu routes=%zu patch_bytes=%u allocs=%llu idle=%u\n",
	       s->node_count, s->token_count, s->event_count, route_count,
	       patch_bytes, (unsigned long long)vdom.alloc_count, idle_bytes);
	return 0;
}
