#if !defined(_WIN32) && !defined(CSG_WASM) && !defined(__EMSCRIPTEN__)
#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif
#endif

#include "csg_transport.h"

#include <string.h>

#if defined(__linux__) && !defined(CSG_WASM) && !defined(__EMSCRIPTEN__)
#include <errno.h>
#include <fcntl.h>
#include <sys/random.h>
#include <unistd.h>
#elif (defined(__APPLE__) || defined(__unix__)) && !defined(CSG_WASM) && !defined(__EMSCRIPTEN__)
#include <fcntl.h>
#include <unistd.h>
#endif

#if defined(CSG_WASM) || defined(__EMSCRIPTEN__)
/* Fallback PRNG used only in WASM builds without OS CSPRNG. */
static uint64_t xorshift64(uint64_t *s) {
	uint64_t x = *s ? *s : 0x9E3779B97F4A7C15ULL;
	x ^= x << 13;
	x ^= x >> 7;
	x ^= x << 17;
	*s = x;
	return x;
}
#endif

#if !defined(CSG_WASM) && !defined(__EMSCRIPTEN__)
static bool os_csprng_fill(uint8_t *dst, size_t n) {
#if defined(__linux__)
	size_t off = 0;
	while (off < n) {
		ssize_t r = getrandom(dst + off, n - off, 0);
		if (r > 0) {
			off += (size_t)r;
			continue;
		}
		if (r < 0 && errno == EINTR) continue;
		break;
	}
	if (off == n) return true;
	int fd = open("/dev/urandom", O_RDONLY);
	if (fd >= 0) {
		off = 0;
		while (off < n) {
			ssize_t r = read(fd, dst + off, n - off);
			if (r > 0) {
				off += (size_t)r;
			} else if (r < 0 && errno == EINTR) {
				continue;
			} else {
				break;
			}
		}
		close(fd);
		if (off == n) return true;
	}
	return false;
#elif defined(__APPLE__) || defined(__unix__)
	int fd = open("/dev/urandom", O_RDONLY);
	if (fd < 0) return false;
	size_t off = 0;
	while (off < n) {
		ssize_t r = read(fd, dst + off, n - off);
		if (r <= 0) break;
		off += (size_t)r;
	}
	close(fd);
	return off == n;
#else
	(void)dst;
	(void)n;
	return false;
#endif
}
#endif

/* Fail-closed on native builds: never fall back to predictable xorshift64. */
static bool fill_random(csg_transport_t *t, uint8_t *dst, size_t n) {
#if defined(CSG_WASM) || defined(__EMSCRIPTEN__)
	for (size_t i = 0; i < n; i++) {
		dst[i] = (uint8_t)(xorshift64(&t->rng_state) & 0xFFu);
	}
	return true;
#else
	(void)t;
	return os_csprng_fill(dst, n);
#endif
}

static bool next_random_u32(csg_transport_t *t, uint32_t *out) {
	uint8_t buf[4];
	if (!fill_random(t, buf, sizeof(buf))) return false;
	*out = ((uint32_t)buf[0] << 24) | ((uint32_t)buf[1] << 16) |
	       ((uint32_t)buf[2] << 8) | (uint32_t)buf[3];
	return true;
}

static uint16_t compute_local_window(const csg_transport_t *t) {
	uint32_t free_msgs = CSG_RECV_RING_CAP - t->rx_count;
	return (uint16_t)(free_msgs > CSG_WINDOW_MAX ? CSG_WINDOW_MAX : free_msgs);
}

static uint32_t effective_window(const csg_transport_t *t) {
	uint32_t cwnd = t->cwnd_x16 >> 4;
	if (cwnd < 1u) cwnd = 1u;
	uint32_t pw = t->peer_window ? t->peer_window : 1u;
	uint32_t w = cwnd < pw ? cwnd : pw;
	if (w > CSG_WINDOW_MAX) w = CSG_WINDOW_MAX;
	return w;
}

static void update_rtt(csg_transport_t *t, uint32_t sample_ms) {
	if (sample_ms == 0) sample_ms = 1;
	int32_t err = (int32_t)sample_ms - (int32_t)t->srtt_ms;
	uint32_t abs_err = (uint32_t)(err < 0 ? -err : err);
	t->rttvar_ms = (3u * t->rttvar_ms + abs_err) / 4u;
	t->srtt_ms   = (7u * t->srtt_ms + sample_ms) / 8u;
	uint32_t rto = t->srtt_ms + 4u * t->rttvar_ms;
	if (rto < CSG_RTO_MIN_MS) rto = CSG_RTO_MIN_MS;
	if (rto > CSG_RTO_MAX_MS) rto = CSG_RTO_MAX_MS;
	t->rto_ms = rto;
}

