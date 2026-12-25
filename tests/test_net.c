#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif

#include "net/csg_pb.h"
#include "net/csg_proto.h"
#include "net/csg_socket.h"
#include "net/csg_transport.h"

#undef NDEBUG
#include <assert.h>
#include <stdio.h>
#include <string.h>

#ifndef _WIN32
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#else
#include <windows.h>
#endif

static void sleep_ms(unsigned ms) {
#ifdef _WIN32
	Sleep(ms);
#else
	struct timespec ts;
	ts.tv_sec = (time_t)(ms / 1000u);
	ts.tv_nsec = (long)((ms % 1000u) * 1000000u);
	nanosleep(&ts, NULL);
#endif
}

static void test_single_process_reliable_and_loss(void) {
	csg_mem_pipe_t pipe;
	csg_mem_endpoint_t ep_c, ep_s;
	csg_socket_t sock_c, sock_s;
	csg_transport_t client, server;

	csg_transport_pair_single_process(&client, &server, &sock_c, &sock_s, &ep_c, &ep_s, &pipe);

	uint64_t now = 1000;
	csg_set_mock_clock_ms(now);

	/* Handshake */
	assert(csg_transport_connect(&client, &pipe.addr_b) == CSG_OK);
	for (int i = 0; i < 4; i++) {
		csg_transport_poll(&server, now);
		csg_transport_poll(&client, now);
	}
	assert(client.state == CSG_STATE_CONNECTED);
	assert(server.state == CSG_STATE_CONNECTED);
	assert(client.session_id != 0 && client.session_id == server.session_id);

	/* Enable 1-in-3 packet drop on client->server path and verify retransmit recovery */
	pipe.a_to_b.drop_every_n = 3;

	for (int m = 0; m < 8; m++) {
		char msg[32];
		snprintf(msg, sizeof(msg), "hello-ordered-%d", m);
		assert(csg_transport_send(&client, CSG_CHAN_RELIABLE_ORDERED,
		                          (const uint8_t *)msg, strlen(msg)) == CSG_OK);
	}

	int received = 0;
	for (int step = 0; step < 60 && received < 8; step++) {
		now += 50;
		csg_set_mock_clock_ms(now);
		csg_transport_poll(&client, now);
		csg_transport_poll(&server, now);

		uint8_t out[128];
		csg_channel_t ch;
		int n;
		while ((n = csg_transport_recv(&server, out, sizeof(out) - 1, &ch)) > 0) {
			out[n] = '\0';
			char expected[32];
			snprintf(expected, sizeof(expected), "hello-ordered-%d", received);
			assert(strcmp((const char *)out, expected) == 0);
			assert(ch == CSG_CHAN_RELIABLE_ORDERED);
			received++;
		}
	}
	assert(received == 8);
	assert(pipe.a_to_b.dropped_count > 0);
	assert(client.stats.retransmits > 0);

	/* Disable drop and flush final ACKs before sending fragmented payload */
	pipe.a_to_b.drop_every_n = 0;
	for (int i = 0; i < 4; i++) {
		now += 10;
		csg_set_mock_clock_ms(now);
		csg_transport_poll(&server, now);
		csg_transport_poll(&client, now);
	}
	uint8_t big[5000];
	for (size_t i = 0; i < sizeof(big); i++) big[i] = (uint8_t)((i * 37u + 11u) & 0xFFu);

	assert(csg_transport_send(&client, CSG_CHAN_RELIABLE_ORDERED, big, sizeof(big)) == CSG_OK);
	uint8_t rx_big[6000];
	int got_big = 0;
	for (int step = 0; step < 20 && got_big == 0; step++) {
		now += 20;
		csg_set_mock_clock_ms(now);
		csg_transport_poll(&server, now);
		csg_transport_poll(&client, now);
		csg_channel_t ch;
		got_big = csg_transport_recv(&server, rx_big, sizeof(rx_big), &ch);
	}
	assert(got_big == (int)sizeof(big));
	assert(memcmp(big, rx_big, sizeof(big)) == 0);
	assert(server.stats.fragments_reassembled == 1);

	/* Keepalive PING/PONG */
	now += CSG_KEEPALIVE_MS + 100u;
	csg_set_mock_clock_ms(now);
	csg_transport_poll(&client, now);
	assert(client.stats.keepalives_sent >= 1);
	now += 15;
	csg_set_mock_clock_ms(now);
	csg_transport_poll(&server, now);
	csg_transport_poll(&client, now);

	/* Session resume with token rotation */
	uint8_t saved_token[CSG_RESUME_TOKEN_LEN];
	memcpy(saved_token, client.resume_token, sizeof(saved_token));
	uint32_t saved_sid = client.session_id;
	client.state = CSG_STATE_DISCONNECTED;

	assert(csg_transport_resume(&client, &pipe.addr_b, saved_sid, saved_token) == CSG_OK);
	for (int i = 0; i < 4; i++) {
		csg_transport_poll(&server, now);
		csg_transport_poll(&client, now);
	}
	assert(client.state == CSG_STATE_CONNECTED);
	assert(client.stats.sessions_resumed == 1);
	assert(server.stats.sessions_resumed == 1);
	assert(memcmp(saved_token, client.resume_token, sizeof(saved_token)) != 0);

	printf("[PASS] test_single_process_reliable_and_loss (dropped=%u retransmits=%llu)\n",
	       pipe.a_to_b.dropped_count, (unsigned long long)client.stats.retransmits);
}

