#include "csg_dusk_vfs.h"

#include <stdlib.h>
#include <string.h>

#define CSG_VFS_NODE_REG      1u
#define CSG_VFS_NODE_DIR      2u
#define CSG_VFS_NODE_LNK      3u
#define CSG_VFS_NODE_WHITEOUT 4u

#define CSG_VFS_NODE_FLAG_OPAQUE 0x01u

#define CSG_VFS_SNAP_HEADER_LEN 32u
#define CSG_VFS_SNAP_ENTRY_HDR  56u
#define CSG_VFS_SNAP_CRC_LEN     4u

struct csg_vfs_node {
    char *path;
    size_t path_len;
    uint64_t path_hash;
    uint8_t type;
    uint8_t flags;
    uint64_t ino;
    uint32_t mode;
    uint32_t uid;
    uint32_t gid;
    uint64_t atime_ms;
    uint64_t mtime_ms;
    uint64_t ctime_ms;
    uint64_t birthtime_ms;
    uint8_t *data;
    size_t size;
    size_t cap;
};

/* --- Little-endian encoding helpers --- */

static void put_u16_le(uint8_t *p, uint16_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
}

static void put_u32_le(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)(v & 0xffu);
    p[1] = (uint8_t)((v >> 8) & 0xffu);
    p[2] = (uint8_t)((v >> 16) & 0xffu);
    p[3] = (uint8_t)((v >> 24) & 0xffu);
}

static void put_u64_le(uint8_t *p, uint64_t v) {
    put_u32_le(p, (uint32_t)(v & 0xffffffffu));
    put_u32_le(p + 4, (uint32_t)((v >> 32) & 0xffffffffu));
}

static uint16_t get_u16_le(const uint8_t *p) {
    return (uint16_t)((uint16_t)p[0] | ((uint16_t)p[1] << 8));
}

static uint32_t get_u32_le(const uint8_t *p) {
    return ((uint32_t)p[0]) |
           ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) |
           ((uint32_t)p[3] << 24);
}

static uint64_t get_u64_le(const uint8_t *p) {
    return ((uint64_t)get_u32_le(p)) |
           ((uint64_t)get_u32_le(p + 4) << 32);
}

static uint32_t vfs_crc32(const uint8_t *data, size_t len) {
    /* 16-entry nibble table: ~4x faster than bit-by-bit with only 64 bytes of rodata. */
    static const uint32_t k_tbl[16] = {
        0x00000000u, 0x1db71064u, 0x3b6e20c8u, 0x26d930acu,
        0x76dc4190u, 0x6b6b51f4u, 0x4db26158u, 0x5005713cu,
        0xedb88320u, 0xf00f9344u, 0xd6d6a3e8u, 0xcb61b38cu,
        0x9b64c2b0u, 0x86d3d2d4u, 0xa00ae278u, 0xbdbdf21cu
    };
    uint32_t crc = 0xffffffffu;
    size_t i;
    for (i = 0; i < len; i++) {
        crc ^= (uint32_t)data[i];
        crc = (crc >> 4) ^ k_tbl[crc & 0x0fu];
        crc = (crc >> 4) ^ k_tbl[crc & 0x0fu];
    }
    return ~crc;
}

static char *vfs_strdup_len(const char *s, size_t len) {
    char *copy = (char *)malloc(len + 1u);
    if (!copy) return NULL;
    if (len > 0) memcpy(copy, s, len);
    copy[len] = '\0';
    return copy;
}

static uint64_t vfs_now_ms(csg_dusk_vfs_t *vfs) {
    if (vfs && vfs->clock_fn) {
        return vfs->clock_fn(vfs->clock_ctx);
    }
    if (!vfs) return 0;
    vfs->logical_clock++;
    return vfs->logical_clock;
}

static uint32_t vfs_mode_ifmt(uint8_t type) {
    switch (type) {
    case CSG_VFS_NODE_REG: return CSG_VFS_S_IFREG;
    case CSG_VFS_NODE_DIR: return CSG_VFS_S_IFDIR;
    case CSG_VFS_NODE_LNK: return CSG_VFS_S_IFLNK;
    default: return 0u;
    }
}

/* --- Path helpers --- */

const char *csg_vfs_strerror(int err) {
    switch (err) {
    case CSG_VFS_OK:               return "ok";
    case CSG_VFS_ERR_EPERM:        return "operation not permitted";
    case CSG_VFS_ERR_ENOENT:       return "no such file or directory";
    case CSG_VFS_ERR_EIO:          return "i/o error";
    case CSG_VFS_ERR_EBADF:        return "bad file descriptor";
    case CSG_VFS_ERR_ENOMEM:       return "out of memory";
    case CSG_VFS_ERR_EACCES:       return "permission denied";
    case CSG_VFS_ERR_EBUSY:        return "resource busy";
    case CSG_VFS_ERR_EEXIST:       return "file exists";
    case CSG_VFS_ERR_ENOTDIR:      return "not a directory";
    case CSG_VFS_ERR_EISDIR:       return "is a directory";
    case CSG_VFS_ERR_EINVAL:       return "invalid argument";
    case CSG_VFS_ERR_ENOSPC:       return "no space left on device";
    case CSG_VFS_ERR_EROFS:        return "read-only file system";
    case CSG_VFS_ERR_ENAMETOOLONG: return "name too long";
    case CSG_VFS_ERR_ENOTEMPTY:    return "directory not empty";
    case CSG_VFS_ERR_ELOOP:        return "too many symbolic links";
    case CSG_VFS_ERR_CORRUPT:      return "corrupt snapshot data";
    default:                       return "unknown error";
    }
}

bool csg_vfs_is_canonical_path(const char *path) {
    size_t len;
    size_t i;
    size_t seg_len;
    if (!path || path[0] != '/') return false;
    len = strlen(path);
    if (len == 0 || len >= CSG_VFS_PATH_MAX) return false;
    if (len == 1) return true;
    if (path[len - 1] == '/') return false;
    i = 1;
    while (i < len) {
        size_t start = i;
        while (i < len && path[i] != '/') {
            i++;
        }
        seg_len = i - start;
        if (seg_len == 0) return false;
        if (seg_len > CSG_VFS_NAME_MAX) return false;
        if (seg_len == 1 && path[start] == '.') return false;
        if (seg_len == 2 && path[start] == '.' && path[start + 1] == '.') return false;
        if (i < len && path[i] == '/') i++;
    }
    return true;
}

bool csg_vfs_path_is_within(const char *canon_path, const char *canon_prefix) {
    size_t plen;
    if (!csg_vfs_is_canonical_path(canon_path)) return false;
    if (!csg_vfs_is_canonical_path(canon_prefix)) return false;
    plen = strlen(canon_prefix);
    if (plen == 1 && canon_prefix[0] == '/') return true;
    if (strncmp(canon_path, canon_prefix, plen) != 0) return false;
    return canon_path[plen] == '\0' || canon_path[plen] == '/';
}

int csg_vfs_canonicalize_len(const char *path,
                             size_t len,
                             char *out,
                             size_t out_cap) {
    size_t i;
    size_t seg_offsets[CSG_VFS_PATH_MAX / 2u + 1u];
    size_t seg_count = 0;
    size_t pos = 0;

    if (!path || !out || out_cap < 2u) return CSG_VFS_ERR_EINVAL;
    if (len == 0) return CSG_VFS_ERR_EINVAL;
    if (len >= CSG_VFS_PATH_MAX) return CSG_VFS_ERR_ENAMETOOLONG;
    for (i = 0; i < len; i++) {
        if (path[i] == '\0') return CSG_VFS_ERR_EINVAL;
    }
    if (path[0] != '/') return CSG_VFS_ERR_EINVAL;

    i = 0;
    while (i < len) {
        size_t start;
        size_t seg_len;
        while (i < len && path[i] == '/') i++;
        if (i >= len) break;
        start = i;
        while (i < len && path[i] != '/') i++;
        seg_len = i - start;
        if (seg_len > CSG_VFS_NAME_MAX) return CSG_VFS_ERR_ENAMETOOLONG;
        if (seg_len == 1 && path[start] == '.') {
            continue;
        }
        if (seg_len == 2 && path[start] == '.' && path[start + 1] == '.') {
            if (seg_count == 0) {
                return CSG_VFS_ERR_EACCES;
            }
            seg_count--;
            pos = seg_offsets[seg_count];
            continue;
        }
        if (pos + 1u + seg_len >= out_cap || pos + 1u + seg_len >= CSG_VFS_PATH_MAX) {
            return CSG_VFS_ERR_ENAMETOOLONG;
        }
        seg_offsets[seg_count++] = pos;
        out[pos++] = '/';
        memcpy(out + pos, path + start, seg_len);
        pos += seg_len;
    }

    if (pos == 0) {
        out[0] = '/';
        out[1] = '\0';
        return CSG_VFS_OK;
    }
    out[pos] = '\0';
    return CSG_VFS_OK;
}

int csg_vfs_canonicalize(const char *path, char *out, size_t out_cap) {
    if (!path) return CSG_VFS_ERR_EINVAL;
    return csg_vfs_canonicalize_len(path, strlen(path), out, out_cap);
}

int csg_vfs_resolve_path(const char *cwd,
                         const char *path,
                         char *out,
                         size_t out_cap) {
    char combined[CSG_VFS_PATH_MAX];
    size_t cwd_len;
    size_t path_len;
    if (!path || !out || out_cap < 2u) return CSG_VFS_ERR_EINVAL;
    path_len = strlen(path);
    if (path_len == 0) return CSG_VFS_ERR_EINVAL;
    if (path_len >= CSG_VFS_PATH_MAX) return CSG_VFS_ERR_ENAMETOOLONG;
    if (path[0] == '/') {
        return csg_vfs_canonicalize_len(path, path_len, out, out_cap);
    }
    if (!cwd || cwd[0] != '/') cwd = "/";
    cwd_len = strlen(cwd);
    if (cwd_len >= CSG_VFS_PATH_MAX) return CSG_VFS_ERR_ENAMETOOLONG;
    if (cwd_len + 1u + path_len >= sizeof(combined)) {
        return CSG_VFS_ERR_ENAMETOOLONG;
    }
    memcpy(combined, cwd, cwd_len);
    combined[cwd_len] = '/';
    memcpy(combined + cwd_len + 1u, path, path_len);
    combined[cwd_len + 1u + path_len] = '\0';
    return csg_vfs_canonicalize_len(combined, cwd_len + 1u + path_len, out, out_cap);
}

static void vfs_parent_of(const char *canon, char *parent_out, size_t cap) {
    const char *slash;
    size_t len;
    if (!canon || !parent_out || cap < 2u) return;
    if (strcmp(canon, "/") == 0) {
        parent_out[0] = '/';
        parent_out[1] = '\0';
        return;
    }
    slash = strrchr(canon, '/');
    if (!slash || slash == canon) {
        parent_out[0] = '/';
        parent_out[1] = '\0';
        return;
    }
    len = (size_t)(slash - canon);
    if (len >= cap) len = cap - 1u;
    memcpy(parent_out, canon, len);
    parent_out[len] = '\0';
}

static bool vfs_is_direct_child(const char *parent, const char *candidate, const char **name_out) {
    size_t plen = strlen(parent);
    const char *rest;
    if (strcmp(candidate, "/") == 0) return false;
    if (plen == 1 && parent[0] == '/') {
        if (candidate[0] != '/') return false;
        rest = candidate + 1;
    } else {
        if (strncmp(candidate, parent, plen) != 0) return false;
        if (candidate[plen] != '/') return false;
        rest = candidate + plen + 1;
    }
    if (!rest[0] || strchr(rest, '/') != NULL) return false;
    if (name_out) *name_out = rest;
    return true;
}

/* --- Internal node table management --- */

static void node_free_contents(csg_vfs_node_t *n) {
    free(n->path);
    free(n->data);
    memset(n, 0, sizeof(*n));
}

