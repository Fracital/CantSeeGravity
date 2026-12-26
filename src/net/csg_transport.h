#ifndef CSG_TRANSPORT_H
#define CSG_TRANSPORT_H

#include "csg_proto.h"
#include "csg_socket.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_WINDOW_MAX       32u
#define CSG_RECV_RING_CAP    8u
#define CSG_REASM_SLOTS      4u
#define CSG_REASM_TIMEOUT_MS 5000u
#define CSG_KEEPALIVE_MS     2000u
#define CSG_IDLE_TIMEOUT_MS  15000u
#define CSG_MAX_RETRIES      10u
#define CSG_RTO_MIN_MS       30u
#define CSG_RTO_MAX_MS       4000u

typedef enum {
	CSG_OK             = 0,
	CSG_ERR_INVALID    = -1,
	CSG_ERR_STATE      = -2,
	CSG_ERR_WOULD_BLOCK = -3,
	CSG_ERR_TOO_LARGE  = -4,
	CSG_ERR_IO         = -5
} csg_err_t;

typedef enum {
	CSG_ROLE_CLIENT = 0,
	CSG_ROLE_SERVER = 1
} csg_role_t;

typedef enum {
	CSG_STATE_IDLE         = 0,
	CSG_STATE_CONNECTING   = 1,
	CSG_STATE_RESUMING     = 2,
	CSG_STATE_CONNECTED    = 3,
	CSG_STATE_DISCONNECTED = 4
} csg_state_t;

typedef struct {
	bool     in_use;
	uint16_t seq;
	uint8_t  type;
	uint8_t  flags;
	uint8_t  channel;
	uint16_t payload_len;
	uint8_t  payload[CSG_MTU_PAYLOAD];
	uint64_t first_sent_ms;
	uint64_t last_sent_ms;
	uint32_t rto_ms;
	uint8_t  retries;
	uint8_t  newer_acks;
} csg_send_slot_t;

typedef struct {
	bool     in_use;
	uint16_t seq;
	uint8_t  channel;
	uint16_t len;
	uint8_t  data[CSG_MTU_PAYLOAD];
} csg_reorder_slot_t;

typedef struct {
	bool     in_use;
	uint16_t msg_id;
	uint8_t  channel;
	uint8_t  frag_count;
	uint8_t  received_count;
	uint16_t total_len;
	uint64_t frag_mask;
	uint64_t created_ms;
	uint8_t  buf[CSG_MAX_MESSAGE_SIZE];
} csg_reasm_slot_t;

typedef struct {
	uint8_t  channel;
	uint16_t len;
	uint8_t  data[CSG_MAX_MESSAGE_SIZE];
} csg_msg_slot_t;

typedef struct {
	uint64_t packets_tx;
	uint64_t packets_rx;
	uint64_t bytes_tx;
	uint64_t bytes_rx;
	uint64_t retransmits;
	uint64_t packets_dropped_crc;
	uint64_t fragments_reassembled;
	uint64_t keepalives_sent;
	uint64_t sessions_resumed;
} csg_transport_stats_t;

typedef struct {
	csg_socket_t          *sock;
	csg_role_t             role;
	csg_state_t            state;
	csg_addr_t             peer_addr;

	uint32_t               session_id;
	uint8_t                client_nonce[CSG_NONCE_LEN];
	uint8_t                resume_token[CSG_RESUME_TOKEN_LEN];
	uint64_t               rng_state;

	uint16_t               next_send_seq;
	uint16_t               next_ordered_send_seq;
	uint16_t               next_msg_id;
	uint16_t               remote_seq;
	bool                   has_remote_seq;
	uint32_t               ack_bits;
	bool                   ack_dirty;

	uint16_t               next_ordered_seq;
	bool                   has_ordered_seq;

	uint16_t               peer_window;
	uint32_t               cwnd_x16; /* Fixed-point 1/16 packet units */
	uint32_t               in_flight;

	uint32_t               srtt_ms;
	uint32_t               rttvar_ms;
	uint32_t               rto_ms;

	uint64_t               last_tx_ms;
	uint64_t               last_rx_ms;
	uint64_t               last_ping_ms;
	uint64_t               handshake_sent_ms;

	csg_send_slot_t        send_slots[CSG_WINDOW_MAX];
	csg_reorder_slot_t     reorder_slots[CSG_WINDOW_MAX];
	csg_reasm_slot_t       reasm_slots[CSG_REASM_SLOTS];

	/* Delivered complete messages (bounded ring, no heap allocation) */
	csg_msg_slot_t         rx_msgs[CSG_RECV_RING_CAP];
	uint32_t               rx_head;
	uint32_t               rx_tail;
	uint32_t               rx_count;

	csg_transport_stats_t  stats;
} csg_transport_t;

void      csg_transport_init(csg_transport_t *t, csg_socket_t *sock, csg_role_t role, uint64_t seed);
csg_err_t csg_transport_connect(csg_transport_t *t, const csg_addr_t *server_addr);
csg_err_t csg_transport_resume(csg_transport_t *t, const csg_addr_t *server_addr,
                               uint32_t session_id, const uint8_t token[CSG_RESUME_TOKEN_LEN]);
csg_err_t csg_transport_send(csg_transport_t *t, csg_channel_t channel,
                             const uint8_t *data, size_t len);
int       csg_transport_poll(csg_transport_t *t, uint64_t now_ms);
int       csg_transport_recv(csg_transport_t *t, uint8_t *out, size_t cap, csg_channel_t *channel_out);
void      csg_transport_close(csg_transport_t *t, uint16_t reason);

/* Single-process helper: wire client and server over one in-memory pipe */
void csg_transport_pair_single_process(csg_transport_t *client, csg_transport_t *server,
                                       csg_socket_t *sock_c, csg_socket_t *sock_s,
                                       csg_mem_endpoint_t *ep_c, csg_mem_endpoint_t *ep_s,
                                       csg_mem_pipe_t *pipe);

#ifdef __cplusplus
}
#endif

#endif /* CSG_TRANSPORT_H */
