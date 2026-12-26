#ifndef CSG_MOBILE_H
#define CSG_MOBILE_H

#include "../ide/csg_ide.h"
#include "../ide/csg_platform.h"
#include "../sync/csg_sync.h"
#include "csg_mesh.h"

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/*
 * Native C11 port of Google Antigravity Mobile (com.google.android.apps.antigravity,
 * versionCode 1000000145, versionName 2026.12.18.1048586977).
 *
 * - Binds directly to src/ide/csg_platform.h and src/ide/csg_ide.h
 * - Binds to src/sync/csg_sync.h for cross-device state sync
 * - Implements the 8 SavedDestination screens from classes2.dex
 * - Implements the JetskiCore host bridge and WebRTC mesh channel binding
 * - Zero per-frame heap allocation, zero idle timers, < 8 MiB RSS budget
 */

#define CSG_MOBILE_PACKAGE_NAME  "com.google.android.apps.antigravity"
#define CSG_MOBILE_VERSION_CODE  1000000145u
#define CSG_MOBILE_VERSION_NAME  "2026.12.18.1048586977"
#define CSG_MOBILE_ACCENT_HEX    0x408CFCFFu /* info.json accent_color: 408cfc */

#define CSG_MOBILE_NAV_STACK_MAX      16u
#define CSG_MOBILE_MAX_CONVERSATIONS  32u
#define CSG_MOBILE_MAX_CARDS          16u
#define CSG_MOBILE_MAX_COMMENTS       32u
#define CSG_MOBILE_MAX_PENDING_RPCS   16u
#define CSG_MOBILE_ARENA_BYTES        (256u * 1024u) /* 256 KiB mobile arena */
#define CSG_MOBILE_DEFAULT_MAX_MSG    0x40000u       /* 256 KiB (nativeMaxMessageSize 0x14556c) */
#define CSG_MOBILE_CMD_SHRINK_LIMIT   0x100001u      /* 1 MiB shrink threshold (EngineNatives) */
#define CSG_MOBILE_BINDING_MAX        512u

/* Matches SavedDestination$* in classes2.dex */
typedef enum csg_mobile_dest {
    CSG_DEST_HOME = 0,
    CSG_DEST_NEW_RUN = 1,
    CSG_DEST_CONVERSATION = 2,
    CSG_DEST_CONVERSATION_FILES = 3,
    CSG_DEST_SUBAGENT = 4,
    CSG_DEST_TURN_DIFF = 5,
    CSG_DEST_WORKSPACE_FILE = 6,
    CSG_DEST_SANDBOX_PREVIEW = 7,
} csg_mobile_dest_t;

typedef enum csg_mesh_conn_state {
    CSG_MESH_DISCONNECTED = 0,
    CSG_MESH_SIGNALING = 1,
    CSG_MESH_DTLS_BINDING = 2,
    CSG_MESH_CONNECTED = 3,
    CSG_MESH_SLEEPING = 4,
} csg_mesh_conn_state_t;

typedef enum csg_card_status {
    CSG_CARD_PENDING = 0,
    CSG_CARD_APPROVED = 1,
    CSG_CARD_DENIED = 2,
    CSG_CARD_DISMISSED = 3,
} csg_card_status_t;

typedef struct csg_mobile_nav_entry {
    csg_mobile_dest_t dest;
    char target_id[64];
} csg_mobile_nav_entry_t;

typedef struct csg_mobile_conversation {
    char id[64];
    char title[96];
    char workspace[96];
    char model[48];
    uint64_t updated_ms;
    uint32_t unread_cards;
    bool active;
    bool pinned;
    bool cloud_asleep;
} csg_mobile_conversation_t;

typedef struct csg_mobile_card {
    uint32_t id;
    char conversation_id[64];
    char kind[32];      /* APPROVAL, PERMISSION, ARTIFACT_PREVIEW, COMMAND */
    char title[96];
    char detail[192];
    csg_card_status_t status;
} csg_mobile_card_t;

typedef struct csg_mobile_comment {
    uint32_t id;
    char artifact_path[96];
    char body[192];
    bool send_immediately;
    bool sent;
} csg_mobile_comment_t;

typedef struct csg_mobile_rpc_slot {
    uint32_t rpc_id;
    char method[64];
    bool in_flight;
    int32_t last_status;
} csg_mobile_rpc_slot_t;

