#include "providers/csg_harness.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#if !defined(_WIN32) && !defined(__EMSCRIPTEN__) && !defined(CSG_WASM)
#include <dirent.h>
#define CSG_HAVE_AGY_DIR_SCAN 1
#else
#define CSG_HAVE_AGY_DIR_SCAN 0
#endif

static int extract_json_str_field(const char *json, const char *key, char *out, size_t cap) {
    if (!json || !key || !out || cap < 2u) return 0;
    char pat[64];
    int pn = snprintf(pat, sizeof(pat), "\"%s\"", key);
    if (pn <= 0 || (size_t)pn >= sizeof(pat)) return 0;
    const char *p = strstr(json, pat);
    if (!p) return 0;
    p += (size_t)pn;
    while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') ++p;
    if (*p != ':') return 0;
    ++p;
    while (*p == ' ' || *p == '\t' || *p == '\r' || *p == '\n') ++p;
    if (*p != '"') return 0;
    ++p;
    size_t i = 0;
    while (*p && *p != '"' && i + 1u < cap) {
        char c = *p++;
        if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
              c == '.' || c == '-' || c == '_')) {
            return 0;
        }
        out[i++] = c;
    }
    if (*p != '"' || i == 0u) return 0;
    out[i] = '\0';
    return 1;
}

static int read_file_ls_version(const char *path, char *out, size_t cap) {
    FILE *f = fopen(path, "rb");
    if (!f) return 0;
    char buf[4096];
    size_t n = fread(buf, 1u, sizeof(buf) - 1u, f);
    fclose(f);
    buf[n] = '\0';
    return extract_json_str_field(buf, "lsVersion", out, cap);
}

static const char *detect_live_agy_version(void) {
    static int s_checked = 0;
    static char s_ver[32];
    if (s_checked) {
        return s_ver[0] ? s_ver : "2.43.1";
    }
    s_checked = 1;
    s_ver[0] = '\0';

    const char *env_v = getenv("DARKMATTER_AGY_VERSION");
    if (env_v && env_v[0] && strlen(env_v) < sizeof(s_ver)) {
        snprintf(s_ver, sizeof(s_ver), "%s", env_v);
        return s_ver;
    }

    const char *home = getenv("HOME");
    if (home && home[0]) {
        char cfg_path[1024];
        int cn = snprintf(cfg_path, sizeof(cfg_path), "%s/.config/darkmatter/request_shape.json", home);
        if (cn > 0 && (size_t)cn < sizeof(cfg_path)) {
            if (read_file_ls_version(cfg_path, s_ver, sizeof(s_ver))) {
                return s_ver;
            }
        }
#if CSG_HAVE_AGY_DIR_SCAN
        char dpath[1024];
        int dn = snprintf(dpath, sizeof(dpath), "%s/.gemini/antigravity/daemon", home);
        if (dn > 0 && (size_t)dn < sizeof(dpath)) {
            DIR *d = opendir(dpath);
            if (d) {
                struct dirent *ent;
                while ((ent = readdir(d)) != NULL) {
                    if (strncmp(ent->d_name, "ls_", 3) == 0 && strstr(ent->d_name, ".json") != NULL) {
                        char fpath[1400];
                        int fn = snprintf(fpath, sizeof(fpath), "%s/%s", dpath, ent->d_name);
                        if (fn > 0 && (size_t)fn < sizeof(fpath)) {
                            if (read_file_ls_version(fpath, s_ver, sizeof(s_ver))) {
                                closedir(d);
                                return s_ver;
                            }
                        }
                    }
                }
                closedir(d);
            }
        }
#endif
    }

    snprintf(s_ver, sizeof(s_ver), "2.43.1");
    return s_ver;
}

static uint32_t rotr32(uint32_t x, uint32_t n) {
    return (x >> n) | (x << (32u - n));
}

static uint32_t rotl32(uint32_t x, uint32_t n) {
    return (x << n) | (x >> (32u - n));
}

