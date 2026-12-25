# CantSeeGravity wire protocol specification

Version: 1.0 (protocol magic `0x43534731`, ASCII `CSG1`).

This document specifies the packet format, reliability layer, flow control, fragmentation, keepalive, session resume, and web transport mapping for CantSeeGravity. Every mode of operation (single-process in-memory loopback, split local UI + remote server over UDP, and browser client over WebRTC, WebTransport, or WebSocket) uses the exact same wire frame and state machine.

## Design goals

1. Operate natively over UDP with bounded memory and zero per-packet heap allocation on the steady-state path.
2. Provide three delivery channels over one socket: unreliable datagram, reliable unordered, and reliable ordered.
3. Map identically onto WebRTC DataChannel, WebTransport (HTTP/3 QUIC datagrams and streams), and WebSocket binary frames without changing upper-layer message codecs.
4. Support both single-process mode (in-memory ring pipe) and split mode (local UI process connected to a local or remote server process) through one socket vtable.

## Byte order and framing

All multi-byte integer fields are encoded in big-endian (network byte order). Every datagram starts with a fixed 28-byte header followed by 0 to 1200 bytes of payload.

Maximum safe payload per datagram is `CSG_MTU_PAYLOAD = 1200` bytes (total packet size at most 1228 bytes) so packets fit within the IPv6 minimum MTU of 1280 bytes with IP and UDP headers.

### Fixed header layout (28 bytes)

| Offset | Size | Field | Description |
|---|---|---|---|
| 0 | 4 | `magic` | Protocol magic `0x43534731` (`"CSG1"`) |
| 4 | 1 | `version` | Protocol version (`1`) |
| 5 | 1 | `type` | Packet type (see table below) |
| 6 | 1 | `flags` | Bitmask of frame flags |
| 7 | 1 | `channel` | Channel ID (`0` = unreliable, `1` = reliable unordered, `2` = reliable ordered) |
| 8 | 4 | `session_id` | 32-bit session identifier assigned by server on `HELLO_ACK` |
| 12 | 2 | `seq` | 16-bit packet sequence number (RFC 1982 wrap-around) |
| 14 | 2 | `ack` | Highest 16-bit sequence number received from peer |
| 16 | 4 | `ack_bits` | 32-bit selective ACK bitmask for `ack - 1` through `ack - 32` |
| 20 | 2 | `window` | Advertised receive window in packets (credit-based flow control) |
| 22 | 2 | `payload_len` | Payload length in bytes (`0..1200`) |
| 24 | 4 | `crc32` | IEEE 802.3 CRC-32 over bytes `[0..23]` and payload `[28..28+payload_len-1]` |

### Packet types

| Value | Name | Direction | Purpose |
|---|---|---|---|
| `0x01` | `CSG_PKT_HELLO` | Client -> Server | Initiate a new session; payload carries 8-byte client nonce |
| `0x02` | `CSG_PKT_HELLO_ACK` | Server -> Client | Accept session; payload carries 8-byte client nonce + 16-byte resume token |
| `0x03` | `CSG_PKT_DATA` | Bidirectional | Application payload (unfragmented or fragmented if `CSG_FLAG_FRAGMENT` is set) |
| `0x04` | `CSG_PKT_ACK` | Bidirectional | Pure acknowledgement and window update with empty payload |
| `0x05` | `CSG_PKT_PING` | Bidirectional | Keepalive probe; payload carries 8-byte monotonic timestamp in microseconds |
| `0x06` | `CSG_PKT_PONG` | Bidirectional | Keepalive reply echoing the 8-byte timestamp from `PING` |
| `0x07` | `CSG_PKT_RESUME` | Client -> Server | Resume an existing session; payload carries 16-byte resume token + 2-byte last server seq |
| `0x08` | `CSG_PKT_RESUME_ACK` | Server -> Client | Confirm session resume; payload carries 16-byte refreshed token + 2-byte last client seq |
| `0x09` | `CSG_PKT_CLOSE` | Bidirectional | Graceful disconnect; optional 2-byte reason code |

### Frame flags