static bool send_raw_packet(csg_transport_t *t, uint8_t type, uint8_t flags, uint8_t channel,
                            uint16_t seq, const uint8_t *payload, uint16_t payload_len,
                            uint64_t now_ms) {
	if (!t->sock || !t->sock->send_dgram) return false;
	csg_header_t hdr;
	memset(&hdr, 0, sizeof(hdr));
	hdr.magic       = CSG_PROTO_MAGIC;
	hdr.version     = CSG_PROTO_VERSION;
	hdr.type        = type;
	hdr.flags       = flags;
	hdr.channel     = channel;
	hdr.session_id  = t->session_id;
	hdr.seq         = seq;
	hdr.ack         = t->has_remote_seq ? t->remote_seq : 0u;
	hdr.ack_bits    = t->ack_bits;
	hdr.window      = compute_local_window(t);
	hdr.payload_len = payload_len;

	uint8_t wire[CSG_MAX_PACKET_SIZE];
	size_t n = csg_proto_encode(wire, sizeof(wire), &hdr, payload);
	if (n == 0) return false;

	int rc = t->sock->send_dgram(t->sock, &t->peer_addr, wire, n);
	if (rc <= 0) return false;
	t->last_tx_ms = now_ms;
	t->ack_dirty = false;
	t->stats.packets_tx++;
	t->stats.bytes_tx += (uint64_t)n;
	return true;
}

static bool push_delivered_msg(csg_transport_t *t, uint8_t channel, const uint8_t *data, size_t len) {
	if (t->rx_count >= CSG_RECV_RING_CAP || len > CSG_MAX_MESSAGE_SIZE) return false;
	csg_msg_slot_t *slot = &t->rx_msgs[t->rx_tail];
	slot->channel = channel;
	slot->len = (uint16_t)len;
	if (len > 0) memcpy(slot->data, data, len);
	t->rx_tail = (t->rx_tail + 1u) % CSG_RECV_RING_CAP;
	t->rx_count++;
	return true;
}

static void handle_fragment(csg_transport_t *t, uint8_t channel, const uint8_t *payload,
                            size_t len, uint64_t now_ms) {
	csg_frag_header_t fh;
	if (!csg_frag_decode(payload, len, &fh)) return;
	const uint8_t *chunk = payload + CSG_FRAG_HEADER_SIZE;
	size_t chunk_len = len - CSG_FRAG_HEADER_SIZE;

	csg_reasm_slot_t *slot = NULL;
	csg_reasm_slot_t *free_slot = NULL;
	for (size_t i = 0; i < CSG_REASM_SLOTS; i++) {
		csg_reasm_slot_t *s = &t->reasm_slots[i];
		if (s->in_use && s->msg_id == fh.msg_id && s->channel == channel) {
			slot = s;
			break;
		}
		if (!s->in_use && !free_slot) free_slot = s;
	}
	if (!slot) {
		if (!free_slot) return;
		slot = free_slot;
		memset(slot, 0, sizeof(*slot));
		slot->in_use     = true;
		slot->msg_id     = fh.msg_id;
		slot->channel    = channel;
		slot->frag_count = fh.frag_count;
		slot->total_len  = fh.total_len;
		slot->created_ms = now_ms;
	}
	if (slot->frag_count != fh.frag_count || slot->total_len != fh.total_len) return;

	uint64_t bit = 1ULL << fh.frag_idx;
	if (slot->frag_mask & bit) return; /* Duplicate fragment */

	size_t frag_data_max = (channel == CSG_CHAN_RELIABLE_ORDERED)
	                           ? (CSG_FRAG_DATA_MAX - 2u)
	                           : CSG_FRAG_DATA_MAX;
	size_t offset = (size_t)fh.frag_idx * frag_data_max;
	if (offset + chunk_len > slot->total_len || offset + chunk_len > CSG_MAX_MESSAGE_SIZE) return;

	memcpy(slot->buf + offset, chunk, chunk_len);
	slot->frag_mask |= bit;
	slot->received_count++;

	if (slot->received_count == slot->frag_count) {
		push_delivered_msg(t, channel, slot->buf, slot->total_len);
		t->stats.fragments_reassembled++;
		slot->in_use = false;
	}
}

