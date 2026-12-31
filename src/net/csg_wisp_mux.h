#ifndef CSG_WISP_MUX_H
#define CSG_WISP_MUX_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_WISP_HEADER_SIZE     5u
#define CSG_WISP_MAX_PAYLOAD     16384u
#define CSG_WISP_MAX_FRAME_SIZE  (CSG_WISP_HEADER_SIZE + CSG_WISP_MAX_PAYLOAD)
#define CSG_WISP_MAX_HOST_LEN    255u
#define CSG_WISP_MAX_STREAMS     16u
#define CSG_WISP_DEFAULT_WINDOW  127u

#define CSG_WISP_STREAM_GLOBAL   0u
#define CSG_WISP_STREAM_OAUTH_H2 1u
#define CSG_WISP_STREAM_SSH_PTY  2u

typedef enum {
	CSG_WISP_PKT_CONNECT  = 0x01,
	CSG_WISP_PKT_DATA     = 0x02,
	CSG_WISP_PKT_CONTINUE = 0x03,
	CSG_WISP_PKT_CLOSE    = 0x04,
	CSG_WISP_PKT_INFO     = 0x05
} csg_wisp_pkt_type_t;

typedef enum {
	CSG_WISP_STREAM_TCP = 0x01,
	CSG_WISP_STREAM_UDP = 0x02
} csg_wisp_stream_type_t;

typedef enum {
	CSG_WISP_ROLE_GENERIC  = 0,
	CSG_WISP_ROLE_OAUTH_H2 = 1,
	CSG_WISP_ROLE_SSH_PTY  = 2
} csg_wisp_stream_role_t;

typedef enum {
	CSG_WISP_CLOSE_UNKNOWN          = 0x01,
	CSG_WISP_CLOSE_VOLUNTARY        = 0x02,
	CSG_WISP_CLOSE_NET_ERR          = 0x03,
	CSG_WISP_CLOSE_INVALID          = 0x41,
	CSG_WISP_CLOSE_UNREACHABLE      = 0x42,
	CSG_WISP_CLOSE_TIMEOUT          = 0x43,
	CSG_WISP_CLOSE_REFUSED          = 0x44,
	CSG_WISP_CLOSE_TCP_DATA_TIMEOUT = 0x47,
	CSG_WISP_CLOSE_BLOCKED          = 0x48,
	CSG_WISP_CLOSE_THROTTLED        = 0x49,
	CSG_WISP_CLOSE_CLIENT_ERR       = 0x81
} csg_wisp_close_reason_t;

typedef enum {
	CSG_WISP_STATE_FREE   = 0,
	CSG_WISP_STATE_OPEN   = 1,
	CSG_WISP_STATE_CLOSED = 2
} csg_wisp_stream_state_t;

typedef enum {
	CSG_WISP_OK                  = 0,
	CSG_WISP_ERR_INVALID         = -1,
	CSG_WISP_ERR_TRUNCATED       = -2,
	CSG_WISP_ERR_BAD_TYPE        = -3,
	CSG_WISP_ERR_BAD_LENGTH      = -4,
	CSG_WISP_ERR_BAD_STREAM_ID   = -5,
	CSG_WISP_ERR_BAD_STREAM_TYPE = -6,
	CSG_WISP_ERR_BAD_HOST        = -7,
	CSG_WISP_ERR_BAD_PORT        = -8,
	CSG_WISP_ERR_BUF_TOO_SMALL   = -9,
	CSG_WISP_ERR_TABLE_FULL      = -10,
	CSG_WISP_ERR_STREAM_EXISTS   = -11,
	CSG_WISP_ERR_NO_SUCH_STREAM  = -12,
	CSG_WISP_ERR_STREAM_CLOSED   = -13,
	CSG_WISP_ERR_NO_CREDIT       = -14,
	CSG_WISP_ERR_FLOW_CONTROL    = -15
} csg_wisp_err_t;

typedef struct {
	uint8_t        type;
	uint32_t       stream_id;
	const uint8_t *payload;
	size_t         payload_len;
} csg_wisp_frame_t;

typedef struct {
	uint8_t        stream_type;
	uint16_t       dest_port;
	const uint8_t *host;
	size_t         host_len;
} csg_wisp_connect_t;

typedef struct {
	uint8_t                type;
	uint32_t               stream_id;
	csg_wisp_connect_t     connect;
	const uint8_t         *data;
	size_t                 data_len;
	uint32_t               continue_credits;
	uint8_t                close_reason;
	const uint8_t         *info;
	size_t                 info_len;
} csg_wisp_event_t;

