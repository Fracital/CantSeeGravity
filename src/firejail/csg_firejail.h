#ifndef CSG_FIREJAIL_H
#define CSG_FIREJAIL_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_FJ_NAME_MAX 128u
#define CSG_FJ_PATH_MAX 512u
#define CSG_FJ_ARG_MAX 256u
#define CSG_FJ_EXTRA_MAX 32u
#define CSG_FJ_PROXY_MAX 16u
#define CSG_FJ_PROXY_LINE_MAX 256u
#define CSG_FJ_HOST_MAX 128u
#define CSG_FJ_USER_MAX 64u
#define CSG_FJ_FIELD_MAX 128u
#define CSG_FJ_CMD_MAX 512u
#define CSG_FJ_MAX_ARGV 96u
#define CSG_FJ_MAX_DISCOVER_PATHS 6u

typedef enum {
    CSG_FJ_OK = 0,
    CSG_FJ_ERR_INVALID_ARG = -1,
    CSG_FJ_ERR_VALIDATION = -2,
    CSG_FJ_ERR_PARSE = -3,
    CSG_FJ_ERR_OVERFLOW = -4,
    CSG_FJ_ERR_DUPLICATE = -5,
    CSG_FJ_ERR_IO = -6
} csg_fj_err_t;

typedef enum {
    CSG_FJ_TARGET_HOST = 0,
    CSG_FJ_TARGET_REMOTE = 1
} csg_fj_target_mode_t;

typedef struct {
    char name[CSG_FJ_NAME_MAX];
    char private_dir[CSG_FJ_PATH_MAX];
    char profile[CSG_FJ_PATH_MAX];

    /* FirejailManager core defaults (default true when omitted in jails.json). */
    bool private_tmp;
    bool noprofile;
    bool tab;
    bool nonewprivs;
    bool noroot;

    /* Security and isolation flags. */
    bool net_none;
    bool caps_drop_all;
    bool seccomp;
    bool apparmor;

    /* Devices / IPC flags from e9x.firejail-manager schema. */
    bool nodbus;
    bool no3d;
    bool nosound;
    bool novideo;
    bool nodvd;
    bool notv;
    bool nou2f;
    bool noinput;
    bool private_dev;

    /* Filesystem flags from e9x.firejail-manager schema. */
    bool private_cache;
    bool disable_mnt;
    bool writable_var;
    bool writable_var_log;
    bool writable_run_user;
    bool keep_dev_shm;
    bool machine_id;

    /* Value flags from e9x.firejail-manager schema. */
    char net[CSG_FJ_FIELD_MAX];
    char netns[CSG_FJ_FIELD_MAX];
    char dns[CSG_FJ_FIELD_MAX];
    char ip[CSG_FJ_FIELD_MAX];
    char hostname[CSG_FJ_FIELD_MAX];
    char timeout[CSG_FJ_FIELD_MAX];
    char nice[CSG_FJ_FIELD_MAX];

    /* Escape hatch for extra firejail flags. */
    char extra_flags[CSG_FJ_EXTRA_MAX][CSG_FJ_ARG_MAX];
    size_t extra_flag_count;

    /* Proxychains4 configuration (compatible with firejail-spawnegg). */
    bool proxychains_enabled;
    char proxies[CSG_FJ_PROXY_MAX][CSG_FJ_PROXY_LINE_MAX];
    size_t proxy_count;

    /* Execution target: host vs remote SSH. */
    csg_fj_target_mode_t target_mode;
    char remote_host[CSG_FJ_HOST_MAX];
    char remote_user[CSG_FJ_USER_MAX];
    uint16_t remote_port;
} csg_firejail_config_t;

typedef struct {
    char storage[CSG_FJ_MAX_ARGV][CSG_FJ_ARG_MAX];
    const char *argv[CSG_FJ_MAX_ARGV + 1u];
    size_t argc;
} csg_firejail_argv_t;

typedef struct {
    uint32_t pid;
    char user[CSG_FJ_USER_MAX];
    char name[CSG_FJ_NAME_MAX];
    char command[CSG_FJ_CMD_MAX];
} csg_firejail_entry_t;

/* Initializes a config with FirejailManager defaults (privateTmp, noprofile,
 * tab, nonewprivs, noroot = true; target_mode = CSG_FJ_TARGET_HOST). */
void csg_firejail_config_init(csg_firejail_config_t *cfg);

/* Returns a human-readable string for an error code. */
const char *csg_firejail_strerror(csg_fj_err_t err);

