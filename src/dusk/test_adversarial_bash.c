/*
 * test_adversarial_bash.c - Adversarial security, DoS, UB, and VFS fuzz suite
 * for csg_bash, csg_coreutils, and csg_git_vfs.
 *
 * Build:
 *   clang -std=c11 -O1 -g -Wall -Wextra -Werror -Wpedantic \
 *     -fsanitize=address,undefined -Isrc/dusk \
 *     src/dusk/test_adversarial_bash.c src/dusk/csg_bash_lex.c \
 *     src/dusk/csg_bash_parse.c src/dusk/csg_bash_eval.c \
 *     src/dusk/csg_coreutils.c src/dusk/csg_git_vfs.c \
 *     src/dusk/csg_dusk_vfs.c -o /tmp/test_adversarial_bash
 * Run:
 *   timeout 15 /tmp/test_adversarial_bash
 */
#include "csg_bash.h"
#include "csg_coreutils.h"
#include "csg_dusk_vfs.h"
#include "csg_git_vfs.h"

#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int g_pass = 0;
static int g_fail = 0;

static void check(const char *name, bool cond, const char *detail) {
    if (cond) {
        g_pass++;
    } else {
        g_fail++;
        fprintf(stderr, "FAIL [%s]: %s\n", name, detail ? detail : "assertion failed");
    }
}

static char *repeat_str(const char *s, size_t count) {
    size_t slen = strlen(s);
    size_t total = slen * count;
    char *buf = (char *)malloc(total + 1);
    if (!buf) return NULL;
    for (size_t i = 0; i < count; i++) {
        memcpy(buf + i * slen, s, slen);
    }
    buf[total] = '\0';
    return buf;
}

static csg_bash_t *make_shell(csg_dusk_vfs_t *vfs, csg_coreutils_ctx *cu) {
    memset(vfs, 0, sizeof(*vfs));
    if (csg_vfs_init(vfs) != CSG_VFS_OK) {
        fprintf(stderr, "FATAL: csg_vfs_init failed\n");
        exit(1);
    }
    csg_vfs_mkdir_p(vfs, "/home/user/repo", CSG_VFS_DEFAULT_DIR_MODE);
    memset(cu, 0, sizeof(*cu));
    cu->vfs = vfs;
    cu->now_sec = 1700000000u;
    cu->username = "user";
    cu->uid = 1000;
    cu->gid = 1000;

    csg_bash_t *sh = csg_bash_create(vfs);
    if (!sh) {
        fprintf(stderr, "FATAL: csg_bash_create failed\n");
        exit(1);
    }
    csg_bash_set_cmd_handler(sh, csg_coreutils_dispatch, cu);
    csg_bash_set_cwd(sh, "/home/user/repo");
    return sh;
}

static void run_script(csg_bash_t *sh, const char *script, csg_bash_result_t *r) {
    memset(r, 0, sizeof(*r));
    (void)csg_bash_exec(sh, script, r);
}

static int run_cu(csg_coreutils_ctx *cu, const char *cwd,
                  const char *stdin_buf, size_t stdin_len,
                  int argc, const char *const *argv,
                  char **out_buf, size_t *out_len,
                  char **err_buf, size_t *err_len) {
    *out_buf = NULL;
    *out_len = 0;
    *err_buf = NULL;
    *err_len = 0;
    return csg_coreutils_dispatch(cu, argc, argv, stdin_buf, stdin_len,
                                  out_buf, out_len, err_buf, err_len,
                                  cwd, NULL, NULL, 0);
}

