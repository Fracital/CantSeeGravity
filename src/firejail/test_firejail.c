#ifndef _POSIX_C_SOURCE
#define _POSIX_C_SOURCE 200809L
#endif

#include "firejail/csg_firejail.h"
#include "firejail/csg_sandbox_backend.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if defined(__linux__)
#include <dirent.h>
#include <sys/stat.h>
#include <unistd.h>
#endif

#define CHECK(cond) do { \
    if (!(cond)) { \
        fprintf(stderr, "[FAIL] %s:%d: %s\n", __FILE__, __LINE__, #cond); \
        return 1; \
    } \
} while (0)

static bool argv_contains(const csg_firejail_argv_t *argv, const char *needle) {
    size_t i = 0u;
    for (i = 0u; i < argv->argc; i++) {
        if (strcmp(argv->argv[i], needle) == 0) {
            return true;
        }
    }
    return false;
}

static int argv_index_of(const csg_firejail_argv_t *argv, const char *needle) {
    size_t i = 0u;
    for (i = 0u; i < argv->argc; i++) {
        if (strcmp(argv->argv[i], needle) == 0) {
            return (int)i;
        }
    }
    return -1;
}

static int test_defaults_and_roundtrip(void) {
    const char *sample_json =
        "[\n"
        "  {\n"
        "    \"name\": \"dev-box\",\n"
        "    \"privateDir\": \"~/jails/dev-box\",\n"
        "    \"hostname\": \"dev-box\",\n"
        "    \"net\": \"none\",\n"
        "    \"seccomp\": true,\n"
        "    \"capsDropAll\": true,\n"
        "    \"nodbus\": true,\n"
        "    \"extraArgs\": [\"--quiet\", \"--read-only=/etc/hosts\"],\n"
        "    \"proxychainsEnabled\": true,\n"
        "    \"proxychains\": [\"socks5 127.0.0.1 9050\", \"http 10.0.0.2 8080 user pass\"]\n"
        "  },\n"
        "  {\n"
        "    \"name\": \"remote-prod\",\n"
        "    \"privateDir\": \"/srv/jails/prod\",\n"
        "    \"profile\": \"/etc/firejail/server.profile\",\n"
        "    \"privateTmp\": false,\n"
        "    \"noprofile\": false,\n"
        "    \"tab\": false,\n"
        "    \"nonewprivs\": true,\n"
        "    \"noroot\": true,\n"
        "    \"targetMode\": \"remote\",\n"
        "    \"remoteHost\": \"build.internal.example\",\n"
        "    \"remoteUser\": \"ops\",\n"
        "    \"remotePort\": 2222,\n"
        "    \"nice\": \"-5\",\n"
        "    \"extraArgs\": []\n"
        "  }\n"
        "]\n";
    csg_firejail_config_t parsed[4];
    csg_firejail_config_t reparsed[4];
    size_t count = 0u;
    size_t recount = 0u;
    char serialized[8192];
    size_t ser_len = 0u;

    CHECK(csg_firejail_parse_jails_json(sample_json, parsed, 4u, &count) == CSG_FJ_OK);
    CHECK(count == 2u);

    /* Entry 0 applies FirejailManager default-true booleans when omitted. */
    CHECK(strcmp(parsed[0].name, "dev-box") == 0);
    CHECK(strcmp(parsed[0].private_dir, "~/jails/dev-box") == 0);
    CHECK(parsed[0].private_tmp == true);
    CHECK(parsed[0].noprofile == true);
    CHECK(parsed[0].tab == true);
    CHECK(parsed[0].nonewprivs == true);
    CHECK(parsed[0].noroot == true);
    CHECK(parsed[0].net_none == true);
    CHECK(strcmp(parsed[0].net, "none") == 0);
    CHECK(parsed[0].seccomp == true);
    CHECK(parsed[0].caps_drop_all == true);
    CHECK(parsed[0].nodbus == true);
    CHECK(parsed[0].extra_flag_count == 2u);
    CHECK(strcmp(parsed[0].extra_flags[0], "--quiet") == 0);
    CHECK(parsed[0].proxychains_enabled == true);
    CHECK(parsed[0].proxy_count == 2u);
    CHECK(parsed[0].target_mode == CSG_FJ_TARGET_HOST);

    /* Entry 1 keeps explicit false values and remote fields. */
    CHECK(strcmp(parsed[1].name, "remote-prod") == 0);
    CHECK(strcmp(parsed[1].profile, "/etc/firejail/server.profile") == 0);
    CHECK(parsed[1].private_tmp == false);
    CHECK(parsed[1].noprofile == false);
    CHECK(parsed[1].tab == false);
    CHECK(parsed[1].target_mode == CSG_FJ_TARGET_REMOTE);
    CHECK(strcmp(parsed[1].remote_host, "build.internal.example") == 0);
    CHECK(strcmp(parsed[1].remote_user, "ops") == 0);
    CHECK(parsed[1].remote_port == 2222u);
    CHECK(strcmp(parsed[1].nice, "-5") == 0);

    CHECK(csg_firejail_serialize_jails_json(parsed, count, serialized, sizeof(serialized), &ser_len) == CSG_FJ_OK);
    CHECK(ser_len > 0u);
    CHECK(strstr(serialized, "\"privateDir\": \"~/jails/dev-box\"") != NULL);
    CHECK(strstr(serialized, "\"capsDropAll\": true") != NULL);
    CHECK(strstr(serialized, "\"proxychainsEnabled\": true") != NULL);
    CHECK(strstr(serialized, "\"targetMode\": \"remote\"") != NULL);

    CHECK(csg_firejail_parse_jails_json(serialized, reparsed, 4u, &recount) == CSG_FJ_OK);
    CHECK(recount == count);
    CHECK(strcmp(reparsed[0].name, parsed[0].name) == 0);
    CHECK(reparsed[0].net_none == parsed[0].net_none);
    CHECK(reparsed[0].proxychains_enabled == parsed[0].proxychains_enabled);
    CHECK(reparsed[0].proxy_count == parsed[0].proxy_count);
    CHECK(strcmp(reparsed[1].remote_host, parsed[1].remote_host) == 0);
    CHECK(reparsed[1].remote_port == parsed[1].remote_port);
    CHECK(strcmp(reparsed[1].profile, parsed[1].profile) == 0);

    /* Duplicate jail names must be rejected. */
    CHECK(csg_firejail_parse_jails_json(
              "[{\"name\":\"dup\",\"privateDir\":\"/tmp/a\"},{\"name\":\"dup\",\"privateDir\":\"/tmp/b\"}]",
              parsed, 4u, &count) == CSG_FJ_ERR_DUPLICATE);

    /* Empty array and trailing garbage. */
    CHECK(csg_firejail_parse_jails_json("[]", parsed, 4u, &count) == CSG_FJ_OK && count == 0u);
    CHECK(csg_firejail_parse_jails_json("[] garbage", parsed, 4u, &count) == CSG_FJ_ERR_PARSE);
    CHECK(csg_firejail_parse_jails_json("[{\"name\":\"only\"}]", parsed, 4u, &count) == CSG_FJ_ERR_VALIDATION);
    CHECK(csg_firejail_parse_jails_json("[{\"name\":\"a\",\"privateDir\":\"/tmp/a\",}]",
                                        parsed, 4u, &count) == CSG_FJ_ERR_PARSE);

    return 0;
}