static void deliver_data_unit(csg_transport_t *t, uint8_t flags, uint8_t channel,
                              const uint8_t *payload, size_t len, uint64_t now_ms) {
	if (flags & CSG_FLAG_FRAGMENT) {
		handle_fragment(t, channel, payload, len, now_ms);
	} else {
		push_delivered_msg(t, channel, payload, len);
	}
}

static void drain_ordered_queue(csg_transport_t *t, uint64_t now_ms) {
	bool progressed = true;
	while (progressed) {
		progressed = false;
		for (size_t i = 0; i < CSG_WINDOW_MAX; i++) {
			csg_reorder_slot_t *s = &t->reorder_slots[i];
			if (s->in_use && s->seq == t->next_ordered_seq) {
				/* Flags encoded in high bit of channel if fragmented */
				uint8_t flags = (s->channel & 0x80u) ? CSG_FLAG_FRAGMENT : CSG_FLAG_NONE;
				uint8_t ch = (uint8_t)(s->channel & 0x7Fu);
				deliver_data_unit(t, flags, ch, s->data, s->len, now_ms);
				s->in_use = false;
				t->next_ordered_seq++;
				progressed = true;
				break;
			}
		}
	}
}

static void record_remote_seq(csg_transport_t *t, uint16_t seq, bool *is_dup_out) {
	*is_dup_out = false;
	if (!t->has_remote_seq) {
		t->has_remote_seq = true;
		t->remote_seq = seq;
		t->ack_bits = 0;
		return;
	}
	if (seq == t->remote_seq) {
		*is_dup_out = true;
		return;
	}
	if (csg_seq_gt(seq, t->remote_seq)) {
		uint16_t shift = (uint16_t)(seq - t->remote_seq);
		if (shift >= 32u) {
			t->ack_bits = 0;
		} else {
			t->ack_bits = (t->ack_bits << shift) | (1u << (shift - 1u));
		}
		t->remote_seq = seq;
	} else {
		uint16_t dist = (uint16_t)(t->remote_seq - seq);
		if (dist >= 1u && dist <= 32u) {
			uint32_t bit = 1u << (dist - 1u);
			if (t->ack_bits & bit) {
				*is_dup_out = true;
			} else {
				t->ack_bits |= bit;
			}
		} else {
			*is_dup_out = true;
		}
	}
}

static bool is_seq_acked(uint16_t seq, uint16_t ack, uint32_t ack_bits) {
	if (seq == ack) return true;
	if (csg_seq_gt(ack, seq)) {
		uint16_t dist = (uint16_t)(ack - seq);
		if (dist >= 1u && dist <= 32u) {
			return (ack_bits & (1u << (dist - 1u))) != 0;
		}
	}
	return false;
}

static void process_acks(csg_transport_t *t, uint16_t ack, uint32_t ack_bits, uint64_t now_ms) {
	uint32_t newly_acked = 0;
	for (size_t i = 0; i < CSG_WINDOW_MAX; i++) {
		csg_send_slot_t *s = &t->send_slots[i];
		if (!s->in_use) continue;
		if (is_seq_acked(s->seq, ack, ack_bits)) {
			if (s->retries == 0 && now_ms >= s->first_sent_ms) {
				update_rtt(t, (uint32_t)(now_ms - s->first_sent_ms));
			}
			s->in_use = false;
			if (t->in_flight > 0) t->in_flight--;
			newly_acked++;
		} else if (csg_seq_gt(ack, s->seq)) {
			s->newer_acks++;
			/* Fast retransmit on 3 newer ACKs */
			if (s->newer_acks == 3u) {
				send_raw_packet(t, s->type, (uint8_t)(s->flags | CSG_FLAG_RETRANSMIT),
				                s->channel, s->seq, s->payload, s->payload_len, now_ms);
				s->last_sent_ms = now_ms;
				s->retries++;
				t->stats.retransmits++;
			}
		}
	}
	if (newly_acked > 0) {
		uint32_t inc = (newly_acked * 16u) / ((t->cwnd_x16 >> 4) ? (t->cwnd_x16 >> 4) : 1u);
		if (inc < 1u) inc = 1u;
		t->cwnd_x16 += inc;
		if (t->cwnd_x16 > (CSG_WINDOW_MAX << 4)) t->cwnd_x16 = CSG_WINDOW_MAX << 4;
	}
}

