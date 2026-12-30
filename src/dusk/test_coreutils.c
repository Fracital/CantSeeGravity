#include "csg_coreutils.h"
#include "csg_dusk_vfs.h"
#include "csg_git_vfs.h"

#include <assert.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

typedef struct {
	int code;
	char *out;
	char *err;
	size_t out_len;
	size_t err_len;
} res_t;

static void res_free(res_t *r)
{
	free(r->out);
	free(r->err);
	memset(r, 0, sizeof(*r));
}

static res_t run_cmd(csg_coreutils_ctx *ctx, const char *cwd, const char *stdin_str,
                     int argc, const char *const *argv)
{
	res_t r = {0};
	size_t slen = stdin_str ? strlen(stdin_str) : 0;
	r.code = csg_coreutils_dispatch(ctx, argc, argv, stdin_str, slen,
	                                &r.out, &r.out_len, &r.err, &r.err_len,
	                                cwd, NULL, NULL, 0);
	return r;
}

static int g_tests_passed = 0;

#define CHECK(cond) do { \
	if (!(cond)) { \
		fprintf(stderr, "FAIL at %s:%d: %s\n", __FILE__, __LINE__, #cond); \
		exit(1); \
	} \
	g_tests_passed++; \
} while (0)

#define RUN(res_var, ctx, cwd, in, ...) do { \
	const char *const _argv[] = { __VA_ARGS__ }; \
	int _argc = (int)(sizeof(_argv) / sizeof(_argv[0])); \
	res_var = run_cmd(ctx, cwd, in, _argc, _argv); \
} while (0)

static void test_crypto_vectors(void)
{
	char sha1[41];
	csg_sha1_hex((const uint8_t *)"abc", 3, sha1);
	CHECK(strcmp(sha1, "a9993e364706816aba3e25717850c26c9cd0d89d") == 0);

	char sha256[65];
	csg_sha256_hex((const uint8_t *)"abc", 3, sha256);
	CHECK(strcmp(sha256, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad") == 0);

	csg_sha256_hex((const uint8_t *)"", 0, sha256);
	CHECK(strcmp(sha256, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") == 0);
}

static void test_file_ops(csg_coreutils_ctx *ctx)
{
	res_t r;

	RUN(r, ctx, "/", NULL, "mkdir", "-p", "/home/user/proj/sub");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "touch", "alpha.txt", "sub/beta.txt", ".hidden");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", "hello world\nsecond line\n", "tee", "alpha.txt");
	CHECK(r.code == 0 && r.out && strstr(r.out, "hello world"));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", "third line\n", "tee", "-a", "alpha.txt");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "ls");
	CHECK(r.code == 0 && r.out && strstr(r.out, "alpha.txt") && !strstr(r.out, ".hidden"));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "ls", "-laRh");
	CHECK(r.code == 0 && r.out && strstr(r.out, ".hidden") && strstr(r.out, "beta.txt"));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "chmod", "755", "alpha.txt");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "stat", "alpha.txt");
	CHECK(r.code == 0 && r.out && strstr(r.out, "0755") && strstr(r.out, "regular file"));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "cp", "alpha.txt", "alpha_copy.txt");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "cp", "-r", "sub", "sub_copy");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "mv", "alpha_copy.txt", "alpha_moved.txt");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "ln", "-s", "/home/user/proj/alpha.txt", "alpha_link");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "readlink", "alpha_link");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "/home/user/proj/alpha.txt\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "realpath", "alpha_link");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "/home/user/proj/alpha.txt\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "tree", ".");
	CHECK(r.code == 0 && r.out && strstr(r.out, "sub") && strstr(r.out, "directories"));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "find", ".", "-name", "*.txt", "-type", "f", "-maxdepth", "2");
	CHECK(r.code == 0 && r.out && strstr(r.out, "alpha.txt") && strstr(r.out, "beta.txt"));
	res_free(&r);

	RUN(r, ctx, "/", NULL, "basename", "/a/b/file.txt", ".txt");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "file\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", NULL, "dirname", "/a/b/file.txt");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "/a/b\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "rm", "alpha_moved.txt");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "rm", "-rf", "sub_copy", "nonexistent");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "mkdir", "empty_dir");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "rmdir", "empty_dir");
	CHECK(r.code == 0);
	res_free(&r);

	/* Refuse rm / */
	RUN(r, ctx, "/", NULL, "rm", "-rf", "/");
	CHECK(r.code != 0);
	res_free(&r);
}

