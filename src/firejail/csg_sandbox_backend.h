#ifndef CSG_SANDBOX_BACKEND_H
#define CSG_SANDBOX_BACKEND_H

#include "firejail/csg_firejail.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/* Platform backend selector. */
typedef enum {
    CSG_SANDBOX_LINUX = 0,
    CSG_SANDBOX_MACOS = 1,
    CSG_SANDBOX_WINDOWS = 2,
    CSG_SANDBOX_WASM = 3
} csg_sandbox_platform_t;

/* Access flags for runtime path/network checks. */
#define CSG_SB_ACCESS_READ  (1u << 0)
#define CSG_SB_ACCESS_WRITE (1u << 1)
#define CSG_SB_ACCESS_EXEC  (1u << 2)
#define CSG_SB_ACCESS_NET   (1u << 3)

typedef enum {
    CSG_SB_ALLOW = 0,
    CSG_SB_DENY_INVALID_PATH = -1,
    CSG_SB_DENY_BLACKLIST = -2,
    CSG_SB_DENY_NOT_WHITELISTED = -3,
    CSG_SB_DENY_READ_ONLY = -4,
    CSG_SB_DENY_PRIVATE = -5,
    CSG_SB_DENY_NET_NONE = -6,
    CSG_SB_DENY_RLIMIT = -7
} csg_sandbox_decision_t;

typedef struct {
    bool has_as;
    uint64_t rlimit_as;
    bool has_cpu;
    uint64_t rlimit_cpu;
    bool has_nofile;
    uint64_t rlimit_nofile;
    bool has_nproc;
    uint64_t rlimit_nproc;
    bool has_fsize;
    uint64_t rlimit_fsize;
} csg_rlimit_spec_t;

typedef struct {
    uint64_t mem_bytes;
    uint64_t cpu_seconds;
    uint64_t open_files;
    uint64_t procs;
    uint64_t fsize_bytes;
} csg_sandbox_usage_t;

typedef struct {
    bool has_private;
    char private_dir[CSG_FJ_PATH_MAX];
    bool private_tmp;
    bool private_dev;
    bool private_etc;
    bool nonewprivs;
    bool nogroups;
    bool noroot;
    bool net_none;
    bool seccomp;
    bool caps_drop_all;
    bool disable_mnt;

    char caps_drop[CSG_FJ_PROFILE_CAPS_MAX][CSG_FJ_CAP_NAME_MAX];
    size_t caps_drop_count;

    char seccomp_drop[CSG_FJ_PROFILE_SYSCALL_MAX][CSG_FJ_SYSCALL_NAME_MAX];
    size_t seccomp_drop_count;

    char blacklist[CSG_FJ_PROFILE_LIST_MAX][CSG_FJ_PATH_MAX];
    size_t blacklist_count;

    char noblacklist[CSG_FJ_PROFILE_LIST_MAX][CSG_FJ_PATH_MAX];
    size_t noblacklist_count;

    char whitelist[CSG_FJ_PROFILE_LIST_MAX][CSG_FJ_PATH_MAX];
    size_t whitelist_count;

    char read_only[CSG_FJ_PROFILE_LIST_MAX][CSG_FJ_PATH_MAX];
    size_t read_only_count;

    char tmpfs[CSG_FJ_PROFILE_LIST_MAX][CSG_FJ_PATH_MAX];
    size_t tmpfs_count;

    csg_rlimit_spec_t rlimits;
} csg_sandbox_policy_t;

/* ---- Linux backend structures & constants ---- */

#define CSG_LINUX_CLONE_NEWNS   0x00020000u
#define CSG_LINUX_CLONE_NEWUTS  0x04000000u
#define CSG_LINUX_CLONE_NEWIPC  0x08000000u
#define CSG_LINUX_CLONE_NEWUSER 0x10000000u
#define CSG_LINUX_CLONE_NEWPID  0x20000000u
#define CSG_LINUX_CLONE_NEWNET  0x40000000u

#define CSG_LINUX_MS_RDONLY   (1ul << 0)
#define CSG_LINUX_MS_NOSUID   (1ul << 1)
#define CSG_LINUX_MS_NODEV    (1ul << 2)
#define CSG_LINUX_MS_NOEXEC   (1ul << 3)
#define CSG_LINUX_MS_REMOUNT  (1ul << 5)
#define CSG_LINUX_MS_BIND     (1ul << 12)
#define CSG_LINUX_MS_REC      (1ul << 14)
#define CSG_LINUX_MS_PRIVATE  (1ul << 18)