#define CSG_VFS_HASH_EMPTY     (-1)
#define CSG_VFS_HASH_TOMBSTONE (-2)

static uint64_t vfs_path_hash(const char *s, size_t len) {
    uint64_t h = 14695981039346656037ULL;
    size_t i;
    for (i = 0; i < len; i++) {
        h ^= (uint64_t)(unsigned char)s[i];
        h *= 1099511628211ULL;
    }
    return h;
}

static void vfs_hash_rebuild(csg_dusk_vfs_t *vfs, size_t min_cap) {
    size_t cap = 64u;
    int32_t *slots;
    size_t i;
    size_t mask;
    while (cap < min_cap) {
        if (cap > (size_t)-1 / 2u) return;
        cap *= 2u;
    }
    if (cap > (size_t)-1 / sizeof(int32_t)) return;
    slots = (int32_t *)malloc(cap * sizeof(int32_t));
    if (!slots) return;
    for (i = 0; i < cap; i++) slots[i] = CSG_VFS_HASH_EMPTY;
    mask = cap - 1u;
    for (i = 0; i < vfs->node_count; i++) {
        size_t pos = (size_t)(vfs->nodes[i].path_hash & mask);
        while (slots[pos] >= 0) {
            pos = (pos + 1u) & mask;
        }
        slots[pos] = (int32_t)i;
    }
    free(vfs->hash_slots);
    vfs->hash_slots = slots;
    vfs->hash_cap = cap;
    vfs->hash_tombstones = 0u;
}

static void vfs_hash_insert(csg_dusk_vfs_t *vfs, int32_t node_idx) {
    size_t mask;
    size_t pos;
    if (!vfs->hash_slots ||
        (vfs->node_count + vfs->hash_tombstones) * 10u >= vfs->hash_cap * 7u) {
        size_t target = vfs->node_count * 2u + 16u;
        vfs_hash_rebuild(vfs, target);
        if (vfs->hash_slots) return;
    }
    if (!vfs->hash_slots) return;
    mask = vfs->hash_cap - 1u;
    pos = (size_t)(vfs->nodes[node_idx].path_hash & mask);
    while (vfs->hash_slots[pos] >= 0) {
        pos = (pos + 1u) & mask;
    }
    if (vfs->hash_slots[pos] == CSG_VFS_HASH_TOMBSTONE && vfs->hash_tombstones > 0u) {
        vfs->hash_tombstones--;
    }
    vfs->hash_slots[pos] = node_idx;
}

static int node_find_index(const csg_dusk_vfs_t *vfs, const char *canon_path) {
    size_t i;
    size_t len;
    if (!vfs || !canon_path) return -1;
    len = strlen(canon_path);
    if (vfs->hash_slots && vfs->hash_cap > 0u) {
        uint64_t h = vfs_path_hash(canon_path, len);
        size_t mask = vfs->hash_cap - 1u;
        size_t pos = (size_t)(h & mask);
        for (;;) {
            int32_t idx = vfs->hash_slots[pos];
            if (idx == CSG_VFS_HASH_EMPTY) return -1;
            if (idx >= 0) {
                const csg_vfs_node_t *n = &vfs->nodes[idx];
                if (n->path_hash == h && n->path_len == len &&
                    memcmp(n->path, canon_path, len) == 0) {
                    return (int)idx;
                }
            }
            pos = (pos + 1u) & mask;
        }
    }
    for (i = 0; i < vfs->node_count; i++) {
        if (vfs->nodes[i].path_len == len &&
            memcmp(vfs->nodes[i].path, canon_path, len) == 0) {
            return (int)i;
        }
    }
    return -1;
}

static csg_vfs_node_t *node_find_upper(const csg_dusk_vfs_t *vfs, const char *canon_path) {
    int idx = node_find_index(vfs, canon_path);
    return (idx >= 0) ? &vfs->nodes[idx] : NULL;
}

static int vfs_reserve_nodes(csg_dusk_vfs_t *vfs, size_t needed) {
    size_t new_cap;
    csg_vfs_node_t *grown;
    if (needed <= vfs->node_cap) return CSG_VFS_OK;
    new_cap = (vfs->node_cap == 0) ? 32u : vfs->node_cap;
    while (new_cap < needed) {
        if (new_cap > (size_t)-1 / 2u) return CSG_VFS_ERR_ENOMEM;
        new_cap *= 2u;
    }
    if (new_cap > (size_t)-1 / sizeof(csg_vfs_node_t)) return CSG_VFS_ERR_ENOMEM;
    grown = (csg_vfs_node_t *)realloc(vfs->nodes, new_cap * sizeof(csg_vfs_node_t));
    if (!grown) return CSG_VFS_ERR_ENOMEM;
    vfs->nodes = grown;
    vfs->node_cap = new_cap;
    return CSG_VFS_OK;
}

static bool vfs_counts_as_inode(const char *path, uint8_t type) {
    if (type == CSG_VFS_NODE_WHITEOUT) return false;
    if (strcmp(path, "/") == 0) return false;
    return true;
}

static bool vfs_counts_as_bytes(uint8_t type) {
    return type == CSG_VFS_NODE_REG || type == CSG_VFS_NODE_LNK;
}

static int vfs_check_quota_add(const csg_dusk_vfs_t *vfs,
                               size_t add_bytes,
                               size_t add_inodes) {
    if (vfs->max_bytes > 0) {
        if (add_bytes > vfs->max_bytes || vfs->used_bytes > vfs->max_bytes - add_bytes) {
            return CSG_VFS_ERR_ENOSPC;
        }
    }
    if (vfs->max_inodes > 0) {
        if (add_inodes > vfs->max_inodes || vfs->used_inodes > vfs->max_inodes - add_inodes) {
            return CSG_VFS_ERR_ENOSPC;
        }
    }
    return CSG_VFS_OK;
}

static int vfs_insert_node(csg_dusk_vfs_t *vfs,
                           const char *canon_path,
                           uint8_t type,
                           uint8_t flags,
                           uint32_t mode,
                           uint32_t uid,
                           uint32_t gid,
                           const uint8_t *data,
                           size_t data_len,
                           uint64_t now_ms,
                           csg_vfs_node_t **out_node) {
    size_t add_inodes = vfs_counts_as_inode(canon_path, type) ? 1u : 0u;
    size_t add_bytes = vfs_counts_as_bytes(type) ? data_len : 0u;
    int rc;
    csg_vfs_node_t *n;
    char *path_copy;
    uint8_t *buf = NULL;

    rc = vfs_check_quota_add(vfs, add_bytes, add_inodes);
    if (rc != CSG_VFS_OK) return rc;

    rc = vfs_reserve_nodes(vfs, vfs->node_count + 1u);
    if (rc != CSG_VFS_OK) return rc;

    size_t path_len = strlen(canon_path);
    path_copy = vfs_strdup_len(canon_path, path_len);
    if (!path_copy) return CSG_VFS_ERR_ENOMEM;

    if (data_len > 0) {
        buf = (uint8_t *)malloc(data_len);
        if (!buf) {
            free(path_copy);
            return CSG_VFS_ERR_ENOMEM;
        }
        memcpy(buf, data, data_len);
    }

    n = &vfs->nodes[vfs->node_count++];
    memset(n, 0, sizeof(*n));
    n->path = path_copy;
    n->path_len = path_len;
    n->path_hash = vfs_path_hash(path_copy, path_len);
    n->type = type;
    n->flags = flags;
    n->ino = vfs->next_ino++;
    n->mode = mode & CSG_VFS_PERM_MASK;
    n->uid = uid;
    n->gid = gid;
    n->atime_ms = now_ms;
    n->mtime_ms = now_ms;
    n->ctime_ms = now_ms;
    n->birthtime_ms = now_ms;
    n->data = buf;
    n->size = data_len;
    n->cap = data_len;

    vfs_hash_insert(vfs, (int32_t)(vfs->node_count - 1u));
    vfs->used_bytes += add_bytes;
    vfs->used_inodes += add_inodes;
    if (out_node) *out_node = n;
    return CSG_VFS_OK;
}

static void vfs_remove_index(csg_dusk_vfs_t *vfs, int idx) {
    csg_vfs_node_t *n;
    size_t last;
    uint64_t removed_hash;
    if (!vfs || idx < 0 || (size_t)idx >= vfs->node_count) return;
    n = &vfs->nodes[idx];
    removed_hash = n->path_hash;
    if (vfs_counts_as_inode(n->path, n->type) && vfs->used_inodes > 0) {
        vfs->used_inodes--;
    }
    if (vfs_counts_as_bytes(n->type) && vfs->used_bytes >= n->size) {
        vfs->used_bytes -= n->size;
    }
    if (vfs->hash_slots && vfs->hash_cap > 0u) {
        size_t mask = vfs->hash_cap - 1u;
        size_t pos = (size_t)(removed_hash & mask);
        for (;;) {
            int32_t s = vfs->hash_slots[pos];
            if (s == CSG_VFS_HASH_EMPTY) break;
            if (s == idx) {
                vfs->hash_slots[pos] = CSG_VFS_HASH_TOMBSTONE;
                vfs->hash_tombstones++;
                break;
            }
            pos = (pos + 1u) & mask;
        }
    }
    node_free_contents(n);
    last = vfs->node_count - 1u;
    if ((size_t)idx != last) {
        uint64_t moved_hash = vfs->nodes[last].path_hash;
        vfs->nodes[idx] = vfs->nodes[last];
        if (vfs->hash_slots && vfs->hash_cap > 0u) {
            size_t mask = vfs->hash_cap - 1u;
            size_t pos = (size_t)(moved_hash & mask);
            for (;;) {
                int32_t s = vfs->hash_slots[pos];
                if (s == CSG_VFS_HASH_EMPTY) break;
                if (s == (int32_t)last) {
                    vfs->hash_slots[pos] = (int32_t)idx;
                    break;
                }
                pos = (pos + 1u) & mask;
            }
        }
    }
    vfs->node_count = last;
}

/* Check whether any ancestor of canon_path in vfs is a whiteout or opaque dir. */
static bool vfs_ancestor_masks_lower(const csg_dusk_vfs_t *vfs, const char *canon_path) {
    char anc[CSG_VFS_PATH_MAX];
    if (!vfs || !canon_path || strcmp(canon_path, "/") == 0) return false;
    vfs_parent_of(canon_path, anc, sizeof(anc));
    for (;;) {
        const csg_vfs_node_t *n = node_find_upper(vfs, anc);
        if (n) {
            if (n->type == CSG_VFS_NODE_WHITEOUT) return true;
            if (n->type == CSG_VFS_NODE_DIR && (n->flags & CSG_VFS_NODE_FLAG_OPAQUE)) {
                return true;
            }
        }
        if (strcmp(anc, "/") == 0) break;
        vfs_parent_of(anc, anc, sizeof(anc));
    }
    return false;
}

static const csg_vfs_node_t *vfs_lookup_lower_only(const csg_dusk_vfs_t *vfs,
                                                   const char *canon_path) {
    const csg_vfs_node_t *n;
    if (!vfs || !vfs->is_overlay || !vfs->lower) return NULL;
    if (vfs_ancestor_masks_lower(vfs, canon_path)) return NULL;
    /* Recursive lookup in lower layer. */
    vfs = vfs->lower;
    while (vfs) {
        n = node_find_upper(vfs, canon_path);
        if (n) {
            if (n->type == CSG_VFS_NODE_WHITEOUT) return NULL;
            return n;
        }
        if (!vfs->is_overlay || !vfs->lower) break;
        if (vfs_ancestor_masks_lower(vfs, canon_path)) return NULL;
        vfs = vfs->lower;
    }
    return NULL;
}

