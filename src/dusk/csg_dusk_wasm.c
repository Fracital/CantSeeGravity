/*
 * csg_dusk_wasm.c - WebAssembly reactor entry point for Dusk C11 runtime.
 * Exposes csg_dusk_vfs, csg_bash + csg_coreutils + csg_git_vfs, and
 * Firejail policy enforcement (csg_sandbox_check_path) for Web/WASM mode.
 */
#include "dusk/csg_bash.h"
#include "dusk/csg_coreutils.h"
#include "dusk/csg_dusk_vfs.h"
#include "firejail/csg_firejail.h"
#include "firejail/csg_sandbox_backend.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifdef CSG_WASM
#define CSG_DUSK_EXPORT __attribute__((visibility("default")))
#else
#define CSG_DUSK_EXPORT
#endif

#define CSG_DUSK_WASM_VERSION 1u
#define CSG_DUSK_IN_CAP       (512u * 1024u)
#define CSG_DUSK_OUT_CAP      (2048u * 1024u)
#define CSG_DUSK_ERR_CAP      (256u * 1024u)
#define CSG_DUSK_MAX_ALLOC    (64u * 1024u * 1024u)
#define CSG_DUSK_DEFAULT_HOME "/home/user"
#define CSG_DUSK_DEFAULT_TMP  "/tmp"

_Alignas(8) static uint8_t g_in_buf[CSG_DUSK_IN_CAP];
_Alignas(8) static uint8_t g_out_buf[CSG_DUSK_OUT_CAP];
_Alignas(8) static uint8_t g_err_buf[CSG_DUSK_ERR_CAP];

static uint32_t g_out_len = 0u;
static uint32_t g_err_len = 0u;
static int32_t g_last_exit = 0;

static csg_dusk_vfs_t g_vfs;
static csg_coreutils_ctx g_cu_ctx;
static csg_bash_t *g_bash = NULL;
static csg_sandbox_policy_t g_policy;
static bool g_initialized = false;

static const char *const k_default_blacklist[] = {
	"/etc/shadow",
	"/etc/gshadow",
	"/etc/sudoers",
	"/etc/sudoers.d",
	"/root",
	"/proc/kcore",
	"/proc/self/mem",
	"/proc/sysrq-trigger",
	"/dev/mem",
	"/dev/kmem",
	"/sys/kernel/debug"
};

static const char *const k_default_read_only[] = {
	"/etc/passwd",
	"/etc/group",
	"/etc/hosts",
	"/etc/resolv.conf"
};

static void copy_policy_path(char dst[CSG_FJ_PATH_MAX], const char *src) {
	size_t n = strlen(src);
	if (n >= CSG_FJ_PATH_MAX) n = CSG_FJ_PATH_MAX - 1u;
	memcpy(dst, src, n);
	dst[n] = '\0';
}

static void init_default_policy(csg_sandbox_policy_t *policy) {
	size_t i = 0u;
	csg_sandbox_policy_init(policy);
	policy->nonewprivs = true;
	policy->nogroups = true;
	policy->noroot = true;
	policy->net_none = true;
	policy->seccomp = true;
	policy->caps_drop_all = true;
	policy->private_tmp = true;
	policy->disable_mnt = true;

	for (i = 0u; i < sizeof(k_default_blacklist) / sizeof(k_default_blacklist[0]); i++) {
		if (policy->blacklist_count < CSG_FJ_PROFILE_LIST_MAX) {
			copy_policy_path(policy->blacklist[policy->blacklist_count++],
			                 k_default_blacklist[i]);
		}
	}
	for (i = 0u; i < sizeof(k_default_read_only) / sizeof(k_default_read_only[0]); i++) {
		if (policy->read_only_count < CSG_FJ_PROFILE_LIST_MAX) {
			copy_policy_path(policy->read_only[policy->read_only_count++],
			                 k_default_read_only[i]);
		}
	}
}