void csg_transport_init(csg_transport_t *t, csg_socket_t *sock, csg_role_t role, uint64_t seed) {
	memset(t, 0, sizeof(*t));
	t->sock        = sock;
	t->role        = role;
	t->state       = CSG_STATE_IDLE;
	t->rng_state   = seed ? seed : 0xCAFEBABE12345678ULL;
	t->peer_window = CSG_WINDOW_MAX;
	t->cwnd_x16    = 16u << 4;
	t->srtt_ms     = 100u;
	t->rttvar_ms   = 50u;
	t->rto_ms      = 200u;
	t->next_send_seq         = 1u;
	t->next_ordered_send_seq = 1u;
	t->next_ordered_seq      = 1u;
	t->next_msg_id           = 1u;
}

csg_err_t csg_transport_connect(csg_transport_t *t, const csg_addr_t *server_addr) {
	if (!t || !server_addr || t->role != CSG_ROLE_CLIENT) return CSG_ERR_INVALID;
	if (!fill_random(t, t->client_nonce, CSG_NONCE_LEN)) {
		return CSG_ERR_IO;
	}
	t->peer_addr = *server_addr;
	t->session_id = 0;
	t->state = CSG_STATE_CONNECTING;
	uint64_t now = csg_now_ms();
	t->handshake_sent_ms = now;
	t->last_rx_ms = now;
	if (!send_raw_packet(t, CSG_PKT_HELLO, CSG_FLAG_NONE, 0, 0,
	                     t->client_nonce, CSG_NONCE_LEN, now)) {
		return CSG_ERR_IO;
	}
	return CSG_OK;
}

csg_err_t csg_transport_resume(csg_transport_t *t, const csg_addr_t *server_addr,
                               uint32_t session_id, const uint8_t token[CSG_RESUME_TOKEN_LEN]) {
	if (!t || !server_addr || !token || session_id == 0 || t->role != CSG_ROLE_CLIENT) {
		return CSG_ERR_INVALID;
	}
	t->peer_addr = *server_addr;
	t->session_id = session_id;
	memcpy(t->resume_token, token, CSG_RESUME_TOKEN_LEN);
	t->state = CSG_STATE_RESUMING;

	uint8_t payload[CSG_RESUME_TOKEN_LEN + 2u];
	memcpy(payload, token, CSG_RESUME_TOKEN_LEN);
	csg_put_u16(payload + CSG_RESUME_TOKEN_LEN, t->remote_seq);

	uint64_t now = csg_now_ms();
	t->handshake_sent_ms = now;
	t->last_rx_ms = now;
	if (!send_raw_packet(t, CSG_PKT_RESUME, CSG_FLAG_SESSION_MIGRATE, 0, 0,
	                     payload, sizeof(payload), now)) {
		return CSG_ERR_IO;
	}
	return CSG_OK;
}

