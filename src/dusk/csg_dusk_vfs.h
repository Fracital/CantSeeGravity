#ifndef CSG_DUSK_VFS_H
#define CSG_DUSK_VFS_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* POSIX-like constants matching web/ui/dusk/guest_vfs.js. */
#define CSG_VFS_S_IFMT   0170000u
#define CSG_VFS_S_IFREG  0100000u
#define CSG_VFS_S_IFDIR  0040000u
#define CSG_VFS_S_IFLNK  0120000u
#define CSG_VFS_PERM_MASK 07777u

#define CSG_VFS_DEFAULT_UID 1000u
#define CSG_VFS_DEFAULT_GID 1000u
#define CSG_VFS_DEFAULT_FILE_MODE 0644u
#define CSG_VFS_DEFAULT_DIR_MODE  0755u
#define CSG_VFS_DEFAULT_LINK_MODE 0777u

#define CSG_VFS_PATH_MAX      1024u
#define CSG_VFS_NAME_MAX       255u
#define CSG_VFS_MAX_LINK_HOPS   40u

#define CSG_VFS_SNAPSHOT_MAGIC   "CSGVFS01"
#define CSG_VFS_SNAPSHOT_VERSION 1u

/* Access flags passed to csg_vfs_policy_fn. */
#define CSG_VFS_ACCESS_READ   (1u << 0)
#define CSG_VFS_ACCESS_WRITE  (1u << 1)
#define CSG_VFS_ACCESS_EXEC   (1u << 2)
#define CSG_VFS_ACCESS_CREATE (1u << 3)
#define CSG_VFS_ACCESS_DELETE (1u << 4)

/* Error codes mirroring POSIX negative errno values in guest_vfs.js. */
typedef enum {
    CSG_VFS_OK               =   0,
    CSG_VFS_ERR_EPERM        =  -1,
    CSG_VFS_ERR_ENOENT       =  -2,
    CSG_VFS_ERR_EIO          =  -5,
    CSG_VFS_ERR_EBADF        =  -9,
    CSG_VFS_ERR_ENOMEM       = -12,
    CSG_VFS_ERR_EACCES       = -13,
    CSG_VFS_ERR_EBUSY        = -16,
    CSG_VFS_ERR_EEXIST       = -17,
    CSG_VFS_ERR_ENOTDIR      = -20,
    CSG_VFS_ERR_EISDIR       = -21,
    CSG_VFS_ERR_EINVAL       = -22,
    CSG_VFS_ERR_ENOSPC       = -28,
    CSG_VFS_ERR_EROFS        = -30,
    CSG_VFS_ERR_ENAMETOOLONG = -36,
    CSG_VFS_ERR_ENOTEMPTY    = -39,
    CSG_VFS_ERR_ELOOP        = -40,
    CSG_VFS_ERR_CORRUPT      = -74
} csg_vfs_err_t;

/*
 * Firejail / sandbox path policy callback.
 * Called on every VFS operation with the canonicalized path and one or more
 * CSG_VFS_ACCESS_* flags. Return CSG_VFS_OK (0) to allow, or a negative
 * CSG_VFS_ERR_* code (typically CSG_VFS_ERR_EACCES or CSG_VFS_ERR_EROFS) to deny.
 */
typedef int (*csg_vfs_policy_fn)(void *ctx,
                                 const char *canon_path,
                                 uint32_t access_flags);

/* Optional monotonic/wall-clock callback returning milliseconds since epoch. */
typedef uint64_t (*csg_vfs_clock_fn)(void *ctx);

typedef struct {
    size_t max_bytes;       /* 0 means unlimited total file/symlink bytes */
    size_t max_inodes;      /* 0 means unlimited inode count (excluding /) */
    bool read_only;         /* If true, reject all mutating operations with EROFS */
    csg_vfs_policy_fn policy_fn;
    void *policy_ctx;
    csg_vfs_clock_fn clock_fn;
    void *clock_ctx;
} csg_vfs_config_t;