static int dusk_wasm_vfs_policy(void *ctx,
                                const char *canon_path,
                                uint32_t access_flags) {
	const csg_sandbox_policy_t *policy = (const csg_sandbox_policy_t *)ctx;
	uint32_t sb_flags = 0u;
	csg_sandbox_decision_t dec;

	if (!policy) return CSG_VFS_ERR_EACCES;
	if ((access_flags & CSG_VFS_ACCESS_READ) != 0u) sb_flags |= CSG_SB_ACCESS_READ;
	if ((access_flags & (CSG_VFS_ACCESS_WRITE | CSG_VFS_ACCESS_CREATE | CSG_VFS_ACCESS_DELETE)) != 0u) {
		sb_flags |= CSG_SB_ACCESS_WRITE;
	}
	if ((access_flags & CSG_VFS_ACCESS_EXEC) != 0u) sb_flags |= CSG_SB_ACCESS_EXEC;

	dec = csg_sandbox_check_path(policy, canon_path, sb_flags);
	if (dec == CSG_SB_ALLOW) return CSG_VFS_OK;
	if (dec == CSG_SB_DENY_READ_ONLY) return CSG_VFS_ERR_EROFS;
	return CSG_VFS_ERR_EACCES;
}

static int copy_in_cstr(uint32_t offset, uint32_t len, char *dst, size_t dst_cap) {
	uint32_t i = 0u;
	if (!dst || dst_cap == 0u) return CSG_VFS_ERR_EINVAL;
	if (len == 0u || len >= dst_cap) return CSG_VFS_ERR_EINVAL;
	if (offset > CSG_DUSK_IN_CAP || len > CSG_DUSK_IN_CAP - offset) {
		return CSG_VFS_ERR_EINVAL;
	}
	for (i = 0u; i < len; i++) {
		if (g_in_buf[offset + i] == 0u) return CSG_VFS_ERR_EINVAL;
	}
	memcpy(dst, g_in_buf + offset, len);
	dst[len] = '\0';
	return CSG_VFS_OK;
}

static void reset_outputs(void) {
	g_out_len = 0u;
	g_err_len = 0u;
	g_out_buf[0] = 0u;
	g_err_buf[0] = 0u;
}

static bool json_append(size_t *pos, size_t cap, const char *s, size_t n) {
	if (*pos >= cap || n >= cap - *pos) return false;
	memcpy(g_out_buf + *pos, s, n);
	*pos += n;
	g_out_buf[*pos] = 0u;
	return true;
}

static bool json_append_str(size_t *pos, size_t cap, const char *s) {
	return json_append(pos, cap, s, strlen(s));
}

static bool json_append_escaped(size_t *pos, size_t cap, const char *s) {
	static const char hex[] = "0123456789abcdef";
	const unsigned char *p = (const unsigned char *)s;
	if (!json_append(pos, cap, "\"", 1u)) return false;
	while (*p != 0u) {
		unsigned char c = *p++;
		if (c == '"' || c == '\\') {
			char esc[2] = { '\\', (char)c };
			if (!json_append(pos, cap, esc, 2u)) return false;
		} else if (c == '\n') {
			if (!json_append(pos, cap, "\\n", 2u)) return false;
		} else if (c == '\r') {
			if (!json_append(pos, cap, "\\r", 2u)) return false;
		} else if (c == '\t') {
			if (!json_append(pos, cap, "\\t", 2u)) return false;
		} else if (c < 0x20u) {
			char esc[6] = { '\\', 'u', '0', '0', hex[(c >> 4) & 0x0fu], hex[c & 0x0fu] };
			if (!json_append(pos, cap, esc, 6u)) return false;
		} else {
			char ch = (char)c;
			if (!json_append(pos, cap, &ch, 1u)) return false;
		}
	}
	return json_append(pos, cap, "\"", 1u);
}

