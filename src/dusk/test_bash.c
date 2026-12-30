/*
 * test_bash.c - Comprehensive test suite for csg_bash (pure C11 shell engine).
 */
#include "csg_bash.h"
#include "csg_dusk_vfs.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static int g_pass = 0;
static int g_fail = 0;

static void check_eq_str(const char *name, const char *got, const char *exp) {
    const char *g = got ? got : "(null)";
    if (strcmp(g, exp) == 0) {
        g_pass++;
    } else {
        g_fail++;
        fprintf(stderr, "FAIL [%s]: got='%s' expected='%s'\n", name, g, exp);
    }
}

static void check_eq_int(const char *name, int got, int exp) {
    if (got == exp) {
        g_pass++;
    } else {
        g_fail++;
        fprintf(stderr, "FAIL [%s]: got=%d expected=%d\n", name, got, exp);
    }
}

static void check_true(const char *name, bool cond) {
    if (cond) {
        g_pass++;
    } else {
        g_fail++;
        fprintf(stderr, "FAIL [%s]: expected true\n", name);
    }
}

static void run_out(csg_bash_t *sh, const char *name, const char *script,
                    int exp_rc, const char *exp_out) {
    csg_bash_result_t r;
    int rc = csg_bash_exec(sh, script, &r);
    check_eq_int(name, rc, exp_rc);
    if (exp_out) check_eq_str(name, r.stdout_buf, exp_out);
    csg_bash_result_free(&r);
}

/* Mock external command handler for testing csg_bash_cmd_fn dispatch. */
static int test_ext_cmd(void *ctx, int argc, const char *const *argv,
                        const char *stdin_buf, size_t stdin_len,
                        char **stdout_buf, size_t *stdout_len,
                        char **stderr_buf, size_t *stderr_len,
                        const char *cwd,
                        const char *const *env_keys,
                        const char *const *env_vals,
                        size_t env_count) {
    (void)ctx;
    (void)cwd;
    (void)env_keys;
    (void)env_vals;
    (void)env_count;

    if (argc > 0 && strcmp(argv[0], "upper") == 0) {
        char *buf = (char *)malloc(stdin_len + 1);
        if (!buf) return 1;
        for (size_t i = 0; i < stdin_len; i++) {
            char c = stdin_buf[i];
            if (c >= 'a' && c <= 'z') c = (char)(c - 'a' + 'A');
            buf[i] = c;
        }
        buf[stdin_len] = '\0';
        *stdout_buf = buf;
        *stdout_len = stdin_len;
        *stderr_buf = NULL;
        *stderr_len = 0;
        return 0;
    }
    if (argc > 0 && strcmp(argv[0], "boom") == 0) {
        const char *m = "err-line\n";
        *stderr_buf = csg_str_dup(m);
        *stderr_len = strlen(m);
        const char *o = "out-line\n";
        *stdout_buf = csg_str_dup(o);
        *stdout_len = strlen(o);
        return 3;
    }
    if (argc > 0 && strcmp(argv[0], "showenv") == 0 && argc > 1) {
        for (size_t i = 0; i < env_count; i++) {
            if (strcmp(env_keys[i], argv[1]) == 0) {
                size_t l = strlen(env_vals[i]);
                char *b = (char *)malloc(l + 2);
                memcpy(b, env_vals[i], l);
                b[l] = '\n';
                b[l + 1] = '\0';
                *stdout_buf = b;
                *stdout_len = l + 1;
                return 0;
            }
        }
        return 1;
    }
    return 127;
}

