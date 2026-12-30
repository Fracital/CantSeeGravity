#include "csg_dusk_vfs.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int g_tests_run = 0;
static int g_tests_failed = 0;

#define CHECK(expr)                                                            \
    do {                                                                       \
        g_tests_run++;                                                         \
        if (!(expr)) {                                                         \
            fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #expr);    \
            g_tests_failed++;                                                  \
        }                                                                      \
    } while (0)

static uint64_t fake_clock(void *ctx) {
    uint64_t *t = (uint64_t *)ctx;
    *t += 10u;
    return *t;
}

static void test_path_hardening(void) {
    char out[CSG_VFS_PATH_MAX];
    char overlong[CSG_VFS_PATH_MAX + 32u];
    char overlong_seg[CSG_VFS_NAME_MAX + 16u];
    const char with_nul[] = "/home/user\0/secret";

    /* Valid canonicalization */
    CHECK(csg_vfs_canonicalize("/", out, sizeof(out)) == CSG_VFS_OK);
    CHECK(strcmp(out, "/") == 0);
    CHECK(csg_vfs_canonicalize("/home//user/./docs/../notes.txt/", out, sizeof(out)) == CSG_VFS_OK);
    CHECK(strcmp(out, "/home/user/notes.txt") == 0);
    CHECK(csg_vfs_canonicalize("/a/b/c/../../d", out, sizeof(out)) == CSG_VFS_OK);
    CHECK(strcmp(out, "/a/d") == 0);

    /* Relative resolution */
    CHECK(csg_vfs_resolve_path("/home/user", "work/file.c", out, sizeof(out)) == CSG_VFS_OK);
    CHECK(strcmp(out, "/home/user/work/file.c") == 0);
    CHECK(csg_vfs_resolve_path("/home/user", "../shared/a.txt", out, sizeof(out)) == CSG_VFS_OK);
    CHECK(strcmp(out, "/home/shared/a.txt") == 0);
    CHECK(csg_vfs_resolve_path("/home/user", "../../../etc/passwd", out, sizeof(out)) == CSG_VFS_ERR_EACCES);

    /* Embedded null byte rejected */
    CHECK(csg_vfs_canonicalize_len(with_nul, sizeof(with_nul) - 1u, out, sizeof(out)) == CSG_VFS_ERR_EINVAL);

    /* Root escape rejected */
    CHECK(csg_vfs_canonicalize("/../etc/passwd", out, sizeof(out)) == CSG_VFS_ERR_EACCES);
    CHECK(csg_vfs_canonicalize("/home/../../etc/passwd", out, sizeof(out)) == CSG_VFS_ERR_EACCES);
    CHECK(csg_vfs_canonicalize("/..", out, sizeof(out)) == CSG_VFS_ERR_EACCES);

    /* Non-absolute rejected by canonicalize */
    CHECK(csg_vfs_canonicalize("relative/path", out, sizeof(out)) == CSG_VFS_ERR_EINVAL);
    CHECK(csg_vfs_canonicalize("", out, sizeof(out)) == CSG_VFS_ERR_EINVAL);

    /* Overlong path rejected */
    memset(overlong, 'a', sizeof(overlong));
    overlong[0] = '/';
    overlong[sizeof(overlong) - 1u] = '\0';
    CHECK(csg_vfs_canonicalize(overlong, out, sizeof(out)) == CSG_VFS_ERR_ENAMETOOLONG);

    /* Overlong component rejected */
    memset(overlong_seg, 'x', sizeof(overlong_seg));
    overlong_seg[0] = '/';
    overlong_seg[sizeof(overlong_seg) - 1u] = '\0';
    CHECK(csg_vfs_canonicalize(overlong_seg, out, sizeof(out)) == CSG_VFS_ERR_ENAMETOOLONG);

    /* Strict canonical validator rejects double slashes, dot segments, trailing slashes */
    CHECK(csg_vfs_is_canonical_path("/") == true);
    CHECK(csg_vfs_is_canonical_path("/home/user") == true);
    CHECK(csg_vfs_is_canonical_path("/home//user") == false);
    CHECK(csg_vfs_is_canonical_path("/home/./user") == false);
    CHECK(csg_vfs_is_canonical_path("/home/../user") == false);
    CHECK(csg_vfs_is_canonical_path("/home/user/") == false);
    CHECK(csg_vfs_is_canonical_path("home/user") == false);
    CHECK(csg_vfs_is_canonical_path("") == false);

    /* Prefix confusion prevented */
    CHECK(csg_vfs_path_is_within("/home/user", "/home/user") == true);
    CHECK(csg_vfs_path_is_within("/home/user/docs", "/home/user") == true);
    CHECK(csg_vfs_path_is_within("/home/user2", "/home/user") == false);
    CHECK(csg_vfs_path_is_within("/home/user2/docs", "/home/user") == false);
    CHECK(csg_vfs_path_is_within("/etc/passwd", "/") == true);
}

