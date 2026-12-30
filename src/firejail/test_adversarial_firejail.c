#define _POSIX_C_SOURCE 200809L

#include "dusk/csg_dusk_vfs.h"
#include "firejail/csg_firejail.h"
#include "firejail/csg_sandbox_backend.h"

#include <assert.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int g_pass = 0;
static int g_fail = 0;

#define CHECK(cond, msg)                                                       \
    do {                                                                       \
        if (cond) {                                                            \
            g_pass++;                                                          \
        } else {                                                               \
            g_fail++;                                                          \
            fprintf(stderr, "[FAIL] %s:%d: %s\n", __FILE__, __LINE__, (msg));  \
        }                                                                      \
    } while (0)

/* Bridge Dusk VFS policy_fn to csg_sandbox_check_path. */
static int vfs_sandbox_policy_bridge(void *ctx,
                                     const char *canon_path,
                                     uint32_t access_flags) {
    const csg_sandbox_policy_t *pol = (const csg_sandbox_policy_t *)ctx;
    uint32_t sb_flags = 0u;
    csg_sandbox_decision_t dec;
    if (access_flags & CSG_VFS_ACCESS_READ) {
        sb_flags |= CSG_SB_ACCESS_READ;
    }
    if (access_flags & (CSG_VFS_ACCESS_WRITE | CSG_VFS_ACCESS_CREATE | CSG_VFS_ACCESS_DELETE)) {
        sb_flags |= CSG_SB_ACCESS_WRITE;
    }
    if (access_flags & CSG_VFS_ACCESS_EXEC) {
        sb_flags |= CSG_SB_ACCESS_EXEC;
    }
    dec = csg_sandbox_check_path(pol, canon_path, sb_flags);
    if (dec == CSG_SB_ALLOW) {
        return CSG_VFS_OK;
    }
    if (dec == CSG_SB_DENY_READ_ONLY) {
        return CSG_VFS_ERR_EROFS;
    }
    return CSG_VFS_ERR_EACCES;
}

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

static uint32_t test_crc32(const uint8_t *data, size_t len) {
    uint32_t crc = 0xffffffffu;
    size_t i;
    int bit;
    for (i = 0; i < len; i++) {
        crc ^= (uint32_t)data[i];
        for (bit = 0; bit < 8; bit++) {
            uint32_t mask = (uint32_t)-(int32_t)(crc & 1u);
            crc = (crc >> 1) ^ (0xedb88320u & mask);
        }
    }
    return ~crc;
}

/* ---------- 1. Path traversal, normalization, overlong, embedded NUL ---------- */
static void test_path_traversal_and_nul(void) {
    char out[CSG_FJ_PATH_MAX];
    char vfs_out[CSG_VFS_PATH_MAX];
    char overlong_fj[CSG_FJ_PATH_MAX + 32u];
    char overlong_vfs[CSG_VFS_PATH_MAX + 32u];
    csg_sandbox_policy_t pol;
    const char nul_path[] = "/tmp/ok\0/etc/passwd";

    csg_sandbox_policy_init(&pol);
    pol.has_private = true;
    strcpy(pol.private_dir, "/tmp");

    CHECK(csg_sandbox_canonicalize_path("../etc/passwd", out, sizeof(out)) != CSG_FJ_OK,
          "canonicalize rejects ../etc/passwd");
    CHECK(csg_sandbox_canonicalize_path("/a/../../etc/passwd", out, sizeof(out)) != CSG_FJ_OK,
          "canonicalize rejects /a/../../etc/passwd");
    CHECK(csg_sandbox_canonicalize_path("/tmp/a/..", out, sizeof(out)) != CSG_FJ_OK,
          "canonicalize rejects trailing /..");
    CHECK(csg_sandbox_canonicalize_path("///tmp///./a///", out, sizeof(out)) == CSG_FJ_OK &&
          strcmp(out, "/tmp/a") == 0,
          "canonicalize collapses ///, ./, and trailing /");
    CHECK(csg_sandbox_canonicalize_path("///", out, sizeof(out)) == CSG_FJ_OK &&
          strcmp(out, "/") == 0,
          "canonicalize collapses /// to /");
    CHECK(csg_sandbox_canonicalize_path("/tmp\\..\\etc", out, sizeof(out)) != CSG_FJ_OK,
          "canonicalize rejects backslash");
    CHECK(csg_sandbox_canonicalize_path("/tmp\n/etc", out, sizeof(out)) != CSG_FJ_OK,
          "canonicalize rejects newline");

    memset(overlong_fj, 'a', sizeof(overlong_fj));
    overlong_fj[0] = '/';
    overlong_fj[sizeof(overlong_fj) - 1u] = '\0';
    CHECK(csg_sandbox_canonicalize_path(overlong_fj, out, sizeof(out)) != CSG_FJ_OK,
          "canonicalize rejects overlong path > CSG_FJ_PATH_MAX");
    CHECK(csg_sandbox_check_path(&pol, overlong_fj, CSG_SB_ACCESS_READ) == CSG_SB_DENY_INVALID_PATH,
          "check_path rejects overlong path");

    CHECK(csg_sandbox_check_path_n(&pol, nul_path, sizeof(nul_path) - 1u, CSG_SB_ACCESS_READ) ==
          CSG_SB_DENY_INVALID_PATH,
          "check_path_n rejects embedded NUL");

    CHECK(csg_vfs_canonicalize_len(nul_path, sizeof(nul_path) - 1u, vfs_out, sizeof(vfs_out)) ==
          CSG_VFS_ERR_EINVAL,
          "vfs canonicalize_len rejects embedded NUL");
    CHECK(csg_vfs_canonicalize("/a/../../etc/passwd", vfs_out, sizeof(vfs_out)) ==
          CSG_VFS_ERR_EACCES,
          "vfs canonicalize rejects escaping above root");
    CHECK(csg_vfs_canonicalize("///tmp///./a///", vfs_out, sizeof(vfs_out)) == CSG_VFS_OK &&
          strcmp(vfs_out, "/tmp/a") == 0,
          "vfs canonicalize collapses ///, ./, and trailing /");

    memset(overlong_vfs, 'b', sizeof(overlong_vfs));
    overlong_vfs[0] = '/';
    overlong_vfs[sizeof(overlong_vfs) - 1u] = '\0';
    CHECK(csg_vfs_canonicalize(overlong_vfs, vfs_out, sizeof(vfs_out)) ==
          CSG_VFS_ERR_ENAMETOOLONG,
          "vfs canonicalize rejects overlong path > CSG_VFS_PATH_MAX");
}