static const csg_vfs_node_t *vfs_lookup_effective(const csg_dusk_vfs_t *vfs,
                                                  const char *canon_path,
                                                  bool *is_upper_out) {
    const csg_vfs_node_t *n;
    if (!vfs || !canon_path) return NULL;
    n = node_find_upper(vfs, canon_path);
    if (n) {
        if (n->type == CSG_VFS_NODE_WHITEOUT) return NULL;
        if (is_upper_out) *is_upper_out = true;
        return n;
    }
    if (vfs->is_overlay && vfs->lower) {
        n = vfs_lookup_lower_only(vfs, canon_path);
        if (n) {
            if (is_upper_out) *is_upper_out = false;
            return n;
        }
    }
    return NULL;
}

/* --- Policy and read-only checks --- */

static int vfs_check_policy(const csg_dusk_vfs_t *vfs,
                            const char *canon_path,
                            uint32_t access_flags) {
    if (!vfs) return CSG_VFS_ERR_EINVAL;
    if (vfs->read_only &&
        (access_flags & (CSG_VFS_ACCESS_WRITE | CSG_VFS_ACCESS_CREATE | CSG_VFS_ACCESS_DELETE))) {
        return CSG_VFS_ERR_EROFS;
    }
    if (vfs->policy_fn) {
        int rc = vfs->policy_fn(vfs->policy_ctx, canon_path, access_flags);
        if (rc != 0) return rc;
    }
    return CSG_VFS_OK;
}

/* --- Symlink resolution with ELOOP limit --- */

static int vfs_resolve_symlinks(const csg_dusk_vfs_t *vfs,
                                const char *input_path,
                                bool follow_last,
                                char *out,
                                size_t out_cap) {
    char pending[CSG_VFS_PATH_MAX * 2u];
    char current[CSG_VFS_PATH_MAX];
    char next[CSG_VFS_PATH_MAX];
    size_t pending_len;
    size_t cur_len;
    unsigned int hops = 0;
    int rc;

    if (!vfs || !input_path || !out || out_cap < 2u) return CSG_VFS_ERR_EINVAL;

    rc = csg_vfs_resolve_path(vfs->cwd, input_path, pending, sizeof(pending));
    if (rc != CSG_VFS_OK) return rc;
    pending_len = strlen(pending);

    current[0] = '\0';
    cur_len = 0;

    for (;;) {
        size_t p = 0;
        size_t start;
        size_t seg_len;
        const char *rest;
        size_t rest_len;
        const csg_vfs_node_t *node;

        while (p < pending_len && pending[p] == '/') p++;
        if (p >= pending_len) break;

        start = p;
        while (p < pending_len && pending[p] != '/') p++;
        seg_len = p - start;
        if (seg_len > CSG_VFS_NAME_MAX) return CSG_VFS_ERR_ENAMETOOLONG;

        rest = pending + p;
        rest_len = pending_len - p;
        while (rest_len > 0 && *rest == '/') {
            rest++;
            rest_len--;
        }

        if (seg_len == 1 && pending[start] == '.') {
            if (rest_len > 0) {
                memmove(pending, rest, rest_len);
            }
            pending[rest_len] = '\0';
            pending_len = rest_len;
            continue;
        }
        if (seg_len == 2 && pending[start] == '.' && pending[start + 1] == '.') {
            if (cur_len == 0) return CSG_VFS_ERR_EACCES;
            while (cur_len > 0 && current[cur_len - 1] != '/') cur_len--;
            if (cur_len > 0) cur_len--;
            current[cur_len] = '\0';
            if (rest_len > 0) {
                memmove(pending, rest, rest_len);
            }
            pending[rest_len] = '\0';
            pending_len = rest_len;
            continue;
        }

        if (cur_len + 1u + seg_len >= sizeof(next)) {
            return CSG_VFS_ERR_ENAMETOOLONG;
        }
        if (cur_len > 0) memcpy(next, current, cur_len);
        next[cur_len] = '/';
        memcpy(next + cur_len + 1u, pending + start, seg_len);
        next[cur_len + 1u + seg_len] = '\0';

        if (rest_len == 0 && !follow_last) {
            cur_len = cur_len + 1u + seg_len;
            memcpy(current, next, cur_len + 1u);
            break;
        }

        node = vfs_lookup_effective(vfs, next, NULL);
        if (node && node->type == CSG_VFS_NODE_LNK) {
            char new_pending[CSG_VFS_PATH_MAX * 2u];
            size_t tlen = node->size;
            if (++hops > CSG_VFS_MAX_LINK_HOPS) {
                return CSG_VFS_ERR_ELOOP;
            }
            if (tlen == 0 || tlen >= CSG_VFS_PATH_MAX) {
                return CSG_VFS_ERR_EINVAL;
            }
            if (node->data[0] == '/') {
                current[0] = '\0';
                cur_len = 0;
            }
            if (rest_len > 0) {
                if (tlen + 1u + rest_len >= sizeof(new_pending)) {
                    return CSG_VFS_ERR_ENAMETOOLONG;
                }
                memcpy(new_pending, node->data, tlen);
                new_pending[tlen] = '/';
                memcpy(new_pending + tlen + 1u, rest, rest_len);
                new_pending[tlen + 1u + rest_len] = '\0';
                pending_len = tlen + 1u + rest_len;
            } else {
                if (tlen >= sizeof(new_pending)) {
                    return CSG_VFS_ERR_ENAMETOOLONG;
                }
                memcpy(new_pending, node->data, tlen);
                new_pending[tlen] = '\0';
                pending_len = tlen;
            }
            memcpy(pending, new_pending, pending_len + 1u);
            continue;
        }

        cur_len = cur_len + 1u + seg_len;
        memcpy(current, next, cur_len + 1u);
        if (rest_len > 0) {
            memmove(pending, rest, rest_len);
        }
        pending[rest_len] = '\0';
        pending_len = rest_len;
    }

    if (cur_len == 0) {
        out[0] = '/';
        out[1] = '\0';
        return CSG_VFS_OK;
    }
    if (cur_len + 1u > out_cap) return CSG_VFS_ERR_ENAMETOOLONG;
    memcpy(out, current, cur_len + 1u);
    return CSG_VFS_OK;
}

/* Copy-up helper: ensure node at canon_path exists in upper table. */
static int vfs_copy_up_if_needed(csg_dusk_vfs_t *vfs,
                                 const char *canon_path,
                                 csg_vfs_node_t **out_upper) {
    csg_vfs_node_t *u = node_find_upper(vfs, canon_path);
    const csg_vfs_node_t *lower_node;
    int rc;
    if (u && u->type != CSG_VFS_NODE_WHITEOUT) {
        *out_upper = u;
        return CSG_VFS_OK;
    }
    if (!vfs->is_overlay || !vfs->lower) {
        return CSG_VFS_ERR_ENOENT;
    }
    lower_node = vfs_lookup_lower_only(vfs, canon_path);
    if (!lower_node) {
        return CSG_VFS_ERR_ENOENT;
    }
    if (u && u->type == CSG_VFS_NODE_WHITEOUT) {
        return CSG_VFS_ERR_ENOENT;
    }
    rc = vfs_insert_node(vfs,
                         canon_path,
                         lower_node->type,
                         lower_node->flags,
                         lower_node->mode,
                         lower_node->uid,
                         lower_node->gid,
                         lower_node->data,
                         lower_node->size,
                         lower_node->mtime_ms,
                         out_upper);
    if (rc == CSG_VFS_OK) {
        (*out_upper)->atime_ms = lower_node->atime_ms;
        (*out_upper)->ctime_ms = lower_node->ctime_ms;
        (*out_upper)->birthtime_ms = lower_node->birthtime_ms;
    }
    return rc;
}

static void vfs_node_to_stat(const csg_vfs_node_t *n, csg_vfs_stat_t *out) {
    memset(out, 0, sizeof(*out));
    out->ino = n->ino;
    out->mode = vfs_mode_ifmt(n->type) | (n->mode & CSG_VFS_PERM_MASK);
    out->nlink = (n->type == CSG_VFS_NODE_DIR) ? 2u : 1u;
    out->uid = n->uid;
    out->gid = n->gid;
    out->size = (n->type == CSG_VFS_NODE_DIR) ? 0u : n->size;
    out->atime_ms = n->atime_ms;
    out->mtime_ms = n->mtime_ms;
    out->ctime_ms = n->ctime_ms;
    out->birthtime_ms = n->birthtime_ms;
    out->is_file = (n->type == CSG_VFS_NODE_REG);
    out->is_dir = (n->type == CSG_VFS_NODE_DIR);
    out->is_symlink = (n->type == CSG_VFS_NODE_LNK);
}

static void vfs_touch_dir_if_upper(csg_dusk_vfs_t *vfs, const char *dir_path) {
    csg_vfs_node_t *n = node_find_upper(vfs, dir_path);
    if (n && n->type == CSG_VFS_NODE_DIR) {
        uint64_t now = vfs_now_ms(vfs);
        n->mtime_ms = now;
        n->ctime_ms = now;
    }
}

/* --- Lifecycle and configuration --- */

int csg_vfs_init_ex(csg_dusk_vfs_t *vfs, const csg_vfs_config_t *cfg) {
    int rc;
    uint64_t now;
    if (!vfs) return CSG_VFS_ERR_EINVAL;
    memset(vfs, 0, sizeof(*vfs));
    vfs->next_ino = 1u;
    vfs->cwd[0] = '/';
    vfs->cwd[1] = '\0';
    if (cfg) {
        vfs->max_bytes = cfg->max_bytes;
        vfs->max_inodes = cfg->max_inodes;
        vfs->read_only = cfg->read_only;
        vfs->policy_fn = cfg->policy_fn;
        vfs->policy_ctx = cfg->policy_ctx;
        vfs->clock_fn = cfg->clock_fn;
        vfs->clock_ctx = cfg->clock_ctx;
    }
    now = vfs_now_ms(vfs);
    rc = vfs_insert_node(vfs,
                         "/",
                         CSG_VFS_NODE_DIR,
                         0u,
                         CSG_VFS_DEFAULT_DIR_MODE,
                         0u,
                         0u,
                         NULL,
                         0u,
                         now,
                         NULL);
    if (rc != CSG_VFS_OK) {
        csg_vfs_free(vfs);
        return rc;
    }
    return CSG_VFS_OK;
}

int csg_vfs_init(csg_dusk_vfs_t *vfs) {
    return csg_vfs_init_ex(vfs, NULL);
}

int csg_vfs_init_overlay(csg_dusk_vfs_t *upper,
                         const csg_dusk_vfs_t *lower,
                         const csg_vfs_config_t *cfg) {
    if (!upper || !lower) return CSG_VFS_ERR_EINVAL;
    memset(upper, 0, sizeof(*upper));
    upper->next_ino = lower->next_ino + 1000000u;
    upper->is_overlay = true;
    upper->lower = lower;
    memcpy(upper->cwd, lower->cwd, sizeof(upper->cwd));
    if (cfg) {
        upper->max_bytes = cfg->max_bytes;
        upper->max_inodes = cfg->max_inodes;
        upper->read_only = cfg->read_only;
        upper->policy_fn = cfg->policy_fn;
        upper->policy_ctx = cfg->policy_ctx;
        upper->clock_fn = cfg->clock_fn;
        upper->clock_ctx = cfg->clock_ctx;
    }
    return CSG_VFS_OK;
}

void csg_vfs_free(csg_dusk_vfs_t *vfs) {
    size_t i;
    if (!vfs) return;
    for (i = 0; i < vfs->node_count; i++) {
        node_free_contents(&vfs->nodes[i]);
    }
    free(vfs->nodes);
    free(vfs->hash_slots);
    memset(vfs, 0, sizeof(*vfs));
}

int csg_vfs_set_policy(csg_dusk_vfs_t *vfs, csg_vfs_policy_fn fn, void *ctx) {
    if (!vfs) return CSG_VFS_ERR_EINVAL;
    vfs->policy_fn = fn;
    vfs->policy_ctx = ctx;
    return CSG_VFS_OK;
}