/* Strict validation helpers preventing shell, path traversal, and flag injection. */
bool csg_firejail_validate_name(const char *name);
bool csg_firejail_validate_path(const char *path);
bool csg_firejail_validate_ssh_host(const char *host);
bool csg_firejail_validate_ssh_user(const char *user);
bool csg_firejail_validate_port(uint16_t port);
bool csg_firejail_validate_proxy_line(const char *line);
bool csg_firejail_validate_extra_flag(const char *flag);
csg_fj_err_t csg_firejail_validate_config(const csg_firejail_config_t *cfg);

/* Path discovery for e9x.firejail-manager jails.json:
 * 1. $CSG_JAILS_JSON override
 * 2. Code - Insiders globalStorage
 * 3. Code globalStorage
 * 4. Darkmatter globalStorage
 * 5. Antigravity globalStorage
 * 6. ~/.config/jailmanager/jails.json */
csg_fj_err_t csg_firejail_expand_tilde(const char *path, char *out, size_t out_cap);
size_t csg_firejail_discover_paths(char out[][CSG_FJ_PATH_MAX], size_t max_out);
bool csg_firejail_find_existing_config(char *out, size_t out_cap);

/* Strict RFC 8259 JSON parser and 2-space indented serializer for jails.json. */
csg_fj_err_t csg_firejail_parse_jails_json(const char *json,
                                           csg_firejail_config_t *out,
                                           size_t max_out,
                                           size_t *out_count);
csg_fj_err_t csg_firejail_serialize_jails_json(const csg_firejail_config_t *configs,
                                               size_t count,
                                               char *out,
                                               size_t out_cap,
                                               size_t *out_len);

/* File load/save helpers using standard C11 I/O. */
csg_fj_err_t csg_firejail_load_file(const char *path,
                                    csg_firejail_config_t *out,
                                    size_t max_out,
                                    size_t *out_count);
csg_fj_err_t csg_firejail_save_file(const char *path,
                                    const csg_firejail_config_t *configs,
                                    size_t count);

/* Renders a proxychains.conf body from cfg->proxies. */
csg_fj_err_t csg_firejail_render_proxychains_conf(const csg_firejail_config_t *cfg,
                                                  char *out,
                                                  size_t out_cap,
                                                  size_t *out_len);

/* Argv builders. When proxychains_enabled && proxy_count > 0 && proxychains_conf
 * is non-empty, fresh-start builders emit --whitelist=<conf> and prefix the
 * inner command with proxychains4 -f <conf> (firejail strips host LD_PRELOAD).
 * Join builders omit --whitelist=<conf> because firejail rejects spec args
 * after --join. */
csg_fj_err_t csg_firejail_build_host_argv(const csg_firejail_config_t *cfg,
                                          const char *proxychains_conf,
                                          const char *const *cmd_argv,
                                          size_t cmd_argc,
                                          csg_firejail_argv_t *out);
csg_fj_err_t csg_firejail_build_remote_argv(const csg_firejail_config_t *cfg,
                                            const char *proxychains_conf,
                                            const char *const *cmd_argv,
                                            size_t cmd_argc,
                                            csg_firejail_argv_t *out);
csg_fj_err_t csg_firejail_build_argv(const csg_firejail_config_t *cfg,
                                     const char *proxychains_conf,
                                     const char *const *cmd_argv,
                                     size_t cmd_argc,
                                     csg_firejail_argv_t *out);
csg_fj_err_t csg_firejail_build_join_argv(const csg_firejail_config_t *cfg,
                                          const char *proxychains_conf,
                                          const char *const *cmd_argv,
                                          size_t cmd_argc,
                                          csg_firejail_argv_t *out);
csg_fj_err_t csg_firejail_build_shutdown_argv(const csg_firejail_config_t *cfg,
                                              csg_firejail_argv_t *out);
csg_fj_err_t csg_firejail_build_list_argv(const csg_firejail_config_t *cfg,
                                          csg_firejail_argv_t *out);

/* Formats an argv vector into a safely single-quoted POSIX shell command. */
csg_fj_err_t csg_firejail_format_shell_cmd(const csg_firejail_argv_t *argv,
                                           char *out,
                                           size_t out_cap);

/* Parses `firejail --list` output (PID:USER:NAME:COMMAND lines). */
csg_fj_err_t csg_firejail_parse_list(const char *output,
                                     csg_firejail_entry_t *out,
                                     size_t max_out,
                                     size_t *out_count);
bool csg_firejail_is_running(const csg_firejail_entry_t *entries,
                             size_t count,
                             const char *jail_name);

#ifdef __cplusplus
}
#endif

#endif
