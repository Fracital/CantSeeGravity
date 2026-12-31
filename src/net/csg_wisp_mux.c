#include "net/csg_wisp_mux.h"

#include <string.h>

static bool is_valid_pkt_type(uint8_t type) {
	return type == CSG_WISP_PKT_CONNECT ||
	       type == CSG_WISP_PKT_DATA ||
	       type == CSG_WISP_PKT_CONTINUE ||
	       type == CSG_WISP_PKT_CLOSE ||
	       type == CSG_WISP_PKT_INFO;
}

static bool is_valid_stream_type(uint8_t stype) {
	return stype == CSG_WISP_STREAM_TCP || stype == CSG_WISP_STREAM_UDP;
}

static bool is_valid_host(const uint8_t *host, size_t len) {
	size_t i;
	if (host == NULL || len == 0u || len > CSG_WISP_MAX_HOST_LEN) {
		return false;
	}
	for (i = 0u; i < len; i++) {
		uint8_t c = host[i];
		/* Reject control bytes and whitespace in destination hostnames. */
		if (c <= 0x20u || c == 0x7Fu) {
			return false;
		}
	}
	return true;
}

static csg_wisp_stream_role_t infer_role_for_stream(uint32_t stream_id) {
	if (stream_id == CSG_WISP_STREAM_OAUTH_H2) {
		return CSG_WISP_ROLE_OAUTH_H2;
	}
	if (stream_id == CSG_WISP_STREAM_SSH_PTY) {
		return CSG_WISP_ROLE_SSH_PTY;
	}
	return CSG_WISP_ROLE_GENERIC;
}

static csg_wisp_stream_t *find_stream_mut(csg_wisp_mux_t *mux, uint32_t stream_id) {
	size_t i;
	if (mux == NULL || stream_id == CSG_WISP_STREAM_GLOBAL) {
		return NULL;
	}
	for (i = 0u; i < CSG_WISP_MAX_STREAMS; i++) {
		if (mux->streams[i].in_use && mux->streams[i].stream_id == stream_id) {
			return &mux->streams[i];
		}
	}
	return NULL;
}

static csg_wisp_stream_t *alloc_stream_slot(csg_wisp_mux_t *mux, uint32_t stream_id) {
	size_t i;
	csg_wisp_stream_t *slot = NULL;
	for (i = 0u; i < CSG_WISP_MAX_STREAMS; i++) {
		if (mux->streams[i].in_use && mux->streams[i].stream_id == stream_id) {
			if (mux->streams[i].state == CSG_WISP_STATE_OPEN) {
				return NULL;
			}
			slot = &mux->streams[i];
			break;
		}
		if (!mux->streams[i].in_use && slot == NULL) {
			slot = &mux->streams[i];
		}
	}
	return slot;
}

static void init_stream_slot(csg_wisp_stream_t *s,
                             uint32_t stream_id,
                             uint8_t stream_type,
                             uint8_t role,
                             const uint8_t *host,
                             size_t host_len,
                             uint16_t dest_port,
                             uint32_t rx_window,
                             uint32_t tx_credits) {
	memset(s, 0, sizeof(*s));
	s->in_use = true;
	s->state = CSG_WISP_STATE_OPEN;
	s->stream_id = stream_id;
	s->stream_type = stream_type;
	s->role = role;
	s->dest_port = dest_port;
	memcpy(s->dest_host, host, host_len);
	s->dest_host[host_len] = '\0';
	s->dest_host_len = host_len;
	s->rx_window = rx_window;
	s->rx_credits = rx_window;
	s->tx_credits = tx_credits;
}

void csg_wisp_mux_init(csg_wisp_mux_t *mux,
                       uint32_t default_rx_window,
                       uint32_t peer_initial_credits) {
	if (mux == NULL) {
		return;
	}
	memset(mux, 0, sizeof(*mux));
	mux->default_rx_window =
	    (default_rx_window > 0u) ? default_rx_window : CSG_WISP_DEFAULT_WINDOW;
	mux->peer_initial_credits = peer_initial_credits;
}

const csg_wisp_stream_t *csg_wisp_mux_find_stream(const csg_wisp_mux_t *mux,
                                                  uint32_t stream_id) {
	size_t i;
	if (mux == NULL || stream_id == CSG_WISP_STREAM_GLOBAL) {
		return NULL;
	}
	for (i = 0u; i < CSG_WISP_MAX_STREAMS; i++) {
		if (mux->streams[i].in_use && mux->streams[i].stream_id == stream_id) {
			return &mux->streams[i];
		}
	}
	return NULL;
}