void csg_sha256(const uint8_t *data, size_t len, uint8_t out_digest[32]) {
    static const uint32_t k[64] = {
        0x428a2f98u, 0x71374491u, 0xb5c0fbcfu, 0xe9b5dba5u,
        0x3956c25bu, 0x59f111f1u, 0x923f82a4u, 0xab1c5ed5u,
        0xd807aa98u, 0x12835b01u, 0x243185beu, 0x550c7dc3u,
        0x72be5d74u, 0x80deb1feu, 0x9bdc06a7u, 0xc19bf174u,
        0xe49b69c1u, 0xefbe4786u, 0x0fc19dc6u, 0x240ca1ccu,
        0x2de92c6fu, 0x4a7484aau, 0x5cb0a9dcu, 0x76f988dau,
        0x983e5152u, 0xa831c66du, 0xb00327c8u, 0xbf597fc7u,
        0xc6e00bf3u, 0xd5a79147u, 0x06ca6351u, 0x14292967u,
        0x27b70a85u, 0x2e1b2138u, 0x4d2c6dfcu, 0x53380d13u,
        0x650a7354u, 0x766a0abbu, 0x81c2c92eu, 0x92722c85u,
        0xa2bfe8a1u, 0xa81a664bu, 0xc24b8b70u, 0xc76c51a3u,
        0xd192e819u, 0xd6990624u, 0xf40e3585u, 0x106aa070u,
        0x19a4c116u, 0x1e376c08u, 0x2748774cu, 0x34b0bcb5u,
        0x391c0cb3u, 0x4ed8aa4au, 0x5b9cca4fu, 0x682e6ff3u,
        0x748f82eeu, 0x78a5636fu, 0x84c87814u, 0x8cc70208u,
        0x90befffau, 0xa4506cebu, 0xbef9a3f7u, 0xc67178f2u
    };

    uint32_t h[8] = {
        0x6a09e667u, 0xbb67ae85u, 0x3c6ef372u, 0xa54ff53au,
        0x510e527fu, 0x9b05688cu, 0x1f83d9abu, 0x5be0cd19u
    };

    uint64_t bit_len = (uint64_t)len * 8u;
    size_t total = ((len + 9u + 63u) / 64u) * 64u;
    uint8_t block[64];

    for (size_t offset = 0; offset < total; offset += 64u) {
        memset(block, 0, sizeof(block));
        if (offset < len) {
            size_t copy = len - offset;
            if (copy > 64u) {
                copy = 64u;
            }
            memcpy(block, data + offset, copy);
        }
        if (offset <= len && len < offset + 64u) {
            block[len - offset] = 0x80u;
        }
        if (offset + 64u == total) {
            for (int i = 0; i < 8; ++i) {
                block[56 + i] = (uint8_t)((bit_len >> (56 - i * 8)) & 0xffu);
            }
        }

        uint32_t w[64];
        for (int i = 0; i < 16; ++i) {
            w[i] = ((uint32_t)block[i * 4] << 24) |
                   ((uint32_t)block[i * 4 + 1] << 16) |
                   ((uint32_t)block[i * 4 + 2] << 8) |
                   ((uint32_t)block[i * 4 + 3]);
        }
        for (int i = 16; i < 64; ++i) {
            uint32_t s0 = rotr32(w[i - 15], 7u) ^ rotr32(w[i - 15], 18u) ^ (w[i - 15] >> 3u);
            uint32_t s1 = rotr32(w[i - 2], 17u) ^ rotr32(w[i - 2], 19u) ^ (w[i - 2] >> 10u);
            w[i] = w[i - 16] + s0 + w[i - 7] + s1;
        }

        uint32_t a = h[0], b = h[1], c = h[2], d = h[3];
        uint32_t e = h[4], f = h[5], g = h[6], hh = h[7];

        for (int i = 0; i < 64; ++i) {
            uint32_t S1 = rotr32(e, 6u) ^ rotr32(e, 11u) ^ rotr32(e, 25u);
            uint32_t ch = (e & f) ^ ((~e) & g);
            uint32_t t1 = hh + S1 + ch + k[i] + w[i];
            uint32_t S0 = rotr32(a, 2u) ^ rotr32(a, 13u) ^ rotr32(a, 22u);
            uint32_t maj = (a & b) ^ (a & c) ^ (b & c);
            uint32_t t2 = S0 + maj;

            hh = g;
            g = f;
            f = e;
            e = d + t1;
            d = c;
            c = b;
            b = a;
            a = t1 + t2;
        }

        h[0] += a;
        h[1] += b;
        h[2] += c;
        h[3] += d;
        h[4] += e;
        h[5] += f;
        h[6] += g;
        h[7] += hh;
    }

    for (int i = 0; i < 8; ++i) {
        out_digest[i * 4] = (uint8_t)((h[i] >> 24) & 0xffu);
        out_digest[i * 4 + 1] = (uint8_t)((h[i] >> 16) & 0xffu);
        out_digest[i * 4 + 2] = (uint8_t)((h[i] >> 8) & 0xffu);
        out_digest[i * 4 + 3] = (uint8_t)(h[i] & 0xffu);
    }
}

