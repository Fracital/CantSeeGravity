#include "csg_mobile.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void copy_str(char *dst, size_t cap, const char *src) {
    if (!dst || cap == 0u) return;
    if (!src) {
        dst[0] = '\0';
        return;
    }
    size_t n = strlen(src);
    if (n >= cap) n = cap - 1u;
    memcpy(dst, src, n);
    dst[n] = '\0';
}

const char *csg_mobile_dest_name(csg_mobile_dest_t dest) {
    switch (dest) {
        case CSG_DEST_HOME:               return "Home";
        case CSG_DEST_NEW_RUN:            return "NewRun";
        case CSG_DEST_CONVERSATION:       return "Conversation";
        case CSG_DEST_CONVERSATION_FILES: return "ConversationFiles";
        case CSG_DEST_SUBAGENT:           return "Subagent";
        case CSG_DEST_TURN_DIFF:          return "TurnDiff";
        case CSG_DEST_WORKSPACE_FILE:     return "WorkspaceFile";
        case CSG_DEST_SANDBOX_PREVIEW:    return "SandboxPreview";
        default:                          return "Home";
    }
}

static const char *mesh_state_name(csg_mesh_conn_state_t st) {
    switch (st) {
        case CSG_MESH_DISCONNECTED: return "disconnected";
        case CSG_MESH_SIGNALING:    return "signaling";
        case CSG_MESH_DTLS_BINDING: return "dtls_binding";
        case CSG_MESH_CONNECTED:    return "connected";
        case CSG_MESH_SLEEPING:     return "asleep";
        default:                    return "disconnected";
    }
}

bool csg_mobile_init(csg_mobile_app_t *app, float viewport_w, float viewport_h) {
    if (!app) return false;
    memset(app, 0, sizeof(*app));

    /* Use caller-embedded static arena: zero heap allocations for the mobile app. */
    if (!csg_ide_init_buffer(
            &app->ide,
            CSG_MODE_CLIENT,
            app->arena_storage,
            sizeof(app->arena_storage),
            viewport_w,
            viewport_h)) {
        return false;
    }

    copy_str(app->api_origin, sizeof(app->api_origin), "https://cloudcode-pa.googleapis.com");
    app->mesh_state = CSG_MESH_DISCONNECTED;
    app->dtls_verified = false;
    app->max_message_size = CSG_MOBILE_DEFAULT_MAX_MSG;
    app->engine_in_call = false;
    app->cmd_buf_capacity = 4096u;
    app->next_rpc_id = 1u;
    app->next_frame_seq = 1u;
    app->lifecycle = CSG_LIFE_FOREGROUND;

    /* Root navigation destination: SavedDestination$Home */
    app->nav_stack[0].dest = CSG_DEST_HOME;
    app->nav_stack[0].target_id[0] = '\0';
    app->nav_depth = 1u;
    app->ui_dirty = true;
    return true;
}

void csg_mobile_destroy(csg_mobile_app_t *app) {
    if (!app) return;
    csg_ide_destroy(&app->ide);
    memset(app->channel_binding, 0, sizeof(app->channel_binding));
    app->channel_bound = false;
    app->mesh_state = CSG_MESH_DISCONNECTED;
}

void csg_mobile_bind_platform(
    csg_mobile_app_t *app,
    csg_platform_ops_t platform,
    csg_storage_ops_t storage,
    csg_net_ops_t net
) {
    if (!app) return;
    csg_ide_bind_platform(&app->ide, platform, storage, net);
}

void csg_mobile_bind_sync(
    csg_mobile_app_t *app,
    uint32_t device_id,
    csg_sync_store_ops_t store,
    csg_sync_conflict_fn conflict_cb,
    void *conflict_ctx
) {
    if (!app) return;
    csg_sync_init(&app->sync, device_id, store, conflict_cb, conflict_ctx);
}

