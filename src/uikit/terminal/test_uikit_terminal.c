#include "uikit/terminal/csg_uikit_terminal.h"
#include "uikit/terminal/csg_terminal_shell_env.h"
#include "web/csg_vdom.h"
#include "net/csg_transport.h"

#include <math.h>
#include <stdio.h>
#include <string.h>

static int assert_f(const char *name, float got, float want) {
	if (fabsf(got - want) > 0.05f) {
		fprintf(stderr, "FAIL %s: got %.2f want %.2f\n", name, (double)got, (double)want);
		return 1;
	}
	return 0;
}

int main(void) {
	const csg_uikit_surface_t *s = csg_uikit_terminal_surface();
	if (!s || strcmp(s->name, "terminal") != 0) {
		fprintf(stderr, "FAIL surface name\n");
		return 1;
	}
	if (s->node_count != 70u || s->token_count != 21u || s->event_count != 14u) {
		fprintf(stderr, "FAIL counts: nodes=%zu tokens=%zu events=%zu\n",
		        s->node_count, s->token_count, s->event_count);
		return 1;
	}

	/* Verify bottom-terminal-panel root geometry matches SCe default height 320px */
	const csg_uikit_node_t *root = csg_uikit_terminal_find_node(CSG_TERM_NODE_ROOT);
	if (!root || strcmp(root->dom_id, "bottom-terminal-panel") != 0 ||
	    assert_f("root.h", root->h, CSG_TERM_PANEL_DEFAULT_H)) {
		fprintf(stderr, "FAIL root node\n");
		return 1;
	}

	/* Verify header bar height h-9 = 36px and sidebar collapsed when <2 groups (SCe v=x.length>=2) */
	const csg_uikit_node_t *hdr = csg_uikit_terminal_find_node(CSG_TERM_NODE_HEADER);
	const csg_uikit_node_t *sb  = csg_uikit_terminal_find_node(CSG_TERM_NODE_SIDEBAR);
	if (!hdr || !sb || assert_f("header.h", hdr->h, 36.0f) || assert_f("sidebar.w", sb->w, 0.0f)) {
		return 1;
	}

	/* Verify tokens match parity/css/custom_properties.json + fonts.json */
	const char *bg   = csg_uikit_terminal_find_token("--background");
	const char *fg   = csg_uikit_terminal_find_token("--foreground");
	const char *err  = csg_uikit_terminal_find_token("--error");
	const char *font = csg_uikit_terminal_find_token("--editor-font-family");
	if (!bg || strcmp(bg, "#070708") != 0 ||
	    !fg || strcmp(fg, "#FFFFFF") != 0 ||
	    !err || strcmp(err, "#de5555") != 0 ||
	    !font || strstr(font, "Google Sans Code") == NULL) {
		fprintf(stderr, "FAIL terminal tokens\n");
		return 1;
	}

	/* Verify every node parent_id exists in tree */
	for (size_t i = 0; i < s->node_count; i++) {
		uint16_t pid = s->nodes[i].parent_id;
		if (pid != 0 && csg_uikit_terminal_find_node(pid) == NULL) {
			fprintf(stderr, "FAIL dangling parent_id=%u on node=%u\n", pid, s->nodes[i].id);
			return 1;
		}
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

	/* Real CSG1 transport round-trip (single-process in-memory CSG1 pipe) */
	csg_transport_t client, server;
	csg_socket_t sock_c, sock_s;
	csg_mem_endpoint_t ep_c, ep_s;
	csg_mem_pipe_t pipe;
	csg_transport_pair_single_process(&client, &server, &sock_c, &sock_s, &ep_c, &ep_s, &pipe);

	csg_addr_t srv_addr;
	memset(&srv_addr, 0, sizeof(srv_addr));
	csg_transport_connect(&client, &srv_addr);
	for (uint64_t t = 10; t <= 50; t += 10) {
		csg_transport_poll(&server, t);
		csg_transport_poll(&client, t);
	}
	if (client.state != CSG_STATE_CONNECTED || server.state != CSG_STATE_CONNECTED) {
		fprintf(stderr, "FAIL CSG1 handshake: client=%d server=%d\n", client.state, server.state);
		return 1;
	}

	/* Client -> Server: CSG_TERM_OP_INPUT ("uname -s\n") */
	csg_term_wire_msg_t tx_in;
	memset(&tx_in, 0, sizeof(tx_in));
	tx_in.op       = CSG_TERM_OP_INPUT;
	tx_in.term_id  = 1u;
	const char *cmd = "uname -s\n";
	tx_in.data_len = (uint16_t)strlen(cmd);
	memcpy(tx_in.data, cmd, tx_in.data_len);
	if (csg_term_transport_send(&client, &tx_in) != CSG_OK) {
		fprintf(stderr, "FAIL send CSG_TERM_OP_INPUT\n");
		return 1;
	}
	csg_transport_poll(&server, 60);

	csg_term_wire_msg_t rx_in;
	if (!csg_term_transport_recv(&server, &rx_in) ||
	    rx_in.op != CSG_TERM_OP_INPUT || rx_in.term_id != 1u ||
	    strcmp((const char *)rx_in.data, cmd) != 0) {
		fprintf(stderr, "FAIL recv CSG_TERM_OP_INPUT\n");
		return 1;
	}

	/* Server -> Client: CSG_TERM_OP_OUTPUT ("Linux\r\n") + CSG_TERM_OP_EXIT (0) */
	csg_term_wire_msg_t tx_out;
	memset(&tx_out, 0, sizeof(tx_out));
	tx_out.op      = CSG_TERM_OP_OUTPUT;
	tx_out.term_id = 1u;
	const char *out_str = "Linux\r\n";
	tx_out.data_len = (uint16_t)strlen(out_str);
	memcpy(tx_out.data, out_str, tx_out.data_len);
	if (csg_term_transport_send(&server, &tx_out) != CSG_OK) {
		fprintf(stderr, "FAIL send CSG_TERM_OP_OUTPUT\n");
		return 1;
	}
	csg_term_wire_msg_t tx_exit;
	memset(&tx_exit, 0, sizeof(tx_exit));
	tx_exit.op       = CSG_TERM_OP_EXIT;
	tx_exit.term_id  = 1u;
	tx_exit.data_len = 4u;
	csg_put_u32(tx_exit.data, 0u);
	if (csg_term_transport_send(&server, &tx_exit) != CSG_OK) {
		fprintf(stderr, "FAIL send CSG_TERM_OP_EXIT\n");
		return 1;
	}
	csg_transport_poll(&client, 70);

	csg_term_wire_msg_t rx_out, rx_exit;
	if (!csg_term_transport_recv(&client, &rx_out) ||
	    rx_out.op != CSG_TERM_OP_OUTPUT || strcmp((const char *)rx_out.data, out_str) != 0) {
		fprintf(stderr, "FAIL recv CSG_TERM_OP_OUTPUT\n");
		return 1;
	}
	if (!csg_term_transport_recv(&client, &rx_exit) ||
	    rx_exit.op != CSG_TERM_OP_EXIT || csg_get_u32(rx_exit.data) != 0u) {
		fprintf(stderr, "FAIL recv CSG_TERM_OP_EXIT\n");
		return 1;
	}

	/* Verify Wave 8 native loginShellPolicy / loginShellEnv / wsl parity (terminal-0018..0020) */
	size_t inj_n = 0, drop_n = 0, stdin_n = 0;
	if (!csg_login_shell_injected_env(&inj_n) || inj_n != 4u ||
	    !csg_login_shell_dropped_vars(&drop_n) || drop_n != 11u ||
	    !csg_login_shells_reading_stdin(&stdin_n) || stdin_n != 2u ||
	    !csg_login_shell_is_skipped_var("SSH_CLIENT") ||
	    !csg_login_shell_is_skipped_var("ANTIGRAVITY_RESOLVING_ENVIRONMENT") ||
	    csg_login_shell_is_skipped_var("PATH") ||
	    !csg_login_shell_reads_stdin("/bin/tcsh") ||
	    csg_login_shell_reads_stdin("/bin/bash")) {
		fprintf(stderr, "FAIL loginShellPolicy parity\n");
		return 1;
	}

	const char *sample_env =
		"motd noise\n"
		"_AGY_SHELL_ENV_DELIMITER_\n"
		"\x1b[32mPATH=/usr/local/bin:/usr/bin\x1b[0m\n"
		"SSH_CLIENT=1.2.3.4 1 2\n"
		"ANTIGRAVITY_RESOLVING_ENVIRONMENT=1\n"
		"CUSTOM_KEY=hello'world\n"
		"_AGY_SHELL_ENV_DELIMITER_\n";
	csg_shell_env_result_t env_res;
	if (!csg_parse_shell_env_output(sample_env, strlen(sample_env), &env_res) ||
	    !env_res.valid || env_res.count != 2u ||
	    strcmp(env_res.entries[0].key, "PATH") != 0 ||
	    strcmp(env_res.entries[0].val, "/usr/local/bin:/usr/bin") != 0 ||
	    strcmp(env_res.entries[1].key, "CUSTOM_KEY") != 0) {
		fprintf(stderr, "FAIL parseShellEnvOutput parity: count=%zu\n", env_res.count);
		return 1;
	}

	const char *wsl_raw = "  NAME            STATE           VERSION\r\n* Ubuntu-24.04    Running         2\r\n  docker-desktop  Stopped         2\r\n";
	csg_wsl_list_t wlist;
	if (csg_wsl_parse_list_output(wsl_raw, strlen(wsl_raw), &wlist) != 2u ||
	    strcmp(wlist.distros[0].name, "Ubuntu-24.04") != 0 || !wlist.distros[0].is_default || !wlist.distros[0].supported ||
	    strcmp(wlist.distros[1].name, "docker-desktop") != 0 || wlist.distros[1].supported) {
		fprintf(stderr, "FAIL parseWslListOutput parity\n");
		return 1;
	}

	char path_buf[128];
	if (!csg_wsl_windows_to_distro_path("C:\\Users\\dev\\proj", path_buf, sizeof(path_buf)) ||
	    strcmp(path_buf, "/mnt/c/Users/dev/proj") != 0) {
		fprintf(stderr, "FAIL windowsToDistroPath parity\n");
		return 1;
	}
	if (!csg_wsl_distro_to_windows_path("Ubuntu-24.04", "/home/dev/proj", path_buf, sizeof(path_buf)) ||
	    strcmp(path_buf, "\\\\wsl.localhost\\Ubuntu-24.04\\home\\dev\\proj") != 0) {
		fprintf(stderr, "FAIL distroToWindowsPath parity\n");
		return 1;
	}

	char exp_buf[512];
	size_t exp_len = csg_wsl_build_env_exports(env_res.entries, env_res.count, exp_buf, sizeof(exp_buf));
	if (exp_len == 0u || strstr(exp_buf, "export CUSTOM_KEY='hello'\\''world'\n") == NULL) {
		fprintf(stderr, "FAIL buildWslEnvExports parity\n");
		return 1;
	}

	/* Verify >4KB login shell env parses without truncation (streaming ANSI strip) */
	char big_env[8192];
	size_t boff = 0;
	boff += (size_t)snprintf(big_env + boff, sizeof(big_env) - boff, "_AGY_SHELL_ENV_DELIMITER_\n");
	for (int i = 0; i < 40; i++) {
		boff += (size_t)snprintf(big_env + boff, sizeof(big_env) - boff,
		                         "\x1b[32mPAD_%02d=", i);
		memset(big_env + boff, 'x', 120);
		boff += 120;
		boff += (size_t)snprintf(big_env + boff, sizeof(big_env) - boff, "\x1b[0m\n");
	}
	boff += (size_t)snprintf(big_env + boff, sizeof(big_env) - boff,
	                         "AFTER_4KB=ok_val\n_AGY_SHELL_ENV_DELIMITER_\n");
	csg_shell_env_result_t big_res;
	if (!csg_parse_shell_env_output(big_env, boff, &big_res) ||
	    !big_res.valid || big_res.count != 41u ||
	    strcmp(big_res.entries[40].key, "AFTER_4KB") != 0 ||
	    strcmp(big_res.entries[40].val, "ok_val") != 0) {
		fprintf(stderr, "FAIL >4KB parseShellEnvOutput: boff=%zu count=%zu last=%s\n",
		        boff, big_res.count, big_res.count > 0 ? big_res.entries[big_res.count - 1].key : "");
		return 1;
	}

	/* Verify exact CSG_TERM_WIRE_MAX_DATA (1024B) boundary round-trip */
	csg_term_wire_msg_t max_msg, max_dec;
	memset(&max_msg, 0, sizeof(max_msg));
	max_msg.op = CSG_TERM_OP_OUTPUT;
	max_msg.term_id = 3u;
	max_msg.data_len = CSG_TERM_WIRE_MAX_DATA;
	memset(max_msg.data, 'Z', CSG_TERM_WIRE_MAX_DATA);
	uint8_t wire_buf[CSG_TERM_WIRE_HEADER_LEN + CSG_TERM_WIRE_MAX_DATA];
	size_t wlen = csg_term_wire_encode(wire_buf, sizeof(wire_buf), &max_msg);
	if (wlen != sizeof(wire_buf) || !csg_term_wire_decode(wire_buf, wlen, &max_dec) ||
	    max_dec.data_len != CSG_TERM_WIRE_MAX_DATA || max_dec.data[1023] != 'Z') {
		fprintf(stderr, "FAIL CSG_TERM_WIRE_MAX_DATA round-trip: wlen=%zu\n", wlen);
		return 1;
	}

	printf("PASS test_uikit_terminal nodes=%zu tokens=%zu events=%zu patch_bytes=%u allocs=%llu csg1_roundtrip=ok shell_env_wsl=ok env_gt4k=ok max_wire_1024=ok\n",
	       s->node_count, s->token_count, s->event_count, patch_bytes,
	       (unsigned long long)vdom.alloc_count);
	return 0;
}