typedef struct {
	bool                    in_use;
	csg_wisp_stream_state_t state;
	uint32_t                stream_id;
	uint8_t                 stream_type;
	uint8_t                 role;
	uint16_t                dest_port;
	uint8_t                 dest_host[CSG_WISP_MAX_HOST_LEN + 1u];
	size_t                  dest_host_len;
	uint8_t                 close_reason;
	uint32_t                tx_credits;
	uint32_t                rx_credits;
	uint32_t                rx_window;
	uint64_t                tx_packets;
	uint64_t                rx_packets;
	uint64_t                tx_bytes;
	uint64_t                rx_bytes;
	uint64_t                tx_backpressure_hits;
	uint64_t                rx_flow_violations;
} csg_wisp_stream_t;

typedef struct {
	uint32_t          default_rx_window;
	uint32_t          peer_initial_credits;
	bool              has_global_continue;
	uint64_t          frames_tx;
	uint64_t          frames_rx;
	uint64_t          malformed_rx;
	uint64_t          info_rx;
	uint64_t          info_tx;
	csg_wisp_stream_t streams[CSG_WISP_MAX_STREAMS];
} csg_wisp_mux_t;

static inline void csg_wisp_put_u16le(uint8_t *p, uint16_t v) {
	p[0] = (uint8_t)(v & 0xFFu);
	p[1] = (uint8_t)((v >> 8) & 0xFFu);
}

static inline uint16_t csg_wisp_get_u16le(const uint8_t *p) {
	return (uint16_t)((uint16_t)p[0] | ((uint16_t)p[1] << 8));
}

static inline void csg_wisp_put_u32le(uint8_t *p, uint32_t v) {
	p[0] = (uint8_t)(v & 0xFFu);
	p[1] = (uint8_t)((v >> 8) & 0xFFu);
	p[2] = (uint8_t)((v >> 16) & 0xFFu);
	p[3] = (uint8_t)((v >> 24) & 0xFFu);
}

static inline uint32_t csg_wisp_get_u32le(const uint8_t *p) {
	return (uint32_t)p[0] |
	       ((uint32_t)p[1] << 8) |
	       ((uint32_t)p[2] << 16) |
	       ((uint32_t)p[3] << 24);
}

void csg_wisp_mux_init(csg_wisp_mux_t *mux,
                       uint32_t default_rx_window,
                       uint32_t peer_initial_credits);

const csg_wisp_stream_t *csg_wisp_mux_find_stream(const csg_wisp_mux_t *mux,
                                                  uint32_t stream_id);

size_t csg_wisp_mux_active_streams(const csg_wisp_mux_t *mux);

csg_wisp_err_t csg_wisp_encode_frame(uint8_t type,
                                     uint32_t stream_id,
                                     const uint8_t *payload,
                                     size_t payload_len,
                                     uint8_t *out,
                                     size_t out_cap,
                                     size_t *out_len);

csg_wisp_err_t csg_wisp_decode_frame(const uint8_t *buf,
                                     size_t buf_len,
                                     csg_wisp_frame_t *out_frame);

csg_wisp_err_t csg_wisp_mux_open(csg_wisp_mux_t *mux,
                                 uint32_t stream_id,
                                 csg_wisp_stream_type_t stream_type,
                                 csg_wisp_stream_role_t role,
                                 const char *dest_host,
                                 size_t dest_host_len,
                                 uint16_t dest_port,
                                 uint8_t *out,
                                 size_t out_cap,
                                 size_t *out_len);

csg_wisp_err_t csg_wisp_mux_send_data(csg_wisp_mux_t *mux,
                                      uint32_t stream_id,
                                      const uint8_t *data,
                                      size_t data_len,
                                      uint8_t *out,
                                      size_t out_cap,
                                      size_t *out_len);

csg_wisp_err_t csg_wisp_mux_send_continue(csg_wisp_mux_t *mux,
                                          uint32_t stream_id,
                                          uint32_t buffer_remaining,
                                          uint8_t *out,
                                          size_t out_cap,
                                          size_t *out_len);

csg_wisp_err_t csg_wisp_mux_send_info(csg_wisp_mux_t *mux,
                                      const uint8_t *info,
                                      size_t info_len,
                                      uint8_t *out,
                                      size_t out_cap,
                                      size_t *out_len);

csg_wisp_err_t csg_wisp_mux_close(csg_wisp_mux_t *mux,
                                  uint32_t stream_id,
                                  uint8_t reason,
                                  uint8_t *out,
                                  size_t out_cap,
                                  size_t *out_len);

csg_wisp_err_t csg_wisp_mux_recv(csg_wisp_mux_t *mux,
                                 const uint8_t *frame_buf,
                                 size_t frame_len,
                                 csg_wisp_event_t *out_ev);

csg_wisp_err_t csg_wisp_mux_consume_rx(csg_wisp_mux_t *mux,
                                       uint32_t stream_id,
                                       uint32_t packets_consumed,
                                       uint8_t *out_continue,
                                       size_t out_cap,
                                       size_t *out_len);

#ifdef __cplusplus
}
#endif

#endif /* CSG_WISP_MUX_H */
