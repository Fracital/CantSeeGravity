#define _POSIX_C_SOURCE 200809L

#include "net/csg_http_client.h"

#include <arpa/inet.h>
#include <netinet/in.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <time.h>
#include <unistd.h>

static int g_failures = 0;

#define CHECK(cond, msg)                                              \
    do {                                                              \
        if (!(cond)) {                                                \
            fprintf(stderr, "FAIL: %s (line %d)\n", (msg), __LINE__); \
            ++g_failures;                                             \
        }                                                             \
    } while (0)

static void add_header(csg_header_list_t *list, const char *name, const char *value) {
    if (list->count >= CSG_MAX_HEADERS) {
        return;
    }
    csg_http_header_t *h = &list->items[list->count++];
    snprintf(h->name, sizeof(h->name), "%s", name);
    snprintf(h->value, sizeof(h->value), "%s", value);
}

typedef struct test_server {
    int listen_fd;
    uint16_t port;
    pthread_t thread;
    char captured_req[8192];
    size_t captured_len;
    const char *response_wire;
    size_t response_len;
    int sleep_before_resp_ms;
} test_server_t;

static void *server_thread_fn(void *arg) {
    test_server_t *srv = (test_server_t *)arg;
    struct sockaddr_in cli;
    socklen_t cli_len = sizeof(cli);
    int cfd = accept(srv->listen_fd, (struct sockaddr *)&cli, &cli_len);
    if (cfd < 0) {
        return NULL;
    }

    size_t total = 0u;
    while (total + 1u < sizeof(srv->captured_req)) {
        ssize_t n = recv(cfd, srv->captured_req + total, sizeof(srv->captured_req) - 1u - total, 0);
        if (n <= 0) {
            break;
        }
        total += (size_t)n;
        srv->captured_req[total] = '\0';

        const char *hdr_end = strstr(srv->captured_req, "\r\n\r\n");
        if (hdr_end) {
            const char *cl_ptr = strstr(srv->captured_req, "Content-Length:");
            if (!cl_ptr) {
                break;
            }
            size_t cl = (size_t)strtoul(cl_ptr + 15, NULL, 10);
            size_t body_got = total - (size_t)((hdr_end + 4) - srv->captured_req);
            if (body_got >= cl) {
                break;
            }
        }
    }
    srv->captured_len = total;

    if (srv->sleep_before_resp_ms > 0) {
        struct timespec ts;
        ts.tv_sec = srv->sleep_before_resp_ms / 1000;
        ts.tv_nsec = (long)(srv->sleep_before_resp_ms % 1000) * 1000000L;
        nanosleep(&ts, NULL);
    }

    size_t sent = 0u;
    while (sent < srv->response_len) {
        ssize_t n = send(cfd, srv->response_wire + sent, srv->response_len - sent, 0);
        if (n <= 0) {
            break;
        }
        sent += (size_t)n;
    }

    close(cfd);
    return NULL;
}