void csg_md5(const uint8_t *data, size_t len, uint8_t out_digest[16]) {
    static const uint32_t s[64] = {
        7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
    };
    static const uint32_t k[64] = {
        0xd76aa478u, 0xe8c7b756u, 0x242070dbu, 0xc1bdceeeu,
        0xf57c0fafu, 0x4787c62au, 0xa8304613u, 0xfd469501u,
        0x698098d8u, 0x8b44f7afu, 0xffff5bb1u, 0x895cd7beu,
        0x6b901122u, 0xfd987193u, 0xa679438eu, 0x49b40821u,
        0xf61e2562u, 0xc040b340u, 0x265e5a51u, 0xe9b6c7aau,
        0xd62f105du, 0x02441453u, 0xd8a1e681u, 0xe7d3fbc8u,
        0x21e1cde6u, 0xc33707d6u, 0xf4d50d87u, 0x455a14edu,
        0xa9e3e905u, 0xfcefa3f8u, 0x676f02d9u, 0x8d2a4c8au,
        0xfffa3942u, 0x8771f681u, 0x6d9d6122u, 0xfde5380cu,
        0xa4beea44u, 0x4bdecfa9u, 0xf6bb4b60u, 0xbebfbc70u,
        0x289b7ec6u, 0xeaa127fau, 0xd4ef3085u, 0x04881d05u,
        0xd9d4d039u, 0xe6db99e5u, 0x1fa27cf8u, 0xc4ac5665u,
        0xf4292244u, 0x432aff97u, 0xab9423a7u, 0xfc93a039u,
        0x655b59c3u, 0x8f0ccc92u, 0xffeff47du, 0x85845dd1u,
        0x6fa87e4fu, 0xfe2ce6e0u, 0xa3014314u, 0x4e0811a1u,
        0xf7537e82u, 0xbd3af235u, 0x2ad7d2bbu, 0xeb86d391u
    };

    uint32_t a0 = 0x67452301u;
    uint32_t b0 = 0xefcdab89u;
    uint32_t c0 = 0x98badcfeu;
    uint32_t d0 = 0x10325476u;

    uint64_t bit_len = (uint64_t)len * 8u;
    size_t total = ((len + 9u + 63u) / 64u) * 64u;
    uint8_t block[64];

    for (size_t offset = 0; offset < total; offset += 64u) {
        memset(block, 0, sizeof(block));
        if (offset < len) {
            size_t copy = len - offset;
            if (copy > 64u) {
                copy = 64u;
            }
            memcpy(block, data + offset, copy);
        }
        if (offset <= len && len < offset + 64u) {
            block[len - offset] = 0x80u;
        }
        if (offset + 64u == total) {
            for (int i = 0; i < 8; ++i) {
                block[56 + i] = (uint8_t)((bit_len >> (i * 8)) & 0xffu);
            }
        }

        uint32_t m[16];
        for (int i = 0; i < 16; ++i) {
            m[i] = ((uint32_t)block[i * 4]) |
                   ((uint32_t)block[i * 4 + 1] << 8) |
                   ((uint32_t)block[i * 4 + 2] << 16) |
                   ((uint32_t)block[i * 4 + 3] << 24);
        }

        uint32_t A = a0, B = b0, C = c0, D = d0;
        for (uint32_t i = 0; i < 64u; ++i) {
            uint32_t F = 0, g = 0;
            if (i < 16u) {
                F = (B & C) | ((~B) & D);
                g = i;
            } else if (i < 32u) {
                F = (D & B) | ((~D) & C);
                g = (5u * i + 1u) % 16u;
            } else if (i < 48u) {
                F = B ^ C ^ D;
                g = (3u * i + 5u) % 16u;
            } else {
                F = C ^ (B | (~D));
                g = (7u * i) % 16u;
            }
            F = F + A + k[i] + m[g];
            A = D;
            D = C;
            C = B;
            B = B + rotl32(F, s[i]);
        }

        a0 += A;
        b0 += B;
        c0 += C;
        d0 += D;
    }

    uint32_t state[4] = { a0, b0, c0, d0 };
    for (int i = 0; i < 4; ++i) {
        out_digest[i * 4] = (uint8_t)(state[i] & 0xffu);
        out_digest[i * 4 + 1] = (uint8_t)((state[i] >> 8) & 0xffu);
        out_digest[i * 4 + 2] = (uint8_t)((state[i] >> 16) & 0xffu);
        out_digest[i * 4 + 3] = (uint8_t)((state[i] >> 24) & 0xffu);
    }
}