/* ------------------------------------------------------------------------- */
/* 1. DoS / Bombs                                                            */
/* ------------------------------------------------------------------------- */
static void test_dos_bombs(void) {
    csg_dusk_vfs_t vfs;
    csg_coreutils_ctx cu;
    csg_bash_t *sh = make_shell(&vfs, &cu);
    csg_bash_result_t r;

    /* 1a. Deep AST nesting (subshells) */
    {
        char *open = repeat_str("(", 200);
        char *close = repeat_str(")", 200);
        size_t len = strlen(open) + 6 + strlen(close) + 1;
        char *script = (char *)malloc(len);
        snprintf(script, len, "%secho x%s", open, close);
        run_script(sh, script, &r);
        check("dos_deep_subshell_ast", r.exit_code != 0 || r.limit_hit,
              "expected nonzero exit or limit_hit for 200-deep subshells");
        csg_bash_result_free(&r);
        free(open);
        free(close);
        free(script);
    }

    /* 1b. Deep brace group nesting */
    {
        char *open = repeat_str("{ ", 200);
        char *close = repeat_str("; }", 200);
        size_t len = strlen(open) + 6 + strlen(close) + 1;
        char *script = (char *)malloc(len);
        snprintf(script, len, "%secho x%s", open, close);
        run_script(sh, script, &r);
        check("dos_deep_brace_ast", r.exit_code != 0 || r.limit_hit,
              "expected nonzero exit or limit_hit for 200-deep braces");
        csg_bash_result_free(&r);
        free(open);
        free(close);
        free(script);
    }

    /* 1c. Infinite while true loop */
    {
        run_script(sh, "i=0; while true; do i=$((i+1)); done", &r);
        check("dos_infinite_while", r.limit_hit || r.exit_code != 0,
              "expected limit_hit or nonzero exit on while true");
        csg_bash_result_free(&r);
    }

    /* 1d. Infinite until false loop */
    {
        run_script(sh, "until false; do :; done", &r);
        check("dos_infinite_until", r.limit_hit || r.exit_code != 0,
              "expected limit_hit or nonzero exit on until false");
        csg_bash_result_free(&r);
    }

    /* 1e. Recursive function bomb */
    {
        run_script(sh, "f(){ f; }; f", &r);
        check("dos_recursive_func", r.limit_hit || r.exit_code != 0,
              "expected limit_hit or nonzero exit on recursive function");
        csg_bash_result_free(&r);
    }

    /* 1f. Mutual recursion bomb */
    {
        run_script(sh, "a(){ b; }; b(){ a; }; a", &r);
        check("dos_mutual_recursion", r.limit_hit || r.exit_code != 0,
              "expected limit_hit or nonzero exit on mutual recursion");
        csg_bash_result_free(&r);
    }

    /* 1g. Nested $(...) command substitution bomb */
    {
        char *open = repeat_str("$(echo ", 40);
        char *close = repeat_str(")", 40);
        size_t len = strlen(open) + 2 + strlen(close) + 6;
        char *script = (char *)malloc(len);
        snprintf(script, len, "echo %sx%s", open, close);
        run_script(sh, script, &r);
        check("dos_nested_cmdsub", r.limit_hit || r.exit_code != 0 || r.stdout_len < 1024,
              "expected nested cmdsub bomb to be bounded");
        csg_bash_result_free(&r);
        free(open);
        free(close);
        free(script);
    }

    /* 1h. Output amplification bomb (exponential doubling via var) */
    {
        csg_bash_limits_t lim;
        csg_bash_limits_default(&lim);
        lim.max_output_bytes = 65536;
        csg_bash_set_limits(sh, &lim);
        run_script(sh, "s=aaaaaaaa; for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20; do s=\"$s$s\"; done; echo \"$s\"", &r);
        check("dos_output_amp", r.stdout_len <= 65536 || r.limit_hit,
              "expected output amplification to be bounded");
        csg_bash_result_free(&r);
        csg_bash_limits_default(&lim);
        csg_bash_set_limits(sh, &lim);
    }

    /* 1i. Huge seq + signed overflow in seq */
    {
        const char *argv1[] = { "seq", "1", "999999999999" };
        char *out = NULL, *err = NULL;
        size_t out_len = 0, err_len = 0;
        int rc = run_cu(&cu, "/", NULL, 0, 3, argv1, &out, &out_len, &err, &err_len);
        check("dos_seq_huge_bounded", rc == 0 && out_len > 0 && out_len < 2 * 1024 * 1024,
              "expected seq 1 999999999999 to be capped");
        free(out);
        free(err);

        /* Signed overflow trigger: first = LONG_MAX, step = 1, last = LONG_MAX */
        const char *argv2[] = { "seq", "9223372036854775807", "1", "9223372036854775807" };
        rc = run_cu(&cu, "/", NULL, 0, 4, argv2, &out, &out_len, &err, &err_len);
        check("dos_seq_long_max_step", rc == 0, "expected seq at LONG_MAX not to trigger UB/hang");
        free(out);
        free(err);

        /* Negative overflow trigger: first = LONG_MIN, step = -1, last = LONG_MIN */
        const char *argv3[] = { "seq", "-9223372036854775808", "-1", "-9223372036854775808" };
        rc = run_cu(&cu, "/", NULL, 0, 4, argv3, &out, &out_len, &err, &err_len);
        check("dos_seq_long_min_step", rc == 0, "expected seq at LONG_MIN not to trigger UB/hang");
        free(out);
        free(err);

        /* Zero step */
        const char *argv4[] = { "seq", "1", "0", "5" };
        rc = run_cu(&cu, "/", NULL, 0, 4, argv4, &out, &out_len, &err, &err_len);
        check("dos_seq_zero_step", rc != 0, "expected seq with zero step to fail");
        free(out);
        free(err);
    }

    csg_bash_destroy(sh);
    csg_vfs_free(&vfs);
}