static int test_host_and_proxychains_argv(void) {
    csg_firejail_config_t cfg;
    csg_firejail_argv_t argv;
    const char *cmd[] = { "bash", "-lc", "echo ok" };
    char pc_conf[1024];
    size_t pc_len = 0u;
    int wl_idx = -1;
    int pc_idx = -1;
    int cmd_idx = -1;

    csg_firejail_config_init(&cfg);
    strcpy(cfg.name, "agent-1");
    strcpy(cfg.private_dir, "/tmp/agent-1");
    strcpy(cfg.profile, "/etc/firejail/agent.profile");
    cfg.net_none = true;
    cfg.caps_drop_all = true;
    cfg.seccomp = true;
    cfg.noroot = true;
    strcpy(cfg.extra_flags[0], "--quiet");
    cfg.extra_flag_count = 1u;
    cfg.proxychains_enabled = true;
    strcpy(cfg.proxies[0], "socks5 127.0.0.1 1080");
    cfg.proxy_count = 1u;

    CHECK(csg_firejail_render_proxychains_conf(&cfg, pc_conf, sizeof(pc_conf), &pc_len) == CSG_FJ_OK);
    CHECK(pc_len > 0u);
    CHECK(strstr(pc_conf, "[ProxyList]\nsocks5 127.0.0.1 1080\n") != NULL);

    CHECK(csg_firejail_build_host_argv(&cfg, "/tmp/pc/agent-1.conf", cmd, 3u, &argv) == CSG_FJ_OK);
    CHECK(strcmp(argv.argv[0], "firejail") == 0);
    CHECK(argv.argv[argv.argc] == NULL);
    CHECK(argv_contains(&argv, "--name=agent-1"));
    CHECK(argv_contains(&argv, "--private=/tmp/agent-1"));
    CHECK(argv_contains(&argv, "--profile=/etc/firejail/agent.profile"));
    /* --noprofile must not be emitted alongside --profile=. */
    CHECK(!argv_contains(&argv, "--noprofile"));
    CHECK(argv_contains(&argv, "--net=none"));
    CHECK(argv_contains(&argv, "--noroot"));
    CHECK(argv_contains(&argv, "--caps.drop=all"));
    CHECK(argv_contains(&argv, "--seccomp"));
    CHECK(argv_contains(&argv, "--quiet"));

    wl_idx = argv_index_of(&argv, "--whitelist=/tmp/pc/agent-1.conf");
    pc_idx = argv_index_of(&argv, "proxychains4");
    cmd_idx = argv_index_of(&argv, "bash");
    CHECK(wl_idx >= 0 && pc_idx > wl_idx && cmd_idx == pc_idx + 3);
    CHECK(strcmp(argv.argv[pc_idx + 1], "-f") == 0);
    CHECK(strcmp(argv.argv[pc_idx + 2], "/tmp/pc/agent-1.conf") == 0);

    /* Without proxychains, neither --whitelist nor proxychains4 appears. */
    cfg.proxychains_enabled = false;
    CHECK(csg_firejail_build_host_argv(&cfg, "/tmp/pc/agent-1.conf", cmd, 3u, &argv) == CSG_FJ_OK);
    CHECK(!argv_contains(&argv, "proxychains4"));
    CHECK(!argv_contains(&argv, "--whitelist=/tmp/pc/agent-1.conf"));

    /* --join must omit spec args (including --whitelist). */
    cfg.proxychains_enabled = true;
    CHECK(csg_firejail_build_join_argv(&cfg, "/tmp/pc/agent-1.conf", cmd, 3u, &argv) == CSG_FJ_OK);
    CHECK(strcmp(argv.argv[0], "firejail") == 0);
    CHECK(strcmp(argv.argv[1], "--join=agent-1") == 0);
    CHECK(!argv_contains(&argv, "--name=agent-1"));
    CHECK(!argv_contains(&argv, "--whitelist=/tmp/pc/agent-1.conf"));
    CHECK(strcmp(argv.argv[2], "proxychains4") == 0);
    CHECK(strcmp(argv.argv[3], "-f") == 0);
    CHECK(strcmp(argv.argv[4], "/tmp/pc/agent-1.conf") == 0);
    CHECK(strcmp(argv.argv[5], "bash") == 0);

    /* --shutdown on host. */
    CHECK(csg_firejail_build_shutdown_argv(&cfg, &argv) == CSG_FJ_OK);
    CHECK(argv.argc == 2u);
    CHECK(strcmp(argv.argv[0], "firejail") == 0);
    CHECK(strcmp(argv.argv[1], "--shutdown=agent-1") == 0);

    /* --list on host. */
    CHECK(csg_firejail_build_list_argv(&cfg, &argv) == CSG_FJ_OK);
    CHECK(argv.argc == 2u);
    CHECK(strcmp(argv.argv[0], "firejail") == 0);
    CHECK(strcmp(argv.argv[1], "--list") == 0);

    return 0;
}