#define CSG_LANDLOCK_FS_EXECUTE     (1ull << 0)
#define CSG_LANDLOCK_FS_WRITE_FILE  (1ull << 1)
#define CSG_LANDLOCK_FS_READ_FILE   (1ull << 2)
#define CSG_LANDLOCK_FS_READ_DIR    (1ull << 3)
#define CSG_LANDLOCK_FS_REMOVE_DIR  (1ull << 4)
#define CSG_LANDLOCK_FS_REMOVE_FILE (1ull << 5)
#define CSG_LANDLOCK_FS_MAKE_CHAR   (1ull << 6)
#define CSG_LANDLOCK_FS_MAKE_DIR    (1ull << 7)
#define CSG_LANDLOCK_FS_MAKE_REG    (1ull << 8)
#define CSG_LANDLOCK_FS_MAKE_SOCK   (1ull << 9)
#define CSG_LANDLOCK_FS_MAKE_FIFO   (1ull << 10)
#define CSG_LANDLOCK_FS_MAKE_BLOCK  (1ull << 11)
#define CSG_LANDLOCK_FS_MAKE_SYM    (1ull << 12)
#define CSG_LANDLOCK_FS_REFER       (1ull << 13)
#define CSG_LANDLOCK_FS_TRUNCATE    (1ull << 14)

#define CSG_AUDIT_ARCH_X86_64  0xc000003eu
#define CSG_AUDIT_ARCH_AARCH64 0xc00000b7u

#define CSG_SECCOMP_RET_KILL_PROCESS 0x80000000u
#define CSG_SECCOMP_RET_ERRNO        0x00050000u
#define CSG_SECCOMP_RET_ALLOW        0x7fff0000u

#define CSG_LINUX_MAX_MOUNTS 128u
#define CSG_LINUX_MAX_LANDLOCK_RULES 128u
#define CSG_LINUX_MAX_BPF_INSNS 128u

/* Binary-compatible with Linux `struct sock_filter`. */
typedef struct {
    uint16_t code;
    uint8_t jt;
    uint8_t jf;
    uint32_t k;
} csg_bpf_insn_t;

typedef struct {
    char source[CSG_FJ_PATH_MAX];
    char target[CSG_FJ_PATH_MAX];
    char fstype[32];
    char data[128];
    unsigned long flags;
    bool is_pivot_root;
    bool is_tmpfs;
    bool is_bind;
    bool is_readonly;
} csg_linux_mount_op_t;

typedef struct {
    char path[CSG_FJ_PATH_MAX];
    uint64_t allowed_access;
} csg_landlock_rule_t;

typedef struct {
    uint32_t unshare_flags;
    bool no_new_privs;
    bool drop_groups;
    uint64_t cap_drop_mask;
    csg_rlimit_spec_t rlimits;

    csg_linux_mount_op_t mounts[CSG_LINUX_MAX_MOUNTS];
    size_t mount_count;

    int landlock_abi_version;
    uint64_t landlock_handled_access_fs;
    csg_landlock_rule_t landlock_rules[CSG_LINUX_MAX_LANDLOCK_RULES];
    size_t landlock_rule_count;

    uint32_t seccomp_arch;
    csg_bpf_insn_t bpf_insns[CSG_LINUX_MAX_BPF_INSNS];
    size_t bpf_count;
} csg_linux_sandbox_spec_t;

/* ---- macOS backend structures ---- */

#define CSG_MACOS_SBPL_MAX 16384u

typedef struct {
    char sbpl[CSG_MACOS_SBPL_MAX];
    size_t sbpl_len;
    bool allow_network;
    bool has_private_root;
    char private_root[CSG_FJ_PATH_MAX];
} csg_macos_sandbox_spec_t;

typedef struct {
    char storage[CSG_FJ_MAX_ARGV][CSG_FJ_ARG_MAX];
    const char *argv[CSG_FJ_MAX_ARGV + 1u];
    size_t argc;
} csg_macos_exec_argv_t;

/* ---- Windows backend structures & constants ---- */

#define CSG_WIN_JOB_LIMIT_WORKINGSET                  0x00000001u
#define CSG_WIN_JOB_LIMIT_PROCESS_TIME                0x00000002u
#define CSG_WIN_JOB_LIMIT_JOB_TIME                    0x00000004u
#define CSG_WIN_JOB_LIMIT_ACTIVE_PROCESS              0x00000008u
#define CSG_WIN_JOB_LIMIT_PROCESS_MEMORY              0x00000100u
#define CSG_WIN_JOB_LIMIT_JOB_MEMORY                  0x00000200u
#define CSG_WIN_JOB_LIMIT_DIE_ON_UNHANDLED_EXCEPTION  0x00000400u
#define CSG_WIN_JOB_LIMIT_KILL_ON_JOB_CLOSE           0x00002000u

#define CSG_WIN_UILIMIT_HANDLES          0x00000001u
#define CSG_WIN_UILIMIT_READCLIPBOARD    0x00000002u
#define CSG_WIN_UILIMIT_WRITECLIPBOARD   0x00000004u
#define CSG_WIN_UILIMIT_SYSTEMPARAMETERS 0x00000008u
#define CSG_WIN_UILIMIT_DISPLAYSETTINGS  0x00000010u
#define CSG_WIN_UILIMIT_GLOBALATOMS      0x00000020u
#define CSG_WIN_UILIMIT_DESKTOP          0x00000040u
#define CSG_WIN_UILIMIT_EXITWINDOWS      0x00000080u

