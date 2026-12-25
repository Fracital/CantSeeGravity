#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif

#include "csg_socket.h"

#include <string.h>

#ifndef CSG_WASM
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#else
#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>
#endif
#endif

static uint64_t g_mock_clock_ms = 0;
static bool     g_use_mock_clock = false;

void csg_set_mock_clock_ms(uint64_t now_ms) {
	g_mock_clock_ms = now_ms;
	g_use_mock_clock = true;
}

uint64_t csg_now_ms(void) {
	if (g_use_mock_clock) return g_mock_clock_ms;
#ifdef CSG_WASM
	return g_mock_clock_ms;
#elif defined(_WIN32)
	return (uint64_t)GetTickCount64();
#else
	struct timespec ts;
	clock_gettime(CLOCK_MONOTONIC, &ts);
	return (uint64_t)ts.tv_sec * 1000u + (uint64_t)(ts.tv_nsec / 1000000L);
#endif
}

csg_addr_t csg_addr_ipv4(uint8_t a, uint8_t b, uint8_t c, uint8_t d, uint16_t port) {
	csg_addr_t addr;
	memset(&addr, 0, sizeof(addr));
	addr.family = CSG_ADDR_IPV4;
	addr.ip[0]  = a;
	addr.ip[1]  = b;
	addr.ip[2]  = c;
	addr.ip[3]  = d;
	addr.port   = port;
	return addr;
}

csg_addr_t csg_addr_loopback(uint16_t port) {
	return csg_addr_ipv4(127, 0, 0, 1, port);
}

csg_addr_t csg_addr_web(uint32_t peer_id) {
	csg_addr_t addr;
	memset(&addr, 0, sizeof(addr));
	addr.family = CSG_ADDR_WEB;
	csg_put_u32(addr.ip, peer_id);
	addr.port = (uint16_t)(peer_id & 0xFFFFu);
	return addr;
}

bool csg_addr_eq(const csg_addr_t *a, const csg_addr_t *b) {
	if (!a || !b) return false;
	if (a->family != b->family || a->port != b->port) return false;
	return memcmp(a->ip, b->ip, sizeof(a->ip)) == 0;
}

/* --- In-memory ring queue helpers --- */

static bool mem_q_push(csg_mem_queue_t *q, const csg_addr_t *from, const uint8_t *data, size_t len) {
	if (!q || !data || len > CSG_MAX_PACKET_SIZE) return false;
	q->send_counter++;
	if (q->drop_every_n > 0 && (q->send_counter % q->drop_every_n) == 0) {
		q->dropped_count++;
		return true; /* Simulated network drop */
	}
	if (q->count >= CSG_MEM_RING_CAP) return false;
	csg_mem_slot_t *slot = &q->slots[q->tail];
	memcpy(slot->data, data, len);
	slot->len = (uint16_t)len;
	if (from) slot->from = *from;
	else memset(&slot->from, 0, sizeof(slot->from));
	q->tail = (q->tail + 1u) % CSG_MEM_RING_CAP;
	q->count++;
	return true;
}

static int mem_q_pop(csg_mem_queue_t *q, csg_addr_t *from, uint8_t *buf, size_t cap) {
	if (!q || q->count == 0) return 0;
	csg_mem_slot_t *slot = &q->slots[q->head];
	if (slot->len > cap) return -1;
	memcpy(buf, slot->data, slot->len);
	if (from) *from = slot->from;
	int n = (int)slot->len;
	q->head = (q->head + 1u) % CSG_MEM_RING_CAP;
	q->count--;
	return n;
}

void csg_mem_pipe_init(csg_mem_pipe_t *pipe) {
	if (!pipe) return;
	memset(pipe, 0, sizeof(*pipe));
	pipe->addr_a = csg_addr_loopback(10001);
	pipe->addr_b = csg_addr_loopback(10002);
}

static int mem_send_dgram(csg_socket_t *s, const csg_addr_t *to, const uint8_t *data, size_t len) {
	(void)to;
	csg_mem_endpoint_t *ep = (csg_mem_endpoint_t *)s->ctx;
	csg_mem_queue_t *q = (ep->side == 0) ? &ep->pipe->a_to_b : &ep->pipe->b_to_a;
	const csg_addr_t *src = (ep->side == 0) ? &ep->pipe->addr_a : &ep->pipe->addr_b;
	return mem_q_push(q, src, data, len) ? (int)len : -1;
}