static int test_remote_argv_and_shell_format(void) {
    csg_firejail_config_t cfg;
    csg_firejail_argv_t argv;
    const char *cmd[] = { "sh", "-c", "printf 'hi'" };
    char formatted[1024];

    csg_firejail_config_init(&cfg);
    strcpy(cfg.name, "remote-dev");
    strcpy(cfg.private_dir, "/home/ops/jails/remote-dev");
    cfg.target_mode = CSG_FJ_TARGET_REMOTE;
    strcpy(cfg.remote_host, "edge.example.org");
    strcpy(cfg.remote_user, "ops");
    cfg.remote_port = 22022u;
    cfg.net_none = true;
    cfg.seccomp = true;

    CHECK(csg_firejail_build_argv(&cfg, NULL, cmd, 3u, &argv) == CSG_FJ_OK);
    CHECK(strcmp(argv.argv[0], "ssh") == 0);
    CHECK(strcmp(argv.argv[1], "-o") == 0);
    CHECK(strcmp(argv.argv[2], "BatchMode=yes") == 0);
    CHECK(strcmp(argv.argv[3], "-p") == 0);
    CHECK(strcmp(argv.argv[4], "22022") == 0);
    CHECK(strcmp(argv.argv[5], "ops@edge.example.org") == 0);
    CHECK(strcmp(argv.argv[6], "--") == 0);
    CHECK(strcmp(argv.argv[7], "firejail") == 0);
    CHECK(strcmp(argv.argv[8], "--name=remote-dev") == 0);
    CHECK(argv_contains(&argv, "--net=none"));
    CHECK(argv_contains(&argv, "--seccomp"));

    /* Remote join, shutdown, and list. */
    CHECK(csg_firejail_build_join_argv(&cfg, NULL, cmd, 3u, &argv) == CSG_FJ_OK);
    CHECK(strcmp(argv.argv[0], "ssh") == 0);
    CHECK(strcmp(argv.argv[6], "--") == 0);
    CHECK(strcmp(argv.argv[7], "firejail") == 0);
    CHECK(strcmp(argv.argv[8], "--join=remote-dev") == 0);

    CHECK(csg_firejail_build_shutdown_argv(&cfg, &argv) == CSG_FJ_OK);
    CHECK(strcmp(argv.argv[7], "firejail") == 0);
    CHECK(strcmp(argv.argv[8], "--shutdown=remote-dev") == 0);

    CHECK(csg_firejail_build_list_argv(&cfg, &argv) == CSG_FJ_OK);
    CHECK(strcmp(argv.argv[7], "firejail") == 0);
    CHECK(strcmp(argv.argv[8], "--list") == 0);

    /* Omit -p and user@ when port == 0 and user is empty. */
    cfg.remote_user[0] = '\0';
    cfg.remote_port = 0u;
    CHECK(csg_firejail_build_remote_argv(&cfg, NULL, cmd, 3u, &argv) == CSG_FJ_OK);
    CHECK(strcmp(argv.argv[3], "edge.example.org") == 0);
    CHECK(strcmp(argv.argv[4], "--") == 0);
    CHECK(!argv_contains(&argv, "-p"));

    CHECK(csg_firejail_format_shell_cmd(&argv, formatted, sizeof(formatted)) == CSG_FJ_OK);
    CHECK(strstr(formatted, "ssh -o BatchMode=yes edge.example.org -- firejail --name=remote-dev") == formatted);
    CHECK(strstr(formatted, " -- sh -c ") != NULL);
    CHECK(strstr(formatted, "printf") != NULL && strstr(formatted, "hi") != NULL);

    return 0;
}

static int test_parse_list(void) {
    const char *output =
        "1234:user:dev-box:/usr/bin/firejail --name=dev-box bash -lc echo http://127.0.0.1:8080\n"
        "\n"
        "bad-line-no-colons\n"
        "0:user:zero-pid:ignored\n"
        "5678:ops:remote-prod:/usr/bin/firejail --name=remote-prod /usr/bin/node server.js\r\n";
    csg_firejail_entry_t entries[8];
    size_t count = 0u;

    CHECK(csg_firejail_parse_list(output, entries, 8u, &count) == CSG_FJ_OK);
    CHECK(count == 2u);
    CHECK(entries[0].pid == 1234u);
    CHECK(strcmp(entries[0].user, "user") == 0);
    CHECK(strcmp(entries[0].name, "dev-box") == 0);
    CHECK(strstr(entries[0].command, "http://127.0.0.1:8080") != NULL);
    CHECK(entries[1].pid == 5678u);
    CHECK(strcmp(entries[1].name, "remote-prod") == 0);
    CHECK(csg_firejail_is_running(entries, count, "dev-box") == true);
    CHECK(csg_firejail_is_running(entries, count, "remote-prod") == true);
    CHECK(csg_firejail_is_running(entries, count, "stopped-box") == false);

    CHECK(csg_firejail_parse_list("", entries, 8u, &count) == CSG_FJ_OK);
    CHECK(count == 0u);
    return 0;
}

