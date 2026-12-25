#include "infra/csg_infra_ssh.h"

#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void ssh_copy(char *dst, size_t cap, const char *src) {
    if (!dst || cap == 0) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= cap) n = cap - 1;
    memcpy(dst, src, n);
    dst[n] = '\0';
}

static bool eq_ci(const char *a, const char *b) {
    while (*a && *b) {
        if (tolower((unsigned char)*a) != tolower((unsigned char)*b)) return false;
        a++;
        b++;
    }
    return *a == '\0' && *b == '\0';
}

void csg_ssh_init(csg_ssh_remote_t *ssh, csg_ssh_kind_t kind) {
    if (!ssh) return;
    memset(ssh, 0, sizeof(*ssh));
    ssh->kind = kind;
    ssh->last_request_id = 1000u;
    ssh_copy(ssh->config_file, sizeof(ssh->config_file), "~/.ssh/config");
}

size_t csg_ssh_parse_config(csg_ssh_remote_t *ssh,
                            const char *config_text,
                            const char *config_path) {
    if (!ssh || !config_text) return 0;
    ssh->host_count = 0;
    if (config_path && config_path[0]) {
        ssh_copy(ssh->config_file, sizeof(ssh->config_file), config_path);
    }
    csg_ssh_host_t *cur = NULL;
    const char *p = config_text;
    while (*p) {
        const char *eol = strchr(p, '\n');
        size_t len = eol ? (size_t)(eol - p) : strlen(p);
        char line[256];
        if (len >= sizeof(line)) len = sizeof(line) - 1;
        memcpy(line, p, len);
        line[len] = '\0';
        p = eol ? eol + 1 : p + len;

        char *s = line;
        while (*s && isspace((unsigned char)*s)) s++;
        if (*s == '\0' || *s == '#') continue;
        char *key = s;
        while (*s && !isspace((unsigned char)*s) && *s != '=') s++;
        if (*s == '\0') continue;
        *s++ = '\0';
        while (*s && (isspace((unsigned char)*s) || *s == '=')) s++;
        char *val = s;
        size_t vlen = strlen(val);
        while (vlen > 0 && isspace((unsigned char)val[vlen - 1])) val[--vlen] = '\0';
        if (vlen == 0) continue;

        if (eq_ci(key, "Host")) {
            if (strchr(val, '*') || strchr(val, '?')) {
                cur = NULL;
                continue;
            }
            if (ssh->host_count >= CSG_SSH_MAX_HOSTS) {
                cur = NULL;
                continue;
            }
            cur = &ssh->hosts[ssh->host_count++];
            memset(cur, 0, sizeof(*cur));
            ssh_copy(cur->alias, sizeof(cur->alias), val);
            ssh_copy(cur->hostname, sizeof(cur->hostname), val);
            ssh_copy(cur->config_file, sizeof(cur->config_file), ssh->config_file);
            cur->port = 22u;
        } else if (cur) {
            if (eq_ci(key, "HostName")) {
                ssh_copy(cur->hostname, sizeof(cur->hostname), val);
            } else if (eq_ci(key, "User")) {
                ssh_copy(cur->user, sizeof(cur->user), val);
            } else if (eq_ci(key, "Port")) {
                long pv = strtol(val, NULL, 10);
                if (pv > 0 && pv <= 65535) cur->port = (uint16_t)pv;
            }
        }
    }
    return ssh->host_count;
}

bool csg_ssh_choose_config_file(csg_ssh_remote_t *ssh, const char *path) {
    if (!ssh || !path || !path[0]) return false;
    ssh_copy(ssh->config_file, sizeof(ssh->config_file), path);
    return true;
}

size_t csg_ssh_list_hosts(const csg_ssh_remote_t *ssh,
                          csg_ssh_host_t *out,
                          size_t cap) {
    if (!ssh) return 0;
    if (!out || cap == 0) return ssh->host_count;
    size_t n = ssh->host_count < cap ? ssh->host_count : cap;
    memcpy(out, ssh->hosts, n * sizeof(csg_ssh_host_t));
    return n;
}

bool csg_ssh_forget_recent_host(csg_ssh_remote_t *ssh,
                                const char *host,
                                const char *config_file) {
    if (!ssh || !host || !host[0]) return false;
    bool found = false;
    for (size_t i = 0; i < ssh->host_count; ++i) {
        if (strcmp(ssh->hosts[i].alias, host) == 0 &&
            (!config_file || !config_file[0] ||
             strcmp(ssh->hosts[i].config_file, config_file) == 0)) {
            ssh->hosts[i].recent = false;
            found = true;
        }
    }
    return found;
}

bool csg_ssh_connect(csg_ssh_remote_t *ssh,
                     const char *host,
                     const char *intent,
                     csg_ssh_progress_cb_t on_progress,
                     void *user_data) {
    if (!ssh || !host || !host[0]) return false;
    uint32_t req_id = ++ssh->last_request_id;
    if (on_progress) on_progress(req_id, "Resolving SSH host", user_data);
    for (size_t i = 0; i < ssh->host_count; ++i) {
        if (strcmp(ssh->hosts[i].alias, host) == 0) {
            ssh->hosts[i].recent = true;
            break;
        }
    }
    ssh->kind = CSG_SSH_KIND_SSH;
    ssh_copy(ssh->active_host, sizeof(ssh->active_host), host);
    ssh->server_running = true;
    if (intent && intent[0]) {
        ssh_copy(ssh->pending_intent, sizeof(ssh->pending_intent), intent);
    }
    if (on_progress) on_progress(req_id, "Connected to remote server", user_data);
    return true;
}

bool csg_ssh_stop_server(csg_ssh_remote_t *ssh) {
    if (!ssh || !ssh->server_running) return false;
    ssh->server_running = false;
    ssh->active_host[0] = '\0';
    return true;
}

bool csg_ssh_set_intent(csg_ssh_remote_t *ssh, const char *intent) {
    if (!ssh || !intent || !intent[0]) return false;
    ssh_copy(ssh->pending_intent, sizeof(ssh->pending_intent), intent);
    return true;
}

bool csg_ssh_take_intent(csg_ssh_remote_t *ssh, char *out, size_t out_cap) {
    if (!ssh || !out || out_cap == 0 || ssh->pending_intent[0] == '\0') return false;
    ssh_copy(out, out_cap, ssh->pending_intent);
    ssh->pending_intent[0] = '\0';
    return true;
}

bool csg_ssh_open_local_window(csg_ssh_remote_t *ssh) {
    if (!ssh) return false;
    ssh->local_window_requested = true;
    ssh->kind = CSG_SSH_KIND_LOCAL;
    return true;
}

int csg_ssh_get_state_json(const csg_ssh_remote_t *ssh, char *out, size_t out_cap) {
    if (!ssh || !out || out_cap < 32) return -1;
    int n = snprintf(out, out_cap,
                     "{\"kind\":\"%s\",\"host\":\"%s\",\"configFile\":\"%s\","
                     "\"serverRunning\":%s,\"hostCount\":%zu}",
                     ssh->kind == CSG_SSH_KIND_SSH ? "ssh" : "local",
                     ssh->active_host,
                     ssh->config_file,
                     ssh->server_running ? "true" : "false",
                     ssh->host_count);
    if (n < 0 || (size_t)n >= out_cap) return -1;
    return n;
}
