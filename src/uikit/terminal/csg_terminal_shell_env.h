#ifndef CSG_TERMINAL_SHELL_ENV_H
#define CSG_TERMINAL_SHELL_ENV_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

/*
 * Native C11 parity port of:
 *   - parity/reverse/asar/dist/loginShellPolicy.js (terminal-0019)
 *   - parity/reverse/asar/dist/loginShellEnv.js    (terminal-0018)
 *   - parity/reverse/asar/dist/wsl.js              (terminal-0020)
 *
 * Zero heap allocations, zero idle timers, bounded buffers only.
 */

#define CSG_SHELL_ENV_DELIMITER      "_AGY_SHELL_ENV_DELIMITER_"
#define CSG_SHELL_ENV_WAIT_SEC       10u
#define CSG_SHELL_ENV_MAX_OUTPUT     (1024u * 1024u)
#define CSG_SHELL_ENV_LOAD_BUDGET_MS 60000u
#define CSG_SHELL_ENV_KILL_GRACE_MS  1000u

#define CSG_SHELL_ENV_MAX_ENTRIES    64u
#define CSG_SHELL_ENV_KEY_MAX        64u
#define CSG_SHELL_ENV_VAL_MAX        256u
#define CSG_WSL_MAX_DISTROS          16u
#define CSG_WSL_NAME_MAX             64u

typedef struct {
	const char *key;
	const char *value;
} csg_env_kv_const_t;

typedef struct {
	char key[CSG_SHELL_ENV_KEY_MAX];
	char val[CSG_SHELL_ENV_VAL_MAX];
} csg_shell_env_entry_t;

typedef struct {
	csg_shell_env_entry_t entries[CSG_SHELL_ENV_MAX_ENTRIES];
	size_t                count;
	bool                  valid;
} csg_shell_env_result_t;

typedef struct {
	char name[CSG_WSL_NAME_MAX];
	bool is_default;
	bool supported;
} csg_wsl_distro_t;

typedef struct {
	csg_wsl_distro_t distros[CSG_WSL_MAX_DISTROS];
	size_t           count;
} csg_wsl_list_t;

/* loginShellPolicy.js accessors (terminal-0019) */
const csg_env_kv_const_t *csg_login_shell_injected_env(size_t *out_count);
const char *const        *csg_login_shell_dropped_vars(size_t *out_count);
const char *const        *csg_login_shells_reading_stdin(size_t *out_count);
bool                      csg_login_shell_is_skipped_var(const char *name);
bool                      csg_login_shell_reads_stdin(const char *shell_name);

/* loginShellEnv.js parser (terminal-0018) */
size_t csg_shell_strip_ansi(const char *src, size_t src_len, char *dst, size_t dst_cap);
bool   csg_parse_shell_env_output(const char *stdout_buf, size_t stdout_len,
                                  csg_shell_env_result_t *out);

/* wsl.js parsers & path/env helpers (terminal-0020) */
bool   csg_wsl_is_supported_distro(const char *name);
size_t csg_wsl_parse_list_output(const char *raw, size_t raw_len, csg_wsl_list_t *out);
bool   csg_wsl_windows_to_distro_path(const char *win_path, char *out, size_t out_cap);
bool   csg_wsl_distro_to_windows_path(const char *distro, const char *linux_path,
                                      char *out, size_t out_cap);
bool   csg_wsl_is_skipped_env_var(const char *name);
size_t csg_wsl_build_env_exports(const csg_shell_env_entry_t *entries, size_t count,
                                 char *out, size_t out_cap);

#ifdef __cplusplus
}
#endif

#endif /* CSG_TERMINAL_SHELL_ENV_H */