static int test_injection_rejection(void) {
    csg_firejail_config_t cfg;
    csg_firejail_argv_t argv;

    /* Jail names. */
    CHECK(csg_firejail_validate_name("valid_name-1.0") == true);
    CHECK(csg_firejail_validate_name("") == false);
    CHECK(csg_firejail_validate_name("-leading-dash") == false);
    CHECK(csg_firejail_validate_name("--shutdown=all") == false);
    CHECK(csg_firejail_validate_name("a;rm -rf /") == false);
    CHECK(csg_firejail_validate_name("a/b") == false);
    CHECK(csg_firejail_validate_name("a b") == false);
    CHECK(csg_firejail_validate_name("$(whoami)") == false);

    /* Paths. */
    CHECK(csg_firejail_validate_path("~/Code - Insiders/jails.json") == true);
    CHECK(csg_firejail_validate_path("/tmp/my-jail") == true);
    CHECK(csg_firejail_validate_path("-evil") == false);
    CHECK(csg_firejail_validate_path("/tmp/../etc/shadow") == false);
    CHECK(csg_firejail_validate_path("/tmp/a;id") == false);
    CHECK(csg_firejail_validate_path("/tmp/$(id)") == false);
    CHECK(csg_firejail_validate_path("/tmp/a\nb") == false);

    /* SSH host and user. */
    CHECK(csg_firejail_validate_ssh_host("devbox.local") == true);
    CHECK(csg_firejail_validate_ssh_host("192.168.1.10") == true);
    CHECK(csg_firejail_validate_ssh_host("[::1]") == true);
    CHECK(csg_firejail_validate_ssh_host("-oProxyCommand=id") == false);
    CHECK(csg_firejail_validate_ssh_host("host;id") == false);
    CHECK(csg_firejail_validate_ssh_host("user@host") == false);
    CHECK(csg_firejail_validate_ssh_host("host name") == false);
    CHECK(csg_firejail_validate_ssh_user("ops-1.test") == true);
    CHECK(csg_firejail_validate_ssh_user("-oProxyCommand=id") == false);
    CHECK(csg_firejail_validate_ssh_user("ops;id") == false);

    /* Proxy lines. */
    CHECK(csg_firejail_validate_proxy_line("socks5 127.0.0.1 9050") == true);
    CHECK(csg_firejail_validate_proxy_line("http proxy.local 3128 user pass") == true);
    CHECK(csg_firejail_validate_proxy_line("socks9 127.0.0.1 9050") == false);
    CHECK(csg_firejail_validate_proxy_line("socks5 127.0.0.1 99999") == false);
    CHECK(csg_firejail_validate_proxy_line("socks5 127.0.0.1 9050;id") == false);
    CHECK(csg_firejail_validate_proxy_line("socks5 -evil 9050") == false);

    /* Extra flags. */
    CHECK(csg_firejail_validate_extra_flag("--read-only=/etc") == true);
    CHECK(csg_firejail_validate_extra_flag("--env=FOO=$(id)") == false);
    CHECK(csg_firejail_validate_extra_flag("--a;b") == false);
    CHECK(csg_firejail_validate_extra_flag("--a`id`") == false);

    /* Config-level rejection in argv builder. */
    csg_firejail_config_init(&cfg);
    strcpy(cfg.name, "safe");
    strcpy(cfg.private_dir, "/tmp/safe");
    cfg.target_mode = CSG_FJ_TARGET_REMOTE;
    strcpy(cfg.remote_host, "-oProxyCommand=sh");
    CHECK(csg_firejail_build_remote_argv(&cfg, NULL, NULL, 0u, &argv) == CSG_FJ_ERR_VALIDATION);

    strcpy(cfg.remote_host, "valid.example");
    strcpy(cfg.name, "../bad");
    CHECK(csg_firejail_build_host_argv(&cfg, NULL, NULL, 0u, &argv) == CSG_FJ_ERR_VALIDATION);

    /* Discover paths returns at least one path when HOME or CSG_JAILS_JSON is set. */
    {
        char paths[CSG_FJ_MAX_DISCOVER_PATHS][CSG_FJ_PATH_MAX];
        size_t n = csg_firejail_discover_paths(paths, CSG_FJ_MAX_DISCOVER_PATHS);
        CHECK(n >= 1u || getenv("HOME") == NULL);
    }

    return 0;
}

typedef struct {
    int calls;
    bool recurse;
} test_inc_ctx_t;

static csg_fj_err_t test_include_cb(const char *path, char *out, size_t out_cap, void *ctx) {
    test_inc_ctx_t *tc = (test_inc_ctx_t *)ctx;
    const char *body = NULL;
    tc->calls++;
    if (tc->recurse) {
        body = "include /etc/firejail/loop.inc\n";
    } else if (strcmp(path, "/etc/firejail/base.inc") == 0) {
        body =
            "# included base profile\n"
            "blacklist /home/user/.ssh\n"
            "noblacklist /home/user/.ssh/known_hosts\n"
            "read-only /etc\n"
            "rlimit-nofile 256\n";
    } else {
        return CSG_FJ_ERR_IO;
    }
    if (strlen(body) + 1u > out_cap) {
        return CSG_FJ_ERR_OVERFLOW;
    }
    memcpy(out, body, strlen(body) + 1u);
    return CSG_FJ_OK;
}

static int test_profile_parser(void) {
    const char *profile_text =
        "# Darkmatter sandbox profile\n"
        "include /etc/firejail/base.inc\n"
        "private /srv/jails/app1\n"
        "private-tmp\n"
        "private-dev\n"
        "private-etc\n"
        "nonewprivs\n"
        "nogroups\n"
        "net none\n"
        "caps.drop all\n"
        "caps.drop cap_net_admin,cap_sys_ptrace\n"
        "seccomp\n"
        "seccomp.drop ptrace,bpf\n"
        "whitelist /srv/work\n"
        "tmpfs /run/app1\n"
        "rlimit-as 512M\n"
        "rlimit-cpu 60\n"
        "rlimit-nproc 32\n"
        "rlimit-fsize 10M\n";
    csg_firejail_profile_t prof;
    csg_firejail_config_t cfg;
    test_inc_ctx_t inc_ctx;

    csg_firejail_profile_init(&prof);
    inc_ctx.calls = 0;
    inc_ctx.recurse = false;

    CHECK(csg_firejail_parse_profile(profile_text, &prof, test_include_cb, &inc_ctx) == CSG_FJ_OK);
    CHECK(inc_ctx.calls == 1);
    CHECK(prof.include_count == 1u);
    CHECK(strcmp(prof.includes[0], "/etc/firejail/base.inc") == 0);
    CHECK(prof.has_private == true);
    CHECK(strcmp(prof.private_dir, "/srv/jails/app1") == 0);
    CHECK(prof.private_tmp == true);
    CHECK(prof.private_dev == true);
    CHECK(prof.private_etc == true);
    CHECK(prof.nonewprivs == true);
    CHECK(prof.nogroups == true);
    CHECK(prof.net_none == true);
    CHECK(strcmp(prof.net, "none") == 0);
    CHECK(prof.caps_drop_all == true);
    CHECK(prof.caps_drop_count == 2u);
    CHECK(prof.seccomp == true);
    CHECK(prof.seccomp_drop_count == 2u);
    CHECK(prof.blacklist_count == 1u);
    CHECK(strcmp(prof.blacklist[0], "/home/user/.ssh") == 0);
    CHECK(prof.noblacklist_count == 1u);
    CHECK(strcmp(prof.noblacklist[0], "/home/user/.ssh/known_hosts") == 0);
    CHECK(prof.whitelist_count == 1u);
    CHECK(strcmp(prof.whitelist[0], "/srv/work") == 0);
    CHECK(prof.read_only_count == 1u);
    CHECK(strcmp(prof.read_only[0], "/etc") == 0);
    CHECK(prof.tmpfs_count == 1u);
    CHECK(strcmp(prof.tmpfs[0], "/run/app1") == 0);
    CHECK(prof.has_rlimit_as && prof.rlimit_as == 512ull * 1024ull * 1024ull);
    CHECK(prof.has_rlimit_cpu && prof.rlimit_cpu == 60ull);
    CHECK(prof.has_rlimit_nofile && prof.rlimit_nofile == 256ull);
    CHECK(prof.has_rlimit_nproc && prof.rlimit_nproc == 32ull);
    CHECK(prof.has_rlimit_fsize && prof.rlimit_fsize == 10ull * 1024ull * 1024ull);

    csg_firejail_config_init(&cfg);
    CHECK(csg_firejail_profile_apply_to_config(&prof, &cfg) == CSG_FJ_OK);
    CHECK(cfg.net_none == true);
    CHECK(cfg.seccomp == true);
    CHECK(cfg.caps_drop_all == true);
    CHECK(strcmp(cfg.private_dir, "/srv/jails/app1") == 0);

    /* Reject traversal, bad rlimit numbers, and runaway include recursion. */
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("blacklist /etc/../shadow\n", &prof, NULL, NULL) == CSG_FJ_ERR_VALIDATION);
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("rlimit-cpu notanumber\n", &prof, NULL, NULL) == CSG_FJ_ERR_PARSE);
    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile("unknown-directive foo\n", &prof, NULL, NULL) == CSG_FJ_ERR_PARSE);
    csg_firejail_profile_init(&prof);
    inc_ctx.calls = 0;
    inc_ctx.recurse = true;
    CHECK(csg_firejail_parse_profile("include /etc/firejail/loop.inc\n", &prof, test_include_cb, &inc_ctx) == CSG_FJ_ERR_OVERFLOW);

    return 0;
}

