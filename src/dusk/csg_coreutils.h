#ifndef CSG_COREUTILS_H
#define CSG_COREUTILS_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

struct csg_dusk_vfs;

typedef struct csg_coreutils_ctx {
	struct csg_dusk_vfs *vfs;
	uint64_t now_sec; /* 0 uses wall clock time(NULL) */
	const char *username; /* NULL defaults to "user" */
	uint32_t uid;
	uint32_t gid;
} csg_coreutils_ctx;

/* Returns 1 if name is a built-in coreutil or git, 0 otherwise. */
int csg_coreutils_is_builtin(const char *name);

/* External command dispatch callback compatible with csg_bash_cmd_fn.
 * stdout_buf and stderr_buf are malloc'd by callee (caller frees), or NULL when empty.
 */
int csg_coreutils_dispatch(void *ctx,
                           int argc,
                           const char *const *argv,
                           const char *stdin_buf,
                           size_t stdin_len,
                           char **stdout_buf,
                           size_t *stdout_len,
                           char **stderr_buf,
                           size_t *stderr_len,
                           const char *cwd,
                           const char *const *env_keys,
                           const char *const *env_vals,
                           size_t env_count);

/* Pure C11 SHA-256 (FIPS 180-4). */
void csg_sha256(const uint8_t *data, size_t len, uint8_t out[32]);
void csg_sha256_hex(const uint8_t *data, size_t len, char out_hex[65]);

#ifdef __cplusplus
}
#endif

#endif /* CSG_COREUTILS_H */