size_t csg_wisp_mux_active_streams(const csg_wisp_mux_t *mux) {
	size_t i;
	size_t count = 0u;
	if (mux == NULL) {
		return 0u;
	}
	for (i = 0u; i < CSG_WISP_MAX_STREAMS; i++) {
		if (mux->streams[i].in_use && mux->streams[i].state == CSG_WISP_STATE_OPEN) {
			count++;
		}
	}
	return count;
}

csg_wisp_err_t csg_wisp_encode_frame(uint8_t type,
                                     uint32_t stream_id,
                                     const uint8_t *payload,
                                     size_t payload_len,
                                     uint8_t *out,
                                     size_t out_cap,
                                     size_t *out_len) {
	size_t total;
	if (out == NULL || out_len == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (!is_valid_pkt_type(type)) {
		return CSG_WISP_ERR_BAD_TYPE;
	}
	if (payload_len > 0u && payload == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (payload_len > CSG_WISP_MAX_PAYLOAD) {
		return CSG_WISP_ERR_BAD_LENGTH;
	}
	total = CSG_WISP_HEADER_SIZE + payload_len;
	if (total > out_cap) {
		return CSG_WISP_ERR_BUF_TOO_SMALL;
	}
	out[0] = type;
	csg_wisp_put_u32le(out + 1, stream_id);
	if (payload_len > 0u) {
		memcpy(out + CSG_WISP_HEADER_SIZE, payload, payload_len);
	}
	*out_len = total;
	return CSG_WISP_OK;
}

csg_wisp_err_t csg_wisp_decode_frame(const uint8_t *buf,
                                     size_t buf_len,
                                     csg_wisp_frame_t *out_frame) {
	uint8_t type;
	uint32_t stream_id;
	size_t payload_len;
	const uint8_t *payload;

	if (buf == NULL || out_frame == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (buf_len < CSG_WISP_HEADER_SIZE) {
		return CSG_WISP_ERR_TRUNCATED;
	}
	type = buf[0];
	if (!is_valid_pkt_type(type)) {
		return CSG_WISP_ERR_BAD_TYPE;
	}
	stream_id = csg_wisp_get_u32le(buf + 1);
	payload_len = buf_len - CSG_WISP_HEADER_SIZE;
	if (payload_len > CSG_WISP_MAX_PAYLOAD) {
		return CSG_WISP_ERR_BAD_LENGTH;
	}
	payload = (payload_len > 0u) ? (buf + CSG_WISP_HEADER_SIZE) : NULL;

	/* Per-type structural validation before handing frames to callers. */
	switch (type) {
	case CSG_WISP_PKT_CONNECT:
		if (stream_id == CSG_WISP_STREAM_GLOBAL) {
			return CSG_WISP_ERR_BAD_STREAM_ID;
		}
		if (payload_len < 4u) {
			return CSG_WISP_ERR_BAD_LENGTH;
		}
		if (!is_valid_stream_type(payload[0])) {
			return CSG_WISP_ERR_BAD_STREAM_TYPE;
		}
		if (csg_wisp_get_u16le(payload + 1) == 0u) {
			return CSG_WISP_ERR_BAD_PORT;
		}
		if (!is_valid_host(payload + 3, payload_len - 3u)) {
			return CSG_WISP_ERR_BAD_HOST;
		}
		break;

	case CSG_WISP_PKT_DATA:
		if (stream_id == CSG_WISP_STREAM_GLOBAL) {
			return CSG_WISP_ERR_BAD_STREAM_ID;
		}
		break;

	case CSG_WISP_PKT_CONTINUE:
		if (payload_len != 4u) {
			return CSG_WISP_ERR_BAD_LENGTH;
		}
		break;

	case CSG_WISP_PKT_CLOSE:
		if (stream_id == CSG_WISP_STREAM_GLOBAL) {
			return CSG_WISP_ERR_BAD_STREAM_ID;
		}
		if (payload_len != 1u) {
			return CSG_WISP_ERR_BAD_LENGTH;
		}
		break;

	case CSG_WISP_PKT_INFO:
		if (stream_id != CSG_WISP_STREAM_GLOBAL) {
			return CSG_WISP_ERR_BAD_STREAM_ID;
		}
		break;

	default:
		return CSG_WISP_ERR_BAD_TYPE;
	}

	out_frame->type = type;
	out_frame->stream_id = stream_id;
	out_frame->payload = payload;
	out_frame->payload_len = payload_len;
	return CSG_WISP_OK;
}

csg_wisp_err_t csg_wisp_mux_open(csg_wisp_mux_t *mux,
                                 uint32_t stream_id,
                                 csg_wisp_stream_type_t stream_type,
                                 csg_wisp_stream_role_t role,
                                 const char *dest_host,
                                 size_t dest_host_len,
                                 uint16_t dest_port,
                                 uint8_t *out,
                                 size_t out_cap,
                                 size_t *out_len) {
	uint8_t payload[3u + CSG_WISP_MAX_HOST_LEN];
	csg_wisp_stream_t *existing;
	csg_wisp_stream_t *slot;
	csg_wisp_err_t rc;
	size_t payload_len;

	if (mux == NULL || dest_host == NULL || out == NULL || out_len == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (stream_id == CSG_WISP_STREAM_GLOBAL) {
		return CSG_WISP_ERR_BAD_STREAM_ID;
	}
	if (!is_valid_stream_type((uint8_t)stream_type)) {
		return CSG_WISP_ERR_BAD_STREAM_TYPE;
	}
	if (dest_port == 0u) {
		return CSG_WISP_ERR_BAD_PORT;
	}
	if (!is_valid_host((const uint8_t *)dest_host, dest_host_len)) {
		return CSG_WISP_ERR_BAD_HOST;
	}

	existing = find_stream_mut(mux, stream_id);
	if (existing != NULL && existing->state == CSG_WISP_STATE_OPEN) {
		return CSG_WISP_ERR_STREAM_EXISTS;
	}
	slot = alloc_stream_slot(mux, stream_id);
	if (slot == NULL) {
		return CSG_WISP_ERR_TABLE_FULL;
	}

	payload[0] = (uint8_t)stream_type;
	csg_wisp_put_u16le(payload + 1, dest_port);
	memcpy(payload + 3, dest_host, dest_host_len);
	payload_len = 3u + dest_host_len;

	rc = csg_wisp_encode_frame(CSG_WISP_PKT_CONNECT, stream_id,
	                           payload, payload_len, out, out_cap, out_len);
	if (rc != CSG_WISP_OK) {
		return rc;
	}

	init_stream_slot(slot, stream_id, (uint8_t)stream_type, (uint8_t)role,
	                 (const uint8_t *)dest_host, dest_host_len, dest_port,
	                 mux->default_rx_window, mux->peer_initial_credits);
	mux->frames_tx++;
	return CSG_WISP_OK;
}

csg_wisp_err_t csg_wisp_mux_send_data(csg_wisp_mux_t *mux,
                                      uint32_t stream_id,
                                      const uint8_t *data,
                                      size_t data_len,
                                      uint8_t *out,
                                      size_t out_cap,
                                      size_t *out_len) {
	csg_wisp_stream_t *s;
	csg_wisp_err_t rc;

	if (mux == NULL || out == NULL || out_len == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (data_len > 0u && data == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (stream_id == CSG_WISP_STREAM_GLOBAL) {
		return CSG_WISP_ERR_BAD_STREAM_ID;
	}
	s = find_stream_mut(mux, stream_id);
	if (s == NULL) {
		return CSG_WISP_ERR_NO_SUCH_STREAM;
	}
	if (s->state != CSG_WISP_STATE_OPEN) {
		return CSG_WISP_ERR_STREAM_CLOSED;
	}
	/* Wisp v1 CONTINUE credits count DATA packets remaining in peer buffer. */
	if (s->tx_credits == 0u) {
		s->tx_backpressure_hits++;
		return CSG_WISP_ERR_NO_CREDIT;
	}

	rc = csg_wisp_encode_frame(CSG_WISP_PKT_DATA, stream_id,
	                           data, data_len, out, out_cap, out_len);
	if (rc != CSG_WISP_OK) {
		return rc;
	}

	s->tx_credits--;
	s->tx_packets++;
	s->tx_bytes += (uint64_t)data_len;
	mux->frames_tx++;
	return CSG_WISP_OK;
}

csg_wisp_err_t csg_wisp_mux_send_continue(csg_wisp_mux_t *mux,
                                          uint32_t stream_id,
                                          uint32_t buffer_remaining,
                                          uint8_t *out,
                                          size_t out_cap,
                                          size_t *out_len) {
	uint8_t payload[4];
	csg_wisp_err_t rc;

	if (mux == NULL || out == NULL || out_len == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (stream_id != CSG_WISP_STREAM_GLOBAL) {
		csg_wisp_stream_t *s = find_stream_mut(mux, stream_id);
		if (s == NULL) {
			return CSG_WISP_ERR_NO_SUCH_STREAM;
		}
		if (s->state != CSG_WISP_STATE_OPEN) {
			return CSG_WISP_ERR_STREAM_CLOSED;
		}
		s->rx_credits = buffer_remaining;
	}

	csg_wisp_put_u32le(payload, buffer_remaining);
	rc = csg_wisp_encode_frame(CSG_WISP_PKT_CONTINUE, stream_id,
	                           payload, sizeof(payload), out, out_cap, out_len);
	if (rc != CSG_WISP_OK) {
		return rc;
	}
	mux->frames_tx++;
	return CSG_WISP_OK;
}

csg_wisp_err_t csg_wisp_mux_send_info(csg_wisp_mux_t *mux,
                                      const uint8_t *info,
                                      size_t info_len,
                                      uint8_t *out,
                                      size_t out_cap,
                                      size_t *out_len) {
	csg_wisp_err_t rc;
	if (mux == NULL || out == NULL || out_len == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (info_len > 0u && info == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	rc = csg_wisp_encode_frame(CSG_WISP_PKT_INFO, CSG_WISP_STREAM_GLOBAL,
	                           info, info_len, out, out_cap, out_len);
	if (rc != CSG_WISP_OK) {
		return rc;
	}
	mux->info_tx++;
	mux->frames_tx++;
	return CSG_WISP_OK;
}

csg_wisp_err_t csg_wisp_mux_close(csg_wisp_mux_t *mux,
                                  uint32_t stream_id,
                                  uint8_t reason,
                                  uint8_t *out,
                                  size_t out_cap,
                                  size_t *out_len) {
	csg_wisp_stream_t *s;
	uint8_t payload[1];
	csg_wisp_err_t rc;

	if (mux == NULL || out == NULL || out_len == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (stream_id == CSG_WISP_STREAM_GLOBAL) {
		return CSG_WISP_ERR_BAD_STREAM_ID;
	}
	s = find_stream_mut(mux, stream_id);
	if (s == NULL) {
		return CSG_WISP_ERR_NO_SUCH_STREAM;
	}
	if (s->state != CSG_WISP_STATE_OPEN) {
		return CSG_WISP_ERR_STREAM_CLOSED;
	}

	payload[0] = reason;
	rc = csg_wisp_encode_frame(CSG_WISP_PKT_CLOSE, stream_id,
	                           payload, sizeof(payload), out, out_cap, out_len);
	if (rc != CSG_WISP_OK) {
		return rc;
	}

	s->state = CSG_WISP_STATE_CLOSED;
	s->close_reason = reason;
	mux->frames_tx++;
	return CSG_WISP_OK;
}

csg_wisp_err_t csg_wisp_mux_recv(csg_wisp_mux_t *mux,
                                 const uint8_t *frame_buf,
                                 size_t frame_len,
                                 csg_wisp_event_t *out_ev) {
	csg_wisp_frame_t frame;
	csg_wisp_err_t rc;
	csg_wisp_stream_t *s;
	size_t i;

	if (mux == NULL || out_ev == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	memset(out_ev, 0, sizeof(*out_ev));

	rc = csg_wisp_decode_frame(frame_buf, frame_len, &frame);
	if (rc != CSG_WISP_OK) {
		mux->malformed_rx++;
		return rc;
	}

	out_ev->type = frame.type;
	out_ev->stream_id = frame.stream_id;

	switch (frame.type) {
	case CSG_WISP_PKT_CONNECT: {
		uint8_t stype = frame.payload[0];
		uint16_t port = csg_wisp_get_u16le(frame.payload + 1);
		const uint8_t *host = frame.payload + 3;
		size_t host_len = frame.payload_len - 3u;
		csg_wisp_stream_t *existing = find_stream_mut(mux, frame.stream_id);
		if (existing != NULL && existing->state == CSG_WISP_STATE_OPEN) {
			mux->malformed_rx++;
			return CSG_WISP_ERR_STREAM_EXISTS;
		}
		s = alloc_stream_slot(mux, frame.stream_id);
		if (s == NULL) {
			return CSG_WISP_ERR_TABLE_FULL;
		}
		init_stream_slot(s, frame.stream_id, stype,
		                 (uint8_t)infer_role_for_stream(frame.stream_id),
		                 host, host_len, port,
		                 mux->default_rx_window, mux->peer_initial_credits);
		out_ev->connect.stream_type = stype;
		out_ev->connect.dest_port = port;
		out_ev->connect.host = host;
		out_ev->connect.host_len = host_len;
		break;
	}

	case CSG_WISP_PKT_DATA:
		s = find_stream_mut(mux, frame.stream_id);
		if (s == NULL) {
			mux->malformed_rx++;
			return CSG_WISP_ERR_NO_SUCH_STREAM;
		}
		if (s->state != CSG_WISP_STATE_OPEN) {
			mux->malformed_rx++;
			return CSG_WISP_ERR_STREAM_CLOSED;
		}
		if (s->rx_credits == 0u) {
			s->rx_flow_violations++;
			return CSG_WISP_ERR_FLOW_CONTROL;
		}
		s->rx_credits--;
		s->rx_packets++;
		s->rx_bytes += (uint64_t)frame.payload_len;
		out_ev->data = frame.payload;
		out_ev->data_len = frame.payload_len;
		break;

	case CSG_WISP_PKT_CONTINUE: {
		uint32_t credits = csg_wisp_get_u32le(frame.payload);
		out_ev->continue_credits = credits;
		if (frame.stream_id == CSG_WISP_STREAM_GLOBAL) {
			mux->peer_initial_credits = credits;
			mux->has_global_continue = true;
			/* Seed any already-open streams that have not received per-stream credit yet. */
			for (i = 0u; i < CSG_WISP_MAX_STREAMS; i++) {
				if (mux->streams[i].in_use &&
				    mux->streams[i].state == CSG_WISP_STATE_OPEN &&
				    mux->streams[i].tx_packets == 0u &&
				    mux->streams[i].tx_credits == 0u) {
					mux->streams[i].tx_credits = credits;
				}
			}
		} else {
			s = find_stream_mut(mux, frame.stream_id);
			if (s == NULL) {
				mux->malformed_rx++;
				return CSG_WISP_ERR_NO_SUCH_STREAM;
			}
			if (s->state != CSG_WISP_STATE_OPEN) {
				mux->malformed_rx++;
				return CSG_WISP_ERR_STREAM_CLOSED;
			}
			s->tx_credits = credits;
		}
		break;
	}

	case CSG_WISP_PKT_CLOSE:
		s = find_stream_mut(mux, frame.stream_id);
		if (s == NULL) {
			mux->malformed_rx++;
			return CSG_WISP_ERR_NO_SUCH_STREAM;
		}
		if (s->state != CSG_WISP_STATE_OPEN) {
			mux->malformed_rx++;
			return CSG_WISP_ERR_STREAM_CLOSED;
		}
		s->state = CSG_WISP_STATE_CLOSED;
		s->close_reason = frame.payload[0];
		out_ev->close_reason = frame.payload[0];
		break;

	case CSG_WISP_PKT_INFO:
		mux->info_rx++;
		out_ev->info = frame.payload;
		out_ev->info_len = frame.payload_len;
		break;

	default:
		mux->malformed_rx++;
		return CSG_WISP_ERR_BAD_TYPE;
	}

	mux->frames_rx++;
	return CSG_WISP_OK;
}

csg_wisp_err_t csg_wisp_mux_consume_rx(csg_wisp_mux_t *mux,
                                       uint32_t stream_id,
                                       uint32_t packets_consumed,
                                       uint8_t *out_continue,
                                       size_t out_cap,
                                       size_t *out_len) {
	csg_wisp_stream_t *s;
	uint32_t next_credits;
	if (mux == NULL) {
		return CSG_WISP_ERR_INVALID;
	}
	if (stream_id == CSG_WISP_STREAM_GLOBAL) {
		return CSG_WISP_ERR_BAD_STREAM_ID;
	}
	s = find_stream_mut(mux, stream_id);
	if (s == NULL) {
		return CSG_WISP_ERR_NO_SUCH_STREAM;
	}
	if (s->state != CSG_WISP_STATE_OPEN) {
		return CSG_WISP_ERR_STREAM_CLOSED;
	}

	if (packets_consumed > (s->rx_window - s->rx_credits)) {
		next_credits = s->rx_window;
	} else {
		next_credits = s->rx_credits + packets_consumed;
	}
	s->rx_credits = next_credits;

	if (out_continue != NULL && out_len != NULL) {
		return csg_wisp_mux_send_continue(mux, stream_id, next_credits,
		                                  out_continue, out_cap, out_len);
	}
	return CSG_WISP_OK;
}