bool csg_mobile_push_dest(csg_mobile_app_t *app, csg_mobile_dest_t dest, const char *target_id) {
    if (!app || app->nav_depth >= CSG_MOBILE_NAV_STACK_MAX) return false;
    csg_mobile_nav_entry_t *slot = &app->nav_stack[app->nav_depth++];
    slot->dest = dest;
    copy_str(slot->target_id, sizeof(slot->target_id), target_id);

    /* Keep underlying IDE panel in sync with the mobile destination. */
    switch (dest) {
        case CSG_DEST_CONVERSATION_FILES:
        case CSG_DEST_WORKSPACE_FILE:
            csg_ide_select_panel(&app->ide, CSG_PANEL_FILES);
            break;
        case CSG_DEST_TURN_DIFF:
            csg_ide_select_panel(&app->ide, CSG_PANEL_REVIEW);
            break;
        case CSG_DEST_SANDBOX_PREVIEW:
            csg_ide_select_panel(&app->ide, CSG_PANEL_BROWSER);
            break;
        default:
            csg_ide_select_panel(&app->ide, CSG_PANEL_CHAT);
            break;
    }
    app->ui_dirty = true;
    return true;
}

bool csg_mobile_pop_dest(csg_mobile_app_t *app) {
    if (!app || app->nav_depth <= 1u) return false;
    app->nav_depth--;
    app->ui_dirty = true;
    return true;
}

csg_mobile_dest_t csg_mobile_current_dest(const csg_mobile_app_t *app) {
    if (!app || app->nav_depth == 0u) return CSG_DEST_HOME;
    return app->nav_stack[app->nav_depth - 1u].dest;
}

bool csg_mobile_set_safe_area(csg_mobile_app_t *app, float top, float right, float bottom, float left) {
    if (!app) return false;
    csg_input_event_t ev;
    memset(&ev, 0, sizeof(ev));
    ev.kind = CSG_INPUT_SAFE_AREA;
    ev.safe_area.top = top;
    ev.safe_area.right = right;
    ev.safe_area.bottom = bottom;
    ev.safe_area.left = left;
    return csg_mobile_on_input(app, &ev);
}

bool csg_mobile_handle_back(csg_mobile_app_t *app) {
    if (!app || app->nav_depth <= 1u) return false;
    return csg_mobile_pop_dest(app);
}

bool csg_mobile_on_input(csg_mobile_app_t *app, const csg_input_event_t *ev) {
    if (!app || !ev) return false;
    if (ev->kind == CSG_INPUT_SAFE_AREA) {
        app->safe_area = ev->safe_area;
        app->ui_dirty = true;
    } else if (ev->kind == CSG_INPUT_LIFECYCLE) {
        app->lifecycle = ev->lifecycle;
        app->ui_dirty = (ev->lifecycle == CSG_LIFE_FOREGROUND);
    }
    bool handled = csg_ide_on_input(&app->ide, ev);
    if (handled) {
        app->ui_dirty = true;
    }
    return handled;
}

bool csg_mobile_tick(csg_mobile_app_t *app, float dt_sec) {
    if (!app) return false;
    if (app->lifecycle != CSG_LIFE_FOREGROUND) {
        app->ticks_idle_skipped++;
        return false;
    }
    bool emitted = csg_ide_tick(&app->ide, dt_sec);
    if (!emitted && !app->ui_dirty) {
        app->ticks_idle_skipped++;
        return false;
    }
    app->ui_dirty = false;
    return true;
}

bool csg_mobile_set_dtls_state(
    csg_mobile_app_t *app,
    bool verified,
    const char *local_fp,
    const char *remote_fp
) {
    if (!app) return false;
    app->dtls_verified = verified;
    copy_str(app->local_dtls_fp, sizeof(app->local_dtls_fp), local_fp);
    copy_str(app->remote_dtls_fp, sizeof(app->remote_dtls_fp), remote_fp);
    if (!verified) {
        app->channel_bound = false;
        app->channel_binding_len = 0u;
    }
    return true;
}

