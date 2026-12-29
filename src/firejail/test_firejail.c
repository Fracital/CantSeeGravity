#include "firejail/csg_firejail.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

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
    printf("[PASS] csg_test_firejail: all checks passed\n");
    return 0;
}