/* ------------------------------------------------------------------------- */
/* 2. Arithmetic safety (UBSan clean)                                        */
/* ------------------------------------------------------------------------- */
static void test_arithmetic_safety(void) {
    csg_dusk_vfs_t vfs;
    csg_coreutils_ctx cu;
    csg_bash_t *sh = make_shell(&vfs, &cu);
    csg_bash_result_t r;

    const char *cases[] = {
        "echo $((1 / 0))",
        "echo $((1 % 0))",
        "echo $((0 / 0))",
        "echo $((0 % 0))",
        "echo $((-9223372036854775808 / -1))",
        "echo $((-9223372036854775808 % -1))",
        "x=-9223372036854775808; echo $((x / -1))",
        "x=-9223372036854775808; echo $((x % -1))",
        "echo $((1 << 63))",
        "echo $((1 << 64))",
        "echo $((1 << -1))",
        "echo $((-1 << 1))",
        "echo $((1 >> 64))",
        "echo $((1 >> -1))",
        "echo $((-1 >> 1))",
        "echo $((9223372036854775807 + 1))",
        "echo $((-9223372036854775808 - 1))",
        "echo $((-9223372036854775808 * -1))",
        "echo $((9223372036854775807 * 9223372036854775807))",
        "echo $(( ))",
        "echo $(())",
        "echo $((1 + ))",
        "echo $(((1)))",
        "x=9223372036854775807; echo $((x++))",
        "x=-9223372036854775808; echo $((x--))",
        "x=9223372036854775807; echo $((++x))",
        "x=-9223372036854775808; echo $((--x))",
    };

    for (size_t i = 0; i < sizeof(cases) / sizeof(cases[0]); i++) {
        run_script(sh, cases[i], &r);
        /* Must survive cleanly without crash/UB/hang. */
        check("arith_no_ub", true, cases[i]);
        csg_bash_result_free(&r);
    }

    /* Deeply nested arithmetic parentheses */
    {
        char *open = repeat_str("(", 120);
        char *close = repeat_str(")", 120);
        size_t len = strlen(open) + strlen(close) + 16;
        char *script = (char *)malloc(len);
        snprintf(script, len, "echo $((%s1%s))", open, close);
        run_script(sh, script, &r);
        check("arith_deep_parens", true, "deeply nested arithmetic parens");
        csg_bash_result_free(&r);
        free(open);
        free(close);
        free(script);
    }

    /* Deep unary prefix chain */
    {
        char *bangs = repeat_str("!", 120);
        size_t len = strlen(bangs) + 16;
        char *script = (char *)malloc(len);
        snprintf(script, len, "echo $((%s1))", bangs);
        run_script(sh, script, &r);
        check("arith_deep_unary", true, "deeply nested unary ops");
        csg_bash_result_free(&r);
        free(bangs);
        free(script);
    }

    csg_bash_destroy(sh);
    csg_vfs_free(&vfs);
}