static csg_err_t send_one_data_packet(csg_transport_t *t, csg_channel_t channel, uint8_t extra_flags,
                                      const uint8_t *payload, uint16_t payload_len, uint64_t now_ms) {
	bool reliable = (channel != CSG_CHAN_UNRELIABLE);
	uint8_t flags = extra_flags;
	if (reliable) flags |= CSG_FLAG_RELIABLE;
	if (channel == CSG_CHAN_RELIABLE_ORDERED) {
		flags |= (uint8_t)(CSG_FLAG_ORDERED | CSG_FLAG_ORDERED_SEQ);
	}

	if (reliable) {
		if (t->in_flight >= effective_window(t)) return CSG_ERR_WOULD_BLOCK;
		csg_send_slot_t *slot = NULL;
		for (size_t i = 0; i < CSG_WINDOW_MAX; i++) {
			if (!t->send_slots[i].in_use) {
				slot = &t->send_slots[i];
				break;
			}
		}
		if (!slot) return CSG_ERR_WOULD_BLOCK;

		/*
		 * For RELIABLE_ORDERED, prepend a 2-byte per-channel ordered sequence
		 * number so mixed UNRELIABLE/RELIABLE_UNORDERED packets sharing
		 * next_send_seq never create sequence holes in drain_ordered_queue.
		 */
		uint8_t ord_buf[CSG_MTU_PAYLOAD];
		const uint8_t *wire_payload = payload;
		uint16_t wire_len = payload_len;
		if (channel == CSG_CHAN_RELIABLE_ORDERED) {
			if ((size_t)payload_len + 2u > CSG_MTU_PAYLOAD) return CSG_ERR_TOO_LARGE;
			uint16_t ord_seq = t->next_ordered_send_seq++;
			csg_put_u16(ord_buf, ord_seq);
			if (payload_len > 0) memcpy(ord_buf + 2u, payload, payload_len);
			wire_payload = ord_buf;
			wire_len = (uint16_t)(payload_len + 2u);
		}

		uint16_t seq = t->next_send_seq++;
		memset(slot, 0, sizeof(*slot));
		slot->in_use        = true;
		slot->seq           = seq;
		slot->type          = CSG_PKT_DATA;
		slot->flags         = flags;
		slot->channel       = (uint8_t)channel;
		slot->payload_len   = wire_len;
		if (wire_len > 0) memcpy(slot->payload, wire_payload, wire_len);
		slot->first_sent_ms = now_ms;
		slot->last_sent_ms  = now_ms;
		slot->rto_ms        = t->rto_ms;
		t->in_flight++;

		send_raw_packet(t, CSG_PKT_DATA, flags, (uint8_t)channel, seq, wire_payload, wire_len, now_ms);
		return CSG_OK;
	}

	uint16_t seq = t->next_send_seq++;
	if (!send_raw_packet(t, CSG_PKT_DATA, flags, (uint8_t)channel, seq, payload, payload_len, now_ms)) {
		return CSG_ERR_IO;
	}
	return CSG_OK;
}

csg_err_t csg_transport_send(csg_transport_t *t, csg_channel_t channel,
                             const uint8_t *data, size_t len) {
	if (!t || (len > 0 && !data)) return CSG_ERR_INVALID;
	if (t->state != CSG_STATE_CONNECTED) return CSG_ERR_STATE;
	if (len > CSG_MAX_MESSAGE_SIZE) return CSG_ERR_TOO_LARGE;

	uint64_t now = csg_now_ms();
	size_t max_single = (channel == CSG_CHAN_RELIABLE_ORDERED)
	                        ? (CSG_MTU_PAYLOAD - 2u)
	                        : CSG_MTU_PAYLOAD;
	if (len <= max_single) {
		return send_one_data_packet(t, channel, CSG_FLAG_NONE, data, (uint16_t)len, now);
	}

	/* Fragmentation */
	size_t frag_data_max = (channel == CSG_CHAN_RELIABLE_ORDERED)
	                           ? (CSG_FRAG_DATA_MAX - 2u)
	                           : CSG_FRAG_DATA_MAX;
	size_t frag_count = (len + frag_data_max - 1u) / frag_data_max;
	if (frag_count > CSG_MAX_FRAGMENTS) return CSG_ERR_TOO_LARGE;
	if (channel != CSG_CHAN_UNRELIABLE && t->in_flight + frag_count > effective_window(t)) {
		return CSG_ERR_WOULD_BLOCK;
	}

	uint16_t msg_id = t->next_msg_id++;
	uint8_t frag_buf[CSG_MTU_PAYLOAD];
	for (size_t i = 0; i < frag_count; i++) {
		size_t off = i * frag_data_max;
		size_t chunk = len - off;
		if (chunk > frag_data_max) chunk = frag_data_max;

		csg_frag_header_t fh;
		fh.msg_id     = msg_id;
		fh.frag_idx   = (uint8_t)i;
		fh.frag_count = (uint8_t)frag_count;
		fh.total_len  = (uint16_t)len;
		csg_frag_encode(frag_buf, &fh);
		memcpy(frag_buf + CSG_FRAG_HEADER_SIZE, data + off, chunk);

		csg_err_t err = send_one_data_packet(t, channel, CSG_FLAG_FRAGMENT, frag_buf,
		                                     (uint16_t)(CSG_FRAG_HEADER_SIZE + chunk), now);
		if (err != CSG_OK) return err;
	}
	return CSG_OK;
}