| Bit | Name | Meaning |
|---|---|---|
| `0x01` | `CSG_FLAG_RELIABLE` | Sender expects acknowledgement and will retransmit until ACKed |
| `0x02` | `CSG_FLAG_ORDERED` | Receiver must deliver in sequence order per channel |
| `0x04` | `CSG_FLAG_FRAGMENT` | Payload begins with a 6-byte fragment header |
| `0x08` | `CSG_FLAG_RETRANSMIT` | Packet is a retransmission (excluded from Karn RTT sampling) |
| `0x10` | `CSG_FLAG_SESSION_MIGRATE` | Peer address changed; authenticate via session_id + resume token |

## Sequence numbers

Sequence numbers are unsigned 16-bit integers (`uint16_t`). Ordering uses signed 16-bit half-space comparison (RFC 1982):

```c
static inline bool csg_seq_gt(uint16_t a, uint16_t b) {
    return ((a > b) && (uint16_t)(a - b) <= 32768u) ||
           ((a < b) && (uint16_t)(b - a) > 32768u);
}
```

Unreliable packets do not advance the reliable send sequence counter when sent on channel 0 without `CSG_FLAG_RELIABLE`, or they share the packet sequence space for ACK telemetry while bypassing the retransmit queue. In this implementation, every transmitted data packet receives a monotonic 16-bit `seq`, and only packets marked `CSG_FLAG_RELIABLE` are retained in the retransmit ring buffer.

## Reliability and retransmission

### Selective acknowledgement (SACK)

Every outbound packet carries:

- `ack`: the highest `seq` observed from the peer.
- `ack_bits`: bit `i` (for `0 <= i < 32`) is `1` if packet `ack - 1 - i` has been received.

When a peer receives a packet, it marks `ack` and every set bit in `ack_bits` as acknowledged in its send ring buffer, freeing those slots and advancing the congestion window.

### RTT estimation and RTO backoff