void csg_harness_detect_defaults(csg_harness_env_t *out) {
    if (!out) {
        return;
    }
#if defined(__APPLE__)
    out->os_stainless = "MacOS";
    out->os_node = "darwin";
#elif defined(_WIN32)
    out->os_stainless = "Windows";
    out->os_node = "win32";
#else
    out->os_stainless = "Linux";
    out->os_node = "linux";
#endif

#if defined(__aarch64__) || defined(_M_ARM64)
    out->arch_node = "arm64";
    out->arch_go = "arm64";
#else
    out->arch_node = "x64";
    out->arch_go = "amd64";
#endif

    out->node_version = "v22.14.0";
    out->claude_version = "2.1.333";
    out->gemini_version = "0.74.1";
    out->agy_version = detect_live_agy_version();
}

const char *csg_harness_map_stainless_os(const char *platform) {
    if (!platform || !platform[0]) {
        return "Linux";
    }
    if (strcmp(platform, "darwin") == 0 || strcmp(platform, "MacOS") == 0) {
        return "MacOS";
    }
    if (strcmp(platform, "win32") == 0 || strcmp(platform, "Windows") == 0) {
        return "Windows";
    }
    return "Linux";
}

const char *csg_harness_map_stainless_arch(const char *arch) {
    if (!arch || !arch[0]) {
        return "x64";
    }
    if (strcmp(arch, "arm64") == 0 || strcmp(arch, "aarch64") == 0) {
        return "arm64";
    }
    return "x64";
}

const char *csg_harness_map_go_arch(const char *arch) {
    if (!arch || !arch[0]) {
        return "amd64";
    }
    if (strcmp(arch, "arm64") == 0 || strcmp(arch, "aarch64") == 0) {
        return "arm64";
    }
    return "amd64";
}

void csg_harness_deterministic_uuid(const char *seed, char out_uuid[37]) {
    static const char hex_chars[] = "0123456789abcdef";
    const char *s = seed ? seed : "";
    uint8_t digest[32];
    char hex[65];

    csg_sha256((const uint8_t *)s, strlen(s), digest);
    for (int i = 0; i < 32; ++i) {
        hex[i * 2] = hex_chars[(digest[i] >> 4) & 0x0fu];
        hex[i * 2 + 1] = hex_chars[digest[i] & 0x0fu];
    }
    hex[64] = '\0';

    /* Matches toolCompat.js deterministicUuid():
       hex[0..7]-hex[8..11]-4+hex[13..15]-a+hex[17..19]-hex[20..31] */
    snprintf(
        out_uuid,
        37,
        "%.8s-%.4s-4%.3s-a%.3s-%.12s",
        hex,
        hex + 8,
        hex + 13,
        hex + 17,
        hex + 20
    );
}

void csg_harness_minimax_session_id(const char *seed, char out_hex[17]) {
    static const char hex_chars[] = "0123456789abcdef";
    char prefixed[256];
    uint8_t digest[16];

    snprintf(prefixed, sizeof(prefixed), "mavis:%s", (seed && seed[0]) ? seed : "default");
    csg_md5((const uint8_t *)prefixed, strlen(prefixed), digest);
    for (int i = 0; i < 8; ++i) {
        out_hex[i * 2] = hex_chars[(digest[i] >> 4) & 0x0fu];
        out_hex[i * 2 + 1] = hex_chars[digest[i] & 0x0fu];
    }
    out_hex[16] = '\0';
}