typedef struct csg_mobile_app {
    csg_ide_t ide;
    csg_sync_state_t sync;
    uint8_t arena_storage[CSG_MOBILE_ARENA_BYTES];

    /* Navigation stack (SavedDestination) */
    csg_mobile_nav_entry_t nav_stack[CSG_MOBILE_NAV_STACK_MAX];
    uint32_t nav_depth;

    /* Cloud/Mesh state (from jetski_core_bundle.qbc + libagy_webrtc_jni.so) */
    char api_origin[96];
    csg_mesh_conn_state_t mesh_state;
    bool dtls_verified;                            /* peer+241 in libagy_webrtc_jni.so */
    char local_dtls_fp[128];                       /* peer+168 */
    char remote_dtls_fp[128];                      /* peer+216 */
    uint8_t channel_binding[CSG_MOBILE_BINDING_MAX];
    size_t channel_binding_len;
    bool channel_bound;
    uint32_t max_message_size;                     /* peer+288, default 0x40000 */
    bool engine_in_call;                           /* ctx+36 reentrancy guard */
    size_t cmd_buf_capacity;                       /* ctx+8..ctx+24 outbound buffer cap */
    uint32_t next_rpc_id;
    uint32_t next_frame_seq;
    csg_mobile_rpc_slot_t rpcs[CSG_MOBILE_MAX_PENDING_RPCS];

    /* Conversations, approval cards, and artifact review comments */
    csg_mobile_conversation_t conversations[CSG_MOBILE_MAX_CONVERSATIONS];
    uint32_t conversation_count;
    csg_mobile_card_t cards[CSG_MOBILE_MAX_CARDS];
    uint32_t card_count;
    csg_mobile_comment_t comments[CSG_MOBILE_MAX_COMMENTS];
    uint32_t comment_count;

    /* Safe area and lifecycle */
    csg_safe_area_t safe_area;
    csg_lifecycle_state_t lifecycle;
    bool ui_dirty;
    uint64_t ticks_idle_skipped;
} csg_mobile_app_t;

/* Lifecycle and platform binding */
bool csg_mobile_init(csg_mobile_app_t *app, float viewport_w, float viewport_h);
void csg_mobile_destroy(csg_mobile_app_t *app);
void csg_mobile_bind_platform(
    csg_mobile_app_t *app,
    csg_platform_ops_t platform,
    csg_storage_ops_t storage,
    csg_net_ops_t net
);
void csg_mobile_bind_sync(
    csg_mobile_app_t *app,
    uint32_t device_id,
    csg_sync_store_ops_t store,
    csg_sync_conflict_fn conflict_cb,
    void *conflict_ctx
);

/* Navigation (SavedDestination) */
bool csg_mobile_push_dest(csg_mobile_app_t *app, csg_mobile_dest_t dest, const char *target_id);
bool csg_mobile_pop_dest(csg_mobile_app_t *app);
csg_mobile_dest_t csg_mobile_current_dest(const csg_mobile_app_t *app);
const char *csg_mobile_dest_name(csg_mobile_dest_t dest);

/* Input, safe area, lifecycle, back-navigation, and zero-alloc event-driven tick */
bool csg_mobile_set_safe_area(csg_mobile_app_t *app, float top, float right, float bottom, float left);
bool csg_mobile_handle_back(csg_mobile_app_t *app);
bool csg_mobile_on_input(csg_mobile_app_t *app, const csg_input_event_t *ev);
bool csg_mobile_tick(csg_mobile_app_t *app, float dt_sec);

/* JetskiCore host bridge and WebRTC mesh operations */
bool csg_mobile_set_dtls_state(
    csg_mobile_app_t *app,
    bool verified,
    const char *local_fp,
    const char *remote_fp
);
bool csg_mobile_connect_mesh(
    csg_mobile_app_t *app,
    const uint8_t *challenge_nonce, size_t nonce_len
);
uint32_t csg_mobile_host_rpc_begin(
    csg_mobile_app_t *app,
    const char *method,
    const uint8_t *payload,
    uint16_t payload_len
);
bool csg_mobile_on_rpc_result(csg_mobile_app_t *app, uint32_t rpc_id, int32_t status_code);
bool csg_mobile_on_webrtc_message(csg_mobile_app_t *app, const uint8_t *frame, size_t len);

/* Domain state actions (conversations, approval cards, artifact comments) */
bool csg_mobile_upsert_conversation(
    csg_mobile_app_t *app,
    const char *id,
    const char *title,
    const char *workspace,
    const char *model,
    uint64_t updated_ms,
    bool cloud_asleep
);
bool csg_mobile_set_conversation_pinned(
    csg_mobile_app_t *app,
    const char *id,
    bool pinned
);
uint32_t csg_mobile_add_card(
    csg_mobile_app_t *app,
    const char *conversation_id,
    const char *kind,
    const char *title,
    const char *detail
);
bool csg_mobile_answer_card(csg_mobile_app_t *app, uint32_t card_id, csg_card_status_t status);
uint32_t csg_mobile_add_comment(
    csg_mobile_app_t *app,
    const char *artifact_path,
    const char *body,
    bool send_immediately
);

/* HTML/CSS UI binding bridge (writes UTF-8 JSON snapshot into caller buffer, zero malloc).
 * Returns written byte count (> 0) on success, or 0 on truncation/error (never writes
 * partial JSON). Use csg_mobile_snapshot_json_ex to query *out_required (including NUL).
 */
size_t csg_mobile_snapshot_json(const csg_mobile_app_t *app, char *out_buf, size_t out_cap);
size_t csg_mobile_snapshot_json_ex(
    const csg_mobile_app_t *app,
    char *out_buf,
    size_t out_cap,
    size_t *out_required
);
bool csg_mobile_dispatch_ui_action(csg_mobile_app_t *app, const char *action, const char *arg);

#endif /* CSG_MOBILE_H */
