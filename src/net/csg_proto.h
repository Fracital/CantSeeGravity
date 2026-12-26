#ifndef CSG_PROTO_H
#define CSG_PROTO_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_PROTO_MAGIC      0x43534731u /* "CSG1" */
#define CSG_PROTO_VERSION    1u
#define CSG_HEADER_SIZE      28u
#define CSG_MTU_PAYLOAD      1200u
#define CSG_MAX_PACKET_SIZE  (CSG_HEADER_SIZE + CSG_MTU_PAYLOAD)
#define CSG_FRAG_HEADER_SIZE 6u
#define CSG_FRAG_DATA_MAX    (CSG_MTU_PAYLOAD - CSG_FRAG_HEADER_SIZE)
#define CSG_MAX_FRAGMENTS    16u
#define CSG_MAX_MESSAGE_SIZE (CSG_FRAG_DATA_MAX * CSG_MAX_FRAGMENTS)
#define CSG_RESUME_TOKEN_LEN 16u
#define CSG_NONCE_LEN        8u

typedef enum {
	CSG_PKT_HELLO      = 0x01,
	CSG_PKT_HELLO_ACK  = 0x02,
	CSG_PKT_DATA       = 0x03,
	CSG_PKT_ACK        = 0x04,
	CSG_PKT_PING       = 0x05,
	CSG_PKT_PONG       = 0x06,
	CSG_PKT_RESUME     = 0x07,
	CSG_PKT_RESUME_ACK = 0x08,
	CSG_PKT_CLOSE      = 0x09
} csg_pkt_type_t;

typedef enum {
	CSG_FLAG_NONE            = 0x00,
	CSG_FLAG_RELIABLE        = 0x01,
	CSG_FLAG_ORDERED         = 0x02,
	CSG_FLAG_FRAGMENT        = 0x04,
	CSG_FLAG_RETRANSMIT      = 0x08,
	CSG_FLAG_SESSION_MIGRATE = 0x10,
	CSG_FLAG_ORDERED_SEQ     = 0x20  /* 2-byte per-channel ordered seq prefix present */
} csg_pkt_flags_t;

typedef enum {
	CSG_CHAN_UNRELIABLE         = 0,
	CSG_CHAN_RELIABLE_UNORDERED = 1,
	CSG_CHAN_RELIABLE_ORDERED   = 2
} csg_channel_t;

typedef struct {
	uint32_t magic;
	uint8_t  version;
	uint8_t  type;
	uint8_t  flags;
	uint8_t  channel;
	uint32_t session_id;
	uint16_t seq;
	uint16_t ack;
	uint32_t ack_bits;
	uint16_t window;
	uint16_t payload_len;
	uint32_t crc32;
} csg_header_t;

typedef struct {
	uint16_t msg_id;
	uint8_t  frag_idx;
	uint8_t  frag_count;
	uint16_t total_len;
} csg_frag_header_t;

static inline void csg_put_u16(uint8_t *p, uint16_t v) {
	p[0] = (uint8_t)((v >> 8) & 0xFFu);
	p[1] = (uint8_t)(v & 0xFFu);
}

static inline uint16_t csg_get_u16(const uint8_t *p) {
	return (uint16_t)(((uint16_t)p[0] << 8) | (uint16_t)p[1]);
}

static inline void csg_put_u32(uint8_t *p, uint32_t v) {
	p[0] = (uint8_t)((v >> 24) & 0xFFu);
	p[1] = (uint8_t)((v >> 16) & 0xFFu);
	p[2] = (uint8_t)((v >> 8) & 0xFFu);
	p[3] = (uint8_t)(v & 0xFFu);
}

static inline uint32_t csg_get_u32(const uint8_t *p) {
	return ((uint32_t)p[0] << 24) | ((uint32_t)p[1] << 16) |
	       ((uint32_t)p[2] << 8) | (uint32_t)p[3];
}

static inline void csg_put_u64(uint8_t *p, uint64_t v) {
	csg_put_u32(p, (uint32_t)(v >> 32));
	csg_put_u32(p + 4, (uint32_t)(v & 0xFFFFFFFFu));
}

static inline uint64_t csg_get_u64(const uint8_t *p) {
	return ((uint64_t)csg_get_u32(p) << 32) | (uint64_t)csg_get_u32(p + 4);
}

/* RFC 1982 16-bit serial number comparison */
static inline bool csg_seq_gt(uint16_t a, uint16_t b) {
	return ((a > b) && (uint16_t)(a - b) <= 32768u) ||
	       ((a < b) && (uint16_t)(b - a) > 32768u);
}

static inline bool csg_seq_ge(uint16_t a, uint16_t b) {
	return a == b || csg_seq_gt(a, b);
}

static inline int32_t csg_seq_diff(uint16_t a, uint16_t b) {
	int16_t d = (int16_t)(a - b);
	return (int32_t)d;
}

