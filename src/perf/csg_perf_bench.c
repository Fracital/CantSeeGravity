/*
 * CantSeeGravity C11 startup, steady-state, transport, snow, VDOM, and memory benchmark.
 * Measures every phase with CLOCK_MONOTONIC and /proc/self/status VmRSS.
 */
#define _POSIX_C_SOURCE 200809L

#include "ide/csg_ide.h"
#include "net/csg_proto.h"
#include "net/csg_socket.h"
#include "net/csg_transport.h"
#include "snow/csg_snow.h"
#include "ui/csg_settings.h"
#include "web/csg_app_ui.h"
#include "web/csg_vdom.h"

extern void csg_perf_bench_accounts_and_providers(
    double *out_accounts_ms,
    double *out_providers_ms,
    size_t *out_provider_count,
    size_t *out_headers_built,
    size_t *out_sizeof_account_store
);

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

static uint64_t mono_ns(void) {
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000000000ULL + (uint64_t)ts.tv_nsec;
}

static long read_vm_status_kib(const char *key) {
    FILE *f = fopen("/proc/self/status", "r");
    if (!f) return -1;
    char line[256];
    long val = -1;
    size_t klen = strlen(key);
    while (fgets(line, sizeof(line), f)) {
        if (strncmp(line, key, klen) == 0) {
            if (sscanf(line + klen, "%ld", &val) == 1) break;
        }
    }
    fclose(f);
    return val;
}

/* Keep large structs static so stack usage stays tiny and matches WASM layout. */
static uint8_t              g_ide_arena[256u * 1024u];
static csg_ide_t            g_ide;
static csg_web_app_t        g_app;
static csg_udp_sock_t       g_udp_s;
static csg_udp_sock_t       g_udp_c;
static csg_socket_t         g_sock_s;
static csg_socket_t         g_sock_c;
static csg_transport_t      g_srv;
static csg_transport_t      g_cli;
static csg_web_sock_t       g_web_sock;
static csg_socket_t         g_wsock;
static csg_transport_t      g_wtrans;