static void handle_packet(csg_transport_t *t, const csg_addr_t *from, const uint8_t *wire,
                          size_t wire_len, uint64_t now_ms) {
	csg_header_t hdr;
	const uint8_t *payload = NULL;
	if (!csg_proto_decode(wire, wire_len, &hdr, &payload)) {
		t->stats.packets_dropped_crc++;
		return;
	}

	t->stats.packets_rx++;
	t->stats.bytes_rx += (uint64_t)wire_len;
	t->last_rx_ms = now_ms;
	t->peer_window = hdr.window;

	if (hdr.type == CSG_PKT_HELLO && t->role == CSG_ROLE_SERVER) {
		if (hdr.payload_len != CSG_NONCE_LEN) return;
		t->peer_addr = *from;
		if (t->session_id == 0) {
			uint32_t sid = 0u;
			if (!next_random_u32(t, &sid) ||
			    !fill_random(t, t->resume_token, CSG_RESUME_TOKEN_LEN)) {
				return;
			}
			t->session_id = sid ? sid : 1u;
		}
		memcpy(t->client_nonce, payload, CSG_NONCE_LEN);
		t->state = CSG_STATE_CONNECTED;

		uint8_t reply[CSG_NONCE_LEN + CSG_RESUME_TOKEN_LEN];
		memcpy(reply, t->client_nonce, CSG_NONCE_LEN);
		memcpy(reply + CSG_NONCE_LEN, t->resume_token, CSG_RESUME_TOKEN_LEN);
		send_raw_packet(t, CSG_PKT_HELLO_ACK, CSG_FLAG_NONE, 0, 0, reply, sizeof(reply), now_ms);
		return;
	}

	if (hdr.type == CSG_PKT_HELLO_ACK && t->role == CSG_ROLE_CLIENT &&
	    t->state == CSG_STATE_CONNECTING) {
		if (hdr.payload_len != CSG_NONCE_LEN + CSG_RESUME_TOKEN_LEN) return;
		if (!csg_ct_eq(payload, t->client_nonce, CSG_NONCE_LEN)) return;
		t->session_id = hdr.session_id;
		memcpy(t->resume_token, payload + CSG_NONCE_LEN, CSG_RESUME_TOKEN_LEN);
		t->state = CSG_STATE_CONNECTED;
		return;
	}

	if (hdr.type == CSG_PKT_RESUME && t->role == CSG_ROLE_SERVER) {
		if (hdr.payload_len != CSG_RESUME_TOKEN_LEN + 2u) return;
		if (hdr.session_id != t->session_id || t->session_id == 0) return;
		if (!csg_ct_eq(payload, t->resume_token, CSG_RESUME_TOKEN_LEN)) return;
		/* Migrate peer address and rotate resume token (fail-closed if CSPRNG fails). */
		uint8_t next_token[CSG_RESUME_TOKEN_LEN];
		if (!fill_random(t, next_token, CSG_RESUME_TOKEN_LEN)) return;
		t->peer_addr = *from;
		memcpy(t->resume_token, next_token, CSG_RESUME_TOKEN_LEN);
		t->state = CSG_STATE_CONNECTED;
		t->stats.sessions_resumed++;

		uint8_t reply[CSG_RESUME_TOKEN_LEN + 2u];
		memcpy(reply, t->resume_token, CSG_RESUME_TOKEN_LEN);
		csg_put_u16(reply + CSG_RESUME_TOKEN_LEN, t->remote_seq);
		send_raw_packet(t, CSG_PKT_RESUME_ACK, CSG_FLAG_NONE, 0, 0, reply, sizeof(reply), now_ms);
		return;
	}

	if (hdr.type == CSG_PKT_RESUME_ACK && t->role == CSG_ROLE_CLIENT &&
	    t->state == CSG_STATE_RESUMING) {
		if (hdr.payload_len != CSG_RESUME_TOKEN_LEN + 2u) return;
		if (hdr.session_id != t->session_id) return;
		memcpy(t->resume_token, payload, CSG_RESUME_TOKEN_LEN);
		t->state = CSG_STATE_CONNECTED;
		t->stats.sessions_resumed++;
		return;
	}

	if (t->state != CSG_STATE_CONNECTED) return;
	if (hdr.session_id != t->session_id) return;

	if (hdr.ack != 0 || hdr.ack_bits != 0) {
		process_acks(t, hdr.ack, hdr.ack_bits, now_ms);
	}

	if (hdr.type == CSG_PKT_PING && hdr.payload_len == 8u) {
		send_raw_packet(t, CSG_PKT_PONG, CSG_FLAG_NONE, 0, 0, payload, 8u, now_ms);
		return;
	}

	if (hdr.type == CSG_PKT_PONG && hdr.payload_len == 8u) {
		uint64_t sent_ms = csg_get_u64(payload);
		if (now_ms >= sent_ms) {
			update_rtt(t, (uint32_t)(now_ms - sent_ms));
		}
		return;
	}

	if (hdr.type == CSG_PKT_CLOSE) {
		t->state = CSG_STATE_DISCONNECTED;
		return;
	}

	if (hdr.type == CSG_PKT_DATA) {
		bool is_dup = false;
		record_remote_seq(t, hdr.seq, &is_dup);
		if (hdr.flags & CSG_FLAG_RELIABLE) {
			t->ack_dirty = true;
		}
		if (is_dup) return;

		if (hdr.channel == CSG_CHAN_RELIABLE_ORDERED && (hdr.flags & CSG_FLAG_ORDERED)) {
			uint16_t ord_seq = hdr.seq;
			const uint8_t *ord_payload = payload;
			uint16_t ord_len = hdr.payload_len;
			if (hdr.flags & CSG_FLAG_ORDERED_SEQ) {
				if (hdr.payload_len < 2u || !payload) return;
				ord_seq = csg_get_u16(payload);
				ord_payload = payload + 2u;
				ord_len = (uint16_t)(hdr.payload_len - 2u);
				/* Explicit per-channel ordered seq starts at 1; never skip
				 * missing packet 1 when packet 2 arrives first. */
				if (!t->has_ordered_seq) {
					t->has_ordered_seq = true;
					t->next_ordered_seq = 1u;
				}
			} else if (!t->has_ordered_seq) {
				t->has_ordered_seq = true;
				t->next_ordered_seq = hdr.seq;
			}
			if (ord_seq == t->next_ordered_seq) {
				deliver_data_unit(t, hdr.flags, hdr.channel, ord_payload, ord_len, now_ms);
				t->next_ordered_seq++;
				drain_ordered_queue(t, now_ms);
			} else if (csg_seq_gt(ord_seq, t->next_ordered_seq)) {
				for (size_t i = 0; i < CSG_WINDOW_MAX; i++) {
					if (!t->reorder_slots[i].in_use) {
						csg_reorder_slot_t *s = &t->reorder_slots[i];
						s->in_use  = true;
						s->seq     = ord_seq;
						s->channel = (uint8_t)(hdr.channel | ((hdr.flags & CSG_FLAG_FRAGMENT) ? 0x80u : 0u));
						s->len     = ord_len;
						if (ord_len > 0) memcpy(s->data, ord_payload, ord_len);
						break;
					}
				}
			}
		} else {
			deliver_data_unit(t, hdr.flags, hdr.channel, payload, hdr.payload_len, now_ms);
		}
	}
}