int csg_vfs_set_clock(csg_dusk_vfs_t *vfs, csg_vfs_clock_fn fn, void *ctx) {
    if (!vfs) return CSG_VFS_ERR_EINVAL;
    vfs->clock_fn = fn;
    vfs->clock_ctx = ctx;
    return CSG_VFS_OK;
}

int csg_vfs_set_quota(csg_dusk_vfs_t *vfs, size_t max_bytes, size_t max_inodes) {
    if (!vfs) return CSG_VFS_ERR_EINVAL;
    vfs->max_bytes = max_bytes;
    vfs->max_inodes = max_inodes;
    return CSG_VFS_OK;
}

int csg_vfs_set_read_only(csg_dusk_vfs_t *vfs, bool read_only) {
    if (!vfs) return CSG_VFS_ERR_EINVAL;
    vfs->read_only = read_only;
    return CSG_VFS_OK;
}

int csg_vfs_set_cwd(csg_dusk_vfs_t *vfs, const char *path) {
    char resolved[CSG_VFS_PATH_MAX];
    int rc;
    const csg_vfs_node_t *n;
    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, true, resolved, sizeof(resolved));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, resolved, CSG_VFS_ACCESS_READ | CSG_VFS_ACCESS_EXEC);
    if (rc != CSG_VFS_OK) return rc;
    n = vfs_lookup_effective(vfs, resolved, NULL);
    if (!n) return CSG_VFS_ERR_ENOENT;
    if (n->type != CSG_VFS_NODE_DIR) return CSG_VFS_ERR_ENOTDIR;
    memcpy(vfs->cwd, resolved, strlen(resolved) + 1u);
    return CSG_VFS_OK;
}

const char *csg_vfs_get_cwd(const csg_dusk_vfs_t *vfs) {
    if (!vfs) return "/";
    return vfs->cwd;
}

int csg_vfs_usage(const csg_dusk_vfs_t *vfs, csg_vfs_usage_t *out) {
    if (!vfs || !out) return CSG_VFS_ERR_EINVAL;
    out->used_bytes = vfs->used_bytes;
    out->max_bytes = vfs->max_bytes;
    out->used_inodes = vfs->used_inodes;
    out->max_inodes = vfs->max_inodes;
    return CSG_VFS_OK;
}

/* --- Overlay lifecycle --- */

int csg_vfs_overlay_discard(csg_dusk_vfs_t *upper) {
    size_t i;
    if (!upper || !upper->is_overlay) return CSG_VFS_ERR_EINVAL;
    for (i = 0; i < upper->node_count; i++) {
        node_free_contents(&upper->nodes[i]);
    }
    upper->node_count = 0;
    if (upper->hash_slots) {
        for (i = 0; i < upper->hash_cap; i++) {
            upper->hash_slots[i] = CSG_VFS_HASH_EMPTY;
        }
    }
    upper->hash_tombstones = 0;
    upper->used_bytes = 0;
    upper->used_inodes = 0;
    return CSG_VFS_OK;
}

int csg_vfs_overlay_reset(csg_dusk_vfs_t *upper) {
    return csg_vfs_overlay_discard(upper);
}

bool csg_vfs_overlay_is_whiteout(const csg_dusk_vfs_t *vfs, const char *path) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *n;
    if (!vfs || !path || !vfs->is_overlay) return false;
    if (csg_vfs_resolve_path(vfs->cwd, path, canon, sizeof(canon)) != CSG_VFS_OK) {
        return false;
    }
    n = node_find_upper(vfs, canon);
    return n && n->type == CSG_VFS_NODE_WHITEOUT;
}

bool csg_vfs_overlay_has_changes(const csg_dusk_vfs_t *vfs) {
    return vfs && vfs->is_overlay && vfs->node_count > 0;
}

size_t csg_vfs_overlay_upper_count(const csg_dusk_vfs_t *vfs) {
    if (!vfs || !vfs->is_overlay) return 0u;
    return vfs->node_count;
}

static void vfs_remove_subtree_raw(csg_dusk_vfs_t *vfs,
                                   const char *canon_prefix,
                                   bool include_self) {
    size_t i = 0;
    while (i < vfs->node_count) {
        const char *p = vfs->nodes[i].path;
        bool match = include_self ? csg_vfs_path_is_within(p, canon_prefix)
                                  : (strcmp(p, canon_prefix) != 0 &&
                                     csg_vfs_path_is_within(p, canon_prefix));
        if (match) {
            vfs_remove_index(vfs, (int)i);
        } else {
            i++;
        }
    }
}

static int vfs_node_cmp_path(const void *a, const void *b) {
    const csg_vfs_node_t *const *na = (const csg_vfs_node_t *const *)a;
    const csg_vfs_node_t *const *nb = (const csg_vfs_node_t *const *)b;
    return strcmp((*na)->path, (*nb)->path);
}

int csg_vfs_overlay_commit(csg_dusk_vfs_t *upper, csg_dusk_vfs_t *target_lower) {
    size_t i;
    csg_vfs_node_t **sorted = NULL;
    csg_dusk_vfs_t staged;
    int rc = CSG_VFS_OK;

    if (!upper || !upper->is_overlay || !target_lower) return CSG_VFS_ERR_EINVAL;
    if (target_lower->read_only) return CSG_VFS_ERR_EROFS;
    if (upper->node_count == 0) return CSG_VFS_OK;

    /* Stage commit on a deep clone so any quota/OOM error leaves target_lower untouched. */
    memset(&staged, 0, sizeof(staged));
    staged.next_ino = target_lower->next_ino;
    staged.max_bytes = target_lower->max_bytes;
    staged.max_inodes = target_lower->max_inodes;
    staged.is_overlay = target_lower->is_overlay;
    staged.lower = target_lower->lower;

    for (i = 0; i < target_lower->node_count; i++) {
        const csg_vfs_node_t *src = &target_lower->nodes[i];
        csg_vfs_node_t *cloned = NULL;
        size_t saved_max_bytes = staged.max_bytes;
        size_t saved_max_inodes = staged.max_inodes;
        staged.max_bytes = 0u;
        staged.max_inodes = 0u;
        rc = vfs_insert_node(&staged,
                             src->path,
                             src->type,
                             src->flags,
                             src->mode,
                             src->uid,
                             src->gid,
                             src->data,
                             src->size,
                             src->mtime_ms,
                             &cloned);
        staged.max_bytes = saved_max_bytes;
        staged.max_inodes = saved_max_inodes;
        if (rc != CSG_VFS_OK) {
            csg_vfs_free(&staged);
            return rc;
        }
        cloned->ino = src->ino;
        cloned->atime_ms = src->atime_ms;
        cloned->ctime_ms = src->ctime_ms;
        cloned->birthtime_ms = src->birthtime_ms;
    }

    sorted = (csg_vfs_node_t **)malloc(upper->node_count * sizeof(csg_vfs_node_t *));
    if (!sorted) {
        csg_vfs_free(&staged);
        return CSG_VFS_ERR_ENOMEM;
    }
    for (i = 0; i < upper->node_count; i++) {
        sorted[i] = &upper->nodes[i];
    }
    qsort(sorted, upper->node_count, sizeof(csg_vfs_node_t *), vfs_node_cmp_path);

    /* Pass 1: apply whiteouts and clear children of opaque dirs on staged copy. */
    for (i = 0; i < upper->node_count; i++) {
        const csg_vfs_node_t *u = sorted[i];
        if (u->type == CSG_VFS_NODE_WHITEOUT) {
            vfs_remove_subtree_raw(&staged, u->path, true);
        } else if (u->type == CSG_VFS_NODE_DIR && (u->flags & CSG_VFS_NODE_FLAG_OPAQUE)) {
            vfs_remove_subtree_raw(&staged, u->path, false);
        }
    }

    /* Pass 2: upsert non-whiteout upper nodes in sorted order (parents before children). */
    for (i = 0; i < upper->node_count; i++) {
        const csg_vfs_node_t *u = sorted[i];
        int existing_idx;
        if (u->type == CSG_VFS_NODE_WHITEOUT) continue;
        existing_idx = node_find_index(&staged, u->path);
        if (existing_idx >= 0) {
            csg_vfs_node_t *dst = &staged.nodes[existing_idx];
            uint8_t *new_data = NULL;
            size_t old_bytes = vfs_counts_as_bytes(dst->type) ? dst->size : 0u;
            size_t new_bytes = vfs_counts_as_bytes(u->type) ? u->size : 0u;
            if (new_bytes > old_bytes) {
                rc = vfs_check_quota_add(&staged, new_bytes - old_bytes, 0u);
                if (rc != CSG_VFS_OK) break;
            }
            if (u->size > 0) {
                new_data = (uint8_t *)malloc(u->size);
                if (!new_data) {
                    rc = CSG_VFS_ERR_ENOMEM;
                    break;
                }
                memcpy(new_data, u->data, u->size);
            }
            free(dst->data);
            dst->data = new_data;
            dst->size = u->size;
            dst->cap = u->size;
            dst->type = u->type;
            dst->flags = (uint8_t)(u->flags & (staged.is_overlay ? CSG_VFS_NODE_FLAG_OPAQUE : 0u));
            dst->mode = u->mode;
            dst->uid = u->uid;
            dst->gid = u->gid;
            dst->atime_ms = u->atime_ms;
            dst->mtime_ms = u->mtime_ms;
            dst->ctime_ms = u->ctime_ms;
            dst->birthtime_ms = u->birthtime_ms;
            staged.used_bytes = staged.used_bytes - old_bytes + new_bytes;
        } else {
            csg_vfs_node_t *inserted = NULL;
            rc = vfs_insert_node(&staged,
                                 u->path,
                                 u->type,
                                 (uint8_t)(u->flags & (staged.is_overlay ? CSG_VFS_NODE_FLAG_OPAQUE : 0u)),
                                 u->mode,
                                 u->uid,
                                 u->gid,
                                 u->data,
                                 u->size,
                                 u->mtime_ms,
                                 &inserted);
            if (rc != CSG_VFS_OK) break;
            inserted->atime_ms = u->atime_ms;
            inserted->ctime_ms = u->ctime_ms;
            inserted->birthtime_ms = u->birthtime_ms;
        }
    }

    free(sorted);
    if (rc != CSG_VFS_OK) {
        csg_vfs_free(&staged);
        return rc;
    }

    /* Atomic swap of staged state into target_lower. */
    for (i = 0; i < target_lower->node_count; i++) {
        node_free_contents(&target_lower->nodes[i]);
    }
    free(target_lower->nodes);
    free(target_lower->hash_slots);
    target_lower->nodes = staged.nodes;
    target_lower->node_count = staged.node_count;
    target_lower->node_cap = staged.node_cap;
    target_lower->hash_slots = staged.hash_slots;
    target_lower->hash_cap = staged.hash_cap;
    target_lower->hash_tombstones = staged.hash_tombstones;
    target_lower->next_ino = staged.next_ino;
    target_lower->used_bytes = staged.used_bytes;
    target_lower->used_inodes = staged.used_inodes;
    csg_vfs_overlay_discard(upper);
    return CSG_VFS_OK;
}

/* --- Core directory and file operations --- */

int csg_vfs_realpath(const csg_dusk_vfs_t *vfs,
                     const char *path,
                     char *out,
                     size_t out_cap) {
    char resolved[CSG_VFS_PATH_MAX];
    int rc;
    if (!vfs || !path || !out || out_cap < 2u) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, true, resolved, sizeof(resolved));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, resolved, CSG_VFS_ACCESS_READ);
    if (rc != CSG_VFS_OK) return rc;
    if (!vfs_lookup_effective(vfs, resolved, NULL)) return CSG_VFS_ERR_ENOENT;
    if (strlen(resolved) + 1u > out_cap) return CSG_VFS_ERR_ENAMETOOLONG;
    memcpy(out, resolved, strlen(resolved) + 1u);
    return CSG_VFS_OK;
}

