/*
 * CantSeeGravity headless C11 UDP daemon for end-to-end perf harness.
 * Speaks real CSG1 protocol over a real OS loopback UDP socket,
 * runs csg_ide_t in CSG_MODE_SERVER, and echoes scripted conversation turns.
 */
#define _POSIX_C_SOURCE 200809L

#include "ide/csg_ide.h"
#include "net/csg_socket.h"
#include "net/csg_transport.h"

#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/select.h>
#include <time.h>

static volatile sig_atomic_t g_stop = 0;

static void on_sig(int sig) {
    (void)sig;
    g_stop = 1;
}

static long read_vm_rss_kib(void) {
    FILE *f = fopen("/proc/self/status", "r");
    if (!f) return -1;
    char line[256];
    long rss = -1;
    while (fgets(line, sizeof(line), f)) {
        if (strncmp(line, "VmRSS:", 6) == 0) {
            if (sscanf(line + 6, "%ld", &rss) == 1) break;
        }
    }
    fclose(f);
    return rss;
}

static uint8_t         g_arena[256u * 1024u];
static csg_ide_t       g_ide;
static csg_udp_sock_t  g_udp;
static csg_socket_t    g_sock;
static csg_transport_t g_srv;

int main(int argc, char **argv) {
    uint16_t bind_port = 0;
    if (argc >= 2) {
        bind_port = (uint16_t)atoi(argv[1]);
    }
    signal(SIGINT, on_sig);
    signal(SIGTERM, on_sig);

    csg_ide_init_buffer(&g_ide, CSG_MODE_SERVER, g_arena, sizeof(g_arena), 1829.0f, 983.0f);
    if (!csg_socket_open_udp(&g_sock, &g_udp, bind_port)) {
        fprintf(stderr, "ERR: failed to open UDP socket\n");
        return 1;
    }
    csg_transport_init(&g_srv, &g_sock, CSG_ROLE_SERVER, 0x5045524600000001ULL);

    uint16_t port = g_sock.local_port(&g_sock);
    printf("READY port=%u rss_kib=%ld\n", (unsigned)port, read_vm_rss_kib());
    fflush(stdout);

    uint8_t rx_buf[CSG_MAX_MESSAGE_SIZE];
    char reply_buf[512];
    uint32_t turns = 0;
    int fd = (int)g_udp.fd;

    while (!g_stop) {
        fd_set rfds;
        FD_ZERO(&rfds);
        FD_SET(fd, &rfds);
        struct timeval tv;
        tv.tv_sec = 0;
        tv.tv_usec = 5000; /* 5 ms wake for retransmit/ack timers */
        (void)select(fd + 1, &rfds, NULL, NULL, &tv);

        uint64_t now = csg_now_ms();
        csg_transport_poll(&g_srv, now);

        csg_channel_t ch = CSG_CHAN_UNRELIABLE;
        int n = csg_transport_recv(&g_srv, rx_buf, sizeof(rx_buf) - 1u, &ch);
        while (n > 0) {
            rx_buf[n] = '\0';
            if (strcmp((const char *)rx_buf, "__QUIT__") == 0) {
                csg_transport_poll(&g_srv, csg_now_ms());
                g_stop = 1;
                break;
            }
            turns++;
            int rlen = snprintf(
                reply_buf, sizeof(reply_buf),
                "turn=%u rss_kib=%ld rx_bytes=%d echo=%.*s",
                turns, read_vm_rss_kib(), n, n > 120 ? 120 : n, (const char *)rx_buf
            );
            if (rlen > 0) {
                csg_transport_send(&g_srv, CSG_CHAN_RELIABLE_ORDERED,
                                   (const uint8_t *)reply_buf, (size_t)rlen);
                csg_transport_poll(&g_srv, csg_now_ms());
            }
            n = csg_transport_recv(&g_srv, rx_buf, sizeof(rx_buf) - 1u, &ch);
        }
    }

    printf("DONE turns=%u pkts_rx=%llu pkts_tx=%llu rss_kib=%ld\n",
           turns,
           (unsigned long long)g_srv.stats.packets_rx,
           (unsigned long long)g_srv.stats.packets_tx,
           read_vm_rss_kib());
    fflush(stdout);
    g_sock.close(&g_sock);
    return 0;
}