static int mem_recv_dgram(csg_socket_t *s, csg_addr_t *from, uint8_t *buf, size_t cap) {
	csg_mem_endpoint_t *ep = (csg_mem_endpoint_t *)s->ctx;
	csg_mem_queue_t *q = (ep->side == 0) ? &ep->pipe->b_to_a : &ep->pipe->a_to_b;
	return mem_q_pop(q, from, buf, cap);
}

static uint16_t mem_local_port(csg_socket_t *s) {
	csg_mem_endpoint_t *ep = (csg_mem_endpoint_t *)s->ctx;
	return (ep->side == 0) ? ep->pipe->addr_a.port : ep->pipe->addr_b.port;
}

static void mem_close(csg_socket_t *s) {
	(void)s;
}

void csg_socket_init_mem(csg_socket_t *sock, csg_mem_endpoint_t *ep, csg_mem_pipe_t *pipe, int side) {
	ep->pipe = pipe;
	ep->side = side ? 1 : 0;
	sock->kind = CSG_SOCK_MEM;
	sock->ctx = ep;
	sock->send_dgram = mem_send_dgram;
	sock->recv_dgram = mem_recv_dgram;
	sock->local_port = mem_local_port;
	sock->close = mem_close;
}

/* --- Web transport socket (WebRTC / WebTransport / WebSocket) --- */

static int web_send_dgram(csg_socket_t *s, const csg_addr_t *to, const uint8_t *data, size_t len) {
	csg_web_sock_t *ws = (csg_web_sock_t *)s->ctx;
	const csg_addr_t *dst = to ? to : &ws->peer_addr;
	return mem_q_push(&ws->tx_q, dst, data, len) ? (int)len : -1;
}

static int web_recv_dgram(csg_socket_t *s, csg_addr_t *from, uint8_t *buf, size_t cap) {
	csg_web_sock_t *ws = (csg_web_sock_t *)s->ctx;
	return mem_q_pop(&ws->rx_q, from, buf, cap);
}

static uint16_t web_local_port(csg_socket_t *s) {
	csg_web_sock_t *ws = (csg_web_sock_t *)s->ctx;
	return ws->peer_addr.port;
}

static void web_close(csg_socket_t *s) {
	(void)s;
}

void csg_socket_init_web(csg_socket_t *sock, csg_web_sock_t *ws,
                         csg_web_backend_t backend, uint32_t peer_id) {
	memset(ws, 0, sizeof(*ws));
	ws->backend = backend;
	ws->peer_addr = csg_addr_web(peer_id);
	sock->kind = CSG_SOCK_WEB;
	sock->ctx = ws;
	sock->send_dgram = web_send_dgram;
	sock->recv_dgram = web_recv_dgram;
	sock->local_port = web_local_port;
	sock->close = web_close;
}

bool csg_web_sock_push_rx(csg_web_sock_t *ws, const uint8_t *data, size_t len) {
	if (!ws) return false;
	return mem_q_push(&ws->rx_q, &ws->peer_addr, data, len);
}

int csg_web_sock_pop_tx(csg_web_sock_t *ws, uint8_t *buf, size_t cap) {
	if (!ws) return -1;
	return mem_q_pop(&ws->tx_q, NULL, buf, cap);
}

/* --- RFC 6455 binary WebSocket frame codec --- */

size_t csg_ws_encode_binary(uint8_t *out, size_t out_cap, const uint8_t *payload, size_t len,
                            bool masked, uint32_t mask_key) {
	if (!out || (len > 0 && !payload) || len > 65535u) return 0;
	size_t hdr_len = 2u + (len >= 126u ? 2u : 0u) + (masked ? 4u : 0u);
	if (out_cap < hdr_len + len) return 0;

	out[0] = 0x82u; /* FIN=1, opcode=0x2 (binary) */
	size_t pos = 2u;
	uint8_t mask_bit = masked ? 0x80u : 0x00u;
	if (len < 126u) {
		out[1] = (uint8_t)(mask_bit | (uint8_t)len);
	} else {
		out[1] = (uint8_t)(mask_bit | 126u);
		csg_put_u16(out + 2, (uint16_t)len);
		pos = 4u;
	}

	uint8_t mk[4];
	if (masked) {
		csg_put_u32(mk, mask_key);
		memcpy(out + pos, mk, 4u);
		pos += 4u;
	}
	for (size_t i = 0; i < len; i++) {
		out[pos + i] = masked ? (uint8_t)(payload[i] ^ mk[i & 3u]) : payload[i];
	}
	return pos + len;
}