static bool bpf_has_syscall_nr(const csg_bpf_insn_t *insns, size_t count, uint32_t nr) {
    size_t i = 0u;
    for (i = 0u; i < count; i++) {
        if (insns[i].code == 0x15u && insns[i].k == nr) {
            return true;
        }
    }
    return false;
}

static int test_linux_backend(void) {
    const char *prof_text =
        "private /srv/box\n"
        "private-tmp\n"
        "private-dev\n"
        "private-etc\n"
        "nonewprivs\n"
        "nogroups\n"
        "net none\n"
        "caps.drop cap_net_admin,cap_sys_ptrace\n"
        "seccomp\n"
        "whitelist /srv/work\n"
        "read-only /srv/work/ro\n"
        "blacklist /srv/work/secret\n"
        "blacklist /srv/work/allowed\n"
        "noblacklist /srv/work/allowed\n"
        "rlimit-as 256M\n"
        "rlimit-cpu 30\n"
        "rlimit-nofile 128\n";
    csg_firejail_profile_t prof;
    csg_sandbox_policy_t pol;
    csg_linux_sandbox_spec_t spec;
    csg_bpf_insn_t arm_insns[CSG_LINUX_MAX_BPF_INSNS];
    size_t arm_count = 0u;
    bool saw_pivot = false;
    bool saw_ro_remount = false;
    bool saw_secret_mask = false;
    size_t i = 0u;

    csg_firejail_profile_init(&prof);
    CHECK(csg_firejail_parse_profile(prof_text, &prof, NULL, NULL) == CSG_FJ_OK);
    CHECK(csg_sandbox_policy_from_config(NULL, &prof, &pol) == CSG_FJ_OK);
    pol.noroot = true;

    CHECK(csg_sandbox_build_linux_spec(&pol, CSG_AUDIT_ARCH_X86_64, &spec) == CSG_FJ_OK);
    CHECK((spec.unshare_flags & CSG_LINUX_CLONE_NEWNS) != 0u);
    CHECK((spec.unshare_flags & CSG_LINUX_CLONE_NEWPID) != 0u);
    CHECK((spec.unshare_flags & CSG_LINUX_CLONE_NEWNET) != 0u);
    CHECK((spec.unshare_flags & CSG_LINUX_CLONE_NEWUSER) != 0u);
    CHECK(spec.no_new_privs == true);
    CHECK(spec.drop_groups == true);
    CHECK((spec.cap_drop_mask & (UINT64_C(1) << 12)) != 0u); /* CAP_NET_ADMIN */
    CHECK((spec.cap_drop_mask & (UINT64_C(1) << 19)) != 0u); /* CAP_SYS_PTRACE */
    CHECK(spec.rlimits.has_as && spec.rlimits.rlimit_as == 256ull * 1024ull * 1024ull);
    CHECK(spec.landlock_rule_count >= 3u);

    for (i = 0u; i < spec.mount_count; i++) {
        if (spec.mounts[i].is_pivot_root && strcmp(spec.mounts[i].target, "/srv/box") == 0) {
            saw_pivot = true;
        }
        if (spec.mounts[i].is_readonly && strcmp(spec.mounts[i].target, "/srv/work/ro") == 0) {
            saw_ro_remount = true;
        }
        if (spec.mounts[i].is_tmpfs && strcmp(spec.mounts[i].target, "/srv/work/secret") == 0) {
            saw_secret_mask = true;
        }
        CHECK(strcmp(spec.mounts[i].target, "/srv/work/allowed") != 0 || !spec.mounts[i].is_tmpfs);
    }
    CHECK(saw_pivot && saw_ro_remount && saw_secret_mask);

    /* Check generated x86_64 BPF bytecode covers arch guard and critical syscalls. */
    CHECK(spec.bpf_count >= 20u);
    CHECK(spec.bpf_insns[1].k == CSG_AUDIT_ARCH_X86_64);
    CHECK(spec.bpf_insns[2].k == CSG_SECCOMP_RET_KILL_PROCESS);
    CHECK(bpf_has_syscall_nr(spec.bpf_insns, spec.bpf_count, 101u)); /* ptrace */
    CHECK(bpf_has_syscall_nr(spec.bpf_insns, spec.bpf_count, 246u)); /* kexec_load */
    CHECK(bpf_has_syscall_nr(spec.bpf_insns, spec.bpf_count, 165u)); /* mount */
    CHECK(bpf_has_syscall_nr(spec.bpf_insns, spec.bpf_count, 321u)); /* bpf */
    CHECK(bpf_has_syscall_nr(spec.bpf_insns, spec.bpf_count, 169u)); /* reboot */
    CHECK(bpf_has_syscall_nr(spec.bpf_insns, spec.bpf_count, 175u)); /* init_module */
    CHECK(spec.bpf_insns[spec.bpf_count - 2u].k == CSG_SECCOMP_RET_ALLOW);
    CHECK(spec.bpf_insns[spec.bpf_count - 1u].k == (CSG_SECCOMP_RET_ERRNO | 1u));

    /* Check aarch64 BPF bytecode generation. */
    CHECK(csg_sandbox_build_seccomp_bpf(&pol, CSG_AUDIT_ARCH_AARCH64, arm_insns,
                                        CSG_LINUX_MAX_BPF_INSNS, &arm_count) == CSG_FJ_OK);
    CHECK(arm_insns[1].k == CSG_AUDIT_ARCH_AARCH64);
    CHECK(bpf_has_syscall_nr(arm_insns, arm_count, 117u)); /* aarch64 ptrace */
    CHECK(bpf_has_syscall_nr(arm_insns, arm_count, 280u)); /* aarch64 bpf */

    /* caps.drop=all sets the full 41-bit mask. */
    pol.caps_drop_all = true;
    CHECK(csg_sandbox_linux_cap_mask(&pol) == ((UINT64_C(1) << 41) - 1u));

    /* x32 guard instruction must be present on x86_64 (JGE 0x40000000). */
    CHECK(spec.bpf_insns[4].code == 0x35u && spec.bpf_insns[4].k == 0x40000000u);

    /* Unmapped seccomp.drop entry must fail closed with CSG_FJ_ERR_VALIDATION. */
    strcpy(pol.seccomp_drop[pol.seccomp_drop_count++], "nonexistent_syscall");
    CHECK(csg_sandbox_build_seccomp_bpf(&pol, CSG_AUDIT_ARCH_X86_64, arm_insns,
                                        CSG_LINUX_MAX_BPF_INSNS, &arm_count) == CSG_FJ_ERR_VALIDATION);

    return 0;
}