bool csg_mobile_connect_mesh(
    csg_mobile_app_t *app,
    const uint8_t *challenge_nonce, size_t nonce_len
) {
    if (!app) return false;
    /* Match libagy_webrtc_jni.so sub_147C07: require DTLS verified (peer+241 == 1) and both fingerprints. */
    if (!app->dtls_verified || !app->local_dtls_fp[0] || !app->remote_dtls_fp[0]) {
        app->mesh_state = CSG_MESH_DISCONNECTED;
        app->channel_bound = false;
        app->channel_binding_len = 0u;
        return false;
    }
    app->mesh_state = CSG_MESH_DTLS_BINDING;
    size_t n = csg_mesh_encode_channel_binding_transcript(
        challenge_nonce, nonce_len,
        app->local_dtls_fp,
        app->remote_dtls_fp,
        app->channel_binding,
        sizeof(app->channel_binding)
    );
    if (n == 0u) {
        app->mesh_state = CSG_MESH_DISCONNECTED;
        app->channel_bound = false;
        app->channel_binding_len = 0u;
        return false;
    }
    app->channel_binding_len = n;
    app->channel_bound = true;
    app->mesh_state = CSG_MESH_CONNECTED;
    app->ui_dirty = true;
    return true;
}

uint32_t csg_mobile_host_rpc_begin(
    csg_mobile_app_t *app,
    const char *method,
    const uint8_t *payload,
    uint16_t payload_len
) {
    if (!app || !method || payload_len > CSG_MESH_MAX_CHUNK_LEN) return 0u;
    csg_mobile_rpc_slot_t *slot = NULL;
    for (uint32_t i = 0u; i < CSG_MOBILE_MAX_PENDING_RPCS; ++i) {
        if (!app->rpcs[i].in_flight) {
            slot = &app->rpcs[i];
            break;
        }
    }
    if (!slot) return 0u;

    uint32_t id = app->next_rpc_id++;
    slot->rpc_id = id;
    copy_str(slot->method, sizeof(slot->method), method);
    slot->in_flight = true;
    slot->last_status = 0;

    /* If a transport is bound, emit framed mesh-dc chunk without heap alloc. */
    if (app->ide.net.send_packet && payload_len <= 1024u) {
        uint8_t wire[CSG_MESH_HDR_WIRE_SIZE + 1024u];
        csg_mesh_frame_hdr_t hdr;
        hdr.magic = CSG_MESH_FRAME_MAGIC;
        hdr.request_id = id;
        hdr.seq = (uint16_t)(app->next_frame_seq++ & 0xFFFFu);
        hdr.flags = CSG_MESH_FLAG_FINAL;
        hdr.kind = CSG_MESH_FRAME_REQ_CHUNK;
        hdr.reserved = 0u;
        hdr.payload_len = payload_len;
        size_t n = csg_mesh_encode_frame(&hdr, payload, wire, sizeof(wire));
        if (n > 0u) {
            (void)app->ide.net.send_packet(app->ide.net.ctx, wire, n);
        }
    }
    app->ui_dirty = true;
    return id;
}

bool csg_mobile_on_rpc_result(csg_mobile_app_t *app, uint32_t rpc_id, int32_t status_code) {
    if (!app || rpc_id == 0u) return false;
    for (uint32_t i = 0u; i < CSG_MOBILE_MAX_PENDING_RPCS; ++i) {
        if (app->rpcs[i].in_flight && app->rpcs[i].rpc_id == rpc_id) {
            app->rpcs[i].in_flight = false;
            app->rpcs[i].last_status = status_code;
            app->ui_dirty = true;
            return true;
        }
    }
    return false;
}

bool csg_mobile_on_webrtc_message(csg_mobile_app_t *app, const uint8_t *frame, size_t len) {
    if (!app || !frame || len < CSG_MESH_HDR_WIRE_SIZE) return false;
    csg_mesh_frame_hdr_t hdr;
    const uint8_t *payload = NULL;
    if (!csg_mesh_decode_frame(frame, len, &hdr, &payload)) {
        return false;
    }
    if (hdr.kind == CSG_MESH_FRAME_RESP_CHUNK && (hdr.flags & CSG_MESH_FLAG_FINAL)) {
        int32_t st = (hdr.flags & CSG_MESH_FLAG_ERROR) ? -1 : 0;
        (void)csg_mobile_on_rpc_result(app, hdr.request_id, st);
    }
    app->ui_dirty = true;
    return true;
}