static void test_udp_loopback(void) {
	csg_udp_sock_t udp_c, udp_s;
	csg_socket_t sock_c, sock_s;
	assert(csg_socket_open_udp(&sock_s, &udp_s, 0));
	assert(csg_socket_open_udp(&sock_c, &udp_c, 0));
	assert(sock_s.local_port(&sock_s) != 0);

	csg_transport_t client, server;
	csg_transport_init(&client, &sock_c, CSG_ROLE_CLIENT, 0x10102020ULL);
	csg_transport_init(&server, &sock_s, CSG_ROLE_SERVER, 0x30304040ULL);

	uint64_t now = 50000;
	csg_set_mock_clock_ms(now);
	csg_addr_t srv_addr = csg_addr_loopback(sock_s.local_port(&sock_s));
	assert(csg_transport_connect(&client, &srv_addr) == CSG_OK);

	for (int i = 0; i < 40 && client.state != CSG_STATE_CONNECTED; i++) {
		sleep_ms(2);
		now += 2;
		csg_set_mock_clock_ms(now);
		csg_transport_poll(&server, now);
		csg_transport_poll(&client, now);
	}
	assert(client.state == CSG_STATE_CONNECTED);
	assert(server.state == CSG_STATE_CONNECTED);

	/* Send fragmented message over real 127.0.0.1 UDP loopback */
	uint8_t payload[4200];
	for (size_t i = 0; i < sizeof(payload); i++) payload[i] = (uint8_t)(i ^ 0x5Au);
	assert(csg_transport_send(&client, CSG_CHAN_RELIABLE_ORDERED, payload, sizeof(payload)) == CSG_OK);

	uint8_t rx[5000];
	int got = 0;
	for (int i = 0; i < 40 && got == 0; i++) {
		sleep_ms(2);
		now += 2;
		csg_set_mock_clock_ms(now);
		csg_transport_poll(&server, now);
		csg_transport_poll(&client, now);
		csg_channel_t ch;
		got = csg_transport_recv(&server, rx, sizeof(rx), &ch);
	}
	assert(got == (int)sizeof(payload));
	assert(memcmp(payload, rx, sizeof(payload)) == 0);

	sock_c.close(&sock_c);
	sock_s.close(&sock_s);
	printf("[PASS] test_udp_loopback (port=%u bytes=%d)\n",
	       (unsigned)udp_s.bound_port, got);
}

static void pump_web_ws_frames(csg_web_sock_t *src, csg_web_sock_t *dst, bool masked) {
	uint8_t pkt[CSG_MAX_PACKET_SIZE];
	uint8_t ws_wire[CSG_MAX_PACKET_SIZE + 16];
	uint8_t decoded[CSG_MAX_PACKET_SIZE];
	int n;
	while ((n = csg_web_sock_pop_tx(src, pkt, sizeof(pkt))) > 0) {
		size_t wn = csg_ws_encode_binary(ws_wire, sizeof(ws_wire), pkt, (size_t)n,
		                                 masked, 0xA5B6C7D8u);
		assert(wn > (size_t)n);
		size_t consumed = 0;
		uint8_t opcode = 0;
		int dn = csg_ws_decode_frame(ws_wire, wn, decoded, sizeof(decoded), &consumed, &opcode);
		assert(dn == n);
		assert(consumed == wn);
		assert(opcode == 0x2u);
		assert(csg_web_sock_push_rx(dst, decoded, (size_t)dn));
	}
}