static int test_macos_backend(void) {
    csg_sandbox_policy_t pol;
    csg_macos_sandbox_spec_t spec;
    csg_macos_exec_argv_t argv;
    const char *cmd[] = { "/bin/ls", "-la" };

    csg_sandbox_policy_init(&pol);
    pol.has_private = true;
    strcpy(pol.private_dir, "/Users/test/jail");
    pol.private_tmp = true;
    pol.net_none = true;
    strcpy(pol.whitelist[pol.whitelist_count++], "/Users/test/work");
    strcpy(pol.read_only[pol.read_only_count++], "/Users/test/work/ro");
    strcpy(pol.blacklist[pol.blacklist_count++], "/Users/test/.ssh");

    CHECK(csg_sandbox_build_macos_spec(&pol, &spec) == CSG_FJ_OK);
    CHECK(spec.allow_network == false);
    CHECK(spec.has_private_root == true);
    CHECK(strstr(spec.sbpl, "(version 1)") != NULL);
    CHECK(strstr(spec.sbpl, "(deny default)") != NULL);
    CHECK(strstr(spec.sbpl, "(allow file-read* file-write* (subpath \"/Users/test/jail\"))") != NULL);
    CHECK(strstr(spec.sbpl, "(allow file-read* file-write* (subpath \"/Users/test/work\"))") != NULL);
    CHECK(strstr(spec.sbpl, "(deny file-write* (subpath \"/Users/test/work/ro\"))") != NULL);
    CHECK(strstr(spec.sbpl, "(deny file-read* file-write* (subpath \"/Users/test/.ssh\"))") != NULL);
    CHECK(strstr(spec.sbpl, "(deny network*)") != NULL);

    CHECK(csg_sandbox_build_macos_exec_argv(&spec, cmd, 2u, &argv) == CSG_FJ_OK);
    CHECK(strcmp(argv.argv[0], "sandbox-exec") == 0);
    CHECK(strcmp(argv.argv[1], "-p") == 0);
    CHECK(strcmp(argv.argv[3], "--") == 0);
    CHECK(strcmp(argv.argv[4], "/bin/ls") == 0);

    pol.net_none = false;
    CHECK(csg_sandbox_build_macos_spec(&pol, &spec) == CSG_FJ_OK);
    CHECK(spec.allow_network == true);
    CHECK(strstr(spec.sbpl, "(allow network*)") != NULL);
    return 0;
}

static int test_windows_backend(void) {
    csg_sandbox_policy_t pol;
    csg_windows_sandbox_spec_t spec;
    size_t i = 0u;
    bool saw_reg = false;
    bool saw_denied = false;
    bool saw_ro = false;

    csg_sandbox_policy_init(&pol);
    pol.has_private = true;
    strcpy(pol.private_dir, "/srv/winjail");
    pol.private_tmp = true;
    pol.noroot = true;
    pol.net_none = true;
    pol.rlimits.has_as = true;
    pol.rlimits.rlimit_as = 128ull * 1024ull * 1024ull;
    pol.rlimits.has_cpu = true;
    pol.rlimits.rlimit_cpu = 45ull;
    pol.rlimits.has_nproc = true;
    pol.rlimits.rlimit_nproc = 16ull;
    strcpy(pol.read_only[pol.read_only_count++], "/srv/winjail/cfg");
    strcpy(pol.blacklist[pol.blacklist_count++], "/srv/winjail/secret");

    CHECK(csg_sandbox_build_windows_spec(&pol, "agent-win", &spec) == CSG_FJ_OK);
    CHECK((spec.job.basic_limit_flags & CSG_WIN_JOB_LIMIT_KILL_ON_JOB_CLOSE) != 0u);
    CHECK((spec.job.basic_limit_flags & CSG_WIN_JOB_LIMIT_JOB_MEMORY) != 0u);
    CHECK(spec.job.job_memory_limit == 128ull * 1024ull * 1024ull);
    CHECK(spec.job.per_process_user_time_100ns == 450000000ull);
    CHECK(spec.job.active_process_limit == 16u);
    CHECK((spec.job.ui_restriction_flags & CSG_WIN_UILIMIT_READCLIPBOARD) != 0u);
    CHECK(spec.token.use_app_container == true);
    CHECK(spec.token.drop_admin_sid == true);
    CHECK(strcmp(spec.token.integrity_sid, "S-1-16-4096") == 0);
    CHECK(spec.token.capability_sid_count == 0u); /* net_none omits network SIDs */

    for (i = 0u; i < spec.redirects.count; i++) {
        if (spec.redirects.entries[i].kind == CSG_WIN_REDIR_REGISTRY &&
            strcmp(spec.redirects.entries[i].source, "HKCU\\Software") == 0) {
            saw_reg = true;
        }
        if (spec.redirects.entries[i].denied &&
            strcmp(spec.redirects.entries[i].source, "/srv/winjail/secret") == 0) {
            saw_denied = true;
        }
        if (spec.redirects.entries[i].read_only && !spec.redirects.entries[i].denied &&
            strcmp(spec.redirects.entries[i].source, "/srv/winjail/cfg") == 0) {
            saw_ro = true;
        }
    }
    CHECK(saw_reg && saw_denied && saw_ro);

    /* With networking enabled, internetClient capability SID is added. */
    pol.net_none = false;
    CHECK(csg_sandbox_build_windows_spec(&pol, "agent-win", &spec) == CSG_FJ_OK);
    CHECK(spec.token.capability_sid_count == 2u);
    CHECK(strcmp(spec.token.capability_sids[0], "S-1-15-3-1") == 0);
    return 0;
}