int csg_ws_decode_frame(const uint8_t *in, size_t in_len, uint8_t *payload_out, size_t out_cap,
                        size_t *consumed_out, uint8_t *opcode_out) {
	if (!in || in_len < 2u) return 0; /* Need more bytes */
	uint8_t opcode = (uint8_t)(in[0] & 0x0Fu);
	bool masked = (in[1] & 0x80u) != 0;
	uint64_t plen = (uint64_t)(in[1] & 0x7Fu);
	size_t pos = 2u;

	if (plen == 126u) {
		if (in_len < 4u) return 0;
		plen = csg_get_u16(in + 2);
		pos = 4u;
	} else if (plen == 127u) {
		if (in_len < 10u) return 0;
		plen = csg_get_u64(in + 2);
		pos = 10u;
	}

	uint8_t mk[4] = {0, 0, 0, 0};
	if (masked) {
		if (in_len < pos + 4u) return 0;
		memcpy(mk, in + pos, 4u);
		pos += 4u;
	}

	if (plen > out_cap) return -1;
	if (in_len < pos + (size_t)plen) return 0;

	if (payload_out && plen > 0) {
		for (size_t i = 0; i < (size_t)plen; i++) {
			payload_out[i] = masked ? (uint8_t)(in[pos + i] ^ mk[i & 3u]) : in[pos + i];
		}
	}
	if (consumed_out) *consumed_out = pos + (size_t)plen;
	if (opcode_out) *opcode_out = opcode;
	return (int)plen;
}

/* --- WebTransport stream length-prefixed frame codec --- */

size_t csg_wt_encode_frame(uint8_t *out, size_t out_cap, const uint8_t *payload, size_t len) {
	if (!out || (len > 0 && !payload) || len > CSG_MAX_PACKET_SIZE) return 0;
	if (out_cap < 2u + len) return 0;
	csg_put_u16(out, (uint16_t)len);
	if (len > 0) memcpy(out + 2u, payload, len);
	return 2u + len;
}

int csg_wt_decode_frame(const uint8_t *in, size_t in_len, uint8_t *payload_out, size_t out_cap,
                        size_t *consumed_out) {
	if (!in || in_len < 2u) return 0;
	uint16_t plen = csg_get_u16(in);
	if (plen > out_cap || plen > CSG_MAX_PACKET_SIZE) return -1;
	if (in_len < 2u + (size_t)plen) return 0;
	if (payload_out && plen > 0) memcpy(payload_out, in + 2u, plen);
	if (consumed_out) *consumed_out = 2u + (size_t)plen;
	return (int)plen;
}

/* --- Native OS UDP socket --- */

#ifndef CSG_WASM
#ifdef _WIN32
static bool g_wsa_inited = false;
static void ensure_wsa(void) {
	if (!g_wsa_inited) {
		WSADATA wd;
		if (WSAStartup(MAKEWORD(2, 2), &wd) == 0) g_wsa_inited = true;
	}
}
#endif

static int udp_send_dgram(csg_socket_t *s, const csg_addr_t *to, const uint8_t *data, size_t len) {
	if (!to || to->family != CSG_ADDR_IPV4) return -1;
	csg_udp_sock_t *u = (csg_udp_sock_t *)s->ctx;
	struct sockaddr_in sa;
	memset(&sa, 0, sizeof(sa));
	sa.sin_family = AF_INET;
	sa.sin_port = htons(to->port);
	memcpy(&sa.sin_addr, to->ip, 4);
#ifdef _WIN32
	int rc = sendto((SOCKET)u->fd, (const char *)data, (int)len, 0,
	                (const struct sockaddr *)&sa, (int)sizeof(sa));
	if (rc == SOCKET_ERROR) {
		int err = WSAGetLastError();
		return (err == WSAEWOULDBLOCK) ? 0 : -1;
	}
	return rc;
#else
	ssize_t rc = sendto((int)u->fd, data, len, 0,
	                    (const struct sockaddr *)&sa, (socklen_t)sizeof(sa));
	if (rc < 0) {
		return (errno == EAGAIN || errno == EWOULDBLOCK) ? 0 : -1;
	}
	return (int)rc;
#endif
}

