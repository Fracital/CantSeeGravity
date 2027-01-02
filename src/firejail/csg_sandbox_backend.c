#ifndef _GNU_SOURCE
#define _GNU_SOURCE
#endif

#include "firejail/csg_sandbox_backend.h"

#include <ctype.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if defined(__linux__)
#include <fcntl.h>
#include <linux/filter.h>
#include <linux/seccomp.h>
#include <poll.h>
#include <sched.h>
#include <signal.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <sys/syscall.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#if defined(__has_include)
#if __has_include(<linux/landlock.h>)
#include <linux/landlock.h>
#define CSG_HAVE_LINUX_LANDLOCK_H 1
#endif
#endif
#ifndef LANDLOCK_ACCESS_FS_REFER
#define LANDLOCK_ACCESS_FS_REFER (1ULL << 13)
#endif
#ifndef LANDLOCK_ACCESS_FS_TRUNCATE
#define LANDLOCK_ACCESS_FS_TRUNCATE (1ULL << 14)
#endif
#elif defined(__APPLE__)
#include <crt_externs.h>
#include <fcntl.h>
#include <poll.h>
#include <signal.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#elif defined(_WIN32)
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#endif

/* Classic BPF instruction encodings (ABI-identical to linux/bpf_common.h). */
#define CSG_BPF_LD   0x00u
#define CSG_BPF_W    0x00u
#define CSG_BPF_ABS  0x20u
#define CSG_BPF_JMP  0x05u
#define CSG_BPF_JEQ  0x10u
#define CSG_BPF_JGE  0x30u
#define CSG_BPF_K    0x00u
#define CSG_BPF_RET  0x06u

#define CSG_X32_SYSCALL_BIT 0x40000000u

#define CSG_BPF_STMT(code, k) { (uint16_t)(code), 0u, 0u, (uint32_t)(k) }
#define CSG_BPF_JUMP(code, k, jt, jf) { (uint16_t)(code), (uint8_t)(jt), (uint8_t)(jf), (uint32_t)(k) }

/* Offsets within struct seccomp_data. */
#define CSG_SECCOMP_DATA_NR_OFF   0u
#define CSG_SECCOMP_DATA_ARCH_OFF 4u

#define CSG_EPERM_ERRNO 1u

#if defined(__clang__) || defined(__GNUC__)
_Static_assert(sizeof(csg_bpf_insn_t) == 8u, "csg_bpf_insn_t must match struct sock_filter size");
#endif

typedef struct {
    char *buf;
    size_t cap;
    size_t len;
} sb_buf_t;

static csg_fj_err_t sb_copy_str(char *dst, size_t dst_cap, const char *src) {
    size_t len = 0u;
    if (!dst || dst_cap == 0u || !src) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    len = strlen(src);
    if (len >= dst_cap) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    memcpy(dst, src, len + 1u);
    return CSG_FJ_OK;
}

static csg_fj_err_t sb_append(sb_buf_t *sb, const char *s, size_t n) {
    if (sb->len + n >= sb->cap) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    memcpy(sb->buf + sb->len, s, n);
    sb->len += n;
    sb->buf[sb->len] = '\0';
    return CSG_FJ_OK;
}

static csg_fj_err_t sb_puts(sb_buf_t *sb, const char *s) {
    return sb_append(sb, s, strlen(s));
}

csg_sandbox_platform_t csg_sandbox_detect_platform(void) {
#if defined(CSG_WASM) || defined(__wasm__) || defined(__wasm32__) || defined(__EMSCRIPTEN__)
    return CSG_SANDBOX_WASM;
#elif defined(__linux__)
    return CSG_SANDBOX_LINUX;
#elif defined(__APPLE__)
    return CSG_SANDBOX_MACOS;
#elif defined(_WIN32)
    return CSG_SANDBOX_WINDOWS;
#else
    return CSG_SANDBOX_WASM;
#endif
}

const char *csg_sandbox_platform_name(csg_sandbox_platform_t platform) {
    switch (platform) {
    case CSG_SANDBOX_LINUX:
        return "linux";
    case CSG_SANDBOX_MACOS:
        return "macos";
    case CSG_SANDBOX_WINDOWS:
        return "windows";
    case CSG_SANDBOX_WASM:
        return "wasm";
    default:
        return "unknown";
    }
}

const char *csg_sandbox_decision_str(csg_sandbox_decision_t decision) {
    switch (decision) {
    case CSG_SB_ALLOW:
        return "allow";
    case CSG_SB_DENY_INVALID_PATH:
        return "deny:invalid-path";
    case CSG_SB_DENY_BLACKLIST:
        return "deny:blacklist";
    case CSG_SB_DENY_NOT_WHITELISTED:
        return "deny:not-whitelisted";
    case CSG_SB_DENY_READ_ONLY:
        return "deny:read-only";
    case CSG_SB_DENY_PRIVATE:
        return "deny:private";
    case CSG_SB_DENY_NET_NONE:
        return "deny:net-none";
    case CSG_SB_DENY_RLIMIT:
        return "deny:rlimit";
    default:
        return "deny:unknown";
    }
}

void csg_sandbox_policy_init(csg_sandbox_policy_t *policy) {
    if (!policy) {
        return;
    }
    memset(policy, 0, sizeof(*policy));
}

static csg_fj_err_t pol_push_path(char dst[][CSG_FJ_PATH_MAX],
                                  size_t *count,
                                  size_t max_items,
                                  const char *path) {
    char canon[CSG_FJ_PATH_MAX];
    size_t i = 0u;
    csg_fj_err_t err = csg_sandbox_canonicalize_path(path, canon, sizeof(canon));
    if (err != CSG_FJ_OK) {
        return err;
    }
    for (i = 0u; i < *count; i++) {
        if (strcmp(dst[i], canon) == 0) {
            return CSG_FJ_OK;
        }
    }
    if (*count >= max_items) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    err = sb_copy_str(dst[*count], CSG_FJ_PATH_MAX, canon);
    if (err != CSG_FJ_OK) {
        return err;
    }
    (*count)++;
    return CSG_FJ_OK;
}