static int test_wasm_path_and_rlimit_evaluator(void) {
    csg_sandbox_policy_t pol;
    csg_sandbox_usage_t usage;
    char canon[CSG_FJ_PATH_MAX];
    char overlong[CSG_FJ_PATH_MAX + 32u];
    const char embedded_null[] = "/tmp/ok\0/etc/shadow";

    CHECK(csg_sandbox_canonicalize_path("/tmp//./sub/", canon, sizeof(canon)) == CSG_FJ_OK);
    CHECK(strcmp(canon, "/tmp/sub") == 0);
    CHECK(csg_sandbox_canonicalize_path("/tmp/../etc/passwd", canon, sizeof(canon)) == CSG_FJ_ERR_VALIDATION);
    CHECK(csg_sandbox_canonicalize_path("relative/path", canon, sizeof(canon)) == CSG_FJ_ERR_VALIDATION);
    CHECK(csg_sandbox_canonicalize_path("/tmp\\evil", canon, sizeof(canon)) == CSG_FJ_ERR_VALIDATION);

    memset(overlong, 'a', sizeof(overlong));
    overlong[0] = '/';
    overlong[sizeof(overlong) - 1u] = '\0';
    CHECK(csg_sandbox_canonicalize_path(overlong, canon, sizeof(canon)) == CSG_FJ_ERR_VALIDATION);

    csg_sandbox_policy_init(&pol);
    pol.has_private = true;
    strcpy(pol.private_dir, "/sandbox");
    pol.private_tmp = true;
    pol.private_etc = true;
    pol.net_none = true;
    strcpy(pol.whitelist[pol.whitelist_count++], "/work");
    strcpy(pol.read_only[pol.read_only_count++], "/work/ro");
    strcpy(pol.blacklist[pol.blacklist_count++], "/work/secret");
    strcpy(pol.noblacklist[pol.noblacklist_count++], "/work/secret/public.txt");
    pol.rlimits.has_as = true;
    pol.rlimits.rlimit_as = 1024u;
    pol.rlimits.has_nofile = true;
    pol.rlimits.rlimit_nofile = 4u;

    /* Prefix spoofing: /tmp2 must NOT match /tmp, /work2 must NOT match /work. */
    CHECK(csg_sandbox_check_path(&pol, "/tmp/file.txt", CSG_SB_ACCESS_READ | CSG_SB_ACCESS_WRITE) == CSG_SB_ALLOW);
    CHECK(csg_sandbox_check_path(&pol, "/tmp2/file.txt", CSG_SB_ACCESS_READ) == CSG_SB_DENY_NOT_WHITELISTED);
    CHECK(csg_sandbox_check_path(&pol, "/work/src/main.c", CSG_SB_ACCESS_WRITE) == CSG_SB_ALLOW);
    CHECK(csg_sandbox_check_path(&pol, "/work2/src/main.c", CSG_SB_ACCESS_READ) == CSG_SB_DENY_NOT_WHITELISTED);
    CHECK(csg_sandbox_check_path(&pol, "/sandbox/home", CSG_SB_ACCESS_WRITE) == CSG_SB_ALLOW);
    CHECK(csg_sandbox_check_path(&pol, "/etc/hosts", CSG_SB_ACCESS_READ) == CSG_SB_ALLOW);
    CHECK(csg_sandbox_check_path(&pol, "/etc/hosts", CSG_SB_ACCESS_WRITE) == CSG_SB_DENY_READ_ONLY);

    /* Blacklist + noblacklist override + read-only enforcement. */
    CHECK(csg_sandbox_check_path(&pol, "/work/ro/cfg.ini", CSG_SB_ACCESS_READ) == CSG_SB_ALLOW);
    CHECK(csg_sandbox_check_path(&pol, "/work/ro/cfg.ini", CSG_SB_ACCESS_WRITE) == CSG_SB_DENY_READ_ONLY);
    CHECK(csg_sandbox_check_path(&pol, "/work/secret/key.pem", CSG_SB_ACCESS_READ) == CSG_SB_DENY_BLACKLIST);
    CHECK(csg_sandbox_check_path(&pol, "/work/secret/public.txt", CSG_SB_ACCESS_READ) == CSG_SB_ALLOW);

    /* Embedded null byte and traversal rejection. */
    CHECK(csg_sandbox_check_path_n(&pol, embedded_null, sizeof(embedded_null) - 1u, CSG_SB_ACCESS_READ) == CSG_SB_DENY_INVALID_PATH);
    CHECK(csg_sandbox_check_path(&pol, "/work/../etc/shadow", CSG_SB_ACCESS_READ) == CSG_SB_DENY_INVALID_PATH);
    CHECK(csg_sandbox_check_path(&pol, overlong, CSG_SB_ACCESS_READ) == CSG_SB_DENY_INVALID_PATH);

    /* Network denial. */
    CHECK(csg_sandbox_check_path(&pol, NULL, CSG_SB_ACCESS_NET) == CSG_SB_DENY_NET_NONE);
    CHECK(csg_sandbox_check_path(&pol, "/work/a", CSG_SB_ACCESS_READ | CSG_SB_ACCESS_NET) == CSG_SB_DENY_NET_NONE);

    /* Runtime rlimit check. */
    memset(&usage, 0, sizeof(usage));
    usage.mem_bytes = 512u;
    usage.open_files = 4u;
    CHECK(csg_sandbox_check_rlimits(&pol, &usage) == CSG_SB_ALLOW);
    usage.mem_bytes = 2048u;
    CHECK(csg_sandbox_check_rlimits(&pol, &usage) == CSG_SB_DENY_RLIMIT);
    usage.mem_bytes = 512u;
    usage.open_files = 5u;
    CHECK(csg_sandbox_check_rlimits(&pol, &usage) == CSG_SB_DENY_RLIMIT);

    return 0;
}