/* ------------------------------------------------------------------------- */
/* 3. Expansion / Parser Injection & Memory Safety                           */
/* ------------------------------------------------------------------------- */
static void test_parser_and_coreutils_safety(void) {
    csg_dusk_vfs_t vfs;
    csg_coreutils_ctx cu;
    csg_bash_t *sh = make_shell(&vfs, &cu);
    csg_bash_result_t r;

    /* 3a. Unterminated quotes, heredocs, braces, parens, case */
    const char *bad_syntax[] = {
        "echo 'unterminated",
        "echo \"unterminated",
        "echo \\",
        "cat <<EOF\nhello\nno terminator",
        "cat <<-EOF\n\thello",
        "{ echo hi",
        "( echo hi",
        "if true; then echo hi",
        "for i in 1 2; do echo $i",
        "while true; do echo hi",
        "case x in esac",
        "case x in ;; esac",
        "case x in a) ;; esac",
        "echo ${unterminated",
        "echo ${foo:-${bar:-baz",
        "echo $(unterminated",
        "echo `unterminated",
        "echo $((1+2",
        "f() { }",
        "eval",
        "eval ''",
        "eval 'eval \"echo ok\"'",
        "a=b; eval 'eval $a'",
        "alias a='b'; alias b='a'; a",
        "alias loop='loop'; loop",
        "printf '%s %d %x %s\\n' hello 42 255 world",
        "printf '%s%s%s%s%s\\n' a",
        "printf '%999999999s\\n' a",
        "printf '%.999999999s\\n' a",
        "printf '%n\\n' a",
    };
    for (size_t i = 0; i < sizeof(bad_syntax) / sizeof(bad_syntax[0]); i++) {
        run_script(sh, bad_syntax[i], &r);
        check("parser_malformed_survives", true, bad_syntax[i]);
        csg_bash_result_free(&r);
    }

    /* 3b. Nested eval bomb */
    {
        run_script(sh, "x='eval \"$x\"'; eval \"$x\"", &r);
        check("parser_eval_bomb", r.limit_hit || r.exit_code != 0,
              "expected nested eval bomb to stop");
        csg_bash_result_free(&r);
    }

    /* 3c. Huge variable name & value */
    {
        char *vname = repeat_str("A", 8192);
        size_t len = strlen(vname) * 2 + 32;
        char *script = (char *)malloc(len);
        snprintf(script, len, "%s=ok; echo ${%s}", vname, vname);
        run_script(sh, script, &r);
        check("parser_huge_varname", true, "8KB variable name");
        csg_bash_result_free(&r);
        free(vname);
        free(script);
    }

    /* 3d. Embedded NUL bytes in coreutils stdin */
    {
        const char nul_in[] = "abc\0def\nghi\0jkl\n";
        char *out = NULL, *err = NULL;
        size_t out_len = 0, err_len = 0;

        const char *g_argv[] = { "grep", "-E", "a.*c" };
        run_cu(&cu, "/", nul_in, sizeof(nul_in) - 1, 3, g_argv, &out, &out_len, &err, &err_len);
        check("cu_grep_nul_input", true, "grep with embedded NUL");
        free(out); free(err);

        const char *s_argv[] = { "sed", "s/a/X/g" };
        run_cu(&cu, "/", nul_in, sizeof(nul_in) - 1, 2, s_argv, &out, &out_len, &err, &err_len);
        check("cu_sed_nul_input", true, "sed with embedded NUL");
        free(out); free(err);

        const char *b_argv[] = { "base64" };
        run_cu(&cu, "/", nul_in, sizeof(nul_in) - 1, 1, b_argv, &out, &out_len, &err, &err_len);
        check("cu_base64_nul_input", out != NULL && out_len > 0, "base64 with embedded NUL");
        free(out); free(err);

        const char *h_argv[] = { "sha256sum" };
        run_cu(&cu, "/", nul_in, sizeof(nul_in) - 1, 1, h_argv, &out, &out_len, &err, &err_len);
        check("cu_sha256_nul_input", out != NULL && out_len >= 64, "sha256sum with embedded NUL");
        free(out); free(err);
    }

    /* 3e. Regex ReDoS in grep/sed */
    {
        char *aaa = repeat_str("a", 28);
        char *out = NULL, *err = NULL;
        size_t out_len = 0, err_len = 0;
        const char *redos_pat = "(a+)+$";
        const char *g_argv[] = { "grep", "-E", redos_pat };
        char *in_line = (char *)malloc(strlen(aaa) + 4);
        snprintf(in_line, strlen(aaa) + 4, "%sb\n", aaa);
        run_cu(&cu, "/", in_line, strlen(in_line), 3, g_argv, &out, &out_len, &err, &err_len);
        check("cu_grep_redos_bounded", true, "grep ReDoS bounded");
        free(out); free(err);

        const char *sed_pat = "s/(a+)+$/X/g";
        const char *s_argv[] = { "sed", sed_pat };
        run_cu(&cu, "/", in_line, strlen(in_line), 2, s_argv, &out, &out_len, &err, &err_len);
        check("cu_sed_redos_bounded", true, "sed ReDoS bounded");
        free(out); free(err);

        free(aaa);
        free(in_line);
    }

    /* 3f. sed empty pattern on empty line (checks OOB read past NUL) */
    {
        char *out = NULL, *err = NULL;
        size_t out_len = 0, err_len = 0;
        const char *s_argv[] = { "sed", "s//X/g" };
        run_cu(&cu, "/", "\n", 1, 2, s_argv, &out, &out_len, &err, &err_len);
        check("cu_sed_empty_pat_empty_line", true, "sed s//X/g on empty line");
        free(out); free(err);

        const char *s_argv2[] = { "sed", "s/a*/X/g" };
        run_cu(&cu, "/", "\n", 1, 2, s_argv2, &out, &out_len, &err, &err_len);
        check("cu_sed_nullable_pat_empty_line", true, "sed s/a*/X/g on empty line");
        free(out); free(err);
    }

    /* 3g. Deep jq nesting */
    {
        char *open = repeat_str("[", 200);
        char *close = repeat_str("]", 200);
        size_t len = strlen(open) + strlen(close) + 2;
        char *json = (char *)malloc(len);
        snprintf(json, len, "%s1%s", open, close);
        char *out = NULL, *err = NULL;
        size_t out_len = 0, err_len = 0;
        const char *j_argv[] = { "jq", "." };
        int rc = run_cu(&cu, "/", json, strlen(json), 2, j_argv, &out, &out_len, &err, &err_len);
        (void)rc;
        check("cu_jq_deep_array", out_len < 512, "expected jq 200-deep array to be depth-bounded");
        free(out); free(err);
        free(open); free(close); free(json);

        char *ob = repeat_str("{\"a\":", 200);
        char *cb = repeat_str("}", 200);
        len = strlen(ob) + strlen(cb) + 2;
        json = (char *)malloc(len);
        snprintf(json, len, "%s1%s", ob, cb);
        rc = run_cu(&cu, "/", json, strlen(json), 2, j_argv, &out, &out_len, &err, &err_len);
        (void)rc;
        check("cu_jq_deep_object", out_len < 512, "expected jq 200-deep object to be depth-bounded");
        free(out); free(err);
        free(ob); free(cb); free(json);
    }

    /* 3h. awk / cut / tr / base64 malformed & edge inputs */
    {
        char *out = NULL, *err = NULL;
        size_t out_len = 0, err_len = 0;

        const char *awk_argv[] = { "awk", "{print $999999999999999999999, $0, $NF}" };
        run_cu(&cu, "/", "a b c\n\n", 7, 2, awk_argv, &out, &out_len, &err, &err_len);
        check("cu_awk_huge_field", true, "awk huge field index");
        free(out); free(err);

        const char *cut_argv1[] = { "cut", "-d:", "-f0,1-999999999" };
        run_cu(&cu, "/", "a:b:c\n", 6, 3, cut_argv1, &out, &out_len, &err, &err_len);
        check("cu_cut_huge_range", true, "cut huge range");
        free(out); free(err);

        const char *cut_argv2[] = { "cut", "-d", "", "-f1" };
        run_cu(&cu, "/", "abc\n", 4, 4, cut_argv2, &out, &out_len, &err, &err_len);
        check("cu_cut_empty_delim", true, "cut empty delimiter");
        free(out); free(err);

        const char *tr_argv1[] = { "tr", "a-", "z-" };
        run_cu(&cu, "/", "abc-xyz\n", 8, 3, tr_argv1, &out, &out_len, &err, &err_len);
        check("cu_tr_trailing_dash", true, "tr trailing dash");
        free(out); free(err);

        const char *tr_argv2[] = { "tr", "z-a", "0" };
        run_cu(&cu, "/", "abcdef\n", 7, 3, tr_argv2, &out, &out_len, &err, &err_len);
        check("cu_tr_reversed_range", true, "tr reversed range");
        free(out); free(err);

        const char *b64_argv[] = { "base64", "-d" };
        run_cu(&cu, "/", "====!!!!@@@@####===", 19, 2, b64_argv, &out, &out_len, &err, &err_len);
        check("cu_base64_decode_garbage", true, "base64 -d garbage");
        free(out); free(err);

        const char *b64_argv2[] = { "base64", "-d" };
        run_cu(&cu, "/", "A", 1, 2, b64_argv2, &out, &out_len, &err, &err_len);
        check("cu_base64_decode_short", true, "base64 -d single byte");
        free(out); free(err);
    }

    csg_bash_destroy(sh);
    csg_vfs_free(&vfs);
}