int csg_vfs_mkdir(csg_dusk_vfs_t *vfs, const char *path, uint32_t mode) {
    char canon[CSG_VFS_PATH_MAX];
    char parent[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *existing;
    const csg_vfs_node_t *parent_node;
    csg_vfs_node_t *upper_wh;
    int rc;
    uint8_t flags = 0u;
    uint64_t now;

    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, false, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_CREATE | CSG_VFS_ACCESS_WRITE);
    if (rc != CSG_VFS_OK) return rc;

    existing = vfs_lookup_effective(vfs, canon, NULL);
    if (existing) return CSG_VFS_ERR_EEXIST;

    if (strcmp(canon, "/") == 0) return CSG_VFS_ERR_EEXIST;
    vfs_parent_of(canon, parent, sizeof(parent));
    parent_node = vfs_lookup_effective(vfs, parent, NULL);
    if (!parent_node) return CSG_VFS_ERR_ENOENT;
    if (parent_node->type != CSG_VFS_NODE_DIR) return CSG_VFS_ERR_ENOTDIR;

    if (mode == 0) mode = CSG_VFS_DEFAULT_DIR_MODE;
    now = vfs_now_ms(vfs);

    upper_wh = node_find_upper(vfs, canon);
    if (upper_wh && upper_wh->type == CSG_VFS_NODE_WHITEOUT) {
        size_t add_inodes = vfs_counts_as_inode(canon, CSG_VFS_NODE_DIR) ? 1u : 0u;
        rc = vfs_check_quota_add(vfs, 0u, add_inodes);
        if (rc != CSG_VFS_OK) return rc;
        upper_wh->type = CSG_VFS_NODE_DIR;
        upper_wh->flags = CSG_VFS_NODE_FLAG_OPAQUE;
        upper_wh->mode = mode & CSG_VFS_PERM_MASK;
        upper_wh->uid = CSG_VFS_DEFAULT_UID;
        upper_wh->gid = CSG_VFS_DEFAULT_GID;
        upper_wh->atime_ms = now;
        upper_wh->mtime_ms = now;
        upper_wh->ctime_ms = now;
        upper_wh->birthtime_ms = now;
        vfs->used_inodes += add_inodes;
        vfs_touch_dir_if_upper(vfs, parent);
        return CSG_VFS_OK;
    }

    if (vfs->is_overlay && vfs_lookup_lower_only(vfs, canon) != NULL) {
        flags = CSG_VFS_NODE_FLAG_OPAQUE;
    }
    rc = vfs_insert_node(vfs,
                         canon,
                         CSG_VFS_NODE_DIR,
                         flags,
                         mode,
                         CSG_VFS_DEFAULT_UID,
                         CSG_VFS_DEFAULT_GID,
                         NULL,
                         0u,
                         now,
                         NULL);
    if (rc == CSG_VFS_OK) {
        vfs_touch_dir_if_upper(vfs, parent);
    }
    return rc;
}

int csg_vfs_mkdir_p(csg_dusk_vfs_t *vfs, const char *path, uint32_t mode) {
    char canon[CSG_VFS_PATH_MAX];
    char cur[CSG_VFS_PATH_MAX];
    size_t len;
    size_t i;
    int rc;

    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_CREATE | CSG_VFS_ACCESS_WRITE);
    if (rc != CSG_VFS_OK) return rc;

    if (strcmp(canon, "/") == 0) return CSG_VFS_OK;
    if (mode == 0) mode = CSG_VFS_DEFAULT_DIR_MODE;

    len = strlen(canon);
    i = 1u;
    while (i <= len) {
        if (i == len || canon[i] == '/') {
            const csg_vfs_node_t *n;
            memcpy(cur, canon, i);
            cur[i] = '\0';
            n = vfs_lookup_effective(vfs, cur, NULL);
            if (!n) {
                rc = csg_vfs_mkdir(vfs, cur, mode);
                if (rc != CSG_VFS_OK) return rc;
            } else if (n->type != CSG_VFS_NODE_DIR) {
                return CSG_VFS_ERR_ENOTDIR;
            }
        }
        i++;
    }
    return CSG_VFS_OK;
}

int csg_vfs_write_file(csg_dusk_vfs_t *vfs,
                       const char *path,
                       const void *data,
                       size_t len,
                       uint32_t mode) {
    char canon[CSG_VFS_PATH_MAX];
    char parent[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *existing;
    csg_vfs_node_t *upper_node;
    const csg_vfs_node_t *parent_node;
    uint32_t access_flags;
    int rc;
    uint64_t now;

    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    if (len > 0 && !data) return CSG_VFS_ERR_EINVAL;

    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    if (strcmp(canon, "/") == 0) return CSG_VFS_ERR_EISDIR;

    existing = vfs_lookup_effective(vfs, canon, NULL);
    access_flags = CSG_VFS_ACCESS_WRITE | (existing ? 0u : CSG_VFS_ACCESS_CREATE);
    rc = vfs_check_policy(vfs, canon, access_flags);
    if (rc != CSG_VFS_OK) return rc;

    if (existing && existing->type == CSG_VFS_NODE_DIR) return CSG_VFS_ERR_EISDIR;

    vfs_parent_of(canon, parent, sizeof(parent));
    parent_node = vfs_lookup_effective(vfs, parent, NULL);
    if (!parent_node) return CSG_VFS_ERR_ENOENT;
    if (parent_node->type != CSG_VFS_NODE_DIR) return CSG_VFS_ERR_ENOTDIR;

    now = vfs_now_ms(vfs);
    upper_node = node_find_upper(vfs, canon);

    if (upper_node && upper_node->type != CSG_VFS_NODE_WHITEOUT) {
        size_t old_size = upper_node->size;
        uint8_t *buf = NULL;
        if (upper_node->type == CSG_VFS_NODE_DIR) return CSG_VFS_ERR_EISDIR;
        if (len > old_size) {
            rc = vfs_check_quota_add(vfs, len - old_size, 0u);
            if (rc != CSG_VFS_OK) return rc;
        }
        if (len > 0) {
            buf = (uint8_t *)malloc(len);
            if (!buf) return CSG_VFS_ERR_ENOMEM;
            memcpy(buf, data, len);
        }
        free(upper_node->data);
        upper_node->data = buf;
        upper_node->size = len;
        upper_node->cap = len;
        if (mode != 0) upper_node->mode = mode & CSG_VFS_PERM_MASK;
        upper_node->mtime_ms = now;
        upper_node->ctime_ms = now;
        vfs->used_bytes = vfs->used_bytes - old_size + len;
        return CSG_VFS_OK;
    }

    if (mode == 0) {
        mode = existing ? existing->mode : CSG_VFS_DEFAULT_FILE_MODE;
    }

    if (upper_node && upper_node->type == CSG_VFS_NODE_WHITEOUT) {
        uint8_t *buf = NULL;
        rc = vfs_check_quota_add(vfs, len, 1u);
        if (rc != CSG_VFS_OK) return rc;
        if (len > 0) {
            buf = (uint8_t *)malloc(len);
            if (!buf) return CSG_VFS_ERR_ENOMEM;
            memcpy(buf, data, len);
        }
        upper_node->type = CSG_VFS_NODE_REG;
        upper_node->flags = 0u;
        upper_node->mode = mode & CSG_VFS_PERM_MASK;
        upper_node->uid = CSG_VFS_DEFAULT_UID;
        upper_node->gid = CSG_VFS_DEFAULT_GID;
        upper_node->data = buf;
        upper_node->size = len;
        upper_node->cap = len;
        upper_node->atime_ms = now;
        upper_node->mtime_ms = now;
        upper_node->ctime_ms = now;
        upper_node->birthtime_ms = now;
        vfs->used_bytes += len;
        vfs->used_inodes += 1u;
        vfs_touch_dir_if_upper(vfs, parent);
        return CSG_VFS_OK;
    }

    rc = vfs_insert_node(vfs,
                         canon,
                         CSG_VFS_NODE_REG,
                         0u,
                         mode,
                         existing ? existing->uid : CSG_VFS_DEFAULT_UID,
                         existing ? existing->gid : CSG_VFS_DEFAULT_GID,
                         (const uint8_t *)data,
                         len,
                         now,
                         NULL);
    if (rc == CSG_VFS_OK && !existing) {
        vfs_touch_dir_if_upper(vfs, parent);
    }
    return rc;
}

int csg_vfs_append_file(csg_dusk_vfs_t *vfs,
                        const char *path,
                        const void *data,
                        size_t len) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *existing;
    csg_vfs_node_t *upper_node;
    uint8_t *buf;
    size_t old_size;
    size_t new_size;
    int rc;
    uint64_t now;

    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    if (len > 0 && !data) return CSG_VFS_ERR_EINVAL;

    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    existing = vfs_lookup_effective(vfs, canon, NULL);
    if (!existing) {
        return csg_vfs_write_file(vfs, path, data, len, CSG_VFS_DEFAULT_FILE_MODE);
    }
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_WRITE);
    if (rc != CSG_VFS_OK) return rc;
    if (existing->type == CSG_VFS_NODE_DIR) return CSG_VFS_ERR_EISDIR;
    if (len == 0) return CSG_VFS_OK;

    if (len > (size_t)-1 - existing->size) return CSG_VFS_ERR_ENOSPC;
    new_size = existing->size + len;

    rc = vfs_copy_up_if_needed(vfs, canon, &upper_node);
    if (rc != CSG_VFS_OK) return rc;

    rc = vfs_check_quota_add(vfs, len, 0u);
    if (rc != CSG_VFS_OK) return rc;

    old_size = upper_node->size;
    buf = (uint8_t *)realloc(upper_node->data, new_size);
    if (!buf) return CSG_VFS_ERR_ENOMEM;
    memcpy(buf + old_size, data, len);
    now = vfs_now_ms(vfs);
    upper_node->data = buf;
    upper_node->size = new_size;
    upper_node->cap = new_size;
    upper_node->mtime_ms = now;
    upper_node->ctime_ms = now;
    vfs->used_bytes += len;
    return CSG_VFS_OK;
}

int csg_vfs_read_file(const csg_dusk_vfs_t *vfs,
                      const char *path,
                      uint8_t **out_data,
                      size_t *out_len) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *n;
    uint8_t *buf = NULL;
    int rc;

    if (!vfs || !path || !out_data) return CSG_VFS_ERR_EINVAL;
    *out_data = NULL;
    if (out_len) *out_len = 0u;

    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_READ);
    if (rc != CSG_VFS_OK) return rc;

    n = vfs_lookup_effective(vfs, canon, NULL);
    if (!n) return CSG_VFS_ERR_ENOENT;
    if (n->type == CSG_VFS_NODE_DIR) return CSG_VFS_ERR_EISDIR;

    buf = (uint8_t *)malloc(n->size > 0 ? n->size : 1u);
    if (!buf) return CSG_VFS_ERR_ENOMEM;
    if (n->size > 0) memcpy(buf, n->data, n->size);
    *out_data = buf;
    if (out_len) *out_len = n->size;
    return CSG_VFS_OK;
}

int csg_vfs_read_file_text(const csg_dusk_vfs_t *vfs,
                           const char *path,
                           char **out_text,
                           size_t *out_len) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *n;
    char *buf;
    int rc;

    if (!vfs || !path || !out_text) return CSG_VFS_ERR_EINVAL;
    *out_text = NULL;
    if (out_len) *out_len = 0u;

    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_READ);
    if (rc != CSG_VFS_OK) return rc;

    n = vfs_lookup_effective(vfs, canon, NULL);
    if (!n) return CSG_VFS_ERR_ENOENT;
    if (n->type == CSG_VFS_NODE_DIR) return CSG_VFS_ERR_EISDIR;

    buf = (char *)malloc(n->size + 1u);
    if (!buf) return CSG_VFS_ERR_ENOMEM;
    if (n->size > 0) memcpy(buf, n->data, n->size);
    buf[n->size] = '\0';
    *out_text = buf;
    if (out_len) *out_len = n->size;
    return CSG_VFS_OK;
}