int csg_transport_poll(csg_transport_t *t, uint64_t now_ms) {
	if (!t || !t->sock || !t->sock->recv_dgram) return 0;
	int processed = 0;

	/* 1. Drain incoming datagrams */
	uint8_t buf[CSG_MAX_PACKET_SIZE];
	csg_addr_t from;
	for (int iter = 0; iter < 128; iter++) {
		int n = t->sock->recv_dgram(t->sock, &from, buf, sizeof(buf));
		if (n <= 0) break;
		handle_packet(t, &from, buf, (size_t)n, now_ms);
		processed++;
	}

	/* 2. Handshake / Resume retransmit */
	if ((t->state == CSG_STATE_CONNECTING || t->state == CSG_STATE_RESUMING) &&
	    now_ms - t->handshake_sent_ms >= t->rto_ms) {
		t->handshake_sent_ms = now_ms;
		if (t->state == CSG_STATE_CONNECTING) {
			send_raw_packet(t, CSG_PKT_HELLO, CSG_FLAG_RETRANSMIT, 0, 0,
			                t->client_nonce, CSG_NONCE_LEN, now_ms);
		} else {
			uint8_t payload[CSG_RESUME_TOKEN_LEN + 2u];
			memcpy(payload, t->resume_token, CSG_RESUME_TOKEN_LEN);
			csg_put_u16(payload + CSG_RESUME_TOKEN_LEN, t->remote_seq);
			send_raw_packet(t, CSG_PKT_RESUME,
			                (uint8_t)(CSG_FLAG_SESSION_MIGRATE | CSG_FLAG_RETRANSMIT),
			                0, 0, payload, sizeof(payload), now_ms);
		}
		t->stats.retransmits++;
	}

	if (t->state == CSG_STATE_CONNECTED) {
		/* 3. Flush pure ACK if needed */
		if (t->ack_dirty) {
			send_raw_packet(t, CSG_PKT_ACK, CSG_FLAG_NONE, 0, 0, NULL, 0, now_ms);
		}

		/* 4. Check retransmit timeouts */
		for (size_t i = 0; i < CSG_WINDOW_MAX; i++) {
			csg_send_slot_t *s = &t->send_slots[i];
			if (!s->in_use) continue;
			if (now_ms - s->last_sent_ms >= s->rto_ms) {
				if (s->retries >= CSG_MAX_RETRIES) {
					t->state = CSG_STATE_DISCONNECTED;
					break;
				}
				send_raw_packet(t, s->type, (uint8_t)(s->flags | CSG_FLAG_RETRANSMIT),
				                s->channel, s->seq, s->payload, s->payload_len, now_ms);
				s->last_sent_ms = now_ms;
				s->retries++;
				s->rto_ms = s->rto_ms * 2u;
				if (s->rto_ms > CSG_RTO_MAX_MS) s->rto_ms = CSG_RTO_MAX_MS;
				t->cwnd_x16 = t->cwnd_x16 / 2u;
				if (t->cwnd_x16 < (8u << 4)) t->cwnd_x16 = 8u << 4;
				t->stats.retransmits++;
			}
		}

		/* 5. Expire stale reassembly slots */
		for (size_t i = 0; i < CSG_REASM_SLOTS; i++) {
			if (t->reasm_slots[i].in_use &&
			    now_ms - t->reasm_slots[i].created_ms >= CSG_REASM_TIMEOUT_MS) {
				t->reasm_slots[i].in_use = false;
			}
		}

		/* 6. Keepalive & idle timeout */
		if (now_ms - t->last_rx_ms >= CSG_IDLE_TIMEOUT_MS) {
			t->state = CSG_STATE_DISCONNECTED;
		} else if (now_ms - t->last_tx_ms >= CSG_KEEPALIVE_MS &&
		           now_ms - t->last_ping_ms >= CSG_KEEPALIVE_MS) {
			uint8_t ts[8];
			csg_put_u64(ts, now_ms);
			if (send_raw_packet(t, CSG_PKT_PING, CSG_FLAG_NONE, 0, 0, ts, 8u, now_ms)) {
				t->last_ping_ms = now_ms;
				t->stats.keepalives_sent++;
			}
		}
	}

	return processed;
}