static csg_fj_err_t pol_push_name(char *dst_base,
                                  size_t *count,
                                  size_t max_items,
                                  size_t stride,
                                  const char *name) {
    size_t i = 0u;
    size_t len = 0u;
    if (!name || name[0] == '\0') {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    len = strlen(name);
    if (len >= stride) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    for (i = 0u; i < *count; i++) {
        if (strcmp(dst_base + i * stride, name) == 0) {
            return CSG_FJ_OK;
        }
    }
    if (*count >= max_items) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    memcpy(dst_base + (*count) * stride, name, len + 1u);
    (*count)++;
    return CSG_FJ_OK;
}

static csg_fj_err_t pol_parse_u64(const char *s, uint64_t *out) {
    uint64_t val = 0u;
    const char *p = s;
    if (!s || !out || s[0] == '\0') {
        return CSG_FJ_ERR_PARSE;
    }
    while (*p != '\0') {
        uint64_t d = 0u;
        if (!isdigit((unsigned char)*p)) {
            return CSG_FJ_ERR_PARSE;
        }
        d = (uint64_t)(*p - '0');
        if (val > (UINT64_MAX - d) / 10u) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        val = val * 10u + d;
        p++;
    }
    *out = val;
    return CSG_FJ_OK;
}

static csg_fj_err_t pol_apply_extra_flag(csg_sandbox_policy_t *out, const char *flag) {
    if (strcmp(flag, "--private-tmp") == 0) {
        out->private_tmp = true;
    } else if (strcmp(flag, "--private-dev") == 0) {
        out->private_dev = true;
    } else if (strcmp(flag, "--private-etc") == 0) {
        out->private_etc = true;
    } else if (strcmp(flag, "--nonewprivs") == 0) {
        out->nonewprivs = true;
    } else if (strcmp(flag, "--nogroups") == 0) {
        out->nogroups = true;
    } else if (strcmp(flag, "--noroot") == 0) {
        out->noroot = true;
    } else if (strcmp(flag, "--net=none") == 0) {
        out->net_none = true;
    } else if (strcmp(flag, "--seccomp") == 0) {
        out->seccomp = true;
    } else if (strcmp(flag, "--caps.drop=all") == 0) {
        out->caps_drop_all = true;
    } else if (strcmp(flag, "--disable-mnt") == 0) {
        out->disable_mnt = true;
    } else if (strncmp(flag, "--read-only=", 12u) == 0) {
        return pol_push_path(out->read_only, &out->read_only_count, CSG_FJ_PROFILE_LIST_MAX, flag + 12u);
    } else if (strncmp(flag, "--whitelist=", 12u) == 0) {
        return pol_push_path(out->whitelist, &out->whitelist_count, CSG_FJ_PROFILE_LIST_MAX, flag + 12u);
    } else if (strncmp(flag, "--blacklist=", 12u) == 0) {
        return pol_push_path(out->blacklist, &out->blacklist_count, CSG_FJ_PROFILE_LIST_MAX, flag + 12u);
    } else if (strncmp(flag, "--caps.drop=", 12u) == 0) {
        if (strcmp(flag + 12u, "all") == 0) {
            out->caps_drop_all = true;
            return CSG_FJ_OK;
        }
        return pol_push_name(&out->caps_drop[0][0], &out->caps_drop_count,
                             CSG_FJ_PROFILE_CAPS_MAX, CSG_FJ_CAP_NAME_MAX, flag + 12u);
    } else if (strncmp(flag, "--seccomp.drop=", 15u) == 0) {
        out->seccomp = true;
        return pol_push_name(&out->seccomp_drop[0][0], &out->seccomp_drop_count,
                             CSG_FJ_PROFILE_SYSCALL_MAX, CSG_FJ_SYSCALL_NAME_MAX, flag + 15u);
    } else if (strncmp(flag, "--rlimit-as=", 12u) == 0) {
        csg_fj_err_t err = pol_parse_u64(flag + 12u, &out->rlimits.rlimit_as);
        if (err == CSG_FJ_OK) {
            out->rlimits.has_as = true;
        }
        return err;
    } else if (strncmp(flag, "--rlimit-cpu=", 13u) == 0) {
        csg_fj_err_t err = pol_parse_u64(flag + 13u, &out->rlimits.rlimit_cpu);
        if (err == CSG_FJ_OK) {
            out->rlimits.has_cpu = true;
        }
        return err;
    } else if (strncmp(flag, "--rlimit-nofile=", 16u) == 0) {
        csg_fj_err_t err = pol_parse_u64(flag + 16u, &out->rlimits.rlimit_nofile);
        if (err == CSG_FJ_OK) {
            out->rlimits.has_nofile = true;
        }
        return err;
    } else if (strncmp(flag, "--rlimit-nproc=", 15u) == 0) {
        csg_fj_err_t err = pol_parse_u64(flag + 15u, &out->rlimits.rlimit_nproc);
        if (err == CSG_FJ_OK) {
            out->rlimits.has_nproc = true;
        }
        return err;
    } else if (strncmp(flag, "--rlimit-fsize=", 15u) == 0) {
        csg_fj_err_t err = pol_parse_u64(flag + 15u, &out->rlimits.rlimit_fsize);
        if (err == CSG_FJ_OK) {
            out->rlimits.has_fsize = true;
        }
        return err;
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_sandbox_policy_from_config(const csg_firejail_config_t *cfg,
                                            const csg_firejail_profile_t *prof,
                                            csg_sandbox_policy_t *out) {
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;

    if (!out) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    csg_sandbox_policy_init(out);

    if (cfg) {
        if (cfg->private_dir[0] != '\0') {
            out->has_private = true;
            if (cfg->private_dir[0] == '/') {
                err = csg_sandbox_canonicalize_path(cfg->private_dir, out->private_dir, sizeof(out->private_dir));
                if (err == CSG_FJ_OK && strcmp(out->private_dir, "/") == 0) {
                    err = CSG_FJ_ERR_VALIDATION;
                }
            } else {
                err = sb_copy_str(out->private_dir, sizeof(out->private_dir), cfg->private_dir);
            }
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        out->private_tmp = cfg->private_tmp;
        out->private_dev = cfg->private_dev;
        out->nonewprivs = cfg->nonewprivs;
        out->noroot = cfg->noroot;
        out->net_none = cfg->net_none || (strcmp(cfg->net, "none") == 0);
        out->seccomp = cfg->seccomp;
        out->caps_drop_all = cfg->caps_drop_all;
        out->disable_mnt = cfg->disable_mnt;

        for (i = 0u; i < cfg->extra_flag_count; i++) {
            err = pol_apply_extra_flag(out, cfg->extra_flags[i]);
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
    }

    if (prof) {
        if (prof->has_private) {
            out->has_private = true;
            if (prof->private_dir[0] != '\0') {
                if (prof->private_dir[0] == '/') {
                    err = csg_sandbox_canonicalize_path(prof->private_dir, out->private_dir, sizeof(out->private_dir));
                    if (err == CSG_FJ_OK && strcmp(out->private_dir, "/") == 0) {
                        err = CSG_FJ_ERR_VALIDATION;
                    }
                } else {
                    err = sb_copy_str(out->private_dir, sizeof(out->private_dir), prof->private_dir);
                }
                if (err != CSG_FJ_OK) {
                    return err;
                }
            }
        }
        if (prof->private_tmp) {
            out->private_tmp = true;
        }
        if (prof->private_dev) {
            out->private_dev = true;
        }
        if (prof->private_etc) {
            out->private_etc = true;
        }
        if (prof->nonewprivs) {
            out->nonewprivs = true;
        }
        if (prof->nogroups) {
            out->nogroups = true;
        }
        if (prof->net_none || strcmp(prof->net, "none") == 0) {
            out->net_none = true;
        }
        if (prof->seccomp) {
            out->seccomp = true;
        }
        if (prof->caps_drop_all) {
            out->caps_drop_all = true;
        }
        for (i = 0u; i < prof->caps_drop_count; i++) {
            err = pol_push_name(&out->caps_drop[0][0], &out->caps_drop_count,
                                CSG_FJ_PROFILE_CAPS_MAX, CSG_FJ_CAP_NAME_MAX, prof->caps_drop[i]);
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        for (i = 0u; i < prof->seccomp_drop_count; i++) {
            err = pol_push_name(&out->seccomp_drop[0][0], &out->seccomp_drop_count,
                                CSG_FJ_PROFILE_SYSCALL_MAX, CSG_FJ_SYSCALL_NAME_MAX, prof->seccomp_drop[i]);
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        for (i = 0u; i < prof->blacklist_count; i++) {
            err = pol_push_path(out->blacklist, &out->blacklist_count, CSG_FJ_PROFILE_LIST_MAX, prof->blacklist[i]);
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        for (i = 0u; i < prof->noblacklist_count; i++) {
            err = pol_push_path(out->noblacklist, &out->noblacklist_count, CSG_FJ_PROFILE_LIST_MAX, prof->noblacklist[i]);
            if (err != CSG_FJ_OK) {
                return err;
            }
            if (strcmp(out->noblacklist[out->noblacklist_count - 1u], "/") == 0) {
                return CSG_FJ_ERR_VALIDATION;
            }
        }
        for (i = 0u; i < prof->whitelist_count; i++) {
            err = pol_push_path(out->whitelist, &out->whitelist_count, CSG_FJ_PROFILE_LIST_MAX, prof->whitelist[i]);
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        for (i = 0u; i < prof->read_only_count; i++) {
            err = pol_push_path(out->read_only, &out->read_only_count, CSG_FJ_PROFILE_LIST_MAX, prof->read_only[i]);
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        for (i = 0u; i < prof->tmpfs_count; i++) {
            err = pol_push_path(out->tmpfs, &out->tmpfs_count, CSG_FJ_PROFILE_LIST_MAX, prof->tmpfs[i]);
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        if (prof->has_rlimit_as) {
            out->rlimits.has_as = true;
            out->rlimits.rlimit_as = prof->rlimit_as;
        }
        if (prof->has_rlimit_cpu) {
            out->rlimits.has_cpu = true;
            out->rlimits.rlimit_cpu = prof->rlimit_cpu;
        }
        if (prof->has_rlimit_nofile) {
            out->rlimits.has_nofile = true;
            out->rlimits.rlimit_nofile = prof->rlimit_nofile;
        }
        if (prof->has_rlimit_nproc) {
            out->rlimits.has_nproc = true;
            out->rlimits.rlimit_nproc = prof->rlimit_nproc;
        }
        if (prof->has_rlimit_fsize) {
            out->rlimits.has_fsize = true;
            out->rlimits.rlimit_fsize = prof->rlimit_fsize;
        }
    }

    return CSG_FJ_OK;
}

/* ---- Hardened path canonicalizer and prefix matcher ---- */

static csg_fj_err_t canonicalize_path_n(const char *raw_path,
                                        size_t len,
                                        char *out,
                                        size_t out_cap) {
    size_t i = 0u;
    size_t o = 0u;
    size_t seg_start = 0u;

    if (!raw_path || !out || out_cap < 2u) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    if (len == 0u || len >= CSG_FJ_PATH_MAX) {
        return CSG_FJ_ERR_VALIDATION;
    }
    /* Require absolute paths for canonical sandbox evaluation. */
    if (raw_path[0] != '/') {
        return CSG_FJ_ERR_VALIDATION;
    }
    for (i = 0u; i < len; i++) {
        unsigned char c = (unsigned char)raw_path[i];
        if (c < 0x20u || c == 0x7fu || c == '\\') {
            return CSG_FJ_ERR_VALIDATION;
        }
    }

    out[o++] = '/';
    i = 1u;
    while (i < len) {
        size_t seg_len = 0u;
        while (i < len && raw_path[i] == '/') {
            i++;
        }
        if (i >= len) {
            break;
        }
        seg_start = i;
        while (i < len && raw_path[i] != '/') {
            i++;
        }
        seg_len = i - seg_start;
        if (seg_len == 1u && raw_path[seg_start] == '.') {
            continue;
        }
        if (seg_len == 2u && raw_path[seg_start] == '.' && raw_path[seg_start + 1u] == '.') {
            /* Reject parent directory traversal outright. */
            return CSG_FJ_ERR_VALIDATION;
        }
        if (o > 1u) {
            if (o + 1u >= out_cap) {
                return CSG_FJ_ERR_OVERFLOW;
            }
            out[o++] = '/';
        }
        if (o + seg_len >= out_cap) {
            return CSG_FJ_ERR_OVERFLOW;
        }
        memcpy(out + o, raw_path + seg_start, seg_len);
        o += seg_len;
    }
    out[o] = '\0';
    return CSG_FJ_OK;
}

csg_fj_err_t csg_sandbox_canonicalize_path(const char *raw_path,
                                           char *out,
                                           size_t out_cap) {
    if (!raw_path || !out || out_cap < 2u) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    return canonicalize_path_n(raw_path, strlen(raw_path), out, out_cap);
}

static bool path_matches_prefix(const char *path, const char *prefix) {
    size_t i = 0u;
    if (!path || !prefix || prefix[0] == '\0') {
        return false;
    }
    if (prefix[0] == '/' && prefix[1] == '\0') {
        return path[0] == '/';
    }
    if (path[0] != prefix[0] || path[1] != prefix[1]) {
        return false;
    }
    /* Single-pass prefix match ignoring trailing slashes on prefix. */
    while (prefix[i] != '\0') {
        if (path[i] != prefix[i]) {
            if (prefix[i] == '/') {
                size_t j = i;
                while (prefix[j] == '/') j++;
                if (prefix[j] == '\0') {
                    return path[i] == '\0' || path[i] == '/';
                }
            }
            return false;
        }
        i++;
    }
    return path[i] == '\0' || path[i] == '/';
}

static bool path_in_list(const char *path,
                         const char list[][CSG_FJ_PATH_MAX],
                         size_t count) {
    size_t i = 0u;
    for (i = 0u; i < count; i++) {
        if (path_matches_prefix(path, list[i])) {
            return true;
        }
    }
    return false;
}

/* ---- Linux backend ---- */

uint32_t csg_sandbox_linux_unshare_flags(const csg_sandbox_policy_t *policy) {
    uint32_t flags = CSG_LINUX_CLONE_NEWNS | CSG_LINUX_CLONE_NEWPID |
                     CSG_LINUX_CLONE_NEWIPC | CSG_LINUX_CLONE_NEWUTS;
    if (!policy) {
        return flags;
    }
    if (policy->noroot) {
        flags |= CSG_LINUX_CLONE_NEWUSER;
    }
    if (policy->net_none) {
        flags |= CSG_LINUX_CLONE_NEWNET;
    }
    return flags;
}

static bool str_eq_nocase(const char *a, const char *b) {
    while (*a != '\0' && *b != '\0') {
        if (tolower((unsigned char)*a) != tolower((unsigned char)*b)) {
            return false;
        }
        a++;
        b++;
    }
    return *a == '\0' && *b == '\0';
}

typedef struct {
    const char *name;
    unsigned int bit;
} cap_entry_t;

static unsigned int lookup_linux_cap(const char *name) {
    static const cap_entry_t table[] = {
        { "chown", 0u }, { "dac_override", 1u }, { "dac_read_search", 2u },
        { "fowner", 3u }, { "fsetid", 4u }, { "kill", 5u },
        { "setgid", 6u }, { "setuid", 7u }, { "setpcap", 8u },
        { "linux_immutable", 9u }, { "net_bind_service", 10u },
        { "net_broadcast", 11u }, { "net_admin", 12u }, { "net_raw", 13u },
        { "ipc_lock", 14u }, { "ipc_owner", 15u }, { "sys_module", 16u },
        { "sys_rawio", 17u }, { "sys_chroot", 18u }, { "sys_ptrace", 19u },
        { "sys_pacct", 20u }, { "sys_admin", 21u }, { "sys_boot", 22u },
        { "sys_nice", 23u }, { "sys_resource", 24u }, { "sys_time", 25u },
        { "sys_tty_config", 26u }, { "mknod", 27u }, { "lease", 28u },
        { "audit_write", 29u }, { "audit_control", 30u }, { "setfcap", 31u },
        { "mac_override", 32u }, { "mac_admin", 33u }, { "syslog", 34u },
        { "wake_alarm", 35u }, { "block_suspend", 36u }, { "audit_read", 37u },
        { "perfmon", 38u }, { "bpf", 39u }, { "checkpoint_restore", 40u }
    };
    size_t i = 0u;
    const char *norm = name;
    if (!name || name[0] == '\0') {
        return 64u;
    }
    if ((norm[0] == 'c' || norm[0] == 'C') &&
        (norm[1] == 'a' || norm[1] == 'A') &&
        (norm[2] == 'p' || norm[2] == 'P') &&
        norm[3] == '_') {
        norm += 4u;
    }
    for (i = 0u; i < sizeof(table) / sizeof(table[0]); i++) {
        if (str_eq_nocase(norm, table[i].name)) {
            return table[i].bit;
        }
    }
    return 64u;
}

uint64_t csg_sandbox_linux_cap_mask(const csg_sandbox_policy_t *policy) {
    uint64_t mask = 0u;
    size_t i = 0u;
    if (!policy) {
        return 0u;
    }
    if (policy->caps_drop_all) {
        return (UINT64_C(1) << 41) - 1u;
    }
    for (i = 0u; i < policy->caps_drop_count; i++) {
        unsigned int bit = lookup_linux_cap(policy->caps_drop[i]);
        if (bit < 64u) {
            mask |= (UINT64_C(1) << bit);
        }
    }
    return mask;
}

int csg_sandbox_linux_landlock_abi(void) {
#if defined(__linux__) && defined(CSG_HAVE_LINUX_LANDLOCK_H) && defined(__NR_landlock_create_ruleset)
    long ver = syscall(__NR_landlock_create_ruleset, NULL, 0, LANDLOCK_CREATE_RULESET_VERSION);
    if (ver >= 1) {
        return (int)ver;
    }
    return -1;
#else
    return -1;
#endif
}

typedef struct {
    const char *name;
    uint32_t nr_x86_64;
    uint32_t nr_aarch64;
} syscall_nr_entry_t;

static const syscall_nr_entry_t g_default_denied_syscalls[] = {
    { "ptrace",          101u, 117u },
    { "kexec_load",      246u, 104u },
    { "kexec_file_load", 320u, 294u },
    { "mount",           165u,  40u },
    { "umount2",         166u,  39u },
    { "bpf",             321u, 280u },
    { "reboot",          169u, 142u },
    { "init_module",     175u, 105u },
    { "finit_module",    313u, 273u },
    { "delete_module",   176u, 106u },
    { "pivot_root",      155u,  41u },
    { "swapon",          167u, 224u },
    { "swapoff",         168u, 225u },
    { "syslog",          103u, 116u },
    { "personality",     135u,  92u },
    { "chroot",          161u,  51u }
};

static bool lookup_syscall_nr(const char *name, uint32_t arch, uint32_t *out_nr) {
    size_t i = 0u;
    for (i = 0u; i < sizeof(g_default_denied_syscalls) / sizeof(g_default_denied_syscalls[0]); i++) {
        if (strcmp(name, g_default_denied_syscalls[i].name) == 0) {
            *out_nr = (arch == CSG_AUDIT_ARCH_AARCH64)
                          ? g_default_denied_syscalls[i].nr_aarch64
                          : g_default_denied_syscalls[i].nr_x86_64;
            return true;
        }
    }
    return false;
}

static void add_unique_nr(uint32_t *arr, size_t *count, size_t max_n, uint32_t nr) {
    size_t i = 0u;
    for (i = 0u; i < *count; i++) {
        if (arr[i] == nr) {
            return;
        }
    }
    if (*count < max_n) {
        arr[(*count)++] = nr;
    }
}

csg_fj_err_t csg_sandbox_build_seccomp_bpf(const csg_sandbox_policy_t *policy,
                                           uint32_t arch,
                                           csg_bpf_insn_t *out,
                                           size_t max_insns,
                                           size_t *out_count) {
    uint32_t denied[CSG_LINUX_MAX_BPF_INSNS];
    size_t denied_count = 0u;
    size_t needed = 0u;
    size_t idx = 0u;
    size_t i = 0u;

    if (!policy || !out || !out_count) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    if (arch != CSG_AUDIT_ARCH_X86_64 && arch != CSG_AUDIT_ARCH_AARCH64) {
        return CSG_FJ_ERR_VALIDATION;
    }
    *out_count = 0u;

    for (i = 0u; i < sizeof(g_default_denied_syscalls) / sizeof(g_default_denied_syscalls[0]); i++) {
        uint32_t nr = (arch == CSG_AUDIT_ARCH_AARCH64)
                          ? g_default_denied_syscalls[i].nr_aarch64
                          : g_default_denied_syscalls[i].nr_x86_64;
        add_unique_nr(denied, &denied_count, sizeof(denied) / sizeof(denied[0]), nr);
    }
    for (i = 0u; i < policy->seccomp_drop_count; i++) {
        uint32_t nr = 0u;
        if (!lookup_syscall_nr(policy->seccomp_drop[i], arch, &nr)) {
            return CSG_FJ_ERR_VALIDATION;
        }
        add_unique_nr(denied, &denied_count, sizeof(denied) / sizeof(denied[0]), nr);
    }

    /* Header (4 insns + optional x32 guard on x86_64) + N jump insns + allow + errno. */
    needed = ((arch == CSG_AUDIT_ARCH_X86_64) ? 5u : 4u) + denied_count + 2u;
    if (needed > max_insns) {
        return CSG_FJ_ERR_OVERFLOW;
    }

    {
        csg_bpf_insn_t i0 = CSG_BPF_STMT(CSG_BPF_LD | CSG_BPF_W | CSG_BPF_ABS, CSG_SECCOMP_DATA_ARCH_OFF);
        csg_bpf_insn_t i1 = CSG_BPF_JUMP(CSG_BPF_JMP | CSG_BPF_JEQ | CSG_BPF_K, arch, 1u, 0u);
        csg_bpf_insn_t i2 = CSG_BPF_STMT(CSG_BPF_RET | CSG_BPF_K, CSG_SECCOMP_RET_KILL_PROCESS);
        csg_bpf_insn_t i3 = CSG_BPF_STMT(CSG_BPF_LD | CSG_BPF_W | CSG_BPF_ABS, CSG_SECCOMP_DATA_NR_OFF);
        out[idx++] = i0;
        out[idx++] = i1;
        out[idx++] = i2;
        out[idx++] = i3;
    }
    if (arch == CSG_AUDIT_ARCH_X86_64) {
        /* Reject x32 ABI syscalls (nr >= 0x40000000) so callers cannot bypass
         * the x86_64 syscall number checks below. */
        csg_bpf_insn_t x32_guard = CSG_BPF_JUMP(CSG_BPF_JMP | CSG_BPF_JGE | CSG_BPF_K,
                                                CSG_X32_SYSCALL_BIT,
                                                (uint8_t)(denied_count + 1u),
                                                0u);
        out[idx++] = x32_guard;
    }

    for (i = 0u; i < denied_count; i++) {
        uint8_t jt = (uint8_t)((denied_count - i));
        csg_bpf_insn_t j = CSG_BPF_JUMP(CSG_BPF_JMP | CSG_BPF_JEQ | CSG_BPF_K, denied[i], jt, 0u);
        out[idx++] = j;
    }
    {
        csg_bpf_insn_t allow = CSG_BPF_STMT(CSG_BPF_RET | CSG_BPF_K, CSG_SECCOMP_RET_ALLOW);
        csg_bpf_insn_t deny = CSG_BPF_STMT(CSG_BPF_RET | CSG_BPF_K, CSG_SECCOMP_RET_ERRNO | CSG_EPERM_ERRNO);
        out[idx++] = allow;
        out[idx++] = deny;
    }

    *out_count = idx;
    return CSG_FJ_OK;
}

static csg_fj_err_t linux_add_mount(csg_linux_sandbox_spec_t *spec,
                                    const char *src,
                                    const char *target,
                                    const char *fstype,
                                    const char *data,
                                    unsigned long flags,
                                    bool is_pivot,
                                    bool is_tmpfs,
                                    bool is_bind,
                                    bool is_ro) {
    csg_linux_mount_op_t *op = NULL;
    if (spec->mount_count >= CSG_LINUX_MAX_MOUNTS) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    op = &spec->mounts[spec->mount_count++];
    memset(op, 0, sizeof(*op));
    if (src) {
        csg_fj_err_t err = sb_copy_str(op->source, sizeof(op->source), src);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    if (target) {
        csg_fj_err_t err = sb_copy_str(op->target, sizeof(op->target), target);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    if (fstype) {
        csg_fj_err_t err = sb_copy_str(op->fstype, sizeof(op->fstype), fstype);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    if (data) {
        csg_fj_err_t err = sb_copy_str(op->data, sizeof(op->data), data);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    op->flags = flags;
    op->is_pivot_root = is_pivot;
    op->is_tmpfs = is_tmpfs;
    op->is_bind = is_bind;
    op->is_readonly = is_ro;
    return CSG_FJ_OK;
}

static csg_fj_err_t linux_add_landlock(csg_linux_sandbox_spec_t *spec,
                                       const char *path,
                                       uint64_t access) {
    csg_landlock_rule_t *r = NULL;
    if (spec->landlock_rule_count >= CSG_LINUX_MAX_LANDLOCK_RULES) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    r = &spec->landlock_rules[spec->landlock_rule_count++];
    r->allowed_access = access;
    return sb_copy_str(r->path, sizeof(r->path), path);
}

csg_fj_err_t csg_sandbox_build_linux_spec(const csg_sandbox_policy_t *policy,
                                          uint32_t arch,
                                          csg_linux_sandbox_spec_t *out) {
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;
    uint64_t rw_access = CSG_LANDLOCK_FS_READ_FILE | CSG_LANDLOCK_FS_READ_DIR |
                         CSG_LANDLOCK_FS_WRITE_FILE | CSG_LANDLOCK_FS_MAKE_REG |
                         CSG_LANDLOCK_FS_MAKE_DIR | CSG_LANDLOCK_FS_REMOVE_FILE |
                         CSG_LANDLOCK_FS_REMOVE_DIR | CSG_LANDLOCK_FS_EXECUTE;
    const uint64_t ro_access = CSG_LANDLOCK_FS_READ_FILE | CSG_LANDLOCK_FS_READ_DIR |
                               CSG_LANDLOCK_FS_EXECUTE;

    if (!policy || !out) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    memset(out, 0, sizeof(*out));
    out->unshare_flags = csg_sandbox_linux_unshare_flags(policy);
    out->no_new_privs = policy->nonewprivs;
    out->drop_groups = policy->nogroups;
    out->cap_drop_mask = csg_sandbox_linux_cap_mask(policy);
    out->rlimits = policy->rlimits;
    out->landlock_abi_version = csg_sandbox_linux_landlock_abi();
    if (out->landlock_abi_version >= 2) {
        rw_access |= CSG_LANDLOCK_FS_REFER;
    }
    if (out->landlock_abi_version >= 3) {
        rw_access |= CSG_LANDLOCK_FS_TRUNCATE;
    }
    out->landlock_handled_access_fs = rw_access;
    out->seccomp_arch = arch;

    /* Make mount propagation private before binding/pivoting. */
    if ((err = linux_add_mount(out, NULL, "/", NULL, NULL,
                               CSG_LINUX_MS_REC | CSG_LINUX_MS_PRIVATE,
                               false, false, false, false)) != CSG_FJ_OK) {
        return err;
    }

    if (policy->has_private && policy->private_dir[0] != '\0') {
        if ((err = linux_add_mount(out, policy->private_dir, policy->private_dir, NULL, NULL,
                                   CSG_LINUX_MS_BIND | CSG_LINUX_MS_REC,
                                   true, false, true, false)) != CSG_FJ_OK) {
            return err;
        }
        if ((err = linux_add_landlock(out, policy->private_dir, rw_access)) != CSG_FJ_OK) {
            return err;
        }
    }

    if (policy->private_tmp) {
        if ((err = linux_add_mount(out, "tmpfs", "/tmp", "tmpfs", "mode=1777,size=64m",
                                   CSG_LINUX_MS_NOSUID | CSG_LINUX_MS_NODEV,
                                   false, true, false, false)) != CSG_FJ_OK) {
            return err;
        }
        if ((err = linux_add_landlock(out, "/tmp", rw_access)) != CSG_FJ_OK) {
            return err;
        }
    }

    if (policy->private_dev) {
        if ((err = linux_add_mount(out, "tmpfs", "/dev", "tmpfs", "mode=0755,size=4m",
                                   CSG_LINUX_MS_NOSUID | CSG_LINUX_MS_NOEXEC,
                                   false, true, false, false)) != CSG_FJ_OK) {
            return err;
        }
    }

    if (policy->private_etc) {
        if ((err = linux_add_mount(out, "tmpfs", "/etc", "tmpfs", "mode=0755,size=8m",
                                   CSG_LINUX_MS_NOSUID | CSG_LINUX_MS_NODEV | CSG_LINUX_MS_RDONLY,
                                   false, true, false, true)) != CSG_FJ_OK) {
            return err;
        }
        if ((err = linux_add_landlock(out, "/etc", ro_access)) != CSG_FJ_OK) {
            return err;
        }
    }

    for (i = 0u; i < policy->tmpfs_count; i++) {
        if ((err = linux_add_mount(out, "tmpfs", policy->tmpfs[i], "tmpfs", "mode=0755,size=32m",
                                   CSG_LINUX_MS_NOSUID | CSG_LINUX_MS_NODEV,
                                   false, true, false, false)) != CSG_FJ_OK) {
            return err;
        }
        if ((err = linux_add_landlock(out, policy->tmpfs[i], rw_access)) != CSG_FJ_OK) {
            return err;
        }
    }

    for (i = 0u; i < policy->whitelist_count; i++) {
        if ((err = linux_add_mount(out, policy->whitelist[i], policy->whitelist[i], NULL, NULL,
                                   CSG_LINUX_MS_BIND | CSG_LINUX_MS_REC,
                                   false, false, true, false)) != CSG_FJ_OK) {
            return err;
        }
        if ((err = linux_add_landlock(out, policy->whitelist[i], rw_access)) != CSG_FJ_OK) {
            return err;
        }
    }

    for (i = 0u; i < policy->read_only_count; i++) {
        if ((err = linux_add_mount(out, policy->read_only[i], policy->read_only[i], NULL, NULL,
                                   CSG_LINUX_MS_BIND | CSG_LINUX_MS_REMOUNT | CSG_LINUX_MS_RDONLY,
                                   false, false, true, true)) != CSG_FJ_OK) {
            return err;
        }
        if ((err = linux_add_landlock(out, policy->read_only[i], ro_access)) != CSG_FJ_OK) {
            return err;
        }
    }

    for (i = 0u; i < policy->blacklist_count; i++) {
        if (path_in_list(policy->blacklist[i], policy->noblacklist, policy->noblacklist_count)) {
            continue;
        }
        if ((err = linux_add_mount(out, "tmpfs", policy->blacklist[i], "tmpfs", "mode=0000,size=0",
                                   CSG_LINUX_MS_RDONLY | CSG_LINUX_MS_NOSUID | CSG_LINUX_MS_NODEV | CSG_LINUX_MS_NOEXEC,
                                   false, true, false, true)) != CSG_FJ_OK) {
            return err;
        }
    }

    if (policy->seccomp) {
        err = csg_sandbox_build_seccomp_bpf(policy, arch, out->bpf_insns,
                                            CSG_LINUX_MAX_BPF_INSNS, &out->bpf_count);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }

    return CSG_FJ_OK;
}

#if defined(__linux__) && defined(CSG_HAVE_LINUX_LANDLOCK_H) && \
    defined(__NR_landlock_create_ruleset) && defined(__NR_landlock_add_rule) && \
    defined(__NR_landlock_restrict_self)
static void linux_ll_add_path(int ruleset_fd, const char *path, uint64_t access) {
    struct landlock_path_beneath_attr pb;
    int fd;
    if (!path || path[0] != '/') {
        return;
    }
    fd = open(path, O_PATH | O_CLOEXEC);
    if (fd < 0) {
        return;
    }
    memset(&pb, 0, sizeof(pb));
    pb.allowed_access = access;
    pb.parent_fd = fd;
    (void)syscall(__NR_landlock_add_rule, ruleset_fd, LANDLOCK_RULE_PATH_BENEATH, &pb, 0);
    (void)close(fd);
}

static csg_fj_err_t linux_apply_landlock(const csg_sandbox_policy_t *policy) {
    static const char *const sys_rx_dirs[] = {
        "/usr", "/lib", "/lib64", "/bin", "/sbin", "/etc", "/dev", "/proc"
    };
    static const char *const dev_rw_files[] = {
        "/dev/null", "/dev/zero", "/dev/full", "/dev/urandom", "/dev/random"
    };
    const uint64_t ll_abi1_all =
        LANDLOCK_ACCESS_FS_EXECUTE |
        LANDLOCK_ACCESS_FS_WRITE_FILE |
        LANDLOCK_ACCESS_FS_READ_FILE |
        LANDLOCK_ACCESS_FS_READ_DIR |
        LANDLOCK_ACCESS_FS_REMOVE_DIR |
        LANDLOCK_ACCESS_FS_REMOVE_FILE |
        LANDLOCK_ACCESS_FS_MAKE_CHAR |
        LANDLOCK_ACCESS_FS_MAKE_DIR |
        LANDLOCK_ACCESS_FS_MAKE_REG |
        LANDLOCK_ACCESS_FS_MAKE_SOCK |
        LANDLOCK_ACCESS_FS_MAKE_FIFO |
        LANDLOCK_ACCESS_FS_MAKE_BLOCK |
        LANDLOCK_ACCESS_FS_MAKE_SYM;
    const uint64_t ll_rx =
        LANDLOCK_ACCESS_FS_EXECUTE |
        LANDLOCK_ACCESS_FS_READ_FILE |
        LANDLOCK_ACCESS_FS_READ_DIR;
    const uint64_t ll_ro =
        LANDLOCK_ACCESS_FS_READ_FILE |
        LANDLOCK_ACCESS_FS_READ_DIR;
    const uint64_t ll_dev_rw =
        LANDLOCK_ACCESS_FS_READ_FILE |
        LANDLOCK_ACCESS_FS_WRITE_FILE;
    uint64_t ll_all = ll_abi1_all;
    uint64_t ll_dev_rw_eff = ll_dev_rw;
    struct landlock_ruleset_attr attr;
    int abi;
    int ruleset_fd;
    size_t i;

    if (!policy->has_private && policy->whitelist_count == 0u) {
        return CSG_FJ_OK;
    }
    abi = csg_sandbox_linux_landlock_abi();
    if (abi < 1) {
        return CSG_FJ_OK;
    }
    if (abi >= 2) {
        ll_all |= LANDLOCK_ACCESS_FS_REFER;
    }
    if (abi >= 3) {
        ll_all |= LANDLOCK_ACCESS_FS_TRUNCATE;
        ll_dev_rw_eff |= LANDLOCK_ACCESS_FS_TRUNCATE;
    }
    memset(&attr, 0, sizeof(attr));
    /* Only attach flags supported by the probed kernel ABI (v1/v2/v3). */
    attr.handled_access_fs = ll_all;
    ruleset_fd = (int)syscall(__NR_landlock_create_ruleset, &attr, sizeof(attr), 0);
    if (ruleset_fd < 0) {
        return CSG_FJ_ERR_IO;
    }
    for (i = 0u; i < sizeof(sys_rx_dirs) / sizeof(sys_rx_dirs[0]); i++) {
        if (!path_in_list(sys_rx_dirs[i], policy->blacklist, policy->blacklist_count) ||
            path_in_list(sys_rx_dirs[i], policy->noblacklist, policy->noblacklist_count)) {
            linux_ll_add_path(ruleset_fd, sys_rx_dirs[i], ll_rx);
        }
    }
    /* File-only RW on safe pseudo-devices; never grant MAKE_*, REMOVE_*, or EXECUTE on /dev. */
    for (i = 0u; i < sizeof(dev_rw_files) / sizeof(dev_rw_files[0]); i++) {
        bool dev_blocked = path_in_list("/dev", policy->blacklist, policy->blacklist_count) &&
                           !path_in_list("/dev", policy->noblacklist, policy->noblacklist_count);
        bool item_blocked = path_in_list(dev_rw_files[i], policy->blacklist, policy->blacklist_count);
        bool item_allowed = path_in_list(dev_rw_files[i], policy->noblacklist, policy->noblacklist_count);
        if ((!dev_blocked && !item_blocked) || item_allowed) {
            linux_ll_add_path(ruleset_fd, dev_rw_files[i], ll_dev_rw_eff);
        }
    }
    if (policy->has_private && policy->private_dir[0] == '/') {
        linux_ll_add_path(ruleset_fd, policy->private_dir, ll_all);
    }
    for (i = 0u; i < policy->whitelist_count; i++) {
        linux_ll_add_path(ruleset_fd, policy->whitelist[i], ll_all);
    }
    for (i = 0u; i < policy->tmpfs_count; i++) {
        linux_ll_add_path(ruleset_fd, policy->tmpfs[i], ll_all);
    }
    if (policy->private_tmp && !policy->has_private) {
        linux_ll_add_path(ruleset_fd, "/tmp", ll_all);
    }
    for (i = 0u; i < policy->read_only_count; i++) {
        linux_ll_add_path(ruleset_fd, policy->read_only[i], ll_ro);
    }
    if (syscall(__NR_landlock_restrict_self, ruleset_fd, 0) != 0) {
        (void)close(ruleset_fd);
        return CSG_FJ_ERR_IO;
    }
    (void)close(ruleset_fd);
    return CSG_FJ_OK;
}
#endif

csg_fj_err_t csg_sandbox_linux_apply(const csg_sandbox_policy_t *policy) {
#if defined(__linux__)
    uint64_t cap_mask = 0u;
    unsigned int bit = 0u;
    struct rlimit rl;

    if (!policy) {
        return CSG_FJ_ERR_INVALID_ARG;
    }

    if (policy->rlimits.has_as) {
        rl.rlim_cur = (rlim_t)policy->rlimits.rlimit_as;
        rl.rlim_max = (rlim_t)policy->rlimits.rlimit_as;
        if (setrlimit(RLIMIT_AS, &rl) != 0) {
            return CSG_FJ_ERR_IO;
        }
    }
    if (policy->rlimits.has_cpu) {
        rl.rlim_cur = (rlim_t)policy->rlimits.rlimit_cpu;
        rl.rlim_max = (rlim_t)policy->rlimits.rlimit_cpu;
        if (setrlimit(RLIMIT_CPU, &rl) != 0) {
            return CSG_FJ_ERR_IO;
        }
    }
    if (policy->rlimits.has_nofile) {
        rl.rlim_cur = (rlim_t)policy->rlimits.rlimit_nofile;
        rl.rlim_max = (rlim_t)policy->rlimits.rlimit_nofile;
        if (setrlimit(RLIMIT_NOFILE, &rl) != 0) {
            return CSG_FJ_ERR_IO;
        }
    }
    if (policy->rlimits.has_nproc) {
        rl.rlim_cur = (rlim_t)policy->rlimits.rlimit_nproc;
        rl.rlim_max = (rlim_t)policy->rlimits.rlimit_nproc;
        if (setrlimit(RLIMIT_NPROC, &rl) != 0) {
            return CSG_FJ_ERR_IO;
        }
    }
    if (policy->rlimits.has_fsize) {
        rl.rlim_cur = (rlim_t)policy->rlimits.rlimit_fsize;
        rl.rlim_max = (rlim_t)policy->rlimits.rlimit_fsize;
        if (setrlimit(RLIMIT_FSIZE, &rl) != 0) {
            return CSG_FJ_ERR_IO;
        }
    }

    if (policy->net_none) {
        if (unshare(CLONE_NEWNET) != 0) {
            int err = errno;
            if (err != EPERM && err != EACCES && err != ENOSYS && err != EINVAL) {
                return CSG_FJ_ERR_IO;
            }
            /* Unprivileged callers without CAP_SYS_ADMIN cannot isolate the netns. */
            fprintf(stderr, "csg_sandbox: unshare(CLONE_NEWNET) unavailable (%s)\n",
                    strerror(err));
        }
    }

    if (policy->nonewprivs || policy->seccomp || policy->has_private || policy->whitelist_count > 0u) {
        if (prctl(PR_SET_NO_NEW_PRIVS, 1, 0, 0, 0) != 0) {
            return CSG_FJ_ERR_IO;
        }
    }

    /* Apply Landlock before capability drops and seccomp-BPF so Landlock syscalls succeed. */
#if defined(__linux__) && defined(CSG_HAVE_LINUX_LANDLOCK_H) && \
    defined(__NR_landlock_create_ruleset) && defined(__NR_landlock_add_rule) && \
    defined(__NR_landlock_restrict_self)
    {
        csg_fj_err_t ll_err = linux_apply_landlock(policy);
        if (ll_err != CSG_FJ_OK) {
            return ll_err;
        }
    }
#endif

    cap_mask = csg_sandbox_linux_cap_mask(policy);
    for (bit = 0u; bit < 41u; bit++) {
        if ((cap_mask & (UINT64_C(1) << bit)) != 0u) {
            (void)prctl(PR_CAPBSET_DROP, (unsigned long)bit, 0, 0, 0);
        }
    }

    if (policy->seccomp) {
        csg_bpf_insn_t insns[CSG_LINUX_MAX_BPF_INSNS];
        struct sock_filter kfilter[CSG_LINUX_MAX_BPF_INSNS];
        struct sock_fprog prog;
        size_t count = 0u;
        size_t i = 0u;
#if defined(__aarch64__)
        uint32_t arch = CSG_AUDIT_ARCH_AARCH64;
#else
        uint32_t arch = CSG_AUDIT_ARCH_X86_64;
#endif
        csg_fj_err_t err = csg_sandbox_build_seccomp_bpf(policy, arch, insns, CSG_LINUX_MAX_BPF_INSNS, &count);
        if (err != CSG_FJ_OK) {
            return err;
        }
        for (i = 0u; i < count; i++) {
            kfilter[i].code = insns[i].code;
            kfilter[i].jt = insns[i].jt;
            kfilter[i].jf = insns[i].jf;
            kfilter[i].k = insns[i].k;
        }
        prog.len = (unsigned short)count;
        prog.filter = kfilter;
        if (prctl(PR_SET_SECCOMP, SECCOMP_MODE_FILTER, &prog) != 0) {
            return CSG_FJ_ERR_IO;
        }
    }
    return CSG_FJ_OK;
#else
    (void)policy;
    return CSG_FJ_ERR_IO;
#endif
}

/* ---- macOS Seatbelt SBPL generator ---- */

static csg_fj_err_t sb_append_sbpl_escaped(sb_buf_t *sb, const char *s) {
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;
    for (i = 0u; s[i] != '\0'; i++) {
        unsigned char c = (unsigned char)s[i];
        if (c < 0x20u || c == 0x7fu) {
            return CSG_FJ_ERR_VALIDATION;
        }
        if (s[i] == '"' || s[i] == '\\') {
            err = sb_append(sb, "\\", 1u);
            if (err != CSG_FJ_OK) {
                return err;
            }
        }
        err = sb_append(sb, &s[i], 1u);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    return CSG_FJ_OK;
}

static csg_fj_err_t sb_append_sbpl_rule(sb_buf_t *sb, const char *action, const char *path) {
    csg_fj_err_t err = CSG_FJ_OK;
    if ((err = sb_puts(sb, "(")) != CSG_FJ_OK ||
        (err = sb_puts(sb, action)) != CSG_FJ_OK ||
        (err = sb_puts(sb, " (subpath \"")) != CSG_FJ_OK ||
        (err = sb_append_sbpl_escaped(sb, path)) != CSG_FJ_OK ||
        (err = sb_puts(sb, "\"))\n")) != CSG_FJ_OK) {
        return err;
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_sandbox_build_macos_sbpl(const csg_sandbox_policy_t *policy,
                                          char *out,
                                          size_t out_cap,
                                          size_t *out_len) {
    sb_buf_t sb;
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;

    if (!policy || !out || out_cap == 0u) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    sb.buf = out;
    sb.cap = out_cap;
    sb.len = 0u;
    out[0] = '\0';

    if ((err = sb_puts(&sb, "(version 1)\n")) != CSG_FJ_OK ||
        (err = sb_puts(&sb, "(deny default)\n")) != CSG_FJ_OK ||
        (err = sb_puts(&sb, "(allow process-exec process-fork signal sysctl-read)\n")) != CSG_FJ_OK ||
        (err = sb_puts(&sb, "(allow file-read* (subpath \"/usr\") (subpath \"/System\") (subpath \"/Library\") (subpath \"/bin\") (subpath \"/sbin\"))\n")) != CSG_FJ_OK) {
        return err;
    }

    if (policy->has_private && policy->private_dir[0] != '\0') {
        if ((err = sb_append_sbpl_rule(&sb, "allow file-read* file-write*", policy->private_dir)) != CSG_FJ_OK) {
            return err;
        }
    }
    if (policy->private_tmp) {
        if ((err = sb_append_sbpl_rule(&sb, "allow file-read* file-write*", "/private/tmp")) != CSG_FJ_OK ||
            (err = sb_append_sbpl_rule(&sb, "allow file-read* file-write*", "/tmp")) != CSG_FJ_OK) {
            return err;
        }
    }
    for (i = 0u; i < policy->tmpfs_count; i++) {
        if ((err = sb_append_sbpl_rule(&sb, "allow file-read* file-write*", policy->tmpfs[i])) != CSG_FJ_OK) {
            return err;
        }
    }
    for (i = 0u; i < policy->whitelist_count; i++) {
        if ((err = sb_append_sbpl_rule(&sb, "allow file-read* file-write*", policy->whitelist[i])) != CSG_FJ_OK) {
            return err;
        }
    }
    for (i = 0u; i < policy->read_only_count; i++) {
        if ((err = sb_append_sbpl_rule(&sb, "allow file-read*", policy->read_only[i])) != CSG_FJ_OK ||
            (err = sb_append_sbpl_rule(&sb, "deny file-write*", policy->read_only[i])) != CSG_FJ_OK) {
            return err;
        }
    }
    for (i = 0u; i < policy->blacklist_count; i++) {
        if (path_in_list(policy->blacklist[i], policy->noblacklist, policy->noblacklist_count)) {
            continue;
        }
        if ((err = sb_append_sbpl_rule(&sb, "deny file-read* file-write*", policy->blacklist[i])) != CSG_FJ_OK) {
            return err;
        }
    }
    for (i = 0u; i < policy->noblacklist_count; i++) {
        const char *nb = policy->noblacklist[i];
        bool exempts_blacklist = false;
        bool permitted = true;
        size_t j = 0u;
        if (strcmp(nb, "/") == 0) {
            return CSG_FJ_ERR_VALIDATION;
        }
        for (j = 0u; j < policy->blacklist_count; j++) {
            if (path_matches_prefix(nb, policy->blacklist[j])) {
                exempts_blacklist = true;
                break;
            }
        }
        if (!exempts_blacklist) {
            continue;
        }
        if (policy->whitelist_count > 0u || policy->has_private) {
            permitted = path_in_list(nb, policy->whitelist, policy->whitelist_count) ||
                        (policy->has_private && policy->private_dir[0] == '/' &&
                         strcmp(policy->private_dir, "/") != 0 &&
                         path_matches_prefix(nb, policy->private_dir)) ||
                        (policy->private_tmp && path_matches_prefix(nb, "/tmp")) ||
                        (policy->private_etc && path_matches_prefix(nb, "/etc")) ||
                        path_in_list(nb, policy->tmpfs, policy->tmpfs_count);
        }
        if (!permitted) {
            continue;
        }
        if ((err = sb_append_sbpl_rule(&sb, "allow file-read*", nb)) != CSG_FJ_OK) {
            return err;
        }
    }

    if (policy->net_none) {
        err = sb_puts(&sb, "(deny network*)\n");
    } else {
        err = sb_puts(&sb, "(allow network*)\n");
    }
    if (err != CSG_FJ_OK) {
        return err;
    }

    if (out_len) {
        *out_len = sb.len;
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_sandbox_build_macos_spec(const csg_sandbox_policy_t *policy,
                                          csg_macos_sandbox_spec_t *out) {
    csg_fj_err_t err = CSG_FJ_OK;
    if (!policy || !out) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    memset(out, 0, sizeof(*out));
    out->allow_network = !policy->net_none;
    out->has_private_root = policy->has_private && (policy->private_dir[0] != '\0');
    if (out->has_private_root) {
        err = sb_copy_str(out->private_root, sizeof(out->private_root), policy->private_dir);
        if (err != CSG_FJ_OK) {
            return err;
        }
    }
    return csg_sandbox_build_macos_sbpl(policy, out->sbpl, sizeof(out->sbpl), &out->sbpl_len);
}

static csg_fj_err_t local_argv_push(csg_macos_exec_argv_t *out, const char *arg) {
    size_t len = 0u;
    if (!arg || out->argc >= CSG_FJ_MAX_ARGV) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    len = strlen(arg);
    if (len >= CSG_FJ_ARG_MAX) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    memcpy(out->storage[out->argc], arg, len + 1u);
    out->argv[out->argc] = out->storage[out->argc];
    out->argc++;
    out->argv[out->argc] = NULL;
    return CSG_FJ_OK;
}

csg_fj_err_t csg_sandbox_build_macos_exec_argv(const csg_macos_sandbox_spec_t *spec,
                                               const char *const *cmd_argv,
                                               size_t cmd_argc,
                                               csg_macos_exec_argv_t *out) {
    size_t i = 0u;
    csg_fj_err_t err = CSG_FJ_OK;
    if (!spec || !out || (cmd_argc > 0u && !cmd_argv)) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    memset(out, 0, sizeof(*out));
    if ((err = local_argv_push(out, "sandbox-exec")) != CSG_FJ_OK ||
        (err = local_argv_push(out, "-p")) != CSG_FJ_OK) {
        return err;
    }
    /* Reference spec->sbpl directly so large SBPL profiles are never truncated
     * by CSG_FJ_ARG_MAX (caller keeps spec alive while using out). */
    if (out->argc >= CSG_FJ_MAX_ARGV) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    out->argv[out->argc++] = spec->sbpl;
    out->argv[out->argc] = NULL;
    if ((err = local_argv_push(out, "--")) != CSG_FJ_OK) {
        return err;
    }
    for (i = 0u; i < cmd_argc; i++) {
        if ((err = local_argv_push(out, cmd_argv[i])) != CSG_FJ_OK) {
            return err;
        }
    }
    return CSG_FJ_OK;
}

/* ---- Windows backend ---- */

static csg_fj_err_t win_add_redirect(csg_windows_redirect_table_t *tbl,
                                     csg_windows_redirect_kind_t kind,
                                     const char *source,
                                     const char *target,
                                     bool ro,
                                     bool denied) {
    csg_windows_redirect_entry_t *e = NULL;
    csg_fj_err_t err = CSG_FJ_OK;
    if (tbl->count >= CSG_WIN_MAX_REDIRECTS) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    e = &tbl->entries[tbl->count++];
    memset(e, 0, sizeof(*e));
    e->kind = kind;
    e->read_only = ro;
    e->denied = denied;
    if (source && (err = sb_copy_str(e->source, sizeof(e->source), source)) != CSG_FJ_OK) {
        return err;
    }
    if (target && (err = sb_copy_str(e->target, sizeof(e->target), target)) != CSG_FJ_OK) {
        return err;
    }
    return CSG_FJ_OK;
}

csg_fj_err_t csg_sandbox_build_windows_spec(const csg_sandbox_policy_t *policy,
                                            const char *jail_name,
                                            csg_windows_sandbox_spec_t *out) {
    const char *name = (jail_name && jail_name[0] != '\0') ? jail_name : "default";
    char box_root[CSG_FJ_PATH_MAX];
    char reg_target[CSG_FJ_PATH_MAX];
    char temp_target[CSG_FJ_PATH_MAX];
    size_t i = 0u;
    int n = 0;
    csg_fj_err_t err = CSG_FJ_OK;

    if (!policy || !out) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    memset(out, 0, sizeof(*out));

    /* Job Object limits. */
    out->job.basic_limit_flags = CSG_WIN_JOB_LIMIT_KILL_ON_JOB_CLOSE |
                                 CSG_WIN_JOB_LIMIT_DIE_ON_UNHANDLED_EXCEPTION;
    out->job.ui_restriction_flags = CSG_WIN_UILIMIT_HANDLES |
                                    CSG_WIN_UILIMIT_READCLIPBOARD |
                                    CSG_WIN_UILIMIT_WRITECLIPBOARD |
                                    CSG_WIN_UILIMIT_SYSTEMPARAMETERS |
                                    CSG_WIN_UILIMIT_DISPLAYSETTINGS |
                                    CSG_WIN_UILIMIT_GLOBALATOMS |
                                    CSG_WIN_UILIMIT_DESKTOP |
                                    CSG_WIN_UILIMIT_EXITWINDOWS;
    if (policy->rlimits.has_as) {
        out->job.basic_limit_flags |= CSG_WIN_JOB_LIMIT_PROCESS_MEMORY | CSG_WIN_JOB_LIMIT_JOB_MEMORY;
        out->job.process_memory_limit = policy->rlimits.rlimit_as;
        out->job.job_memory_limit = policy->rlimits.rlimit_as;
    }
    if (policy->rlimits.has_cpu) {
        out->job.basic_limit_flags |= CSG_WIN_JOB_LIMIT_PROCESS_TIME;
        out->job.per_process_user_time_100ns = policy->rlimits.rlimit_cpu * 10000000ull;
    }
    if (policy->rlimits.has_nproc && policy->rlimits.rlimit_nproc > 0u) {
        out->job.basic_limit_flags |= CSG_WIN_JOB_LIMIT_ACTIVE_PROCESS;
        out->job.active_process_limit = (policy->rlimits.rlimit_nproc > 0xffffffffull)
                                              ? 0xffffffffu
                                              : (uint32_t)policy->rlimits.rlimit_nproc;
    }

    /* Restricted Token and AppContainer capability SIDs. */
    out->token.use_app_container = true;
    out->token.restricted_token = true;
    out->token.drop_admin_sid = policy->noroot || policy->caps_drop_all;
    out->token.low_integrity_level = true;
    if ((err = sb_copy_str(out->token.integrity_sid, sizeof(out->token.integrity_sid),
                           "S-1-16-4096")) != CSG_FJ_OK) {
        return err;
    }
    if (!policy->net_none) {
        /* Well-known internetClient and privateNetworkClientServer capability SIDs. */
        if ((err = sb_copy_str(out->token.capability_sids[out->token.capability_sid_count++],
                               CSG_WIN_SID_MAX, "S-1-15-3-1")) != CSG_FJ_OK ||
            (err = sb_copy_str(out->token.capability_sids[out->token.capability_sid_count++],
                               CSG_WIN_SID_MAX, "S-1-15-3-3")) != CSG_FJ_OK) {
            return err;
        }
    }

    /* Sandboxie-style filesystem and registry redirection table. */
    n = snprintf(box_root, sizeof(box_root), "C:\\CSG\\Sandbox\\%s", name);
    if (n < 0 || (size_t)n >= sizeof(box_root)) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    n = snprintf(temp_target, sizeof(temp_target), "%s\\Temp", box_root);
    if (n < 0 || (size_t)n >= sizeof(temp_target)) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    n = snprintf(reg_target, sizeof(reg_target), "HKCU\\Software\\CSG\\Sandbox\\%s", name);
    if (n < 0 || (size_t)n >= sizeof(reg_target)) {
        return CSG_FJ_ERR_OVERFLOW;
    }

    if (policy->has_private &&
        (err = win_add_redirect(&out->redirects, CSG_WIN_REDIR_PATH,
                                policy->private_dir[0] != '\0' ? policy->private_dir : "C:\\Users",
                                box_root, false, false)) != CSG_FJ_OK) {
        return err;
    }
    if (policy->private_tmp &&
        (err = win_add_redirect(&out->redirects, CSG_WIN_REDIR_PATH,
                                "C:\\Temp", temp_target, false, false)) != CSG_FJ_OK) {
        return err;
    }
    if ((err = win_add_redirect(&out->redirects, CSG_WIN_REDIR_REGISTRY,
                                "HKCU\\Software", reg_target, false, false)) != CSG_FJ_OK) {
        return err;
    }
    for (i = 0u; i < policy->read_only_count; i++) {
        if ((err = win_add_redirect(&out->redirects, CSG_WIN_REDIR_PATH,
                                    policy->read_only[i], policy->read_only[i], true, false)) != CSG_FJ_OK) {
            return err;
        }
    }
    for (i = 0u; i < policy->blacklist_count; i++) {
        if (path_in_list(policy->blacklist[i], policy->noblacklist, policy->noblacklist_count)) {
            continue;
        }
        if ((err = win_add_redirect(&out->redirects, CSG_WIN_REDIR_PATH,
                                    policy->blacklist[i], "", true, true)) != CSG_FJ_OK) {
            return err;
        }
    }

    return CSG_FJ_OK;
}

/* ---- WASM / virtualized runtime policy evaluator ---- */

csg_sandbox_decision_t csg_sandbox_check_path_n(const csg_sandbox_policy_t *policy,
                                                const char *path,
                                                size_t path_len,
                                                uint32_t access_flags) {
    char canon[CSG_FJ_PATH_MAX];
    bool allowed_root = false;

    if (!policy) {
        return CSG_SB_DENY_INVALID_PATH;
    }
    if ((access_flags & CSG_SB_ACCESS_NET) != 0u) {
        if (policy->net_none) {
            return CSG_SB_DENY_NET_NONE;
        }
        if ((access_flags & (CSG_SB_ACCESS_READ | CSG_SB_ACCESS_WRITE | CSG_SB_ACCESS_EXEC)) == 0u) {
            return CSG_SB_ALLOW;
        }
    }
    if (!path || path_len == 0u || path_len >= CSG_FJ_PATH_MAX) {
        return CSG_SB_DENY_INVALID_PATH;
    }
    if (canonicalize_path_n(path, path_len, canon, sizeof(canon)) != CSG_FJ_OK) {
        return CSG_SB_DENY_INVALID_PATH;
    }

    if (path_in_list(canon, policy->blacklist, policy->blacklist_count) &&
        !path_in_list(canon, policy->noblacklist, policy->noblacklist_count)) {
        return CSG_SB_DENY_BLACKLIST;
    }

    if ((access_flags & CSG_SB_ACCESS_WRITE) != 0u &&
        path_in_list(canon, policy->read_only, policy->read_only_count)) {
        return CSG_SB_DENY_READ_ONLY;
    }

    if (policy->whitelist_count > 0u || policy->has_private) {
        if (path_in_list(canon, policy->whitelist, policy->whitelist_count)) {
            allowed_root = true;
        }
        if (policy->has_private && policy->private_dir[0] == '/' &&
            path_matches_prefix(canon, policy->private_dir)) {
            allowed_root = true;
        }
        if (policy->private_tmp && path_matches_prefix(canon, "/tmp")) {
            allowed_root = true;
        }
        if (policy->private_dev && path_matches_prefix(canon, "/dev")) {
            allowed_root = true;
        }
        if (policy->private_etc && path_matches_prefix(canon, "/etc")) {
            if ((access_flags & CSG_SB_ACCESS_WRITE) != 0u) {
                return CSG_SB_DENY_READ_ONLY;
            }
            allowed_root = true;
        }
        if (path_in_list(canon, policy->tmpfs, policy->tmpfs_count)) {
            allowed_root = true;
        }
        if (!allowed_root) {
            return (policy->whitelist_count > 0u)
                       ? CSG_SB_DENY_NOT_WHITELISTED
                       : CSG_SB_DENY_PRIVATE;
        }
    }

    return CSG_SB_ALLOW;
}

csg_sandbox_decision_t csg_sandbox_check_path(const csg_sandbox_policy_t *policy,
                                              const char *path,
                                              uint32_t access_flags) {
    if (!path) {
        return csg_sandbox_check_path_n(policy, NULL, 0u, access_flags);
    }
    return csg_sandbox_check_path_n(policy, path, strlen(path), access_flags);
}

csg_sandbox_decision_t csg_sandbox_check_rlimits(const csg_sandbox_policy_t *policy,
                                                 const csg_sandbox_usage_t *usage) {
    if (!policy || !usage) {
        return CSG_SB_DENY_RLIMIT;
    }
    if (policy->rlimits.has_as && usage->mem_bytes > policy->rlimits.rlimit_as) {
        return CSG_SB_DENY_RLIMIT;
    }
    if (policy->rlimits.has_cpu && usage->cpu_seconds > policy->rlimits.rlimit_cpu) {
        return CSG_SB_DENY_RLIMIT;
    }
    if (policy->rlimits.has_nofile && usage->open_files > policy->rlimits.rlimit_nofile) {
        return CSG_SB_DENY_RLIMIT;
    }
    if (policy->rlimits.has_nproc && usage->procs > policy->rlimits.rlimit_nproc) {
        return CSG_SB_DENY_RLIMIT;
    }
    if (policy->rlimits.has_fsize && usage->fsize_bytes > policy->rlimits.rlimit_fsize) {
        return CSG_SB_DENY_RLIMIT;
    }
    return CSG_SB_ALLOW;
}

#if defined(__linux__) || defined(__APPLE__)
static void sb_scrub_env(void) {
    static const char *const allowlist[] = {
        "PATH", "HOME", "TERM", "LANG", "LC_ALL", "USER", "TMPDIR"
    };
    const size_t n = sizeof(allowlist) / sizeof(allowlist[0]);
    const char *saved[sizeof(allowlist) / sizeof(allowlist[0])];
    char arena[8192];
    size_t used = 0u;
    size_t i;

    for (i = 0u; i < n; i++) {
        const char *val = getenv(allowlist[i]);
        saved[i] = NULL;
        if (val) {
            size_t len = strlen(val) + 1u;
            if (used + len <= sizeof(arena)) {
                memcpy(arena + used, val, len);
                saved[i] = arena + used;
                used += len;
            }
        }
    }
#if defined(__linux__)
    (void)clearenv();
#elif defined(__APPLE__)
    {
        char ***envp = _NSGetEnviron();
        if (envp && *envp) {
            **envp = NULL;
        }
    }
#endif
    for (i = 0u; i < n; i++) {
        if (saved[i]) {
            (void)setenv(allowlist[i], saved[i], 1);
        }
    }
    /* Prevent git from failing on unreadable host $HOME/.gitconfig inside a jail. */
    (void)setenv("GIT_CONFIG_GLOBAL", "/dev/null", 1);
}

static uint64_t sb_now_ms(void) {
    struct timespec ts;
    if (clock_gettime(CLOCK_MONOTONIC, &ts) != 0) {
        return 0u;
    }
    return (uint64_t)ts.tv_sec * 1000u + (uint64_t)(ts.tv_nsec / 1000000L);
}
#endif

csg_fj_err_t csg_sandbox_spawn(const csg_sandbox_policy_t *policy,
                               const char *jail_name,
                               const char *const *cmd_argv,
                               size_t cmd_argc,
                               uint32_t timeout_ms,
                               char *out_buf,
                               size_t out_cap,
                               int *out_exit_code) {
    uint32_t eff_timeout = (timeout_ms == 0u) ? 5000u : ((timeout_ms > 15000u) ? 15000u : timeout_ms);
    (void)jail_name;

    if (!policy || !cmd_argv || cmd_argc == 0u || cmd_argc >= CSG_FJ_MAX_ARGV ||
        !cmd_argv[0] || cmd_argv[0][0] == '\0' || !out_exit_code) {
        return CSG_FJ_ERR_INVALID_ARG;
    }
    *out_exit_code = -1;
    if (out_buf && out_cap > 0u) {
        out_buf[0] = '\0';
    }

#if defined(__linux__)
    {
        int pfd[2];
        pid_t pid;
        size_t pos = 0u;
        uint64_t deadline = sb_now_ms() + (uint64_t)eff_timeout;
        bool timed_out = false;
        int status = 0;
        int flags;

        if (pipe(pfd) != 0) {
            return CSG_FJ_ERR_IO;
        }
        pid = fork();
        if (pid < 0) {
            (void)close(pfd[0]);
            (void)close(pfd[1]);
            return CSG_FJ_ERR_IO;
        }
        if (pid == 0) {
            char *exec_argv[CSG_FJ_MAX_ARGV + 1u];
            size_t i;
            (void)close(pfd[0]);
            if (dup2(pfd[1], STDOUT_FILENO) < 0 || dup2(pfd[1], STDERR_FILENO) < 0) {
                _exit(126);
            }
            (void)close(pfd[1]);
            if (policy->has_private && policy->private_dir[0] != '\0') {
                (void)chdir(policy->private_dir);
            }
            if (csg_sandbox_linux_apply(policy) != CSG_FJ_OK) {
                _exit(126);
            }
            sb_scrub_env();
            for (i = 0u; i < cmd_argc; i++) {
                exec_argv[i] = (char *)(uintptr_t)cmd_argv[i];
            }
            exec_argv[cmd_argc] = NULL;
            execvp(exec_argv[0], exec_argv);
            _exit(127);
        }
        (void)close(pfd[1]);
        flags = fcntl(pfd[0], F_GETFL, 0);
        if (flags >= 0) {
            (void)fcntl(pfd[0], F_SETFL, flags | O_NONBLOCK);
        }
        for (;;) {
            uint64_t now = sb_now_ms();
            int wait_ms;
            struct pollfd pf;
            int pr;
            if (now >= deadline) {
                timed_out = true;
                (void)kill(pid, SIGKILL);
                break;
            }
            wait_ms = (int)(deadline - now);
            pf.fd = pfd[0];
            pf.events = POLLIN | POLLHUP;
            pf.revents = 0;
            pr = poll(&pf, 1u, wait_ms);
            if (pr < 0) {
                if (errno == EINTR) continue;
                break;
            }
            if (pr == 0) {
                timed_out = true;
                (void)kill(pid, SIGKILL);
                break;
            }
            for (;;) {
                char chunk[512];
                ssize_t nr = read(pfd[0], chunk, sizeof(chunk));
                if (nr > 0) {
                    if (out_buf && out_cap > 1u && pos + 1u < out_cap) {
                        size_t avail = (out_cap - 1u) - pos;
                        size_t take = ((size_t)nr < avail) ? (size_t)nr : avail;
                        memcpy(out_buf + pos, chunk, take);
                        pos += take;
                        out_buf[pos] = '\0';
                    }
                    continue;
                }
                if (nr == 0) {
                    goto linux_done;
                }
                if (errno == EAGAIN || errno == EWOULDBLOCK) {
                    break;
                }
                if (errno == EINTR) {
                    continue;
                }
                goto linux_done;
            }
        }
    linux_done:
        (void)close(pfd[0]);
        while (waitpid(pid, &status, 0) < 0 && errno == EINTR) {
        }
        if (timed_out) {
            return CSG_FJ_ERR_IO;
        }
        *out_exit_code = WIFEXITED(status) ? WEXITSTATUS(status) : (128 + WTERMSIG(status));
        return CSG_FJ_OK;
    }
#elif defined(__APPLE__)
    {
        csg_macos_sandbox_spec_t *mspec = (csg_macos_sandbox_spec_t *)calloc(1u, sizeof(*mspec));
        csg_macos_exec_argv_t *margv = (csg_macos_exec_argv_t *)calloc(1u, sizeof(*margv));
        int pfd[2];
        pid_t pid;
        size_t pos = 0u;
        uint64_t deadline = sb_now_ms() + (uint64_t)eff_timeout;
        bool timed_out = false;
        int status = 0;
        int flags;

        if (!mspec || !margv) {
            free(mspec);
            free(margv);
            return CSG_FJ_ERR_OVERFLOW;
        }
        if (csg_sandbox_build_macos_spec(policy, mspec) != CSG_FJ_OK ||
            csg_sandbox_build_macos_exec_argv(mspec, cmd_argv, cmd_argc, margv) != CSG_FJ_OK) {
            free(mspec);
            free(margv);
            return CSG_FJ_ERR_OVERFLOW;
        }
        if (pipe(pfd) != 0) {
            free(mspec);
            free(margv);
            return CSG_FJ_ERR_IO;
        }
        pid = fork();
        if (pid < 0) {
            (void)close(pfd[0]);
            (void)close(pfd[1]);
            free(mspec);
            free(margv);
            return CSG_FJ_ERR_IO;
        }
        if (pid == 0) {
            char *exec_argv[CSG_FJ_MAX_ARGV + 1u];
            size_t i;
            (void)close(pfd[0]);
            if (dup2(pfd[1], STDOUT_FILENO) < 0 || dup2(pfd[1], STDERR_FILENO) < 0) {
                _exit(126);
            }
            (void)close(pfd[1]);
            sb_scrub_env();
            for (i = 0u; i < margv->argc; i++) {
                exec_argv[i] = (char *)(uintptr_t)margv->argv[i];
            }
            exec_argv[margv->argc] = NULL;
            execvp(exec_argv[0], exec_argv);
            _exit(127);
        }
        free(mspec);
        free(margv);
        (void)close(pfd[1]);
        flags = fcntl(pfd[0], F_GETFL, 0);
        if (flags >= 0) {
            (void)fcntl(pfd[0], F_SETFL, flags | O_NONBLOCK);
        }
        for (;;) {
            uint64_t now = sb_now_ms();
            struct pollfd pf;
            int pr;
            if (now >= deadline) {
                timed_out = true;
                (void)kill(pid, SIGKILL);
                break;
            }
            pf.fd = pfd[0];
            pf.events = POLLIN | POLLHUP;
            pf.revents = 0;
            pr = poll(&pf, 1u, (int)(deadline - now));
            if (pr < 0) {
                if (errno == EINTR) continue;
                break;
            }
            if (pr == 0) {
                timed_out = true;
                (void)kill(pid, SIGKILL);
                break;
            }
            for (;;) {
                char chunk[512];
                ssize_t nr = read(pfd[0], chunk, sizeof(chunk));
                if (nr > 0) {
                    if (out_buf && out_cap > 1u && pos + 1u < out_cap) {
                        size_t avail = (out_cap - 1u) - pos;
                        size_t take = ((size_t)nr < avail) ? (size_t)nr : avail;
                        memcpy(out_buf + pos, chunk, take);
                        pos += take;
                        out_buf[pos] = '\0';
                    }
                    continue;
                }
                if (nr == 0) goto mac_done;
                if (errno == EAGAIN || errno == EWOULDBLOCK) break;
                if (errno == EINTR) continue;
                goto mac_done;
            }
        }
    mac_done:
        (void)close(pfd[0]);
        while (waitpid(pid, &status, 0) < 0 && errno == EINTR) {
        }
        if (timed_out) {
            return CSG_FJ_ERR_IO;
        }
        *out_exit_code = WIFEXITED(status) ? WEXITSTATUS(status) : (128 + WTERMSIG(status));
        return CSG_FJ_OK;
    }
#elif defined(_WIN32)
    {
        csg_windows_sandbox_spec_t *wspec = (csg_windows_sandbox_spec_t *)calloc(1u, sizeof(*wspec));
        HANDLE hRead = NULL, hWrite = NULL, hJob = NULL, hTok = NULL, hNewTok = NULL;
        SECURITY_ATTRIBUTES sa;
        STARTUPINFOW si;
        PROCESS_INFORMATION pi;
        JOBOBJECT_EXTENDED_LIMIT_INFORMATION jeli;
        JOBOBJECT_BASIC_UI_RESTRICTIONS jbur;
        char cmdline_a[4096];
        wchar_t cmdline_w[4096];
        size_t clen = 0u, i;
        DWORD ec = 0u, wr;
        csg_fj_err_t err = CSG_FJ_ERR_IO;

        if (!wspec) return CSG_FJ_ERR_OVERFLOW;
        if (csg_sandbox_build_windows_spec(policy, jail_name ? jail_name : "sandbox", wspec) != CSG_FJ_OK) {
            free(wspec);
            return CSG_FJ_ERR_VALIDATION;
        }
        cmdline_a[0] = '\0';
        for (i = 0u; i < cmd_argc; i++) {
            int n = snprintf(cmdline_a + clen, sizeof(cmdline_a) - clen, "%s\"%s\"", i > 0u ? " " : "", cmd_argv[i]);
            if (n < 0 || (size_t)n >= sizeof(cmdline_a) - clen) {
                free(wspec);
                return CSG_FJ_ERR_OVERFLOW;
            }
            clen += (size_t)n;
        }
        if (MultiByteToWideChar(CP_UTF8, 0, cmdline_a, -1, cmdline_w, 4096) <= 0) {
            free(wspec);
            return CSG_FJ_ERR_VALIDATION;
        }
        memset(&sa, 0, sizeof(sa));
        sa.nLength = sizeof(sa);
        sa.bInheritHandle = TRUE;
        if (!CreatePipe(&hRead, &hWrite, &sa, 0)) {
            free(wspec);
            return CSG_FJ_ERR_IO;
        }
        (void)SetHandleInformation(hRead, HANDLE_FLAG_INHERIT, 0);
        hJob = CreateJobObjectW(NULL, NULL);
        if (hJob) {
            memset(&jeli, 0, sizeof(jeli));
            jeli.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
            if (wspec->job.active_process_limit > 0u) {
                jeli.BasicLimitInformation.LimitFlags |= JOB_OBJECT_LIMIT_ACTIVE_PROCESS;
                jeli.BasicLimitInformation.ActiveProcessLimit = wspec->job.active_process_limit;
            }
            (void)SetInformationJobObject(hJob, JobObjectExtendedLimitInformation, &jeli, sizeof(jeli));
            memset(&jbur, 0, sizeof(jbur));
            jbur.UIRestrictionsClass = wspec->job.ui_restriction_flags;
            (void)SetInformationJobObject(hJob, JobObjectBasicUIRestrictions, &jbur, sizeof(jbur));
        }
        if (OpenProcessToken(GetCurrentProcess(), TOKEN_DUPLICATE | TOKEN_ASSIGN_PRIMARY | TOKEN_QUERY, &hTok)) {
            (void)CreateRestrictedToken(hTok, DISABLE_MAX_PRIVILEGE, 0, NULL, 0, NULL, 0, NULL, &hNewTok);
            CloseHandle(hTok);
        }
        memset(&si, 0, sizeof(si));
        si.cb = sizeof(si);
        si.dwFlags = STARTF_USESTDHANDLES;
        si.hStdOutput = hWrite;
        si.hStdError = hWrite;
        memset(&pi, 0, sizeof(pi));
        if ((hNewTok ? CreateProcessAsUserW(hNewTok, NULL, cmdline_w, NULL, NULL, TRUE, CREATE_SUSPENDED | CREATE_NO_WINDOW, NULL, NULL, &si, &pi)
                     : CreateProcessW(NULL, cmdline_w, NULL, NULL, TRUE, CREATE_SUSPENDED | CREATE_NO_WINDOW, NULL, NULL, &si, &pi))) {
            size_t pos = 0u;
            CloseHandle(hWrite);
            hWrite = NULL;
            if (hJob) (void)AssignProcessToJobObject(hJob, pi.hProcess);
            (void)ResumeThread(pi.hThread);
            wr = WaitForSingleObject(pi.hProcess, eff_timeout);
            if (wr == WAIT_TIMEOUT) {
                (void)TerminateProcess(pi.hProcess, 137u);
            } else {
                while (out_buf && out_cap > 1u && pos + 1u < out_cap) {
                    DWORD avail = 0u, got = 0u;
                    if (!PeekNamedPipe(hRead, NULL, 0, NULL, &avail, NULL) || avail == 0u) break;
                    if (!ReadFile(hRead, out_buf + pos, (DWORD)((out_cap - 1u) - pos), &got, NULL) || got == 0u) break;
                    pos += (size_t)got;
                    out_buf[pos] = '\0';
                }
                if (GetExitCodeProcess(pi.hProcess, &ec)) {
                    *out_exit_code = (int)ec;
                    err = CSG_FJ_OK;
                }
            }
            CloseHandle(pi.hThread);
            CloseHandle(pi.hProcess);
        }
        if (hNewTok) CloseHandle(hNewTok);
        if (hJob) CloseHandle(hJob);
        if (hWrite) CloseHandle(hWrite);
        CloseHandle(hRead);
        free(wspec);
        return err;
    }
#else
    (void)eff_timeout;
    return CSG_FJ_ERR_IO;
#endif
}
