#ifndef CSG_SOCKET_H
#define CSG_SOCKET_H

#include "csg_proto.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef enum {
	CSG_ADDR_NONE = 0,
	CSG_ADDR_IPV4 = 1,
	CSG_ADDR_WEB  = 2
} csg_addr_family_t;

typedef struct {
	uint8_t  ip[16];
	uint16_t port;
	uint8_t  family;
	uint8_t  reserved;
} csg_addr_t;

typedef enum {
	CSG_SOCK_UDP = 0,
	CSG_SOCK_MEM = 1,
	CSG_SOCK_WEB = 2
} csg_socket_kind_t;

typedef enum {
	CSG_WEB_BACKEND_WEBRTC       = 0,
	CSG_WEB_BACKEND_WEBTRANSPORT = 1,
	CSG_WEB_BACKEND_WEBSOCKET    = 2
} csg_web_backend_t;

typedef struct csg_socket csg_socket_t;

struct csg_socket {
	csg_socket_kind_t kind;
	void             *ctx;
	int (*send_dgram)(csg_socket_t *s, const csg_addr_t *to, const uint8_t *data, size_t len);
	int (*recv_dgram)(csg_socket_t *s, csg_addr_t *from, uint8_t *buf, size_t cap);
	uint16_t (*local_port)(csg_socket_t *s);
	void (*close)(csg_socket_t *s);
};

/* Address helpers */
csg_addr_t csg_addr_ipv4(uint8_t a, uint8_t b, uint8_t c, uint8_t d, uint16_t port);
csg_addr_t csg_addr_loopback(uint16_t port);
csg_addr_t csg_addr_web(uint32_t peer_id);
bool       csg_addr_eq(const csg_addr_t *a, const csg_addr_t *b);

/* Monotonic clock in milliseconds (platform-backed on native, host-driven on WASM) */
uint64_t csg_now_ms(void);
void     csg_set_mock_clock_ms(uint64_t now_ms); /* Used by WASM or deterministic tests */

/* In-memory ring pipe for single-process mode and deterministic transport testing */
#define CSG_MEM_RING_CAP 128u

typedef struct {
	uint8_t  data[CSG_MAX_PACKET_SIZE];
	uint16_t len;
	csg_addr_t from;
} csg_mem_slot_t;

typedef struct {
	csg_mem_slot_t slots[CSG_MEM_RING_CAP];
	uint32_t       head;
	uint32_t       tail;
	uint32_t       count;
	uint32_t       drop_every_n; /* Fault injection: drop every Nth send if > 0 */
	uint32_t       send_counter;
	uint32_t       dropped_count;
} csg_mem_queue_t;

typedef struct {
	csg_mem_queue_t a_to_b;
	csg_mem_queue_t b_to_a;
	csg_addr_t      addr_a;
	csg_addr_t      addr_b;
} csg_mem_pipe_t;

typedef struct {
	csg_mem_pipe_t *pipe;
	int             side; /* 0 = A, 1 = B */
} csg_mem_endpoint_t;

void csg_mem_pipe_init(csg_mem_pipe_t *pipe);
void csg_socket_init_mem(csg_socket_t *sock, csg_mem_endpoint_t *ep, csg_mem_pipe_t *pipe, int side);

/* Web transport socket (WebRTC DataChannel / WebTransport / WebSocket binary frames) */
typedef struct {
	csg_web_backend_t backend;
	csg_mem_queue_t   rx_q;
	csg_mem_queue_t   tx_q;
	csg_addr_t        peer_addr;
} csg_web_sock_t;

void csg_socket_init_web(csg_socket_t *sock, csg_web_sock_t *ws,
                         csg_web_backend_t backend, uint32_t peer_id);

/* Push an inbound datagram from JS/WebRTC/WebTransport/WebSocket into C transport */
bool csg_web_sock_push_rx(csg_web_sock_t *ws, const uint8_t *data, size_t len);
/* Poll an outbound datagram produced by C transport for JS/WebRTC/WebTransport/WebSocket */
int  csg_web_sock_pop_tx(csg_web_sock_t *ws, uint8_t *buf, size_t cap);

/* RFC 6455 binary WebSocket frame codec (used for WebSocket fallback framing) */
size_t csg_ws_encode_binary(uint8_t *out, size_t out_cap, const uint8_t *payload, size_t len,
                            bool masked, uint32_t mask_key);
int    csg_ws_decode_frame(const uint8_t *in, size_t in_len, uint8_t *payload_out, size_t out_cap,
                           size_t *consumed_out, uint8_t *opcode_out);

/* WebTransport stream length-prefixed frame codec */
size_t csg_wt_encode_frame(uint8_t *out, size_t out_cap, const uint8_t *payload, size_t len);
int    csg_wt_decode_frame(const uint8_t *in, size_t in_len, uint8_t *payload_out, size_t out_cap,
                           size_t *consumed_out);

#ifndef CSG_WASM
/* Real OS UDP socket (POSIX / Winsock2) */
typedef struct {
	intptr_t fd;
	uint16_t bound_port;
} csg_udp_sock_t;

bool csg_socket_open_udp(csg_socket_t *sock, csg_udp_sock_t *udp, uint16_t bind_port);
#endif

#ifdef __cplusplus
}
#endif

#endif /* CSG_SOCKET_H */
