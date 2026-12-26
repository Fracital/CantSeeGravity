#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif

#include "net/csg_knwp2.h"
#include "net/csg_socket.h"
#include "net/csg_transport.h"

#undef NDEBUG
#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>
#include <time.h>

static uint64_t now_ns(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000000000ULL + (uint64_t)ts.tv_nsec;
}

static void test_transport_csprng_and_mixed_channels(void) {
    /* 1. Verify two sessions initialized with the same seed produce distinct CSPRNG nonces/tokens. */
    csg_mem_pipe_t pipe1, pipe2;
    csg_mem_endpoint_t ep_c1, ep_s1, ep_c2, ep_s2;
    csg_socket_t sock_c1, sock_s1, sock_c2, sock_s2;
    csg_transport_t c1, s1, c2, s2;

    csg_transport_pair_single_process(&c1, &s1, &sock_c1, &sock_s1, &ep_c1, &ep_s1, &pipe1);
    csg_transport_pair_single_process(&c2, &s2, &sock_c2, &sock_s2, &ep_c2, &ep_s2, &pipe2);

    uint64_t now = 2000;
    csg_set_mock_clock_ms(now);
    assert(csg_transport_connect(&c1, &pipe1.addr_b) == CSG_OK);
    assert(csg_transport_connect(&c2, &pipe2.addr_b) == CSG_OK);
    for (int i = 0; i < 4; i++) {
        csg_transport_poll(&s1, now);
        csg_transport_poll(&c1, now);
        csg_transport_poll(&s2, now);
        csg_transport_poll(&c2, now);
    }
    assert(c1.state == CSG_STATE_CONNECTED && s1.state == CSG_STATE_CONNECTED);
    assert(c2.state == CSG_STATE_CONNECTED && s2.state == CSG_STATE_CONNECTED);
    assert(memcmp(c1.client_nonce, c2.client_nonce, CSG_NONCE_LEN) != 0);
    assert(memcmp(c1.resume_token, c2.resume_token, CSG_RESUME_TOKEN_LEN) != 0);

    /* 2. Verify RELIABLE_ORDERED does NOT deadlock when interleaved with UNRELIABLE
     * and RELIABLE_UNORDERED traffic (fixes P0-2 head-of-line deadlock). */
    const int k_ordered = 16;
    int got_ordered = 0;
    int got_other = 0;
    for (int i = 0; i < k_ordered; i++) {
        char umsg[48];
        char omsg[48];
        snprintf(umsg, sizeof(umsg), "unreliable-presence-%d", i);
        snprintf(omsg, sizeof(omsg), "ordered-chat-turn-%d", i);
        assert(csg_transport_send(&c1, CSG_CHAN_UNRELIABLE,
                                  (const uint8_t *)umsg, strlen(umsg)) == CSG_OK);
        if ((i % 2) == 0) {
            assert(csg_transport_send(&c1, CSG_CHAN_RELIABLE_UNORDERED,
                                      (const uint8_t *)umsg, strlen(umsg)) == CSG_OK);
        }
        assert(csg_transport_send(&c1, CSG_CHAN_RELIABLE_ORDERED,
                                  (const uint8_t *)omsg, strlen(omsg)) == CSG_OK);

        now += 10;
        csg_set_mock_clock_ms(now);
        csg_transport_poll(&s1, now);
        csg_transport_poll(&c1, now);

        uint8_t out[256];
        csg_channel_t ch;
        int n;
        while ((n = csg_transport_recv(&s1, out, sizeof(out) - 1, &ch)) > 0) {
            out[n] = '\0';
            if (ch == CSG_CHAN_RELIABLE_ORDERED) {
                char expected[48];
                snprintf(expected, sizeof(expected), "ordered-chat-turn-%d", got_ordered);
                assert(strcmp((const char *)out, expected) == 0);
                got_ordered++;
            } else {
                got_other++;
            }
        }
    }

    for (int step = 0; step < 30 && got_ordered < k_ordered; step++) {
        now += 20;
        csg_set_mock_clock_ms(now);
        csg_transport_poll(&s1, now);
        csg_transport_poll(&c1, now);

        uint8_t out[256];
        csg_channel_t ch;
        int n;
        while ((n = csg_transport_recv(&s1, out, sizeof(out) - 1, &ch)) > 0) {
            out[n] = '\0';
            if (ch == CSG_CHAN_RELIABLE_ORDERED) {
                char expected[48];
                snprintf(expected, sizeof(expected), "ordered-chat-turn-%d", got_ordered);
                assert(strcmp((const char *)out, expected) == 0);
                got_ordered++;
            } else {
                got_other++;
            }
        }
    }
    assert(got_ordered == k_ordered);
    assert(got_other > 0);

    /* 3. Verify initial ordered packet reordering: drop packet 1 (seq 1) so packet 2
     * arrives first, then retransmit packet 1 and confirm strict 1-before-2 delivery. */
    csg_mem_pipe_t pipe3;
    csg_mem_endpoint_t ep_c3, ep_s3;
    csg_socket_t sock_c3, sock_s3;
    csg_transport_t c3, s3;
    csg_transport_pair_single_process(&c3, &s3, &sock_c3, &sock_s3, &ep_c3, &ep_s3, &pipe3);
    now = 9000;
    csg_set_mock_clock_ms(now);
    assert(csg_transport_connect(&c3, &pipe3.addr_b) == CSG_OK);
    for (int i = 0; i < 4; i++) {
        csg_transport_poll(&s3, now);
        csg_transport_poll(&c3, now);
    }
    assert(c3.state == CSG_STATE_CONNECTED && s3.state == CSG_STATE_CONNECTED);

    /* Drop the very first ordered packet (drop_every_n=1 for pkt 1 only), let pkt 2 arrive first. */
    pipe3.a_to_b.drop_every_n = 1;
    assert(csg_transport_send(&c3, CSG_CHAN_RELIABLE_ORDERED, (const uint8_t *)"ord-first", 9) == CSG_OK);
    pipe3.a_to_b.drop_every_n = 0;
    assert(csg_transport_send(&c3, CSG_CHAN_RELIABLE_ORDERED, (const uint8_t *)"ord-second", 10) == CSG_OK);

    /* Poll server immediately: pkt 2 arrives first and MUST be buffered, not delivered ahead of pkt 1. */
    csg_transport_poll(&s3, now);
    {
        uint8_t early[64];
        csg_channel_t ch;
        assert(csg_transport_recv(&s3, early, sizeof(early), &ch) == 0);
    }

    /* Advance past RTO so pkt 1 retransmits, then confirm strict order: ord-first, ord-second. */
    int got_reord = 0;
    const char *want_reord[2] = { "ord-first", "ord-second" };
    for (int step = 0; step < 20 && got_reord < 2; step++) {
        now += 50;
        csg_set_mock_clock_ms(now);
        csg_transport_poll(&c3, now);
        csg_transport_poll(&s3, now);
        uint8_t out[64];
        csg_channel_t ch;
        int n;
        while ((n = csg_transport_recv(&s3, out, sizeof(out) - 1, &ch)) > 0) {
            out[n] = '\0';
            assert(ch == CSG_CHAN_RELIABLE_ORDERED);
            assert(strcmp((const char *)out, want_reord[got_reord]) == 0);
            got_reord++;
        }
    }
    assert(got_reord == 2);

    /* 4. Verify mixed-version interop: a legacy peer sending CSG_FLAG_ORDERED with
     * the 2-byte per-channel ordered seq prefix (but omitting CSG_FLAG_ORDERED_SEQ)
     * is decoded cleanly in strict order. */
    {
        uint8_t leg_payload[2 + 12];
        csg_put_u16(leg_payload, 3u); /* next ordered seq after ord-first(1) & ord-second(2) */
        memcpy(leg_payload + 2, "legacy-peer!", 12);
        csg_header_t lhdr;
        memset(&lhdr, 0, sizeof(lhdr));
        lhdr.magic = CSG_PROTO_MAGIC;
        lhdr.version = CSG_PROTO_VERSION;
        lhdr.type = CSG_PKT_DATA;
        lhdr.flags = (uint8_t)(CSG_FLAG_RELIABLE | CSG_FLAG_ORDERED); /* no CSG_FLAG_ORDERED_SEQ */
        lhdr.channel = CSG_CHAN_RELIABLE_ORDERED;
        lhdr.session_id = s3.session_id;
        lhdr.seq = 99u; /* intentionally different transport seq */
        lhdr.window = CSG_WINDOW_MAX;
        lhdr.payload_len = (uint16_t)sizeof(leg_payload);
        uint8_t lwire[CSG_MAX_PACKET_SIZE];
        size_t lwn = csg_proto_encode(lwire, sizeof(lwire), &lhdr, leg_payload);
        assert(lwn > 0u);
        assert(sock_c3.send_dgram(&sock_c3, &pipe3.addr_b, lwire, lwn) > 0);
        csg_transport_poll(&s3, now + 10);
        uint8_t lout[64];
        csg_channel_t lch;
        int ln = csg_transport_recv(&s3, lout, sizeof(lout) - 1, &lch);
        assert(ln == 12);
        lout[ln] = '\0';
        assert(lch == CSG_CHAN_RELIABLE_ORDERED);
        assert(strcmp((const char *)lout, "legacy-peer!") == 0);
    }

    printf("[PASS] transport_csprng_and_mixed_channels (ordered=%d/%d, mixed_other=%d, initial_reorder=2/2, legacy_interop=ok)\n",
           got_ordered, k_ordered, got_other);
}

