/*
 * Android JNI bridge for libcsg_mobile.so.
 * Exports MobileBridge plus parity JNI surfaces for EngineNatives (16 exports)
 * and WebrtcNatives (11 exports) matching libagy_runtime.so and libagy_webrtc_jni.so.
 * Compiled when building the Android NDK shared library (__ANDROID__).
 */

#ifdef __ANDROID__

#include <jni.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

#include "csg_mobile.h"

static csg_mobile_app_t g_mobile_app;
static bool g_mobile_initialized = false;

static void engine_enter(void) {
    /* Matches libagy_runtime.so ctx+36 single-entry reentrancy guard. */
    if (g_mobile_app.engine_in_call) {
        abort();
    }
    g_mobile_app.engine_in_call = true;
}

static void engine_leave(void) {
    g_mobile_app.engine_in_call = false;
    /* Matches libagy_runtime.so ctx+8..ctx+24 1 MiB shrink threshold (0x100001). */
    if (g_mobile_app.cmd_buf_capacity >= CSG_MOBILE_CMD_SHRINK_LIMIT) {
        g_mobile_app.cmd_buf_capacity = 4096u;
    }
}

/* ---------------- MobileBridge (WebView host) ---------------- */

JNIEXPORT jboolean JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeInit(
    JNIEnv *env, jclass clazz, jfloat viewport_w, jfloat viewport_h
) {
    (void)env;
    (void)clazz;
    g_mobile_initialized = csg_mobile_init(&g_mobile_app, viewport_w, viewport_h);
    return g_mobile_initialized ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT void JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeDestroy(JNIEnv *env, jclass clazz) {
    (void)env;
    (void)clazz;
    if (g_mobile_initialized) {
        csg_mobile_destroy(&g_mobile_app);
        g_mobile_initialized = false;
    }
}

JNIEXPORT void JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeSetLifecycle(
    JNIEnv *env, jclass clazz, jint state
) {
    (void)env;
    (void)clazz;
    if (!g_mobile_initialized) return;
    csg_input_event_t ev;
    memset(&ev, 0, sizeof(ev));
    ev.kind = CSG_INPUT_LIFECYCLE;
    ev.lifecycle = (csg_lifecycle_state_t)state;
    (void)csg_mobile_on_input(&g_mobile_app, &ev);
}

JNIEXPORT void JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeSetSafeArea(
    JNIEnv *env, jclass clazz, jfloat top, jfloat right, jfloat bottom, jfloat left
) {
    (void)env;
    (void)clazz;
    if (!g_mobile_initialized) return;
    (void)csg_mobile_set_safe_area(&g_mobile_app, top, right, bottom, left);
}

JNIEXPORT jboolean JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeHandleBack(JNIEnv *env, jclass clazz) {
    (void)env;
    (void)clazz;
    if (!g_mobile_initialized) return JNI_FALSE;
    return csg_mobile_handle_back(&g_mobile_app) ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jboolean JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeDispatchAction(
    JNIEnv *env, jclass clazz, jstring j_action, jstring j_arg
) {
    (void)clazz;
    if (!g_mobile_initialized || !j_action) return JNI_FALSE;
    const char *action = (*env)->GetStringUTFChars(env, j_action, NULL);
    const char *arg = j_arg ? (*env)->GetStringUTFChars(env, j_arg, NULL) : NULL;
    engine_enter();
    bool ok = csg_mobile_dispatch_ui_action(&g_mobile_app, action, arg);
    engine_leave();
    (*env)->ReleaseStringUTFChars(env, j_action, action);
    if (j_arg && arg) {
        (*env)->ReleaseStringUTFChars(env, j_arg, arg);
    }
    return ok ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jstring JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeSnapshotJson(JNIEnv *env, jclass clazz) {
    (void)clazz;
    if (!g_mobile_initialized) {
        return (*env)->NewStringUTF(env, "{}");
    }
    char stack_buf[8192];
    size_t required = 0u;
    size_t written = csg_mobile_snapshot_json_ex(&g_mobile_app, stack_buf, sizeof(stack_buf), &required);
    if (written > 0u) {
        return (*env)->NewStringUTF(env, stack_buf);
    }
    if (required == 0u || required > (1024u * 1024u)) {
        return (*env)->NewStringUTF(env, "{\"error\":\"snapshot_too_large\"}");
    }
    char *dyn_buf = (char *)malloc(required);
    if (!dyn_buf) {
        return (*env)->NewStringUTF(env, "{\"error\":\"oom\"}");
    }
    written = csg_mobile_snapshot_json_ex(&g_mobile_app, dyn_buf, required, NULL);
    jstring out = (*env)->NewStringUTF(env, written > 0u ? dyn_buf : "{\"error\":\"snapshot_failed\"}");
    free(dyn_buf);
    return out;
}

static jbyteArray build_channel_binding_jni(JNIEnv *env, jbyteArray j_input) {
    if (!g_mobile_initialized || !j_input || !g_mobile_app.dtls_verified ||
        !g_mobile_app.local_dtls_fp[0] || !g_mobile_app.remote_dtls_fp[0]) {
        return NULL;
    }
    jsize in_len = (*env)->GetArrayLength(env, j_input);
    jbyte *in_bytes = (*env)->GetByteArrayElements(env, j_input, NULL);
    uint8_t out[CSG_MOBILE_BINDING_MAX];
    size_t out_len = csg_mesh_encode_channel_binding_transcript(
        (const uint8_t *)in_bytes, (size_t)in_len,
        g_mobile_app.local_dtls_fp,
        g_mobile_app.remote_dtls_fp,
        out, sizeof(out)
    );
    (*env)->ReleaseByteArrayElements(env, j_input, in_bytes, JNI_ABORT);
    if (out_len == 0u) return NULL;
    jbyteArray res = (*env)->NewByteArray(env, (jsize)out_len);
    if (res) {
        (*env)->SetByteArrayRegion(env, res, 0, (jsize)out_len, (const jbyte *)out);
    }
    return res;
}

JNIEXPORT jbyteArray JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeBuildChannelBinding(
    JNIEnv *env, jclass clazz, jbyteArray j_input
) {
    (void)clazz;
    return build_channel_binding_jni(env, j_input);
}

/* ---------------- EngineNatives parity surface (16 exports) ---------------- */

JNIEXPORT jlong JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeCreate(
    JNIEnv *env, jclass clazz
) {
    (void)env; (void)clazz;
    if (!g_mobile_initialized) {
        g_mobile_initialized = csg_mobile_init(&g_mobile_app, 412.0f, 915.0f);
    }
    return (jlong)(uintptr_t)&g_mobile_app;
}

JNIEXPORT void JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeDestroy(
    JNIEnv *env, jclass clazz, jlong handle
) {
    (void)env; (void)clazz; (void)handle;
    if (g_mobile_initialized) {
        csg_mobile_destroy(&g_mobile_app);
        g_mobile_initialized = false;
    }
}

JNIEXPORT jlong JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeHeapBytes(
    JNIEnv *env, jclass clazz, jlong handle
) {
    (void)env; (void)clazz; (void)handle;
    return g_mobile_initialized ? (jlong)g_mobile_app.ide.arena.offset : 0;
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeLoadBytecode(
    JNIEnv *env, jclass clazz, jlong handle, jbyteArray bytecode
) {
    (void)clazz; (void)handle; (void)bytecode;
    engine_enter();
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeInvoke(
    JNIEnv *env, jclass clazz, jlong handle, jstring method, jstring arg
) {
    (void)clazz; (void)handle;
    if (method) {
        const char *m = (*env)->GetStringUTFChars(env, method, NULL);
        const char *a = arg ? (*env)->GetStringUTFChars(env, arg, NULL) : NULL;
        engine_enter();
        (void)csg_mobile_dispatch_ui_action(&g_mobile_app, m, a);
        engine_leave();
        (*env)->ReleaseStringUTFChars(env, method, m);
        if (arg && a) (*env)->ReleaseStringUTFChars(env, arg, a);
    }
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeInvokeBytes(
    JNIEnv *env, jclass clazz, jlong handle, jbyteArray method, jbyteArray payload
) {
    (void)clazz; (void)handle; (void)method; (void)payload;
    engine_enter();
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnRpcResult(
    JNIEnv *env, jclass clazz, jlong handle, jint rpc_id, jint status
) {
    (void)clazz; (void)handle;
    engine_enter();
    (void)csg_mobile_on_rpc_result(&g_mobile_app, (uint32_t)rpc_id, (int32_t)status);
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnStreamFrame(
    JNIEnv *env, jclass clazz, jlong handle, jint stream_id, jbyteArray frame
) {
    (void)clazz; (void)handle; (void)stream_id; (void)frame;
    engine_enter();
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnStreamEnd(
    JNIEnv *env, jclass clazz, jlong handle, jint stream_id, jint status
) {
    (void)clazz; (void)handle; (void)stream_id; (void)status;
    engine_enter();
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnBidiMessage(
    JNIEnv *env, jclass clazz, jlong handle, jint stream_id, jbyteArray msg
) {
    (void)clazz; (void)handle; (void)stream_id; (void)msg;
    engine_enter();
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnBidiEnd(
    JNIEnv *env, jclass clazz, jlong handle, jint stream_id, jint status
) {
    (void)clazz; (void)handle; (void)stream_id; (void)status;
    engine_enter();
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnTimer(
    JNIEnv *env, jclass clazz, jlong handle, jint timer_id
) {
    (void)clazz; (void)handle; (void)timer_id;
    engine_enter();
    (void)csg_mobile_tick(&g_mobile_app, 0.0f);
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnWebrtcMessage(
    JNIEnv *env, jclass clazz, jlong handle, jbyteArray frame
) {
    (void)clazz; (void)handle;
    if (frame) {
        jsize len = (*env)->GetArrayLength(env, frame);
        jbyte *ptr = (*env)->GetByteArrayElements(env, frame, NULL);
        engine_enter();
        (void)csg_mobile_on_webrtc_message(&g_mobile_app, (const uint8_t *)ptr, (size_t)len);
        engine_leave();
        (*env)->ReleaseByteArrayElements(env, frame, ptr, JNI_ABORT);
    }
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnWebrtcBufferedLow(
    JNIEnv *env, jclass clazz, jlong handle
) {
    (void)clazz; (void)handle;
    engine_enter();
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnWebrtcEvent(
    JNIEnv *env, jclass clazz, jlong handle, jint event_kind
) {
    (void)clazz; (void)handle; (void)event_kind;
    engine_enter();
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_engine_EngineNatives_nativeOnMeshKeyResult(
    JNIEnv *env, jclass clazz, jlong handle, jint req_id, jbyteArray key_bytes
) {
    (void)clazz; (void)handle; (void)req_id; (void)key_bytes;
    engine_enter();
    engine_leave();
    return (*env)->NewByteArray(env, 0);
}

/* ---------------- WebrtcNatives parity surface (11 exports) ---------------- */

JNIEXPORT jlong JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeCreateFactory(
    JNIEnv *env, jclass clazz
) {
    (void)env; (void)clazz;
    return (jlong)(uintptr_t)&g_mobile_app;
}

JNIEXPORT void JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeDestroyFactory(
    JNIEnv *env, jclass clazz, jlong factory
) {
    (void)env; (void)clazz; (void)factory;
}

JNIEXPORT jlong JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeCreatePeer(
    JNIEnv *env, jclass clazz, jlong factory
) {
    (void)env; (void)clazz; (void)factory;
    g_mobile_app.max_message_size = CSG_MOBILE_DEFAULT_MAX_MSG;
    return (jlong)(uintptr_t)&g_mobile_app;
}

JNIEXPORT void JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeDestroyPeer(
    JNIEnv *env, jclass clazz, jlong peer
) {
    (void)env; (void)clazz; (void)peer;
    g_mobile_app.dtls_verified = false;
    g_mobile_app.channel_bound = false;
}

JNIEXPORT void JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeCreateOffer(
    JNIEnv *env, jclass clazz, jlong peer
) {
    (void)env; (void)clazz; (void)peer;
    g_mobile_app.mesh_state = CSG_MESH_SIGNALING;
}

JNIEXPORT void JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeSetRemoteAnswer(
    JNIEnv *env, jclass clazz, jlong peer, jstring sdp
) {
    (void)env; (void)clazz; (void)peer; (void)sdp;
    g_mobile_app.mesh_state = CSG_MESH_DTLS_BINDING;
}

JNIEXPORT void JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeAddIceCandidate(
    JNIEnv *env, jclass clazz, jlong peer, jstring sdp_mid, jstring candidate, jint mline
) {
    (void)env; (void)clazz; (void)peer; (void)sdp_mid; (void)candidate; (void)mline;
}

JNIEXPORT jbyteArray JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeBuildChannelBinding(
    JNIEnv *env, jclass clazz, jlong peer, jbyteArray j_input
) {
    (void)clazz; (void)peer;
    return build_channel_binding_jni(env, j_input);
}

JNIEXPORT jboolean JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeSend(
    JNIEnv *env, jclass clazz, jlong peer, jbyteArray data
) {
    (void)clazz; (void)peer;
    if (!data || !g_mobile_app.ide.net.send_packet) return JNI_FALSE;
    jsize len = (*env)->GetArrayLength(env, data);
    jbyte *ptr = (*env)->GetByteArrayElements(env, data, NULL);
    int rc = g_mobile_app.ide.net.send_packet(g_mobile_app.ide.net.ctx, (const uint8_t *)ptr, (size_t)len);
    (*env)->ReleaseByteArrayElements(env, data, ptr, JNI_ABORT);
    return rc >= 0 ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jlong JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeMaxMessageSize(
    JNIEnv *env, jclass clazz, jlong peer
) {
    (void)env; (void)clazz; (void)peer;
    return (jlong)(g_mobile_app.max_message_size ? g_mobile_app.max_message_size : CSG_MOBILE_DEFAULT_MAX_MSG);
}

JNIEXPORT void JNICALL
Java_com_google_android_apps_antigravity_mobile_runtime_mesh_jni_WebrtcNatives_nativeRequestPathType(
    JNIEnv *env, jclass clazz, jlong peer
) {
    (void)env; (void)clazz; (void)peer;
}

#else
/* Non-Android translation unit placeholder for strict ISO C11. */
typedef int csg_mobile_jni_unused_t;
#endif
