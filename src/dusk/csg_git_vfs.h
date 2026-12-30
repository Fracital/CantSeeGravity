#ifndef CSG_GIT_VFS_H
#define CSG_GIT_VFS_H

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

struct csg_dusk_vfs;

/* Pure C11 SHA-1 (FIPS 180-4) used for Git content-addressed object IDs. */
void csg_sha1(const uint8_t *data, size_t len, uint8_t out[20]);
void csg_sha1_hex(const uint8_t *data, size_t len, char out_hex[41]);

/* Dispatch a git command operating directly on csg_dusk_vfs.
 * stdout_buf and stderr_buf are malloc'd by callee (caller frees), or NULL when empty.
 * now_sec == 0 uses wall clock time(NULL).
 */
int csg_git_vfs_exec(struct csg_dusk_vfs *vfs,
                     uint64_t now_sec,
                     int argc,
                     const char *const *argv,
                     char **stdout_buf,
                     size_t *stdout_len,
                     char **stderr_buf,
                     size_t *stderr_len,
                     const char *cwd,
                     const char *const *env_keys,
                     const char *const *env_vals,
                     size_t env_count);

#ifdef __cplusplus
}
#endif

#endif /* CSG_GIT_VFS_H */