/* ---------- 2. Prefix spoofing ---------- */
static void test_prefix_spoofing(void) {
    csg_sandbox_policy_t pol;
    csg_sandbox_policy_init(&pol);
    strcpy(pol.whitelist[0], "/tmp");
    strcpy(pol.whitelist[1], "/home/user");
    pol.whitelist_count = 2u;
    strcpy(pol.blacklist[0], "/etc");
    pol.blacklist_count = 1u;

    CHECK(csg_sandbox_check_path(&pol, "/tmp", CSG_SB_ACCESS_READ) == CSG_SB_ALLOW,
          "whitelist allows /tmp");
    CHECK(csg_sandbox_check_path(&pol, "/tmp/foo", CSG_SB_ACCESS_READ) == CSG_SB_ALLOW,
          "whitelist allows /tmp/foo");
    CHECK(csg_sandbox_check_path(&pol, "/tmp2", CSG_SB_ACCESS_READ) == CSG_SB_DENY_NOT_WHITELISTED,
          "prefix spoof /tmp2 denied vs /tmp");
    CHECK(csg_sandbox_check_path(&pol, "/tmp2/foo", CSG_SB_ACCESS_READ) == CSG_SB_DENY_NOT_WHITELISTED,
          "prefix spoof /tmp2/foo denied vs /tmp");
    CHECK(csg_sandbox_check_path(&pol, "/home/user2", CSG_SB_ACCESS_READ) == CSG_SB_DENY_NOT_WHITELISTED,
          "prefix spoof /home/user2 denied vs /home/user");
    CHECK(csg_sandbox_check_path(&pol, "/etc", CSG_SB_ACCESS_READ) == CSG_SB_DENY_BLACKLIST,
          "blacklist denies /etc");
    CHECK(csg_sandbox_check_path(&pol, "/etc/passwd", CSG_SB_ACCESS_READ) == CSG_SB_DENY_BLACKLIST,
          "blacklist denies /etc/passwd");

    /* With no whitelist, verify /etc_evil is NOT falsely blacklisted. */
    csg_sandbox_policy_init(&pol);
    strcpy(pol.blacklist[0], "/etc");
    pol.blacklist_count = 1u;
    CHECK(csg_sandbox_check_path(&pol, "/etc_evil", CSG_SB_ACCESS_READ) == CSG_SB_ALLOW,
          "blacklist /etc does not spoof-match /etc_evil");

    /* VFS path_is_within prefix spoofing checks. */
    CHECK(!csg_vfs_path_is_within("/tmp2", "/tmp"), "vfs rejects /tmp2 within /tmp");
    CHECK(!csg_vfs_path_is_within("/home/user2/a", "/home/user"), "vfs rejects /home/user2/a within /home/user");
    CHECK(!csg_vfs_path_is_within("/etc_evil/x", "/etc"), "vfs rejects /etc_evil/x within /etc");
    CHECK(csg_vfs_path_is_within("/tmp/a", "/tmp"), "vfs accepts /tmp/a within /tmp");
}