bool csg_mobile_upsert_conversation(
    csg_mobile_app_t *app,
    const char *id,
    const char *title,
    const char *workspace,
    const char *model,
    uint64_t updated_ms,
    bool cloud_asleep
) {
    if (!app || !id || !id[0]) return false;
    csg_mobile_conversation_t *slot = NULL;
    for (uint32_t i = 0u; i < app->conversation_count; ++i) {
        if (strcmp(app->conversations[i].id, id) == 0) {
            slot = &app->conversations[i];
            break;
        }
    }
    if (!slot) {
        if (app->conversation_count >= CSG_MOBILE_MAX_CONVERSATIONS) return false;
        slot = &app->conversations[app->conversation_count++];
        memset(slot, 0, sizeof(*slot));
    }
    copy_str(slot->id, sizeof(slot->id), id);
    copy_str(slot->title, sizeof(slot->title), title);
    copy_str(slot->workspace, sizeof(slot->workspace), workspace);
    copy_str(slot->model, sizeof(slot->model), model);
    slot->updated_ms = updated_ms;
    slot->cloud_asleep = cloud_asleep;
    slot->active = true;
    app->ui_dirty = true;
    return true;
}

uint32_t csg_mobile_add_card(
    csg_mobile_app_t *app,
    const char *conversation_id,
    const char *kind,
    const char *title,
    const char *detail
) {
    if (!app || app->card_count >= CSG_MOBILE_MAX_CARDS) return 0u;
    csg_mobile_card_t *c = &app->cards[app->card_count++];
    c->id = app->card_count;
    copy_str(c->conversation_id, sizeof(c->conversation_id), conversation_id);
    copy_str(c->kind, sizeof(c->kind), kind);
    copy_str(c->title, sizeof(c->title), title);
    copy_str(c->detail, sizeof(c->detail), detail);
    c->status = CSG_CARD_PENDING;
    app->ui_dirty = true;
    return c->id;
}

bool csg_mobile_set_conversation_pinned(
    csg_mobile_app_t *app,
    const char *id,
    bool pinned
) {
    if (!app || !id || !id[0]) return false;
    for (uint32_t i = 0u; i < app->conversation_count; ++i) {
        if (strcmp(app->conversations[i].id, id) == 0) {
            app->conversations[i].pinned = pinned;
            app->ui_dirty = true;
            return true;
        }
    }
    return false;
}

bool csg_mobile_answer_card(csg_mobile_app_t *app, uint32_t card_id, csg_card_status_t status) {
    if (!app || card_id == 0u) return false;
    for (uint32_t i = 0u; i < app->card_count; ++i) {
        if (app->cards[i].id == card_id) {
            app->cards[i].status = status;
            app->ui_dirty = true;
            return true;
        }
    }
    return false;
}

uint32_t csg_mobile_add_comment(
    csg_mobile_app_t *app,
    const char *artifact_path,
    const char *body,
    bool send_immediately
) {
    if (!app || !body || !body[0] || app->comment_count >= CSG_MOBILE_MAX_COMMENTS) return 0u;
    csg_mobile_comment_t *cm = &app->comments[app->comment_count++];
    cm->id = app->comment_count;
    copy_str(cm->artifact_path, sizeof(cm->artifact_path), artifact_path);
    copy_str(cm->body, sizeof(cm->body), body);
    cm->send_immediately = send_immediately;
    cm->sent = send_immediately;
    app->ui_dirty = true;
    return cm->id;
}

typedef struct json_writer {
    char *buf;
    size_t cap;
    size_t pos;
    bool truncated;
} json_writer_t;

static void jw_append_raw(json_writer_t *w, const char *s) {
    if (!w || !s) return;
    while (*s) {
        if (w->buf && w->cap > 0u && w->pos + 1u < w->cap) {
            w->buf[w->pos] = *s;
        } else {
            w->truncated = true;
        }
        w->pos++;
        s++;
    }
}

