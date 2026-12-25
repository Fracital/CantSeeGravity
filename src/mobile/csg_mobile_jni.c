/*
 * Android JNI bridge for libcsg_mobile.so.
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
    csg_input_event_t ev;
    memset(&ev, 0, sizeof(ev));
    ev.kind = CSG_INPUT_SAFE_AREA;
    ev.safe_area.top = top;
    ev.safe_area.right = right;
    ev.safe_area.bottom = bottom;
    ev.safe_area.left = left;
    (void)csg_mobile_on_input(&g_mobile_app, &ev);
}

JNIEXPORT jboolean JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeDispatchAction(
    JNIEnv *env, jclass clazz, jstring j_action, jstring j_arg
) {
    (void)clazz;
    if (!g_mobile_initialized || !j_action) return JNI_FALSE;
    const char *action = (*env)->GetStringUTFChars(env, j_action, NULL);
    const char *arg = j_arg ? (*env)->GetStringUTFChars(env, j_arg, NULL) : NULL;
    bool ok = csg_mobile_dispatch_ui_action(&g_mobile_app, action, arg);
    (*env)->ReleaseStringUTFChars(env, j_action, action);
    if (j_arg && arg) {
        (*env)->ReleaseStringUTFChars(env, j_arg, arg);
    }
    return ok ? JNI_TRUE : JNI_FALSE;
}

JNIEXPORT jstring JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeSnapshotJson(JNIEnv *env, jclass clazz) {
    (void)clazz;
    char buf[1024];
    if (!g_mobile_initialized) {
        return (*env)->NewStringUTF(env, "{}");
    }
    (void)csg_mobile_snapshot_json(&g_mobile_app, buf, sizeof(buf));
    return (*env)->NewStringUTF(env, buf);
}

JNIEXPORT jbyteArray JNICALL
Java_com_cantseegravity_mobile_MobileBridge_nativeBuildChannelBinding(
    JNIEnv *env, jclass clazz, jbyteArray j_fp, jbyteArray j_nonce
) {
    (void)clazz;
    if (!j_fp || !j_nonce) return NULL;
    jsize fp_len = (*env)->GetArrayLength(env, j_fp);
    jsize nonce_len = (*env)->GetArrayLength(env, j_nonce);
    jbyte *fp = (*env)->GetByteArrayElements(env, j_fp, NULL);
    jbyte *nonce = (*env)->GetByteArrayElements(env, j_nonce, NULL);
    uint8_t out[CSG_SHA256_DIGEST_LEN];
    bool ok = csg_mesh_build_channel_binding(
        (const uint8_t *)fp, (size_t)fp_len,
        (const uint8_t *)nonce, (size_t)nonce_len,
        out
    );
    (*env)->ReleaseByteArrayElements(env, j_fp, fp, JNI_ABORT);
    (*env)->ReleaseByteArrayElements(env, j_nonce, nonce, JNI_ABORT);
    if (!ok) return NULL;
    jbyteArray res = (*env)->NewByteArray(env, CSG_SHA256_DIGEST_LEN);
    if (res) {
        (*env)->SetByteArrayRegion(env, res, 0, CSG_SHA256_DIGEST_LEN, (const jbyte *)out);
    }
    return res;
}

#else
/* Non-Android translation unit placeholder for strict ISO C11. */
typedef int csg_mobile_jni_unused_t;
#endif
