#ifndef CSG_MOBILE_MESH_H
#define CSG_MOBILE_MESH_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Native C11 port of the Jetski mobile WebRTC mesh crypto and proxy codec
 * recovered from antigravity-android.apkm:
 *   - libagy_webrtc_jni.so: WebrtcNatives.nativeBuildChannelBinding (0x1452c2),
 *     DataChannel label "mesh-dc" (0x101aa)
 *   - assets/jetski_core_bundle.qbc: webrtc_proxy_codec & mesh_signaling_protocol
 *
 * Pure ISO C11, zero heap allocations, zero external crypto library deps.
 */

#define CSG_SHA256_DIGEST_LEN   32u
#define CSG_MESH_DC_LABEL       "mesh-dc"
#define CSG_MESH_FRAME_MAGIC    0x4D455348u /* "MESH" */
#define CSG_MESH_MAX_CHUNK_LEN  16384u

typedef enum csg_mesh_frame_kind {
    CSG_MESH_FRAME_REQ_CHUNK  = 1,
    CSG_MESH_FRAME_RESP_CHUNK = 2,
    CSG_MESH_FRAME_CANCEL     = 3,
    CSG_MESH_FRAME_HEARTBEAT  = 4,
} csg_mesh_frame_kind_t;

typedef struct csg_mesh_frame_hdr {
    uint32_t magic;
    uint32_t request_id;
    uint16_t seq;
    uint16_t flags;       /* bit 0 = final chunk, bit 1 = error */
    uint8_t  kind;        /* csg_mesh_frame_kind_t */
    uint8_t  reserved;
    uint16_t payload_len;
} csg_mesh_frame_hdr_t;

#define CSG_MESH_HDR_WIRE_SIZE 16u
#define CSG_MESH_FLAG_FINAL    0x0001u
#define CSG_MESH_FLAG_ERROR    0x0002u

/* Pure C11 SHA-256 / HMAC-SHA256 / HKDF-SHA256 (RFC 5869). */
void csg_sha256(const uint8_t *data, size_t len, uint8_t out[CSG_SHA256_DIGEST_LEN]);
void csg_hmac_sha256(
    const uint8_t *key, size_t key_len,
    const uint8_t *msg, size_t msg_len,
    uint8_t out[CSG_SHA256_DIGEST_LEN]
);
bool csg_hkdf_sha256(
    const uint8_t *salt, size_t salt_len,
    const uint8_t *ikm, size_t ikm_len,
    const uint8_t *info, size_t info_len,
    uint8_t *okm, size_t okm_len
);

/*
 * Exact wire transcript encoder recovered via IDA Pro Hex-Rays from
 * libagy_webrtc_jni.so (WebrtcNatives.nativeBuildChannelBinding 0x1452c2 ->
 * sub_147C07 -> sub_14C53D):
 *   [u32_be(input_len) | input]
 *   [u32_be(len(fp_lo) + len(fp_hi) + 8)]
 *   [u32_be(len(fp_lo)) | fp_lo]
 *   [u32_be(len(fp_hi)) | fp_hi]
 * where (fp_lo, fp_hi) are local_fp and remote_fp sorted by strcmp().
 * Returns bytes written to out_buf, or 0 on error/insufficient capacity.
 */
size_t csg_mesh_encode_channel_binding_transcript(
    const uint8_t *input, size_t input_len,
    const char *local_fp,
    const char *remote_fp,
    uint8_t *out_buf, size_t out_cap
);

/*
 * Channel binding proof derivation using HKDF-SHA256 with info
 * "agy-mesh-channel-binding-v1".
 */
bool csg_mesh_build_channel_binding(
    const uint8_t *dtls_fingerprint, size_t fp_len,
    const uint8_t *challenge_nonce, size_t nonce_len,
    uint8_t out_binding[CSG_SHA256_DIGEST_LEN]
);

/*
 * Proxy codec framing (webrtc_proxy_codec port).
 * Encodes/decodes a single mesh-dc frame into caller-supplied buffer.
 */
size_t csg_mesh_encode_frame(
    const csg_mesh_frame_hdr_t *hdr,
    const uint8_t *payload,
    uint8_t *out_buf,
    size_t out_cap
);

bool csg_mesh_decode_frame(
    const uint8_t *in_buf,
    size_t in_len,
    csg_mesh_frame_hdr_t *out_hdr,
    const uint8_t **out_payload
);

/*
 * Strips Authorization / Proxy-Authorization headers from CRLF-delimited
 * header blocks (port of webrtc_proxy_codec_stripAuthorizationHeaders).
 * Returns output length written to out_buf.
 */
size_t csg_mesh_strip_auth_headers(
    const char *headers_in,
    size_t in_len,
    char *out_buf,
    size_t out_cap
);

#endif /* CSG_MOBILE_MESH_H */