static int ensure_initialized(void) {
	csg_vfs_config_t cfg;
	int rc = 0;

	if (g_initialized) return CSG_VFS_OK;

	init_default_policy(&g_policy);
	memset(&cfg, 0, sizeof(cfg));
	cfg.policy_fn = dusk_wasm_vfs_policy;
	cfg.policy_ctx = &g_policy;

	rc = csg_vfs_init_ex(&g_vfs, &cfg);
	if (rc != CSG_VFS_OK) return rc;

	(void)csg_vfs_mkdir_p(&g_vfs, CSG_DUSK_DEFAULT_HOME, CSG_VFS_DEFAULT_DIR_MODE);
	(void)csg_vfs_mkdir_p(&g_vfs, CSG_DUSK_DEFAULT_TMP, 0777u);
	(void)csg_vfs_set_cwd(&g_vfs, CSG_DUSK_DEFAULT_HOME);

	memset(&g_cu_ctx, 0, sizeof(g_cu_ctx));
	g_cu_ctx.vfs = &g_vfs;
	g_cu_ctx.username = "user";
	g_cu_ctx.uid = CSG_VFS_DEFAULT_UID;
	g_cu_ctx.gid = CSG_VFS_DEFAULT_GID;

	g_bash = csg_bash_create(&g_vfs);
	if (!g_bash) {
		csg_vfs_free(&g_vfs);
		return CSG_VFS_ERR_ENOMEM;
	}
	csg_bash_set_cmd_handler(g_bash, csg_coreutils_dispatch, &g_cu_ctx);
	(void)csg_bash_set_env(g_bash, "HOME", CSG_DUSK_DEFAULT_HOME);
	(void)csg_bash_set_env(g_bash, "USER", "user");
	(void)csg_bash_set_env(g_bash, "SHELL", "/bin/bash");
	(void)csg_bash_set_cwd(g_bash, CSG_DUSK_DEFAULT_HOME);

	g_initialized = true;
	g_last_exit = 0;
	reset_outputs();
	return CSG_VFS_OK;
}

CSG_DUSK_EXPORT uint32_t csg_dusk_wasm_version(void) {
	return CSG_DUSK_WASM_VERSION;
}

CSG_DUSK_EXPORT uint8_t *csg_dusk_in_ptr(void) {
	return g_in_buf;
}

CSG_DUSK_EXPORT uint32_t csg_dusk_in_cap(void) {
	return CSG_DUSK_IN_CAP;
}

CSG_DUSK_EXPORT uint8_t *csg_dusk_out_ptr(void) {
	return g_out_buf;
}

CSG_DUSK_EXPORT uint32_t csg_dusk_out_cap(void) {
	return CSG_DUSK_OUT_CAP;
}

CSG_DUSK_EXPORT uint32_t csg_dusk_out_len(void) {
	return g_out_len;
}

CSG_DUSK_EXPORT uint8_t *csg_dusk_err_ptr(void) {
	return g_err_buf;
}

CSG_DUSK_EXPORT uint32_t csg_dusk_err_cap(void) {
	return CSG_DUSK_ERR_CAP;
}

CSG_DUSK_EXPORT uint32_t csg_dusk_err_len(void) {
	return g_err_len;
}

CSG_DUSK_EXPORT int32_t csg_dusk_last_exit_code(void) {
	return g_last_exit;
}

CSG_DUSK_EXPORT void *csg_dusk_wasm_alloc(uint32_t size) {
	if (size == 0u || size > CSG_DUSK_MAX_ALLOC) return NULL;
	return malloc((size_t)size);
}