static void test_text_ops(csg_coreutils_ctx *ctx)
{
	res_t r;

	RUN(r, ctx, "/home/user/proj", NULL, "cat", "-n", "alpha.txt");
	CHECK(r.code == 0 && r.out && strstr(r.out, "1\thello world") && strstr(r.out, "3\tthird line"));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "head", "-n", "2", "alpha.txt");
	CHECK(r.code == 0 && r.out && strstr(r.out, "second line") && !strstr(r.out, "third line"));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "tail", "-n", "1", "alpha.txt");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "third line\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "wc", "-l", "-w", "-c", "alpha.txt");
	CHECK(r.code == 0 && r.out && strstr(r.out, "3 6 "));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "grep", "-in", "SECOND", "alpha.txt");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "2:second line\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "grep", "-v", "second", "alpha.txt");
	CHECK(r.code == 0 && r.out && strstr(r.out, "hello") && !strstr(r.out, "second"));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "grep", "-E", "^(hello|third)", "alpha.txt");
	CHECK(r.code == 0 && r.out && strstr(r.out, "hello") && strstr(r.out, "third") && !strstr(r.out, "second"));
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "grep", "-c", "line", "alpha.txt");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "2\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", NULL, "grep", "-rl", "hello", ".");
	CHECK(r.code == 0 && r.out && strstr(r.out, "alpha.txt"));
	res_free(&r);

	/* ReDoS safety check: bounded matcher must return cleanly without hanging */
	RUN(r, ctx, "/", "aaaaaaaaaaaaaaaaaaaaaaaa!\n", "grep", "-E", "(a+)+b");
	CHECK(r.code == 1);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", "foo bar foo\n", "sed", "s/foo/baz/g");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "baz bar baz\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", "a\nb\nc\n", "sed", "-n", "/b/p");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "b\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", "a\nb\nc\n", "sed", "/b/d");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "a\nc\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", "a:10\nb:20\n", "awk", "-F:", "BEGIN{print \"hdr\"} /b/{print NR,$1,$2} END{print \"end\"}");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "hdr\n2 b 20\nend\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", "10\n2\n30\n2\n", "sort", "-nru");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "30\n10\n2\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", "a\na\nb\nc\nc\nc\n", "uniq", "-cd");
	CHECK(r.code == 0 && r.out && strstr(r.out, "2 a") && strstr(r.out, "3 c") && !strstr(r.out, "b"));
	res_free(&r);

	RUN(r, ctx, "/", "a\na\nb\n", "uniq", "-u");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "b\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", "one,two,three\n", "cut", "-d,", "-f1,3");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "one,three\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", "hello\n", "tr", "a-z", "A-Z");
	res_free(&r); /* simple char map test below */
	RUN(r, ctx, "/", "abc\n", "tr", "ac", "XZ");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "XbZ\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", "a1b2c3\n", "tr", "-d", "123");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "abc\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", "x\ny\n", "tee", "d1.txt");
	res_free(&r);
	RUN(r, ctx, "/home/user/proj", "x\nz\n", "tee", "d2.txt");
	res_free(&r);
	RUN(r, ctx, "/home/user/proj", NULL, "diff", "-u", "d1.txt", "d2.txt");
	CHECK(r.code == 1 && r.out && strstr(r.out, "-y") && strstr(r.out, "+z"));
	res_free(&r);

	RUN(r, ctx, "/", "a b c d\n", "xargs", "-n", "2");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "a b\nc d\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/home/user/proj", "alpha.txt\n", "xargs", "wc", "-l");
	CHECK(r.code == 0 && r.out && strstr(r.out, "3 alpha.txt"));
	res_free(&r);
}

