#ifndef CSG_INFRA_SSH_H
#define CSG_INFRA_SSH_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

#define CSG_SSH_MAX_HOSTS 32u

typedef enum {
    CSG_SSH_KIND_LOCAL = 0,
    CSG_SSH_KIND_SSH = 1
} csg_ssh_kind_t;

typedef struct {
    char alias[64];
    char hostname[128];
    char user[64];
    char config_file[160];
    uint16_t port;
    bool recent;
} csg_ssh_host_t;

typedef void (*csg_ssh_progress_cb_t)(uint32_t request_id,
                                      const char *message,
                                      void *user_data);

typedef struct {
    csg_ssh_kind_t kind;
    char active_host[64];
    char config_file[160];
    char pending_intent[32];
    bool server_running;
    bool local_window_requested;
    uint32_t last_request_id;
    csg_ssh_host_t hosts[CSG_SSH_MAX_HOSTS];
    size_t host_count;
} csg_ssh_remote_t;

void csg_ssh_init(csg_ssh_remote_t *ssh, csg_ssh_kind_t kind);

/* Parses OpenSSH config text (e.g. ~/.ssh/config) into host entries */
size_t csg_ssh_parse_config(csg_ssh_remote_t *ssh,
                            const char *config_text,
                            const char *config_path);

/* IPC channels (parity/reverse/asar/dist/preload.js L359-453) */
bool csg_ssh_choose_config_file(csg_ssh_remote_t *ssh, const char *path);
size_t csg_ssh_list_hosts(const csg_ssh_remote_t *ssh,
                          csg_ssh_host_t *out,
                          size_t cap);
bool csg_ssh_forget_recent_host(csg_ssh_remote_t *ssh,
                                const char *host,
                                const char *config_file);
bool csg_ssh_connect(csg_ssh_remote_t *ssh,
                     const char *host,
                     const char *intent,
                     csg_ssh_progress_cb_t on_progress,
                     void *user_data);
bool csg_ssh_stop_server(csg_ssh_remote_t *ssh);
bool csg_ssh_set_intent(csg_ssh_remote_t *ssh, const char *intent);
bool csg_ssh_take_intent(csg_ssh_remote_t *ssh, char *out, size_t out_cap);
bool csg_ssh_open_local_window(csg_ssh_remote_t *ssh);
int csg_ssh_get_state_json(const csg_ssh_remote_t *ssh, char *out, size_t out_cap);

#ifdef __cplusplus
}
#endif

#endif