int csg_vfs_stat(const csg_dusk_vfs_t *vfs,
                 const char *path,
                 csg_vfs_stat_t *out) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *n;
    int rc;
    if (!vfs || !path || !out) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_READ);
    if (rc != CSG_VFS_OK) return rc;
    n = vfs_lookup_effective(vfs, canon, NULL);
    if (!n) return CSG_VFS_ERR_ENOENT;
    vfs_node_to_stat(n, out);
    return CSG_VFS_OK;
}

int csg_vfs_lstat(const csg_dusk_vfs_t *vfs,
                  const char *path,
                  csg_vfs_stat_t *out) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *n;
    int rc;
    if (!vfs || !path || !out) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, false, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_READ);
    if (rc != CSG_VFS_OK) return rc;
    n = vfs_lookup_effective(vfs, canon, NULL);
    if (!n) return CSG_VFS_ERR_ENOENT;
    vfs_node_to_stat(n, out);
    return CSG_VFS_OK;
}

static bool name_list_contains(const csg_vfs_dirent_t *arr, size_t count, const char *name) {
    size_t i;
    for (i = 0; i < count; i++) {
        if (strcmp(arr[i].name, name) == 0) return true;
    }
    return false;
}

static bool str_list_contains(char *const *arr, size_t count, const char *name) {
    size_t i;
    for (i = 0; i < count; i++) {
        if (strcmp(arr[i], name) == 0) return true;
    }
    return false;
}

static int dirent_cmp(const void *a, const void *b) {
    const csg_vfs_dirent_t *da = (const csg_vfs_dirent_t *)a;
    const csg_vfs_dirent_t *db = (const csg_vfs_dirent_t *)b;
    return strcmp(da->name, db->name);
}

static int readdir_collect(const csg_dusk_vfs_t *vfs,
                           const char *dir_canon,
                           csg_vfs_dirent_t **out_arr,
                           size_t *out_count,
                           size_t *out_cap,
                           char ***whiteouts,
                           size_t *wh_count,
                           size_t *wh_cap) {
    size_t i;
    const csg_vfs_node_t *dir_node = node_find_upper(vfs, dir_canon);
    bool opaque = dir_node && dir_node->type == CSG_VFS_NODE_DIR &&
                  (dir_node->flags & CSG_VFS_NODE_FLAG_OPAQUE);

    for (i = 0; i < vfs->node_count; i++) {
        const csg_vfs_node_t *n = &vfs->nodes[i];
        const char *name = NULL;
        if (!vfs_is_direct_child(dir_canon, n->path, &name)) continue;
        if (name_list_contains(*out_arr, *out_count, name)) continue;
        if (str_list_contains(*whiteouts, *wh_count, name)) continue;
        if (n->type == CSG_VFS_NODE_WHITEOUT) {
            if (*wh_count == *wh_cap) {
                size_t nc = (*wh_cap == 0) ? 16u : (*wh_cap * 2u);
                char **g = (char **)realloc(*whiteouts, nc * sizeof(char *));
                if (!g) return CSG_VFS_ERR_ENOMEM;
                *whiteouts = g;
                *wh_cap = nc;
            }
            (*whiteouts)[(*wh_count)++] = vfs_strdup_len(name, strlen(name));
            continue;
        }
        if (*out_count == *out_cap) {
            size_t nc = (*out_cap == 0) ? 16u : (*out_cap * 2u);
            csg_vfs_dirent_t *g = (csg_vfs_dirent_t *)realloc(
                *out_arr, nc * sizeof(csg_vfs_dirent_t));
            if (!g) return CSG_VFS_ERR_ENOMEM;
            *out_arr = g;
            *out_cap = nc;
        }
        {
            csg_vfs_dirent_t *d = &(*out_arr)[(*out_count)++];
            size_t nlen = strlen(name);
            if (nlen > CSG_VFS_NAME_MAX) nlen = CSG_VFS_NAME_MAX;
            memcpy(d->name, name, nlen);
            d->name[nlen] = '\0';
            d->mode = vfs_mode_ifmt(n->type) | (n->mode & CSG_VFS_PERM_MASK);
            d->is_dir = (n->type == CSG_VFS_NODE_DIR);
            d->is_symlink = (n->type == CSG_VFS_NODE_LNK);
        }
    }

    if (vfs->is_overlay && vfs->lower && !opaque) {
        return readdir_collect(vfs->lower, dir_canon, out_arr, out_count, out_cap,
                               whiteouts, wh_count, wh_cap);
    }
    return CSG_VFS_OK;
}

int csg_vfs_readdir(const csg_dusk_vfs_t *vfs,
                    const char *path,
                    csg_vfs_dirent_t **out_entries,
                    size_t *out_count) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *dir;
    csg_vfs_dirent_t *arr = NULL;
    size_t count = 0;
    size_t cap = 0;
    char **whiteouts = NULL;
    size_t wh_count = 0;
    size_t wh_cap = 0;
    size_t i;
    int rc;

    if (!vfs || !path || !out_entries || !out_count) return CSG_VFS_ERR_EINVAL;
    *out_entries = NULL;
    *out_count = 0;

    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_READ);
    if (rc != CSG_VFS_OK) return rc;

    dir = vfs_lookup_effective(vfs, canon, NULL);
    if (!dir) return CSG_VFS_ERR_ENOENT;
    if (dir->type != CSG_VFS_NODE_DIR) return CSG_VFS_ERR_ENOTDIR;

    rc = readdir_collect(vfs, canon, &arr, &count, &cap, &whiteouts, &wh_count, &wh_cap);
    for (i = 0; i < wh_count; i++) free(whiteouts[i]);
    free(whiteouts);
    if (rc != CSG_VFS_OK) {
        free(arr);
        return rc;
    }
    if (count > 1u) {
        qsort(arr, count, sizeof(csg_vfs_dirent_t), dirent_cmp);
    }
    *out_entries = arr;
    *out_count = count;
    return CSG_VFS_OK;
}

void csg_vfs_readdir_free(csg_vfs_dirent_t *entries) {
    free(entries);
}

static int vfs_delete_entry(csg_dusk_vfs_t *vfs, const char *canon) {
    int upper_idx = node_find_index(vfs, canon);
    bool in_lower = vfs->is_overlay && vfs_lookup_lower_only(vfs, canon) != NULL;
    char parent[CSG_VFS_PATH_MAX];
    int rc;

    if (in_lower) {
        if (upper_idx >= 0) {
            csg_vfs_node_t *n = &vfs->nodes[upper_idx];
            if (vfs_counts_as_inode(n->path, n->type) && vfs->used_inodes > 0) {
                vfs->used_inodes--;
            }
            if (vfs_counts_as_bytes(n->type) && vfs->used_bytes >= n->size) {
                vfs->used_bytes -= n->size;
            }
            free(n->data);
            n->data = NULL;
            n->size = 0;
            n->cap = 0;
            n->type = CSG_VFS_NODE_WHITEOUT;
            n->flags = 0;
            n->mtime_ms = vfs_now_ms(vfs);
            n->ctime_ms = n->mtime_ms;
        } else {
            rc = vfs_insert_node(vfs,
                                 canon,
                                 CSG_VFS_NODE_WHITEOUT,
                                 0u,
                                 0u,
                                 0u,
                                 0u,
                                 NULL,
                                 0u,
                                 vfs_now_ms(vfs),
                                 NULL);
            if (rc != CSG_VFS_OK) return rc;
        }
    } else if (upper_idx >= 0) {
        vfs_remove_index(vfs, upper_idx);
    }

    vfs_parent_of(canon, parent, sizeof(parent));
    vfs_touch_dir_if_upper(vfs, parent);
    return CSG_VFS_OK;
}

int csg_vfs_unlink(csg_dusk_vfs_t *vfs, const char *path) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *n;
    int rc;
    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, false, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_DELETE);
    if (rc != CSG_VFS_OK) return rc;
    n = vfs_lookup_effective(vfs, canon, NULL);
    if (!n) return CSG_VFS_ERR_ENOENT;
    if (n->type == CSG_VFS_NODE_DIR) return CSG_VFS_ERR_EISDIR;
    return vfs_delete_entry(vfs, canon);
}

int csg_vfs_rmdir(csg_dusk_vfs_t *vfs, const char *path) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *n;
    csg_vfs_dirent_t *entries = NULL;
    size_t count = 0;
    int rc;

    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, false, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    if (strcmp(canon, "/") == 0) return CSG_VFS_ERR_EBUSY;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_DELETE);
    if (rc != CSG_VFS_OK) return rc;

    n = vfs_lookup_effective(vfs, canon, NULL);
    if (!n) return CSG_VFS_ERR_ENOENT;
    if (n->type != CSG_VFS_NODE_DIR) return CSG_VFS_ERR_ENOTDIR;

    rc = csg_vfs_readdir(vfs, canon, &entries, &count);
    csg_vfs_readdir_free(entries);
    if (rc != CSG_VFS_OK) return rc;
    if (count > 0) return CSG_VFS_ERR_ENOTEMPTY;

    return vfs_delete_entry(vfs, canon);
}

static int vfs_rm_rf_canon(csg_dusk_vfs_t *vfs, const char *canon) {
    const csg_vfs_node_t *n;
    int rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_DELETE);
    if (rc != CSG_VFS_OK) return rc;
    n = vfs_lookup_effective(vfs, canon, NULL);
    if (!n) return CSG_VFS_ERR_ENOENT;
    if (n->type == CSG_VFS_NODE_DIR) {
        csg_vfs_dirent_t *entries = NULL;
        size_t count = 0;
        size_t i;
        rc = csg_vfs_readdir(vfs, canon, &entries, &count);
        if (rc != CSG_VFS_OK) return rc;
        for (i = 0; i < count; i++) {
            char child[CSG_VFS_PATH_MAX];
            size_t clen = strlen(canon);
            size_t nlen = strlen(entries[i].name);
            if (clen == 1 && canon[0] == '/') {
                if (1u + nlen >= sizeof(child)) {
                    csg_vfs_readdir_free(entries);
                    return CSG_VFS_ERR_ENAMETOOLONG;
                }
                child[0] = '/';
                memcpy(child + 1u, entries[i].name, nlen + 1u);
            } else {
                if (clen + 1u + nlen >= sizeof(child)) {
                    csg_vfs_readdir_free(entries);
                    return CSG_VFS_ERR_ENAMETOOLONG;
                }
                memcpy(child, canon, clen);
                child[clen] = '/';
                memcpy(child + clen + 1u, entries[i].name, nlen + 1u);
            }
            rc = vfs_rm_rf_canon(vfs, child);
            if (rc != CSG_VFS_OK) {
                csg_vfs_readdir_free(entries);
                return rc;
            }
        }
        csg_vfs_readdir_free(entries);
    }
    if (strcmp(canon, "/") == 0) return CSG_VFS_ERR_EBUSY;
    return vfs_delete_entry(vfs, canon);
}

int csg_vfs_rm_rf(csg_dusk_vfs_t *vfs, const char *path) {
    char canon[CSG_VFS_PATH_MAX];
    int rc;
    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, false, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    return vfs_rm_rf_canon(vfs, canon);
}