CSG_DUSK_EXPORT void csg_dusk_wasm_free(void *ptr) {
	free(ptr);
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_init(void) {
	if (g_initialized) {
		if (g_bash) {
			csg_bash_destroy(g_bash);
			g_bash = NULL;
		}
		csg_vfs_free(&g_vfs);
		g_initialized = false;
	}
	return ensure_initialized();
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_mkdir_p(uint32_t path_len, uint32_t mode) {
	char path[CSG_VFS_PATH_MAX];
	int rc = ensure_initialized();
	if (rc != CSG_VFS_OK) return rc;
	rc = copy_in_cstr(0u, path_len, path, sizeof(path));
	if (rc != CSG_VFS_OK) return rc;
	return csg_vfs_mkdir_p(&g_vfs, path, mode ? mode : CSG_VFS_DEFAULT_DIR_MODE);
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_write(uint32_t path_len, uint32_t data_len, uint32_t mode) {
	char path[CSG_VFS_PATH_MAX];
	int rc = ensure_initialized();
	if (rc != CSG_VFS_OK) return rc;
	rc = copy_in_cstr(0u, path_len, path, sizeof(path));
	if (rc != CSG_VFS_OK) return rc;
	if (data_len > CSG_DUSK_IN_CAP - path_len) return CSG_VFS_ERR_EINVAL;
	return csg_vfs_write_file(&g_vfs,
	                          path,
	                          g_in_buf + path_len,
	                          (size_t)data_len,
	                          mode ? mode : CSG_VFS_DEFAULT_FILE_MODE);
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_read(uint32_t path_len) {
	char path[CSG_VFS_PATH_MAX];
	uint8_t *data = NULL;
	size_t len = 0u;
	int rc = ensure_initialized();
	reset_outputs();
	if (rc != CSG_VFS_OK) return rc;
	rc = copy_in_cstr(0u, path_len, path, sizeof(path));
	if (rc != CSG_VFS_OK) return rc;
	rc = csg_vfs_read_file(&g_vfs, path, &data, &len);
	if (rc != CSG_VFS_OK) return rc;
	if (len > CSG_DUSK_OUT_CAP) {
		free(data);
		return CSG_VFS_ERR_ENOSPC;
	}
	if (len > 0u && data) {
		memcpy(g_out_buf, data, len);
	}
	free(data);
	g_out_len = (uint32_t)len;
	return (int32_t)len;
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_stat(uint32_t path_len) {
	char path[CSG_VFS_PATH_MAX];
	csg_vfs_stat_t st;
	int rc = ensure_initialized();
	int n = 0;
	reset_outputs();
	if (rc != CSG_VFS_OK) return rc;
	rc = copy_in_cstr(0u, path_len, path, sizeof(path));
	if (rc != CSG_VFS_OK) return rc;
	rc = csg_vfs_stat(&g_vfs, path, &st);
	if (rc != CSG_VFS_OK) return rc;
	n = snprintf((char *)g_out_buf,
	             CSG_DUSK_OUT_CAP,
	             "{\"ino\":%llu,\"mode\":%u,\"nlink\":%u,\"uid\":%u,\"gid\":%u,"
	             "\"size\":%zu,\"atime_ms\":%llu,\"mtime_ms\":%llu,\"ctime_ms\":%llu,"
	             "\"birthtime_ms\":%llu,\"is_file\":%s,\"is_dir\":%s,\"is_symlink\":%s}",
	             (unsigned long long)st.ino,
	             (unsigned int)st.mode,
	             (unsigned int)st.nlink,
	             (unsigned int)st.uid,
	             (unsigned int)st.gid,
	             st.size,
	             (unsigned long long)st.atime_ms,
	             (unsigned long long)st.mtime_ms,
	             (unsigned long long)st.ctime_ms,
	             (unsigned long long)st.birthtime_ms,
	             st.is_file ? "true" : "false",
	             st.is_dir ? "true" : "false",
	             st.is_symlink ? "true" : "false");
	if (n < 0 || (size_t)n >= CSG_DUSK_OUT_CAP) return CSG_VFS_ERR_ENOSPC;
	g_out_len = (uint32_t)n;
	return n;
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_readdir(uint32_t path_len) {
	char path[CSG_VFS_PATH_MAX];
	csg_vfs_dirent_t *entries = NULL;
	size_t count = 0u;
	size_t pos = 0u;
	size_t i = 0u;
	int rc = ensure_initialized();
	reset_outputs();
	if (rc != CSG_VFS_OK) return rc;
	rc = copy_in_cstr(0u, path_len, path, sizeof(path));
	if (rc != CSG_VFS_OK) return rc;
	rc = csg_vfs_readdir(&g_vfs, path, &entries, &count);
	if (rc != CSG_VFS_OK) return rc;

	if (!json_append_str(&pos, CSG_DUSK_OUT_CAP, "[")) {
		csg_vfs_readdir_free(entries);
		return CSG_VFS_ERR_ENOSPC;
	}
	for (i = 0u; i < count; i++) {
		char tail[128];
		int tn = 0;
		if (i > 0u && !json_append_str(&pos, CSG_DUSK_OUT_CAP, ",")) {
			csg_vfs_readdir_free(entries);
			return CSG_VFS_ERR_ENOSPC;
		}
		if (!json_append_str(&pos, CSG_DUSK_OUT_CAP, "{\"name\":") ||
		    !json_append_escaped(&pos, CSG_DUSK_OUT_CAP, entries[i].name)) {
			csg_vfs_readdir_free(entries);
			return CSG_VFS_ERR_ENOSPC;
		}
		tn = snprintf(tail,
		              sizeof(tail),
		              ",\"mode\":%u,\"is_dir\":%s,\"is_symlink\":%s}",
		              (unsigned int)entries[i].mode,
		              entries[i].is_dir ? "true" : "false",
		              entries[i].is_symlink ? "true" : "false");
		if (tn < 0 || (size_t)tn >= sizeof(tail) ||
		    !json_append(&pos, CSG_DUSK_OUT_CAP, tail, (size_t)tn)) {
			csg_vfs_readdir_free(entries);
			return CSG_VFS_ERR_ENOSPC;
		}
	}
	csg_vfs_readdir_free(entries);
	if (!json_append_str(&pos, CSG_DUSK_OUT_CAP, "]")) {
		return CSG_VFS_ERR_ENOSPC;
	}
	g_out_len = (uint32_t)pos;
	return (int32_t)pos;
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_unlink(uint32_t path_len) {
	char path[CSG_VFS_PATH_MAX];
	int rc = ensure_initialized();
	if (rc != CSG_VFS_OK) return rc;
	rc = copy_in_cstr(0u, path_len, path, sizeof(path));
	if (rc != CSG_VFS_OK) return rc;
	return csg_vfs_unlink(&g_vfs, path);
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_rm_rf(uint32_t path_len) {
	char path[CSG_VFS_PATH_MAX];
	int rc = ensure_initialized();
	if (rc != CSG_VFS_OK) return rc;
	rc = copy_in_cstr(0u, path_len, path, sizeof(path));
	if (rc != CSG_VFS_OK) return rc;
	return csg_vfs_rm_rf(&g_vfs, path);
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_export(void) {
	uint8_t *buf = NULL;
	size_t len = 0u;
	int rc = ensure_initialized();
	reset_outputs();
	if (rc != CSG_VFS_OK) return rc;
	rc = csg_vfs_export_snapshot(&g_vfs, &buf, &len);
	if (rc != CSG_VFS_OK) return rc;
	if (len > CSG_DUSK_OUT_CAP) {
		free(buf);
		return CSG_VFS_ERR_ENOSPC;
	}
	if (len > 0u && buf) {
		memcpy(g_out_buf, buf, len);
	}
	free(buf);
	g_out_len = (uint32_t)len;
	return (int32_t)len;
}

CSG_DUSK_EXPORT int32_t csg_dusk_vfs_import(uint32_t len) {
	int rc = ensure_initialized();
	if (rc != CSG_VFS_OK) return rc;
	if (len == 0u || len > CSG_DUSK_IN_CAP) return CSG_VFS_ERR_EINVAL;
	rc = csg_vfs_import_snapshot(&g_vfs, g_in_buf, (size_t)len);
	if (rc == CSG_VFS_OK && g_bash) {
		const char *bcwd = csg_bash_get_cwd(g_bash);
		if (!bcwd || !csg_vfs_is_dir(&g_vfs, bcwd)) {
			(void)csg_bash_set_cwd(g_bash, g_vfs.cwd);
		}
	}
	return rc;
}

CSG_DUSK_EXPORT int32_t csg_dusk_get_cwd(void) {
	const char *cwd = NULL;
	size_t len = 0u;
	int rc = ensure_initialized();
	reset_outputs();
	if (rc != CSG_VFS_OK) return rc;
	cwd = csg_bash_get_cwd(g_bash);
	if (!cwd) cwd = "/";
	len = strlen(cwd);
	if (len >= CSG_DUSK_OUT_CAP) return CSG_VFS_ERR_ENOSPC;
	memcpy(g_out_buf, cwd, len + 1u);
	g_out_len = (uint32_t)len;
	return (int32_t)len;
}

CSG_DUSK_EXPORT int32_t csg_dusk_set_cwd(uint32_t path_len) {
	char path[CSG_VFS_PATH_MAX];
	int rc = ensure_initialized();
	if (rc != CSG_VFS_OK) return rc;
	rc = copy_in_cstr(0u, path_len, path, sizeof(path));
	if (rc != CSG_VFS_OK) return rc;
	rc = csg_bash_set_cwd(g_bash, path);
	if (rc != 0) return CSG_VFS_ERR_ENOENT;
	return CSG_VFS_OK;
}

CSG_DUSK_EXPORT int32_t csg_dusk_exec_line(uint32_t cmd_len) {
	csg_bash_result_t res;
	char *cmd = NULL;
	uint32_t i = 0u;
	int rc = ensure_initialized();
	reset_outputs();
	if (rc != CSG_VFS_OK) {
		g_last_exit = 1;
		return 1;
	}
	if (cmd_len >= CSG_DUSK_IN_CAP) {
		g_last_exit = 2;
		return 2;
	}
	for (i = 0u; i < cmd_len; i++) {
		if (g_in_buf[i] == 0u) {
			g_last_exit = 2;
			return 2;
		}
	}
	cmd = (char *)malloc((size_t)cmd_len + 1u);
	if (!cmd) {
		g_last_exit = 1;
		return 1;
	}
	if (cmd_len > 0u) {
		memcpy(cmd, g_in_buf, (size_t)cmd_len);
	}
	cmd[cmd_len] = '\0';

	memset(&res, 0, sizeof(res));
	(void)csg_bash_exec(g_bash, cmd, &res);
	free(cmd);

	if (res.stdout_buf && res.stdout_len > 0u) {
		size_t copy_len = res.stdout_len > CSG_DUSK_OUT_CAP ? CSG_DUSK_OUT_CAP : res.stdout_len;
		memcpy(g_out_buf, res.stdout_buf, copy_len);
		g_out_len = (uint32_t)copy_len;
	}
	if (res.stderr_buf && res.stderr_len > 0u) {
		size_t copy_len = res.stderr_len > CSG_DUSK_ERR_CAP ? CSG_DUSK_ERR_CAP : res.stderr_len;
		memcpy(g_err_buf, res.stderr_buf, copy_len);
		g_err_len = (uint32_t)copy_len;
	}
	g_last_exit = (int32_t)res.exit_code;
	csg_bash_result_free(&res);
	return g_last_exit;
}

CSG_DUSK_EXPORT int32_t csg_dusk_sandbox_check_path(uint32_t path_len, uint32_t access_flags) {
	int rc = ensure_initialized();
	if (rc != CSG_VFS_OK) return (int32_t)CSG_SB_DENY_INVALID_PATH;
	if (path_len == 0u || path_len > CSG_DUSK_IN_CAP || path_len >= CSG_FJ_PATH_MAX) {
		return (int32_t)CSG_SB_DENY_INVALID_PATH;
	}
	return (int32_t)csg_sandbox_check_path_n(&g_policy,
	                                         (const char *)g_in_buf,
	                                         (size_t)path_len,
	                                         access_flags);
}

CSG_DUSK_EXPORT int32_t csg_dusk_sandbox_reset_policy(void) {
	int rc = ensure_initialized();
	if (rc != CSG_VFS_OK) return rc;
	init_default_policy(&g_policy);
	return CSG_VFS_OK;
}

CSG_DUSK_EXPORT int32_t csg_dusk_sandbox_load_profile(uint32_t text_len) {
	char *text = NULL;
	csg_firejail_profile_t prof;
	csg_sandbox_policy_t next_policy;
	csg_fj_err_t ferr;
	uint32_t i = 0u;
	int rc = ensure_initialized();
	if (rc != CSG_VFS_OK) return rc;
	if (text_len == 0u || text_len >= CSG_DUSK_IN_CAP || text_len > CSG_FJ_PROFILE_MAX_BYTES) {
		return CSG_VFS_ERR_EINVAL;
	}
	for (i = 0u; i < text_len; i++) {
		if (g_in_buf[i] == 0u) return CSG_VFS_ERR_EINVAL;
	}
	text = (char *)malloc((size_t)text_len + 1u);
	if (!text) return CSG_VFS_ERR_ENOMEM;
	memcpy(text, g_in_buf, (size_t)text_len);
	text[text_len] = '\0';

	csg_firejail_profile_init(&prof);
	ferr = csg_firejail_parse_profile(text, &prof, NULL, NULL);
	free(text);
	if (ferr != CSG_FJ_OK) return CSG_VFS_ERR_EINVAL;

	csg_sandbox_policy_init(&next_policy);
	ferr = csg_sandbox_policy_from_config(NULL, &prof, &next_policy);
	if (ferr != CSG_FJ_OK) return CSG_VFS_ERR_EINVAL;

	g_policy = next_policy;
	return CSG_VFS_OK;
}