#if defined(__linux__)
static void rm_tree_local(const char *path) {
    struct stat st;
    DIR *d;
    struct dirent *ent;
    char child[CSG_FJ_PATH_MAX];
    int n;

    if (lstat(path, &st) != 0) {
        return;
    }
    if (!S_ISDIR(st.st_mode)) {
        (void)unlink(path);
        return;
    }
    d = opendir(path);
    if (d) {
        while ((ent = readdir(d)) != NULL) {
            if (strcmp(ent->d_name, ".") == 0 || strcmp(ent->d_name, "..") == 0) {
                continue;
            }
            n = snprintf(child, sizeof(child), "%s/%s", path, ent->d_name);
            if (n > 0 && (size_t)n < sizeof(child)) {
                rm_tree_local(child);
            }
        }
        (void)closedir(d);
    }
    (void)rmdir(path);
}

static int test_linux_landlock_enforcement(void) {
    char jail_dir[128];
    char unlinked_dir[128];
    char unlinked_file[160];
    char tmp_deny_file[160];
    char out[4096];
    char cmd_buf[512];
    struct stat st;
    csg_sandbox_policy_t pol;
    int ec = -1;
    FILE *fp;

    if (csg_sandbox_linux_landlock_abi() < 1) {
        return 0;
    }

    snprintf(jail_dir, sizeof(jail_dir), "/tmp/csg_fj_ll_jail_%ld", (long)getpid());
    snprintf(unlinked_dir, sizeof(unlinked_dir), "/tmp/csg_fj_ll_unlinked_%ld", (long)getpid());
    snprintf(unlinked_file, sizeof(unlinked_file), "%s/secret.txt", unlinked_dir);
    snprintf(tmp_deny_file, sizeof(tmp_deny_file), "/tmp/csg_fj_ll_tmpdeny_%ld", (long)getpid());

    rm_tree_local(jail_dir);
    rm_tree_local(unlinked_dir);
    (void)unlink(tmp_deny_file);

    CHECK(mkdir(jail_dir, 0755) == 0);
    CHECK(mkdir(unlinked_dir, 0755) == 0);
    fp = fopen(unlinked_file, "w");
    CHECK(fp != NULL);
    fputs("top-secret-unlinked", fp);
    fclose(fp);

    csg_sandbox_policy_init(&pol);
    pol.has_private = true;
    strcpy(pol.private_dir, jail_dir);
    pol.private_tmp = true;

    /* Safe pseudo-devices must be readable/writable inside a Landlock jail. */
    {
        const char *cmd[] = { "/bin/sh", "-c", "echo ok > /dev/null && cat /dev/null" };
        CHECK(csg_sandbox_spawn(&pol, "ll-devnull", cmd, 3u, 5000u, out, sizeof(out), &ec) == CSG_FJ_OK);
        CHECK(ec == 0);
    }
    {
        const char *cmd[] = {
            "/bin/sh", "-c",
            "head -c 4 /dev/zero > /dev/null && head -c 4 /dev/urandom > /dev/null && head -c 4 /dev/random > /dev/null"
        };
        CHECK(csg_sandbox_spawn(&pol, "ll-devs", cmd, 3u, 5000u, out, sizeof(out), &ec) == CSG_FJ_OK);
        CHECK(ec == 0);
    }
    {
        const char *cmd[] = { "/bin/sh", "-c", "echo x > /dev/full" };
        CHECK(csg_sandbox_spawn(&pol, "ll-devfull", cmd, 3u, 5000u, out, sizeof(out), &ec) == CSG_FJ_OK);
        CHECK(ec != 0);
        CHECK(strstr(out, "Permission denied") == NULL);
    }

    /* Writable jail dir supports O_TRUNC redirection and git status. */
    {
        const char *cmd[] = {
            "/bin/sh", "-c",
            "echo first > f.txt && echo second > f.txt && cat f.txt"
        };
        CHECK(csg_sandbox_spawn(&pol, "ll-trunc", cmd, 3u, 5000u, out, sizeof(out), &ec) == CSG_FJ_OK);
        CHECK(ec == 0);
        CHECK(strstr(out, "second") != NULL);
        CHECK(strstr(out, "first") == NULL);
    }
    {
        const char *cmd[] = { "/bin/sh", "-c", "git init -q && git status --short" };
        CHECK(csg_sandbox_spawn(&pol, "ll-git", cmd, 3u, 5000u, out, sizeof(out), &ec) == CSG_FJ_OK);
        CHECK(ec == 0);
    }

    /* /etc/shadow, /tmp (privateTmp=true), and unlinked dirs remain strictly denied. */
    {
        const char *cmd[] = { "/bin/cat", "/etc/shadow" };
        CHECK(csg_sandbox_spawn(&pol, "ll-shadow", cmd, 2u, 5000u, out, sizeof(out), &ec) == CSG_FJ_OK);
        CHECK(ec != 0);
    }
    {
        const char *cmd[] = { "/bin/sh", "-c", cmd_buf };
        snprintf(cmd_buf, sizeof(cmd_buf), "touch %s", tmp_deny_file);
        CHECK(csg_sandbox_spawn(&pol, "ll-tmpdeny", cmd, 3u, 5000u, out, sizeof(out), &ec) == CSG_FJ_OK);
        CHECK(ec != 0);
        CHECK(stat(tmp_deny_file, &st) != 0);
    }
    {
        const char *cmd[] = { "/bin/cat", unlinked_file };
        CHECK(csg_sandbox_spawn(&pol, "ll-unlinked", cmd, 2u, 5000u, out, sizeof(out), &ec) == CSG_FJ_OK);
        CHECK(ec != 0);
        CHECK(strstr(out, "top-secret-unlinked") == NULL);
    }

    (void)unlink(tmp_deny_file);
    rm_tree_local(unlinked_dir);
    rm_tree_local(jail_dir);
    return 0;
}
#endif

int main(void) {
    if (test_defaults_and_roundtrip() != 0) {
        return 1;
    }
    if (test_host_and_proxychains_argv() != 0) {
        return 1;
    }
    if (test_remote_argv_and_shell_format() != 0) {
        return 1;
    }
    if (test_parse_list() != 0) {
        return 1;
    }
    if (test_injection_rejection() != 0) {
        return 1;
    }
    if (test_profile_parser() != 0) {
        return 1;
    }
    if (test_linux_backend() != 0) {
        return 1;
    }
#if defined(__linux__)
    if (test_linux_landlock_enforcement() != 0) {
        return 1;
    }
#endif
    if (test_macos_backend() != 0) {
        return 1;
    }
    if (test_windows_backend() != 0) {
        return 1;
    }
    if (test_wasm_path_and_rlimit_evaluator() != 0) {
        return 1;
    }
    printf("[PASS] csg_test_firejail: all checks passed (platform=%s)\n",
           csg_sandbox_platform_name(csg_sandbox_detect_platform()));
    return 0;
}