#define CSG_WIN_MAX_CAP_SIDS 8u
#define CSG_WIN_SID_MAX 64u
#define CSG_WIN_MAX_REDIRECTS 64u

typedef struct {
    uint32_t basic_limit_flags;
    uint32_t ui_restriction_flags;
    uint64_t process_memory_limit;
    uint64_t job_memory_limit;
    uint64_t per_process_user_time_100ns;
    uint32_t active_process_limit;
} csg_windows_job_spec_t;

typedef struct {
    bool use_app_container;
    bool restricted_token;
    bool drop_admin_sid;
    bool low_integrity_level;
    char integrity_sid[CSG_WIN_SID_MAX];
    char capability_sids[CSG_WIN_MAX_CAP_SIDS][CSG_WIN_SID_MAX];
    size_t capability_sid_count;
} csg_windows_token_spec_t;

typedef enum {
    CSG_WIN_REDIR_PATH = 0,
    CSG_WIN_REDIR_REGISTRY = 1
} csg_windows_redirect_kind_t;

typedef struct {
    csg_windows_redirect_kind_t kind;
    char source[CSG_FJ_PATH_MAX];
    char target[CSG_FJ_PATH_MAX];
    bool read_only;
    bool denied;
} csg_windows_redirect_entry_t;

typedef struct {
    csg_windows_redirect_entry_t entries[CSG_WIN_MAX_REDIRECTS];
    size_t count;
} csg_windows_redirect_table_t;

typedef struct {
    csg_windows_job_spec_t job;
    csg_windows_token_spec_t token;
    csg_windows_redirect_table_t redirects;
} csg_windows_sandbox_spec_t;

/* ---- Public API ---- */

csg_sandbox_platform_t csg_sandbox_detect_platform(void);
const char *csg_sandbox_platform_name(csg_sandbox_platform_t platform);
const char *csg_sandbox_decision_str(csg_sandbox_decision_t decision);

void csg_sandbox_policy_init(csg_sandbox_policy_t *policy);

/* Builds a unified policy from an optional config and optional parsed profile. */
csg_fj_err_t csg_sandbox_policy_from_config(const csg_firejail_config_t *cfg,
                                            const csg_firejail_profile_t *prof,
                                            csg_sandbox_policy_t *out);

/* Linux backend builders and kernel probes. */
uint32_t csg_sandbox_linux_unshare_flags(const csg_sandbox_policy_t *policy);
uint64_t csg_sandbox_linux_cap_mask(const csg_sandbox_policy_t *policy);
int csg_sandbox_linux_landlock_abi(void);
csg_fj_err_t csg_sandbox_build_seccomp_bpf(const csg_sandbox_policy_t *policy,
                                           uint32_t arch,
                                           csg_bpf_insn_t *out,
                                           size_t max_insns,
                                           size_t *out_count);
csg_fj_err_t csg_sandbox_build_linux_spec(const csg_sandbox_policy_t *policy,
                                          uint32_t arch,
                                          csg_linux_sandbox_spec_t *out);
/* Applies rlimits, PR_SET_NO_NEW_PRIVS, capability bounding drops, and
 * seccomp-bpf to the current process on Linux. Returns CSG_FJ_ERR_IO on
 * unsupported platforms or syscall failure. */
csg_fj_err_t csg_sandbox_linux_apply(const csg_sandbox_policy_t *policy);

/* macOS Seatbelt SBPL generator and sandbox-exec launch spec builder. */
csg_fj_err_t csg_sandbox_build_macos_sbpl(const csg_sandbox_policy_t *policy,
                                          char *out,
                                          size_t out_cap,
                                          size_t *out_len);
csg_fj_err_t csg_sandbox_build_macos_spec(const csg_sandbox_policy_t *policy,
                                          csg_macos_sandbox_spec_t *out);
csg_fj_err_t csg_sandbox_build_macos_exec_argv(const csg_macos_sandbox_spec_t *spec,
                                               const char *const *cmd_argv,
                                               size_t cmd_argc,
                                               csg_macos_exec_argv_t *out);

/* Windows Job Object, AppContainer/Restricted Token, and redirection builder. */
csg_fj_err_t csg_sandbox_build_windows_spec(const csg_sandbox_policy_t *policy,
                                            const char *jail_name,
                                            csg_windows_sandbox_spec_t *out);

/* Cross-platform / WASM virtualized policy evaluator. */
csg_fj_err_t csg_sandbox_canonicalize_path(const char *raw_path,
                                           char *out,
                                           size_t out_cap);
csg_sandbox_decision_t csg_sandbox_check_path(const csg_sandbox_policy_t *policy,
                                              const char *path,
                                              uint32_t access_flags);
csg_sandbox_decision_t csg_sandbox_check_path_n(const csg_sandbox_policy_t *policy,
                                                const char *path,
                                                size_t path_len,
                                                uint32_t access_flags);
csg_sandbox_decision_t csg_sandbox_check_rlimits(const csg_sandbox_policy_t *policy,
                                                 const csg_sandbox_usage_t *usage);

#ifdef __cplusplus
}
#endif

#endif