static int udp_recv_dgram(csg_socket_t *s, csg_addr_t *from, uint8_t *buf, size_t cap) {
	csg_udp_sock_t *u = (csg_udp_sock_t *)s->ctx;
	struct sockaddr_in sa;
	memset(&sa, 0, sizeof(sa));
#ifdef _WIN32
	int salen = (int)sizeof(sa);
	int rc = recvfrom((SOCKET)u->fd, (char *)buf, (int)cap, 0,
	                  (struct sockaddr *)&sa, &salen);
	if (rc == SOCKET_ERROR) {
		int err = WSAGetLastError();
		return (err == WSAEWOULDBLOCK) ? 0 : -1;
	}
#else
	socklen_t salen = (socklen_t)sizeof(sa);
	ssize_t rc = recvfrom((int)u->fd, buf, cap, 0,
	                      (struct sockaddr *)&sa, &salen);
	if (rc < 0) {
		return (errno == EAGAIN || errno == EWOULDBLOCK) ? 0 : -1;
	}
#endif
	if (from) {
		memset(from, 0, sizeof(*from));
		from->family = CSG_ADDR_IPV4;
		memcpy(from->ip, &sa.sin_addr, 4);
		from->port = ntohs(sa.sin_port);
	}
	return (int)rc;
}

static uint16_t udp_local_port(csg_socket_t *s) {
	csg_udp_sock_t *u = (csg_udp_sock_t *)s->ctx;
	return u->bound_port;
}

static void udp_close(csg_socket_t *s) {
	csg_udp_sock_t *u = (csg_udp_sock_t *)s->ctx;
	if (u->fd >= 0) {
#ifdef _WIN32
		closesocket((SOCKET)u->fd);
#else
		close((int)u->fd);
#endif
		u->fd = -1;
	}
}

bool csg_socket_open_udp(csg_socket_t *sock, csg_udp_sock_t *udp, uint16_t bind_port) {
	memset(udp, 0, sizeof(*udp));
	udp->fd = -1;
#ifdef _WIN32
	ensure_wsa();
	SOCKET fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
	if (fd == INVALID_SOCKET) return false;
	u_long nb = 1;
	if (ioctlsocket(fd, FIONBIO, &nb) != 0) {
		closesocket(fd);
		return false;
	}
#else
	int fd = socket(AF_INET, SOCK_DGRAM, 0);
	if (fd < 0) return false;
	int flags = fcntl(fd, F_GETFL, 0);
	if (flags < 0 || fcntl(fd, F_SETFL, flags | O_NONBLOCK) < 0) {
		close(fd);
		return false;
	}
#endif

	struct sockaddr_in sa;
	memset(&sa, 0, sizeof(sa));
	sa.sin_family = AF_INET;
	sa.sin_addr.s_addr = htonl(0x7F000001u);
	sa.sin_port = htons(bind_port);
	if (bind(fd, (const struct sockaddr *)&sa, sizeof(sa)) != 0) {
#ifdef _WIN32
		closesocket(fd);
#else
		close(fd);
#endif
		return false;
	}

	struct sockaddr_in bound;
	memset(&bound, 0, sizeof(bound));
#ifdef _WIN32
	int blen = (int)sizeof(bound);
#else
	socklen_t blen = (socklen_t)sizeof(bound);
#endif
	if (getsockname(fd, (struct sockaddr *)&bound, &blen) == 0) {
		udp->bound_port = ntohs(bound.sin_port);
	}
	udp->fd = (intptr_t)fd;

	sock->kind = CSG_SOCK_UDP;
	sock->ctx = udp;
	sock->send_dgram = udp_send_dgram;
	sock->recv_dgram = udp_recv_dgram;
	sock->local_port = udp_local_port;
	sock->close = udp_close;
	return true;
}
#endif /* !CSG_WASM */