static void pump_web_wt_frames(csg_web_sock_t *src, csg_web_sock_t *dst) {
	uint8_t pkt[CSG_MAX_PACKET_SIZE];
	uint8_t wt_wire[CSG_MAX_PACKET_SIZE + 4];
	uint8_t decoded[CSG_MAX_PACKET_SIZE];
	int n;
	while ((n = csg_web_sock_pop_tx(src, pkt, sizeof(pkt))) > 0) {
		size_t wn = csg_wt_encode_frame(wt_wire, sizeof(wt_wire), pkt, (size_t)n);
		assert(wn == (size_t)n + 2u);
		size_t consumed = 0;
		int dn = csg_wt_decode_frame(wt_wire, wn, decoded, sizeof(decoded), &consumed);
		assert(dn == n);
		assert(consumed == wn);
		assert(csg_web_sock_push_rx(dst, decoded, (size_t)dn));
	}
}

static void test_web_transport_loopback(void) {
	for (int mode = 0; mode < 2; mode++) {
		csg_web_sock_t ws_c, ws_s;
		csg_socket_t sock_c, sock_s;
		csg_web_backend_t backend = (mode == 0) ? CSG_WEB_BACKEND_WEBSOCKET
		                                        : CSG_WEB_BACKEND_WEBTRANSPORT;
		csg_socket_init_web(&sock_c, &ws_c, backend, 1u);
		csg_socket_init_web(&sock_s, &ws_s, backend, 2u);

		csg_transport_t client, server;
		csg_transport_init(&client, &sock_c, CSG_ROLE_CLIENT, 0xAABBCCDDULL);
		csg_transport_init(&server, &sock_s, CSG_ROLE_SERVER, 0xEEFF0011ULL);

		uint64_t now = 80000;
		csg_set_mock_clock_ms(now);
		csg_addr_t srv = csg_addr_web(2u);
		assert(csg_transport_connect(&client, &srv) == CSG_OK);

		for (int i = 0; i < 6; i++) {
			if (mode == 0) {
				pump_web_ws_frames(&ws_c, &ws_s, true);
				csg_transport_poll(&server, now);
				pump_web_ws_frames(&ws_s, &ws_c, false);
				csg_transport_poll(&client, now);
			} else {
				pump_web_wt_frames(&ws_c, &ws_s);
				csg_transport_poll(&server, now);
				pump_web_wt_frames(&ws_s, &ws_c);
				csg_transport_poll(&client, now);
			}
		}
		assert(client.state == CSG_STATE_CONNECTED);
		assert(server.state == CSG_STATE_CONNECTED);

		const char *msg = (mode == 0) ? "over-websocket-binary" : "over-webtransport-stream";
		assert(csg_transport_send(&client, CSG_CHAN_RELIABLE_ORDERED,
		                          (const uint8_t *)msg, strlen(msg)) == CSG_OK);
		if (mode == 0) pump_web_ws_frames(&ws_c, &ws_s, true);
		else pump_web_wt_frames(&ws_c, &ws_s);
		csg_transport_poll(&server, now);

		uint8_t out[64];
		csg_channel_t ch;
		int n = csg_transport_recv(&server, out, sizeof(out) - 1, &ch);
		assert(n == (int)strlen(msg));
		out[n] = '\0';
		assert(strcmp((const char *)out, msg) == 0);
	}
	printf("[PASS] test_web_transport_loopback (websocket + webtransport)\n");
}

