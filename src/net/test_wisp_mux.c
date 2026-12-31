#include "net/csg_wisp_mux.h"

#undef NDEBUG
#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static void test_all_packet_types_and_interleaving(void) {
	csg_wisp_mux_t client;
	csg_wisp_mux_t server;
	uint8_t frame[CSG_WISP_MAX_FRAME_SIZE];
	size_t frame_len = 0u;
	csg_wisp_event_t ev;
	const csg_wisp_stream_t *s1;
	const csg_wisp_stream_t *s2;

	csg_wisp_mux_init(&client, 4u, 0u);
	csg_wisp_mux_init(&server, 4u, 0u);

	/* 1. INFO frame on stream 0 (version/extension advertisement). */
	{
		const uint8_t info_msg[] = { 0x01u, 0x02u, 'w', 'i', 's', 'p', '1' };
		assert(csg_wisp_mux_send_info(&server, info_msg, sizeof(info_msg),
		                              frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
		assert(frame[0] == CSG_WISP_PKT_INFO);
		assert(csg_wisp_get_u32le(frame + 1) == CSG_WISP_STREAM_GLOBAL);
		assert(csg_wisp_mux_recv(&client, frame, frame_len, &ev) == CSG_WISP_OK);
		assert(ev.type == CSG_WISP_PKT_INFO);
		assert(ev.stream_id == CSG_WISP_STREAM_GLOBAL);
		assert(ev.info_len == sizeof(info_msg));
		assert(memcmp(ev.info, info_msg, sizeof(info_msg)) == 0);
		assert(client.info_rx == 1u);
		assert(server.info_tx == 1u);
	}

	/* 2. Global CONTINUE frame announcing initial per-stream send credit (2 packets). */
	assert(csg_wisp_mux_send_continue(&server, CSG_WISP_STREAM_GLOBAL, 2u,
	                                  frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
	assert(frame[0] == CSG_WISP_PKT_CONTINUE);
	assert(frame_len == 9u);
	assert(csg_wisp_mux_recv(&client, frame, frame_len, &ev) == CSG_WISP_OK);
	assert(ev.type == CSG_WISP_PKT_CONTINUE);
	assert(ev.continue_credits == 2u);
	assert(client.has_global_continue);
	assert(client.peer_initial_credits == 2u);

	/* 3. Open stream 1 (OAuth TLS/H2) and stream 2 (Browser SSH-2.0 PTY). */
	{
		const char oauth_host[] = "oauth2.googleapis.com";
		const char ssh_host[] = "devbox.internal";

		assert(csg_wisp_mux_open(&client, CSG_WISP_STREAM_OAUTH_H2,
		                         CSG_WISP_STREAM_TCP, CSG_WISP_ROLE_OAUTH_H2,
		                         oauth_host, strlen(oauth_host), 443u,
		                         frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
		assert(frame[0] == CSG_WISP_PKT_CONNECT);
		assert(csg_wisp_get_u32le(frame + 1) == CSG_WISP_STREAM_OAUTH_H2);
		assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
		assert(ev.type == CSG_WISP_PKT_CONNECT);
		assert(ev.stream_id == CSG_WISP_STREAM_OAUTH_H2);
		assert(ev.connect.stream_type == CSG_WISP_STREAM_TCP);
		assert(ev.connect.dest_port == 443u);
		assert(ev.connect.host_len == strlen(oauth_host));
		assert(memcmp(ev.connect.host, oauth_host, ev.connect.host_len) == 0);

		assert(csg_wisp_mux_open(&client, CSG_WISP_STREAM_SSH_PTY,
		                         CSG_WISP_STREAM_TCP, CSG_WISP_ROLE_SSH_PTY,
		                         ssh_host, strlen(ssh_host), 22u,
		                         frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
		assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
		assert(ev.type == CSG_WISP_PKT_CONNECT);
		assert(ev.stream_id == CSG_WISP_STREAM_SSH_PTY);
		assert(ev.connect.dest_port == 22u);
		assert(memcmp(ev.connect.host, ssh_host, ev.connect.host_len) == 0);
	}

	assert(csg_wisp_mux_active_streams(&client) == 2u);
	assert(csg_wisp_mux_active_streams(&server) == 2u);

	/* Server gives itself send credits for reply path on both streams. */
	assert(csg_wisp_mux_send_continue(&client, CSG_WISP_STREAM_OAUTH_H2, 4u,
	                                  frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
	assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
	assert(csg_wisp_mux_send_continue(&client, CSG_WISP_STREAM_SSH_PTY, 4u,
	                                  frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
	assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);

	/* 4. Interleave DATA packets across stream 1 (TLS/H2) and stream 2 (SSH-2.0 PTY). */
	{
		const uint8_t h2_preface[] = "PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n";
		const uint8_t ssh_banner[] = "SSH-2.0-CSG_Browser_PTY\r\n";
		const uint8_t h2_settings[] = { 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0x00, 0x00 };
		const uint8_t ssh_pty_cmd[] = "uname -a\n";

		/* Interleave: S1, S2, S1, S2 */
		assert(csg_wisp_mux_send_data(&client, CSG_WISP_STREAM_OAUTH_H2,
		                              h2_preface, sizeof(h2_preface) - 1u,
		                              frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
		assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
		assert(ev.type == CSG_WISP_PKT_DATA && ev.stream_id == CSG_WISP_STREAM_OAUTH_H2);
		assert(memcmp(ev.data, h2_preface, ev.data_len) == 0);

		assert(csg_wisp_mux_send_data(&client, CSG_WISP_STREAM_SSH_PTY,
		                              ssh_banner, sizeof(ssh_banner) - 1u,
		                              frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
		assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
		assert(ev.type == CSG_WISP_PKT_DATA && ev.stream_id == CSG_WISP_STREAM_SSH_PTY);
		assert(memcmp(ev.data, ssh_banner, ev.data_len) == 0);

		assert(csg_wisp_mux_send_data(&client, CSG_WISP_STREAM_OAUTH_H2,
		                              h2_settings, sizeof(h2_settings),
		                              frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
		assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
		assert(ev.stream_id == CSG_WISP_STREAM_OAUTH_H2);
		assert(ev.data_len == sizeof(h2_settings));

		assert(csg_wisp_mux_send_data(&client, CSG_WISP_STREAM_SSH_PTY,
		                              ssh_pty_cmd, sizeof(ssh_pty_cmd) - 1u,
		                              frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
		assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
		assert(ev.stream_id == CSG_WISP_STREAM_SSH_PTY);
		assert(memcmp(ev.data, ssh_pty_cmd, ev.data_len) == 0);
	}

	/* 5. Backpressure: both streams exhausted their 2-packet credit window. */
	s1 = csg_wisp_mux_find_stream(&client, CSG_WISP_STREAM_OAUTH_H2);
	s2 = csg_wisp_mux_find_stream(&client, CSG_WISP_STREAM_SSH_PTY);
	assert(s1 != NULL && s1->tx_credits == 0u);
	assert(s2 != NULL && s2->tx_credits == 0u);

	{
		const uint8_t blocked_msg[] = "blocked";
		assert(csg_wisp_mux_send_data(&client, CSG_WISP_STREAM_OAUTH_H2,
		                              blocked_msg, sizeof(blocked_msg) - 1u,
		                              frame, sizeof(frame), &frame_len) == CSG_WISP_ERR_NO_CREDIT);
		assert(s1->tx_backpressure_hits == 1u);

		/* Server consumes 2 packets on stream 1 and emits CONTINUE. */
		assert(csg_wisp_mux_consume_rx(&server, CSG_WISP_STREAM_OAUTH_H2, 2u,
		                               frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
		assert(csg_wisp_mux_recv(&client, frame, frame_len, &ev) == CSG_WISP_OK);
		assert(ev.type == CSG_WISP_PKT_CONTINUE);
		assert(ev.stream_id == CSG_WISP_STREAM_OAUTH_H2);
		assert(ev.continue_credits == 4u);
		assert(s1->tx_credits == 4u);

		/* Stream 1 can send again while stream 2 remains backpressured. */
		assert(csg_wisp_mux_send_data(&client, CSG_WISP_STREAM_OAUTH_H2,
		                              blocked_msg, sizeof(blocked_msg) - 1u,
		                              frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
		assert(csg_wisp_mux_send_data(&client, CSG_WISP_STREAM_SSH_PTY,
		                              blocked_msg, sizeof(blocked_msg) - 1u,
		                              frame, sizeof(frame), &frame_len) == CSG_WISP_ERR_NO_CREDIT);
	}

	/* 6. Close stream 2 voluntarily; verify stream 1 stays open. */
	assert(csg_wisp_mux_close(&client, CSG_WISP_STREAM_SSH_PTY,
	                          CSG_WISP_CLOSE_VOLUNTARY,
	                          frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
	assert(frame[0] == CSG_WISP_PKT_CLOSE);
	assert(frame_len == 6u);
	assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
	assert(ev.type == CSG_WISP_PKT_CLOSE);
	assert(ev.stream_id == CSG_WISP_STREAM_SSH_PTY);
	assert(ev.close_reason == CSG_WISP_CLOSE_VOLUNTARY);
	assert(csg_wisp_mux_active_streams(&client) == 1u);
	assert(csg_wisp_mux_active_streams(&server) == 1u);

	/* Closed stream rejects further DATA sends. */
	{
		const uint8_t post_close[] = "nope";
		assert(csg_wisp_mux_send_data(&client, CSG_WISP_STREAM_SSH_PTY,
		                              post_close, sizeof(post_close) - 1u,
		                              frame, sizeof(frame), &frame_len) == CSG_WISP_ERR_STREAM_CLOSED);
	}

	/* Close stream 1 too. */
	assert(csg_wisp_mux_close(&server, CSG_WISP_STREAM_OAUTH_H2,
	                          CSG_WISP_CLOSE_TIMEOUT,
	                          frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
	assert(csg_wisp_mux_recv(&client, frame, frame_len, &ev) == CSG_WISP_OK);
	assert(csg_wisp_mux_active_streams(&client) == 0u);
	assert(csg_wisp_mux_active_streams(&server) == 0u);

	printf("[PASS] test_all_packet_types_and_interleaving\n");
}

static void test_rx_flow_control_violation(void) {
	csg_wisp_mux_t server;
	uint8_t frame[128];
	size_t frame_len = 0u;
	csg_wisp_event_t ev;
	const uint8_t connect_payload[] = { CSG_WISP_STREAM_TCP, 0x16, 0x00, 's', 's', 'h', '1' };
	const uint8_t data_payload[] = { 'A', 'B', 'C' };

	/* Strict 2-packet receive window. */
	csg_wisp_mux_init(&server, 2u, 2u);
	assert(csg_wisp_encode_frame(CSG_WISP_PKT_CONNECT, 2u,
	                             connect_payload, sizeof(connect_payload),
	                             frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
	assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);

	assert(csg_wisp_encode_frame(CSG_WISP_PKT_DATA, 2u,
	                             data_payload, sizeof(data_payload),
	                             frame, sizeof(frame), &frame_len) == CSG_WISP_OK);
	assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
	assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
	/* Third packet without consuming must be rejected with FLOW_CONTROL. */
	assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_ERR_FLOW_CONTROL);
	assert(csg_wisp_mux_find_stream(&server, 2u)->rx_flow_violations == 1u);

	/* Consuming 1 packet restores 1 credit. */
	assert(csg_wisp_mux_consume_rx(&server, 2u, 1u, NULL, 0u, NULL) == CSG_WISP_OK);
	assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_OK);
	assert(csg_wisp_mux_recv(&server, frame, frame_len, &ev) == CSG_WISP_ERR_FLOW_CONTROL);

	printf("[PASS] test_rx_flow_control_violation\n");
}

static void test_malformed_frames_and_bounds(void) {
	csg_wisp_mux_t mux;
	csg_wisp_frame_t decoded;
	csg_wisp_event_t ev;
	uint8_t buf[CSG_WISP_MAX_FRAME_SIZE + 16u];
	size_t out_len = 0u;

	csg_wisp_mux_init(&mux, 4u, 4u);

	/* Truncated header (< 5 bytes). */
	assert(csg_wisp_decode_frame(buf, 0u, &decoded) == CSG_WISP_ERR_TRUNCATED);
	assert(csg_wisp_decode_frame(buf, 4u, &decoded) == CSG_WISP_ERR_TRUNCATED);

	/* Unknown packet type. */
	memset(buf, 0, 16u);
	buf[0] = 0xFFu;
	assert(csg_wisp_mux_recv(&mux, buf, 5u, &ev) == CSG_WISP_ERR_BAD_TYPE);

	/* CONNECT on stream 0. */
	buf[0] = CSG_WISP_PKT_CONNECT;
	csg_wisp_put_u32le(buf + 1, 0u);
	buf[5] = CSG_WISP_STREAM_TCP;
	csg_wisp_put_u16le(buf + 6, 443u);
	buf[8] = 'a';
	assert(csg_wisp_mux_recv(&mux, buf, 9u, &ev) == CSG_WISP_ERR_BAD_STREAM_ID);

	/* CONNECT too short (missing hostname). */
	csg_wisp_put_u32le(buf + 1, 1u);
	assert(csg_wisp_mux_recv(&mux, buf, 8u, &ev) == CSG_WISP_ERR_BAD_LENGTH);

	/* CONNECT invalid stream type. */
	buf[5] = 0x09u;
	assert(csg_wisp_mux_recv(&mux, buf, 9u, &ev) == CSG_WISP_ERR_BAD_STREAM_TYPE);

	/* CONNECT port 0. */
	buf[5] = CSG_WISP_STREAM_TCP;
	csg_wisp_put_u16le(buf + 6, 0u);
	assert(csg_wisp_mux_recv(&mux, buf, 9u, &ev) == CSG_WISP_ERR_BAD_PORT);

	/* CONNECT hostname with control character. */
	csg_wisp_put_u16le(buf + 6, 443u);
	buf[8] = '\n';
	assert(csg_wisp_mux_recv(&mux, buf, 9u, &ev) == CSG_WISP_ERR_BAD_HOST);

	/* CONTINUE wrong length (3 bytes and 5 bytes). */
	buf[0] = CSG_WISP_PKT_CONTINUE;
	csg_wisp_put_u32le(buf + 1, 0u);
	assert(csg_wisp_mux_recv(&mux, buf, 8u, &ev) == CSG_WISP_ERR_BAD_LENGTH);
	assert(csg_wisp_mux_recv(&mux, buf, 10u, &ev) == CSG_WISP_ERR_BAD_LENGTH);

	/* CLOSE wrong stream id and wrong payload length. */
	buf[0] = CSG_WISP_PKT_CLOSE;
	csg_wisp_put_u32le(buf + 1, 0u);
	buf[5] = CSG_WISP_CLOSE_VOLUNTARY;
	assert(csg_wisp_mux_recv(&mux, buf, 6u, &ev) == CSG_WISP_ERR_BAD_STREAM_ID);
	csg_wisp_put_u32le(buf + 1, 1u);
	assert(csg_wisp_mux_recv(&mux, buf, 5u, &ev) == CSG_WISP_ERR_BAD_LENGTH);
	assert(csg_wisp_mux_recv(&mux, buf, 7u, &ev) == CSG_WISP_ERR_BAD_LENGTH);

	/* INFO on non-zero stream id. */
	buf[0] = CSG_WISP_PKT_INFO;
	csg_wisp_put_u32le(buf + 1, 1u);
	assert(csg_wisp_mux_recv(&mux, buf, 5u, &ev) == CSG_WISP_ERR_BAD_STREAM_ID);

	/* DATA on stream 0 and on unknown stream. */
	buf[0] = CSG_WISP_PKT_DATA;
	csg_wisp_put_u32le(buf + 1, 0u);
	assert(csg_wisp_mux_recv(&mux, buf, 8u, &ev) == CSG_WISP_ERR_BAD_STREAM_ID);
	csg_wisp_put_u32le(buf + 1, 99u);
	assert(csg_wisp_mux_recv(&mux, buf, 8u, &ev) == CSG_WISP_ERR_NO_SUCH_STREAM);

	/* Oversized payload rejected on encode and decode. */
	assert(csg_wisp_encode_frame(CSG_WISP_PKT_DATA, 1u, buf,
	                             CSG_WISP_MAX_PAYLOAD + 1u,
	                             buf, sizeof(buf), &out_len) == CSG_WISP_ERR_BAD_LENGTH);
	assert(csg_wisp_decode_frame(buf, CSG_WISP_HEADER_SIZE + CSG_WISP_MAX_PAYLOAD + 1u,
	                             &decoded) == CSG_WISP_ERR_BAD_LENGTH);

	/* Encode buffer too small. */
	assert(csg_wisp_encode_frame(CSG_WISP_PKT_DATA, 1u, (const uint8_t *)"abc", 3u,
	                             buf, 7u, &out_len) == CSG_WISP_ERR_BUF_TOO_SMALL);

	assert(mux.malformed_rx == 14u);
	printf("[PASS] test_malformed_frames_and_bounds\n");
}

int main(void) {
	test_all_packet_types_and_interleaving();
	test_rx_flow_control_violation();
	test_malformed_frames_and_bounds();
	printf("ALL WISP MUX TESTS PASSED\n");
	return 0;
}