/* ---------- 3. Symlink escape, loops, 40/41 chains, dangling symlinks ---------- */
static void test_symlink_attacks(void) {
    csg_dusk_vfs_t vfs;
    csg_sandbox_policy_t pol;
    csg_vfs_config_t cfg;
    char link_name[64];
    char prev_name[64];
    char resolved[CSG_VFS_PATH_MAX];
    uint8_t *data = NULL;
    size_t len = 0u;
    int i;
    int rc;

    csg_sandbox_policy_init(&pol);
    strcpy(pol.whitelist[0], "/sandbox");
    pol.whitelist_count = 1u;
    strcpy(pol.blacklist[0], "/etc");
    pol.blacklist_count = 1u;

    memset(&cfg, 0, sizeof(cfg));
    CHECK(csg_vfs_init_ex(&vfs, &cfg) == CSG_VFS_OK, "vfs init");
    CHECK(csg_vfs_mkdir_p(&vfs, "/sandbox/sub", 0755) == CSG_VFS_OK, "mkdir /sandbox/sub");
    CHECK(csg_vfs_mkdir_p(&vfs, "/etc", 0755) == CSG_VFS_OK, "mkdir /etc");
    CHECK(csg_vfs_write_file(&vfs, "/etc/secret", "TOPSECRET", 9u, 0600) == CSG_VFS_OK,
          "seed /etc/secret");
    CHECK(csg_vfs_write_file(&vfs, "/sandbox/target", "OKDATA", 6u, 0644) == CSG_VFS_OK,
          "seed /sandbox/target");

    /* Symlink pointing directly to blacklisted path. */
    CHECK(csg_vfs_symlink(&vfs, "/etc/secret", "/sandbox/to_secret") == CSG_VFS_OK,
          "create symlink to blacklisted path");
    /* Relative symlink escaping /sandbox into /etc. */
    CHECK(csg_vfs_symlink(&vfs, "../etc/secret", "/sandbox/rel_escape") == CSG_VFS_OK,
          "create relative symlink escape");
    /* Dangling symlink to blacklisted path. */
    CHECK(csg_vfs_symlink(&vfs, "/etc/nonexistent", "/sandbox/dangling_etc") == CSG_VFS_OK,
          "create dangling symlink to blacklisted path");
    /* Self-loop and mutual loop. */
    CHECK(csg_vfs_symlink(&vfs, "/sandbox/self", "/sandbox/self") == CSG_VFS_OK,
          "create self-loop symlink");
    CHECK(csg_vfs_symlink(&vfs, "/sandbox/loop_b", "/sandbox/loop_a") == CSG_VFS_OK,
          "create mutual loop a->b");
    CHECK(csg_vfs_symlink(&vfs, "/sandbox/loop_a", "/sandbox/loop_b") == CSG_VFS_OK,
          "create mutual loop b->a");

    /* Chain of exactly 40 hops (should succeed) and 41 hops (should ELOOP). */
    strcpy(prev_name, "/sandbox/target");
    for (i = 1; i <= 41; i++) {
        snprintf(link_name, sizeof(link_name), "/sandbox/hop_%02d", i);
        CHECK(csg_vfs_symlink(&vfs, prev_name, link_name) == CSG_VFS_OK, "create hop symlink");
        strcpy(prev_name, link_name);
    }

    /* Enable sandbox policy enforcement now. */
    CHECK(csg_vfs_set_policy(&vfs, vfs_sandbox_policy_bridge, &pol) == CSG_VFS_OK, "enable policy");

    CHECK(csg_vfs_read_file(&vfs, "/sandbox/to_secret", &data, &len) == CSG_VFS_ERR_EACCES,
          "symlink to blacklisted /etc/secret denied");
    CHECK(csg_vfs_read_file(&vfs, "/sandbox/rel_escape", &data, &len) == CSG_VFS_ERR_EACCES,
          "relative symlink escape to /etc/secret denied");
    CHECK(csg_vfs_write_file(&vfs, "/sandbox/to_secret", "pwn", 3u, 0644) == CSG_VFS_ERR_EACCES,
          "write through symlink to /etc/secret denied");
    CHECK(csg_vfs_read_file(&vfs, "/sandbox/dangling_etc", &data, &len) == CSG_VFS_ERR_EACCES,
          "dangling symlink to /etc/nonexistent denied without ENOENT oracle");
    CHECK(csg_vfs_realpath(&vfs, "/sandbox/self", resolved, sizeof(resolved)) == CSG_VFS_ERR_ELOOP,
          "self-loop returns ELOOP");
    CHECK(csg_vfs_realpath(&vfs, "/sandbox/loop_a", resolved, sizeof(resolved)) == CSG_VFS_ERR_ELOOP,
          "mutual loop returns ELOOP");

    rc = csg_vfs_read_file(&vfs, "/sandbox/hop_40", &data, &len);
    CHECK(rc == CSG_VFS_OK && len == 6u && memcmp(data, "OKDATA", 6u) == 0,
          "40-hop symlink chain succeeds");
    free(data);
    data = NULL;

    CHECK(csg_vfs_read_file(&vfs, "/sandbox/hop_41", &data, &len) == CSG_VFS_ERR_ELOOP,
          "41-hop symlink chain fails with ELOOP");

    csg_vfs_free(&vfs);
}