static int server_start(test_server_t *srv, const char *response_wire, int sleep_ms) {
    memset(srv, 0, sizeof(*srv));
    srv->response_wire = response_wire;
    srv->response_len = strlen(response_wire);
    srv->sleep_before_resp_ms = sleep_ms;

    srv->listen_fd = socket(AF_INET, SOCK_STREAM, 0);
    if (srv->listen_fd < 0) {
        return -1;
    }
    int one = 1;
    setsockopt(srv->listen_fd, SOL_SOCKET, SO_REUSEADDR, &one, sizeof(one));

    struct sockaddr_in addr;
    memset(&addr, 0, sizeof(addr));
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = 0;

    if (bind(srv->listen_fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
        close(srv->listen_fd);
        return -1;
    }
    if (listen(srv->listen_fd, 1) != 0) {
        close(srv->listen_fd);
        return -1;
    }

    socklen_t alen = sizeof(addr);
    if (getsockname(srv->listen_fd, (struct sockaddr *)&addr, &alen) != 0) {
        close(srv->listen_fd);
        return -1;
    }
    srv->port = ntohs(addr.sin_port);

    if (pthread_create(&srv->thread, NULL, server_thread_fn, srv) != 0) {
        close(srv->listen_fd);
        return -1;
    }
    return 0;
}

static void server_stop(test_server_t *srv) {
    pthread_join(srv->thread, NULL);
    if (srv->listen_fd >= 0) {
        close(srv->listen_fd);
        srv->listen_fd = -1;
    }
}

static void test_url_parser(void) {
    csg_http_url_t u;
    CHECK(csg_http_parse_url("https://api.example.com/v1/chat?stream=1#frag", &u) == CSG_HTTP_OK, "parse https URL");
    CHECK(u.use_tls && u.port == 443u, "https default port 443");
    CHECK(strcmp(u.host, "api.example.com") == 0, "https host");
    CHECK(strcmp(u.path, "/v1/chat?stream=1") == 0, "https path strips fragment");

    CHECK(csg_http_parse_url("http://127.0.0.1:8080/test", &u) == CSG_HTTP_OK, "parse http URL with port");
    CHECK(!u.use_tls && u.port == 8080u, "http explicit port 8080");
    CHECK(strcmp(u.host, "127.0.0.1") == 0, "http host");
    CHECK(strcmp(u.path, "/test") == 0, "http path");

    CHECK(csg_http_parse_url("http://example.com", &u) == CSG_HTTP_OK, "parse http URL no path");
    CHECK(strcmp(u.path, "/") == 0, "default path /");

    CHECK(csg_http_parse_url("ftp://example.com/x", &u) == CSG_HTTP_ERR_URL, "reject ftp scheme");
}

static void test_chunked_decoder_unit(void) {
    const char *raw =
        "4;ext=val\r\n"
        "Wiki\r\n"
        "5\r\n"
        "pedia\r\n"
        "E\r\n"
        " in\r\n\r\nchunks.\r\n"
        "0\r\n"
        "X-Trailer: done\r\n"
        "\r\n";
    uint8_t *out = NULL;
    size_t out_len = 0u;
    int rc = csg_http_decode_chunked((const uint8_t *)raw, strlen(raw), &out, &out_len, 1024u);
    CHECK(rc == CSG_HTTP_OK, "decode valid chunked with extension and trailer");
    CHECK(out != NULL && out_len == 23u, "decoded chunked length == 23");
    if (out) {
        CHECK(strcmp((const char *)out, "Wikipedia in\r\n\r\nchunks.") == 0, "decoded chunked exact bytes");
        free(out);
    }

    const char *bad = "5\r\nabc\r\n0\r\n\r\n";
    rc = csg_http_decode_chunked((const uint8_t *)bad, strlen(bad), &out, &out_len, 1024u);
    CHECK(rc == CSG_HTTP_ERR_CHUNKED, "reject truncated chunk");
}

static void test_post_json_and_header_order(void) {
    const char *resp_wire =
        "HTTP/1.1 201 Created\r\n"
        "Content-Type: application/json\r\n"
        "Transfer-Encoding: chunked\r\n"
        "X-Resp-Id: req-99\r\n"
        "\r\n"
        "B\r\n"
        "{\"ok\":true,\r\n"
        "7\r\n"
        "\"n\":42}\r\n"
        "0\r\n"
        "\r\n";

    test_server_t srv;
    CHECK(server_start(&srv, resp_wire, 0) == 0, "start loopback server for POST chunked");

    char url[128];
    snprintf(url, sizeof(url), "http://127.0.0.1:%u/v1/messages", (unsigned int)srv.port);

    csg_header_list_t hdrs;
    memset(&hdrs, 0, sizeof(hdrs));
    /* Deliberately insert out of order. */
    add_header(&hdrs, "Accept", "application/json");
    add_header(&hdrs, "X-Custom", "alpha");
    add_header(&hdrs, "Authorization", "Bearer tok-123");
    add_header(&hdrs, "Content-Type", "application/json");
    add_header(&hdrs, "User-Agent", "test-client/1.0");

    const char *json_body = "{\"hello\":\"world\"}";
    csg_http_request_t req;
    memset(&req, 0, sizeof(req));
    req.method = "POST";
    req.url = url;
    req.headers = &hdrs;
    req.header_order = "content-type,accept,user-agent,authorization";
    req.body = (const uint8_t *)json_body;
    req.body_len = strlen(json_body);

    csg_http_response_t resp;
    int rc = csg_http_client_request(&req, &resp);
    server_stop(&srv);

    CHECK(rc == CSG_HTTP_OK, "POST chunked request succeeds");
    if (rc == CSG_HTTP_OK) {
        CHECK(resp.status_code == 201, "status code == 201");
        CHECK(strcmp(resp.reason, "Created") == 0, "reason == Created");
        CHECK(resp.is_chunked, "resp.is_chunked == true");
        const char *rid = csg_http_response_get_header(&resp, "x-resp-id");
        CHECK(rid != NULL && strcmp(rid, "req-99") == 0, "response header lookup case-insensitive");
        CHECK(resp.body != NULL && strcmp((const char *)resp.body, "{\"ok\":true,\"n\":42}") == 0,
              "decoded chunked JSON body exact match");
        csg_http_response_free(&resp);
    }

    char expected_head[512];
    snprintf(
        expected_head,
        sizeof(expected_head),
        "POST /v1/messages HTTP/1.1\r\n"
        "Host: 127.0.0.1:%u\r\n"
        "Content-Type: application/json\r\n"
        "Accept: application/json\r\n"
        "User-Agent: test-client/1.0\r\n"
        "Authorization: Bearer tok-123\r\n"
        "X-Custom: alpha\r\n"
        "Content-Length: %zu\r\n"
        "\r\n"
        "%s",
        (unsigned int)srv.port,
        strlen(json_body),
        json_body
    );
    CHECK(strcmp(srv.captured_req, expected_head) == 0, "exact wire request headers, order, no unsolicited Connection: close, and JSON body");
    if (strcmp(srv.captured_req, expected_head) != 0) {
        fprintf(stderr, "--- expected ---\n%s\n--- got ---\n%s\n", expected_head, srv.captured_req);
    }
}

static bool ascii_icontains_test(const char *haystack, const char *needle) {
    size_t hlen = strlen(haystack);
    size_t nlen = strlen(needle);
    if (nlen == 0u || nlen > hlen) {
        return false;
    }
    for (size_t i = 0; i + nlen <= hlen; ++i) {
        size_t j = 0;
        for (; j < nlen; ++j) {
            char a = haystack[i + j];
            char b = needle[j];
            if (a >= 'A' && a <= 'Z') a = (char)(a + ('a' - 'A'));
            if (b >= 'A' && b <= 'Z') b = (char)(b + ('a' - 'A'));
            if (a != b) break;
        }
        if (j == nlen) {
            return true;
        }
    }
    return false;
}

static void test_connection_close_and_fingerprint_fields(void) {
    csg_http_url_t u;
    CHECK(csg_http_parse_url("https://api.example.com/v1/models", &u) == CSG_HTTP_OK, "parse https url");

    csg_header_list_t hdrs;
    memset(&hdrs, 0, sizeof(hdrs));
    add_header(&hdrs, "X-Two", "2");
    add_header(&hdrs, "X-One", "1");

    csg_tls_h2_fingerprint_t fp;
    memset(&fp, 0, sizeof(fp));
    fp.alpn = "h2,http/1.1";
    fp.min_tls = "TLSv1.3";
    fp.tls_ciphers = "TLS_AES_128_GCM_SHA256:TLS_AES_256_GCM_SHA384:TLS_CHACHA20_POLY1305_SHA256";
    fp.tls_curves = "X25519:P-256:P-384";
    fp.h2_settings = "1:65536;2:0;4:6291456;6:262144";
    fp.h2_window_update = 15663105u;
    fp.header_order = "x-one,x-two";

    csg_http_request_t req;
    memset(&req, 0, sizeof(req));
    req.method = "GET";
    req.url = "https://api.example.com/v1/models";
    req.headers = &hdrs;
    req.fingerprint = &fp;
    req.prefer_h2 = true;

    char head[1024];
    size_t head_len = 0u;
    CHECK(csg_http_client_build_request_head(&req, &u, head, sizeof(head), &head_len) == CSG_HTTP_OK,
          "build default head with fingerprint");
    CHECK(!ascii_icontains_test(head, "Connection: close"), "no unsolicited Connection: close by default");
    CHECK(strcmp(head,
                 "GET /v1/models HTTP/1.1\r\n"
                 "Host: api.example.com\r\n"
                 "X-One: 1\r\n"
                 "X-Two: 2\r\n"
                 "\r\n") == 0,
          "fingerprint header_order honored without Connection: close");

    req.close_after_request = true;
    CHECK(csg_http_client_build_request_head(&req, &u, head, sizeof(head), &head_len) == CSG_HTTP_OK,
          "build head with close_after_request=true");
    CHECK(strcmp(head,
                 "GET /v1/models HTTP/1.1\r\n"
                 "Host: api.example.com\r\n"
                 "X-One: 1\r\n"
                 "X-Two: 2\r\n"
                 "Connection: close\r\n"
                 "\r\n") == 0,
          "explicit close_after_request emits Connection: close");

    const char *forbidden[] = { "CantSeeGravity", "csg", "OpenSSL", "curl" };
    csg_http_request_t bare;
    memset(&bare, 0, sizeof(bare));
    bare.method = "GET";
    bare.url = "https://api.example.com/v1/models";
    CHECK(csg_http_client_build_request_head(&bare, &u, head, sizeof(head), &head_len) == CSG_HTTP_OK,
          "build bare default request head");
    for (size_t i = 0; i < sizeof(forbidden) / sizeof(forbidden[0]); ++i) {
        CHECK(!ascii_icontains_test(head, forbidden[i]), "no forbidden wire string in default request");
    }
    CHECK(!ascii_icontains_test(head, "Connection: close"), "bare default request has no Connection: close");

    CHECK(req.fingerprint == &fp &&
          strcmp(req.fingerprint->alpn, "h2,http/1.1") == 0 &&
          req.fingerprint->h2_window_update == 15663105u,
          "csg_http_request_t carries fingerprint fields");
}

static void test_status_codes(void) {
    const char *resp_404 =
        "HTTP/1.1 404 Not Found\r\n"
        "Content-Length: 9\r\n"
        "\r\n"
        "not found";

    test_server_t srv;
    CHECK(server_start(&srv, resp_404, 0) == 0, "start loopback server for 404");
    char url[128];
    snprintf(url, sizeof(url), "http://127.0.0.1:%u/missing", (unsigned int)srv.port);

    csg_http_request_t req;
    memset(&req, 0, sizeof(req));
    req.method = "GET";
    req.url = url;

    csg_http_response_t resp;
    int rc = csg_http_client_request(&req, &resp);
    server_stop(&srv);

    CHECK(rc == CSG_HTTP_OK, "GET 404 succeeds");
    if (rc == CSG_HTTP_OK) {
        CHECK(resp.status_code == 404, "status code == 404");
        CHECK(strcmp(resp.reason, "Not Found") == 0, "reason == Not Found");
        CHECK(resp.body_len == 9u && strcmp((const char *)resp.body, "not found") == 0, "404 body match");
        csg_http_response_free(&resp);
    }

    const char *resp_204 =
        "HTTP/1.1 204 No Content\r\n"
        "\r\n";
    CHECK(server_start(&srv, resp_204, 0) == 0, "start loopback server for 204");
    snprintf(url, sizeof(url), "http://127.0.0.1:%u/empty", (unsigned int)srv.port);
    req.url = url;
    rc = csg_http_client_request(&req, &resp);
    server_stop(&srv);

    CHECK(rc == CSG_HTTP_OK, "GET 204 succeeds");
    if (rc == CSG_HTTP_OK) {
        CHECK(resp.status_code == 204, "status code == 204");
        CHECK(resp.body_len == 0u, "204 body_len == 0");
        csg_http_response_free(&resp);
    }
}

static void test_recv_timeout(void) {
    const char *slow_resp =
        "HTTP/1.1 200 OK\r\n"
        "Content-Length: 2\r\n"
        "\r\n"
        "ok";

    test_server_t srv;
    CHECK(server_start(&srv, slow_resp, 400) == 0, "start slow loopback server");
    char url[128];
    snprintf(url, sizeof(url), "http://127.0.0.1:%u/slow", (unsigned int)srv.port);

    csg_http_request_t req;
    memset(&req, 0, sizeof(req));
    req.method = "GET";
    req.url = url;
    req.recv_timeout_ms = 80u;

    csg_http_response_t resp;
    int rc = csg_http_client_request(&req, &resp);
    server_stop(&srv);

    CHECK(rc == CSG_HTTP_ERR_TIMEOUT, "SO_RCVTIMEO triggers CSG_HTTP_ERR_TIMEOUT");
}

static void test_gzip_inflate_unit(void) {
    /* BTYPE=00 stored block: "hello stored gzip!" */
    static const uint8_t k_gz_stored[41] = {
        0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x01, 0x12, 0x00, 0xed, 0xff, 0x68,
        0x65, 0x6c, 0x6c, 0x6f, 0x20, 0x73, 0x74, 0x6f, 0x72, 0x65, 0x64, 0x20, 0x67, 0x7a, 0x69, 0x70,
        0x21, 0x97, 0xa7, 0x5d, 0xe8, 0x12, 0x00, 0x00, 0x00,
    };
    /* BTYPE=01 fixed Huffman: "fixed huffman test! fixed huffman test! fixed huffman test!" */
    static const uint8_t k_gz_fixed[43] = {
        0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x04, 0x03, 0x4b, 0xcb, 0xac, 0x48, 0x4d, 0x51,
        0xc8, 0x28, 0x4d, 0x4b, 0xcb, 0x4d, 0xcc, 0x53, 0x28, 0x49, 0x2d, 0x2e, 0x51, 0x54, 0x48, 0x23,
        0x4e, 0x0c, 0x00, 0x74, 0xc6, 0xfd, 0xb4, 0x3b, 0x00, 0x00, 0x00,
    };
    /* BTYPE=10 dynamic Huffman: 40 lines (2663 bytes) */
    static const uint8_t k_gz_dyn[471] = {
        0x1f, 0x8b, 0x08, 0x00, 0x00, 0x00, 0x00, 0x00, 0x02, 0x03, 0x95, 0xd5, 0xb9, 0x72, 0x15, 0x31,
        0x10, 0x85, 0xe1, 0x9c, 0x67, 0x71, 0xd0, 0xa7, 0x5b, 0x2b, 0x94, 0x03, 0x6c, 0xbc, 0xb0, 0x6f,
        0x5e, 0x80, 0xc4, 0x35, 0x73, 0xef, 0x5c, 0x08, 0x30, 0x45, 0x51, 0x0e, 0xe0, 0xed, 0x51, 0x15,
        0xa3, 0xa3, 0x70, 0xe8, 0x4e, 0x14, 0xe9, 0x8f, 0x3e, 0xa9, 0x97, 0x1f, 0x0f, 0xbf, 0xfe, 0xdc,
        0x89, 0x3c, 0x9e, 0xbe, 0xff, 0xfc, 0x36, 0x1d, 0xcb, 0xd1, 0xbc, 0x3c, 0xb4, 0xe3, 0xb7, 0xb4,
        0x39, 0xfa, 0x3a, 0xdd, 0xdf, 0x4f, 0xc7, 0x4f, 0x4f, 0x4e, 0x9f, 0x9d, 0x9d, 0x5f, 0x5c, 0x3e,
        0x7f, 0xf1, 0xf2, 0xd5, 0xeb, 0x37, 0x6f, 0xdf, 0xbd, 0xff, 0xf0, 0xf1, 0xea, 0xfa, 0xe6, 0xf6,
        0xd3, 0xe7, 0x2f, 0x77, 0xf2, 0xe4, 0xd1, 0xf2, 0x2f, 0x80, 0x35, 0x90, 0x19, 0x80, 0x60, 0x3b,
        0x00, 0x06, 0x74, 0x0d, 0x20, 0xb0, 0xa0, 0xa2, 0xdb, 0x05, 0x65, 0xc1, 0xd6, 0x82, 0x82, 0x05,
        0x13, 0xdb, 0x2e, 0x18, 0x0b, 0xa1, 0x17, 0x0a, 0x0b, 0x41, 0xc2, 0x76, 0x21, 0xb0, 0x10, 0xd7,
        0x82, 0x45, 0x16, 0xa2, 0xc4, 0xed, 0x42, 0x64, 0x21, 0xad, 0x85, 0xa0, 0x2c, 0x24, 0x49, 0xdb,
        0x85, 0xc4, 0x42, 0xee, 0x85, 0xca, 0x42, 0x96, 0xbc, 0x5d, 0xc8, 0x2c, 0x94, 0xb5, 0x10, 0x13,
        0x0b, 0x45, 0xca, 0x76, 0xa1, 0xb0, 0x50, 0xd7, 0x42, 0x32, 0x16, 0xaa, 0x54, 0x07, 0x28, 0x74,
        0x91, 0x79, 0x90, 0x9c, 0x64, 0x72, 0x88, 0x02, 0x49, 0x0e, 0x93, 0xb3, 0xcc, 0x0e, 0x51, 0xe8,
        0x26, 0xcb, 0x30, 0xb9, 0x93, 0x9d, 0x43, 0x14, 0xba, 0xc9, 0x3a, 0x4c, 0xee, 0x65, 0xef, 0x10,
        0x85, 0x6e, 0xb2, 0x0e, 0x93, 0x8b, 0x2c, 0x0e, 0x51, 0xe8, 0x26, 0x21, 0x03, 0xe5, 0x41, 0x0e,
        0x0e, 0x52, 0xe8, 0x28, 0x01, 0xaa, 0x6c, 0xcf, 0x5b, 0x1c, 0xa6, 0x90, 0x99, 0x20, 0x4b, 0xb4,
        0x71, 0xa0, 0x42, 0x67, 0x09, 0xa5, 0x4b, 0x28, 0xd4, 0xa3, 0xaa, 0xbb, 0x84, 0x11, 0x26, 0x0c,
        0xe6, 0x60, 0xa5, 0xc2, 0x8f, 0x8a, 0x32, 0x11, 0x10, 0x1c, 0xae, 0x14, 0x4c, 0x90, 0x26, 0x22,
        0xa2, 0x03, 0x96, 0xf2, 0xbb, 0x8c, 0xb4, 0x89, 0x84, 0xe4, 0x90, 0xa5, 0xdd, 0x66, 0xbb, 0xc7,
        0x44, 0x46, 0x76, 0xd0, 0xd2, 0xc0, 0x04, 0x75, 0xa2, 0xa0, 0x38, 0x68, 0x29, 0x75, 0x66, 0xea,
        0x44, 0x45, 0x75, 0xd0, 0x52, 0xea, 0x2c, 0x43, 0xe7, 0x84, 0xc9, 0x41, 0x4b, 0xa9, 0xb3, 0x0c,
        0x9d, 0x33, 0x66, 0x07, 0x2d, 0xa5, 0xce, 0x3a, 0x74, 0xee, 0xb0, 0xf3, 0xd0, 0xea, 0x3a, 0x55,
        0x86, 0xce, 0x3d, 0xf6, 0x0e, 0x5a, 0x26, 0x5c, 0x82, 0x43, 0xe7, 0x82, 0xc5, 0x41, 0xcb, 0xc0,
        0xc4, 0xd0, 0x79, 0xc0, 0xc1, 0x41, 0xcb, 0xba, 0x4e, 0x55, 0xea, 0x6c, 0xcb, 0x5c, 0x1c, 0xb4,
        0x8c, 0xdb, 0xdc, 0xa8, 0xb3, 0xbd, 0x75, 0x38, 0x68, 0x19, 0xd7, 0xb9, 0x51, 0xa7, 0xb6, 0x71,
        0xd0, 0xb2, 0xae, 0x53, 0x03, 0x75, 0xaa, 0xa9, 0x39, 0x68, 0x59, 0xd7, 0xa9, 0x91, 0x3a, 0x35,
        0x68, 0x70, 0xd0, 0xb2, 0xcc, 0x04, 0x75, 0xb6, 0x5a, 0x74, 0xd0, 0xb2, 0xae, 0x53, 0x13, 0x75,
        0x6a, 0xd2, 0xe4, 0xa1, 0x45, 0x9d, 0x99, 0x3a, 0x35, 0x6b, 0xfe, 0x2f, 0x5a, 0x7f, 0x01, 0x41,
        0x51, 0x6d, 0x6d, 0x67, 0x0a, 0x00, 0x00,
    };
    /* FEXTRA + FNAME + FCOMMENT + FHCRC: "extra hdr ok" */
    static const uint8_t k_gz_ext[65] = {
        0x1f, 0x8b, 0x08, 0x1e, 0x00, 0x00, 0x00, 0x00, 0x00, 0x03, 0x02, 0x00, 0x45, 0x58, 0x74, 0x65,
        0x73, 0x74, 0x2e, 0x74, 0x78, 0x74, 0x00, 0x75, 0x6e, 0x69, 0x74, 0x20, 0x74, 0x65, 0x73, 0x74,
        0x20, 0x63, 0x6f, 0x6d, 0x6d, 0x65, 0x6e, 0x74, 0x00, 0xf7, 0x92, 0x4b, 0xad, 0x28, 0x29, 0x4a,
        0x54, 0xc8, 0x48, 0x29, 0x52, 0xc8, 0xcf, 0x06, 0x00, 0x3c, 0x84, 0xa5, 0x34, 0x0c, 0x00, 0x00,
        0x00,
    };

    uint8_t *out = NULL;
    size_t out_len = 0u;
    CHECK(csg_http_gzip_inflate(k_gz_stored, sizeof(k_gz_stored), &out, &out_len, 4096u) == CSG_HTTP_OK,
          "gzip stored inflate ok");
    CHECK(out && out_len == 18u && strcmp((const char *)out, "hello stored gzip!") == 0,
          "gzip stored exact match");
    free(out);

    CHECK(csg_http_gzip_inflate(k_gz_fixed, sizeof(k_gz_fixed), &out, &out_len, 4096u) == CSG_HTTP_OK,
          "gzip fixed Huffman inflate ok");
    CHECK(out && out_len == 59u &&
          strcmp((const char *)out, "fixed huffman test! fixed huffman test! fixed huffman test!") == 0,
          "gzip fixed Huffman exact match");
    free(out);

    CHECK(csg_http_gzip_inflate(k_gz_dyn, sizeof(k_gz_dyn), &out, &out_len, 8192u) == CSG_HTTP_OK,
          "gzip dynamic Huffman inflate ok");
    char expected_dyn[4096];
    size_t epos = 0u;
    for (int i = 0; i < 40; ++i) {
        int n = snprintf(expected_dyn + epos, sizeof(expected_dyn) - epos,
                         "entry_%02d:alpha=%d,beta=0x%04x,gamma=ABCDEFGHIJKLMNOPQRSTUVWXYZ_%d;\n",
                         i, i * 7, i * 257, i % 9);
        epos += (size_t)n;
    }
    CHECK(out && out_len == epos && memcmp(out, expected_dyn, epos) == 0,
          "gzip dynamic Huffman exact match");
    free(out);

    CHECK(csg_http_gzip_inflate(k_gz_ext, sizeof(k_gz_ext), &out, &out_len, 4096u) == CSG_HTTP_OK,
          "gzip FEXTRA+FNAME+FCOMMENT+FHCRC inflate ok");
    CHECK(out && out_len == 12u && strcmp((const char *)out, "extra hdr ok") == 0,
          "gzip extended header exact match");
    free(out);

    /* Bomb cap enforcement */
    CHECK(csg_http_gzip_inflate(k_gz_dyn, sizeof(k_gz_dyn), &out, &out_len, 100u) == CSG_HTTP_ERR_BODY_TOO_LARGE,
          "gzip bomb cap rejects oversize output");

    /* Corrupted header / CRC rejection */
    uint8_t bad_hdr[sizeof(k_gz_stored)];
    memcpy(bad_hdr, k_gz_stored, sizeof(bad_hdr));
    bad_hdr[0] = 0x00u;
    CHECK(csg_http_gzip_inflate(bad_hdr, sizeof(bad_hdr), &out, &out_len, 4096u) == CSG_HTTP_ERR_GZIP,
          "gzip rejects invalid magic");

    uint8_t bad_crc[sizeof(k_gz_stored)];
    memcpy(bad_crc, k_gz_stored, sizeof(bad_crc));
    bad_crc[sizeof(bad_crc) - 5u] ^= 0xFFu;
    CHECK(csg_http_gzip_inflate(bad_crc, sizeof(bad_crc), &out, &out_len, 4096u) == CSG_HTTP_ERR_GZIP,
          "gzip rejects bad CRC32");
}

static void test_hpack_decoder_unit(void) {
    /*
     * HPACK block combining:
     * 1) Indexed static entry 8 (:status: 200) -> 0x88
     * 2) Literal with incremental indexing, name index 31 (content-type), literal "application/json"
     *    -> 0x5f, 0x00, 0x10, "application/json"
     * 3) Literal with incremental indexing, new Huffman name "custom-key" & Huffman value "custom-value"
     *    (RFC 7541 Appendix C.4.1 vectors)
     * 4) Indexed dynamic entry 62 (should resolve to "custom-key: custom-value") -> 0xbe
     * 5) Literal without indexing, name index 46 (location), Huffman "https://www.example.com"
     *    (RFC 7541 Appendix C.4.2 vector)
     */
    static const uint8_t block[] = {
        0x88,
        0x5f, 0x10,
        'a','p','p','l','i','c','a','t','i','o','n','/','j','s','o','n',
        0x40,
        0x88, 0x25, 0xa8, 0x49, 0xe9, 0x5b, 0xa9, 0x7d, 0x7f,
        0x89, 0x25, 0xa8, 0x49, 0xe9, 0x5b, 0xb8, 0xe8, 0xb4, 0xbf,
        0xbe,
        0x0f, 0x1f, 0x91,
        0x9d, 0x29, 0xad, 0x17, 0x18, 0x63, 0xc7, 0x8f, 0x0b, 0x97, 0xc8, 0xe9, 0xae, 0x82, 0xae, 0x43, 0xd3
    };
    int status = 0;
    csg_header_list_t hdrs;
    int rc = csg_http_h2_hpack_decode(block, sizeof(block), &status, &hdrs);
    CHECK(rc == CSG_HTTP_OK, "HPACK decode succeeds");
    CHECK(status == 200, "HPACK :status == 200");
    CHECK(hdrs.count == 4u, "HPACK decoded 4 non-pseudo headers");
    if (hdrs.count == 4u) {
        CHECK(strcmp(hdrs.items[0].name, "content-type") == 0 &&
              strcmp(hdrs.items[0].value, "application/json") == 0,
              "HPACK static name-indexed literal");
        CHECK(strcmp(hdrs.items[1].name, "custom-key") == 0 &&
              strcmp(hdrs.items[1].value, "custom-value") == 0,
              "HPACK Huffman literal with incremental indexing");
        CHECK(strcmp(hdrs.items[2].name, "custom-key") == 0 &&
              strcmp(hdrs.items[2].value, "custom-value") == 0,
              "HPACK dynamic table indexed reference (62)");
        CHECK(strcmp(hdrs.items[3].name, "location") == 0 &&
              strcmp(hdrs.items[3].value, "https://www.example.com") == 0,
              "HPACK Huffman location header");
    }
}

int main(void) {
    test_url_parser();
    test_chunked_decoder_unit();
    test_post_json_and_header_order();
    test_connection_close_and_fingerprint_fields();
    test_status_codes();
    test_recv_timeout();
    test_gzip_inflate_unit();
    test_hpack_decoder_unit();

    if (g_failures == 0) {
        printf("PASS: test_http_client (all checks passed)\n");
        return 0;
    }
    fprintf(stderr, "FAILED: %d check(s) failed\n", g_failures);
    return 1;
}
