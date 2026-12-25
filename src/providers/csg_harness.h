#ifndef CSG_HARNESS_H
#define CSG_HARNESS_H

#include "providers/csg_provider.h"

#include <stddef.h>
#include <stdint.h>

typedef struct csg_harness_env {
    const char *os_stainless;     /* "Linux", "MacOS", "Windows" */
    const char *os_node;          /* "linux", "darwin", "win32" */
    const char *arch_node;        /* "x64", "arm64" */
    const char *arch_go;          /* "amd64", "arm64" */
    const char *node_version;     /* e.g. "v22.14.0" */
    const char *claude_version;   /* e.g. "2.1.333" */
    const char *gemini_version;   /* e.g. "0.74.1" */
    const char *agy_version;      /* e.g. "2.42.0" */
} csg_harness_env_t;

void csg_harness_detect_defaults(csg_harness_env_t *out);

const char *csg_harness_map_stainless_os(const char *platform);
const char *csg_harness_map_stainless_arch(const char *arch);
const char *csg_harness_map_go_arch(const char *arch);

/* Pure C11 cryptographic hashes used for deterministic session IDs and PKCE. */
void csg_sha256(const uint8_t *data, size_t len, uint8_t out_digest[32]);
void csg_md5(const uint8_t *data, size_t len, uint8_t out_digest[16]);

/*
 * Deterministic UUIDv4-shaped ID matching toolCompat.js deterministicUuid():
 * sha256(seed) -> xxxxxxxx-xxxx-4xxx-axxx-xxxxxxxxxxxx
 */
void csg_harness_deterministic_uuid(const char *seed, char out_uuid[37]);

/*
 * Deterministic 16-hex MiniMax session ID matching toolCompat.js:
 * md5("mavis:" + seed)[0..15]
 */
void csg_harness_minimax_session_id(const char *seed, char out_hex[17]);

/*
 * Formats Claude Code OAuth attribution system block:
 * "x-anthropic-billing-header: cc_version=<ver>.cli; cc_entrypoint=cli;"
 */
int csg_harness_format_claude_billing_header(
    const char *cli_version,
    const char *entrypoint,
    char *out_buf,
    size_t out_cap
);

/* Formats the exact first-party User-Agent string for the given provider. */
int csg_harness_format_user_agent(
    csg_provider_id_t provider,
    const csg_request_ctx_t *ctx,
    char *out_buf,
    size_t out_cap
);

#endif