int main(void) {
    csg_dusk_vfs_t vfs;
    if (csg_vfs_init(&vfs) != CSG_VFS_OK) {
        fprintf(stderr, "FATAL: csg_vfs_init failed\n");
        return 1;
    }
    csg_vfs_mkdir_p(&vfs, "/home/user/proj", CSG_VFS_DEFAULT_DIR_MODE);
    csg_vfs_write_file(&vfs, "/home/user/proj/a.txt", "alpha\n", 6, CSG_VFS_DEFAULT_FILE_MODE);
    csg_vfs_write_file(&vfs, "/home/user/proj/b.txt", "beta\n", 5, CSG_VFS_DEFAULT_FILE_MODE);
    csg_vfs_write_file(&vfs, "/home/user/proj/c.log", "log\n", 4, CSG_VFS_DEFAULT_FILE_MODE);
    csg_vfs_write_file(&vfs, "/home/user/proj/script.sh", "X=sourced_ok\necho $X\n", 21, CSG_VFS_DEFAULT_FILE_MODE);

    csg_bash_t *sh = csg_bash_create(&vfs);
    csg_bash_set_cmd_handler(sh, test_ext_cmd, NULL);

    /* 1. Quotes, escapes, comments, ANSI-C */
    run_out(sh, "single_quote", "X=hi; echo '$X'", 0, "$X\n");
    run_out(sh, "double_quote", "X=hi; echo \"$X world\"", 0, "hi world\n");
    run_out(sh, "ansi_c", "echo -n $'A\\tB\\x43\\104'", 0, "A\tBCD");
    run_out(sh, "comment", "echo ok # ignore me", 0, "ok\n");
    run_out(sh, "backslash", "echo hello\\ world", 0, "hello world\n");

    /* 2. Lists, &&, ||, !, pipes */
    run_out(sh, "and_or_ok", "true && echo yes || echo no", 0, "yes\n");
    run_out(sh, "and_or_fail", "false && echo yes || echo no", 0, "no\n");
    run_out(sh, "negate", "! false", 0, "");
    run_out(sh, "pipe_ext", "echo hello world | upper", 0, "HELLO WORLD\n");
    run_out(sh, "pipe_fail", "set -o pipefail; false | true", 1, "");
    run_out(sh, "pipe_nopipefail", "set +o pipefail; false | true", 0, "");

    /* 3. Redirections & heredocs */
    run_out(sh, "redir_write", "echo line1 > /home/user/out.txt", 0, "");
    run_out(sh, "redir_append", "echo line2 >> /home/user/out.txt", 0, "");
    {
        char *txt = NULL;
        size_t len = 0;
        check_eq_int("redir_read_vfs", csg_vfs_read_file_text(&vfs, "/home/user/out.txt", &txt, &len), CSG_VFS_OK);
        check_eq_str("redir_content", txt, "line1\nline2\n");
        free(txt);
    }
    run_out(sh, "redir_in", "upper < /home/user/out.txt", 0, "LINE1\nLINE2\n");
    run_out(sh, "redir_herestr", "upper <<< 'abc'", 0, "ABC\n");
    run_out(sh, "redir_heredoc",
            "V=42\nupper <<EOF\nval=$V\nEOF\n", 0, "VAL=42\n");
    run_out(sh, "redir_heredoc_quoted",
            "V=42\nupper <<'EOF'\nval=$V\nEOF\n", 0, "VAL=$V\n");
    run_out(sh, "redir_2gt1", "boom 2>&1", 3, "out-line\nerr-line\n");
    run_out(sh, "redir_2gtfile", "boom 2> /home/user/err.txt", 3, "out-line\n");
    {
        char *txt = NULL;
        size_t len = 0;
        check_eq_int("redir_err_vfs", csg_vfs_read_file_text(&vfs, "/home/user/err.txt", &txt, &len), CSG_VFS_OK);
        check_eq_str("redir_err_content", txt, "err-line\n");
        free(txt);
    }
    run_out(sh, "redir_both", "boom &> /home/user/both.txt", 3, "");
    {
        char *txt = NULL;
        size_t len = 0;
        check_eq_int("redir_both_vfs", csg_vfs_read_file_text(&vfs, "/home/user/both.txt", &txt, &len), CSG_VFS_OK);
        check_eq_str("redir_both_content", txt, "out-line\nerr-line\n");
        free(txt);
    }

    /* 4. Control flow */
    run_out(sh, "if_elif_else",
            "N=2; if [ $N -eq 1 ]; then echo one; elif [ $N -eq 2 ]; then echo two; else echo other; fi",
            0, "two\n");
    run_out(sh, "for_loop",
            "for i in a b c; do echo -n $i; done; echo", 0, "abc\n");
    run_out(sh, "while_break",
            "i=0; while [ $i -lt 10 ]; do i=$((i+1)); if [ $i -eq 4 ]; then break; fi; done; echo $i",
            0, "4\n");
    run_out(sh, "until_loop",
            "i=0; until [ $i -eq 3 ]; do i=$((i+1)); done; echo $i", 0, "3\n");
    run_out(sh, "for_continue",
            "s=''; for i in 1 2 3 4; do [ $i -eq 2 ] && continue; s=$s$i; done; echo $s",
            0, "134\n");
    run_out(sh, "case_glob",
            "f=hello.txt; case $f in *.log) echo log;; *.txt|*.md) echo text;; *) echo other;; esac",
            0, "text\n");

    /* 5. Functions, local, return, subshell, brace */
    run_out(sh, "func_local",
            "X=outer; fn() { local X=inner; echo $X:$1:$#; return 7; }; fn hi; echo $?/$X",
            0, "inner:hi:1\n7/outer\n");
    run_out(sh, "subshell_iso",
            "X=1; (X=2; echo $X); echo $X", 0, "2\n1\n");
    run_out(sh, "brace_shared",
            "X=1; { X=2; echo $X; }; echo $X", 0, "2\n2\n");
    run_out(sh, "temp_env",
            "FOO=bar showenv FOO; showenv FOO", 1, "bar\n");

    /* 6. Parameter expansions */
    run_out(sh, "param_def", "unset U; echo ${U:-fallback}", 0, "fallback\n");
    run_out(sh, "param_assign", "unset U; echo ${U:=assigned}; echo $U", 0, "assigned\nassigned\n");
    run_out(sh, "param_alt", "U=x; echo ${U:+yes}", 0, "yes\n");
    run_out(sh, "param_len", "S=abcdef; echo ${#S}", 0, "6\n");
    run_out(sh, "param_trim_pre", "P=/a/b/c.txt; echo ${P#*/} ${P##*/}", 0, "a/b/c.txt c.txt\n");
    run_out(sh, "param_trim_suf", "P=/a/b/c.txt; echo ${P%/*} ${P%%/*}", 0, "/a/b \n");
    run_out(sh, "param_subst", "S=foo-bar-foo; echo ${S/foo/baz} ${S//foo/baz}", 0, "baz-bar-foo baz-bar-baz\n");
    run_out(sh, "param_slice", "S=abcdef; echo ${S:2:3}", 0, "cde\n");
    run_out(sh, "param_pid", "test $$ -gt 0", 0, "");

    /* 7. Arithmetic (64-bit safe, div-by-zero) */
    run_out(sh, "arith_ops", "echo $(( (2 + 3) * 4 - 6 / 2 + 7 % 4 ))", 0, "20\n");
    run_out(sh, "arith_cmp_tern", "echo $(( 5 > 3 ? 10 : 20 ))", 0, "10\n");
    run_out(sh, "arith_bit", "echo $(( (0x0f & 0x36) | 0x80 ))", 0, "134\n");
    {
        csg_bash_result_t r;
        csg_bash_exec(sh, "echo $(( 10 / 0 ))", &r);
        check_true("arith_div0_err", r.stderr_len > 0 && strstr(r.stderr_buf, "division by 0") != NULL);
        csg_bash_result_free(&r);
    }

    /* 8. Command substitution, tilde, glob */
    run_out(sh, "cmdsub_dollar", "echo [$(echo inner)]", 0, "[inner]\n");
    run_out(sh, "cmdsub_backtick", "echo [`echo tick`]", 0, "[tick]\n");
    run_out(sh, "tilde", "echo ~", 0, "/home/user\n");
    run_out(sh, "glob_vfs", "cd /home/user/proj; echo *.txt", 0, "a.txt b.txt\n");
    run_out(sh, "glob_q", "cd /home/user/proj; echo ?.txt", 0, "a.txt b.txt\n");
    run_out(sh, "glob_class", "cd /home/user/proj; echo [ac].*", 0, "a.txt c.log\n");

    /* 9. Builtins */
    run_out(sh, "builtin_pwd", "pwd", 0, "/home/user/proj\n");
    run_out(sh, "builtin_printf", "printf '%s=%03d\\n' n 7", 0, "n=007\n");
    run_out(sh, "builtin_test_d", "test -d /home/user/proj", 0, "");
    run_out(sh, "builtin_test_f", "[[ -f /home/user/proj/a.txt && ! -d /home/user/proj/a.txt ]]", 0, "");
    run_out(sh, "builtin_set_shift", "set -- x y z; shift; echo $#:$1:$@", 0, "2:y:y z\n");
    run_out(sh, "builtin_eval", "eval 'echo evaluated'", 0, "evaluated\n");
    run_out(sh, "builtin_source", "source /home/user/proj/script.sh", 0, "sourced_ok\n");
    run_out(sh, "builtin_alias", "alias greet='echo yo'; greet mate; unalias greet", 0, "yo mate\n");
    run_out(sh, "builtin_type", "type echo", 0, "echo: shell builtin\n");
    run_out(sh, "builtin_read", "read A B <<< 'one two three'; echo \"$A|$B\"", 0, "one|two three\n");
    run_out(sh, "builtin_exit", "exit 42", 42, "");
    run_out(sh, "builtin_help", "help", 0, NULL);
    run_out(sh, "builtin_history", "history", 0, NULL);

    /* 10. DoS limits */
    {
        csg_bash_limits_t lim;
        csg_bash_limits_default(&lim);
        lim.max_loop_iters = 50;
        lim.max_recursion_depth = 8;
        lim.max_cmd_sub_depth = 4;
        lim.max_output_bytes = 64;
        lim.max_ast_depth = 8;
        csg_bash_set_limits(sh, &lim);

        csg_bash_result_t r;
        csg_bash_exec(sh, "while true; do :; done", &r);
        check_true("dos_loop", r.limit_hit);
        csg_bash_result_free(&r);

        csg_bash_exec(sh, "inf() { inf; }; inf", &r);
        check_true("dos_recursion", r.limit_hit);
        csg_bash_result_free(&r);

        csg_bash_exec(sh, "echo $(echo $(echo $(echo $(echo $(echo deep)))))", &r);
        check_true("dos_cmdsub", r.limit_hit);
        csg_bash_result_free(&r);

        csg_bash_exec(sh, "echo 0123456789012345678901234567890123456789012345678901234567890123456789", &r);
        check_true("dos_output_cap", r.limit_hit && r.stdout_len <= 64);
        csg_bash_result_free(&r);

        csg_bash_exec(sh, "((((((((((echo deep))))))))))", &r);
        check_true("dos_ast_depth", r.exit_code == 2);
        csg_bash_result_free(&r);
    }

    /* 11. Redirection write failure propagation (nonexistent dir and read-only VFS) */
    {
        csg_bash_limits_t lim;
        csg_bash_limits_default(&lim);
        csg_bash_set_limits(sh, &lim);

        csg_bash_result_t r;
        csg_bash_exec(sh, "echo nope > /no/such/dir/file.txt", &r);
        check_true("redir_enoent_fail",
                   r.exit_code != 0 && r.stderr_buf && strstr(r.stderr_buf, "No such file or directory") != NULL);
        csg_bash_result_free(&r);

        csg_vfs_set_read_only(&vfs, true);
        csg_bash_exec(sh, "echo nope > /ro.txt", &r);
        check_true("redir_erofs_fail",
                   r.exit_code != 0 && r.stderr_buf && strstr(r.stderr_buf, "Read-only file system") != NULL);
        csg_bash_result_free(&r);
        csg_vfs_set_read_only(&vfs, false);
    }

    csg_bash_destroy(sh);
    csg_vfs_free(&vfs);

    printf("test_bash: %d passed, %d failed\n", g_pass, g_fail);
    return g_fail ? 1 : 0;
}