static void test_util_ops(csg_coreutils_ctx *ctx)
{
	res_t r;

	RUN(r, ctx, "/", NULL, "seq", "1", "2", "5");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "1\n3\n5\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", "hello", "base64");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "aGVsbG8=\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", "aGVsbG8=\n", "base64", "-d");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "hello") == 0);
	res_free(&r);

	RUN(r, ctx, "/", "abc", "sha256sum");
	CHECK(r.code == 0 && r.out && strstr(r.out, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"));
	res_free(&r);

	const char *json = "{\"a\":{\"b\":\"hi\"},\"arr\":[10,20,30]}";
	RUN(r, ctx, "/", json, "jq", "-r", ".a.b");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "hi\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", json, "jq", ".arr[1]");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "20\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", json, "jq", ".arr[]");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "10\n20\n30\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", json, "jq", "keys");
	CHECK(r.code == 0 && r.out && strstr(r.out, "\"a\"") && strstr(r.out, "\"arr\""));
	res_free(&r);

	RUN(r, ctx, "/", json, "jq", ".arr | length");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "3\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", NULL, "sleep", "0.5");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/", NULL, "sleep", "999999");
	CHECK(r.code != 0);
	res_free(&r);

	RUN(r, ctx, "/", NULL, "date");
	CHECK(r.code == 0 && r.out && strstr(r.out, "2026-"));
	res_free(&r);

	RUN(r, ctx, "/", NULL, "uname", "-a");
	CHECK(r.code == 0 && r.out && strstr(r.out, "Dusk"));
	res_free(&r);

	RUN(r, ctx, "/", NULL, "whoami");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "tester\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/", NULL, "id");
	CHECK(r.code == 0 && r.out && strstr(r.out, "uid=1001(tester)"));
	res_free(&r);
}

static void test_git_workflow(csg_coreutils_ctx *ctx)
{
	res_t r;

	RUN(r, ctx, "/", NULL, "mkdir", "-p", "/repo");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "init");
	CHECK(r.code == 0 && r.out && strstr(r.out, "Initialized empty Git repository"));
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "config", "user.name", "Darkmatter");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "config", "user.email", "dev@example.invalid");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", "line1\n", "tee", "readme.md");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "status", "-s");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "?? readme.md\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "add", ".");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "status", "-s");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "A  readme.md\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "commit", "-m", "initial commit");
	CHECK(r.code == 0 && r.out && strstr(r.out, "[main "));
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "status");
	CHECK(r.code == 0 && r.out && strstr(r.out, "nothing to commit"));
	res_free(&r);

	/* Branch traversal rejected */
	RUN(r, ctx, "/repo", NULL, "git", "branch", "../escape");
	CHECK(r.code != 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "checkout", "-b", "feat");
	CHECK(r.code == 0 && r.out && strstr(r.out, "feat"));
	res_free(&r);

	RUN(r, ctx, "/repo", "line2\n", "tee", "-a", "readme.md");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "diff");
	CHECK(r.code == 0 && r.out && strstr(r.out, "+line2"));
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "add", "readme.md");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "commit", "-m", "add line2");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "log", "--oneline");
	CHECK(r.code == 0 && r.out && strstr(r.out, "add line2") && strstr(r.out, "initial commit"));
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "git", "branch");
	CHECK(r.code == 0 && r.out && strstr(r.out, "* feat") && strstr(r.out, "  main"));
	res_free(&r);

	/* Switch back to main and verify readme.md reverted */
	RUN(r, ctx, "/repo", NULL, "git", "checkout", "main");
	CHECK(r.code == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", NULL, "cat", "readme.md");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "line1\n") == 0);
	res_free(&r);

	/* tr range expansion + empty SET2 OOB guard + sed zero-length match preservation */
	RUN(r, ctx, "/repo", "hello world\n", "tr", "a-z", "A-Z");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "HELLO WORLD\n") == 0);
	res_free(&r);

	RUN(r, ctx, "/repo", "abc\n", "tr", "a", "");
	CHECK(r.code == 1 && r.err && strstr(r.err, "string2 must be non-empty") != NULL);
	res_free(&r);

	RUN(r, ctx, "/repo", "abc\n", "sed", "s/a*/X/g");
	CHECK(r.code == 0 && r.out && strcmp(r.out, "XbXcX\n") == 0);
	res_free(&r);
}

int main(void)
{
	csg_dusk_vfs_t vfs;
	CHECK(csg_vfs_init(&vfs) == CSG_VFS_OK);

	csg_coreutils_ctx ctx;
	memset(&ctx, 0, sizeof(ctx));
	ctx.vfs = &vfs;
	ctx.now_sec = 1798502400ull; /* 2026-12-29 00:00:00 UTC */
	ctx.username = "tester";
	ctx.uid = 1001u;
	ctx.gid = 1001u;

	CHECK(csg_coreutils_is_builtin("ls") == 1);
	CHECK(csg_coreutils_is_builtin("git") == 1);
	CHECK(csg_coreutils_is_builtin("nonexistent_cmd") == 0);

	test_crypto_vectors();
	test_file_ops(&ctx);
	test_text_ops(&ctx);
	test_util_ops(&ctx);
	test_git_workflow(&ctx);

	csg_vfs_free(&vfs);
	printf("COREUTILS_TESTS_OK passed=%d\n", g_tests_passed);
	return 0;
}
