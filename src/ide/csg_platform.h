#ifndef CSG_PLATFORM_H
#define CSG_PLATFORM_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Platform abstraction layer for desktop, web/wasm, Android (NDK), and iOS.
 * All callbacks MUST be non-blocking on the UI thread.
 * Zero glibc or pthread assumptions; pure ISO C11 types only.
 */

typedef enum csg_input_kind {
    CSG_INPUT_NONE = 0,
    CSG_INPUT_POINTER_DOWN,
    CSG_INPUT_POINTER_MOVE,
    CSG_INPUT_POINTER_UP,
    CSG_INPUT_TOUCH_BEGIN,
    CSG_INPUT_TOUCH_MOVE,
    CSG_INPUT_TOUCH_END,
    CSG_INPUT_TOUCH_CANCEL,
    CSG_INPUT_SCROLL,
    CSG_INPUT_KEY_DOWN,
    CSG_INPUT_KEY_UP,
    CSG_INPUT_TEXT_UTF8,
    CSG_INPUT_IME_PREEDIT,
    CSG_INPUT_SAFE_AREA,
    CSG_INPUT_LIFECYCLE,
} csg_input_kind_t;

typedef enum csg_lifecycle_state {
    CSG_LIFE_FOREGROUND = 0,
    CSG_LIFE_BACKGROUND = 1,
    CSG_LIFE_LOW_MEMORY = 2,
} csg_lifecycle_state_t;

typedef struct csg_safe_area {
    float top;
    float right;
    float bottom;
    float left;
} csg_safe_area_t;

typedef struct csg_input_event {
    csg_input_kind_t kind;
    uint32_t pointer_id;
    uint32_t key_code;
    uint32_t modifiers;
    float x;
    float y;
    float dx;
    float dy;
    csg_safe_area_t safe_area;
    csg_lifecycle_state_t lifecycle;
    char utf8[32];
    uint8_t utf8_len;
} csg_input_event_t;

/* Non-blocking host platform hooks (clipboard, IME, haptics, wake). */
typedef struct csg_platform_ops {
    void *ctx;
    uint64_t (*now_ms)(void *ctx);
    void (*request_redraw)(void *ctx);
    void (*set_ime_visible)(void *ctx, bool visible, float x, float y, float w, float h);
    int  (*clipboard_get)(void *ctx, char *out_buf, size_t out_cap);
    bool (*clipboard_set)(void *ctx, const char *utf8, size_t len);
} csg_platform_ops_t;

/* Key-value storage vtable (local file, IndexedDB/OPFS, Android/iOS app container). */
typedef struct csg_storage_ops {
    void *ctx;
    int  (*read_blob)(void *ctx, const char *key, uint8_t *out_buf, size_t out_cap);
    bool (*write_blob)(void *ctx, const char *key, const uint8_t *data, size_t len);
    bool (*delete_blob)(void *ctx, const char *key);
} csg_storage_ops_t;

/* Non-blocking datagram/frame transport vtable (UDP, WebTransport, WebRTC, WebSocket). */
typedef struct csg_net_ops {
    void *ctx;
    int (*send_packet)(void *ctx, const uint8_t *data, size_t len);
    int (*recv_packet)(void *ctx, uint8_t *out_buf, size_t out_cap);
} csg_net_ops_t;

#endif /* CSG_PLATFORM_H */