int main(void) {
    long rss_start = read_vm_status_kib("VmRSS:");
    uint64_t t0, t1;

    /* 1. Socket setup (OS UDP bind + nonblocking) */
    t0 = mono_ns();
    bool ok_s = csg_socket_open_udp(&g_sock_s, &g_udp_s, 0);
    bool ok_c = csg_socket_open_udp(&g_sock_c, &g_udp_c, 0);
    t1 = mono_ns();
    double udp_setup_ms = (double)(t1 - t0) / 1e6;
    if (!ok_s || !ok_c) {
        fprintf(stderr, "ERR: UDP socket open failed\n");
        return 1;
    }

    /* 2. Config, settings, theme, and IDE core init */
    t0 = mono_ns();
    csg_settings_state_t settings;
    csg_settings_init_defaults(&settings);
    csg_ide_init_buffer(&g_ide, CSG_MODE_CLIENT, g_ide_arena, sizeof(g_ide_arena), 1829.0f, 983.0f);
    t1 = mono_ns();
    double config_ide_ms = (double)(t1 - t0) / 1e6;

    /* 3 & 4. Account store load + provider and model table load */
    double accounts_ms = 0.0;
    double providers_ms = 0.0;
    size_t provider_count = 0;
    size_t headers_built = 0;
    size_t sizeof_account_store = 0;
    csg_perf_bench_accounts_and_providers(
        &accounts_ms, &providers_ms, &provider_count, &headers_built, &sizeof_account_store
    );

    /* 5. First VDOM mount + commit */
    csg_socket_init_web(&g_wsock, &g_web_sock, CSG_WEB_BACKEND_WEBTRANSPORT, 1u);
    csg_transport_init(&g_wtrans, &g_wsock, CSG_ROLE_CLIENT, 0x1122334455667788ULL);
    t0 = mono_ns();
    csg_web_app_init(&g_app, &g_ide, &g_wtrans, "webtransport");
    uint32_t init_patch = csg_web_app_render(&g_app);
    t1 = mono_ns();
    double vdom_mount_ms = (double)(t1 - t0) / 1e6;
    uint32_t init_ops = g_app.vdom.patch_op_count;
    uint64_t allocs_after_init = g_app.vdom.alloc_count;

    long rss_after_init = read_vm_status_kib("VmRSS:");

    /* 6. VDOM incremental patch sizes per event */
    t0 = mono_ns();
    uint32_t patch_panel = csg_web_app_dispatch_event(&g_app, 13, CSG_EV_CLICK, "", 0);
    t1 = mono_ns();
    double ev_panel_us = (double)(t1 - t0) / 1e3;

    t0 = mono_ns();
    uint32_t patch_sidebar = csg_web_app_dispatch_event(&g_app, 6, CSG_EV_CLICK, "", 0);
    t1 = mono_ns();
    double ev_sidebar_us = (double)(t1 - t0) / 1e3;

    t0 = mono_ns();
    uint32_t patch_theme = csg_web_app_dispatch_event(&g_app, 7, CSG_EV_CLICK, "", 0);
    t1 = mono_ns();
    double ev_theme_us = (double)(t1 - t0) / 1e3;

    const char *prompt_txt = "Explain the VDOM patch format and optimize startup latency";
    t0 = mono_ns();
    uint32_t patch_input = csg_web_app_dispatch_event(&g_app, 26, CSG_EV_INPUT, prompt_txt, strlen(prompt_txt));
    t1 = mono_ns();
    double ev_input_us = (double)(t1 - t0) / 1e3;

    t0 = mono_ns();
    uint32_t patch_submit = csg_web_app_dispatch_event(&g_app, 27, CSG_EV_CLICK, "", 0);
    t1 = mono_ns();
    double ev_submit_us = (double)(t1 - t0) / 1e3;

    /* 7. Steady-state idle cost (100,000 idle ticks) */
    csg_ide_set_focus(&g_ide, false);
    const int idle_iters = 100000;
    uint32_t idle_work = 0;
    t0 = mono_ns();
    for (int i = 0; i < idle_iters; i++) {
        if (csg_ide_tick(&g_ide, 0.016667f)) idle_work++;
        idle_work += csg_vdom_idle_tick(&g_app.vdom);
    }
    t1 = mono_ns();
    double idle_ns_per_tick = (double)(t1 - t0) / (double)idle_iters;
    long rss_after_idle = read_vm_status_kib("VmRSS:");

    /* 8. Snow layer per-frame cost (default ctx=0.25 vs max ctx=1.0 + puffs) */
    csg_snow_state_t snow;
    csg_snow_rect_t comp_rect = { 530.0f, 840.0f, 768.0f, 96.0f };
    csg_snow_init(&snow, comp_rect, 92.0f, 5u);
    float vbuf[CSG_SNOW_MAX_FLAKES * 4u];
    float pbuf[CSG_SNOW_MAX_PUFFS * 4u];
    const int snow_frames = 10000;

    uint32_t flakes_def = 0;
    t0 = mono_ns();
    for (int i = 0; i < snow_frames; i++) {
        csg_snow_step(&snow, 0.016667f);
        flakes_def = csg_snow_pack_vertices(&snow, vbuf, CSG_SNOW_MAX_FLAKES);
    }
    t1 = mono_ns();
    double snow_def_us = (double)(t1 - t0) / ((double)snow_frames * 1e3);

    csg_snow_set_context_fraction(&snow, 1.0f, false, true);
    csg_snow_puff(&snow, 28u, 0.5f, false);
    uint32_t flakes_max = 0, puffs_max = 0;
    t0 = mono_ns();
    for (int i = 0; i < snow_frames; i++) {
        if (!csg_snow_has_active_puffs(&snow)) {
            csg_snow_puff(&snow, 28u, 0.5f, false);
        }
        csg_snow_step(&snow, 0.016667f);
        flakes_max = csg_snow_pack_vertices(&snow, vbuf, CSG_SNOW_MAX_FLAKES);
        puffs_max = csg_snow_pack_puffs(&snow, pbuf, CSG_SNOW_MAX_PUFFS);
    }
    t1 = mono_ns();
    double snow_max_us = (double)(t1 - t0) / ((double)snow_frames * 1e3);

    /* 9. CRC32 throughput (bit-by-bit in csg_proto.h) */
    uint8_t crc_buf[1200];
    memset(crc_buf, 0x5A, sizeof(crc_buf));
    const int crc_iters = 20000;
    volatile uint32_t crc_sink = 0;
    t0 = mono_ns();
    for (int i = 0; i < crc_iters; i++) {
        crc_sink ^= csg_crc32_update(0u, crc_buf, sizeof(crc_buf));
    }
    t1 = mono_ns();
    double crc_sec = (double)(t1 - t0) / 1e9;
    double crc_mbps = ((double)crc_iters * (double)sizeof(crc_buf)) / (1024.0 * 1024.0 * crc_sec);

    /* 10. Real OS UDP loopback handshake + message RTT/throughput */
    csg_transport_init(&g_srv, &g_sock_s, CSG_ROLE_SERVER, 0x101u);
    csg_transport_init(&g_cli, &g_sock_c, CSG_ROLE_CLIENT, 0x202u);
    uint16_t srv_port = g_sock_s.local_port(&g_sock_s);
    csg_addr_t srv_addr = csg_addr_loopback(srv_port);

    t0 = mono_ns();
    csg_transport_connect(&g_cli, &srv_addr);
    for (int i = 0; i < 1000 && g_cli.state != CSG_STATE_CONNECTED; i++) {
        uint64_t now = csg_now_ms();
        csg_transport_poll(&g_srv, now);
        csg_transport_poll(&g_cli, now);
    }
    t1 = mono_ns();
    double udp_handshake_us = (double)(t1 - t0) / 1e3;

    const int msg_count = 500;
    uint8_t tx_msg[256];
    uint8_t rx_msg[CSG_MAX_MESSAGE_SIZE];
    memset(tx_msg, 'A', sizeof(tx_msg));
    int delivered = 0;
    t0 = mono_ns();
    for (int i = 0; i < msg_count; i++) {
        csg_transport_send(&g_cli, CSG_CHAN_RELIABLE_ORDERED, tx_msg, sizeof(tx_msg));
        for (int spin = 0; spin < 200; spin++) {
            uint64_t now = csg_now_ms();
            csg_transport_poll(&g_srv, now);
            csg_channel_t ch = CSG_CHAN_UNRELIABLE;
            int n = csg_transport_recv(&g_srv, rx_msg, sizeof(rx_msg), &ch);
            if (n == (int)sizeof(tx_msg)) {
                delivered++;
                csg_transport_poll(&g_cli, now);
                break;
            }
            csg_transport_poll(&g_cli, now);
        }
    }
    t1 = mono_ns();
    double udp_msg_us = (double)(t1 - t0) / ((double)(delivered > 0 ? delivered : 1) * 1e3);
    uint64_t udp_bytes_tx = g_cli.stats.bytes_tx;
    uint64_t udp_pkts_tx = g_cli.stats.packets_tx;

    g_sock_c.close(&g_sock_c);
    g_sock_s.close(&g_sock_s);

    long rss_end = read_vm_status_kib("VmRSS:");
    long hwm_end = read_vm_status_kib("VmHWM:");

    printf("{\n");
    printf("  \"startup_ms\": {\n");
    printf("    \"udp_socket_setup\": %.4f,\n", udp_setup_ms);
    printf("    \"config_and_ide_init\": %.4f,\n", config_ide_ms);
    printf("    \"accounts_load\": %.4f,\n", accounts_ms);
    printf("    \"providers_and_headers\": %.4f,\n", providers_ms);
    printf("    \"vdom_first_mount\": %.4f\n", vdom_mount_ms);
    printf("  },\n");
    printf("  \"providers_loaded\": %zu,\n", provider_count);
    printf("  \"headers_built\": %zu,\n", headers_built);
    printf("  \"vdom\": {\n");
    printf("    \"init_patch_bytes\": %u,\n", init_patch);
    printf("    \"init_ops\": %u,\n", init_ops);
    printf("    \"allocs_after_init\": %llu,\n", (unsigned long long)allocs_after_init);
    printf("    \"allocs_final\": %llu,\n", (unsigned long long)g_app.vdom.alloc_count);
    printf("    \"event_panel_patch_bytes\": %u,\n", patch_panel);
    printf("    \"event_panel_us\": %.2f,\n", ev_panel_us);
    printf("    \"event_sidebar_patch_bytes\": %u,\n", patch_sidebar);
    printf("    \"event_sidebar_us\": %.2f,\n", ev_sidebar_us);
    printf("    \"event_theme_patch_bytes\": %u,\n", patch_theme);
    printf("    \"event_theme_us\": %.2f,\n", ev_theme_us);
    printf("    \"event_input_patch_bytes\": %u,\n", patch_input);
    printf("    \"event_input_us\": %.2f,\n", ev_input_us);
    printf("    \"event_submit_patch_bytes\": %u,\n", patch_submit);
    printf("    \"event_submit_us\": %.2f\n", ev_submit_us);
    printf("  },\n");
    printf("  \"idle\": {\n");
    printf("    \"iters\": %d,\n", idle_iters);
    printf("    \"work_emitted\": %u,\n", idle_work);
    printf("    \"ns_per_tick\": %.2f,\n", idle_ns_per_tick);
    printf("    \"idle_ticks_recorded\": %llu\n", (unsigned long long)g_app.vdom.idle_ticks);
    printf("  },\n");
    printf("  \"snow\": {\n");
    printf("    \"default_active_flakes\": %u,\n", flakes_def);
    printf("    \"default_vertex_bytes\": %u,\n", flakes_def * 4u * (uint32_t)sizeof(float));
    printf("    \"default_frame_us\": %.3f,\n", snow_def_us);
    printf("    \"max_active_flakes\": %u,\n", flakes_max);
    printf("    \"max_active_puffs\": %u,\n", puffs_max);
    printf("    \"max_vertex_bytes\": %u,\n", (flakes_max + puffs_max) * 4u * (uint32_t)sizeof(float));
    printf("    \"max_frame_us\": %.3f,\n", snow_max_us);
    printf("    \"sizeof_snow_state\": %zu\n", sizeof(csg_snow_state_t));
    printf("  },\n");
    printf("  \"transport\": {\n");
    printf("    \"header_bytes\": %u,\n", (unsigned)CSG_HEADER_SIZE);
    printf("    \"crc32_mb_per_sec\": %.2f,\n", crc_mbps);
    printf("    \"crc32_sink\": %u,\n", (unsigned)crc_sink);
    printf("    \"udp_handshake_us\": %.2f,\n", udp_handshake_us);
    printf("    \"udp_msgs_delivered\": %d,\n", delivered);
    printf("    \"udp_us_per_256b_msg\": %.2f,\n", udp_msg_us);
    printf("    \"udp_bytes_tx\": %llu,\n", (unsigned long long)udp_bytes_tx);
    printf("    \"udp_pkts_tx\": %llu\n", (unsigned long long)udp_pkts_tx);
    printf("  },\n");
    printf("  \"memory\": {\n");
    printf("    \"vmrss_start_kib\": %ld,\n", rss_start);
    printf("    \"vmrss_after_init_kib\": %ld,\n", rss_after_init);
    printf("    \"vmrss_after_idle_kib\": %ld,\n", rss_after_idle);
    printf("    \"vmrss_end_kib\": %ld,\n", rss_end);
    printf("    \"vmhwm_kib\": %ld,\n", hwm_end);
    printf("    \"sizeof_csg_vdom_t\": %zu,\n", sizeof(csg_vdom_t));
    printf("    \"sizeof_csg_vdom_node_t\": %zu,\n", sizeof(csg_vdom_node_t));
    printf("    \"sizeof_csg_ide_t\": %zu,\n", sizeof(csg_ide_t));
    printf("    \"sizeof_csg_transport_t\": %zu,\n", sizeof(csg_transport_t));
    printf("    \"sizeof_csg_account_store_t\": %zu\n", sizeof_account_store);
    printf("  }\n");
    printf("}\n");
    return 0;
}