static void test_knwp2_cap_delta_tans_and_bench(void) {
    static csg_net_knwp2_ctx_t tx, rx;
    csg_net_knwp2_init(&tx, KNWP2_PROFILE_WEBSOCKET);
    csg_net_knwp2_init(&rx, KNWP2_PROFILE_WEBSOCKET);

    /* 1. Capability negotiation handshake ("K2" magic, 6 bytes) */
    uint8_t cap[KNWP2_WIRE_CAP_SIZE];
    uint8_t ack[KNWP2_WIRE_CAP_SIZE];
    int n_cap = csg_net_knwp2_negotiate_cap(&tx, cap, sizeof(cap));
    assert(n_cap == (int)KNWP2_WIRE_CAP_SIZE);
    assert(knwp2_wire_is_magic(cap, (size_t)n_cap) == 1);

    int n_ack = csg_net_knwp2_accept_cap(&rx, cap, (size_t)n_cap, ack, sizeof(ack));
    assert(n_ack == (int)KNWP2_WIRE_CAP_SIZE);
    assert(rx.negotiated == 1u);

    int n_done = csg_net_knwp2_accept_cap(&tx, ack, (size_t)n_ack, NULL, 0);
    assert(n_done == (int)KNWP2_WIRE_CAP_SIZE);
    assert(tx.negotiated == 1u);

    /* 2. Build realistic CantSeeGravity streaming JSON state frames (200 turns/ticks)
     * simulating live chat/sync/presence updates over the wire. */
    const uint32_t k_frames = 200u;
    uint8_t raw_buf[2048];
    uint8_t wire_buf[4096];
    uint8_t dec_buf[2048];

    size_t total_raw_bytes = 0;
    size_t total_wire_bytes = 0;
    uint64_t enc_ns_total = 0;
    uint64_t dec_ns_total = 0;

    for (uint32_t seq = 1u; seq <= k_frames; seq++) {
        int raw_len = snprintf(
            (char *)raw_buf, sizeof(raw_buf),
            "{\"type\":\"chat_state_sync\",\"conversationId\":\"c83b9aa3-e36d-495d-989c-24b829f94229\","
            "\"workspace\":\"/home/dev/src/cantseegravity\",\"branch\":\"main\",\"model\":\"claude-opus-4-6\","
            "\"mode\":\"agent\",\"seq\":%u,\"tokens\":%u,\"scrollY\":%u,"
            "\"activeTab\":\"c83b9aa3-e36d-495d-989c-24b829f94229\","
            "\"status\":\"streaming\",\"chunk\":\"Applying KNWP2 binary delta + 4-way tANS wire codec step %03u\"}",
            seq, 1200u + seq * 4u, 420u + (seq % 12u) * 8u, seq
        );
        assert(raw_len > 0 && (size_t)raw_len < sizeof(raw_buf));

        int force_kf = (seq == 1u);
        uint64_t t0 = now_ns();
        int wlen = csg_net_knwp2_encode_frame(&tx, seq, raw_buf, (size_t)raw_len, force_kf,
                                              wire_buf, sizeof(wire_buf));
        uint64_t t1 = now_ns();
        assert(wlen > (int)CSG_KNWP2_HDR_SIZE);

        size_t out_len = 0;
        uint32_t out_seq = 0;
        int dropped = 0;
        uint64_t t2 = now_ns();
        int drc = csg_net_knwp2_decode_frame(&rx, wire_buf, (size_t)wlen,
                                             dec_buf, sizeof(dec_buf),
                                             &out_len, &out_seq, &dropped);
        uint64_t t3 = now_ns();
        assert(drc == wlen);
        assert(dropped == 0);
        assert(out_seq == seq);
        assert(out_len == (size_t)raw_len);
        assert(memcmp(dec_buf, raw_buf, (size_t)raw_len) == 0);

        total_raw_bytes += (size_t)raw_len;
        total_wire_bytes += (size_t)wlen;
        enc_ns_total += (t1 - t0);
        dec_ns_total += (t3 - t2);
    }

    /* 3. Verify monotonic stale-frame drop (replaying seq 200 and stale seq 150) */
    size_t stale_len = 0;
    uint32_t stale_seq = 0;
    int dropped = 0;
    int stale_rc = csg_net_knwp2_decode_frame(&rx, wire_buf, (size_t)CSG_KNWP2_HDR_SIZE + 8u,
                                              dec_buf, sizeof(dec_buf),
                                              &stale_len, &stale_seq, &dropped);
    assert(stale_rc == 0 && dropped == 1 && stale_seq == k_frames);
    assert(rx.stale_dropped == 1u);

    double avg_raw = (double)total_raw_bytes / (double)k_frames;
    double avg_wire = (double)total_wire_bytes / (double)k_frames;
    double ratio = (double)total_raw_bytes / (double)total_wire_bytes;
    double saved_pct = (1.0 - (double)total_wire_bytes / (double)total_raw_bytes) * 100.0;
    double avg_enc_us = ((double)enc_ns_total / (double)k_frames) / 1000.0;
    double avg_dec_us = ((double)dec_ns_total / (double)k_frames) / 1000.0;

    assert(total_wire_bytes < total_raw_bytes);

    printf("[PASS] knwp2_delta_tans_bench (%u frames, simd_caps=0x%x, abi=%u)\n",
           k_frames, knwp2_simd_caps(), knwp2_abi_version());
    printf("  raw_json_total=%zu B (%.2f B/frame)\n", total_raw_bytes, avg_raw);
    printf("  knwp2_wire_total=%zu B (%.2f B/frame)\n", total_wire_bytes, avg_wire);
    printf("  compression_ratio=%.2fx (wire_reduction=%.1f%%)\n", ratio, saved_pct);
    printf("  encode_avg=%.2f us/frame, decode_avg=%.2f us/frame, stale_dropped=%llu\n",
           avg_enc_us, avg_dec_us, (unsigned long long)rx.stale_dropped);
}

int main(void) {
    test_transport_csprng_and_mixed_channels();
    test_knwp2_cap_delta_tans_and_bench();
    return 0;
}