#ifndef _WIN32
static void test_split_process_udp(void) {
	int pfd[2];
	assert(pipe(pfd) == 0);

	pid_t pid = fork();
	assert(pid >= 0);

	if (pid == 0) {
		/* Child: remote server process */
		close(pfd[0]);
		csg_udp_sock_t udp_s;
		csg_socket_t sock_s;
		assert(csg_socket_open_udp(&sock_s, &udp_s, 0));
		uint16_t port = sock_s.local_port(&sock_s);
		assert(write(pfd[1], &port, sizeof(port)) == (ssize_t)sizeof(port));
		close(pfd[1]);

		csg_transport_t server;
		csg_transport_init(&server, &sock_s, CSG_ROLE_SERVER, 0x99887766ULL);
		uint64_t now = 1000;
		csg_set_mock_clock_ms(now);

		bool echoed = false;
		for (int i = 0; i < 200; i++) {
			sleep_ms(2);
			now += 2;
			csg_set_mock_clock_ms(now);
			csg_transport_poll(&server, now);
			uint8_t buf[256];
			csg_channel_t ch;
			int n = csg_transport_recv(&server, buf, sizeof(buf), &ch);
			if (n > 0) {
				assert(csg_transport_send(&server, ch, buf, (size_t)n) == CSG_OK);
				echoed = true;
			}
			if (echoed && server.in_flight == 0 && i > 10) break;
		}
		sock_s.close(&sock_s);
		_exit(echoed ? 0 : 1);
	}

	/* Parent: local UI client process */
	close(pfd[1]);
	uint16_t srv_port = 0;
	assert(read(pfd[0], &srv_port, sizeof(srv_port)) == (ssize_t)sizeof(srv_port));
	close(pfd[0]);

	csg_udp_sock_t udp_c;
	csg_socket_t sock_c;
	assert(csg_socket_open_udp(&sock_c, &udp_c, 0));

	csg_transport_t client;
	csg_transport_init(&client, &sock_c, CSG_ROLE_CLIENT, 0x11223344ULL);
	uint64_t now = 1000;
	csg_set_mock_clock_ms(now);

	csg_addr_t srv = csg_addr_loopback(srv_port);
	assert(csg_transport_connect(&client, &srv) == CSG_OK);

	const char *ping_msg = "split-process-ui-to-server";
	bool sent = false;
	uint8_t rx[256];
	int got = 0;

	for (int i = 0; i < 200 && got == 0; i++) {
		sleep_ms(2);
		now += 2;
		csg_set_mock_clock_ms(now);
		csg_transport_poll(&client, now);
		if (client.state == CSG_STATE_CONNECTED && !sent) {
			assert(csg_transport_send(&client, CSG_CHAN_RELIABLE_ORDERED,
			                          (const uint8_t *)ping_msg, strlen(ping_msg)) == CSG_OK);
			sent = true;
		}
		csg_channel_t ch;
		got = csg_transport_recv(&client, rx, sizeof(rx) - 1, &ch);
	}
	assert(got == (int)strlen(ping_msg));
	rx[got] = '\0';
	assert(strcmp((const char *)rx, ping_msg) == 0);

	/* Flush final ACK so child exits cleanly */
	csg_transport_poll(&client, now + 2);
	sock_c.close(&sock_c);

	int status = 0;
	assert(waitpid(pid, &status, 0) == pid);
	assert(WIFEXITED(status) && WEXITSTATUS(status) == 0);
	printf("[PASS] test_split_process_udp (child server port=%u)\n", (unsigned)srv_port);
}
#endif

static void test_pb_connect_wire(void) {
	csg_pb_start_cascade_req_t req;
	req.source = 1u;
	req.cascade_id = "casc-001";
	req.workspace_uri = "file:///home/dev/src/cantseegravity";
	req.requested_model = 42u;

	uint8_t pb[128];
	size_t pb_len = csg_pb_encode_start_cascade_req(pb, sizeof(pb), &req);
	assert(pb_len > 20u);

	uint8_t env[140];
	size_t env_len = csg_connect_encode_envelope(env, sizeof(env), 0x00u, pb, pb_len);
	assert(env_len == pb_len + CSG_CONNECT_ENVELOPE_SIZE);

	uint8_t flags = 0xFFu;
	const uint8_t *payload = NULL;
	size_t plen = 0;
	assert(csg_connect_decode_envelope(env, env_len, &flags, &payload, &plen));
	assert(flags == 0x00u && plen == pb_len);

	csg_pb_reader_t r;
	csg_pb_reader_init(&r, payload, plen);
	uint32_t fnum = 0;
	csg_pb_wire_type_t wt = CSG_PB_WIRE_VARINT;
	uint64_t val = 0;
	assert(csg_pb_read_tag(&r, &fnum, &wt) && fnum == 4u && wt == CSG_PB_WIRE_VARINT);
	assert(csg_pb_read_varint(&r, &val) && val == 1u);
	assert(csg_pb_read_tag(&r, &fnum, &wt) && fnum == 7u && wt == CSG_PB_WIRE_LEN);
	const uint8_t *sptr = NULL;
	size_t slen = 0;
	assert(csg_pb_read_bytes(&r, &sptr, &slen) && slen == 8u && memcmp(sptr, "casc-001", 8u) == 0);
	printf("[PASS] test_pb_connect_wire (pb=%zuB env=%zuB)\n", pb_len, env_len);
}

int main(void) {
	test_pb_connect_wire();
	test_single_process_reliable_and_loss();
	test_udp_loopback();
	test_web_transport_loopback();
#ifndef _WIN32
	test_split_process_udp();
#endif
	printf("All transport tests passed.\n");
	return 0;
}