static int vfs_copy_canon(csg_dusk_vfs_t *vfs, const char *src, const char *dst) {
    const csg_vfs_node_t *sn = vfs_lookup_effective(vfs, src, NULL);
    int rc;
    if (!sn) return CSG_VFS_ERR_ENOENT;
    if (sn->type == CSG_VFS_NODE_DIR) {
        csg_vfs_dirent_t *entries = NULL;
        size_t count = 0;
        size_t i;
        rc = csg_vfs_mkdir(vfs, dst, sn->mode);
        if (rc != CSG_VFS_OK && rc != CSG_VFS_ERR_EEXIST) return rc;
        rc = csg_vfs_readdir(vfs, src, &entries, &count);
        if (rc != CSG_VFS_OK) return rc;
        for (i = 0; i < count; i++) {
            char cs[CSG_VFS_PATH_MAX];
            char cd[CSG_VFS_PATH_MAX];
            size_t slen = strlen(src);
            size_t dlen = strlen(dst);
            size_t nlen = strlen(entries[i].name);
            if ((slen == 1 ? 1u : slen + 1u) + nlen >= sizeof(cs) ||
                (dlen == 1 ? 1u : dlen + 1u) + nlen >= sizeof(cd)) {
                csg_vfs_readdir_free(entries);
                return CSG_VFS_ERR_ENAMETOOLONG;
            }
            if (slen == 1) {
                cs[0] = '/';
                memcpy(cs + 1u, entries[i].name, nlen + 1u);
            } else {
                memcpy(cs, src, slen);
                cs[slen] = '/';
                memcpy(cs + slen + 1u, entries[i].name, nlen + 1u);
            }
            if (dlen == 1) {
                cd[0] = '/';
                memcpy(cd + 1u, entries[i].name, nlen + 1u);
            } else {
                memcpy(cd, dst, dlen);
                cd[dlen] = '/';
                memcpy(cd + dlen + 1u, entries[i].name, nlen + 1u);
            }
            rc = vfs_copy_canon(vfs, cs, cd);
            if (rc != CSG_VFS_OK) {
                csg_vfs_readdir_free(entries);
                return rc;
            }
        }
        csg_vfs_readdir_free(entries);
        return CSG_VFS_OK;
    }
    if (sn->type == CSG_VFS_NODE_LNK) {
        char target[CSG_VFS_PATH_MAX];
        if (sn->size >= sizeof(target)) return CSG_VFS_ERR_ENAMETOOLONG;
        memcpy(target, sn->data, sn->size);
        target[sn->size] = '\0';
        return csg_vfs_symlink(vfs, target, dst);
    }
    return csg_vfs_write_file(vfs, dst, sn->data, sn->size, sn->mode);
}

int csg_vfs_copy(csg_dusk_vfs_t *vfs,
                 const char *src_path,
                 const char *dst_path) {
    char src[CSG_VFS_PATH_MAX];
    char dst[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *sn;
    int rc;

    if (!vfs || !src_path || !dst_path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, src_path, false, src, sizeof(src));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_resolve_symlinks(vfs, dst_path, false, dst, sizeof(dst));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, src, CSG_VFS_ACCESS_READ);
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, dst, CSG_VFS_ACCESS_WRITE | CSG_VFS_ACCESS_CREATE);
    if (rc != CSG_VFS_OK) return rc;

    sn = vfs_lookup_effective(vfs, src, NULL);
    if (!sn) return CSG_VFS_ERR_ENOENT;
    if (sn->type == CSG_VFS_NODE_DIR && csg_vfs_path_is_within(dst, src)) {
        return CSG_VFS_ERR_EINVAL;
    }
    return vfs_copy_canon(vfs, src, dst);
}

int csg_vfs_rename(csg_dusk_vfs_t *vfs,
                   const char *old_path,
                   const char *new_path) {
    char src[CSG_VFS_PATH_MAX];
    char dst[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *sn;
    const csg_vfs_node_t *dn;
    int rc;

    if (!vfs || !old_path || !new_path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, old_path, false, src, sizeof(src));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_resolve_symlinks(vfs, new_path, false, dst, sizeof(dst));
    if (rc != CSG_VFS_OK) return rc;
    if (strcmp(src, "/") == 0 || strcmp(dst, "/") == 0) return CSG_VFS_ERR_EBUSY;
    rc = vfs_check_policy(vfs, src, CSG_VFS_ACCESS_READ | CSG_VFS_ACCESS_DELETE);
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, dst, CSG_VFS_ACCESS_WRITE | CSG_VFS_ACCESS_CREATE);
    if (rc != CSG_VFS_OK) return rc;

    sn = vfs_lookup_effective(vfs, src, NULL);
    if (!sn) return CSG_VFS_ERR_ENOENT;
    if (strcmp(src, dst) == 0) return CSG_VFS_OK;
    if (sn->type == CSG_VFS_NODE_DIR && csg_vfs_path_is_within(dst, src)) {
        return CSG_VFS_ERR_EINVAL;
    }

    dn = vfs_lookup_effective(vfs, dst, NULL);
    if (dn) {
        if (sn->type == CSG_VFS_NODE_DIR && dn->type != CSG_VFS_NODE_DIR) {
            return CSG_VFS_ERR_ENOTDIR;
        }
        if (sn->type != CSG_VFS_NODE_DIR && dn->type == CSG_VFS_NODE_DIR) {
            return CSG_VFS_ERR_EISDIR;
        }
        if (dn->type == CSG_VFS_NODE_DIR) {
            csg_vfs_dirent_t *entries = NULL;
            size_t count = 0;
            rc = csg_vfs_readdir(vfs, dst, &entries, &count);
            csg_vfs_readdir_free(entries);
            if (rc != CSG_VFS_OK) return rc;
            if (count > 0) return CSG_VFS_ERR_ENOTEMPTY;
        }
        rc = vfs_delete_entry(vfs, dst);
        if (rc != CSG_VFS_OK) return rc;
    }

    rc = vfs_copy_canon(vfs, src, dst);
    if (rc != CSG_VFS_OK) return rc;
    return vfs_rm_rf_canon(vfs, src);
}

int csg_vfs_symlink(csg_dusk_vfs_t *vfs,
                    const char *target,
                    const char *link_path) {
    char canon[CSG_VFS_PATH_MAX];
    char parent[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *parent_node;
    csg_vfs_node_t *upper_wh;
    size_t tlen;
    int rc;
    uint64_t now;

    if (!vfs || !target || !link_path) return CSG_VFS_ERR_EINVAL;
    tlen = strlen(target);
    if (tlen == 0 || tlen >= CSG_VFS_PATH_MAX) return CSG_VFS_ERR_EINVAL;

    rc = vfs_resolve_symlinks(vfs, link_path, false, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    if (strcmp(canon, "/") == 0) return CSG_VFS_ERR_EEXIST;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_CREATE | CSG_VFS_ACCESS_WRITE);
    if (rc != CSG_VFS_OK) return rc;

    if (vfs_lookup_effective(vfs, canon, NULL)) return CSG_VFS_ERR_EEXIST;
    vfs_parent_of(canon, parent, sizeof(parent));
    parent_node = vfs_lookup_effective(vfs, parent, NULL);
    if (!parent_node) return CSG_VFS_ERR_ENOENT;
    if (parent_node->type != CSG_VFS_NODE_DIR) return CSG_VFS_ERR_ENOTDIR;

    now = vfs_now_ms(vfs);
    upper_wh = node_find_upper(vfs, canon);
    if (upper_wh && upper_wh->type == CSG_VFS_NODE_WHITEOUT) {
        uint8_t *buf;
        rc = vfs_check_quota_add(vfs, tlen, 1u);
        if (rc != CSG_VFS_OK) return rc;
        buf = (uint8_t *)malloc(tlen);
        if (!buf) return CSG_VFS_ERR_ENOMEM;
        memcpy(buf, target, tlen);
        upper_wh->type = CSG_VFS_NODE_LNK;
        upper_wh->flags = 0u;
        upper_wh->mode = CSG_VFS_DEFAULT_LINK_MODE;
        upper_wh->uid = CSG_VFS_DEFAULT_UID;
        upper_wh->gid = CSG_VFS_DEFAULT_GID;
        upper_wh->data = buf;
        upper_wh->size = tlen;
        upper_wh->cap = tlen;
        upper_wh->atime_ms = now;
        upper_wh->mtime_ms = now;
        upper_wh->ctime_ms = now;
        upper_wh->birthtime_ms = now;
        vfs->used_bytes += tlen;
        vfs->used_inodes += 1u;
        vfs_touch_dir_if_upper(vfs, parent);
        return CSG_VFS_OK;
    }

    rc = vfs_insert_node(vfs,
                         canon,
                         CSG_VFS_NODE_LNK,
                         0u,
                         CSG_VFS_DEFAULT_LINK_MODE,
                         CSG_VFS_DEFAULT_UID,
                         CSG_VFS_DEFAULT_GID,
                         (const uint8_t *)target,
                         tlen,
                         now,
                         NULL);
    if (rc == CSG_VFS_OK) {
        vfs_touch_dir_if_upper(vfs, parent);
    }
    return rc;
}

int csg_vfs_readlink(const csg_dusk_vfs_t *vfs,
                     const char *path,
                     char *out,
                     size_t out_cap) {
    char canon[CSG_VFS_PATH_MAX];
    const csg_vfs_node_t *n;
    int rc;

    if (!vfs || !path || !out || out_cap == 0) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, false, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_READ);
    if (rc != CSG_VFS_OK) return rc;

    n = vfs_lookup_effective(vfs, canon, NULL);
    if (!n) return CSG_VFS_ERR_ENOENT;
    if (n->type != CSG_VFS_NODE_LNK) return CSG_VFS_ERR_EINVAL;
    if (n->size + 1u > out_cap) return CSG_VFS_ERR_ENAMETOOLONG;
    memcpy(out, n->data, n->size);
    out[n->size] = '\0';
    return CSG_VFS_OK;
}

int csg_vfs_chmod(csg_dusk_vfs_t *vfs, const char *path, uint32_t mode) {
    char canon[CSG_VFS_PATH_MAX];
    csg_vfs_node_t *n;
    int rc;
    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_WRITE);
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_copy_up_if_needed(vfs, canon, &n);
    if (rc != CSG_VFS_OK) return rc;
    n->mode = mode & CSG_VFS_PERM_MASK;
    n->ctime_ms = vfs_now_ms(vfs);
    return CSG_VFS_OK;
}

int csg_vfs_chown(csg_dusk_vfs_t *vfs,
                  const char *path,
                  uint32_t uid,
                  uint32_t gid) {
    char canon[CSG_VFS_PATH_MAX];
    csg_vfs_node_t *n;
    int rc;
    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_WRITE);
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_copy_up_if_needed(vfs, canon, &n);
    if (rc != CSG_VFS_OK) return rc;
    n->uid = uid;
    n->gid = gid;
    n->ctime_ms = vfs_now_ms(vfs);
    return CSG_VFS_OK;
}

int csg_vfs_utimes(csg_dusk_vfs_t *vfs,
                   const char *path,
                   uint64_t atime_ms,
                   uint64_t mtime_ms) {
    char canon[CSG_VFS_PATH_MAX];
    csg_vfs_node_t *n;
    int rc;
    if (!vfs || !path) return CSG_VFS_ERR_EINVAL;
    rc = vfs_resolve_symlinks(vfs, path, true, canon, sizeof(canon));
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_check_policy(vfs, canon, CSG_VFS_ACCESS_WRITE);
    if (rc != CSG_VFS_OK) return rc;
    rc = vfs_copy_up_if_needed(vfs, canon, &n);
    if (rc != CSG_VFS_OK) return rc;
    n->atime_ms = atime_ms;
    n->mtime_ms = mtime_ms;
    n->ctime_ms = vfs_now_ms(vfs);
    return CSG_VFS_OK;
}

bool csg_vfs_exists(const csg_dusk_vfs_t *vfs, const char *path) {
    csg_vfs_stat_t st;
    return csg_vfs_stat(vfs, path, &st) == CSG_VFS_OK;
}

bool csg_vfs_is_dir(const csg_dusk_vfs_t *vfs, const char *path) {
    csg_vfs_stat_t st;
    return csg_vfs_stat(vfs, path, &st) == CSG_VFS_OK && st.is_dir;
}

bool csg_vfs_is_file(const csg_dusk_vfs_t *vfs, const char *path) {
    csg_vfs_stat_t st;
    return csg_vfs_stat(vfs, path, &st) == CSG_VFS_OK && st.is_file;
}