/* ---------- 4. Firejail profile parser smuggling & integer overflows ---------- */
typedef struct {
    int calls;
} cycle_ctx_t;

static csg_fj_err_t cycle_include_cb(const char *path, char *out, size_t out_cap, void *ctx) {
    cycle_ctx_t *c = (cycle_ctx_t *)ctx;
    c->calls++;
    if (strcmp(path, "/a.profile") == 0) {
        snprintf(out, out_cap, "include /b.profile\n");
        return CSG_FJ_OK;
    }
    if (strcmp(path, "/b.profile") == 0) {
        snprintf(out, out_cap, "include /a.profile\n");
        return CSG_FJ_OK;
    }
    return CSG_FJ_ERR_IO;
}

static void test_profile_parser_smuggling(void) {
    csg_firejail_profile_t prof;
    csg_sandbox_policy_t pol;
    cycle_ctx_t ctx = {0};
    csg_fj_err_t err;

    /* Recursive include cycle must fail (not loop infinitely). */
    csg_firejail_profile_init(&prof);
    err = csg_firejail_parse_profile("include /a.profile\n", &prof, cycle_include_cb, &ctx);
    CHECK(err != CSG_FJ_OK, "recursive include cycle rejected");
    CHECK(ctx.calls <= (int)(CSG_FJ_PROFILE_MAX_INCLUDE_DEPTH + 2u), "include cycle bounded");

    /* Hard-denied extra flags. */
    CHECK(!csg_firejail_validate_extra_flag("--private=/"), "extra flag rejects --private=/");
    CHECK(!csg_firejail_validate_extra_flag("--bind=/,/mnt"), "extra flag rejects --bind");
    CHECK(!csg_firejail_validate_extra_flag("--noprofile"), "extra flag rejects --noprofile");
    CHECK(!csg_firejail_validate_extra_flag("--caps.keep=all"), "extra flag rejects --caps.keep");

    /* Unknown/forbidden directives in .profile body must fail parse. */
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("noprofile\n", &prof, NULL, NULL) == CSG_FJ_ERR_PARSE,
          "profile rejects noprofile");
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("bind /,/mnt\n", &prof, NULL, NULL) == CSG_FJ_ERR_PARSE,
          "profile rejects bind");
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("caps.keep all\n", &prof, NULL, NULL) == CSG_FJ_ERR_PARSE,
          "profile rejects caps.keep");

    /* rlimit integer overflow checks. */
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("rlimit-as 99999999999999999999G\n", &prof, NULL, NULL) ==
          CSG_FJ_ERR_OVERFLOW,
          "rlimit-as rejects huge overflow value");
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("rlimit-fsize 18446744073709551615K\n", &prof, NULL, NULL) ==
          CSG_FJ_ERR_OVERFLOW,
          "rlimit-fsize rejects multiplier overflow");
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("rlimit-cpu -10\n", &prof, NULL, NULL) == CSG_FJ_ERR_PARSE,
          "rlimit-cpu rejects negative value");

    /* CRLF and control characters. */
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("private-tmp\r\nseccomp\r\n", &prof, NULL, NULL) == CSG_FJ_OK &&
          prof.private_tmp && prof.seccomp,
          "profile handles CRLF cleanly");
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("blacklist /tmp/a\x01b\n", &prof, NULL, NULL) ==
          CSG_FJ_ERR_VALIDATION,
          "profile rejects control char in path");

    /* Hard regression check: `private /` must be rejected. */
    csg_firejail_profile_init(&prof);
    err = csg_firejail_parse_profile("private /\n", &prof, NULL, NULL);
    CHECK(err != CSG_FJ_OK, "profile rejects `private /` (FJ-PRIV-ROOT)");

    /* Hard regression check: `noblacklist /` must be rejected. */
    csg_firejail_profile_init(&prof);
    err = csg_firejail_parse_profile("blacklist /etc/shadow\nnoblacklist /\n", &prof, NULL, NULL);
    CHECK(err != CSG_FJ_OK, "profile rejects `noblacklist /` (FJ-NOBLACKLIST-ROOT)");

    /* Hard regression check: JSON `\u0000` embedded NUL smuggling must be rejected. */
    {
        csg_firejail_config_t cfgs[2];
        size_t count = 0u;
        const char *json = "[{\"name\":\"good\\u0000;evil\",\"privateDir\":\"/tmp/j\"}]";
        err = csg_firejail_parse_jails_json(json, cfgs, 2u, &count);
        CHECK(err != CSG_FJ_OK, "parse_jails_json rejects \\u0000 in strings (FJ-JSON-NUL)");
    }

    /* Unused pol guard. */
    (void)pol;
}