typedef struct {
    uint64_t ino;
    uint32_t mode;          /* File type (CSG_VFS_S_IF*) | permission bits */
    uint32_t nlink;
    uint32_t uid;
    uint32_t gid;
    size_t size;            /* Byte length (for symlink: target string length) */
    uint64_t atime_ms;
    uint64_t mtime_ms;
    uint64_t ctime_ms;
    uint64_t birthtime_ms;
    bool is_file;
    bool is_dir;
    bool is_symlink;
} csg_vfs_stat_t;

typedef struct {
    char name[CSG_VFS_NAME_MAX + 1u];
    uint32_t mode;
    bool is_dir;
    bool is_symlink;
} csg_vfs_dirent_t;

typedef struct {
    size_t used_bytes;
    size_t max_bytes;
    size_t used_inodes;
    size_t max_inodes;
} csg_vfs_usage_t;

/* Opaque VFS inode entry stored in internal table. */
typedef struct csg_vfs_node csg_vfs_node_t;

/* Primary VFS structure (zero-initialize or pass to csg_vfs_init*). */
typedef struct csg_dusk_vfs {
    csg_vfs_node_t *nodes;
    size_t node_count;
    size_t node_cap;
    int32_t *hash_slots;
    size_t hash_cap;
    size_t hash_tombstones;
    uint64_t next_ino;
    size_t used_bytes;
    size_t used_inodes;
    size_t max_bytes;
    size_t max_inodes;
    bool read_only;
    bool is_overlay;
    const struct csg_dusk_vfs *lower;
    csg_vfs_policy_fn policy_fn;
    void *policy_ctx;
    csg_vfs_clock_fn clock_fn;
    void *clock_ctx;
    uint64_t logical_clock;
    char cwd[CSG_VFS_PATH_MAX];
} csg_dusk_vfs_t;

/* Lifecycle and configuration. */
int csg_vfs_init(csg_dusk_vfs_t *vfs);
int csg_vfs_init_ex(csg_dusk_vfs_t *vfs, const csg_vfs_config_t *cfg);
int csg_vfs_init_overlay(csg_dusk_vfs_t *upper,
                         const csg_dusk_vfs_t *lower,
                         const csg_vfs_config_t *cfg);
void csg_vfs_free(csg_dusk_vfs_t *vfs);

int csg_vfs_set_policy(csg_dusk_vfs_t *vfs, csg_vfs_policy_fn fn, void *ctx);
int csg_vfs_set_clock(csg_dusk_vfs_t *vfs, csg_vfs_clock_fn fn, void *ctx);
int csg_vfs_set_quota(csg_dusk_vfs_t *vfs, size_t max_bytes, size_t max_inodes);
int csg_vfs_set_read_only(csg_dusk_vfs_t *vfs, bool read_only);
int csg_vfs_set_cwd(csg_dusk_vfs_t *vfs, const char *path);
const char *csg_vfs_get_cwd(const csg_dusk_vfs_t *vfs);
int csg_vfs_usage(const csg_dusk_vfs_t *vfs, csg_vfs_usage_t *out);

/* Copy-on-write overlay management. */
int csg_vfs_overlay_commit(csg_dusk_vfs_t *upper, csg_dusk_vfs_t *target_lower);
int csg_vfs_overlay_discard(csg_dusk_vfs_t *upper);
int csg_vfs_overlay_reset(csg_dusk_vfs_t *upper);
bool csg_vfs_overlay_is_whiteout(const csg_dusk_vfs_t *vfs, const char *path);
bool csg_vfs_overlay_has_changes(const csg_dusk_vfs_t *vfs);
size_t csg_vfs_overlay_upper_count(const csg_dusk_vfs_t *vfs);

/* Path hardening and utilities. */
int csg_vfs_canonicalize_len(const char *path,
                             size_t len,
                             char *out,
                             size_t out_cap);