/* ------------------------------------------------------------------------- */
/* 4. git VFS security                                                       */
/* ------------------------------------------------------------------------- */
static void test_git_vfs_security(void) {
    csg_dusk_vfs_t vfs;
    csg_coreutils_ctx cu;
    csg_bash_t *sh = make_shell(&vfs, &cu);
    (void)sh;

    char *out = NULL, *err = NULL;
    size_t out_len = 0, err_len = 0;

    /* 4a. Initialize repo */
    {
        const char *argv[] = { "git", "init" };
        int rc = csg_git_vfs_exec(&vfs, 1700000000u, 2, argv, &out, &out_len, &err, &err_len,
                                  "/home/user/repo", NULL, NULL, 0);
        check("git_init_ok", rc == 0, "git init failed");
        free(out); free(err);
    }

    /* 4b. Path traversal attempts in git add / diff / checkout / show */
    {
        csg_vfs_write_file(&vfs, "/etc/secret", "TOPSECRET\n", 10, CSG_VFS_DEFAULT_FILE_MODE);

        const char *add_trav[] = { "git", "add", "../../../etc/secret" };
        int rc = csg_git_vfs_exec(&vfs, 1700000000u, 3, add_trav, &out, &out_len, &err, &err_len,
                                  "/home/user/repo", NULL, NULL, 0);
        check("git_add_traversal_rejected", rc != 0, "git add ../../etc/secret should fail");
        free(out); free(err);

        const char *add_abs[] = { "git", "add", "/etc/secret" };
        rc = csg_git_vfs_exec(&vfs, 1700000000u, 3, add_abs, &out, &out_len, &err, &err_len,
                              "/home/user/repo", NULL, NULL, 0);
        check("git_add_abs_rejected", rc != 0, "git add /etc/secret should fail");
        free(out); free(err);

        const char *show_trav[] = { "git", "show", "../../etc/secret" };
        rc = csg_git_vfs_exec(&vfs, 1700000000u, 3, show_trav, &out, &out_len, &err, &err_len,
                              "/home/user/repo", NULL, NULL, 0);
        check("git_show_traversal_rejected", rc != 0, "git show ../../etc/secret should fail");
        free(out); free(err);
    }

    /* 4c. Symlink write escaping repo root */
    {
        int sirc = csg_vfs_symlink(&vfs, "/tmp/outside_evil", "/home/user/repo/escape_link");
        check("vfs_symlink_created", sirc == CSG_VFS_OK, "symlink check");

        const char *add_sym[] = { "git", "add", "escape_link" };
        (void)csg_git_vfs_exec(&vfs, 1700000000u, 3, add_sym, &out, &out_len, &err, &err_len,
                               "/home/user/repo", NULL, NULL, 0);
        free(out); free(err);

        /* Ensure /tmp/outside_evil was never created or written by git */
        check("git_symlink_no_escape_write", !csg_vfs_exists(&vfs, "/tmp/outside_evil"),
              "git created/wrote target outside repo via symlink");
    }

    /* 4d. Malformed .git/index and malformed object files */
    {
        const char bad_idx[] = "DIRC\x00\x00\x00\x02\xff\xff\xff\xfftruncated";
        csg_vfs_write_file(&vfs, "/home/user/repo/.git/index",
                           (const uint8_t *)bad_idx, sizeof(bad_idx) - 1,
                           CSG_VFS_DEFAULT_FILE_MODE);
        const char *st_argv[] = { "git", "status" };
        (void)csg_git_vfs_exec(&vfs, 1700000000u, 2, st_argv, &out, &out_len, &err, &err_len,
                               "/home/user/repo", NULL, NULL, 0);
        check("git_malformed_index_survives", true, "git status with malformed index");
        free(out); free(err);

        /* Corrupt HEAD with path traversal */
        const char bad_head[] = "ref: ../../../etc/secret\n";
        csg_vfs_write_file(&vfs, "/home/user/repo/.git/HEAD",
                           (const uint8_t *)bad_head, strlen(bad_head),
                           CSG_VFS_DEFAULT_FILE_MODE);
        const char *log_argv[] = { "git", "log" };
        (void)csg_git_vfs_exec(&vfs, 1700000000u, 2, log_argv, &out, &out_len, &err, &err_len,
                               "/home/user/repo", NULL, NULL, 0);
        check("git_head_ref_traversal_no_leak",
              !out || !strstr(out, "TOPSECRET"),
              "git log leaked /etc/secret via HEAD ref traversal");
        free(out); free(err);

        /* Malformed object file */
        csg_vfs_mkdir_p(&vfs, "/home/user/repo/.git/objects/aa", CSG_VFS_DEFAULT_DIR_MODE);
        const char bad_obj[] = "blob 9999999999\x00short";
        csg_vfs_write_file(&vfs, "/home/user/repo/.git/objects/aa/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
                           (const uint8_t *)bad_obj, sizeof(bad_obj) - 1,
                           CSG_VFS_DEFAULT_FILE_MODE);
        const char *cat_argv[] = { "git", "show", "aabbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" };
        (void)csg_git_vfs_exec(&vfs, 1700000000u, 3, cat_argv, &out, &out_len, &err, &err_len,
                               "/home/user/repo", NULL, NULL, 0);
        check("git_malformed_object_survives", true, "git show on malformed object");
        free(out); free(err);
    }

    csg_bash_destroy(sh);
    csg_vfs_free(&vfs);
}

int main(void) {
    test_dos_bombs();
    test_arithmetic_safety();
    test_parser_and_coreutils_safety();
    test_git_vfs_security();

    printf("test_adversarial_bash: pass=%d fail=%d\n", g_pass, g_fail);
    return g_fail == 0 ? 0 : 1;
}