/* ---------- 5. macOS SBPL injection & noblacklist bypass ---------- */
static void test_macos_sbpl_injection(void) {
    csg_sandbox_policy_t pol;
    char sbpl[CSG_MACOS_SBPL_MAX];
    size_t sbpl_len = 0u;

    /* Quote, paren, and newline injection inside whitelist path must be rejected or escaped. */
    csg_sandbox_policy_init(&pol);
    strcpy(pol.whitelist[0], "/tmp/a\") (allow file-read* (subpath \"/\"))\n(");
    pol.whitelist_count = 1u;

    {
        csg_fj_err_t sbpl_err = csg_sandbox_build_macos_sbpl(&pol, sbpl, sizeof(sbpl), &sbpl_len);
        if (sbpl_err == CSG_FJ_OK) {
            CHECK(strstr(sbpl, "(subpath \"/tmp/a\")") == NULL,
                  "SBPL quote breakout prevented (SBPL-QUOTE-ESCAPE)");
            {
                const char *p = strstr(sbpl, "/tmp/a");
                const char *nl = (p != NULL) ? strchr(p, '\n') : NULL;
                CHECK(nl == NULL || !(nl[1] == '(' && nl[2] == '"'),
                      "SBPL newline/control char rejected or escaped (SBPL-NEWLINE-CTRL)");
            }
        } else {
            /* Rejected cleanly due to control char validation. */
            g_pass++;
        }
    }

    /* noblacklist must not bypass whitelist/private isolation in SBPL. */
    csg_sandbox_policy_init(&pol);
    pol.has_private = true;
    strcpy(pol.private_dir, "/sandbox");
    strcpy(pol.whitelist[0], "/sandbox");
    pol.whitelist_count = 1u;
    strcpy(pol.noblacklist[0], "/etc/passwd");
    pol.noblacklist_count = 1u;
    CHECK(csg_sandbox_build_macos_sbpl(&pol, sbpl, sizeof(sbpl), &sbpl_len) == CSG_FJ_OK,
          "build SBPL for noblacklist isolation test");
    CHECK(strstr(sbpl, "(allow file-read* (subpath \"/etc/passwd\"))") == NULL,
          "macOS SBPL does not allow un-blacklisted noblacklist outside whitelist (SBPL-NOBLACKLIST-BYPASS)");
}

/* ---------- 6. CoW overlay whiteout, recreate as file/symlink, nested, commit/discard ---------- */
static void test_cow_overlay_invariants(void) {
    csg_dusk_vfs_t lower, upper, nested;
    uint8_t *data = NULL;
    size_t len = 0u;

    CHECK(csg_vfs_init(&lower) == CSG_VFS_OK, "init lower");
    CHECK(csg_vfs_mkdir_p(&lower, "/dir/sub", 0755) == CSG_VFS_OK, "mkdir /dir/sub in lower");
    CHECK(csg_vfs_write_file(&lower, "/dir/secret.txt", "LOWER_SECRET", 12u, 0600) == CSG_VFS_OK,
          "write /dir/secret.txt in lower");
    CHECK(csg_vfs_write_file(&lower, "/keep.txt", "KEEP", 4u, 0644) == CSG_VFS_OK,
          "write /keep.txt in lower");

    CHECK(csg_vfs_init_overlay(&upper, &lower, NULL) == CSG_VFS_OK, "init upper overlay");
    CHECK(csg_vfs_rm_rf(&upper, "/dir") == CSG_VFS_OK, "rm_rf /dir in upper");
    CHECK(csg_vfs_overlay_is_whiteout(&upper, "/dir"), "/dir is whiteout");
    CHECK(!csg_vfs_exists(&upper, "/dir/secret.txt"), "/dir/secret.txt masked in upper");

    /* Recreate deleted lower dir as a regular file in upper. */
    CHECK(csg_vfs_write_file(&upper, "/dir", "NOW_A_FILE", 10u, 0644) == CSG_VFS_OK,
          "recreate /dir as file in upper");
    CHECK(csg_vfs_is_file(&upper, "/dir"), "/dir is file in upper");
    CHECK(!csg_vfs_exists(&upper, "/dir/secret.txt"),
          "/dir/secret.txt still hidden after /dir recreated as file");

    /* Verify lower is completely untouched. */
    CHECK(csg_vfs_is_dir(&lower, "/dir"), "lower /dir untouched");
    CHECK(csg_vfs_read_file(&lower, "/dir/secret.txt", &data, &len) == CSG_VFS_OK && len == 12u,
          "lower /dir/secret.txt untouched");
    free(data);
    data = NULL;

    /* Nested overlay on top of upper. */
    CHECK(csg_vfs_init_overlay(&nested, &upper, NULL) == CSG_VFS_OK, "init nested overlay");
    CHECK(csg_vfs_is_file(&nested, "/dir"), "nested sees /dir as file");
    CHECK(!csg_vfs_exists(&nested, "/dir/secret.txt"), "nested does not see lower /dir/secret.txt");
    CHECK(csg_vfs_write_file(&nested, "/nested_only", "N", 1u, 0644) == CSG_VFS_OK,
          "write /nested_only");
    CHECK(csg_vfs_overlay_discard(&nested) == CSG_VFS_OK, "discard nested");
    CHECK(!csg_vfs_exists(&nested, "/nested_only"), "nested_only gone after discard");
    csg_vfs_free(&nested);

    /* Recreate /dir via unlink + symlink in upper. */
    CHECK(csg_vfs_unlink(&upper, "/dir") == CSG_VFS_OK, "unlink file /dir in upper");
    CHECK(csg_vfs_symlink(&upper, "/keep.txt", "/dir") == CSG_VFS_OK,
          "recreate /dir as symlink to /keep.txt");
    CHECK(csg_vfs_read_file(&upper, "/dir", &data, &len) == CSG_VFS_OK &&
          len == 4u && memcmp(data, "KEEP", 4u) == 0,
          "reading symlink /dir yields /keep.txt");
    free(data);
    data = NULL;

    /* Commit upper into lower, verify /dir is now symlink and /dir/secret.txt is gone. */
    CHECK(csg_vfs_overlay_commit(&upper, &lower) == CSG_VFS_OK, "commit upper to lower");
    CHECK(csg_vfs_is_symlink(&lower, "/dir"), "lower /dir is now symlink after commit");
    CHECK(!csg_vfs_overlay_has_changes(&upper), "upper clean after commit");

    /* Whiteout commit failure atomicity check (ENOSPC during Pass 2). */
    csg_vfs_free(&upper);
    csg_vfs_free(&lower);
    CHECK(csg_vfs_init(&lower) == CSG_VFS_OK, "re-init lower for atomicity");
    CHECK(csg_vfs_write_file(&lower, "/a", "1", 1u, 0644) == CSG_VFS_OK, "seed /a");
    CHECK(csg_vfs_set_quota(&lower, 4u, 0u) == CSG_VFS_OK, "set tight byte quota on lower");
    CHECK(csg_vfs_init_overlay(&upper, &lower, NULL) == CSG_VFS_OK, "init upper for atomicity");
    CHECK(csg_vfs_unlink(&upper, "/a") == CSG_VFS_OK, "whiteout /a in upper");
    CHECK(csg_vfs_write_file(&upper, "/big", "0123456789", 10u, 0644) == CSG_VFS_OK,
          "write /big exceeding lower quota");
    CHECK(csg_vfs_overlay_commit(&upper, &lower) == CSG_VFS_ERR_ENOSPC,
          "overlay commit fails with ENOSPC when /big exceeds lower quota");
    CHECK(csg_vfs_exists(&lower, "/a"),
          "atomic overlay commit preserves /a on ENOSPC failure (VFS-COMMIT-PARTIAL)");
    csg_vfs_free(&upper);
    csg_vfs_free(&lower);
}