int csg_transport_recv(csg_transport_t *t, uint8_t *out, size_t cap, csg_channel_t *channel_out) {
	if (!t || t->rx_count == 0) return 0;
	csg_msg_slot_t *slot = &t->rx_msgs[t->rx_head];
	if (slot->len > cap) return CSG_ERR_TOO_LARGE;
	if (slot->len > 0 && out) memcpy(out, slot->data, slot->len);
	if (channel_out) *channel_out = (csg_channel_t)slot->channel;
	int n = (int)slot->len;
	t->rx_head = (t->rx_head + 1u) % CSG_RECV_RING_CAP;
	t->rx_count--;
	return n;
}

void csg_transport_close(csg_transport_t *t, uint16_t reason) {
	if (!t) return;
	if (t->state == CSG_STATE_CONNECTED) {
		uint8_t payload[2];
		csg_put_u16(payload, reason);
		send_raw_packet(t, CSG_PKT_CLOSE, CSG_FLAG_NONE, 0, 0, payload, 2u, csg_now_ms());
	}
	t->state = CSG_STATE_DISCONNECTED;
}

void csg_transport_pair_single_process(csg_transport_t *client, csg_transport_t *server,
                                       csg_socket_t *sock_c, csg_socket_t *sock_s,
                                       csg_mem_endpoint_t *ep_c, csg_mem_endpoint_t *ep_s,
                                       csg_mem_pipe_t *pipe) {
	csg_mem_pipe_init(pipe);
	csg_socket_init_mem(sock_c, ep_c, pipe, 0);
	csg_socket_init_mem(sock_s, ep_s, pipe, 1);
	csg_transport_init(client, sock_c, CSG_ROLE_CLIENT, 0x1111222233334444ULL);
	csg_transport_init(server, sock_s, CSG_ROLE_SERVER, 0x5555666677778888ULL);
}