int csg_harness_format_claude_billing_header(
    const char *cli_version,
    const char *entrypoint,
    char *out_buf,
    size_t out_cap
) {
    const char *ver = (cli_version && cli_version[0]) ? cli_version : "2.1.333";
    const char *ep = (entrypoint && entrypoint[0]) ? entrypoint : "cli";
    int n = snprintf(
        out_buf,
        out_cap,
        "x-anthropic-billing-header: cc_version=%s.cli; cc_entrypoint=%s;",
        ver,
        ep
    );
    return (n > 0 && (size_t)n < out_cap) ? n : -1;
}

int csg_harness_format_user_agent(
    csg_provider_id_t provider,
    const csg_request_ctx_t *ctx,
    char *out_buf,
    size_t out_cap
) {
    csg_harness_env_t env;
    csg_harness_detect_defaults(&env);

    const char *os_node = (ctx && ctx->os_name && ctx->os_name[0]) ? ctx->os_name : env.os_node;
    const char *arch_node = (ctx && ctx->arch_name && ctx->arch_name[0]) ? ctx->arch_name : env.arch_node;
    const char *arch_go = csg_harness_map_go_arch(arch_node);
    int n = -1;

    switch (provider) {
        case CSG_PROVIDER_ANTIGRAVITY: {
            const char *ver = (ctx && ctx->cli_version && ctx->cli_version[0]) ? ctx->cli_version : env.agy_version;
            n = snprintf(
                out_buf,
                out_cap,
                "antigravity/hub/%s (aidev_client; os_type=%s; arch=%s)",
                ver,
                os_node,
                arch_go
            );
            break;
        }
        case CSG_PROVIDER_GEMINI_CLI: {
            const char *ver = (ctx && ctx->cli_version && ctx->cli_version[0]) ? ctx->cli_version : env.gemini_version;
            const char *model = (ctx && ctx->model_id && ctx->model_id[0]) ? ctx->model_id : "gemini-2.5-pro";
            const char *surface = (ctx && ctx->surface && ctx->surface[0]) ? ctx->surface : "cli";
            n = snprintf(
                out_buf,
                out_cap,
                "GeminiCLI/%s/%s (%s; %s; %s)",
                ver,
                model,
                os_node,
                arch_node,
                surface
            );
            break;
        }
        case CSG_PROVIDER_CLAUDE_CODE: {
            const char *ver = (ctx && ctx->cli_version && ctx->cli_version[0]) ? ctx->cli_version : env.claude_version;
            n = snprintf(out_buf, out_cap, "claude-cli/%s (external, cli)", ver);
            break;
        }
        case CSG_PROVIDER_MINIMAX_CODE:
            n = snprintf(out_buf, out_cap, "MiniMaxAgent");
            break;
        case CSG_PROVIDER_OPENCODE:
            n = snprintf(out_buf, out_cap, "opencode/1.0");
            break;
        case CSG_PROVIDER_FREEBUFF:
            n = snprintf(out_buf, out_cap, "freebuff/1.0");
            break;
        case CSG_PROVIDER_ANTHROPIC:
            n = snprintf(out_buf, out_cap, "cantseegravity/anthropic-api");
            break;
        case CSG_PROVIDER_OPENAI:
            n = snprintf(out_buf, out_cap, "cantseegravity/openai-api");
            break;
        case CSG_PROVIDER_OPENROUTER:
            n = snprintf(out_buf, out_cap, "cantseegravity/openrouter");
            break;
        case CSG_PROVIDER_CUSTOM_OPENAI:
            n = snprintf(out_buf, out_cap, "cantseegravity/custom-openai");
            break;
        case CSG_PROVIDER_AI_STUDIO:
        default:
            if (out_cap > 0u) {
                out_buf[0] = '\0';
                n = 0;
            }
            break;
    }

    return (n >= 0 && (size_t)n < out_cap) ? n : -1;
}