/* ---------- 7. Snapshot fuzzing ---------- */
static void test_snapshot_fuzzing(void) {
    csg_dusk_vfs_t vfs, dst;
    uint8_t *snap = NULL;
    size_t snap_len = 0u;
    uint8_t *mut = NULL;

    CHECK(csg_vfs_init(&vfs) == CSG_VFS_OK, "init vfs for snapshot");
    CHECK(csg_vfs_init(&dst) == CSG_VFS_OK, "init dst for snapshot");
    CHECK(csg_vfs_write_file(&vfs, "/hello.txt", "hello world", 11u, 0644) == CSG_VFS_OK,
          "seed /hello.txt");
    CHECK(csg_vfs_export_snapshot(&vfs, &snap, &snap_len) == CSG_VFS_OK, "export snapshot");

    /* Truncated header. */
    CHECK(csg_vfs_import_snapshot(&dst, snap, 10u) == CSG_VFS_ERR_CORRUPT,
          "truncated header rejected");
    CHECK(csg_vfs_import_snapshot(&dst, snap, 35u) == CSG_VFS_ERR_CORRUPT,
          "header without full CRC rejected");

    /* Bad magic. */
    mut = (uint8_t *)malloc(snap_len);
    assert(mut != NULL);
    memcpy(mut, snap, snap_len);
    mut[0] ^= 0xffu;
    CHECK(csg_vfs_import_snapshot(&dst, mut, snap_len) == CSG_VFS_ERR_CORRUPT,
          "bad magic rejected");

    /* Flipped CRC-32 bit. */
    memcpy(mut, snap, snap_len);
    mut[snap_len - 1u] ^= 0x01u;
    CHECK(csg_vfs_import_snapshot(&dst, mut, snap_len) == CSG_VFS_ERR_CORRUPT,
          "flipped CRC-32 bit rejected");

    /* Flipped payload bit. */
    memcpy(mut, snap, snap_len);
    mut[32] ^= 0x01u;
    CHECK(csg_vfs_import_snapshot(&dst, mut, snap_len) == CSG_VFS_ERR_CORRUPT,
          "flipped payload bit rejected");

    /* Crafted snapshot with valid CRC: non-canonical path ../evil. */
    {
        uint8_t bad[32u + 56u + 7u + 4u];
        size_t off = 0u;
        memset(bad, 0, sizeof(bad));
        memcpy(bad, CSG_VFS_SNAPSHOT_MAGIC, 8u);
        put_u32_le(bad + 8u, CSG_VFS_SNAPSHOT_VERSION);
        put_u32_le(bad + 16u, 1u);
        put_u64_le(bad + 24u, 56u + 7u);
        off = 32u;
        put_u16_le(bad + off + 0u, 7u);
        bad[off + 2u] = 1u; /* REG */
        put_u32_le(bad + off + 4u, 0644u);
        put_u64_le(bad + off + 48u, 0u);
        memcpy(bad + off + 56u, "../evil", 7u);
        off += 56u + 7u;
        put_u32_le(bad + off, test_crc32(bad, off));
        CHECK(csg_vfs_import_snapshot(&dst, bad, sizeof(bad)) == CSG_VFS_ERR_CORRUPT,
              "non-canonical ../evil path in snapshot rejected");
    }

    /* Crafted snapshot with valid CRC: duplicate paths. */
    {
        uint8_t dup[32u + 2u * (56u + 2u) + 4u];
        size_t off = 0u;
        memset(dup, 0, sizeof(dup));
        memcpy(dup, CSG_VFS_SNAPSHOT_MAGIC, 8u);
        put_u32_le(dup + 8u, CSG_VFS_SNAPSHOT_VERSION);
        put_u32_le(dup + 16u, 2u);
        put_u64_le(dup + 24u, 2u * (56u + 2u));
        off = 32u;
        put_u16_le(dup + off + 0u, 2u);
        dup[off + 2u] = 1u;
        put_u32_le(dup + off + 4u, 0644u);
        memcpy(dup + off + 56u, "/x", 2u);
        off += 56u + 2u;
        put_u16_le(dup + off + 0u, 2u);
        dup[off + 2u] = 1u;
        put_u32_le(dup + off + 4u, 0644u);
        memcpy(dup + off + 56u, "/x", 2u);
        off += 56u + 2u;
        put_u32_le(dup + off, test_crc32(dup, off));
        CHECK(csg_vfs_import_snapshot(&dst, dup, sizeof(dup)) == CSG_VFS_ERR_CORRUPT,
              "duplicate paths in snapshot rejected");
    }

    /* Crafted snapshot with valid CRC: huge claimed data_len triggering overflow guard. */
    {
        uint8_t huge[32u + 56u + 2u + 4u];
        size_t off = 0u;
        memset(huge, 0, sizeof(huge));
        memcpy(huge, CSG_VFS_SNAPSHOT_MAGIC, 8u);
        put_u32_le(huge + 8u, CSG_VFS_SNAPSHOT_VERSION);
        put_u32_le(huge + 16u, 1u);
        put_u64_le(huge + 24u, 56u + 2u);
        off = 32u;
        put_u16_le(huge + off + 0u, 2u);
        huge[off + 2u] = 1u;
        put_u32_le(huge + off + 4u, 0644u);
        put_u64_le(huge + off + 48u, UINT64_MAX);
        memcpy(huge + off + 56u, "/h", 2u);
        off += 56u + 2u;
        put_u32_le(huge + off, test_crc32(huge, off));
        CHECK(csg_vfs_import_snapshot(&dst, huge, sizeof(huge)) == CSG_VFS_ERR_CORRUPT,
              "huge claimed data_len rejected cleanly without OOM");
    }

    /* Valid round-trip check. */
    CHECK(csg_vfs_import_snapshot(&dst, snap, snap_len) == CSG_VFS_OK, "valid snapshot imports");
    CHECK(csg_vfs_exists(&dst, "/hello.txt"), "imported snapshot has /hello.txt");

    free(mut);
    free(snap);
    csg_vfs_free(&vfs);
    csg_vfs_free(&dst);
}

