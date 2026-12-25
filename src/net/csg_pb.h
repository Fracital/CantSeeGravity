#ifndef CSG_PB_H
#define CSG_PB_H

/*
 * Zero-allocation protobuf3 varint/wire-type + ConnectRPC envelope codec
 * for exa.language_server_pb / exa.cortex_pb / exa.codeium_common_pb wire parity.
 */

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <string.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
	CSG_PB_WIRE_VARINT = 0,
	CSG_PB_WIRE_I64    = 1,
	CSG_PB_WIRE_LEN    = 2,
	CSG_PB_WIRE_I32    = 5
} csg_pb_wire_type_t;

typedef struct {
	uint8_t *buf;
	size_t   cap;
	size_t   pos;
	bool     overflow;
} csg_pb_writer_t;

typedef struct {
	const uint8_t *buf;
	size_t         len;
	size_t         pos;
} csg_pb_reader_t;

static inline void csg_pb_writer_init(csg_pb_writer_t *w, uint8_t *buf, size_t cap) {
	w->buf = buf;
	w->cap = cap;
	w->pos = 0;
	w->overflow = false;
}

static inline void csg_pb_reader_init(csg_pb_reader_t *r, const uint8_t *buf, size_t len) {
	r->buf = buf;
	r->len = len;
	r->pos = 0;
}

static inline bool csg_pb_write_varint(csg_pb_writer_t *w, uint64_t v) {
	do {
		if (w->pos >= w->cap) {
			w->overflow = true;
			return false;
		}
		uint8_t b = (uint8_t)(v & 0x7Fu);
		v >>= 7;
		if (v != 0) b |= 0x80u;
		w->buf[w->pos++] = b;
	} while (v != 0);
	return true;
}

static inline bool csg_pb_read_varint(csg_pb_reader_t *r, uint64_t *out) {
	uint64_t res = 0;
	unsigned shift = 0;
	while (r->pos < r->len && shift < 64u) {
		uint8_t b = r->buf[r->pos++];
		res |= ((uint64_t)(b & 0x7Fu)) << shift;
		if ((b & 0x80u) == 0) {
			if (out) *out = res;
			return true;
		}
		shift += 7u;
	}
	return false;
}

static inline bool csg_pb_write_tag(csg_pb_writer_t *w, uint32_t field_num, csg_pb_wire_type_t wt) {
	return csg_pb_write_varint(w, ((uint64_t)field_num << 3) | (uint64_t)wt);
}

static inline bool csg_pb_read_tag(csg_pb_reader_t *r, uint32_t *field_num, csg_pb_wire_type_t *wt) {
	uint64_t tag = 0;
	if (!csg_pb_read_varint(r, &tag)) return false;
	if (field_num) *field_num = (uint32_t)(tag >> 3);
	if (wt) *wt = (csg_pb_wire_type_t)(tag & 7u);
	return true;
}

static inline bool csg_pb_write_string(csg_pb_writer_t *w, uint32_t field_num, const char *s) {
	if (!s || s[0] == '\0') return true;
	size_t n = strlen(s);
	if (!csg_pb_write_tag(w, field_num, CSG_PB_WIRE_LEN)) return false;
	if (!csg_pb_write_varint(w, (uint64_t)n)) return false;
	if (w->pos + n > w->cap) {
		w->overflow = true;
		return false;
	}
	memcpy(w->buf + w->pos, s, n);
	w->pos += n;
	return true;
}

static inline bool csg_pb_write_uint32(csg_pb_writer_t *w, uint32_t field_num, uint32_t v) {
	if (v == 0) return true;
	return csg_pb_write_tag(w, field_num, CSG_PB_WIRE_VARINT) && csg_pb_write_varint(w, v);
}

static inline bool csg_pb_read_bytes(csg_pb_reader_t *r, const uint8_t **ptr_out, size_t *len_out) {
	uint64_t n = 0;
	if (!csg_pb_read_varint(r, &n)) return false;
	if (n > (uint64_t)(r->len - r->pos)) return false;
	if (ptr_out) *ptr_out = r->buf + r->pos;
	if (len_out) *len_out = (size_t)n;
	r->pos += (size_t)n;
	return true;
}

/* ConnectRPC streaming / unary envelope: [u8 flags][u32_be payload_len][payload] */
#define CSG_CONNECT_ENVELOPE_SIZE 5u

static inline size_t csg_connect_encode_envelope(uint8_t *out, size_t out_cap, uint8_t flags,
                                                 const uint8_t *payload, size_t payload_len) {
	if (!out || out_cap < CSG_CONNECT_ENVELOPE_SIZE + payload_len) return 0;
	out[0] = flags;
	out[1] = (uint8_t)((payload_len >> 24) & 0xFFu);
	out[2] = (uint8_t)((payload_len >> 16) & 0xFFu);
	out[3] = (uint8_t)((payload_len >> 8) & 0xFFu);
	out[4] = (uint8_t)(payload_len & 0xFFu);
	if (payload_len > 0 && payload) memcpy(out + CSG_CONNECT_ENVELOPE_SIZE, payload, payload_len);
	return CSG_CONNECT_ENVELOPE_SIZE + payload_len;
}

static inline bool csg_connect_decode_envelope(const uint8_t *in, size_t in_len, uint8_t *flags_out,
                                               const uint8_t **payload_out, size_t *payload_len_out) {
	if (!in || in_len < CSG_CONNECT_ENVELOPE_SIZE) return false;
	uint32_t plen = ((uint32_t)in[1] << 24) | ((uint32_t)in[2] << 16) |
	                ((uint32_t)in[3] << 8) | (uint32_t)in[4];
	if ((size_t)plen > in_len - CSG_CONNECT_ENVELOPE_SIZE) return false;
	if (flags_out) *flags_out = in[0];
	if (payload_out) *payload_out = in + CSG_CONNECT_ENVELOPE_SIZE;
	if (payload_len_out) *payload_len_out = (size_t)plen;
	return true;
}

/* exa.language_server_pb.StartCascadeRequest (subset: #4 source, #7 cascade_id, #8 workspace_uri, #14 requested_model) */
typedef struct {
	uint32_t    source;
	const char *cascade_id;
	const char *workspace_uri;
	uint32_t    requested_model;
} csg_pb_start_cascade_req_t;

static inline size_t csg_pb_encode_start_cascade_req(uint8_t *out, size_t cap,
                                                     const csg_pb_start_cascade_req_t *req) {
	csg_pb_writer_t w;
	csg_pb_writer_init(&w, out, cap);
	csg_pb_write_uint32(&w, 4u, req->source);
	csg_pb_write_string(&w, 7u, req->cascade_id);
	csg_pb_write_string(&w, 8u, req->workspace_uri);
	csg_pb_write_uint32(&w, 14u, req->requested_model);
	return w.overflow ? 0u : w.pos;
}

#ifdef __cplusplus
}
#endif

#endif /* CSG_PB_H */