static void jw_append_escaped(json_writer_t *w, const char *s) {
    if (!w || !s) return;
    for (const unsigned char *p = (const unsigned char *)s; *p; ++p) {
        unsigned char c = *p;
        if (c == '"' || c == '\\') {
            char tmp[3] = { '\\', (char)c, '\0' };
            jw_append_raw(w, tmp);
        } else if (c == '\n') {
            jw_append_raw(w, "\\n");
        } else if (c == '\r') {
            jw_append_raw(w, "\\r");
        } else if (c == '\t') {
            jw_append_raw(w, "\\t");
        } else if (c < 0x20u || c == '<' || c == '>') {
            char esc[8];
            snprintf(esc, sizeof(esc), "\\u%04x", (unsigned int)c);
            jw_append_raw(w, esc);
        } else {
            char ch[2] = { (char)c, '\0' };
            jw_append_raw(w, ch);
        }
    }
}

size_t csg_mobile_snapshot_json_ex(
    const csg_mobile_app_t *app,
    char *out_buf,
    size_t out_cap,
    size_t *out_required
) {
    if (out_required) *out_required = 0u;
    if (!app) {
        if (out_buf && out_cap > 0u) out_buf[0] = '\0';
        return 0u;
    }
    csg_mobile_dest_t cur = csg_mobile_current_dest(app);
    const char *target = (app->nav_depth > 0u) ? app->nav_stack[app->nav_depth - 1u].target_id : "";
    uint32_t pending_cards = 0u;
    for (uint32_t i = 0u; i < app->card_count; ++i) {
        if (app->cards[i].status == CSG_CARD_PENDING) pending_cards++;
    }

    json_writer_t w;
    w.buf = out_buf;
    w.cap = out_cap;
    w.pos = 0u;
    w.truncated = (out_buf == NULL || out_cap == 0u);

    char head[512];
    snprintf(
        head, sizeof(head),
        "{\"package\":\"%s\",\"versionCode\":%u,\"versionName\":\"%s\","
        "\"dest\":\"%s\",\"target\":\"",
        CSG_MOBILE_PACKAGE_NAME,
        CSG_MOBILE_VERSION_CODE,
        CSG_MOBILE_VERSION_NAME,
        csg_mobile_dest_name(cur)
    );
    jw_append_raw(&w, head);
    jw_append_escaped(&w, target);

    char mid[512];
    snprintf(
        mid, sizeof(mid),
        "\",\"navDepth\":%u,\"meshState\":\"%s\",\"channelBound\":%s,"
        "\"conversationCount\":%u,\"pendingCards\":%u,\"comments\":%u,"
        "\"safeArea\":{\"top\":%.1f,\"right\":%.1f,\"bottom\":%.1f,\"left\":%.1f},"
        "\"arenaUsed\":%zu,\"arenaCap\":%zu,\"conversations\":[",
        app->nav_depth,
        mesh_state_name(app->mesh_state),
        app->channel_bound ? "true" : "false",
        app->conversation_count,
        pending_cards,
        app->comment_count,
        (double)app->safe_area.top,
        (double)app->safe_area.right,
        (double)app->safe_area.bottom,
        (double)app->safe_area.left,
        app->ide.arena.offset,
        app->ide.arena.capacity
    );
    jw_append_raw(&w, mid);

    for (uint32_t i = 0u; i < app->conversation_count; ++i) {
        const csg_mobile_conversation_t *c = &app->conversations[i];
        if (i > 0u) jw_append_raw(&w, ",");
        jw_append_raw(&w, "{\"id\":\"");
        jw_append_escaped(&w, c->id);
        jw_append_raw(&w, "\",\"title\":\"");
        jw_append_escaped(&w, c->title);
        jw_append_raw(&w, "\",\"workspace\":\"");
        jw_append_escaped(&w, c->workspace);
        jw_append_raw(&w, "\",\"model\":\"");
        jw_append_escaped(&w, c->model);
        jw_append_raw(&w, "\",\"pinned\":");
        jw_append_raw(&w, c->pinned ? "true" : "false");
        jw_append_raw(&w, ",\"asleep\":");
        jw_append_raw(&w, c->cloud_asleep ? "true}" : "false}");
    }

    jw_append_raw(&w, "],\"pinned\":[");
    uint32_t pinned_emitted = 0u;
    for (uint32_t i = 0u; i < app->conversation_count; ++i) {
        const csg_mobile_conversation_t *c = &app->conversations[i];
        if (!c->active || !c->pinned) continue;
        if (pinned_emitted++ > 0u) jw_append_raw(&w, ",");
        jw_append_raw(&w, "{\"id\":\"");
        jw_append_escaped(&w, c->id);
        jw_append_raw(&w, "\",\"title\":\"");
        jw_append_escaped(&w, c->title);
        jw_append_raw(&w, "\"}");
    }

    jw_append_raw(&w, "],\"projects\":[");
    uint32_t proj_emitted = 0u;
    for (uint32_t i = 0u; i < app->conversation_count; ++i) {
        const char *ws = app->conversations[i].workspace;
        if (!ws[0]) continue;
        bool dup = false;
        for (uint32_t j = 0u; j < i; ++j) {
            if (strcmp(app->conversations[j].workspace, ws) == 0) {
                dup = true;
                break;
            }
        }
        if (dup) continue;
        if (proj_emitted++ > 0u) jw_append_raw(&w, ",");
        jw_append_raw(&w, "\"");
        jw_append_escaped(&w, ws);
        jw_append_raw(&w, "\"");
    }

    jw_append_raw(&w, "]}");

    if (out_required) *out_required = w.pos + 1u;
    if (w.truncated || !out_buf || out_cap == 0u || w.pos >= out_cap) {
        /* Fail closed: never return truncated/incomplete JSON as a valid snapshot. */
        if (out_buf && out_cap > 0u) out_buf[0] = '\0';
        return 0u;
    }
    out_buf[w.pos] = '\0';
    return w.pos;
}