/* ---------- 8. seccomp BPF VM simulator for x86_64 and aarch64 ---------- */
static uint32_t run_bpf(const csg_bpf_insn_t *insns, size_t count, uint32_t arch, uint32_t nr) {
    uint32_t acc = 0u;
    size_t pc = 0u;
    size_t steps = 0u;
    while (pc < count && steps < 512u) {
        const csg_bpf_insn_t *in = &insns[pc];
        steps++;
        switch (in->code) {
        case 0x20u: /* LD | W | ABS */
            if (in->k == 0u) {
                acc = nr;
            } else if (in->k == 4u) {
                acc = arch;
            } else {
                return 0xdeadbeefu;
            }
            pc++;
            break;
        case 0x15u: /* JMP | JEQ | K */
            pc += 1u + ((acc == in->k) ? (size_t)in->jt : (size_t)in->jf);
            break;
        case 0x25u: /* JMP | JGT | K */
            pc += 1u + ((acc > in->k) ? (size_t)in->jt : (size_t)in->jf);
            break;
        case 0x35u: /* JMP | JGE | K */
            pc += 1u + ((acc >= in->k) ? (size_t)in->jt : (size_t)in->jf);
            break;
        case 0x54u: /* ALU | AND | K */
            acc &= in->k;
            pc++;
            break;
        case 0x06u: /* RET | K */
            return in->k;
        default:
            return 0xdeadbeefu;
        }
    }
    return 0xdeadbeefu;
}