int csg_vfs_canonicalize(const char *path, char *out, size_t out_cap);
int csg_vfs_resolve_path(const char *cwd,
                         const char *path,
                         char *out,
                         size_t out_cap);
bool csg_vfs_is_canonical_path(const char *path);
bool csg_vfs_path_is_within(const char *canon_path, const char *canon_prefix);
int csg_vfs_realpath(const csg_dusk_vfs_t *vfs,
                     const char *path,
                     char *out,
                     size_t out_cap);
const char *csg_vfs_strerror(int err);

/* Directory and file operations. */
int csg_vfs_mkdir(csg_dusk_vfs_t *vfs, const char *path, uint32_t mode);
int csg_vfs_mkdir_p(csg_dusk_vfs_t *vfs, const char *path, uint32_t mode);
int csg_vfs_write_file(csg_dusk_vfs_t *vfs,
                       const char *path,
                       const void *data,
                       size_t len,
                       uint32_t mode);
int csg_vfs_append_file(csg_dusk_vfs_t *vfs,
                        const char *path,
                        const void *data,
                        size_t len);
int csg_vfs_read_file(const csg_dusk_vfs_t *vfs,
                      const char *path,
                      uint8_t **out_data,
                      size_t *out_len);
int csg_vfs_read_file_text(const csg_dusk_vfs_t *vfs,
                           const char *path,
                           char **out_text,
                           size_t *out_len);
int csg_vfs_stat(const csg_dusk_vfs_t *vfs,
                 const char *path,
                 csg_vfs_stat_t *out);
int csg_vfs_lstat(const csg_dusk_vfs_t *vfs,
                  const char *path,
                  csg_vfs_stat_t *out);
int csg_vfs_readdir(const csg_dusk_vfs_t *vfs,
                    const char *path,
                    csg_vfs_dirent_t **out_entries,
                    size_t *out_count);
void csg_vfs_readdir_free(csg_vfs_dirent_t *entries);
int csg_vfs_unlink(csg_dusk_vfs_t *vfs, const char *path);
int csg_vfs_rmdir(csg_dusk_vfs_t *vfs, const char *path);
int csg_vfs_rm_rf(csg_dusk_vfs_t *vfs, const char *path);
int csg_vfs_rename(csg_dusk_vfs_t *vfs,
                   const char *old_path,
                   const char *new_path);
int csg_vfs_copy(csg_dusk_vfs_t *vfs,
                 const char *src_path,
                 const char *dst_path);
int csg_vfs_symlink(csg_dusk_vfs_t *vfs,
                    const char *target,
                    const char *link_path);
int csg_vfs_readlink(const csg_dusk_vfs_t *vfs,
                     const char *path,
                     char *out,
                     size_t out_cap);
int csg_vfs_chmod(csg_dusk_vfs_t *vfs, const char *path, uint32_t mode);
int csg_vfs_chown(csg_dusk_vfs_t *vfs,
                  const char *path,
                  uint32_t uid,
                  uint32_t gid);
int csg_vfs_utimes(csg_dusk_vfs_t *vfs,
                   const char *path,
                   uint64_t atime_ms,
                   uint64_t mtime_ms);
bool csg_vfs_exists(const csg_dusk_vfs_t *vfs, const char *path);
bool csg_vfs_is_dir(const csg_dusk_vfs_t *vfs, const char *path);
bool csg_vfs_is_file(const csg_dusk_vfs_t *vfs, const char *path);
bool csg_vfs_is_symlink(const csg_dusk_vfs_t *vfs, const char *path);

/* Snapshot serialization (deterministic binary format with CRC-32). */
int csg_vfs_export_snapshot(const csg_dusk_vfs_t *vfs,
                            uint8_t **out_buf,
                            size_t *out_len);
int csg_vfs_import_snapshot(csg_dusk_vfs_t *vfs,
                            const uint8_t *buf,
                            size_t len);

#ifdef __cplusplus
}
#endif

#endif /* CSG_DUSK_VFS_H */