bool csg_vfs_is_symlink(const csg_dusk_vfs_t *vfs, const char *path) {
    csg_vfs_stat_t st;
    return csg_vfs_lstat(vfs, path, &st) == CSG_VFS_OK && st.is_symlink;
}

/* --- Snapshot serialization (deterministic binary format with CRC-32) --- */

int csg_vfs_export_snapshot(const csg_dusk_vfs_t *vfs,
                            uint8_t **out_buf,
                            size_t *out_len) {
    csg_vfs_node_t **sorted = NULL;
    size_t i;
    size_t payload_len = 0;
    size_t total_len;
    uint8_t *buf;
    size_t off;
    uint32_t crc;

    if (!vfs || !out_buf || !out_len) return CSG_VFS_ERR_EINVAL;
    *out_buf = NULL;
    *out_len = 0u;

    if (vfs->node_count > 0) {
        sorted = (csg_vfs_node_t **)malloc(vfs->node_count * sizeof(csg_vfs_node_t *));
        if (!sorted) return CSG_VFS_ERR_ENOMEM;
        for (i = 0; i < vfs->node_count; i++) {
            sorted[i] = &vfs->nodes[i];
        }
        qsort(sorted, vfs->node_count, sizeof(csg_vfs_node_t *), vfs_node_cmp_path);
    }

    for (i = 0; i < vfs->node_count; i++) {
        const csg_vfs_node_t *n = sorted[i];
        size_t entry_len;
        if (n->path_len == 0 || n->path_len >= CSG_VFS_PATH_MAX) {
            free(sorted);
            return CSG_VFS_ERR_EIO;
        }
        if (n->size > (size_t)-1 - CSG_VFS_SNAP_ENTRY_HDR - n->path_len) {
            free(sorted);
            return CSG_VFS_ERR_ENOSPC;
        }
        entry_len = CSG_VFS_SNAP_ENTRY_HDR + n->path_len + n->size;
        if (entry_len > (size_t)-1 - payload_len) {
            free(sorted);
            return CSG_VFS_ERR_ENOSPC;
        }
        payload_len += entry_len;
    }

    if (payload_len > (size_t)-1 - CSG_VFS_SNAP_HEADER_LEN - CSG_VFS_SNAP_CRC_LEN) {
        free(sorted);
        return CSG_VFS_ERR_ENOSPC;
    }
    total_len = CSG_VFS_SNAP_HEADER_LEN + payload_len + CSG_VFS_SNAP_CRC_LEN;
    buf = (uint8_t *)malloc(total_len);
    if (!buf) {
        free(sorted);
        return CSG_VFS_ERR_ENOMEM;
    }

    memcpy(buf, CSG_VFS_SNAPSHOT_MAGIC, 8u);
    put_u32_le(buf + 8u, CSG_VFS_SNAPSHOT_VERSION);
    put_u32_le(buf + 12u, 0u);
    put_u32_le(buf + 16u, (uint32_t)vfs->node_count);
    put_u32_le(buf + 20u, 0u);
    put_u64_le(buf + 24u, (uint64_t)payload_len);

    off = CSG_VFS_SNAP_HEADER_LEN;
    for (i = 0; i < vfs->node_count; i++) {
        const csg_vfs_node_t *n = sorted[i];
        put_u16_le(buf + off + 0u, (uint16_t)n->path_len);
        buf[off + 2u] = n->type;
        buf[off + 3u] = n->flags;
        put_u32_le(buf + off + 4u, n->mode);
        put_u32_le(buf + off + 8u, n->uid);
        put_u32_le(buf + off + 12u, n->gid);
        put_u64_le(buf + off + 16u, n->atime_ms);
        put_u64_le(buf + off + 24u, n->mtime_ms);
        put_u64_le(buf + off + 32u, n->ctime_ms);
        put_u64_le(buf + off + 40u, n->birthtime_ms);
        put_u64_le(buf + off + 48u, (uint64_t)n->size);
        off += CSG_VFS_SNAP_ENTRY_HDR;
        memcpy(buf + off, n->path, n->path_len);
        off += n->path_len;
        if (n->size > 0) {
            memcpy(buf + off, n->data, n->size);
            off += n->size;
        }
    }

    crc = vfs_crc32(buf, off);
    put_u32_le(buf + off, crc);

    free(sorted);
    *out_buf = buf;
    *out_len = total_len;
    return CSG_VFS_OK;
}

int csg_vfs_import_snapshot(csg_dusk_vfs_t *vfs,
                            const uint8_t *buf,
                            size_t len) {
    uint32_t version;
    uint32_t flags;
    uint32_t entry_count;
    uint32_t reserved;
    uint64_t payload_len;
    uint32_t expected_crc;
    uint32_t actual_crc;
    size_t payload_end;
    size_t off;
    uint32_t i;
    csg_dusk_vfs_t tmp;
    int rc;

    if (!vfs || !buf) return CSG_VFS_ERR_EINVAL;
    if (vfs->read_only) return CSG_VFS_ERR_EROFS;
    if (len < CSG_VFS_SNAP_HEADER_LEN + CSG_VFS_SNAP_CRC_LEN) {
        return CSG_VFS_ERR_CORRUPT;
    }
    if (memcmp(buf, CSG_VFS_SNAPSHOT_MAGIC, 8u) != 0) {
        return CSG_VFS_ERR_CORRUPT;
    }
    version = get_u32_le(buf + 8u);
    flags = get_u32_le(buf + 12u);
    entry_count = get_u32_le(buf + 16u);
    reserved = get_u32_le(buf + 20u);
    payload_len = get_u64_le(buf + 24u);

    if (version != CSG_VFS_SNAPSHOT_VERSION || flags != 0u || reserved != 0u) {
        return CSG_VFS_ERR_CORRUPT;
    }
    payload_end = len - CSG_VFS_SNAP_CRC_LEN;
    if (payload_len != (uint64_t)(payload_end - CSG_VFS_SNAP_HEADER_LEN)) {
        return CSG_VFS_ERR_CORRUPT;
    }
    if ((uint64_t)entry_count > payload_len / CSG_VFS_SNAP_ENTRY_HDR) {
        return CSG_VFS_ERR_CORRUPT;
    }

    expected_crc = get_u32_le(buf + payload_end);
    actual_crc = vfs_crc32(buf, payload_end);
    if (expected_crc != actual_crc) {
        return CSG_VFS_ERR_CORRUPT;
    }

    memset(&tmp, 0, sizeof(tmp));
    tmp.next_ino = 1u;
    tmp.max_bytes = vfs->max_bytes;
    tmp.max_inodes = vfs->max_inodes;
    tmp.is_overlay = vfs->is_overlay;
    tmp.lower = vfs->lower;

    off = CSG_VFS_SNAP_HEADER_LEN;
    for (i = 0; i < entry_count; i++) {
        uint16_t path_len;
        uint8_t type;
        uint8_t eflags;
        uint32_t mode;
        uint32_t uid;
        uint32_t gid;
        uint64_t atime_ms;
        uint64_t mtime_ms;
        uint64_t ctime_ms;
        uint64_t birthtime_ms;
        uint64_t data_len;
        char path[CSG_VFS_PATH_MAX];
        csg_vfs_node_t *inserted = NULL;

        if (payload_end - off < CSG_VFS_SNAP_ENTRY_HDR) {
            csg_vfs_free(&tmp);
            return CSG_VFS_ERR_CORRUPT;
        }
        path_len = get_u16_le(buf + off + 0u);
        type = buf[off + 2u];
        eflags = buf[off + 3u];
        mode = get_u32_le(buf + off + 4u);
        uid = get_u32_le(buf + off + 8u);
        gid = get_u32_le(buf + off + 12u);
        atime_ms = get_u64_le(buf + off + 16u);
        mtime_ms = get_u64_le(buf + off + 24u);
        ctime_ms = get_u64_le(buf + off + 32u);
        birthtime_ms = get_u64_le(buf + off + 40u);
        data_len = get_u64_le(buf + off + 48u);
        off += CSG_VFS_SNAP_ENTRY_HDR;

        if (path_len == 0 || path_len >= CSG_VFS_PATH_MAX) {
            csg_vfs_free(&tmp);
            return CSG_VFS_ERR_CORRUPT;
        }
        if (type < CSG_VFS_NODE_REG || type > CSG_VFS_NODE_WHITEOUT) {
            csg_vfs_free(&tmp);
            return CSG_VFS_ERR_CORRUPT;
        }
        if ((eflags & ~CSG_VFS_NODE_FLAG_OPAQUE) != 0u) {
            csg_vfs_free(&tmp);
            return CSG_VFS_ERR_CORRUPT;
        }
        if ((type == CSG_VFS_NODE_DIR || type == CSG_VFS_NODE_WHITEOUT) && data_len != 0u) {
            csg_vfs_free(&tmp);
            return CSG_VFS_ERR_CORRUPT;
        }
        if (payload_end - off < path_len) {
            csg_vfs_free(&tmp);
            return CSG_VFS_ERR_CORRUPT;
        }
        memcpy(path, buf + off, path_len);
        path[path_len] = '\0';
        off += path_len;

        if (memchr(path, '\0', path_len) != NULL || !csg_vfs_is_canonical_path(path)) {
            csg_vfs_free(&tmp);
            return CSG_VFS_ERR_CORRUPT;
        }
        if (data_len > (uint64_t)(payload_end - off)) {
            csg_vfs_free(&tmp);
            return CSG_VFS_ERR_CORRUPT;
        }
        if (node_find_index(&tmp, path) >= 0) {
            csg_vfs_free(&tmp);
            return CSG_VFS_ERR_CORRUPT;
        }

        rc = vfs_insert_node(&tmp,
                             path,
                             type,
                             eflags,
                             mode,
                             uid,
                             gid,
                             data_len > 0 ? buf + off : NULL,
                             (size_t)data_len,
                             mtime_ms,
                             &inserted);
        if (rc != CSG_VFS_OK) {
            csg_vfs_free(&tmp);
            return rc;
        }
        inserted->atime_ms = atime_ms;
        inserted->ctime_ms = ctime_ms;
        inserted->birthtime_ms = birthtime_ms;
        off += (size_t)data_len;
    }

    if (off != payload_end) {
        csg_vfs_free(&tmp);
        return CSG_VFS_ERR_CORRUPT;
    }

    if (!tmp.is_overlay && node_find_index(&tmp, "/") < 0) {
        rc = vfs_insert_node(&tmp,
                             "/",
                             CSG_VFS_NODE_DIR,
                             0u,
                             CSG_VFS_DEFAULT_DIR_MODE,
                             0u,
                             0u,
                             NULL,
                             0u,
                             0u,
                             NULL);
        if (rc != CSG_VFS_OK) {
            csg_vfs_free(&tmp);
            return rc;
        }
    }

    /* Atomic swap into destination VFS. */
    for (i = 0; i < (uint32_t)vfs->node_count; i++) {
        node_free_contents(&vfs->nodes[i]);
    }
    free(vfs->nodes);
    free(vfs->hash_slots);
    vfs->nodes = tmp.nodes;
    vfs->node_count = tmp.node_count;
    vfs->node_cap = tmp.node_cap;
    vfs->hash_slots = tmp.hash_slots;
    vfs->hash_cap = tmp.hash_cap;
    vfs->hash_tombstones = tmp.hash_tombstones;
    vfs->next_ino = tmp.next_ino;
    vfs->used_bytes = tmp.used_bytes;
    vfs->used_inodes = tmp.used_inodes;
    {
        const csg_vfs_node_t *cwd_node = vfs_lookup_effective(vfs, vfs->cwd, NULL);
        if (!cwd_node || cwd_node->type != CSG_VFS_NODE_DIR) {
            vfs->cwd[0] = '/';
            vfs->cwd[1] = '\0';
        }
    }
    return CSG_VFS_OK;
}