static void test_crud_and_metadata(void) {
    csg_dusk_vfs_t vfs;
    uint64_t t = 1000u;
    csg_vfs_config_t cfg;
    csg_vfs_stat_t st;
    csg_vfs_dirent_t *entries = NULL;
    size_t count = 0;
    char *text = NULL;
    uint8_t *bin = NULL;
    size_t len = 0;
    const uint8_t raw_bytes[] = {0x00, 0x01, 0x02, 0xff, 0xfe, 0x7f};

    memset(&cfg, 0, sizeof(cfg));
    cfg.clock_fn = fake_clock;
    cfg.clock_ctx = &t;

    CHECK(csg_vfs_init_ex(&vfs, &cfg) == CSG_VFS_OK);
    CHECK(csg_vfs_is_dir(&vfs, "/") == true);
    CHECK(csg_vfs_exists(&vfs, "/missing") == false);

    CHECK(csg_vfs_mkdir_p(&vfs, "/home/user/project/src", 0750u) == CSG_VFS_OK);
    CHECK(csg_vfs_is_dir(&vfs, "/home/user/project/src") == true);
    CHECK(csg_vfs_mkdir(&vfs, "/home/user/project/src", 0755u) == CSG_VFS_ERR_EEXIST);
    CHECK(csg_vfs_mkdir(&vfs, "/no/such/parent/dir", 0755u) == CSG_VFS_ERR_ENOENT);

    CHECK(csg_vfs_write_file(&vfs, "/home/user/project/src/main.c", "hello", 5u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_append_file(&vfs, "/home/user/project/src/main.c", " world", 6u) == CSG_VFS_OK);
    CHECK(csg_vfs_is_file(&vfs, "/home/user/project/src/main.c") == true);

    CHECK(csg_vfs_read_file_text(&vfs, "/home/user/project/src/main.c", &text, &len) == CSG_VFS_OK);
    CHECK(len == 11u);
    CHECK(strcmp(text, "hello world") == 0);
    free(text);

    /* Binary safety (embedded NUL) */
    CHECK(csg_vfs_write_file(&vfs, "/home/user/blob.bin", raw_bytes, sizeof(raw_bytes), 0600u) == CSG_VFS_OK);
    CHECK(csg_vfs_read_file(&vfs, "/home/user/blob.bin", &bin, &len) == CSG_VFS_OK);
    CHECK(len == sizeof(raw_bytes));
    CHECK(memcmp(bin, raw_bytes, sizeof(raw_bytes)) == 0);
    free(bin);

    /* Metadata: chmod, chown, utimes */
    CHECK(csg_vfs_chmod(&vfs, "/home/user/project/src/main.c", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_chown(&vfs, "/home/user/project/src/main.c", 42u, 99u) == CSG_VFS_OK);
    CHECK(csg_vfs_utimes(&vfs, "/home/user/project/src/main.c", 5000u, 6000u) == CSG_VFS_OK);
    CHECK(csg_vfs_stat(&vfs, "/home/user/project/src/main.c", &st) == CSG_VFS_OK);
    CHECK((st.mode & CSG_VFS_PERM_MASK) == 0755u);
    CHECK(st.uid == 42u && st.gid == 99u);
    CHECK(st.atime_ms == 5000u && st.mtime_ms == 6000u);
    CHECK(st.is_file == true && st.is_dir == false && st.is_symlink == false);

    /* Copy and rename */
    CHECK(csg_vfs_copy(&vfs, "/home/user/project/src/main.c", "/home/user/copy.c") == CSG_VFS_OK);
    CHECK(csg_vfs_exists(&vfs, "/home/user/copy.c") == true);
    CHECK(csg_vfs_rename(&vfs, "/home/user/copy.c", "/home/user/moved.c") == CSG_VFS_OK);
    CHECK(csg_vfs_exists(&vfs, "/home/user/copy.c") == false);
    CHECK(csg_vfs_exists(&vfs, "/home/user/moved.c") == true);

    /* cwd relative ops */
    CHECK(csg_vfs_set_cwd(&vfs, "/home/user") == CSG_VFS_OK);
    CHECK(strcmp(csg_vfs_get_cwd(&vfs), "/home/user") == 0);
    CHECK(csg_vfs_exists(&vfs, "moved.c") == true);

    /* readdir sorted */
    CHECK(csg_vfs_readdir(&vfs, "/home/user", &entries, &count) == CSG_VFS_OK);
    CHECK(count == 3u);
    CHECK(strcmp(entries[0].name, "blob.bin") == 0);
    CHECK(strcmp(entries[1].name, "moved.c") == 0);
    CHECK(strcmp(entries[2].name, "project") == 0 && entries[2].is_dir);
    csg_vfs_readdir_free(entries);

    /* rmdir non-empty fails; unlink/rm_rf work */
    CHECK(csg_vfs_rmdir(&vfs, "/home/user/project") == CSG_VFS_ERR_ENOTEMPTY);
    CHECK(csg_vfs_unlink(&vfs, "/home/user/project") == CSG_VFS_ERR_EISDIR);
    CHECK(csg_vfs_unlink(&vfs, "/home/user/moved.c") == CSG_VFS_OK);
    CHECK(csg_vfs_rm_rf(&vfs, "/home/user/project") == CSG_VFS_OK);
    CHECK(csg_vfs_exists(&vfs, "/home/user/project") == false);

    /* Error on directory read */
    CHECK(csg_vfs_read_file_text(&vfs, "/home/user", &text, &len) == CSG_VFS_ERR_EISDIR);

    csg_vfs_free(&vfs);
}

static void test_symlinks_and_eloop(void) {
    csg_dusk_vfs_t vfs;
    csg_vfs_stat_t st;
    char linkbuf[CSG_VFS_PATH_MAX];
    char *text = NULL;
    size_t len = 0;
    unsigned int i;

    CHECK(csg_vfs_init(&vfs) == CSG_VFS_OK);
    CHECK(csg_vfs_mkdir_p(&vfs, "/dir/sub", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/dir/sub/target.txt", "target-data", 11u, 0644u) == CSG_VFS_OK);

    /* Relative symlink */
    CHECK(csg_vfs_symlink(&vfs, "sub/target.txt", "/dir/rel_link") == CSG_VFS_OK);
    CHECK(csg_vfs_is_symlink(&vfs, "/dir/rel_link") == true);
    CHECK(csg_vfs_readlink(&vfs, "/dir/rel_link", linkbuf, sizeof(linkbuf)) == CSG_VFS_OK);
    CHECK(strcmp(linkbuf, "sub/target.txt") == 0);
    CHECK(csg_vfs_read_file_text(&vfs, "/dir/rel_link", &text, &len) == CSG_VFS_OK);
    CHECK(strcmp(text, "target-data") == 0);
    free(text);

    /* realpath follows symlink */
    CHECK(csg_vfs_realpath(&vfs, "/dir/rel_link", linkbuf, sizeof(linkbuf)) == CSG_VFS_OK);
    CHECK(strcmp(linkbuf, "/dir/sub/target.txt") == 0);

    /* lstat vs stat */
    CHECK(csg_vfs_lstat(&vfs, "/dir/rel_link", &st) == CSG_VFS_OK);
    CHECK(st.is_symlink == true);
    CHECK(csg_vfs_stat(&vfs, "/dir/rel_link", &st) == CSG_VFS_OK);
    CHECK(st.is_file == true && st.size == 11u);

    /* Dangling symlink */
    CHECK(csg_vfs_symlink(&vfs, "/does/not/exist", "/dir/dangling") == CSG_VFS_OK);
    CHECK(csg_vfs_lstat(&vfs, "/dir/dangling", &st) == CSG_VFS_OK);
    CHECK(st.is_symlink == true);
    CHECK(csg_vfs_stat(&vfs, "/dir/dangling", &st) == CSG_VFS_ERR_ENOENT);

    /* Self-loop and mutual loop => ELOOP */
    CHECK(csg_vfs_symlink(&vfs, "/dir/self", "/dir/self") == CSG_VFS_OK);
    CHECK(csg_vfs_stat(&vfs, "/dir/self", &st) == CSG_VFS_ERR_ELOOP);
    CHECK(csg_vfs_symlink(&vfs, "/dir/b", "/dir/a") == CSG_VFS_OK);
    CHECK(csg_vfs_symlink(&vfs, "/dir/a", "/dir/b") == CSG_VFS_OK);
    CHECK(csg_vfs_read_file_text(&vfs, "/dir/a", &text, &len) == CSG_VFS_ERR_ELOOP);

    /* Exact ELOOP hop limit (40 succeeds, 41 fails) */
    CHECK(csg_vfs_mkdir_p(&vfs, "/hops", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/hops/h0", "end", 3u, 0644u) == CSG_VFS_OK);
    for (i = 1u; i <= CSG_VFS_MAX_LINK_HOPS + 1u; i++) {
        char src[64], dst[64];
        snprintf(src, sizeof(src), "/hops/h%u", i - 1u);
        snprintf(dst, sizeof(dst), "/hops/h%u", i);
        CHECK(csg_vfs_symlink(&vfs, src, dst) == CSG_VFS_OK);
    }
    {
        char ok_path[64], fail_path[64];
        snprintf(ok_path, sizeof(ok_path), "/hops/h%u", CSG_VFS_MAX_LINK_HOPS);
        snprintf(fail_path, sizeof(fail_path), "/hops/h%u", CSG_VFS_MAX_LINK_HOPS + 1u);
        CHECK(csg_vfs_read_file_text(&vfs, ok_path, &text, &len) == CSG_VFS_OK);
        CHECK(strcmp(text, "end") == 0);
        free(text);
        CHECK(csg_vfs_read_file_text(&vfs, fail_path, &text, &len) == CSG_VFS_ERR_ELOOP);
    }

    csg_vfs_free(&vfs);
}

static void test_cow_overlay_and_whiteouts(void) {
    csg_dusk_vfs_t lower, upper, nested;
    csg_vfs_dirent_t *entries = NULL;
    size_t count = 0;
    char *text = NULL;
    size_t len = 0;

    CHECK(csg_vfs_init(&lower) == CSG_VFS_OK);
    CHECK(csg_vfs_mkdir_p(&lower, "/etc", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_mkdir_p(&lower, "/dir", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&lower, "/etc/conf", "base-conf", 9u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&lower, "/etc/remove_me", "gone", 4u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&lower, "/dir/old_child", "old", 3u, 0644u) == CSG_VFS_OK);

    CHECK(csg_vfs_init_overlay(&upper, &lower, NULL) == CSG_VFS_OK);
    CHECK(csg_vfs_overlay_has_changes(&upper) == false);

    /* Upper reads lower */
    CHECK(csg_vfs_read_file_text(&upper, "/etc/conf", &text, &len) == CSG_VFS_OK);
    CHECK(strcmp(text, "base-conf") == 0);
    free(text);

    /* Upper writes never mutate lower */
    CHECK(csg_vfs_write_file(&upper, "/etc/conf", "sandbox-conf", 12u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_append_file(&upper, "/etc/conf", "!", 1u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&upper, "/etc/new_file", "added", 5u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_unlink(&upper, "/etc/remove_me") == CSG_VFS_OK);
    CHECK(csg_vfs_overlay_is_whiteout(&upper, "/etc/remove_me") == true);
    CHECK(csg_vfs_exists(&upper, "/etc/remove_me") == false);

    /* Verify lower is completely untouched */
    CHECK(csg_vfs_read_file_text(&lower, "/etc/conf", &text, &len) == CSG_VFS_OK);
    CHECK(strcmp(text, "base-conf") == 0);
    free(text);
    CHECK(csg_vfs_exists(&lower, "/etc/remove_me") == true);
    CHECK(csg_vfs_exists(&lower, "/etc/new_file") == false);

    /* readdir merges lower + upper and excludes whiteouts */
    CHECK(csg_vfs_readdir(&upper, "/etc", &entries, &count) == CSG_VFS_OK);
    CHECK(count == 2u);
    CHECK(strcmp(entries[0].name, "conf") == 0);
    CHECK(strcmp(entries[1].name, "new_file") == 0);
    csg_vfs_readdir_free(entries);

    /* Recreating a deleted dir makes it opaque (old lower children stay hidden) */
    CHECK(csg_vfs_rm_rf(&upper, "/dir") == CSG_VFS_OK);
    CHECK(csg_vfs_exists(&upper, "/dir") == false);
    CHECK(csg_vfs_mkdir(&upper, "/dir", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_exists(&upper, "/dir/old_child") == false);
    CHECK(csg_vfs_write_file(&upper, "/dir/new_child", "new", 3u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_readdir(&upper, "/dir", &entries, &count) == CSG_VFS_OK);
    CHECK(count == 1u && strcmp(entries[0].name, "new_child") == 0);
    csg_vfs_readdir_free(entries);

    /* Nested overlay check */
    CHECK(csg_vfs_init_overlay(&nested, &upper, NULL) == CSG_VFS_OK);
    CHECK(csg_vfs_read_file_text(&nested, "/etc/conf", &text, &len) == CSG_VFS_OK);
    CHECK(strcmp(text, "sandbox-conf!") == 0);
    free(text);
    CHECK(csg_vfs_exists(&nested, "/etc/remove_me") == false);
    csg_vfs_free(&nested);

    /* Discard restores exact lower view */
    CHECK(csg_vfs_overlay_discard(&upper) == CSG_VFS_OK);
    CHECK(csg_vfs_overlay_has_changes(&upper) == false);
    CHECK(csg_vfs_read_file_text(&upper, "/etc/conf", &text, &len) == CSG_VFS_OK);
    CHECK(strcmp(text, "base-conf") == 0);
    free(text);
    CHECK(csg_vfs_exists(&upper, "/etc/remove_me") == true);
    CHECK(csg_vfs_exists(&upper, "/dir/old_child") == true);

    /* Re-apply changes and commit to lower */
    CHECK(csg_vfs_write_file(&upper, "/etc/conf", "committed", 9u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_unlink(&upper, "/etc/remove_me") == CSG_VFS_OK);
    CHECK(csg_vfs_rm_rf(&upper, "/dir") == CSG_VFS_OK);
    CHECK(csg_vfs_mkdir(&upper, "/dir", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&upper, "/dir/final", "ok", 2u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_overlay_commit(&upper, &lower) == CSG_VFS_OK);
    CHECK(csg_vfs_overlay_upper_count(&upper) == 0u);

    CHECK(csg_vfs_read_file_text(&lower, "/etc/conf", &text, &len) == CSG_VFS_OK);
    CHECK(strcmp(text, "committed") == 0);
    free(text);
    CHECK(csg_vfs_exists(&lower, "/etc/remove_me") == false);
    CHECK(csg_vfs_exists(&lower, "/dir/old_child") == false);
    CHECK(csg_vfs_exists(&lower, "/dir/final") == true);

    /* Atomic commit failure: quota exceeded must leave target_lower untouched. */
    {
        csg_dusk_vfs_t qlower, qupper;
        csg_vfs_config_t qcfg;
        memset(&qcfg, 0, sizeof(qcfg));
        qcfg.max_bytes = 4u;
        CHECK(csg_vfs_init_ex(&qlower, &qcfg) == CSG_VFS_OK);
        CHECK(csg_vfs_write_file(&qlower, "/a", "x", 1u, 0644u) == CSG_VFS_OK);
        CHECK(csg_vfs_init_overlay(&qupper, &qlower, NULL) == CSG_VFS_OK);
        CHECK(csg_vfs_unlink(&qupper, "/a") == CSG_VFS_OK);
        CHECK(csg_vfs_write_file(&qupper, "/big", "0123456789", 10u, 0644u) == CSG_VFS_OK);
        CHECK(csg_vfs_overlay_commit(&qupper, &qlower) == CSG_VFS_ERR_ENOSPC);
        CHECK(csg_vfs_exists(&qlower, "/a") == true);
        CHECK(csg_vfs_exists(&qlower, "/big") == false);
        csg_vfs_free(&qupper);
        csg_vfs_free(&qlower);
    }

    csg_vfs_free(&upper);
    csg_vfs_free(&lower);
}

typedef struct {
    const char *whitelist;
    const char *blacklist;
    const char *readonly_dir;
    uint32_t denials;
} test_policy_ctx_t;

static int test_firejail_policy(void *ctx,
                                const char *canon_path,
                                uint32_t access_flags) {
    test_policy_ctx_t *p = (test_policy_ctx_t *)ctx;
    if (p->blacklist && csg_vfs_path_is_within(canon_path, p->blacklist)) {
        p->denials++;
        return CSG_VFS_ERR_EACCES;
    }
    if (p->readonly_dir &&
        csg_vfs_path_is_within(canon_path, p->readonly_dir) &&
        (access_flags & (CSG_VFS_ACCESS_WRITE | CSG_VFS_ACCESS_CREATE | CSG_VFS_ACCESS_DELETE))) {
        p->denials++;
        return CSG_VFS_ERR_EROFS;
    }
    if (p->whitelist &&
        !csg_vfs_path_is_within(canon_path, p->whitelist) &&
        strcmp(canon_path, "/") != 0) {
        p->denials++;
        return CSG_VFS_ERR_EACCES;
    }
    return CSG_VFS_OK;
}

static void test_policy_hook(void) {
    csg_dusk_vfs_t vfs;
    test_policy_ctx_t pol;
    char *text = NULL;
    size_t len = 0;

    CHECK(csg_vfs_init(&vfs) == CSG_VFS_OK);
    CHECK(csg_vfs_mkdir_p(&vfs, "/home/user", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_mkdir_p(&vfs, "/home/user2", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_mkdir_p(&vfs, "/home/user/ro", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_mkdir_p(&vfs, "/home/user/secret", 0755u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/home/user/ok.txt", "yes", 3u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/home/user/ro/cfg", "ro", 2u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/home/user/secret/key", "nope", 4u, 0600u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/home/user2/other", "other", 5u, 0644u) == CSG_VFS_OK);

    memset(&pol, 0, sizeof(pol));
    pol.whitelist = "/home/user";
    pol.blacklist = "/home/user/secret";
    pol.readonly_dir = "/home/user/ro";
    CHECK(csg_vfs_set_policy(&vfs, test_firejail_policy, &pol) == CSG_VFS_OK);

    /* Allowed path */
    CHECK(csg_vfs_read_file_text(&vfs, "/home/user/ok.txt", &text, &len) == CSG_VFS_OK);
    free(text);

    /* Prefix confusion blocked (/home/user2 is NOT within /home/user) */
    CHECK(csg_vfs_read_file_text(&vfs, "/home/user2/other", &text, &len) == CSG_VFS_ERR_EACCES);

    /* Blacklist blocks read, write, symlink bypass */
    CHECK(csg_vfs_read_file_text(&vfs, "/home/user/secret/key", &text, &len) == CSG_VFS_ERR_EACCES);
    CHECK(csg_vfs_write_file(&vfs, "/home/user/secret/key", "x", 1u, 0600u) == CSG_VFS_ERR_EACCES);
    CHECK(csg_vfs_unlink(&vfs, "/home/user/secret/key") == CSG_VFS_ERR_EACCES);

    /* Read-only dir allows read, blocks write/create/delete/chmod */
    CHECK(csg_vfs_read_file_text(&vfs, "/home/user/ro/cfg", &text, &len) == CSG_VFS_OK);
    free(text);
    CHECK(csg_vfs_write_file(&vfs, "/home/user/ro/cfg", "mut", 3u, 0644u) == CSG_VFS_ERR_EROFS);
    CHECK(csg_vfs_chmod(&vfs, "/home/user/ro/cfg", 0777u) == CSG_VFS_ERR_EROFS);
    CHECK(csg_vfs_unlink(&vfs, "/home/user/ro/cfg") == CSG_VFS_ERR_EROFS);

    /* Symlink pointing into blacklisted dir is blocked after resolution */
    CHECK(csg_vfs_symlink(&vfs, "/home/user/secret/key", "/home/user/evil_link") == CSG_VFS_OK);
    CHECK(csg_vfs_read_file_text(&vfs, "/home/user/evil_link", &text, &len) == CSG_VFS_ERR_EACCES);

    CHECK(pol.denials >= 7u);

    /* Global read-only flag */
    CHECK(csg_vfs_set_policy(&vfs, NULL, NULL) == CSG_VFS_OK);
    CHECK(csg_vfs_set_read_only(&vfs, true) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/home/user/ok.txt", "no", 2u, 0644u) == CSG_VFS_ERR_EROFS);
    CHECK(csg_vfs_mkdir(&vfs, "/home/user/newdir", 0755u) == CSG_VFS_ERR_EROFS);

    csg_vfs_free(&vfs);
}

static void test_quotas(void) {
    csg_dusk_vfs_t vfs;
    csg_vfs_config_t cfg;
    csg_vfs_usage_t u;

    memset(&cfg, 0, sizeof(cfg));
    cfg.max_bytes = 10u;
    cfg.max_inodes = 2u;

    CHECK(csg_vfs_init_ex(&vfs, &cfg) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/f1", "123456", 6u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/f2", "12345", 5u, 0644u) == CSG_VFS_ERR_ENOSPC);
    CHECK(csg_vfs_write_file(&vfs, "/f2", "1234", 4u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_usage(&vfs, &u) == CSG_VFS_OK);
    CHECK(u.used_bytes == 10u && u.used_inodes == 2u);

    /* Inode quota */
    CHECK(csg_vfs_write_file(&vfs, "/f3", "", 0u, 0644u) == CSG_VFS_ERR_ENOSPC);

    /* Shrink frees bytes; unlink frees inode */
    CHECK(csg_vfs_write_file(&vfs, "/f1", "1", 1u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_append_file(&vfs, "/f1", "23", 2u) == CSG_VFS_OK);
    CHECK(csg_vfs_unlink(&vfs, "/f2") == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&vfs, "/f3", "abcdefg", 7u, 0644u) == CSG_VFS_OK);
    CHECK(csg_vfs_usage(&vfs, &u) == CSG_VFS_OK);
    CHECK(u.used_bytes == 10u && u.used_inodes == 2u);

    csg_vfs_free(&vfs);
}

static void test_snapshots(void) {
    csg_dusk_vfs_t src, dst;
    uint8_t *snap1 = NULL, *snap2 = NULL, *bad = NULL;
    size_t len1 = 0, len2 = 0;
    char *text = NULL;
    size_t tlen = 0;
    char linkbuf[CSG_VFS_PATH_MAX];
    csg_vfs_stat_t st;
    uint64_t t = 500u;
    csg_vfs_config_t cfg;

    memset(&cfg, 0, sizeof(cfg));
    cfg.clock_fn = fake_clock;
    cfg.clock_ctx = &t;

    CHECK(csg_vfs_init_ex(&src, &cfg) == CSG_VFS_OK);
    CHECK(csg_vfs_mkdir_p(&src, "/a/b", 0750u) == CSG_VFS_OK);
    CHECK(csg_vfs_write_file(&src, "/a/b/file.txt", "snapshot-payload", 16u, 0600u) == CSG_VFS_OK);
    CHECK(csg_vfs_chown(&src, "/a/b/file.txt", 77u, 88u) == CSG_VFS_OK);
    CHECK(csg_vfs_symlink(&src, "/a/b/file.txt", "/a/link") == CSG_VFS_OK);

    /* Deterministic export */
    CHECK(csg_vfs_export_snapshot(&src, &snap1, &len1) == CSG_VFS_OK);
    CHECK(csg_vfs_export_snapshot(&src, &snap2, &len2) == CSG_VFS_OK);
    CHECK(len1 == len2 && memcmp(snap1, snap2, len1) == 0);
    free(snap2);

    /* Clean round-trip import */
    CHECK(csg_vfs_init(&dst) == CSG_VFS_OK);
    CHECK(csg_vfs_import_snapshot(&dst, snap1, len1) == CSG_VFS_OK);
    CHECK(csg_vfs_read_file_text(&dst, "/a/b/file.txt", &text, &tlen) == CSG_VFS_OK);
    CHECK(tlen == 16u && strcmp(text, "snapshot-payload") == 0);
    free(text);
    CHECK(csg_vfs_stat(&dst, "/a/b/file.txt", &st) == CSG_VFS_OK);
    CHECK((st.mode & CSG_VFS_PERM_MASK) == 0600u);
    CHECK(st.uid == 77u && st.gid == 88u);
    CHECK(csg_vfs_readlink(&dst, "/a/link", linkbuf, sizeof(linkbuf)) == CSG_VFS_OK);
    CHECK(strcmp(linkbuf, "/a/b/file.txt") == 0);

    /* Corruption tests: destination must remain intact after every rejection */
    CHECK(csg_vfs_import_snapshot(&dst, snap1, 10u) == CSG_VFS_ERR_CORRUPT);
    CHECK(csg_vfs_import_snapshot(&dst, snap1, len1 - 1u) == CSG_VFS_ERR_CORRUPT);

    bad = (uint8_t *)malloc(len1 + 1u);
    CHECK(bad != NULL);
    if (bad) {
        /* Bad magic */
        memcpy(bad, snap1, len1);
        bad[0] ^= 0xffu;
        CHECK(csg_vfs_import_snapshot(&dst, bad, len1) == CSG_VFS_ERR_CORRUPT);

        /* Bad version */
        memcpy(bad, snap1, len1);
        bad[8] = 99u;
        CHECK(csg_vfs_import_snapshot(&dst, bad, len1) == CSG_VFS_ERR_CORRUPT);

        /* Payload bit flip (CRC failure) */
        memcpy(bad, snap1, len1);
        bad[len1 / 2u] ^= 0x01u;
        CHECK(csg_vfs_import_snapshot(&dst, bad, len1) == CSG_VFS_ERR_CORRUPT);

        /* Trailing extra byte */
        memcpy(bad, snap1, len1);
        bad[len1] = 0x42u;
        CHECK(csg_vfs_import_snapshot(&dst, bad, len1 + 1u) == CSG_VFS_ERR_CORRUPT);

        free(bad);
    }

    /* Verify dst still untouched after failed imports */
    CHECK(csg_vfs_exists(&dst, "/a/b/file.txt") == true);

    free(snap1);
    csg_vfs_free(&dst);
    csg_vfs_free(&src);
}

int main(void) {
    test_path_hardening();
    test_crud_and_metadata();
    test_symlinks_and_eloop();
    test_cow_overlay_and_whiteouts();
    test_policy_hook();
    test_quotas();
    test_snapshots();

    printf("test_dusk_vfs: %d checks, %d failed\n", g_tests_run, g_tests_failed);
    return g_tests_failed == 0 ? 0 : 1;
}