static inline uint32_t csg_crc32_update(uint32_t crc, const uint8_t *data, size_t len) {
	uint32_t c = ~crc;
	for (size_t i = 0; i < len; i++) {
		c ^= (uint32_t)data[i];
		for (int b = 0; b < 8; b++) {
			uint32_t mask = (uint32_t)(-(int32_t)(c & 1u));
			c = (c >> 1) ^ (0xEDB88320u & mask);
		}
	}
	return ~c;
}

static inline bool csg_ct_eq(const uint8_t *a, const uint8_t *b, size_t n) {
	uint8_t diff = 0;
	for (size_t i = 0; i < n; i++) {
		diff |= (uint8_t)(a[i] ^ b[i]);
	}
	return diff == 0;
}

static inline size_t csg_proto_encode(uint8_t *out, size_t out_cap,
                                      const csg_header_t *hdr,
                                      const uint8_t *payload) {
	if (!out || !hdr || hdr->payload_len > CSG_MTU_PAYLOAD) return 0;
	size_t total = CSG_HEADER_SIZE + (size_t)hdr->payload_len;
	if (out_cap < total) return 0;

	csg_put_u32(out + 0, CSG_PROTO_MAGIC);
	out[4] = hdr->version ? hdr->version : (uint8_t)CSG_PROTO_VERSION;
	out[5] = hdr->type;
	out[6] = hdr->flags;
	out[7] = hdr->channel;
	csg_put_u32(out + 8, hdr->session_id);
	csg_put_u16(out + 12, hdr->seq);
	csg_put_u16(out + 14, hdr->ack);
	csg_put_u32(out + 16, hdr->ack_bits);
	csg_put_u16(out + 20, hdr->window);
	csg_put_u16(out + 22, hdr->payload_len);

	if (hdr->payload_len > 0 && payload) {
		for (size_t i = 0; i < hdr->payload_len; i++) {
			out[CSG_HEADER_SIZE + i] = payload[i];
		}
	}

	uint32_t crc = csg_crc32_update(0u, out, 24u);
	if (hdr->payload_len > 0) {
		crc = csg_crc32_update(crc, out + CSG_HEADER_SIZE, hdr->payload_len);
	}
	csg_put_u32(out + 24, crc);
	return total;
}

static inline bool csg_proto_decode(const uint8_t *buf, size_t len,
                                    csg_header_t *hdr,
                                    const uint8_t **payload_out) {
	if (!buf || !hdr || len < CSG_HEADER_SIZE) return false;
	uint32_t magic = csg_get_u32(buf + 0);
	if (magic != CSG_PROTO_MAGIC) return false;
	uint8_t version = buf[4];
	if (version != CSG_PROTO_VERSION) return false;
	uint16_t plen = csg_get_u16(buf + 22);
	if (plen > CSG_MTU_PAYLOAD || len < CSG_HEADER_SIZE + (size_t)plen) return false;

	uint32_t expected_crc = csg_get_u32(buf + 24);
	uint32_t actual_crc = csg_crc32_update(0u, buf, 24u);
	if (plen > 0) {
		actual_crc = csg_crc32_update(actual_crc, buf + CSG_HEADER_SIZE, plen);
	}
	if (actual_crc != expected_crc) return false;

	hdr->magic       = magic;
	hdr->version     = version;
	hdr->type        = buf[5];
	hdr->flags       = buf[6];
	hdr->channel     = buf[7];
	hdr->session_id  = csg_get_u32(buf + 8);
	hdr->seq         = csg_get_u16(buf + 12);
	hdr->ack         = csg_get_u16(buf + 14);
	hdr->ack_bits    = csg_get_u32(buf + 16);
	hdr->window      = csg_get_u16(buf + 20);
	hdr->payload_len = plen;
	hdr->crc32       = expected_crc;

	if (payload_out) {
		*payload_out = (plen > 0) ? (buf + CSG_HEADER_SIZE) : NULL;
	}
	return true;
}

static inline void csg_frag_encode(uint8_t *dst, const csg_frag_header_t *fh) {
	csg_put_u16(dst + 0, fh->msg_id);
	dst[2] = fh->frag_idx;
	dst[3] = fh->frag_count;
	csg_put_u16(dst + 4, fh->total_len);
}

static inline bool csg_frag_decode(const uint8_t *src, size_t len, csg_frag_header_t *fh) {
	if (!src || !fh || len < CSG_FRAG_HEADER_SIZE) return false;
	fh->msg_id     = csg_get_u16(src + 0);
	fh->frag_idx   = src[2];
	fh->frag_count = src[3];
	fh->total_len  = csg_get_u16(src + 4);
	if (fh->frag_count == 0 || fh->frag_count > CSG_MAX_FRAGMENTS) return false;
	if (fh->frag_idx >= fh->frag_count) return false;
	if (fh->total_len == 0 || fh->total_len > CSG_MAX_MESSAGE_SIZE) return false;
	return true;
}

#ifdef __cplusplus
}
#endif

#endif /* CSG_PROTO_H */