RTT is measured from `PING`/`PONG` pairs and from first-transmission ACKs (skipping packets with `CSG_FLAG_RETRANSMIT` per Karn's algorithm). Smoothed RTT follows RFC 6298:

- Initial `srtt = 100 ms`, `rttvar = 50 ms`, `rto = 200 ms`.
- On sample `R`:
  - `rttvar = (3 * rttvar + |srtt - R|) / 4`
  - `srtt = (7 * srtt + R) / 8`
  - `rto = clamp(srtt + 4 * rttvar, 30 ms, 4000 ms)`
- On retransmit timeout for a slot, the slot's next retry interval doubles (exponential backoff capped at 4000 ms), up to `CSG_MAX_RETRIES = 10` before marking the session dead.
- Fast retransmit: if 3 newer sequence numbers are ACKed past an unacked reliable packet, the sender retransmits that packet immediately without waiting for RTO.

## Flow control and congestion control

1. **Receive window**: Each packet advertises `window` (remaining free slots in the receiver's reorder/receive queue, up to `CSG_WINDOW_MAX = 32`). The sender does not exceed `min(peer_window, cwnd)` unacknowledged reliable packets in flight.
2. **Congestion window (AIMD)**:
   - Starts at `cwnd = 16` packets (in fixed-point units of `1/16` packet).
   - On each newly ACKed reliable packet: `cwnd = min(cwnd + 1/cwnd, 64)`.
   - On retransmit timeout: `cwnd = max(cwnd / 2, 4)`.
3. **Backpressure**: When the in-flight window is full, `csg_transport_send()` returns `CSG_ERR_WOULD_BLOCK` so the caller can pace or coalesce UI/state frames without unbounded heap growth.

## Fragmentation and reassembly

Messages larger than `CSG_MTU_PAYLOAD` (1200 bytes) are split into fragments of at most `CSG_FRAG_DATA_MAX = 1194` bytes each, up to `CSG_MAX_FRAGMENTS = 16` (maximum reassembled message size: 19,104 bytes).

Each fragment packet sets `CSG_FLAG_FRAGMENT` and prepends a 6-byte fragment header inside the payload:

| Offset | Size | Field | Description |
|---|---|---|---|
| 0 | 2 | `msg_id` | Per-sender monotonic message identifier |
| 2 | 1 | `frag_idx` | Zero-based fragment index (`0 .. frag_count - 1`) |
| 3 | 1 | `frag_count` | Total number of fragments (`1 .. 64`) |
| 4 | 2 | `total_len` | Total reassembled message length in bytes |

The receiver maintains a fixed pool of `CSG_REASM_SLOTS = 4` reassembly buffers. Incomplete reassembly slots expire after `CSG_REASM_TIMEOUT_MS = 5000 ms`. Duplicate fragments are ignored idempotently.

## Keepalive and idle detection

- If no packet has been sent to an active peer for `CSG_KEEPALIVE_MS = 2000 ms`, the transport emits a `CSG_PKT_PING` containing the current 64-bit monotonic microsecond clock.
- Receiving `CSG_PKT_PING` immediately emits `CSG_PKT_PONG` with the echoed 8-byte payload.
- If no valid packet is received from a connected peer for `CSG_IDLE_TIMEOUT_MS = 15000 ms`, the session transitions to `CSG_STATE_DISCONNECTED` (preserving the resume token for reconnection).

## Session establishment and session resume

### New session

1. Client sends `CSG_PKT_HELLO` with `session_id = 0` and an 8-byte random `client_nonce`.
2. Server allocates a `session_id` (non-zero 32-bit ID) and a 16-byte `resume_token`, then replies with `CSG_PKT_HELLO_ACK` carrying `client_nonce || resume_token`.
3. Client validates `client_nonce`, records `session_id` and `resume_token`, and enters `CSG_STATE_CONNECTED`.

### Session resume and peer migration

1. After a network change, idle timeout, or browser tab reload, the client sends `CSG_PKT_RESUME` with its stored `session_id`, `CSG_FLAG_SESSION_MIGRATE`, and payload `resume_token (16 bytes) || last_server_seq (2 bytes)`.
2. Server looks up `session_id`, verifies `resume_token` in constant time, updates the peer's remote address (UDP IP/port or web transport handle), rotates `resume_token`, and replies with `CSG_PKT_RESUME_ACK` carrying `new_resume_token (16 bytes) || last_client_seq (2 bytes)`.
3. Both sides continue with sequence continuity and flush any unacknowledged reliable packets still in the send ring.

## Web transport mapping

The C transport sits above a thin `csg_socket_t` interface (`send_dgram`, `recv_dgram`, `close`). Browser builds map `csg_socket_t` onto whichever web transport is available, in preference order:

### 1. WebRTC DataChannel (preferred for browser UDP parity)

- Channel 0 (`unreliable`): mapped onto an unordered, unreliable `RTCDataChannel` (`{ ordered: false, maxRetransmits: 0 }`). Every `send_dgram` sends one binary `ArrayBuffer` containing the complete 28-byte CSG header + payload.
- Reliability, SACK, fragmentation, and flow control run in the C WASM transport identically to native UDP.

### 2. WebTransport (HTTP/3 over QUIC)

- Datagram mode: `session.datagrams.writable` / `readable` carries raw CSG packets (28-byte header + payload) with zero extra framing, matching native UDP semantics directly.
- Stream fallback (when QUIC datagrams are blocked or MTU is restricted): a bidirectional WebTransport stream carries length-prefixed CSG frames (`uint16_t big-endian frame_len` followed by the raw CSG packet).

### 3. WebSocket fallback (universal compatibility)

- Runs over a standard RFC 6455 binary WebSocket (`ws://` or `wss://`).
- Each binary WebSocket message carries exactly one raw CSG packet (28-byte header + payload).
- When running over TCP/WebSocket, the CSG sequence, ACK, fragmentation, and session-resume state machine remains active so the server and C core observe identical message framing and session migration across UDP and WebSocket clients.

## Process topology modes

| Mode | Socket backend | Description |
|---|---|---|
| Single-process | `CSG_SOCK_MEM` | Local UI and C core run in one process connected via lock-free/bounded in-memory ring queues carrying raw CSG frames. Zero syscalls, deterministic testing, identical protocol invariants. |
| Split mode (native) | `CSG_SOCK_UDP` | Local UI process and local/remote server process communicate over non-blocking UDP sockets (`127.0.0.1` or LAN/WAN). |
| Split mode (web) | `CSG_SOCK_WEB` | Browser WASM UI connects to the server (or holyWisp edge gateway) via WebRTC DataChannel, WebTransport, or WebSocket binary frames. |