static void test_seccomp_bpf(void) {
    csg_sandbox_policy_t pol;
    csg_bpf_insn_t insns[CSG_LINUX_MAX_BPF_INSNS];
    size_t count = 0u;
    size_t i;

    static const uint32_t x86_64_denied[] = {
        101u, 246u, 320u, 165u, 166u, 321u, 169u, 175u,
        313u, 176u, 155u, 167u, 168u, 103u, 135u, 161u
    };
    static const uint32_t aarch64_denied[] = {
        117u, 104u, 294u, 40u, 39u, 280u, 142u, 105u,
        273u, 106u, 41u, 224u, 225u, 116u, 92u, 51u
    };

    csg_sandbox_policy_init(&pol);
    pol.seccomp = true;
    strcpy(pol.seccomp_drop[0], "execve");
    pol.seccomp_drop_count = 1u;

    /* Unknown seccomp.drop entry must fail closed (SECCOMP-DROP-NOOP). */
    CHECK(csg_sandbox_build_seccomp_bpf(&pol, CSG_AUDIT_ARCH_X86_64,
                                        insns, CSG_LINUX_MAX_BPF_INSNS, &count) == CSG_FJ_ERR_VALIDATION,
          "unknown seccomp.drop syscall (execve) fails closed with CSG_FJ_ERR_VALIDATION");

    /* Valid policy with default denied set. */
    csg_sandbox_policy_init(&pol);
    pol.seccomp = true;

    /* x86_64 */
    CHECK(csg_sandbox_build_seccomp_bpf(&pol, CSG_AUDIT_ARCH_X86_64,
                                        insns, CSG_LINUX_MAX_BPF_INSNS, &count) == CSG_FJ_OK,
          "build x86_64 seccomp BPF");
    CHECK(run_bpf(insns, count, CSG_AUDIT_ARCH_AARCH64, 0u) == CSG_SECCOMP_RET_KILL_PROCESS,
          "x86_64 filter kills mismatched arch");
    for (i = 0u; i < sizeof(x86_64_denied) / sizeof(x86_64_denied[0]); i++) {
        uint32_t ret = run_bpf(insns, count, CSG_AUDIT_ARCH_X86_64, x86_64_denied[i]);
        CHECK(ret == (CSG_SECCOMP_RET_ERRNO | 1u), "x86_64 denied syscall returns EPERM");
    }
    CHECK(run_bpf(insns, count, CSG_AUDIT_ARCH_X86_64, 60u) == CSG_SECCOMP_RET_ALLOW,
          "x86_64 exit syscall allowed");

    /* x32 ABI bit bypass (0x40000000 | ptrace) must be blocked (SECCOMP-X32-BYPASS). */
    CHECK(run_bpf(insns, count, CSG_AUDIT_ARCH_X86_64, 0x40000000u | 101u) != CSG_SECCOMP_RET_ALLOW,
          "x86_64 seccomp BPF blocks x32 ABI syscall (0x40000000 | ptrace)");

    /* aarch64 */
    CHECK(csg_sandbox_build_seccomp_bpf(&pol, CSG_AUDIT_ARCH_AARCH64,
                                        insns, CSG_LINUX_MAX_BPF_INSNS, &count) == CSG_FJ_OK,
          "build aarch64 seccomp BPF");
    CHECK(run_bpf(insns, count, CSG_AUDIT_ARCH_X86_64, 0u) == CSG_SECCOMP_RET_KILL_PROCESS,
          "aarch64 filter kills mismatched arch");
    for (i = 0u; i < sizeof(aarch64_denied) / sizeof(aarch64_denied[0]); i++) {
        uint32_t ret = run_bpf(insns, count, CSG_AUDIT_ARCH_AARCH64, aarch64_denied[i]);
        CHECK(ret == (CSG_SECCOMP_RET_ERRNO | 1u), "aarch64 denied syscall returns EPERM");
    }
    CHECK(run_bpf(insns, count, CSG_AUDIT_ARCH_AARCH64, 93u) == CSG_SECCOMP_RET_ALLOW,
          "aarch64 exit syscall allowed");
}

int main(void) {
    test_path_traversal_and_nul();
    test_prefix_spoofing();
    test_symlink_attacks();
    test_profile_parser_smuggling();
    test_macos_sbpl_injection();
    test_cow_overlay_invariants();
    test_snapshot_fuzzing();
    test_seccomp_bpf();

    printf("adversarial_firejail: %d passed, %d failed\n", g_pass, g_fail);
    return (g_fail == 0) ? 0 : 1;
}