size_t csg_mobile_snapshot_json(const csg_mobile_app_t *app, char *out_buf, size_t out_cap) {
    return csg_mobile_snapshot_json_ex(app, out_buf, out_cap, NULL);
}

bool csg_mobile_dispatch_ui_action(csg_mobile_app_t *app, const char *action, const char *arg) {
    if (!app || !action) return false;
    if (strcmp(action, "nav.pop") == 0) {
        return csg_mobile_pop_dest(app);
    }
    if (strcmp(action, "nav.home") == 0) {
        app->nav_depth = 1u;
        app->nav_stack[0].dest = CSG_DEST_HOME;
        app->nav_stack[0].target_id[0] = '\0';
        app->ui_dirty = true;
        return true;
    }
    if (strcmp(action, "nav.new_run") == 0) {
        return csg_mobile_push_dest(app, CSG_DEST_NEW_RUN, arg ? arg : "");
    }
    if (strcmp(action, "nav.conversation") == 0) {
        return csg_mobile_push_dest(app, CSG_DEST_CONVERSATION, arg ? arg : "");
    }
    if (strcmp(action, "nav.files") == 0) {
        return csg_mobile_push_dest(app, CSG_DEST_CONVERSATION_FILES, arg ? arg : "");
    }
    if (strcmp(action, "nav.subagent") == 0) {
        return csg_mobile_push_dest(app, CSG_DEST_SUBAGENT, arg ? arg : "");
    }
    if (strcmp(action, "nav.turn_diff") == 0) {
        return csg_mobile_push_dest(app, CSG_DEST_TURN_DIFF, arg ? arg : "");
    }
    if (strcmp(action, "nav.workspace_file") == 0) {
        return csg_mobile_push_dest(app, CSG_DEST_WORKSPACE_FILE, arg ? arg : "");
    }
    if (strcmp(action, "nav.sandbox") == 0) {
        return csg_mobile_push_dest(app, CSG_DEST_SANDBOX_PREVIEW, arg ? arg : "");
    }
    if (strcmp(action, "card.approve") == 0 && arg) {
        return csg_mobile_answer_card(app, (uint32_t)strtoul(arg, NULL, 10), CSG_CARD_APPROVED);
    }
    if (strcmp(action, "card.deny") == 0 && arg) {
        return csg_mobile_answer_card(app, (uint32_t)strtoul(arg, NULL, 10), CSG_CARD_DENIED);
    }
    if (strcmp(action, "comment.add") == 0 && arg) {
        return csg_mobile_add_comment(app, "artifact", arg, true) != 0u;
    }
    return false;
}
